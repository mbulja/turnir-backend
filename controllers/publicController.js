const pool = require('../db');
const Teams = require('../models/teamsModel');

exports.getTeamById = async (req, res) => {
  const teamId = req.params.id;
  const year = req.query.year ? parseInt(req.query.year) : null;
  try {
    const team = await Teams.getTeamById(teamId, year);
    if (!team) return res.status(404).json({ error: 'Ekipa nije pronađena.' });
    res.json(team);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju ekipe.' });
  }
};

exports.getTeams = async (req, res) => {
  const { category_id, year } = req.query;

  if (!category_id) {
    return res.status(400).json({ error: 'category_id je obavezan parametar.' });
  }

  try {
    const teams = await Teams.getTeamsByCategory(category_id, year || null);
    res.json(teams);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju ekipa.' });
  }
};

const Players = require('../models/playersModel');

exports.getPlayersByTeam = async (req, res) => {
  const { team_id } = req.params;

  try {
    const players = await Players.getPlayersByTeam(team_id);
    res.json(players);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju igrača.' });
  }
};

const Goals = require('../models/goalsModel');
exports.getGoalStatistics = async (req, res) => {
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
    
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching goal statistics:', error);
    res.status(500).json({ error: 'Greška pri dohvaćanju statistika golova.' });
  }
};


/*exports.getGoalsByMatch = async (req, res) => {
  const { match_id } = req.query;

  if (!match_id) {
    return res.status(400).json({ error: 'match_id je obavezan parametar.' });
  }

  try {
    const goals = await Goals.getGoalsByMatch(match_id);
    res.json(goals);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju golova.' });
  }
};*/

exports.getTopScorers = async (req, res) => {
  try {
    const scorers = await Goals.getTopScorers();
    res.json(scorers);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju strijelaca.' });
  }
};

const Cards = require('../models/cardsModel');

exports.getCardsByMatch = async (req, res) => {
  const matchId = req.query.match_id;

  if (!matchId) {
    return res.status(400).json({ error: 'Nedostaje match_id parametar.' });
  }

  try {
    const cards = await Cards.getCardsByMatch(matchId);
    res.json(cards);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju kartona.' });
  }
};

const Matches = require('../models/matchesModel');

exports.getMatches = async (req, res) => {
  const { date, status } = req.query;

  try {
    if (!date && !status) {
      // Ako nema filtera, vraćamo sve utakmice (ili prema postojećoj logici)
      const matches = await Matches.getAllMatches();
      return res.json(matches);
    }

    // Ako postoje filteri, pripremi ih
    let statuses = [];
    if (status) {
      statuses = status.split(',').map(s => s.trim());
    }
    const matches = await Matches.getMatchesByDateAndStatus(date, status);
    res.json(matches);

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju utakmica.' });
  }
};


exports.getMatchDetails = async (req, res) => {
  const matchId = req.params.id;

  try {
    const match = await Matches.getMatchById(matchId);
    res.json(match);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju utakmice.' });
  }
};

exports.getMatchesByTournament = async (req, res) => {
  try {
    const { year, category_id } = req.query;
    if (!year) {
      return res.status(400).json({ error: "Parametar 'year' je obavezan." });
    }

    const matches = await Matches.getMatchesByTournament(year, category_id || null);
    res.json(matches);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Greška pri dohvaćanju utakmica." });
  }
};
/* zakomentirano 7.7
exports.getPlayersByTeam = async (req, res) => {
  const { team_id } = req.params;

  try {
    const players = await Players.getPlayersByTeam(team_id);
    res.json(players);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju igrača.' });
  }
};*/

exports.getPlayersByTeam = async (req, res) => {
  const { team_id } = req.params;
  const year = req.query.year ? parseInt(req.query.year) : null;
  try {
    const players = await Players.getPlayersByTeamPublic(team_id, year);
    res.json(players);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to retrieve players by team' });
  }
}

exports.getPlayerCareer = async (req, res) => {
  const { player_id } = req.params;
  try {
    const data = await Players.getPlayerCareer(player_id);
    if (!data) return res.status(404).json({ error: 'Igrač nije pronađen.' });
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju karijere igrača.' });
  }
};


exports.searchPlayers = async (req, res) => {
  const { team_id, query } = req.query;

  if (!team_id || !query) {
    return res.status(400).json({ error: 'team_id i query su obavezni parametri.' });
  }

  try {
    const players = await Players.searchPlayersByName(team_id, query);
    res.json(players);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri pretraživanju igrača.' });
  }
};

