// Mounts every module under /api/v1.  To add a module: require its routes and add one line.
// Each routes file declares its own full paths + role guard on every route, so mounting at '/' is safe.
const router = require('express').Router();

router.use('/auth', require('./modules/auth/auth.routes'));
[
  'users','patients', 'appointments','nursing','consultation','rooms','lab','panchakarma','discounts','foodcoupons',
//    'appointments', 'rooms', 'food', 'nursing', 'consultation', 'pharmacy', 'panchakarma',
//   'lab', 'inpatient', 'insurance', 'documents', 'billing',  'reports', 'dashboard', 'quality',
//   'audit', 'doctor-reports',
].forEach((m) => router.use('/', require(`./modules/${m}/${m.replace('-', '')}.routes`)));

module.exports = router;
