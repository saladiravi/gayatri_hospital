const router=require('express').Router();
const c=require('./dashboard.controller');
const {access} =require('../../config/roles');
const guard=require('../../middleware/guard');


router.get('/dasboard/summary',guard(access.dashboard),c.summary);

module.exports=router;
