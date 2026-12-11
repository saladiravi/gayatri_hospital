const handler=require('../../utils/handler');
const service=require('./users.service');

exports.create=handler((req)=>service.create(req.body,req.user),201,'User added successfully');
exports.list=handler((req)=>service.list(req.query));
exports.update=handler((req)=>service.update(req.params.id,req.body,req.user));
exports.resetpassword=handler((req)=>service.resetpassword(req.params.id,req.body,req.user));
exports.roles=handler(()=>service.roleMatrix());

exports.deactivate = handler((req) => service.deactivate(req.params.id, req.user), 200, 'User deactivated successfully');
exports.activate   = handler((req) => service.activate(req.params.id, req.user), 200, 'User activated successfully');