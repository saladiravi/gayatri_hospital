const router=require('express').Router();
const validate=require('../../middleware/validate');
const schema=require('./auth.schema');
const controller=require('./auth.controller');

router.post('/login', validate(schema.login), controller.login);

module.exports =router;
