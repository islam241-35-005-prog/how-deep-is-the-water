'use strict';
/**
 * Depth parser (FR-02 .. FR-05). Pure function: free text -> ParsedDepth (docs/CONTRACTS.md).
 *
 * Pipeline: normalize -> explicit measurement -> lexicon phrases (body / vehicle / closure / dry / vague)
 *           -> pick the strongest signal -> cross-check the others -> severity, passability, confidence.
 *
 * Signal priority: explicit measurement > body reference > closure > vehicle > dry > vague.
 * A closure phrase always sets isClosed = true and severity 5, even when a depth is also given.
 */
const { normalize } = require('./normalizer');
const { extractMeasurement } = require('./units');
const { LEXICON, BODY_MODIFIERS } = require('./lexicon');
const { severityFromDepth, passabilityFromSeverity, severityLabel } = require('../../../shared/severity');

const KIND_PRIORITY = { explicit: 6, body: 5, closure: 4, vehicle: 3, dry: 2, vague: 1 };
const REVIEW_THRESHOLD = 0.4;
const MAX_TEXT_LENGTH = 1000;

const round1 = (n) => (n === null || n === undefined ? null : Math.round(n * 10) / 10);
const clamp01 = (n) => Math.max(0, Math.min(1, n));

function applyBodyModifier(text, index, entry) {
  const before = text.slice(Math.max(0, index - 30), index);
  for (const mod of BODY_MODIFIERS) {
    if (!mod.re.test(before)) continue;
    if (mod.kind === 'above') {
      const min = entry.maxCm;
      const max = entry.maxCm + 20;
      return { min, max, point: (min + max) / 2, modifier: 'above', factor: 0.95 };
    }
    const max = entry.minCm;
    const min = Math.max(0, entry.minCm - 20);
    return { min, max, point: Math.max(1, (min + max) / 2), modifier: 'below', factor: 0.9 };
  }
  return { min: entry.minCm, max: entry.maxCm, point: entry.pointCm, modifier: null, factor: 1 };
}

/** Collect at most one signal per lexicon kind (first matching entry wins inside a kind). */
function collectSignals(text) {
  const signals = [];
  const measurement = extractMeasurement(text);
  if (measurement) {
    signals.push({
      kind: 'explicit',
      rule: `unit:${measurement.unit}${measurement.hedge ? `:${measurement.hedge}` : ''}`,
      pointCm: measurement.depthCm,
      minCm: measurement.minCm,
      maxCm: measurement.maxCm,
      confidence: 0.95 * measurement.confidenceFactor,
      matched: measurement.matchedText,
    });
  }

  const seenKinds = new Set();
  for (const entry of LEXICON) {
    if (seenKinds.has(entry.kind)) continue;
    const m = entry.re.exec(text);
    if (!m) continue;
    seenKinds.add(entry.kind);
    if (entry.kind === 'body') {
      const mod = applyBodyModifier(text, m.index, entry);
      signals.push({
        kind: 'body',
        rule: mod.modifier ? `${entry.id}:${mod.modifier}` : entry.id,
        pointCm: mod.point,
        minCm: mod.min,
        maxCm: mod.max,
        confidence: entry.confidence * mod.factor,
        matched: m[0],
      });
    } else {
      signals.push({
        kind: entry.kind,
        rule: entry.id,
        pointCm: entry.pointCm,
        minCm: entry.minCm,
        maxCm: entry.maxCm,
        confidence: entry.confidence,
        matched: m[0],
      });
    }
  }
  return signals;
}

function emptyResult(rule, explanation) {
  return {
    depthCm: null,
    depthMinCm: null,
    depthMaxCm: null,
    severity: null,
    passability: null,
    isClosed: false,
    confidence: 0,
    rule,
    status: 'needs_review',
    explanation,
  };
}

/**
 * @param {string} rawText free text written by a volunteer
 * @returns {import('../../../shared/schemas').ParsedDepth & {explanation: string}}
 */
function parseDepth(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) return emptyResult('none', 'No text to read.');
  const text = normalize(rawText.slice(0, MAX_TEXT_LENGTH));
  const signals = collectSignals(text);
  if (signals.length === 0) {
    return emptyResult('none', 'Could not find a depth, body reference or passability phrase.');
  }

  signals.sort((a, b) => KIND_PRIORITY[b.kind] - KIND_PRIORITY[a.kind]);
  const closure = signals.find((s) => s.kind === 'closure');
  const depthSignals = signals.filter((s) => s.pointCm !== null);
  // Highest-priority signal wins; a closure outranks vehicle/dry/vague phrases ("road closed, too deep").
  const primary = signals[0];

  const isClosed = Boolean(closure);
  let depthCm = primary.pointCm;
  let depthMinCm = primary.minCm;
  let depthMaxCm = primary.maxCm;
  let confidence = primary.confidence;

  // A closure without any depth signal: depth unknown but at least ~60 cm.
  if (primary === closure) {
    depthCm = null;
    depthMaxCm = null;
  }

  // Cross-check the secondary signals (vague phrases are too weak to count either way).
  const primarySeverity = isClosed && depthCm === null ? 5 : severityFromDepth(depthCm);
  const others = depthSignals.filter((s) => s !== primary && s.kind !== 'vague');
  let disagreement = false;
  for (const s of others) {
    const diff = Math.abs(severityFromDepth(s.pointCm) - primarySeverity);
    if (diff >= 2) disagreement = true;
  }
  if (disagreement) confidence *= 0.7;
  else if (others.length > 0 || (isClosed && primary !== closure)) confidence = Math.min(0.99, confidence + 0.03);
  // An explicit depth that says "dry" while the text also says closed (or vice versa) is suspicious.
  if (isClosed && primary.kind === 'dry') confidence *= 0.5;

  confidence = Math.round(clamp01(confidence) * 100) / 100;
  const severity = isClosed ? 5 : severityFromDepth(depthCm);
  const passability = passabilityFromSeverity(severity);
  const rule = [primary, ...signals.filter((s) => s !== primary)].map((s) => s.rule).join('+');
  const status = confidence >= REVIEW_THRESHOLD ? 'parsed' : 'needs_review';

  const depthText = depthCm === null ? 'depth unknown' : `≈ ${Math.round(depthCm)} cm`;
  const explanation =
    `Read "${primary.matched}" as ${depthText}` +
    `${isClosed ? ', road closed' : ''}: severity ${severity} (${severityLabel(severity)}), ${passability}.` +
    `${disagreement ? ' Parts of the message disagree, so confidence is lower.' : ''}`;

  return {
    depthCm: round1(depthCm),
    depthMinCm: round1(depthMinCm),
    depthMaxCm: round1(depthMaxCm),
    severity,
    passability,
    isClosed,
    confidence,
    rule,
    status,
    explanation,
  };
}

module.exports = { parseDepth, collectSignals, REVIEW_THRESHOLD };
