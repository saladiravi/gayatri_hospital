const handler = require('../../utils/handler');
const service = require('./appointments.service');

exports.create = handler((req) => service.create(req.body, req.user), 201);
exports.list = handler((req) => service.list(req.query));
exports.update = handler((req) => service.update(req.params.id, req.body, req.user));
exports.approve = handler((req) => service.approve(req.params.id, req.user));
exports.reject = handler((req) => service.reject(req.params.id, req.user));
exports.cancel = handler((req) => service.cancel(req.params.id, req.user));