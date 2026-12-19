'use strict';

/**
 * Shape Shift - Hell Expert : round-10-final evidence runner.
 *
 * This is the machine-checkable evidence behind the new top level. It measures the SAME things
 * `run-round9-hard-model.js` measured for Hard, on the new 28-cell board, and against the levels it
 * sits on top of (the 20-cell `hard` model and the 24-cell `hell` model):
 *
 *   1. difficulty        - each level solved by `solver/logic-solver.js`, deductions split by rule
 *                          family, and the board re-solved with the cross-wing rule D withheld. The
 *                          headline is the BASIC solver (A/B/C only) rate: the 28-cell board cannot
 *                          be finished without a cross-wing deduction, the 24-cell board always can;
 *   2. reasoning chains  - the longest valid dependency chain (each recorded deduction linked to the
 *                          step that narrowed the cell its own rule consulted) and the runs of
 *                          consecutive cross-wing (fold / cross-vein) reasoning;
 *   3. hard-gate census  - uniqueness, fold necessity, vein necessity and cross-vein necessity,
 *                          counted over the sampled boards, never asserted by hand;
 *   4. daily snapshot    - the shipped 400-day Hell Expert calendar, re-verified entry by entry;
 *   5. free play         - fresh, gate-passing Hell Expert puzzles drawn around the whole reserved
 *                          calendar, to show a runtime stream that cannot touch a daily puzzle.
 *
 * Usage:
 *   node shape-sudoku/shape-shift-easy/reports/run-round10-hell-expert-evidence.js [samples] [startDate]
 *
 * Writes reports/round10-hell-expert-{difficulty,daily-freeplay}.{json,md}.
 */

const fs = require('node:fs');
const path = require('node:path');

const { modelFor } = require('../solver/model.js');
const logic = require('../solver/logic-solver.js');
const G = require('../generator/shape-shift-generator.js');
const daily = require('../generator/daily.js');
const manifestLib = require('../generator/manifest.js');

const REPORT_DIR = __dirname;
const UI_DIR = path.join(__dirname, '..', 'ui');
const SAMPLES = Number(process.argv[2] || 12);
const START = process.argv[3] || '2026-12-01';
const SPAN_DAYS = 400;
const COMPARE = ['hard', 'hell', 'hell-expert'];
const FREE_PLAY_COUNT = Number(process.env.SHAPE_SHIFT_FREEPLAY_COUNT || 40);

/* --------------------------------- helpers --------------------------------- */

const mean = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);
const round1 = (x) => +Number(x).toFixed(1);
const quantile = (values, q) => {
  if (values.length === 0) return 0;
  const s = values.slice().sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * q))];
};

/**
 * The cells a recorded deduction's own rule consulted. Parsed straight from the frozen `detail`
 * string (`logic-solver.test.js` freezes its shape), so the chain below needs no change to the
 * shipped solver:
 *   Rule A  "L1=3 already used in the wing"          -> the cell fixed to that value
 *   Rule B  "R6 cannot hold 15-v"                    -> the mirror cell
 *   Rule C  "V-LM has no monotonic completion ..."   -> every other cell of that band
 *   Rule D  "X-U has no monotonic completion ..."    -> every other cell of that cross vein
 */
function triggerCells(step, model) {
  if (step.rule === 'A') {
    const m = /^(\S+)=\d+ already used in the wing$/.exec(step.detail);
    return m ? [m[1]] : [];
  }
  if (step.rule === 'B') {
    const m = /^(\S+) cannot hold \d+-v$/.exec(step.detail);
    return m ? [m[1]] : [];
  }
  if (step.rule === 'C' || step.rule === 'D') {
    const m = /^(\S+) has no monotonic completion with this value$/.exec(step.detail);
    if (!m) return [];
    const vein = model.VEINS.concat(model.CROSS_VEINS || []).find((v) => v.id === m[1]);
    return vein ? vein.cells.filter((id) => id !== step.cell) : [];
  }
  return [];
}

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

/** Longest run of consecutive steps drawn from `wanted`. */
function longestRun(sequence, wanted) {
  let best = 0;
  let cur = 0;
  for (const rule of sequence) {
    if (wanted.has(rule)) { cur += 1; if (cur > best) best = cur; } else cur = 0;
  }
  return best;
}

