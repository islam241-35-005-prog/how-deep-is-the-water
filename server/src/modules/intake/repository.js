'use strict';
/** Data access for the `reports` table (migration 220). Member 1 is the only writer. */

const toReport = (row) =>
  row && {
    id: row.id,
    volunteerId: row.volunteer_id,
    rawText: row.raw_text,
    locationText: row.location_text,
    lat: row.lat,
    lng: row.lng,
    observedAt: row.observed_at,
    submittedAt: row.submitted_at,
    depthCm: row.depth_cm,
    depthMinCm: row.depth_min_cm,
    depthMaxCm: row.depth_max_cm,
    severity: row.severity,
    passability: row.passability,
    isClosed: row.is_closed === 1,
    parseConfidence: row.parse_confidence,
    parseRule: row.parse_rule,
    parseStatus: row.parse_status,
    locationId: row.location_id,
    locationConfidence: row.location_confidence,
    locationStatus: row.location_status,
    deletedAt: row.deleted_at,
  };

function createReportRepository(db) {
  const stmt = {
    insert: db.prepare(`
      INSERT INTO reports (volunteer_id, raw_text, location_text, lat, lng, observed_at, submitted_at,
        depth_cm, depth_min_cm, depth_max_cm, severity, passability, is_closed, parse_confidence, parse_rule,
        parse_status, location_id, location_confidence, location_status)
      VALUES (@volunteerId, @rawText, @locationText, @lat, @lng, @observedAt, @submittedAt,
        @depthCm, @depthMinCm, @depthMaxCm, @severity, @passability, @isClosed, @parseConfidence, @parseRule,
        @parseStatus, @locationId, @locationConfidence, @locationStatus)`),
    byId: db.prepare('SELECT * FROM reports WHERE id = ?'),
    updateDepth: db.prepare(`
      UPDATE reports SET depth_cm = @depthCm, depth_min_cm = @depthMinCm, depth_max_cm = @depthMaxCm,
        severity = @severity, passability = @passability, is_closed = @isClosed,
        parse_confidence = @parseConfidence, parse_rule = @parseRule, parse_status = @parseStatus,
        corrected_by = @correctedBy
      WHERE id = @id`),
    setLocation: db.prepare(`
      UPDATE reports SET location_id = @locationId, location_status = @locationStatus,
        location_confidence = @locationConfidence WHERE id = @id`),
    softDelete: db.prepare('UPDATE reports SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL'),
    idsAtLocation: db.prepare('SELECT id FROM reports WHERE location_id = ?'),
    countRecentByVolunteer: db.prepare(
      'SELECT COUNT(*) AS n FROM reports WHERE volunteer_id = ? AND submitted_at >= ?',
    ),
  };

  function list({ volunteerId, locationId, parseStatus, locationStatus, from, to, includeDeleted = false,
    order = 'desc', limit = 50, offset = 0 } = {}) {
    const where = [];
    const params = {};
    if (!includeDeleted) where.push('deleted_at IS NULL');
    if (volunteerId) (where.push('volunteer_id = @volunteerId'), (params.volunteerId = volunteerId));
    if (locationId) (where.push('location_id = @locationId'), (params.locationId = locationId));
    if (parseStatus) (where.push('parse_status = @parseStatus'), (params.parseStatus = parseStatus));
    if (locationStatus) {
      const statuses = [].concat(locationStatus);
      const keys = statuses.map((s, i) => {
        params[`ls${i}`] = s;
        return `@ls${i}`;
      });
      where.push(`location_status IN (${keys.join(', ')})`);
    }
    if (from) (where.push('observed_at >= @from'), (params.from = from));
    if (to) (where.push('observed_at <= @to'), (params.to = to));
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const dir = order === 'asc' ? 'ASC' : 'DESC';
    const total = db.prepare(`SELECT COUNT(*) AS n FROM reports ${whereSql}`).get(params).n;
    const rows = db
      .prepare(`SELECT * FROM reports ${whereSql} ORDER BY observed_at ${dir}, id ${dir} LIMIT @limit OFFSET @offset`)
      .all({ ...params, limit, offset });
    return { items: rows.map(toReport), total };
  }

  function recentForLocations(locationIds, sinceIso) {
    if (!locationIds.length) return [];
    const placeholders = locationIds.map(() => '?').join(', ');
    return db
      .prepare(
        `SELECT * FROM reports WHERE deleted_at IS NULL AND parse_status != 'needs_review'
         AND location_id IN (${placeholders}) AND observed_at >= ? ORDER BY observed_at ASC, id ASC`,
      )
      .all(...locationIds, sinceIso)
      .map(toReport);
  }

  return {
    insert: (r) => Number(stmt.insert.run({ ...r, isClosed: r.isClosed ? 1 : 0 }).lastInsertRowid),
    findById: (id) => toReport(stmt.byId.get(id)),
    updateDepth: (r) => stmt.updateDepth.run({ ...r, isClosed: r.isClosed ? 1 : 0 }),
    setLocation: (r) => stmt.setLocation.run(r),
    softDelete: (id, at) => stmt.softDelete.run(at, id).changes > 0,
    idsAtLocation: (locationId) => stmt.idsAtLocation.all(locationId).map((r) => r.id),
    countRecentByVolunteer: (volunteerId, sinceIso) => stmt.countRecentByVolunteer.get(volunteerId, sinceIso).n,
    list,
    recentForLocations,
    transaction: (fn) => db.transaction(fn)(),
  };
}

module.exports = { createReportRepository, toReport };
