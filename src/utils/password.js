const bcrypt=require('bcrypt');
const COSR=12;

exports.hash=(plain)=>bcrypt.hash(plain , COST);
exports.compare=(plain,hash)=>bcrypt.compare(plain,hash);
