const pool = require('../db');

exports.getTeamById = async (teamId, year = null) => {
  if (year) {
    const result = await pool.query(
      `SELECT t.team_id,
              COALESCE(ts.team_name,  t.team_name)  AS team_name,
              COALESCE(ts.team_photo, t.team_photo) AS team_photo,
              COALESCE(ts.category_id, t.category_id) AS category_id,
              c.name AS category_name
       FROM teams t
       LEFT JOIN team_seasons ts ON t.team_id = ts.team_id AND ts.year = $2
       LEFT JOIN categories c ON COALESCE(ts.category_id, t.category_id) = c.category_id
       WHERE t.team_id = $1`,
      [teamId, year]
    );
    return result.rows[0] || null;
  }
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
    // Per-season name/photo override: ts.team_name and ts.team_photo take precedence
    const result = await pool.query(
      `SELECT t.team_id,
              COALESCE(ts.team_name,  t.team_name)  AS team_name,
              COALESCE(ts.team_photo, t.team_photo) AS team_photo,
              ts.category_id, ts.year
       FROM teams t
       JOIN team_seasons ts ON t.team_id = ts.team_id
       WHERE ts.category_id = $1 AND ts.year = $2
       ORDER BY team_name ASC`,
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
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const teamResult = await client.query(
      `INSERT INTO teams (team_name, category_id, year, team_photo)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [team_name, category_id, year, team_photo]
    );
    const team = teamResult.rows[0];
    if (year && category_id) {
      await client.query(
        `INSERT INTO team_seasons (team_id, year, category_id)
         VALUES ($1, $2, $3)
         ON CONFLICT (team_id, year) DO NOTHING`,
        [team.team_id, year, category_id]
        // team_name/team_photo intentionally NULL here — the base teams record is the canonical name for new teams
      );
    }
    await client.query('COMMIT');
    return team;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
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

exports.getTeamStatistics = async (teamId, year = null) => {
  const result = await pool.query(`
    WITH team_players AS (
      SELECT p.player_id, p.birth_date
      FROM players p
      JOIN player_teams pt ON p.player_id = pt.player_id
      WHERE pt.team_id = $1
        AND p.first_name NOT ILIKE '%autogol%'
        AND ($2::integer IS NULL OR pt.year = $2)
    ),
    goals_scored AS (
      SELECT COUNT(g.goal_id) AS scored
      FROM goals g
      JOIN matches m ON g.match_id = m.match_id
      JOIN players p ON g.player_id = p.player_id
      JOIN player_teams pt ON p.player_id = pt.player_id
      WHERE pt.team_id = $1
        AND ($2::integer IS NULL OR m.year = $2)
    ),
    goals_conceded AS (
      SELECT COUNT(g.goal_id) AS conceded
      FROM goals g
      JOIN matches m ON g.match_id = m.match_id
      JOIN players p ON g.player_id = p.player_id
      JOIN player_teams pt ON p.player_id = pt.player_id
      WHERE pt.team_id != $1
        AND g.match_id IN (SELECT match_id FROM match_teams WHERE team_id = $1)
        AND ($2::integer IS NULL OR m.year = $2)
    )
    SELECT
      AVG(EXTRACT(YEAR FROM AGE(CURRENT_DATE, birth_date)))::NUMERIC(5,2) AS average_age,
      (SELECT scored FROM goals_scored) AS goals_scored,
      (SELECT conceded FROM goals_conceded) AS goals_conceded
    FROM team_players;
  `, [teamId, year]);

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

exports.enrollTeamInSeason = async (teamId, year, categoryId, teamName = null, teamPhoto = null) => {
  const result = await pool.query(
    `INSERT INTO team_seasons (team_id, year, category_id, team_name, team_photo)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (team_id, year) DO UPDATE
       SET category_id = EXCLUDED.category_id,
           team_name   = COALESCE(EXCLUDED.team_name,  team_seasons.team_name),
           team_photo  = COALESCE(EXCLUDED.team_photo, team_seasons.team_photo)
     RETURNING *`,
    [teamId, year, categoryId, teamName, teamPhoto]
  );
  return result.rows[0];
};

exports.getTeamsAvailableForSeason = async (year) => {
  const result = await pool.query(
    `SELECT DISTINCT ON (t.team_id)
       t.team_id, t.team_name, t.team_photo,
       ts.category_id, ts.year AS last_year
     FROM teams t
     JOIN team_seasons ts ON t.team_id = ts.team_id
     WHERE NOT EXISTS (
       SELECT 1 FROM team_seasons ts2
       WHERE ts2.team_id = t.team_id AND ts2.year = $1
     )
     ORDER BY t.team_id, ts.year DESC`,
    [year]
  );
  return result.rows;
};

exports.getTeamSeasons = async (teamId) => {
  const result = await pool.query(
    `SELECT ts.year, ts.category_id, c.name AS category_name
     FROM team_seasons ts
     LEFT JOIN categories c ON ts.category_id = c.category_id
     WHERE ts.team_id = $1
     ORDER BY ts.year DESC`,
    [teamId]
  );
  return result.rows;
};
