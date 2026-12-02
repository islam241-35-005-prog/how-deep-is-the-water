import { describe, it, expect, vi } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';
import severity from '../../src/shared/severity.js';
import eventBusMod from '../../src/shared/eventBus.js';
import registryMod from '../../src/shared/serviceRegistry.js';
import dbMod from '../../src/shared/db.js';
import appMod from '../../src/app.js';
import clockMod from '../../src/shared/clock.js';

const { severityFromDepth, passabilityFromSeverity, severityLabel } = severity;

describe('severity scale', () => {
  it.each([
    [0, 0],
    [1, 1],
    [10, 1],
    [15, 1],
    [16, 2],
    [35, 2],
    [36, 3],
    [45, 3],
    [55, 3],
    [56, 4],
    [100, 4],
    [101, 5],
    [300, 5],
  ])('%i cm -> severity %i', (cm, sev) => expect(severityFromDepth(cm)).toBe(sev));

  it('handles null and NaN', () => {
    expect(severityFromDepth(null)).toBeNull();
    expect(severityFromDepth(undefined)).toBeNull();
    expect(severityFromDepth(NaN)).toBeNull();
  });

  it('maps passability and labels', () => {
    expect(passabilityFromSeverity(2)).toBe('passable');
    expect(passabilityFromSeverity(3)).toBe('difficult');
    expect(passabilityFromSeverity(4)).toBe('impassable');
    expect(passabilityFromSeverity(null)).toBeNull();
    expect(severityLabel(3)).toBe('Knee');
    expect(severityLabel(null)).toBe('Unknown');
  });
});

describe('eventBus', () => {
  it('delivers payloads and isolates listener errors', () => {
    const bus = eventBusMod.createEventBus();
    const good = vi.fn();
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    bus.on('report.created', () => {
      throw new Error('boom');
    });
    bus.on('report.created', good);
    bus.emit('report.created', { reportId: 1 });
    expect(good).toHaveBeenCalledWith({ reportId: 1 });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('serviceRegistry', () => {
  it('registers, gets and rejects duplicates', () => {
    const r = registryMod.createServiceRegistry();
    r.register('a', { x: 1 });
    expect(r.get('a').x).toBe(1);
    expect(r.get('missing')).toBeUndefined();
    expect(() => r.register('a', {})).toThrow();
    expect(() => r.require('missing')).toThrow(/not registered/);
  });
});

describe('db.migrate', () => {
  it('applies each migration once, in order', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-'));
    fs.writeFileSync(path.join(dir, '200_b.sql'), 'CREATE TABLE b (id INTEGER);');
    fs.writeFileSync(path.join(dir, '100_a.sql'), 'CREATE TABLE a (id INTEGER);');
    const db = dbMod.openDatabase(':memory:');
    expect(dbMod.migrate(db, { dir })).toEqual(['100_a.sql', '200_b.sql']);
    expect(dbMod.migrate(db, { dir })).toEqual([]);
    db.close();
  });
});

describe('clock', () => {
  it('fixed clock can advance', () => {
    const c = clockMod.createFixedClock('2026-07-01T10:00:00Z');
    c.advanceMinutes(90);
    expect(c.now().toISOString()).toBe('2026-07-01T11:30:00.000Z');
  });
});

describe('app', () => {
  it('auto-loads modules and serves /api/health', async () => {
    const db = dbMod.openDatabase(':memory:');
    dbMod.migrate(db);
    const { app } = appMod.createApp({ db });
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.modules).toEqual(expect.arrayContaining(['intake', 'volunteers', 'locations', 'status']));
    const missing = await request(app).get('/api/nope');
    expect(missing.status).toBe(404);
  });
});
