const router = require('express').Router();
const guard = require('../../middleware/guard');
const validate = require('../../middleware/validate');
const { access } = require('../../config/roles');
const s = require('./patients.schema');
const c = require('./patients.controller');

const staff = guard(access.patients);

router.post('/patients', staff, validate(s.registerPatient), c.register);
router.get('/patients', staff, validate(s.listPatients), c.list);
router.get('/patients/:id', staff, validate(s.idParam), c.get);
router.patch('/patients/:id', staff, validate(s.updatePatient), c.update);
router.post('/patients/:id/visits', staff, validate(s.addVisit), c.addVisit);
router.get('/patients/:id/history', guard(access.patientHistory), validate(s.idParam), c.history);
router.get('/visits', staff, validate(s.listVisits), c.listVisits);
router.get('/doctors', staff, c.listDoctors);
router.get('/patientlist',staff,c.listpatient);

module.exports = router;
