const router = require('express').Router();
const guard = require('../../middleware/guard');
const validate = require('../../middleware/validate');
const { access } = require('../../config/roles');
const s = require('./rooms.schema');
const c = require('./rooms.controller');

const staff = guard(access.admit);

router.get('/rooms', staff, c.listRooms);
router.post('/admissions', staff, validate(s.admit), c.admit);
router.get('/admissions', staff, validate(s.listAdmissions), c.listAdmissions);
router.get('/admissions/:id', staff, validate(s.idParam), c.getAdmission);
router.post('/visits/:id/convert-to-ipd', staff, validate(s.convert), c.convertToIpd);
router.post('/rooms', staff, c.createRoom);
module.exports = router;
