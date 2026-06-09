const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const authenticateAdmin = require('../middleware/authenticateAdmin');
const newsController = require('../controllers/newsController');

// Zaštita ruta s autentikacijom
router.delete('/match/:id', authenticateAdmin, adminController.deleteMatch);
router.get('/categories', authenticateAdmin, adminController.getCategories);
router.post('/categories', authenticateAdmin, adminController.addCategory);
router.put('/categories/:id', authenticateAdmin, adminController.updateCategory);
router.delete('/categories/:id', authenticateAdmin, adminController.deleteCategory);
router.get('/rounds', authenticateAdmin, adminController.getRounds);
router.post('/rounds', authenticateAdmin, adminController.addRound);
router.put('/rounds/:id', authenticateAdmin, adminController.updateRound);
router.delete('/rounds/:id', authenticateAdmin, adminController.deleteRound);
router.get('/sponsors', authenticateAdmin, adminController.getSponsors);
router.post('/sponsors', authenticateAdmin, adminController.addSponsor);
router.put('/sponsors/:id', authenticateAdmin, adminController.updateSponsor);
router.delete('/sponsors/:id', authenticateAdmin, adminController.deleteSponsor);
router.post('/login', adminController.adminLogin);
router.post('/goals', authenticateAdmin, adminController.addGoal);
router.post('/cards', authenticateAdmin, adminController.addCard);
router.post('/match', authenticateAdmin, adminController.addMatch);
router.post('/players', authenticateAdmin, adminController.addPlayer);
router.get('/matches', authenticateAdmin, adminController.getAllMatchesAdmin);
router.put('/match/:id', authenticateAdmin, adminController.updateMatch);
router.put('/match/:id/end', authenticateAdmin, adminController.endMatch);
router.put('/match/:id/walkover', authenticateAdmin, adminController.walkovertMatch);
router.post('/match-players', authenticateAdmin, adminController.addPlayerToMatch);
router.get('/match-players/:match_id', authenticateAdmin, adminController.getPlayersByMatch);
router.get('/match-players/:match_id/available', authenticateAdmin, adminController.getAvailablePlayersForMatch);
router.delete('/match-players/:match_player_id', authenticateAdmin, adminController.removePlayerFromMatch);
router.put('/match/:id/status', authenticateAdmin, adminController.changeMatchStatus);
router.put('/goals/:goal_id', authenticateAdmin, adminController.updateGoal);
router.delete('/goals/:goal_id', authenticateAdmin, adminController.deleteGoal);
router.put('/cards/:card_id', authenticateAdmin, adminController.updateCard);
router.delete('/cards/:card_id', authenticateAdmin, adminController.deleteCard);
router.post('/teams', authenticateAdmin, adminController.addTeam);
router.put('/match/:id/current-minute', authenticateAdmin, adminController.updateMatchCurrentMinute);
router.put('/teams/:id', authenticateAdmin, adminController.updateTeam);
router.delete('/teams/:id', authenticateAdmin, adminController.deleteTeam);
router.get('/news', authenticateAdmin, adminController.getNews);
router.post('/news', authenticateAdmin, adminController.addNews);
router.delete('/news/:id', authenticateAdmin, adminController.deleteNews);
router.post('/upload-image', authenticateAdmin, adminController.uploadMiddleware, adminController.uploadImage);
router.get('/bracket/:categoryId',authenticateAdmin, adminController.getBracket);
router.post('/bracket', authenticateAdmin,adminController.saveBracket);
router.put('/bracket/match',authenticateAdmin, adminController.updateBracketMatch);
router.put('/players/:id', authenticateAdmin, adminController.updatePlayer);
router.delete('/players/:id', authenticateAdmin, adminController.deletePlayer);
router.get('/goals', authenticateAdmin, adminController.getGoals);
router.get('/cards', authenticateAdmin, adminController.getCards);
router.get('/verify-token', authenticateAdmin, adminController.verifyToken);
router.put('/match/:id/penalties', authenticateAdmin, adminController.addPenaltyScores);
router.delete('/match/:id/penalties', authenticateAdmin, adminController.clearPenaltyScores);
router.post('/create-dummy-players', authenticateAdmin, adminController.createDummyPlayersForAllTeams);
router.get('/teams/:team_id/players', authenticateAdmin, adminController.getPlayersByTeamAdmin);
router.get('/goals/statistics', authenticateAdmin, adminController.getGoalStatistics);
router.get('/cards/statistics', authenticateAdmin, adminController.getCardStatistics);
router.get('/tournaments', authenticateAdmin, adminController.getTournaments);
router.post('/tournaments', authenticateAdmin, adminController.addTournament);
router.put('/tournaments/:year', authenticateAdmin, adminController.updateTournament);
router.delete('/tournaments/:year', authenticateAdmin, adminController.deleteTournament);
router.post('/bracket-slots/create-structure', authenticateAdmin, adminController.createBracketStructure);
router.post('/bracket-slots/assign-match', authenticateAdmin, adminController.assignMatchToCell);
router.get('/bracket-slots', authenticateAdmin, adminController.getBracketSlots);
router.get('/bracket-slots/unassigned-matches', authenticateAdmin, adminController.getUnassignedMatches);
router.post('/bracket-slots/sync', authenticateAdmin, adminController.syncBracket);
router.post('/bracket-slots/assign-team', authenticateAdmin, adminController.assignTeamToSlot);
router.post('/bracket-slots/toggle-bye', authenticateAdmin, adminController.toggleByeCell);
router.post('/bracket-slots/slot-walkover', authenticateAdmin, adminController.slotWalkover);

module.exports = router;




