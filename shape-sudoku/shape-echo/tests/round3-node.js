'use strict';

/**
 * Shape Echo - Round 3 Node-side hard gates.
 *
 * The maths, the shipped banks and the strict dedup are all verified here, offline. Nothing in this
 * file is shipped; it is the acceptance run a release must pass before the data files are committed.
 *
 * The rule set is A / B / C / D: same-layer, same-petal, the three main-arm diameters, and the six
 * overlapping crystal regions. The retired Same / Reverse Echo relations are NOT tested here — they
 * play no part in the maths any more.
 *
 * Coverage:
 *   1. geometry   - the three diameters name real spine nodes (Rule C source) and the Rule D regions
 *                   are well formed (six cells each, stable ids, the per-tier count, overlaps);
 *   2. ruleC      - a repeated value on one diameter is rejected, a legal board passes;
 *   3. necessity  - C and D each shrink the solution space; both are load-bearing, not restatements;
 *   4. bank       - daily-bank.json: 400 days/tier, all gates, canonical-stable, deterministic;
 *   5. dedup      - no two days of a tier are dihedral-equivalent;
 *   6. freeplay   - the pool excludes every reserved daily canonical and holds no repeat;
 *   7. separation - the recorded Hard/Hell difficulty separation meets the bar;
 *   8. levels     - Medium/Hard/Hell open into three honest sub-levels: one shared answer key, a clue
 *                   count that only rises towards the gentler rung, nested clue sets, and every rung
 *                   unique, D-necessary and logic-solvable on the tier's layer.
 *
 * Usage: node tests/round3-node.js
 */

const fs = require('node:fs');
const path = require('node:path');

const G = require('../solver/geometry.js');
const L = require('../solver/latin.js');
const S = require('../solver/solver.js');
const C = require('../solver/canonical.js');
const Daily = require('../solver/daily.js');
const Diff = require('../solver/difficulty.js');
const Gen = require('../solver/generator.js');

const TIERS = G.TIER_ORDER;
const DATA_DIR = path.join(__dirname, '..', 'data');
const REPORTS_DIR = path.join(__dirname, '..', 'reports');

/* ------------------------------ tiny harness ------------------------------ */

let passed = 0;
const failures = [];
function check(name, cond, detail = '') {
  if (cond) { passed += 1; return true; }
  failures.push({ name, detail });
  return false;
}
function section(title) {
  process.stdout.write(`\n== ${title} ==\n`);
}

/* ------------------------------ loaders ------------------------------ */

function loadJson(file, dir = DATA_DIR) {
  const full = path.join(dir, file);
  if (!fs.existsSync(full)) return null;
  return JSON.parse(fs.readFileSync(full, 'utf8'));
}

/* ============================== 1. geometry ============================== */

section('1. geometry / diameters and the six regions');

const EXPECTED_SPINE = { beginner: [0, 1], easy: [0, 1, 2], medium: [0, 1], hard: [0, 1, 2], hell: [0, 1] };
// Rule D regions per tier: the two teaching boards cut the flake into two / three bands (no overlap),
// the three real tiers carry the six overlapping crystal regions.
const EXPECTED_REGIONS = { beginner: 2, easy: 3, medium: 6, hard: 6, hell: 6 };

