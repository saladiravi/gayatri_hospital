const { exec } = require('../../db/pool');

exports.listRooms = async () =>
  (await exec()(
    `SELECT r.id, r.room_no, r.room_type, r.daily_charge,
            a.id AS admission_id, p.id AS patient_id, p.uhid, p.name AS patient, a.admitted_at,
            CASE WHEN a.id IS NULL THEN NULL ELSE (CURRENT_DATE - a.admitted_at::date) + 1 END AS days,
            (a.id IS NOT NULL) AS occupied
       FROM rooms r
       LEFT JOIN admissions a ON a.room_id = r.id AND a.status = 'ADMITTED'
       LEFT JOIN patients p ON p.id = a.patient_id
      WHERE r.is_active ORDER BY r.room_no`)).rows;

exports.lockRoom = async (id, client) => (await exec(client)('SELECT * FROM rooms WHERE id = $1 FOR UPDATE', [id])).rows[0];
exports.roomOccupied = async (id, client) =>
  (await exec(client)("SELECT 1 FROM admissions WHERE room_id = $1 AND status = 'ADMITTED'", [id])).rowCount > 0;
  
exports.patient = async (id, client) => (await exec(client)('SELECT id, name, general_consent FROM patients WHERE id = $1', [id])).rows[0];
exports.setPatientConsent = (id, client) => exec(client)('UPDATE patients SET general_consent = true, updated_at = now() WHERE id = $1', [id]);
exports.patientAdmitted = async (id, client) =>
  (await exec(client)("SELECT 1 FROM admissions WHERE patient_id = $1 AND status = 'ADMITTED'", [id])).rowCount > 0;

exports.lockVisit = async (id, client) => (await exec(client)('SELECT * FROM visits WHERE id = $1 FOR UPDATE', [id])).rows[0];
exports.visitHasAdmission = async (visitId, client) =>
  (await exec(client)('SELECT 1 FROM admissions WHERE visit_id = $1', [visitId])).rowCount > 0;
exports.setVisitStatus = (id, status, client) => exec(client)('UPDATE visits SET status = $2 WHERE id = $1', [id, status]);
exports.insertIpdVisit = async (v, userId, client) =>
  (await exec(client)(
    `INSERT INTO visits (patient_id, visit_type, complaint, doctor_id, status, fee_amount, converted_from_visit_id, created_by)
     VALUES ($1,'IPD',$2,$3,'ADMITTED',0,$4,$5) RETURNING *`,
    [v.patientId, v.reason ?? null, v.doctorId ?? null, v.fromVisitId, userId])).rows[0];

exports.isActiveDoctor = async (doctorId, client) =>
  (await exec(client)("SELECT 1 FROM users WHERE id = $1 AND role IN ('DOCTOR','ADMIN') AND is_active", [doctorId])).rowCount > 0;

exports.insertAdmission = async (a, userId, client) =>
  (await exec(client)(
    `INSERT INTO admissions (patient_id, visit_id, room_id, doctor_id, reason, general_consent, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [a.patientId, a.visitId, a.roomId, a.doctorId ?? null, a.reason ?? null, a.generalConsent, userId])).rows[0];

const SELECT_ADM = `SELECT a.*, p.uhid, p.name AS patient, p.age, p.gender, p.allergies, r.room_no, r.room_type, r.daily_charge,
    d.full_name AS doctor, (COALESCE(a.discharged_at, now())::date - a.admitted_at::date) + 1 AS days
  FROM admissions a JOIN patients p ON p.id = a.patient_id JOIN rooms r ON r.id = a.room_id LEFT JOIN users d ON d.id = a.doctor_id`;

exports.findAdmission = async (id) => (await exec()(`${SELECT_ADM} WHERE a.id = $1`, [id])).rows[0];

exports.listAdmissions = async ({ status, q, limit, offset }) => {
  const where = `($1::text IS NULL OR a.status = $1) AND ($2::text IS NULL OR p.name ILIKE $2 OR p.uhid ILIKE $2)`;
  const args = [status || null, q ? `%${q}%` : null];
  const rows = (await exec()(`${SELECT_ADM} WHERE ${where} ORDER BY a.id DESC LIMIT $3 OFFSET $4`, [...args, limit, offset])).rows;
  const total = (await exec()(
    `SELECT count(*)::int AS n FROM admissions a JOIN patients p ON p.id = a.patient_id WHERE ${where}`, args)).rows[0].n;
  return { rows, total };
};


exports.createRoom = async (data, client) => {
    return (await exec(client)(
        `INSERT INTO rooms
        (room_no, room_type, daily_charge, is_active)
        VALUES ($1, $2, $3, $4)
        RETURNING *`,
        [
            data.room_no,
            data.room_type,
            data.daily_charge,
            data.is_active ?? true
        ]
    )).rows[0];
};