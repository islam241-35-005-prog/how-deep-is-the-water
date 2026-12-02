import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import helpers from '../helpers/testApp.js';
import schemas from '../../src/shared/schemas.js';

const { buildTestApp, createStubLocations } = helpers;

describe('POST /api/reports (volunteer link)', () => {
  let t;
  let vol;
  beforeEach(() => {
    t = buildTestApp();
    vol = { 'X-Report-Token': t.volunteer.reportToken };
  });

  it('parses, resolves the location, stores and emits report.created', async () => {
    const res = await request(t.app).post('/api/reports').set(vol).send({ text: 'About 1.5 feet in front of the mosque' });
    expect(res.status).toBe(201);
    expect(res.body.report).toMatchObject({
      volunteerId: t.volunteer.id,
      severity: 3,
      parseStatus: 'parsed',
      locationId: 12,
      locationStatus: 'resolved',
      observedAt: '2026-07-01T12:00:00.000Z',
    });
    expect(schemas.Report.safeParse(res.body.report).success).toBe(true);
    expect(t.events).toEqual([{ name: 'report.created', payload: { reportId: res.body.report.id, locationId: 12 } }]);
    // the volunteer's home area is passed to Member 2's resolver as a hint
    expect(t.locations.calls[0]).toMatchObject({ areaHint: 1, locationText: null });
  });

  it('passes locationText and GPS to the resolver', async () => {
    const res = await request(t.app)
      .post('/api/reports')
      .set(vol)
      .send({ text: 'Water up to my ankles', locationText: 'Road 10', lat: 23.8, lng: 90.36 });
    expect(res.body.report).toMatchObject({ severity: 1, locationId: 20, lat: 23.8, lng: 90.36, locationText: 'Road 10' });
    expect(t.locations.calls[0]).toMatchObject({ locationText: 'Road 10', lat: 23.8, lng: 90.36 });
  });

  it('stores unparseable text for review instead of rejecting it', async () => {
    const res = await request(t.app).post('/api/reports').set(vol).send({ text: 'help!!' });
    expect(res.status).toBe(201);
    expect(res.body.report).toMatchObject({ parseStatus: 'needs_review', severity: null, locationStatus: 'unresolved' });
  });

  it('keeps the report when the locations service is missing, throws, or breaks the contract', async () => {
    const missing = buildTestApp({ locations: null });
    const a = await request(missing.app).post('/api/reports').set('X-Report-Token', missing.volunteer.reportToken).send({ text: 'knee deep near the school' });
    expect(a.body.report).toMatchObject({ locationStatus: 'unresolved', locationId: null, severity: 3 });

    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const throwing = buildTestApp({ locations: { ...createStubLocations(), resolve: () => { throw new Error('boom'); } } });
    const b = await request(throwing.app).post('/api/reports').set('X-Report-Token', throwing.volunteer.reportToken).send({ text: 'knee deep' });
    expect(b.status).toBe(201);
    expect(b.body.report.locationStatus).toBe('unresolved');

    const invalid = buildTestApp({ locations: { ...createStubLocations(), resolve: () => ({ status: 'yes' }) } });
    const c = await request(invalid.app).post('/api/reports').set('X-Report-Token', invalid.volunteer.reportToken).send({ text: 'knee deep' });
    expect(c.body.report.locationStatus).toBe('unresolved');
    spy.mockRestore();
    warn.mockRestore();
  });

  it('stores ambiguous resolutions without a location id', async () => {
    const ambiguous = buildTestApp({
      locations: {
        ...createStubLocations(),
        resolve: () => ({ status: 'ambiguous', locationId: 10, confidence: 0.6, matchedPhrase: 'school', method: 'fuzzy', candidates: [] }),
      },
    });
    const res = await request(ambiguous.app).post('/api/reports').set('X-Report-Token', ambiguous.volunteer.reportToken).send({ text: 'knee deep near the school' });
    expect(res.body.report).toMatchObject({ locationStatus: 'ambiguous', locationId: null, locationConfidence: 0.6 });
  });

  it('rejects bad tokens and inactive volunteers', async () => {
    expect((await request(t.app).post('/api/reports').send({ text: 'knee deep' })).status).toBe(401);
    expect((await request(t.app).post('/api/reports').set('X-Report-Token', 'nope').send({ text: 'knee deep' })).status).toBe(401);
    t.volunteers.update(t.volunteer.id, { active: false });
    const res = await request(t.app).post('/api/reports').set(vol).send({ text: 'knee deep' });
    expect(res.status).toBe(401);
    expect(res.body.error.message).toMatch(/deactivated/);
  });

  it.each([
    [{}, 'text'],
    [{ text: 'x' }, 'text'],
    [{ text: 'a'.repeat(1001) }, 'text'],
    [{ text: 'knee deep', lat: 23.8 }, 'lat'],
    [{ text: 'knee deep', lat: 123, lng: 90 }, 'lat'],
    [{ text: 'knee deep', observedAt: 'yesterday' }, 'observedAt'],
    [{ text: 'knee deep', observedAt: '2026-07-01T13:00:00Z' }, 'observedAt'],
    [{ text: 'knee deep', observedAt: '2026-06-29T12:00:00Z' }, 'observedAt'],
  ])('validates %j', async (body, field) => {
    const res = await request(t.app).post('/api/reports').set(vol).send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.field)).toContain(field);
  });

  it('accepts a past observation time within 24 hours and blank location text', async () => {
    const res = await request(t.app).post('/api/reports').set(vol).send({ text: 'knee deep', observedAt: '2026-07-01T10:30:00+00:00', locationText: '  ' });
    expect(res.body.report).toMatchObject({ observedAt: '2026-07-01T10:30:00.000Z', locationText: null });
  });

  it('rejects malformed JSON', async () => {
    const res = await request(t.app).post('/api/reports').set(vol).set('Content-Type', 'application/json').send('{"text":');
    expect(res.status).toBe(400);
  });

  it('rate-limits floods of reports from one volunteer', async () => {
    for (let i = 0; i < 20; i++) t.intake.submit(t.volunteer, { text: 'knee deep' });
    const res = await request(t.app).post('/api/reports').set(vol).send({ text: 'knee deep' });
    expect(res.status).toBe(429);
  });

  it('lists the volunteer\'s own reports', async () => {
    await request(t.app).post('/api/reports').set(vol).send({ text: 'knee deep near the school' });
    const res = await request(t.app).get('/api/reports/mine').set(vol);
    expect(res.body.reports).toHaveLength(1);
    expect(res.body.reports[0]).toMatchObject({ locationName: 'Mirpur Govt. Primary School' });
    expect(res.body.reports[0].volunteerName).toBeUndefined();
  });
});

