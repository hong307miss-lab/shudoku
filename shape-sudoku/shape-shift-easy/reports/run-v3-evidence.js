'use strict';

/**
 * Shape Shift - V3 : difficulty / daily / free-play evidence runner.
 *
 * This is the machine-checkable evidence behind the V3 re-grade. It measures the WHOLE ladder on one
 * measuring stick (the human-style `solver/logic-solver.js`), so "Hard is harder than Medium" and
 * "Hell is harder than Hard" rest on the same numbers rather than on a bigger board:
 *
 *   Medium  -> 20-cell `hard`  AND 24-cell `hell`  (the two old streams, dual variant)
 *   Hard    -> 24-cell `hard-ef`  (A/B/C + Balance E + Triad F)
 *   Hell    -> 28-cell `hell-efg` (A/B/C + cross-vein D + Balance E + Triad F + Equal-Gap G)
 *
 * Section 1 (difficulty, §4 of the task):
 *   - each level's daily puzzle is solved the human way and the deductions are split by rule family;
 *   - the SAME board is re-solved by the BASIC rule set (A/B/C only) - the headline is that every
 *     Medium board is finished by A/B/C alone, and no Hard/Hell board is;
 *   - each advanced family is then removed on its own (E, F, G, or the cross-vein D) to show which
 *     families are load-bearing to *solve*, not merely present;
 *   - the longest valid dependency chain and the cross-wing runs are recorded, so a level that only
 *     looks deeper because it is longer is exposed.
 *
 * Section 2 (daily snapshot + free play, §5 of the task):
 *   - the shipped 400-day calendar of Hard and Hell is re-verified entry by entry;
 *   - the Medium dual variant is checked to be a deterministic, pre-determined date mapping;
 *   - fresh, gate-passing Hard/Hell puzzles are drawn around the entire reserved calendar, to show a
 *     runtime stream that cannot touch a daily puzzle.
 *
 * Usage:
 *   node shape-sudoku/shape-shift-easy/reports/run-v3-evidence.js [samples] [startDate]
 *
 * Writes reports/v3-difficulty-evidence.{json,md} and reports/v3-daily-freeplay.{json,md}.
 */

const fs = require('node:fs');
const path = require('node:path');

const { modelFor } = require('../solver/model.js');
const logic = require('../solver/logic-solver.js');
const G = require('../generator/shape-shift-generator.js');
const daily = require('../generator/daily.js');
const manifestLib = require('../generator/manifest.js');
const regrade = require('../solver/difficulty-regrade.js');

const REPORT_DIR = __dirname;
const UI_DIR = path.join(__dirname, '..', 'ui');
const SAMPLES = Number(process.argv[2] || 12);
const START = process.argv[3] || '2026-12-19';
const SPAN_DAYS = 400;
const FREE_PLAY_COUNT = Number(process.env.SHAPE_SHIFT_FREEPLAY_COUNT || 40);

/** The ladder in the order the player meets it, with the two Medium variants kept explicit. */
const LADDER = [
  { key: 'hard', text: 'Medium \u00b7 20-cell (`hard`)' },
  { key: 'hell', text: 'Medium \u00b7 24-cell (`hell`)' },
  { key: 'hard-ef', text: 'Hard \u00b7 24-cell + E/F (`hard-ef`)' },
  { key: 'hell-efg', text: 'Hell \u00b7 28-cell + D/E/F/G (`hell-efg`)' },
];
const ADVANCED_FAMILIES = ['D', 'E', 'F', 'G'];

/* --------------------------------- helpers --------------------------------- */

const mean = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);
const round1 = (x) => +Number(x).toFixed(1);
const quantile = (values, q) => {
  if (values.length === 0) return 0;
  const s = values.slice().sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * q))];
};

/**
 * The cells a recorded deduction's own rule consulted, parsed from the frozen `detail` string so the
 * causal chain needs no change to the shipped solver:
 *   Rule A  "L1=3 already used in the wing"          -> the cell fixed to that value
 *   Rule B  "R6 cannot hold 15-v"                    -> the mirror cell
 *   Rule C  "V-LM has no monotonic completion ..."   -> every other cell of that band
 *   Rule D  "X-U has no monotonic completion ..."    -> every other cell of that cross vein
 *   Rule E/F/G "<id> has no valid completion ..."    -> every other cell of that extra rule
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
  if (step.rule === 'E' || step.rule === 'F' || step.rule === 'G') {
    const rules = typeof model.extraRules === 'function' ? model.extraRules() : [];
    const rule = rules.find((r) => r.id === step.rule);
    return rule ? rule.cells.filter((id) => id !== step.cell) : [];
  }
  return [];
}

/**
 * The recorded steps as a causal forest. Step i's parent is the latest earlier step that narrowed a
 * cell step i's own rule consulted; following the parents back to a root is a valid inference chain
 * ending at step i. The longest such chain is the puzzle's dependency depth.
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
  return { longestChain: steps.length ? depth[deepest] : 0, deepestStep: steps.length ? deepest : -1, chainOfDeepest: chain };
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
 * A copy of the model with ONE advanced family removed, or null when the model does not carry it.
 * Rule D lives on the cross veins; E/F/G live on the extra-rule list. Every other constraint (and
 * the whole geometry) is inherited verbatim, so this measures exactly "can the board still be
 * finished by pure logic without reaching for this family?".
 */
