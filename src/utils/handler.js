const asyncHandler= require('./asyncHandler');
const formatDates = require('./formatDates');

module.exports=(fn,status =200, message='Success')=>
    asyncHandler(async (req,res)=>{
       const out=await fn(req);
       if(out && out.__list){
        return res.status(status).json({
            success:true,
            statusCode: status,
             message,
             data: formatDates(out.rows),
            // data:out.rows,
            meta:out.meta
        });
        }
         res.status(status).json({success:true, statusCode: status, message,data: formatDates(out),})
      
    })

 

