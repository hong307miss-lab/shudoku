'use strict';

/**
 * Shape Echo - the six-petal snowflake geometry.
 *
 * This module is the single source of truth for the variant's SHAPE. It is deliberately
 * independent of the production Kali's Sudoku code and of every other shape variant: nothing here
 * is required by, and nothing here imports, any runtime.
 *
 * The snowflake is built from SIX petals that are exact 60-degree rotations of one another. Each
 * petal is described ONCE (a list of nodes in "petal space", with a radius and an angle measured
 * from the petal's own axis) and the six petals are the same list rotated by 0, 60, 120, ... 300
 * degrees. That is what makes the flake strictly rotationally symmetric: petal p maps onto petal
 * p+1 by the rotation about the centre, so a node's "slot" is stable across petals.
 *
 * A node is one of:
 *   - a SPINE node  - on the petal axis (angle 0), walking outward from the centre;
 *   - a BRANCH node - off the axis on the left (negative angle) or right (positive angle) of the
 *                     axis, attached to a spine node. Branches are real, playable geometry: they
 *                     carry numbers and they are what the Echo relations are built on.
 *
 * Five fixed candidate structures ship (one per tier). The only thing that changes between tiers
 * is how many nodes a petal has and how the branches are laid out:
 *
 *   | tier     | cells/petal | total cells | structure                             |
 *   |----------|------------:|------------:|---------------------------------------|
 *   | beginner |           2 |          12 | spine(2)                              |
 *   | easy     |           3 |          18 | spine(3)                              |
 *   | medium   |           4 |          24 | spine(2) + branch pair on the tip     |
 *   | hard     |           7 |          42 | spine(3) + two nested branch pairs    |
 *   | hell     |           5 |          30 | spine(3) + branch pair on the tip     |
 *
 * Beginner and Easy are teaching shapes: a plain arm the player learns A/B on. Medium is the first
 * shape with real branches; Hell is the old 30-cell Hard (spine(3) + one branch pair). Hard (V3) is
 * the certified 42-cell shape: the arm walks out through THREE spine cells and carries TWO nested
 * branch pairs - a mid pair docked to the second spine node and an outer pair docked to the third -
 * so the petal holds SEVEN cells. That is more cells than the value domain (1..6), so on this tier
 * Rule B (same-petal all-different) is UNSATISFIABLE and is deliberately NOT part of the rule set:
 * Hard plays A / C / D only (see `hasRuleB`). The two full-length diameters still read SIX cells
 * each, i.e. every diameter is a complete 1..6.
 *
 * Every fillable node is drawn on a hexagonal pedestal, and the decorative crystals (the centre
 * flake and the sparkle ring) are a different, clearly non-editable shape. The auxiliary guide
 * lines only ever join nodes with the SAME slot id across the six petals - i.e. nodes in the same
 * topological layer - so a guide can never link two cells that are not rotational images of each
 * other.
 */

const PETALS = 6;
const PETAL_ANGLE = 360 / PETALS; // 60 degrees
const VALUES = [1, 2, 3, 4, 5, 6];

/** A stable drawing radius for each node, in "flake units". The renderer scales the whole flake. */
const TIER_ORDER = ['beginner', 'easy', 'medium', 'hard', 'hell'];

/**
 * The per-petal node layout of every tier, in petal space.
 * `slot` is the index a node keeps across all six petals (so `P2S1` and `P5S1` are the same
 * position in two different petals). `angle` is measured from the petal axis in degrees; negative
 * is the petal's left, positive is its right. `attach` is the slot of the spine node a branch
 * hangs off (null for spine nodes).
 */
