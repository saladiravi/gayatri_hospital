const handler = require('../../utils/handler');
const service = require('./foodcoupons.service');

exports.admissions = handler(() => service.admissions());
exports.create = handler((req) => service.create(req.body, req.user), 201);
exports.list = handler((req) => service.list(req.query));
exports.history = handler((req) => service.history(req.params.id));
exports.serve = handler((req) => service.serve(req.params.id, req.body, req.user));
exports.updateDiet = handler((req) => service.updateDiet(req.params.id, req.body, req.user));