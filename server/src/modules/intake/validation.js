'use strict';
const { z } = require('zod');

const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((s) => (s === '' ? null : s))
    .nullable()
    .optional();

/** POST /api/reports - deliberately loose: volunteers must not be forced into a format (FR-01). */
const SubmitReport = z
  .object({
    text: z.string().trim().min(2, 'Please describe the water level').max(1000, 'Message is too long'),
    locationText: optionalText(200),
    lat: z.number().min(-90).max(90).nullable().optional(),
    lng: z.number().min(-180).max(180).nullable().optional(),
    observedAt: z.string().datetime({ offset: true }).nullable().optional(),
  })
  .refine((o) => (o.lat === null || o.lat === undefined) === (o.lng === null || o.lng === undefined), {
    message: 'lat and lng must be given together',
    path: ['lat'],
  });

const PreviewRequest = z.object({ text: z.string().max(1000).default('') });

/** PATCH /api/reports/:id/depth - coordinator correction (FR-07). */
const ManualDepth = z
  .object({
    depthCm: z.number().min(0).max(300).nullable().optional(),
    severity: z.number().int().min(0).max(5).nullable().optional(),
    isClosed: z.boolean().optional(),
  })
  .strict()
  .refine((o) => o.depthCm != null || o.severity != null || o.isClosed === true, {
    message: 'Give a depth, a severity or mark the road closed',
  });

const ListQuery = z.object({
  volunteerId: z.coerce.number().int().positive().optional(),
  locationId: z.coerce.number().int().positive().optional(),
  parseStatus: z.enum(['parsed', 'needs_review', 'manual']).optional(),
  locationStatus: z.enum(['resolved', 'ambiguous', 'unresolved', 'manual']).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  includeDeleted: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

const IdParam = z.coerce.number().int().positive();

module.exports = { SubmitReport, PreviewRequest, ManualDepth, ListQuery, IdParam };
