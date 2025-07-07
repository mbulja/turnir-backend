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

    `
  );
  return result.rows;
};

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

