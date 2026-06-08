const express = require('express');
const router = express.Router();
const publicController = require('../controllers/publicController');
const newsController = require('../controllers/newsController');

router.get('/tournaments', publicController.getTournaments);
router.get('/bracket-slots', publicController.getBracketSlots);
router.get('/matches', publicController.getMatches);
router.get('/matches/:id', publicController.getMatchDetails);
router.get('/matches-by-tournament', publicController.getMatchesByTournament);
router.get('/players/:team_id', publicController.getPlayersByTeam);
router.get('/matches/:id/full-details', publicController.getMatchFullDetails);
router.get('/top-scorers/category/:category_id', publicController.getTopScorersByCategory);
router.get('/teams/:team_id/played-matches', publicController.getPlayedMatchesForTeam);
router.get('/teams/:team_id/next-match', publicController.getNextMatchForTeam);
router.get('/teams/:team_id/statistics', publicController.getTeamStatistics);
router.get('/teams/:id', publicController.getTeamById);
router.get('/teams', publicController.getTeams);
router.get('/players/search', publicController.searchPlayers);
router.get('/goals', publicController.getGoalsByMatch);
router.get('/top-scorers', publicController.getTopScorers);
router.get('/cards', publicController.getCardsByMatch);
router.get('/sponsors', publicController.getSponsors);
router.get('/news', newsController.getAllNews);
router.get('/categories', publicController.getCategories);
router.get('/bracket/:categoryId', publicController.getBracket);
router.get('/matches/category/:category_id', publicController.getMatchesByCategory);

module.exports = router;

