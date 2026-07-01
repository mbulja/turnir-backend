const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../db'); // ovo ti je connection na bazu
const multer = require('multer');
const path = require('path');
const fs = require('fs');


// Cloudinary konfiguracija
const cloudinary = require('cloudinary').v2;

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});


// Configure multer for file uploads
/* zakomentirano 9.7.
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = path.join(__dirname, '../uploads2');
    console.log('Multer destination path:', uploadPath);
    if (!fs.existsSync(uploadPath)) {
      console.log('Creating uploads2 directory...');
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const uniqueName = Date.now() + '-' + Math.round(Math.random() * 1E9) + path.extname(file.originalname);
    console.log('Generated filename:', uniqueName);
    cb(null, uniqueName);
  }
});*/

// Configure multer for file uploads with memory storage for Cloudinary
const storage = multer.memoryStorage();

const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only images are allowed!'), false);
    }
  }
});


/* zakomentirano 7.7
const upload = multer({ 
  storage: storage,
  fileFilter: (req, file, cb) => {
    // Only allow images
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed!'), false);
    }
  },
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
});*/




const JWT_SECRET = process.env.JWT_SECRET || 'tajni_kljuc_za_potpis';

const Matches = require('../models/matchesModel');
const Goals = require('../models/goalsModel');
const { emitMatchUpdate } = require('../socketManager');

/*
exports.addGoal = async (req, res) => {
  const { match_id, player_id, goal_minute } = req.body;

  if (!match_id || !player_id || !goal_minute) {
    return res.status(400).json({ error: 'Sva polja su obavezna.' });
  }

  try {
    const newGoal = await Goals.insertGoal(match_id, player_id, goal_minute);
    
    // Always update match scores after adding a goal
    await Matches.updateMatchScores(match_id);
    
    res.status(201).json({ message: 'Gol uspješno dodan.', goal: newGoal });
  } catch (err) {
    console.error("❌ Greška:", err);
    res.status(500).json({ error: err.message });
  }
};*/






const Cards = require('../models/cardsModel');

exports.addCard = async (req, res) => {
  const { match_id, player_id, card_type_id, minute } = req.body;

  if (!match_id || !player_id || !card_type_id || !minute) {
    return res.status(400).json({ error: 'Sva polja su obavezna.' });
  }

  try {
    const newCard = await Cards.insertCard(match_id, player_id, card_type_id, minute);
    res.status(201).json({ message: 'Karton uspješno dodan.', card: newCard });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dodavanju kartona.' });
  }
};


exports.addMatch = async (req, res) => {
    const { match_date, match_time, round_id, year, team1_id, team2_id, category_id, duration } = req.body;

    if (!round_id || !year || !team1_id || !team2_id || !category_id) {
        return res.status(400).json({ error: 'round_id, year, team1_id, team2_id i category_id su obavezni.' });
    }

    console.log('Duration extracted from req.body:', duration, 'type:', typeof duration);

    try {
        const newMatch = await Matches.insertMatch(match_date, match_time, round_id, year, team1_id, team2_id, category_id, duration);
        res.status(201).json({ message: 'Utakmica uspješno dodana.', match: newMatch });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Greška pri dodavanju utakmice.' });
    }
};

const Players = require('../models/playersModel');

exports.addPlayer = async (req, res) => {
  const { first_name, last_name, birth_date, team_id, year } = req.body;

  if (!first_name || !last_name || !birth_date || !team_id) {
    return res.status(400).json({ error: 'Sva polja su obavezna.' });
  }

  try {
    const newPlayer = await Players.insertPlayer(first_name, last_name, birth_date, team_id, year || null);
    res.status(201).json({ message: 'Igrač uspješno dodan.', player: newPlayer });
  } catch (err) {
    console.error(err);
    if (err.code === 'CATEGORY_CONFLICT') {
      return res.status(409).json({ error: err.message });
    }
    res.status(500).json({ error: err.message });
  }
};

exports.updateMatch = async (req, res) => {
  const matchId = req.params.id;
  const { match_date, match_time, round_id, duration, category_id, referee, referee_2, leaders } = req.body;
  try {
    const updated = await Matches.updateMatch(matchId, { match_date, match_time, round_id, duration, category_id, referee, referee_2, leaders });
    if (!updated) return res.status(404).json({ error: 'Utakmica nije pronađena.' });
    res.json({ message: 'Utakmica ažurirana.', match: updated });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri ažuriranju utakmice.' });
  }
};

exports.getAllMatchesAdmin = async (req, res) => {
  const { year } = req.query;
  try {
    const matches = await Matches.getAllMatchesWithTeams(year || null);
    res.json(matches);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju utakmica za admina.' });
  }
};

exports.endMatch = async (req, res) => {
  const matchId = req.params.id;

  try {
    const result = await Matches.finalizeMatch(matchId);

    // Auto-advance winner in bracket
    const BracketModel = require('../models/bracketModel');
    const advanceResult = await BracketModel.advanceWinner(matchId);
    if (advanceResult) {
      console.log(`✅ Bracket advance: match ${matchId}, winner team_id=${advanceResult.team_id}`);
    } else {
      console.log(`ℹ️ Bracket advance: match ${matchId} nije u kosturi ili nema pobjednika`);
    }

    emitMatchUpdate(matchId, { type: 'match_ended' });
    res.status(200).json({ message: 'Utakmica je završena.', result });
  } catch (err) {
    console.error("❌ Greška pri završavanju utakmice:", err);
    res.status(500).json({ error: 'Greška pri završetku utakmice.' });
  }
};

exports.walkovertMatch = async (req, res) => {
  const matchId = req.params.id;
  const { loser_team_id } = req.body;

  if (!loser_team_id) {
    return res.status(400).json({ error: 'loser_team_id je obavezan.' });
  }

  try {
    const result = await Matches.walkovertMatch(matchId, loser_team_id);

    const BracketModel = require('../models/bracketModel');
    const advanceResult = await BracketModel.advanceWinner(matchId);
    if (advanceResult) {
      console.log(`✅ Bracket advance (walkover): match ${matchId}, winner team_id=${advanceResult.team_id}`);
    }

    res.status(200).json({ message: 'Predaja (W/O) je evidentirana.', result });
  } catch (err) {
    console.error("❌ Greška pri evidentiranju predaje:", err);
    res.status(500).json({ error: err.message || 'Greška pri evidentiranju predaje.' });
  }
};

