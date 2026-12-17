'use strict';

/**
 * Shape Shift - Hard : round-9 research runner (twenty-cell butterfly).
 *
 * This one script produces the machine-checkable evidence behind the round-9 delivery. It never
 * touches the shipped runtime: Hard is still "Coming Soon" everywhere a player can see it, so the
 * runner reproduces the daily / free-play pipeline itself instead of asking `generator/daily.js`
 * (which deliberately refuses Hard) for a puzzle. What it measures:
 *
 *   1. model census      - the geometry and the four rule-subset spaces of Easy / Medium / Hard;
 *   2. difficulty        - Easy vs Medium vs Hard on the SAME recorded-reasoning standard: each is
 *                          solved by `logic-solver.js`, the deductions are split by rule family, and
 *                          each level is re-solved with a rule family withheld. "Harder" is then a
 *                          distribution comparison, not a single step count;
 *   3. daily feasibility - a strict, canonical-deduped calendar for 30 / 100 / 365 / 400 days, with
 *                          determinism, failure and timing reported for each length;
 *   4. free play         - whether fresh, legal, gate-passing puzzles can keep coming from a stream
 *                          that excludes every reserved daily puzzle;
 *   5. geometry          - the cell coordinates, mirror pairs, band paths and OPEN / FOLD structure a
 *                          later UI would draw.
 *
 * Usage:
 *   node shape-sudoku/shape-shift-easy/reports/run-round9-hard-model.js [samples] [startDate]
 *
 * Writes reports/round9-{model-census,geometry}.json and
 * reports/round9-{difficulty-evidence,daily-feasibility,freeplay}.{md,json}.
 */

const fs = require('node:fs');
const path = require('node:path');

const { modelFor } = require('../solver/model.js');
const logic = require('../solver/logic-solver.js');
const G = require('../generator/shape-shift-generator.js');
const daily = require('../generator/daily.js');

const REPORT_DIR = __dirname;
const SAMPLES = Number(process.argv[2] || 12);
const START = process.argv[3] || '2026-12-07';
const SPAN_DAYS = 365;
const DIFFICULTIES = ['easy', 'medium', 'hard'];

/**
 * The rule version Hard WOULD carry when it ships. `generator/manifest.js` is deliberately left
 * alone this round (its own test freezes Hard's fallback to the Easy version while Hard is locked),
 * so the research runner assumes this value and says so, rather than silently riding the Easy seed.
 */
const HARD_RULE_VERSION = 'shape-shift-hard-rules-v1';

/* --------------------------------- helpers --------------------------------- */

const mean = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);
const round1 = (x) => +x.toFixed(1);
const quantile = (values, q) => {
  if (values.length === 0) return 0;
  const s = values.slice().sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * q))];
};

const withoutFold = (model) => ({ ...model, MIRROR_PAIRS: [] });
const withoutRibs = (model) => ({ ...model, effectiveVeins: () => [] });
const wingRuleOnly = (model) => withoutRibs(withoutFold(model));

/** Rule-sequence run-length form, e.g. `AABBCCC` -> `A x2 -> B x2 -> C x3`. */
function ruleRuns(sequence) {
  const runs = [];
  for (const rule of sequence) {
    const last = runs[runs.length - 1];
    if (last && last.rule === rule) last.count += 1;
    else runs.push({ rule, count: 1 });
  }
  return runs;
}

/**
 * Recorded reasoning for one puzzle under one model: step counts by rule family, how the board
 * degrades when a rule family is withheld, the fixpoint pass count, and the solution-space counts.
 * Identical treatment for every level, which is what makes the comparison fair.
 */
