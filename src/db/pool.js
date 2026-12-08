const { Pool, types } = require("pg");
const config = require("../config");

//pg returns BIGINT as text and date as JS Date by default
types.setTypeParser(20, (v) => Number(v));
types.setTypeParser(1082, (v) => v);

const pool = new Pool({
  connectionString: config.db.url,
  max: config.db.pool_max,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  statement_timeout: 15000,
  ssl: config.db.ssl ? { rejectUnauthorized: false  } : false,
});


pool.on('error',(err)=>console.error("Unexpected idle pg client error",err.message));

const query=(text,params) =>pool.query(text,params);


async function withTransaction(fn){
 
    const client=await pool.connect();
    try{
        await client.query('BEGIN');
        const result=await fn(client);
        await client.query('COMMIT');
        return result;

    }catch(err){
        await client.query('ROLLBACK');
        throw(err);

    }finally{
        client.release();

    }
}

const exec=(client) =>(client ? client.query.bind(client):query);

module.exports ={pool,query,withTransaction,exec};
