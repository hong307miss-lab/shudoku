'use strict';

/**
 * Shape Shift - Easy : the butterfly board, its locked rules, a solver and a validator.
 *
 * This module is the single source of truth for the variant's geometry and mathematics. It is
 * deliberately independent of the production Kali's Sudoku code: nothing here is required by, and
 * nothing here imports, the Classic / Ranked / Co-op / Versus / Theme Rooms runtime.
 *
 * Locked design inputs (do not change):
 *   - canvas 9 columns x 5 rows, butterfly silhouette
 *   - 12 fillable cells: 6 left-wing, 6 right-wing, indexed L1..L6 / R1..R6
 *   - 4 non-fillable body cells B1..B4 on the centre column
 *   - mirrored fold pairs L_i <-> R_i
 *   - Rule A: each wing uses 1..6 exactly once
 *   - Rule B: L_i + R_i = 7
 *   - Rule C: every wing vein is strictly monotonic
 */

const CANVAS = { rows: 5, cols: 9 };
const FOLD_SUM = 7;
const WING_VALUES = [1, 2, 3, 4, 5, 6];

/** Every cell of the logical canvas. `role` is "cell" for the 12 fillable wing cells. */
const CELLS = [
  { id: 'L1', wing: 'left', role: 'cell', row: 1, col: 3 },
  { id: 'L2', wing: 'left', role: 'cell', row: 2, col: 2 },
  { id: 'L3', wing: 'left', role: 'cell', row: 2, col: 3 },
  { id: 'L4', wing: 'left', role: 'cell', row: 3, col: 1 },
  { id: 'L5', wing: 'left', role: 'cell', row: 3, col: 2 },
  { id: 'L6', wing: 'left', role: 'cell', row: 4, col: 2 },
  { id: 'R1', wing: 'right', role: 'cell', row: 1, col: 7 },
  { id: 'R2', wing: 'right', role: 'cell', row: 2, col: 8 },
  { id: 'R3', wing: 'right', role: 'cell', row: 2, col: 7 },
  { id: 'R4', wing: 'right', role: 'cell', row: 3, col: 9 },
  { id: 'R5', wing: 'right', role: 'cell', row: 3, col: 8 },
  { id: 'R6', wing: 'right', role: 'cell', row: 4, col: 8 },
  { id: 'B1', wing: 'body', role: 'decoration', row: 1, col: 5 },
  { id: 'B2', wing: 'body', role: 'decoration', row: 2, col: 5 },
  { id: 'B3', wing: 'body', role: 'decoration', row: 3, col: 5 },
  { id: 'B4', wing: 'body', role: 'decoration', row: 4, col: 5 },
];

const LEFT_IDS = CELLS.filter((c) => c.wing === 'left').map((c) => c.id);
const RIGHT_IDS = CELLS.filter((c) => c.wing === 'right').map((c) => c.id);
const BODY_IDS = CELLS.filter((c) => c.wing === 'body').map((c) => c.id);
const CELL_IDS = CELLS.filter((c) => c.role === 'cell').map((c) => c.id);

/** L_i <-> R_i, both by index and by reflection across the centre column (c -> 10 - c). */
const MIRROR_PAIRS = LEFT_IDS.map((left) => [left, 'R' + left.slice(1)]);

/** Wing veins (ribs). The locked geometry never changes; only these and their rule may be tuned. */
const VEINS = [
  { id: 'V-LA', wing: 'left', cells: ['L1', 'L3', 'L5'] },
  { id: 'V-LB', wing: 'left', cells: ['L2', 'L3'] },
  { id: 'V-LC', wing: 'left', cells: ['L4', 'L5', 'L6'] },
  { id: 'V-RA', wing: 'right', cells: ['R1', 'R3', 'R5'] },
  { id: 'V-RB', wing: 'right', cells: ['R2', 'R3'] },
  { id: 'V-RC', wing: 'right', cells: ['R4', 'R5', 'R6'] },
];

const mirrorOf = (id) => (id[0] === 'L' ? 'R' + id.slice(1) : 'L' + id.slice(1));
const wingOf = (id) => (id[0] === 'L' ? 'left' : id[0] === 'R' ? 'right' : 'body');

function emptyBoard() {
  const board = {};
  for (const id of CELL_IDS) board[id] = null;
  return board;
}