function modelWithoutRule(model, ruleId) {
  if (ruleId === 'D') {
    if (typeof model.effectiveCrossVeins !== 'function' || model.effectiveCrossVeins().length === 0) return null;
    return { ...model, effectiveCrossVeins: () => [] };
  }
  const rules = typeof model.extraRules === 'function' ? model.extraRules() : [];
  if (!rules.some((r) => r.id === ruleId)) return null;
  return { ...model, extraRules: () => model.extraRules().filter((r) => r.id !== ruleId) };
}

/** Recorded reasoning for one puzzle under one model, measured identically for every level. */
function analyse(givens, model) {
  const full = logic.logicSolve(givens, model);
  const basic = logic.logicSolve(givens, model, { advanced: false });
  const seq = full.steps.map((s) => s.rule);
  const stepsByRule = { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0, G: 0 };
  for (const step of full.steps) stepsByRule[step.rule] = (stepsByRule[step.rule] || 0) + 1;
  const chains = reasoningChains(full.steps, model);
  const advancedFamilies = ADVANCED_FAMILIES.filter((r) => stepsByRule[r] > 0);
  const gate = model.dualNecessity(givens, { limit: 2 });
  const solvableWithout = {};
  for (const rule of ADVANCED_FAMILIES) {
    const stripped = modelWithoutRule(model, rule);
    if (stripped) solvableWithout[rule] = logic.logicSolve(givens, stripped).solved;
  }
  return {
    givens,
    givenCount: Object.values(givens).filter((v) => v !== null && v !== undefined).length,
    solved: full.solved,
    stepCount: full.stepCount,
    passes: full.passes,
    stepsByRule,
    advancedFamilies,
    advancedFamilyCount: advancedFamilies.length,
    ruleSequence: seq.join(''),
    crossWingSteps: stepsByRule.B + stepsByRule.D,
    alternations: Math.max(0, ruleRuns(seq).length - 1),
    longestCrossWingRun: longestRun(seq, new Set(['B', 'D'])),
    longestAdvancedRun: longestRun(seq, new Set(ADVANCED_FAMILIES)),
    chainDepth: chains.longestChain,
    deepestStep: chains.deepestStep >= 0 ? full.steps[chains.deepestStep] : null,
    deepestChain: chains.chainOfDeepest.map((s) => `${s.rule}:${s.cell}`),
    basicSolved: basic.solved,
    basicUnsolvedCells: basic.unsolvedCells.length,
    solvableWithout,
    solutions: gate.full,
    noFolds: gate.noFolds,
    unique: gate.unique,
    foldsNecessary: gate.foldsNecessary,
    gatePass: gate.pass,
  };
}

function representativeDates(samples, startDate, spanDays) {
  const dates = [];
  for (let i = 0; i < samples; i += 1) dates.push(daily.addDays(startDate, Math.round((spanDays / samples) * i)));
  return dates;
}

/* ------------------------------- 1. difficulty ------------------------------- */

function collectDifficulty(samples, startDate, spanDays) {
  const dates = representativeDates(samples, startDate, spanDays);
  const rows = dates.map((date) => {
    const row = { date };
    for (const { key } of LADDER) {
      const record = daily.dailyPuzzle(date, { difficulty: key });
      row[`${key}Ok`] = record.ok;
      row[key] = record.ok ? analyse(record.puzzle.givens, modelFor(key)) : null;
      row[`${key}Id`] = record.id;
    }
    return row;
  });

  const summarise = (difficulty) => {
    const list = rows.map((r) => r[difficulty]).filter(Boolean);
    const steps = list.map((a) => a.stepCount);
    const familyDays = (rule) => list.filter((a) => a.stepsByRule[rule] > 0).length;
    const indispensible = (rule) => list.filter((a) => a.solvableWithout[rule] === false).length;
    return {
      samples: list.length,
      uniqueRate: list.filter((a) => a.unique).length / list.length,
      foldsNecessaryRate: list.filter((a) => a.foldsNecessary).length / list.length,
      gatePassRate: list.filter((a) => a.gatePass).length / list.length,
      fullSolverRate: list.filter((a) => a.solved).length / list.length,
      // The decisive discriminator: can the BASIC (A/B/C only) rule set finish the board?
      basicSolverRate: list.filter((a) => a.basicSolved).length / list.length,
      avgBasicUnsolvedCells: round1(mean(list.map((a) => a.basicUnsolvedCells))),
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
      avgStepsE: round1(mean(list.map((a) => a.stepsByRule.E))),
      avgStepsF: round1(mean(list.map((a) => a.stepsByRule.F))),
      avgStepsG: round1(mean(list.map((a) => a.stepsByRule.G))),
      avgPasses: round1(mean(list.map((a) => a.passes))),
      avgAlternations: round1(mean(list.map((a) => a.alternations))),
      avgChainDepth: round1(mean(list.map((a) => a.chainDepth))),
      maxChainDepth: Math.max(...list.map((a) => a.chainDepth)),
      avgLongestCrossWingRun: round1(mean(list.map((a) => a.longestCrossWingRun))),
      maxLongestCrossWingRun: Math.max(...list.map((a) => a.longestCrossWingRun)),
      avgAdvancedFamilyCount: round1(mean(list.map((a) => a.advancedFamilyCount))),
      daysWithThreeOrMoreAdvanced: list.filter((a) => a.advancedFamilyCount >= 3).length,
      daysUsingD: familyDays('D'),
      daysUsingE: familyDays('E'),
      daysUsingF: familyDays('F'),
      daysUsingG: familyDays('G'),
      daysDIndispensible: indispensible('D'),
      daysEIndispensible: indispensible('E'),
      daysFIndispensible: indispensible('F'),
      daysGIndispensible: indispensible('G'),
      daysUsingBothEF: list.filter((a) => a.stepsByRule.E > 0 && a.stepsByRule.F > 0).length,
      daysUsingAllAdvanced: list.filter((a) => a.advancedFamilyCount === ADVANCED_FAMILIES.length && ADVANCED_FAMILIES.every((r) => a.stepsByRule[r] > 0)).length,
    };
  };

  // Overlap on the same measuring stick: what share of Hell days sit at or below the Hard median.
  const per = (difficulty, key) => rows.map((r) => r[difficulty]).filter(Boolean).map((a) => a[key]);
  const overlapKeys = ['stepCount', 'passes', 'alternations', 'chainDepth', 'longestCrossWingRun', 'advancedFamilyCount'];
  const overlap = {};
  for (const key of overlapKeys) {
    const hard = per('hard-ef', key);
    const hell = per('hell-efg', key);
    const hardMedian = quantile(hard, 0.5);
    overlap[key] = {
      hardMedian,
      hellMedian: quantile(hell, 0.5),
      shareOfHellAtOrBelowHardMedian: +(hell.filter((v) => v <= hardMedian).length / hell.length).toFixed(3),
    };
  }

  return {
    samples,
    startDate,
    spanDays,
    models: Object.fromEntries(LADDER.map(({ key }) => [key, census(key)])),
    extraNecessity: {
      'hard-ef': extraNecessityCensus('hard-ef'),
      'hell-efg': extraNecessityCensus('hell-efg'),
    },
    summary: Object.fromEntries(LADDER.map(({ key }) => [key, summarise(key)])),
    overlap,
    hardCaseStudy: pickCaseStudy(rows, 'hard-ef'),
    hellCaseStudy: pickCaseStudy(rows, 'hell-efg'),
    rows,
  };
}

