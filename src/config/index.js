require('dotenv').config();

const need = (key) => {
  if (!process.env[key]) throw new Error(`Missing environment variable: ${key}`);
  return process.env[key];
};

module.exports = {
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  db: {
    url: need('DATABASE_URL'),
    poolMax: Number(process.env.DB_POOL_MAX || 20),
    ssl: process.env.DB_SSL === 'true',
  },

  fdjfkfn
  jwt: {
    accessSecret: need('JWT_ACCESS_SECRET'),
    accessExpires: process.env.JWT_ACCESS_EXPIRES || '15m',
    refreshDays: Number(process.env.REFRESH_EXPIRES_DAYS || 7),
  },
  corsOrigin: process.env.CORS_ORIGIN || '*',
  rate: {
    loginMax: Number(process.env.LOGIN_RATE_MAX || 20),   // per 15 minutes per IP
    apiMax: Number(process.env.API_RATE_MAX || 600),      // per minute per IP
  },
  upload: {
    dir: process.env.UPLOAD_DIR || 'uploads',
    maxMb: Number(process.env.MAX_UPLOAD_MB || 10),
  },
  // Hospital business constants (from the SRS)
  fees: { newPatient: 500, returnVisit: 400, foodPerDay: 250 },
  hours: { open: '09:00', close: '17:30', slotMinutes: 30 },
};
