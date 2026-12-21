'use strict';

/**
 * Shape Echo - the Echo relation, and everything the solver and the UI need to reason about it.
 *
 * An Echo compares two DIRECTED branches. A branch is an ordered list of cells that walks outward
 * along a real stretch of the snowflake (a spine or a side branch - see geometry.BRANCH_PATHS). The
 * relation does not care about the numbers themselves, only about the ORDER of the steps between
 * consecutive cells:
 *
 *   signature(branch) = [ sign(v1 - v0), sign(v2 - v1), ... ]   with sign in { -1, 0, +1 }.
 *
 *   same-direction Echo   ("same"):    the two signatures are identical.
 *     e.g.  branch one 2 -> 5 (up),  branch two 1 -> 4 (up).       [+1] == [+1]
 *   reverse-direction Echo ("reverse"): the two signatures are exact opposites.
 *     e.g.  branch one 2 -> 5 (up),  branch two 6 -> 3 (down).     [+1] == -[-1]
 *
 * Both branches of one relation always have the same length, so the signatures line up step for
 * step. A relation is stored as `{ id, kind, a, b, meta }`, where `a` and `b` are cell-id arrays of
 * equal length >= 2 and `meta` records where the two branches sit (for the UI to draw).
 *
 * This module also produces the CANDIDATE relations of a tier - every pairing of two equal-length
 * branch paths across the six petals - which the generator filters down to the ones a given answer
 * key actually satisfies.
 */

const G = require('./geometry.js');

/* ------------------------------ signatures ------------------------------ */

const sign = (d) => (d > 0 ? 1 : d < 0 ? -1 : 0);

/** The step signs of a value list. `null` entries make the signature unusable (returns null). */
function signature(values) {
  const out = [];
  for (let i = 1; i < values.length; i += 1) {
    const a = values[i - 1];
    const b = values[i];
    if (a === null || a === undefined || b === null || b === undefined) return null;
    out.push(sign(b - a));
  }
  return out;
}

const sameSigns = (sa, sb) => sa.length === sb.length && sa.every((s, i) => s === sb[i]);
const oppositeSigns = (sa, sb) => sa.length === sb.length && sa.every((s, i) => s === -sb[i]);

/* ------------------------------ relations ------------------------------ */

/** Build a relation, validating the branch lengths. `meta` is optional display information. */
function makeRelation({ id, kind, a, b, meta = null }) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a.length < 2) {
    throw new Error(`echo relation ${id}: branches must be equal-length arrays of at least 2 cells`);
  }
  if (kind !== 'same' && kind !== 'reverse') {
    throw new Error(`echo relation ${id}: kind must be 'same' or 'reverse'`);
  }
  return { id, kind, a: a.slice(), b: b.slice(), meta };
}

/**
 * Does the relation hold on a COMPLETE board? Returns null when the board is not complete enough
 * to tell (so callers never read "false" out of missing data).
 */
function relationHolds(relation, board) {
  const sa = signature(relation.a.map((id) => board[id]));
  const sb = signature(relation.b.map((id) => board[id]));
  if (sa === null || sb === null) return null;
  return relation.kind === 'same' ? sameSigns(sa, sb) : oppositeSigns(sa, sb);
}

const relationsHold = (relations, board) => relations.every((rel) => relationHolds(rel, board) === true);

/**
 * Partial consistency: does every step whose two end cells are BOTH known on both branches still
 * agree? This is the cheap prune the backtracking solver runs after each assignment - a relation
 * whose determined steps already clash can never hold.
 */
function relationConsistent(relation, board) {
  const n = relation.a.length;
  for (let i = 1; i < n; i += 1) {
    const a0 = board[relation.a[i - 1]];
    const a1 = board[relation.a[i]];
    const b0 = board[relation.b[i - 1]];
    const b1 = board[relation.b[i]];
    const aKnown = a0 != null && a1 != null;
    const bKnown = b0 != null && b1 != null;
    if (!aKnown && !bKnown) continue;
    const sa = aKnown ? sign(a1 - a0) : null;
    const sb = bKnown ? sign(b1 - b0) : null;
    if (sa !== null && sb !== null && !(relation.kind === 'same' ? sa === sb : sa === -sb)) return false;
  }
  return true;
}

const relationsConsistent = (relations, board) => relations.every((rel) => relationConsistent(rel, board));

/* --------------------- candidate relations of a tier --------------------- */

