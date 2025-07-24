const pool = require('../db');

exports.insertCard = async (matchId, playerId, cardTypeId, minute) => {
  const result = await pool.query(
    `
    INSERT INTO cards (match_id, player_id, card_type_id, minute)
    VALUES ($1, $2, $3, $4)
    RETURNING *
    `,
    [matchId, playerId, cardTypeId, minute]
  );
  return result.rows[0];
};

exports.getCardsByMatch = async (matchId) => {
  const result = await pool.query(
    `
    SELECT c.card_id, c.minute,
           p.first_name || ' ' || p.last_name AS player_name,
           ct.name AS card_type
    FROM cards c
    JOIN players p ON c.player_id = p.player_id
    JOIN card_types ct ON c.card_type_id = ct.card_type_id
    WHERE c.match_id = $1
    ORDER BY c.minute ASC
    `,
    [matchId]
  );

  return result.rows;
};

exports.updateCard = async (cardId, cardTypeId, minute) => {
  const result = await pool.query(
    `UPDATE cards SET card_type_id = $1, minute = $2 WHERE card_id = $3 RETURNING *`,
    [cardTypeId, minute, cardId]
  );
  return result.rows[0];
};

exports.deleteCard = async (cardId) => {
  const result = await pool.query(
    `DELETE FROM cards WHERE card_id = $1 RETURNING *`,
    [cardId]
  );
  return result.rows[0];
};
exports.getCardStatistics = async () => {
  try {
    const result = await pool.query(
      `
      SELECT 
        c.category_id,
        c.name as category_name,
        COUNT(CASE WHEN ct.type_name = 'Žuti karton' THEN 1 END) as yellow_cards,
        COUNT(CASE WHEN ct.type_name = 'Crveni karton' THEN 1 END) as red_cards,
        COUNT(cards.card_id) as total_cards
      FROM categories c
      LEFT JOIN matches m ON c.category_id = m.category_id
      LEFT JOIN cards ON m.match_id = cards.match_id
      LEFT JOIN card_types ct ON cards.card_type_id = ct.card_type_id
      WHERE m.status = 'odigrano'
      GROUP BY c.category_id, c.name
      ORDER BY total_cards DESC
      `
    );
    return result.rows;
  } catch (error) {
    console.error("Error fetching card statistics:", error);
    throw error;
  }
};