function analyse(givens, model) {
  const full = logic.logicSolve(givens, model);
  const stepsByRule = { A: 0, B: 0, C: 0 };
  const removedByRule = { A: 0, B: 0, C: 0 };
  const cellsByRule = { A: new Set(), B: new Set(), C: new Set() };
  for (const step of full.steps) {
    stepsByRule[step.rule] += 1;
    removedByRule[step.rule] += step.removed.length;
    cellsByRule[step.rule].add(step.cell);
  }
  const gate = model.dualNecessity(givens);
  return {
    givens,
    givenCount: Object.values(givens).filter((v) => v !== null && v !== undefined).length,
    solved: full.solved,
    stepCount: full.stepCount,
    passes: full.passes,
    stepsByRule,
    removedByRule,
    cellsTouched: new Set(full.steps.map((s) => s.cell)).size,
    crossWingSteps: stepsByRule.B,
    alternations: Math.max(0, ruleRuns(full.steps.map((s) => s.rule)).length - 1),
    unsolvedWingRuleOnly: logic.logicSolve(givens, wingRuleOnly(model)).unsolvedCells.length,
    unsolvedWithoutFold: logic.logicSolve(givens, withoutFold(model)).unsolvedCells.length,
    unsolvedWithoutRibs: logic.logicSolve(givens, withoutRibs(model)).unsolvedCells.length,
    solutionsFull: gate.full,
    solutionsNoFold: gate.noFolds,
    solutionsNoRib: gate.noVeins,
  };
}

/* ------------------------------ 1. model census ------------------------------ */

function census(difficulty) {
  const m = modelFor(difficulty);
  const censusModel = {
    difficulty,
    modelId: m.MODEL_ID,
    canvas: m.CANVAS,
    wingCells: m.LEFT_IDS.length,
    fillableCells: m.CELL_IDS.length,
    bodyDecorations: m.BODY_IDS.length,
    values: m.WING_VALUES.length,
    foldSum: m.FOLD_SUM,
    veins: m.VEINS.length,
    effectiveVeins: m.effectiveVeins().length,
    decorativeVeins: m.decorativeVeins().length,
    veinLengths: [...new Set(m.VEINS.map((v) => v.cells.length))].sort(),
    solutionSpace: m.solutionLefts().length,
    spaceNoVeins: m.countSolutionsNoVeins({}),
    spaceNoFolds: m.countSolutionsNoFolds({}),
    geometricSymmetries: m.geometricSymmetries().length,
    geometricIds: m.geometricSymmetries().map((g) => g.id).sort(),
    symmetryOrder: m.symmetryTransforms().length,
  };
  return censusModel;
}

/* --------------------------- 2. difficulty evidence --------------------------- */

/**
 * The Hard "daily puzzle" for one date, reproducing `generator/manifest.resolveEntry`'s seed recipe
 * (date + difficulty + rule version) without going through `daily.js`, which refuses Hard on purpose.
 */
function hardPuzzle(dateKey, avoid) {
  const id = `shape-shift-hard-${dateKey}`;
  const identity = `${id}@${HARD_RULE_VERSION}`;
  for (let salt = 0; salt <= 64; salt += 1) {
    const seed = G.hashSeed(salt === 0 ? identity : `${identity}#${salt}`);
    const puzzle = G.generatePuzzle(seed, { ...G.profileFor('hard'), avoid });
    if (puzzle) return { id, identity, seed, salt, puzzle };
  }
  return null;
}

function representativeDates(samples, startDate, spanDays) {
  const dates = [];
  for (let i = 0; i < samples; i += 1) dates.push(daily.addDays(startDate, Math.round((spanDays / samples) * i)));
  return dates;
}

