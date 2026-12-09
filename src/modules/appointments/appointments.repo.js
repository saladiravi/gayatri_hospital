const { exec } = require('../../db/pool');
const { buildUpdate } = require('../../utils/sql');

exports.find = async (id, client) => (await exec(client)('SELECT * FROM appointments WHERE id = $1', [id])).rows[0];

exports.isActiveDoctor = async (id, client) =>
  (await exec(client)("SELECT 1 FROM users WHERE id = $1 AND role IN ('DOCTOR','ADMIN') AND is_active", [id])).rowCount > 0;

exports.patientExists = async (id, client) => (await exec(client)('SELECT 1 FROM patients WHERE id = $1', [id])).rowCount > 0;

exports.slotTaken = async (doctorId, date, time, excludeId, client) =>
  (await exec(client)(
    `SELECT 1 FROM appointments WHERE doctor_id = $1 AND appt_date = $2 AND appt_time = $3 AND status = 'CONFIRMED'
        AND ($4::bigint IS NULL OR id <> $4)`, [doctorId, date, time, excludeId || null])).rowCount > 0;

exports.insert = async (a, userId, client) =>
  (await exec(client)(
    `INSERT INTO appointments (patient_id, doctor_id, problem, appt_date, appt_time, duration_min, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [a.patientId, a.doctorId, a.problem ?? null, a.apptDate, a.apptTime, a.durationMin ?? 45, userId])).rows[0];

exports.queueReminder = (appt, client) =>
  exec(client)(
    `INSERT INTO appointment_reminders (appointment_id, channel, send_at)
     VALUES ($1, 'SMS', GREATEST(now(), ($2::date + $3::time) - interval '1 day'))`, [appt.id, appt.appt_date, appt.appt_time]);


 
exports.update = async (id, data, client) => {
  const q = buildUpdate('appointments', id, data, {
    doctorId: 'doctor_id', problem: 'problem', apptDate: 'appt_date', apptTime: 'appt_time', durationMin: 'duration_min',
  }, 'updated_at = now()');
  return (await exec(client)(q.text, q.values)).rows[0];
};

exports.setStatus = async (id, status, client) =>
  (await exec(client)('UPDATE appointments SET status = $2, updated_at = now() WHERE id = $1 RETURNING *', [id, status])).rows[0];

exports.list = async ({ date, doctorId, patientId, status, limit, offset }) => {
  const where = `($1::date IS NULL OR a.appt_date = $1) AND ($2::bigint IS NULL OR a.doctor_id = $2)
     AND ($3::bigint IS NULL OR a.patient_id = $3) AND ($4::text IS NULL OR a.status = $4)`;
  const args = [date || null, doctorId || null, patientId || null, status || null];
  const rows = (await exec()(
    `SELECT a.*, p.uhid, p.name AS patient, p.phone, d.full_name AS doctor, u.username AS booked_by
       FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN users d ON d.id = a.doctor_id LEFT JOIN users u ON u.id = a.created_by
      WHERE ${where} ORDER BY a.appt_date, a.appt_time LIMIT $5 OFFSET $6`, [...args, limit, offset])).rows;
  const total = (await exec()(`SELECT count(*)::int AS n FROM appointments a WHERE ${where}`, args)).rows[0].n;
  return { rows, total };
}; 

// first free 30-minute slot of the day for a doctor (used for follow-ups)
exports.takenTimes = async (doctorId, date, client) =>
  (await exec(client)(
    `SELECT to_char(appt_time, 'HH24:MI') AS t FROM appointments WHERE doctor_id = $1 AND appt_date = $2 AND status = 'CONFIRMED'`,
    [doctorId, date])).rows.map((r) => r.t);


 
