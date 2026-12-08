const { z, id, date, text, idParam } = require('../../utils/zodx');

const n = (min, max) => z.number().min(min).max(max).optional();

const recordVitals = z.object({
  body: z.object({
    patientId: id, visitId: id.optional(), admissionId: id.optional(),
    bpSystolic: n(40, 300), bpDiastolic: n(20, 200), pulse: n(20, 250), temperatureF: n(85, 110),
    spo2: n(0, 100), respRate: n(4, 80), weightKg: n(1, 400), painScore: n(0, 10), note: text(300).optional(),
  }).strict()
    .refine((b) => b.visitId || b.admissionId, 'send visitId (OPD) or admissionId (ward)')
    .refine((b) => ['bpSystolic', 'bpDiastolic', 'pulse', 'temperatureF', 'spo2', 'respRate', 'weightKg', 'painScore'].some((k) => b[k] !== undefined), 'record at least one measurement'),
});

const history = z.object({ params: z.object({ id }), query: z.object({ limit: z.coerce.number().int().min(1).max(100).optional() }) });

const addNote = z.object({
  body: z.object({ admissionId: id, shift: z.enum(['Morning', 'Evening', 'Night']), noteText: z.string().trim().min(2).max(1000) }).strict(),
});
const addPlan = z.object({
  body: z.object({ admissionId: id, goal: z.string().trim().min(2).max(300), plan: z.string().trim().min(2).max(1000), reviewDate: date.optional() }).strict(),
});

module.exports = { recordVitals, history, addNote, addPlan, idParam };
