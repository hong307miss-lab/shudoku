'use strict';

/**
 * Shape Echo - the canonical form of a puzzle, and the equivalence used by strict dedup.
 *
 * Two puzzles are the SAME PUZZLE for a player when one is a symmetry image of the other: a player
 * who solved the left can solve the right immediately, so issuing both on different days would be a
 * silent repeat. Shape Echo's symmetries are exactly the ones the snowflake itself has:
 *
 *   - SIX ROTATIONS   - rotating the flake by k*60 degrees maps petal p onto petal p+k and keeps
 *                       every slot (a branch stays the same branch, one petal over);
 *   - SIX REFLECTIONS - mirroring the flake maps petal p onto petal -p and swaps each off-axis
 *                       slot with its mirror slot (radius kept, angle negated); a spine slot maps
 *                       to itself. Rotations and reflections together are the 12 dihedral moves.
 *
 * An Echo relation is a DIRECTED constraint, and two writings of one relation mean the same thing:
 * swapping the two branches (the constraint is symmetric) and reversing BOTH branches (both step
 * signatures negate, so a `same` relation stays `same` and a `reverse` stays `reverse`). A
 * canonical relation is the smallest of those four writings, so a mirrored or branch-swapped
 * relation is recognised as identical rather than counted twice.
 *
 * WHAT IS DELIBERATELY *NOT* A SYMMETRY: relabelling the digits. The base rules A/B survive a digit
 * permutation, but the Echo rules do not - think of 2->5 (up) and 1->4 (up) under the swap 1<->6,
 * 2<->5: the branches become 5->2 (down) and 6->1 (down), still `same`, but 2->5 vs 6->3 (a
 * `reverse`) becomes 5->2 vs 1->6 (both down) - a `same`. Only the identity is order-preserving on
 * the fixed domain 1..6, so digit relabelling is excluded on purpose.
 *
 * `canonicalSignature` is therefore the lexicographically smallest serialisation a puzzle takes
 * over those 12 moves, which makes it a stable, order-independent key for a dedup set.
 */

const G = require('./geometry.js');

const EPS = 1e-9;

/** slot -> its mirror slot (same radius, negated angle). A spine slot maps to itself. */
function slotMirror(tier) {
  const layout = G.tierLayout(tier);
  const out = {};
  if (!layout) return out;
  for (const node of layout.nodes) {
    const mirror = layout.nodes.find(
      (other) => Math.abs(other.radius - node.radius) < EPS && Math.abs(other.angle + node.angle) < EPS,
    );
    out[node.slot] = mirror ? mirror.slot : node.slot;
  }
  return out;
}

const MIRROR_CACHE = {};
function mirrorOf(tier) {
  if (!MIRROR_CACHE[tier]) MIRROR_CACHE[tier] = slotMirror(tier);
  return MIRROR_CACHE[tier];
}

/** The 12 dihedral moves of a hexagon: six rotations, each with and without a reflection. */
const GEOMETRIES = [];
for (let rotate = 0; rotate < G.PETALS; rotate += 1) {
  GEOMETRIES.push({ rotate, reflect: false });
  GEOMETRIES.push({ rotate, reflect: true });
}

/** Apply one dihedral move to a single cell id. */
function transformCell(tier, id, rotate, reflect) {
  const parsed = G.parseCell(id);
  if (!parsed) return id;
  const mirror = mirrorOf(tier);
  let petal = reflect ? (G.PETALS - parsed.petal) % G.PETALS : parsed.petal;
  const slot = reflect ? mirror[parsed.slot] : parsed.slot;
  petal = (petal + rotate) % G.PETALS;
  return G.cellId(petal, slot);
}

function transformBoard(tier, values, geom) {
  const out = {};
  for (const id of G.cellIds(tier)) {
    out[transformCell(tier, id, geom.rotate, geom.reflect)] = values[id] == null ? null : values[id];
  }
  return out;
}

function transformRelations(tier, relations, geom) {
  return relations.map((rel) => ({
    kind: rel.kind,
    a: rel.a.map((id) => transformCell(tier, id, geom.rotate, geom.reflect)),
    b: rel.b.map((id) => transformCell(tier, id, geom.rotate, geom.reflect)),
  }));
}

/** The smallest of the four equal-meaning writings of one relation. */
function canonicalRelation(rel) {
  const rev = (list) => list.slice().reverse();
  const forms = [
    [rel.a, rel.b],
    [rel.b, rel.a],
    [rev(rel.a), rev(rel.b)],
    [rev(rel.b), rev(rel.a)],
  ];
  return forms
    .map(([a, b]) => `${rel.kind}:${a.join('>')}|${b.join('>')}`)
    .sort()[0];
}

/** Serialise one already-transformed (givens, relations) pair in a fixed cell order. */
function serialize(tier, values, relations) {
  const clues = G.cellIds(tier)
    .filter((id) => values[id] != null)
    .map((id) => `${id}=${values[id]}`)
    .join(',');
  const rels = relations.map(canonicalRelation).sort().join(';');
  return `${clues}|${rels}`;
}

/**
 * The canonical signature of a puzzle: the smallest serialisation over the 12 dihedral moves.
 * Equal signatures mean the two puzzles are symmetry images of each other (rotation, reflection,
 * and/or a branch-swap / branch-reversal of the Echo relations).
 */
function canonicalSignature(tier, puzzle = {}) {
  const givens = puzzle.givens || {};
  const relations = puzzle.relations || [];
  let best = null;
  for (const geom of GEOMETRIES) {
    const g = transformBoard(tier, givens, geom);
    const r = transformRelations(tier, relations, geom);
    const sig = serialize(tier, g, r);
    if (best === null || sig < best) best = sig;
  }
  return best;
}

/** The name of the equivalence between two puzzles, or null when they are genuinely different. */
function equivalenceKind(tier, a, b) {
  return canonicalSignature(tier, a) === canonicalSignature(tier, b) ? 'dihedral' : null;
}

module.exports = {
  GEOMETRIES,
  slotMirror,
  transformCell,
  transformBoard,
  transformRelations,
  canonicalRelation,
  serialize,
  canonicalSignature,
  equivalenceKind,
};
