const pool = require('../db');

exports.getAllMatches = async () => {
  const result = await pool.query(`
    SELECT m.match_id, m.match_date, m.match_time, m.status, r.round_name, m.year
    FROM matches m
    JOIN rounds r ON m.round_id = r.round_id
    ORDER BY m.match_date, m.match_time
  `);

  return result.rows;
};

exports.getMatchById = async (matchId) => {
  const result = await pool.query(`
    SELECT
      m.match_id,
      m.match_date,
      m.match_time,
      m.status,
      r.round_name,
      m.year,
      ARRAY_AGG(COALESCE(ts.team_name, t.team_name) ORDER BY mt.team_order) AS team_names
    FROM matches m
    JOIN rounds r ON m.round_id = r.round_id
    JOIN match_teams mt ON m.match_id = mt.match_id
    JOIN teams t ON mt.team_id = t.team_id
    LEFT JOIN team_seasons ts ON ts.team_id = t.team_id AND ts.year = m.year
    WHERE m.match_id = $1
    GROUP BY m.match_id, r.round_name
  `, [matchId]);

  return result.rows[0];
};

exports.getMatchesByTournament = async (year, categoryId = null) => {
  try {
    let query = `
      SELECT 
        m.match_id,
        m.match_date,
        m.match_time,
        m.status,
        m.year,
        r.round_name,
        ARRAY_AGG(COALESCE(ts.team_name, t.team_name)) AS teams
      FROM matches m
      JOIN rounds r ON m.round_id = r.round_id
      JOIN match_teams mt ON m.match_id = mt.match_id
      JOIN teams t ON mt.team_id = t.team_id
      LEFT JOIN team_seasons ts ON ts.team_id = t.team_id AND ts.year = m.year
    `;

    let params;

    if (categoryId) {
      query += `
        WHERE m.year = $1 AND t.category_id = $2
      `;
      params = [year, categoryId];
    } else {
      query += `
        WHERE m.year = $1
      `;
      params = [year];
    }

    query += `
      GROUP BY m.match_id, m.match_date, m.match_time, m.status, m.year, r.round_name
      ORDER BY m.match_date, m.match_time
    `;

    const result = await pool.query(query, params);

    console.log("✅ Pozvana funkcija getMatchesByTournament");
    console.log("📦 Rezultat SQL-a:", result.rows);

    return result.rows;
  } catch (err) {
    console.error("❌ Greška u getMatchesByTournament:", err);
    throw err;
  }
};
/*zakomentirano 11.7
exports.insertMatch = async (matchDate, matchTime, roundId, year, team1Id, team2Id, categoryId, duration) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    console.log('Inserting match with duration:', duration, 'type:', typeof duration);

    // Ensure duration is a valid number, default to 30 if not provided or invalid
    const validDuration = duration && !isNaN(Number(duration)) ? Number(duration) : 30;
    console.log('Valid duration after processing:', validDuration);

    const matchResult = await client.query(
      `INSERT INTO matches (match_date, match_time, round_id, status, year, category_id, duration)
       VALUES ($1, $2, $3, 'zakazana', $4, $5, $6)
       RETURNING match_id`,
      [matchDate || null, matchTime || null, roundId, year, categoryId, validDuration]
    );

    const matchId = matchResult.rows[0].match_id;

    await client.query(
      `INSERT INTO match_teams (match_id, team_id)
       VALUES ($1, $2), ($1, $3)`,
      [matchId, team1Id, team2Id]
    );

    await client.query('COMMIT');
    return { match_id: matchId };
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Insert match error:', err);
    throw err;
  } finally {
    client.release();
  }
};
*/
//nova stavljena 11.7
exports.insertMatch = async (matchDate, matchTime, roundId, year, team1Id, team2Id, categoryId, duration) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const validDuration = duration && !isNaN(Number(duration)) ? Number(duration) : 30;

    const matchResult = await client.query(
      `INSERT INTO matches (match_date, match_time, round_id, status, year, category_id, duration)
       VALUES ($1, $2, $3, 'zakazana', $4, $5, $6)
       RETURNING match_id`,
      [matchDate || '1970-01-01', matchTime || '00:00:00', roundId, year, categoryId, validDuration]
    );

    const matchId = matchResult.rows[0].match_id;

    // NOVA LINIJA: Dodaj team_order (0 = domaći, 1 = gostujući)
    await client.query(
      `INSERT INTO match_teams (match_id, team_id, team_order)
       VALUES ($1, $2, 0), ($1, $3, 1)`,
      [matchId, team1Id, team2Id]
    );

    await client.query('COMMIT');
    return { match_id: matchId };
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Insert match error:', err);
    throw err;
  } finally {
    client.release();
  }
};





exports.getAllMatchesWithTeams = async (year = null) => {
  const params = [];
  let yearFilter = '';
  if (year) {
    params.push(year);
    yearFilter = `WHERE m.year = $1`;
  }
  const result = await pool.query(`
    SELECT
      m.match_id,
      m.match_date,
      m.match_time,
      m.status,
      m.year,
      m.round_id,
      m.duration,
      m.category_id,
      m.referee,
      m.referee_2,
      r.round_name,
      ARRAY_AGG(COALESCE(ts.team_name, t.team_name) ORDER BY mt.team_order) AS teams,
      ARRAY_AGG(mt.team_id ORDER BY mt.team_order) AS team_ids,
      ARRAY_AGG(ts.team_leader_name ORDER BY mt.team_order) AS leader_names,
      ARRAY_AGG(mt.leader_included ORDER BY mt.team_order) AS leader_included
    FROM matches m
    JOIN rounds r ON m.round_id = r.round_id
    JOIN match_teams mt ON m.match_id = mt.match_id
    JOIN teams t ON mt.team_id = t.team_id
    LEFT JOIN team_seasons ts ON ts.team_id = mt.team_id AND ts.year = m.year
    ${yearFilter}
    GROUP BY m.match_id, m.match_date, m.match_time, m.status, m.year, m.round_id, m.duration, m.category_id, m.referee, m.referee_2, r.round_name
    ORDER BY m.match_date DESC, m.match_time DESC
  `, params);

  return result.rows;
};