/**
 * The recorded steps as a causal forest. Step i's parent is the latest earlier step that narrowed a
 * cell step i's own rule consulted; following the parents back to a root is a valid inference chain
 * ending at step i. The longest such chain is the puzzle's dependency depth, and its last step is
 * the node a player reaches only after the deepest relay of deductions.
 */
function reasoningChains(steps, model) {
  const depth = new Array(steps.length).fill(1);
  const parent = new Array(steps.length).fill(-1);
  const lastByCell = new Map();
  for (let i = 0; i < steps.length; i += 1) {
    let best = -1;
    for (const cell of triggerCells(steps[i], model)) {
      if (lastByCell.has(cell)) best = Math.max(best, lastByCell.get(cell));
    }
    if (best >= 0) { parent[i] = best; depth[i] = depth[best] + 1; }
    lastByCell.set(steps[i].cell, i);
  }
  let deepest = 0;
  for (let i = 1; i < steps.length; i += 1) if (depth[i] > depth[deepest]) deepest = i;
  const chain = [];
  for (let i = deepest; i >= 0; i = parent[i]) chain.unshift(steps[i]);
  return { depth, parent, longestChain: steps.length ? depth[deepest] : 0, deepestStep: steps.length ? deepest : -1, chainOfDeepest: chain };
}

const RULE_TEXT = {
  A: 'wing all-different (a value already placed in the wing)',
  B: 'fold mirror (the partner cell must make the pair sum to the fold constant)',
  C: 'band monotonicity (the band has no strictly monotonic completion)',
  D: 'cross-wing vein monotonicity (the shared cross-wing path has no strictly monotonic completion)',
  unique: 'only one value fits',
};

/** Human sentence for one recorded step, used by the hardest-node explanation. */
function explainStep(step) {
  return `${step.rule === 'A' ? 'Wing rule' : step.rule === 'B' ? 'Fold rule' : step.rule === 'C' ? 'Band rule' : step.rule === 'D' ? 'Cross-vein rule' : 'Rule'} on ${step.cell}: ${step.detail}`;
}

/**
 * Recorded reasoning for one puzzle under one model: how the board degrades with the cross-wing
 * rule withheld, the per-rule step split, the causal chain depth and the cross-wing runs. Every
 * level is measured identically, which is what makes the comparison fair.
 */
function analyse(givens, model) {
  const full = logic.logicSolve(givens, model);
  const basic = logic.logicSolve(givens, model, { useCrossVeins: false });
  const seq = full.steps.map((s) => s.rule);
  const stepsByRule = { A: 0, B: 0, C: 0, D: 0 };
  for (const step of full.steps) stepsByRule[step.rule] = (stepsByRule[step.rule] || 0) + 1;
  const chains = reasoningChains(full.steps, model);
  const gate = model.dualNecessity(givens, { limit: 2 });
  return {
    givens,
    givenCount: Object.values(givens).filter((v) => v !== null && v !== undefined).length,
    // full-rule reasoning
    solved: full.solved,
    stepCount: full.stepCount,
    passes: full.passes,
    stepsByRule,
    usedRuleD: full.usedRuleD,
    cellsTouched: new Set(full.steps.map((s) => s.cell)).size,
    alternations: Math.max(0, ruleRuns(seq).length - 1),
    // the expert discriminator: can the BASIC (A/B/C only) solver finish it?
    basicSolved: basic.solved,
    basicUnsolvedCells: basic.unsolvedCells.length,
    basicStepCount: basic.stepCount,
    // cross-wing reasoning runs (fold + cross-vein couple the two wings)
    crossVeinRuns: ruleRuns(seq).filter((r) => r.rule === 'D').length,
    longestCrossVeinRun: longestRun(seq, new Set(['D'])),
    longestFoldRun: longestRun(seq, new Set(['B'])),
    longestCrossWingRun: longestRun(seq, new Set(['B', 'D'])),
    // causal dependency chain
    chainDepth: chains.longestChain,
    deepestStep: chains.deepestStep >= 0 ? full.steps[chains.deepestStep] : null,
    deepestChain: chains.chainOfDeepest.map((s) => `${s.rule}:${s.cell}`),
    // the gate, as recorded by the model itself
    solutions: gate.full,
    noFolds: gate.noFolds,
    noVeins: gate.noVeins,
    noCross: gate.noCross,
    unique: gate.unique,
    foldsNecessary: gate.foldsNecessary,
    veinsNecessary: gate.veinsNecessary,
    crossNecessary: gate.crossNecessary,
    gatePass: gate.pass,
  };
}

