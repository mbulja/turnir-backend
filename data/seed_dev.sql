-- ============================================================
-- PODSTRANA KICKOFF TRACKER — DEV SEED (2025 sezona)
-- Pokreni ovo u SQL editoru novog Supabase dev projekta
-- NAKON što si pokrenuo sve CREATE TABLE naredbe
-- ============================================================

-- 1. CATEGORIES
INSERT INTO categories (name) VALUES
  ('Seniori'),
  ('Veterani'),
  ('Mlade nade'),
  ('Branitelji');
-- category_id: 1=Seniori, 2=Veterani, 3=Mlade nade, 4=Branitelji

-- 2. CARD TYPES
INSERT INTO card_types (name) VALUES
  ('Žuti karton'),
  ('Crveni karton');
-- card_type_id: 1=žuti, 2=crveni

-- 3. ROUNDS
INSERT INTO rounds (round_name) VALUES
  ('16. finale'),
  ('Osmina finala'),
  ('Četvrtfinale'),
  ('Polufinale'),
  ('Finale');
-- round_id: 1..5

-- 4. TOURNAMENT 2025
INSERT INTO tournaments (year, name, start_date, end_date, status)
VALUES (2025, 'Podstrana Kickoff 2025', '2025-07-05', '2025-07-06', 'completed');

