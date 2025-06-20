const bcrypt = require('bcrypt');
require('dotenv').config();

const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,  // ili tvoj connection string
});

async function createAdmin(username, plainPassword) {
  try {
    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(plainPassword, saltRounds);

    const result = await pool.query(
      'INSERT INTO admins (username, password_hash) VALUES ($1, $2) RETURNING admin_id',
      [username, passwordHash]
    );

    console.log(`Admin korisnik '${username}' dodan s ID: ${result.rows[0].admin_id}`);
    process.exit(0);
  } catch (err) {
    console.error('Greška pri dodavanju admina:', err);
    process.exit(1);
  }
}

// Promijeni username i lozinku ovdje ili pošalji preko komandne linije
const username = 'mbulja06';  
const password = '20Podstrana25!';  

createAdmin(username, password);
