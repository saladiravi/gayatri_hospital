const router = require('express').Router();
const guard = require('../../middleware/guard');
const validate = require('../../middleware/validate');
const { access } = require('../../config/roles');
const s = require('./panchakarma.schema');
const c = require('./panchakarma.controller');

const staff = guard(access.panchakarma);

// masters
router.get('/therapies', staff, c.listTherapies);
router.post('/therapies', staff, validate(s.createTherapy), c.createTherapy);
router.patch('/therapies/:id', staff, validate(s.updateTherapy), c.updateTherapy);
router.get('/therapists', staff, c.listTherapists);
router.post('/therapists', staff, validate(s.named), c.createTherapist);
router.get('/therapy-rooms', staff, c.listRooms);
router.post('/therapy-rooms', staff, validate(s.named), c.createRoom);

// sessions
router.get('/therapy-sessions', staff, validate(s.listSessions), c.listSessions);
router.post('/therapy-sessions', staff, validate(s.order), c.order);
router.post('/therapy-sessions/:id/schedule', staff, validate(s.schedule), c.schedule);
router.post('/therapy-sessions/:id/reschedule', staff, validate(s.schedule), c.reschedule);
router.post('/therapy-sessions/:id/check-in', staff, validate(s.idParam), c.checkIn);
router.post('/therapy-sessions/:id/start', staff, validate(s.idParam), c.start);
router.post('/therapy-sessions/:id/complete', staff, validate(s.complete), c.complete);
router.post('/therapy-sessions/:id/cancel', staff, validate(s.cancel), c.cancel);
router.patch('/therapy-sessions/:id/vip', staff, validate(s.vip), c.setVip);

module.exports = router;