for (const tier of TIERS) {
  const specs = G.diameterSpecs(tier);
  const spine = G.spineSlots(tier);
  check(`${tier}: exactly 3 diameters`, specs.length === 3, `got ${specs.length}`);
  check(`${tier}: spine slots are the expected on-axis columns`,
    JSON.stringify(spine) === JSON.stringify(EXPECTED_SPINE[tier]), `got ${JSON.stringify(spine)}`);

  const perDiam = spine.length * 2;
  check(`${tier}: each diameter has ${perDiam} fillable spine cells (<=6)`, perDiam <= 6, `got ${perDiam}`);

  for (const spec of specs) {
    check(`${tier}: diameter ${spec.index} joins opposite petals`,
      spec.petals[1] - spec.petals[0] === 3 || spec.petals[0] - spec.petals[1] === 3,
      JSON.stringify(spec.petals));
    check(`${tier}: diameter ${spec.index} cell count matches`, spec.cells.length === perDiam,
      `got ${spec.cells.length}`);
    for (const id of spec.cells) {
      const parsed = G.parseCell(id);
      const node = G.nodeOfSlot(tier, parsed.slot);
      check(`${tier}: diameter ${spec.index} ${id} is a real SPINE node`,
        !!node && node.kind === 'spine', `node=${JSON.stringify(node)}`);
      check(`${tier}: diameter ${spec.index} ${id} belongs to petals ${spec.petals}`,
        spec.petals.includes(parsed.petal), `petal=${parsed.petal}`);
    }
  }

  // Diameters partition the spine cells exactly: no overlap, no gap.
  const groups = G.diameterGroups(tier);
  const flat = groups.flat();
  check(`${tier}: no spine cell sits on two diameters`, new Set(flat).size === flat.length);
  const allSpine = [];
  for (let p = 0; p < G.PETALS; p += 1) for (const s of spine) allSpine.push(G.cellId(p, s));
  check(`${tier}: the three diameters cover every spine cell`,
    new Set(flat).size === allSpine.length && allSpine.every((id) => flat.includes(id)),
    `${new Set(flat).size} vs ${allSpine.length}`);
  // Branch cells are never swept into a diameter.
  const branchIds = G.cellIds(tier).filter((id) => G.nodeOfSlot(tier, G.parseCell(id).slot).kind === 'branch');
  check(`${tier}: no branch cell belongs to a diameter`, branchIds.every((id) => !flat.includes(id)));

  // Rule D regions: the expected count for the tier, each of six distinct, real cells; ids stable.
  const regionGroups = G.regionGroups(tier);
  const regionSpecs = G.regionSpecs(tier);
  const ofCell = G.regionOfCell(tier);
  const ids = G.cellIds(tier);
  const wantRegions = EXPECTED_REGIONS[tier];
  check(`${tier}: ${wantRegions} regions`, regionGroups.length === wantRegions, `got ${regionGroups.length}`);
  check(`${tier}: regionSpecs mirrors regionGroups`,
    regionSpecs.length === wantRegions && regionSpecs.every((r, i) => r.cells.length === regionGroups[i].length));
  for (const r of regionSpecs) {
    check(`${tier}: region ${r.index} holds exactly 6 cells`, r.cells.length === 6, `got ${r.cells.length}`);
    check(`${tier}: region ${r.index} has no duplicate cell`, new Set(r.cells).size === r.cells.length);
    for (const id of r.cells) {
      check(`${tier}: region ${r.index} cell ${id} is a real cell`, ids.includes(id), id);
      check(`${tier}: regionOfCell[${id}] names region ${r.index}`,
        (ofCell[id] || []).includes(r.index), JSON.stringify(ofCell[id]));
    }
  }
  // Every cell id in regionOfCell is a real cell, and no membership points at a phantom region.
  check(`${tier}: regionOfCell keys are exactly the tier cells`,
    Object.keys(ofCell).length === ids.length && ids.every((id) => id in ofCell));

  // The generated answer key satisfies A/B/C/D by construction.
  const puzzle = Gen.generatePuzzle(tier, 12345);
  if (puzzle) {
    const solved = S.solve(tier, puzzle.givens, { limit: 1 })[0];
    const board = L.emptyBoard(tier);
    for (const id of ids) board[id] = solved[id];
    check(`${tier}: answer key holds Rule C`, L.ruleC(board, tier));
    check(`${tier}: answer key holds Rule D`, L.ruleD(board, tier));
    check(`${tier}: answer key holds A/B/C/D`, L.rulesABCD(board, tier));
  }
}

/* ============================== 2. rule C ============================== */

section('2. Rule C enforcement');