exports.finalizeMatch = async (matchId) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Dohvati sve regularne golove i broji po team_id — filtrirano po godini
    //    utakmice, da se izbjegne duplo brojanje za igrače koji su za istu ekipu
    //    nastupali u više sezona (svaka sezona je zaseban redak u player_teams)
    const goalsRes = await client.query(
      `
      SELECT p_t.team_id, COUNT(*) AS goal_count
      FROM goals g
      JOIN players p ON g.player_id = p.player_id
      JOIN matches m ON m.match_id = g.match_id
      JOIN player_teams p_t ON p.player_id = p_t.player_id AND p_t.year = m.year
      JOIN match_teams mt ON mt.match_id = g.match_id AND mt.team_id = p_t.team_id
      WHERE g.match_id = $1 AND (g.is_own_goal = FALSE OR g.is_own_goal IS NULL)
      GROUP BY p_t.team_id
      `,
      [matchId]
    );

    // 2. Dohvati timove koji igraju tu utakmicu
    const matchTeamsRes = await client.query(
      `SELECT team_id FROM match_teams WHERE match_id = $1`,
      [matchId]
    );

    const matchTeams = matchTeamsRes.rows.map(row => row.team_id);

    // 3. Postavi početne rezultate na 0
    const scores = {};
    matchTeams.forEach(teamId => {
      scores[teamId] = 0;
    });

    goalsRes.rows.forEach(row => {
      scores[row.team_id] = parseInt(row.goal_count);
    });

    // 3b. Autogolovi idu u korist protivničke ekipe
    const ownGoalsRes = await client.query(
      `SELECT team_id, COUNT(*) AS own_goal_count
       FROM goals
       WHERE match_id = $1 AND is_own_goal = TRUE
       GROUP BY team_id`,
      [matchId]
    );
    ownGoalsRes.rows.forEach(row => {
      const opposingTeamId = matchTeams.find(id => id !== row.team_id);
      if (opposingTeamId !== undefined) {
        scores[opposingTeamId] = (scores[opposingTeamId] ?? 0) + parseInt(row.own_goal_count, 10);
      }
    });

    // 4. Odredi pobjednika
    let winnerTeamId = null;
    const [team1, team2] = matchTeams;
    if (scores[team1] > scores[team2]) {
      winnerTeamId = team1;
    } else if (scores[team2] > scores[team1]) {
      winnerTeamId = team2;
    } // ako su isti, ostaje neriješeno

    // 5. Ažuriraj score i winner_yn za oba tima
    for (const teamId of matchTeams) {
      await client.query(
        `
        UPDATE match_teams
        SET score = $1, winner_yn = $2
        WHERE match_id = $3 AND team_id = $4
        `,
        [scores[teamId], teamId == winnerTeamId, matchId, teamId]
      );
    }

    // 6. Postavi status utakmice na "odigrano"
    await client.query(
      `UPDATE matches SET status = 'odigrano' WHERE match_id = $1`,
      [matchId]
    );

    await client.query('COMMIT');
    return { match_id: matchId, scores, winner_team_id: winnerTeamId };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
/*
exports.getMatchesByDateAndStatus = async (date, status) => {
  const client = await pool.connect();
  
  try {
    let query = `
      SELECT 
        m.match_id,
        m.match_date,
        m.match_time,
        m.status,
        m.category_id,
        r.round_name,
        c.name AS category_name,
        ARRAY_AGG(t.team_name ORDER BY mt.team_order) as teams,
        ARRAY_AGG(
          COALESCE(goal_counts.goal_count, 0) ORDER BY mt.team_order
        ) as scores
      FROM matches m
      LEFT JOIN rounds r ON m.round_id = r.round_id
      LEFT JOIN categories c ON m.category_id = c.category_id
      LEFT JOIN match_teams mt ON m.match_id = mt.match_id
      LEFT JOIN teams t ON mt.team_id = t.team_id
      LEFT JOIN (
        SELECT 
          g.match_id,
          pt.team_id,
          COUNT(*) as goal_count
        FROM goals g
        JOIN players p ON g.player_id = p.player_id
        JOIN player_teams pt ON p.player_id = pt.player_id
        GROUP BY g.match_id, pt.team_id
      ) goal_counts ON m.match_id = goal_counts.match_id AND mt.team_id = goal_counts.team_id
    `;

    const params = [];
    const conditions = [];
    
    if (date) {
      conditions.push(`DATE(m.match_date) = $${params.length + 1}`);
      params.push(date);
    }
    
    if (status) {
      conditions.push(`m.status = $${params.length + 1}`);
      params.push(status);
    }
    
    if (conditions.length > 0) {
      query += ` WHERE ${conditions.join(' AND ')}`;
    }
    
    query += `
      GROUP BY 
        m.match_id, 
        m.match_date, 
        m.match_time, 
        m.status, 
        m.category_id,
        r.round_name, 
        c.category_id,
        c.name
      ORDER BY m.match_date, m.match_time
    `;

    const result = await client.query(query, params);
    return result.rows;
  } catch (err) {
    console.error('Error in getMatchesByDateAndStatus:', err);
    throw err;
  } finally {
    client.release();
  }
};*/

