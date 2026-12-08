const asyncHandler = require('../../utils/asyncHandler');
const handler = require('../../utils/handler');
const service = require('./documents.service');

exports.upload = handler((req) => service.upload(req.body, req.file, req.user), 201);
exports.list = handler((req) => service.list(req.query));
exports.void = handler((req) => service.void(req.params.id, req.body, req.user));
exports.download = asyncHandler(async (req, res) => {
  const f = await service.forDownload(req.params.id, req.user);
  res.download(f.path, f.name);
});