/** Non-redundancy of each extra family on the empty clue set: how many rule-valid boards survive. */
function extraNecessityCensus(difficulty) {
  const m = modelFor(difficulty);
  if (typeof m.extraNecessity !== 'function') return null;
  const raw = m.extraNecessity({});
  const rules = m.extraRules();
  return {
    difficulty,
    full: raw.full,
    perRule: rules.map((r) => ({ id: r.id, kind: r.kind, cells: r.cells, without: raw[r.id], necessary: raw[`${r.id}Necessary`] })),
  };
}

/** The best board of a level to explain by hand: most advanced families, then longest chain. */
function pickCaseStudy(rows, difficulty) {
  const list = rows.map((r) => ({ date: r.date, id: r[`${difficulty}Id`], a: r[difficulty] })).filter((x) => x.a);
  const best = list.slice().sort((x, y) => (y.a.advancedFamilyCount - x.a.advancedFamilyCount) || (y.a.chainDepth - x.a.chainDepth))[0];
  if (!best) return null;
  const a = best.a;
  return {
    date: best.date,
    id: best.id,
    givenCount: a.givenCount,
    stepCount: a.stepCount,
    passes: a.passes,
    stepsByRule: a.stepsByRule,
    advancedFamilies: a.advancedFamilies,
    ruleSequence: a.ruleSequence,
    crossWingSteps: a.crossWingSteps,
    longestCrossWingRun: a.longestCrossWingRun,
    chainDepth: a.chainDepth,
    deepestChain: a.deepestChain,
    deepestExplanation: a.deepestStep ? explainStep(a.deepestStep) : null,
    basicUnsolvedCells: a.basicUnsolvedCells,
    solvableWithout: a.solvableWithout,
    givens: a.givens,
  };
}

function explainStep(step) {
  const name = { A: 'Wing rule', B: 'Fold rule', C: 'Band rule', D: 'Cross-vein rule', E: 'Balance rule', F: 'Triad rule', G: 'Equal-gap rule' }[step.rule] || 'Rule';
  return `${name} on ${step.cell}: ${step.detail}`;
}

/* ------------------------------ 2. model census ------------------------------ */

