const asyncHandler = require('../../utils/asyncHandler');
const handler = require('../../utils/handler');
const AppError = require('../../utils/appError');
const s = require('./lab.service');

exports.listTests = handler((req) => s.listTests(req.query));
exports.createTest = handler((req) => s.createTest(req.body, req.user), 201);
exports.updateTest = handler((req) => s.updateTest(req.params.id, req.body, req.user));
exports.listOrders = handler((req) => s.listOrders(req.query));
exports.createOrder = handler((req) => s.createOrder(req.body, req.user), 201);
exports.collectSample = handler((req) => s.collectSample(req.params.id, req.user));
exports.uploadReport = handler((req) => {
  if (!req.file) throw new AppError(400, 'FILE_REQUIRED', 'Please attach the report in the "file" field');
  return s.uploadReport(req.params.id, req.file, req.user);
});
exports.downloadReport = asyncHandler(async (req, res) => {
  const f = await s.reportFile(req.params.id, req.user);
  res.download(f.path, f.name);
});

