'use strict';

/**
 * Shape Shift - Hell Expert : the twenty-eight-cell butterfly board, its locked rules, a solver and
 * a validator.
 *
 * This is the round-10-final research model - the new top level. It is NOT the twenty-four-cell
 * model with clues removed: the wing, the value domain, the fold constant, the ribs AND a new class
 * of rule (cross-wing veins) are all derived here, and every count below was measured on THIS
 * geometry.
 *
 * Locked design inputs (do not change):
 *   - canvas 9 columns x 7 rows, butterfly silhouette (an eye/lens wing, widest on the middle rows)
 *   - 28 fillable cells: 14 left-wing, 14 right-wing, indexed L1..L14 / R1..R14
 *   - 7 non-fillable body cells B1..B7 on the centre column
 *   - mirrored fold pairs L_i <-> R_i (column reflection c -> 10 - c)
 *   - value domain 1..14
 *   - Rule A: each wing uses 1..14 exactly once
 *   - Rule B: L_i + R_i = 15
 *   - Rule C: every wing band (an intra-wing rib) is strictly monotonic
 *   - Rule D: every cross-wing vein (a rib that crosses the body) is strictly monotonic
 *
 * Geometry: each wing is three bands - a five-cell upper band, a six-cell middle band and a
 * five-cell lower band - chained through the two shared cells L5 and L10 (R5 and R10):
 *   band U  L1  L2  L3  L4  L5            (upper, five cells)
 *   band M  L5  L6  L7  L8  L9  L10       (middle, starts where U ends)
 *   band L  L10 L11 L12 L13 L14           (lower, starts where M ends)
 * Every band is at least five cells, so every band is *effective*.
 *
 * The band layout IS symmetric under the wing half-turn (`swapUL`, index i -> 13 - i): band U maps
 * onto band L and band M onto itself reversed. The cross veins are NOT: the two veins share the
 * adjacent cells L7 L8, both must be monotone, and the half-turn reverses their shared index order,
 * so it would demand L7 < L8 and L8 < L7 at the same time - no board survives it. The rule-preserving
 * geometric group is therefore `mirror` alone (order 2), not the order-4 group the twenty-four-cell
 * model enjoys; `geometricSymmetries` verifies the surviving generator against the full solution set
 * and throws on a non-symmetry.
 *
 * What is new at this level: two *cross-wing veins* that cross the body and share their inner
 * cells. They are not intra-wing ribs, and no board of Easy / Medium / Hard can require a
 * cross-wing deduction - those models have no cross veins at all.
 *   vein XU  L6 L7 L8 <-> R6 R7 R8   (ordered path L6 L7 L8 R8 R7 R6)
 *   vein XL  L7 L8 L9 <-> R7 R8 R9   (ordered path L7 L8 L9 R9 R8 R7)
 * They share the cells L7 L8 (and R7 R8), so the two veins chain through those shared cells.
 *
 * `solutionLefts()` enumerates 5670 monotone left wings that also satisfy both cross veins; via
 * Rule B each is exactly one full solution, so that is the size of the rule-valid solution space
 * (the band-only space is 149864 - the gap is the work the cross veins do).
 *
 * This module is deliberately independent of the production Kali's Sudoku runtime. It shares no
 * mutable state with the Easy / Medium / Hard / (old) Hell models; `solver/model.js` selects among
 * them.
 */

const CANVAS = { rows: 7, cols: 9 };
const FOLD_SUM = 15;
const WING_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

/** The left wing: seven rows, two cells per row, in an eye/lens that is widest on the middle rows. */
const LEFT_GEOM = [
  ['L1', 1, 3], ['L2', 1, 4],
  ['L3', 2, 2], ['L4', 2, 3],
  ['L5', 3, 1], ['L6', 3, 2],
  ['L7', 4, 1], ['L8', 4, 2],
  ['L9', 5, 1], ['L10', 5, 2],
  ['L11', 6, 2], ['L12', 6, 3],
  ['L13', 7, 3], ['L14', 7, 4],
];

