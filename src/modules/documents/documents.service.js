// Documents are NEVER deleted: they are voided with a reason and the record stays.
const fs = require('fs');
const AppError = require('../../utils/appError');
const audit = require('../../utils/audit');
const { page, list } = require('../../utils/paginate');
const { withTransaction } = require('../../db/pool');
const repo = require('./documents.repo');

const unlinkQuiet = (file) => file && fs.promises.unlink(file.path).catch(() => {});

// shared with Lab (report upload); runs inside the caller's transaction
exports.saveFile = async (client, { patientId, docType, file, userId }) => {
  if (!file) throw new AppError(400, 'FILE_REQUIRED', 'Please attach a file in the "file" field');
  return repo.insert({ patientId, docType, fileName: file.originalname, storagePath: file.path, mimeType: file.mimetype, size: file.size, userId }, client);
};
exports.unlinkQuiet = unlinkQuiet;

exports.upload = async (input, file, user) => {
  try {
    return await withTransaction(async (c) => {
      if (!(await repo.patientExists(input.patientId, c))) throw new AppError(404, 'PATIENT_NOT_FOUND', 'Patient not found');
      const d = await exports.saveFile(c, { ...input, file, userId: user.id });
      await audit(c, user, `UPLOAD_DOCUMENT ${input.docType}`, 'documents', d.id);
      const { storage_path, ...safe } = d; // never show the server path
      return safe;
    });
  } catch (e) { await unlinkQuiet(file); throw e; } // do not leave an orphan file behind
};

exports.list = async (q) => { const p = page(q); const { rows, total } = await repo.list({ ...q, ...p }); return list(rows, total, p); };

exports.forDownload = async (id, user) => {
  const d = await repo.find(id);
  if (!d) throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
  if (d.is_void) throw new AppError(410, 'DOCUMENT_VOIDED', 'This document was voided');
  if (!fs.existsSync(d.storage_path)) throw new AppError(404, 'FILE_MISSING', 'File is missing on the server');
  await withTransaction((c) => audit(c, user, 'DOWNLOAD_DOCUMENT', 'documents', id));
  return { path: d.storage_path, name: d.file_name };
};

exports.void = (id, { reason }, user) => withTransaction(async (c) => {
  const d = await repo.find(id, c);
  if (!d) throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
  if (d.is_void) throw new AppError(409, 'ALREADY_VOID', 'Document is already voided');
  const row = await repo.void(id, reason, user.id, c);
  await audit(c, user, 'VOID_DOCUMENT', 'documents', id);
  return row;
});
