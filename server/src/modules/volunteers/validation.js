'use strict';
const { z } = require('zod');

const name = z.string().trim().min(2, 'Name is too short').max(80);
const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9 -]{6,20}$/, 'Phone number looks invalid')
  .nullable()
  .optional();
const homeAreaId = z.number().int().positive().nullable().optional();

const CreateVolunteer = z.object({ name, phone, homeAreaId }).strict();
const UpdateVolunteer = z
  .object({ name: name.optional(), phone, homeAreaId, active: z.boolean().optional() })
  .strict()
  .refine((o) => Object.keys(o).length > 0, 'Nothing to update');

const Login = z.object({ email: z.string().trim().email(), password: z.string().min(1) });

const IdParam = z.coerce.number().int().positive();

module.exports = { CreateVolunteer, UpdateVolunteer, Login, IdParam };