const TIER_LAYOUT = {
  beginner: {
    perPetal: 2,
    nodes: [
      { slot: 0, kind: 'spine', layer: 1, radius: 1.05, angle: 0, attach: null, side: null },
      { slot: 1, kind: 'spine', layer: 2, radius: 2.05, angle: 0, attach: null, side: null },
    ],
  },
  easy: {
    perPetal: 3,
    nodes: [
      { slot: 0, kind: 'spine', layer: 1, radius: 1.00, angle: 0, attach: null, side: null },
      { slot: 1, kind: 'spine', layer: 2, radius: 1.75, angle: 0, attach: null, side: null },
      { slot: 2, kind: 'spine', layer: 3, radius: 2.50, angle: 0, attach: null, side: null },
    ],
  },
  medium: {
    perPetal: 4,
    nodes: [
      { slot: 0, kind: 'spine', layer: 1, radius: 1.15, angle: 0, attach: null, side: null },
      { slot: 1, kind: 'spine', layer: 2, radius: 2.60, angle: 0, attach: null, side: null },
      { slot: 2, kind: 'branch', layer: 2, radius: 1.95, angle: -16, attach: 1, side: 'L' },
      { slot: 3, kind: 'branch', layer: 2, radius: 1.95, angle: 16, attach: 1, side: 'R' },
    ],
  },
  hard: {
    // The certified 42-cell Hard (V3): spine(3) plus TWO nested branch pairs. The mid pair hangs off
    // the second spine node and the outer pair off the third, so the petal holds SEVEN cells (more
    // than 1..6) and Rule B cannot apply - Hard is A / C / D only.
    perPetal: 7,
    nodes: [
      { slot: 0, kind: 'spine', layer: 1, radius: 1.00, angle: 0, attach: null, side: null },
      { slot: 1, kind: 'spine', layer: 2, radius: 1.84, angle: 0, attach: null, side: null },
      { slot: 2, kind: 'spine', layer: 3, radius: 2.68, angle: 0, attach: null, side: null },
      { slot: 3, kind: 'branch', layer: 2, radius: 2.32, angle: -19, attach: 1, side: 'L' },
      { slot: 4, kind: 'branch', layer: 2, radius: 2.32, angle: 19, attach: 1, side: 'R' },
      { slot: 5, kind: 'branch', layer: 3, radius: 3.55, angle: -9.5, attach: 2, side: 'L' },
      { slot: 6, kind: 'branch', layer: 3, radius: 3.55, angle: 9.5, attach: 2, side: 'R' },
    ],
  },
  hell: {
    // The old 30-cell Hard, kept intact: spine(3) with one branch pair docked to the outer spine
    // node (the leaning twigs of the original design). A/ B / C / D all apply here.
    perPetal: 5,
    nodes: [
      { slot: 0, kind: 'spine', layer: 1, radius: 1.05, angle: 0, attach: null, side: null },
      { slot: 1, kind: 'spine', layer: 2, radius: 1.95, angle: 0, attach: null, side: null },
      { slot: 2, kind: 'spine', layer: 3, radius: 2.85, angle: 0, attach: null, side: null },
      { slot: 3, kind: 'branch', layer: 2, radius: 2.42, angle: -17, attach: 2, side: 'L' },
      { slot: 4, kind: 'branch', layer: 2, radius: 2.42, angle: 17, attach: 2, side: 'R' },
    ],
  },
};

/**
 * The named branch PATHS of every tier, as ordered slot sequences inside one petal. A path always
 * walks outward along a branch (or the spine), so it is a real, connected stretch of the arm.
 * These are the units the Echo relations pair up - an Echo compares one directed path with another.
 */
const BRANCH_PATHS = {
  beginner: { spine: [0, 1] },
  easy: { spine: [0, 1, 2] },
  medium: { spine: [0, 1], left: [1, 2], right: [1, 3] },
  hard: {
    spine: [0, 1, 2],
    leftIn: [1, 3],
    rightIn: [1, 4],
    leftOut: [2, 5],
    rightOut: [2, 6],
  },
  hell: { spine: [0, 1, 2], left: [1, 2, 3], right: [1, 2, 4] },
};

/**
 * The decorative crystals, in flake units. They are drawn, never filled, and never clickable.
 * `sparkleRing.count` is now the six-fold petal count: the renderer places one tiny sparkle at each
 * petal's branch tip rather than a closed ring, so the decoration follows the snowflake's SIX arms
 * instead of drawing a wheel-like rim.
 */
const DECORATIONS = {
  center: { id: 'center', radius: 0.42 },
  sparkleRing: { id: 'sparkleRing', radius: 3.05, count: 6 },
};