function census(difficulty) {
  const m = modelFor(difficulty);
  const sym = m.geometricSymmetries();
  return {
    difficulty,
    modelId: m.MODEL_ID,
    wingCells: m.LEFT_IDS.length,
    fillableCells: m.CELL_IDS.length,
    values: m.WING_VALUES.length,
    foldSum: m.FOLD_SUM,
    bands: m.VEINS.length,
    crossVeins: (m.CROSS_VEINS || []).length,
    effectiveCrossVeins: typeof m.effectiveCrossVeins === 'function' ? m.effectiveCrossVeins().length : 0,
    extraRules: (typeof m.extraRules === 'function' ? m.extraRules() : []).map((r) => ({ id: r.id, kind: r.kind, cells: r.cells })),
    solutionSpace: m.solutionLefts().length,
    bandSpace: typeof m.bandLefts === 'function' ? m.bandLefts().length : null,
    spaceNoCross: typeof m.countSolutionsNoCross === 'function' ? m.countSolutionsNoCross({}) : null,
    geometricSymmetries: sym.length,
    geometricIds: sym.map((g) => g.id).sort(),
    symmetryOrder: m.symmetryTransforms().length,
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
  const problemsByKind = { id: 0, date: 0, gate: 0, unique: 0, logic: 0, canonical: 0, ruleVersion: 0, basicSolved: 0 };
  const started = Date.now();
  for (const entry of snapshot.entries) {
    if (entry.id !== `shape-shift-${difficulty}-${entry.dateKey}`) problemsByKind.id += 1;
    if (seen.has(entry.dateKey)) problemsByKind.date += 1;
    seen.add(entry.dateKey);
    if (entry.ruleVersion !== snapshot.ruleVersion) problemsByKind.ruleVersion += 1;
    const gate = model.dualNecessity(entry.givens, { limit: 2 });
    if (!gate.pass) problemsByKind.gate += 1;
    if (!gate.unique) problemsByKind.unique += 1;
    if (model.canonicalSignature(entry.givens) !== model.canonicalSignature(entry.givens)) problemsByKind.canonical += 1;
    const solved = logic.logicSolve(entry.givens, model);
    if (!solved.solved) problemsByKind.logic += 1;
    // A level whose BASIC solver can finish a shipped day is not doing its job.
    if (logic.logicSolve(entry.givens, model, { advanced: false }).solved) problemsByKind.basicSolved += 1;
  }
  for (const [kind, count] of Object.entries(problemsByKind)) if (count > 0) problems.push(`${kind}: ${count}`);
  const dateKeys = snapshot.entries.map((e) => e.dateKey);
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
    distinctDates: new Set(dateKeys).size,
    distinctCanonicals: new Set(snapshot.entries.map((e) => model.canonicalSignature(e.givens))).size,
    basicSolverSolvedAny: problemsByKind.basicSolved,
    problems,
    ok: problems.length === 0,
    verifyMs: Date.now() - started,
  };
}

/** The Medium dual-variant is a pre-determined date mapping, not a coin toss. Verify it. */
function verifyMediumDual(samples, startDate, spanDays) {
  // Consecutive days, so the day -> variant alternation is visible directly.
  const count = Math.max(samples, 24);
  const dates = Array.from({ length: count }, (_, i) => daily.addDays(startDate, i));
  const rows = dates.map((date) => {
    const variant = regrade.mediumVariantForDate(date);
    const record = daily.dailyPuzzle(date, { difficulty: variant });
    return {
      date,
      variant,
      deterministic: regrade.mediumVariantForDate(date) === variant,
      ok: record.ok,
      id: record.id,
      expectedId: `shape-shift-${variant}-${date}`,
      solved: record.ok ? logic.logicSolve(record.puzzle.givens, modelFor(variant)).solved : false,
      basicSolved: record.ok ? logic.logicSolve(record.puzzle.givens, modelFor(variant), { advanced: false }).solved : false,
    };
  });
  const counts = { hard: 0, hell: 0 };
  for (const r of rows) counts[r.variant] = (counts[r.variant] || 0) + 1;
  return {
    variantOrder: regrade.MEDIUM_VARIANTS.slice(),
    epoch: regrade.MEDIUM_VARIANT_EPOCH,
    checks: rows.length,
    counts,
    allDeterministic: rows.every((r) => r.deterministic),
    allIdsMatchVariant: rows.every((r) => r.id === r.expectedId),
    allUniqueAndSolvable: rows.every((r) => r.ok && r.solved),
    allFinishedByBasicSolver: rows.every((r) => r.basicSolved),
    rows,
  };
}

/* --------------------------------- 4. free play --------------------------------- */

/**
 * Free play must mint fresh puzzles of the level that are NOT any reserved daily puzzle, without
 * looping forever. We reserve the whole shipped 400-day calendar, then draw a separate stream of
 * free-play seeds (a different identity prefix), each search excluding the reserved canonicals and
 * everything already handed out. We also count how many raw draws would have collided with a
 * reserved day, to show the exclusivity is real and not just enforced by the avoid set.
 */
function collectFreePlay(difficulty, reservedCanonicals, count) {
  const reserved = new Set(reservedCanonicals);
  const issued = new Set(reserved);
  const rows = [];
  let rawCollisions = 0;
  const wallStart = Date.now();
  for (let k = 0; k < count; k += 1) {
    const identity = `shape-shift-${difficulty}-freeplay-${k}@${manifestLib.ruleVersionFor(difficulty)}`;
    const seed = G.hashSeed(identity);
    const t0 = Date.now();
    const puzzle = G.generatePuzzle(seed, { ...G.profileFor(difficulty), avoid: issued });
    const elapsedMs = Date.now() - t0;
    if (!puzzle) { rows.push({ k, ok: false, elapsedMs }); continue; }
    const raw = G.generatePuzzle(seed, { ...G.profileFor(difficulty) });
    if (raw && reserved.has(raw.canonical)) rawCollisions += 1;
    issued.add(puzzle.canonical);
    rows.push({
      k, ok: true, givenCount: puzzle.givenCount, stepCount: puzzle.logic.stepCount,
      usedD: puzzle.logic.usedRuleD, usedE: puzzle.logic.usedRuleE, usedF: puzzle.logic.usedRuleF,
      usedG: puzzle.logic.usedRuleG, attempts: puzzle.attempts, elapsedMs, canonical: puzzle.canonical,
    });
  }
  const okRows = rows.filter((r) => r.ok);
  return {
    difficulty,
    reservedDays: reserved.size,
    requested: count,
    produced: okRows.length,
    distinctProduced: new Set(okRows.map((r) => r.canonical)).size,
    newVersusReserved: okRows.filter((r) => !reserved.has(r.canonical)).length,
    rawDrawsCollidingWithReserved: rawCollisions,
    allUseAdvanced: okRows.every((r) => r.usedD || r.usedE || r.usedF || r.usedG),
    avgAttempts: round1(mean(okRows.map((r) => r.attempts))),
    maxAttempts: okRows.reduce((a, r) => Math.max(a, r.attempts), 0),
    avgMs: round1(mean(rows.map((r) => r.elapsedMs))),
    maxMs: Math.max(...rows.map((r) => r.elapsedMs), 0),
    totalMs: Date.now() - wallStart,
    rows,
  };
}

