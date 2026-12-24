// Admission rules (used by "allot room" and by "convert OPD to IPD"):
//  - patient not already admitted; room must be free (room row is LOCKED so two people cannot take it)
//  - general consent must be recorded (on the patient, or confirmed now)
const AppError = require('../../utils/appError');
const audit = require('../../utils/audit');
const { page, list } = require('../../utils/paginate');
const { withTransaction } = require('../../db/pool');
const repo = require('./rooms.repo');

exports.listRooms = async () => {
  const rooms = await repo.listRooms();
  const occupied = rooms.filter((r) => r.occupied).length;
  return { rooms, summary: { total: rooms.length, occupied, free: rooms.length - occupied } };
};

// runs inside the caller's transaction
async function admitInTx(client, { patientId, visitId, roomId, doctorId, reason, generalConsent }, user) {
  const patient = await repo.patient(patientId, client);
  if (!patient) throw new AppError(404, 'PATIENT_NOT_FOUND', 'Patient not found');
  if (await repo.patientAdmitted(patientId, client)) throw new AppError(409, 'ALREADY_ADMITTED', 'Patient is already admitted');

  const consent = generalConsent || patient.general_consent;
  if (!consent) throw new AppError(400, 'CONSENT_REQUIRED', 'General consent must be recorded before admission');

  const room = await repo.lockRoom(roomId, client);
  if (!room || !room.is_active) throw new AppError(404, 'ROOM_NOT_FOUND', 'Room not found');
  if (await repo.roomOccupied(roomId, client)) throw new AppError(409, 'ROOM_OCCUPIED', `Room ${room.room_no} is occupied`);

  if (doctorId && !(await repo.isActiveDoctor(doctorId, client))) throw new AppError(400, 'INVALID_DOCTOR', 'Doctor does not exist or is inactive');

  if (generalConsent && !patient.general_consent) await repo.setPatientConsent(patientId, client);
  const admission = await repo.insertAdmission({ patientId, visitId, roomId, doctorId, reason, generalConsent: true }, user.id, client);
  await audit(client, user, `ADMIT_PATIENT room ${room.room_no}`, 'admissions', admission.id);
  return admission;
}

// IPD-registered patient -> allot a room
exports.admit = (input, user) =>
  withTransaction(async (c) => {
    const visit = await repo.lockVisit(input.visitId, c);
    if (!visit || visit.patient_id !== input.patientId) throw new AppError(404, 'VISIT_NOT_FOUND', 'Visit not found for this patient');
    if (visit.visit_type !== 'IPD') throw new AppError(400, 'NOT_IPD_VISIT', 'Only an IPD visit can be admitted. Use convert-to-IPD for OPD visits');
    if (await repo.visitHasAdmission(visit.id, c)) throw new AppError(409, 'ALREADY_ADMITTED', 'This visit already has a room');
    return admitInTx(c, { ...input, doctorId: input.doctorId ?? visit.doctor_id }, user);
  });

// OPD visit -> IPD (doctor or reception)
exports.convertToIpd = (visitId, input, user) =>
  withTransaction(async (c) => {
    const opd = await repo.lockVisit(visitId, c);
    if (!opd) throw new AppError(404, 'VISIT_NOT_FOUND', 'Visit not found');
    if (opd.visit_type !== 'OPD') throw new AppError(400, 'NOT_OPD_VISIT', 'Only an OPD visit can be converted');
    if (opd.status === 'CONVERTED_TO_IPD') throw new AppError(409, 'ALREADY_CONVERTED', 'This visit was already converted');

    const doctorId = input.doctorId ?? opd.doctor_id;
    const ipdVisit = await repo.insertIpdVisit({ patientId: opd.patient_id, reason: input.reason, doctorId, fromVisitId: opd.id }, user.id, c);
    const admission = await admitInTx(c, {
      patientId: opd.patient_id, visitId: ipdVisit.id, roomId: input.roomId, doctorId, reason: input.reason, generalConsent: input.generalConsent,
    }, user);
    await repo.setVisitStatus(opd.id, 'CONVERTED_TO_IPD', c);
    await audit(c, user, 'CONVERT_OPD_TO_IPD', 'visits', opd.id);
    return { admission, ipdVisit };
  });

exports.listAdmissions = async (q) => {
  const p = page(q);
  const { rows, total } = await repo.listAdmissions({ ...q, ...p });
  return list(rows, total, p);
};

exports.getAdmission = async (id) => {
  const a = await repo.findAdmission(id);
  if (!a) throw new AppError(404, 'ADMISSION_NOT_FOUND', 'Admission not found');
  return a;
};

exports.createRoom = async (data, user) => {
    return withTransaction(async (c) => {
        const room = await repo.createRoom(data, c);

        await audit(c, user, 'ROOM_CREATED', 'rooms', room.id);

        return room;
    });
};
 