/**
 * Rule D - the overlapping crystal REGIONS, defined on stable cell ids (never screen coordinates).
 *
 * The player sees six (or, on the teaching boards, two/three) coloured regions; every region holds
 * exactly six DISTINCT fillable cells, and those six cells must read 1..6 exactly once. A region
 * spans a real stretch of the snowflake - one arm together with the twigs that the two neighbouring
 * arms lean in with - so the regions OVERLAP: a shared cell belongs to every region that contains it
 * and is therefore bound by all of their 1..6 constraints at once.
 *
 * Because the petals are a rotation of one another, a region is described once ("which of this
 * petal's slots belong to the region, and which slots to borrow from the neighbouring petals") and
 * then rotated to the six petals. The layout differs per tier on purpose - the arms no longer have
 * the same geometry - so the region index of one tier is NEVER reused by another:
 *
 *   beginner : two half-flakes (petals 0-2 and 3-5); no overlap, a gentle first taste of "six cells,
 *              one of each".
 *   easy     : three thirds (petals 0-1, 2-3, 4-5); still no overlap.
 *   medium   : the arm itself (its two spine cells and its two tip twigs) plus the two twigs the
 *              neighbouring arms lean in with -> six cells, overlapping its neighbours by two.
 *   hard     : the petal's own six outer cells (S1..S6) - S0, the innermost spine cell, lies
 *              OUTSIDE every region. No borrowing, so the six 42-cell regions do NOT overlap: each
 *              is a single petal wedge, which is what keeps the 7-cell arm readable.
 *   hell     : the arm without its innermost root cell (S0) plus both neighbours' leaning twigs.
 */
const REGION_SPEC = {
  beginner: { mode: 'block', blocks: [[0, 1, 2], [3, 4, 5]] },
  easy: { mode: 'block', blocks: [[0, 1], [2, 3], [4, 5]] },
  medium: { mode: 'fan', keep: [0, 1, 2, 3], borrow: [{ d: -1, s: 3 }, { d: 1, s: 2 }] },
  hard: { mode: 'fan', keep: [1, 2, 3, 4, 5, 6], borrow: [] },
  hell: { mode: 'fan', keep: [1, 2, 3, 4], borrow: [{ d: 1, s: 3 }, { d: -1, s: 4 }] },
};

const mod = (a, n) => ((a % n) + n) % n;

const cellId = (petal, slot) => `P${petal}S${slot}`;
const parseCell = (id) => {
  const m = /^P(\d)S(\d)$/.exec(id);
  if (!m) return null;
  return { petal: Number(m[1]), slot: Number(m[2]) };
};

/** The petal-space node definition of a tier, or null for an unknown name. */
function tierLayout(tier) {
  return TIER_LAYOUT[tier] || null;
}

function tierExists(tier) {
  return Object.prototype.hasOwnProperty.call(TIER_LAYOUT, tier);
}

/** Every fillable cell id of a tier, in petal-major, slot-minor order (P0S0, P0S1, ... P5S(k-1)). */
function cellIds(tier) {
  const layout = tierLayout(tier);
  if (!layout) return [];
  const ids = [];
  for (let p = 0; p < PETALS; p += 1) {
    for (let s = 0; s < layout.perPetal; s += 1) ids.push(cellId(p, s));
  }
  return ids;
}

/** The cell ids of one petal, slots in order. */
function petalCellIds(tier, petal) {
  const layout = tierLayout(tier);
  return layout ? layout.nodes.map((node) => cellId(petal, node.slot)) : [];
}

/** How many slots (cells) one petal holds. */
function perPetal(tier) {
  const layout = tierLayout(tier);
  return layout ? layout.perPetal : 0;
}

/** Total fillable cells of a tier. */
function cellCount(tier) {
  return perPetal(tier) * PETALS;
}

/**
 * Does Rule B (same petal, no repeat) apply on this tier? Rule B asks a petal's cells to be pairwise
 * distinct, which only makes sense while a petal holds AT MOST one value per member of the domain
 * (1..6). The 42-cell Hard shape holds SEVEN cells per petal, so a repeat is unavoidable and Rule B
 * is unsatisfiable there: Hard plays A / C / D only. Every other tier (2..6 cells per petal) keeps B.
 */
