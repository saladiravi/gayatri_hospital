const express = require('express');
const router = express.Router();
const guard = require('../../middleware/guard');
const validate = require('../../middleware/validate');
const { access } = require('../../config/roles');
const s = require('./pharmacy.schema');
const c = require('./pharmacy.controller');

const staff = guard(access.pharmacy);
const csvBody = express.text({ type: ['text/csv', 'text/plain'], limit: '2mb' }); // raw CSV upload

router.get('/prescriptions', staff, validate(s.listPrescriptions), c.listPrescriptions);
router.get('/prescriptions/:id', staff, validate(s.idParam), c.getPrescription);
router.post('/prescriptions/:id/dispense', staff, validate(s.idParam), c.dispense);

router.get('/medicines', staff, validate(s.listMedicines), c.listMedicines);
router.post('/medicines', staff, validate(s.createMedicine), c.createMedicine);
router.get('/medicines/import-template', staff, c.template);
router.post('/medicines/import', staff, csvBody, validate(s.importCsv), c.importCsv);
router.patch('/medicines/:id', staff, validate(s.updateMedicine), c.updateMedicine);
router.post('/medicines/:id/receive-stock', staff, validate(s.receiveStock), c.receiveStock);
router.post('/medicines/:id/reorder', staff, validate(s.idParam), c.reorder);
router.get('medicines/alerts',staff,c.alerts);
router.get('/medicines/:id',staff,validate(s.idParam),c.getMedicine);


module.exports = router;
