const router=require('express').Router();
const guard=require('../../middleware/guard');
const validate=require('../../middleware/validate');
const {access} =require('../../config/roles');
const s=require('./users.schema');
const c=require('./users.controller');

const admin=guard(access.admin);

router.post('/users',admin,validate(s.createUser),c.create);
router.get('/users',admin,validate(s.listUsers),c.list);
router.patch('/users/:id',admin ,validate(s.updateUser),c.update);
router.post('/users/:id/reset-password',admin,validate(s.resetPassword),c.resetpassword);
router.get('/access/roles',admin,c.roles);
router.patch('/users/:id/deactivate', admin, validate(s.idParam), c.deactivate);
router.patch('/users/:id/activate',   admin, validate(s.idParam), c.activate);

module.exports =router;
