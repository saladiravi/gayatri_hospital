const AppError = require("../utils/appError");

module.exports = (err, req, res, next) => {
  if (err instanceof AppError) {
    return res.status(err.status).json({
      success: false,
      statuscode: err.status,
      error: { code: err.code, message: err.message },
    });
  }

  if (err.code === "23505") {
    return res.status(409).json({
      success: false,
      statuscode:409,
      message:"This record already exists",
      error: {
        code: "DUPLICATE_RECORD",
        message: "This record already exists",
      },
    });
  }

  if(err.code === '23503'){
    return res.status(400).json({
        success:false,
        statuscode:400,
         message:'Related record does not exist',
        error:{code:'INVALID_REFERENCE',
            message:'Related record does not exist'
        }
    })
  }

  if(err.code ==='23514' ||err.code ==='23502'){
    return res.status(400).json({
        success:false,
        statuscode:400,
        message:'Data breaks a database rule',
        error:{
            code :'INVALID_DATE',
            message:'Data breaks a database rule'
        }
    })
  }

  if(err.type==='entity.parse.failed'){
    return res.status(400).json({
        sucess:false,
        statuscode:400,
        message:'Request body is not valid JSON',
        error:{
            code:'BAD_JSON',
            message:'Request body is not valid JSON'
        }
    })
  }

  console.log(err);
  res.status(500).json({
    success:false,
    statuscode:500,
    message:'somthing went wrong',
    error:{
        code:'INTERNAL_ERROR',
    message:'somthing went wrong'}
  })
};
