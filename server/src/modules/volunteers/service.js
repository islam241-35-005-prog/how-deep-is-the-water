'use strict';
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { createVolunteerRepository } = require('./repository');
const { notFound, badRequest, conflict } = require('../../shared/errors');

const newToken = () => crypto.randomBytes(16).toString('base64url');

/**
 * Volunteer identity + coordinator accounts (FR-08, FR-09).
 * The subset { get, getByToken, list } is registered as `services.volunteers` (docs/CONTRACTS.md).
 */
function createVolunteerService({ db, services }) {
  const repo = createVolunteerRepository(db);

  /** home_area_id belongs to Member 2's areas table; validate only when their service is available. */
  function assertAreaExists(homeAreaId) {
    if (homeAreaId === null || homeAreaId === undefined) return;
    const locations = services.get('locations');
    if (!locations || typeof locations.listAreas !== 'function') return;
    const exists = locations.listAreas().some((a) => a.id === homeAreaId);
    if (!exists) throw badRequest('Validation failed', [{ field: 'homeAreaId', message: 'Unknown area' }]);
  }

  function getOrThrow(id) {
    const v = repo.findById(id);
    if (!v) throw notFound('Volunteer not found');
    return v;
  }

  return {
    get: (id) => repo.findById(id) || null,
    getByToken: (token) => (typeof token === 'string' && token ? repo.findByToken(token) || null : null),
    list: (opts) => repo.list(opts),

    create({ name, phone = null, homeAreaId = null }) {
      assertAreaExists(homeAreaId);
      const id = repo.insert({ name, phone, homeAreaId, reportToken: newToken() });
      return repo.findById(id);
    },

    update(id, patch) {
      const current = getOrThrow(id);
      const next = { ...current, ...patch };
      if (patch.homeAreaId !== undefined) assertAreaExists(patch.homeAreaId);
      repo.update({ id, name: next.name, phone: next.phone, homeAreaId: next.homeAreaId, active: next.active });
      return repo.findById(id);
    },

    /** Invalidates the old personal link and returns the volunteer with a new token. */
    regenerateToken(id) {
      getOrThrow(id);
      repo.setToken(id, newToken());
      return repo.findById(id);
    },

    // ---- coordinators -------------------------------------------------------------------
    createCoordinator({ name, email, password }) {
      if (repo.findCoordinatorByEmail(email)) throw conflict('A coordinator with this email already exists');
      const id = repo.insertCoordinator(name, email, bcrypt.hashSync(password, 10));
      const { passwordHash: _omit, ...publicFields } = repo.findCoordinatorById(id);
      return publicFields;
    },

    /** Returns the coordinator (without hash) or null when credentials are wrong. */
    authenticate(email, password) {
      const c = repo.findCoordinatorByEmail(email);
      if (!c || !bcrypt.compareSync(password, c.passwordHash)) return null;
      const { passwordHash: _omit, ...publicFields } = c;
      return publicFields;
    },

    getCoordinator(id) {
      const c = repo.findCoordinatorById(id);
      if (!c) return null;
      const { passwordHash: _omit, ...publicFields } = c;
      return publicFields;
    },
  };
}

module.exports = { createVolunteerService };
