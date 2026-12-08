const handler = require('../../utils/handler');
const s = require('./panchakarma.service');

exports.listTherapies = handler((req) => s.listTherapies(req.query.active === 'true'));
exports.createTherapy = handler((req) => s.createTherapy(req.body, req.user), 201);
exports.updateTherapy = handler((req) => s.updateTherapy(req.params.id, req.body, req.user));
exports.listTherapists = handler(() => s.listNamed('therapists'));
exports.createTherapist = handler((req) => s.createNamed('therapists', 'THERAPIST', req.body, req.user), 201);
exports.listRooms = handler(() => s.listNamed('therapy_rooms'));
exports.createRoom = handler((req) => s.createNamed('therapy_rooms', 'THERAPY_ROOM', req.body, req.user), 201);
exports.listSessions = handler((req) => s.listSessions(req.query));
exports.order = handler((req) => s.order(req.body, req.user), 201);
exports.schedule = handler((req) => s.schedule(req.params.id, req.body, req.user));
exports.reschedule = handler((req) => s.reschedule(req.params.id, req.body, req.user));
exports.checkIn = handler((req) => s.checkIn(req.params.id, req.user));
exports.start = handler((req) => s.start(req.params.id, req.user));
exports.complete = handler((req) => s.complete(req.params.id, req.body, req.user));
exports.cancel = handler((req) => s.cancel(req.params.id, req.body, req.user));
exports.setVip = handler((req) => s.setVip(req.params.id, req.body, req.user));
