const {query} =require('../../db/pool');

const run=(client)=>(client ? client.query.bind(client):query);

exports.findByUsername=async(username)=>{
    const r=await query(
        'SELECT id,username,full_name,role,password_hash,is_active FROM users WHERE username=$1',
        [username]
    );
    return r.rows[0]
};


 
exports.findByemail = async (email) => {
    const r = await query(
        `SELECT
            id,
            email,
            full_name,
            role,
            password_hash,
            is_active
         FROM users
         WHERE email = $1`,
        [email]
    );

    return r.rows[0] || null;
};

exports.touchLastLogin=(userId,client)=>
    run(client)('UPDATE users SET last_login_at = now() WHERE id=$1',[userId]);