/** Every cell of the logical canvas. `role` is "cell" for the 28 fillable wing cells. */
const CELLS = LEFT_GEOM.map(([id, row, col]) => ({ id, wing: 'left', role: 'cell', row, col }))
  .concat(LEFT_GEOM.map(([id, row, col]) => ({ id: 'R' + id.slice(1), wing: 'right', role: 'cell', row, col: 10 - col })))
  .concat([1, 2, 3, 4, 5, 6, 7].map((row) => ({ id: 'B' + row, wing: 'body', role: 'decoration', row, col: 5 })));

const LEFT_IDS = CELLS.filter((c) => c.wing === 'left').map((c) => c.id);
const RIGHT_IDS = CELLS.filter((c) => c.wing === 'right').map((c) => c.id);
const BODY_IDS = CELLS.filter((c) => c.wing === 'body').map((c) => c.id);
const CELL_IDS = CELLS.filter((c) => c.role === 'cell').map((c) => c.id);

/** L_i <-> R_i, both by index and by reflection across the centre column (c -> 10 - c). */
const MIRROR_PAIRS = LEFT_IDS.map((left) => [left, 'R' + left.slice(1)]);

/**
 * Wing bands (intra-wing veins, Rule C). Three bands per wing, chained through the shared cells
 * L5 / L10 (R5 / R10):
 *   band U  L1 L2 L3 L4 L5
 *   band M  L5 L6 L7 L8 L9 L10
 *   band L  L10 L11 L12 L13 L14
 */
const LEFT_RIBS = [
  ['L1', 'L2', 'L3', 'L4', 'L5'],
  ['L5', 'L6', 'L7', 'L8', 'L9', 'L10'],
  ['L10', 'L11', 'L12', 'L13', 'L14'],
];
const VEINS = LEFT_RIBS.map((cells, i) => ({ id: 'V-L' + 'UML'[i], wing: 'left', cells }))
  .concat(LEFT_RIBS.map((cells, i) => ({ id: 'V-R' + 'UML'[i], wing: 'right', cells: cells.map((c) => 'R' + c.slice(1)) })));

/**
 * Cross-wing veins (Rule D): each crosses the body and is written as an ordered cell path that runs
 * out along the left wing and back along the right. The two veins share their inner cells L7 L8.
 */
const CROSS_VEINS = [
  { id: 'X-U', left: ['L6', 'L7', 'L8'], right: ['R6', 'R7', 'R8'] },
  { id: 'X-L', left: ['L7', 'L8', 'L9'], right: ['R7', 'R8', 'R9'] },
].map((vein) => ({ ...vein, cells: vein.left.concat(vein.right.slice().reverse()) }));

/** The left ribs as index windows into a left-wing tuple; the solution search relies on this. */
const RIB_WINDOWS = VEINS.filter((v) => v.wing === 'left').map((v) => v.cells.map((id) => LEFT_IDS.indexOf(id)));
for (const window of RIB_WINDOWS) {
  for (let k = 1; k < window.length; k += 1) {
    if (window[k] !== window[k - 1] + 1) throw new Error('Shape Shift Hell Expert: a rib is not a contiguous index window');
  }
}

/**
 * The cross veins as index windows. `readyAt` is the first left index at which every cell of the
 * vein has been placed, so the monotonicity of the whole path can be tested during the search.
 * The right cells are mirrored, so the path values are `perm[left]` then `FOLD_SUM - perm[right]`.
 */
const CROSS_WINDOWS = CROSS_VEINS.map((vein) => {
  const left = vein.left.map((id) => LEFT_IDS.indexOf(id));
  const right = vein.right.map((id) => RIGHT_IDS.indexOf(id));
  return { id: vein.id, left, right, readyAt: Math.max(...left, ...right) + 1 };
});

const mirrorOf = (id) => (id[0] === 'L' ? 'R' + id.slice(1) : 'L' + id.slice(1));
const wingOf = (id) => (id[0] === 'L' ? 'left' : id[0] === 'R' ? 'right' : 'body');