describe('POST /api/parse/preview', () => {
  it('returns a ParsedDepth for volunteers and coordinators', async () => {
    const t = buildTestApp();
    const v = await request(t.app).post('/api/parse/preview').set('X-Report-Token', t.volunteer.reportToken).send({ text: 'knee deep' });
    expect(v.body.parsed).toMatchObject({ severity: 3, status: 'parsed' });
    expect(v.body.parsed.explanation).toMatch(/Knee/);
    const c = await request(t.app).post('/api/parse/preview').set('Authorization', `Bearer ${await t.coordinatorToken()}`).send({});
    expect(c.body.parsed.status).toBe('needs_review');
    expect((await request(t.app).post('/api/parse/preview').send({ text: 'x' })).status).toBe(401);
    expect(t.events).toEqual([]);
  });
});

describe('coordinator report management', () => {
  let t;
  let auth;
  beforeEach(async () => {
    t = buildTestApp();
    auth = { Authorization: `Bearer ${await t.coordinatorToken()}` };
    t.intake.submit(t.volunteer, { text: 'knee deep near the school', observedAt: '2026-07-01T09:00:00Z' });
    t.intake.submit(t.volunteer, { text: 'asdf' });
    t.intake.submit(t.volunteer, { text: 'ankle deep on road 10', observedAt: '2026-07-01T11:00:00Z' });
    t.events.length = 0;
  });

  it('lists with filters, names and pagination', async () => {
    const all = await request(t.app).get('/api/reports').set(auth);
    expect(all.body.total).toBe(3);
    expect(all.body.items[0].rawText).toBe('asdf'); // newest first
    expect(all.body.items[2]).toMatchObject({ volunteerName: 'Rahim', locationName: 'Mirpur Govt. Primary School' });

    const byLoc = await request(t.app).get('/api/reports?locationId=20').set(auth);
    expect(byLoc.body.items.map((r) => r.rawText)).toEqual(['ankle deep on road 10']);
    const review = await request(t.app).get('/api/reports?parseStatus=needs_review').set(auth);
    expect(review.body.total).toBe(1);
    const since = await request(t.app).get('/api/reports?from=2026-07-01T10:00:00Z').set(auth);
    expect(since.body.total).toBe(2);
    const paged = await request(t.app).get('/api/reports?page=2&pageSize=2').set(auth);
    expect(paged.body).toMatchObject({ total: 3, page: 2, pageSize: 2 });
    expect(paged.body.items).toHaveLength(1);
    expect((await request(t.app).get('/api/reports?parseStatus=bogus').set(auth)).status).toBe(400);
    expect((await request(t.app).get('/api/reports')).status).toBe(401);
  });

  it('gets one report and 404s on unknown ids', async () => {
    const id = (await request(t.app).get('/api/reports').set(auth)).body.items[0].id;
    expect((await request(t.app).get(`/api/reports/${id}`).set(auth)).body.report.id).toBe(id);
    expect((await request(t.app).get('/api/reports/9999').set(auth)).status).toBe(404);
    expect((await request(t.app).get('/api/reports/abc').set(auth)).status).toBe(400);
  });

  it('review queue + manual depth correction (FR-07)', async () => {
    const queue = await request(t.app).get('/api/review/parsing').set(auth);
    expect(queue.body.items).toHaveLength(1);
    const id = queue.body.items[0].id;

    const res = await request(t.app).patch(`/api/reports/${id}/depth`).set(auth).send({ depthCm: 50 });
    expect(res.body.report).toMatchObject({ depthCm: 50, severity: 3, passability: 'difficult', parseStatus: 'manual', parseConfidence: 1, parseRule: 'manual' });
    expect(t.events).toEqual([{ name: 'report.updated', payload: { reportId: id, locationId: null } }]);
    expect((await request(t.app).get('/api/review/parsing').set(auth)).body.items).toHaveLength(0);
  });

  it('manual correction by severity only, by closure, and rejects inconsistent input', async () => {
    const id = (await request(t.app).get('/api/review/parsing').set(auth)).body.items[0].id;
    const sev = await request(t.app).patch(`/api/reports/${id}/depth`).set(auth).send({ severity: 4 });
    expect(sev.body.report).toMatchObject({ severity: 4, depthCm: null, depthMinCm: 56, depthMaxCm: 100 });
    const closed = await request(t.app).patch(`/api/reports/${id}/depth`).set(auth).send({ isClosed: true });
    expect(closed.body.report).toMatchObject({ severity: 5, isClosed: true, passability: 'impassable', depthMinCm: 60 });
    expect((await request(t.app).patch(`/api/reports/${id}/depth`).set(auth).send({ depthCm: 10, severity: 4 })).status).toBe(400);
    expect((await request(t.app).patch(`/api/reports/${id}/depth`).set(auth).send({})).status).toBe(400);
    expect((await request(t.app).patch(`/api/reports/${id}/depth`).set(auth).send({ depthCm: 999 })).status).toBe(400);
  });

  it('soft-deletes and emits report.deleted', async () => {
    const id = (await request(t.app).get('/api/reports?locationId=20').set(auth)).body.items[0].id;
    expect((await request(t.app).delete(`/api/reports/${id}`).set(auth)).status).toBe(204);
    expect(t.events).toEqual([{ name: 'report.deleted', payload: { reportId: id, locationId: 20 } }]);
    expect((await request(t.app).get(`/api/reports/${id}`).set(auth)).status).toBe(404);
    expect((await request(t.app).delete(`/api/reports/${id}`).set(auth)).status).toBe(404);
    expect((await request(t.app).get('/api/reports?includeDeleted=true').set(auth)).body.total).toBe(3);
  });
});