/**
 * Every pairing of two equal-length branch paths across the petals of a tier. `petalA === petalB`
 * with two different paths is allowed and yields an INTRA-petal relation (the two branches share
 * their spine cells - the "shared node" reasoning Hard is built on); different petals yield an
 * INTER-petal relation (candidates for the cross-petal chains Hell needs).
 *
 * "same" and "reverse" are symmetric - swapping the two branches yields the identical constraint -
 * so each unordered pairing is emitted exactly once (the canonical orientation). Without this, the
 * generator could pick a branch pair and its mirror image as two "different" relations.
 */
function candidateRelations(tier) {
  const names = G.branchPathNames(tier);
  const out = [];
  let seq = 0;
  for (let i = 0; i < names.length; i += 1) {
    for (let j = 0; j < names.length; j += 1) {
      const pa = names[i];
      const pb = names[j];
      const la = G.BRANCH_PATHS[tier][pa].length;
      const lb = G.BRANCH_PATHS[tier][pb].length;
      if (la !== lb) continue;
      for (let p = 0; p < G.PETALS; p += 1) {
        for (let q = 0; q < G.PETALS; q += 1) {
          if (p === q && pa === pb) continue; // a branch cannot echo itself
          if (`${pa}@${p}` > `${pb}@${q}`) continue; // emit the canonical orientation only
          const a = G.branchPathCells(tier, p, pa);
          const b = G.branchPathCells(tier, q, pb);
          const shared = a.filter((id) => b.includes(id)).length;
          out.push({
            key: `${pa}@P${p}|${pb}@P${q}`,
            seq: seq += 1,
            pathA: pa,
            pathB: pb,
            petalA: p,
            petalB: q,
            a,
            b,
            shared,
            crossPetal: p !== q,
          });
        }
      }
    }
  }
  return out;
}

/* --------------------- arc consistency over a relation --------------------- */

/**
 * Exact arc consistency for ONE relation: for each of the 2n cells, the values that can appear in
 * some full completion of the relation that respects every cell's current domain. A forward pass
 * marks the (valueA, valueB) pairs reachable from the start; a backward pass marks the pairs from
 * which the end is reachable; a pair survives only if both agree.
 *
 * Returns `{ a: [Set,...], b: [Set,...] }` - one set per cell, in branch order. An empty set means
 * the relation has no completion at all (the domains are contradictory).
 */
function relationFeasible(relation, domains) {
  const n = relation.a.length;
  const okStep = relation.kind === 'same' ? (sa, sb) => sa === sb : (sa, sb) => sa === -sb;
  const pairs = (i) => {
    const out = [];
    for (const va of domains[relation.a[i]]) for (const vb of domains[relation.b[i]]) out.push([va, vb]);
    return out;
  };

  const forward = new Array(n);
  forward[0] = pairs(0).map(([va, vb]) => ({ va, vb }));
  for (let i = 1; i < n; i += 1) {
    const prev = forward[i - 1];
    const cur = [];
    if (prev.length > 0) {
      for (const next of pairs(i)) {
        for (const p of prev) {
          if (okStep(sign(next[0] - p.va), sign(next[1] - p.vb))) { cur.push({ va: next[0], vb: next[1] }); break; }
        }
      }
    }
    forward[i] = cur;
  }

  const backward = new Array(n);
  backward[n - 1] = pairs(n - 1).map(([va, vb]) => ({ va, vb }));
  for (let i = n - 2; i >= 0; i -= 1) {
    const next = backward[i + 1];
    const cur = [];
    if (next.length > 0) {
      for (const prev of pairs(i)) {
        for (const q of next) {
          if (okStep(sign(q.va - prev[0]), sign(q.vb - prev[1]))) { cur.push({ va: prev[0], vb: prev[1] }); break; }
        }
      }
    }
    backward[i] = cur;
  }

  const keyOf = (p) => `${p.va},${p.vb}`;
  const a = [];
  const b = [];
  for (let i = 0; i < n; i += 1) {
    const fwdSet = new Set(forward[i].map(keyOf));
    const bwdSet = new Set(backward[i].map(keyOf));
    const sa = new Set();
    const sb = new Set();
    for (const p of forward[i]) {
      if (bwdSet.has(keyOf(p))) { sa.add(p.va); sb.add(p.vb); }
    }
    a.push(sa);
    b.push(sb);
  }
  return { a, b };
}

/** All cell ids a relation touches, deduplicated. */
const relationCells = (relation) => Array.from(new Set([...relation.a, ...relation.b]));

module.exports = {
  sign,
  signature,
  sameSigns,
  oppositeSigns,
  makeRelation,
  relationHolds,
  relationsHold,
  relationConsistent,
  relationsConsistent,
  candidateRelations,
  relationFeasible,
  relationCells,
};
