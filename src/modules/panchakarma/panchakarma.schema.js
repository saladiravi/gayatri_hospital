const { z, id, date, text, paging, idParam } = require('../../utils/zodx');

const CATEGORIES = ['Purvakarma – Snehana', 'Purvakarma – Swedana', 'Pradhana karma (Shodhana)', 'Keraliya therapy', 'Local basti', 'Netra / Karna kriya', 'Other'];
const STATUSES = ['AWAITING_SCHEDULE', 'SCHEDULED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];

const therapy = {
  name: z.string().trim().min(2).max(150), category: z.enum(CATEGORIES),
  durationMin: z.number().int().min(5).max(600), charge: z.number().min(0).max(1000000),
  sessionsPerCourse: z.number().int().min(1).max(60), materials: text(300),
};
const createTherapy = z.object({ body: z.object({ ...therapy, sessionsPerCourse: therapy.sessionsPerCourse.default(1), materials: therapy.materials.optional() }).strict() });
const updateTherapy = z.object({
  params: z.object({ id }),
  body: z.object({
    name: therapy.name.optional(), category: therapy.category.optional(), durationMin: therapy.durationMin.optional(),
    charge: therapy.charge.optional(), sessionsPerCourse: therapy.sessionsPerCourse.optional(), materials: therapy.materials.optional(), isActive: z.boolean().optional(),
  }).strict().refine((o) => Object.keys(o).length > 0, 'send at least one field'),
});
const named = z.object({ body: z.object({ name: z.string().trim().min(2).max(100) }).strict() });

const listSessions = z.object({
  query: z.object({ date: date.optional(), status: z.enum(STATUSES).optional(), patientId: id.optional(), ...paging }),
});
const order = z.object({ body: z.object({ patientId: id, therapyId: id, visitId: id.optional(), admissionId: id.optional() }).strict() });
const schedule = z.object({
  params: z.object({ id }),
  body: z.object({
    therapistId: id, therapyRoomId: id,
    slotStart: z.string().datetime({ offset: true }), slotEnd: z.string().datetime({ offset: true }).optional(),
  }).strict(),
});
const complete = z.object({
  params: z.object({ id }),
  body: z.object({ adverseEvent: z.enum(['NONE', 'MILD', 'MODERATE', 'SEVERE']).default('NONE'), notes: text(1000).optional() }).strict(),
});
const cancel = z.object({ params: z.object({ id }), body: z.object({ reason: z.string().trim().min(3).max(300) }).strict() });
const vip = z.object({ params: z.object({ id }), body: z.object({ amount: z.number().min(0).max(1000000) }).strict() });

module.exports = { createTherapy, updateTherapy, named, listSessions, order, schedule, complete, cancel, vip, idParam };
