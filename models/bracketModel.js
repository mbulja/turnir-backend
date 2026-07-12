const pool = require('../db');

function floorPow2(n) {
  return Math.pow(2, Math.floor(Math.log2(n)));
}

/**
 * Determines bracket type for N teams.
 *
 * Compares two approaches and picks the one with fewer "extra" games:
 *   prelim = N - floorPow2(N)   → preliminary matches needed
 *   byes   = nextPow2(N) - N    → bye slots needed
 *
 * If prelim <= byes → use floorPow2 + preliminary round
 * If byes < prelim  → use nextPow2 + bye slots in round 1
 *
 * Examples:
 *   31 teams → prelim=15, byes=1  → BYES  (32-bracket, 1 bye)
 *   57 teams → prelim=25, byes=7  → BYES  (64-bracket, 7 byes)
 *   66 teams → prelim=2,  byes=62 → PRELIMINARY (64-bracket, 2 prelim matches)
 *    5 teams → prelim=1,  byes=3  → PRELIMINARY (4-bracket, 1 prelim match)
 *   32 teams → prelim=0,  byes=0  → PERFECT
 */
function getBracketParams(n) {
  if (n < 2) return null;
  const fp2 = floorPow2(n);
  if (n === fp2) return { type: 'perfect', mainSize: n, byes: 0, prelimMatches: 0 };
  const np2 = fp2 * 2;
  const byes = np2 - n;
  const prelim = n - fp2;
  return prelim <= byes
    ? { type: 'preliminary', mainSize: fp2, byes: 0, prelimMatches: prelim }
    : { type: 'byes', mainSize: np2, byes, prelimMatches: 0 };
}

exports.getBracketParams = getBracketParams;

/**
 * Shared helper: creates a match for two seeded slots and links them.
 * targetRound = round number of the slots (used for round name lookup).
 */
async function autoCreateMatchForSlots(client, tournamentYear, categoryId, targetRound, slotA, slotB) {
  const totalRoundsRes = await client.query(
    `SELECT MAX(round_number) AS total FROM bracket_slots WHERE tournament_year=$1 AND category_id=$2`,
    [tournamentYear, categoryId]
  );
  const totalRounds = totalRoundsRes.rows[0]?.total ?? targetRound;
  const fromEnd = totalRounds - targetRound;

  // Detect if round 1 is a pretkolo (expansion) round:
  // expansion = round 2 has more slots than round 1 (pretkolo feeds into a larger main bracket)
  let isExpansionRound = false;
  if (targetRound === 1) {
    const cntRes = await client.query(
      `SELECT
        (SELECT COUNT(*) FROM bracket_slots WHERE tournament_year=$1 AND category_id=$2 AND round_number=2) AS r2,
        (SELECT COUNT(*) FROM bracket_slots WHERE tournament_year=$1 AND category_id=$2 AND round_number=1) AS r1`,
      [tournamentYear, categoryId]
    );
    isExpansionRound = parseInt(cntRes.rows[0]?.r2 ?? 0) > parseInt(cntRes.rows[0]?.r1 ?? 0);
  }

  let roundId = 1;
  if (isExpansionRound) {
    // Try "Pretkolo" then "Prvo kolo" then "Kvalifikacije" — whatever the organiser named it
    const prelPatterns = ['%etk%', '%rvo kolo%', '%rvo%', '%ualif%'];
    for (const pat of prelPatterns) {
      const r = await client.query(
        `SELECT round_id FROM rounds WHERE LOWER(round_name) LIKE LOWER($1) LIMIT 1`, [pat]
      );
      if (r.rows.length) { roundId = r.rows[0].round_id; break; }
    }
  } else {
    // Each entry: primary pattern, then Croatian-word fallbacks.
    // "Šesnaestina finala" doesn't contain "16", so %esnaest% is needed as fallback.
    const patternsByFromEnd = {
      0: ['%inale%'],
      1: ['%olufinale%'],
      2: ['%etvrtfinale%'],
      3: ['%smina%'],
      4: ['%16%', '%esnaest%'],   // šesnaestina / 1/16
      5: ['%32%', '%etrdes%'],    // 1/32 (rare)
    };
    const patterns = patternsByFromEnd[fromEnd] ?? [`%${Math.pow(2, fromEnd)}%`];
    for (const pat of patterns) {
      const r = await client.query(
        `SELECT round_id FROM rounds WHERE LOWER(round_name) LIKE LOWER($1) LIMIT 1`, [pat]
      );
      if (r.rows.length) { roundId = r.rows[0].round_id; break; }
    }
  }

  const homeTeamId = slotA.slot_id < slotB.slot_id ? slotA.team_id : slotB.team_id;
  const awayTeamId = slotA.slot_id < slotB.slot_id ? slotB.team_id : slotA.team_id;

  // Check if a real match between these two teams already exists (unassigned to any slot)
  const existingMatch = await client.query(
    `SELECT m.match_id FROM matches m
     JOIN match_teams mt1 ON m.match_id = mt1.match_id AND mt1.team_id = $1
     JOIN match_teams mt2 ON m.match_id = mt2.match_id AND mt2.team_id = $2
     WHERE m.tournament_year = $3 AND m.category_id = $4
       AND m.match_id NOT IN (
         SELECT match_id FROM bracket_slots
         WHERE tournament_year = $3 AND category_id = $4 AND match_id IS NOT NULL
       )
     LIMIT 1`,
    [homeTeamId, awayTeamId, tournamentYear, categoryId]
  );

  let finalMatchId;
  if (existingMatch.rows.length) {
    finalMatchId = existingMatch.rows[0].match_id;
    console.log(`🔗 Linked existing match ${finalMatchId} for round ${targetRound}`);
  } else {
    const matchCreated = await client.query(
      `INSERT INTO matches (match_date, match_time, round_id, status, year, category_id, duration, tournament_year)
       VALUES ('1970-01-01', '00:00:00', $1, 'zakazana', $2, $3, 25, $2) RETURNING match_id`,
      [roundId, tournamentYear, categoryId]
    );
    finalMatchId = matchCreated.rows[0].match_id;
    await client.query(
      `INSERT INTO match_teams (match_id, team_id, team_order) VALUES ($1,$2,0),($1,$3,1)`,
      [finalMatchId, homeTeamId, awayTeamId]
    );
    console.log(`✅ Auto-created match ${finalMatchId} for round ${targetRound}`);
  }

  await client.query(
    `UPDATE bracket_slots SET match_id=$1, status='scheduled' WHERE slot_id IN ($2,$3)`,
    [finalMatchId, slotA.slot_id, slotB.slot_id]
  );

  return finalMatchId;
}

