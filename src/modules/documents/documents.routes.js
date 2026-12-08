const router = require('express').Router();
const guard = require('../../middleware/guard');
const validate = require('../../middleware/validate');
const upload = require('../../middleware/upload');
const { access } = require('../../config/roles');
const s = require('./documents.schema');
const c = require('./documents.controller');

const staff = guard(access.documents);

// order matters: sign-in and role are checked BEFORE the file is accepted
router.post('/documents', staff, upload.single('file'), validate(s.upload), c.upload);
router.get('/documents', staff, validate(s.list), c.list);
router.get('/documents/:id/download', staff, validate(s.idParam), c.download);
router.post('/documents/:id/void', staff, validate(s.voidDoc), c.void);

module.exports = router;
