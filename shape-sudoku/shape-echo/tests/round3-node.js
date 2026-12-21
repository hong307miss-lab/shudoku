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
 *   7. separation - the recorded Hard/Hell difficulty separation meets the bar.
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
