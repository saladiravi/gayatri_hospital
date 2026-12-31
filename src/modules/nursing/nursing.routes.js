const router = require('express').Router();
const guard = require('../../middleware/guard');
const validate = require('../../middleware/validate');
const { access } = require('../../config/roles');
const s = require('./nursing.schema');
const c = require('./nursing.controller');

const write = guard(access.nursingWrite);
const read = guard(access.nursingRead);


router.get('/nursing/queue', write, c.queue);

router.post('/vitals', write, validate(s.recordVitals), c.recordVitals);
router.get('/patients/:id/vitals', read, validate(s.history), c.history);
router.post('/nursing-notes', write, validate(s.addNote), c.addNote);
router.get('/admissions/:id/nursing-notes', read, validate(s.idParam), c.notes);
router.post('/care-plans', write, validate(s.addPlan), c.addPlan);
router.get('/admissions/:id/care-plans', read, validate(s.idParam), c.plans);
router.patch('/vitals/:id', write, validate(s.updateVitals), c.updateVitals);

module.exports = router;
