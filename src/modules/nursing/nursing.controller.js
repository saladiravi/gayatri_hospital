const handler = require('../../utils/handler');
const service = require('./nursing.service');

exports.recordVitals = handler((req) => service.recordVitals(req.body, req.user), 201);
exports.history = handler((req) => service.history(req.params.id, req.query));
exports.queue = handler((req) => service.queue(req.query));
exports.addNote = handler((req) => service.addNote(req.body, req.user), 201);
exports.addPlan = handler((req) => service.addPlan(req.body, req.user), 201);
exports.notes = handler((req) => service.notes(req.params.id));
exports.plans = handler((req) => service.plans(req.params.id));
 