/**
 * Computes where a slot's result should advance to in the next round.
 * Standard halving (2 cells -> 1) unless the next round has MORE cells than
 * the current round — that only happens on the preliminary round -> main
 * bracket transition (e.g. 14 prelim cells -> 16 round-1 cells). There the
 * mapping is NOT positional: the admin explicitly links each prelim cell to
 * a specific main-bracket cell (see linkPrelimCell), since which main cells
 * get a prelim winner vs. a direct entry is a seeding choice, not a fixed
 * rule. Returns null when the current slot's round is an expansion source
 * but has no link configured yet — the caller should skip advancement.
 */
async function computeNextSlotTarget(client, tournamentYear, categoryId, roundNumber, position) {
  const countsRes = await client.query(
    `SELECT round_number, COUNT(*)/2 AS cell_count
     FROM bracket_slots
     WHERE tournament_year=$1 AND category_id=$2 AND round_number IN ($3,$4)
     GROUP BY round_number`,
    [tournamentYear, categoryId, roundNumber, roundNumber + 1]
  );
  const currentCount = parseInt(countsRes.rows.find(r => r.round_number === roundNumber)?.cell_count ?? 0);
  const nextCount = parseInt(countsRes.rows.find(r => r.round_number === roundNumber + 1)?.cell_count ?? 0);

  if (nextCount > currentCount) {
    // A prelim slot links to a SPECIFIC slot of the target cell — could be
    // either side (two different prelim winners can be linked to meet each
    // other in the same round-1 cell, one to slot A and one to slot B), so
    // the lower-slot_id is NOT always the link source's slot — find which
    // slot in this cell actually carries a links_to_slot_id value.
    const linkRes = await client.query(
      `SELECT links_to_slot_id FROM bracket_slots
       WHERE tournament_year=$1 AND category_id=$2 AND round_number=$3 AND position=$4 AND links_to_slot_id IS NOT NULL
       ORDER BY slot_id LIMIT 1`,
      [tournamentYear, categoryId, roundNumber, position]
    );
    const targetSlotId = linkRes.rows[0]?.links_to_slot_id;
    if (!targetSlotId) return null;

    const targetRes = await client.query(
      `SELECT round_number, position FROM bracket_slots WHERE slot_id=$1`,
      [targetSlotId]
    );
    if (!targetRes.rows.length) return null;
    const { round_number: nextRound, position: nextPosition } = targetRes.rows[0];

    // Resolve targetIndex by finding targetSlotId's actual rank (0 = lower
    // slot_id, 1 = higher) among the pair at (nextRound, nextPosition) —
    // instead of assuming it's always the lower one.
    const pairRes = await client.query(
      `SELECT slot_id FROM bracket_slots
       WHERE tournament_year=$1 AND category_id=$2 AND round_number=$3 AND position=$4
       ORDER BY slot_id`,
      [tournamentYear, categoryId, nextRound, nextPosition]
    );
    const targetIndex = pairRes.rows.findIndex(r => r.slot_id === targetSlotId);
    if (targetIndex === -1) return null;

    return { nextRound, nextPosition, targetIndex };
  }

  return {
    nextRound: roundNumber + 1,
    nextPosition: Math.ceil(position / 2),
    targetIndex: (position % 2 === 1) ? 0 : 1,
  };
}

/**
 * Links a preliminary-round cell's winner to a specific main-bracket cell,
 * chosen by the admin (not implied by position). targetSlotId must be the
 * slot A (lower slot_id) of an empty cell in the round right after the
 * prelim round. Each main-bracket cell can be the target of at most one link.
 */
