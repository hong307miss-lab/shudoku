'use strict';

/**
 * Shape Shift - Medium : the extended butterfly board, its locked rules, a solver and a validator.
 *
 * This is the round-6.1 model. It is NOT the Easy (6-cell wing) rule set applied to a bigger grid:
 * the wing, the value domain, the fold constant and the ribs are all re-derived here, and the
 * solution spaces below are the ones this module actually enumerates (see `solutionLefts`, the
 * closed-form `countSolutionsNoVeins`, and the factorised `countSolutionsNoFolds`).
 *
 * Locked design inputs (do not change):
 *   - canvas 9 columns x 5 rows, butterfly silhouette (upper lobe + lower lobe per wing)
 *   - 16 fillable cells: 8 left-wing, 8 right-wing, indexed L1..L8 / R1..R8
 *   - 5 non-fillable body cells B1..B5 on the centre column
 *   - mirrored fold pairs L_i <-> R_i (column reflection c -> 10 - c)
 *   - value domain 1..8
 *   - Rule A: each wing uses 1..8 exactly once
 *   - Rule B: L_i + R_i = 9
 *   - Rule C: every wing rib is strictly monotonic
 *
 * Geometry: each wing is two four-cell ribs. Rib A (V-LA / V-RA) is the upper lobe, rib B
 * (V-LB / V-RB) the lower lobe. Both ribs are four cells long, so every rib is *effective*: unlike
 * the Easy 6-cell wing there are no tautological two-cell ribs here.
 *
 * This module is deliberately independent of the production Kali's Sudoku runtime. It shares no
 * mutable state with `solver/shape-shift.js` (the frozen Easy model); the two are selected by
 * `solver/model.js`.
 */

const CANVAS = { rows: 5, cols: 9 };
const FOLD_SUM = 9;
const WING_VALUES = [1, 2, 3, 4, 5, 6, 7, 8];

/** Every cell of the logical canvas. `role` is "cell" for the 16 fillable wing cells. */
const CELLS = [
  { id: 'L1', wing: 'left', role: 'cell', row: 1, col: 4 },
  { id: 'L2', wing: 'left', role: 'cell', row: 2, col: 3 },
  { id: 'L3', wing: 'left', role: 'cell', row: 2, col: 4 },
  { id: 'L4', wing: 'left', role: 'cell', row: 3, col: 2 },
  { id: 'L5', wing: 'left', role: 'cell', row: 3, col: 1 },
  { id: 'L6', wing: 'left', role: 'cell', row: 4, col: 2 },
  { id: 'L7', wing: 'left', role: 'cell', row: 4, col: 3 },
  { id: 'L8', wing: 'left', role: 'cell', row: 5, col: 3 },
  { id: 'R1', wing: 'right', role: 'cell', row: 1, col: 6 },
  { id: 'R2', wing: 'right', role: 'cell', row: 2, col: 7 },
  { id: 'R3', wing: 'right', role: 'cell', row: 2, col: 6 },
  { id: 'R4', wing: 'right', role: 'cell', row: 3, col: 8 },
  { id: 'R5', wing: 'right', role: 'cell', row: 3, col: 9 },
  { id: 'R6', wing: 'right', role: 'cell', row: 4, col: 8 },
  { id: 'R7', wing: 'right', role: 'cell', row: 4, col: 7 },
  { id: 'R8', wing: 'right', role: 'cell', row: 5, col: 7 },
  { id: 'B1', wing: 'body', role: 'decoration', row: 1, col: 5 },
  { id: 'B2', wing: 'body', role: 'decoration', row: 2, col: 5 },
  { id: 'B3', wing: 'body', role: 'decoration', row: 3, col: 5 },
  { id: 'B4', wing: 'body', role: 'decoration', row: 4, col: 5 },
  { id: 'B5', wing: 'body', role: 'decoration', row: 5, col: 5 },
];

const LEFT_IDS = CELLS.filter((c) => c.wing === 'left').map((c) => c.id);
const RIGHT_IDS = CELLS.filter((c) => c.wing === 'right').map((c) => c.id);
const BODY_IDS = CELLS.filter((c) => c.wing === 'body').map((c) => c.id);
const CELL_IDS = CELLS.filter((c) => c.role === 'cell').map((c) => c.id);

/** L_i <-> R_i, both by index and by reflection across the centre column (c -> 10 - c). */
const MIRROR_PAIRS = LEFT_IDS.map((left) => [left, 'R' + left.slice(1)]);

/** Wing ribs. The two ribs per wing are the upper lobe and the lower lobe; both are four cells. */
const VEINS = [
  { id: 'V-LA', wing: 'left', cells: ['L1', 'L2', 'L3', 'L4'] },
  { id: 'V-LB', wing: 'left', cells: ['L5', 'L6', 'L7', 'L8'] },
  { id: 'V-RA', wing: 'right', cells: ['R1', 'R2', 'R3', 'R4'] },
  { id: 'V-RB', wing: 'right', cells: ['R5', 'R6', 'R7', 'R8'] },
];

const mirrorOf = (id) => (id[0] === 'L' ? 'R' + id.slice(1) : 'L' + id.slice(1));
const wingOf = (id) => (id[0] === 'L' ? 'left' : id[0] === 'R' ? 'right' : 'body');

function emptyBoard() {
  const board = {};
  for (const id of CELL_IDS) board[id] = null;
  return board;
}

/** Rule B makes the whole right wing a function of the left wing: R_i = 9 - L_i. */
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

/** A complete board is a valid solution of Shape Shift - Medium when A, B and C all hold. */
function isValidSolution(board) {
  return complete(board) && ruleA(board) && ruleB(board) && ruleCAll(board);
}