const MatchPlayers = require('../models/matchPlayersModel');

exports.getPlayersByMatch = async (req, res) => {
  const matchId = req.params.match_id;
  try {
    const players = await MatchPlayers.getPlayersByMatch(matchId);
    res.json(players);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju igrača iz postave.' });
  }
};

exports.getAvailablePlayersForMatch = async (req, res) => {
  const matchId = req.params.match_id;
  try {
    const players = await MatchPlayers.getAvailablePlayersForMatch(matchId);
    res.json(players);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju dostupnih igrača.' });
  }
};


exports.addPlayerToMatch = async (req, res) => {
  const { match_id, player_id } = req.body;

  if (!match_id || !player_id) {
    return res.status(400).json({ error: 'match_id i player_id su obavezni.' });
  }

  try {
    const added = await MatchPlayers.addPlayerToMatch(match_id, player_id);
    res.status(201).json({ message: 'Igrač dodan u postavu.', player: added });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dodavanju igrača u postavu.' });
  }
};

exports.removePlayerFromMatch = async (req, res) => {
  const { match_player_id } = req.params;

  try {
    const removed = await MatchPlayers.removePlayerFromMatch(match_player_id);
    if (!removed) return res.status(404).json({ error: 'Igrač nije pronađen u postavi.' });
    res.json({ message: 'Igrač uklonjen iz postave.', player: removed });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri uklanjanju igrača iz postave.' });
  }
};

exports.updatePlayer = async (req, res) => {
  const playerId = req.params.id;
  const { first_name, last_name, birth_date, team_id, year } = req.body;

  try {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const result = await client.query(
        'UPDATE players SET first_name = $1, last_name = $2, birth_date = $3 WHERE player_id = $4 RETURNING *',
        [first_name, last_name, birth_date, playerId]
      );

      if (result.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Player not found' });
      }

      if (team_id && year) {
        // Remove only same-year association, keep other seasons intact
        await client.query(
          'DELETE FROM player_teams WHERE player_id = $1 AND year = $2',
          [playerId, year]
        );
        await client.query(
          'INSERT INTO player_teams (player_id, team_id, year) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
          [playerId, team_id, year]
        );
      }

      await client.query('COMMIT');
      res.json({ message: 'Player updated successfully', player: result.rows[0] });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update player' });
  }
};

exports.deletePlayer = async (req, res) => {
  const playerId = req.params.id;

  try {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');

      // Delete related data first (in correct order)
      await client.query('DELETE FROM goals WHERE player_id = $1', [playerId]);
      await client.query('DELETE FROM cards WHERE player_id = $1', [playerId]);
      await client.query('DELETE FROM match_players WHERE player_id = $1', [playerId]);
      await client.query('DELETE FROM player_teams WHERE player_id = $1', [playerId]);

      // Delete the player
      const result = await client.query(
        'DELETE FROM players WHERE player_id = $1 RETURNING *',
        [playerId]
      );

      if (result.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Player not found' });
      }

      await client.query('COMMIT');
      res.json({ message: 'Player deleted successfully', player: result.rows[0] });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete player' });
  }
};

exports.changeMatchStatus = async (req, res) => {
  const matchId = req.params.id;
  const { status } = req.body;

  const validStatuses = ['zakazana', 'uživo', 'odigrano'];

  if (!validStatuses.includes(status)) {
    return res.status(400).json({ error: 'Nevažeći status utakmice.' });
  }

  try {
    const updatedMatch = await Matches.updateMatchStatus(matchId, status);
    if (!updatedMatch) {
      return res.status(404).json({ error: 'Utakmica nije pronađena.' });
    }

    // Ako je status promijenjen u 'uživo' ili 'odigrano', ažuriraj i rezultate utakmice
    if (status === 'uživo' || status === 'odigrano') {
      await Matches.updateMatchScores(matchId);
    }

    emitMatchUpdate(matchId, { type: 'status_changed', status });
    res.json({ message: 'Status utakmice ažuriran.', match: updatedMatch });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri ažuriranju statusa utakmice.' });
  }
};


// Update goal

exports.updateGoal = async (req, res) => {
  const goalId = req.params.goal_id;
  const { goal_minute } = req.body;

  if (!goal_minute) {
    return res.status(400).json({ error: 'goal_minute je obavezno.' });
  }

  try {
    const updatedGoal = await Goals.updateGoal(goalId, goal_minute);
    if (!updatedGoal) {
      return res.status(404).json({ error: 'Gol nije pronađen.' });
    }
    res.json({ message: 'Gol ažuriran.', goal: updatedGoal });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri ažuriranju gola.' });
  }
};


// Delete goal
// 

exports.deleteGoal = async (req, res) => {
  const goalId = req.params.goal_id;

  try {
    const deletedGoal = await Goals.deleteGoal(goalId);
    if (!deletedGoal) {
      return res.status(404).json({ error: 'Gol nije pronađen.' });
    }
    await Matches.updateMatchScores(deletedGoal.match_id);
    emitMatchUpdate(deletedGoal.match_id, { type: 'goal_deleted' });
    res.json({ message: 'Gol obrisan.', goal: deletedGoal });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri brisanju gola.' });
  }
};





// Update card
exports.updateCard = async (req, res) => {
  const cardId = req.params.card_id;
  const { card_type_id, minute } = req.body;

  if (!card_type_id || !minute) {
    return res.status(400).json({ error: 'card_type_id i minute su obavezni.' });
  }

  try {
    const updatedCard = await Cards.updateCard(cardId, card_type_id, minute);
    if (!updatedCard) {
      return res.status(404).json({ error: 'Karton nije pronađen.' });
    }
    res.json({ message: 'Karton ažuriran.', card: updatedCard });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri ažuriranju kartona.' });
  }
};

// Delete card
exports.deleteCard = async (req, res) => {
  const cardId = req.params.card_id;

  try {
    const deletedCard = await Cards.deleteCard(cardId);
    if (!deletedCard) {
      return res.status(404).json({ error: 'Karton nije pronađen.' });
    }
    res.json({ message: 'Karton obrisan.', card: deletedCard });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri brisanju kartona.' });
  }
};

