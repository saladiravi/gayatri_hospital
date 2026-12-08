const router = require('express').Router();
const guard = require('../../middleware/guard');
const validate = require('../../middleware/validate');
const { access } = require('../../config/roles');
const s = require('./consultation.schema');
const c = require('./consultation.controller');

const staff = guard(access.consultation);

router.get('/consultations/queue', staff, validate(s.queue), c.queue);
router.post('/consultations/call-next', staff, validate(s.callNext), c.callNext);
router.post('/consultations', staff, validate(s.save), c.save);
router.get('/patients/:id/consultations', staff, validate(s.idParam), c.previous);

module.exports = router;
