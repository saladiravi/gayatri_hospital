const jwt=require('jsonwebtoken');
const config=require('../config');

exports.signAccess =(user)=>
    jwt.sign({sub:user.id,username:user.username,role:user.role},config.jwt.accessSecret,{
        expiresIn:config.jwt.accessExpires,
    })

    exports.verifyAccess=(token)=>jwt.verify(token,config.jwt.accessSecret);