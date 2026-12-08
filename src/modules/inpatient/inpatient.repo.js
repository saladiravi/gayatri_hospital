const {exec} =require('../../db/pool');

exports.listInpatients = async () =>
  (await exec()(
    `SELECT a.id AS admission_id, a.admitted_at, (CURRENT_DATE - a.admitted_at::date) + 1 AS days, a.reason,
            p.id AS patient_id, p.uhid, p.name AS patient, p.age, p.gender, p.allergies, r.room_no, r.room_type, d.full_name AS doctor,
            lv.recorded_at AS last_vitals_at, lv.bp_systolic, lv.bp_diastolic, lv.pulse, lv.temperature_f, lv.spo2, lv.resp_rate,
            (lv.recorded_at::date = CURRENT_DATE) AS vitals_today,
            EXISTS (SELECT 1 FROM care_plans c WHERE c.admission_id = a.id) AS has_care_plan,
            EXISTS (SELECT 1 FROM discharge_summaries s WHERE s.admission_id = a.id) AS summary_written
       FROM admissions a JOIN patients p ON p.id = a.patient_id JOIN rooms r ON r.id = a.room_id LEFT JOIN users d ON d.id = a.doctor_id
       LEFT JOIN LATERAL (SELECT * FROM vitals v WHERE v.patient_id = a.patient_id ORDER BY v.recorded_at DESC LIMIT 1) lv ON true
      WHERE a.status = 'ADMITTED' ORDER BY r.room_no`)).rows;


exports.admission=async(id,client)=>
(await exec(client)(
    'SELECT id,patient_id,status FROM admissions WHERE id=$1',[id]
)).rows[0];

exports.summary=async(id,client)=>
(await exec(client)('SELECT id,patient_id,status FROM admissions WHERE id=$1',[id])).rows[0];


exports.upserSummary=async(admissionId,s,userId,client)=>
(await exec(client)(
  `INSERT INTO discharde_summaries(admission_id,diagnosis,hospital_course,condition_at_discharge,follow_up,discharge_medicines,advice,written_by)
  VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
  ON CONFLICT(admission_id) DO UPDATE SET diagnosis=EXCLUDED.diagnosis,hospital_course=EXCLUDED.hospital_course,
  condition_at_discharge=EXCLUDED.condition_at_discharge,follow_up=EXCLUDED.follow_up,
  discharge_medicines=EXCLUDED.discharge_medicines,advice=EXCLUDED.advice,written_by=EXCLUDED.written_by,written_at=now()
  RETURNING *`,
  [admissionId,s.diagnosis,s.hospitalCourse ??null,s.conditionAtDischarge,s.followUp ?? null, s.dischargeMedicines ?? null,s.advice ?? null, userId])).rows[0];


  exports.defaults=async(patientId)=>{
    const c=(await exec()('SELECT id,diagnosis FROM consultations WHERE patient_id=$1 ORDER BY id DESC LIMIT 1',[patientId])).rows[0];
    if(!c) return {diagnosis:'',dischargeMedicines:''};
    const meds=(await exec()(
        `SELECT m.name,i.dose,i.pattern,i.days FROM prescriptions pr JOIN prescription_items i ON i.prescription_id=pr.id JOIN medicines m ON m.id=i.medicine_id
        WHERE pr.consultation_id=$1 ORDER BY i.id`,[c.id])).rows;
      return {diagnosis:c.diagnosis,dischargeMedicines:meds.map((m)=>`${m.name} ${m.dose || ''} ${m.pattern || ''} x ${m.days} days`.replace(/\s+/g,'').trim()).join('\n')};
  }

  exports.checklist=async(admissionId,patientId)=>
  (await exec()(
    `SELECT EXISTS (SELECT 1 FROM vitals WHERE v.patient_id=$2 AND v.recorded_at::date =CURRENT_DATE) AS vitals_today,
            EXISTS (SELECT 1 FROM care_plans c WHERE c.admission_id=$1) AS care_plan,
            EXISTS (SELECT 1 FROM discharge_summaries s WHERE s.admission_id=$1) AS summary_written`,[admissionId,patientId])).rows[0];


