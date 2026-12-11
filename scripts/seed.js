// npm run db:seed  -> creates sample users (password for all: Password@123 - CHANGE IT).
require('dotenv').config();
const bcrypt = require('bcrypt');
const { pool } = require('../src/db/pool');

const users = [
  ['admin@gmail.com', 'Hospital Admin', 'ADMIN'],
  // ['reception1', 'Front Desk', 'RECEPTION'],
  // ['nurse1', 'Ward Nurse', 'NURSE'],
  // ['dr.sharma', 'Dr. Sharma', 'DOCTOR'],
  // ['dr.iyer', 'Dr. Iyer', 'DOCTOR'],
  // ['pharmacy1', 'Pharmacist', 'PHARMACY'],
  // ['auditor1', 'Auditor', 'AUDIT'],
];

(async () => {
  const hash = await bcrypt.hash('Password@123', 12);
  for (const [email, fullName, role] of users) {
    await pool.query(
      `INSERT INTO users (email, full_name, role, password_hash)
       VALUES ($1,$2,$3,$4) ON CONFLICT (email) DO NOTHING`,
      [email, fullName, role, hash]);
  }
  console.log('Seeded users:', users.map((u) => u[0]).join(', '));
  await pool.end();
})().catch((e) => { console.error(e.message); process.exit(1); });
