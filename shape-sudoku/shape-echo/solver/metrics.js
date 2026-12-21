'use strict';

/**
 * Shape Echo - difficulty metrics.
 *
 * One place that turns a puzzle into the numbers the difficulty ladder is judged on, so the
 * generator, the validation run and the (future) production build all measure difficulty the same
 * way. Nothing here searches: every number comes from the recorded, reasoned solve steps or from
 * the Echo relation graph.
 *
 * The headline number is DEDUCTIONS PER CELL (recorded reasoning density): raw step counts grow
 * with the board, so the fair, scale-free reading is "how much reasoning per cell does this puzzle
 * demand". Alongside it we keep the signals that make the ladder honest:
 *   - `advancedRequired` : the basic layer stalls - the puzzle needs candidate refutation;
 *   - `probeCount`       : how many refutations the advanced layer had to make;
 *   - `maxComponent`     : the longest chain of Echo relations linked by shared nodes;
 *   - `chainPetalSpan`   : how many petals that chain reaches across.
 */

const G = require('./geometry.js');
const S = require('./solver.js');
const LS = require('./logic-solver.js');

const round = (n, d = 2) => Number(n.toFixed(d));

/** Graph-level facts about a set of Echo relations (shared nodes, chains, directions, petal span). */
function relationStats(relations) {
  const n = relations.length;
  const cellSet = relations.map((r) => new Set([...r.a, ...r.b]));
  const petalSet = relations.map((r) => new Set([...r.a, ...r.b].map((id) => G.parseCell(id).petal)));
  const adj = Array.from({ length: n }, () => new Set());
  let linkedPairs = 0;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      let shares = false;
      for (const id of cellSet[j]) if (cellSet[i].has(id)) { shares = true; break; }
      if (shares) { adj[i].add(j); adj[j].add(i); linkedPairs += 1; }
    }
  }

  const seen = new Set();
  let maxComponent = 0;
  let chainPetalSpan = 0;
  for (let i = 0; i < n; i += 1) {
    if (seen.has(i)) continue;
    const stack = [i];
    seen.add(i);
    const comp = [];
    while (stack.length) {
      const c = stack.pop();
      comp.push(c);
      for (const d of adj[c]) if (!seen.has(d)) { seen.add(d); stack.push(d); }
    }
    maxComponent = Math.max(maxComponent, comp.length);
    const span = new Set();
    for (const c of comp) for (const p of petalSet[c]) span.add(p);
    chainPetalSpan = Math.max(chainPetalSpan, span.size);
  }

  const intraShared = relations.filter((r) => r.meta && r.meta.shared > 0).length;
  const reverseCount = relations.filter((r) => r.kind === 'reverse').length;
  const sameCount = relations.filter((r) => r.kind === 'same').length;

  return {
    relationCount: n,
    sameCount,
    reverseCount,
    linkedPairs,
    maxComponent,
    chainPetalSpan,
    intraShared,
    crossPetalChain: maxComponent >= 3 && chainPetalSpan >= 3,
  };
}

/**
 * The full difficulty vector of one puzzle. `options.basic`/`options.noEcho` let a caller skip the
 * (cheap) comparison solves when it already has them.
 */
function puzzleMetrics(tier, puzzle, options = {}) {
  const givens = puzzle.givens || puzzle.clues || {};
  const relations = puzzle.relations || [];
  const cells = G.cellIds(tier).length;
  const advanced = options.advanced || LS.logicSolve(tier, givens, relations);
  const basic = options.basic || LS.logicSolve(tier, givens, relations, { advanced: false });
  const report = options.report || S.puzzleReport(tier, givens, relations);
  const stats = relationStats(relations);
  const sound = advanced.solved ? S.isValidSolution(tier, advanced.board, relations) : true;
  return {
    tier,
    cells,
    clues: report.givenCount,
    solutionsWithEcho: report.solutionsWithEcho,
    solutionsWithoutEcho: report.solutionsWithoutEcho,
    unique: report.unique,
    echoNecessary: relations.length === 0 ? null : report.echoNecessary,
    basicSolves: basic.solved,
    advancedRequired: advanced.solved && !basic.solved,
    logicSolved: advanced.solved,
    logicSound: sound,
    maxLayer: advanced.maxLayer,
    steps: advanced.stepCount,
    echoSteps: advanced.echoStepCount,
    chainedEchoSteps: advanced.chainedEchoStepCount,
    probeCount: advanced.probeCount,
    usedRuleC: advanced.usedRuleC,
    usedRuleE: advanced.usedRuleE,
    deductionsPerCell: round(advanced.stepCount / cells, 2),
    ...stats,
  };
}

/** A short human label for the layer a puzzle actually needed. */
const layerLabel = (metrics) => (metrics.advancedRequired ? 'advanced' : 'basic');

module.exports = { relationStats, puzzleMetrics, layerLabel, round };