exports.getPlayersBySeason = async (req, res) => {
  const { year, category_id } = req.query;
  if (!year) return res.status(400).json({ error: 'year je obavezan.' });
  try {
    const players = await Players.getPlayersBySeason(parseInt(year), category_id ? parseInt(category_id) : null);
    res.json(players);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju igrača sezone.' });
  }
};

exports.getSeasonAwards = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT sa.award_type, sa.year, sa.category_id,
        c.name AS category_name,
        sa.player_id,
        p.first_name || ' ' || p.last_name AS player_name
      FROM season_awards sa
      JOIN categories c ON c.category_id = sa.category_id
      JOIN players p ON p.player_id = sa.player_id
      ORDER BY sa.year DESC, sa.category_id ASC,
        CASE sa.award_type
          WHEN 'best_scorer'     THEN 1
          WHEN 'best_player'     THEN 2
          WHEN 'best_goalkeeper' THEN 3
          ELSE 4
        END
    `);
    // Group by year
    const byYear = {};
    for (const row of result.rows) {
      if (!byYear[row.year]) byYear[row.year] = { year: row.year, awards: [] };
      byYear[row.year].awards.push(row);
    }
    res.json(Object.values(byYear).sort((a, b) => b.year - a.year));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju nagrada.' });
  }
};

exports.getTeamSeasons = async (req, res) => {
  const { team_id } = req.params;
  try {
    const seasons = await Teams.getTeamSeasons(team_id);
    res.json(seasons);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju sezona ekipe.' });
  }
};

exports.searchTeamsGlobal = async (req, res) => {
  const { q } = req.query;
  if (!q || q.length < 2) return res.json([]);
  try {
    const teams = await Teams.searchTeamsGlobal(q);
    res.json(teams);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri pretraživanju ekipa.' });
  }
};

exports.searchPlayersGlobal = async (req, res) => {
  const { q } = req.query;
  if (!q || q.length < 2) return res.json([]);
  try {
    const players = await Players.searchPlayersGlobal(q);
    res.json(players);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri pretraživanju igrača.' });
  }
};

exports.getMatchFullDetails = async (req, res) => {
  const matchId = req.params.id;

  try {
    const details = await Matches.getMatchFullDetails(matchId);
    if (!details) {
      return res.status(404).json({ error: 'Utakmica nije pronađena.' });
    }
    res.json(details);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju detalja utakmice.' });
  }
};

exports.getTopScorersByCategory = async (req, res) => {
  const categoryId = req.params.category_id;
  const { year } = req.query;

  if (!categoryId) {
    return res.status(400).json({ error: 'category_id je obavezan parametar.' });
  }

  try {
    const scorers = await Goals.getTopScorersByCategory(categoryId, year || null);
    res.json(scorers);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju najboljih strijelaca.' });
  }
};

exports.getPlayedMatchesForTeam = async (req, res) => {
  const teamId = req.params.team_id;
  const year = req.query.year ? parseInt(req.query.year) : null;
  try {
    const matches = await Matches.getPlayedMatchesForTeam(teamId, year);
    res.json(matches);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju odigranih utakmica.' });
  }
};

exports.getNextMatchForTeam = async (req, res) => {
  const teamId = req.params.team_id;
  const year = req.query.year ? parseInt(req.query.year) : null;
  try {
    const match = await Matches.getNextMatchForTeam(teamId, year);
    res.json(match);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju iduće utakmice.' });
  }
};

exports.getTeamStatistics = async (req, res) => {
  const teamId = req.params.team_id;
  const year = req.query.year ? parseInt(req.query.year) : null;
  try {
    const stats = await Teams.getTeamStatistics(teamId, year);
    res.json(stats);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju statistike tima.' });
  }
};

exports.getTeamChampionships = async (req, res) => {
  const teamId = req.params.team_id;
  try {
    const championships = await Teams.getTeamChampionships(teamId);
    res.json(championships);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju naslova ekipe.' });
  }
};

const Sponsors = require('../models/sponsorsModel');

exports.getSponsors = async (req, res) => {
  try {
    const year = req.query.year ? parseInt(req.query.year) : null;
    const sponsors = await Sponsors.getAllSponsors(year);
    res.json(sponsors);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju sponzora.' });
  }
};

const Categories = require('../models/categoriesModel');

exports.getCategories = async (req, res) => {
  try {
    const categories = await Categories.getAllCategories();
    res.json(categories);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju kategorija.' });
  }
};

//const Brackets = require('../models/bracketsModel');
exports.getBracket = async (req, res) => {
  const categoryId = req.params.categoryId;
  const { year } = req.query;
  try {
    let query, params;
    if (year) {
      query = 'SELECT * FROM simple_brackets WHERE category_id = $1 AND tournament_year = $2 ORDER BY bracket_id DESC LIMIT 1';
      params = [categoryId, year];
    } else {
      query = 'SELECT * FROM simple_brackets WHERE category_id = $1 ORDER BY bracket_id DESC LIMIT 1';
      params = [categoryId];
    }
    const result = await pool.query(query, params);

    if (result.rows.length === 0) {
      return res.json({ bracket_data: [] });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error fetching bracket:', err);
    res.status(500).json({ error: 'Failed to fetch bracket' });
  }
};

exports.getMatchesByCategory = async (req, res) => {
  const categoryId = req.params.category_id;
  const { year } = req.query;

  if (!categoryId) {
    return res.status(400).json({ error: 'category_id je obavezan parametar.' });
  }

  try {
    const matches = await Matches.getMatchesByCategoryGroupedByRounds(categoryId, year || null);
    
    // Group matches by round
    const groupedMatches = matches.reduce((acc, match) => {
      const roundName = match.round_name;
      if (!acc[roundName]) {
        acc[roundName] = [];
      }
      acc[roundName].push(match);
      return acc;
    }, {});

    res.json({
      category_id: categoryId,
      category_name: matches[0]?.category_name || 'Unknown',
      rounds: groupedMatches
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju utakmica po kategoriji.' });
  }
};

const Tournament = require('../models/tournamentModel');

exports.getTournaments = async (req, res) => {
  try {
    const tournaments = await Tournament.getAllTournaments();
    res.json(tournaments);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju turnira.' });
  }
};

const Bracket = require('../models/bracketModel');

exports.getBracketSlots = async (req, res) => {
  const { year, category_id } = req.query;
  if (!year || !category_id) {
    return res.status(400).json({ error: 'year i category_id su obavezni.' });
  }
  try {
    const data = await Bracket.getBracketMatches(year, category_id);
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju kostura.' });
  }
};

exports.getGoalsByMatch = async (req, res) => {
  const { match_id } = req.query;

  if (!match_id) {
    return res.status(400).json({ error: 'match_id je obavezan parametar.' });
  }

  try {
    const query = `
      SELECT 
        g.goal_id,
        g.goal_minute as minute,
        g.is_own_goal,
        CASE 
          WHEN g.is_own_goal = true THEN 'Autogol'
          ELSE p.first_name || ' ' || p.last_name
        END as player_name,
        CASE
          WHEN g.is_own_goal = true THEN
            (SELECT team_name FROM teams WHERE team_id = g.team_id)
          ELSE
            (SELECT t.team_name FROM teams t
             JOIN player_teams pt ON t.team_id = pt.team_id
             JOIN matches m ON m.match_id = g.match_id
             WHERE pt.player_id = g.player_id
               AND pt.year = m.year
               AND pt.team_id IN (SELECT mt.team_id FROM match_teams mt WHERE mt.match_id = g.match_id)
             LIMIT 1)
        END as team_name
      FROM goals g
      LEFT JOIN players p ON g.player_id = p.player_id
      WHERE g.match_id = $1
      ORDER BY g.goal_minute
    `;
    const result = await pool.query(query, [match_id]);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to retrieve goals by match' });
  }
};

exports.getHallOfFame = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT hof.year, hof.category_id, hof.team_id, hof.winner_name, c.name AS category_name
      FROM hall_of_fame hof
      JOIN categories c ON c.category_id = hof.category_id
      ORDER BY hof.year DESC, hof.category_id ASC
    `);
    // Group by year
    const grouped = {};
    for (const row of result.rows) {
      if (!grouped[row.year]) grouped[row.year] = [];
      grouped[row.year].push(row);
    }
    const years = Object.keys(grouped).map(Number).sort((a, b) => b - a);
    res.json(years.map(y => ({ year: y, entries: grouped[y] })));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
};




