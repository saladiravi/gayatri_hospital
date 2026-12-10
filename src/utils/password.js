const bcrypt=require('bcrypt');
const COST=12;

exports.hash=(plain)=>bcrypt.hash(plain , COST);
exports.compare=(plain,hash)=>bcrypt.compare(plain,hash);
