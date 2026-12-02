'use strict';
/** Seed - Member 1: the coordinator account and a demo volunteer team. Idempotent. */
const volunteersModule = require('../src/modules/volunteers');

const VOLUNTEERS = [
  { name: 'Rahim Uddin', phone: '01710000001', homeAreaId: 1 },
  { name: 'Fatema Begum', phone: '01710000002', homeAreaId: 1 },
  { name: 'Karim Hossain', phone: '01710000003', homeAreaId: 2 },
  { name: 'Nasrin Akter', phone: '01710000004', homeAreaId: 2 },
  { name: 'Jamal Mia', phone: '01710000005', homeAreaId: 3 },
  { name: 'Sumaiya Islam', phone: '01710000006', homeAreaId: 3 },
];

module.exports = {
  name: 'volunteers_coordinator',
  run(ctx) {
    const svc = volunteersModule.getAdminService(ctx);
    const email = process.env.SEED_COORDINATOR_EMAIL || 'shahana@example.org';
    const password = process.env.SEED_COORDINATOR_PASSWORD || 'monsoon123';

    try {
      svc.createCoordinator({ name: 'Shahana', email, password });
      console.log(`  coordinator: ${email} / ${password}`);
    } catch {
      console.log(`  coordinator ${email} already exists`);
    }

    // Area ids 1-3 are expected from Member 2's seed; if their areas are not there yet, store none.
    const areaIds = new Set((ctx.services.get('locations')?.listAreas?.() || []).map((a) => a.id));
    const existing = new Set(svc.list().map((v) => v.name));
    for (const v of VOLUNTEERS) {
      if (existing.has(v.name)) continue;
      svc.create({ ...v, homeAreaId: areaIds.has(v.homeAreaId) ? v.homeAreaId : null });
    }
    console.log('  volunteer report links (open at http://localhost:5173):');
    for (const v of svc.list()) console.log(`    ${v.name.padEnd(16)} /r/${v.reportToken}`);
  },
};
