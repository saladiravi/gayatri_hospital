const router = require('express').Router();
const guard = require('../../middleware/guard');
const validate = require('../../middleware/validate');
const { access } = require('../../config/roles');
const s = require('./foodcoupons.schema');
const c = require('./foodcoupons.controller');

const staff = guard(access.foodcoupons); // add foodCoupons in config/roles

router.get('/foodcoupons/admissions', staff, c.admissions);
router.get('/foodcoupons', staff, validate(s.list), c.list);
router.post('/foodcoupons', staff, validate(s.create), c.create);
router.get('/foodcoupons/:id/history', staff, validate(s.idParam), c.history);
router.post('/foodcoupons/:id/serve', staff, validate(s.serve), c.serve);
router.patch('/foodcoupons/:id', staff, validate(s.update), c.updateDiet);

module.exports = router;