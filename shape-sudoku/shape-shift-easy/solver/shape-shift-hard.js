'use strict';

/**
 * Shape Shift - Hard : the twenty-cell butterfly board, its locked rules, a solver and a validator.
 *
 * This is the round-9 research model. It is NOT the Medium (8-cell wing) rule set applied to a
 * bigger grid: the wing, the value domain, the fold constant and the ribs are all re-derived here,
 * and the solution spaces below are the ones this module actually enumerates (see `solutionLefts`,
 * the closed-form `countSolutionsNoVeins`, and the factorised `countSolutionsNoFolds`). Every number
 * quoted in the comments was measured on this geometry, not carried over from Medium.
 *
 * Locked design inputs (do not change):
 *   - canvas 9 columns x 5 rows, butterfly silhouette (an eye/lens wing, widest on the middle row)
 *   - 20 fillable cells: 10 left-wing, 10 right-wing, indexed L1..L10 / R1..R10
 *   - 5 non-fillable body cells B1..B5 on the centre column
 *   - mirrored fold pairs L_i <-> R_i (column reflection c -> 10 - c)
 *   - value domain 1..10
 *   - Rule A: each wing uses 1..10 exactly once
 *   - Rule B: L_i + R_i = 11
 *   - Rule C: every wing rib is strictly monotonic
 *
 * Geometry: each wing is three four-cell bands. Band A (V-LA / V-RA) is the upper band, band B
 * (V-LB / V-RB) the middle, band C (V-LC / V-RC) the lower. The bands *chain* through two shared
 * cells - L4 is both the last cell of band A and the first of band B; L7 the last of band B and the
 * first of band C (and the same on the right). Every band is four cells, so every band is
 * *effective*: there are no tautological two-cell ribs here (compare the Easy wing, whose two-cell
 * ribs V-LB / V-RB are decoration only).
 *
 * The chaining is what makes Hard more than a bigger Medium. A band's monotonicity ties the cell it
 * shares with its neighbour to the rest of that neighbour's band, so a value pinned in one band is
 * propagated *across* the wing, and the fold rule L_i + R_i = 11 then carries it across the body.
 * The measured effect (reports/round9-*): versus Medium the recorded deductions rise ~50%, the
 * fold and rib families are both used more, and dropping the fold rule alone leaves about three
 * more cells unsolved. See reports/round9-delivery.md for the full comparison.
 *
 * This module is deliberately independent of the production Kali's Sudoku runtime. It shares no
 * mutable state with `solver/shape-shift.js` (the frozen Easy model) or
 * `solver/shape-shift-medium.js`; the three are selected by `solver/model.js`.
 */

const CANVAS = { rows: 5, cols: 9 };
const FOLD_SUM = 11;
const WING_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** The left wing: five rows, two cells per row, in an eye/lens that is widest on the middle row. */
const LEFT_GEOM = [
  ['L1', 1, 3], ['L2', 1, 4],
  ['L3', 2, 2], ['L4', 2, 3],
  ['L5', 3, 1], ['L6', 3, 2],
  ['L7', 4, 2], ['L8', 4, 3],
  ['L9', 5, 3], ['L10', 5, 4],
];

/** Every cell of the logical canvas. `role` is "cell" for the 20 fillable wing cells. */
const CELLS = LEFT_GEOM.map(([id, row, col]) => ({ id, wing: 'left', role: 'cell', row, col }))
  .concat(LEFT_GEOM.map(([id, row, col]) => ({ id: 'R' + id.slice(1), wing: 'right', role: 'cell', row, col: 10 - col })))
  .concat([1, 2, 3, 4, 5].map((row) => ({ id: 'B' + row, wing: 'body', role: 'decoration', row, col: 5 })));

