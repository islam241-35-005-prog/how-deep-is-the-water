'use strict';
const { EventEmitter } = require('events');

/**
 * In-process event bus. Event names and payloads are part of docs/CONTRACTS.md.
 * Only the intake module (Member 1) emits report.* events.
 */
const EVENTS = Object.freeze({
  REPORT_CREATED: 'report.created', // { reportId, locationId }
  REPORT_UPDATED: 'report.updated', // { reportId, locationId }
  REPORT_RELINKED: 'report.relinked', // { reportId, oldLocationId, newLocationId }
  REPORT_DELETED: 'report.deleted', // { reportId, locationId }
});

function createEventBus() {
  const emitter = new EventEmitter();
  emitter.setMaxListeners(50);
  return {
    emit(name, payload) {
      // Listener errors must never break the request that emitted the event.
      for (const listener of emitter.listeners(name)) {
        try {
          const r = listener(payload);
          if (r && typeof r.catch === 'function') r.catch((e) => console.error(`[eventBus] ${name}`, e));
        } catch (e) {
          console.error(`[eventBus] ${name}`, e);
        }
      }
    },
    on: (name, fn) => emitter.on(name, fn),
    off: (name, fn) => emitter.off(name, fn),
  };
}

module.exports = { createEventBus, EVENTS };
