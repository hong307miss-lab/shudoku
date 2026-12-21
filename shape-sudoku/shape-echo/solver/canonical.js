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
 * Every rule of the variant is a fixed feature of the shape - slot groups, petal groups, diameters
 * and the six regions are all defined on the petals - so a dihedral move maps the whole rule set
 * onto itself and only the CLUES have to be transformed.
 *
 * WHAT IS DELIBERATELY *NOT* A SYMMETRY: relabelling the digits. 1..6 are not interchangeable: the
 * regions and diameters demand the exact values, and a player reading the clues differently would
 * not be facing the same puzzle. Only the identity is order-preserving on the fixed domain 1..6, so
 * digit relabelling is excluded on purpose.
 *
 * `canonicalSignature` is therefore the lexicographically smallest clue serialisation a puzzle takes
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

/** Serialise one already-transformed clue set in a fixed cell order. */
function serialize(tier, values) {
  return G.cellIds(tier)
    .filter((id) => values[id] != null)
    .map((id) => `${id}=${values[id]}`)
    .join(',');
}

/**
 * The canonical signature of a puzzle: the smallest serialisation over the 12 dihedral moves.
 * Equal signatures mean the two puzzles are symmetry images of each other (a rotation and/or a
 * reflection of the snowflake).
 */
function canonicalSignature(tier, puzzle = {}) {
  const givens = puzzle.givens || {};
  let best = null;
  for (const geom of GEOMETRIES) {
    const g = transformBoard(tier, givens, geom);
    const sig = serialize(tier, g);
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
  serialize,
  canonicalSignature,
  equivalenceKind,
};
