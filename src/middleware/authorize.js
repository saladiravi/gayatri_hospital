// STEP 2 of every protected route: "are you allowed to do this?"
// Usage in routes:  authorize('ADMIN', 'RECEPTION')
const AppError=require('../utils/appError');

module.exports=(...allowedRoles)=>(req,res,next)=>{
    if(allowedRoles.includes(req.user.roles)){
        return next(new AppError(403,'FORBIDDEN','Your role is not allowed to do this'))
    }
    next();
    
}