exports.getMatchesByDateAndStatus = async (date, status) => {
  const client = await pool.connect();
  
  try {
    let query = `
      SELECT
        m.match_id,
        m.match_date,
        m.match_time,
        m.status,
        m.category_id,
        m.penalty_home,
        m.penalty_away,
        r.round_name,
        c.name AS category_name,
        ARRAY_AGG(COALESCE(ts.team_name, t.team_name) ORDER BY mt.team_order) as teams,
        ARRAY_AGG(mt.team_id ORDER BY mt.team_order) as team_ids,
        ARRAY_AGG(COALESCE(mt.score, 0) ORDER BY mt.team_order) as scores,
        (
          SELECT JSON_AGG(
            JSON_BUILD_OBJECT(
              'player_name', CASE WHEN g.is_own_goal THEN 'Autogol' ELSE p.first_name || ' ' || p.last_name END,
              'minute', g.goal_minute,
              'team_id', CASE
                WHEN g.is_own_goal THEN g.team_id
                ELSE (
                  SELECT pt2.team_id FROM player_teams pt2
                  WHERE pt2.player_id = g.player_id
                    AND pt2.year = m.year
                    AND pt2.team_id IN (SELECT mt2.team_id FROM match_teams mt2 WHERE mt2.match_id = g.match_id)
                  LIMIT 1
                )
              END,
              'is_own_goal', g.is_own_goal
            ) ORDER BY g.goal_minute
          )
          FROM goals g
          LEFT JOIN players p ON g.player_id = p.player_id
          WHERE g.match_id = m.match_id
        ) as scorers
      FROM matches m
      LEFT JOIN rounds r ON m.round_id = r.round_id
      LEFT JOIN categories c ON m.category_id = c.category_id
      LEFT JOIN match_teams mt ON m.match_id = mt.match_id
      LEFT JOIN teams t ON mt.team_id = t.team_id
      LEFT JOIN team_seasons ts ON ts.team_id = t.team_id AND ts.year = m.year
    `;

    const params = [];
    const conditions = [];

    if (date) {
      conditions.push(`DATE(m.match_date) = $${params.length + 1}`);
      params.push(date);
    }

    if (status) {
      conditions.push(`m.status = $${params.length + 1}`);
      params.push(status);
    }

    if (conditions.length > 0) {
      query += ` WHERE ${conditions.join(' AND ')}`;
    }

    query += `
      GROUP BY
        m.match_id,
        m.match_date,
        m.match_time,
        m.status,
        m.category_id,
        m.penalty_home,
        m.penalty_away,
        r.round_name,
        c.category_id,
        c.name
      ORDER BY m.match_date, m.match_time
    `;

    const result = await client.query(query, params);
    return result.rows;
  } catch (err) {
    console.error('Error in getMatchesByDateAndStatus:', err);
    throw err;
  } finally {
    client.release();
  }
};
/*
exports.getMatchFullDetails = async (matchId) => {
  console.log('Fetching match details for ID:', matchId);
  
  // Get basic match info with category
  const matchResult = await pool.query(`
    SELECT 
      m.match_id,
      m.match_date,
      m.match_time,
      m.status,
      m.duration,
      m.penalty_home,
      m.penalty_away,
      m.current_minute,
      m.referee,
      m.referee_2,
      c.category_id,
      c.name AS category_name,
      r.round_name,
      m.year,
      t1.team_name as home_team_name,
      t1.team_id as home_team_id,
      t2.team_name as away_team_name,
      t2.team_id as away_team_id
    FROM matches m
    JOIN categories c ON m.category_id = c.category_id
    JOIN rounds r ON m.round_id = r.round_id
    JOIN match_teams mt1 ON m.match_id = mt1.match_id
    JOIN match_teams mt2 ON m.match_id = mt2.match_id AND mt2.team_id != mt1.team_id
    JOIN teams t1 ON mt1.team_id = t1.team_id
    JOIN teams t2 ON mt2.team_id = t2.team_id
    WHERE m.match_id = $1
    LIMIT 1
  `, [matchId]);

  if (matchResult.rows.length === 0) {
    console.log('No match found for ID:', matchId);
    return null;
  }
  
  const match = matchResult.rows[0];
  console.log('Match data retrieved:', match);
  console.log('Duration from database:', match.duration, 'type:', typeof match.duration);

  // Get goals with player details and minutes
  const goalsResult = await pool.query(`
    SELECT 
      g.goal_id,
      g.goal_minute AS minute,
      p.first_name || ' ' || p.last_name as player_name,
      t.team_name
    FROM goals g
    JOIN players p ON g.player_id = p.player_id
    JOIN player_teams pt ON p.player_id = pt.player_id
    JOIN teams t ON pt.team_id = t.team_id
    WHERE g.match_id = $1
    ORDER BY g.goal_minute
  `, [matchId]);

  // Get cards with player details and minutes  
  const cardsResult = await pool.query(`
    SELECT 
      c.card_id,
      ct.name AS card_type,
      c.minute,
      p.first_name || ' ' || p.last_name as player_name,
      t.team_name
    FROM cards c
    JOIN card_types ct ON c.card_type_id = ct.card_type_id
    JOIN players p ON c.player_id = p.player_id
    JOIN player_teams pt ON p.player_id = pt.player_id
    JOIN teams t ON pt.team_id = t.team_id
    WHERE c.match_id = $1
    ORDER BY c.minute
  `, [matchId]);

  // Get players who played
  const playersResult = await pool.query(`
    SELECT 
      p.player_id,
      p.first_name,
      p.last_name,
      pt.team_id
    FROM match_players mp
    JOIN players p ON mp.player_id = p.player_id
    JOIN player_teams pt ON p.player_id = pt.player_id
    WHERE mp.match_id = $1
    ORDER BY pt.team_id, p.first_name
  `, [matchId]);

  // Calculate scores
  const homeScore = goalsResult.rows.filter(g => g.team_name === match.home_team_name).length;
  const awayScore = goalsResult.rows.filter(g => g.team_name === match.away_team_name).length;

  const result = {
    match_id: match.match_id,
    match_date: match.match_date,
    match_time: match.match_time,
    status: match.status,
    duration: match.duration, // Explicitly include duration
    current_minute: match.current_minute,
    penalty_home: match.penalty_home,
    penalty_away: match.penalty_away,
    category_id: match.category_id,
    category_name: match.category_name,
    round_name: match.round_name,
    year: match.year,
    home_team_name: match.home_team_name,
    home_team_id: match.home_team_id,
    away_team_name: match.away_team_name,
    away_team_id: match.away_team_id,
    home_score: homeScore,
    away_score: awayScore,
    goals: goalsResult.rows,
    cards: cardsResult.rows,
    players: playersResult.rows
  };

  console.log('Final result being returned:', result);
  console.log('Duration in final result:', result.duration);
  
  return result;
};

*/

