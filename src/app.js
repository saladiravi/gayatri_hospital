const express=require('express');
const helmet=require('helmet');
const cors=require('cors');
const config=require('./config');
const {pool} =require('./db/pool');
const routes=require('./routes');
const AppError=require('./utils/appError');
const errorhandler=require('./middleware/errorHandler');

const app=express();

app.use(helmet());
app.use(cors({ origin:config.corsOrigin}));
app.use(express.json({limit:'1mb'}));

//health check with pool  numbers (for monitoring)

app.get('/api/v1/health',(req,res)=>
    res.json({
        status:'ok',
        pool:{total:pool.totalCount,
            idle:pool.idleCount,
            waiting:pool.waitingCount
        }
    })
)

app.use('/api/v1',routes);

app.use((req,res,next)=>next(new AppError(404, 'NOT_FOUND','Route not found')));
app.use(errorhandler);

module.exports=app;
