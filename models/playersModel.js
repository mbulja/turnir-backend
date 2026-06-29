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

    // 1. Find or create player by identity (first_name + last_name + birth_date)
    await client.query(
      `INSERT INTO players (first_name, last_name, birth_date)
       VALUES ($1, $2, $3)
       ON CONFLICT (first_name, last_name, birth_date) DO NOTHING`,
      [firstName, lastName, birthDate]
    );

    const playerRes = await client.query(
      `SELECT player_id, first_name, last_name, birth_date
       FROM players
       WHERE first_name = $1 AND last_name = $2 AND birth_date = $3`,
      [firstName, lastName, birthDate]
    );

    const player = playerRes.rows[0];
    const playerId = player.player_id;

    // 2. Provjera: igrač ne smije igrati za dva tima iste kategorije u istoj sezoni
    if (year) {
      const conflictRes = await client.query(
        `SELECT t.team_name
         FROM player_teams pt
         JOIN teams t ON pt.team_id = t.team_id
         LEFT JOIN team_seasons ts ON t.team_id = ts.team_id AND ts.year = $3
         WHERE pt.player_id = $1
           AND pt.year = $3
           AND pt.team_id != $2
           AND COALESCE(ts.category_id, t.category_id) = (
             SELECT COALESCE(ts2.category_id, t2.category_id)
             FROM teams t2
             LEFT JOIN team_seasons ts2 ON t2.team_id = ts2.team_id AND ts2.year = $3
             WHERE t2.team_id = $2
           )`,
        [playerId, teamId, year]
      );

      if (conflictRes.rows.length > 0) {
        const conflictTeam = conflictRes.rows[0].team_name;
        await client.query('ROLLBACK');
        const err = new Error(`Igrač već nastupa za "${conflictTeam}" u ovoj kategoriji i sezoni`);
        err.code = 'CATEGORY_CONFLICT';
        throw err;
      }
    }

    // 3. Poveži igrača s timom za ovu sezonu
    await client.query(
      `INSERT INTO player_teams (player_id, team_id, year)
       VALUES ($1, $2, $3)
       ON CONFLICT (player_id, team_id, year) DO NOTHING`,
      [playerId, teamId, year]
    );

    await client.query('COMMIT');
    return player;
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