const LEFT_IDS = CELLS.filter((c) => c.wing === 'left').map((c) => c.id);
const RIGHT_IDS = CELLS.filter((c) => c.wing === 'right').map((c) => c.id);
const BODY_IDS = CELLS.filter((c) => c.wing === 'body').map((c) => c.id);
const CELL_IDS = CELLS.filter((c) => c.role === 'cell').map((c) => c.id);

/** L_i <-> R_i, both by index and by reflection across the centre column (c -> 10 - c). */
const MIRROR_PAIRS = LEFT_IDS.map((left) => [left, 'R' + left.slice(1)]);

/**
 * Wing bands. Three four-cell bands per wing, chained through the shared cells L4 / L7 (R4 / R7):
 *   band A  L1 L2 L3 L4   (upper)
 *   band B  L4 L5 L6 L7   (middle, starts where A ends)
 *   band C  L7 L8 L9 L10  (lower, starts where B ends)
 */
const LEFT_RIBS = [
  ['L1', 'L2', 'L3', 'L4'],
  ['L4', 'L5', 'L6', 'L7'],
  ['L7', 'L8', 'L9', 'L10'],
];
const VEINS = LEFT_RIBS.map((cells, i) => ({ id: 'V-L' + 'ABC'[i], wing: 'left', cells }))
  .concat(LEFT_RIBS.map((cells, i) => ({ id: 'V-R' + 'ABC'[i], wing: 'right', cells: cells.map((c) => 'R' + c.slice(1)) })));

/** The left ribs as index windows into a left-wing tuple; the solution search relies on this. */
const RIB_WINDOWS = VEINS.filter((v) => v.wing === 'left').map((v) => v.cells.map((id) => LEFT_IDS.indexOf(id)));
for (const window of RIB_WINDOWS) {
  for (let k = 1; k < window.length; k += 1) {
    if (window[k] !== window[k - 1] + 1) throw new Error('Shape Shift Hard: a rib is not a contiguous index window');
  }
}

const mirrorOf = (id) => (id[0] === 'L' ? 'R' + id.slice(1) : 'L' + id.slice(1));
const wingOf = (id) => (id[0] === 'L' ? 'left' : id[0] === 'R' ? 'right' : 'body');

function emptyBoard() {
  const board = {};
  for (const id of CELL_IDS) board[id] = null;
  return board;
}

/** Rule B makes the whole right wing a function of the left wing: R_i = 11 - L_i. */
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

function complete(board) {
  return CELL_IDS.every((id) => board[id] !== null && board[id] !== undefined);
}

/** A complete board is a valid solution of Shape Shift - Hard when A, B and C all hold. */
function isValidSolution(board) {
  return complete(board) && ruleA(board) && ruleB(board) && ruleCAll(board);
}

/* ------------------------------ search ------------------------------ */

/**
 * Every left-wing permutation whose ribs are monotonic. Each one extends, through Rule B, to
 * exactly one complete board, so this list IS the full solution space of the rule system.
 *
 * Enumerated by a depth-first walk over the ten positions instead of a blind scan of all 10! =
 * 3628800 permutations: because each rib is a *contiguous run of indices*, monotonicity of a rib is
 * exactly "every neighbouring step inside the rib has the same sign". So once three cells of a rib
 * are placed, the direction of that rib is fixed and any value that breaks it is pruned. That walk
 * visits only the monotone prefixes and finds the same 2940 solutions `leftOk` (the rule-function
 * definition) does - the equality is asserted in solver/shape-shift-hard.test.js against the full
 * 10! scan. The result is cached; the first call is milliseconds, not seconds.
 */
let cachedSolutionLefts = null;

