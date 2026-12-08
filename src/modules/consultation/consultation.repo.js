const { exec } = require('../../db/pool');

exports.queue = async ({ doctorId, status, q, limit, offset }) => {
  const where = `v.visit_date = CURRENT_DATE AND v.visit_type = 'OPD' AND ($1::bigint IS NULL OR v.doctor_id = $1)
     AND ($2::text IS NULL OR v.status = $2) AND ($3::text IS NULL OR p.name ILIKE $3 OR p.uhid ILIKE $3)`;
  const args = [doctorId || null, status || null, q ? `%${q}%` : null];
  const rows = (await exec()(
    `SELECT v.id AS visit_id, v.token_no, v.status, v.complaint, p.id AS patient_id, p.uhid, p.name, p.age, p.gender, p.allergies,
            d.full_name AS doctor,
            EXISTS (SELECT 1 FROM vitals t WHERE t.patient_id = v.patient_id AND t.recorded_at::date = v.visit_date) AS vitals_done
       FROM visits v JOIN patients p ON p.id = v.patient_id LEFT JOIN users d ON d.id = v.doctor_id
      WHERE ${where} ORDER BY v.token_no LIMIT $4 OFFSET $5`, [...args, limit, offset])).rows;
  const total = (await exec()(`SELECT count(*)::int AS n FROM visits v JOIN patients p ON p.id = v.patient_id WHERE ${where}`, args)).rows[0].n;
  return { rows, total };
};

// "Call next": the lowest waiting token. SKIP LOCKED means two doctors never get the same patient.
exports.callNext = async (doctorId, client) =>
  (await exec(client)(
    `UPDATE visits SET status = 'CONSULTING' WHERE id = (
        SELECT id FROM visits WHERE visit_date = CURRENT_DATE AND visit_type = 'OPD' AND status = 'WAITING'
           AND ($1::bigint IS NULL OR doctor_id = $1) ORDER BY token_no FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`,
    [doctorId || null])).rows[0];

exports.patientOfVisit = async (patientId, client) =>
  (await exec(client)('SELECT id, uhid, name, allergies FROM patients WHERE id = $1', [patientId])).rows[0];

exports.lockVisit = async (id, client) => (await exec(client)('SELECT * FROM visits WHERE id = $1 FOR UPDATE', [id])).rows[0];
exports.hasConsultation = async (visitId, client) =>
  (await exec(client)('SELECT 1 FROM consultations WHERE visit_id = $1', [visitId])).rowCount > 0;

exports.medicinesByIds = async (ids, client) =>
  (await exec(client)('SELECT id, name, medicine_type FROM medicines WHERE id = ANY($1::bigint[]) AND is_active', [ids])).rows;
exports.therapiesByIds = async (ids, client) =>
  (await exec(client)('SELECT id, charge FROM therapy_master WHERE id = ANY($1::bigint[]) AND is_active', [ids])).rows;
exports.testsByIds = async (ids, client) =>
  (await exec(client)('SELECT id, price FROM lab_test_master WHERE id = ANY($1::bigint[]) AND is_active', [ids])).rows;

exports.insertConsultation = async (c, userId, client) =>
  (await exec(client)(
    `INSERT INTO consultations (visit_id, patient_id, doctor_id, diagnosis, allergy_override_reason, follow_up_date, notes, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [c.visitId, c.patientId, c.doctorId, c.diagnosis, c.allergyOverrideReason ?? null, c.followUpDate ?? null, c.notes ?? null, userId])).rows[0];

exports.insertPrescription = async (consultationId, patientId, client) =>
  (await exec(client)('INSERT INTO prescriptions (consultation_id, patient_id) VALUES ($1,$2) RETURNING id', [consultationId, patientId])).rows[0].id;
exports.insertItem = (prescriptionId, m, client) =>
  exec(client)(
    `INSERT INTO prescription_items (prescription_id, medicine_id, dose, pattern, days, quantity, note) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [prescriptionId, m.medicineId, m.dose ?? null, m.pattern ?? null, m.days, m.quantity, m.note ?? null]);

exports.insertTherapy = async (t, userId, client) =>
  (await exec(client)(
    `INSERT INTO therapy_sessions (patient_id, visit_id, therapy_id, ordered_by, charge_amount, created_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [t.patientId, t.visitId, t.therapyId, userId, t.charge, userId])).rows[0].id;

    exports.insertLabOrder = async (o, userId, client) =>
  (await exec(client)(
    `INSERT INTO lab_orders (patient_id, visit_id, test_id, ordered_by, priority, price_amount) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [o.patientId, o.visitId, o.testId, userId, o.priority, o.price])).rows[0].id;

exports.setVisitDone = (id, client) => exec(client)("UPDATE visits SET status = 'DONE' WHERE id = $1", [id]);

exports.previous = async (patientId) =>
  (await exec()(
    `SELECT c.id, c.visit_id, c.diagnosis, c.notes, c.follow_up_date, c.allergy_override_reason, c.created_at, u.full_name AS doctor,
            (SELECT pr.status FROM prescriptions pr WHERE pr.consultation_id = c.id) AS prescription_status,
            (SELECT COALESCE(json_agg(json_build_object('medicine', m.name, 'dose', pi.dose, 'pattern', pi.pattern, 'days', pi.days, 'quantity', pi.quantity)), '[]'::json)
               FROM prescriptions pr JOIN prescription_items pi ON pi.prescription_id = pr.id JOIN medicines m ON m.id = pi.medicine_id
              WHERE pr.consultation_id = c.id) AS medicines
       FROM consultations c JOIN users u ON u.id = c.doctor_id WHERE c.patient_id = $1 ORDER BY c.id DESC LIMIT 50`, [patientId])).rows;