function emptyBoard() {
  const board = {};
  for (const id of CELL_IDS) board[id] = null;
  return board;
}

/** Rule B makes the whole right wing a function of the left wing: R_i = 15 - L_i. */
function boardFromLeftWing(left) {
  const board = emptyBoard();
  for (let i = 0; i < LEFT_IDS.length; i += 1) {
    board[LEFT_IDS[i]] = left[i];
    board[RIGHT_IDS[i]] = FOLD_SUM - left[i];
  }
  return board;
}

/** A complete board assembled from an explicit left wing and an explicit right wing (Rule A only). */
function boardFromLeftRight(left, right) {
  const board = emptyBoard();
  for (let i = 0; i < LEFT_IDS.length; i += 1) {
    board[LEFT_IDS[i]] = left[i];
    board[RIGHT_IDS[i]] = right[i];
  }
  return board;
}

/* ------------------------------ rules ------------------------------ */

function wingComplete(board, ids) {
  const seen = ids.map((id) => board[id]).filter((v) => v !== null && v !== undefined);
  if (seen.length !== WING_VALUES.length) return false;
  const sorted = seen.slice().sort((a, b) => a - b);
  return sorted.every((v, i) => v === WING_VALUES[i]);
}

const ruleA = (board) => wingComplete(board, LEFT_IDS) && wingComplete(board, RIGHT_IDS);

function ruleB(board) {
  return MIRROR_PAIRS.every(([l, r]) => board[l] === null || board[r] === null || board[l] + board[r] === FOLD_SUM);
}

function strictlyMonotonic(values) {
  if (values.length < 2) return true;
  if (values.some((v) => v === null || v === undefined)) return false;
  let up = true;
  let down = true;
  for (let i = 1; i < values.length; i += 1) {
    if (values[i] <= values[i - 1]) up = false;
    if (values[i] >= values[i - 1]) down = false;
  }
  return up || down;
}

const ruleC = (board, vein) => strictlyMonotonic(vein.cells.map((id) => board[id]));
const ruleCAll = (board) => VEINS.every((vein) => ruleC(board, vein));
const ruleD = (board, vein) => strictlyMonotonic(vein.cells.map((id) => board[id]));
const ruleDAll = (board) => CROSS_VEINS.every((vein) => ruleD(board, vein));

function complete(board) {
  return CELL_IDS.every((id) => board[id] !== null && board[id] !== undefined);
}

/** A complete board is a valid solution of Shape Shift - Hell Expert when A, B, C and D all hold. */
function isValidSolution(board) {
  return complete(board) && ruleA(board) && ruleB(board) && ruleCAll(board) && ruleDAll(board);
}

/* ------------------------------ search ------------------------------ */

let cachedSolutionLefts = null;
let cachedBandLefts = null;

/**
 * Every left-wing permutation whose bands are monotonic (149864 of them), the Rule A + C space,
 * ignoring the cross veins. Enumerated by a depth-first walk: band monotonicity is exactly "every
 * neighbouring step inside a band has the same sign", so once three cells of a band are placed the
 * band's direction is fixed and any value that breaks it is pruned.
 */
function bandLefts() {
  if (cachedBandLefts) return cachedBandLefts;

  const signed = [];
  for (const window of RIB_WINDOWS) {
    for (let k = 2; k < window.length; k += 1) {
      if (!signed.includes(window[k])) signed.push(window[k]);
    }
  }
  const signedSet = new Set(signed);

  const out = [];
  const used = new Array(WING_VALUES.length + 1).fill(false);
  const pick = new Array(WING_VALUES.length);
  const walk = (i) => {
    if (i === WING_VALUES.length) { out.push(pick.slice()); return; }
    for (const v of WING_VALUES) {
      if (used[v]) continue;
      if (signedSet.has(i)) {
        if (Math.sign(v - pick[i - 1]) !== Math.sign(pick[i - 1] - pick[i - 2])) continue;
      }
      pick[i] = v;
      used[v] = true;
      walk(i + 1);
      used[v] = false;
    }
  };
  walk(0);

  cachedBandLefts = out;
  return out;
}