const Teams = require('../models/teamsModel');

exports.addTeam = async (req, res) => {
  const { team_name, category_id, year, team_photo, team_leader_name } = req.body;

  if (!team_name || !category_id || !year) {
    return res.status(400).json({ error: 'Obavezna polja nisu unesena.' });
  }

  try {
    const newTeam = await Teams.insertTeam(team_name, category_id, year, team_photo, team_leader_name);
    res.status(201).json({ message: 'Tim uspješno dodan.', team: newTeam });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dodavanju tima.' });
  }
};


exports.enrollTeamInSeason = async (req, res) => {
  const { teamId, year, categoryId, teamName, teamPhoto } = req.body;
  if (!teamId || !year || !categoryId) {
    return res.status(400).json({ error: 'teamId, year i categoryId su obavezni.' });
  }
  try {
    const record = await Teams.enrollTeamInSeason(
      parseInt(teamId), parseInt(year), parseInt(categoryId),
      teamName || null, teamPhoto || null
    );
    res.json({ message: 'Tim uspješno dodan u sezonu.', record });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dodavanju tima u sezonu.' });
  }
};

exports.getTeamsAvailableForSeason = async (req, res) => {
  const { year } = req.query;
  if (!year) {
    return res.status(400).json({ error: 'year je obavezan parametar.' });
  }
  try {
    const teams = await Teams.getTeamsAvailableForSeason(parseInt(year));
    res.json(teams);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju dostupnih timova.' });
  }
};

exports.adminLogin = async (req, res) => {
  const { username, password } = req.body;

  // Provjera jesu li username i password poslani
  if (!username || !password) {
    return res.status(400).json({ error: 'Username i password su obavezni.' });
  }

  try {
    // Dohvati admina iz baze po username-u
    const result = await pool.query('SELECT * FROM admins WHERE username = $1', [username]);
    const admin = result.rows[0];

    if (!admin) {
      // Nema takvog admina
      return res.status(401).json({ error: 'Neispravan username ili password.' });
    }

    // Usporedi poslanu lozinku s heširanom lozinkom u bazi
    const passwordMatch = await bcrypt.compare(password, admin.password_hash);

    if (!passwordMatch) {
      // Lozinke se ne poklapaju
      return res.status(401).json({ error: 'Neispravan username ili password.' });
    }

    // Generiraj JWT token
    const token = jwt.sign(
      { adminId: admin.admin_id, username: admin.username }, 
      JWT_SECRET, 
      { expiresIn: '8h' }
    );

    // Vrati token klijentu
    res.json({ message: 'Uspješna prijava', token });
  } catch (error) {
    console.error('Greška pri prijavi admina:', error);
    res.status(500).json({ error: 'Greška na serveru.' });
  }
};

exports.updateMatchCurrentMinute = async (req, res) => {
  const matchId = req.params.id;
  const { current_minute } = req.body;

  if (!matchId || isNaN(matchId)) {
    return res.status(400).json({ error: 'Nevažeći ID utakmice.' });
  }

  if (current_minute === undefined || current_minute === null || isNaN(current_minute)) {
    return res.status(400).json({ error: 'Nevažeća vrijednost current_minute.' });
  }

  if (current_minute < 0) {
    return res.status(400).json({ error: 'Current minute ne može biti negativan.' });
  }

  try {
    const updatedMatch = await Matches.updateMatchCurrentMinute(matchId, current_minute);
    if (!updatedMatch) {
      return res.status(404).json({ error: 'Utakmica nije pronađena.' });
    }

    res.json({ 
      message: 'Current minute ažuriran.',
      match_id: parseInt(matchId),
      current_minute: current_minute
    });
  } catch (err) {
    console.error('Greška pri ažuriranju current minute:', err);
    res.status(500).json({ error: 'Greška pri ažuriranju current minute.' });
  }
};

// Add these to your existing adminController.js file
const Categories = require('../models/categoriesModel');

exports.addCategory = async (req, res) => {
  const { name } = req.body;

  if (!name) {
    return res.status(400).json({ error: 'Naziv kategorije je obavezan.' });
  }

  try {
    const newCategory = await Categories.insertCategory(name);
    res.status(201).json({ message: 'Kategorija uspješno dodana.', category: newCategory });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dodavanju kategorije.' });
  }
};

exports.updateCategory = async (req, res) => {
  const categoryId = req.params.id;
  const { name } = req.body;

  if (!name) {
    return res.status(400).json({ error: 'Naziv kategorije je obavezan.' });
  }

  try {
    const updatedCategory = await Categories.updateCategory(categoryId, name);
    if (!updatedCategory) {
      return res.status(404).json({ error: 'Kategorija nije pronađena.' });
    }
    res.json({ message: 'Kategorija ažurirana.', category: updatedCategory });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri ažuriranju kategorije.' });
  }
};

exports.deleteCategory = async (req, res) => {
  const categoryId = req.params.id;

  try {
    const deletedCategory = await Categories.deleteCategory(categoryId);
    if (!deletedCategory) {
      return res.status(404).json({ error: 'Kategorija nije pronađena.' });
    }
    res.json({ message: 'Kategorija obrisana.', category: deletedCategory });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri brisanju kategorije.' });
  }
};

exports.getCategories = async (req, res) => {
  try {
    const categories = await Categories.getAllCategories();
    res.json(categories);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju kategorija.' });
  }
};

// Add this import at the top with your other imports
const Rounds = require('../models/roundsModel');

// Add these functions to your existing adminController.js

exports.addRound = async (req, res) => {
  const { round_name } = req.body;

  if (!round_name) {
    return res.status(400).json({ error: 'Naziv runde je obavezan.' });
  }

  try {
    const newRound = await Rounds.insertRound(round_name);
    res.status(201).json({ message: 'Runda uspješno dodana.', round: newRound });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dodavanju runde.' });
  }
};

