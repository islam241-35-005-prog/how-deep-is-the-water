'use strict';
/**
 * Injectable clock. Production code calls clock.now(); tests replace it with createFixedClock().
 * Contract: always returns a Date.
 */
function createSystemClock() {
  return { now: () => new Date() };
}

function createFixedClock(isoOrDate) {
  let current = new Date(isoOrDate);
  return {
    now: () => new Date(current.getTime()),
    set: (d) => {
      current = new Date(d);
    },
    advanceMinutes: (m) => {
      current = new Date(current.getTime() + m * 60000);
    },
  };
}

module.exports = { createSystemClock, createFixedClock };
