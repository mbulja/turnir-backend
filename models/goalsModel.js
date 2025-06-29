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
/*
const pool = require('../db');

exports.insertGoal = async (matchId, playerId, goalMinute, isOwnGoal = false, teamId = null) => {
  const result = await pool.query(
    `
    INSERT INTO goals (match_id, player_id, goal_minute, is_own_goal, team_id)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING *
    `,
    [matchId, playerId, goalMinute, isOwnGoal, teamId]
  );
  return result.rows[0];
};

exports.updateGoal = async (goalId, goalMinute, isOwnGoal = false, playerId = null, teamId = null) => {
  const result = await pool.query(
    `UPDATE goals SET goal_minute = $1, is_own_goal = $2, player_id = $3, team_id = $4 WHERE goal_id = $5 RETURNING *`,
    [goalMinute, isOwnGoal, playerId, teamId, goalId]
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

exports.getGoalsByMatch = async (matchId) => {
  const result = await pool.query(
    `SELECT g.*, 
            CASE 
              WHEN g.is_own_goal = true THEN t.team_name 
              ELSE CONCAT(p.first_name, ' ', p.last_name)
            END as scorer_name,
            CASE 
              WHEN g.is_own_goal = true THEN t.team_name
              ELSE team_via_player.team_name 
            END as team_name,
            g.is_own_goal
     FROM goals g 
     LEFT JOIN players p ON g.player_id = p.player_id 
     LEFT JOIN player_teams pt ON p.player_id = pt.player_id 
     LEFT JOIN teams team_via_player ON pt.team_id = team_via_player.team_id 
     LEFT JOIN teams t ON g.team_id = t.team_id
     WHERE g.match_id = $1 
     ORDER BY g.goal_minute`,
    [matchId]
  );
  return result.rows;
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
    JOIN goals g ON p.player_id = g.player_id AND g.is_own_goal = false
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
    JOIN goals g ON p.player_id = g.player_id AND g.is_own_goal = false
    GROUP BY p.player_id, p.first_name, p.last_name
    ORDER BY goals_scored DESC
    `
  );
  return result.rows;
};*/

const pool = require('../db');

exports.insertGoal = async (matchId, playerId, minute, isOwnGoal = false, teamId = null) => {
  const result = await pool.query(
    `
    INSERT INTO goals (match_id, player_id, goal_minute, is_own_goal, team_id)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING *
    `,
    [matchId, playerId, minute, isOwnGoal, teamId]  // minute ide u goal_minute stupac
  );
  return result.rows[0];
};


exports.updateGoal = async (goalId, minute, isOwnGoal = false, playerId = null, teamId = null) => {
  const result = await pool.query(
    `UPDATE goals SET goal_minute = $1, is_own_goal = $2, player_id = $3, team_id = $4 WHERE goal_id = $5 RETURNING *`,
    [minute, isOwnGoal, playerId, teamId, goalId]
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

exports.getGoalsByMatch = async (matchId) => {
  try {
    const result = await pool.query(
      `
      SELECT 
          g.goal_id,
          g.match_id,
          g.player_id,
          g.goal_minute,
          g.is_own_goal,
          g.team_id,
          p.first_name,
          p.last_name,
          t.team_name AS scoring_team_name
      FROM goals g
      LEFT JOIN players p ON g.player_id = p.player_id
      LEFT JOIN teams t ON g.team_id = t.team_id
      WHERE g.match_id = $1
      ORDER BY g.goal_minute ASC
      `,
      [matchId]
    );
    return result.rows;
  } catch (error) {
    console.error("Error fetching goals by match:", error);
    throw error;
  }
};
exports.getTopScorersByCategory = async (categoryId) => {
    try {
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
            JOIN matches m ON g.match_id = m.match_id
            JOIN teams t ON p.team_id = t.team_id
            WHERE m.category_id = $1 AND (g.is_own_goal = false OR g.is_own_goal IS NULL)
            GROUP BY p.player_id, p.first_name, p.last_name, t.team_name
            ORDER BY goals_scored DESC
            LIMIT 20;
            `,
            [categoryId]
        );
        return result.rows;
    } catch (error) {
        console.error("Error fetching top scorers by category:", error);
        throw error;
    }
};

exports.getTopScorers = async () => {
    try {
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
            JOIN teams t ON p.team_id = t.team_id
            WHERE g.is_own_goal = false OR g.is_own_goal IS NULL
            GROUP BY p.player_id, p.first_name, p.last_name, t.team_name
            ORDER BY goals_scored DESC
            LIMIT 20;
            `
        );
        return result.rows;
    } catch (error) {
        console.error("Error fetching top scorers:", error);
        throw error;
    }
};






