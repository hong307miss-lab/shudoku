'use strict';

/**
 * Shape Echo - the search solver: how many complete boards satisfy a clue set (and an Echo set).
 *
 * This is the "is it a real puzzle?" oracle. It answers two questions exactly:
 *   - with the Echo relations on, does the clue set pin exactly ONE board?
 *   - with the Echo relations off, does the clue set still pin exactly one? (If it does, the Echo
 *     relations are not doing any work - the puzzle is a re-statement of A/B and must be rejected.)
 *
 * The search assigns one cell at a time and prunes the moment a rule breaks, so it never walks the
 * whole 6^36 space. `limit` stops the walk at the second solution when the caller only needs to
 * know "unique or not".
 */

const G = require('./geometry.js');
const L = require('./latin.js');
const Echo = require('./echo.js');

/** Precompute the two peer sets every cell is constrained by, once per tier. */
function peerIndex(tier) {
  const ids = G.cellIds(tier);
  const petal = {};
  const slot = {};
  for (const id of ids) { petal[id] = []; slot[id] = []; }
  for (const group of G.slotGroups(tier)) {
    for (const id of group) slot[id] = group.filter((other) => other !== id);
  }
  for (let p = 0; p < G.PETALS; p += 1) {
    const group = G.petalCellIds(tier, p);
    for (const id of group) petal[id] = group.filter((other) => other !== id);
  }
  return { petal, slot };
}

const PEERS = {};
function peersOf(tier) {
  if (!PEERS[tier]) PEERS[tier] = peerIndex(tier);
  return PEERS[tier];
}

/**
 * Count the solutions of `givens` under A/B (and, when `useEcho` is on, under `relations`), up to
 * `limit`. Returns the count - `limit` (default 2) is enough to prove "more than one".
 */
function countSolutions(tier, givens = {}, relations = [], options = {}) {
  const limit = options.limit != null ? options.limit : 2;
  const useEcho = options.useEcho !== false;
  const ids = G.cellIds(tier);
  const board = L.emptyBoard(tier);

  for (const id of ids) {
    const v = givens[id];
    if (v == null) continue;
    if (!L.VALUES.includes(v)) return 0;
    board[id] = v;
  }
  if (!L.rulesAB(board, tier)) return 0;
  const rels = useEcho ? relations : [];
  if (!Echo.relationsConsistent(rels, board)) return 0;

  const { petal, slot } = peersOf(tier);
  const empty = ids.filter((id) => board[id] == null);

  let count = 0;
  const assignOk = (id, v) => {
    for (const peer of petal[id]) if (board[peer] === v) return false;
    for (const peer of slot[id]) if (board[peer] === v) return false;
    return true;
  };

  const rec = (idx) => {
    if (count >= limit) return;
    if (idx === empty.length) { count += 1; return; }
    const id = empty[idx];
    for (let v = 1; v <= 6; v += 1) {
      if (!assignOk(id, v)) continue;
      board[id] = v;
      if (rels.length === 0 || Echo.relationsConsistent(rels, board)) {
        rec(idx + 1);
        if (count >= limit) { board[id] = null; return; }
      }
      board[id] = null;
    }
  };
  rec(0);
  return count;
}

/** The solutions of `givens`, materialised (bounded by `limit`). */
function solve(tier, givens = {}, relations = [], options = {}) {
  const limit = options.limit != null ? options.limit : 2;
  const useEcho = options.useEcho !== false;
  const ids = G.cellIds(tier);
  const board = L.emptyBoard(tier);
  for (const id of ids) if (givens[id] != null) board[id] = givens[id];
  if (!L.rulesAB(board, tier)) return [];
  const rels = useEcho ? relations : [];
  if (!Echo.relationsConsistent(rels, board)) return [];

  const { petal, slot } = peersOf(tier);
  const empty = ids.filter((id) => board[id] == null);
  const found = [];
  const assignOk = (id, v) => {
    for (const peer of petal[id]) if (board[peer] === v) return false;
    for (const peer of slot[id]) if (board[peer] === v) return false;
    return true;
  };
  const rec = (idx) => {
    if (found.length >= limit) return;
    if (idx === empty.length) { found.push({ ...board }); return; }
    const id = empty[idx];
    for (let v = 1; v <= 6; v += 1) {
      if (!assignOk(id, v)) continue;
      board[id] = v;
      if (rels.length === 0 || Echo.relationsConsistent(rels, board)) rec(idx + 1);
      board[id] = null;
      if (found.length >= limit) return;
    }
  };
  rec(0);
  return found;
}

/** Is `board` a legal, complete A/B + Echo solution of the tier? */
function isValidSolution(tier, board, relations = []) {
  return L.isValidSolution(board, tier) && Echo.relationsHold(relations, board);
}

/** Full puzzle report: legality, solution count with and without Echo, and the Echo-necessity flag. */
function puzzleReport(tier, givens, relations = []) {
  const withEcho = countSolutions(tier, givens, relations, { useEcho: true, limit: 2 });
  const withoutEcho = relations.length > 0
    ? countSolutions(tier, givens, relations, { useEcho: false, limit: 2 })
    : withEcho;
  const filled = G.cellIds(tier).filter((id) => givens[id] != null).length;
  return {
    givenCount: filled,
    solutionsWithEcho: withEcho,
    solutionsWithoutEcho: withoutEcho,
    unique: withEcho === 1,
    echoNecessary: withEcho === 1 && withoutEcho >= 2,
    echoCount: relations.length,
  };
}

module.exports = { countSolutions, solve, isValidSolution, puzzleReport, peersOf };
