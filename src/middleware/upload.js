// File upload (multer): PDF / JPG / PNG, size limit from config, random file names.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const config = require('../config');
const AppError = require('../utils/appError');

const dir = path.resolve(config.upload.dir);
fs.mkdirSync(dir, { recursive: true });

const ALLOWED = { 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png' };

const upload = multer({
  storage: multer.diskStorage({
    destination: dir,
    filename: (req, file, cb) => cb(null, crypto.randomBytes(16).toString('hex') + ALLOWED[file.mimetype]),
  }),
  limits: { fileSize: config.upload.maxMb * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) =>
    ALLOWED[file.mimetype] ? cb(null, true) : cb(new AppError(400, 'FILE_TYPE_NOT_ALLOWED', 'Only PDF, JPG or PNG files are allowed')),
});

module.exports = { single: (field) => upload.single(field), dir };
