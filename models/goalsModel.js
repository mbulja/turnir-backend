/*const pool = require('../db');
exports.insertGoal = async (matchId, playerId, goalMinute) => {
  const result = await pool.query(
    `
    INSERT INTO goals (match_id, player_id, goal_minute)
    VALUES ($1, $2, $3)
    RETURNING *
    `,
    [matchId, playerId, goalMinute]
  );
  return result.rows[0];
};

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
    WHERE t.category_id = $1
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
    GROUP BY p.player_id, p.first_name, p.last_name
    ORDER BY goals_scored DESC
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
};*/
const pool = require('../db');
/*
exports.insertGoal = async (matchId, playerId, goalMinute, isOwnGoal = false, teamId = null) => {
  const result = await pool.query(
    `
    INSERT INTO goals (match_id, player_id, goal_minute, is_own_goal, team_id)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING *
    `,
    [matchId, isOwnGoal ? null : playerId, goalMinute, isOwnGoal, teamId]
  );
  return result.rows[0];
};*/
const insertGoal = async (match_id, player_id, minute, is_own_goal, team_id) => {
  try {
    const query = `
      INSERT INTO goals (match_id, player_id, minute, is_own_goal, team_id) 
      VALUES ($1, $2, $3, $4, $5) 
      RETURNING *
    `;
    
    const values = [match_id, player_id, minute, is_own_goal, team_id];
    const result = await pool.query(query, values);
    
    return result.rows[0];
  } catch (error) {
    console.error('Error inserting goal:', error);
    throw error;
  }
};

exports.updateGoal = async (goalId, goalMinute, isOwnGoal = false, playerId = null, teamId = null) => {
  const result = await pool.query(
    `UPDATE goals SET goal_minute = $1, is_own_goal = $2, player_id = $3, team_id = $4 WHERE goal_id = $5 RETURNING *`,
    [goalMinute, isOwnGoal, isOwnGoal ? null : playerId, teamId, goalId]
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
    WHERE t.category_id = $1 AND g.is_own_goal = FALSE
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
    WHERE g.is_own_goal = FALSE
    GROUP BY p.player_id, p.first_name, p.last_name
    ORDER BY goals_scored DESC
    `
  );
  return result.rows;
};

exports.getGoalsByMatch = async (matchId) => {
  const result = await pool.query(
    `SELECT g.*, 
            CASE 
              WHEN g.is_own_goal = true THEN 'Autogol'
              ELSE CONCAT(p.first_name, ' ', p.last_name)
            END as player_name,
            scoring_team.team_name as scoring_team_name
     FROM goals g 
     LEFT JOIN players p ON g.player_id = p.player_id 
     LEFT JOIN teams scoring_team ON g.team_id = scoring_team.team_id
     WHERE g.match_id = $1 
     ORDER BY g.goal_minute`,
    [matchId]
  );
  return result.rows;
};


