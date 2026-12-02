import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import helpers from '../helpers/testApp.js';

const { buildTestApp } = helpers;

describe('auth', () => {
  let t;
  beforeEach(() => {
    t = buildTestApp();
  });

  it('logs in a coordinator and returns /auth/me', async () => {
    const login = await request(t.app).post('/api/auth/login').send({ email: 'SHAHANA@example.org', password: 'secret123' });
    expect(login.status).toBe(200);
    expect(login.body.coordinator).toMatchObject({ name: 'Shahana' });
    expect(login.body.coordinator.passwordHash).toBeUndefined();
    const me = await request(t.app).get('/api/auth/me').set('Authorization', `Bearer ${login.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.coordinator.email).toBe('shahana@example.org');
  });

  it('rejects wrong passwords and malformed bodies', async () => {
    expect((await request(t.app).post('/api/auth/login').send({ email: 'shahana@example.org', password: 'nope' })).status).toBe(401);
    const bad = await request(t.app).post('/api/auth/login').send({ email: 'not-an-email' });
    expect(bad.status).toBe(400);
    expect(bad.body.error.details.length).toBeGreaterThan(0);
  });

  it('rejects missing, malformed and forged tokens', async () => {
    expect((await request(t.app).get('/api/volunteers')).status).toBe(401);
    expect((await request(t.app).get('/api/volunteers').set('Authorization', 'Bearer abc')).status).toBe(401);
    expect((await request(t.app).get('/api/volunteers').set('Authorization', 'Token x')).status).toBe(401);
  });

  it('refuses duplicate coordinator emails', () => {
    expect(() => t.volunteers.createCoordinator({ name: 'X', email: 'shahana@example.org', password: 'pw' })).toThrow(/already exists/);
  });
});

describe('volunteer management', () => {
  let t;
  let auth;
  beforeEach(async () => {
    t = buildTestApp();
    auth = { Authorization: `Bearer ${await t.coordinatorToken()}` };
  });

  it('creates a volunteer with a personal report link', async () => {
    const res = await request(t.app).post('/api/volunteers').set(auth).send({ name: 'Karim', phone: '+8801711111111', homeAreaId: 2 });
    expect(res.status).toBe(201);
    expect(res.body.volunteer).toMatchObject({ name: 'Karim', homeAreaId: 2, active: true });
    expect(res.body.volunteer.reportLink).toBe(`/r/${res.body.volunteer.reportToken}`);
    expect(res.body.volunteer.reportToken.length).toBeGreaterThanOrEqual(20);
  });

  it('validates input, including unknown areas from the locations service', async () => {
    expect((await request(t.app).post('/api/volunteers').set(auth).send({ name: 'K' })).status).toBe(400);
    expect((await request(t.app).post('/api/volunteers').set(auth).send({ name: 'Karim', phone: 'abc' })).status).toBe(400);
    expect((await request(t.app).post('/api/volunteers').set(auth).send({ name: 'Karim', extra: 1 })).status).toBe(400);
    const area = await request(t.app).post('/api/volunteers').set(auth).send({ name: 'Karim', homeAreaId: 99 });
    expect(area.status).toBe(400);
    expect(area.body.error.details[0].field).toBe('homeAreaId');
  });

  it('accepts any area id when the locations service is not available yet', () => {
    const noLoc = buildTestApp({ locations: null });
    expect(noLoc.volunteers.create({ name: 'Karim', homeAreaId: 99 }).homeAreaId).toBe(99);
  });

  it('lists, gets, updates and deactivates', async () => {
    const list = await request(t.app).get('/api/volunteers').set(auth);
    expect(list.body.volunteers).toHaveLength(1);
    const id = list.body.volunteers[0].id;
    expect((await request(t.app).get(`/api/volunteers/${id}`).set(auth)).body.volunteer.name).toBe('Rahim');
    expect((await request(t.app).get('/api/volunteers/999').set(auth)).status).toBe(404);

    const upd = await request(t.app).patch(`/api/volunteers/${id}`).set(auth).send({ active: false, name: 'Rahim Uddin' });
    expect(upd.body.volunteer).toMatchObject({ active: false, name: 'Rahim Uddin' });
    const activeOnly = await request(t.app).get('/api/volunteers?includeInactive=false').set(auth);
    expect(activeOnly.body.volunteers).toHaveLength(0);
    expect((await request(t.app).patch(`/api/volunteers/${id}`).set(auth).send({})).status).toBe(400);
    expect((await request(t.app).patch('/api/volunteers/999').set(auth).send({ name: 'Xyz' })).status).toBe(404);
  });

  it('regenerating the link invalidates the old one', async () => {
    const oldToken = t.volunteer.reportToken;
    const res = await request(t.app).post(`/api/volunteers/${t.volunteer.id}/link`).set(auth);
    expect(res.body.volunteer.reportToken).not.toBe(oldToken);
    expect((await request(t.app).get('/api/volunteers/me').set('X-Report-Token', oldToken)).status).toBe(401);
    const me = await request(t.app).get('/api/volunteers/me').set('X-Report-Token', res.body.volunteer.reportToken);
    expect(me.body.volunteer).toEqual({ id: t.volunteer.id, name: 'Rahim', homeAreaId: 1 });
  });
});

describe('services.volunteers contract', () => {
  it('exposes get, getByToken and list only', () => {
    const t = buildTestApp();
    const svc = t.ctx.services.get('volunteers');
    expect(Object.keys(svc).sort()).toEqual(['get', 'getByToken', 'list']);
    expect(svc.get(t.volunteer.id).name).toBe('Rahim');
    expect(svc.get(999)).toBeNull();
    expect(svc.getByToken('')).toBeNull();
    expect(svc.getByToken(undefined)).toBeNull();
    expect(svc.list()).toHaveLength(1);
  });
});