for (const tier of TIERS) {
  const d0 = G.diameterGroups(tier)[0];
  const board = L.emptyBoard(tier);
  board[d0[0]] = 4;
  board[d0[1]] = 4; // two spine cells of one diameter share a value
  check(`${tier}: a repeated diameter value fails Rule C`, L.ruleC(board, tier) === false);
  check(`${tier}: countSolutions prunes a Rule-C clash to zero`,
    S.countSolutions(tier, { [d0[0]]: 4, [d0[1]]: 4 }, { limit: 1 }) === 0);

  const board2 = L.emptyBoard(tier);
  board2[d0[0]] = 4;
  board2[d0[1]] = 5;
  check(`${tier}: distinct diameter values pass Rule C`, L.ruleC(board2, tier) === true);
}

/* ============================== 3. necessity ============================== */

section('3. C and D are each load-bearing');

// 3a. Per-puzzle: A/B/C/D pins exactly one board, while A/B/C alone (no D) and A/B alone (no C, no
// D) each admit more than one. Both C and D are necessary given the rules beneath them.
for (const tier of TIERS) {
  let checked = 0;
  for (let seed = 90000; checked < 3 && seed < 90000 + 400; seed += 1) {
    const puzzle = Gen.generatePuzzle(tier, seed);
    if (!puzzle || !puzzle.unique) continue;
    checked += 1;
    const report = S.puzzleReport(tier, puzzle.givens);
    const label = `${tier}#${seed}`;
    check(`${label}: unique under A/B/C/D`, report.solutionsWithD === 1,
      `withD=${report.solutionsWithD}`);
    check(`${label}: D necessary (A/B/C alone has >1 solution)`, report.solutionsWithoutD >= 2,
      `withoutD=${report.solutionsWithoutD}`);
    check(`${label}: the full rule set is load-bearing (A/B alone has >1 solution)`,
      report.solutionsWithoutDandC >= 2, `withoutDandC=${report.solutionsWithoutDandC}`);
  }
  check(`${tier}: sampled >=3 puzzles for the necessity check`, checked >= 3, `got ${checked}`);
}

// 3b. Rule-level witness that C is NOT implied by A/B: some complete A/B board violates Rule C on
// every tier, so C genuinely removes boards that A/B alone would allow.
for (const tier of TIERS) {
  const abBoards = S.solve(tier, {}, { useC: false, useD: false, limit: 12 });
  const violating = abBoards.filter((b) => !L.ruleC(b, tier)).length;
  check(`${tier}: Rule C removes boards that A/B admits`, violating > 0,
    `${violating}/${abBoards.length} A/B boards violate C`);
}

// 3c. Rule-level witness that D is NOT implied by A/B/C: some complete A/B/C board violates the
// region rule, so D genuinely removes boards the base rules would allow.
for (const tier of TIERS) {
  const abcBoards = S.solve(tier, {}, { useC: true, useD: false, limit: 12 });
  const violating = abcBoards.filter((b) => !L.ruleD(b, tier)).length;
  check(`${tier}: Rule D removes boards that A/B/C admits`, violating > 0,
    `${violating}/${abcBoards.length} A/B/C boards violate D`);
}

/* ============================== 4. bank structure ============================== */

section('4. daily-bank.json structure & gates');

const bank = loadJson('daily-bank.json');
const pool = loadJson('freeplay-pool.json');
const summary = loadJson('build-summary.json');

