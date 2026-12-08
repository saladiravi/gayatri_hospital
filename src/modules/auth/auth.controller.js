const asyncHandler=require('../../utils/asyncHandler');
const service=require('./auth.service');

exports.login=asyncHandler(async(req,res)=>{
    const data=await service.login(req.body);
    res.json({
        success:true,
        data
    })
})