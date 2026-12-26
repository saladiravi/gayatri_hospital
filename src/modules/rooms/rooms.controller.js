const handler = require('../../utils/handler');
const service = require('./rooms.service');

exports.listRooms = handler(() => service.listRooms());
exports.admit = handler((req) => service.admit(req.body, req.user), 201);
exports.convertToIpd = handler((req) => service.convertToIpd(req.params.id, req.body, req.user), 201);
exports.listAdmissions = handler((req) => service.listAdmissions(req.query));
exports.getAdmission = handler((req) => service.getAdmission(req.params.id));
exports.createRoom = handler((req) =>
    service.createRoom(req.body, req.user),201
);