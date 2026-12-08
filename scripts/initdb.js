// npm run db:init  -> creates all tables from migrations/001_schema.sql (only if empty)
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../src/db/pool');

(async () => {
  const exists = await pool.query("SELECT to_regclass('public.users') AS t");
  if (exists.rows[0].t) { console.log('Tables already exist - nothing to do'); return pool.end(); }
  const sql = fs.readFileSync(path.join(__dirname, '../migrations/001_schema.sql'), 'utf8');
  await pool.query(sql);
  console.log('Database schema created');
  await pool.end();
})().catch((e) => { console.error(e.message); process.exit(1); });
