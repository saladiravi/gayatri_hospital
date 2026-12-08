const s=require('./dashboard.service');
const handler=require('../../utils/handler');

exports.summary=handler(()=>s.summary());
