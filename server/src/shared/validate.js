'use strict';
const { badRequest } = require('./errors');

/** Parse `data` with a zod schema or throw a 400 with field-level details. */
function parseOrThrow(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    throw badRequest('Validation failed', details);
  }
  return result.data;
}

module.exports = { parseOrThrow };