exports.linkPrelimCell = async (prelimSlotId, targetSlotId) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const prelimRes = await client.query(
      `SELECT slot_id, round_number, position, tournament_year, category_id, status
       FROM bracket_slots WHERE slot_id=$1`,
      [prelimSlotId]
    );
    if (!prelimRes.rows.length) throw new Error('Pretkolo ćelija nije pronađena.');
    const prelim = prelimRes.rows[0];
    if (prelim.status === 'done') throw new Error('Pretkolo je već odigrano i pobjednik je napredovao — veza se ne može mijenjati.');

    const targetRes = await client.query(
      `SELECT slot_id, round_number, position, tournament_year, category_id, team_id, match_id
       FROM bracket_slots WHERE slot_id=$1`,
      [targetSlotId]
    );
    if (!targetRes.rows.length) throw new Error('Ciljana ćelija nije pronađena.');
    const target = targetRes.rows[0];

    if (target.tournament_year !== prelim.tournament_year || target.category_id !== prelim.category_id) {
      throw new Error('Pretkolo i ciljana ćelija moraju biti u istoj sezoni i kategoriji.');
    }
    if (target.round_number !== prelim.round_number + 1) {
      throw new Error('Ciljana ćelija mora biti u rundi odmah nakon pretkola.');
    }
    if (target.team_id || target.match_id) {
      throw new Error('Ciljana ćelija već ima dodijeljenu ekipu ili utakmicu.');
    }

    const existingLink = await client.query(
      `SELECT slot_id FROM bracket_slots WHERE links_to_slot_id=$1 AND slot_id!=$2`,
      [targetSlotId, prelimSlotId]
    );
    if (existingLink.rows.length) throw new Error('Ta ćelija je već povezana s drugim pretkolom.');

    await client.query(
      `UPDATE bracket_slots SET links_to_slot_id=$1 WHERE slot_id=$2`,
      [targetSlotId, prelimSlotId]
    );

    await client.query('COMMIT');
    return { success: true, prelim_slot_id: prelimSlotId, target_slot_id: targetSlotId };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

/**
 * Removes a prelim cell's link to a main-bracket cell. Blocked once the
 * target has already received a team (link has been "used").
 */
exports.unlinkPrelimCell = async (prelimSlotId) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const prelimRes = await client.query(
      `SELECT slot_id, status, links_to_slot_id FROM bracket_slots WHERE slot_id=$1`,
      [prelimSlotId]
    );
    if (!prelimRes.rows.length) throw new Error('Pretkolo ćelija nije pronađena.');
    const prelim = prelimRes.rows[0];
    if (prelim.status === 'done') throw new Error('Pretkolo je već odigrano i pobjednik je napredovao — veza se ne može ukloniti.');
    if (!prelim.links_to_slot_id) throw new Error('Ćelija nije povezana.');

    const targetRes = await client.query(
      `SELECT team_id, match_id FROM bracket_slots WHERE slot_id=$1`,
      [prelim.links_to_slot_id]
    );
    if (targetRes.rows[0]?.team_id || targetRes.rows[0]?.match_id) {
      throw new Error('Ciljana ćelija već ima ekipu ili utakmicu — veza se ne može ukloniti.');
    }

    await client.query(`UPDATE bracket_slots SET links_to_slot_id=NULL WHERE slot_id=$1`, [prelimSlotId]);

    await client.query('COMMIT');
    return { success: true };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

/**
 * Creates the bracket structure for a given tournament year and category.
 *
 * BYES type (e.g. 31 teams → 32-bracket, 1 bye):
 *   Round 1: mainSize/2 cells
 *     Positions 1..(mainSize/2 - byes): normal (both slots 'pending')
 *     Positions (mainSize/2 - byes + 1)..(mainSize/2): bye cells (slot A 'pending', slot B 'bye')
 *   Rounds 2+: standard halving
 *
 * PRELIMINARY type (e.g. 66 teams → 64-bracket, 2 prelim):
 *   Round 1: prelimMatches cells (all 'pending')
 *   Round 2: mainSize/2 cells (all 'pending')
 *   Rounds 3+: standard halving
 *
 * PERFECT type (e.g. 32 teams):
 *   Same as BYES with byes=0.
 */