exports.updateRound = async (req, res) => {
  const roundId = req.params.id;
  const { round_name } = req.body;

  if (!round_name) {
    return res.status(400).json({ error: 'Naziv runde je obavezan.' });
  }

  try {
    const updatedRound = await Rounds.updateRound(roundId, round_name);
    if (!updatedRound) {
      return res.status(404).json({ error: 'Runda nije pronađena.' });
    }
    res.json({ message: 'Runda ažurirana.', round: updatedRound });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri ažuriranju runde.' });
  }
};

exports.deleteRound = async (req, res) => {
  const roundId = req.params.id;

  try {
    const deletedRound = await Rounds.deleteRound(roundId);
    if (!deletedRound) {
      return res.status(404).json({ error: 'Runda nije pronađena.' });
    }
    res.json({ message: 'Runda obrisana.', round: deletedRound });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri brisanju runde.' });
  }
};

exports.getRounds = async (req, res) => {
  try {
    const rounds = await Rounds.getAllRounds();
    res.json(rounds);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju rundi.' });
  }
};
const Sponsors = require('../models/sponsorsModel');

// Add these functions to your existing adminController.js:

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

exports.addSponsor = async (req, res) => {
  try {
    const { name, logo_url, tier, year } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'Ime sponzora je obavezno.' });
    }

    const newSponsor = await Sponsors.insertSponsor(name, logo_url || null, tier || 'bronze', year || null);
    res.status(201).json(newSponsor);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dodavanju sponzora.' });
  }
};

exports.updateSponsor = async (req, res) => {
  try {
    const sponsorId = req.params.id;
    const { name, logo_url, tier, year } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'Ime sponzora je obavezno.' });
    }

    const updatedSponsor = await Sponsors.updateSponsor(sponsorId, name, logo_url || null, tier, year || null);
    
    if (!updatedSponsor) {
      return res.status(404).json({ error: 'Sponzor nije pronađen.' });
    }

    res.json(updatedSponsor);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri ažuriranju sponzora.' });
  }
};

exports.deleteSponsor = async (req, res) => {
  try {
    const sponsorId = req.params.id;
    const deletedSponsor = await Sponsors.deleteSponsor(sponsorId);
    
    if (!deletedSponsor) {
      return res.status(404).json({ error: 'Sponzor nije pronađen.' });
    }

    res.json({ message: 'Sponzor je uspješno obrisan.', sponsor: deletedSponsor });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri brisanju sponzora.' });
  }
};

exports.updateTeam = async (req, res) => {
  const teamId = req.params.id;
  const { team_name, category_id, year, team_photo, team_leader_name } = req.body;

  if (!team_name || !category_id || !year) {
    return res.status(400).json({ error: 'Obavezna polja nisu unesena.' });
  }

  try {
    const updatedTeam = await Teams.updateTeam(teamId, team_name, category_id, year, team_photo, team_leader_name);
    if (!updatedTeam) {
      return res.status(404).json({ error: 'Tim nije pronađen.' });
    }
    res.json({ message: 'Tim ažuriran.', team: updatedTeam });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri ažuriranju tima.' });
  }
};

// Replace the existing deleteTeam function with this corrected version
// Replace the existing deleteTeam function with this corrected version
exports.deleteTeam = async (req, res) => {
  const teamId = req.params.id;

  try {
    // Start a transaction to ensure all deletions happen together
    await pool.query('BEGIN');

    // First, get all player IDs for this team using the junction table
    const playersResult = await pool.query(`
      SELECT p.player_id 
      FROM players p 
      JOIN player_teams pt ON p.player_id = pt.player_id 
      WHERE pt.team_id = $1
    `, [teamId]);
    
    const playerIds = playersResult.rows.map(row => row.player_id);

    // Delete related data in the correct order to avoid foreign key constraints
    
    // 1. Delete goals by players from this team
    if (playerIds.length > 0) {
      await pool.query(`
        DELETE FROM goals 
        WHERE player_id = ANY($1)
      `, [playerIds]);

      // 2. Delete cards for players from this team
      await pool.query(`
        DELETE FROM cards 
        WHERE player_id = ANY($1)
      `, [playerIds]);

      // 3. Delete match_players entries for this team's players
      await pool.query(`
        DELETE FROM match_players 
        WHERE player_id = ANY($1)
      `, [playerIds]);
    }

    // 4. Delete player_teams relationships
    await pool.query('DELETE FROM player_teams WHERE team_id = $1', [teamId]);

    // 5. Delete players that belonged to this team (only if they don't belong to other teams)
    if (playerIds.length > 0) {
      await pool.query(`
        DELETE FROM players 
        WHERE player_id = ANY($1)
        AND player_id NOT IN (
          SELECT DISTINCT player_id FROM player_teams WHERE team_id != $2
        )
      `, [playerIds, teamId]);
    }

    // 6. Delete match_teams relationships
    await pool.query('DELETE FROM match_teams WHERE team_id = $1', [teamId]);

    // 6a. Delete tournament_entries
    await pool.query('DELETE FROM tournament_entries WHERE team_id = $1', [teamId]);

    // 6b. Clear team from bracket_slots — nullify team, reset status to pending
    await pool.query(
      `UPDATE bracket_slots
       SET team_id = NULL,
           status  = CASE WHEN status = 'bye_done' THEN 'bye' ELSE 'pending' END
       WHERE team_id = $1`,
      [teamId]
    );

    // 7. Finally, delete the team itself
    const result = await pool.query(
      'DELETE FROM teams WHERE team_id = $1 RETURNING *',
      [teamId]
    );

    if (result.rows.length === 0) {
      await pool.query('ROLLBACK');
      return res.status(404).json({ error: 'Tim nije pronađen.' });
    }

    // Commit the transaction
    await pool.query('COMMIT');

    res.json({ message: 'Tim obrisan.', team: result.rows[0] });
  } catch (err) {
    // Rollback the transaction in case of error
    await pool.query('ROLLBACK');
    console.error('Error deleting team:', err);
    res.status(500).json({ error: 'Greška pri brisanju tima.' });
  }
};

// Add this to your existing adminController.js file
const News = require('../models/newsModel');

// Get all news for admin
exports.getNews = async (req, res) => {
  try {
    const year = req.query.year ? parseInt(req.query.year) : null;
    const news = await News.getAllNews(year);
    res.json(news);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju vijesti.' });
  }
};

