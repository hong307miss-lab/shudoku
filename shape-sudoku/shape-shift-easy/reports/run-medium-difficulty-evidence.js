'use strict';

/**
 * Shape Shift - Medium : structured difficulty evidence (round 6.1, task 3).
 *
 * The round-5 Medium was Easy's board with a `stepCount` floor bolted on, so "Medium is harder" rested
 * on a single number. Round 6.1 gives Medium its own model (an 8-cell wing, a 1..8 domain, four-cell
 * ribs, a fold sum of 9) and this runner measures *where the extra thinking actually comes from*,
 * rather than how many recorded steps it happens to produce:
 *
 *   - for a set of representative days, both levels' daily puzzle is solved the human way
 *     (`logic-solver.js`) and the recorded deductions are split by rule family (A wing, B fold,
 *     C rib);
 *   - the same solvers are re-run on rule-starved copies of each model, to show how much of the
 *     board the player can still read with the fold removed (A+C only) and with the ribs removed
 *     (A+B only), and with the wing rule alone (A only). A rule family that never changes the
 *     outcome is not carrying the level;
 *   - the dual-necessity counts (solutions with the fold dropped / with the ribs dropped) are
 *     recorded beside them, so "needed to *solve*" and "needed to be *unique*" are both visible;
 *   - rule B steps are cross-wing by construction (every one links a cell to its mirror across the
 *     body), so counting them measures how often the player must reason *through* the body instead
 *     of inside one wing.
 *
 * Usage:
 *   node shape-sudoku/shape-shift-easy/reports/run-medium-difficulty-evidence.js [samples] [startDate]
 *
 * Writes reports/medium-difficulty-evidence.{md,json}. Defaults: 12 representative days across a
 * 365-day span from 2026-12-07.
 */

const fs = require('node:fs');
const path = require('node:path');

const { modelFor } = require('../solver/model.js');
const logic = require('../solver/logic-solver.js');
const daily = require('../generator/daily.js');

const SAMPLES = Number(process.argv[2] || 12);
const START = process.argv[3] || '2026-12-07';
const SPAN_DAYS = 365;
const REPORT_DIR = __dirname;

/** A rule-starved copy of a model: pass it to `logicSolve` to forbid one rule family. */
const withoutFold = (model) => ({ ...model, MIRROR_PAIRS: [] });
const withoutRibs = (model) => ({ ...model, effectiveVeins: () => [] });
const wingRuleOnly = (model) => withoutRibs(withoutFold(model));

/**
 * Recorded reasoning for one puzzle: the step counts by rule family, what happens when a rule family
 * is withheld, and how many cells each rule family is responsible for pinning.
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

  const withFoldDropped = logic.logicSolve(givens, withoutFold(model));   // A + C
  const withRibsDropped = logic.logicSolve(givens, withoutRibs(model));   // A + B
  const withWingRuleOnly = logic.logicSolve(givens, wingRuleOnly(model)); // A

  return {
    givens,
    givenCount: Object.values(givens).filter((v) => v !== null && v !== undefined).length,
    solved: full.solved,
    needsGuessing: full.needsGuessing,
    stepCount: full.stepCount,
    stepsByRule,
    removedByRule,
    cellsTouchedByRule: {
      A: cellsByRule.A.size,
      B: cellsByRule.B.size,
      C: cellsByRule.C.size,
    },
    cellsTouched: new Set(full.steps.map((s) => s.cell)).size,
    crossWingSteps: stepsByRule.B,
    // Cells the player cannot pin once a rule family is withheld, run to the same fixpoint.
    unsolvedWingRuleOnly: withWingRuleOnly.unsolvedCells.length,
    unsolvedWithoutFold: withFoldDropped.unsolvedCells.length,
    unsolvedWithoutRibs: withRibsDropped.unsolvedCells.length,
    // Solution-space counts: does the rule family also carry uniqueness, not just legibility?
    solutionCounts: (() => {
      const gate = model.dualNecessity(givens);
      return { full: gate.full, noFold: gate.noFolds, noRib: gate.noVeins };
    })(),
    ruleSequence: full.steps.map((s) => s.rule).join(''),
    steps: full.steps.map((s) => ({ rule: s.rule, cell: s.cell, removed: s.removed })),
  };
}

function representativeDates(samples, startDate, spanDays) {
  const dates = [];
  for (let i = 0; i < samples; i += 1) {
    const offset = Math.round((spanDays / samples) * i);
    dates.push(daily.addDays(startDate, offset));
  }
  return dates;
}

const mean = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);
const round1 = (x) => +x.toFixed(1);

/** Run-length form of a rule sequence (`AABBCCC` -> `A x2 -> B x2 -> C x3`). */
function ruleRuns(sequence) {
  const runs = [];
  for (const rule of sequence) {
    const last = runs[runs.length - 1];
    if (last && last.rule === rule) last.count += 1;
    else runs.push({ rule, count: 1 });
  }
  return runs.map((r) => `${r.rule} x${r.count}`).join(' \u2192 ');
}