function collectDifficulty(samples, startDate, spanDays) {
  const dates = representativeDates(samples, startDate, spanDays);
  const rows = dates.map((date) => {
    const row = { date };
    for (const difficulty of DIFFICULTIES) {
      const puzzle = difficulty === 'hard'
        ? hardPuzzle(date, new Set()).puzzle
        : daily.dailyPuzzle(date, { difficulty }).puzzle;
      row[difficulty] = analyse(puzzle.givens, modelFor(difficulty));
      row[`${difficulty}Id`] = `shape-shift-${difficulty}-${date}`;
    }
    return row;
  });

  const summarise = (difficulty) => {
    const list = rows.map((r) => r[difficulty]);
    const steps = list.map((a) => a.stepCount);
    return {
      samples: list.length,
      solveRate: list.filter((a) => a.solved).length / list.length,
      givensMin: Math.min(...list.map((a) => a.givenCount)),
      givensMax: Math.max(...list.map((a) => a.givenCount)),
      stepsMin: Math.min(...steps),
      stepsP25: quantile(steps, 0.25),
      stepsMedian: quantile(steps, 0.5),
      stepsP75: quantile(steps, 0.75),
      stepsMax: Math.max(...steps),
      avgSteps: round1(mean(steps)),
      avgStepsA: round1(mean(list.map((a) => a.stepsByRule.A))),
      avgStepsB: round1(mean(list.map((a) => a.stepsByRule.B))),
      avgStepsC: round1(mean(list.map((a) => a.stepsByRule.C))),
      avgCrossWingSteps: round1(mean(list.map((a) => a.crossWingSteps))),
      avgAlternations: round1(mean(list.map((a) => a.alternations))),
      avgPasses: round1(mean(list.map((a) => a.passes))),
      avgCellsTouched: round1(mean(list.map((a) => a.cellsTouched))),
      avgUnsolvedWingRuleOnly: round1(mean(list.map((a) => a.unsolvedWingRuleOnly))),
      avgUnsolvedWithoutFold: round1(mean(list.map((a) => a.unsolvedWithoutFold))),
      avgUnsolvedWithoutRibs: round1(mean(list.map((a) => a.unsolvedWithoutRibs))),
      daysUsingFold: list.filter((a) => a.stepsByRule.B > 0).length,
      daysUsingRibs: list.filter((a) => a.stepsByRule.C > 0).length,
      daysUsingAllThree: list.filter((a) => a.stepsByRule.A && a.stepsByRule.B && a.stepsByRule.C).length,
    };
  };

  // Distribution overlap on the same measuring stick: what share of Hard days sit at or below the
  // Medium median for each metric. Heavy overlap on every metric would mean Hard is not distinct.
  const per = (difficulty, key) => rows.map((r) => r[difficulty][key]);
  const overlap = {};
  for (const key of ['stepCount', 'crossWingSteps', 'alternations', 'unsolvedWithoutFold', 'passes']) {
    const medium = per('medium', key);
    const hard = per('hard', key);
    const mediumMedian = quantile(medium, 0.5);
    overlap[key] = {
      mediumMedian,
      hardMedian: quantile(hard, 0.5),
      shareOfHardAtOrBelowMediumMedian: +(hard.filter((v) => v <= mediumMedian).length / hard.length).toFixed(3),
    };
  }

  return {
    samples,
    startDate,
    spanDays,
    models: Object.fromEntries(DIFFICULTIES.map((d) => [d, census(d)])),
    summary: Object.fromEntries(DIFFICULTIES.map((d) => [d, summarise(d)])),
    overlap,
    rows,
  };
}

/* --------------------------- 3. daily feasibility --------------------------- */

