const { z, id, date, time, text, idParam } = require('../../utils/zodx');

const create = z.object({
  body: z.object({
    patientId: id, doctorId: id, problem: text(300).optional(),
    apptDate: date, apptTime: time,
  }).strict(),
});
const list = z.object({
  query: z.object({
    date: date.optional(), doctorId: id.optional(), patientId: id.optional(),
    status: z.enum(['PENDING', 'CONFIRMED', 'REJECTED', 'CANCELLED']).optional(),
  }),
});
const update = z.object({
  params: z.object({ id }),
  body: z.object({
    doctorId: id.optional(), problem: text(300).optional(), apptDate: date.optional(),
    apptTime: time.optional(),
  }).strict().refine((o) => Object.keys(o).length > 0, 'send at least one field'),
});

module.exports = { create, list, update, idParam };