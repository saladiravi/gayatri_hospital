const { exec } = require('../../db/pool');

exports.patientExists = async (id, client) => (await exec(client)('SELECT 1 FROM patients WHERE id = $1', [id])).rowCount > 0;

exports.insert = async (d, client) =>
  (await exec(client)(
    `INSERT INTO documents (patient_id, doc_type, file_name, storage_path, mime_type, size_bytes, uploaded_by) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [d.patientId, d.docType, d.fileName, d.storagePath, d.mimeType, d.size, d.userId])).rows[0];

exports.find = async (id, client) => (await exec(client)('SELECT * FROM documents WHERE id = $1', [id])).rows[0];
 
exports.list = async ({ patientId, limit, offset }) => {
  const rows = (await exec()(
    `SELECT d.id, d.patient_id, p.uhid, p.name AS patient, d.doc_type, d.file_name, d.mime_type, d.size_bytes, d.uploaded_at, u.full_name AS uploaded_by,
            d.is_void, d.void_reason, d.voided_at
       FROM documents d JOIN patients p ON p.id = d.patient_id JOIN users u ON u.id = d.uploaded_by
      WHERE ($1::bigint IS NULL OR d.patient_id = $1) ORDER BY d.id DESC LIMIT $2 OFFSET $3`, [patientId || null, limit, offset])).rows;
  const total = (await exec()('SELECT count(*)::int AS n FROM documents WHERE ($1::bigint IS NULL OR patient_id = $1)', [patientId || null])).rows[0].n;
  return { rows, total };
};

exports.void = async (id, reason, userId, client) =>
  (await exec(client)(
    'UPDATE documents SET is_void = true, void_reason = $2, voided_by = $3, voided_at = now() WHERE id = $1 RETURNING id, doc_type, file_name, is_void, void_reason, voided_at',
    [id, reason, userId])).rows[0];

exports.avoid=async(id,reason,userId,client)=>
(await exec(client)(
  'UPDATE documents SET is_void =true , void_reason=$2,voided_by=$3,voided_at=now() WHERE id=$1 RETURNING id,doc_type,file_name,is_void,void_reason,voided_at',
  [id,reason,userId])).rows[0];