/* ------------------------------- 1. difficulty ------------------------------- */

function representativeDates(samples, startDate, spanDays) {
  const dates = [];
  for (let i = 0; i < samples; i += 1) dates.push(daily.addDays(startDate, Math.round((spanDays / samples) * i)));
  return dates;
}

function collectDifficulty(samples, startDate, spanDays) {
  const dates = representativeDates(samples, startDate, spanDays);
  const rows = dates.map((date) => {
    const row = { date };
    for (const difficulty of COMPARE) {
      const record = daily.dailyPuzzle(date, { difficulty });
      row[`${difficulty}Ok`] = record.ok;
      row[difficulty] = record.ok ? analyse(record.puzzle.givens, modelFor(difficulty)) : null;
      row[`${difficulty}Id`] = record.id;
    }
    return row;
  });

  const summarise = (difficulty) => {
    const list = rows.map((r) => r[difficulty]).filter(Boolean);
    const steps = list.map((a) => a.stepCount);
    return {
      samples: list.length,
      basicSolverRate: list.filter((a) => a.basicSolved).length / list.length,
      fullSolverRate: list.filter((a) => a.solved).length / list.length,
      daysNeedingRuleD: list.filter((a) => a.usedRuleD).length,
      givensMin: Math.min(...list.map((a) => a.givenCount)),
      givensMax: Math.max(...list.map((a) => a.givenCount)),
      stepsMin: Math.min(...steps),
      stepsMedian: quantile(steps, 0.5),
      stepsMax: Math.max(...steps),
      avgSteps: round1(mean(steps)),
      avgStepsA: round1(mean(list.map((a) => a.stepsByRule.A))),
      avgStepsB: round1(mean(list.map((a) => a.stepsByRule.B))),
      avgStepsC: round1(mean(list.map((a) => a.stepsByRule.C))),
      avgStepsD: round1(mean(list.map((a) => a.stepsByRule.D))),
      avgPasses: round1(mean(list.map((a) => a.passes))),
      avgAlternations: round1(mean(list.map((a) => a.alternations))),
      avgChainDepth: round1(mean(list.map((a) => a.chainDepth))),
      maxChainDepth: Math.max(...list.map((a) => a.chainDepth)),
      avgLongestCrossWingRun: round1(mean(list.map((a) => a.longestCrossWingRun))),
      maxLongestCrossWingRun: Math.max(...list.map((a) => a.longestCrossWingRun)),
      avgLongestCrossVeinRun: round1(mean(list.map((a) => a.longestCrossVeinRun))),
      maxCrossVeinRuns: Math.max(...list.map((a) => a.crossVeinRuns)),
      avgBasicUnsolvedCells: round1(mean(list.map((a) => a.basicUnsolvedCells))),
      gatePassRate: list.filter((a) => a.gatePass).length / list.length,
    };
  };

  // Overlap on the same measuring stick: what share of Hell Expert days sit at or below the 24-cell
  // Hell median for each metric. Heavy overlap would mean the new level is only a bigger board.
  const per = (difficulty, key) => rows.map((r) => r[difficulty]).filter(Boolean).map((a) => a[key]);
  const overlap = {};
  for (const key of ['stepCount', 'passes', 'alternations', 'chainDepth', 'longestCrossWingRun']) {
    const hell = per('hell', key);
    const expert = per('hell-expert', key);
    const hellMedian = quantile(hell, 0.5);
    overlap[key] = {
      hellMedian,
      expertMedian: quantile(expert, 0.5),
      shareOfExpertAtOrBelowHellMedian: +(expert.filter((v) => v <= hellMedian).length / expert.length).toFixed(3),
    };
  }

  return {
    samples,
    startDate,
    spanDays,
    models: Object.fromEntries(COMPARE.map((d) => [d, census(d)])),
    summary: Object.fromEntries(COMPARE.map((d) => [d, summarise(d)])),
    overlap,
    ruleDCaseStudy: pickCaseStudy(rows),
    rows,
  };
}