exports.getPlayedMatchesForTeam = async (teamId, year = null) => {
  const params = [teamId];
  let yearFilter = '';
  if (year) {
    params.push(year);
    yearFilter = `AND m.year = $2`;
  }
  const result = await pool.query(`
    SELECT
      m.match_id,
      m.match_date,
      m.match_time,
      r.round_name,
      mt.score AS team_score,
      CASE WHEN mt.team_order = 0 THEN m.penalty_home ELSE m.penalty_away END AS team_penalty_score,
      CASE WHEN mt.team_order = 0 THEN m.penalty_away ELSE m.penalty_home END AS opponent_penalty_score,
      CASE
        WHEN m.penalty_home IS NOT NULL AND m.penalty_away IS NOT NULL THEN
          CASE
            WHEN (mt.team_order = 0 AND m.penalty_home > m.penalty_away)
              OR (mt.team_order = 1 AND m.penalty_away > m.penalty_home)
            THEN 'win'
            ELSE 'loss'
          END
        WHEN mt.winner_yn THEN 'win'
        WHEN mt.score IS NULL OR opp_mt.score IS NULL THEN 'unknown'
        WHEN mt.score > opp_mt.score THEN 'win'
        WHEN mt.score = opp_mt.score THEN 'draw'
        ELSE 'loss'
      END AS result_status,
      COALESCE(ts_opp.team_name, opp_t.team_name) AS opponent_name,
      opp_mt.score AS opponent_score
    FROM matches m
    JOIN match_teams mt ON m.match_id = mt.match_id AND mt.team_id = $1
    JOIN rounds r ON m.round_id = r.round_id
    LEFT JOIN match_teams opp_mt ON m.match_id = opp_mt.match_id AND opp_mt.team_id != $1
    LEFT JOIN teams opp_t ON opp_mt.team_id = opp_t.team_id
    LEFT JOIN team_seasons ts_opp ON ts_opp.team_id = opp_t.team_id AND ts_opp.year = m.year
    WHERE m.status = 'odigrano' ${yearFilter}
    ORDER BY m.match_date DESC, m.match_time DESC
  `, params);
  return result.rows;
};

// Dohvati iduću utakmicu za dati tim, ili null ako nema
exports.getNextMatchForTeam = async (teamId, year = null) => {
  const params = [teamId];
  let yearFilter = '';
  if (year) {
    params.push(year);
    yearFilter = `AND m.year = $2`;
  }
  const result = await pool.query(`
    SELECT
      m.match_id,
      m.match_date,
      m.match_time,
      r.round_name,
      ARRAY_AGG(COALESCE(ts.team_name, t.team_name) ORDER BY t.team_id) AS teams
    FROM matches m
    JOIN match_teams mt_me ON m.match_id = mt_me.match_id AND mt_me.team_id = $1
    JOIN match_teams mt_all ON m.match_id = mt_all.match_id
    JOIN teams t ON mt_all.team_id = t.team_id
    LEFT JOIN team_seasons ts ON ts.team_id = t.team_id AND ts.year = m.year
    JOIN rounds r ON m.round_id = r.round_id
    WHERE m.status IN ('zakazana', 'uživo') ${yearFilter}
    GROUP BY m.match_id, m.match_date, m.match_time, r.round_name
    ORDER BY m.match_date, m.match_time
    LIMIT 1
  `, params);

  return result.rows[0] || null;
};

