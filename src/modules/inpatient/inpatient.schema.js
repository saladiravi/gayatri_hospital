const {z,text,idParam}=require('../../utils/zodx');

const saveSummary=z.object({
    params:idParam.shape.params,
    body:z.object({
        diagnosis:z.string().trim().min(2).max(500),hospitalCourse:text(2000).optional(),
        conditionAtDischarge:text(100).default('Improved'),followUp:text(500).optional(),
        dischargeMedicines:text(2000).optional(),advice:text(1000).optional(),

    }).strict(),
})

module.exports={saveSummary,idParam};