/** Monotonicity of one cross vein, read off a left-wing tuple (its right wing is the fold of it). */
function crossVeinOk(vein, perm) {
  const seq = vein.left.map((i) => perm[i]);
  for (let k = vein.right.length - 1; k >= 0; k -= 1) seq.push(FOLD_SUM - perm[vein.right[k]]);
  let up = true;
  let down = true;
  for (let k = 1; k < seq.length; k += 1) {
    if (seq[k] <= seq[k - 1]) up = false;
    if (seq[k] >= seq[k - 1]) down = false;
  }
  return up || down;
}

/**
 * Every left-wing permutation that is band-monotonic AND satisfies both cross veins (5670 of them).
 * Each extends, through Rule B, to exactly one complete board, so this list IS the full solution
 * space of the rule system.
 */
function solutionLefts() {
  if (cachedSolutionLefts) return cachedSolutionLefts;
  const out = [];
  for (const perm of bandLefts()) {
    let ok = true;
    for (const vein of CROSS_WINDOWS) { if (!crossVeinOk(vein, perm)) { ok = false; break; } }
    if (ok) out.push(perm);
  }
  cachedSolutionLefts = out;
  return out;
}

const allSolutions = () => solutionLefts().map(boardFromLeftWing);

const cluePairs = (givens) => Object.entries(givens).filter(([, v]) => v !== null && v !== undefined);

/**
 * The three clue views the counters work on, each already reduced to `[index, value]` pairs on a
 * LEFT wing (Rule B makes the right wing a function of the left one):
 *   - foldView  both wings folded onto the left index (an R clue becomes FOLD_SUM - v),
 *   - leftView  the left clues only, by identity,
 *   - rightView the right clues only, by identity.
 * They are flat arrays so a match is a plain loop, not an allocation per candidate - the counts
 * below run over 149864 band tuples, so the per-tuple cost is what decides the draw time.
 */
function foldConstraints(givens) {
  return cluePairs(givens).map(([id, v]) => {
    const index = Number(id.slice(1)) - 1;
    return [index, id[0] === 'L' ? v : FOLD_SUM - v];
  });
}
function leftConstraints(givens) {
  return cluePairs(givens).filter(([id]) => id[0] === 'L').map(([id, v]) => [Number(id.slice(1)) - 1, v]);
}
function rightConstraints(givens) {
  return cluePairs(givens).filter(([id]) => id[0] === 'R').map(([id, v]) => [Number(id.slice(1)) - 1, v]);
}

/** True when every `[index, value]` constraint holds on the tuple. */
function tupleMatches(perm, constraints) {
  for (let c = 0; c < constraints.length; c += 1) {
    if (perm[constraints[c][0]] !== constraints[c][1]) return false;
  }
  return true;
}

/** Band-monotone left wings agreeing with `constraints`, in one walk of the 149864-tuple list. */
function filterBand(constraints) {
  const out = [];
  for (const perm of bandLefts()) {
    if (tupleMatches(perm, constraints)) out.push(perm);
  }
  return out;
}

/**
 * Number of rule-valid solutions that also agree with every given clue.
 *
 * `limit` is a search cut-off, not a change of meaning: the count is exact while it is below the
 * limit and is reported as `limit` once it is reached. The gate only ever asks "is it exactly one?"
 * and "is it at least two?", so it passes `limit: 2` and stops the 5670-entry walk the moment a
 * second solution appears instead of counting them all.
 */
function countSolutions(givens, limit = Infinity) {
  const constraints = cluePairs(givens).map(([id, v]) => {
    const index = Number(id.slice(1)) - 1;
    return id[0] === 'L' ? [index, v] : [index, FOLD_SUM - v];
  });
  let count = 0;
  for (const left of solutionLefts()) {
    let ok = true;
    for (let c = 0; c < constraints.length; c += 1) {
      if (left[constraints[c][0]] !== constraints[c][1]) { ok = false; break; }
    }
    if (ok) { count += 1; if (count >= limit) return count; }
  }
  return count;
}

