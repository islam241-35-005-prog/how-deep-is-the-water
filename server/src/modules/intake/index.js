'use strict';
/** Intake module - Member 1 (FR-01 .. FR-07, FR-10). */
const { createIntakeService } = require('./service');
const { createIntakeRouter } = require('./routes');

const instances = new WeakMap();

module.exports = {
  name: 'intake',
  init(ctx) {
    const service = createIntakeService(ctx);
    instances.set(ctx.services, service);
    // Public contract (docs/CONTRACTS.md): services.reports
    ctx.services.register('reports', service.contract);
  },
  createRouter(ctx) {
    return createIntakeRouter(ctx, instances.get(ctx.services));
  },
  getAdminService: (ctx) => instances.get(ctx.services),
};