/* ------------------------------ search ------------------------------ */

function* permutations(values) {
  if (values.length <= 1) { yield values.slice(); return; }
  for (let i = 0; i < values.length; i += 1) {
    const rest = values.slice(0, i).concat(values.slice(i + 1));
    for (const tail of permutations(rest)) yield [values[i], ...tail];
  }
}

let cachedSolutionLefts = null;

/**
 * Every left-wing permutation whose ribs are monotonic. Each one extends, through Rule B, to
 * exactly one complete board, so this list IS the full solution space of the rule system.
 *
 * Enumerated explicitly (8! = 40320 left permutations scanned); the surviving count is the
 * A+B+C solution space of this geometry.
 */
function solutionLefts() {
  if (cachedSolutionLefts) return cachedSolutionLefts;
  const out = [];
  for (const left of permutations(WING_VALUES)) {
    if (ruleCAll(boardFromLeftWing(left))) out.push(left);
  }
  cachedSolutionLefts = out;
  return out;
}

const allSolutions = () => solutionLefts().map(boardFromLeftWing);

/** Number of rule-valid solutions that also agree with every given clue. */
function countSolutions(givens) {
  const pairs = Object.entries(givens).filter(([, v]) => v !== null && v !== undefined);
  let count = 0;
  for (const left of solutionLefts()) {
    const board = boardFromLeftWing(left);
    if (pairs.every(([id, v]) => board[id] === v)) count += 1;
  }
  return count;
}

/* ------------------- rule-subset spaces (dual necessity) ------------------- */

/**
 * Every rib here is four cells, so every rib constrains: there are no tautological ribs (compare
 * the Easy wing, whose two-cell ribs V-LB / V-RB are decoration only). Kept as functions so the
 * game-state and the generator can ask the same question of either model.
 */
const VEIN_CELL_COUNT = new Map(VEINS.map((vein) => [vein.id, vein.cells.length]));
const effectiveVeins = () => VEINS.filter((vein) => vein.cells.length >= 3);
const decorativeVeins = () => VEINS.filter((vein) => vein.cells.length < 3);

/** All 8! left-wing permutations: Rule A only, with Rule C dropped. */
function allLeftPermutations() {
  return Array.from(permutations(WING_VALUES));
}

const cluePairs = (givens) => Object.entries(givens).filter(([, v]) => v !== null && v !== undefined);

const FACTORIAL = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

/**
 * A+B only (fold kept, ribs dropped). Rule B makes the right wing a function of the left wing, so
 * every clue pins at most one position of the left permutation. The count is therefore the number
 * of ways to fill the still-free left positions: `free!`, or 0 when two clues disagree.
 *
 * This is a closed form on purpose. The Easy model enumerates its 6! = 720 left permutations here,
 * but 8! = 40320 per candidate would make the bounded generator crawl; the closed form is exact
 * (verified against brute force in the tests) and keeps generation fast.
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
 * factorises into (left completions) x (right completions) and can be computed in O(2 x 280).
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
 * rules on its own: a repeated value inside one wing, or a mirror pair whose known values miss 9.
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
 * A daily puzzle is only genuinely "new" if no earlier puzzle is equivalent to it under a
 * transformation that preserves rules A, B and C. Rather than enumerate permutations by search on
 * a 16-cell board (16! is not searchable), the geometric group is generated by four rule-preserving
 * moves and closed up; every element is then verified against the full solution set, so the group
 * is proven rather than assumed:
 *
 *   - `revA`    reverses rib A (L1<->L4, L2<->L3, and the same on the right). A reversed strictly
 *               monotone rib is still strictly monotone.
 *   - `revB`    the same for rib B.
 *   - `swapAB`  exchanges the two ribs inside each wing (1..4 <-> 5..8). Each rib's cell sequence is
 *               carried onto the other rib's sequence in order, so monotonicity survives.
 *   - `mirror`  the left<->right reflection, which carries rib LA onto rib RA and preserves the fold
 *               pairs (a pair maps to a pair).
 *
 * Those four generate a group of 16 cell permutations. On top of them sit the value relabellings
 * that keep strict monotonicity: identity and the complement v -> 9 - v. The combined rule-
 * preserving group therefore has order 32.
 */

/** A generator is written as the moves that actually move cells; every other cell stays put. */
function partialMap(moves) {
  const map = {};
  for (const id of CELL_IDS) map[id] = moves[id] !== undefined ? moves[id] : id;
  return map;
}

const GEOMETRIC_GENERATORS = [
  { id: 'revA', map: partialMap({ L1: 'L4', L4: 'L1', L2: 'L3', L3: 'L2', R1: 'R4', R4: 'R1', R2: 'R3', R3: 'R2' }) },
  { id: 'revB', map: partialMap({ L5: 'L8', L8: 'L5', L6: 'L7', L7: 'L6', R5: 'R8', R8: 'R5', R6: 'R7', R7: 'R6' }) },
  { id: 'swapAB', map: partialMap({ L1: 'L5', L5: 'L1', L2: 'L6', L6: 'L2', L3: 'L7', L7: 'L3', L4: 'L8', L8: 'L4', R1: 'R5', R5: 'R1', R2: 'R6', R6: 'R2', R3: 'R7', R7: 'R3', R4: 'R8', R8: 'R4' }) },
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
    if (!preserves) throw new Error(`Shape Shift Medium: generator set produced a non-symmetry (${entry.label})`);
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

/** All 32 rule-preserving transforms as { id, cell(id)->id, value(v)->v }, lazily built. */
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
  MODEL_ID: 'shape-shift-medium',
  DIFFICULTY: 'medium',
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