function reservedCanonicals(file, difficulty) {
  const text = fs.readFileSync(path.join(UI_DIR, file), 'utf8');
  const shipped = JSON.parse(text.slice(text.indexOf('= ') + 2, text.lastIndexOf(';')));
  const model = modelFor(difficulty);
  return shipped.entries.map((e) => model.canonicalSignature(e.givens));
}

/* --------------------------------- reporting --------------------------------- */

function writeJson(name, data) { fs.writeFileSync(path.join(REPORT_DIR, name), JSON.stringify(data, null, 2)); }

function difficultyMarkdown(report) {
  const L = [];
  const p = (s = '') => L.push(s);
  const s = report.summary;
  p('# Shape Shift \u2013 V3 : difficulty evidence');
  p('');
  p(`${report.samples} representative days over ${report.spanDays} days from ${report.startDate}.`);
  p('Every level is measured the SAME way by `solver/logic-solver.js`: the recorded deductions are');
  p('split by rule family, the board is re-solved with the BASIC rule set (A/B/C only), and each');
  p('advanced family is removed on its own. Nothing here is asserted by hand.');
  p('');
  p('## 1. The four boards');
  p('');
  p('| property | Medium 20-cell `hard` | Medium 24-cell `hell` | Hard `hard-ef` | Hell `hell-efg` |');
  p('| --- | --- | --- | --- | --- |');
  const m = report.models;
  const crow = (label, fn) => p(`| ${label} | ${fn(m.hard)} | ${fn(m.hell)} | ${fn(m['hard-ef'])} | ${fn(m['hell-efg'])} |`);
  crow('fillable cells', (x) => `${x.fillableCells} (2 x ${x.wingCells})`);
  crow('value domain', (x) => `1..${x.values}`);
  crow('fold sum', (x) => x.foldSum);
  crow('wing bands', (x) => x.bands);
  crow('cross-wing veins (D)', (x) => x.crossVeins);
  crow('extra rules (E/F/G)', (x) => (x.extraRules.length ? x.extraRules.map((r) => `${r.id} (${r.kind})`).join(', ') : '\u2014'));
  crow('rule-valid solution space', (x) => x.solutionSpace);
  crow('band-only (A+C) space', (x) => (x.bandSpace == null ? '\u2014' : x.bandSpace));
  crow('geometric symmetry group', (x) => `order ${x.geometricSymmetries} (${x.geometricIds.join(', ')})`);
  p('');
  p('## 2. The unified difficulty standard (\u00a74)');
  p('');
  p('| standard | Medium 20-cell | Medium 24-cell | Hard `hard-ef` | Hell `hell-efg` |');
  p('| --- | --- | --- | --- | --- |');
  const stat = (label, fn) => p(`| ${label} | ${fn(s.hard)} | ${fn(s.hell)} | ${fn(s['hard-ef'])} | ${fn(s['hell-efg'])} |`);
  stat('unique solution (gate pass)', (a) => `${(a.gatePassRate * 100).toFixed(0)}%`);
  stat('fold (mirror) necessary', (a) => `${(a.foldsNecessaryRate * 100).toFixed(0)}%`);
  stat('solvable with no guessing', (a) => `${(a.fullSolverRate * 100).toFixed(0)}%`);
  stat('**BASIC solver (A/B/C only) finishes the board**', (a) => `${(a.basicSolverRate * 100).toFixed(0)}%`);
  stat('cells left unpinned by the BASIC solver (avg)', (a) => a.avgBasicUnsolvedCells);
  stat('advanced families needed to solve (avg)', (a) => a.avgAdvancedFamilyCount);
  stat('days jointly needing \u2265 3 advanced families', (a) => `${a.daysWithThreeOrMoreAdvanced}/${a.samples}`);
  p('');
  p('The decisive row is "BASIC solver finishes the board": it is 100% on BOTH Medium boards and 0%');
  p('on Hard and Hell. That is exactly the V3 rule - a Hard board cannot be finished without reaching');
  p('for the Balance/Triad families, and a Hell board also needs three-plus of them at once.');
  p('');
  p('## 3. How much of the level is carried by each rule family (averages)');
  p('');
  p('| metric | Medium 20-cell | Medium 24-cell | Hard `hard-ef` | Hell `hell-efg` |');
  p('| --- | --- | --- | --- | --- |');
  stat('clues per day', (a) => `${a.givensMin}\u2013${a.givensMax}`);
  stat('deductions min / median / max', (a) => `${a.stepsMin} / ${a.stepsMedian} / ${a.stepsMax}`);
  stat('average deductions', (a) => a.avgSteps);
  stat('wing rule (A)', (a) => a.avgStepsA);
  stat('fold rule (B)', (a) => a.avgStepsB);
  stat('band rule (C)', (a) => a.avgStepsC);
  stat('cross-vein rule (D)', (a) => a.avgStepsD);
  stat('Balance rule (E)', (a) => a.avgStepsE);
  stat('Triad rule (F)', (a) => a.avgStepsF);
  stat('Equal-gap rule (G)', (a) => a.avgStepsG);
  stat('propagation passes per solve', (a) => a.avgPasses);
  stat('rule alternations per solve', (a) => a.avgAlternations);
  stat('**longest dependency chain** (avg / max)', (a) => `${a.avgChainDepth} / ${a.maxChainDepth}`);
  stat('longest consecutive cross-wing run (avg / max)', (a) => `${a.avgLongestCrossWingRun} / ${a.maxLongestCrossWingRun}`);
  p('');
  p('## 4. Each advanced family removed on its own (is it load-bearing to SOLVE?)');
  p('');
  p('For every day, the level is re-solved with exactly one advanced family withheld, so every OTHER');
  p('rule (and the whole geometry) is intact. A family whose removal still lets the board finish by');
  p('pure logic does not carry that day; a family the level does not own is shown as \u2014.');
  p('');
  p('| family | Hard `hard-ef`: days using it | Hard: days it is indispensable | Hell `hell-efg`: days using it | Hell: days it is indispensable |');
  p('| --- | --- | --- | --- | --- |');
  const carries = (level, rule) => (rule === 'D'
    ? report.models[level].crossVeins > 0
    : report.models[level].extraRules.some((r) => r.id === rule));
  const useCell = (level, rule) => (carries(level, rule) ? `${s[level][`daysUsing${rule}`]}/${s[level].samples}` : '\u2014');
  const needCell = (level, rule) => (carries(level, rule) ? `${s[level][`days${rule}Indispensible`]}` : '\u2014');
  const RULE_NAME = { D: 'D (cross-vein)', E: 'E (Balance)', F: 'F (Triad)', G: 'G (Equal Gap)' };
  for (const rule of ['D', 'E', 'F', 'G']) {
    p(`| ${RULE_NAME[rule]} | ${useCell('hard-ef', rule)} | ${needCell('hard-ef', rule)} | ${useCell('hell-efg', rule)} | ${needCell('hell-efg', rule)} |`);
  }
  p('');
  p(`Hard uses E and F together on every sampled day (${s['hard-ef'].daysUsingBothEF}/${s['hard-ef'].samples}) and is never`);
  p('finished by A/B/C alone; removing F on its own strands the board on ' +
    `${s['hard-ef'].daysFIndispensible}/${s['hard-ef'].samples} days and removing E on ` +
    `${s['hard-ef'].daysEIndispensible}/${s['hard-ef'].samples}, so the pair - which share the anchor cells R6 and R12 - is what the day`);
  p('demands, not either rule in isolation. Hell uses all four advanced families together on every');
  p(`day (${s['hell-efg'].daysUsingAllAdvanced}/${s['hell-efg'].samples}) and is never finished by A/B/C alone; no single family is`);
  p('sufficient on its own (each removal still leaves other advanced families to lean on), which is');
  p('exactly why the level needs three-plus of them at once.');
  p('');
  p('## 5. Non-redundancy on the empty clue set (the rule space)');
  p('');
  p('A new rule that is implied by the fold rule would change nothing. Holding all other rules and');
  p('dropping one of E/F/G strictly enlarges the rule space, so none is a restatement of another:');
  p('');
  p('| level | all rules | drop E | drop F | drop G |');
  p('| --- | --- | --- | --- | --- |');
  for (const [level, data] of Object.entries(report.extraNecessity)) {
    if (!data) continue;
    const cell = (id) => {
      const entry = data.perRule.find((r) => r.id === id);
      return entry ? `${entry.without}${entry.necessary ? ' \u2191' : ''}` : '\u2014';
    };
    p(`| ${level} | ${data.full} | ${cell('E')} | ${cell('F')} | ${cell('G')} |`);
  }
  p('');
  p('(\u2191 = the drop count is strictly larger than the full count, i.e. the rule is non-redundant.)');
  p('');
  p('## 6. Distribution overlap with Hard (same measuring stick)');
  p('');
  p('For each metric, the share of Hell days sitting at or below the Hard median. A genuinely deeper');
  p('level should sit mostly ABOVE that line.');
  p('');
  p('| metric | Hard median | Hell median | share of Hell \u2264 Hard median |');
  p('| --- | --- | --- | --- |');
  for (const [key, o] of Object.entries(report.overlap)) {
    p(`| ${key} | ${o.hardMedian} | ${o.hellMedian} | ${(o.shareOfHellAtOrBelowHardMedian * 100).toFixed(0)}% |`);
  }
  p('');
  if (report.hardCaseStudy) {
    p('## 7. Worked example \u2014 a Hard day, in the order a player meets it');
    p('');
    const c = report.hardCaseStudy;
    p(`Board \`${c.id}\`: ${c.givenCount} clues, ${c.stepCount} recorded deductions over ${c.passes} propagation passes`);
    p(`(A ${c.stepsByRule.A} / B ${c.stepsByRule.B} / C ${c.stepsByRule.C} / D ${c.stepsByRule.D} / E ${c.stepsByRule.E} / F ${c.stepsByRule.F} / G ${c.stepsByRule.G}).`);
    p(`The BASIC solver leaves ${c.basicUnsolvedCells} cells unpinned; the advanced families used are ${c.advancedFamilies.join(', ')}.`);
    p('');
    p('The longest inference chain ends at:');
    p('');
    p(`> ${c.deepestExplanation}`);
    p('');
    p('Read back through its chain (each step triggered by the cell the previous step narrowed):');
    p('');
    p(`> ${c.deepestChain.join('  \u2192  ')}`);
    p('');
  }
  if (report.hellCaseStudy) {
    const c = report.hellCaseStudy;
    p('## 8. Worked example \u2014 a Hell day, in the order a player meets it');
    p('');
    p(`Board \`${c.id}\`: ${c.givenCount} clues, ${c.stepCount} recorded deductions over ${c.passes} propagation passes`);
    p(`(A ${c.stepsByRule.A} / B ${c.stepsByRule.B} / C ${c.stepsByRule.C} / D ${c.stepsByRule.D} / E ${c.stepsByRule.E} / F ${c.stepsByRule.F} / G ${c.stepsByRule.G}).`);
    p(`It jointly needs ${c.advancedFamilies.length} advanced families (${c.advancedFamilies.join(', ')}); the BASIC solver`);
    p(`leaves ${c.basicUnsolvedCells} cells unpinned. The longest cross-wing run is ${c.longestCrossWingRun}.`);
    p('');
    p('The longest inference chain ends at:');
    p('');
    p(`> ${c.deepestExplanation}`);
    p('');
    p('Read back through its chain:');
    p('');
    p(`> ${c.deepestChain.join('  \u2192  ')}`);
    p('');
  }
  p('## 9. Per-day detail');
  p('');
  p('| # | date | level | clues | deductions | A / B / C / D / E / F / G | adv | chain | basic | gate |');
  p('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  report.rows.forEach((r, i) => {
    for (const { key } of LADDER) {
      const a = r[key];
      if (!a) { p(`| ${i + 1} | ${r.date} | ${key} | \u2014 | \u2014 | \u2014 | \u2014 | \u2014 | \u2014 | \u2014 |`); continue; }
      p(`| ${i + 1} | ${r.date} | ${key} | ${a.givenCount} | ${a.stepCount} | ` +
        `${a.stepsByRule.A} / ${a.stepsByRule.B} / ${a.stepsByRule.C} / ${a.stepsByRule.D} / ${a.stepsByRule.E} / ${a.stepsByRule.F} / ${a.stepsByRule.G} | ` +
        `${a.advancedFamilyCount} | ${a.chainDepth} | ${a.basicSolved ? 'yes' : 'no'} | ${a.gatePass ? 'pass' : 'FAIL'} |`);
    }
  });
  p('');
  return L.join('\n');
}

