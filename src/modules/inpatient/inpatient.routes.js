const router=require('express').Router();
const guard=require('../../middleware/guard');
const validate=require('../../middleware/validate');
const {access} =require('../../config/roles');
const s=require('./inpatient.schema');
const c=require('./inpatient.controller');

router.get('/inpatient/patients',guard(access.inpatient),c.listInpatients);
router.get('/admissions/:id/discharge-summary',guard(access.inpatient),validate(s.idParam),c.getSummary);
router.put('/admissions/:id/discharge-summary',guard(access.dischargeSummaryWrite),validate(s.saveSummary),c.saveSummary);



module.exports=router;