function boardFromLeftWing(left) {
  // Rule B makes the whole right wing a function of the left wing: R_i = 7 - L_i.
  const board = emptyBoard();
  for (let i = 0; i < LEFT_IDS.length; i += 1) {
    board[LEFT_IDS[i]] = left[i];
    board[RIGHT_IDS[i]] = FOLD_SUM - left[i];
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

/** A complete board is a valid solution of Shape Shift - Easy when A, B and C all hold. */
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
 * Every left-wing permutation whose veins are monotonic. Each one extends, through Rule B, to
 * exactly one complete board, so this list IS the full solution space of the rule system.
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
 * A vein is "effective" only when it can actually forbid something. Rule A already forces the two
 * cells of a 2-cell vein to differ, and two distinct values are always strictly monotonic, so a
 * 2-cell vein is satisfied by construction and constrains nothing. Only the 3-cell veins do work.
 */
const VEIN_CELL_COUNT = new Map(VEINS.map((vein) => [vein.id, vein.cells.length]));
const effectiveVeins = () => VEINS.filter((vein) => vein.cells.length >= 3);
const decorativeVeins = () => VEINS.filter((vein) => vein.cells.length < 3);

/** All 720 left-wing permutations: Rule A only, with Rule C dropped. */
function allLeftPermutations() {
  return Array.from(permutations(WING_VALUES));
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

const matches = (board, pairs) => pairs.every(([id, v]) => board[id] === v);
const cluePairs = (givens) => Object.entries(givens).filter(([, v]) => v !== null && v !== undefined);

/**
 * A+B only (fold kept, veins dropped). Rule B makes the right wing a function of the left wing, so
 * the space is the 720 left permutations.
 */
function countSolutionsNoVeins(givens) {
  const pairs = cluePairs(givens);
  let count = 0;
  for (const left of allLeftPermutations()) {
    if (matches(boardFromLeftWing(left), pairs)) count += 1;
  }
  return count;
}

/**
 * A+C only (veins kept, fold dropped). Without Rule B the two wings are independent, so the count
 * factorises into (left completions) x (right completions) and can be computed in O(144).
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
 * AND dropping either rule family (fold = Rule B, veins = Rule C) frees at least a second solution.
 * A puzzle that stays unique after dropping a rule does not actually use that rule.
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
 * rules on its own: a repeated value inside one wing, or a mirror pair whose known values miss 7.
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
 * transformation that preserves rules A, B and C. Two families of transformations qualify:
 *
 *   - geometric: a cell permutation that maps the vein system onto itself and the 72-solution set
 *     onto itself. `geometricSymmetries()` finds them by enumeration (no assumptions): there are
 *     four. Besides identity and the left<->right mirror there is a vein reversal that swaps
 *     L4<->L6 and R4<->R6 (the two 3-cell veins V-LC / V-RC tolerate reversal), and the mirror of
 *     that. Both non-mirror generators are real equivalences: a reversed strictly-monotone vein is
 *     still strictly monotone, and the swap keeps every cell inside its own wing and inside the
 *     same vein set, so rules A, B and C all survive.
 *   - value: a relabelling of 1..6 that keeps strict monotonicity on every vein. The strictly
 *     monotone bijections of 1..6 are exactly the identity and the complement v -> 7 - v, so two.
 *
 * The combined rule-preserving group therefore has order 8 (4 geometric x 2 value). Canonical
 * dedup below collapses all of it, which is deliberately stricter than mirror-only.
 */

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

let cachedGeometric = null;

/**
 * Every cell permutation that maps the vein system onto itself and the solution set onto itself.
 * Found by backtracking over vein-incidence classes, then verified against all 72 solutions. This
 * enumerates the geometric symmetry group rather than assuming it: the result is exactly four
 * permutations - identity, the left<->right mirror, the vein reversal L4<->L6 / R4<->R6, and the
 * mirror of that reversal.
 */
function geometricSymmetries() {
  if (cachedGeometric) return cachedGeometric;
  const solutionKeys = new Set(solutionLefts().map((left) => serializeGivens(boardFromLeftWing(left))));
  const incidenceOf = (id) => VEINS.filter((v) => v.cells.includes(id)).map((v) => v.cells.length).sort().join(',');
  const veinKey = (cells) => cells.slice().sort().join('|');
  const veinSet = new Set(VEINS.map((v) => veinKey(v.cells)));
  const pool = new Map();
  for (const id of CELL_IDS) {
    const sig = incidenceOf(id);
    if (!pool.has(sig)) pool.set(sig, []);
    pool.get(sig).push(id);
  }

  const SWAP46 = { L4: 'L6', L6: 'L4', R4: 'R6', R6: 'R4' };
  const nameOf = (perm) => {
    if (CELL_IDS.every((id) => perm[id] === id)) return 'identity';
    if (CELL_IDS.every((id) => perm[id] === mirrorOf(id))) return 'mirror';
    if (CELL_IDS.every((id) => perm[id] === (SWAP46[id] || id))) return 'swap46';
    if (CELL_IDS.every((id) => perm[id] === mirrorOf(SWAP46[id] || id))) return 'mirror+swap46';
    return `perm:${CELL_IDS.map((id) => perm[id]).join('')}`;
  };

  const found = [];
  const imageOf = {};
  const used = new Set();
  const walk = (index) => {
    if (index === CELL_IDS.length) {
      if (!VEINS.every((vein) => veinSet.has(veinKey(vein.cells.map((id) => imageOf[id]))))) return;
      const movedOk = [...solutionKeys].every((key) => {
        const board = {};
        for (const pair of key.split(',')) { const [id, v] = pair.split('='); board[id] = Number(v); }
        const moved = {};
        for (const id of CELL_IDS) moved[imageOf[id]] = board[id];
        return solutionKeys.has(serializeGivens(moved));
      });
      if (!movedOk) return;
      const perm = { ...imageOf };
      found.push({ id: nameOf(perm), imageOf: perm });
      return;
    }
    const cell = CELL_IDS[index];
    for (const candidate of pool.get(incidenceOf(cell))) {
      if (used.has(candidate)) continue;
      used.add(candidate);
      imageOf[cell] = candidate;
      walk(index + 1);
      used.delete(candidate);
      delete imageOf[cell];
    }
  };
  walk(0);
  cachedGeometric = found;
  return found;
}

/** The full rule-preserving symmetry group as transform pairs (geometric x value relabelling). */
function puzzleSymmetryGroup() {
  return geometricSymmetries().map((g) => ({ geometric: g.id, value: 'identity' }))
    .concat(geometricSymmetries().map((g) => ({ geometric: g.id, value: 'complement' })));
}

module.exports = {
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
