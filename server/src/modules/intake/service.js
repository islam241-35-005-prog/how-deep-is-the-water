'use strict';
const { createReportRepository } = require('./repository');
const { parseDepth } = require('./parser/depthParser');
const { LocationResolution } = require('../../shared/schemas');
const { EVENTS } = require('../../shared/eventBus');
const { severityFromDepth, passabilityFromSeverity, SEVERITY_LEVELS } = require('../../shared/severity');
const { badRequest, notFound, HttpError } = require('../../shared/errors');

const MAX_FUTURE_MS = 5 * 60 * 1000; // allow small phone clock drift
const MAX_PAST_MS = 24 * 60 * 60 * 1000; // older observations are useless for "current" status
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REPORTS = 20;

const UNRESOLVED = Object.freeze({ status: 'unresolved', locationId: null, confidence: 0 });

/**
 * Report intake (FR-01, FR-05 .. FR-07, FR-10). Owns the reports table and the report.* events.
 */
function createIntakeService({ db, eventBus, services, clock }) {
  const repo = createReportRepository(db);
  const nowIso = () => clock.now().toISOString();

  /**
   * Asks Member 2's services.locations.resolve(). The report must never be lost because of
   * the location step, so any missing service, error or contract violation means "unresolved".
   */
  function resolveLocation(text, { locationText, lat, lng, areaHint }) {
    const locations = services.get('locations');
    if (!locations || typeof locations.resolve !== 'function') return UNRESOLVED;
    try {
      const result = locations.resolve(text, { locationText, lat, lng, areaHint });
      const parsed = LocationResolution.safeParse(result);
      if (!parsed.success) {
        console.warn('[intake] locations.resolve returned an invalid LocationResolution', parsed.error.issues);
        return UNRESOLVED;
      }
      const r = parsed.data;
      if (r.status === 'resolved' && r.locationId === null) return UNRESOLVED;
      return { status: r.status, locationId: r.status === 'resolved' ? r.locationId : null, confidence: r.confidence };
    } catch (err) {
      console.error('[intake] locations.resolve failed', err);
      return UNRESOLVED;
    }
  }

  function checkObservedAt(observedAt) {
    const now = clock.now().getTime();
    if (!observedAt) return new Date(now).toISOString();
    const t = new Date(observedAt).getTime();
    if (t - now > MAX_FUTURE_MS) throw badRequest('Validation failed', [{ field: 'observedAt', message: 'Time is in the future' }]);
    if (now - t > MAX_PAST_MS) throw badRequest('Validation failed', [{ field: 'observedAt', message: 'Report is older than 24 hours' }]);
    return new Date(t).toISOString();
  }

  function getOrThrow(id) {
    const r = repo.findById(id);
    if (!r || r.deletedAt) throw notFound('Report not found');
    return r;
  }

  /** Adds display names for coordinator views. Location names come from Member 2 when available. */
  function withNames(reports) {
    const volunteers = services.get('volunteers');
    const locations = services.get('locations');
    const vCache = new Map();
    const lCache = new Map();
    return reports.map((r) => {
      if (!vCache.has(r.volunteerId)) vCache.set(r.volunteerId, volunteers?.get(r.volunteerId)?.name ?? null);
      if (r.locationId && !lCache.has(r.locationId)) {
        let name = null;
        try {
          name = locations?.get?.(r.locationId)?.name ?? null;
        } catch {
          name = null;
        }
        lCache.set(r.locationId, name);
      }
      return { ...r, volunteerName: vCache.get(r.volunteerId), locationName: r.locationId ? lCache.get(r.locationId) : null };
    });
  }

  function relink(reportId, newLocationId, { status = 'manual', confidence = 1 } = {}) {
    const report = getOrThrow(reportId);
    repo.setLocation({ id: reportId, locationId: newLocationId, locationStatus: status, locationConfidence: confidence });
    eventBus.emit(EVENTS.REPORT_RELINKED, { reportId, oldLocationId: report.locationId, newLocationId });
    return repo.findById(reportId);
  }

  return {
    /** FR-06: live preview, nothing stored. */
    preview: (text) => parseDepth(text),

    /** FR-01: store a volunteer's free-text report. */
    submit(volunteer, { text, locationText = null, lat = null, lng = null, observedAt = null }) {
      const observed = checkObservedAt(observedAt);
      const since = new Date(clock.now().getTime() - RATE_WINDOW_MS).toISOString();
      if (repo.countRecentByVolunteer(volunteer.id, since) >= RATE_MAX_REPORTS) {
        throw new HttpError(429, 'TOO_MANY_REPORTS', 'Too many reports in a short time. Please wait a few minutes.');
      }

      const parsed = parseDepth(text);
      const location = resolveLocation(text, { locationText, lat, lng, areaHint: volunteer.homeAreaId ?? null });

      const id = repo.insert({
        volunteerId: volunteer.id,
        rawText: text,
        locationText,
        lat,
        lng,
        observedAt: observed,
        submittedAt: nowIso(),
        depthCm: parsed.depthCm,
        depthMinCm: parsed.depthMinCm,
        depthMaxCm: parsed.depthMaxCm,
        severity: parsed.severity,
        passability: parsed.passability,
        isClosed: parsed.isClosed,
        parseConfidence: parsed.confidence,
        parseRule: parsed.rule,
        parseStatus: parsed.status,
        locationId: location.locationId,
        locationConfidence: location.confidence,
        locationStatus: location.status,
      });
      eventBus.emit(EVENTS.REPORT_CREATED, { reportId: id, locationId: location.locationId });
      return { report: repo.findById(id), parsed };
    },

    get: (id) => withNames([getOrThrow(id)])[0],

    list({ page = 1, pageSize = 50, ...filters } = {}) {
      const { items, total } = repo.list({ ...filters, limit: pageSize, offset: (page - 1) * pageSize });
      return { items: withNames(items), total, page, pageSize };
    },

    listForVolunteer: (volunteerId, limit = 20) =>
      withNames(repo.list({ volunteerId, limit }).items).map(({ volunteerName: _v, ...r }) => r),

    /** FR-07: oldest first so nothing waits forever. */
    reviewQueue: ({ page = 1, pageSize = 50 } = {}) => {
      const { items, total } = repo.list({ parseStatus: 'needs_review', order: 'asc', limit: pageSize, offset: (page - 1) * pageSize });
      return { items: withNames(items), total, page, pageSize };
    },

    /** FR-07: coordinator sets depth and/or severity by hand. */
    correctDepth(id, { depthCm = null, severity = null, isClosed = false }, coordinatorId) {
      const report = getOrThrow(id);
      let finalSeverity;
      if (isClosed) finalSeverity = 5;
      else if (depthCm !== null) finalSeverity = severityFromDepth(depthCm);
      else finalSeverity = severity;

      if (!isClosed && depthCm !== null && severity !== null && severity !== finalSeverity) {
        throw badRequest('Validation failed', [
          { field: 'severity', message: `A depth of ${depthCm} cm is severity ${finalSeverity}, not ${severity}` },
        ]);
      }
      // A severity without a depth gets that level's representative range.
      let min = depthCm;
      let max = depthCm;
      if (depthCm === null && !isClosed) {
        const level = SEVERITY_LEVELS[finalSeverity];
        min = finalSeverity === 0 ? 0 : SEVERITY_LEVELS[finalSeverity - 1].maxCm + 1;
        max = Number.isFinite(level.maxCm) ? level.maxCm : null;
      }
      repo.updateDepth({
        id,
        depthCm,
        depthMinCm: isClosed && depthCm === null ? 60 : min,
        depthMaxCm: isClosed && depthCm === null ? null : max,
        severity: finalSeverity,
        passability: passabilityFromSeverity(finalSeverity),
        isClosed,
        parseConfidence: 1,
        parseRule: 'manual',
        parseStatus: 'manual',
        correctedBy: coordinatorId ?? null,
      });
      eventBus.emit(EVENTS.REPORT_UPDATED, { reportId: id, locationId: report.locationId });
      return withNames([repo.findById(id)])[0];
    },

    /** FR-10: soft-delete spam / mistakes. */
    remove(id) {
      const report = getOrThrow(id);
      repo.softDelete(id, nowIso());
      eventBus.emit(EVENTS.REPORT_DELETED, { reportId: id, locationId: report.locationId });
    },

    // ---- cross-module contract: services.reports (docs/CONTRACTS.md) -----------------------
    contract: {
      /** For M3: non-deleted, understood (parsed/manual) reports at these locations observed since `sinceIso`. */
      getRecentForLocations(locationIds, sinceIso) {
        if (!Array.isArray(locationIds)) throw new TypeError('locationIds must be an array');
        return repo.recentForLocations(locationIds, sinceIso);
      },
      /** For M2's queue: ambiguous or unresolved, not deleted, newest first. */
      listUnresolved({ page = 1, pageSize = 50 } = {}) {
        return repo.list({ locationStatus: ['ambiguous', 'unresolved'], limit: pageSize, offset: (page - 1) * pageSize }).items;
      },
      /** For M2: coordinator linked a report to a location. Emits report.relinked. */
      relinkLocation(reportId, locationId, _byUserId) {
        if (!Number.isInteger(locationId) || locationId <= 0) throw badRequest('locationId must be a positive integer');
        return relink(reportId, locationId);
      },
      /** For M2's location merge: moves every report, emitting report.relinked for each. Returns the count. */
      moveAllReports(fromLocationId, toLocationId) {
        const ids = repo.idsAtLocation(fromLocationId);
        repo.transaction(() => {
          for (const id of ids) {
            repo.setLocation({ id, locationId: toLocationId, locationStatus: 'manual', locationConfidence: 1 });
          }
        });
        for (const id of ids) {
          eventBus.emit(EVENTS.REPORT_RELINKED, { reportId: id, oldLocationId: fromLocationId, newLocationId: toLocationId });
        }
        return ids.length;
      },
      get: (id) => repo.findById(id) || null,
    },
  };
}

module.exports = { createIntakeService, RATE_MAX_REPORTS };
