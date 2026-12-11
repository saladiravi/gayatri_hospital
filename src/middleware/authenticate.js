const AppError=require('../utils/appError');
const {verifyAccess} =require('../utils/jwt');

module.exports=(req,res,next)=>{
    const header=req.headers.authorization || '';
    const token=header.startsWith('Bearer') ? header.slice(7) :null;
    if(!token) return next(new AppError(401,'UNAUTHENTICATED','Please sign in'));

    try{
        const payload=verifyAccess(token);
       req.user = { id: payload.sub, email: payload.email, role: payload.role };
        next();

    }catch(e){
        next(new AppError(401,'TOKEN_INVALID_OR_EXPIRED','Token is invalid or has expired'));
        
    }
}