function solutionLefts() {
  if (cachedSolutionLefts) return cachedSolutionLefts;

  // A position that completes a consecutive triple inside some rib must continue that rib's
  // direction. Every position other than this set is free (it is a rib's first or second cell).
  const signed = new Set();
  for (const window of RIB_WINDOWS) for (let k = 2; k < window.length; k += 1) signed.add(window[k]);

  const out = [];
  const used = new Array(WING_VALUES.length + 1).fill(false);
  const pick = new Array(WING_VALUES.length);
  const walk = (i) => {
    if (i === WING_VALUES.length) { out.push(pick.slice()); return; }
    for (const v of WING_VALUES) {
      if (used[v]) continue;
      if (signed.has(i)) {
        const prev = pick[i - 1];
        const prev2 = pick[i - 2];
        if (Math.sign(v - prev) !== Math.sign(prev - prev2)) continue;
      }
      pick[i] = v;
      used[v] = true;
      walk(i + 1);
      used[v] = false;
    }
  };
  walk(0);

  cachedSolutionLefts = out;
  return out;
}

const allSolutions = () => solutionLefts().map(boardFromLeftWing);

/** Number of rule-valid solutions that also agree with every given clue. */
function countSolutions(givens) {
  // Rule B makes the right wing a function of the left, so every clue is one index/value constraint
  // on the left-wing tuple. Comparing tuples avoids rebuilding 2940 boards per candidate, which
  // matters because the bounded generator calls this a few dozen times per puzzle.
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
    if (ok) count += 1;
  }
  return count;
}

/* ------------------- rule-subset spaces (dual necessity) ------------------- */

/**
 * Every rib here is four cells, so every rib constrains: there are no tautological ribs. Kept as
 * functions so the game-state and the generator can ask the same question of either model.
 */
const VEIN_CELL_COUNT = new Map(VEINS.map((vein) => [vein.id, vein.cells.length]));
const effectiveVeins = () => VEINS.filter((vein) => vein.cells.length >= 3);
const decorativeVeins = () => VEINS.filter((vein) => vein.cells.length < 3);

/**
 * All 10! left-wing permutations (Rule A only, Rule C dropped), as a *lazy* generator. Medium can
 * afford to materialise its 8! = 40320 permutations; here 10! = 3628800 ten-element arrays would be
 * hundreds of megabytes, so this yields them one at a time. Nothing in the pipeline needs them all
 * at once - the no-vein space is answered by the closed form below.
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

const cluePairs = (givens) => Object.entries(givens).filter(([, v]) => v !== null && v !== undefined);

const FACTORIAL = [1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880, 3628800];

/**
 * A+B only (fold kept, ribs dropped). Rule B makes the right wing a function of the left wing, so
 * every clue pins at most one position of the left permutation. The count is therefore the number
 * of ways to fill the still-free left positions: `free!`, or 0 when two clues disagree.
 *
 * This is a closed form on purpose. 10! = 3628800 per candidate would make the bounded generator
 * crawl; the closed form is exact (verified against brute force in the tests) and keeps generation
 * fast. On the empty clue set it returns 10! = 3628800.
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
  return FACTORIAL[free];
}

/**
 * A+C only (ribs kept, fold dropped). Without Rule B the two wings are independent, so the count
 * factorises into (left completions) x (right completions). On the empty clue set it returns
 * 2940 x 2940 = 8643600.
 */
function countSolutionsNoFolds(givens) {
  const pairs = cluePairs(givens);
  const indexOf = (id) => Number(id.slice(1)) - 1;
  const leftPairs = pairs.filter(([id]) => id[0] === 'L').map(([id, v]) => [indexOf(id), v]);
  const rightPairs = pairs.filter(([id]) => id[0] === 'R').map(([id, v]) => [indexOf(id), v]);
  const countPerms = (indexed) => {
    let n = 0;
    for (const perm of solutionLefts()) {
      if (indexed.every(([i, v]) => perm[i] === v)) n += 1;
    }
    return n;
  };
  return countPerms(leftPairs) * countPerms(rightPairs);
}

/**
 * The dual-necessity gate: a puzzle is publishable only when the full rule set pins one solution
 * AND dropping either rule family (fold = Rule B, ribs = Rule C) frees at least a second solution.
 */