-- 5. SPONSORS
INSERT INTO sponsors (name, logo_url, tier) VALUES
  ('Konzum', 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b0/Konzum_logo.svg/320px-Konzum_logo.svg.png', 'gold'),
  ('Pliva', 'https://placeholder.co/200x80', 'silver'),
  ('Dalmatinka', 'https://placeholder.co/200x80', 'bronze');

-- 6. TOURNAMENT SPONSORS
INSERT INTO tournament_sponsors (year, sponsor_id, tournament_year) VALUES
  (2025, 1, 2025),
  (2025, 2, 2025),
  (2025, 3, 2025);

-- 7. TEAMS — Seniori (category_id=1), 16 timova za dev (produkcija ima 64)
INSERT INTO teams (year, category_id, team_name) VALUES
  (2025, 1, 'NK Podstrana'),
  (2025, 1, 'NK Strožanac'),
  (2025, 1, 'NK Stobreč'),
  (2025, 1, 'NK Žrnovnica'),
  (2025, 1, 'NK Dugi Rat'),
  (2025, 1, 'NK Omiš'),
  (2025, 1, 'NK Jesenice'),
  (2025, 1, 'NK Tugare'),
  (2025, 1, 'NK Sitno'),
  (2025, 1, 'NK Krušvar'),
  (2025, 1, 'NK Klis'),
  (2025, 1, 'NK Solin'),
  (2025, 1, 'NK Prugovo'),
  (2025, 1, 'NK Gornji Dolac'),
  (2025, 1, 'NK Zvečanje'),
  (2025, 1, 'NK Srinjine');
-- team_id će biti 1-16

-- Veterani (category_id=2), 8 timova
INSERT INTO teams (year, category_id, team_name) VALUES
  (2025, 2, 'Veterani Podstrana'),
  (2025, 2, 'Veterani Stobreč'),
  (2025, 2, 'Veterani Omiš'),
  (2025, 2, 'Veterani Dugi Rat'),
  (2025, 2, 'Veterani Solin'),
  (2025, 2, 'Veterani Klis'),
  (2025, 2, 'Veterani Žrnovnica'),
  (2025, 2, 'Veterani Strožanac');
-- team_id će biti 17-24

-- Mlade nade (category_id=3), 8 timova
INSERT INTO teams (year, category_id, team_name) VALUES
  (2025, 3, 'Podmladak Podstrana'),
  (2025, 3, 'Podmladak Stobreč'),
  (2025, 3, 'Podmladak Omiš'),
  (2025, 3, 'Podmladak Dugi Rat'),
  (2025, 3, 'Podmladak Solin'),
  (2025, 3, 'Podmladak Klis'),
  (2025, 3, 'Podmladak Žrnovnica'),
  (2025, 3, 'Podmladak Strožanac');
-- team_id će biti 25-32

-- Branitelji (category_id=4), 4 tima
INSERT INTO teams (year, category_id, team_name) VALUES
  (2025, 4, 'Branitelji Podstrana'),
  (2025, 4, 'Branitelji Omiš'),
  (2025, 4, 'Branitelji Split'),
  (2025, 4, 'Branitelji Solin');
-- team_id će biti 33-36

-- 8. TOURNAMENT ENTRIES (timovi prijavljeni za turnir)
INSERT INTO tournament_entries (tournament_year, team_id, category_id)
SELECT 2025, team_id, category_id FROM teams WHERE year = 2025;

-- 9. PLAYERS — nekoliko igrača po timu (samo za NK Podstrana i NK Strožanac kao primjer)
INSERT INTO players (first_name, last_name, birth_date) VALUES
  ('Ante',    'Marić',    '1992-03-15'),
  ('Ivan',    'Perić',    '1994-07-22'),
  ('Marko',   'Jurić',    '1990-11-08'),
  ('Luka',    'Pavlović', '1996-04-30'),
  ('Tomislav','Kovač',    '1993-09-12'),
  ('Nikola',  'Barić',    '1991-06-17'),
  ('Josip',   'Vukić',    '1995-01-25'),
  ('Mario',   'Stipić',   '1997-08-03'),
  ('Krešimir','Knežević', '1989-12-19'),
  ('Darko',   'Praljak',  '1998-05-07'),
  -- NK Strožanac igrači
  ('Stjepan', 'Dragić',   '1993-02-14'),
  ('Bruno',   'Latinović','1995-10-28'),
  ('Petar',   'Ramljak',  '1991-07-09'),
  ('Dario',   'Čulina',   '1996-03-21'),
  ('Zvonko',  'Milas',    '1990-09-16');

-- Povežimo igrače s timovima (player_teams)
-- NK Podstrana (team_id=1): igrači 1-10
INSERT INTO player_teams (player_id, team_id) VALUES
  (1,1),(2,1),(3,1),(4,1),(5,1),(6,1),(7,1),(8,1),(9,1),(10,1);
-- NK Strožanac (team_id=2): igrači 11-15
INSERT INTO player_teams (player_id, team_id) VALUES
  (11,2),(12,2),(13,2),(14,2),(15,2);

-- 10. MATCHES — simuliramo quarterfinal + semifinal + finale za Seniore
-- Četvrtfinale (round_id=3), sve odigrane, tournament_year=2025
INSERT INTO matches (year, round_id, match_date, match_time, status, category_id, duration, current_minute, tournament_year) VALUES
  (2025, 3, '2025-07-05', '09:00', 'odigrano', 1, 25, 25, 2025), -- QF1
  (2025, 3, '2025-07-05', '09:30', 'odigrano', 1, 25, 25, 2025), -- QF2
  (2025, 3, '2025-07-05', '10:00', 'odigrano', 1, 25, 25, 2025), -- QF3
  (2025, 3, '2025-07-05', '10:30', 'odigrano', 1, 25, 25, 2025), -- QF4
  -- Polufinale (round_id=4)
  (2025, 4, '2025-07-05', '14:00', 'odigrano', 1, 25, 25, 2025), -- SF1
  (2025, 4, '2025-07-05', '14:30', 'odigrano', 1, 25, 25, 2025), -- SF2
  -- Finale (round_id=5)
  (2025, 5, '2025-07-06', '17:00', 'odigrano', 1, 25, 25, 2025); -- Final
-- match_id će biti 1-7

-- Dodaj timove u utakmice (match_teams)
-- QF1: NK Podstrana (1) vs NK Stobreč (3)
INSERT INTO match_teams (match_id, team_id, score, winner_yn, team_order) VALUES
  (1, 1, 3, true,  1),
  (1, 3, 1, false, 2);
-- QF2: NK Strožanac (2) vs NK Žrnovnica (4)
INSERT INTO match_teams (match_id, team_id, score, winner_yn, team_order) VALUES
  (2, 2, 2, true,  1),
  (2, 4, 0, false, 2);
-- QF3: NK Dugi Rat (5) vs NK Omiš (6)
INSERT INTO match_teams (match_id, team_id, score, winner_yn, team_order) VALUES
  (3, 5, 1, true,  1),
  (3, 6, 1, false, 2); -- penalti
-- QF4: NK Jesenice (7) vs NK Tugare (8)
INSERT INTO match_teams (match_id, team_id, score, winner_yn, team_order) VALUES
  (4, 7, 0, false, 1),
  (4, 8, 2, true,  2);
-- SF1: NK Podstrana (1) vs NK Strožanac (2)
INSERT INTO match_teams (match_id, team_id, score, winner_yn, team_order) VALUES
  (5, 1, 4, true,  1),
  (5, 2, 2, false, 2);
-- SF2: NK Dugi Rat (5) vs NK Tugare (8)
INSERT INTO match_teams (match_id, team_id, score, winner_yn, team_order) VALUES
  (6, 5, 1, false, 1),
  (6, 8, 3, true,  2);
-- Finale: NK Podstrana (1) vs NK Tugare (8)
INSERT INTO match_teams (match_id, team_id, score, winner_yn, team_order) VALUES
  (7, 1, 2, true,  1),
  (7, 8, 1, false, 2);

-- 11. GOALS — par golova za finale i semifinale
INSERT INTO goals (match_id, player_id, goal_minute, is_own_goal, team_id) VALUES
  -- SF1 golovi (match 5): NK Podstrana 4-2
  (5, 1, 7,  false, 1),
  (5, 3, 15, false, 1),
  (5, 1, 19, false, 1),
  (5, 2, 22, false, 1),
  -- Finale golovi (match 7): NK Podstrana 2-1
  (7, 1, 11, false, 1),
  (7, 3, 20, false, 1);

-- 12. UTAKMICE ZA 2026 — nadolazeće (za testiranje multi-season)
INSERT INTO tournaments (year, name, start_date, end_date, status)
VALUES (2026, 'Podstrana Kickoff 2026', '2026-07-04', '2026-07-05', 'pending');

-- Par timova za 2026 (tek prijavljeni)
INSERT INTO teams (year, category_id, team_name) VALUES
  (2026, 1, 'NK Podstrana 2026'),
  (2026, 1, 'NK Stobreč 2026'),
  (2026, 1, 'NK Omiš 2026'),
  (2026, 1, 'NK Solin 2026');

INSERT INTO tournament_entries (tournament_year, team_id, category_id)
SELECT 2026, team_id, category_id FROM teams WHERE year = 2026;

-- 13. VIJEST (news)
INSERT INTO news (title, content, description, author, tournament_year) VALUES
  ('NK Podstrana osvaja Kickoff 2025!',
   'U uzbudljivom finalu NK Podstrana savladala je NK Tugare s 2:1. Ante Marić proglašen najboljim igračem turnira s 5 golova u cijelom turniru.',
   'NK Podstrana pobjednik turnira Podstrana Kickoff 2025.',
   'Admin',
   2025),
  ('Prijave za Kickoff 2026 otvorene',
   'Počele su prijave ekipa za naredni Podstrana Kickoff 2026. Turnir je planiran za 4. i 5. srpnja 2026.',
   'Prijave ekipa za Kickoff 2026 su otvorene.',
   'Admin',
   2026);
