const { z, id, text, paging, idParam } = require('../../utils/zodx');

const admit = z.object({
  body: z.object({
    patientId: id, visitId: id, roomId: id, doctorId: id.optional(),
    reason: text(300).optional(), generalConsent: z.boolean().default(false),
  }).strict(),
});

const convert = z.object({
  params: z.object({ id }),
  body: z.object({
    roomId: id, doctorId: id.optional(),
    reason: z.string().trim().min(3, 'reason is required').max(300),
    generalConsent: z.boolean().default(false),
  }).strict(),
});

const listAdmissions = z.object({
  query: z.object({ status: z.enum(['ADMITTED', 'DISCHARGED']).optional(), q: text(50).optional(), ...paging }),
});

// const createRoom = z.object({
//     room_no: z.number().int().positive(),
//     room_type: z.string().min(1),
//     daily_charge: z.number().positive(),
//     is_active: z.boolean().optional()
// });

module.exports = { admit, convert, listAdmissions, idParam };
