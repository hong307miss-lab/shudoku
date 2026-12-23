'use strict';

/**
 * Shape Echo - the single reusable interface the production build hangs off.
 *
 * This module is a thin, stable facade over the pure solver modules. It does NOT re-implement any
 * maths - it just names the entry points the runtime needs and fixes their shape, so the game code
 * never has to reach into the internals:
 *
 *   generateSolution     draw a complete, rule-valid answer key (A/B/C/D) from a seed;
 *   generatePuzzle       draw a gated puzzle (clues + answer key): unique under A/B/C/D, Rule-D
 *                        necessary, logic-solvable, and at the right reasoning layer;
 *   countSolutions       how many complete boards satisfy a clue set, with or without Rule D
 *                        (bounded - `limit` stops the walk at the second solution);
 *   solveWithTrace       the human-style layered solve, with every reasoned step kept;
 *   validateMove         is one value legal in one cell right now (A/B/C/D)?
 *   validateCompletion   is a filled board a legal solution and does it match the answer key?
 *   getRegions           the six crystal regions of a tier and their geometry;
 *   getDifficultyMetrics the full difficulty vector used by the ladder.
 *
 * ---------------------------------------------------------------------------------------------
 * OFFLINE PREGENERATION (why the browser never runs the expensive parts)
 * ---------------------------------------------------------------------------------------------
 * `countSolutions` and `generatePuzzle` are exponential in the worst case, so they never run in the
 * browser. The production flow is:
 *
 *   1. OFFLINE (a build step / CI job, Node): call `pregenerate({ perTier, baseSeed })` once per
 *      release and write the returned pack to a static file / the frozen banks.
 *   2. AT RUNTIME (the game): import the frozen bank and play. Every runtime call is O(board) and
 *      cheap: `validateMove`/`validateCompletion` are local rule checks; `solveWithTrace`/
 *      `getDifficultyMetrics`/`getRegions` are for the hint/reporting UI and are still only ever
 *      run on ONE puzzle the player already has.
 * ---------------------------------------------------------------------------------------------
 */

const G = require('./geometry.js');
const L = require('./latin.js');
const S = require('./solver.js');
const LS = require('./logic-solver.js');
const Gen = require('./generator.js');
const M = require('./metrics.js');
const Diff = require('./difficulty.js');
const { makeRng, hashSeed } = require('./rng.js');

const TIERS = G.TIER_ORDER;

/* ------------------------------ helpers ------------------------------ */

const asSeed = (seed) => (typeof seed === 'number' ? seed : hashSeed(String(seed)));

function assertTier(tier) {
  if (!G.tierExists(tier)) throw new Error(`Shape Echo: unknown tier "${tier}"`);
}

/** Normalise a loose cell->value map onto a tier's full cell list (missing cells -> null). */
function normaliseBoard(tier, values = {}) {
  const board = {};
  for (const id of G.cellIds(tier)) board[id] = values[id] == null ? null : values[id];
  return board;
}

/* ------------------------------ 1. answer key ------------------------------ */

/**
 * A complete, rule-valid answer key for a tier: a random board drawn with A/B/C/D checked on the
 * fly. Deterministic for a seed. Returns null only if the (bounded) draw is exhausted, which does
 * not happen in practice.
 */
function generateSolution(tier, seed = 1) {
  assertTier(tier);
  const rng = makeRng(asSeed(seed));
  for (let i = 0; i < Gen.MAX_ROUNDS; i += 1) {
    const board = L.randomSolution(tier, rng);
    if (board) return board;
  }
  return null;
}

/* ------------------------------ 2. puzzle ------------------------------ */

/**
 * Generate one gated puzzle for a tier. See solver/generator.js for the pipeline. Returns null when
 * the (bounded, deterministic) search cannot satisfy the tier profile for this seed.
 */
function generatePuzzle(tier, seed = 1, options = {}) {
  assertTier(tier);
  return Gen.generatePuzzle(tier, seed, options);
}

/** Generate `count` distinct puzzles of a tier. */
function generateSet(tier, count, baseSeed = 1, options = {}) {
  assertTier(tier);
  return Gen.generateSet(tier, count, baseSeed, options);
}

/* ------------------------------ 2b. difficulty sub-levels ------------------------------ */

/**
 * Generate one puzzle for a DIFFICULTY id (`medium-2`, `hard-1`, or a bare tier name). Medium, Hard
 * and Hell each open into three sub-levels; Level 3 is the lean base, Level 2 / Level 1 reveal extra
 * known cells out of the SAME answer key (never a random deletion). See solver/difficulty.js.
 */
function generateDifficulty(id, seed = 1, options = {}) {
  return Gen.generateDifficulty(id, seed, options);
}

/* ------------------------------ 3. counting ------------------------------ */

/**
 * Count the complete boards satisfying `givens`, under A/B/C and (unless `options.useD === false`)
 * Rule D, up to `options.limit` (default 2). `limit: 2` is all a "unique or not" check needs, and it
 * is what keeps the offline generation fast.
 */
function countSolutions(tier, givens = {}, options = {}) {
  assertTier(tier);
  return S.countSolutions(tier, givens, options);
}