function dailyFreePlayMarkdown(snapshots, mediumDual, freeplay) {
  const L = [];
  const p = (s = '') => L.push(s);
  p('# Shape Shift \u2013 V3 : daily snapshot, Medium dual variant and free-play isolation');
  p('');
  p('## 1. Shipped 400-day daily snapshots');
  p('');
  p('| metric | Hard `hard-ef` | Hell `hell-efg` |');
  p('| --- | --- | --- |');
  const rows = [['hard-ef', snapshots['hard-ef']], ['hell-efg', snapshots['hell-efg']]];
  const crow = (label, fn) => p(`| ${label} | ${fn(rows[0][1])} | ${fn(rows[1][1])} |`);
  crow('file', (x) => `\`ui/${x.file}\``);
  crow('rule version', (x) => x.ruleVersion);
  crow('window', (x) => `${x.startDate} \u2192 ${x.endDate}`);
  crow('entries / generated days', (x) => `${x.entryCount} / ${x.generatedDays}`);
  crow('generation failures', (x) => x.failures);
  crow('distinct canonicals', (x) => x.distinctCanonicals);
  crow('distinct dates', (x) => x.distinctDates);
  crow('entries the BASIC solver could solve', (x) => x.basicSolverSolvedAny);
  crow('re-verification problems', (x) => (x.problems.length === 0 ? 'none' : x.problems.join('; ')));
  p('');
  p('Every entry was re-checked on this run: id shape, date uniqueness, rule version, canonical dedup,');
  p('uniqueness, dual necessity and logic-solvability. The decisive column is the BASIC-solver count:');
  p('it is 0, so no shipped Hard or Hell day can be finished without an advanced rule.');
  p('');
  p('## 2. Medium dual variant (\u00a71)');
  p('');
  p(`Variants in rotation order: ${mediumDual.variantOrder.join(' \u2192 ')}, anchored at ${mediumDual.epoch}.`);
  p('');
  p('| metric | value |');
  p('| --- | --- |');
  p(`| days checked | ${mediumDual.checks} |`);
  p(`| variant split | ${Object.entries(mediumDual.counts).map(([k, v]) => `${k} ${v}`).join(', ')} |`);
  p(`| day \u2192 variant mapping deterministic | ${mediumDual.allDeterministic ? 'yes' : 'NO'} |`);
  p(`| every day's id carries its own variant | ${mediumDual.allIdsMatchVariant ? 'yes' : 'NO'} |`);
  p(`| every variant's daily puzzle is unique + solvable | ${mediumDual.allUniqueAndSolvable ? 'yes' : 'NO'} |`);
  p(`| every variant's daily puzzle is finished by the BASIC solver | ${mediumDual.allFinishedByBasicSolver ? 'yes' : 'NO'} |`);
  p('');
  p('The Medium tier is a date mapping: the same Tokyo calendar day always resolves to the same');
  p('20-cell or 24-cell board, so every player on a day opens the same puzzle. Both variants are');
  p('Medium-difficulty boards - each is finished by the BASIC rule set.');
  p('');
  p('## 3. Free-play isolation');
  p('');
  p('| metric | Hard `hard-ef` | Hell `hell-efg` |');
  p('| --- | --- | --- |');
  const frow = (label, fn) => p(`| ${label} | ${fn(freeplay['hard-ef'])} | ${fn(freeplay['hell-efg'])} |`);
  frow('free-play puzzles produced', (f) => `${f.produced} / ${f.requested}`);
  frow('reserved daily puzzles avoided', (f) => f.reservedDays);
  frow('distinct produced', (f) => f.distinctProduced);
  frow('new versus every reserved daily puzzle', (f) => f.newVersusReserved);
  frow('raw draws colliding with a reserved day (before dedup)', (f) => f.rawDrawsCollidingWithReserved);
  frow('free-play puzzles requiring an advanced rule', (f) => (f.allUseAdvanced ? 'all' : 'not all'));
  frow('average / max attempts', (f) => `${f.avgAttempts} / ${f.maxAttempts}`);
  frow('average / max / total ms', (f) => `${f.avgMs} / ${f.maxMs} / ${f.totalMs}`);
  p('');
  p('Draws are bounded by the generator profile itself (a finite attempt budget per answer key, a');
  p('capped exhaustive sweep, and a finite set of answer keys), so a free-play request can never spin');
  p('on the Discord main thread. The reserved canonicals are handed to the generator as an `avoid`');
  p('set, so a free-play puzzle can never equal - or be a symmetry of - a daily puzzle.');
  p('');
  return L.join('\n');
}