// Add news
// Replace your addNews function with this:
// Add news - Fixed to pass parameters correctly
exports.addNews = async (req, res) => {
  try {
    const { title, content, description, author, image, year, show_in_slideshow } = req.body;

    if (!title || !content || !author) {
      return res.status(400).json({ error: 'Naslov, sadržaj i autor su obavezni.' });
    }

    const newNews = await News.addNews(title, content, description || '', image || '', author, year || null, show_in_slideshow !== false);
    res.status(201).json({ message: 'Vijest uspješno dodana.', news: newNews });
  } catch (err) {
    console.error('Error in addNews:', err);
    res.status(500).json({ error: 'Greška pri dodavanju vijesti.' });
  }
};


// Update news
exports.updateNews = async (req, res) => {
  const newsId = req.params.id;
  const { title, content, description, author, image, show_in_slideshow } = req.body;
  if (!title || !content || !author) {
    return res.status(400).json({ error: 'Naslov, sadržaj i autor su obavezni.' });
  }
  try {
    const updated = await News.updateNews(newsId, { title, content, description, author, image, show_in_slideshow });
    if (!updated) return res.status(404).json({ error: 'Vijest nije pronađena.' });
    res.json({ message: 'Vijest ažurirana.', news: updated });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri ažuriranju vijesti.' });
  }
};

// Delete news
exports.deleteNews = async (req, res) => {
  const newsId = req.params.id;

  try {
    const deletedNews = await News.deleteNews(newsId);
    if (!deletedNews) {
      return res.status(404).json({ error: 'Vijest nije pronađena.' });
    }
    res.json({ message: 'Vijest obrisana.', news: deletedNews });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri brisanju vijesti.' });
  }
};

// Upload endpoint
// Upload endpoint with enhanced debugging
/*komentar 7.9
exports.uploadImage = async (req, res) => {
  try {
    console.log('=== UPLOAD DEBUG START ===');
    console.log('Request body:', req.body);
    console.log('Request file:', req.file);
    
    const folder = req.body.folder || 'general';
    const originalPath = req.file.path;
    const filename = req.file.filename;
    
    console.log('Folder:', folder);
    console.log('Original path:', originalPath);
    console.log('Filename:', filename);
    console.log('__dirname:', __dirname);
    
    // Create the target folder in uploads2 instead of public
    const targetDir = path.join(__dirname, '../uploads2', folder);
    console.log('Target directory:', targetDir);
    
    if (!fs.existsSync(targetDir)) {
      console.log('Creating target directory...');
      fs.mkdirSync(targetDir, { recursive: true });
      console.log('Target directory created');
    } else {
      console.log('Target directory already exists');
    }
    
    // Move file to correct folder
    const targetPath = path.join(targetDir, filename);
    console.log('Target path:', targetPath);
    
    // Check if original file exists before moving
    if (!fs.existsSync(originalPath)) {
      console.error('Original file does not exist:', originalPath);
      return res.status(500).json({ error: 'Original file not found' });
    }
    
    console.log('Moving file from', originalPath, 'to', targetPath);
    fs.renameSync(originalPath, targetPath);
    
    // Verify the file was moved successfully
    if (fs.existsSync(targetPath)) {
      console.log('File moved successfully');
    } else {
      console.error('File was not moved successfully');
      return res.status(500).json({ error: 'File move failed' });
    }
    
    const imagePath = `/${folder}/${filename}`;
    console.log('Final image path:', imagePath);
    
    // List files in target directory for debugging
    const filesInDir = fs.readdirSync(targetDir);
    console.log('Files in target directory:', filesInDir);
    
    console.log('=== UPLOAD DEBUG END ===');
    
    res.json({ 
      message: 'Image uploaded successfully',
      imagePath: imagePath 
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: 'Failed to upload image' });
  }
};

*/
// Upload endpoint with Cloudinary
exports.uploadImage = async (req, res) => {
  try {
    console.log('=== CLOUDINARY UPLOAD DEBUG START ===');
    
    const folder = req.body.folder || 'general';
    
    // Map folder names for better organization
    const folderMapping = {
      'team-photos': 'team_photos',
      'sponsors-photos': 'sponsor_photos',
      'news-images': 'news_images',
      'tournament-logos': 'tournament_logos',
      'general': 'general'
    };
    
    const cloudinaryFolder = `turnir_podstrana/${folderMapping[folder] || 'general'}`;
    
    console.log('Uploading to folder:', cloudinaryFolder);
    
    // Upload to Cloudinary using buffer
    const uploadResult = await new Promise((resolve, reject) => {
      cloudinary.uploader.upload_stream(
        {
          folder: cloudinaryFolder,
          resource_type: 'image',
          transformation: [
            { quality: 'auto' }
          ]
        },
        (error, result) => {
          if (error) {
            console.error('Cloudinary upload error:', error);
            reject(error);
          } else {
            resolve(result);
          }
        }
      ).end(req.file.buffer);
    });
    
    console.log('Cloudinary upload successful:', uploadResult.secure_url);
    console.log('=== CLOUDINARY UPLOAD DEBUG END ===');
    
    res.json({ 
      message: 'Image uploaded successfully',
      imagePath: uploadResult.secure_url
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: 'Failed to upload image' });
  }
};

// Export the upload middleware
exports.uploadMiddleware = upload.single('image');
exports.getBracket = async (req, res) => {
  const categoryId = req.params.categoryId;
  try {
    const query = 'SELECT * FROM simple_brackets WHERE category_id = $1 LIMIT 1';
    const result = await pool.query(query, [categoryId]);
    
    if (result.rows.length === 0) {
      return res.json({ bracket_data: [] });
    }
    
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error fetching bracket:', err);
    res.status(500).json({ error: 'Failed to fetch bracket' });
  }
};

