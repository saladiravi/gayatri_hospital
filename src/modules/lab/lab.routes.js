const router = require('express').Router();
const guard = require('../../middleware/guard');
const validate = require('../../middleware/validate');
const upload = require('../../middleware/upload');
const { access } = require('../../config/roles');
const s = require('./lab.schema');
const c = require('./lab.controller');

const staff = guard(access.lab);

router.get('/lab-tests', staff, validate(s.listTests), c.listTests);
router.post('/lab-tests', staff, validate(s.createTest), c.createTest);
router.patch('/lab-tests/:id', staff, validate(s.updateTest), c.updateTest);

router.get('/lab-orders', staff, validate(s.listOrders), c.listOrders);
router.post('/lab-orders', staff, validate(s.createOrder), c.createOrder);
router.post('/lab-orders/:id/collect-sample', staff, validate(s.idParam), c.collectSample);
router.post('/lab-orders/:id/report', staff, upload.single('file'), validate(s.idParam), c.uploadReport);
router.get('/lab-orders/:id/report', staff, validate(s.idParam), c.downloadReport);

module.exports = router;
