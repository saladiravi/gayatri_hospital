const { exec } = require('../../db/pool');
const { buildUpdate } = require('../../utils/sql');

// ---------- prescriptions ----------
exports.listPrescriptions = async ({ status, q, limit, offset }) => {
  const where = `($1::text IS NULL OR pr.status = $1) AND ($2::text IS NULL OR p.name ILIKE $2 OR p.uhid ILIKE $2)`;
  const args = [status || null, q ? `%${q}%` : null];
  const rows = (await exec()(
    `SELECT pr.id, pr.status, pr.created_at, pr.dispensed_at, p.id AS patient_id, p.uhid, p.name AS patient, p.allergies,
            c.diagnosis, c.allergy_override_reason, d.full_name AS doctor,
            (SELECT count(*)::int FROM prescription_items i WHERE i.prescription_id = pr.id) AS items
       FROM prescriptions pr JOIN consultations c ON c.id = pr.consultation_id JOIN patients p ON p.id = pr.patient_id JOIN users d ON d.id = c.doctor_id
      WHERE ${where} ORDER BY pr.id DESC LIMIT $3 OFFSET $4`, [...args, limit, offset])).rows;
  const total = (await exec()(`SELECT count(*)::int AS n FROM prescriptions pr JOIN patients p ON p.id = pr.patient_id WHERE ${where}`, args)).rows[0].n;
  return { rows, total };
};

exports.prescriptionHeader = async (id, client, lock = false) =>
  (await exec(client)(
    `SELECT pr.*, p.uhid, p.name AS patient, p.allergies, c.diagnosis, c.allergy_override_reason, d.full_name AS doctor
       FROM prescriptions pr JOIN consultations c ON c.id = pr.consultation_id JOIN patients p ON p.id = pr.patient_id JOIN users d ON d.id = c.doctor_id
      WHERE pr.id = $1 ${lock ? 'FOR UPDATE OF pr' : ''}`, [id])).rows[0];

exports.items = async (prescriptionId, client) =>
  (await exec(client)(
    `SELECT i.*, m.name, m.medicine_type, m.price, m.is_active,
            COALESCE((SELECT SUM(b.quantity_available) FROM medicine_batches b WHERE b.medicine_id = m.id AND b.expiry_date >= CURRENT_DATE), 0)::int AS usable_stock
       FROM prescription_items i JOIN medicines m ON m.id = i.medicine_id WHERE i.prescription_id = $1 ORDER BY i.id`, [prescriptionId])).rows;

// FEFO: oldest expiry first; rows are locked until the transaction ends
exports.lockBatches = async (medicineId, client) =>
  (await exec(client)(
    `SELECT id, quantity_available FROM medicine_batches
      WHERE medicine_id = $1 AND quantity_available > 0 AND expiry_date >= CURRENT_DATE ORDER BY expiry_date, id FOR UPDATE`, [medicineId])).rows;
exports.deductBatch = (id, qty, client) => exec(client)('UPDATE medicine_batches SET quantity_available = quantity_available - $2 WHERE id = $1', [id, qty]);
exports.movement = (m, userId, client) =>
  exec(client)(
    `INSERT INTO stock_movements (medicine_id, batch_id, movement_type, quantity, prescription_id, created_by) VALUES ($1,$2,$3,$4,$5,$6)`,
    [m.medicineId, m.batchId ?? null, m.type, m.quantity, m.prescriptionId ?? null, userId]);
exports.markDispensed = (id, userId, client) =>
  exec(client)("UPDATE prescriptions SET status = 'DISPENSED', dispensed_by = $2, dispensed_at = now() WHERE id = $1", [id, userId]);

// ---------- medicines ----------
exports.listMedicines = async ({ q, status, limit, offset }) => {
  const where = `($1::text IS NULL OR v.name ILIKE $1) AND ($2::text IS NULL OR v.status = $2)`;
  const args = [q ? `%${q}%` : null, status || null];
  const rows = (await exec()(
    `SELECT v.*, m.usage_instruction, m.reorder_placed FROM v_medicine_stock v JOIN medicines m ON m.id = v.id
      WHERE ${where} ORDER BY v.name LIMIT $3 OFFSET $4`, [...args, limit, offset])).rows;
  const total = (await exec()(`SELECT count(*)::int AS n FROM v_medicine_stock v WHERE ${where}`, args)).rows[0].n;
  return { rows, total };
};
 
 
exports.findMedicine = async (id, client) => (await exec(client)('SELECT * FROM medicines WHERE id = $1 FOR UPDATE', [id])).rows[0];
exports.existsByName = async (name, client) =>
  (await exec(client)('SELECT 1 FROM medicines WHERE lower(name) = lower($1)', [name])).rowCount > 0;
exports.insertMedicine = async (m, userId, client) =>
  (await exec(client)(
    `INSERT INTO medicines (name, medicine_type, price, reorder_level, usage_instruction, created_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [m.name, m.medicineType, m.price, m.reorderLevel ?? 0, m.usageInstruction ?? null, userId])).rows[0];
exports.updateMedicine = async (id, data, client) => {
  const q = buildUpdate('medicines', id, data, {
    name: 'name', medicineType: 'medicine_type', price: 'price', reorderLevel: 'reorder_level', usageInstruction: 'usage_instruction', isActive: 'is_active',
  }, 'updated_at = now()');
  return (await exec(client)(q.text, q.values)).rows[0];
};
exports.insertBatch = async (medicineId, b, userId, client) =>
  (await exec(client)(
    `INSERT INTO medicine_batches (medicine_id, batch_no, received_date, expiry_date, quantity_received, quantity_available, created_by)
     VALUES ($1,$2,COALESCE($3::date, CURRENT_DATE),$4,$5,$5,$6) RETURNING *`,
    [medicineId, b.batchNo ?? null, b.receivedDate ?? null, b.expiryDate, b.quantity, userId])).rows[0];
exports.setReorder = (id, placed, client) =>
  exec(client)('UPDATE medicines SET reorder_placed = $2, reorder_placed_at = CASE WHEN $2 THEN now() ELSE NULL END, updated_at = now() WHERE id = $1', [id, placed]);