// Save entire bracket
exports.saveBracket = async (req, res) => {
  try {
    const { category_id, bracket_name, bracket_data } = req.body;
    
    // Check if bracket exists
    const existingQuery = 'SELECT bracket_id FROM simple_brackets WHERE category_id = $1';
    const existing = await pool.query(existingQuery, [category_id]);
    
    if (existing.rows.length > 0) {
      // Update existing bracket
      const updateQuery = 'UPDATE simple_brackets SET bracket_name = $1, bracket_data = $2 WHERE category_id = $3';
      await pool.query(updateQuery, [bracket_name, JSON.stringify(bracket_data), category_id]);
    } else {
      // Create new bracket
      const insertQuery = 'INSERT INTO simple_brackets (category_id, bracket_name, bracket_data) VALUES ($1, $2, $3)';
      await pool.query(insertQuery, [category_id, bracket_name, JSON.stringify(bracket_data)]);
    }
    
    res.json({ message: 'Bracket saved successfully' });
  } catch (err) {
    console.error('Error saving bracket:', err);
    res.status(500).json({ error: 'Failed to save bracket' });
  }
};

// Update single match in bracket
exports.updateBracketMatch = async (req, res) => {
  try {
    const { category_id, match_data } = req.body;
    
    // Get current bracket
    const getQuery = 'SELECT bracket_data FROM simple_brackets WHERE category_id = $1';
    const result = await pool.query(getQuery, [category_id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Bracket not found' });
    }
    
    let bracketData = JSON.parse(result.rows[0].bracket_data);
    
    // Find and update the specific match
    const matchIndex = bracketData.findIndex(match => 
      match.position_1 === match_data.position_1 && 
      match.position_2 === match_data.position_2 && 
      match.round === match_data.round
    );
    
    if (matchIndex !== -1) {
      bracketData[matchIndex] = match_data;
    } else {
      // If match doesn't exist, add it
      bracketData.push(match_data);
    }
    
    // Update the bracket
    const updateQuery = 'UPDATE simple_brackets SET bracket_data = $1 WHERE category_id = $2';
    await pool.query(updateQuery, [JSON.stringify(bracketData), category_id]);
    
    res.json({ message: 'Match updated successfully' });
  } catch (err) {
    console.error('Error updating bracket match:', err);
    res.status(500).json({ error: 'Failed to update match' });
  }
};


exports.deleteMatch = async (req, res) => {
  const matchId = req.params.id;

  try {
    const deletedMatch = await Matches.deleteMatch(matchId);
    if (!deletedMatch) {
      return res.status(404).json({ error: 'Match not found' });
    }
    res.json({ message: 'Match deleted successfully', match: deletedMatch });
  } catch (err) {
    console.error('Error deleting match:', err);
    res.status(500).json({ error: 'Failed to delete match' });
  }
};

// Dodaj ove dvije funkcije u adminController.js:

exports.getGoals = async (req, res) => {
  const matchId = req.query.match_id;

  if (!matchId) {
    return res.status(400).json({ error: 'match_id je obavezan parametar.' });
  }

  try {
    const goals = await Goals.getGoalsByMatch(matchId);
    res.json(goals);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju golova.' });
  }
};



exports.getCards = async (req, res) => {
  const matchId = req.query.match_id;

  if (!matchId) {
    return res.status(400).json({ error: 'match_id je obavezan parametar.' });
  }

  try {
    const cards = await Cards.getCardsByMatch(matchId);
    res.json(cards);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju kartona.' });
  }
};

exports.verifyToken = async (req, res) => {
  try {
    // If we reach here, the authenticateAdmin middleware has already verified the token
    res.json({ 
      valid: true, 
      admin: { 
        admin_id: req.admin?.id || 1, 
        username: req.admin?.username || 'admin' 
      } 
    });
  } catch (err) {
    console.error('Token verification error:', err);
    res.status(401).json({ valid: false, error: 'Invalid token' });
  }
};


// Add penalty scores — also fixes winner_yn and bracket advancement
exports.addPenaltyScores = async (req, res) => {
  const matchId = req.params.id;
  const { penalty_home, penalty_away } = req.body;

  if (penalty_home === undefined || penalty_away === undefined) {
    return res.status(400).json({ error: 'Penalty scores are required.' });
  }

  try {
    const updatedMatch = await Matches.updatePenaltyScores(matchId, penalty_home, penalty_away);
    if (!updatedMatch) {
      return res.status(404).json({ error: 'Match not found.' });
    }

    const BracketModel = require('../models/bracketModel');
    await BracketModel.forceReadvanceWinner(matchId);

    res.json({ message: 'Penalty scores updated successfully', match: updatedMatch });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update penalty scores' });
  }
};

// Clear penalty scores
exports.clearPenaltyScores = async (req, res) => {
  const matchId = req.params.id;

  try {
    const updatedMatch = await Matches.clearPenaltyScores(matchId);
    if (!updatedMatch) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    res.json({ message: 'Penalty scores cleared successfully', match: updatedMatch });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to clear penalty scores' });
  }
};

exports.addGoal = async (req, res) => {
  const { match_id, player_id, goal_minute, is_own_goal, team_id } = req.body;

  if (!match_id || !goal_minute) {
    return res.status(400).json({ error: 'match_id i goal_minute su obavezni.' });
  }

  // Za regularne golove player_id je obavezan
  if (!is_own_goal && !player_id) {
    return res.status(400).json({ error: 'player_id je obavezan za regularne golove.' });
  }

  // Za autogolove team_id je obavezan
  if (is_own_goal && !team_id) {
    return res.status(400).json({ error: 'team_id je obavezan za autogolove.' });
  }

  try {
    const newGoal = await Goals.insertGoal(
      match_id,
      is_own_goal ? null : player_id,
      goal_minute,
      is_own_goal || false,
      is_own_goal ? team_id : null
    );

    await Matches.updateMatchScores(match_id);
    emitMatchUpdate(match_id, { type: 'goal_added' });

    res.status(201).json({ message: 'Gol uspješno dodan.', goal: newGoal });
  } catch (err) {
    console.error("❌ Greška:", err);
    res.status(500).json({ error: err.message });
  }
};


// Funkcija za kreiranje dummy igrača za sve postojeće timove
exports.createDummyPlayersForAllTeams = async (req, res) => {
  try {
    const teams = await pool.query('SELECT team_id, year FROM teams');

    for (const team of teams.rows) {
      const existingDummy = await pool.query(
        `SELECT p.player_id
         FROM players p
         JOIN player_teams pt ON p.player_id = pt.player_id
         WHERE pt.team_id = $1 AND p.is_dummy_player = TRUE AND (pt.year = $2 OR pt.year IS NULL)`,
        [team.team_id, team.year]
      );

      if (existingDummy.rows.length === 0) {
        await Players.createDummyPlayer(team.team_id, team.year);
      }
    }

    res.json({ message: 'Dummy igrači kreirani za sve timove' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri kreiranju dummy igrača' });
  }
};

exports.getPlayersByTeamAdmin = async (req, res) => {
  const teamId = req.params.team_id;
  const year = req.query.year ? parseInt(req.query.year) : null;
  try {
    const players = await Players.getPlayersByTeamAdmin(teamId, year);
    res.json(players);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju igrača tima.' });
  }
};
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
exports.getCardStatistics = async (req, res) => {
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
    
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching card statistics:', error);
    res.status(500).json({ error: 'Greška pri dohvaćanju statistika kartona.' });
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

exports.addTournament = async (req, res) => {
  const { year, name, start_date, end_date, status } = req.body;
  if (!year || !name) {
    return res.status(400).json({ error: 'year i name su obavezni.' });
  }
  try {
    const tournament = await Tournament.insertTournament(year, name, start_date, end_date, status);
    res.status(201).json({ message: 'Turnir uspješno kreiran.', tournament });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri kreiranju turnira.' });
  }
};

exports.updateTournament = async (req, res) => {
  const year = req.params.year;
  const { name, start_date, end_date, status, logo_url, reg_seniori, reg_mladi, reg_veterani, about_image_url } = req.body;
  try {
    const tournament = await Tournament.updateTournament(
      year, name, start_date, end_date, status, logo_url,
      reg_seniori, reg_mladi, reg_veterani, about_image_url
    );
    if (!tournament) return res.status(404).json({ error: 'Turnir nije pronađen.' });
    res.json({ message: 'Turnir ažuriran.', tournament });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri ažuriranju turnira.' });
  }
};

exports.deleteTournament = async (req, res) => {
  const year = req.params.year;
  try {
    const tournament = await Tournament.deleteTournament(year);
    if (!tournament) return res.status(404).json({ error: 'Turnir nije pronađen.' });
    res.json({ message: 'Turnir obrisan.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri brisanju turnira.' });
  }
};

const Bracket = require('../models/bracketModel');

// Create empty bracket structure
exports.createBracketStructure = async (req, res) => {
  const { tournament_year, category_id, team_count } = req.body;
  if (!tournament_year || !category_id || !team_count) {
    return res.status(400).json({ error: 'tournament_year, category_id i team_count su obavezni.' });
  }
  try {
    const result = await Bracket.createStructure(tournament_year, category_id, parseInt(team_count));
    res.status(201).json({ message: 'Struktura kostura kreirana.', ...result });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri kreiranju strukture kostura.' });
  }
};

// Assign an existing match to a bracket cell (slot)
exports.assignMatchToCell = async (req, res) => {
  const { slot_id, match_id } = req.body;
  if (!slot_id || !match_id) {
    return res.status(400).json({ error: 'slot_id i match_id su obavezni.' });
  }
  try {
    await Bracket.assignMatchToCell(slot_id, match_id);
    res.json({ message: 'Utakmica dodijeljena ćeliji.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dodjeli utakmice: ' + err.message });
  }
};

// Get bracket for admin display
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

// Sync all finished matches → advance winners that were missed
exports.syncBracket = async (req, res) => {
  const { year, category_id } = req.query;
  if (!year || !category_id) {
    return res.status(400).json({ error: 'year i category_id su obavezni.' });
  }
  try {
    const result = await Bracket.syncAllFinishedMatches(year, category_id);
    res.json({ message: `Sinkronizacija završena. Napredovalo ${result.synced} utakmica.`, ...result });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri sinkronizaciji.' });
  }
};

// Get unassigned matches (not yet in any bracket cell)
exports.getUnassignedMatches = async (req, res) => {
  const { year, category_id } = req.query;
  if (!year || !category_id) {
    return res.status(400).json({ error: 'year i category_id su obavezni.' });
  }
  try {
    const matches = await Bracket.getUnassignedMatches(year, category_id);
    res.json(matches);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dohvaćanju utakmica.' });
  }
};

// Toggle a round-1 cell between normal and bye
exports.toggleByeCell = async (req, res) => {
  const { slot_id_a } = req.body;
  if (!slot_id_a) {
    return res.status(400).json({ error: 'slot_id_a je obavezan.' });
  }
  try {
    const result = await Bracket.toggleByeCell(slot_id_a);
    res.json({ message: result.is_bye ? 'Ćelija označena kao slobodan prolaz.' : 'Slobodan prolaz uklonjen.', ...result });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška: ' + err.message });
  }
};

exports.clearMatchFromCell = async (req, res) => {
  const { slot_id } = req.body;
  if (!slot_id) return res.status(400).json({ error: 'slot_id je obavezan.' });
  try {
    await Bracket.clearMatchFromCell(slot_id);
    res.json({ message: 'Utakmica uklonjena iz ćelije.' });
  } catch (err) {
    res.status(500).json({ error: 'Greška: ' + err.message });
  }
};

exports.clearTeamFromSlot = async (req, res) => {
  const { slot_id } = req.body;
  if (!slot_id) return res.status(400).json({ error: 'slot_id je obavezan.' });
  try {
    await Bracket.clearTeamFromSlot(slot_id);
    res.json({ message: 'Ekipa uklonjena iz slota.' });
  } catch (err) {
    res.status(500).json({ error: 'Greška: ' + err.message });
  }
};

// Assign a single team directly to a bracket slot (for bye teams or direct entries)
exports.assignTeamToSlot = async (req, res) => {
  const { slot_id, team_id } = req.body;
  if (!slot_id || !team_id) {
    return res.status(400).json({ error: 'slot_id i team_id su obavezni.' });
  }
  try {
    const result = await Bracket.assignTeamToSlot(slot_id, team_id);
    res.json({ message: 'Tim dodijeljen slotu.', ...result });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška pri dodjeli tima: ' + err.message });
  }
};

exports.slotWalkover = async (req, res) => {
  const { slot_id_a, loser_team_id } = req.body;
  if (!slot_id_a || !loser_team_id) {
    return res.status(400).json({ error: 'slot_id_a i loser_team_id su obavezni.' });
  }
  try {
    const result = await Bracket.slotWalkover(slot_id_a, loser_team_id);
    res.json({ message: 'Predaja evidentirana iz kostura.', ...result });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška: ' + err.message });
  }
};

// Link a preliminary-round cell's winner to a chosen main-bracket cell
exports.linkPrelimCell = async (req, res) => {
  const { prelim_slot_id, target_slot_id } = req.body;
  if (!prelim_slot_id || !target_slot_id) {
    return res.status(400).json({ error: 'prelim_slot_id i target_slot_id su obavezni.' });
  }
  try {
    const result = await Bracket.linkPrelimCell(prelim_slot_id, target_slot_id);
    res.json({ message: 'Pretkolo povezano s ćelijom prvog kola.', ...result });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška: ' + err.message });
  }
};

exports.unlinkPrelimCell = async (req, res) => {
  const { prelim_slot_id } = req.body;
  if (!prelim_slot_id) {
    return res.status(400).json({ error: 'prelim_slot_id je obavezan.' });
  }
  try {
    const result = await Bracket.unlinkPrelimCell(prelim_slot_id);
    res.json({ message: 'Veza uklonjena.', ...result });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška: ' + err.message });
  }
};

exports.getAwards = async (req, res) => {
  const { category_id, year } = req.query;
  if (!year) return res.status(400).json({ error: 'year is required' });
  try {
    let query, params;
    if (category_id) {
      query = `SELECT sa.award_type, sa.player_id, sa.category_id, sa.year,
                      p.first_name, p.last_name
               FROM season_awards sa
               JOIN players p ON p.player_id = sa.player_id
               WHERE sa.category_id = $1 AND sa.year = $2`;
      params = [category_id, year];
    } else {
      query = `SELECT sa.award_type, sa.player_id, sa.category_id, sa.year,
                      p.first_name, p.last_name
               FROM season_awards sa
               JOIN players p ON p.player_id = sa.player_id
               WHERE sa.year = $1`;
      params = [year];
    }
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
};

exports.setAward = async (req, res) => {
  const { category_id, year, award_type, player_id } = req.body;
  if (!category_id || !year || !award_type) {
    return res.status(400).json({ error: 'category_id, year i award_type su obavezni' });
  }
  try {
    if (player_id === null || player_id === undefined || player_id === '') {
      await pool.query(
        `DELETE FROM season_awards WHERE category_id = $1 AND year = $2 AND award_type = $3`,
        [category_id, year, award_type]
      );
    } else {
      await pool.query(`
        INSERT INTO season_awards (player_id, category_id, year, award_type)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (category_id, year, award_type)
        DO UPDATE SET player_id = EXCLUDED.player_id
      `, [player_id, category_id, year, award_type]);
    }
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
};

exports.getPlayersByCategory = async (req, res) => {
  const { category_id, year } = req.query;
  if (!category_id || !year) return res.status(400).json({ error: 'category_id i year su obavezni' });
  try {
    const result = await pool.query(`
      SELECT DISTINCT p.player_id, p.first_name, p.last_name,
             COALESCE(ts.team_name, t.team_name) AS team_name
      FROM players p
      JOIN player_teams pt ON pt.player_id = p.player_id AND pt.year = $2
      JOIN teams t ON t.team_id = pt.team_id
      LEFT JOIN team_seasons ts ON ts.team_id = t.team_id AND ts.year = $2
      WHERE (ts.category_id = $1 OR (ts.category_id IS NULL AND t.category_id = $1))
        AND (p.is_dummy_player = FALSE OR p.is_dummy_player IS NULL)
      ORDER BY p.last_name, p.first_name
    `, [category_id, year]);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
};

exports.getHallOfFameAdmin = async (req, res) => {
  const { year } = req.query;
  try {
    let query, params;
    if (year) {
      query = `SELECT hof.year, hof.category_id, hof.team_id, hof.winner_name, c.name AS category_name
               FROM hall_of_fame hof
               JOIN categories c ON c.category_id = hof.category_id
               WHERE hof.year = $1 ORDER BY hof.category_id`;
      params = [year];
    } else {
      query = `SELECT hof.year, hof.category_id, hof.team_id, hof.winner_name, c.name AS category_name
               FROM hall_of_fame hof
               JOIN categories c ON c.category_id = hof.category_id
               ORDER BY hof.year DESC, hof.category_id`;
      params = [];
    }
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
};

exports.upsertHallOfFame = async (req, res) => {
  const { year, category_id, team_id, winner_name } = req.body;
  if (!year || !category_id || !winner_name) {
    return res.status(400).json({ error: 'year, category_id i winner_name su obavezni' });
  }
  try {
    await pool.query(`
      INSERT INTO hall_of_fame (year, category_id, team_id, winner_name)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (year, category_id)
      DO UPDATE SET team_id = EXCLUDED.team_id, winner_name = EXCLUDED.winner_name
    `, [year, category_id, team_id || null, winner_name]);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
};

exports.deleteHallOfFame = async (req, res) => {
  const { year, category_id } = req.params;
  try {
    await pool.query(
      `DELETE FROM hall_of_fame WHERE year = $1 AND category_id = $2`,
      [year, category_id]
    );
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
};

exports.getTopScorersByCategory = async (req, res) => {
  const { category_id, year } = req.query;
  if (!category_id) return res.status(400).json({ error: 'category_id is required' });
  try {
    const scorers = await Goals.getTopScorersByCategory(
      parseInt(category_id),
      year ? parseInt(year) : null
    );
    res.json(scorers);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška: ' + err.message });
  }
};

exports.updateScorerTiebreaks = async (req, res) => {
  const { category_id, year, rankings } = req.body;
  if (!category_id || !year || !Array.isArray(rankings)) {
    return res.status(400).json({ error: 'category_id, year i rankings su obavezni' });
  }
  try {
    await Goals.upsertScorerTiebreaks(parseInt(category_id), parseInt(year), rankings);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Greška: ' + err.message });
  }
};


