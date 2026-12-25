const {z,id,text,paging,idParam}=require('../../utils/zodx');

const request=z.object({
    body:z.object({
        targetType:z.enum(['OPD_FEE','THERAPY','IPD_BILL']),visitId:id,
        percent:z.number().gt(0).max(100).optional(),amount:z.number().positive().max(100000000).optional(),
        allowedByDoctorId:id,note:text(300).optional(),
     }).strict().refine((b)=>b.percent !==undefined || b.amount !==undefined,'send percent or amount'),

});
// const list=z.object({query:z.object({status:z.enum(['PENDING','APPROVED','REJECTED']).optional(),...paging})});

const list = z.object({
    query: z.object({
        status: z.preprocess(
            val => typeof val === 'string' ? val.toUpperCase() : val,
            z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional()
        ),
        ...paging
    })
});
const decide = z.object({
    params: z.object({ id }),
    body: z.object({}).optional()
});
module.exports={request, list, decide, idParam};
