const {exec}=require('../../db/pool');

exports.opdVisit=async(id,client)=>
(await exec(client) ("SELECT patient_id,fee_amount AS base,'OPD fee' AS label FROM visits WHERE id=$1 AND visit_type='OPD'",[id])).rows[0];

exports.therapy=async(id,client)=>
(await exec(client)(
    `SELECT s.patient_id,(s.charge_amount +s.vip_extra_charge) AS base,t.name AS label,s.status
    FROM therapy_sessions s JOIN therapy_master t ON t.id=s.therapy_id WHERE s.id=$1`,[id])).rows[0];

exports.admission=async(id,client)=>
(await exec(client)(
    `SELECT s.patient_id,status FROM admissions WHERE id=$1`,[id])).rows[0];

exports.insert = async (d, userId, client) =>
  (await exec(client)(
    `INSERT INTO discounts
    (patient_id, target_type, visit_id, label, base_amount, percent,
     amount, allowed_by_doctor_id, request_note, requested_by)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
    RETURNING *`,
    [
      d.patientId,
      d.targetType,
      d.visitId,
      d.label,
      d.base,
      d.percent ?? null,
      d.amount,
      d.allowedBy,
      d.note ?? null,
      userId
    ]
  )).rows[0];

// exports.list=async({status,limit,offset})=>{
//     const rows=(await exec()(
//         `SELECT d.*,p.uhid,p.name AS patient,a.full_name AS allowed_by,r.full_name AS entered_by,r.role AS entered_role,x.full_name AS decided_by_name
//         FROM discounts d JOIN patients p ON p.id=d.patient_id JOIN users a ON a.id=d.allowed_by_doctor_id JOIN users r ON r.id=d.requested_by LEFT JOIN users x ON x.id=decided_by
//         WHERE ($1::text IS NULL OR d.status=$1) ORDER BY d.id DESC LIMIT $2 OFFSET $3`,[status || null ,limit,offset])).rows;
    
//     const total = (await exec()('SELECT count(*)::int AS n FROM discounts WHERE ($1::text IS NULL OR status = $1)', [status || null])).rows[0].n;
//     return {rows,total};
    
//     }

exports.list = async ({ q, status, limit, offset }) => {
    const args = [
        q ? `%${q}%` : null,
        status || null
    ];

    const rows = (await exec()(
        `SELECT
            d.*,
            p.uhid,
            p.name AS patient,
            a.full_name AS allowed_by,
            r.full_name AS entered_by,
            r.role AS entered_role,
            x.full_name AS decided_by_name
        FROM discounts d
        JOIN patients p ON p.id = d.patient_id
        JOIN users a ON a.id = d.allowed_by_doctor_id
        JOIN users r ON r.id = d.requested_by
        LEFT JOIN users x ON x.id = d.decided_by
        WHERE
            ($1::text IS NULL OR p.name ILIKE $1 OR p.uhid ILIKE $1)
            AND ($2::text IS NULL OR d.status = $2)
        ORDER BY d.id DESC
        LIMIT $3 OFFSET $4`,
        [...args, limit, offset]
    )).rows;

    const total = (await exec()(
        `SELECT count(*)::int AS n
         FROM discounts d
         JOIN patients p ON p.id = d.patient_id
         WHERE
            ($1::text IS NULL OR p.name ILIKE $1 OR p.uhid ILIKE $1)
            AND ($2::text IS NULL OR d.status = $2)`,
        args
    )).rows[0].n;

    return { rows, total };
};

    exports.lock=async(id,client)=>(await exec(client)('SELECT * FROM discounts WHERE id=$1 FOR UPDATE',[id])).rows[0];

  exports.decide = async (id, status, note, userId, client) =>
    (await exec(client)(
        `UPDATE discounts
         SET status=$2,
             decision_note=$3,
             decided_by=$4,
             decided_at=now()
         WHERE id=$1
         RETURNING *`,
        [id, status, note ?? null, userId]
    )).rows[0];

    exports.isActiveDoctor = async (doctorId, client) =>
  (await exec(client)("SELECT 1 FROM users WHERE id = $1 AND role IN ('DOCTOR','ADMIN') AND is_active", [doctorId])).rowCount > 0;


    exports.openForTarget = async (targetType, visitId, client) =>
  (
    await exec(client)(
      `SELECT id
       FROM discounts
       WHERE target_type = $1
         AND visit_id = $2
         AND status IN ('PENDING', 'APPROVED')
       LIMIT 1`,
      [targetType, visitId]
    )
  ).rowCount > 0;