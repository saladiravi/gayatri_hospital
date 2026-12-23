// Patient rules:
//  register : consent required, duplicate blocked, doctor chosen, OPD token + fee, ONE transaction
//  visit    : return visit (fee 400) for an existing patient; blocked while admitted
//  history  : full record; opening it is written to the audit log
const config = require('../../config');
const AppError = require('../../utils/appError');
const audit = require('../../utils/audit');
const { page, list } = require('../../utils/paginate');
const { withTransaction } = require('../../db/pool');
const repo = require('./patients.repo');

async function chooseDoctor(doctorId, isOpd, client) {
  if (doctorId) {
    if (!(await repo.isActiveDoctor(doctorId, client))) throw new AppError(400, 'INVALID_DOCTOR', 'Selected doctor does not exist or is inactive');
    return doctorId;
  }
  return isOpd ? repo.pickDoctorId(client) : null;
}

async function createVisit(client, patientId, input, fee, user) {
  const isOpd = input.visitType === 'OPD';
  const doctorId = await chooseDoctor(input.doctorId, isOpd, client);
  return repo.insertVisit({
    patientId, visitType: input.visitType, complaint: input.complaint, doctorId,
    status: isOpd ? 'WAITING' : 'ADMITTED',
    tokenNo: isOpd ? await repo.nextToken(client) : null,
    fee: isOpd ? fee : 0,
  }, user.id, client);
}

exports.register = async (input, user) => {
  if (!input.dpdpConsent) throw new AppError(400, 'CONSENT_REQUIRED', 'Patient consent to store health data is required');
  return withTransaction(async (client) => {
    const dup = await repo.findDuplicate(input.name, input.phone, client);
    if (dup) throw new AppError(409, 'DUPLICATE_PATIENT', `Patient already registered with UHID ${dup.uhid}. Add a return visit instead.`);
    const patient = await repo.insertPatient(input, user.id, client);
    const visit = await createVisit(client, patient.id, input, config.fees.newPatient, user);
    await audit(client, user, 'REGISTER_PATIENT', 'patients', patient.id);
    return { patient, visit };
  });
};

exports.addVisit = async (patientId, input, user) =>
  withTransaction(async (client) => {
    const patient = await repo.findById(patientId, client);
    if (!patient) throw new AppError(404, 'PATIENT_NOT_FOUND', 'Patient not found');
    if (await repo.isAdmitted(patientId, client)) throw new AppError(409, 'ALREADY_ADMITTED', 'Patient is currently admitted');
    const visit = await createVisit(client, patientId, input, config.fees.returnVisit, user);
    await audit(client, user, `ADD_VISIT ${input.visitType}`, 'visits', visit.id);
    return { patient, visit };
  });
        
exports.list = async (q) => { 
  const p = page(q);
  const { rows, total } = await repo.list({ ...q, ...p });
  return list(rows, total, p);
};

exports.get = async (id) => {
  const patient = await repo.findById(id);
  if (!patient) throw new AppError(404, 'PATIENT_NOT_FOUND', 'Patient not found');
  return { patient, visits: await repo.visitsOf(id), currentAdmission: (await repo.currentAdmission(id)) || null };
};

exports.update = async (id, data, user) =>
  withTransaction(async (client) => {
    if (!(await repo.findById(id, client))) {
      throw new AppError(404, 'PATIENT_NOT_FOUND', 'Patient not found');
    }

    const { doctorId, ...patientData } = data;

    let patient;

    if (Object.keys(patientData).length > 0) {
      patient = await repo.update(id, patientData, client);
    }

    if (doctorId !== undefined) {
      if (!(await repo.isActiveDoctor(doctorId, client))) {
        throw new AppError(400, 'INVALID_DOCTOR', 'Doctor not found');
      }

      await repo.updatePatientDoctor(id, doctorId, client);
    }

    await audit(
      client,
      user,
      `UPDATE_PATIENT ${Object.keys(data).join(',')}`,
      'patients',
      id
    );

    return patient || await repo.findById(id, client);
  });

exports.history = async (id, user) => {
  const patient = await repo.findById(id);
  if (!patient) throw new AppError(404, 'PATIENT_NOT_FOUND', 'Patient not found');
  const history = await repo.history(id);
  await withTransaction((c) => audit(c, user, 'VIEW_PATIENT_HISTORY', 'patients', id)); // who opened the record
  return { patient, ...history };
};

exports.listVisits = async (q) => {
  const p = page(q);
  const { rows, total } = await repo.listVisits({ ...q, ...p });
  return list(rows, total, p);
};

exports.listDoctors = () => repo.listDoctors();

 exports.listpatients=()=>repo.patient();