function collectFeasibility(daysList, startDate) {
  const results = {};
  for (const days of daysList) {
    const avoid = new Set();
    const rows = [];
    const failures = [];
    let dateKey = startDate;
    const wallStart = Date.now();
    for (let i = 0; i < days; i += 1) {
      const t0 = Date.now();
      const entry = hardPuzzle(dateKey, avoid);
      const elapsedMs = Date.now() - t0;
      if (!entry) { failures.push({ dateKey, reason: 'pool-exhausted' }); dateKey = daily.nextDateKey(dateKey); continue; }

      // Determinism: the same day, drawn again with no dedup memory, must be the same puzzle.
      const again = hardPuzzle(dateKey, new Set());
      const stable = Boolean(again) && JSON.stringify(again.puzzle.givens) === JSON.stringify(entry.puzzle.givens);

      const p = entry.puzzle;
      const ok = p.legal && p.unique && p.gate.pass && p.logic.solved && stable;
      if (!ok) failures.push({ dateKey, reason: stable ? 'gate-or-logic' : 'unstable-same-day' });

      avoid.add(p.canonical);
      rows.push({
        dateKey, id: entry.id, seed: entry.seed, salt: entry.salt, ok, stable,
        givenCount: p.givenCount, stepCount: p.logic.stepCount, unique: p.unique,
        noFolds: p.gate.noFolds, noVeins: p.gate.noVeins, attempts: p.attempts,
        usedFallback: p.usedFallback, elapsedMs, canonical: p.canonical,
      });
      dateKey = daily.nextDateKey(dateKey);
    }
    const wallMs = Date.now() - wallStart;
    const canonicals = new Set(rows.map((r) => r.canonical));
    const elapsed = rows.map((r) => r.elapsedMs);
    results[days] = {
      days,
      startDate,
      endDate: rows.length ? rows[rows.length - 1].dateKey : null,
      publishable: rows.filter((r) => r.ok).length,
      failures: failures.length,
      failureList: failures.slice(0, 10),
      distinctCanonicals: canonicals.size,
      duplicateCanonicals: rows.length - canonicals.size,
      stableRate: rows.length ? rows.filter((r) => r.stable).length / rows.length : 0,
      fallbackDays: rows.filter((r) => r.usedFallback).length,
      maxAttempts: rows.reduce((a, r) => Math.max(a, r.attempts), 0),
      avgAttempts: round1(mean(rows.map((r) => r.attempts))),
      givenCountMin: rows.length ? Math.min(...rows.map((r) => r.givenCount)) : 0,
      givenCountMax: rows.length ? Math.max(...rows.map((r) => r.givenCount)) : 0,
      avgSteps: round1(mean(rows.map((r) => r.stepCount))),
      totalMs: wallMs,
      avgMs: round1(mean(elapsed)),
      maxMs: Math.max(...elapsed, 0),
      slowDays: rows.filter((r) => r.elapsedMs > 2000).length,
      rows,
    };
  }
  return { ruleVersion: HARD_RULE_VERSION, startDate, results };
}

/* ------------------------------- 4. free play ------------------------------- */

/**
 * Free play must be able to mint fresh puzzles that are NOT any reserved daily puzzle, without
 * looping forever. We reserve the whole 400-day strict calendar, then draw a separate stream of
 * free-play seeds (a different identity prefix), each search excluding both the reserved canonicals
 * and everything already handed out. We also count how many raw draws would have collided with a
 * reserved day, to show the exclusivity is real and not just enforced by the avoid set.
 */
function collectFreePlay(reservedCanonicals, count) {
  const reserved = new Set(reservedCanonicals);
  const issued = new Set(reserved);
  const rows = [];
  let rawCollisions = 0;
  const wallStart = Date.now();
  for (let k = 0; k < count; k += 1) {
    const identity = `shape-shift-hard-freeplay-${k}@${HARD_RULE_VERSION}`;
    const t0 = Date.now();
    const seed = G.hashSeed(identity);
    const puzzle = G.generatePuzzle(seed, { ...G.profileFor('hard'), avoid: issued });
    const elapsedMs = Date.now() - t0;
    if (!puzzle) { rows.push({ k, ok: false, elapsedMs }); continue; }
    // Raw (undeduped) draw, to see whether free play naturally overlaps the reserved calendar.
    const raw = G.generatePuzzle(seed, { ...G.profileFor('hard') });
    if (raw && reserved.has(raw.canonical)) rawCollisions += 1;
    issued.add(puzzle.canonical);
    rows.push({ k, ok: true, givenCount: puzzle.givenCount, stepCount: puzzle.logic.stepCount, attempts: puzzle.attempts, elapsedMs, canonical: puzzle.canonical });
  }
  const okRows = rows.filter((r) => r.ok);
  return {
    reservedDays: reserved.size,
    requested: count,
    produced: okRows.length,
    distinctProduced: new Set(okRows.map((r) => r.canonical)).size,
    newVersusReserved: okRows.filter((r) => !reserved.has(r.canonical)).length,
    rawDrawsCollidingWithReserved: rawCollisions,
    avgAttempts: round1(mean(okRows.map((r) => r.attempts))),
    maxAttempts: okRows.reduce((a, r) => Math.max(a, r.attempts), 0),
    totalMs: Date.now() - wallStart,
    avgMs: round1(mean(rows.map((r) => r.elapsedMs))),
    maxMs: Math.max(...rows.map((r) => r.elapsedMs), 0),
    rows,
  };
}