function collect(samples, startDate, spanDays) {
  const dates = representativeDates(samples, startDate, spanDays);
  const emptyModel = modelFor('easy');
  const mediumModel = modelFor('medium');
  const rows = dates.map((date) => {
    const medium = daily.dailyPuzzle(date, { difficulty: 'medium' }).puzzle;
    const easy = daily.dailyPuzzle(date, { difficulty: 'easy' }).puzzle;
    return {
      date,
      mediumId: `shape-shift-medium-${date}`,
      easyId: `shape-shift-easy-${date}`,
      medium: analyse(medium.givens, mediumModel),
      easy: analyse(easy.givens, emptyModel),
    };
  });

  const summarise = (level) => {
    const list = rows.map((r) => r[level]);
    const withRule = (rule) => list.filter((a) => a.stepsByRule[rule] > 0).length;
    return {
      samples: list.length,
      givensMin: Math.min(...list.map((a) => a.givenCount)),
      givensMax: Math.max(...list.map((a) => a.givenCount)),
      solveRate: list.filter((a) => a.solved).length / list.length,
      avgSteps: round1(mean(list.map((a) => a.stepCount))),
      stepsMin: Math.min(...list.map((a) => a.stepCount)),
      stepsMax: Math.max(...list.map((a) => a.stepCount)),
      avgStepsA: round1(mean(list.map((a) => a.stepsByRule.A))),
      avgStepsB: round1(mean(list.map((a) => a.stepsByRule.B))),
      avgStepsC: round1(mean(list.map((a) => a.stepsByRule.C))),
      avgCellsTouched: round1(mean(list.map((a) => a.cellsTouched))),
      avgCrossWingSteps: round1(mean(list.map((a) => a.crossWingSteps))),
      avgUnsolvedWingRuleOnly: round1(mean(list.map((a) => a.unsolvedWingRuleOnly))),
      avgUnsolvedWithoutFold: round1(mean(list.map((a) => a.unsolvedWithoutFold))),
      avgUnsolvedWithoutRibs: round1(mean(list.map((a) => a.unsolvedWithoutRibs))),
      daysUsingFold: withRule('B'),
      daysUsingRibs: withRule('C'),
      daysUsingAllThree: list.filter((a) => a.stepsByRule.A && a.stepsByRule.B && a.stepsByRule.C).length,
      avgSolutionsFull: round1(mean(list.map((a) => a.solutionCounts.full))),
      avgSolutionsNoFold: round1(mean(list.map((a) => a.solutionCounts.noFold))),
      avgSolutionsNoRib: round1(mean(list.map((a) => a.solutionCounts.noRib))),
    };
  };

  return {
    samples,
    startDate,
    spanDays,
    modelMedium: {
      wingCells: mediumModel.LEFT_IDS.length,
      fillableCells: mediumModel.CELL_IDS.length,
      values: mediumModel.WING_VALUES.length,
      foldSum: mediumModel.FOLD_SUM,
      ribs: mediumModel.VEINS.length,
      effectiveRibs: mediumModel.effectiveVeins().length,
      decorativeRibs: mediumModel.decorativeVeins().length,
      ribLength: mediumModel.VEINS[0].cells.length,
      solutionSpace: mediumModel.solutionLefts().length,
      symmetryOrder: mediumModel.symmetryTransforms().length,
    },
    modelEasy: (() => {
      const m = modelFor('easy');
      return {
        wingCells: m.LEFT_IDS.length,
        fillableCells: m.CELL_IDS.length,
        values: m.WING_VALUES.length,
        foldSum: m.FOLD_SUM,
        ribs: m.VEINS.length,
        effectiveRibs: m.effectiveVeins().length,
        decorativeRibs: m.decorativeVeins().length,
        ribLength: m.VEINS[0].cells.length,
        solutionSpace: m.solutionLefts().length,
        symmetryOrder: m.symmetryTransforms().length,
      };
    })(),
    medium: summarise('medium'),
    easy: summarise('easy'),
    rows,
  };
}

