// Appointment rules:
//  - time slots 09:00 - 17:30 in 30-minute steps; date not in the past
//  - one confirmed appointment per doctor per slot
//  - only CONFIRMED appointments can be edited, completed or cancelled
//  - a reminder is queued when an appointment is booked
const config = require('../../config');
const AppError = require('../../utils/appError');
const audit = require('../../utils/audit');
const { page, list } = require('../../utils/paginate');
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
  await repo.queueReminder(appt, client);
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

exports.list = async (q) => {
  const p = page(q);
  const { rows, total } = await repo.list({ ...q, ...p });
  return list(rows, total, p);
};
 

async function loadConfirmed(client, id) {
  const a = await repo.find(id, client);
  if (!a) throw new AppError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment not found');
  if (a.status !== 'CONFIRMED') throw new AppError(409, 'NOT_CONFIRMED', `Appointment is already ${a.status.toLowerCase()}`);
  return a;
}

exports.update = (id, data, user) =>
  withTransaction(async (c) => {
    const a = await loadConfirmed(c, id);
    const next = { doctorId: data.doctorId ?? a.doctor_id, date: data.apptDate ?? a.appt_date, time: data.apptTime ?? a.appt_time };
    if (data.apptDate || data.apptTime) checkSlot(next.date, next.time.slice(0, 5));
    if (data.doctorId && !(await repo.isActiveDoctor(data.doctorId, c))) throw new AppError(400, 'INVALID_DOCTOR', 'Doctor does not exist or is inactive');
    if (await repo.slotTaken(next.doctorId, next.date, next.time.slice(0, 5), id, c)) throw new AppError(409, 'SLOT_TAKEN', 'This doctor already has an appointment at that time');
    const updated = await repo.update(id, data, c);
    await audit(c, user, 'EDIT_APPOINTMENT', 'appointments', id);
    return updated;
  });

const finish = (status, label) => (id, user) =>
  withTransaction(async (c) => {
    await loadConfirmed(c, id);
    const a = await repo.setStatus(id, status, c);
    await audit(c, user, label, 'appointments', id);
    return a;
  });

exports.complete = finish('COMPLETED', 'COMPLETE_APPOINTMENT');
exports.cancel = finish('CANCELLED', 'CANCEL_APPOINTMENT');



exports.add=finish('COMPLETED','COMPLETE_APPOINTMENT');

 