exports.createStructure = async (tournamentYear, categoryId, teamCount) => {
  const params = getBracketParams(teamCount);
  if (!params) throw new Error('Trebate najmanje 2 ekipe');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'DELETE FROM bracket_slots WHERE tournament_year=$1 AND category_id=$2',
      [tournamentYear, categoryId]
    );

    const { type, mainSize, byes, prelimMatches } = params;
    const slotMap = {};
    let cellNumber = 1;

    const insertCell = async (round, pos, statusB) => {
      const rA = await client.query(
        `INSERT INTO bracket_slots (tournament_year, category_id, round_number, position, team_id, status)
         VALUES ($1,$2,$3,$4,NULL,'pending') RETURNING slot_id`,
        [tournamentYear, categoryId, round, pos]
      );
      const rB = await client.query(
        `INSERT INTO bracket_slots (tournament_year, category_id, round_number, position, team_id, status)
         VALUES ($1,$2,$3,$4,NULL,$5) RETURNING slot_id`,
        [tournamentYear, categoryId, round, pos, statusB]
      );
      return { a: rA.rows[0].slot_id, b: rB.rows[0].slot_id };
    };

    if (type === 'preliminary') {
      // Round 1: preliminary matches
      slotMap[1] = {};
      for (let pos = 1; pos <= prelimMatches; pos++) {
        const ids = await insertCell(1, pos, 'pending');
        slotMap[1][pos] = { ...ids, cellNumber };
        cellNumber++;
      }

      // Round 2..totalRounds: main bracket
      const totalRounds = 1 + Math.log2(mainSize);
      for (let round = 2; round <= totalRounds; round++) {
        slotMap[round] = {};
        const curCount = round === 2 ? mainSize / 2 : Object.keys(slotMap[round - 1]).length / 2;
        for (let pos = 1; pos <= curCount; pos++) {
          const ids = await insertCell(round, pos, 'pending');
          slotMap[round][pos] = { ...ids, cellNumber };
          cellNumber++;
        }
      }

    } else {
      // 'perfect' or 'byes': mainSize-bracket
      const round1Cells = mainSize / 2;
      const normalCells = round1Cells - byes;
      const totalRounds = Math.log2(mainSize);

      slotMap[1] = {};
      for (let pos = 1; pos <= round1Cells; pos++) {
        // All cells start as normal — admin manually marks bye positions after creation
        const ids = await insertCell(1, pos, 'pending');
        slotMap[1][pos] = { ...ids, cellNumber, isBye: false };
        cellNumber++;
      }

      for (let round = 2; round <= totalRounds; round++) {
        slotMap[round] = {};
        const prevCount = Object.keys(slotMap[round - 1]).length;
        const curCount = prevCount / 2;
        for (let pos = 1; pos <= curCount; pos++) {
          const ids = await insertCell(round, pos, 'pending');
          slotMap[round][pos] = { ...ids, cellNumber };
          cellNumber++;
        }
      }
    }

    await client.query('COMMIT');

    const cells = [];
    for (const [r, positions] of Object.entries(slotMap)) {
      for (const [p, s] of Object.entries(positions)) {
        cells.push({
          cell_number: s.cellNumber,
          slot_id_a: s.a,
          slot_id_b: s.b,
          round: +r,
          position: +p,
          is_bye: s.isBye || false,
        });
      }
    }
    return { success: true, ...params, cells };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

/**
 * Assigns an existing match (with 2 teams) to a bracket cell.
 */
exports.assignMatchToCell = async (slotIdA, matchId) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const teamsRes = await client.query(
      `SELECT team_id, team_order FROM match_teams WHERE match_id=$1 ORDER BY team_order`,
      [matchId]
    );
    if (teamsRes.rows.length < 2) throw new Error('Utakmica nema 2 tima.');
    const teamA = teamsRes.rows.find(t => t.team_order === 0)?.team_id;
    const teamB = teamsRes.rows.find(t => t.team_order === 1)?.team_id;

    const slotInfo = await client.query(
      `SELECT round_number, position, tournament_year, category_id FROM bracket_slots WHERE slot_id=$1`,
      [slotIdA]
    );
    const { round_number, position, tournament_year, category_id } = slotInfo.rows[0];

    const slotBRes = await client.query(
      `SELECT slot_id FROM bracket_slots
       WHERE tournament_year=$1 AND category_id=$2 AND round_number=$3 AND position=$4 AND slot_id!=$5
       ORDER BY slot_id LIMIT 1`,
      [tournament_year, category_id, round_number, position, slotIdA]
    );
    if (!slotBRes.rows.length) throw new Error('Ne mogu naći partner slot.');
    const slotIdB = slotBRes.rows[0].slot_id;

    await client.query(
      `UPDATE bracket_slots SET match_id=$1, team_id=$2, status='scheduled' WHERE slot_id=$3`,
      [matchId, teamA, slotIdA]
    );
    await client.query(
      `UPDATE bracket_slots SET match_id=$1, team_id=$2, status='scheduled' WHERE slot_id=$3`,
      [matchId, teamB, slotIdB]
    );

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

