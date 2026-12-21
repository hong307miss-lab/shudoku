'use strict';

/**
 * Shape Echo - difficulty metrics.
 *
 * One place that turns a puzzle into the numbers the difficulty ladder is judged on, so the
 * generator, the validation run and the (future) production build all measure difficulty the same
 * way. Nothing here searches: every number comes from the recorded, reasoned solve steps or from
 * the geometry of the six regions.
 *
 * The headline number is DEDUCTIONS PER CELL (recorded reasoning density): raw step counts grow
 * with the board, so the fair, scale-free reading is "how much reasoning per cell does this puzzle
 * demand". Alongside it we keep the signals that make the ladder honest:
 *   - `advancedRequired` : the basic layer stalls - the puzzle needs the advanced techniques;
 *   - `advancedStepCount`: how many advanced-layer deductions (subsets, locked candidates, probes);
 *   - `probeCount`       : how many of those were outright candidate refutations;
 *   - `ruleDSteps`       : how many recorded deductions came from a crystal region (Rule D).
 */

const G = require('./geometry.js');
const S = require('./solver.js');
const LS = require('./logic-solver.js');

const round = (n, d = 2) => Number(n.toFixed(d));

/** Geometric facts about a tier's six regions: sizes, overlap, coverage. */
function regionStats(tier) {
  const groups = G.regionGroups(tier);
  const of = G.regionOfCell(tier);
  const cells = G.cellIds(tier);
  let memberships = 0;
  let shared = 0;
  let uncovered = 0;
  for (const id of cells) {
    const n = (of[id] || []).length;
    memberships += n;
    if (n > 1) shared += 1;
    if (n === 0) uncovered += 1;
  }
  return {
    regionCount: groups.length,
    regionSizes: groups.map((g) => g.length),
    cells: cells.length,
    memberships,
    sharedCells: shared,
    uncoveredCells: uncovered,
  };
}

/**
 * The full difficulty vector of one puzzle. `options.basic`/`options.noD` let a caller skip the
 * (cheap) comparison solves when it already has them.
 */
function puzzleMetrics(tier, puzzle, options = {}) {
  const givens = puzzle.givens || puzzle.clues || {};
  const cells = G.cellIds(tier).length;
  const advanced = options.advanced || LS.logicSolve(tier, givens);
  const basic = options.basic || LS.logicSolve(tier, givens, { advanced: false });
  const report = options.report || S.puzzleReport(tier, givens);
  const stats = regionStats(tier);
  const sound = advanced.solved ? S.isValidSolution(tier, advanced.board) : true;
  return {
    tier,
    cells,
    clues: report.givenCount,
    solutionsWithD: report.solutionsWithD,
    solutionsWithoutD: report.solutionsWithoutD,
    unique: report.unique,
    dNecessary: report.dNecessary,
    basicSolves: basic.solved,
    advancedRequired: advanced.solved && !basic.solved,
    logicSolved: advanced.solved,
    logicSound: sound,
    maxLayer: advanced.maxLayer,
    steps: advanced.stepCount,
    ruleDSteps: advanced.regionStepCount,
    usedRuleD: advanced.usedRuleD,
    probeCount: advanced.probeCount,
    advancedStepCount: advanced.advancedStepCount,
    deductionsPerCell: round(advanced.stepCount / cells, 2),
    ...stats,
  };
}

/** A short human label for the layer a puzzle actually needed. */
const layerLabel = (metrics) => (metrics.advancedRequired ? 'advanced' : 'basic');

module.exports = { regionStats, puzzleMetrics, layerLabel, round };
