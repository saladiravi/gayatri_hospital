// "Save consultation" is ONE transaction. Rules:
//  - visit must be an OPD visit that is WAITING or CONSULTING, with no consultation yet
//  - medicine vs patient allergy: conflict needs an override reason from the doctor (else 400)
//  - creates: consultation, prescription + items, therapy orders, lab orders, follow-up appointment
//  - visit status becomes DONE
const AppError = require('../../utils/appError');
const audit = require('../../utils/audit');
const allergy = require('../../utils/allergy');
const { page, list } = require('../../utils/paginate');
const { withTransaction } = require('../../db/pool');
const appointments = require('../appointments/appointments.service');
const repo = require('./consultation.repo');
 
const uniq = (a) => [...new Set(a)];
const addDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

exports.queue = async (q, user) => {
  const p = page(q);
  const filter = { ...q, doctorId: q.doctorId || (user.role === 'DOCTOR' ? user.id : undefined) }; // a doctor sees own queue by default
  const { rows, total } = await repo.queue({ ...filter, ...p });
  return list(rows, total, p);
};

exports.callNext = ({ doctorId }, user) =>
  withTransaction(async (c) => {
    const visit = await repo.callNext(doctorId || (user.role === 'DOCTOR' ? user.id : null), c);
    if (!visit) throw new AppError(404, 'QUEUE_EMPTY', 'No patient is waiting');
    const patient = await repo.patientOfVisit(visit.patient_id, c);
    await audit(c, user, 'CALL_NEXT_PATIENT', 'visits', visit.id);
    return { visit, patient };
  });

exports.save = (input, user) =>
  withTransaction(async (c) => {
    const visit = await repo.lockVisit(input.visitId, c);
    if (!visit) throw new AppError(404, 'VISIT_NOT_FOUND', 'Visit not found');
    if (visit.visit_type !== 'OPD') throw new AppError(400, 'NOT_OPD_VISIT', 'Consultation is for OPD visits');
    if (!['WAITING', 'CONSULTING'].includes(visit.status) || (await repo.hasConsultation(visit.id, c))) {
      throw new AppError(409, 'ALREADY_CONSULTED', 'This visit already has a consultation');
    }
    const doctorId = user.role === 'DOCTOR' ? user.id : visit.doctor_id;
    if (!doctorId) throw new AppError(400, 'NO_DOCTOR', 'No doctor is assigned to this visit');

    const patient = await repo.patientOfVisit(visit.patient_id, c);

    // medicines exist + allergy check
    const medIds = uniq(input.medicines.map((m) => m.medicineId));
    const meds = medIds.length ? await repo.medicinesByIds(medIds, c) : [];
    if (meds.length !== medIds.length) throw new AppError(400, 'INVALID_MEDICINE', 'A medicine does not exist or is inactive');
    const conflicts = allergy.conflicts(patient.allergies, meds);
    if (conflicts.length && !input.allergyOverrideReason) {
      const e = new AppError(400, 'ALLERGY_CONFLICT',
        `Allergy alert (${patient.allergies}): ${conflicts.map((x) => x.medicine).join(', ')}. Send allergyOverrideReason to continue`);
      e.details = conflicts;
      throw e;
    }

    // therapies and tests exist
    const thIds = uniq(input.therapies.map((t) => t.therapyId));
    const therapies = thIds.length ? await repo.therapiesByIds(thIds, c) : [];
    if (therapies.length !== thIds.length) throw new AppError(400, 'INVALID_THERAPY', 'A therapy does not exist or is inactive');
    const tIds = uniq(input.labTests.map((t) => t.testId));
    const tests = tIds.length ? await repo.testsByIds(tIds, c) : [];
    if (tests.length !== tIds.length) throw new AppError(400, 'INVALID_TEST', 'A lab test does not exist or is inactive');

    const followUpDate = input.followUp ? input.followUp.date || addDays(input.followUp.inDays) : null;

    const consultation = await repo.insertConsultation({
      visitId: visit.id, patientId: visit.patient_id, doctorId, diagnosis: input.diagnosis, notes: input.notes,
      allergyOverrideReason: conflicts.length ? input.allergyOverrideReason : null, followUpDate,
    }, user.id, c);

    let prescriptionId = null;
    if (input.medicines.length) {
      prescriptionId = await repo.insertPrescription(consultation.id, visit.patient_id, c);
      for (const m of input.medicines) await repo.insertItem(prescriptionId, m, c);
    }

    const price = (list, id, field) => Number(list.find((x) => x.id === id)[field]);
    const therapySessionIds = [];
    for (const t of input.therapies) {
      therapySessionIds.push(await repo.insertTherapy({ patientId: visit.patient_id, visitId: visit.id, therapyId: t.therapyId, charge: price(therapies, t.therapyId, 'charge') }, user.id, c));
    }
    const labOrderIds = [];
    for (const t of input.labTests) {
      labOrderIds.push(await repo.insertLabOrder({ patientId: visit.patient_id, visitId: visit.id, testId: t.testId, priority: t.priority, price: price(tests, t.testId, 'price') }, user.id, c));
    }

    let followUpAppointment = null;
    if (followUpDate) {
      followUpAppointment = await appointments.createInTx(c, {
        patientId: visit.patient_id, doctorId, problem: 'Follow-up', apptDate: followUpDate,
        apptTime: await appointments.firstFreeSlot(c, doctorId, followUpDate), durationMin: 30,
      }, user);
    }

    await repo.setVisitDone(visit.id, c);
    await audit(c, user, 'SAVE_CONSULTATION', 'consultations', consultation.id);
    return { consultation, prescriptionId, therapySessionIds, labOrderIds, followUpAppointment, allergyOverridden: conflicts };
  });

exports.previous = (patientId) => repo.previous(patientId);
