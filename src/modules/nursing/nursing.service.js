// Nursing rules:
//  - vitals belong to an OPD visit OR an admitted patient; abnormal values are flagged (SRS 6.5)
//  - notes and care plans can only be added for a patient who is currently ADMITTED
const AppError = require('../../utils/appError');
const audit = require('../../utils/audit');
const { flags } = require('../../utils/vitals');
const { withTransaction } = require('../../db/pool');
const repo = require('./nursing.repo');

const withFlags = (v) => ({ ...v, flags: flags(v) });

exports.updateVitals = (id, input, user) =>
  withTransaction(async (c) => {
    if (!/^\d+$/.test(id)) throw new AppError(404, 'VITALS_NOT_FOUND', 'Vitals not found');
    const vitals = await repo.updateVitals(id, input, c);
    if (!vitals) throw new AppError(404, 'VITALS_NOT_FOUND', 'Vitals not found');
    await audit(c, user, 'UPDATE_VITALS', 'vitals', vitals.id);
    return withFlags(vitals);
  });

exports.recordVitals = (input, user) =>
  withTransaction(async (c) => {
    if (!(await repo.patientExists(input.patientId, c))) throw new AppError(404, 'PATIENT_NOT_FOUND', 'Patient not found');
    if (input.visitId) {
      const v = await repo.visit(input.visitId, c);
      if (!v || v.patient_id !== input.patientId) throw new AppError(400, 'VISIT_MISMATCH', 'Visit does not belong to this patient');
    }
   if (input.admissionId) {
      const a = await repo.admission(input.admissionId, c);
      if (!a || a.patient_id !== input.patientId) throw new AppError(400, 'ADMISSION_MISMATCH', 'Admission does not belong to this patient');
      if (a.status !== 'ADMITTED') throw new AppError(409, 'NOT_ADMITTED', 'Patient is no longer admitted');
    } 
    const vitals = await repo.insertVitals(input, user.id, c);
    await audit(c, user, 'RECORD_VITALS', 'vitals', vitals.id);
    return withFlags(vitals);
  });

exports.history = async (patientId, { limit = 20 }) => (await repo.vitalsOf(patientId, limit)).map(withFlags);

exports.queue = (filters) => repo.queue(filters);

async function activeAdmission(client, id) {
  const a = await repo.admission(id, client);
  if (!a) throw new AppError(404, 'ADMISSION_NOT_FOUND', 'Admission not found');
  if (a.status !== 'ADMITTED') throw new AppError(409, 'NOT_ADMITTED', 'Patient is no longer admitted');
}

exports.addNote = (input, user) =>
  withTransaction(async (c) => {
    await activeAdmission(c, input.admissionId);
    const n = await repo.insertNote(input, user.id, c);
    await audit(c, user, `NURSING_NOTE ${input.shift}`, 'nursing_notes', n.id);
    return n;
  });

exports.addPlan = (input, user) =>
  withTransaction(async (c) => {
    await activeAdmission(c, input.admissionId);
    const p = await repo.insertPlan(input, user.id, c);
    await audit(c, user, 'CARE_PLAN', 'care_plans', p.id);
    return p;
  });

exports.notes = (admissionId) => repo.notesOf(admissionId);
exports.plans = (admissionId) => repo.plansOf(admissionId);
