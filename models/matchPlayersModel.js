const pool = require('../db');

exports.addPlayerToMatch = async (matchId, playerId) => {
  const result = await pool.query(
    `
    INSERT INTO match_players (match_id, player_id)
    VALUES ($1, $2)
    RETURNING *
    `,
    [matchId, playerId]
  );
  return result.rows[0];
};

exports.getPlayersByMatch = async (matchId) => {
  const result = await pool.query(
    `
    SELECT mp.match_player_id, p.player_id, p.first_name, p.last_name, p.birth_date, pt.team_id, t.team_name
    FROM match_players mp
    JOIN players p ON mp.player_id = p.player_id
    JOIN matches m ON m.match_id = mp.match_id
    JOIN player_teams pt ON pt.player_id = p.player_id AND pt.year = m.year
    JOIN match_teams mt ON mt.match_id = mp.match_id AND mt.team_id = pt.team_id
    JOIN teams t ON t.team_id = pt.team_id
    WHERE mp.match_id = $1
    ORDER BY pt.team_id, p.first_name
    `,
    [matchId]
  );
  return result.rows;
};

// All players from both teams in the match (for the add-to-lineup UI)
exports.getAvailablePlayersForMatch = async (matchId) => {
  const result = await pool.query(
    `
    SELECT DISTINCT p.player_id, p.first_name, p.last_name, pt.team_id, t.team_name,
           lineup.match_player_id,
           (lineup.match_player_id IS NOT NULL) AS in_lineup
    FROM match_teams mt
    JOIN matches m ON m.match_id = mt.match_id
    JOIN player_teams pt ON pt.team_id = mt.team_id AND pt.year = m.year
    JOIN players p ON p.player_id = pt.player_id
    JOIN teams t ON t.team_id = pt.team_id
    LEFT JOIN match_players lineup
      ON lineup.match_id = $1 AND lineup.player_id = p.player_id
    WHERE mt.match_id = $1
      AND (p.is_dummy_player = FALSE OR p.is_dummy_player IS NULL)
    ORDER BY pt.team_id, p.first_name
    `,
    [matchId]
  );
  return result.rows;
};

exports.removePlayerFromMatch = async (matchPlayerId) => {
  const result = await pool.query(
    `
    DELETE FROM match_players WHERE match_player_id = $1
    RETURNING *
    `,
    [matchPlayerId]
  );
  return result.rows[0];
};