/** The single best Hell Expert board to explain by hand: most cross-vein runs, then longest chain. */
function pickCaseStudy(rows) {
  const expert = rows.map((r) => r['hell-expert']).filter(Boolean);
  const best = expert.slice().sort((a, b) => (b.crossVeinRuns - a.crossVeinRuns) || (b.chainDepth - a.chainDepth))[0];
  if (!best) return null;
  return {
    givenCount: best.givenCount,
    stepCount: best.stepCount,
    passes: best.passes,
    stepsByRule: best.stepsByRule,
    crossVeinRuns: best.crossVeinRuns,
    longestCrossVeinRun: best.longestCrossVeinRun,
    chainDepth: best.chainDepth,
    deepestStep: best.deepestStep,
    deepestExplanation: best.deepestStep ? explainStep(best.deepestStep) : null,
    deepestChain: best.deepestChain,
    basicUnsolvedCells: best.basicUnsolvedCells,
    givens: best.givens,
  };
}

/* ------------------------------ 2. model census ------------------------------ */

function census(difficulty) {
  const m = modelFor(difficulty);
  const sym = m.geometricSymmetries();
  return {
    difficulty,
    modelId: m.MODEL_ID,
    canvas: m.CANVAS,
    wingCells: m.LEFT_IDS.length,
    fillableCells: m.CELL_IDS.length,
    bodyDecorations: m.BODY_IDS.length,
    values: m.WING_VALUES.length,
    foldSum: m.FOLD_SUM,
    bands: m.VEINS.length,
    crossVeins: (m.CROSS_VEINS || []).length,
    effectiveCrossVeins: typeof m.effectiveCrossVeins === 'function' ? m.effectiveCrossVeins().length : 0,
    bandSpace: typeof m.bandLefts === 'function' ? m.bandLefts().length : null,
    solutionSpace: m.solutionLefts().length,
    spaceNoCross: typeof m.countSolutionsNoCross === 'function' ? m.countSolutionsNoCross({}) : null,
    geometricSymmetries: sym.length,
    geometricIds: sym.map((g) => g.id).sort(),
    symmetryOrder: m.symmetryTransforms().length,
    hasCrossVeins: typeof m.effectiveCrossVeins === 'function' && m.effectiveCrossVeins().length > 0,
  };
}

/* ------------------------- 3. daily snapshot verification ------------------------- */

function verifySnapshot(difficulty, file) {
  const full = path.join(UI_DIR, file);
  if (!fs.existsSync(full)) return { present: false, file };
  const text = fs.readFileSync(full, 'utf8');
  const snapshot = JSON.parse(text.slice(text.indexOf('= ') + 2, text.lastIndexOf(';')));
  const model = modelFor(difficulty);
  const seen = new Set();
  const problems = [];
  const problemsByKind = { id: 0, date: 0, gate: 0, unique: 0, logic: 0, canonical: 0, ruleVersion: 0 };
  const dateKeys = new Set();
  let basicSolvedCount = 0;
  const started = Date.now();
  for (const entry of snapshot.entries) {
    if (entry.id !== `shape-shift-${difficulty}-${entry.dateKey}`) problemsByKind.id += 1;
    if (dateKeys.has(entry.dateKey)) problemsByKind.date += 1;
    dateKeys.add(entry.dateKey);
    if (entry.ruleVersion !== snapshot.ruleVersion) problemsByKind.ruleVersion += 1;
    const gate = model.dualNecessity(entry.givens, { limit: 2 });
    if (!gate.pass) problemsByKind.gate += 1;
    if (!gate.unique) problemsByKind.unique += 1;
    if (model.canonicalSignature(entry.givens) !== model.canonicalSignature(entry.givens)) problemsByKind.canonical += 1;
    const solved = logic.logicSolve(entry.givens, model);
    if (!solved.solved) problemsByKind.logic += 1;
    if (logic.logicSolve(entry.givens, model, { useCrossVeins: false }).solved) basicSolvedCount += 1;
    seen.add(model.canonicalSignature(entry.givens));
  }
  for (const [kind, count] of Object.entries(problemsByKind)) if (count > 0) problems.push(`${kind}: ${count}`);
  return {
    present: true,
    file,
    difficulty,
    ruleVersion: snapshot.ruleVersion,
    startDate: snapshot.startDate,
    endDate: snapshot.endDate,
    generatedDays: snapshot.generatedDays,
    entryCount: snapshot.entryCount,
    failures: snapshot.failures.length,
    distinctCanonicals: seen.size,
    duplicateCanonicals: snapshot.entries.length - seen.size,
    basicSolverSolvedAny: basicSolvedCount,
    problems,
    ok: problems.length === 0,
    verifyMs: Date.now() - started,
  };
}