/* -------------------------------- 5. geometry -------------------------------- */

function geometryForUi() {
  const m = modelFor('hard');
  return {
    modelId: m.MODEL_ID,
    canvas: m.CANVAS,
    foldSum: m.FOLD_SUM,
    values: m.WING_VALUES,
    // OPEN view: where every fillable cell and body decoration sits on the 9x5 grid.
    cells: m.CELLS.map((c) => ({ id: c.id, wing: c.wing, role: c.role, row: c.row, col: c.col })),
    // Mirror pairing: L_i <-> R_i, both by index and by the column reflection c -> 10 - c.
    mirrorPairs: m.MIRROR_PAIRS,
    // Vein (band) paths, left and right; three chained four-cell bands per wing.
    veins: m.VEINS.map((v) => ({ id: v.id, wing: v.wing, cells: v.cells })),
    // FOLD view: folding the right wing onto the left collapses each R_i onto L_i with sum 11.
    fold: {
      pairs: m.MIRROR_PAIRS.map(([l, r]) => ({ left: l, right: r, sum: m.FOLD_SUM })),
      bodyColumn: 5,
    },
  };
}

/* --------------------------------- reporting --------------------------------- */

function writeJson(name, data) {
  const p = path.join(REPORT_DIR, name);
  fs.writeFileSync(p, JSON.stringify(data, null, 2));
  return p;
}