if (!bank) {
  check('daily-bank.json exists (run reports/build-banks.js first)', false, 'file missing');
} else {
  check('bank ruleVersionRoot is shape-echo-regions-v1', bank.ruleVersionRoot === 'shape-echo-regions-v1', bank.ruleVersionRoot);
  check('bank timezone is Asia/Tokyo', bank.timeZone === 'Asia/Tokyo', bank.timeZone);
  check('bank declares 400 days', bank.days === 400, String(bank.days));
  check('bank startDate is a real date', /^\d{4}-\d{2}-\d{2}$/.test(bank.startDate), bank.startDate);

  for (const tier of TIERS) {
    const t = bank.tiers[tier];
    if (!check(`${tier}: present in bank`, !!t)) continue;
    check(`${tier}: 400 entries`, t.entryCount === 400, String(t.entryCount));
    check(`${tier}: 400 unique canonicals`, t.uniqueCanonicals === 400, String(t.uniqueCanonicals));
    check(`${tier}: verified flag true`, t.verified === true);
    check(`${tier}: no problems`, Array.isArray(t.problems) && t.problems.length === 0,
      JSON.stringify((t.problems || []).slice(0, 3)));
    check(`${tier}: rule version matches Daily.ruleVersionFor`,
      t.ruleVersion === Daily.ruleVersionFor(tier), t.ruleVersion);

    let datesConsecutive = true;
    let expected = bank.startDate;
    const canon = new Set();
    for (const entry of t.entries) {
      if (entry.dateKey !== expected) datesConsecutive = false;
      expected = Daily.nextDateKey(expected);
      if (canon.has(entry.canonical)) check(`${tier}: canonical repeats at ${entry.dateKey}`, false);
      canon.add(entry.canonical);
      if (entry.unique !== true) check(`${tier}: ${entry.dateKey} not unique`, false);
      if (entry.dNecessary !== true) check(`${tier}: ${entry.dateKey} rule D not necessary`, false);
      if (!entry.logic || entry.logic.solved !== true) check(`${tier}: ${entry.dateKey} needs guessing`, false);
      if (entry.ruleVersion !== Daily.ruleVersionFor(tier)) check(`${tier}: ${entry.dateKey} rule version mismatch`, false);
    }
    check(`${tier}: dates run consecutively from startDate`, datesConsecutive);
    check(`${tier}: entry canonicals are all distinct`, canon.size === 400, String(canon.size));
  }
}

/* ============================== 5. determinism / dedup ============================== */

section('5. determinism & strict dedup');

if (bank) {
  for (const tier of TIERS) {
    const t = bank.tiers[tier];
    if (!t) continue;
    // Re-derive a sample of days from identity alone and require a byte-for-byte match.
    const sampleIdx = [0, 1, 17, 199, 399];
    for (const idx of sampleIdx) {
      const entry = t.entries[idx];
      if (!entry) continue;
      const re = Daily.resolveEntry(entry.dateKey, tier, new Set());
      check(`${tier} ${entry.dateKey}: re-resolves to the shipped givens`,
        re && JSON.stringify(re.givens) === JSON.stringify(entry.givens));
      check(`${tier} ${entry.dateKey}: re-resolves to the shipped canonical`,
        re && re.canonical === entry.canonical);
    }
  }

  // Canonical stability: a dihedral image of a shipped puzzle keeps the same signature (so dedup
  // catches a plain rotation / mirror as a repeat).
  for (const tier of TIERS) {
    const t = bank.tiers[tier];
    if (!t || !t.entries[0]) continue;
    const entry = t.entries[0];
    for (const geom of [{ rotate: 2, reflect: false }, { rotate: 1, reflect: true }, { rotate: 4, reflect: true }]) {
      const g2 = C.transformBoard(tier, entry.givens, geom);
      const sig = C.canonicalSignature(tier, { givens: g2 });
      check(`${tier}: canonical invariant under rotate=${geom.rotate} reflect=${geom.reflect}`,
        sig === entry.canonical);
    }
  }
}

/* ============================== 6. free play pool ============================== */

section('6. Free Play pool');

if (pool && bank) {
  for (const tier of TIERS) {
    const p = pool.tiers[tier];
    if (!check(`${tier}: present in freeplay pool`, !!p)) continue;
    check(`${tier}: pool count is 60`, p.count === 60, String(p.count));
    const t = bank.tiers[tier];
    const reserved = new Set((t ? t.entries : []).map((e) => e.canonical));
    const seen = new Set();
    let overlap = 0;
    let repeats = 0;
    for (const entry of p.entries) {
      if (reserved.has(entry.canonical)) overlap += 1;
      if (seen.has(entry.canonical)) repeats += 1;
      seen.add(entry.canonical);
      if (entry.unique !== true) check(`${tier}: pool entry ${entry.id} not unique`, false);
      if (entry.dNecessary !== true) check(`${tier}: pool entry ${entry.id} rule D not necessary`, false);
    }
    check(`${tier}: pool excludes every reserved daily canonical`, overlap === 0, `overlap=${overlap}`);
    check(`${tier}: pool has no internal repeat`, repeats === 0, `repeats=${repeats}`);
  }
} else if (!pool) {
  check('freeplay-pool.json exists', false, 'file missing');
}

