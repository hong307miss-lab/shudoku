'use strict';

/**
 * Shape Echo - the search solver: how many complete boards satisfy a clue set.
 *
 * This is the "is it a real puzzle?" oracle. It answers two questions exactly:
 *   - under the full rule set (A/B/C/D), does the clue set pin exactly ONE board?
 *   - with Rule D (the overlapping crystal regions) dropped, does the clue set still pin exactly
 *     one? (If it does, Rule D is doing no work - the puzzle is a re-statement of A/B/C and is
 *     rejected, because the six regions are the whole point of the variant.)
 *
 * The search assigns one cell at a time and prunes the moment a rule breaks, so it never walks the
 * whole 6^36 space. `limit` stops the walk at the second solution when the caller only needs to
 * know "unique or not".
 */

const G = require('./geometry.js');
const L = require('./latin.js');

/**
 * Precompute the peer sets every cell is constrained by, once per tier: the other cells of its
 * slot (Rule A), its petal (Rule B), its diameter (Rule C) and its crystal regions (Rule D). A cell
 * can sit on more than one region, so `region` is the union of every region that contains it.
 *
 * The petal layer is left EMPTY on a tier with no Rule B (the 7-cell Hard shape - see
 * geometry.hasRuleB): a seven-cell petal cannot hold 1..6 without a repeat, so Rule B is
 * unsatisfiable there and treating a petal as a peer group would make every Hard clue set
 * unsolvable.
 */
function peerIndex(tier) {
  const ids = G.cellIds(tier);
  const petal = {};
  const slot = {};
  const diam = {};
  const region = {};
  for (const id of ids) { petal[id] = []; slot[id] = []; diam[id] = []; region[id] = []; }
  for (const group of G.slotGroups(tier)) {
    for (const id of group) slot[id] = group.filter((other) => other !== id);
  }
  if (G.hasRuleB(tier)) {
    for (let p = 0; p < G.PETALS; p += 1) {
      const group = G.petalCellIds(tier, p);
      for (const id of group) petal[id] = group.filter((other) => other !== id);
    }
  }
  for (const group of G.diameterGroups(tier)) {
    for (const id of group) diam[id] = group.filter((other) => other !== id);
  }
  for (const group of G.regionGroups(tier)) {
    for (const id of group) {
      const others = group.filter((other) => other !== id);
      region[id] = [...new Set([...(region[id] || []), ...others])];
    }
  }
  return { petal, slot, diam, region };
}

const PEERS = {};
function peersOf(tier) {
  if (!PEERS[tier]) PEERS[tier] = peerIndex(tier);
  return PEERS[tier];
}

/**
 * Count the solutions of `givens` under A/B/C (and, unless `useC:false`, Rule C; and, unless
 * `useD:false`, Rule D), up to `limit`. Returns the count - `limit` (default 2) is enough to prove
 * "more than one". `options.useD:false` is what shows D is load-bearing rather than a restatement
 * of A/B/C.
 */
function countSolutions(tier, givens = {}, options = {}) {
  const limit = options.limit != null ? options.limit : 2;
  const useD = options.useD !== false;
  const useC = options.useC !== false;
  const ids = G.cellIds(tier);
  const board = L.emptyBoard(tier);

  for (const id of ids) {
    const v = givens[id];
    if (v == null) continue;
    if (!L.VALUES.includes(v)) return 0;
    board[id] = v;
  }
  if (!L.rulesAB(board, tier)) return 0;
  if (useC && !L.ruleC(board, tier)) return 0;
  if (useD && !L.ruleD(board, tier)) return 0;

  const { petal, slot, diam, region } = peersOf(tier);
  const empty = ids.filter((id) => board[id] == null);

  let count = 0;
  const assignOk = (id, v) => {
    for (const peer of petal[id]) if (board[peer] === v) return false;
    for (const peer of slot[id]) if (board[peer] === v) return false;
    if (useC) for (const peer of diam[id]) if (board[peer] === v) return false;
    if (useD) for (const peer of region[id]) if (board[peer] === v) return false;
    return true;
  };

  const rec = (idx) => {
    if (count >= limit) return;
    if (idx === empty.length) { count += 1; return; }
    const id = empty[idx];
    for (let v = 1; v <= 6; v += 1) {
      if (!assignOk(id, v)) continue;
      board[id] = v;
      rec(idx + 1);
      board[id] = null;
      if (count >= limit) return;
    }
  };
  rec(0);
  return count;
}

/** The solutions of `givens`, materialised (bounded by `limit`). */
function solve(tier, givens = {}, options = {}) {
  const limit = options.limit != null ? options.limit : 2;
  const useD = options.useD !== false;
  const useC = options.useC !== false;
  const ids = G.cellIds(tier);
  const board = L.emptyBoard(tier);
  for (const id of ids) if (givens[id] != null) board[id] = givens[id];
  if (!L.rulesAB(board, tier)) return [];
  if (useC && !L.ruleC(board, tier)) return [];
  if (useD && !L.ruleD(board, tier)) return [];

  const { petal, slot, diam, region } = peersOf(tier);
  const empty = ids.filter((id) => board[id] == null);
  const found = [];
  const assignOk = (id, v) => {
    for (const peer of petal[id]) if (board[peer] === v) return false;
    for (const peer of slot[id]) if (board[peer] === v) return false;
    if (useC) for (const peer of diam[id]) if (board[peer] === v) return false;
    if (useD) for (const peer of region[id]) if (board[peer] === v) return false;
    return true;
  };
  const rec = (idx) => {
    if (found.length >= limit) return;
    if (idx === empty.length) { found.push({ ...board }); return; }
    const id = empty[idx];
    for (let v = 1; v <= 6; v += 1) {
      if (!assignOk(id, v)) continue;
      board[id] = v;
      rec(idx + 1);
      board[id] = null;
      if (found.length >= limit) return;
    }
  };
  rec(0);
  return found;
}

/** Is `board` a legal, complete A/B/C/D solution of the tier? (`useC:false` reads A/B only.) */
function isValidSolution(tier, board, options = {}) {
  return L.isValidSolution(board, tier, options);
}

/** Full puzzle report: legality, solution count with and without Rule D, and the D-necessity flag. */
function puzzleReport(tier, givens, options = {}) {
  const useC = options.useC !== false;
  const withD = countSolutions(tier, givens, { useD: true, useC, limit: 2 });
  const withoutD = countSolutions(tier, givens, { useD: false, useC, limit: 2 });
  const withoutDandC = useC
    ? countSolutions(tier, givens, { useD: false, useC: false, limit: 2 })
    : null;
  const filled = G.cellIds(tier).filter((id) => givens[id] != null).length;
  return {
    givenCount: filled,
    solutionsWithD: withD,
    solutionsWithoutD: withoutD,
    solutionsWithoutDandC: withoutDandC,
    unique: withD === 1,
    dNecessary: withD === 1 && withoutD >= 2,
  };
}

module.exports = { countSolutions, solve, isValidSolution, puzzleReport, peersOf, peerIndex };
