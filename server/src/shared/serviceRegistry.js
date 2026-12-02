'use strict';

/**
 * Cross-module service registry. A module registers its public service in init();
 * consumers look it up lazily at call time (so registration order does not matter).
 * Registered names (docs/CONTRACTS.md): reports, volunteers (M1), locations (M2), status (M3).
 */
function createServiceRegistry() {
  const services = new Map();
  return {
    register(name, impl) {
      if (services.has(name)) throw new Error(`Service "${name}" already registered`);
      services.set(name, impl);
    },
    /** Returns the service or undefined if the owning module has not registered it (yet). */
    get(name) {
      return services.get(name);
    },
    has(name) {
      return services.has(name);
    },
    /** Throws if missing - use only for services that are hard requirements. */
    require(name) {
      const s = services.get(name);
      if (!s) throw new Error(`Required service "${name}" is not registered`);
      return s;
    },
  };
}

module.exports = { createServiceRegistry };