function hasRuleB(tier) {
  const n = perPetal(tier);
  return n > 0 && n <= VALUES.length;
}

/** The node definition of a slot inside a petal (petal independent). */
function nodeOfSlot(tier, slot) {
  const layout = tierLayout(tier);
  if (!layout) return null;
  return layout.nodes.find((node) => node.slot === slot) || null;
}

/**
 * The absolute polar angle (degrees, clockwise from straight up) and radius of a cell, in flake
 * units. Petal p sits at p * 60 degrees and a node is offset from its petal axis by its own angle.
 */
function polarOfCell(tier, id) {
  const parsed = parseCell(id);
  if (!parsed) return null;
  const node = nodeOfSlot(tier, parsed.slot);
  if (!node) return null;
  return { angleDeg: parsed.petal * PETAL_ANGLE + node.angle, radius: node.radius };
}

/** Cartesian position in flake units, y up-is-negative (SVG convention). */
function positionOfCell(tier, id) {
  const polar = polarOfCell(tier, id);
  if (!polar) return null;
  const theta = (polar.angleDeg * Math.PI) / 180;
  return { x: Math.sin(theta) * polar.radius, y: -Math.cos(theta) * polar.radius, radius: polar.radius, angleDeg: polar.angleDeg };
}

/** All cell ids grouped by slot: `slotGroups[s]` is the six rotationally corresponding cells. */
function slotGroups(tier) {
  const groups = [];
  for (let s = 0; s < perPetal(tier); s += 1) {
    groups.push(Array.from({ length: PETALS }, (_, p) => cellId(p, s)));
  }
  return groups;
}

/**
 * The auxiliary guide lines: for every slot, the hexagon that joins its six cells in petal order
 * (0-1-2-3-4-5-0). Because a slot's six cells are exact rotations of each other, every guide edge
 * stays inside one topological layer - a guide never links two cells of different slots.
 */
function ringGuides(tier) {
  const edges = [];
  for (const group of slotGroups(tier)) {
    for (let i = 0; i < PETALS; i += 1) {
      edges.push([group[i], group[(i + 1) % PETALS]]);
    }
  }
  return edges;
}

/* ------------------------------ diameters (Rule C) ------------------------------ */

/**
 * The three DIAMETERS of the flake, as opposite petal pairs: a diameter is the straight line
 * through the centre that joins one petal's axis to the axis of the petal 180 degrees away
 * (petal p with petal p+3). Only a spine node lies ON a petal axis, so only the SPINE cells are
 * part of a diameter - a side branch is off the axis and is deliberately NOT swept into it.
 *
 * Rule C reads a diameter as its fillable spine cells: they must be pairwise distinct. Two spine
 * cells per petal (Beginner / Medium) make a four-cell diameter; three (Easy / Hard / Hell) make a
 * six-cell diameter, which because the value domain is exactly 1..6 must be a full 1..6. Every one
 * of the three-spine tiers is deliberately built so all three diameters are complete 1..6.
 */
const DIAMETER_PAIRS = [[0, 3], [1, 4], [2, 5]];

/** The slots whose nodes sit ON the petal axis (the spine), nearest the centre first. */
function spineSlots(tier) {
  const layout = tierLayout(tier);
  if (!layout) return [];
  return layout.nodes
    .filter((node) => node.kind === 'spine')
    .sort((a, b) => a.radius - b.radius)
    .map((node) => node.slot);
}

/** The three diameters of a tier, each naming its opposite petals and its ordered cell ids. */
function diameterSpecs(tier) {
  const slots = spineSlots(tier);
  if (slots.length === 0) return [];
  return DIAMETER_PAIRS.map(([a, b], index) => ({
    index,
    petals: [a, b],
    slots,
    // tip-to-tip: the first petal from the outside in, then the opposite petal from the centre out,
    // so a renderer can lay the axis down as one polyline.
    cells: [
      ...slots.slice().reverse().map((s) => cellId(a, s)),
      ...slots.map((s) => cellId(b, s)),
    ],
  }));
}

