const pool = require('../db');

exports.getAllRounds = async () => {
  const result = await pool.query(
    `SELECT * FROM rounds ORDER BY round_name`
  );
  return result.rows;
};

exports.insertRound = async (roundName) => {
  const result = await pool.query(
    `INSERT INTO rounds (round_name)
     VALUES ($1)
     RETURNING *`,
    [roundName]
  );
  return result.rows[0];
};

exports.updateRound = async (roundId, roundName) => {
  const result = await pool.query(
    `UPDATE rounds 
     SET round_name = $1
     WHERE round_id = $2
     RETURNING *`,
    [roundName, roundId]
  );
  return result.rows[0];
};

exports.deleteRound = async (roundId) => {
  const result = await pool.query(
    `DELETE FROM rounds 
     WHERE round_id = $1
     RETURNING *`,
    [roundId]
  );
  return result.rows[0];
};

exports.getRoundById = async (roundId) => {
  const result = await pool.query(
    `SELECT * FROM rounds WHERE round_id = $1`,
    [roundId]
  );
  return result.rows[0];
};
