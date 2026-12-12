const {exec} =require('../../db/pool');
const { buildUpdate } = require('../../utils/sql');

const SAFE='id,full_name,user_id,email,phnumber,role,is_active,last_login_at,created_at';


exports.findById=async(id,client)=>
(await exec(client)(`SELECT ${SAFE} FROM users WHERE id=$1`,[id])).rows[0];


exports.insert = async (u, createdBy, client) =>
    (await exec(client)(
        `INSERT INTO users
        (
            full_name,
            role,
            password_hash,
            created_by,
            email,
            phnumber,
            user_sequence_id,
            user_id
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING ${SAFE}`,
        [
            u.fullName,
            u.role,
            u.passwordHash,
            createdBy,
            u.email,
            u.phnumber,
            u.userSequenceId,
            u.userId
        ]
    )).rows[0];

exports.getLastSequence = async (client) =>
    (await exec(client)(
        `SELECT id
         FROM users
         ORDER BY id DESC
         LIMIT 1`
    )).rows[0];

 exports.list=async({q,role,active,limit,offset})=>{
    const where=`($1::text IS NULL OR  full_name ILIKE $1)
    AND ($2::text IS NULL OR role=$2)
    AND ($3::boolean IS NULL OR is_active=$3)`;

    const args=[q ? `%${q}%` :null,role || null,active===undefined ? null:active==='true'];
    const rows=(await exec()(`SELECT ${SAFE} FROM users WHERE ${where} ORDER BY id LIMIT $4 OFFSET $5`,[...args,limit,offset])).rows;
    const total=(await exec()(`SELECT count(*) ::int AS n FROM users WHERE ${where}`,args)).rows[0].n;
    return {rows,total};

 }   

 exports.countOtherActiveAdmins=async(excludeId,client)=>
 (await exec(client)(`SELECT count(*):: int AS n FROM users WHERE role='ADMIN' AND is_active AND id <>$1`,[excludeId])).rows[0].n;


 exports.update=async(id,data,client)=>{
    const q=buildUpdate('users',id,data,{fullName:'full_name',role:'role',isActive:'is_active',phnumber:'phnumber',email:'email'},'updated_at = now()');
    const r=await exec(client)(q.text,q.values);
    return r.rows[0] && (({passwor_hash, ...rest})=>rest)(r.rows[0]);
 }
 
 exports.setPassword =(id,hash,client)=>exec(client)('UPDATE users SET password_hash=$1,updated_at=now() WHERE id=$2',[hash,id]);
 exports.revokeTokens=(id,client) =>exec(client)('UPDATE refresh_tokens SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL',[id]);
 