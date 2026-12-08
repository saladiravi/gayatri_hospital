// Therapy session life cycle:
//   AWAITING_SCHEDULE -> SCHEDULED -> CHECKED_IN -> IN_PROGRESS -> COMPLETED      (or CANCELLED before completion)
// Rules:
//  - therapist or room double booking is blocked by the DATABASE (exclusion constraint) -> 409 TIME_CLASH
//  - check-in shows warnings when vitals or consent are missing
//  - an adverse event (mild/moderate/severe) automatically raises a Quality incident
//  - a completed session is never edited; corrections go to Doctor Reports
const AppError = require('../../utils/appError');
const audit = require('../../utils/audit');
const { page, list } = require('../../utils/paginate');
const { withTransaction } = require('../../db/pool');
const quality = require('../quality/quality.service');
const repo = require('./panchakarma.repo');

const SEVERITY = { MILD: 'Low', MODERATE: 'Moderate', SEVERE: 'High' };

// ---- masters ----
exports.listTherapies = (onlyActive) => repo.listTherapies(onlyActive);
exports.createTherapy = (input, user) => withTransaction(async (c) => {
  const t = await repo.insertTherapy(input, c); // duplicate name -> unique violation -> 409
  await audit(c, user, `ADD_THERAPY ${t.name}`, 'therapy_master', t.id);
  return t;
});
exports.updateTherapy = (id, data, user) => withTransaction(async (c) => {
  if (!(await repo.findTherapy(id, c))) throw new AppError(404, 'THERAPY_NOT_FOUND', 'Therapy not found');
  const t = await repo.updateTherapy(id, data, c);
  await audit(c, user, `EDIT_THERAPY ${t.name}`, 'therapy_master', id);
  return t;
});
exports.listNamed = (table) => repo.listNamed(table);
exports.createNamed = (table, label, { name }, user) => withTransaction(async (c) => {
  const row = await repo.insertNamed(table, name, c);
  await audit(c, user, `ADD_${label} ${name}`, table, row.id);
  return row;
});

// ---- sessions ----
exports.listSessions = async (q) => { const p = page(q); const { rows, total } = await repo.listSessions({ ...q, ...p }); return list(rows, total, p); };

exports.order = (input, user) => withTransaction(async (c) => {
  if (!(await repo.patientExists(input.patientId, c))) throw new AppError(404, 'PATIENT_NOT_FOUND', 'Patient not found');
  const therapy = await repo.findTherapy(input.therapyId, c);
  if (!therapy || !therapy.is_active) throw new AppError(404, 'THERAPY_NOT_FOUND', 'Therapy not found or inactive');
  const s = await repo.insertSession({ ...input, charge: therapy.charge }, user.id, c); // price copied now: later price changes do not alter this bill
  await audit(c, user, `ORDER_THERAPY ${therapy.name}`, 'therapy_sessions', s.id);
  return s;
});

async function load(c, id, allowed) {
  const s = await repo.lockSession(id, c);
  if (!s) throw new AppError(404, 'SESSION_NOT_FOUND', 'Therapy session not found');
  if (!allowed.includes(s.status)) throw new AppError(409, 'WRONG_STATUS', `Session is ${s.status}; this action needs ${allowed.join(' or ')}`);
  return s;
}

const scheduleAs = (label) => (id, input, user) => withTransaction(async (c) => {
  const s = await load(c, id, label === 'RESCHEDULE' ? ['SCHEDULED'] : ['AWAITING_SCHEDULE', 'SCHEDULED']);
  if (!(await repo.activeNamed('therapists', input.therapistId, c))) throw new AppError(400, 'INVALID_THERAPIST', 'Therapist not found or inactive');
  if (!(await repo.activeNamed('therapy_rooms', input.therapyRoomId, c))) throw new AppError(400, 'INVALID_ROOM', 'Therapy room not found or inactive');
  const start = new Date(input.slotStart);
  const end = input.slotEnd ? new Date(input.slotEnd) : new Date(start.getTime() + s.duration_min * 60000);
  if (end <= start) throw new AppError(400, 'INVALID_SLOT', 'End time must be after the start time');
  const row = await repo.schedule(id, { ...input, slotStart: start.toISOString(), slotEnd: end.toISOString() }, c); // clash -> 23P01 -> 409
  await audit(c, user, label, 'therapy_sessions', id);
  return row;
});
exports.schedule = scheduleAs('SCHEDULE_THERAPY');
exports.reschedule = scheduleAs('RESCHEDULE');

exports.checkIn = (id, user) => withTransaction(async (c) => {
  const s = await load(c, id, ['SCHEDULED']);
  const vitalsId = await repo.todaysVitalsId(s.patient_id, c);
  const row = await repo.checkIn(id, vitalsId, s.general_consent, c);
  const warnings = [];
  if (!vitalsId) warnings.push('Vitals not recorded today');
  if (!s.general_consent) warnings.push('Consent not recorded');
  await audit(c, user, 'THERAPY_CHECK_IN', 'therapy_sessions', id);
  return { session: row, warnings };
});

exports.start = (id, user) => withTransaction(async (c) => {
  await load(c, id, ['CHECKED_IN']);
  const row = await repo.start(id, c);
  await audit(c, user, 'THERAPY_START', 'therapy_sessions', id);
  return row;
});

exports.complete = (id, { adverseEvent, notes }, user) => withTransaction(async (c) => {
  const s = await load(c, id, ['IN_PROGRESS']);
  const row = await repo.complete(id, adverseEvent, notes, c);
  let incident = null;
  if (adverseEvent !== 'NONE') {
    incident = await quality.createIncidentInTx(c, {
      incidentType: 'Panchakarma adverse event', severity: SEVERITY[adverseEvent], patientId: s.patient_id,
      description: `${adverseEvent} adverse event during therapy session ${id}. ${notes || ''}`.trim(), immediateAction: notes,
    }, user);
  }
  await audit(c, user, `THERAPY_COMPLETE ${adverseEvent}`, 'therapy_sessions', id);
  return { session: row, incident };
});

exports.cancel = (id, { reason }, user) => withTransaction(async (c) => {
  await load(c, id, ['AWAITING_SCHEDULE', 'SCHEDULED', 'CHECKED_IN', 'IN_PROGRESS']);
  const row = await repo.cancel(id, reason, c);
  await audit(c, user, 'THERAPY_CANCEL', 'therapy_sessions', id);
  return row;
});

exports.setVip = (id, { amount }, user) => withTransaction(async (c) => {
  await load(c, id, ['AWAITING_SCHEDULE', 'SCHEDULED', 'CHECKED_IN', 'IN_PROGRESS']);
  const row = await repo.setVip(id, amount, c);
  await audit(c, user, `THERAPY_VIP ${amount}`, 'therapy_sessions', id);
  return row;
});
