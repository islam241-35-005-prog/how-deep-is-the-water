import { describe, it, expect } from 'vitest';
import fakeMod from '../../src/modules/intake/service.fake.js';
import busMod from '../../src/shared/eventBus.js';
import schemas from '../../src/shared/schemas.js';

const { createFakeReportsService, sampleReport } = fakeMod;

describe('fake services.reports (for Member 2 / Member 3 tests)', () => {
  it('produces contract-valid reports', () => {
    expect(schemas.Report.safeParse(sampleReport()).success).toBe(true);
  });

  it('behaves like the real service', () => {
    const bus = busMod.createEventBus();
    const events = [];
    bus.on('report.relinked', (p) => events.push(p));
    bus.on('report.created', (p) => events.push(p));
    const svc = createFakeReportsService({
      eventBus: bus,
      reports: [
        sampleReport({ id: 1, locationId: 1, observedAt: '2026-07-01T10:00:00.000Z' }),
        sampleReport({ id: 2, locationId: 1, observedAt: '2026-07-01T09:00:00.000Z' }),
        sampleReport({ id: 3, locationId: null, locationStatus: 'unresolved' }),
        sampleReport({ id: 4, locationId: 1, parseStatus: 'needs_review' }),
        sampleReport({ id: 5, locationId: 1, deletedAt: '2026-07-01T10:30:00.000Z' }),
      ],
    });
    expect(svc.getRecentForLocations([1], '2026-07-01T00:00:00.000Z').map((r) => r.id)).toEqual([2, 1]);
    expect(svc.listUnresolved().map((r) => r.id)).toEqual([3]);
    expect(svc.relinkLocation(3, 2)).toMatchObject({ locationId: 2, locationStatus: 'manual' });
    expect(svc.moveAllReports(1, 2)).toBe(4);
    svc._add(sampleReport({ id: 6 }));
    expect(events).toHaveLength(6);
    expect(svc.get(99)).toBeNull();
    expect(() => svc.relinkLocation(99, 1)).toThrow();
  });
});
