'use strict';

/**
 * Shape Echo — the snowflake renderer.
 *
 * Turns the tier geometry into an SVG. The six petals are the same petal definition rotated
 * 0/60/.../300 degrees, so the picture is exactly the rotationally symmetric shape the maths uses.
 * Every fillable cell is a hexagonal pedestal. Around them the flake grows a DENDRITIC crystal —
 * main points, side twigs and their finer barbs, all drawn along the six real petal axes — plus a
 * small faceted centre. That ornament is DECORATION: thin, translucent plain strokes, never a
 * hexagon and never clickable, so a crystal twig can never be mistaken for a number cell. There is
 * deliberately no closed hexagonal rim and no centre spokes, so the flake reads as a snowflake
 * rather than a wheel.
 *
 * Two clearly separated views:
 *   FLAKE — plain solving. Selecting a cell lights its same-layer (slot), same-petal and
 *           same-diameter partners; the three diameter axes are drawn faintly and only the
 *           selected cell's axis brightens. No Echo strokes at all.
 *   ECHO  — one picked relation is spotlighted: its two branches, their rise/fall arrows and their
 *           endpoint rings, with everything else dimmed.
 * The two never light up together, which is what keeps the 36-cell Hell board readable.
 *
 * Every class is `se-` prefixed so the stylesheet can be scoped and can never leak into — or be hit
 * by — the Classic board and Shape Shift that share the document.
 */