/* ------------------- rule-subset spaces (dual necessity) ------------------- */

const VEIN_CELL_COUNT = new Map(VEINS.map((vein) => [vein.id, vein.cells.length]));
const effectiveVeins = () => VEINS.filter((vein) => vein.cells.length >= 3);
const decorativeVeins = () => VEINS.filter((vein) => vein.cells.length < 3);
const effectiveCrossVeins = () => CROSS_VEINS.filter((vein) => vein.cells.length >= 3);
const decorativeCrossVeins = () => CROSS_VEINS.filter((vein) => vein.cells.length < 3);

/**
 * All 14! left-wing permutations (Rule A only), as a lazy generator. 14! is 87178291200 fourteen-
 * element arrays, so this yields them one at a time; nothing in the pipeline needs them all.
 */
function* allLeftPermutations() {
  const used = new Array(WING_VALUES.length + 1).fill(false);
  const pick = new Array(WING_VALUES.length);
  function* walk(i) {
    if (i === WING_VALUES.length) { yield pick.slice(); return; }
    for (const v of WING_VALUES) {
      if (used[v]) continue;
      pick[i] = v;
      used[v] = true;
      yield* walk(i + 1);
      used[v] = false;
    }
  }
  yield* walk(0);
}

function factorial(n) {
  let out = 1;
  for (let i = 2; i <= n; i += 1) out *= i;
  return out;
}

/**
 * A+B only (fold kept, every rib dropped). Rule B makes the right wing a function of the left wing,
 * so every clue pins at most one position of the left permutation: the count is `free!`, or 0 when
 * two clues disagree. Closed form on purpose - on the empty clue set it returns 14! .
 */
function countSolutionsNoVeins(givens) {
  const fixed = new Array(WING_VALUES.length).fill(null);
  for (const [id, v] of cluePairs(givens)) {
    if (id[0] !== 'L' && id[0] !== 'R') continue;
    const index = Number(id.slice(1)) - 1;
    const want = id[0] === 'L' ? v : FOLD_SUM - v;
    if (!WING_VALUES.includes(want)) return 0;
    if (fixed[index] === null) fixed[index] = want;
    else if (fixed[index] !== want) return 0;
  }
  const used = new Set();
  let free = 0;
  for (const value of fixed) {
    if (value === null) free += 1;
    else if (used.has(value)) return 0;
    else used.add(value);
  }
  return factorial(free);
}

/**
 * A+B+C only (bands kept, the cross-vein rule dropped). Rule B again reduces every clue to one
 * constraint on the left tuple, so the count is the number of band-only left wings that agree.
 * On the empty clue set it returns 149864.
 */
function countSolutionsNoCross(givens, limit = Infinity) {
  const constraints = cluePairs(givens).map(([id, v]) => {
    const index = Number(id.slice(1)) - 1;
    return id[0] === 'L' ? [index, v] : [index, FOLD_SUM - v];
  });
  let count = 0;
  for (const left of bandLefts()) {
    let ok = true;
    for (let c = 0; c < constraints.length; c += 1) {
      if (left[constraints[c][0]] !== constraints[c][1]) { ok = false; break; }
    }
    if (ok) { count += 1; if (count >= limit) return count; }
  }
  return count;
}

/**
 * A+C+D only (the cross veins and the bands kept, the fold rule dropped). Without Rule B the two
 * wings are independent, so the count is the number of (left, right) pairs whose bands are monotone
 * and whose cross veins are monotone. Because we only ever ask "is there a second solution?", the
 * search stops as soon as `limit` (default 2) are found.
 */
