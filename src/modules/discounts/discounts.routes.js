const router=require('express').Router();
const c=require('./discounts.controller');
const gaurd=require('../../middleware/guard');
const validate=require('../../middleware/validate');
const s=require('./discounts.schema');
const {access}=require('../../config/roles');
const guard = require('../../middleware/guard');


router.post('/discounts',gaurd(access.discounts),validate(s.request),c.request);
router.get('/discounts',guard(access.discounts),validate(s.list),c.list);
router.post('/discounts/:id/approve',guard(access.discountDecide),validate(s.decide),c.approve);
router.post('/discounts/:id/reject',guard(access.discountDecide),validate(s.decide),c.reject);

module.exports=router;
