'use strict';
const { z } = require('zod');

/**
 * Shared data contracts (docs/CONTRACTS.md, "Types"). Changes require a
 * `contract-change` PR approved by all three members.
 */
const Severity = z.number().int().min(0).max(5);
const Passability = z.enum(['passable', 'difficult', 'impassable']);

/** Produced by M1's depth parser. */
const ParsedDepth = z.object({
  depthCm: z.number().nullable(),
  depthMinCm: z.number().nullable(),
  depthMaxCm: z.number().nullable(),
  severity: Severity.nullable(),
  passability: Passability.nullable(),
  isClosed: z.boolean(),
  confidence: z.number().min(0).max(1),
  rule: z.string(),
  status: z.enum(['parsed', 'needs_review']),
});

/** Produced by M2's services.locations.resolve(). */
const LocationResolution = z.object({
  status: z.enum(['resolved', 'ambiguous', 'unresolved']),
  locationId: z.number().int().nullable(),
  confidence: z.number().min(0).max(1),
  matchedPhrase: z.string().nullable(),
  method: z.enum(['alias', 'fuzzy', 'gps', 'none']),
  candidates: z.array(z.object({ locationId: z.number().int(), name: z.string(), score: z.number() })),
});

/** Owned by M1, read by M2/M3 via services.reports. */
const Report = z.object({
  id: z.number().int(),
  volunteerId: z.number().int(),
  rawText: z.string(),
  locationText: z.string().nullable(),
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  observedAt: z.string(),
  submittedAt: z.string(),
  depthCm: z.number().nullable(),
  depthMinCm: z.number().nullable(),
  depthMaxCm: z.number().nullable(),
  severity: Severity.nullable(),
  passability: Passability.nullable(),
  isClosed: z.boolean(),
  parseConfidence: z.number().nullable(),
  parseRule: z.string().nullable(),
  parseStatus: z.enum(['parsed', 'needs_review', 'manual']),
  locationId: z.number().int().nullable(),
  locationConfidence: z.number().nullable(),
  locationStatus: z.enum(['resolved', 'ambiguous', 'unresolved', 'manual']),
  deletedAt: z.string().nullable(),
});

/** Produced by M3's status module. */
const LocationStatus = z.object({
  locationId: z.number().int(),
  name: z.string(),
  areaId: z.number().int(),
  areaName: z.string(),
  estDepthCm: z.number().nullable(),
  severity: Severity.nullable(),
  passability: Passability.nullable(),
  confidence: z.number(),
  freshness: z.enum(['fresh', 'aging', 'stale']),
  hasConflict: z.boolean(),
  trend: z.enum(['rising', 'falling', 'steady']),
  reportCount: z.number().int(),
  lastReportAt: z.string().nullable(),
  computedAt: z.string(),
});

module.exports = { Severity, Passability, ParsedDepth, LocationResolution, Report, LocationStatus };