function countSolutionsNoFolds(givens, limit = 2) {
  const leftConstraints = [];
  const rightConstraints = [];
  for (const [id, v] of cluePairs(givens)) {
    const index = Number(id.slice(1)) - 1;
    (id[0] === 'L' ? leftConstraints : rightConstraints).push([index, v]);
  }
  const match = (perm, constraints) => constraints.every(([i, v]) => perm[i] === v);
  const leftOpts = bandLefts().filter((perm) => match(perm, leftConstraints));
  const rightOpts = bandLefts().filter((perm) => match(perm, rightConstraints));
  let count = 0;
  for (const left of leftOpts) {
    for (const right of rightOpts) {
      let ok = true;
      for (const vein of CROSS_WINDOWS) {
        const seq = vein.left.map((i) => left[i]);
        for (let k = vein.right.length - 1; k >= 0; k -= 1) seq.push(right[vein.right[k]]);
        let up = true; let down = true;
        for (let k = 1; k < seq.length; k += 1) {
          if (seq[k] <= seq[k - 1]) up = false;
          if (seq[k] >= seq[k - 1]) down = false;
        }
        if (!up && !down) { ok = false; break; }
      }
      if (ok) { count += 1; if (count >= limit) return count; }
    }
  }
  return count;
}

/**
 * The dual-necessity gate. A puzzle is publishable only when the full rule set pins one solution
 * AND dropping the fold rule (B), the cross-vein rule (D) or the whole vein system (C+D) each free
 * at least a second solution. `crossNecessary` is the expert discriminator: a board can only be
 * unique here because of a cross-wing deduction when dropping the cross veins frees a solution.
 *
 * `options.limit` caps the two whole-list walks (the solution list and the band-only list) at that
 * many hits, so the generator can ask the same "exactly one / at least two" questions without
 * walking thousands of tuples per candidate. Left at its default the counts are exact.
 *
 * The `full` count is the cheapest walk of all (the solution list is 5670 long) and it is also the
 * strongest gate: when it is not exactly one, `pass` is false whatever the other counts would say.
 * So the three rule-subset walks - the no-fold one (the two wings coupled by the cross veins) and
 * the no-cross one in particular, both far dearer than the solution walk - are only entered once
 * `full === 1`. Skipping work whose result cannot change the verdict is not the same as relaxing
 * the gate: the pass/fail answer is identical.
 */
function dualNecessity(givens, options = {}) {
  const limit = options.limit != null ? options.limit : Infinity;
  const full = countSolutions(givens, limit);
  if (full !== 1) {
    return {
      full,
      noFolds: null,
      noVeins: null,
      noCross: null,
      unique: false,
      foldsNecessary: false,
      veinsNecessary: false,
      crossNecessary: false,
      pass: false,
    };
  }
  // The no-fold space is (left wings) x (right wings); it already stops at its own limit of 2, so
  // it is never asked to count further.
  const noFolds = countSolutionsNoFolds(givens);
  const noVeins = countSolutionsNoVeins(givens);
  const noCross = countSolutionsNoCross(givens, limit);
  return {
    full,
    noFolds,
    noVeins,
    noCross,
    unique: true,
    foldsNecessary: noFolds >= 2,
    veinsNecessary: noVeins >= 2,
    crossNecessary: noCross >= 2,
    pass: noFolds >= 2 && noVeins >= 2 && noCross >= 2,
  };
}

/** All complete boards agreeing with the clues. */
const solve = (givens) => allSolutions().filter((b) => Object.entries(givens).every(([id, v]) => v == null || b[id] === v));

/**
 * Is the clue set self-consistent under the rules? A clue set is illegal when it contradicts the
 * rules on its own: a repeated value inside one wing, or a mirror pair whose known values miss 15.
 */
function isLegalClues(givens) {
  const entries = Object.entries(givens).filter(([, v]) => v !== null && v !== undefined);
  if (entries.some(([id, v]) => !CELL_IDS.includes(id) || !WING_VALUES.includes(v))) return false;
  for (const wing of [LEFT_IDS, RIGHT_IDS]) {
    const values = entries.filter(([id]) => wing.includes(id)).map(([, v]) => v);
    if (new Set(values).size !== values.length) return false;
  }
  for (const [l, r] of MIRROR_PAIRS) {
    if (givens[l] != null && givens[r] != null && givens[l] + givens[r] !== FOLD_SUM) return false;
  }
  return true;
}

