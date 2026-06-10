const pool = require('../db');

exports.getAllSponsors = async (year = null) => {
  const params = [];
  let where = '';
  if (year) {
    params.push(year);
    where = 'WHERE year = $1';
  }
  const result = await pool.query(
    `SELECT * FROM sponsors ${where} ORDER BY name`,
    params
  );
  return result.rows;
};

exports.insertSponsor = async (name, logoUrl, tier = 'bronze', year = null) => {
  const result = await pool.query(
    `INSERT INTO sponsors (name, logo_url, tier, year)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [name, logoUrl, tier, year]
  );
  return result.rows[0];
};

exports.updateSponsor = async (sponsorId, name, logoUrl, tier, year = null) => {
  const result = await pool.query(
    `UPDATE sponsors
     SET name = $1, logo_url = $2, tier = $3, year = COALESCE($4, year)
     WHERE sponsor_id = $5
     RETURNING *`,
    [name, logoUrl, tier, year, sponsorId]
  );
  return result.rows[0];
};

exports.deleteSponsor = async (sponsorId) => {
  const result = await pool.query(
    `DELETE FROM sponsors 
     WHERE sponsor_id = $1
     RETURNING *`,
    [sponsorId]
  );
  return result.rows[0];
};

exports.getSponsorById = async (sponsorId) => {
  const result = await pool.query(
    `SELECT * FROM sponsors WHERE sponsor_id = $1`,
    [sponsorId]
  );
  return result.rows[0];
};
