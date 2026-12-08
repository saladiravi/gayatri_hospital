// Small zod building blocks shared by all schema files.
const { z } = require('zod');

const id = z.coerce.number().int().positive();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'use YYYY-MM-DD');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'use HH:MM (24 hour)');
const text = (max = 300) => z.string().trim().max(max);
const money = z.number().positive().max(10000000);
const paging = {
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
};
const idParam = z.object({ params: z.object({ id }) });

module.exports = { z, id, date, time, text, money, paging, idParam };
