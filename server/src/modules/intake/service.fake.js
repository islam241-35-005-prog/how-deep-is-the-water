'use strict';
/**
 * In-memory fake of `services.reports` (docs/CONTRACTS.md) for Member 2 and Member 3 tests.
 * Same method signatures and event behaviour as the real service; no database needed.
 *
 *   const { createFakeReportsService, sampleReport } = require('../../src/modules/intake/service.fake');
 *   const reports = createFakeReportsService({ eventBus, reports: [sampleReport({ id: 1, locationId: 7 })] });
 *   createApp({ db, modules: ['status'], services: { reports } });
 */
const { EVENTS } = require('../../shared/eventBus');

/** Builds a valid Report (contract shape). Override any field. */
function sampleReport(overrides = {}) {
  const observedAt = overrides.observedAt || '2026-07-01T10:00:00.000Z';
  return {
    id: 1,
    volunteerId: 1,
    rawText: 'Knee deep near the school',
    locationText: null,
    lat: null,
    lng: null,
    observedAt,
    submittedAt: observedAt,
    depthCm: 45,
    depthMinCm: 40,
    depthMaxCm: 55,
    severity: 3,
    passability: 'difficult',
    isClosed: false,
    parseConfidence: 0.85,
    parseRule: 'body:knee',
    parseStatus: 'parsed',
    locationId: 1,
    locationConfidence: 0.9,
    locationStatus: 'resolved',
    deletedAt: null,
    ...overrides,
  };
}

function createFakeReportsService({ reports = [], eventBus = null } = {}) {
  const store = new Map(reports.map((r) => [r.id, { ...r }]));
  const emit = (name, payload) => eventBus && eventBus.emit(name, payload);
  const live = () => [...store.values()].filter((r) => !r.deletedAt);

  return {
    getRecentForLocations(locationIds, sinceIso) {
      return live()
        .filter((r) => r.parseStatus !== 'needs_review' && locationIds.includes(r.locationId) && r.observedAt >= sinceIso)
        .sort((a, b) => a.observedAt.localeCompare(b.observedAt) || a.id - b.id);
    },
    listUnresolved({ page = 1, pageSize = 50 } = {}) {
      return live()
        .filter((r) => r.locationStatus === 'ambiguous' || r.locationStatus === 'unresolved')
        .sort((a, b) => b.observedAt.localeCompare(a.observedAt))
        .slice((page - 1) * pageSize, page * pageSize);
    },
    relinkLocation(reportId, locationId) {
      const r = store.get(reportId);
      if (!r || r.deletedAt) throw Object.assign(new Error('Report not found'), { status: 404 });
      const oldLocationId = r.locationId;
      Object.assign(r, { locationId, locationStatus: 'manual', locationConfidence: 1 });
      emit(EVENTS.REPORT_RELINKED, { reportId, oldLocationId, newLocationId: locationId });
      return { ...r };
    },
    moveAllReports(fromLocationId, toLocationId) {
      const moved = [...store.values()].filter((r) => r.locationId === fromLocationId);
      for (const r of moved) {
        Object.assign(r, { locationId: toLocationId, locationStatus: 'manual', locationConfidence: 1 });
        emit(EVENTS.REPORT_RELINKED, { reportId: r.id, oldLocationId: fromLocationId, newLocationId: toLocationId });
      }
      return moved.length;
    },
    get: (id) => (store.has(id) ? { ...store.get(id) } : null),

    // ---- test helpers (not part of the contract) ----
    _add(report) {
      store.set(report.id, { ...report });
      emit(EVENTS.REPORT_CREATED, { reportId: report.id, locationId: report.locationId });
    },
    _all: () => [...store.values()].map((r) => ({ ...r })),
  };
}

module.exports = { createFakeReportsService, sampleReport };