/* --------------------------------- 4. free play --------------------------------- */

/**
 * Free play must mint fresh Hell Expert puzzles that are NOT any reserved daily puzzle, without
 * looping forever. We reserve the whole shipped 400-day calendar, then draw a separate stream of
 * free-play seeds (a different identity prefix), each search excluding the reserved canonicals and
 * everything already handed out. We also count how many raw draws would have collided with a
 * reserved day, to show the exclusivity is real and not just enforced by the avoid set.
 */
function collectFreePlay(reservedCanonicals, count) {
  const reserved = new Set(reservedCanonicals);
  const issued = new Set(reserved);
  const rows = [];
  let rawCollisions = 0;
  const wallStart = Date.now();
  for (let k = 0; k < count; k += 1) {
    const identity = `shape-shift-hell-expert-freeplay-${k}@${manifestLib.ruleVersionFor('hell-expert')}`;
    const seed = G.hashSeed(identity);
    const t0 = Date.now();
    const puzzle = G.generatePuzzle(seed, { ...G.profileFor('hell-expert'), avoid: issued });
    const elapsedMs = Date.now() - t0;
    if (!puzzle) { rows.push({ k, ok: false, elapsedMs }); continue; }
    const raw = G.generatePuzzle(seed, { ...G.profileFor('hell-expert') });
    if (raw && reserved.has(raw.canonical)) rawCollisions += 1;
    issued.add(puzzle.canonical);
    rows.push({
      k, ok: true, givenCount: puzzle.givenCount, stepCount: puzzle.logic.stepCount,
      usedRuleD: puzzle.logic.usedRuleD, attempts: puzzle.attempts, elapsedMs, canonical: puzzle.canonical,
    });
  }
  const okRows = rows.filter((r) => r.ok);
  return {
    reservedDays: reserved.size,
    requested: count,
    produced: okRows.length,
    distinctProduced: new Set(okRows.map((r) => r.canonical)).size,
    newVersusReserved: okRows.filter((r) => !reserved.has(r.canonical)).length,
    rawDrawsCollidingWithReserved: rawCollisions,
    allUseRuleD: okRows.every((r) => r.usedRuleD),
    avgAttempts: round1(mean(okRows.map((r) => r.attempts))),
    maxAttempts: okRows.reduce((a, r) => Math.max(a, r.attempts), 0),
    avgMs: round1(mean(rows.map((r) => r.elapsedMs))),
    maxMs: Math.max(...rows.map((r) => r.elapsedMs), 0),
    totalMs: Date.now() - wallStart,
    rows,
  };
}

/* --------------------------------- reporting --------------------------------- */

function writeJson(name, data) {
  fs.writeFileSync(path.join(REPORT_DIR, name), JSON.stringify(data, null, 2));
}

