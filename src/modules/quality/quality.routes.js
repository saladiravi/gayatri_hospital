const router = require('express').Router();
const guard = require('../../middleware/guard');
const validate = require('../../middleware/validate');
const { access } = require('../../config/roles');
const s = require('./quality.schema');
const c = require('./quality.controller');

const staff = guard(access.quality);

router.post('/quality/grievances', staff, validate(s.grievance), c.addGrievance);
router.get('/quality/grievances', staff, validate(s.listGrievances), c.listGrievances);
router.post('/quality/grievances/:id/resolve', staff, validate(s.closeWithNote), c.resolveGrievance);
router.post('/quality/incidents', staff, validate(s.incident), c.addIncident);
router.get('/quality/incidents', staff, validate(s.listIncidents), c.listIncidents);
router.post('/quality/incidents/:id/close', staff, validate(s.closeWithNote), c.closeIncident);
router.post('/quality/education', staff, validate(s.education), c.addEducation);
router.get('/quality/education', staff, validate(s.listEducation), c.listEducation);
router.get('/quality/indicators', staff, c.indicators);

module.exports = router;
