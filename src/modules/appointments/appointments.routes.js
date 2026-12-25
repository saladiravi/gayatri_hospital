const router = require('express').Router();
const guard = require('../../middleware/guard');
const validate = require('../../middleware/validate');
const { access } = require('../../config/roles');
const s = require('./appointments.schema');
const c = require('./appointments.controller');

const staff = guard(access.appointments);

router.post('/appointments', staff, validate(s.create), c.create);
router.get('/appointments', staff, validate(s.list), c.list);
router.patch('/appointments/:id', staff, validate(s.update), c.update);
router.post('/appointments/:id/approve', staff, validate(s.idParam), c.approve);
router.post('/appointments/:id/reject', staff, validate(s.idParam), c.reject);
router.post('/appointments/:id/cancel', staff, validate(s.idParam), c.cancel);

module.exports = router;