describe('services.reports contract (used by Member 2 and Member 3)', () => {
  let t;
  let reports;
  beforeEach(() => {
    t = buildTestApp();
    reports = t.ctx.services.get('reports');
    t.intake.submit(t.volunteer, { text: 'knee deep near the school', observedAt: '2026-07-01T09:00:00Z' });
    t.intake.submit(t.volunteer, { text: 'ankle deep near the school', observedAt: '2026-07-01T11:00:00Z' });
    t.intake.submit(t.volunteer, { text: 'asdf near the school' });
    t.intake.submit(t.volunteer, { text: 'knee deep somewhere' });
    t.events.length = 0;
  });

  it('getRecentForLocations returns understood, non-deleted reports oldest first', () => {
    const recent = reports.getRecentForLocations([10], '2026-07-01T08:00:00.000Z');
    expect(recent.map((r) => r.rawText)).toEqual(['knee deep near the school', 'ankle deep near the school']);
    expect(reports.getRecentForLocations([10], '2026-07-01T10:00:00.000Z')).toHaveLength(1);
    expect(reports.getRecentForLocations([], '2026-07-01T00:00:00.000Z')).toEqual([]);
    for (const r of recent) expect(schemas.Report.safeParse(r).success).toBe(true);
    expect(() => reports.getRecentForLocations(10, 'x')).toThrow(TypeError);
  });

  it('listUnresolved, relinkLocation emit report.relinked', () => {
    const unresolved = reports.listUnresolved();
    expect(unresolved.map((r) => r.rawText)).toEqual(['knee deep somewhere']);
    const updated = reports.relinkLocation(unresolved[0].id, 20, 1);
    expect(updated).toMatchObject({ locationId: 20, locationStatus: 'manual', locationConfidence: 1 });
    expect(t.events).toEqual([{ name: 'report.relinked', payload: { reportId: unresolved[0].id, oldLocationId: null, newLocationId: 20 } }]);
    expect(reports.listUnresolved()).toHaveLength(0);
    expect(() => reports.relinkLocation(9999, 20)).toThrow(/not found/i);
    expect(() => reports.relinkLocation(unresolved[0].id, 0)).toThrow();
  });

  it('moveAllReports moves every report and emits one event per report', () => {
    expect(reports.moveAllReports(10, 20)).toBe(3);
    expect(t.events.filter((e) => e.name === 'report.relinked')).toHaveLength(3);
    expect(reports.getRecentForLocations([20], '2026-07-01T00:00:00.000Z')).toHaveLength(2);
    expect(reports.moveAllReports(10, 20)).toBe(0);
  });
});