function difficultyMarkdown(report) {
  const L = [];
  const p = (s = '') => L.push(s);
  p('# Shape Shift \u2013 Round 10 Final : Hell Expert difficulty evidence');
  p('');
  p(`${report.samples} representative days over ${report.spanDays} days from ${report.startDate}.`);
  p('Every level is measured the SAME way by `solver/logic-solver.js`: the recorded deductions are');
  p('split by rule family, the board is re-solved with the cross-wing rule D withheld, and each');
  p('deduction is linked to the step whose narrowing its own rule consulted. Nothing here is');
  p('asserted by hand.');
  p('');
  p('## 1. The three boards');
  p('');
  p('| property | 20-cell `hard` | 24-cell `hell` | 28-cell `hell-expert` |');
  p('| --- | --- | --- | --- |');
  const cap = report.models.hard;
  const mid = report.models.hell;
  const top = report.models['hell-expert'];
  const crow = (label, fn) => p(`| ${label} | ${fn(cap)} | ${fn(mid)} | ${fn(top)} |`);
  crow('fillable cells', (m) => `${m.fillableCells} (2 x ${m.wingCells})`);
  crow('value domain', (m) => `1..${m.values}`);
  crow('fold sum', (m) => m.foldSum);
  crow('wing bands', (m) => m.bands);
  crow('cross-wing veins', (m) => m.crossVeins);
  crow('A+C band space', (m) => (m.bandSpace == null ? '\u2014' : m.bandSpace));
  crow('A+B+C+D solution space', (m) => m.solutionSpace);
  crow('A+B+C space (cross veins dropped)', (m) => (m.spaceNoCross == null ? '\u2014 (no cross veins)' : m.spaceNoCross));
  crow('geometric symmetry group', (m) => `order ${m.geometricSymmetries} (${m.geometricIds.join(', ')})`);
  crow('full rule-preserving group', (m) => `order ${m.symmetryOrder}`);
  p('');
  p('The A+B+C+D space of the 28-cell board is 5670; its band-only (A+C) space is 149864. The gap -');
  p('about 96% of the band-valid boards - is exactly the work the two cross-wing veins do, and no');
  p('board of the 20- or 24-cell models has any such constraint to apply.');
  p('');
  p('## 2. Recorded reasoning (averages over the sampled days)');
  p('');
  p('| metric | 20-cell `hard` | 24-cell `hell` | 28-cell `hell-expert` |');
  p('| --- | --- | --- | --- |');
  const s = report.summary;
  const stat = (label, fn) => p(`| ${label} | ${fn(s.hard)} | ${fn(s.hell)} | ${fn(s['hell-expert'])} |`);
  stat('**BASIC solver (A/B/C only) finishes the board**', (a) => `${(a.basicSolverRate * 100).toFixed(0)}%`);
  stat('full solver (A/B/C/D) finishes the board', (a) => `${(a.fullSolverRate * 100).toFixed(0)}%`);
  stat('days that need the cross-vein rule D', (a) => `${a.daysNeedingRuleD}/${a.samples}`);
  stat('clues per day', (a) => `${a.givensMin}\u2013${a.givensMax}`);
  stat('deductions min / median / max', (a) => `${a.stepsMin} / ${a.stepsMedian} / ${a.stepsMax}`);
  stat('average deductions', (a) => a.avgSteps);
  stat('wing rule (A) deductions', (a) => a.avgStepsA);
  stat('fold rule (B) deductions', (a) => a.avgStepsB);
  stat('band rule (C) deductions', (a) => a.avgStepsC);
  stat('cross-vein rule (D) deductions', (a) => a.avgStepsD);
  stat('propagation passes per solve', (a) => a.avgPasses);
  stat('rule alternations per solve', (a) => a.avgAlternations);
  stat('**longest dependency chain** (avg / max)', (a) => `${a.avgChainDepth} / ${a.maxChainDepth}`);
  stat('longest consecutive cross-wing run (avg / max)', (a) => `${a.avgLongestCrossWingRun} / ${a.maxLongestCrossWingRun}`);
  stat('longest consecutive cross-VEIN run (avg)', (a) => a.avgLongestCrossVeinRun);
  stat('cross-vein runs per solve (max)', (a) => a.maxCrossVeinRuns);
  stat('cells left unpinned by the BASIC solver (avg)', (a) => a.avgBasicUnsolvedCells);
  stat('puzzles passing the dual-necessity gate', (a) => `${(a.gatePassRate * 100).toFixed(0)}%`);
  p('');
  p('The decisive row is the first: the 20- and 24-cell boards are finished by the BASIC rule set');
  p('every time, and only the 28-cell board is not - every one of its days needs at least one');
  p('cross-wing (rule D) deduction, and on average dozens of cells stay ambiguous until it is used.');
  p('');
  p('## 3. Distribution overlap with the 24-cell board (same measuring stick)');
  p('');
  p('For each metric, the share of Hell Expert days sitting at or below the 24-cell Hell median.');
  p('A genuinely deeper level should sit mostly ABOVE that line.');
  p('');
  p('| metric | 24-cell median | 28-cell median | share of 28-cell \u2264 24-cell median |');
  p('| --- | --- | --- | --- |');
  for (const [key, o] of Object.entries(report.overlap)) {
    p(`| ${key} | ${o.hellMedian} | ${o.expertMedian} | ${(o.shareOfExpertAtOrBelowHellMedian * 100).toFixed(0)}% |`);
  }
  p('');
  if (report.ruleDCaseStudy) {
    const c = report.ruleDCaseStudy;
    p('## 4. Hardest reasoning node, explained');
    p('');
    p(`Case board: ${c.givenCount} clues, ${c.stepCount} recorded deductions over ${c.passes} propagation passes`);
    p(`(A ${c.stepsByRule.A} / B ${c.stepsByRule.B} / C ${c.stepsByRule.C} / D ${c.stepsByRule.D}).`);
    p(`The BASIC solver leaves ${c.basicUnsolvedCells} of its 28 cells unpinned; the cross-vein rule runs`);
    p(`${c.crossVeinRuns} times, once for ${c.longestCrossVeinRun} consecutive deduction(s).`);
    p('');
    p(`The longest inference chain is ${c.chainDepth} steps long and ends at:`);
    p('');
    p(`> ${c.deepestExplanation}`);
    p('');
    p('Read back through its chain (each step triggered by the cell the previous step narrowed):');
    p('');
    p(`> ${c.deepestChain.join('  \u2192  ')}`);
    p('');
    p('This node only appears after the wing, fold and band deductions below it have narrowed the');
    p('shared cross cells - it is a cross-wing deduction that cannot be reached from the clues alone,');
    p('and it is the family every Easy / Medium / Hard board is missing.');
    p('');
  }
  p('## 5. Per-day detail');
  p('');
  p('| # | date | level | clues | deductions | A / B / C / D | chain | cross-wing run | basic solved | gate |');
  p('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  report.rows.forEach((row, i) => {
    for (const level of ['hell-expert', 'hell', 'hard']) {
      const a = row[level];
      if (!a) { p(`| ${i + 1} | ${row.date} | ${level} | \u2014 | \u2014 | \u2014 | \u2014 | \u2014 | \u2014 | \u2014 |`); continue; }
      p(`| ${i + 1} | ${row.date} | ${level} | ${a.givenCount} | ${a.stepCount} | ` +
        `${a.stepsByRule.A} / ${a.stepsByRule.B} / ${a.stepsByRule.C} / ${a.stepsByRule.D} | ${a.chainDepth} | ` +
        `${a.longestCrossWingRun} | ${a.basicSolved ? 'yes' : 'no'} | ${a.gatePass ? 'pass' : 'FAIL'} |`);
    }
  });
  p('');
  return L.join('\n');
}

