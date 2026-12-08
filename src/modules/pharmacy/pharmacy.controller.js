const asyncHandler = require('../../utils/asyncHandler');
const handler = require('../../utils/handler');
const service = require('./pharmacy.service');

exports.listPrescriptions = handler((req) => service.listPrescriptions(req.query));
exports.getPrescription = handler((req) => service.getPrescription(req.params.id));
exports.dispense = handler((req) => service.dispense(req.params.id, req.user));
exports.listMedicines = handler((req) => service.listMedicines(req.query));
exports.createMedicine = handler((req) => service.createMedicine(req.body, req.user), 201);
exports.updateMedicine = handler((req) => service.updateMedicine(req.params.id, req.body, req.user));
exports.receiveStock = handler((req) => service.receiveStock(req.params.id, req.body, req.user), 201);
exports.reorder = handler((req) => service.reorder(req.params.id, req.user));
exports.importCsv = handler((req) => service.importCsv(req.body, req.user));
exports.template = asyncHandler(async (req, res) => {
  res.type('text/csv').attachment('medicine-import-template.csv').send(service.template());
});
exports.alerts=handler(()=>service.alerts());
