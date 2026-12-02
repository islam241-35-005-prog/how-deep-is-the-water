'use strict';
/** Volunteers module - Member 1 (FR-08, FR-09). */
const { createVolunteerService } = require('./service');
const { createVolunteerRouter } = require('./routes');

// One full service per app instance (tests create many apps); only the contract subset is public.
const instances = new WeakMap();

module.exports = {
  name: 'volunteers',
  init(ctx) {
    const service = createVolunteerService(ctx);
    instances.set(ctx.services, service);
    // Public contract (docs/CONTRACTS.md): get, getByToken, list.
    ctx.services.register('volunteers', { get: service.get, getByToken: service.getByToken, list: service.list });
  },
  createRouter(ctx) {
    return createVolunteerRouter(ctx, instances.get(ctx.services));
  },
  /** Full service for this module's own scripts (seed) and tests. */
  getAdminService: (ctx) => instances.get(ctx.services),
};
