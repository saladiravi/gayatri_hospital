const { z, id, text, idParam } = require('../../utils/zodx');

const create = z.object({
  body: z.object({ admissionId: id, dietType: text(50), dietRemarks: text(300).optional() }).strict(),
});
const list = z.object({
  query: z.object({
    search: text(100).optional(), dietType: text(50).optional(), mealStatus: z.enum(['PENDING', 'SERVED']).optional(),
  }),
});
const serve = z.object({
  params: z.object({ id }),
  body: z.object({ meal: z.enum(['breakfast', 'lunch', 'dinner']) }).strict(),
});
const update = z.object({
  params: z.object({ id }),
  body: z.object({ dietType: text(50).optional(), dietRemarks: text(300).optional() })
    .strict().refine((o) => Object.keys(o).length > 0, 'send at least one field'),
});

module.exports = { create, list, serve, update, idParam };