const handler = require('../../utils/handler');
const service = require('./consultation.service');

exports.queue = handler((req) => service.queue(req.query, req.user));
exports.callNext = handler((req) => service.callNext(req.body, req.user));
exports.save = handler((req) => service.save(req.body, req.user), 201);
exports.previous = handler((req) => service.previous(req.params.id));