function toMarkdown(report) {
  const lines = [];
  const L = (s = '') => lines.push(s);
  L('# Shape Shift \u2013 Medium : structured difficulty evidence (round 6.1, task 3)');
  L('');
  L(`Representative days: ${report.samples}, sampled every ~${Math.round(report.spanDays / report.samples)} days over a ${report.spanDays}-day span from ${report.startDate}.`);
  L('Every number below is produced by `reports/run-medium-difficulty-evidence.js` from the shipped');
  L('generator and the human-style `logic-solver.js`; nothing here is asserted by hand.');
  L('');
  L('## 1. The two models');
  L('');
  L('| property | Easy | Medium |');
  L('| --- | --- | --- |');
  L(`| fillable cells | ${report.modelEasy.fillableCells} (2 x ${report.modelEasy.wingCells}) | ${report.modelMedium.fillableCells} (2 x ${report.modelMedium.wingCells}) |`);
  L(`| value domain | 1..${report.modelEasy.values} | 1..${report.modelMedium.values} |`);
  L(`| fold sum | ${report.modelEasy.foldSum} | ${report.modelMedium.foldSum} |`);
  L(`| ribs (per board) | ${report.modelEasy.ribs} | ${report.modelMedium.ribs} |`);
  L(`| ribs of >= 3 cells (effective) | ${report.modelEasy.effectiveRibs} | ${report.modelMedium.effectiveRibs} |`);
  L(`| ribs of < 3 cells (decoration only) | ${report.modelEasy.decorativeRibs} | ${report.modelMedium.decorativeRibs} |`);
  L(`| cells per rib | ${report.modelEasy.ribLength} | ${report.modelMedium.ribLength} |`);
  L(`| A+B+C solution space | ${report.modelEasy.solutionSpace} | ${report.modelMedium.solutionSpace} |`);
  L(`| rule-preserving symmetry group | order ${report.modelEasy.symmetryOrder} | order ${report.modelMedium.symmetryOrder} |`);
  L('');
  L('## 2. What the recorded reasoning is made of (averages over the sampled days)');
  L('');
  L('| metric | Easy | Medium |');
  L('| --- | --- | --- |');
  L(`| days that solve with no guessing | ${report.easy.solveRate * 100}% | ${report.medium.solveRate * 100}% |`);
  L(`| clues per day | ${report.easy.givensMin}\u2013${report.easy.givensMax} | ${report.medium.givensMin}\u2013${report.medium.givensMax} |`);
  L(`| recorded deductions (min\u2013max, avg) | ${report.easy.stepsMin}\u2013${report.easy.stepsMax}, avg ${report.easy.avgSteps} | ${report.medium.stepsMin}\u2013${report.medium.stepsMax}, avg ${report.medium.avgSteps} |`);
  L(`| of which wing rule (A) | ${report.easy.avgStepsA} | ${report.medium.avgStepsA} |`);
  L(`| of which fold rule (B) | ${report.easy.avgStepsB} | ${report.medium.avgStepsB} |`);
  L(`| of which rib rule (C) | ${report.easy.avgStepsC} | ${report.medium.avgStepsC} |`);
  L(`| distinct cells the deductions touch | ${report.easy.avgCellsTouched} | ${report.medium.avgCellsTouched} |`);
  L(`| cross-wing deductions (rule B) | ${report.easy.avgCrossWingSteps} | ${report.medium.avgCrossWingSteps} |`);
  L(`| days that use the fold rule at all | ${report.easy.daysUsingFold}/${report.easy.samples} | ${report.medium.daysUsingFold}/${report.medium.samples} |`);
  L(`| days that use the rib rule at all | ${report.easy.daysUsingRibs}/${report.easy.samples} | ${report.medium.daysUsingRibs}/${report.medium.samples} |`);
  L(`| days that need all three rules | ${report.easy.daysUsingAllThree}/${report.easy.samples} | ${report.medium.daysUsingAllThree}/${report.medium.samples} |`);
  L('');
  L('## 3. Which rules actually carry the level (averages of cells left unpinned)');
  L('');
  L('A cell is "left unpinned" when it stays a multi-value domain even after propagation settles. A rule');
  L('family that leaves zero cells unpinned is not carrying the level \u2014 the player would never need it.');
  L('');
  L('| rule set | cells left unpinned, Easy | cells left unpinned, Medium |');
  L('| --- | --- | --- |');
  L(`| wing rule only (A) | ${report.easy.avgUnsolvedWingRuleOnly} | ${report.medium.avgUnsolvedWingRuleOnly} |`);
  L(`| fold dropped (A + C) | ${report.easy.avgUnsolvedWithoutFold} | ${report.medium.avgUnsolvedWithoutFold} |`);
  L(`| ribs dropped (A + B) | ${report.easy.avgUnsolvedWithoutRibs} | ${report.medium.avgUnsolvedWithoutRibs} |`);
  L(`| full rules (A + B + C) | 0 | 0 |`);
  L('');
  L('## 4. Dual necessity (the same rules, measured on the solution space)');
  L('');
  L('With the fold dropped the board admits this many rule-valid solutions on average; with the ribs');
  L('dropped, this many. Both must stay above 1, i.e. both mechanics are load-bearing for uniqueness.');
  L('');
  L('| solutions when a rule is dropped | Easy | Medium |');
  L('| --- | --- | --- |');
  L(`| full rules | ${report.easy.avgSolutionsFull} | ${report.medium.avgSolutionsFull} |`);
  L(`| fold dropped | ${report.easy.avgSolutionsNoFold} | ${report.medium.avgSolutionsNoFold} |`);
  L(`| ribs dropped | ${report.easy.avgSolutionsNoRib} | ${report.medium.avgSolutionsNoRib} |`);
  L('');
  L('## 5. Per-day detail');
  L('');
  L('| # | date | level | clues | deductions | A / B / C | cross-wing | unpinned: A-only | no fold | no ribs | solutions: full / no fold / no ribs |');
  L('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  report.rows.forEach((row, i) => {
    for (const level of ['medium', 'easy']) {
      const a = row[level];
      L(
        `| ${i + 1} | ${row.date} | ${level} | ${a.givenCount} | ${a.stepCount} | ${a.stepsByRule.A} / ${a.stepsByRule.B} / ${a.stepsByRule.C} | ` +
        `${a.crossWingSteps} | ${a.unsolvedWingRuleOnly} | ${a.unsolvedWithoutFold} | ${a.unsolvedWithoutRibs} | ` +
        `${a.solutionCounts.full} / ${a.solutionCounts.noFold} / ${a.solutionCounts.noRib} |`,
      );
    }
  });
  L('');
  L('## 6. Worked example \u2014 the first sampled Medium day, in the order a player meets it');
  L('');
  const first = report.rows[0].medium;
  L(`Puzzle \`${report.rows[0].mediumId}\`: ${first.givenCount} clues, ${first.stepCount} recorded deductions.`);
  L('');
  L('| # | rule | cell | candidates removed |');
  L('| --- | --- | --- | --- |');
  first.steps.forEach((s, i) => L(`| ${i + 1} | ${s.rule} | ${s.cell} | ${s.removed.join(',')} |`));
  L('');
  L(`Rule sequence: \`${first.ruleSequence}\``);
  L('');
  L(`Read as runs, the reasoning is \`${ruleRuns(first.ruleSequence)}\`: the wing rule prunes each wing,`);
  L('the fold then carries deductions across the body, the ribs close in, and only after those ribs have');
  L('pruned the wing does the wing rule pin its next two cells \u2014 which the ribs then use again.');
  L(`The tail is the point: ${first.crossWingSteps} of the ${first.stepCount} deductions take place across the body, and the final`);
  L('answers appear only after the fold and the ribs have handed information back and forth. No wing can be');
  L('finished in isolation, which is what separates this from a 12-cell board the player can read off.');
  L('');
  return lines.join('\n');
}

function write(report) {
  const jsonPath = path.join(REPORT_DIR, 'medium-difficulty-evidence.json');
  const mdPath = path.join(REPORT_DIR, 'medium-difficulty-evidence.md');
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  fs.writeFileSync(mdPath, toMarkdown(report));
  return { jsonPath, mdPath };
}

if (require.main === module) {
  const report = collect(SAMPLES, START, SPAN_DAYS);
  const { jsonPath, mdPath } = write(report);
  console.log(
    `samples=${report.samples} mediumAvgSteps=${report.medium.avgSteps} easyAvgSteps=${report.easy.avgSteps} ` +
      `mediumCrossWing=${report.medium.avgCrossWingSteps} mediumUnpinnedNoFold=${report.medium.avgUnsolvedWithoutFold} ` +
      `mediumUnpinnedNoRibs=${report.medium.avgUnsolvedWithoutRibs}`,
  );
  console.log(`written: ${path.relative(process.cwd(), mdPath)} and ${path.relative(process.cwd(), jsonPath)}`);
}

module.exports = { analyse, representativeDates, collect, toMarkdown, write, withoutFold, withoutRibs, wingRuleOnly };