/* ============================== 7. Hard/Hell separation ============================== */

section('7. Hard/Hell difficulty separation');

const sep = loadJson('round3-difficulty-separation.json', REPORTS_DIR);
if (!sep) {
  check('round3-difficulty-separation.json exists', false, 'file missing');
} else {
  check('overall complexity ratio Hell/Hard >= 1.20', sep.complexity >= 1.2, String(sep.complexity));
  check('advanced-step ratio Hell/Hard >= 1.20', sep.advancedSteps >= 1.2, String(sep.advancedSteps));
  check('probe-count ratio Hell/Hard >= 1.20', sep.probes >= 1.2, String(sep.probes));
}

/* ============================== 8. difficulty sub-level ladder ============================== */

section('8. difficulty sub-level ladder');

// 8a. The static ladder: which tiers split, into how many rungs, and how the ids parse & label.
check('Medium/Hard/Hell open into 3 sub-levels each',
  Diff.SUBLEVELS.medium === 3 && Diff.SUBLEVELS.hard === 3 && Diff.SUBLEVELS.hell === 3,
  JSON.stringify(Diff.SUBLEVELS));
check('Beginner/Easy stay a single rung',
  Diff.SUBLEVELS.beginner === 1 && Diff.SUBLEVELS.easy === 1, JSON.stringify(Diff.SUBLEVELS));
for (const tier of ['medium', 'hard', 'hell']) {
  const t = Diff.LEVEL_TARGETS[tier];
  const lo = Diff.PROFILES[tier].clues[0];
  check(`${tier}: Level 3 is the lean base (no target)`, t[3] === null, JSON.stringify(t));
  check(`${tier}: the targets rise towards the gentlest rung and clear the lean base`,
    t[2] > lo && t[1] > t[2], `targets ${JSON.stringify(t)} vs lean base ${lo}`);
  check(`${tier}: opens into exactly 3 pickable ids`, Diff.difficultyIdsForTier(tier).length === 3);
  check(`${tier}: difficultyInfo carries the target and the layer`,
    Diff.difficultyInfo(`${tier}-1`).targetClues === t[1]
    && Diff.difficultyInfo(`${tier}-3`).targetClues === null
    && Diff.difficultyInfo(`${tier}-2`).layer === Diff.profileFor(tier).layer);
}
check('a bare tier name is its hardest rung (Level 3)',
  Diff.parseDifficulty('medium').level === 3 && Diff.parseDifficulty('medium').id === 'medium-3');
check('a bare single-rung tier stays level-less', Diff.parseDifficulty('beginner').level === null);
check('difficultyLabel names the sub-level',
  Diff.difficultyLabel('medium', 2) === 'Medium · Level 2'
  && Diff.difficultyLabel('hard', 1) === 'Hard · Level 1'
  && Diff.difficultyLabel('easy', null) === 'Easy');
check('DIFFICULTY_ORDER lists every rung, gentlest first inside a tier',
  JSON.stringify(Diff.DIFFICULTY_ORDER) === JSON.stringify([
    'beginner', 'easy',
    'medium-1', 'medium-2', 'medium-3',
    'hard-1', 'hard-2', 'hard-3',
    'hell-1', 'hell-2', 'hell-3',
  ]), JSON.stringify(Diff.DIFFICULTY_ORDER));

