const { exec } = require('../../db/pool');
const { buildUpdate } = require('../../utils/sql');

exports.listTests = async ({ q, category, limit, offset }) => {
  const where = `($1::text IS NULL OR t.name ILIKE $1) AND ($2::text IS NULL OR t.category = $2)`;
  const args = [q ? `%${q}%` : null, category || null];

  const rows = (await exec()(
    `SELECT t.*, a.entered_by_name, a.entered_by_role, a.entered_at
       FROM lab_test_master t
       LEFT JOIN LATERAL (
         SELECT COALESCE(al.full_name, al.username) AS entered_by_name,
                al.role AS entered_by_role,
                al.logged_at AS entered_at
           FROM audit_logs al
          WHERE al.entity = 'lab_test_master'
            AND al.entity_id = t.id::text
            AND al.action LIKE 'ADD\\_LAB\\_TEST%'
          ORDER BY al.logged_at
          LIMIT 1
       ) a ON true
      WHERE ${where}
      ORDER BY t.category, t.name
      LIMIT $3 OFFSET $4`,
    [...args, limit, offset])).rows;

  const total = (await exec()(
    `SELECT count(*)::int AS n FROM lab_test_master t WHERE ${where}`, args)).rows[0].n;

  return { rows, total };
};
exports.findTest = async (id, client) => (await exec(client)('SELECT * FROM lab_test_master WHERE id = $1', [id])).rows[0];

exports.insertTest = async (t, client) =>
  (await exec(client)(
    `INSERT INTO lab_test_master (name, category, sample_type, price, turnaround, fasting_required, normal_range, result_unit, instructions, is_active, available_to_order)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
    [t.name, t.category, t.sampleType, t.price, t.turnaround, t.fastingRequired, t.normalRange ?? null, t.resultUnit ?? null, t.instructions ?? null, t.isActive ?? true, t.availableToOrder ?? true])).rows[0];

exports.updateTest = async (id, data, client) => {
  const q = buildUpdate('lab_test_master', id, data, {
    name: 'name', category: 'category', sampleType: 'sample_type', price: 'price', turnaround: 'turnaround', fastingRequired: 'fasting_required',
    normalRange: 'normal_range', resultUnit: 'result_unit', instructions: 'instructions', isActive: 'is_active', availableToOrder: 'available_to_order',
  });
  return (await exec(client)(q.text, q.values)).rows[0];
};

exports.listOrders = async ({ status, date, priority, patientId, limit, offset }) => {
  const where = `($1::text IS NULL OR o.status = $1) AND ($2::date IS NULL OR o.order_date = $2) AND ($3::text IS NULL OR o.priority = $3) AND ($4::bigint IS NULL OR o.patient_id = $4)`;
  const args = [status || null, date || null, priority || null, patientId || null];
  const rows = (await exec()(
    `SELECT o.id, o.patient_id, p.uhid, p.name AS patient, t.name AS test, t.sample_type, t.turnaround, t.fasting_required, o.order_date, o.priority, o.status,
            o.price_amount, o.sample_no, o.sample_collected_at, o.reported_at, (o.report_document_id IS NOT NULL) AS has_report, u.full_name AS ordered_by
       FROM lab_orders o JOIN patients p ON p.id = o.patient_id JOIN lab_test_master t ON t.id = o.test_id JOIN users u ON u.id = o.ordered_by
      WHERE ${where} ORDER BY (o.priority = 'URGENT') DESC, o.id DESC LIMIT $5 OFFSET $6`, [...args, limit, offset])).rows;
  const total = (await exec()(`SELECT count(*)::int AS n FROM lab_orders o WHERE ${where}`, args)).rows[0].n;
  return { rows, total };
};
exports.patientExists = async (id, client) => (await exec(client)('SELECT 1 FROM patients WHERE id = $1', [id])).rowCount > 0;
exports.insertOrder = async (o, userId, client) =>
  (await exec(client)(
    `INSERT INTO lab_orders (patient_id, visit_id, admission_id, test_id, ordered_by, priority, price_amount) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [o.patientId, o.visitId ?? null, o.admissionId ?? null, o.testId, userId, o.priority, o.price])).rows[0];
exports.lockOrder = async (id, client) => (await exec(client)('SELECT * FROM lab_orders WHERE id = $1 FOR UPDATE', [id])).rows[0];
// sample number is derived from the order id: unique, no extra sequence needed
exports.collect = async (id, userId, client) =>
  (await exec(client)(
    `UPDATE lab_orders SET status = 'SAMPLE_COLLECTED', sample_no = 'SM-' || lpad(id::text, 4, '0'), sample_collected_by = $2, sample_collected_at = now()
      WHERE id = $1 RETURNING *`, [id, userId])).rows[0];
exports.attachReport = async (id, documentId, userId, client) =>
  (await exec(client)(
    "UPDATE lab_orders SET status = 'REPORTED', report_document_id = $2, reported_by = $3, reported_at = now() WHERE id = $1 RETURNING *", [id, documentId, userId])).rows[0];
exports.reportDocument = async (orderId, client) =>
  (await exec(client)(
    'SELECT d.* FROM lab_orders o JOIN documents d ON d.id = o.report_document_id WHERE o.id = $1', [orderId])).rows[0];
