const { exec } = require('../../db/pool');

exports.patientExists = async (id, client) => (await exec(client)('SELECT 1 FROM patients WHERE id = $1', [id])).rowCount > 0;
exports.visit = async (id, client) => (await exec(client)('SELECT id, patient_id, visit_type FROM visits WHERE id = $1', [id])).rows[0];
exports.admission = async (id, client) => (await exec(client)('SELECT id, patient_id, status FROM admissions WHERE id = $1', [id])).rows[0];

const VITAL_COLUMNS = {
  bpSystolic: 'bp_systolic',
  bpDiastolic: 'bp_diastolic',
  pulse: 'pulse',
  temperatureF: 'temperature_f',
  spo2: 'spo2',
  respRate: 'resp_rate',
  weightKg: 'weight_kg',
  painScore: 'pain_score',
  note: 'note',
};

exports.updateVitals = async (id, input, c) => {
  // Only known columns go into the SQL; values are passed as parameters
  const keys = Object.keys(VITAL_COLUMNS).filter((k) => input[k] !== undefined);
  const set = keys.map((k, i) => `${VITAL_COLUMNS[k]} = $${i + 2}`).join(', ');
  const { rows } = await exec(c)(
    `UPDATE vitals SET ${set} WHERE id = $1 RETURNING *`,
    [id, ...keys.map((k) => input[k])]);
  return rows[0];
};