// 8b. Fresh generator checks: the three rungs of a tier share ONE answer key, the clue count only
// grows towards the gentler rung, the clue sets nest, and every rung passes the full gate.
const clueIds = (givens) => Object.keys(givens).filter((id) => givens[id] != null);
for (const tier of ['medium', 'hard', 'hell']) {
  const layer = Diff.profileFor(tier).layer;
  let draws = 0;
  for (let seed = 4100; draws < 2 && seed < 4100 + 40; seed += 1) {
    const drawn = Gen.generateTierLevels(tier, seed * 131);
    if (!drawn) continue;
    draws += 1;
    const label = `${tier}#${seed}`;
    const l3 = drawn.difficulties[3];
    const l2 = drawn.difficulties[2];
    const l1 = drawn.difficulties[1];
    if (!check(`${label}: all three rungs drawn`, !!(l1 && l2 && l3))) continue;
    check(`${label}: clue count rises towards the gentler rung (3 < 2 < 1)`,
      l3.givenCount < l2.givenCount && l2.givenCount < l1.givenCount,
      `${l3.givenCount}/${l2.givenCount}/${l1.givenCount}`);
    check(`${label}: recorded work falls as the rung gets easier`,
      l1.logic.stepCount <= l2.logic.stepCount && l2.logic.stepCount <= l3.logic.stepCount,
      `${l3.logic.stepCount}/${l2.logic.stepCount}/${l1.logic.stepCount}`);
    const k3 = new Set(clueIds(l3.givens));
    const k2 = new Set(clueIds(l2.givens));
    const k1 = new Set(clueIds(l1.givens));
    check(`${label}: clue sets nest (L3 subset of L2 subset of L1)`,
      [...k3].every((id) => k2.has(id) && l2.givens[id] === l3.givens[id])
      && [...k2].every((id) => k1.has(id) && l1.givens[id] === l2.givens[id]));
    for (const [name, lv, level] of [['3', l3, 3], ['2', l2, 2], ['1', l1, 1]]) {
      check(`${label} L${name}: unique & D-necessary`, lv.unique === true && lv.dNecessary === true);
      check(`${label} L${name}: logic-solvable and uses rule D`,
        !!lv.logic && lv.logic.solved === true && lv.logic.usedRuleD === true);
      // The generator names the rung it drew; the rule version is stamped by the Daily layer, because
      // the versions live in the release manifest (solver/daily.js) rather than with the drawing code.
      // The bank-level rule versions are asserted in 8c.
      check(`${label} L${name}: names its own difficulty id`,
        lv.difficultyId === Diff.difficultyId(tier, level), `${lv.difficultyId} vs ${Diff.difficultyId(tier, level)}`);
      if (layer === 'advanced') {
        check(`${label} L${name}: keeps the advanced layer`, lv.logic.layer === 'advanced', lv.logic.layer);
      }
    }
  }
  check(`${tier}: sampled >=2 fresh level sets`, draws >= 2, `got ${draws}`);
}

