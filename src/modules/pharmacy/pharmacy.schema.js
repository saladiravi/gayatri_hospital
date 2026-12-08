const { z, id, date, text, paging, idParam } = require('../../utils/zodx');

const MEDICINE_TYPES = ['Churna', 'Vati', 'Gulika', 'Kashayam', 'Taila', 'Arishta', 'Asava', 'Ghrita', 'Lehya', 'Bhasma', 'Capsule', 'Tablet', 'Syrup', 'Ointment', 'Other'];
const STATUSES = ['Available', 'Low stock', 'Expiring soon', 'Expired', 'Out of stock', 'In order'];

const listPrescriptions = z.object({
  query: z.object({ status: z.enum(['PENDING', 'DISPENSED']).optional(), q: text(50).optional(), ...paging }),
});

const stock = z.object({
  batchNo: text(50).optional(), quantity: z.number().int().min(1).max(1000000),
  receivedDate: date.optional(), expiryDate: date,
}).strict();

const createMedicine = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(150), medicineType: z.enum(MEDICINE_TYPES),
    price: z.number().min(0).max(1000000), reorderLevel: z.number().int().min(0).max(1000000).default(0),
    usageInstruction: text(100).optional(), openingStock: stock.optional(),
  }).strict(),
});

const updateMedicine = z.object({
  params: z.object({ id }),
  body: z.object({
    name: z.string().trim().min(2).max(150).optional(), medicineType: z.enum(MEDICINE_TYPES).optional(),
    price: z.number().min(0).max(1000000).optional(), reorderLevel: z.number().int().min(0).optional(),
    usageInstruction: text(100).optional(), isActive: z.boolean().optional(),
  }).strict().refine((o) => Object.keys(o).length > 0, 'send at least one field'),
});

const receiveStock = z.object({ params: z.object({ id }), body: stock });
const listMedicines = z.object({ query: z.object({ q: text(50).optional(), status: z.enum(STATUSES).optional(), ...paging }) });
// CSV can be sent as raw text/csv or as JSON { "csv": "..." }
const importCsv = z.object({ body: z.union([z.string().min(1), z.object({ csv: z.string().min(1) }).strict()]) });

module.exports = { MEDICINE_TYPES, listPrescriptions, createMedicine, updateMedicine, receiveStock, listMedicines, importCsv, idParam };
