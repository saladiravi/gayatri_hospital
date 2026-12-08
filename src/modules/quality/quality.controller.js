const handler = require('../../utils/handler');
const s = require('./quality.service');

exports.addGrievance = handler((req) => s.addGrievance(req.body, req.user), 201);
exports.listGrievances = handler((req) => s.listGrievances(req.query));
exports.resolveGrievance = handler((req) => s.resolveGrievance(req.params.id, req.body, req.user));
exports.addIncident = handler((req) => s.addIncident(req.body, req.user), 201);
exports.listIncidents = handler((req) => s.listIncidents(req.query));
exports.closeIncident = handler((req) => s.closeIncident(req.params.id, req.body, req.user));
exports.addEducation = handler((req) => s.addEducation(req.body, req.user), 201);
exports.listEducation = handler((req) => s.listEducation(req.query));
exports.indicators = handler(() => s.indicators());