// 8c. Bank-level ladder: the frozen bank carries the sub-level metadata and EVERY published day's
// ladder is honest, checked straight from the stored base clue set plus each rung's `revealed` ids.
if (bank) {
  check('bank carries the sub-level metadata',
    JSON.stringify(bank.sublevels) === JSON.stringify(Diff.SUBLEVELS)
    && JSON.stringify(bank.levelTargets) === JSON.stringify(Diff.LEVEL_TARGETS)
    && JSON.stringify(bank.difficultyOrder) === JSON.stringify(Diff.DIFFICULTY_ORDER));
  for (const tier of ['medium', 'hard', 'hell']) {
    const t = bank.tiers[tier];
    if (!check(`${tier}: present in bank (sub-levels)`, !!t)) continue;
    const layer = Diff.profileFor(tier).layer;
    let problems = 0;
    let first = '';
    const note = (msg) => { problems += 1; if (!first) first = msg; };
    for (const entry of t.entries) {
      const lv = entry.levels || {};
      for (const k of ['1', '2', '3']) {
        const r = lv[k];
        if (!r) { note(`${entry.dateKey} missing L${k}`); continue; }
        if (r.difficultyId !== Diff.difficultyId(tier, Number(k))) note(`${entry.dateKey} L${k} idle=${r.difficultyId}`);
        if (r.ruleVersion !== Daily.ruleVersionFor(r.difficultyId)) note(`${entry.dateKey} L${k} ruleVersion`);
        if (r.unique !== true || r.dNecessary !== true) note(`${entry.dateKey} L${k} gate`);
        if (!r.logic || r.logic.solved !== true || r.logic.usedRuleD !== true) note(`${entry.dateKey} L${k} logic`);
        if (layer === 'advanced' && (!r.logic || r.logic.layer !== 'advanced')) note(`${entry.dateKey} L${k} layer`);
      }
      if (!lv['1'] || !lv['2'] || !lv['3']) continue;
      const base = entry.givens;
      const baseCount = entry.givenCount;
      if (!(lv['1'].givenCount > lv['2'].givenCount && lv['2'].givenCount > lv['3'].givenCount)) {
        note(`${entry.dateKey} clue gradient ${lv['3'].givenCount}/${lv['2'].givenCount}/${lv['1'].givenCount}`);
      }
      if (!(lv['1'].logic.stepCount <= lv['2'].logic.stepCount && lv['2'].logic.stepCount <= lv['3'].logic.stepCount)) {
        note(`${entry.dateKey} work gradient`);
      }
      // A rung's `revealed` lists every cell it adds to the LEAN BASE - that is exactly how the API
      // rebuilds it (`givens = base + revealed`). So Level 2's ids must all appear in Level 1's, and
      // neither may touch a cell the base already gives.
      const rev2 = new Set(lv['2'].revealed || []);
      const rev1 = new Set(lv['1'].revealed || []);
      for (const id of rev2) if (base[id] != null) note(`${entry.dateKey} L2 reveals a base clue ${id}`);
      for (const id of rev1) if (base[id] != null) note(`${entry.dateKey} L1 reveals a base clue ${id}`);
      for (const id of rev2) if (!rev1.has(id)) note(`${entry.dateKey} L1 drops an L2 reveal ${id}`);
      if (lv['2'].givenCount !== baseCount + rev2.size) note(`${entry.dateKey} L2 count mismatch`);
      if (lv['1'].givenCount !== baseCount + rev1.size) note(`${entry.dateKey} L1 count mismatch`);
    }
    check(`${tier}: every published day's sub-level ladder is honest`, problems === 0, first);
  }

  // 8d. Reconstruction: the base re-derives byte-for-byte and each rung rebuilds as `base + revealed`.
  for (const tier of ['medium', 'hard', 'hell']) {
    const t = bank.tiers[tier];
    if (!t || !t.entries[0]) continue;
    const entry = t.entries[0];
    const record = Daily.resolveDaily(entry.dateKey, tier, new Set());
    check(`${tier} ${entry.dateKey}: the lean base re-derives byte-for-byte`,
      !!record && JSON.stringify(record.givens) === JSON.stringify(entry.givens));
    if (!record) continue;
    for (const k of ['1', '2', '3']) {
      const bankRev = new Set((entry.levels[k] && entry.levels[k].revealed) || []);
      const recRev = new Set((record.levels[k] && record.levels[k].revealed) || []);
      check(`${tier} ${entry.dateKey}: L${k} revealed set re-derives`,
        bankRev.size === recRev.size && [...bankRev].every((id) => recRev.has(id)),
        `${[...bankRev].join(',')} vs ${[...recRev].join(',')}`);
      const rebuilt = { ...entry.givens };
      for (const id of bankRev) rebuilt[id] = record.solution[id];
      const count = clueIds(rebuilt).length;
      check(`${tier} ${entry.dateKey}: L${k} rebuilds to its recorded clue count`,
        count === entry.levels[k].givenCount, `${count} vs ${entry.levels[k].givenCount}`);
    }
  }
}

/* ------------------------------ summary ------------------------------ */

process.stdout.write(`\n${'-'.repeat(46)}\n`);
process.stdout.write(`PASSED: ${passed}   FAILED: ${failures.length}\n`);
if (failures.length) {
  process.stdout.write('failing checks:\n');
  for (const f of failures.slice(0, 40)) process.stdout.write(`  - ${f.name}${f.detail ? `  (${f.detail})` : ''}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write('ALL ROUND 3 NODE GATES PASS\n');
}
