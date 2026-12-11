// Writes one tamper-evident entry to audit_logs.
// Call it INSIDE the same transaction as the change, so the change and its
// audit entry are saved together (or rolled back together).

const crypto=require('crypto');

module.exports=async function audit(client,user,action,entity,entityId){
    // Only one writer at a time, so the hash chain stays in order.
    await client.query('SELECT pg_advisory_xact_lock(777001)');

    const last=await client.query('SELECT hash FROM audit_logs ORDER BY id DESC LIMIT 1');
    const prevHash=last.rows[0] ? last.rows[0].hash :'0';
    const at=new Date().toISOString();


    const hash=crypto
    .createHash('sha256')
    .update(prevHash+at+(user.full_name || '') + action)
    .digest('hex');

    await client.query(
    `INSERT INTO audit_logs(logged_at,user_id,full_name,role,action,entity,entity_id,prev_hash,hash)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [at,user.id|| null,user.full_name || null , user.role|| null,action,entity,
        entityId==null ? null:String(entityId),prevHash,hash]
    );

};