exports.updateMatchScores = async (matchId) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const matchTeamsRes = await client.query(
      'SELECT team_id FROM match_teams WHERE match_id = $1 ORDER BY team_id',
      [matchId]
    );
    const matchTeams = matchTeamsRes.rows.map(row => row.team_id);
    const scores = {};
    matchTeams.forEach(teamId => scores[teamId] = 0);

    // Regular goals: filter player_teams by year and by teams in this match
    const regularGoalsRes = await client.query(`
      SELECT pt.team_id, COUNT(*) AS goal_count
      FROM goals g
      JOIN players p ON g.player_id = p.player_id
      JOIN matches m ON m.match_id = g.match_id
      JOIN player_teams pt ON pt.player_id = p.player_id AND pt.year = m.year
      JOIN match_teams mt ON mt.match_id = g.match_id AND mt.team_id = pt.team_id
      WHERE g.match_id = $1 AND (g.is_own_goal = FALSE OR g.is_own_goal IS NULL)
      GROUP BY pt.team_id
    `, [matchId]);

    regularGoalsRes.rows.forEach(row => {
      if (scores[row.team_id] !== undefined) {
        scores[row.team_id] = parseInt(row.goal_count, 10);
      }
    });

    // Own goals: give point to the opposing team
    const ownGoalsRes = await client.query(`
      SELECT team_id, COUNT(*) AS own_goal_count
      FROM goals
      WHERE match_id = $1 AND is_own_goal = TRUE
      GROUP BY team_id
    `, [matchId]);

    ownGoalsRes.rows.forEach(row => {
      const opposingTeamId = matchTeams.find(id => id !== row.team_id);
      if (opposingTeamId !== undefined) {
        scores[opposingTeamId] += parseInt(row.own_goal_count, 10);
      }
    });

    for (const teamId of matchTeams) {
      await client.query(
        'UPDATE match_teams SET score = $1 WHERE match_id = $2 AND team_id = $3',
        [scores[teamId] ?? 0, matchId, teamId]
      );
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};/*7.7.
exports.updateMatchScores = async (matchId) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Prebroji regularne golove po timu
    const regularGoalsRes = await client.query(`
      SELECT pt.team_id, COUNT(*) AS goal_count
      FROM goals g
      JOIN players p ON g.player_id = p.player_id
      JOIN player_teams pt ON p.player_id = pt.player_id
      WHERE g.match_id = $1 AND (g.is_own_goal = FALSE OR g.is_own_goal IS NULL)
      GROUP BY pt.team_id
    `, [matchId]);

    // Prebroji autogolove - tim koji je zabio autogol "daje" gol protivniku
    const ownGoalsRes = await client.query(`
      SELECT 
        CASE 
          WHEN mt1.team_id = g.team_id THEN mt2.team_id
          ELSE mt1.team_id
        END as beneficiary_team_id,
        COUNT(*) AS goal_count
      FROM goals g
      JOIN match_teams mt1 ON g.match_id = mt1.match_id
      JOIN match_teams mt2 ON g.match_id = mt2.match_id AND mt2.team_id != mt1.team_id
      WHERE g.match_id = $1 AND g.is_own_goal = TRUE
      GROUP BY beneficiary_team_id
    `, [matchId]);

    // Dohvati timove iz utakmice
    const matchTeamsRes = await client.query(
      'SELECT team_id FROM match_teams WHERE match_id = $1',
      [matchId]
    );

    const matchTeams = matchTeamsRes.rows.map(row => row.team_id);
    const scores = {};
    matchTeams.forEach(teamId => scores[teamId] = 0);

    // Dodaj regularne golove
    regularGoalsRes.rows.forEach(row => {
      scores[row.team_id] = parseInt(row.goal_count, 10);
    });

    // Dodaj autogolove
    ownGoalsRes.rows.forEach(row => {
      scores[row.beneficiary_team_id] += parseInt(row.goal_count, 10);
    });

    // Updateaj score za svaki tim
    for (const teamId of matchTeams) {
      await client.query(`
        UPDATE match_teams
        SET score = $1
        WHERE match_id = $2 AND team_id = $3
      `, [scores[teamId], matchId, teamId]);
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};*//*7-7
exports.updateMatchScores = async (matchId) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Dohvati timove iz utakmice
    const matchTeamsRes = await client.query(
      'SELECT team_id FROM match_teams WHERE match_id = $1 ORDER BY team_id',
      [matchId]
    );

    const matchTeams = matchTeamsRes.rows.map(row => row.team_id);
    console.log('Teams in match:', matchTeams);

    // Inicijaliziraj score na 0 za sve timove
    const scores = {};
    matchTeams.forEach(teamId => scores[teamId] = 0);

    // Prebroji regularne golove po timu
    const regularGoalsRes = await client.query(`
      SELECT pt.team_id, COUNT(*) AS goal_count
      FROM goals g
      JOIN players p ON g.player_id = p.player_id
      JOIN player_teams pt ON p.player_id = pt.player_id
      WHERE g.match_id = $1 AND (g.is_own_goal = FALSE OR g.is_own_goal IS NULL)
      GROUP BY pt.team_id
    `, [matchId]);

    console.log('Regular goals:', regularGoalsRes.rows);

    // Dodaj regularne golove
    regularGoalsRes.rows.forEach(row => {
      scores[row.team_id] = parseInt(row.goal_count, 10);
    });

    // Prebroji autogolove i dodijeli ih protivničkoj ekipi
    const ownGoalsRes = await client.query(`
      SELECT team_id, COUNT(*) AS own_goal_count
      FROM goals
      WHERE match_id = $1 AND is_own_goal = TRUE
      GROUP BY team_id
    `, [matchId]);

    console.log('Own goals:', ownGoalsRes.rows);

    // Za svaki autogol, dodijeli ga protivničkoj ekipi
    ownGoalsRes.rows.forEach(row => {
      const ownGoalTeamId = row.team_id;
      // Pronađi protivnički tim
      const opposingTeamId = matchTeams.find(teamId => teamId !== ownGoalTeamId);
      if (opposingTeamId) {
        scores[opposingTeamId] += parseInt(row.own_goal_count, 10);
        console.log(`Own goal by team ${ownGoalTeamId} gives ${row.own_goal_count} points to team ${opposingTeamId}`);
      }
    });

    console.log('Final scores:', scores);

    // Updateaj score za svaki tim u match_teams
    for (const teamId of matchTeams) {
      await client.query(`
        UPDATE match_teams
        SET score = $1
        WHERE match_id = $2 AND team_id = $3
      `, [scores[teamId], matchId, teamId]);
    }

    await client.query('COMMIT');
    console.log('Match scores updated successfully');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error updating match scores:', err);
    throw err;
  } finally {
    client.release();
  }
};
*/

exports.updateMatch = async (matchId, { match_date, match_time, round_id, duration, category_id, referee, referee_2, leaders }) => {
  const result = await pool.query(
    `UPDATE matches
     SET match_date    = COALESCE($2, match_date),
         match_time    = COALESCE($3, match_time),
         round_id      = COALESCE($4, round_id),
         duration      = COALESCE($5, duration),
         category_id   = COALESCE($6, category_id),
         referee       = COALESCE($7, referee),
         referee_2     = COALESCE($8, referee_2)
     WHERE match_id = $1
     RETURNING *`,
    [matchId, match_date || null, match_time || null, round_id || null, duration || null, category_id || null, referee || null, referee_2 || null]
  );

  // leaders = [{ team_id, included }] — whether that team's voditelj was present for this match
  if (Array.isArray(leaders)) {
    for (const { team_id, included } of leaders) {
      if (team_id == null || included == null) continue;
      await pool.query(
        `UPDATE match_teams SET leader_included = $1 WHERE match_id = $2 AND team_id = $3`,
        [included, matchId, team_id]
      );
    }
  }

  return result.rows[0];
};

exports.updateMatchStatus = async (matchId, status) => {
  const result = await pool.query(
    `UPDATE matches SET status = $2 WHERE match_id = $1 RETURNING *`,
    [matchId, status]
  );
  return result.rows[0];
};

exports.updateMatchCurrentMinute = async (matchId, currentMinute) => {
  const result = await pool.query(
    `UPDATE matches SET current_minute = $2 WHERE match_id = $1 RETURNING *`,
    [matchId, currentMinute]
  );
  return result.rows[0];
};

exports.deleteMatch = async (matchId) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Ukloni referencu na utakmicu iz bracket_slots (postavi na NULL)
    await client.query(
      `UPDATE bracket_slots SET match_id = NULL, status = 'pending' WHERE match_id = $1`,
      [matchId]
    );

    // Delete related data first (due to foreign key constraints)
    await client.query('DELETE FROM goals WHERE match_id = $1', [matchId]);
    await client.query('DELETE FROM cards WHERE match_id = $1', [matchId]);
    await client.query('DELETE FROM match_players WHERE match_id = $1', [matchId]);
    await client.query('DELETE FROM match_teams WHERE match_id = $1', [matchId]);
    
    // Finally delete the match
    const result = await client.query(
      'DELETE FROM matches WHERE match_id = $1 RETURNING *',
      [matchId]
    );

    await client.query('COMMIT');
    return result.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
