'use strict';

/**
 * Shape Echo - the puzzle generator.
 *
 * The pipeline is exactly the one the task asks for, and nothing is accepted until every stage
 * passes:
 *
 *   1. draw a complete, rule-valid answer key that already satisfies A/B/C AND the six overlapping
 *      crystal regions (Rule D). A Latin square cannot do this - D cuts across the slots and petals
 *      - so the key is drawn by `L.randomSolution`, which backtracks over the cells with every rule
 *      checked on the fly;
 *   2. dig cells out of the key, keeping the board unique under the full A/B/C/D rule set at every
 *      step, down to the lean end of the tier's clue band;
 *   3. gate the result:
 *        - UNIQUE          : exactly one board satisfies the clues under A/B/C/D;
 *        - D NECESSARY     : with Rule D dropped the clue set admits a second board - i.e. the six
 *                            regions are load-bearing, not a restatement of A/B/C;
 *        - LOGIC-SOLVABLE  : the recorded human-style solver finishes it with no guessing;
 *        - LAYER           : a Hard/Hell puzzle must STALL the basic layer (the player really needs
 *                            candidate refutation), and reach the tier's minimum refutation count;
 *        - CLUE BAND       : the finished clue count must land inside the tier's band.
 *
 * Search is bounded and deterministic for a seed, and falls back to a redraw, so it can never spin.
 */

const G = require('./geometry.js');
const L = require('./latin.js');
const S = require('./solver.js');
const LS = require('./logic-solver.js');
const { regionStats } = require('./metrics.js');
const { makeRng, hashSeed, shuffle } = require('./rng.js');
const { profileFor } = require('./difficulty.js');

const MAX_ROUNDS = 900;

/* ------------------------------ digging ------------------------------ */

/**
 * Remove cells from the answer key in random order, restoring any removal that breaks uniqueness.
 * Stops once the clue count reaches `target` (the lean end of the tier band), so the finished
 * puzzle is as sparse as the band allows while staying unique under A/B/C/D.
 */
function digHoles(tier, solution, target, rng) {
  const ids = G.cellIds(tier);
  const givens = {};
  for (const id of ids) givens[id] = solution[id];
  let count = ids.length;
  for (const id of shuffle(ids, rng)) {
    if (count <= target) break;
    const saved = givens[id];
    delete givens[id];
    count -= 1;
    const solutions = S.countSolutions(tier, givens, { limit: 2 });
    if (solutions !== 1) { givens[id] = saved; count += 1; }
  }
  return givens;
}

/* ------------------------------ gate ------------------------------ */

function gate(tier, givens, profile) {
  const report = S.puzzleReport(tier, givens);
  if (!report.unique) return { ok: false, reason: 'not-unique', report };
  if (!report.dNecessary) return { ok: false, reason: 'ruleD-redundant', report };

  const advanced = LS.logicSolve(tier, givens);
  if (!advanced.solved) return { ok: false, reason: 'needs-guessing', report, logic: advanced };
  if (!advanced.usedRuleD) return { ok: false, reason: 'ruleD-unused-in-logic', report, logic: advanced };

  // The layer split is what makes the ladder honest: the lower three tiers must be finished by the
  // BASIC layer alone (so Hard/Hell are genuinely harder, not just bigger), and Hard/Hell must STALL
  // that layer so the player really has to work the candidates.
  const basic = LS.logicSolve(tier, givens, { advanced: false });
  if (profile.layer === 'advanced') {
    if (basic.solved) return { ok: false, reason: 'basic-layer-suffices', report, logic: advanced, basic };
    if (profile.minAdvanced != null && advanced.advancedStepCount < profile.minAdvanced) {
      return { ok: false, reason: 'too-few-advanced-steps', report, logic: advanced, basic };
    }
  } else if (!basic.solved) {
    return { ok: false, reason: 'basic-layer-insufficient', report, logic: advanced, basic };
  }

  const [lo, hi] = profile.clues;
  if (report.givenCount > hi) return { ok: false, reason: 'too-many-clues', report, logic: advanced };
  if (report.givenCount < lo) return { ok: false, reason: 'too-few-clues', report, logic: advanced };
  return { ok: true, reason: null, report, logic: advanced };
}

