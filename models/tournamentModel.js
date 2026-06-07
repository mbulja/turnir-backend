const pool = require('../db');

exports.getAllTournaments = async () => {
  const result = await pool.query(
    `SELECT year, name, start_date, end_date, status, logo_url
     FROM tournaments
     ORDER BY year DESC`
  );
  return result.rows;
};

exports.getTournamentByYear = async (year) => {
  const result = await pool.query(
    `SELECT year, name, start_date, end_date, status, logo_url FROM tournaments WHERE year = $1`,
    [year]
  );
  return result.rows[0] || null;
};

exports.getLatestTournamentYear = async () => {
  const result = await pool.query(
    `SELECT year FROM tournaments ORDER BY year DESC LIMIT 1`
  );
  return result.rows[0]?.year || new Date().getFullYear();
};

exports.insertTournament = async (year, name, startDate, endDate, status = 'pending') => {
  const result = await pool.query(
    `INSERT INTO tournaments (year, name, start_date, end_date, status)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [year, name, startDate, endDate, status]
  );
  return result.rows[0];
};

exports.updateTournament = async (year, name, startDate, endDate, status, logoUrl) => {
  const result = await pool.query(
    `UPDATE tournaments SET name=$2, start_date=$3, end_date=$4, status=$5,
     logo_url=COALESCE($6, logo_url), updated_at=now()
     WHERE year=$1 RETURNING *`,
    [year, name, startDate, endDate, status, logoUrl ?? null]
  );
  return result.rows[0];
};

exports.deleteTournament = async (year) => {
  const result = await pool.query(
    `DELETE FROM tournaments WHERE year=$1 RETURNING *`,
    [year]
  );
  return result.rows[0];
};
