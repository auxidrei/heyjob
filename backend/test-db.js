require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT,
});

pool.connect((err, client, release) => {
  if (err) {
    console.error('❌ DB CONNECTION FAILED:', err.message);
  } else {
    console.log('✅ DB CONNECTED SUCCESSFULLY to:', process.env.DB_NAME);
    release();
  }
  process.exit();
});