/* ------------------------------ 4. traced solve ------------------------------ */

/**
 * The human-style layered solve of a puzzle, with the full reasoned trace. `options.advanced: false`
 * runs only the BASIC layer (single / Rule A / Rule B / Rule C / Rule D); `options.useD: false`
 * drops Rule D entirely.
 */
function solveWithTrace(tier, givens = {}, options = {}) {
  assertTier(tier);
  return LS.solveWithTrace(tier, givens, options);
}

/* ------------------------------ 5. move validation ------------------------------ */

/**
 * Is `value` legal in `cell` against the current `board`? Checks the value domain, Rule A (same
 * slot), Rule B (same petal), Rule C (same diameter) and Rule D (every region the cell belongs to).
 * Returns `{ ok, reasons }`, where each reason names the rule and the clashing cell / region.
 */
function validateMove(tier, board, cell, value) {
  assertTier(tier);
  const reasons = [];
  const parsed = G.parseCell(cell);
  if (!parsed) reasons.push('unknown-cell');
  if (!L.VALUES.includes(value)) reasons.push('value-out-of-range');

  if (parsed) {
    const slot = G.slotGroups(tier)[parsed.slot] || [];
    for (const id of slot) if (id !== cell && board[id] === value) reasons.push(`rule-A:${id}`);
    const petal = G.petalCellIds(tier, parsed.petal);
    for (const id of petal) if (id !== cell && board[id] === value) reasons.push(`rule-B:${id}`);
    for (const id of S.peersOf(tier).diam[cell] || []) if (board[id] === value) reasons.push(`rule-C:${id}`);
    for (const id of S.peersOf(tier).region[cell] || []) if (board[id] === value) reasons.push(`rule-D:${id}`);
  }

  return { ok: reasons.length === 0, reasons, cell, value };
}

/* ------------------------------ 6. completion validation ------------------------------ */

/**
 * Is a filled board a legal solution (A/B/C/D), and - when an answer key is supplied - does it match
 * that unique solution? `wrong` lists the cells that disagree with the answer key. `ok` is true only
 * for a complete, rules-holding board that matches the key.
 */
function validateCompletion(tier, values = {}, solution = null) {
  assertTier(tier);
  const board = normaliseBoard(tier, values);
  const complete = L.complete(board, tier);
  const rulesOk = complete && L.rulesAB(board, tier);
  const ruleCOk = complete && L.ruleC(board, tier);
  const ruleDOk = complete && L.ruleD(board, tier);
  const wrong = [];
  if (complete && solution) {
    for (const id of G.cellIds(tier)) if (board[id] !== solution[id]) wrong.push(id);
  }
  const rulesSatisfied = rulesOk && ruleCOk && ruleDOk;
  const ok = complete && rulesSatisfied && (solution ? wrong.length === 0 : true);
  return {
    ok,
    complete,
    rulesOk,
    ruleCOk,
    ruleDOk,
    rulesSatisfied,
    wrong,
    filled: L.filledCount(board, tier),
    total: G.cellIds(tier).length,
  };
}

/* ------------------------------ 7. regions ------------------------------ */

/** The six crystal regions of a tier, with their cell ids and the geometry of the shape. */
function getRegions(tier) {
  assertTier(tier);
  return {
    tier,
    regions: G.regionSpecs(tier),
    ofCell: G.regionOfCell(tier),
    stats: M.regionStats(tier),
  };
}

/* ------------------------------ 8. difficulty metrics ------------------------------ */

/** The full difficulty vector of one puzzle (see solver/metrics.js). */
function getDifficultyMetrics(tier, puzzle, options = {}) {
  assertTier(tier);
  return M.puzzleMetrics(tier, puzzle, options);
}

/* ------------------------------ offline pregeneration ------------------------------ */

/**
 * Build a whole pack of puzzles offline: `perTier` distinct, gated puzzles for each tier, seeded so
 * the result is reproducible. The returned object is JSON-serialisable.
 *
 * This is the ONLY place the expensive search runs. Call it from a build step, write the result to a
 * static file, and ship that file - the browser never counts a Hell puzzle's solutions.
 */
function pregenerate({ perTier = 10, baseSeed = 1000, stride = 97, tiers = TIERS } = {}) {
  const out = { generatedAt: new Date().toISOString(), perTier, baseSeed, tiers: {} };
  for (let t = 0; t < tiers.length; t += 1) {
    const tier = tiers[t];
    out.tiers[tier] = Gen.generateSet(tier, perTier, baseSeed + t * stride);
  }
  return out;
}

module.exports = {
  TIERS,
  // the stable entry points
  generateSolution,
  generatePuzzle,
  countSolutions,
  solveWithTrace,
  validateMove,
  validateCompletion,
  getRegions,
  getDifficultyMetrics,
  // supporting helpers
  generateSet,
  normaliseBoard,
  pregenerate,
  // difficulty ladder
  generateDifficulty,
  difficultyInfo: Diff.difficultyInfo,
  difficultyLabel: Diff.difficultyLabel,
  parseDifficulty: Diff.parseDifficulty,
  DIFFICULTY_ORDER: Diff.DIFFICULTY_ORDER,
};
