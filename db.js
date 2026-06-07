const { Pool } = require('pg');
const dotenv = require('dotenv');
dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false,
  },
  max: 10,
  min: 0,                           // no persistent idle connections — Supabase drops them anyway
  idleTimeoutMillis: 10000,         // release idle client before Supabase kills it
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('pg pool error:', err.message);
  // do NOT exit — ECONNRESET is transient and the pool will reconnect
});

module.exports = pool;
