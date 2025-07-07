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

exports.insertPlayer = async (firstName, lastName, birthDate, teamId) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Insert into players
    const playerRes = await client.query(
      `
      INSERT INTO players (first_name, last_name, birth_date)
      VALUES ($1, $2, $3)
      RETURNING player_id, first_name, last_name, birth_date
      `,
      [firstName, lastName, birthDate]
    );

    const playerId = playerRes.rows[0].player_id;

    // 2. Insert into player_teams
    await client.query(
      `
      INSERT INTO player_teams (player_id, team_id)
      VALUES ($1, $2)
      `,
      [playerId, teamId]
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

exports.searchPlayersByName = async (teamId, query) => {
  const result = await pool.query(
    `
    SELECT p.player_id, p.first_name, p.last_name
    FROM players p
    JOIN player_teams pt ON p.player_id = pt.player_id
    WHERE pt.team_id = $1 AND (p.first_name ILIKE $2 OR p.last_name ILIKE $2)
    ORDER BY p.first_name
    LIMIT 10
    `,
    [teamId, query + '%']
  );
  return result.rows;
};

//nadodano 7.7

// Dodaj funkciju za kreiranje dummy igrača
exports.createDummyPlayer = async (teamId) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Insert dummy player
    const playerRes = await client.query(
      `
      INSERT INTO players (first_name, last_name, birth_date, is_dummy_player)
      VALUES ('Autogol', '', NULL, TRUE)
      RETURNING player_id, first_name, last_name, is_dummy_player
      `,
      []
    );

    const playerId = playerRes.rows[0].player_id;

    // 2. Insert into player_teams
    await client.query(
      `
      INSERT INTO player_teams (player_id, team_id)
      VALUES ($1, $2)
      `,
      [playerId, teamId]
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

// Modificiraj getPlayersByTeam da ne vraća dummy igrače za javni prikaz
exports.getPlayersByTeamPublic = async (teamId) => {
  const result = await pool.query(
    `
    SELECT p.*
    FROM players p
    JOIN player_teams pt ON p.player_id = pt.player_id
    WHERE pt.team_id = $1 AND (p.is_dummy_player = FALSE OR p.is_dummy_player IS NULL)
    ORDER BY p.first_name ASC
    `,
    [teamId]
  );
  return result.rows;
};

// Za admin - vraća sve igrače uključujući dummy
exports.getPlayersByTeamAdmin = async (teamId) => {
  const result = await pool.query(
    `
    SELECT p.*
    FROM players p
    JOIN player_teams pt ON p.player_id = pt.player_id
    WHERE pt.team_id = $1
    ORDER BY p.is_dummy_player ASC, p.first_name ASC
    `,
    [teamId]
  );
  return result.rows;
};
