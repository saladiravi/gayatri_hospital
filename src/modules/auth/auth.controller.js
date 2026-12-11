const asyncHandler=require('../../utils/asyncHandler');
const service=require('./auth.service');

exports.login=asyncHandler(async(req,res)=>{
    const data=await service.loginemail(req.body);
    res.json({
        statusCode:200,
        message:'login Successfully',
        success:true,
        data
    })
})