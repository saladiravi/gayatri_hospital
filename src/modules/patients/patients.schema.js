const { z, id, date, paging, text, idParam } = require('../../utils/zodx');

const gender = z.enum(['Male', 'Female', 'Other']);
const phone = z.string().regex(/^[0-9]{10}$/, 'phone must be exactly 10 digits');

const registerPatient = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(100),
    age: z.number().int().min(0).max(130),
    gender,
    phone,
    address: text(300).optional(),
    emergencyContact: text(100).optional(),
    emergency_name:text(100).optional(),
    allergies: text(200).default('None known'),
    idProof: text(100).optional(),
    abhaNumber: text(30).optional(),
    generalConsent: z.boolean().default(false),
    dpdpConsent: z.boolean(),
    rightsExplained: z.boolean().default(false),
    visitType: z.enum(['OPD', 'IPD']).default('OPD'),
    complaint: text(300).optional(),
    doctorId: id.optional(),
  }).strict(),
});

const listPatients = z.object({
  query: z.object({ q: text(50).optional(), today: z.enum(['true', 'false']).optional(), ...paging }),
});

const updatePatient = z.object({
  params: z.object({ id }),

  body: z.object({
    name: z.string().trim().min(2).max(100).optional(),
    age: z.number().int().min(0).max(130).optional(),
    gender: gender.optional(),
    phone: phone.optional(),
    address: text(300).optional(),

    emergency_name: text(100).optional(),
    emergencyContact: text(100).optional(),

    allergies: text(200).optional(),
    idProof: text(100).optional(),
    abhaNumber: text(30).optional(),

    generalConsent: z.boolean().optional(),
    dpdpConsent: z.boolean().optional(),
    rightsExplained: z.boolean().optional(),

    doctorId: id.optional(),
    complaint: text(300).optional(),
 

  }).strict().refine(
    (o) => Object.keys(o).length > 0,
    'send at least one field'
  ),
});

const addVisit = z.object({
  params: z.object({ id }),
  body: z.object({
    visitType: z.enum(['OPD', 'IPD']).default('OPD'),
    complaint: text(300).optional(),
    doctorId: id.optional(),
  }).strict(),
});

const listVisits = z.object({
  query: z.object({
    date: date.optional(),
    status: z.enum(['WAITING', 'CONSULTING', 'DONE', 'ADMITTED', 'CONVERTED_TO_IPD', 'DISCHARGED']).optional(),
    type: z.enum(['OPD', 'IPD']).optional(),
    doctorId: id.optional(),
    ...paging,
  }),
});

module.exports = { registerPatient, listPatients, updatePatient, addVisit, listVisits, idParam };
