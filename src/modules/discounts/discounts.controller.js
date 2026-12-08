const handler=require('../../utils/handler');
const s=require('./discounts.service');

exports.request= handler((req)=>s.request(req.body,req.user),201);
exports.list=handler((req)=>s.list(req.query));
exports.approve=handler((req)=>s.approve(req.params.id,req.body,req.user));
exports.reject=handler((req)=>s.reject(req.params.id,req.body,req.user));