/* ------------------------------ top level ------------------------------ */

function finish(tier, seed, solution, givens, result, meta) {
  const stats = regionStats(tier);
  return {
    tier,
    seed,
    givens,
    solution,
    givenCount: result.report.givenCount,
    unique: result.report.unique,
    dNecessary: result.report.dNecessary,
    solutionsWithD: result.report.solutionsWithD,
    solutionsWithoutD: result.report.solutionsWithoutD,
    logic: {
      solved: result.logic.solved,
      layer: result.logic.maxLayer,
      stepCount: result.logic.stepCount,
      regionStepCount: result.logic.regionStepCount,
      probeCount: result.logic.probeCount,
      advancedStepCount: result.logic.advancedStepCount,
      usedRuleA: result.logic.usedRuleA,
      usedRuleB: result.logic.usedRuleB,
      usedRuleC: result.logic.usedRuleC,
      usedRuleD: result.logic.usedRuleD,
      usedAdvanced: result.logic.usedAdvanced,
    },
    regionStats: stats,
    attempts: meta.attempts,
    rejections: meta.rejections,
    rejectionReasons: meta.rejectionReasons,
  };
}

/**
 * Generate one puzzle for a tier from a seed. `options.profile` overrides the tier profile (used by
 * the sample runs); `options.avoid` is a set of serialized signatures already published, so the same
 * puzzle is never issued twice.
 */
function generatePuzzle(tier, seed, options = {}) {
  const numericSeed = typeof seed === 'number' ? seed : hashSeed(String(seed));
  const rng = makeRng(numericSeed);
  const profile = options.profile || profileFor(tier);
  const avoid = options.avoid instanceof Set ? options.avoid : new Set(options.avoid || []);
  const rejectionReasons = {};
  let attempts = 0;
  let rejections = 0;
  const reject = (reason) => {
    rejections += 1;
    rejectionReasons[reason] = (rejectionReasons[reason] || 0) + 1;
  };

  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const solution = L.randomSolution(tier, rng);
    if (!solution) { reject('no-key'); continue; }

    const givens = digHoles(tier, solution, profile.clues[0], rng);
    attempts += 1;

    const outcome = gate(tier, givens, profile);
    if (!outcome.ok) { reject(outcome.reason); continue; }
    const sig = serializePuzzle({ tier, givens });
    if (avoid.has(sig)) { reject('duplicate'); continue; }
    return finish(tier, numericSeed, solution, givens, outcome, { attempts, rejections, rejectionReasons });
  }
  return null;
}

/** Serialize a puzzle to a stable string for dedup: tier + sorted clues. */
function serializePuzzle(puzzle) {
  const clues = G.cellIds(puzzle.tier)
    .filter((id) => puzzle.givens[id] != null)
    .map((id) => `${id}=${puzzle.givens[id]}`)
    .sort()
    .join(',');
  return `${puzzle.tier}|${clues}`;
}

/** Generate `count` distinct puzzles of a tier. */
function generateSet(tier, count, baseSeed = 1) {
  const out = [];
  const avoid = new Set();
  let seed = baseSeed;
  let guard = 0;
  while (out.length < count && guard < count * 120) {
    const puzzle = generatePuzzle(tier, seed, { avoid });
    seed += 1;
    guard += 1;
    if (!puzzle) continue;
    avoid.add(serializePuzzle(puzzle));
    out.push(puzzle);
  }
  return out;
}

module.exports = {
  MAX_ROUNDS,
  digHoles,
  gate,
  generatePuzzle,
  generateSet,
  serializePuzzle,
};