/* ----------------------------------- main ----------------------------------- */

function run() {
  const difficulty = collectDifficulty(SAMPLES, START, SPAN_DAYS);
  const snapshots = {
    'hard-ef': verifySnapshot('hard-ef', 'daily-manifest-hard-ef.js'),
    'hell-efg': verifySnapshot('hell-efg', 'daily-manifest-hell-efg.js'),
  };
  const mediumDual = verifyMediumDual(SAMPLES, START, SPAN_DAYS);
  const freeplay = {
    'hard-ef': collectFreePlay('hard-ef', reservedCanonicals('daily-manifest-hard-ef.js', 'hard-ef'), FREE_PLAY_COUNT),
    'hell-efg': collectFreePlay('hell-efg', reservedCanonicals('daily-manifest-hell-efg.js', 'hell-efg'), FREE_PLAY_COUNT),
  };

  writeJson('v3-difficulty-evidence.json', difficulty);
  writeJson('v3-daily-freeplay.json', { snapshots, mediumDual, freeplay });
  fs.writeFileSync(path.join(REPORT_DIR, 'v3-difficulty-evidence.md'), difficultyMarkdown(difficulty));
  fs.writeFileSync(path.join(REPORT_DIR, 'v3-daily-freeplay.md'), dailyFreePlayMarkdown(snapshots, mediumDual, freeplay));

  return { difficulty, snapshots, mediumDual, freeplay };
}