function dualNecessity(givens) {
  const full = countSolutions(givens);
  const noFolds = countSolutionsNoFolds(givens);
  const noVeins = countSolutionsNoVeins(givens);
  return {
    full,
    noFolds,
    noVeins,
    unique: full === 1,
    foldsNecessary: noFolds >= 2,
    veinsNecessary: noVeins >= 2,
    pass: full === 1 && noFolds >= 2 && noVeins >= 2,
  };
}

const solve = (givens) => allSolutions().filter((b) => Object.entries(givens).every(([id, v]) => v == null || b[id] === v));

/**
 * Is the clue set self-consistent under the rules? A clue set is illegal when it contradicts the
 * rules on its own: a repeated value inside one wing, or a mirror pair whose known values miss 11.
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
 * then verifying *every* element against the full 2940-board solution set - a non-symmetry throws.
 * Two candidates survive on this chained geometry:
 *
 *   - `mirror`   the left<->right reflection. It carries band LA onto band RA and each fold pair
 *                onto a fold pair, so A, B and C all survive.
 *   - `swapAC`   the half-turn of the wing that sends band A to band C, band C to band A and band B
 *                to itself reversed (L_i <-> L_{11-i}, and the same on the right). Every rib is
 *                reversed, and a reversed monotone run is still monotone.
 *
 * Band *reversals* (`revA`, `revC`) are explicitly NOT symmetries here, and neither is a rib-B
 * reversal or the top/bottom flip: they reverse one band while leaving the shared cell it hands to
 * its neighbour fixed, so they break the neighbouring band. Only the half-turn reverses every band
 * consistently. These four moves generate a group of order 4 on the 20-cell board.
 *
 * On top of them sit the value relabellings that keep the rule set: identity and the complement
 * v -> 11 - v (the fold sum is 11, and complement reverses every run, hence keeps monotonicity).
 * The combined rule-preserving group therefore has order 4 x 2 = 8.
 */

/** A generator is written as the moves that actually move cells; every other cell stays put. */
function partialMap(moves) {
  const map = {};
  for (const id of CELL_IDS) map[id] = moves[id] !== undefined ? moves[id] : id;
  return map;
}

const GEOMETRIC_GENERATORS = [
  { id: 'mirror', map: partialMap(Object.fromEntries(CELL_IDS.map((id) => [id, (id[0] === 'L' ? 'R' : 'L') + id.slice(1)]))) },
  { id: 'swapAC', map: partialMap(Object.fromEntries(CELL_IDS.filter((c) => c[0] === 'L').flatMap((c, i) => {
    const j = LEFT_IDS.length - 1 - i;
    return [[`L${i + 1}`, `L${j + 1}`], [`R${i + 1}`, `R${j + 1}`]];
  }))) },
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
    if (!preserves) throw new Error(`Shape Shift Hard: generator set produced a non-symmetry (${entry.label})`);
    // A stable, readable label: the generator word with duplicates removed and sorted, so the id
    // never depends on the order the closure happened to walk in.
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
  MODEL_ID: 'shape-shift-hard',
  DIFFICULTY: 'hard',
  CANVAS, FOLD_SUM, WING_VALUES,
  CELLS, CELL_IDS, LEFT_IDS, RIGHT_IDS, BODY_IDS, MIRROR_PAIRS, VEINS,
  VEIN_CELL_COUNT, effectiveVeins, decorativeVeins,
  mirrorOf, wingOf,
  emptyBoard, boardFromLeftWing, boardFromLeftRight,
  ruleA, ruleB, ruleC, ruleCAll, strictlyMonotonic, isValidSolution,
  solutionLefts, allSolutions, allLeftPermutations,
  countSolutions, countSolutionsNoVeins, countSolutionsNoFolds, dualNecessity,
  solve, isLegalClues, validatePuzzle,
  VALUE_RELABELINGS, symmetryTransforms, serializeGivens, applySymmetry, symmetryForms,
  canonicalSignature, equivalenceKind, geometricSymmetries, puzzleSymmetryGroup,
};