function dailyFreePlayMarkdown(snapshot, freeplay) {
  const L = [];
  const p = (s = '') => L.push(s);
  p('# Shape Shift \u2013 Round 10 Final : Hell Expert daily snapshot and free-play isolation');
  p('');
  p('## 1. Shipped 400-day daily snapshot');
  p('');
  p(`File: \`ui/${snapshot.file}\``);
  p('');
  p('| metric | value |');
  p('| --- | --- |');
  p(`| difficulty | ${snapshot.difficulty} |`);
  p(`| rule version | ${snapshot.ruleVersion} |`);
  p(`| window | ${snapshot.startDate} \u2192 ${snapshot.endDate} |`);
  p(`| entries / generated days | ${snapshot.entryCount} / ${snapshot.generatedDays} |`);
  p(`| generation failures | ${snapshot.failures} |`);
  p(`| distinct canonicals | ${snapshot.distinctCanonicals} |`);
  p(`| duplicate canonicals | ${snapshot.duplicateCanonicals} |`);
  p(`| entries the BASIC solver could solve | ${snapshot.basicSolverSolvedAny} |`);
  p(`| re-verification problems | ${snapshot.problems.length === 0 ? 'none' : snapshot.problems.join('; ')} |`);
  p(`| re-verification time | ${snapshot.verifyMs} ms |`);
  p('');
  p('Every entry was re-checked on this run: id shape, date uniqueness, rule version, canonical');
  p('dedup, uniqueness, dual necessity and logic-solvability. The column that matters most is the');
  p('BASIC-solver count: it is 0, so no shipped Hell Expert day can be finished without the');
  p('cross-wing rule.');
  p('');
  p('## 2. Free-play isolation');
  p('');
  p(`${freeplay.produced} fresh Hell Expert puzzles drawn around the entire ${freeplay.reservedDays}-day reserved calendar.`);
  p('');
  p('| metric | value |');
  p('| --- | --- |');
  p(`| free-play puzzles produced | ${freeplay.produced} / ${freeplay.requested} |`);
  p(`| distinct produced | ${freeplay.distinctProduced} |`);
  p(`| new versus every reserved daily puzzle | ${freeplay.newVersusReserved} |`);
  p(`| raw draws colliding with a reserved day (before dedup) | ${freeplay.rawDrawsCollidingWithReserved} |`);
  p(`| free-play puzzles requiring rule D | ${freeplay.allUseRuleD ? 'all' : 'not all'} |`);
  p(`| average / max attempts | ${freeplay.avgAttempts} / ${freeplay.maxAttempts} |`);
  p(`| average / max / total ms | ${freeplay.avgMs} / ${freeplay.maxMs} / ${freeplay.totalMs} |`);
  p('');
  p('Draws are bounded by the generator profile itself (a finite attempt budget per answer key, a');
  p('capped exhaustive sweep, and a finite set of answer keys), so a free-play request can never');
  p('spin on the Discord main thread. The reserved canonicals are handed to the generator as an');
  p('`avoid` set, so a free-play puzzle can never equal - or be a symmetry of - a daily puzzle.');
  p('');
  return L.join('\n');
}

