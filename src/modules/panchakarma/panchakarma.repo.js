const { exec } = require('../../db/pool');
const { buildUpdate } = require('../../utils/sql');

// ---- masters ----
exports.listTherapies = async (onlyActive) =>
  (await exec()('SELECT * FROM therapy_master WHERE ($1::boolean IS NOT TRUE OR is_active) ORDER BY category, name', [onlyActive || false])).rows;
exports.insertTherapy = async (t, client) =>
  (await exec(client)(
    `INSERT INTO therapy_master (name, category, duration_min, charge, sessions_per_course, materials) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [t.name, t.category, t.durationMin, t.charge, t.sessionsPerCourse ?? 1, t.materials ?? null])).rows[0];
exports.updateTherapy = async (id, data, client) => {
  const q = buildUpdate('therapy_master', id, data, {
    name: 'name', category: 'category', durationMin: 'duration_min', charge: 'charge', sessionsPerCourse: 'sessions_per_course', materials: 'materials', isActive: 'is_active',
  });
  return (await exec(client)(q.text, q.values)).rows[0];
};
exports.findTherapy = async (id, client) => (await exec(client)('SELECT * FROM therapy_master WHERE id = $1', [id])).rows[0];
exports.listNamed = async (table) => (await exec()(`SELECT * FROM ${table} WHERE is_active ORDER BY name`)).rows; // table name is code-controlled
exports.insertNamed = async (table, name, client) => (await exec(client)(`INSERT INTO ${table} (name) VALUES ($1) RETURNING *`, [name])).rows[0];
exports.activeNamed = async (table, id, client) => (await exec(client)(`SELECT 1 FROM ${table} WHERE id = $1 AND is_active`, [id])).rowCount > 0;

// ---- sessions ----
exports.listSessions = async ({ date, status, patientId, limit, offset }) => {
  const where = `($1::date IS NULL OR s.slot_start::date = $1) AND ($2::text IS NULL OR s.status = $2) AND ($3::bigint IS NULL OR s.patient_id = $3)`;
  const args = [date || null, status || null, patientId || null];
  const rows = (await exec()(
    `SELECT s.*, p.uhid, p.name AS patient, t.name AS therapy, t.duration_min, th.name AS therapist, r.name AS therapy_room, u.full_name AS ordered_by_name
       FROM therapy_sessions s JOIN patients p ON p.id = s.patient_id JOIN therapy_master t ON t.id = s.therapy_id
       LEFT JOIN therapists th ON th.id = s.therapist_id LEFT JOIN therapy_rooms r ON r.id = s.therapy_room_id LEFT JOIN users u ON u.id = s.ordered_by
      WHERE ${where} ORDER BY s.slot_start NULLS FIRST, s.id LIMIT $4 OFFSET $5`, [...args, limit, offset])).rows;
  const total = (await exec()(`SELECT count(*)::int AS n FROM therapy_sessions s WHERE ${where}`, args)).rows[0].n;
  return { rows, total };
};
exports.lockSession = async (id, client) =>
  (await exec(client)(
    `SELECT s.*, t.duration_min, p.general_consent FROM therapy_sessions s JOIN therapy_master t ON t.id = s.therapy_id JOIN patients p ON p.id = s.patient_id
      WHERE s.id = $1 FOR UPDATE OF s`, [id])).rows[0];
exports.patientExists = async (id, client) => (await exec(client)('SELECT 1 FROM patients WHERE id = $1', [id])).rowCount > 0;
exports.insertSession = async (s, userId, client) =>
  (await exec(client)(
    `INSERT INTO therapy_sessions (patient_id, visit_id, admission_id, therapy_id, ordered_by, charge_amount, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [s.patientId, s.visitId ?? null, s.admissionId ?? null, s.therapyId, userId, s.charge, userId])).rows[0];
exports.schedule = async (id, s, client) =>
  (await exec(client)(
    `UPDATE therapy_sessions SET therapist_id = $2, therapy_room_id = $3, slot_start = $4, slot_end = $5, status = 'SCHEDULED', updated_at = now()
      WHERE id = $1 RETURNING *`, [id, s.therapistId, s.therapyRoomId, s.slotStart, s.slotEnd])).rows[0];
exports.todaysVitalsId = async (patientId, client) =>
  (await exec(client)('SELECT id FROM vitals WHERE patient_id = $1 AND recorded_at::date = CURRENT_DATE ORDER BY recorded_at DESC LIMIT 1', [patientId])).rows[0]?.id;
exports.checkIn = async (id, vitalsId, consent, client) =>
  (await exec(client)(
    `UPDATE therapy_sessions SET status = 'CHECKED_IN', checked_in_at = now(), vitals_id = $2, consent_verified = $3, updated_at = now() WHERE id = $1 RETURNING *`,
    [id, vitalsId ?? null, consent])).rows[0];
exports.start = async (id, client) =>
  (await exec(client)("UPDATE therapy_sessions SET status = 'IN_PROGRESS', started_at = now(), updated_at = now() WHERE id = $1 RETURNING *", [id])).rows[0];
exports.complete = async (id, adverse, notes, client) =>
  (await exec(client)(
    `UPDATE therapy_sessions SET status = 'COMPLETED', completed_at = now(), adverse_event = $2, notes = $3, updated_at = now() WHERE id = $1 RETURNING *`,
    [id, adverse, notes ?? null])).rows[0];
exports.cancel = async (id, reason, client) =>
  (await exec(client)("UPDATE therapy_sessions SET status = 'CANCELLED', cancel_reason = $2, updated_at = now() WHERE id = $1 RETURNING *", [id, reason])).rows[0];
exports.setVip = async (id, amount, client) =>
  (await exec(client)('UPDATE therapy_sessions SET vip_extra_charge = $2, updated_at = now() WHERE id = $1 RETURNING *', [id, amount])).rows[0];
