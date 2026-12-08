// Lab rules:
//  ORDERED -> SAMPLE_COLLECTED (sample number SM-nnnn) -> REPORTED (report file uploaded)
//  the test price is copied into the order, so later price changes do not alter old bills
const fs = require('fs');
const AppError = require('../../utils/appError');
const audit = require('../../utils/audit');
const { page, list } = require('../../utils/paginate');
const { withTransaction } = require('../../db/pool');
const documents = require('../documents/documents.service');
const repo = require('./lab.repo');

exports.listTests = async (q) => { const p = page(q); const { rows, total } = await repo.listTests({ ...q, ...p }); return list(rows, total, p); };
exports.createTest = (input, user) => withTransaction(async (c) => {
  const t = await repo.insertTest(input, c); // duplicate name -> 409
  await audit(c, user, `ADD_LAB_TEST ${t.name}`, 'lab_test_master', t.id);
  return t;
});
exports.updateTest = (id, data, user) => withTransaction(async (c) => {
  if (!(await repo.findTest(id, c))) throw new AppError(404, 'TEST_NOT_FOUND', 'Lab test not found');
  const t = await repo.updateTest(id, data, c);
  await audit(c, user, `EDIT_LAB_TEST ${t.name}`, 'lab_test_master', id);
  return t;
});

exports.listOrders = async (q) => { const p = page(q); const { rows, total } = await repo.listOrders({ ...q, ...p }); return list(rows, total, p); };

exports.createOrder = (input, user) => withTransaction(async (c) => {
  if (!(await repo.patientExists(input.patientId, c))) throw new AppError(404, 'PATIENT_NOT_FOUND', 'Patient not found');
  const test = await repo.findTest(input.testId, c);
  if (!test || !test.is_active) throw new AppError(404, 'TEST_NOT_FOUND', 'Lab test not found or inactive');
  const o = await repo.insertOrder({ ...input, price: test.price }, user.id, c);
  await audit(c, user, `LAB_ORDER ${test.name}${input.priority === 'URGENT' ? ' (URGENT)' : ''}`, 'lab_orders', o.id);
  return o;
});

exports.collectSample = (id, user) => withTransaction(async (c) => {
  const o = await repo.lockOrder(id, c);
  if (!o) throw new AppError(404, 'ORDER_NOT_FOUND', 'Lab order not found');
  if (o.status !== 'ORDERED') throw new AppError(409, 'WRONG_STATUS', `Order is ${o.status}; sample can only be collected for an ORDERED test`);
  const row = await repo.collect(id, user.id, c);
  await audit(c, user, `COLLECT_SAMPLE ${row.sample_no}`, 'lab_orders', id);
  return row;
});

exports.uploadReport = async (id, file, user) => {
  try {
    return await withTransaction(async (c) => {
      const o = await repo.lockOrder(id, c);
      if (!o) throw new AppError(404, 'ORDER_NOT_FOUND', 'Lab order not found');
      if (o.status !== 'SAMPLE_COLLECTED') throw new AppError(409, 'WRONG_STATUS', 'Collect the sample before uploading the report');
      const doc = await documents.saveFile(c, { patientId: o.patient_id, docType: 'Lab report', file, userId: user.id });
      const row = await repo.attachReport(id, doc.id, user.id, c);
      await audit(c, user, `LAB_REPORT ${row.sample_no}`, 'lab_orders', id);
      return row;
    });
  } catch (e) { await documents.unlinkQuiet(file); throw e; }
};

exports.reportFile = async (id, user) => {
  const d = await repo.reportDocument(id);
  if (!d) throw new AppError(404, 'REPORT_NOT_FOUND', 'No report uploaded for this order');
  if (!fs.existsSync(d.storage_path)) throw new AppError(404, 'FILE_MISSING', 'File is missing on the server');
  await withTransaction((c) => audit(c, user, 'DOWNLOAD_LAB_REPORT', 'lab_orders', id));
  return { path: d.storage_path, name: d.file_name };
};