/** Full puzzle report used by the generator and the sample runs. */
function validatePuzzle(givens) {
  const legal = isLegalClues(givens);
  const solutions = legal ? countSolutions(givens) : 0;
  return {
    legal,
    solutions,
    unique: legal && solutions === 1,
    givenCount: Object.values(givens).filter((v) => v !== null && v !== undefined).length,
  };
}

/* --------------- rule-preserving symmetries & canonical puzzle form --------------- */

/**
 * The rule-preserving geometric symmetries are found by closing up a group from candidate moves and
 * then verifying *every* element against the full solution set - a non-symmetry throws.
 *
 *   - `mirror`   the left<->right reflection. It carries band LU onto band RU, sends each cross
 *                vein's ordered path to its reverse, and carries each fold pair onto a fold pair,
 *                so A, B, C and D all survive.
 *
 * The wing half-turn `swapUL` (L_i <-> L_{15-i}) is a symmetry of the bands alone, but NOT of the
 * whole rule set: the two cross veins share the adjacent cells L7 L8, both must be monotone, and the
 * half-turn reverses their shared index order, so it would demand L7 < L8 and L8 < L7 at once. The
 * twenty-four-cell model, which has no cross veins, does keep the half-turn; this one cannot.
 *
 * On top of the geometric group sit the value relabellings that keep the rule set: identity and the
 * complement v -> 15 - v (the fold sum is 15, and complement reverses every run, hence keeps
 * monotonicity). The combined rule-preserving group therefore has order 2 x 2 = 4.
 */

function partialMap(moves) {
  const map = {};
  for (const id of CELL_IDS) map[id] = moves[id] !== undefined ? moves[id] : id;
  return map;
}

const GEOMETRIC_GENERATORS = [
  { id: 'mirror', map: partialMap(Object.fromEntries(CELL_IDS.map((id) => [id, (id[0] === 'L' ? 'R' : 'L') + id.slice(1)]))) },
];

const identityMap = () => Object.fromEntries(CELL_IDS.map((id) => [id, id]));
const composeMap = (after, before) => Object.fromEntries(CELL_IDS.map((id) => [id, after[before[id]]]));
const mapKey = (map) => CELL_IDS.map((id) => map[id]).join('');

let cachedGeometric = null;

/** The geometric symmetry group, closed up from the generators and verified against the solution set. */
function geometricSymmetries() {
  if (cachedGeometric) return cachedGeometric;
  const solutionKeys = new Set(solutionLefts().map((left) => serializeGivens(boardFromLeftWing(left))));

  const identity = identityMap();
  const identityKey = mapKey(identity);
  const labelOf = (words) => (words.length === 0 ? 'identity' : [...new Set(words)].sort().join('+'));
  const byKey = new Map([[identityKey, { label: 'identity', words: [], map: identity }]]);
  const queue = [identityKey];
  while (queue.length > 0) {
    const currentKey = queue.shift();
    const current = byKey.get(currentKey);
    for (const generator of GEOMETRIC_GENERATORS) {
      const composed = composeMap(current.map, generator.map);
      const key = mapKey(composed);
      if (!byKey.has(key)) {
        const words = current.words.length === 0 ? [generator.id] : current.words.concat(generator.id);
        byKey.set(key, { label: labelOf(words), words, map: composed });
        queue.push(key);
      }
    }
  }

  const found = [];
  for (const entry of byKey.values()) {
    const perm = entry.map;
    const preserves = [...solutionKeys].every((solutionKey) => {
      const board = {};
      for (const pair of solutionKey.split(',')) { const [id, v] = pair.split('='); board[id] = Number(v); }
      const moved = {};
      for (const id of CELL_IDS) moved[perm[id]] = board[id];
      return solutionKeys.has(serializeGivens(moved));
    });
    if (!preserves) throw new Error(`Shape Shift Hell Expert: generator set produced a non-symmetry (${entry.label})`);
    found.push({ id: entry.label, imageOf: perm });
  }
  cachedGeometric = found;
  return found;
}