function difficultyMarkdown(report) {
  const L = [];
  const p = (s = '') => L.push(s);
  p('# Shape Shift \u2013 Round 9 : Easy vs Medium vs Hard difficulty evidence');
  p('');
  p(`${report.samples} representative days, sampled every ~${Math.round(report.spanDays / report.samples)} days over a ${report.spanDays}-day span from ${report.startDate}.`);
  p('Every level is measured the SAME way, by `solver/logic-solver.js`: the recorded deductions are');
  p('split by rule family, the board is re-solved with one rule family withheld, and the fixpoint pass');
  p('count and rule-alternation count are recorded. Nothing here is asserted by hand.');
  p('');
  p('## 1. The three models');
  p('');
  p('| property | Easy | Medium | Hard |');
  p('| --- | --- | --- | --- |');
  const rows = [
    ['fillable cells', (m) => `${m.fillableCells} (2 x ${m.wingCells})`],
    ['value domain', (m) => `1..${m.values}`],
    ['fold sum', (m) => m.foldSum],
    ['veins on the board', (m) => m.veins],
    ['effective veins (>= 3 cells)', (m) => m.effectiveVeins],
    ['decorative veins (< 3 cells)', (m) => m.decorativeVeins],
    ['cells per vein', (m) => m.veinLengths.join('/')],
    ['A+B+C solution space', (m) => m.solutionSpace],
    ['A+B space (veins dropped)', (m) => m.spaceNoVeins],
    ['A+C space (fold dropped)', (m) => m.spaceNoFolds],
    ['geometric symmetry group', (m) => `order ${m.geometricSymmetries}`],
    ['full rule-preserving group', (m) => `order ${m.symmetryOrder}`],
  ];
  for (const [label, fn] of rows) p(`| ${label} | ${fn(report.models.easy)} | ${fn(report.models.medium)} | ${fn(report.models.hard)} |`);
  p('');
  p('## 2. Recorded reasoning (averages over the sampled days)');
  p('');
  p('| metric | Easy | Medium | Hard |');
  p('| --- | --- | --- | --- |');
  const s = report.summary;
  const stat = (label, fn) => p(`| ${label} | ${fn(s.easy)} | ${fn(s.medium)} | ${fn(s.hard)} |`);
  stat('days solved with no guessing', (a) => `${(a.solveRate * 100).toFixed(0)}%`);
  stat('clues per day', (a) => `${a.givensMin}\u2013${a.givensMax}`);
  stat('deductions min / median / max', (a) => `${a.stepsMin} / ${a.stepsMedian} / ${a.stepsMax}`);
  stat('average deductions', (a) => a.avgSteps);
  stat('wing rule (A) deductions', (a) => a.avgStepsA);
  stat('fold rule (B) deductions', (a) => a.avgStepsB);
  stat('rib rule (C) deductions', (a) => a.avgStepsC);
  stat('cross-wing deductions (rule B)', (a) => a.avgCrossWingSteps);
  stat('rule alternations per solve', (a) => a.avgAlternations);
  stat('propagation passes per solve', (a) => a.avgPasses);
  stat('distinct cells touched', (a) => a.avgCellsTouched);
  stat('days using the fold rule', (a) => `${a.daysUsingFold}/${a.samples}`);
  stat('days using the rib rule', (a) => `${a.daysUsingRibs}/${a.samples}`);
  stat('days needing all three rules', (a) => `${a.daysUsingAllThree}/${a.samples}`);
  p('');
  p('## 3. Rule starvation (cells left unpinned once a rule family is withheld)');
  p('');
  p('| rule set | Easy | Medium | Hard |');
  p('| --- | --- | --- | --- |');
  stat('wing rule only (A)', (a) => a.avgUnsolvedWingRuleOnly);
  stat('fold dropped (A + C)', (a) => a.avgUnsolvedWithoutFold);
  stat('ribs dropped (A + B)', (a) => a.avgUnsolvedWithoutRibs);
  stat('full rules (A + B + C)', () => 0);
  p('');
  p('## 4. Distribution overlap with Medium (same measuring stick)');
  p('');
  p('For each metric, the share of Hard days that sit at or below the MEDIUM median. A level that is');
  p('genuinely harder should sit mostly ABOVE that line; heavy overlap would mean Hard is only a');
  p('bigger board, not a deeper one.');
  p('');
  p('| metric | Medium median | Hard median | share of Hard \u2264 Medium median |');
  p('| --- | --- | --- | --- |');
  for (const [key, o] of Object.entries(report.overlap)) {
    p(`| ${key} | ${o.mediumMedian} | ${o.hardMedian} | ${(o.shareOfHardAtOrBelowMediumMedian * 100).toFixed(0)}% |`);
  }
  p('');
  p('## 5. Per-day detail');
  p('');
  p('| # | date | level | clues | deductions | A / B / C | cross-wing | alternations | passes | unpinned no-fold | unpinned no-rib | ok |');
  p('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  report.rows.forEach((row, i) => {
    for (const level of ['hard', 'medium', 'easy']) {
      const a = row[level];
      p(`| ${i + 1} | ${row.date} | ${level} | ${a.givenCount} | ${a.stepCount} | ${a.stepsByRule.A} / ${a.stepsByRule.B} / ${a.stepsByRule.C} | ` +
        `${a.crossWingSteps} | ${a.alternations} | ${a.passes} | ${a.unsolvedWithoutFold} | ${a.unsolvedWithoutRibs} | ${a.solved ? 'yes' : 'no'} |`);
    }
  });
  p('');
  return L.join('\n');
}

function feasibilityMarkdown(report) {
  const L = [];
  const p = (s = '') => L.push(s);
  p('# Shape Shift \u2013 Round 9 : Hard daily feasibility (30 / 100 / 365 / 400 days)');
  p('');
  p(`Hard identity assumed: \`shape-shift-hard-YYYY-MM-DD@${report.ruleVersion}\`. Hard is not shipped,`);
  p('so this stream is generated by the round-9 runner (the shipped `generator/daily.js` refuses Hard).');
  p('Each day uses the strict canonical dedup: a candidate already issued in the cycle is replaced,');
  p('never repeated, and a day that cannot be filled is reported as a failure.');
  p('');
  p('| days | publishable | failures | distinct canonicals | duplicates | stable | fallback days | max attempts | givens | avg deductions | total ms | avg ms | max ms | >2s days |');
  p('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const days of Object.keys(report.results).sort((a, b) => a - b)) {
    const r = report.results[days];
    p(`| ${r.days} | ${r.publishable} | ${r.failures} | ${r.distinctCanonicals} | ${r.duplicateCanonicals} | ${(r.stableRate * 100).toFixed(0)}% | ${r.fallbackDays} | ${r.maxAttempts} | ${r.givenCountMin}\u2013${r.givenCountMax} | ${r.avgSteps} | ${r.totalMs} | ${r.avgMs} | ${r.maxMs} | ${r.slowDays} |`);
  }
  p('');
  return L.join('\n');
}

