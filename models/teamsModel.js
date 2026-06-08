const pool = require('../db');

exports.getTeamById = async (teamId) => {
  const result = await pool.query(
    `SELECT t.*, c.name AS category_name
     FROM teams t
     LEFT JOIN categories c ON t.category_id = c.category_id
     WHERE t.team_id = $1`,
    [teamId]
  );
  return result.rows[0] || null;
};

exports.getTeamsByCategory = async (categoryId, year = null) => {
  if (year) {
    const result = await pool.query(
      'SELECT * FROM teams WHERE category_id = $1 AND year = $2 ORDER BY team_name ASC',
      [categoryId, year]
    );
    return result.rows;
  }
  const result = await pool.query(
    'SELECT * FROM teams WHERE category_id = $1 ORDER BY team_name ASC',
    [categoryId]
  );
  return result.rows;
};

exports.insertTeam = async (team_name, category_id, year, team_photo) => {
  const result = await pool.query(
    `INSERT INTO teams (team_name, category_id, year, team_photo)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [team_name, category_id, year, team_photo]
  );
  return result.rows[0];
};
/*
exports.getTeamStatistics = async (teamId) => {
  const result = await pool.query(`
    WITH team_players AS (
      SELECT p.player_id, p.birth_date
      FROM players p
      JOIN player_teams pt ON p.player_id = pt.player_id
      WHERE pt.team_id = $1
    ),
    goals_scored AS (
      SELECT COUNT(g.goal_id) AS scored
      FROM goals g
      JOIN players p ON g.player_id = p.player_id
      JOIN player_teams pt ON p.player_id = pt.player_id
      WHERE pt.team_id = $1
    ),
    goals_conceded AS (
      SELECT COUNT(g.goal_id) AS conceded
      FROM goals g
      JOIN players p ON g.player_id = p.player_id
      JOIN player_teams pt ON p.player_id = pt.player_id
      WHERE pt.team_id != $1 AND g.match_id IN (
        SELECT match_id FROM match_teams WHERE team_id = $1
      )
    )
    SELECT
      AVG(EXTRACT(YEAR FROM AGE(CURRENT_DATE, birth_date)))::NUMERIC(5,2) AS average_age,
      (SELECT scored FROM goals_scored) AS goals_scored,
      (SELECT conceded FROM goals_conceded) AS goals_conceded
    FROM team_players;
  `, [teamId]);

  return result.rows[0];
};*/

exports.getTeamStatistics = async (teamId) => {
  const result = await pool.query(`
    WITH team_players AS (
      SELECT p.player_id, p.birth_date
      FROM players p
      JOIN player_teams pt ON p.player_id = pt.player_id
      WHERE pt.team_id = $1 AND p.first_name NOT ILIKE '%autogol%'
    ),
    goals_scored AS (
      SELECT COUNT(g.goal_id) AS scored
      FROM goals g
      JOIN players p ON g.player_id = p.player_id
      JOIN player_teams pt ON p.player_id = pt.player_id
      WHERE pt.team_id = $1
    ),
    goals_conceded AS (
      SELECT COUNT(g.goal_id) AS conceded
      FROM goals g
      JOIN players p ON g.player_id = p.player_id
      JOIN player_teams pt ON p.player_id = pt.player_id
      WHERE pt.team_id != $1 AND g.match_id IN (
        SELECT match_id FROM match_teams WHERE team_id = $1
      )
    )
    SELECT
      AVG(EXTRACT(YEAR FROM AGE(CURRENT_DATE, birth_date)))::NUMERIC(5,2) AS average_age,
      (SELECT scored FROM goals_scored) AS goals_scored,
      (SELECT conceded FROM goals_conceded) AS goals_conceded
    FROM team_players;
  `, [teamId]);

  return result.rows[0];
};


exports.updateTeam = async (teamId, teamName, categoryId, year, teamPhoto) => {
  const result = await pool.query(
    `UPDATE teams SET team_name = $1, category_id = $2, year = $3, team_photo = $4 
     WHERE team_id = $5 RETURNING *`,
    [teamName, categoryId, year, teamPhoto, teamId]
  );
  return result.rows[0];
};

exports.deleteTeam = async (teamId) => {
  const result = await pool.query(
    `DELETE FROM teams WHERE team_id = $1 RETURNING *`,
    [teamId]
  );
  return result.rows[0];
};
