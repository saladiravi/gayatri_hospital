// SQL for patients and visits only.
const { exec } = require('../../db/pool');
const { buildUpdate } = require('../../utils/sql');

exports.findDuplicate = async (name, phone, client) =>
  (await exec(client)('SELECT id, uhid FROM patients WHERE lower(name) = lower($1) AND phone = $2', [name, phone])).rows[0];

exports.findById = async (id, client) => (await exec(client)('SELECT * FROM patients WHERE id = $1', [id])).rows[0];

exports.insertPatient = async (p, userId, client) =>
  (await exec(client)(
    `INSERT INTO patients (uhid, name, age, gender, phone, address, emergency_contact, allergies, id_proof, abha_number,
        general_consent, dpdp_consent, rights_explained, created_by,emergency_name)
     VALUES ('UH-' || nextval('uhid_seq'), $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
    [p.name, p.age, p.gender, p.phone, p.address ?? null, p.emergencyContact ?? null, p.allergies || 'None known',
     p.idProof ?? null, p.abhaNumber ?? null, p.generalConsent, p.dpdpConsent, p.rightsExplained, userId ,p.emergency_name ?? null])).rows[0];
 
exports.update = async (id, data, client) => {
  const q = buildUpdate(
    'patients',
    id,
    data,
    {
      name: 'name',
      age: 'age',
      gender: 'gender',
      phone: 'phone',
      address: 'address',
      emergencyContact: 'emergency_contact',
      emergency_name: 'emergency_name',
      allergies: 'allergies',
      idProof: 'id_proof',
      abhaNumber: 'abha_number',
      generalConsent: 'general_consent',
      healthDataConsent: 'dpdp_consent',
      rightsExplained: 'rights_explained',
    },
    'updated_at = now()'
  );

  return (await exec(client)(q.text, q.values)).rows[0];
};
exports.updatePatientDoctor = async (patientId, doctorId, client) => {
  return (
    await exec(client)(
      `UPDATE visits
       SET doctor_id = $2
       WHERE patient_id = $1
       RETURNING *`,
      [patientId, doctorId]
    )
  ).rows;
};
// atomic daily token: two receptionists can never get the same number
exports.nextToken = async (client) =>
  (await exec(client)(
    `INSERT INTO daily_counters (counter_date, counter_name, value) VALUES (CURRENT_DATE, 'OPD_TOKEN', 1)
     ON CONFLICT (counter_date, counter_name) DO UPDATE SET value = daily_counters.value + 1 RETURNING value`)).rows[0].value;

// exports.isActiveDoctor = async (doctorId, client) =>
//   (await exec(client)("SELECT 1 FROM users WHERE id = $1 AND role = 'DOCTOR' AND is_active", [doctorId])).rowCount > 0;

exports.isActiveDoctor = async (doctorId, client) =>
  (await exec(client)("SELECT 1 FROM users WHERE id = $1 AND role IN ('DOCTOR','ADMIN') AND is_active", [doctorId])).rowCount > 0;

// the active doctor with the fewest OPD visits today
exports.pickDoctorId = async (client) => {
  const r = await exec(client)(
    `SELECT u.id FROM users u
       LEFT JOIN visits v ON v.doctor_id = u.id AND v.visit_date = CURRENT_DATE AND v.visit_type = 'OPD'
      WHERE u.role = 'DOCTOR' AND u.is_active GROUP BY u.id ORDER BY COUNT(v.id), u.id LIMIT 1`);
  return r.rows[0] ? r.rows[0].id : null;
};

exports.insertVisit = async (v, userId, client) =>
  (await exec(client)(
    `INSERT INTO visits (patient_id, visit_type, complaint, doctor_id, status, token_no, fee_amount, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [v.patientId, v.visitType, v.complaint ?? null, v.doctorId, v.status, v.tokenNo, v.fee, userId])).rows[0];

exports.isAdmitted = async (patientId, client) =>
  (await exec(client)("SELECT 1 FROM admissions WHERE patient_id = $1 AND status = 'ADMITTED'", [patientId])).rowCount > 0;

// directory with last-visit info
const LIST_FROM = `FROM patients p
  LEFT JOIN LATERAL (SELECT v.* FROM visits v WHERE v.patient_id = p.id ORDER BY v.id DESC LIMIT 1) lv ON true
  LEFT JOIN users d ON d.id = lv.doctor_id`;
const LIST_WHERE = `($1::text IS NULL OR p.name ILIKE $1 OR p.uhid ILIKE $1 OR p.phone LIKE $1)
  AND (NOT $2::boolean OR lv.visit_date = CURRENT_DATE)`;

exports.list = async ({ q, today, limit, offset }) => {
  const args = [q ? `%${q}%` : null, today === 'true'];
  const rows = (await exec()(
    `SELECT p.*, lv.id AS visit_id,lv.visit_type, lv.status AS visit_status, lv.token_no, lv.fee_amount, lv.visit_date AS last_visit_date,
            lv.complaint, lv.doctor_id AS doctor_id,d.full_name AS doctor,
            (SELECT count(*)::int FROM visits WHERE patient_id = p.id) AS visits_count,
            (SELECT u.full_name FROM users u WHERE u.id = p.created_by) AS registered_by,  (SELECT u.role
         FROM users u
         WHERE u.id = p.created_by) AS registered_by_role
     ${LIST_FROM} WHERE ${LIST_WHERE} ORDER BY p.id DESC LIMIT $3 OFFSET $4`, [...args, limit, offset])).rows;
  const total = (await exec()(`SELECT count(*)::int AS n ${LIST_FROM} WHERE ${LIST_WHERE}`, args)).rows[0].n;
  return { rows, total };
};


exports.visitsOf = async (patientId) =>
  (await exec()(
    `SELECT v.*, u.full_name AS doctor FROM visits v LEFT JOIN users u ON u.id = v.doctor_id
      WHERE v.patient_id = $1 ORDER BY v.id DESC LIMIT 50`, [patientId])).rows;

exports.currentAdmission = async (patientId) =>
  (await exec()(
    `SELECT a.id, a.admitted_at, r.room_no, r.room_type FROM admissions a JOIN rooms r ON r.id = a.room_id
      WHERE a.patient_id = $1 AND a.status = 'ADMITTED'`, [patientId])).rows[0];

exports.listVisits = async ({ date, status, type, doctorId, limit, offset }) => {
  const where = `v.visit_date = COALESCE($1::date, CURRENT_DATE) AND ($2::text IS NULL OR v.status = $2)
     AND ($3::text IS NULL OR v.visit_type = $3) AND ($4::bigint IS NULL OR v.doctor_id = $4)`;
  const args = [date || null, status || null, type || null, doctorId || null];
  const rows = (await exec()(
    `SELECT v.*, p.uhid, p.name, p.age, p.gender, p.phone, p.allergies, d.full_name AS doctor,
            EXISTS (SELECT 1 FROM vitals t WHERE t.patient_id = v.patient_id AND t.recorded_at::date = v.visit_date) AS vitals_done
       FROM visits v JOIN patients p ON p.id = v.patient_id LEFT JOIN users d ON d.id = v.doctor_id
      WHERE ${where} ORDER BY v.token_no NULLS LAST, v.id LIMIT $5 OFFSET $6`, [...args, limit, offset])).rows;
  const total = (await exec()(`SELECT count(*)::int AS n FROM visits v WHERE ${where}`, args)).rows[0].n;
  return { rows, total };
};
// ---- full history (one patient) ----
exports.history = async (id) => {
  const q = async (sql) => (await exec()(sql, [id])).rows;
  return {
    visits: await q(`SELECT v.id, v.visit_date, v.visit_type, v.status, v.token_no, v.fee_amount, v.complaint, u.full_name AS doctor
                       FROM visits v LEFT JOIN users u ON u.id = v.doctor_id WHERE v.patient_id = $1 ORDER BY v.id DESC`),
    consultations: await q(`SELECT c.id, c.visit_id, c.diagnosis, c.notes, c.follow_up_date, c.allergy_override_reason, c.created_at,
        u.full_name AS doctor, (SELECT pr.status FROM prescriptions pr WHERE pr.consultation_id = c.id) AS prescription_status,
        (SELECT COALESCE(json_agg(json_build_object('medicine', m.name, 'dose', pi.dose, 'pattern', pi.pattern, 'days', pi.days, 'quantity', pi.quantity)), '[]'::json)
           FROM prescriptions pr JOIN prescription_items pi ON pi.prescription_id = pr.id JOIN medicines m ON m.id = pi.medicine_id
          WHERE pr.consultation_id = c.id) AS medicines
      FROM consultations c JOIN users u ON u.id = c.doctor_id WHERE c.patient_id = $1 ORDER BY c.id DESC`),
    vitals: await q(`SELECT * FROM vitals WHERE patient_id = $1 ORDER BY recorded_at DESC LIMIT 10`),
    labOrders: await q(`SELECT o.id, o.order_date, t.name AS test, o.priority, o.status, o.sample_no, o.price_amount
                          FROM lab_orders o JOIN lab_test_master t ON t.id = o.test_id WHERE o.patient_id = $1 ORDER BY o.id DESC`),
    therapies: await q(`SELECT s.id, t.name AS therapy, s.status, s.slot_start, s.charge_amount, s.vip_extra_charge, s.adverse_event
                          FROM therapy_sessions s JOIN therapy_master t ON t.id = s.therapy_id WHERE s.patient_id = $1 ORDER BY s.id DESC`),
    admissions: await q(`SELECT a.id, a.status, a.admitted_at, a.discharged_at, r.room_no, r.room_type, r.daily_charge
                           FROM admissions a JOIN rooms r ON r.id = a.room_id WHERE a.patient_id = $1 ORDER BY a.id DESC`),
    insuranceClaims: await q(`SELECT c.id, i.name AS insurer, c.policy_no, c.claim_amount, c.status
                                FROM insurance_claims c JOIN insurers i ON i.id = c.insurer_id WHERE c.patient_id = $1 ORDER BY c.id DESC`),
    documents: await q(`SELECT id, doc_type, file_name, uploaded_at, is_void FROM documents WHERE patient_id = $1 ORDER BY id DESC`),
  };
};

exports.listDoctors = async () =>
  (await exec()(
    `SELECT id, full_name, role FROM users
      WHERE role IN ('DOCTOR','ADMIN') AND is_active ORDER BY full_name`)).rows;
 
  exports.patient=async()=>
    (await exec()(
      `SELECT id,name,uhid FROM patients` 
    )).rows