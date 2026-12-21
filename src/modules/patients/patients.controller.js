const handler = require('../../utils/handler');
const service = require('./patients.service');

exports.register = handler((req) => service.register(req.body, req.user), 201,'Patient registered successfully');   
exports.list = handler((req) => service.list(req.query),200,'Patients Fetched Successfully');
exports.get = handler((req) => service.get(req.params.id),200,'Patient Fetched Sucessfully');
exports.update = handler((req) => service.update(req.params.id, req.body, req.user),200,'Patient Updated Successfully');
exports.addVisit = handler((req) => service.addVisit(req.params.id, req.body, req.user), 201);
exports.history = handler((req) => service.history(req.params.id, req.user));
exports.listVisits = handler((req) => service.listVisits(req.query));
exports.listDoctors = handler(() => service.listDoctors());
exports.listpatient=handler(()=>service.listpatients());