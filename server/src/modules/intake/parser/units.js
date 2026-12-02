'use strict';
/**
 * Step 2 of the depth parser: explicit measurements ("1.5 ft", "6 in", "30-40 cm", "5 ft 2 in", "1 haat").
 * Input must already be normalized (see normalizer.js). All results are in centimetres.
 */

const CM_PER_UNIT = {
  ft: 30.48, feet: 30.48, foot: 30.48, fut: 30.48,
  in: 2.54, inch: 2.54, inches: 2.54, inchi: 2.54,
  cm: 1, centimeter: 1, centimeters: 1, centimetre: 1, centimetres: 1,
  mm: 0.1,
  m: 100, meter: 100, meters: 100, metre: 100, metres: 100,
  haat: 45.72, hat: 45.72, // Bangla "haat" (forearm length), ~1.5 ft
};

const NUM = '(\\d+(?:\\.\\d+)?)';
// "in" is only a unit when it is not the start of a phrase like "in front of", "in the lane".
const UNIT =
  '(feet|foot|ft|fut|inches|inchi|inch|in(?!\\s+(?:front|the|a|an|my|our|this|that|from|near|road|lane|area|para|mohalla)\\b)|' +
  'centimeters?|centimetres?|cm|mm|meters?|metres?|m|haat|hat)';
const DISTANCE_AFTER = /^\s*(?:away|from|ahead|before|after|down|up the road|past|further|north|south|east|west|off|long|wide|walk)\b/;

const COMPOUND_RE = new RegExp(`${NUM}\\s*(?:ft|feet|foot)\\s*(?:and\\s*)?${NUM}\\s*(?:in|inch|inches)\\b`, 'g');
const MEASURE_RE = new RegExp(`${NUM}(?:\\s*(?:-|to|or)\\s*${NUM})?\\s*${UNIT}(?![a-z])`, 'g');

const HEDGES = [
  { re: /(?:about|around|approx(?:imately|\.)?|roughly|maybe|probably|~|ca\.?|prai|pray|almost about)\s*$/, kind: 'about' },
  { re: /(?:almost|nearly|close to|just under|just below)\s*$/, kind: 'almost' },
  { re: /(?:more than|over|above|at least|atleast|minimum|min\.?|beyond|greater than|>)\s*$/, kind: 'atLeast' },
  { re: /(?:less than|under|below|not more than|max(?:imum)?|at most|<)\s*$/, kind: 'atMost' },
];

const round1 = (n) => Math.round(n * 10) / 10;

function detectHedge(before) {
  const window = before.slice(-24);
  for (const h of HEDGES) if (h.re.test(window)) return h.kind;
  return null;
}

function applyHedge(point, min, max, hedge) {
  switch (hedge) {
    case 'about':
      return { point, min: Math.min(min, point * 0.9), max: Math.max(max, point * 1.1), factor: 0.95 };
    case 'almost':
      return { point: point * 0.95, min: point * 0.85, max: point, factor: 0.95 };
    case 'atLeast':
      return { point: point * 1.1, min: point, max: point * 1.3, factor: 0.9 };
    case 'atMost':
      return { point: point * 0.9, min: point * 0.7, max: point, factor: 0.9 };
    default:
      return { point, min, max, factor: 1 };
  }
}

/** Plausible flood depth window; anything outside is probably a distance, a road number, etc. */
const MAX_PLAUSIBLE_CM = 300;

/**
 * @param {string} text normalized text
 * @returns {null | {depthCm:number, minCm:number, maxCm:number, unit:string, hedge:string|null,
 *                   confidenceFactor:number, matchedText:string, index:number}}
 */
function extractMeasurement(text) {
  const candidates = [];

  for (const m of text.matchAll(COMPOUND_RE)) {
    const cm = Number(m[1]) * 30.48 + Number(m[2]) * 2.54;
    candidates.push({ index: m.index, end: m.index + m[0].length, cm, cm2: null, unit: 'ft', matchedText: m[0] });
  }
  for (const m of text.matchAll(MEASURE_RE)) {
    const inCompound = candidates.some((c) => m.index >= c.index && m.index < c.end);
    if (inCompound) continue;
    const unit = m[3];
    const factor = CM_PER_UNIT[unit];
    if (!factor) continue;
    const a = Number(m[1]) * factor;
    const b = m[2] !== undefined ? Number(m[2]) * factor : null;
    candidates.push({ index: m.index, end: m.index + m[0].length, cm: a, cm2: b, unit, matchedText: m[0] });
  }

  for (const c of candidates.sort((x, y) => x.index - y.index)) {
    const after = text.slice(c.end);
    if (DISTANCE_AFTER.test(after)) continue; // "100 m from the mosque"
    const lo = c.cm2 === null ? c.cm : Math.min(c.cm, c.cm2);
    const hi = c.cm2 === null ? c.cm : Math.max(c.cm, c.cm2);
    if (hi <= 0 || hi > MAX_PLAUSIBLE_CM) continue;

    const hedge = c.cm2 === null ? detectHedge(text.slice(0, c.index)) : null;
    const base = c.cm2 === null ? c.cm : (lo + hi) / 2;
    const h = applyHedge(base, lo, hi, hedge);
    return {
      depthCm: round1(h.point),
      minCm: round1(h.min),
      maxCm: round1(h.max),
      unit: c.unit,
      hedge: c.cm2 === null ? hedge : 'range',
      confidenceFactor: c.cm2 === null ? h.factor : 0.95,
      matchedText: c.matchedText.trim(),
      index: c.index,
    };
  }
  return null;
}

module.exports = { extractMeasurement, CM_PER_UNIT, MAX_PLAUSIBLE_CM };