/*
exports.getMatchesByCategoryGroupedByRounds = async (categoryId) => {
  try {
    const query = `
      SELECT 
        m.match_id,
        m.match_date,
        m.match_time,
        m.status,
        m.year,
        m.current_minute,
        r.round_name,
        c.name as category_name,
        c.category_id,
        STRING_AGG(t.team_name, ',' ORDER BY mt.team_order) AS teams,
        STRING_AGG(COALESCE(mt.score, 0)::text, ',' ORDER BY mt.team_order) AS scores
      FROM matches m
      JOIN rounds r ON m.round_id = r.round_id
      JOIN match_teams mt ON m.match_id = mt.match_id
      JOIN teams t ON mt.team_id = t.team_id
      JOIN categories c ON t.category_id = c.category_id
      WHERE c.category_id = $1 AND m.year = 2025
      GROUP BY m.match_id, m.match_date, m.match_time, m.status, m.year, m.current_minute, r.round_name, c.name, c.category_id
      ORDER BY r.round_name, m.match_date, m.match_time
    `;

    const result = await pool.query(query, [categoryId]);

    // Process the results to format teams and scores as arrays
    const matches = result.rows.map(match => ({
      ...match,
      teams: match.teams ? match.teams.split(',') : [],
      scores: match.scores ? match.scores.split(',') : ['0', '0']
    }));

    console.log("✅ Pozvana funkcija getMatchesByCategoryGroupedByRounds");
    console.log("📦 Rezultat SQL-a:", matches);

    return matches;
  } catch (err) {
    console.error("❌ Greška u getMatchesByCategoryGroupedByRounds:", err);
    throw err;
  }
};
*/
exports.getMatchesByCategoryGroupedByRounds = async (categoryId, year = null) => {
  try {
    const params = [categoryId];
    let yearFilter = '';
    if (year) {
      params.push(year);
      yearFilter = `AND m.year = $${params.length}`;
    }
    const query = `
      SELECT
        m.match_id,
        m.match_date,
        m.match_time,
        m.status,
        m.year,
        m.current_minute,
        m.penalty_home,
        m.penalty_away,
        r.round_name,
        c.name as category_name,
        c.category_id,
        STRING_AGG(COALESCE(ts.team_name, t.team_name), ',' ORDER BY mt.team_order) AS teams,
        STRING_AGG(COALESCE(mt.score, 0)::text, ',' ORDER BY mt.team_order) AS scores
      FROM matches m
      JOIN rounds r ON m.round_id = r.round_id
      JOIN match_teams mt ON m.match_id = mt.match_id
      JOIN teams t ON mt.team_id = t.team_id
      LEFT JOIN team_seasons ts ON ts.team_id = t.team_id AND ts.year = m.year
      JOIN categories c ON t.category_id = c.category_id
      WHERE c.category_id = $1 ${yearFilter}
      GROUP BY m.match_id, m.match_date, m.match_time, m.status, m.year, m.current_minute, m.penalty_home, m.penalty_away, r.round_name, c.name, c.category_id
      ORDER BY r.round_name, m.match_date, m.match_time
    `;

    const result = await pool.query(query, params);

    const matches = result.rows.map(match => ({
      ...match,
      teams: match.teams ? match.teams.split(',') : [],
      scores: match.scores ? match.scores.split(',') : ['0', '0']
    }));

    return matches;
  } catch (err) {
    console.error("❌ Greška u getMatchesByCategoryGroupedByRounds:", err);
    throw err;
  }
};


exports.updatePenaltyScores = async (matchId, penaltyHome, penaltyAway) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const matchRes = await client.query(
      `UPDATE matches SET penalty_home=$2, penalty_away=$3 WHERE match_id=$1 RETURNING *`,
      [matchId, penaltyHome, penaltyAway]
    );
    const match = matchRes.rows[0];
    if (!match) { await client.query('ROLLBACK'); return null; }

    // Determine winner from penalties and update winner_yn
    const teamsRes = await client.query(
      `SELECT team_id, team_order FROM match_teams WHERE match_id=$1 ORDER BY team_order`,
      [matchId]
    );
    if (teamsRes.rows.length >= 2) {
      const homeTeam = teamsRes.rows.find(t => t.team_order === 0);
      const awayTeam = teamsRes.rows.find(t => t.team_order === 1);
      const winnerTeamId = penaltyHome > penaltyAway ? homeTeam?.team_id : awayTeam?.team_id;
      for (const t of teamsRes.rows) {
        await client.query(
          `UPDATE match_teams SET winner_yn=$1 WHERE match_id=$2 AND team_id=$3`,
          [t.team_id === winnerTeamId, matchId, t.team_id]
        );
      }
    }

    await client.query('COMMIT');
    return match;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

exports.clearPenaltyScores = async (matchId) => {
  const result = await pool.query(
    `UPDATE matches SET penalty_home = NULL, penalty_away = NULL WHERE match_id = $1 RETURNING *`,
    [matchId]
  );
  return result.rows[0];
};

exports.walkovertMatch = async (matchId, loserTeamId) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const teamsRes = await client.query(
      `SELECT team_id FROM match_teams WHERE match_id = $1`,
      [matchId]
    );
    const teamIds = teamsRes.rows.map(r => r.team_id);
    if (teamIds.length !== 2) throw new Error('Utakmica nema točno 2 ekipe.');

    const winnerTeamId = teamIds.find(id => id !== parseInt(loserTeamId));
    if (!winnerTeamId) throw new Error('Ekipa koja predaje nije pronađena u ovoj utakmici.');

    for (const teamId of teamIds) {
      const isWinner = teamId === winnerTeamId;
      await client.query(
        `UPDATE match_teams SET score = $1, winner_yn = $2 WHERE match_id = $3 AND team_id = $4`,
        [isWinner ? 3 : 0, isWinner, matchId, teamId]
      );
    }

    await client.query(
      `UPDATE matches SET status = 'odigrano' WHERE match_id = $1`,
      [matchId]
    );

    await client.query('COMMIT');
    return { match_id: matchId, winner_team_id: winnerTeamId, loser_team_id: parseInt(loserTeamId) };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
