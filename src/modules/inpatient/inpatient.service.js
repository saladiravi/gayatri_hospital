const AppError=require('../../utils/appError');
const audit=require('../../utils/audit');
const {flags}=require('../../utils/vitals');
const {withTransaction} =require('../../db/pool');
const repo=require('./inpatient.repo');

exports.listInpatients =async()=>
(await repo.listInpatients()).map((r)=>({ ...r, vitals_flags: r.last_vitals_at ? flags(r) : [] }));


exports.getSummary=async(admissionId)=>{
    const a=await repo.admission(admissionId);
    if(!a) throw new AppError(404,'ADMISSION_NOT_FOUND','Admission not found');
    const [summary,defaults,checklist]=[await repo.summary(admissionId),await repo.defaults(a.patient_id),await repo.checklist(admissionId,a.patient_id)];
    return {summary:summary ||null ,defaults,checklist};

}

exports.saveSummary=(admissionId,input,user)=>withTransaction(async (c)=>{
    const a=await repo.admission(admissionId,c);
    if(!a) throw new AppError(404,'ADMISSION_NOT_FOUND','Admission not found');
    if(a.status !== 'ADMITTED') throw new AppError(409,'NOT_ADMITTED','Patient is already discharged');
    const row=await repo.upsertSummary(admissionId,input,user.id,c);
    await audit(c,user,'WRITE_DISCHARGE_SUMMARY','discharge_summaries',row.id);
    return row;
})


exports.saveSummary=(admissionId,input,user)=>withTransaction(async (c)=>{
    const a=await repo.admission(admissionId,c);
    if(!a) throw new AppError(404,'ADMISSION_NOT_FOUND','Admission not found');
    if(a.status !=='ADMITTED') throw new AppError(409,'NOT_ADMITTED','Patient is already discharged')
})

