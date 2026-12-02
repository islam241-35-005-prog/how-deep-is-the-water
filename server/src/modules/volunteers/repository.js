'use strict';
/** Data access for `volunteers` and `coordinators` (migrations 200, 210). */

const toVolunteer = (row) =>
  row && {
    id: row.id,
    name: row.name,
    phone: row.phone,
    homeAreaId: row.home_area_id,
    reportToken: row.report_token,
    active: row.active === 1,
    createdAt: row.created_at,
  };

const toCoordinator = (row) => row && { id: row.id, name: row.name, email: row.email, passwordHash: row.password_hash };

function createVolunteerRepository(db) {
  const stmt = {
    byId: db.prepare('SELECT * FROM volunteers WHERE id = ?'),
    byToken: db.prepare('SELECT * FROM volunteers WHERE report_token = ?'),
    listAll: db.prepare('SELECT * FROM volunteers ORDER BY active DESC, name COLLATE NOCASE'),
    listActive: db.prepare('SELECT * FROM volunteers WHERE active = 1 ORDER BY name COLLATE NOCASE'),
    insert: db.prepare(
      `INSERT INTO volunteers (name, phone, home_area_id, report_token, active)
       VALUES (@name, @phone, @homeAreaId, @reportToken, 1)`,
    ),
    update: db.prepare(
      `UPDATE volunteers SET name = @name, phone = @phone, home_area_id = @homeAreaId, active = @active
       WHERE id = @id`,
    ),
    setToken: db.prepare('UPDATE volunteers SET report_token = ? WHERE id = ?'),
    coordinatorByEmail: db.prepare('SELECT * FROM coordinators WHERE email = ?'),
    coordinatorById: db.prepare('SELECT * FROM coordinators WHERE id = ?'),
    insertCoordinator: db.prepare('INSERT INTO coordinators (name, email, password_hash) VALUES (?, ?, ?)'),
  };

  return {
    findById: (id) => toVolunteer(stmt.byId.get(id)),
    findByToken: (token) => toVolunteer(stmt.byToken.get(token)),
    list: ({ includeInactive = true } = {}) =>
      (includeInactive ? stmt.listAll : stmt.listActive).all().map(toVolunteer),
    insert: (v) => Number(stmt.insert.run(v).lastInsertRowid),
    update: (v) => stmt.update.run({ ...v, active: v.active ? 1 : 0 }),
    setToken: (id, token) => stmt.setToken.run(token, id),
    findCoordinatorByEmail: (email) => toCoordinator(stmt.coordinatorByEmail.get(email)),
    findCoordinatorById: (id) => toCoordinator(stmt.coordinatorById.get(id)),
    insertCoordinator: (name, email, hash) => Number(stmt.insertCoordinator.run(name, email, hash).lastInsertRowid),
  };
}

module.exports = { createVolunteerRepository };