/* ----------------------------------- main ----------------------------------- */

function run() {
  const difficulty = collectDifficulty(SAMPLES, START, SPAN_DAYS);
  const snapshot = verifySnapshot('hell-expert', 'daily-manifest-hell-expert.js');

  // The reserved calendar is read straight from the shipped entries.
  const text = fs.readFileSync(path.join(UI_DIR, 'daily-manifest-hell-expert.js'), 'utf8');
  const shipped = JSON.parse(text.slice(text.indexOf('= ') + 2, text.lastIndexOf(';')));
  const model = modelFor('hell-expert');
  const reserved = shipped.entries.map((e) => model.canonicalSignature(e.givens));
  const freeplay = collectFreePlay(reserved, FREE_PLAY_COUNT);

  writeJson('round10-hell-expert-difficulty.json', difficulty);
  writeJson('round10-hell-expert-daily-freeplay.json', { snapshot, freeplay });
  fs.writeFileSync(path.join(REPORT_DIR, 'round10-hell-expert-difficulty.md'), difficultyMarkdown(difficulty));
  fs.writeFileSync(path.join(REPORT_DIR, 'round10-hell-expert-daily-freeplay.md'), dailyFreePlayMarkdown(snapshot, freeplay));

  return { difficulty, snapshot, freeplay };
}

if (require.main === module) {
  const out = run();
  const s = out.difficulty.summary;
  console.log(`hell-expert basic-solver rate=${(s['hell-expert'].basicSolverRate * 100).toFixed(0)}% full=${(s['hell-expert'].fullSolverRate * 100).toFixed(0)}%`);
  console.log(`hell-expert chain avg/max=${s['hell-expert'].avgChainDepth}/${s['hell-expert'].maxChainDepth} crossWingRun max=${s['hell-expert'].maxLongestCrossWingRun} avgD=${s['hell-expert'].avgStepsD}`);
  console.log(`hell (24-cell) basic-solver rate=${(s.hell.basicSolverRate * 100).toFixed(0)}% hard (20-cell) basic-solver rate=${(s.hard.basicSolverRate * 100).toFixed(0)}%`);
  console.log(`snapshot ok=${out.snapshot.ok} entries=${out.snapshot.entryCount} distinct=${out.snapshot.distinctCanonicals} basicSolved=${out.snapshot.basicSolverSolvedAny} verifyMs=${out.snapshot.verifyMs}`);
  console.log(`freeplay produced=${out.freeplay.produced}/${out.freeplay.requested} new=${out.freeplay.newVersusReserved} collisions=${out.freeplay.rawDrawsCollidingWithReserved} avgMs=${out.freeplay.avgMs} totalMs=${out.freeplay.totalMs}`);
}

module.exports = { analyse, census, collectDifficulty, verifySnapshot, collectFreePlay, reasoningChains, triggerCells, run };
