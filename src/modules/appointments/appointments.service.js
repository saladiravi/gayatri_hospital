// Appointment rules:
//  - time slots 09:00 - 17:30 in 30-minute steps; date not in the past
//  - a new booking is PENDING until it is approved (CONFIRMED) or rejected (REJECTED)
//  - one pending or confirmed appointment per doctor per slot
//  - only PENDING or CONFIRMED appointments can be edited or cancelled
//  - a reminder is queued when an appointment is approved
const config = require('../../config');
const AppError = require('../../utils/appError');
const audit = require('../../utils/audit');
const { withTransaction } = require('../../db/pool');
const repo = require('./appointments.repo');

const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const today = () => new Date().toISOString().slice(0, 10);

function checkSlot(date, time) {
  const m = toMin(time);
  if (m < toMin(config.hours.open) || m > toMin(config.hours.close) || m % config.hours.slotMinutes !== 0) {
    throw new AppError(400, 'INVALID_SLOT', `Time must be between ${config.hours.open} and ${config.hours.close} in ${config.hours.slotMinutes}-minute steps`);
  }
  if (date < today()) throw new AppError(400, 'DATE_IN_PAST', 'Appointment date cannot be in the past');
}

// shared with the consultation module (follow-up). Runs inside the caller's transaction.
exports.createInTx = async (client, input, user) => {
  checkSlot(input.apptDate, input.apptTime);
  if (!(await repo.patientExists(input.patientId, client))) throw new AppError(404, 'PATIENT_NOT_FOUND', 'Patient not found');
  if (!(await repo.isActiveDoctor(input.doctorId, client))) throw new AppError(400, 'INVALID_DOCTOR', 'Doctor does not exist or is inactive');
  if (await repo.slotTaken(input.doctorId, input.apptDate, input.apptTime, null, client)) {
    throw new AppError(409, 'SLOT_TAKEN', 'This doctor already has an appointment at that time');
  }
  const appt = await repo.insert(input, user.id, client);
  await audit(client, user, 'BOOK_APPOINTMENT', 'appointments', appt.id);
  return appt;
};

exports.firstFreeSlot = async (client, doctorId, date) => {
  const taken = new Set(await repo.takenTimes(doctorId, date, client));
  for (let m = toMin('10:00'); m <= toMin(config.hours.close); m += config.hours.slotMinutes) {
    const t = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    if (!taken.has(t)) return t;
  }
  throw new AppError(409, 'NO_FREE_SLOT', 'No free slot on the follow-up date');
};

exports.create = (input, user) => withTransaction((c) => exports.createInTx(c, input, user));

exports.list = (q) => repo.list(q);

async function loadInStatus(client, id, allowed) {
  const a = await repo.find(id, client);
  if (!a) throw new AppError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment not found');
  if (!allowed.includes(a.status)) throw new AppError(409, 'INVALID_STATUS', `Appointment is already ${a.status.toLowerCase()}`);
  return a;
}

const OPEN = ['PENDING', 'CONFIRMED'];

exports.update = (id, data, user) =>
  withTransaction(async (c) => {
    const a = await loadInStatus(c, id, OPEN);
    const next = { doctorId: data.doctorId ?? a.doctor_id, date: data.apptDate ?? a.appt_date, time: data.apptTime ?? a.appt_time };
    if (data.apptDate || data.apptTime) checkSlot(next.date, next.time.slice(0, 5));
    if (data.doctorId && !(await repo.isActiveDoctor(data.doctorId, c))) throw new AppError(400, 'INVALID_DOCTOR', 'Doctor does not exist or is inactive');
    if (await repo.slotTaken(next.doctorId, next.date, next.time.slice(0, 5), id, c)) throw new AppError(409, 'SLOT_TAKEN', 'This doctor already has an appointment at that time');
    const updated = await repo.update(id, data, c);
    await audit(c, user, 'EDIT_APPOINTMENT', 'appointments', id);
    return updated;
  });

const changeStatus = (from, status, label) => (id, user) =>
  withTransaction(async (c) => {
    await loadInStatus(c, id, from);
    const a = await repo.setStatus(id, status, c);
    if (status === 'CONFIRMED') await repo.queueReminder(a, c);
    await audit(c, user, label, 'appointments', id);
    return a;
  });

exports.approve = changeStatus(['PENDING'], 'CONFIRMED', 'APPROVE_APPOINTMENT');
exports.reject = changeStatus(['PENDING'], 'REJECTED', 'REJECT_APPOINTMENT');
exports.cancel = changeStatus(OPEN, 'CANCELLED', 'CANCEL_APPOINTMENT');