(function (global) {
  'use strict';

  const SVGNS = 'http://www.w3.org/2000/svg';
  const HEX_R = 0.33;
  const VIEW = 3.5;

  const el = (name, attrs = {}, text) => {
    const node = document.createElementNS(SVGNS, name);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (text != null) node.textContent = text;
    return node;
  };

  const rad = (deg) => (deg * Math.PI) / 180;

  /** Positions and skeleton of one tier, in flake units. */
  function buildLayout(meta, tier) {
    const spec = meta.geometry[tier];
    const positions = {};
    for (let p = 0; p < meta.petals; p += 1) {
      for (const n of spec.layout) {
        const theta = rad(p * meta.petalAngle + n.angle);
        positions[`P${p}S${n.slot}`] = { x: Math.sin(theta) * n.radius, y: -Math.cos(theta) * n.radius };
      }
    }
    // The decorative dendrite. Its six boles are the "arms" and its side twigs the "twigs" the win
    // sequence sweeps outward, so what the player watches grow is exactly the crystal drawn under
    // the board: six thin fronds meeting at a small centre crystal, never centre spokes and never a
    // closed rim.
    //
    // Hell uses the CELL-ALIGNED arm instead: the same six boles, but its twigs are no longer
    // free-hand ornament — they are the real branch cells growing off the arm (see skeletonDecoration),
    // which is what makes the 36-cell board readable.
    const crystal = SKELETON_TIERS.has(tier) ? skeletonDecoration(spec, tier) : crystalDecoration(spec, tier);
    // The three diameter axes, each the tip-to-tip polyline of one opposite petal pair.
    const axes = (spec.diameters || []).map((d) => ({
      index: d.index,
      cells: d.cells.slice(),
      points: d.cells.map((id) => positions[id]).filter(Boolean),
    }));
    return {
      tier,
      spec,
      positions,
      crystal,
      axes,
      arms: crystal.boles,
      twigs: crystal.twigs,
      stems: crystal.stems || [],
      bones: crystal.bones || [],
    };
  }

  const hexPoints = (cx, cy, r) => {
    const pts = [];
    for (let k = 0; k < 6; k += 1) {
      const a = rad(60 * k - 90);
      pts.push(`${(cx + r * Math.cos(a)).toFixed(4)},${(cy + r * Math.sin(a)).toFixed(4)}`);
    }
    return pts.join(' ');
  };

  const pathOf = (points) => points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(4)} ${p.y.toFixed(4)}`).join(' ');

  /* --------------------------- decorative crystal --------------------------- */

  /**
   * The dendritic ornament of a tier, in flake units. Six fronds grow along the six real petal axes:
   * each is a slender crystal bole (so the arm reads as a BRANCH, never a spoke) carrying pairs of
   * side twigs that lean OUTWARD, and the harder tiers add a finer, wider second layer. There is no
   * closed ring here and no hub — six feathered arms with a sharp point, which is what makes the
   * silhouette a snowflake instead of a wheel.
   *
   * Per-tier knobs (radii run along the bole, from CENTRE_R0 out to R + tip):
   *   layers  each is one dendrite tier. `f` are the fractions ALONG THE BOLE where that tier's
   *           side-twig pairs grow, `spread` is how far off the axis they lean (degrees, outward),
   *           `lenF` is a fraction of the tier's spine radius R. The first layer is the main
   *           pair-set; extra layers are the finer second-level branches of the harder tiers;
   *   tip     how far the arm's point reaches past the outermost spine node.
   *
   * Every `spread` leans outward toward its own petal's tip and never crosses into a neighbouring
   * petal. Everything here is DECORATION ONLY: it carries no number and never takes a click, so a
   * crystal twig can never be mistaken for a fillable cell.
   */
  const CRYSTAL = {
    beginner: { tip: 0.24, layers: [{ spread: 40, lenF: 0.20, f: [0.34, 0.66, 0.90] }] },
    easy:     { tip: 0.28, layers: [{ spread: 40, lenF: 0.20, f: [0.26, 0.50, 0.74, 0.92] }] },
    medium:   { tip: 0.28, layers: [{ spread: 38, lenF: 0.16, f: [0.20, 0.34, 0.54, 0.74, 0.90] }] },
    hard:     { tip: 0.30, layers: [
      { spread: 38, lenF: 0.16, f: [0.20, 0.44, 0.56, 0.66, 0.82, 0.92] },
      { spread: 26, lenF: 0.08, f: [0.32, 0.50, 0.74] },
    ] },
    hell:     { tip: 0.32, layers: [
      { spread: 38, lenF: 0.16, f: [0.18, 0.44, 0.56, 0.66, 0.80, 0.92] },
      { spread: 26, lenF: 0.08, f: [0.30, 0.52, 0.72, 0.86] },
    ] },
  };

  /** Where a bole leaves the centre crystal (just past the centre plate). */
  const CENTRE_R0 = 0.52;

  /**
   * The tiers whose dendrite is CELL-ALIGNED instead of free-hand (see skeletonDecoration). Only
   * Hell: at 36 cells the free-hand ornament is more noise than signal, so its twigs become the real
   * branch cells and the arm becomes one explicit, continuous main line.
   */
  const SKELETON_TIERS = new Set(['hell']);

  /** How far a branch twig leaves the arm inboard of its cell, and how far it runs on past it. */
  const BONE_BACK = 0.45;
  const BONE_EXT = 0.50;

  /**
   * The dendritic crystal of a tier, as plain polyline data so BOTH the static picture and the win
   * animation can draw the very same fronds:
   *   slivers  six tapered filled polygons - the crystal boles of the static SVG. A filled sliver
   *            reads as a BRANCH, where a plain line would read as a wheel spoke;
   *   boles    the six centre polylines of those same boles - the win sequence sweeps these outward;
   *   cores    six fine lines at the tips;
   *   barbs    the main side twigs and `spurs` the finer second-level ones (each a [root, tip]);
   *   sparkles six tiny glints, one at each tip, so the sheen follows the six arms, not a rim.
   */
  function crystalDecoration(spec, tier) {
    const K = CRYSTAL[tier] || CRYSTAL.medium;
    const spineR = spec.layout.filter((n) => n.kind === 'spine').map((n) => n.radius).sort((a, b) => a - b);
    const R = spineR[spineR.length - 1] || 1.75;
    const R0 = CENTRE_R0;
    const RT = R + K.tip;  // the arm's sharp point

    const slivers = [];
    const boles = [];
    const cores = [];
    const barbs = [];
    const spurs = [];
    const twigs = [];
    const sparkles = [];

    const polar = (deg, radius) => {
      const a = rad(deg);
      return { x: Math.sin(a) * radius, y: -Math.cos(a) * radius };
    };
    const step = (origin, deg, len) => {
      const a = rad(deg);
      return { x: origin.x + Math.sin(a) * len, y: origin.y - Math.cos(a) * len };
    };

    for (let p = 0; p < 6; p += 1) {
      const axis = p * 60;
      const a = rad(axis);
      const perpX = Math.cos(a);
      const perpY = Math.sin(a);

      // The bole: a slender crystal arm tapering from a soft base to a sharp point.
      const ts = [0, 0.3, 0.62, 1];
      const left = [];
      const right = [];
      const centre = [];
      for (const t of ts) {
        const r = R0 + (RT - R0) * t;
        const hw = 0.030 * (1 - 0.9 * t);
        const c = polar(axis, r);
        centre.push(c);
        left.push({ x: c.x + perpX * hw, y: c.y + perpY * hw });
        right.push({ x: c.x - perpX * hw, y: c.y - perpY * hw });
      }
      slivers.push([...left, ...right.reverse()]);
      boles.push(centre);

      cores.push([polar(axis, R0 + (RT - R0) * 0.86), polar(axis, RT)]);
      sparkles.push(polar(axis, RT));

      // Side twigs, leaning outward in layered pairs. The second layer leans wider and shorter, the
      // fine second-level branch of a dendrite; both always lean toward this petal's own tip. They
      // are kept per petal so the win sequence can grow one frond at a time.
      const petalTwigs = [];
      K.layers.forEach((layer, li) => {
        for (const f of layer.f) {
          const root = polar(axis, R0 + (RT - R0) * f);
          const len = R * layer.lenF;
          for (const side of [-1, 1]) {
            const tip = step(root, axis + side * layer.spread, len);
            const seg = [root, tip];
            (li === 0 ? barbs : spurs).push(seg);
            petalTwigs.push(seg);
          }
        }
      });
      twigs.push(...petalTwigs);
    }
    return { slivers, boles, cores, barbs, spurs, twigs, sparkles };
  }

  /**
   * Hell's CELL-ALIGNED arm. Same six boles as the generic dendrite, but the side twigs are not
   * free-hand: each one is drawn THROUGH a real branch cell, so the picture and the maths agree on
   * which cell hangs off which arm. That is the whole point of Hell's redesign —
   *   * the stem (bole + its full-length core line) is ONE continuous main arm running from the
   *     centre crystal straight out through both spine cells, so the six main branches are
   *     unmistakable and the outer cells read as the arm's own nodes rather than as a ring;
   *   * every branch cell gets a twig that leaves the arm inboard of the cell, runs through it and
   *     pokes a little past it, so a branch cell visibly grows off the arm;
   *   * with no free-hand barbs left there is nothing ornamental left to be confused with a cell.
   *
   * The arm only crosses a spine node where it docks into it: `buildStatic` masks the whole crystal
   * against the cell hexes, so no skeleton line ever runs under a number.
   *
   * `stems` and `bones` are what `buildStatic` tags with `data-petal` / `data-cell` so a selection
   * can light the arm (and the twig) the selected cell really belongs to.
   */
  function skeletonDecoration(spec, tier) {
    const K = CRYSTAL[tier] || CRYSTAL.medium;
    const spineR = spec.layout.filter((n) => n.kind === 'spine').map((n) => n.radius).sort((a, b) => a - b);
    const R = spineR[spineR.length - 1] || 1.75;
    const R0 = CENTRE_R0;
    const RT = R + K.tip;
    const branches = spec.layout.filter((n) => n.kind === 'branch');

    const polar = (deg, radius) => {
      const a = rad(deg);
      return { x: Math.sin(a) * radius, y: -Math.cos(a) * radius };
    };

    const slivers = [];
    const boles = [];
    const cores = [];
    const twigs = [];
    const sparkles = [];
    const stems = [];
    const bones = [];

    for (let p = 0; p < 6; p += 1) {
      const axis = p * 60;
      const a = rad(axis);
      const perpX = Math.cos(a);
      const perpY = Math.sin(a);

      // The main arm: the same slender tapered bole as every other tier, so an arm is still a
      // BRANCH and never a spoke.
      const ts = [0, 0.3, 0.62, 1];
      const left = [];
      const right = [];
      const centre = [];
      for (const t of ts) {
        const r = R0 + (RT - R0) * t;
        const hw = 0.030 * (1 - 0.9 * t);
        const c = polar(axis, r);
        centre.push(c);
        left.push({ x: c.x + perpX * hw, y: c.y + perpY * hw });
        right.push({ x: c.x - perpX * hw, y: c.y - perpY * hw });
      }
      slivers.push([...left, ...right.reverse()]);
      boles.push(centre);
      // The arm's own ice line: ONE continuous stroke from the centre crystal out past the last
      // spine cell, so all six main branches read as six unbroken arms. `buildStatic` masks it
      // against the cell hexes, so it docks INTO each spine node instead of crossing its number.
      cores.push([polar(axis, R0), polar(axis, RT)]);
      sparkles.push(polar(axis, RT));
      stems.push({ petal: p });

      // One twig per real branch cell: leave the arm inboard of the cell, run through it, a little on.
      for (const n of branches) {
        const cell = polar(axis + n.angle, n.radius);
        const root = polar(axis, Math.max(R0 + 0.10, n.radius - BONE_BACK));
        const dx = cell.x - root.x;
        const dy = cell.y - root.y;
        const len = Math.hypot(dx, dy) || 1;
        const tip = { x: cell.x + (dx / len) * BONE_EXT, y: cell.y + (dy / len) * BONE_EXT };
        const seg = [root, tip];
        // Keep the twigs petal-grouped (four per petal, in slot order) so the win sequence can still
        // feather them out one frond at a time.
        twigs.push(seg);
        bones.push({ petal: p, cell: `P${p}S${n.slot}`, seg });
      }
    }
    return { slivers, boles, cores, barbs: [], spurs: [], twigs, sparkles, stems, bones };
  }

  /* --------------------------- static scene (per tier) --------------------------- */

  function buildStatic(svg, meta, layout) {
    svg.innerHTML = '';
    svg.setAttribute('viewBox', `${-VIEW} ${-VIEW} ${VIEW * 2} ${VIEW * 2}`);

    const defs = el('defs');
    for (const [id, cls] of [['se-arrow-a', 'se-echoArrowA'], ['se-arrow-b', 'se-echoArrowB']]) {
      const marker = el('marker', {
        id, viewBox: '0 0 10 10', refX: '9.5', refY: '5',
        markerWidth: '0.36', markerHeight: '0.36',
        orient: 'auto', markerUnits: 'userSpaceOnUse',
      });
      marker.appendChild(el('path', { d: 'M0,0 L10,5 L0,10 Z', class: cls }));
      defs.appendChild(marker);
    }
    svg.appendChild(defs);

    // The dendritic crystal, drawn first so the playable cells always sit above it. Its boles are
    // slender tapered slivers (so an arm reads as a branch, never a spoke) and every twig is a thin
    // plain line, so a crystal twig can never be mistaken for a hexagonal number cell. There is
    // deliberately no closed rim and no centre hub, so the flake reads as a snowflake, not a wheel.
    //
    // Hell draws the CELL-ALIGNED skeleton instead (see skeletonDecoration): the arm is one
    // continuous ice line and every twig is a real branch cell. Both are masked against the cell
    // hexes below, and both carry `data-petal` / `data-cell` so a selection can light the arm it
    // belongs to and the twig that hangs off it.
    const crystal = layout.crystal;
    const cellAligned = layout.stems.length > 0;
    const gCrystal = el('g', { class: 'se-crystal' });
    if (cellAligned) gCrystal.setAttribute('mask', 'url(#se-cell-mask)');
    crystal.slivers.forEach((poly, i) => {
      const attrs = { class: 'se-crystal-arm', d: `${pathOf(poly)} Z` };
      if (cellAligned) attrs['data-petal'] = String(layout.stems[i].petal);
      gCrystal.appendChild(el('path', attrs));
    });
    crystal.cores.forEach((seg, i) => {
      const attrs = { class: cellAligned ? 'se-crystal-core se-arm-line' : 'se-crystal-core', d: pathOf(seg) };
      if (cellAligned) attrs['data-petal'] = String(layout.stems[i].petal);
      gCrystal.appendChild(el('path', attrs));
    });
    for (const seg of crystal.barbs) gCrystal.appendChild(el('path', { class: 'se-crystal-barb', d: pathOf(seg) }));
    for (const seg of crystal.spurs) gCrystal.appendChild(el('path', { class: 'se-crystal-spur', d: pathOf(seg) }));
    for (const bone of crystal.bones || []) {
      gCrystal.appendChild(el('path', {
        class: 'se-crystal-bone', 'data-cell': bone.cell, 'data-petal': String(bone.petal), d: pathOf(bone.seg),
      }));
    }
    svg.appendChild(gCrystal);

    // The mask that keeps the skeleton out of the numbers: white everywhere, a small black hexagon
    // over every fillable cell, so arm and twig dock INTO a node's edge instead of running under it.
    // Only the cell-aligned tiers need it; the free-hand dendrite never crosses a cell anyway.
    if (cellAligned) {
      const mask = el('mask', {
        id: 'se-cell-mask', maskUnits: 'userSpaceOnUse',
        x: -VIEW, y: -VIEW, width: VIEW * 2, height: VIEW * 2,
      });
      mask.appendChild(el('rect', { x: -VIEW, y: -VIEW, width: VIEW * 2, height: VIEW * 2, fill: '#fff' }));
      for (const id of Object.keys(layout.positions)) {
        const pos = layout.positions[id];
        mask.appendChild(el('polygon', { points: hexPoints(pos.x, pos.y, HEX_R + 0.02), fill: '#000' }));
      }
      defs.appendChild(mask);
    }

    // The three diameter axes, faint by default; a selection lights one of them.
    const gDiam = el('g', { class: 'se-diams' });
    layout.axes.forEach((axis, i) => {
      gDiam.appendChild(el('path', { class: 'se-diam-axis', 'data-diam': String(i), d: pathOf(axis.points) }));
    });
    svg.appendChild(gDiam);

    // The centre crystal: a small faceted plate (two nested hexagons) plus the six petal-tip
    // sparkles. Deliberately NO spokes and NO ring, so the centre never reads as a wheel hub.
    const dec = meta.decorations;
    const gDeco = el('g', { class: 'se-decor' });
    const centre = el('g', { class: 'se-icicle se-centre' });
    centre.appendChild(el('path', { d: hexPoints(0, 0, dec.center.radius), class: 'se-decorHex' }));
    centre.appendChild(el('path', {
      d: hexPoints(0, 0, dec.center.radius * 0.52),
      class: 'se-decorHexInner',
      transform: 'rotate(30)',
    }));
    gDeco.appendChild(centre);
    for (const s of crystal.sparkles) {
      const g = el('g', { class: 'se-sparkle' });
      g.appendChild(el('line', { x1: (s.x - 0.15).toFixed(4), y1: s.y.toFixed(4), x2: (s.x + 0.15).toFixed(4), y2: s.y.toFixed(4) }));
      g.appendChild(el('line', { x1: s.x.toFixed(4), y1: (s.y - 0.15).toFixed(4), x2: s.x.toFixed(4), y2: (s.y + 0.15).toFixed(4) }));
      gDeco.appendChild(g);
    }
    svg.appendChild(gDeco);

    svg.appendChild(el('g', { class: 'se-echo-lines' }));
    svg.appendChild(el('g', { class: 'se-crystals' }));
    svg.appendChild(el('g', { class: 'se-cells' }));
  }

  /* --------------------------- live layer --------------------------- */

  /** The rise/fall arrows of a branch, read off a values map. */
  function branchArrows(branch, values) {
    let out = '';
    for (let i = 1; i < branch.length; i += 1) {
      const x = values[branch[i - 1]];
      const y = values[branch[i]];
      out += x == null || y == null ? '·' : y > x ? '↑' : y < x ? '↓' : '=';
    }
    return out;
  }

  function insetPath(points, margin) {
    if (points.length < 2) return points;
    const p = points.map((q) => ({ x: q.x, y: q.y }));
    const first = p[0];
    const second = p[1];
    const last = p[p.length - 1];
    const prev = p[p.length - 2];
    const d1 = Math.hypot(second.x - first.x, second.y - first.y) || 1;
    p[0] = { x: first.x + ((second.x - first.x) / d1) * margin, y: first.y + ((second.y - first.y) / d1) * margin };
    const d2 = Math.hypot(last.x - prev.x, last.y - prev.y) || 1;
    p[p.length - 1] = { x: last.x - ((last.x - prev.x) / d2) * margin, y: last.y - ((last.y - prev.y) / d2) * margin };
    return p;
  }

  function branchLabel(g, branch, layout, values, cls) {
    const outer = layout.positions[branch[branch.length - 1]];
    const len = Math.hypot(outer.x, outer.y) || 1;
    const off = 0.44;
    const tx = outer.x + (outer.x / len) * off;
    const ty = outer.y + (outer.y / len) * off;
    g.appendChild(el('text', { class: `se-echo-dir ${cls}`, x: tx.toFixed(4), y: (ty + 0.06).toFixed(4), 'text-anchor': 'middle' }, branchArrows(branch, values)));
  }

  /**
   * Paint the current state.
   * view = { game, viewMode: 'flake'|'echo', activeEcho, hint }
   *   - viewMode 'flake': the selection drives slot / petal / diameter highlighting, and it also
   *     lifts the Echo relations it sits on (their partner cells ring gold / violet). No Echo
   *     strokes at all, so the board stays quiet while solving;
   *   - viewMode 'echo' : activeEcho is a relation id to spotlight, or 'ALL' for a faint overview.
   * `hint` = { cell, families } from game.buildHint(), used to light the families of a hint.
   *
   * Hell's cell-aligned skeleton is lit from the same selection: the main arm a cell hangs off
   * brightens, and a spine cell lights the opposite arm of its Rule-C diameter with it (so the
   * whole diameter reads as one string) while a branch cell lights its own twig.
   */
  function render(svg, layout, view) {
    const { game, viewMode, activeEcho, hint } = view;
    const model = game.model;
    const selected = game.state.selection;
    const conflicts = new Set(game.conflicts());
    const echoes = new Set(game.echoViolations());
    const solution = game.state.solution;
    const flake = viewMode !== 'echo';

    const slotHl = new Set(selected && flake ? game.sameSlot(selected) : []);
    const petalHl = new Set(selected && flake ? game.samePetal(selected) : []);
    const diamHl = new Set(selected && flake ? game.sameDiam(selected) : []);
    const litDiam = new Set();
    if (selected && flake && model.diamOf[selected]) {
      const d = model.diamOf[selected];
      const axis = layout.axes.find((a) => a.cells.includes(selected));
      if (axis) litDiam.add(axis.index);
    }

    // Which main arm(s) and which twig the selection lights (only the cell-aligned tiers have any).
    const litArms = new Set();
    const litBones = new Set();
    if (selected && flake) {
      const p = model.petalOf[selected];
      litArms.add(p);
      if (model.kindOf[selected] === 'spine') litArms.add((p + 3) % 6);
      else litBones.add(selected);
    }

    const hintFamilies = hint ? hint.families : null;
    if (hintFamilies) {
      for (const id of hintFamilies.slot) slotHl.add(id);
      for (const id of hintFamilies.petal) petalHl.add(id);
      for (const id of hintFamilies.diam) diamHl.add(id);
    }

    const rels = game.relations;
    const focus = !flake && activeEcho && activeEcho !== 'ALL' ? rels.find((r) => r.id === activeEcho) || null : null;
    const overview = !flake && activeEcho === 'ALL';
    // FLAKE view: the relations the current selection sits on are lifted out of the quiet, and only
    // their partner cells are marked. The strokes stay a job for ECHO view, because one cell can sit
    // on up to nine relations and drawing them all at once is exactly the congestion we are removing.
    const touched = flake && selected ? rels.filter((r) => r.a.includes(selected) || r.b.includes(selected)) : [];

    const focusCells = new Set();
    const echoA = new Set();
    const echoB = new Set();
    const endA = new Set();
    const endB = new Set();
    if (focus) {
      focus.a.forEach((id) => { focusCells.add(id); echoA.add(id); });
      focus.b.forEach((id) => { focusCells.add(id); echoB.add(id); });
      endA.add(focus.a[0]); endA.add(focus.a[focus.a.length - 1]);
      endB.add(focus.b[0]); endB.add(focus.b[focus.b.length - 1]);
    }
    for (const r of touched) {
      r.a.forEach((id) => echoA.add(id));
      r.b.forEach((id) => echoB.add(id));
    }

    // diameter axes
    const gDiam = svg.querySelector('.se-diams');
    [...gDiam.children].forEach((path, i) => {
      path.classList.toggle('is-lit', litDiam.has(i));
    });

    // the cell-aligned skeleton: lift the arm the selection hangs off (and, for a spine cell, the
    // opposite arm of the same diameter) plus the selected branch cell's own twig.
    const gCrystal = svg.querySelector('.se-crystal');
    if (gCrystal) {
      gCrystal.querySelectorAll('path[data-petal]').forEach((path) => {
        if (path.classList.contains('se-crystal-bone')) {
          path.classList.toggle('is-bone-lit', litBones.has(path.dataset.cell));
        } else {
          path.classList.toggle('is-arm-lit', litArms.has(Number(path.dataset.petal)));
        }
      });
    }

    // cells
    const gCells = svg.querySelector('.se-cells');
    gCells.innerHTML = '';
    for (const id of model.cells) {
      const pos = layout.positions[id];
      const g = el('g', { class: 'se-cell', 'data-cell': id, transform: `translate(${pos.x.toFixed(4)} ${pos.y.toFixed(4)})` });
      const classes = ['se-pedestal'];
      if (model.kindOf[id] === 'branch') classes.push('is-branch');
      if (game.isGiven(id)) classes.push('is-given');
      if (id === selected) classes.push('is-sel');
      if (diamHl.has(id)) classes.push('is-diam');
      else if (slotHl.has(id)) classes.push('is-slot');
      else if (petalHl.has(id)) classes.push('is-petal');
      if (conflicts.has(id) || echoes.has(id)) classes.push('is-conflict');
      if (focus && !focusCells.has(id)) classes.push('is-dim');
      if (echoA.has(id)) classes.push('is-echo-a');
      if (echoB.has(id)) classes.push('is-echo-b');
      g.appendChild(el('polygon', { points: hexPoints(0, 0, HEX_R), class: classes.join(' ') }));

      if (endA.has(id)) g.appendChild(el('polygon', { class: 'se-echo-end se-end-a', points: hexPoints(0, 0, HEX_R * 1.32) }));
      if (endB.has(id)) g.appendChild(el('polygon', { class: 'se-echo-end se-end-b', points: hexPoints(0, 0, HEX_R * 1.32) }));

      const v = game.state.values[id];
      const notes = game.state.notes[id];
      if (v != null) {
        g.appendChild(el('text', { class: 'se-val', x: 0, y: 0.15, 'text-anchor': 'middle' }, String(v)));
      } else if (notes.size > 0) {
        const cols = [-0.19, 0, 0.19];
        const rowsY = [-0.17, 0.17];
        for (let n = 1; n <= 6; n += 1) {
          if (!notes.has(n)) continue;
          const cx = cols[(n - 1) % 3];
          const cy = rowsY[Math.floor((n - 1) / 3)];
          g.appendChild(el('text', { class: 'se-note', x: cx, y: cy + 0.06, 'text-anchor': 'middle' }, String(n)));
        }
      }
      gCells.appendChild(g);
    }

    // Echo strokes, drawn under the cells so an arrow can never sit on a digit.
    const gEcho = svg.querySelector('.se-echo-lines');
    gEcho.innerHTML = '';
    const margin = HEX_R + 0.03;
    if (focus) {
      const a = insetPath(focus.a.map((id) => layout.positions[id]), margin);
      const b = insetPath(focus.b.map((id) => layout.positions[id]), margin);
      gEcho.appendChild(el('path', { class: 'se-echo-line se-echo-a', d: pathOf(a), 'marker-end': 'url(#se-arrow-a)' }));
      gEcho.appendChild(el('path', { class: 'se-echo-line se-echo-b', d: pathOf(b), 'marker-end': 'url(#se-arrow-b)' }));
      branchLabel(gEcho, focus.a, layout, solution || game.state.values, 'se-dir-a');
      branchLabel(gEcho, focus.b, layout, solution || game.state.values, 'se-dir-b');
    } else if (overview) {
      for (const r of rels) {
        const a = insetPath(r.a.map((id) => layout.positions[id]), margin);
        const b = insetPath(r.b.map((id) => layout.positions[id]), margin);
        gEcho.appendChild(el('path', { class: 'se-echo-line se-echo-ov', d: pathOf(a) }));
        gEcho.appendChild(el('path', { class: 'se-echo-line se-echo-ov', d: pathOf(b) }));
      }
    }
  }

  /** Attach a short "grow" animation to the crystal layer for the win sequence (see anim.js). */
  function crystalLayer(svg) { return svg.querySelector('.se-crystals'); }

  global.ShapeEchoRender = { buildLayout, buildStatic, render, el, hexPoints, pathOf, HEX_R, VIEW, branchArrows, crystalLayer };
})(typeof window !== 'undefined' ? window : globalThis);