const VALUE_RELABELINGS = [
  { id: 'identity', value: (v) => v },
  { id: 'complement', value: (v) => FOLD_SUM - v },
];

let cachedTransforms = null;

/** All 8 rule-preserving transforms as { id, cell(id)->id, value(v)->v }, lazily built. */
function symmetryTransforms() {
  if (cachedTransforms) return cachedTransforms;
  const list = [];
  for (const g of geometricSymmetries()) {
    for (const rel of VALUE_RELABELINGS) {
      list.push({
        id: g.id === 'identity' ? rel.id : `${g.id}+${rel.id}`,
        cell: (id) => g.imageOf[id],
        value: rel.value,
      });
    }
  }
  cachedTransforms = list;
  return list;
}

const filledEntries = (givens) => Object.entries(givens).filter(([, v]) => v !== null && v !== undefined);

/** Stable text form of a clue set (or board): `ID=v` pairs, sorted. */
function serializeGivens(givens) {
  return filledEntries(givens).map(([id, v]) => `${id}=${v}`).sort().join(',');
}

/** Apply one symmetry transform to a clue set. */
function applySymmetry(givens, transform) {
  const out = {};
  for (const [id, v] of filledEntries(givens)) out[transform.cell(id)] = transform.value(v);
  return out;
}

/** The rule-equivalent forms of a clue set (one per transform in the symmetry group). */
function symmetryForms(givens) {
  return symmetryTransforms().map((transform) => ({ transform: transform.id, givens: applySymmetry(givens, transform) }));
}

/** The lexicographically smallest form of a clue set across the symmetry group. */
function canonicalSignature(givens) {
  let best = null;
  for (const { givens: form } of symmetryForms(givens)) {
    const serialized = serializeGivens(form);
    if (best === null || serialized < best) best = serialized;
  }
  return best;
}

/** How clue set `a` relates to clue set `b`: null when unrelated, otherwise the transform id. */
function equivalenceKind(a, b) {
  const target = serializeGivens(b);
  if (serializeGivens(a) === target) return 'identity';
  for (const transform of symmetryTransforms()) {
    if (transform.id === 'identity') continue;
    if (serializeGivens(applySymmetry(a, transform)) === target) return transform.id;
  }
  return null;
}

/** The full rule-preserving symmetry group as transform pairs (geometric x value relabelling). */
function puzzleSymmetryGroup() {
  return geometricSymmetries().map((g) => ({ geometric: g.id, value: 'identity' }))
    .concat(geometricSymmetries().map((g) => ({ geometric: g.id, value: 'complement' })));
}

module.exports = {
  MODEL_ID: 'shape-shift-hell-expert',
  DIFFICULTY: 'hell-expert',
  CANVAS, FOLD_SUM, WING_VALUES,
  CELLS, CELL_IDS, LEFT_IDS, RIGHT_IDS, BODY_IDS, MIRROR_PAIRS, VEINS, CROSS_VEINS,
  VEIN_CELL_COUNT, effectiveVeins, decorativeVeins, effectiveCrossVeins, decorativeCrossVeins,
  mirrorOf, wingOf,
  emptyBoard, boardFromLeftWing, boardFromLeftRight,
  ruleA, ruleB, ruleC, ruleCAll, ruleD, ruleDAll, strictlyMonotonic, isValidSolution,
  solutionLefts, bandLefts, allSolutions, allLeftPermutations,
  countSolutions, countSolutionsNoVeins, countSolutionsNoFolds, countSolutionsNoCross, dualNecessity,
  solve, isLegalClues, validatePuzzle,
  VALUE_RELABELINGS, symmetryTransforms, serializeGivens, applySymmetry, symmetryForms,
  canonicalSignature, equivalenceKind, geometricSymmetries, puzzleSymmetryGroup,
};