exports.getPlayerCareer = async (playerId) => {
  const playerRes = await pool.query(
    `SELECT player_id, first_name, last_name, birth_date FROM players WHERE player_id = $1`,
    [playerId]
  );
  if (!playerRes.rows[0]) return null;

  const careerRes = await pool.query(`
    SELECT
      pt.year,
      COALESCE(ts.team_name, t.team_name) AS team_name,
      c.name AS category_name,
      (SELECT COUNT(DISTINCT mp.match_player_id)
       FROM match_players mp
       JOIN matches m ON mp.match_id = m.match_id
       JOIN match_teams mt ON m.match_id = mt.match_id AND mt.team_id = pt.team_id
       WHERE mp.player_id = pt.player_id AND m.year = pt.year AND m.status = 'odigrano'
      ) AS nastupa,
      (SELECT COUNT(DISTINCT g.goal_id)
       FROM goals g
       JOIN matches m ON g.match_id = m.match_id
       JOIN match_teams mt ON m.match_id = mt.match_id AND mt.team_id = pt.team_id
       WHERE g.player_id = pt.player_id AND m.year = pt.year
      ) AS golova,
      (SELECT COUNT(DISTINCT ca.card_id)
       FROM cards ca
       JOIN matches m ON ca.match_id = m.match_id
       JOIN match_teams mt ON m.match_id = mt.match_id AND mt.team_id = pt.team_id
       JOIN card_types ct ON ca.card_type_id = ct.card_type_id
       WHERE ca.player_id = pt.player_id AND m.year = pt.year AND ct.name = 'Žuti'
      ) AS zuti_kartoni,
      (SELECT COUNT(DISTINCT ca.card_id)
       FROM cards ca
       JOIN matches m ON ca.match_id = m.match_id
       JOIN match_teams mt ON m.match_id = mt.match_id AND mt.team_id = pt.team_id
       JOIN card_types ct ON ca.card_type_id = ct.card_type_id
       WHERE ca.player_id = pt.player_id AND m.year = pt.year AND ct.name = 'Crveni'
      ) AS crveni_kartoni
    FROM player_teams pt
    JOIN teams t ON pt.team_id = t.team_id
    LEFT JOIN team_seasons ts ON t.team_id = ts.team_id AND ts.year = pt.year
    LEFT JOIN categories c ON COALESCE(ts.category_id, t.category_id) = c.category_id
    WHERE pt.player_id = $1
    ORDER BY pt.year DESC, team_name ASC
  `, [playerId]);

  const matchesRes = await pool.query(`
    SELECT DISTINCT
      m.match_id,
      m.match_date,
      m.year,
      r.round_name,
      COALESCE(ts.team_name, t_our.team_name) AS our_team_name,
      COALESCE(ts_opp.team_name, opp_t.team_name) AS opponent_name,
      mt_our.score AS our_score,
      opp_mt.score AS opponent_score,
      CASE WHEN mt_our.team_order = 0 THEN m.penalty_home ELSE m.penalty_away END AS our_penalty_score,
      CASE WHEN mt_our.team_order = 0 THEN m.penalty_away ELSE m.penalty_home END AS opponent_penalty_score,
      CASE
        WHEN m.penalty_home IS NOT NULL AND m.penalty_away IS NOT NULL THEN
          CASE
            WHEN (mt_our.team_order = 0 AND m.penalty_home > m.penalty_away)
              OR (mt_our.team_order = 1 AND m.penalty_away > m.penalty_home)
            THEN 'win'
            ELSE 'loss'
          END
        WHEN mt_our.winner_yn THEN 'win'
        WHEN mt_our.score IS NULL OR opp_mt.score IS NULL THEN 'unknown'
        WHEN mt_our.score = opp_mt.score THEN 'draw'
        ELSE 'loss'
      END AS result_status
    FROM match_players mp
    JOIN matches m ON mp.match_id = m.match_id
    JOIN match_teams mt_our ON m.match_id = mt_our.match_id
    JOIN teams t_our ON mt_our.team_id = t_our.team_id
    JOIN player_teams pt ON pt.player_id = mp.player_id
      AND pt.team_id = mt_our.team_id
      AND pt.year = m.year
    LEFT JOIN team_seasons ts ON t_our.team_id = ts.team_id AND ts.year = m.year
    LEFT JOIN match_teams opp_mt ON m.match_id = opp_mt.match_id AND opp_mt.team_id != mt_our.team_id
    LEFT JOIN teams opp_t ON opp_mt.team_id = opp_t.team_id
    LEFT JOIN team_seasons ts_opp ON opp_t.team_id = ts_opp.team_id AND ts_opp.year = m.year
    JOIN rounds r ON m.round_id = r.round_id
    WHERE mp.player_id = $1 AND m.status = 'odigrano'
    ORDER BY m.year DESC, m.match_date DESC
  `, [playerId]);

  const awardsRes = await pool.query(`
    SELECT sa.award_type, sa.year, sa.category_id, c.name AS category_name
    FROM season_awards sa
    JOIN categories c ON c.category_id = sa.category_id
    WHERE sa.player_id = $1
    ORDER BY sa.year DESC, sa.category_id
  `, [playerId]);

  const championshipsRes = await pool.query(`
    SELECT hof.year, hof.winner_name AS team_name, c.name AS category_name
    FROM hall_of_fame hof
    JOIN player_teams pt ON pt.player_id = $1
      AND pt.team_id = hof.team_id
      AND pt.year = hof.year
    JOIN categories c ON c.category_id = hof.category_id
    ORDER BY hof.year DESC
  `, [playerId]);

  return {
    player: playerRes.rows[0],
    career: careerRes.rows,
    matches: matchesRes.rows,
    awards: awardsRes.rows,
    championships: championshipsRes.rows
  };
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

exports.getPlayersBySeason = async (year, categoryId = null) => {
  const result = await pool.query(`
    SELECT DISTINCT p.player_id, p.first_name, p.last_name,
      COALESCE(ts.team_name, t.team_name) AS team_name,
      c.name AS category_name,
      c.category_id
    FROM players p
    JOIN player_teams pt ON p.player_id = pt.player_id
    JOIN teams t ON pt.team_id = t.team_id
    LEFT JOIN team_seasons ts ON t.team_id = ts.team_id AND ts.year = pt.year
    LEFT JOIN categories c ON COALESCE(ts.category_id, t.category_id) = c.category_id
    WHERE pt.year = $1
      AND (p.is_dummy_player = FALSE OR p.is_dummy_player IS NULL)
      AND p.first_name NOT ILIKE '%autogol%'
      AND ($2::integer IS NULL OR COALESCE(ts.category_id, t.category_id) = $2)
    ORDER BY p.last_name ASC, p.first_name ASC
  `, [year, categoryId]);
  return result.rows;
};

exports.searchPlayersGlobal = async (query) => {
  const result = await pool.query(`
    SELECT
      p.player_id, p.first_name, p.last_name,
      array_agg(DISTINCT pt.year ORDER BY pt.year DESC)
        FILTER (WHERE pt.year IS NOT NULL) AS years,
      (SELECT COALESCE(ts2.team_name, t2.team_name)
       FROM player_teams pt2
       JOIN teams t2 ON pt2.team_id = t2.team_id
       LEFT JOIN team_seasons ts2 ON t2.team_id = ts2.team_id AND ts2.year = pt2.year
       WHERE pt2.player_id = p.player_id
       ORDER BY pt2.year DESC
       LIMIT 1) AS last_team_name
    FROM players p
    JOIN player_teams pt ON p.player_id = pt.player_id
    WHERE (p.is_dummy_player = FALSE OR p.is_dummy_player IS NULL)
      AND p.first_name NOT ILIKE '%autogol%'
      AND (
        p.first_name ILIKE $1
        OR p.last_name ILIKE $1
        OR CONCAT(p.first_name, ' ', p.last_name) ILIKE $1
      )
    GROUP BY p.player_id, p.first_name, p.last_name
    ORDER BY p.last_name ASC, p.first_name ASC
    LIMIT 50
  `, [`%${query}%`]);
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