exports.insertVitals = async (v, userId, client) =>
  (await exec(client)(
    `INSERT INTO vitals (patient_id, visit_id, admission_id, bp_systolic, bp_diastolic, pulse, temperature_f, spo2, resp_rate, weight_kg, pain_score, note, recorded_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
    [v.patientId, v.visitId ?? null, v.admissionId ?? null, v.bpSystolic ?? null, v.bpDiastolic ?? null, v.pulse ?? null, v.temperatureF ?? null,
     v.spo2 ?? null, v.respRate ?? null, v.weightKg ?? null, v.painScore ?? null, v.note ?? null, userId])).rows[0];
     
exports.vitalsOf = async (patientId, limit) =>
  (await exec()(
    `SELECT v.*, u.full_name AS recorded_by_name,u.role AS recorded_role FROM vitals v JOIN users u ON u.id = v.recorded_by
      WHERE v.patient_id = $1 ORDER BY v.recorded_at DESC LIMIT $2`, [patientId, limit])).rows;

// exports.queue = async () => {
//   const opdPending = (await exec()(
//     `SELECT v.id AS visit_id, v.token_no, v.status, p.id AS patient_id, p.uhid, p.name, p.age, p.gender, p.allergies, d.full_name AS doctor
//        FROM visits v JOIN patients p ON p.id = v.patient_id LEFT JOIN users d ON d.id = v.doctor_id
//       WHERE v.visit_date = CURRENT_DATE AND v.visit_type = 'OPD' AND v.status IN ('WAITING','CONSULTING')
//         AND NOT EXISTS (SELECT 1 FROM vitals t WHERE t.patient_id = v.patient_id AND t.recorded_at::date = CURRENT_DATE)
//       ORDER BY v.token_no`)).rows;
//   const admitted = (await exec()(
//     `SELECT a.id AS admission_id, p.id AS patient_id, p.uhid, p.name, p.allergies, r.room_no,
//             (SELECT max(recorded_at) FROM vitals t WHERE t.patient_id = a.patient_id) AS last_vitals_at,
//             EXISTS (SELECT 1 FROM vitals t WHERE t.patient_id = a.patient_id AND t.recorded_at::date = CURRENT_DATE) AS vitals_today,
//             EXISTS (SELECT 1 FROM care_plans c WHERE c.admission_id = a.id) AS has_care_plan
//        FROM admissions a JOIN patients p ON p.id = a.patient_id JOIN rooms r ON r.id = a.room_id
//       WHERE a.status = 'ADMITTED' ORDER BY r.room_no`)).rows;
//   return { opdPending, admitted };
// };

const STATUS_FILTERS = [
  { label: 'All', value: 'all' },
  { label: 'Waiting', value: 'waiting' },
  { label: 'Completed', value: 'completed' },
];


exports.queue = async ({ search = '', status = 'all' } = {}) => {
  // Escape % _ \ so they are searched as normal characters
  const term = `%${String(search).trim().replace(/[\\%_]/g, '\\$&')}%`;
  const filter = STATUS_FILTERS.some((f) => f.value === status) ? status : 'all';
  const params = [term, filter];

  // Waiting = no vitals today, Completed = vitals recorded today
  const where = `
    WHERE (q.name ILIKE $1 OR q.uhid ILIKE $1)
      AND ($2::text = 'all' OR q.vitals_today = ($2::text = 'completed'))`;

  const opd = (await exec()(
    `SELECT * FROM (
       SELECT v.id AS visit_id, v.token_no, v.status AS visit_status, p.id AS patient_id, p.uhid, p.name,p.phone, p.age, p.gender, p.allergies, d.full_name AS doctor,
              EXISTS (SELECT 1 FROM vitals t WHERE t.patient_id = v.patient_id AND t.recorded_at::date = CURRENT_DATE) AS vitals_today
         FROM visits v
         JOIN patients p ON p.id = v.patient_id
         LEFT JOIN users d ON d.id = v.doctor_id
        WHERE v.visit_date = CURRENT_DATE AND v.visit_type = 'OPD'
     ) q
     ${where}
       AND (q.visit_status IN ('WAITING','CONSULTING') OR q.vitals_today)
     ORDER BY q.token_no`, params)).rows;

  const admitted = (await exec()(
    `SELECT * FROM (
       SELECT a.id AS admission_id, a.visit_id, p.id AS patient_id, p.uhid, p.name,p.phone, p.age, p.gender, p.allergies, r.room_no, d.full_name AS doctor,
              (SELECT max(recorded_at) FROM vitals t WHERE t.patient_id = a.patient_id) AS last_vitals_at,
              EXISTS (SELECT 1 FROM vitals t WHERE t.patient_id = a.patient_id AND t.recorded_at::date = CURRENT_DATE) AS vitals_today,
              EXISTS (SELECT 1 FROM care_plans c WHERE c.admission_id = a.id) AS has_care_plan
         FROM admissions a
         JOIN patients p ON p.id = a.patient_id
         JOIN rooms r ON r.id = a.room_id
         LEFT JOIN users d ON d.id = a.doctor_id
        WHERE a.status = 'ADMITTED'
     ) q
     ${where}
     ORDER BY q.room_no`, params)).rows;

  const patients = [
    ...opd.map((p) => ({ ...p, type: 'OPD' })),
    ...admitted.map((p) => ({ ...p, type: 'ADMITTED' })),
  ].map((p) => ({ ...p, status: p.vitals_today ? 'COMPLETED' : 'WAITING' }));

  return { filters: STATUS_FILTERS, applied: { search, status: filter }, patients };
};
exports.insertNote = async (n, userId, client) =>
  (await exec(client)('INSERT INTO nursing_notes (admission_id, shift, note_text, created_by) VALUES ($1,$2,$3,$4) RETURNING *',
    [n.admissionId, n.shift, n.noteText, userId])).rows[0];

  exports.notesOf = async (admissionId) =>
  (await exec()(
    `SELECT n.*, u.full_name AS nurse FROM nursing_notes n LEFT JOIN users u ON u.id = n.created_by WHERE n.admission_id = $1 ORDER BY n.id DESC`, [admissionId])).rows;

exports.insertPlan = async (p, userId, client) =>
  (await exec(client)(
    `INSERT INTO care_plans (admission_id, goal, plan, review_date, created_by) VALUES ($1,$2,$3,COALESCE($4::date, CURRENT_DATE + 7),$5) RETURNING *`,
    [p.admissionId, p.goal, p.plan, p.reviewDate ?? null, userId])).rows[0];
exports.plansOf = async (admissionId) =>
  (await exec()(
    `SELECT c.*, u.full_name AS created_by_name FROM care_plans c LEFT JOIN users u ON u.id = c.created_by WHERE c.admission_id = $1 ORDER BY c.id DESC`, [admissionId])).rows;

   