/** Clears match + teams from both slots of a cell so it can be reassigned. */
exports.clearMatchFromCell = async (slotIdA) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const slotInfo = await client.query(
      `SELECT round_number, position, tournament_year, category_id FROM bracket_slots WHERE slot_id=$1`,
      [slotIdA]
    );
    if (!slotInfo.rows.length) throw new Error('Slot nije pronađen.');
    const { round_number, position, tournament_year, category_id } = slotInfo.rows[0];
    await client.query(
      `UPDATE bracket_slots SET match_id=NULL, team_id=NULL, status='empty'
       WHERE tournament_year=$1 AND category_id=$2 AND round_number=$3 AND position=$4`,
      [tournament_year, category_id, round_number, position]
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

/** Clears team from a single slot so it can be reassigned to a different team. */
exports.clearTeamFromSlot = async (slotId) => {
  const result = await pool.query(
    `UPDATE bracket_slots SET team_id=NULL, status='empty' WHERE slot_id=$1 RETURNING *`,
    [slotId]
  );
  return result.rows[0];
};

/**
 * Assigns a team directly to a single slot (no match needed).
 *
 * Used for:
 *   - Bye teams: slot's partner has status='bye' → team auto-advances to next round immediately
 *   - Direct entries in preliminary-type brackets (round-2 slots that need 1 direct team)
 *
 * After seeding, if partner slot already has a team and no match → auto-creates match.
 */
exports.assignTeamToSlot = async (slotId, teamId) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const slotRes = await client.query(
      `SELECT slot_id, round_number, position, tournament_year, category_id, status
       FROM bracket_slots WHERE slot_id=$1`,
      [slotId]
    );
    if (!slotRes.rows.length) throw new Error('Slot nije pronađen');
    const slot = slotRes.rows[0];

    if (!['pending', 'seeded'].includes(slot.status)) {
      throw new Error(`Slot ima status '${slot.status}', dodjela nije moguća`);
    }

    const partnerRes = await client.query(
      `SELECT slot_id, status, team_id, match_id FROM bracket_slots
       WHERE tournament_year=$1 AND category_id=$2 AND round_number=$3 AND position=$4 AND slot_id!=$5
       ORDER BY slot_id LIMIT 1`,
      [slot.tournament_year, slot.category_id, slot.round_number, slot.position, slotId]
    );
    const partner = partnerRes.rows[0];

    if (partner?.status === 'bye') {
      // Bye cell: team gets free pass, advance immediately to next round
      await client.query(
        `UPDATE bracket_slots SET team_id=$1, status='bye_done' WHERE slot_id=$2`,
        [teamId, slotId]
      );
      await client.query(
        `UPDATE bracket_slots SET status='bye_done' WHERE slot_id=$1`,
        [partner.slot_id]
      );

      const { round_number, position, tournament_year, category_id } = slot;
      const nextRound = round_number + 1;
      const nextPos = Math.ceil(position / 2);
      const targetIdx = (position % 2 === 1) ? 0 : 1;

      const nextSlotsRes = await client.query(
        `SELECT slot_id, team_id, match_id FROM bracket_slots
         WHERE tournament_year=$1 AND category_id=$2 AND round_number=$3 AND position=$4
         ORDER BY slot_id`,
        [tournament_year, category_id, nextRound, nextPos]
      );

      if (nextSlotsRes.rows.length >= 2) {
        const targetSlot = nextSlotsRes.rows[targetIdx];
        const partnerNext = nextSlotsRes.rows[1 - targetIdx];

        await client.query(
          `UPDATE bracket_slots SET team_id=$1, status='seeded' WHERE slot_id=$2`,
          [teamId, targetSlot.slot_id]
        );

        if (partnerNext?.team_id && !partnerNext?.match_id && !targetSlot?.match_id) {
          const isTargetLower = targetSlot.slot_id < partnerNext.slot_id;
          const slotA = { slot_id: isTargetLower ? targetSlot.slot_id : partnerNext.slot_id, team_id: isTargetLower ? teamId : partnerNext.team_id };
          const slotB = { slot_id: isTargetLower ? partnerNext.slot_id : targetSlot.slot_id, team_id: isTargetLower ? partnerNext.team_id : teamId };
          await autoCreateMatchForSlots(client, tournament_year, category_id, nextRound, slotA, slotB);
        }
      }

    } else {
      // Direct seeding (e.g., preliminary-type bracket direct entry)
      await client.query(
        `UPDATE bracket_slots SET team_id=$1, status='seeded' WHERE slot_id=$2`,
        [teamId, slotId]
      );

      if (partner?.team_id && !partner?.match_id) {
        const isThisLower = slotId < partner.slot_id;
        const slotA = { slot_id: isThisLower ? slotId : partner.slot_id, team_id: isThisLower ? teamId : partner.team_id };
        const slotB = { slot_id: isThisLower ? partner.slot_id : slotId, team_id: isThisLower ? partner.team_id : teamId };
        await autoCreateMatchForSlots(client, slot.tournament_year, slot.category_id, slot.round_number, slotA, slotB);
      }
    }

    await client.query('COMMIT');
    return { success: true, team_id: teamId };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

/**
 * Toggles a round-1 cell between normal and bye.
 * slotIdA = the lower-ID (slot A) of the cell.
 * Slot B's status is toggled between 'pending' and 'bye'.
 * Cannot toggle cells that already have a match or a team assigned.
 */
exports.toggleByeCell = async (slotIdA) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const slotRes = await client.query(
      `SELECT slot_id, round_number, position, tournament_year, category_id, status, team_id, match_id
       FROM bracket_slots WHERE slot_id=$1`,
      [slotIdA]
    );
    if (!slotRes.rows.length) throw new Error('Slot nije pronađen');
    const slot = slotRes.rows[0];

    if (slot.match_id) throw new Error('Ne može se mijenjati ćelija koja već ima dodijeljenu utakmicu');
    if (slot.team_id) throw new Error('Ne može se mijenjati ćelija koja već ima ekipu');

    // Find partner slot (the higher-ID slot = slot B)
    const partnerRes = await client.query(
      `SELECT slot_id, status, team_id, match_id FROM bracket_slots
       WHERE tournament_year=$1 AND category_id=$2 AND round_number=$3 AND position=$4 AND slot_id!=$5
       ORDER BY slot_id LIMIT 1`,
      [slot.tournament_year, slot.category_id, slot.round_number, slot.position, slotIdA]
    );
    const partner = partnerRes.rows[0];
    if (!partner) throw new Error('Partner slot nije pronađen');

    if (partner.match_id || partner.team_id) throw new Error('Ne može se mijenjati ćelija koja već ima ekipu ili utakmicu');

    // The slot with the higher slot_id is the one we toggle (slot B)
    const byeSlotId = Math.max(slotIdA, partner.slot_id);
    const byeSlot = byeSlotId === slotIdA ? slot : partner;

    const newStatus = byeSlot.status === 'bye' ? 'pending' : 'bye';
    await client.query(
      `UPDATE bracket_slots SET status=$1 WHERE slot_id=$2`,
      [newStatus, byeSlotId]
    );

    await client.query('COMMIT');
    return { toggled: true, is_bye: newStatus === 'bye' };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

/**
 * Returns bracket grouped by rounds for display.
 */
exports.getBracketMatches = async (tournamentYear, categoryId) => {
  const result = await pool.query(
    `SELECT
       bs.slot_id, bs.round_number, bs.position, bs.team_id,
       bs.match_id, bs.status AS slot_status, bs.links_to_slot_id,
       COALESCE(ts.team_name, t.team_name) AS team_name,
       m.status AS match_status, m.current_minute,
       m.match_date, m.match_time,
       mt_self.score AS slot_score,
       mt_self.winner_yn AS slot_winner,
       CASE WHEN mt_self.team_order = 0 THEN m.penalty_home ELSE m.penalty_away END AS slot_penalty
     FROM bracket_slots bs
     LEFT JOIN teams   t      ON bs.team_id  = t.team_id
     LEFT JOIN team_seasons ts ON ts.team_id = bs.team_id AND ts.year = bs.tournament_year
     LEFT JOIN matches m      ON bs.match_id = m.match_id
     LEFT JOIN match_teams mt_self ON m.match_id = mt_self.match_id AND mt_self.team_id = bs.team_id
     WHERE bs.tournament_year=$1 AND bs.category_id=$2
     ORDER BY bs.round_number, bs.position, bs.slot_id`,
    [tournamentYear, categoryId]
  );

  if (!result.rows.length) return { rounds: [] };

  const byRound = {};
  for (const row of result.rows) {
    if (!byRound[row.round_number]) byRound[row.round_number] = [];
    byRound[row.round_number].push(row);
  }

  let cellNumber = 1;
  const rounds = [];
  for (const rn of Object.keys(byRound).sort((a, b) => +a - +b)) {
    const slots = byRound[rn];
    const matches = [];
    for (let i = 0; i < slots.length; i += 2) {
      matches.push({ cell_number: cellNumber++, slot_a: slots[i], slot_b: slots[i + 1] ?? null });
    }
    rounds.push({ round_number: parseInt(rn), matches });
  }
  return { rounds };
};

/**
 * Returns matches not yet assigned to any bracket cell.
 */
exports.getUnassignedMatches = async (tournamentYear, categoryId) => {
  const result = await pool.query(
    `SELECT m.match_id, m.match_date, m.match_time, m.status, r.round_name,
            ARRAY_AGG(COALESCE(ts.team_name, t.team_name) ORDER BY mt.team_order) AS teams
     FROM matches m
     LEFT JOIN rounds r       ON m.round_id = r.round_id
     LEFT JOIN match_teams mt ON m.match_id = mt.match_id
     LEFT JOIN teams t        ON mt.team_id  = t.team_id
     LEFT JOIN team_seasons ts ON ts.team_id = t.team_id AND ts.year = m.year
     WHERE m.year=$1 AND m.category_id=$2
       AND m.match_id NOT IN (
         SELECT DISTINCT match_id FROM bracket_slots
         WHERE tournament_year=$1 AND category_id=$2 AND match_id IS NOT NULL
       )
     GROUP BY m.match_id, r.round_name
     ORDER BY m.match_id`,
    [tournamentYear, categoryId]
  );
  return result.rows;
};

/**
 * After a match finishes: determines winner, seeds them into next bracket slot,
 * and auto-creates the next match if both slots are now filled.
 *
 * Position math (works for all team counts):
 *   nextRound    = round_number + 1
 *   nextPosition = ceil(position / 2)
 *   targetIndex  = (position % 2 === 1) ? 0 : 1   (slot ordered by slot_id ASC)
 */
exports.advanceWinner = async (matchId) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const matchRes = await client.query(
      `SELECT penalty_home, penalty_away FROM matches WHERE match_id=$1`,
      [matchId]
    );
    const match = matchRes.rows[0];

    let winnerTeamId;
    const winnerFromScore = await client.query(
      `SELECT team_id FROM match_teams WHERE match_id=$1 AND winner_yn=true LIMIT 1`,
      [matchId]
    );

    if (winnerFromScore.rows.length) {
      winnerTeamId = winnerFromScore.rows[0].team_id;
    } else if (match?.penalty_home != null && match?.penalty_away != null) {
      const teamsRes = await client.query(
        `SELECT team_id, team_order FROM match_teams WHERE match_id=$1 ORDER BY team_order`,
        [matchId]
      );
      if (teamsRes.rows.length >= 2) {
        const homeTeam = teamsRes.rows.find(t => t.team_order === 0);
        const awayTeam = teamsRes.rows.find(t => t.team_order === 1);
        winnerTeamId = match.penalty_home > match.penalty_away
          ? homeTeam?.team_id
          : awayTeam?.team_id;
      }
    } else {
      // Fallback: determine winner from score when winner_yn not set
      const byScore = await client.query(
        `SELECT team_id, score FROM match_teams WHERE match_id=$1 AND score IS NOT NULL ORDER BY score DESC NULLS LAST`,
        [matchId]
      );
      if (byScore.rows.length >= 2 && byScore.rows[0].score > byScore.rows[1].score) {
        winnerTeamId = byScore.rows[0].team_id;
      }
    }

    if (!winnerTeamId) {
      await client.query('ROLLBACK');
      console.log(`advanceWinner: no winner for match ${matchId}`);
      return null;
    }

    const slotsRes = await client.query(
      `SELECT slot_id, tournament_year, category_id, round_number, position
       FROM bracket_slots WHERE match_id=$1`,
      [matchId]
    );
    if (slotsRes.rows.length < 2) {
      await client.query('ROLLBACK');
      console.log(`advanceWinner: match ${matchId} not in bracket`);
      return null;
    }

    const { tournament_year, category_id, round_number, position } = slotsRes.rows[0];

    await client.query(`UPDATE bracket_slots SET status='done' WHERE match_id=$1`, [matchId]);

    const target = await computeNextSlotTarget(client, tournament_year, category_id, round_number, position);
    if (!target) {
      await client.query('COMMIT');
      console.log(`advanceWinner: match ${matchId} winner determined but prelim cell isn't linked to a main-bracket cell yet`);
      return { team_id: winnerTeamId, round_number, position };
    }
    const { nextRound, nextPosition, targetIndex } = target;

    const nextSlotsRes = await client.query(
      `SELECT slot_id, team_id, match_id FROM bracket_slots
       WHERE tournament_year=$1 AND category_id=$2 AND round_number=$3 AND position=$4
       ORDER BY slot_id`,
      [tournament_year, category_id, nextRound, nextPosition]
    );

    if (!nextSlotsRes.rows.length) {
      await client.query('COMMIT');
      console.log(`advanceWinner: match ${matchId} is in final round`);
      return { team_id: winnerTeamId, round_number, position };
    }

    const targetSlot  = nextSlotsRes.rows[targetIndex];
    const partnerSlot = nextSlotsRes.rows[1 - targetIndex];

    if (!targetSlot) {
      await client.query('COMMIT');
      return { team_id: winnerTeamId, round_number, position };
    }

    await client.query(
      `UPDATE bracket_slots SET team_id=$1, status='seeded' WHERE slot_id=$2`,
      [winnerTeamId, targetSlot.slot_id]
    );

    if (partnerSlot?.team_id && !partnerSlot?.match_id && !targetSlot?.match_id) {
      const isTargetLower = targetSlot.slot_id < partnerSlot.slot_id;
      const slotA = { slot_id: isTargetLower ? targetSlot.slot_id : partnerSlot.slot_id, team_id: isTargetLower ? winnerTeamId : partnerSlot.team_id };
      const slotB = { slot_id: isTargetLower ? partnerSlot.slot_id : targetSlot.slot_id, team_id: isTargetLower ? partnerSlot.team_id : winnerTeamId };
      await autoCreateMatchForSlots(client, tournament_year, category_id, nextRound, slotA, slotB);
    }

    await client.query('COMMIT');
    return { team_id: winnerTeamId, round_number, position };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

/**
 * Re-runs advanceWinner for all finished matches whose slots aren't yet 'done'.
 */
exports.syncAllFinishedMatches = async (tournamentYear, categoryId) => {
  const result = await pool.query(
    `SELECT DISTINCT bs.match_id
     FROM bracket_slots bs
     JOIN matches m ON bs.match_id = m.match_id
     WHERE bs.tournament_year=$1 AND bs.category_id=$2
       AND m.status='odigrano'
       AND bs.status NOT IN ('done','bye_done')
       AND bs.match_id IS NOT NULL`,
    [tournamentYear, categoryId]
  );

  const advanced = [];
  for (const row of result.rows) {
    try {
      const r = await exports.advanceWinner(row.match_id);
      if (r) advanced.push(row.match_id);
    } catch (err) {
      console.error(`syncAllFinishedMatches: match ${row.match_id} failed:`, err.message);
    }
  }
  return { synced: advanced.length, match_ids: advanced };
};

/**
 * Records a walkover (predaja/W/O) directly from a bracket slot.
 * Creates a match if one doesn't exist, sets 3:0 result, links the slot, advances winner.
 * slotIdA = the "A" slot of the pair (position*2-1 slot).
 */
exports.slotWalkover = async (slotIdA, loserTeamId) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Fetch the A slot
    const slotARes = await client.query(
      `SELECT * FROM bracket_slots WHERE slot_id = $1`,
      [slotIdA]
    );
    if (!slotARes.rows.length) throw new Error('Ćelija nije pronađena.');
    const slotA = slotARes.rows[0];

    if (!slotA.team_id) throw new Error('Ćelija nema dodijeljenu ekipu.');

    // Fetch the B slot (same round_number, same position, different slot_id)
    const slotBRes = await client.query(
      `SELECT * FROM bracket_slots
       WHERE tournament_year=$1 AND category_id=$2 AND round_number=$3 AND position=$4 AND slot_id != $5
       LIMIT 1`,
      [slotA.tournament_year, slotA.category_id, slotA.round_number, slotA.position, slotIdA]
    );
    if (!slotBRes.rows.length) throw new Error('Par ćelija nije pronađen.');
    const slotB = slotBRes.rows[0];

    if (!slotB.team_id) throw new Error('Druga ćelija nema dodijeljenu ekipu.');

    loserTeamId = parseInt(loserTeamId);
    const homeTeamId = slotA.slot_id < slotB.slot_id ? slotA.team_id : slotB.team_id;
    const awayTeamId = slotA.slot_id < slotB.slot_id ? slotB.team_id : slotA.team_id;
    const winnerTeamId = loserTeamId === homeTeamId ? awayTeamId : homeTeamId;

    // Create the match
    const finalMatchId = await autoCreateMatchForSlots(
      client, slotA.tournament_year, slotA.category_id, slotA.round_number, slotA, slotB
    );

    // Set walkover scores and winner
    for (const [teamId, isWinner] of [[homeTeamId, homeTeamId === winnerTeamId], [awayTeamId, awayTeamId === winnerTeamId]]) {
      await client.query(
        `UPDATE match_teams SET score=$1, winner_yn=$2 WHERE match_id=$3 AND team_id=$4`,
        [isWinner ? 3 : 0, isWinner, finalMatchId, teamId]
      );
    }

    await client.query(
      `UPDATE matches SET status='odigrano' WHERE match_id=$1`,
      [finalMatchId]
    );

    await client.query('COMMIT');

    // Advance winner in bracket (outside transaction so slot update is visible)
    await exports.advanceWinner(finalMatchId);

    console.log(`✅ Slot walkover: match ${finalMatchId}, winner=${winnerTeamId}, loser=${loserTeamId}`);
    return { match_id: finalMatchId, winner_team_id: winnerTeamId, loser_team_id: loserTeamId };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

/**
 * Used when the winner of a previously-advanced match changes (e.g., penalty scores corrected).
 * Undoes the old bracket advancement, then re-runs advanceWinner with the current winner_yn.
 */
exports.forceReadvanceWinner = async (matchId) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Find this match's bracket slots
    const slotsRes = await client.query(
      `SELECT slot_id, tournament_year, category_id, round_number, position
       FROM bracket_slots WHERE match_id=$1`,
      [matchId]
    );
    if (slotsRes.rows.length < 2) {
      await client.query('ROLLBACK');
      return null; // Match not in bracket
    }

    const { tournament_year, category_id, round_number, position } = slotsRes.rows[0];
    const target = await computeNextSlotTarget(client, tournament_year, category_id, round_number, position);

    if (target) {
      const { nextRound, nextPosition, targetIndex } = target;

      // Find the next round slot that received the (possibly wrong) previous winner
      const nextSlotsRes = await client.query(
        `SELECT slot_id, team_id, match_id FROM bracket_slots
         WHERE tournament_year=$1 AND category_id=$2 AND round_number=$3 AND position=$4
         ORDER BY slot_id`,
        [tournament_year, category_id, nextRound, nextPosition]
      );

      if (nextSlotsRes.rows.length) {
        const targetSlot = nextSlotsRes.rows[targetIndex];
        if (targetSlot) {
          // If an auto-created match exists in that slot (placeholder date 1970), delete it
          if (targetSlot.match_id) {
            const dateRes = await client.query(
              `SELECT match_date FROM matches WHERE match_id=$1`,
              [targetSlot.match_id]
            );
            const yr = dateRes.rows[0]?.match_date ? new Date(dateRes.rows[0].match_date).getFullYear() : null;
            if (yr === 1970) {
              await client.query(`DELETE FROM match_teams WHERE match_id=$1`, [targetSlot.match_id]);
              await client.query(`DELETE FROM matches WHERE match_id=$1`, [targetSlot.match_id]);
              await client.query(
                `UPDATE bracket_slots SET match_id=NULL, status='pending' WHERE match_id=$1`,
                [targetSlot.match_id]
              );
            }
          }
          // Reset the target slot to TBD so advanceWinner can fill it correctly
          await client.query(
            `UPDATE bracket_slots SET team_id=NULL, status='pending' WHERE slot_id=$1`,
            [targetSlot.slot_id]
          );
        }
      }
    }

    // Reset current match slots so advanceWinner treats them as needing advancement
    await client.query(
      `UPDATE bracket_slots SET status='scheduled' WHERE match_id=$1`,
      [matchId]
    );

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  // Now re-run advanceWinner outside the transaction (it opens its own)
  return await exports.advanceWinner(matchId);
};