/* zakomenitrano 11.7
exports.getMatchFullDetails = async (matchId) => {
  console.log('Fetching match details for ID:', matchId);
  
  // Get basic match info with category
  const matchResult = await pool.query(`
    SELECT 
      m.match_id,
      m.match_date,
      m.match_time,
      m.status,
      m.duration,
      m.penalty_home,
      m.penalty_away,
      m.current_minute,
      m.referee,
      m.referee_2,
      c.category_id,
      c.name AS category_name,
      r.round_name,
      m.year,
      t1.team_name as home_team_name,
      t1.team_id as home_team_id,
      t2.team_name as away_team_name,
      t2.team_id as away_team_id
    FROM matches m
    JOIN categories c ON m.category_id = c.category_id
    JOIN rounds r ON m.round_id = r.round_id
JOIN match_teams mt1 ON m.match_id = mt1.match_id
JOIN match_teams mt2 ON m.match_id = mt2.match_id AND mt2.team_id != mt1.team_id
    JOIN teams t1 ON mt1.team_id = t1.team_id
    JOIN teams t2 ON mt2.team_id = t2.team_id
    WHERE m.match_id = $1
    LIMIT 1
  `, [matchId]);

  if (matchResult.rows.length === 0) {
    console.log('No match found for ID:', matchId);
    return null;
  }
  
  const match = matchResult.rows[0];
  console.log('Match data retrieved:', match);

  // UPDATED: Get goals with proper handling of own goals
  const goalsResult = await pool.query(`
    SELECT 
      g.goal_id,
      g.goal_minute AS minute,
      g.is_own_goal,
      CASE 
        WHEN g.is_own_goal = true THEN 'Autogol'
        ELSE p.first_name || ' ' || p.last_name
      END as player_name,
      CASE 
        WHEN g.is_own_goal = true THEN 
          (SELECT team_name FROM teams WHERE team_id = g.team_id)
        ELSE 
          (SELECT team_name FROM teams t 
           JOIN player_teams pt ON t.team_id = pt.team_id 
           WHERE pt.player_id = g.player_id)
      END as team_name
    FROM goals g
    LEFT JOIN players p ON g.player_id = p.player_id
    WHERE g.match_id = $1
    ORDER BY g.goal_minute
  `, [matchId]);

  // Get cards with player details and minutes  
  const cardsResult = await pool.query(`
    SELECT 
      c.card_id,
      ct.name AS card_type,
      c.minute,
      p.first_name || ' ' || p.last_name as player_name,
      t.team_name
    FROM cards c
    JOIN card_types ct ON c.card_type_id = ct.card_type_id
    JOIN players p ON c.player_id = p.player_id
    JOIN player_teams pt ON p.player_id = pt.player_id
    JOIN teams t ON pt.team_id = t.team_id
    WHERE c.match_id = $1
    ORDER BY c.minute
  `, [matchId]);

  // Get players who played
  const playersResult = await pool.query(`
    SELECT 
      p.player_id,
      p.first_name,
      p.last_name,
      pt.team_id
    FROM match_players mp
    JOIN players p ON mp.player_id = p.player_id
    JOIN player_teams pt ON p.player_id = pt.player_id
    WHERE mp.match_id = $1
    ORDER BY pt.team_id, p.first_name
  `, [matchId]);

  // UPDATED: Calculate scores including own goals
  const homeScore = goalsResult.rows.filter(g => {
    if (g.is_own_goal) {
      // For own goals, the scoring team is the opposite of the team that made the own goal
      return g.team_name !== match.home_team_name;
    } else {
      // For regular goals, count goals by home team players
      return g.team_name === match.home_team_name;
    }
  }).length;

  const awayScore = goalsResult.rows.filter(g => {
    if (g.is_own_goal) {
      // For own goals, the scoring team is the opposite of the team that made the own goal
      return g.team_name !== match.away_team_name;
    } else {
      // For regular goals, count goals by away team players
      return g.team_name === match.away_team_name;
    }
  }).length;

  const result = {
    match_id: match.match_id,
    match_date: match.match_date,
    match_time: match.match_time,
    status: match.status,
    duration: match.duration,
    current_minute: match.current_minute,
    penalty_home: match.penalty_home,
    penalty_away: match.penalty_away,
    category_id: match.category_id,
    category_name: match.category_name,
    round_name: match.round_name,
    year: match.year,
    home_team_name: match.home_team_name,
    home_team_id: match.home_team_id,
    away_team_name: match.away_team_name,
    away_team_id: match.away_team_id,
    home_score: homeScore,
    away_score: awayScore,
    goals: goalsResult.rows,
    cards: cardsResult.rows,
    players: playersResult.rows
  };

  console.log('Final result being returned:', result);
  
  return result;
};
*/
//stavljena 11.7 (fixed: autogol support + year filter to prevent duplicate goals)
exports.getMatchFullDetails = async (matchId) => {
  console.log('Fetching match details for ID:', matchId);

  // Get basic match info with category using team_order
  const matchResult = await pool.query(`
    SELECT
      m.match_id,
      m.match_date,
      m.match_time,
      m.status,
      m.duration,
      m.penalty_home,
      m.penalty_away,
      m.current_minute,
      m.referee,
      m.referee_2,
      c.category_id,
      c.name AS category_name,
      r.round_name,
      m.year,
      COALESCE(ts1.team_name, t1.team_name) as home_team_name,
      t1.team_id as home_team_id,
      ts1.team_leader_name as home_team_leader,
      mt1.leader_included as home_leader_included,
      COALESCE(ts2.team_name, t2.team_name) as away_team_name,
      t2.team_id as away_team_id,
      ts2.team_leader_name as away_team_leader,
      mt2.leader_included as away_leader_included,
      mt1.score AS home_score_db,
      mt2.score AS away_score_db
    FROM matches m
    JOIN categories c ON m.category_id = c.category_id
    JOIN rounds r ON m.round_id = r.round_id
    JOIN match_teams mt1 ON m.match_id = mt1.match_id AND mt1.team_order = 0
    JOIN match_teams mt2 ON m.match_id = mt2.match_id AND mt2.team_order = 1
    JOIN teams t1 ON mt1.team_id = t1.team_id
    JOIN teams t2 ON mt2.team_id = t2.team_id
    LEFT JOIN team_seasons ts1 ON ts1.team_id = t1.team_id AND ts1.year = m.year
    LEFT JOIN team_seasons ts2 ON ts2.team_id = t2.team_id AND ts2.year = m.year
    WHERE m.match_id = $1
    LIMIT 1
  `, [matchId]);

  if (matchResult.rows.length === 0) {
    console.log('No match found for ID:', matchId);
    return null;
  }
  
  const match = matchResult.rows[0];
  console.log('Match data retrieved:', match);
  console.log('Duration from database:', match.duration, 'type:', typeof match.duration);

  // Get goals -- LEFT JOIN handles autogols (null player_id); year filter prevents cross-season duplicates
  const goalsResult = await pool.query(`
    SELECT
      g.goal_id,
      g.player_id,
      g.goal_minute AS minute,
      CASE
        WHEN g.is_own_goal THEN 'Autogol'
        ELSE p.first_name || ' ' || p.last_name
      END AS player_name,
      CASE
        WHEN g.is_own_goal THEN t_own.team_name
        ELSE t_reg.team_name
      END AS team_name,
      CASE
        WHEN g.is_own_goal THEN g.team_id
        ELSE t_reg.team_id
      END AS team_id,
      g.is_own_goal
    FROM goals g
    JOIN matches m_ref ON m_ref.match_id = g.match_id
    LEFT JOIN players p ON g.player_id = p.player_id
    LEFT JOIN player_teams pt ON pt.player_id = p.player_id
      AND pt.year = m_ref.year
      AND pt.team_id IN (SELECT mt.team_id FROM match_teams mt WHERE mt.match_id = g.match_id)
    LEFT JOIN teams t_reg ON t_reg.team_id = pt.team_id
    LEFT JOIN teams t_own ON t_own.team_id = g.team_id
    WHERE g.match_id = $1
    ORDER BY g.goal_minute
  `, [matchId]);

  // Get cards -- year filter prevents cross-season duplicates
  const cardsResult = await pool.query(`
    SELECT
      c.card_id,
      c.player_id,
      ct.name AS card_type,
      c.minute,
      p.first_name || ' ' || p.last_name as player_name,
      t.team_name,
      pt.team_id
    FROM cards c
    JOIN card_types ct ON c.card_type_id = ct.card_type_id
    JOIN players p ON c.player_id = p.player_id
    JOIN matches m_ref ON m_ref.match_id = c.match_id
    JOIN player_teams pt ON pt.player_id = p.player_id
      AND pt.year = m_ref.year
      AND pt.team_id IN (SELECT mt.team_id FROM match_teams mt WHERE mt.match_id = c.match_id)
    JOIN teams t ON t.team_id = pt.team_id
    WHERE c.match_id = $1
    ORDER BY c.minute
  `, [matchId]);

  // Get players who played -- year filter prevents cross-season duplicates
  const playersResult = await pool.query(`
    SELECT
      p.player_id,
      p.first_name,
      p.last_name,
      pt.team_id
    FROM match_players mp
    JOIN players p ON mp.player_id = p.player_id
    JOIN matches m_ref ON m_ref.match_id = mp.match_id
    JOIN player_teams pt ON pt.player_id = p.player_id
      AND pt.year = m_ref.year
      AND pt.team_id IN (SELECT mt.team_id FROM match_teams mt WHERE mt.match_id = mp.match_id)
    WHERE mp.match_id = $1
    ORDER BY pt.team_id, p.first_name
  `, [matchId]);

  // Calculate scores accounting for own goals (own goal benefits the opposing team).
  // Compared by team_id, not team_name -- a team's season-specific display name can
  // differ from its base name, which would silently break a name-string comparison.
  const homeScoreFromGoals = goalsResult.rows.filter(g =>
    g.is_own_goal ? g.team_id === match.away_team_id : g.team_id === match.home_team_id
  ).length;
  const awayScoreFromGoals = goalsResult.rows.filter(g =>
    g.is_own_goal ? g.team_id === match.home_team_id : g.team_id === match.away_team_id
  ).length;

  // Walkover: no goals recorded but match_teams.score is non-zero (3:0 set by walkovertMatch)
  const totalGoals = goalsResult.rows.length;
  const homeScoreDb = match.home_score_db ?? 0;
  const awayScoreDb = match.away_score_db ?? 0;
  const is_walkover = totalGoals === 0 && (homeScoreDb > 0 || awayScoreDb > 0);
  const homeScore = is_walkover ? homeScoreDb : homeScoreFromGoals;
  const awayScore = is_walkover ? awayScoreDb : awayScoreFromGoals;

  const result = {
    match_id: match.match_id,
    match_date: match.match_date,
    match_time: match.match_time,
    status: match.status,
    duration: match.duration,
    current_minute: match.current_minute,
    penalty_home: match.penalty_home,
    penalty_away: match.penalty_away,
    category_id: match.category_id,
    category_name: match.category_name,
    round_name: match.round_name,
    year: match.year,
    home_team_name: match.home_team_name,
    home_team_id: match.home_team_id,
    home_team_leader: match.home_leader_included !== false ? match.home_team_leader : null,
    away_team_name: match.away_team_name,
    away_team_id: match.away_team_id,
    away_team_leader: match.away_leader_included !== false ? match.away_team_leader : null,
    referee: match.referee,
    referee_2: match.referee_2,
    home_score: homeScore,
    away_score: awayScore,
    is_walkover,
    goals: goalsResult.rows,
    cards: cardsResult.rows,
    players: playersResult.rows
  };

  console.log('Final result being returned:', result);
  console.log('Duration in final result:', result.duration);

  return result;
};





