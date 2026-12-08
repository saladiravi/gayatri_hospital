// STEP 3: "is the request data correct?"  Uses a zod schema from the module's *.schema.js
// If invalid -> 400 and the request NEVER reaches the controller.
const { query } = require('../db/pool');
const AppError=require('../utils/appError');

module.exports=(schema)=>(req,res,next)=>{
    const result=schema.safeParse({body:req.body,query:req.query,params:req.params})
    if(!result.success){
        const message=result.error.issues
        .map((i)=>`${i.path.slice(1).join('.') || 'request'}:${i.message}`)
        .join(';');
        return next(new AppError(400,'VALIDATION_ERROR',message));

    }
    req.body=result.data.body;
    next();

};
  