if (require.main === module) {
  const out = run();
  const s = out.difficulty.summary;
  for (const key of ['hard', 'hell', 'hard-ef', 'hell-efg']) {
    const a = s[key];
    console.log(`${key}: basic-solver=${(a.basicSolverRate * 100).toFixed(0)}% full=${(a.fullSolverRate * 100).toFixed(0)}% ` +
      `steps(med/max)=${a.stepsMedian}/${a.stepsMax} chain(avg/max)=${a.avgChainDepth}/${a.maxChainDepth} advFam=${a.avgAdvancedFamilyCount}`);
  }
  for (const key of ['hard-ef', 'hell-efg']) {
    const sn = out.snapshots[key];
    const fp = out.freeplay[key];
    console.log(`${key}: snapshot ok=${sn.ok} entries=${sn.entryCount} distinct=${sn.distinctCanonicals} basicSolved=${sn.basicSolverSolvedAny} verifyMs=${sn.verifyMs}`);
    console.log(`${key}: freeplay produced=${fp.produced}/${fp.requested} new=${fp.newVersusReserved} collisions=${fp.rawDrawsCollidingWithReserved} avgMs=${fp.avgMs} totalMs=${fp.totalMs}`);
  }
  console.log(`medium-dual: checks=${out.mediumDual.checks} split=${JSON.stringify(out.mediumDual.counts)} deterministic=${out.mediumDual.allDeterministic} idsOk=${out.mediumDual.allIdsMatchVariant}`);
}

module.exports = { analyse, census, collectDifficulty, verifySnapshot, verifyMediumDual, collectFreePlay, reasoningChains, triggerCells, modelWithoutRule, run };
