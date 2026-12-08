const { z, id, date, text, paging, idParam } = require('../../utils/zodx');

const queue = z.object({
  query: z.object({
    doctorId: id.optional(), status: z.enum(['WAITING', 'CONSULTING', 'DONE']).optional(), q: text(50).optional(), ...paging,
  }),
});

const callNext = z.object({ body: z.object({ doctorId: id.optional() }).strict() });

const medicine = z.object({
  medicineId: id, dose: text(50).optional(), pattern: text(30).optional(),
  days: z.number().int().min(1).max(365), quantity: z.number().int().min(1).max(10000), note: text(200).optional(),
}).strict();

const save = z.object({
  body: z.object({
    visitId: id,
    diagnosis: z.string().trim().min(2, 'diagnosis is required').max(500),
    notes: text(1000).optional(),
    allergyOverrideReason: text(300).optional(),
    medicines: z.array(medicine).max(30).default([]),
    therapies: z.array(z.object({ therapyId: id }).strict()).max(10).default([]),
    labTests: z.array(z.object({ testId: id, priority: z.enum(['NORMAL', 'URGENT']).default('NORMAL') }).strict()).max(20).default([]),
    followUp: z.object({ date: date.optional(), inDays: z.number().int().min(1).max(365).optional() }).strict()
      .refine((f) => f.date || f.inDays, 'send date or inDays').optional(),
  }).strict(),
});

module.exports = { queue, callNext, save, idParam };
