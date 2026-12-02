'use strict';
/**
 * Shared severity scale (docs/CONTRACTS.md). Keep in sync with client/src/shared/severity.js.
 *
 *  sev | depth (cm)         | label            | passability
 *   0  | 0                  | Dry              | passable
 *   1  | 1-15               | Ankle            | passable
 *   2  | 16-35              | Shin             | passable (rickshaw OK)
 *   3  | 36-55              | Knee             | difficult
 *   4  | 56-100             | Waist            | impassable (vehicles)
 *   5  | >100 or closed     | Dangerous/closed | impassable
 */
const SEVERITY_LEVELS = Object.freeze([
  { level: 0, label: 'Dry', maxCm: 0, passability: 'passable' },
  { level: 1, label: 'Ankle', maxCm: 15, passability: 'passable' },
  { level: 2, label: 'Shin', maxCm: 35, passability: 'passable' },
  { level: 3, label: 'Knee', maxCm: 55, passability: 'difficult' },
  { level: 4, label: 'Waist', maxCm: 100, passability: 'impassable' },
  { level: 5, label: 'Dangerous / closed', maxCm: Infinity, passability: 'impassable' },
]);

const PASSABILITY = Object.freeze(['passable', 'difficult', 'impassable']);

function severityFromDepth(depthCm) {
  if (depthCm === null || depthCm === undefined || Number.isNaN(depthCm)) return null;
  if (depthCm <= 0) return 0;
  // Round to whole cm so 15.4 -> 1 and 35.6 -> 3 behave predictably.
  const d = Math.round(depthCm);
  for (const s of SEVERITY_LEVELS) if (d <= s.maxCm) return s.level;
  return 5;
}

function passabilityFromSeverity(severity) {
  if (severity === null || severity === undefined) return null;
  return SEVERITY_LEVELS[severity].passability;
}

function severityLabel(severity) {
  return severity === null || severity === undefined ? 'Unknown' : SEVERITY_LEVELS[severity].label;
}

module.exports = { SEVERITY_LEVELS, PASSABILITY, severityFromDepth, passabilityFromSeverity, severityLabel };
