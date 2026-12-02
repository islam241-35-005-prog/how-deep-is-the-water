'use strict';
/**
 * Test helpers for Member 1's modules. Builds an app with only intake + volunteers loaded, an
 * in-memory DB with only the 2xx migrations, a fixed clock and a stand-in for Member 2's
 * services.locations (theirs is not available to this branch).
 */
const request = require('supertest');
const { openDatabase, migrate } = require('../../src/shared/db');
const { createApp } = require('../../src/app');
const { createFixedClock } = require('../../src/shared/clock');
const volunteersModule = require('../../src/modules/volunteers');
const intakeModule = require('../../src/modules/intake');

const NOW = '2026-07-01T12:00:00.000Z';

/** Minimal stand-in for services.locations implementing the documented contract. */
function createStubLocations({ areas = [{ id: 1, name: 'Mirpur 10' }, { id: 2, name: 'Kazipara' }] } = {}) {
  const calls = [];
  const known = [
    { id: 10, name: 'Mirpur Govt. Primary School', words: ['school'], areaId: 1 },
    { id: 12, name: 'Baitul Aman Mosque', words: ['mosque'], areaId: 1 },
    { id: 20, name: 'Road 10', words: ['road 10', 'rd 10'], areaId: 1 },
  ];
  return {
    calls,
    resolve(text, opts = {}) {
      calls.push({ text, ...opts });
      const hay = `${opts.locationText || ''} ${text}`.toLowerCase();
      const hit = known.find((l) => l.words.some((w) => hay.includes(w)));
      if (hit) {
        return { status: 'resolved', locationId: hit.id, confidence: 0.9, matchedPhrase: hit.words[0], method: 'alias', candidates: [{ locationId: hit.id, name: hit.name, score: 0.9 }] };
      }
      return { status: 'unresolved', locationId: null, confidence: 0, matchedPhrase: null, method: 'none', candidates: [] };
    },
    get: (id) => known.find((l) => l.id === id) || null,
    getGroupId: (id) => id,
    listByArea: (areaId) => known.filter((l) => l.areaId === areaId),
    listAreas: () => areas,
  };
}

function buildTestApp({ locations = createStubLocations(), now = NOW } = {}) {
  const db = openDatabase(':memory:');
  migrate(db, { only: (f) => f.startsWith('2') });
  const clock = createFixedClock(now);
  const services = locations ? { locations } : {};
  const { app, ctx } = createApp({ db, clock, modules: ['volunteers', 'intake'], services });
  const volunteers = volunteersModule.getAdminService(ctx);
  const intake = intakeModule.getAdminService(ctx);

  const coordinator = volunteers.createCoordinator({ name: 'Shahana', email: 'shahana@example.org', password: 'secret123' });
  const volunteer = volunteers.create({ name: 'Rahim', phone: '01700000000', homeAreaId: 1 });

  async function coordinatorToken() {
    const res = await request(app).post('/api/auth/login').send({ email: 'shahana@example.org', password: 'secret123' });
    return res.body.token;
  }

  const events = [];
  for (const name of ['report.created', 'report.updated', 'report.relinked', 'report.deleted']) {
    ctx.eventBus.on(name, (payload) => events.push({ name, payload }));
  }

  return { app, ctx, db, clock, volunteers, intake, coordinator, volunteer, coordinatorToken, events, locations };
}

module.exports = { buildTestApp, createStubLocations, NOW };
