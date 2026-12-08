const AppError = require("../utils/appError");

module.exports = (err, req, res, next) => {
  if (err instanceof AppError) {
    return res.status(err.status).json({
      success: false,
      error: { code: err.code, message: err.message },
    });
  }

  if (err.code === "23505") {
    return res.status(409).json({
      success: false,
      error: {
        code: "DUPLICATE_RECORD",
        message: "This record already exists",
      },
    });
  }

  if(err.code === '23503'){
    return res.status(400).json({
        success:false,
        error:{code:'INVALID_REFERENCE',
            message:'Related record does not exist'
        }
    })
  }

  if(err.code ==='23514' ||err.code ==='23502'){
    return res.status(400).json({
        success:false,
        error:{
            code :'INVALID_DATE',
            message:'Data breaks a database rule'
        }
    })
  }

  if(err.type==='entity.parse.failed'){
    return res.status(400).json({
        sucess:false,
        error:{
            code:'BAD_JSON',
            message:'Request body is not valid JSON'
        }
    })
  }

  console.log(err);
  res.status(500).json({
    success:false,
    error:{
        code:'INTERNAL_ERROR',
    message:'somthing went wrong'}
  })
};
