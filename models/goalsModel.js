const pool = require('../db');
/*exports.insertGoal = async (matchId, playerId, goal_minute) => {
  const result = await pool.query(
    `
    INSERT INTO goals (match_id, player_id, goal_minute)
    VALUES ($1, $2, $3)
    RETURNING *
    `,
    [matchId, playerId, goal_minute]
  );
  return result.rows[0];
};*/


exports.updateGoal = async (goalId, goalMinute) => {
  const result = await pool.query(
    `UPDATE goals SET goal_minute = $1 WHERE goal_id = $2 RETURNING *`,
    [goalMinute, goalId]
  );
  return result.rows[0];
};

exports.deleteGoal = async (goalId) => {
  const result = await pool.query(
    `DELETE FROM goals WHERE goal_id = $1 RETURNING *`,
    [goalId]
  );
  return result.rows[0];
};
/* zakomentirano 7.7
exports.getTopScorersByCategory = async (categoryId) => {
  const result = await pool.query(
    `
    SELECT 
      p.player_id,
      p.first_name,
      p.last_name,
      t.team_name,
      COUNT(g.goal_id) AS goals_scored
    FROM players p
    JOIN goals g ON p.player_id = g.player_id
    JOIN player_teams pt ON p.player_id = pt.player_id
    JOIN teams t ON pt.team_id = t.team_id
    WHERE t.category_id = $1 AND p.first_name NOT ILIKE '%autogol%'
    GROUP BY p.player_id, p.first_name, p.last_name, t.team_name
    ORDER BY goals_scored DESC
    `,
    [categoryId]
  );
  return result.rows;
};
exports.getTopScorers = async () => {
  const result = await pool.query(
    `
    SELECT 
      p.player_id,
      p.first_name,
      p.last_name,
      COUNT(g.goal_id) AS goals_scored
      FROM players p
      JOIN goals g ON p.player_id = g.player_id
      WHERE p.first_name NOT ILIKE '%autogol%'
      GROUP BY p.player_id, p.first_name, p.last_name
      ORDER BY goals_scored DESC
    `
  );
  return result.rows;
};*/
/*7.7
exports.getGoalsByMatch = async (matchId) => {
  const result = await pool.query(
    `SELECT g.*, p.first_name, p.last_name, t.team_name 
     FROM goals g 
     JOIN players p ON g.player_id = p.player_id 
     JOIN player_teams pt ON p.player_id = pt.player_id 
     JOIN teams t ON pt.team_id = t.team_id 
     WHERE g.match_id = $1 
     ORDER BY g.goal_minute`,
    [matchId]
  );
  return result.rows;
};
exports.insertGoal = async (matchId, playerId, goal_minute, isOwnGoal = false, teamId = null) => {
  const result = await pool.query(
    `
    INSERT INTO goals (match_id, player_id, goal_minute, is_own_goal, team_id)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING *
    `,
    [matchId, playerId, goal_minute, isOwnGoal, teamId]
  );
  return result.rows[0];
};
*/
exports.getGoalsByMatch = async (matchId) => {
  const result = await pool.query(
    `SELECT 
      g.*,
      CASE 
        WHEN g.is_own_goal = TRUE THEN 'AUTOGOL'
        ELSE p.first_name
      END as first_name,
      CASE 
        WHEN g.is_own_goal = TRUE THEN t_own.team_name
        ELSE p.last_name
      END as last_name,
      CASE 
        WHEN g.is_own_goal = TRUE THEN t_own.team_name
        ELSE t.team_name
      END as team_name
     FROM goals g 
     LEFT JOIN players p ON g.player_id = p.player_id 
     LEFT JOIN player_teams pt ON p.player_id = pt.player_id 
     LEFT JOIN teams t ON pt.team_id = t.team_id
     LEFT JOIN teams t_own ON g.team_id = t_own.team_id
     WHERE g.match_id = $1 
     ORDER BY g.goal_minute`,
    [matchId]
  );
  return result.rows;
};

// Modificiraj getTopScorers da ne broji dummy igrače
exports.getTopScorers = async () => {
  try {
    const result = await pool.query(
      `
      SELECT 
        p.player_id,
        p.first_name,
        p.last_name,
        COUNT(g.goal_id) AS goals
      FROM players p
      JOIN goals g ON p.player_id = g.player_id
      WHERE (p.is_dummy_player = FALSE OR p.is_dummy_player IS NULL)
      GROUP BY p.player_id, p.first_name, p.last_name
      ORDER BY goals DESC
      LIMIT 10;
      `
    );
    return result.rows;
  } catch (error) {
    console.error("Error fetching top scorers:", error);
    throw error;
  }
};

// Isto za getTopScorersByCategory
exports.getTopScorersByCategory = async (categoryId) => {
  try {
    const result = await pool.query(
      `
      SELECT 
        p.player_id,
        p.first_name,
        p.last_name,
        COUNT(g.goal_id) AS goals
      FROM players p
      JOIN goals g ON p.player_id = g.player_id
      JOIN matches m ON g.match_id = m.match_id
      WHERE m.category_id = $1 AND (p.is_dummy_player = FALSE OR p.is_dummy_player IS NULL)
      GROUP BY p.player_id, p.first_name, p.last_name
      ORDER BY goals DESC
      LIMIT 10;
      `,
      [categoryId]
    );
    return result.rows;
  } catch (error) {
    console.error("Error fetching top scorers by category:", error);
    throw error;
  }
};

