const { z, id, text, paging, idParam } = require('../../utils/zodx');

const grievance = z.object({
  body: z.object({
    patientId: id.optional(),
    grievanceType: z.enum(['Clinical', 'Billing', 'Staff behaviour', 'Other']),
    details: z.string().trim().min(3).max(1000),
  }).strict(),
});
const incident = z.object({
  body: z.object({
    incidentType: z.enum(['Adverse drug reaction', 'Panchakarma adverse event', 'Fall', 'Near miss', 'Equipment', 'Other']),
    severity: z.enum(['Low', 'Moderate', 'High']),
    patientId: id.optional(),
    description: z.string().trim().min(3).max(1000),
    immediateAction: text(500).optional(),
  }).strict(),
});
const education = z.object({
  body: z.object({
    patientId: id,
    topic: z.enum(['Medicine use', 'Panchakarma procedure', 'Follow-up care', 'Patient rights']),
    language: z.enum(['English', 'Malayalam', 'Tamil', 'Kannada', 'Telugu', 'Hindi']),
  }).strict(),
});
const closeWithNote = z.object({ params: z.object({ id }), body: z.object({ note: z.string().trim().min(2).max(500) }).strict() });
const listByStatus = (statuses) => z.object({ query: z.object({ status: z.enum(statuses).optional(), ...paging }) });
const listEducation = z.object({ query: z.object({ patientId: id.optional(), ...paging }) });

module.exports = {
  grievance, incident, education, closeWithNote, idParam,
  listGrievances: listByStatus(['OPEN', 'RESOLVED']), listIncidents: listByStatus(['OPEN', 'CLOSED']), listEducation,
};
