const pool = require('../db');

exports.getTeamById = async (teamId, year = null) => {
  if (year) {
    const result = await pool.query(
      `SELECT t.team_id,
              COALESCE(ts.team_name,  t.team_name)  AS team_name,
              ts.team_photo AS team_photo,
              COALESCE(ts.category_id, t.category_id) AS category_id,
              ts.team_leader_name,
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
    // Per-season name override falls back to the base name, but the photo does NOT —
    // a re-enrolled team with no photo uploaded yet for this season should show no
    // photo, not the (possibly years-old) photo from whenever the team was first created.
    const result = await pool.query(
      `SELECT t.team_id,
              COALESCE(ts.team_name,  t.team_name)  AS team_name,
              ts.team_photo AS team_photo,
              ts.team_leader_name,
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

exports.insertTeam = async (team_name, category_id, year, team_photo, team_leader_name) => {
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
        `INSERT INTO team_seasons (team_id, year, category_id, team_photo, team_leader_name)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (team_id, year) DO NOTHING`,
        [team.team_id, year, category_id, team_photo || null, team_leader_name || null]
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
      SELECT DISTINCT p.player_id, p.birth_date
      FROM players p
      JOIN player_teams pt ON p.player_id = pt.player_id
      WHERE pt.team_id = $1
        AND (p.is_dummy_player = FALSE OR p.is_dummy_player IS NULL)
        AND p.first_name NOT ILIKE '%autogol%'
        AND ($2::integer IS NULL OR pt.year = $2)
    ),
    goals_scored AS (
      SELECT COUNT(DISTINCT g.goal_id) AS scored
      FROM goals g
      JOIN matches m ON g.match_id = m.match_id
      WHERE ($2::integer IS NULL OR m.year = $2)
        AND g.match_id IN (SELECT match_id FROM match_teams WHERE team_id = $1)
        AND (
          -- Regular goal by a player from this team (year-correct)
          (
            (g.is_own_goal = FALSE OR g.is_own_goal IS NULL)
            AND EXISTS (
              SELECT 1 FROM player_teams pt
              WHERE pt.player_id = g.player_id
                AND pt.team_id = $1
                AND pt.year = m.year
            )
          )
          OR
          -- Own goal committed by opponent (benefits this team)
          (g.is_own_goal = TRUE AND g.team_id != $1)
        )
    ),
    goals_conceded AS (
      SELECT COUNT(DISTINCT g.goal_id) AS conceded
      FROM goals g
      JOIN matches m ON g.match_id = m.match_id
      WHERE ($2::integer IS NULL OR m.year = $2)
        AND g.match_id IN (SELECT match_id FROM match_teams WHERE team_id = $1)
        AND (
          -- Regular goal by opponent (player NOT from this team)
          (
            (g.is_own_goal = FALSE OR g.is_own_goal IS NULL)
            AND g.player_id IS NOT NULL
            AND NOT EXISTS (
              SELECT 1 FROM player_teams pt
              WHERE pt.player_id = g.player_id
                AND pt.team_id = $1
                AND pt.year = m.year
            )
          )
          OR
          -- Own goal committed by this team
          (g.is_own_goal = TRUE AND g.team_id = $1)
        )
    )
    SELECT
      (SELECT AVG(EXTRACT(YEAR FROM AGE(CURRENT_DATE, birth_date)))::NUMERIC(5,2) FROM team_players) AS average_age,
      (SELECT scored FROM goals_scored) AS goals_scored,
      (SELECT conceded FROM goals_conceded) AS goals_conceded;
  `, [teamId, year]);

  return result.rows[0];
};


exports.updateTeam = async (teamId, teamName, categoryId, year, teamPhoto, teamLeaderName) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let teamRow;
    if (year) {
      // Season-specific: write name, category, photo and leader to team_seasons for this year only
      // $3 = '' → explicitly remove photo (set NULL)
      // $3 = NULL → no change, keep existing photo
      // $3 = '/path/...' → update to new photo
      await client.query(
        `UPDATE team_seasons
         SET team_name  = $1,
             category_id = $2,
             team_photo  = CASE
               WHEN $3::text = '' THEN NULL
               WHEN $3::text IS NULL THEN team_photo
               ELSE $3::text
             END,
             team_leader_name = $6
         WHERE team_id = $4 AND year = $5`,
        [teamName, categoryId, teamPhoto ?? null, teamId, year, teamLeaderName || null]
      );
      const r = await client.query('SELECT * FROM teams WHERE team_id = $1', [teamId]);
      teamRow = r.rows[0];
    } else {
      // No year context: update base teams table
      const r = await client.query(
        `UPDATE teams SET team_name = $1, category_id = $2, year = $3, team_photo = $4
         WHERE team_id = $5 RETURNING *`,
        [teamName, categoryId, year, teamPhoto, teamId]
      );
      teamRow = r.rows[0];
    }
    await client.query('COMMIT');
    return teamRow;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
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
    `SELECT ts.year, ts.category_id, c.name AS category_name,
       COALESCE(ts.team_name, t.team_name) AS team_name,
       ts.team_photo AS team_photo
     FROM team_seasons ts
     JOIN teams t ON t.team_id = ts.team_id
     LEFT JOIN categories c ON ts.category_id = c.category_id
     WHERE ts.team_id = $1
     ORDER BY ts.year DESC`,
    [teamId]
  );
  return result.rows;
};

const LEGACY_CHAMPIONSHIPS = {
  'cestogradnja': [
    { year: 2023, category_name: 'Seniori' },
  ],
  'cb leonarda': [
    { year: 2023, category_name: 'Veterani' },
    { year: 2022, category_name: 'Veterani' },
  ],
  'podstrana': [
    { year: 2024, category_name: 'Veterani' },
    { year: 2021, category_name: 'Veterani' },
    { year: 2018, category_name: 'Veterani' },
  ],
  'bili 9 priska med': [
    { year: 2024, category_name: 'Seniori' },
  ],
  'sv. josip dugi rat': [
    { year: 2010, category_name: 'Seniori' },
  ],
};

exports.getTeamChampionships = async (teamId) => {
  const hofRes = await pool.query(`
    SELECT hof.year, c.name AS category_name
    FROM hall_of_fame hof
    JOIN categories c ON c.category_id = hof.category_id
    WHERE hof.team_id = $1
    ORDER BY hof.year DESC
  `, [teamId]);

  const namesRes = await pool.query(`
    SELECT DISTINCT LOWER(TRIM(COALESCE(ts.team_name, t.team_name))) AS normalized_name
    FROM teams t
    LEFT JOIN team_seasons ts ON t.team_id = ts.team_id
    WHERE t.team_id = $1
  `, [teamId]);

  const legacyChampionships = [];
  for (const row of namesRes.rows) {
    const entries = LEGACY_CHAMPIONSHIPS[row.normalized_name];
    if (entries) legacyChampionships.push(...entries);
  }

  const dbChampionships = hofRes.rows;
  const dbKeys = new Set(dbChampionships.map(c => `${c.year}:${c.category_name}`));
  const filtered = legacyChampionships.filter(c => !dbKeys.has(`${c.year}:${c.category_name}`));

  return [...dbChampionships, ...filtered].sort((a, b) => b.year - a.year);
};

exports.searchTeamsGlobal = async (query) => {
  const result = await pool.query(`
    SELECT
      t.team_id,
      t.team_name AS base_name,
      array_agg(DISTINCT COALESCE(ts.team_name, t.team_name)
        ORDER BY COALESCE(ts.team_name, t.team_name)) AS all_names,
      array_agg(DISTINCT ts.year ORDER BY ts.year DESC)
        FILTER (WHERE ts.year IS NOT NULL) AS years,
      (SELECT COALESCE(ts2.team_name, t.team_name)
       FROM team_seasons ts2
       WHERE ts2.team_id = t.team_id
       ORDER BY ts2.year DESC LIMIT 1) AS latest_name,
      (SELECT ts2.team_photo
       FROM team_seasons ts2
       WHERE ts2.team_id = t.team_id
       ORDER BY ts2.year DESC LIMIT 1) AS latest_photo
    FROM teams t
    LEFT JOIN team_seasons ts ON t.team_id = ts.team_id
    WHERE (
      t.team_name ILIKE $1
      OR EXISTS (
        SELECT 1 FROM team_seasons ts_m
        WHERE ts_m.team_id = t.team_id AND ts_m.team_name ILIKE $1
      )
    )
    GROUP BY t.team_id, t.team_name
    ORDER BY t.team_name
    LIMIT 30
  `, [`%${query}%`]);
  return result.rows;
};