function freeplayMarkdown(report) {
  const L = [];
  const p = (s = '') => L.push(s);
  p('# Shape Shift \u2013 Round 9 : Hard free-play capability');
  p('');
  p(`Reserved daily calendar: ${report.reservedDays} days. Free-play stream requested: ${report.requested}.`);
  p('');
  p('| metric | value |');
  p('| --- | --- |');
  p(`| free-play puzzles produced | ${report.produced} |`);
  p(`| distinct produced | ${report.distinctProduced} |`);
  p(`| new versus every reserved daily puzzle | ${report.newVersusReserved} |`);
  p(`| raw draws that collided with a reserved day (before dedup) | ${report.rawDrawsCollidingWithReserved} |`);
  p(`| average attempts | ${report.avgAttempts} |`);
  p(`| max attempts | ${report.maxAttempts} |`);
  p(`| total time / avg / max | ${report.totalMs} ms / ${report.avgMs} ms / ${report.maxMs} ms |`);
  p('');
  return L.join('\n');
}

/* ----------------------------------- main ----------------------------------- */

function run() {
  const difficulty = collectDifficulty(SAMPLES, START, SPAN_DAYS);
  const feasibility = collectFeasibility([30, 100, 365, 400], START);
  const reserved = feasibility.results[400].rows.map((r) => r.canonical);
  const freeplay = collectFreePlay(reserved, 200);
  const censusAll = Object.fromEntries(DIFFICULTIES.map((d) => [d, census(d)]));
  const geometry = geometryForUi();

  const written = [];
  written.push(writeJson('round9-model-census.json', censusAll));
  written.push(writeJson('round9-geometry.json', geometry));
  written.push(writeJson('round9-difficulty-evidence.json', difficulty));
  fs.writeFileSync(path.join(REPORT_DIR, 'round9-difficulty-evidence.md'), difficultyMarkdown(difficulty));
  written.push(writeJson('round9-daily-feasibility.json', feasibility));
  fs.writeFileSync(path.join(REPORT_DIR, 'round9-daily-feasibility.md'), feasibilityMarkdown(feasibility));
  written.push(writeJson('round9-freeplay.json', freeplay));
  fs.writeFileSync(path.join(REPORT_DIR, 'round9-freeplay.md'), freeplayMarkdown(freeplay));
  return { difficulty, feasibility, freeplay, censusAll, geometry, written };
}

if (require.main === module) {
  const out = run();
  const d = out.difficulty.summary;
  console.log(`hard avgSteps=${d.hard.avgSteps} medium avgSteps=${d.medium.avgSteps} easy avgSteps=${d.easy.avgSteps}`);
  console.log(`hard crossWing=${d.hard.avgCrossWingSteps} alternations=${d.hard.avgAlternations} unpinnedNoFold=${d.hard.avgUnsolvedWithoutFold}`);
  for (const days of Object.keys(out.feasibility.results).sort((a, b) => a - b)) {
    const r = out.feasibility.results[days];
    console.log(`days=${r.days} publishable=${r.publishable} failures=${r.failures} distinct=${r.distinctCanonicals} maxAttempts=${r.maxAttempts} totalMs=${r.totalMs}`);
  }
  console.log(`freeplay produced=${out.freeplay.produced} new=${out.freeplay.newVersusReserved} rawCollisions=${out.freeplay.rawDrawsCollidingWithReserved} avgMs=${out.freeplay.avgMs}`);
  console.log(`written ${out.written.length} json files + 3 md files`);
}

module.exports = { census, analyse, hardPuzzle, collectDifficulty, collectFeasibility, collectFreePlay, geometryForUi, run };