/** The cell-id sets of the three diameters - the groups Rule C is checked over. */
function diameterGroups(tier) {
  return diameterSpecs(tier).map((spec) => spec.cells);
}

/* ------------------------------ regions (Rule D) ------------------------------ */

/**
 * The regions of a tier, each a list of six distinct cell ids. Rotated from REGION_SPEC so every
 * petal carries one region (or, on the teaching boards, so the flake is cut into two/three bands).
 */
function regionGroups(tier) {
  const spec = REGION_SPEC[tier];
  if (!spec) return [];
  if (spec.mode === 'block') {
    return spec.blocks.map((petals) => petals.flatMap((p) => petalCellIds(tier, p)));
  }
  const out = [];
  for (let p = 0; p < PETALS; p += 1) {
    const set = new Set(
      petalCellIds(tier, p).filter((id) => spec.keep.includes(Number(id.slice(id.indexOf('S') + 1)))),
    );
    for (const b of spec.borrow) set.add(cellId(mod(p + b.d, PETALS), b.s));
    out.push([...set]);
  }
  return out;
}

/** The regions of a tier as `{ index, id, labelKey, cells }` - what the UI labels and highlights. */
function regionSpecs(tier) {
  return regionGroups(tier).map((cells, index) => ({
    index,
    id: `R${index + 1}`,
    labelKey: `region.${index + 1}`,
    cells,
  }));
}

/** cell id -> the sorted region indices it belongs to (shared cells list more than one). */
function regionOfCell(tier) {
  const groups = regionGroups(tier);
  const map = {};
  for (const id of cellIds(tier)) map[id] = [];
  groups.forEach((cells, index) => {
    for (const c of cells) {
      if (!map[c]) map[c] = [];
      if (!map[c].includes(index)) map[c].push(index);
    }
  });
  for (const id of Object.keys(map)) map[id].sort((a, b) => a - b);
  return map;
}

/** The region indices that contain `cell`, or [] when the cell lies outside every region. */
const regionsOfCell = (tier, cell) => regionOfCell(tier)[cell] || [];

/** The branch paths of a tier, resolved into concrete ordered cell-id lists per petal. */
function branchPathCells(tier, petal, pathName) {
  const paths = BRANCH_PATHS[tier];
  if (!paths || !paths[pathName]) return null;
  return paths[pathName].map((slot) => cellId(petal, slot));
}

/** Names of the branch paths a tier offers. */
function branchPathNames(tier) {
  return Object.keys(BRANCH_PATHS[tier] || {});
}

/**
 * The green light for a solver: does `board` (a complete or partial map of cell -> value) respect
 * rotation? It is a convenience only - the maths does not need it, but the renderer uses it to
 * assert that the six petals really are rotations of one another.
 */
function rotationallySymmetric(tier, nodePositions) {
  const ids = cellIds(tier);
  const eps = 1e-9;
  for (const id of ids) {
    const parsed = parseCell(id);
    const next = cellId((parsed.petal + 1) % PETALS, parsed.slot);
    const a = nodePositions[id];
    const b = nodePositions[next];
    if (!a || !b) continue;
    const ra = Math.hypot(a.x, a.y);
    const rb = Math.hypot(b.x, b.y);
    if (Math.abs(ra - rb) > eps) return false;
  }
  return true;
}

module.exports = {
  PETALS,
  PETAL_ANGLE,
  VALUES,
  TIER_ORDER,
  TIER_LAYOUT,
  BRANCH_PATHS,
  DECORATIONS,
  cellId,
  parseCell,
  tierLayout,
  tierExists,
  cellIds,
  petalCellIds,
  perPetal,
  cellCount,
  hasRuleB,
  nodeOfSlot,
  polarOfCell,
  positionOfCell,
  slotGroups,
  ringGuides,
  DIAMETER_PAIRS,
  spineSlots,
  diameterSpecs,
  diameterGroups,
  REGION_SPEC,
  regionGroups,
  regionSpecs,
  regionOfCell,
  regionsOfCell,
  branchPathCells,
  branchPathNames,
  rotationallySymmetric,
};
