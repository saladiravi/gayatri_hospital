const { z, id, date, text, paging, idParam } = require('../../utils/zodx');

const CATEGORIES = ['Haematology', 'Biochemistry', 'Hormones', 'Clinical pathology', 'Serology', 'Microbiology', 'Radiology', 'Cardiology', 'Other'];
const SAMPLES = ['Blood (EDTA)', 'Blood (serum)', 'Blood (fluoride)', 'Urine', 'Stool', 'Swab', 'Not applicable'];
const TAT = ['2 hours', 'Same day', '24 hours', '48 hours', '3–5 days'];

const test = {
  name: z.string().trim().min(2).max(150), category: z.enum(CATEGORIES), sampleType: z.enum(SAMPLES),
  price: z.number().min(0).max(1000000), turnaround: z.enum(TAT), fastingRequired: z.boolean(),
  normalRange: text(100), resultUnit: text(30), instructions: text(300),
};
const createTest = z.object({
  body: z.object({
    ...test,
    fastingRequired: test.fastingRequired.default(false),
    normalRange: test.normalRange.optional(),
    resultUnit: test.resultUnit.optional(),
    instructions: test.instructions.optional(),
    isActive: z.boolean().default(true),
    availableToOrder: z.boolean().default(true),
  }).strict(),
});
const updateTest = z.object({
  params: z.object({ id }),
  body: z.object({
    name: test.name.optional(), category: test.category.optional(), sampleType: test.sampleType.optional(), price: test.price.optional(),
    turnaround: test.turnaround.optional(), fastingRequired: test.fastingRequired.optional(), normalRange: test.normalRange.optional(),
    resultUnit: test.resultUnit.optional(), instructions: test.instructions.optional(), isActive: z.boolean().optional(),
    availableToOrder: z.boolean().optional(),
  }).strict().refine((o) => Object.keys(o).length > 0, 'send at least one field'),
});

const listTests = z.object({ query: z.object({ q: text(50).optional(), category: z.enum(CATEGORIES).optional(), ...paging }) });

const listOrders = z.object({
  query: z.object({
    status: z.enum(['ORDERED', 'SAMPLE_COLLECTED', 'REPORTED']).optional(), date: date.optional(),
    priority: z.enum(['NORMAL', 'URGENT']).optional(), patientId: id.optional(), ...paging,
  }),
});
const createOrder = z.object({
  body: z.object({ patientId: id, testId: id, visitId: id.optional(), admissionId: id.optional(), priority: z.enum(['NORMAL', 'URGENT']).default('NORMAL') }).strict(),
});

module.exports = { createTest, updateTest, listTests, listOrders, createOrder, idParam };
