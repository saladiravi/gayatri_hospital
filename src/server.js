// Starts the HTTP server and shuts down cleanly.
const app = require('./app');
const config = require('./config');
const { pool } = require('./db/pool');

const server = app.listen(config.port, () =>
  console.log(`HMS API running on port ${config.port} (${config.env})`));

const shutdown = (signal) => {
  console.log(`${signal} received: closing server`);
  server.close(async () => {
    await pool.end();   // close all database connections
    process.exit(0);
  });
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
