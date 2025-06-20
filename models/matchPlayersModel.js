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
    SELECT mp.match_player_id, p.player_id, p.first_name, p.last_name
    FROM match_players mp
    JOIN players p ON mp.player_id = p.player_id
    WHERE mp.match_id = $1
    ORDER BY p.first_name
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

