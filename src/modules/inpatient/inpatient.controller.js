const handler =require('../../utils/handler');
const s=require('./inpatient.service');


exports.listInpatients=handler(()=>s.listInpatients());
exports.getSummary =handler((req)=>s.getSummary(req.params.id));
exports.saveSummary=handler((req)=>s.saveSummary(req.params.id,req.body,req.user));

