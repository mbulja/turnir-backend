const pool = require('../db');

exports.getAllSponsors = async () => {
  const result = await pool.query(
    `SELECT * FROM sponsors ORDER BY name`
  );
  return result.rows;
};

exports.insertSponsor = async (name, logoUrl, tier = 'bronze') => {
  const result = await pool.query(
    `INSERT INTO sponsors (name, logo_url, tier)
     VALUES ($1, $2, $3)
     RETURNING *`,
    [name, logoUrl, tier]
  );
  return result.rows[0];
};

exports.updateSponsor = async (sponsorId, name, logoUrl, tier) => {
  const result = await pool.query(
    `UPDATE sponsors 
     SET name = $1, logo_url = $2, tier = $3
     WHERE sponsor_id = $4
     RETURNING *`,
    [name, logoUrl, tier, sponsorId]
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
