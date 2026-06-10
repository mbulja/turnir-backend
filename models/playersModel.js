const pool = require('../db');
/*
exports.getPlayersByTeam = async (teamId) => {
  const result = await pool.query(
    `
    SELECT p.*
    FROM players p
    JOIN player_teams pt ON p.player_id = pt.player_id
    WHERE pt.team_id = $1
    ORDER BY p.first_name ASC
    `,
    [teamId]
  );
  return result.rows;
};*/

exports.insertPlayer = async (firstName, lastName, birthDate, teamId, year = null) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Insert into players
    const playerRes = await client.query(
      `INSERT INTO players (first_name, last_name, birth_date)
       VALUES ($1, $2, $3)
       RETURNING player_id, first_name, last_name, birth_date`,
      [firstName, lastName, birthDate]
    );

    const playerId = playerRes.rows[0].player_id;

    // 2. Insert into player_teams with year
    await client.query(
      `INSERT INTO player_teams (player_id, team_id, year)
       VALUES ($1, $2, $3)
       ON CONFLICT (player_id, team_id, year) DO NOTHING`,
      [playerId, teamId, year]
    );

    await client.query('COMMIT');
    return playerRes.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

exports.searchPlayersByName = async (teamId, query, year = null) => {
  const params = [teamId, query + '%'];
  let yearClause = '';
  if (year) {
    params.push(year);
    yearClause = `AND (pt.year = $${params.length} OR pt.year IS NULL)`;
  }
  const result = await pool.query(
    `SELECT p.player_id, p.first_name, p.last_name
     FROM players p
     JOIN player_teams pt ON p.player_id = pt.player_id
     WHERE pt.team_id = $1
       AND (p.first_name ILIKE $2 OR p.last_name ILIKE $2)
       ${yearClause}
     ORDER BY p.first_name
     LIMIT 10`,
    params
  );
  return result.rows;
};

//nadodano 7.7

exports.createDummyPlayer = async (teamId, year = null) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const playerRes = await client.query(
      `INSERT INTO players (first_name, last_name, birth_date, is_dummy_player)
       VALUES ('Autogol', '', NULL, TRUE)
       RETURNING player_id, first_name, last_name, is_dummy_player`,
      []
    );

    const playerId = playerRes.rows[0].player_id;

    await client.query(
      `INSERT INTO player_teams (player_id, team_id, year)
       VALUES ($1, $2, $3)
       ON CONFLICT (player_id, team_id, year) DO NOTHING`,
      [playerId, teamId, year]
    );

    await client.query('COMMIT');
    return playerRes.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

// Public: no dummy players, optional year filter
exports.getPlayersByTeamPublic = async (teamId, year = null) => {
  const params = [teamId];
  let yearClause = '';
  if (year) {
    params.push(year);
    yearClause = `AND (pt.year = $${params.length} OR pt.year IS NULL)`;
  }
  const result = await pool.query(
    `SELECT p.*
     FROM players p
     JOIN player_teams pt ON p.player_id = pt.player_id
     WHERE pt.team_id = $1
       AND (p.is_dummy_player = FALSE OR p.is_dummy_player IS NULL)
       ${yearClause}
     ORDER BY p.first_name ASC`,
    params
  );
  return result.rows;
};

// Admin: all players including dummy, optional year filter
exports.getPlayersByTeamAdmin = async (teamId, year = null) => {
  const params = [teamId];
  let yearClause = '';
  if (year) {
    params.push(year);
    yearClause = `AND (pt.year = $${params.length} OR pt.year IS NULL)`;
  }
  const result = await pool.query(
    `SELECT p.*
     FROM players p
     JOIN player_teams pt ON p.player_id = pt.player_id
     WHERE pt.team_id = $1
       ${yearClause}
     ORDER BY p.is_dummy_player ASC, p.first_name ASC`,
    params
  );
  return result.rows;
};
