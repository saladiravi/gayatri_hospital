const { exec } = require('../../db/pool');
const { buildUpdate } = require('../../utils/sql');

exports.find = async (id, client) => (await exec(client)('SELECT * FROM appointments WHERE id = $1', [id])).rows[0];

exports.isActiveDoctor = async (id, client) =>
  (await exec(client)("SELECT 1 FROM users WHERE id = $1 AND role IN ('DOCTOR','ADMIN') AND is_active", [id])).rowCount > 0;

exports.patientExists = async (id, client) => (await exec(client)('SELECT 1 FROM patients WHERE id = $1', [id])).rowCount > 0;

exports.slotTaken = async (doctorId, date, time, excludeId, client) =>
  (await exec(client)(
    `SELECT 1 FROM appointments WHERE doctor_id = $1 AND appt_date = $2 AND appt_time = $3 AND status IN ('PENDING','CONFIRMED')
        AND ($4::bigint IS NULL OR id <> $4)`, [doctorId, date, time, excludeId || null])).rowCount > 0;

exports.insert = async (a, userId, client) =>
  (await exec(client)(
    `INSERT INTO appointments (patient_id, doctor_id, problem, appt_date, appt_time, status, created_by)
     VALUES ($1,$2,$3,$4,$5,'PENDING',$6) RETURNING *`,
    [a.patientId, a.doctorId, a.problem ?? null, a.apptDate, a.apptTime, userId])).rows[0];

exports.queueReminder = (appt, client) =>
  exec(client)(
    `INSERT INTO appointment_reminders (appointment_id, channel, send_at)
     VALUES ($1, 'SMS', GREATEST(now(), ($2::date + $3::time) - interval '1 day'))`, [appt.id, appt.appt_date, appt.appt_time]);


 
exports.update = async (id, data, client) => {
  const q = buildUpdate('appointments', id, data, {
    doctorId: 'doctor_id', problem: 'problem', apptDate: 'appt_date', apptTime: 'appt_time',
  }, 'updated_at = now()');
  return (await exec(client)(q.text, q.values)).rows[0];
};

exports.setStatus = async (id, status, client) =>
  (await exec(client)('UPDATE appointments SET status = $2, updated_at = now() WHERE id = $1 RETURNING *', [id, status])).rows[0];

// exports.list = async ({ date, doctorId, patientId, status }) => {
//   const where = `($1::date IS NULL OR a.appt_date = $1) AND ($2::bigint IS NULL OR a.doctor_id = $2)
//      AND ($3::bigint IS NULL OR a.patient_id = $3) AND ($4::text IS NULL OR a.status = $4)`;
//   const args = [date || null, doctorId || null, patientId || null, status || null];
//   const rows = (await exec()(
//     `SELECT a.*, p.uhid, p.name AS patient, p.phone, d.full_name AS doctor,u.role AS Booked_By_role, u.full_name AS booked_by
//        FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN users d ON d.id = a.doctor_id LEFT JOIN users u ON u.id = a.created_by
//       WHERE ${where} ORDER BY a.appt_date, a.appt_time`, args)).rows;
//   return rows;
// };

 exports.list = async ({ date, doctorId, patientId, status }) => {
  const where = `($1::date IS NULL OR a.appt_date = $1) AND ($2::bigint IS NULL OR a.doctor_id = $2)
     AND ($3::bigint IS NULL OR a.patient_id = $3) AND ($4::text IS NULL OR a.status = $4)`;
  const args = [date || null, doctorId || null, patientId || null, status || null];
  const rows = (await exec()(
    `SELECT a.*, to_char(a.appt_time, 'FMHH12:MI AM') AS appt_time_12h,
            p.uhid, p.name AS patient, p.phone, d.full_name AS doctor,
            u.full_name AS booked_by, u.role AS booked_by_role
       FROM appointments a
       JOIN patients p ON p.id = a.patient_id
       JOIN users d ON d.id = a.doctor_id
       LEFT JOIN users u ON u.id = a.created_by
      WHERE ${where}
      ORDER BY a.appt_date, a.appt_time`, args)).rows;
  return rows;
};

exports.takenTimes = async (doctorId, date, client) =>
  (await exec(client)(
    `SELECT to_char(appt_time, 'HH24:MI') AS t FROM appointments WHERE doctor_id = $1 AND appt_date = $2 AND status IN ('PENDING','CONFIRMED')`,
    [doctorId, date])).rows.map((r) => r.t);