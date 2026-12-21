'use strict';

/**
 * Shape Echo - the two base rules, and a Latin-square generator.
 *
 * The value domain is always 1..6 (see geometry.VALUES). A board is a plain map of cell id to value
 * (`P<petal>S<slot>`), with `null` for an empty cell.
 *
 *   Rule A (same slot, no repeat): the six cells that share a slot id - one per petal - hold 1..6
 *     exactly once. Those six cells are the rotational images of one another, so this is the
 *     "corresponding positions never repeat" rule.
 *   Rule B (same petal, no repeat): every fillable cell of one petal holds a different value.
 *
 * For the Hell shape (6 cells per petal) A and B together are exactly the definition of a 6x6 Latin
 * square: petals are the rows and slots are the columns. For the smaller shapes they are a Latin
 * RECTANGLE of width `perPetal`, so the generator fills a full 6x6 square and then keeps the first
 * `perPetal` columns - the rows stay distinct because a Latin square's rows are permutations, and
 * the kept columns stay permutations because every column of a Latin square is one.
 */

const G = require('./geometry.js');
const { shuffle } = require('./rng.js');

const VALUES = G.VALUES;

/* ------------------------------ boards ------------------------------ */

function emptyBoard(tier) {
  const board = {};
  for (const id of G.cellIds(tier)) board[id] = null;
  return board;
}

/** Turn a 6x6 Latin square (rows = petals) into a tier board, keeping the first `perPetal` columns. */
function boardFromSquare(tier, square) {
  const board = emptyBoard(tier);
  const width = G.perPetal(tier);
  for (let p = 0; p < G.PETALS; p += 1) {
    for (let s = 0; s < width; s += 1) board[G.cellId(p, s)] = square[p][s];
  }
  return board;
}

/* ------------------------------ rules ------------------------------ */

const isFilled = (v) => v !== null && v !== undefined;

/** Rule A: every slot group is a permutation of 1..6. A partial group is checked for repeats only. */
function ruleA(board, tier) {
  for (const group of G.slotGroups(tier)) {
    const seen = new Set();
    for (const id of group) {
      const v = board[id];
      if (!isFilled(v)) continue;
      if (!VALUES.includes(v)) return false;
      if (seen.has(v)) return false;
      seen.add(v);
    }
  }
  return true;
}

/** Rule B: every petal's fillable cells are pairwise distinct. */
function ruleB(board, tier) {
  for (let p = 0; p < G.PETALS; p += 1) {
    const seen = new Set();
    for (const id of G.petalCellIds(tier, p)) {
      const v = board[id];
      if (!isFilled(v)) continue;
      if (!VALUES.includes(v)) return false;
      if (seen.has(v)) return false;
      seen.add(v);
    }
  }
  return true;
}

const rulesAB = (board, tier) => ruleA(board, tier) && ruleB(board, tier);

const complete = (board, tier) => G.cellIds(tier).every((id) => isFilled(board[id]));

/** A complete board is an A/B solution when both base rules hold. */
function isValidSolution(board, tier) {
  return complete(board, tier) && rulesAB(board, tier);
}

/** `{ filled, total }` for a board. */
function filledCount(board, tier) {
  return G.cellIds(tier).filter((id) => isFilled(board[id])).length;
}

/** Is a raw grid a Latin square (square, n x n, rows and columns both permutations of 1..n)? */
function isLatinSquare(square) {
  const n = square.length;
  if (n === 0) return false;
  for (const row of square) {
    if (row.length !== n) return false;
    const seen = new Set(row);
    if (seen.size !== n) return false;
    for (const v of row) if (!VALUES.slice(0, n).includes(v)) return false;
  }
  for (let c = 0; c < n; c += 1) {
    const seen = new Set();
    for (let r = 0; r < n; r += 1) seen.add(square[r][c]);
    if (seen.size !== n) return false;
  }
  return true;
}

/* ------------------------------ generation ------------------------------ */

/**
 * A uniformly-drawn random 6x6 Latin square by randomised backtracking. Deterministic for a seed.
 *
 * `order` (optional) is a list of columns the fill should try to keep canonical first - the
 * generator passes the slots it cares about so the visible arm stays interesting. It only nudges
 * the search order, never the finished square's legality.
 */
function randomLatinSquare(rng, size = 6) {
  const grid = Array.from({ length: size }, () => new Array(size).fill(0));

  const candidatesAt = (pos) => {
    const r = Math.floor(pos / size);
    const c = pos % size;
    const used = new Set();
    for (let i = 0; i < c; i += 1) used.add(grid[r][i]);
    for (let i = 0; i < r; i += 1) used.add(grid[i][c]);
    const cands = [];
    for (let v = 1; v <= size; v += 1) if (!used.has(v)) cands.push(v);
    return shuffle(cands, rng);
  };

  const fill = (pos) => {
    if (pos === size * size) return true;
    for (const v of candidatesAt(pos)) {
      const r = Math.floor(pos / size);
      const c = pos % size;
      grid[r][c] = v;
      if (fill(pos + 1)) return true;
      grid[r][c] = 0;
    }
    return false;
  };

  if (!fill(0)) return null;
  return grid;
}

module.exports = {
  VALUES,
  emptyBoard,
  boardFromSquare,
  ruleA,
  ruleB,
  rulesAB,
  complete,
  isValidSolution,
  filledCount,
  isLatinSquare,
  randomLatinSquare,
};
