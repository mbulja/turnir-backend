const pool = require('../db');

exports.insertGoal = async (matchId, playerId, minute, isOwnGoal = false, teamId = null) => {
  const result = await pool.query(
    `
    INSERT INTO goals (match_id, player_id, goal_minute, is_own_goal, team_id)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING *
    `,
    [matchId, playerId, minute, isOwnGoal, teamId]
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

exports.getTopScorersByCategory = async (categoryId, year = null) => {
    try {
        const params = [categoryId];
        let yearFilter = '';
        if (year) {
            params.push(year);
            yearFilter = `AND m.year = $${params.length}`;
        }
        const result = await pool.query(
            `SELECT
                p.player_id,
                p.first_name,
                p.last_name,
                t.team_name,
                COUNT(g.goal_id) AS goals
            FROM players p
            JOIN goals g ON p.player_id = g.player_id
            JOIN player_teams pt ON p.player_id = pt.player_id
            JOIN teams t ON pt.team_id = t.team_id
            JOIN matches m ON g.match_id = m.match_id
            WHERE m.category_id = $1 AND p.first_name NOT ILIKE '%autogol%' ${yearFilter}
            GROUP BY p.player_id, p.first_name, p.last_name, t.team_name
            ORDER BY goals DESC`,
            params
        );
        return result.rows;
    } catch (error) {
        console.error("Error fetching top scorers by category:", error);
        throw error;
    }
};
exports.getGoalStatistics = async () => {
  try {
    const result = await pool.query(
      `
      SELECT 
        c.category_id,
        c.name as category_name,
        COUNT(g.goal_id) as total_goals
      FROM categories c
      LEFT JOIN matches m ON c.category_id = m.category_id
      LEFT JOIN goals g ON m.match_id = g.match_id
      WHERE m.status = 'odigrano'
      GROUP BY c.category_id, c.name
      ORDER BY total_goals DESC
      `
    );
    return result.rows;
  } catch (error) {
    console.error("Error fetching goal statistics:", error);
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
                COUNT(g.goal_id) AS goals
            FROM players p
            JOIN goals g ON p.player_id = g.player_id
            WHERE p.first_name NOT ILIKE '%autogol%'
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
