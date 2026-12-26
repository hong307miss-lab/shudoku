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
 *   Rule C (diameter, no repeat): the fillable SPINE cells of one diameter - the on-axis arm of a
 *     petal joined to the on-axis arm of the petal 180 degrees away - are pairwise distinct. A
 *     side branch is off the axis, so it is not part of a diameter (see geometry.diameterGroups).
 *
 * For the Hell shape (6 cells per petal) A and B together are exactly the definition of a 6x6 Latin
 * square: petals are the rows and slots are the columns. For the smaller shapes they are a Latin
 * RECTANGLE of width `perPetal`, so the generator fills a full 6x6 square and then keeps the first
 * `perPetal` columns - the rows stay distinct because a Latin square's rows are permutations, and
 * the kept columns stay permutations because every column of a Latin square is one. Rule C then
 * pins which of those rectangles/columns are legal.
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

/** Rule B: every petal's fillable cells are pairwise distinct. Vacuous on a tier that has no Rule B
 * (the 7-cell Hard shape - see geometry.hasRuleB). */
function ruleB(board, tier) {
  if (!G.hasRuleB(tier)) return true;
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

/**
 * Rule C: every diameter's spine cells are pairwise distinct. A partial diameter is checked for
 * repeats only (a repeated value is illegal no matter how much of the diameter is filled).
 */
function ruleC(board, tier) {
  for (const group of G.diameterGroups(tier)) {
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

/** The official rule set: A + B + C + D. */
const rulesABC = (board, tier) => rulesAB(board, tier) && ruleC(board, tier);

/**
 * Rule D: every crystal region holds 1..6 exactly once. A region is six DISTINCT cells, so a
 * partial region is checked for repeats only. A shared cell belongs to several regions and is
 * therefore checked against each of them - the overlap is real, not decorative.
 */
function ruleD(board, tier) {
  for (const group of G.regionGroups(tier)) {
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

/** The full official rule set: A + B + C + D. */
const rulesABCD = (board, tier) =>
  rulesAB(board, tier) && ruleC(board, tier) && ruleD(board, tier);

const complete = (board, tier) => G.cellIds(tier).every((id) => isFilled(board[id]));

/** A complete board is a solution when the base rules hold. (`options.useC:false` reads A/B only.) */
function isValidSolution(board, tier, options = {}) {
  let ok = options.useC === false ? rulesAB(board, tier) : rulesABC(board, tier);
  if (options.useD !== false) ok = ok && ruleD(board, tier);
  return complete(board, tier) && ok;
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
 * `constraint` (optional) carries the tier's Rule-C shape so the drawn square satisfies it BY
 * CONSTRUCTION: `spineCols` are the on-axis columns (a slot IS a column) and `partnerOffset` is how
 * far the opposite petal sits (always 3 - petals 0/3, 1/4, 2/5 are the diameters). While a spine
 * cell is filled the partner row's spine values are also excluded, which is exactly "the spine cells
 * of one diameter are all different". Without it the square is a plain Latin square (Rule A/B only).
 *
 * Why construct rather than reject: for the three-spine tiers a random Latin square satisfies Rule C
 * only about once in thousands of draws, so rejection would stall the generator; building the rule
 * into the fill is both correct and fast.
 */
function randomLatinSquare(rng, size = 6, constraint = null) {
  const grid = Array.from({ length: size }, () => new Array(size).fill(0));
  const spineCols = constraint && constraint.spineCols ? new Set(constraint.spineCols) : null;
  const partnerOffset = constraint && constraint.partnerOffset != null ? constraint.partnerOffset : 3;

  const candidatesAt = (pos) => {
    const r = Math.floor(pos / size);
    const c = pos % size;
    const used = new Set();
    for (let i = 0; i < c; i += 1) used.add(grid[r][i]);
    for (let i = 0; i < r; i += 1) used.add(grid[i][c]);
    if (spineCols && spineCols.has(c)) {
      const partner = (r + partnerOffset) % size;
      for (const sc of spineCols) if (grid[partner][sc] !== 0) used.add(grid[partner][sc]);
    }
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

/** The Rule-C constraint a tier's answer key must satisfy (its spine columns and the opposite-petal
 * step). Hand this to `randomLatinSquare` so the drawn key already obeys Rule C. */
function tierRuleConstraint(tier) {
  return { spineCols: G.spineSlots(tier), partnerOffset: G.PETALS / 2 };
}

/* --------------------- answer keys under the full rule set --------------------- */

const PEER_CACHE = {};

/** Every all-different group of a tier: slots (A), petals (B), diameters (C) and regions (D). The
 * petals are skipped on a tier with no Rule B (the 7-cell Hard shape - see geometry.hasRuleB), so no
 * solver ever treats a petal as an all-different group there. */
function ruleGroups(tier) {
  const groups = [];
  for (const g of G.slotGroups(tier)) groups.push(g);
  if (G.hasRuleB(tier)) {
    for (let p = 0; p < G.PETALS; p += 1) groups.push(G.petalCellIds(tier, p));
  }
  for (const g of G.diameterGroups(tier)) groups.push(g);
  for (const g of G.regionGroups(tier)) groups.push(g);
  return groups;
}

/** cell id -> the other cells it shares a group with (its peers under A/B/C/D), cached per tier. */
function peersFor(tier) {
  if (PEER_CACHE[tier]) return PEER_CACHE[tier];
  const peers = {};
  for (const id of G.cellIds(tier)) peers[id] = new Set();
  for (const group of ruleGroups(tier)) {
    for (const a of group) for (const b of group) if (a !== b) peers[a].add(b);
  }
  PEER_CACHE[tier] = peers;
  return peers;
}

/**
 * A uniformly-ish random COMPLETE board that satisfies A/B/C/D, by randomised backtracking over the
 * tier's cells with every rule checked on the fly. This is the answer key: it already obeys Rule D,
 * which a Latin square alone does not (D cuts across the slots and petals). Deterministic for `rng`.
 */
function randomSolution(tier, rng, budget = 400000) {
  const ids = G.cellIds(tier);
  const peers = peersFor(tier);
  const board = emptyBoard(tier);
  let steps = 0;
  const fill = (idx) => {
    if (idx === ids.length) return true;
    const id = ids[idx];
    const used = new Set();
    for (const peer of peers[id]) if (isFilled(board[peer])) used.add(board[peer]);
    for (const v of shuffle(VALUES.filter((val) => !used.has(val)), rng)) {
      steps += 1;
      if (steps > budget) return false;
      board[id] = v;
      if (fill(idx + 1)) return true;
      board[id] = null;
    }
    return false;
  };
  return fill(0) ? board : null;
}

module.exports = {
  VALUES,
  emptyBoard,
  boardFromSquare,
  ruleA,
  ruleB,
  ruleC,
  rulesAB,
  rulesABC,
  ruleD,
  rulesABCD,
  complete,
  isValidSolution,
  filledCount,
  isLatinSquare,
  randomLatinSquare,
  tierRuleConstraint,
  ruleGroups,
  peersFor,
  randomSolution,
};
