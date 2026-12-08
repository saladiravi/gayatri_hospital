const { z, id, paging, idParam } = require('../../utils/zodx');

const upload = z.object({
  body: z.object({ patientId: id, docType: z.enum(['Consent', 'Medical', 'Video', 'Other']) }).strict(),
});
const list = z.object({ query: z.object({ patientId: id.optional(), ...paging }) });
const voidDoc = z.object({ params: z.object({ id }), body: z.object({ reason: z.string().trim().min(3).max(300) }).strict() });

module.exports = { upload, list, voidDoc, idParam };
