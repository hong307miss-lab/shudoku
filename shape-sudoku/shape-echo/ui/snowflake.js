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
 * Selecting a cell (filled OR still blank) lights its relations, and ONLY TWO of them are rims, so a
 * click always reads as "main + secondary" instead of a pile of overlapping outlines:
 *   PRIMARY   blue    A  same layer  (slot)   - the clean 1-6 group, the loudest mark on the board,
 *                                               and the clicked cell itself one step brighter again;
 *   SECONDARY violet  D  six-region  (band)   - every cell of EVERY region the cell belongs to, at a
 *                                               clearly quieter weight (thin, dotted, no glow).
 * Rule B (same petal) and Rule C (same diameter) are NOT rimmed any more: they show as a few SHORT,
 * thin, pale ice lines right next to the cell - the two nearest petal-mates, a stub of the one
 * diameter the cell sits on, and (on the cell-aligned tier) the single twig that carries the cell -
 * so they hint without ever competing with the blue. The two rims sit on different radii, so neither
 * can hide the other. Unrelated cells fade, but only gently: the flake stays readable. There is no
 * standing region picker and no relation arrows anywhere, and no third default highlight layer.
 *
 * Every class is `se-` prefixed so the stylesheet can be scoped and can never leak into — or be hit
 * by — the Classic board and Shape Shift that share the document.
 */
(function (global) {
  'use strict';

  const SVGNS = 'http://www.w3.org/2000/svg';
  const HEX_R = 0.33;
  const RIM_R = HEX_R * 1.12; // the loud blue A rim's radius: the widest ring a cell ever draws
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
    // Hard uses the CELL-ALIGNED arm instead: the same six boles, but its twigs are no longer
    // free-hand ornament — they are the real branch cells growing off the arm (see skeletonDecoration),
    // which is what makes the 42-cell board readable. Hell, at 30 cells, keeps the free-hand dendrite.
    const crystal = SKELETON_TIERS.has(tier) ? skeletonDecoration(spec, tier) : crystalDecoration(spec, tier);
    // The half-extent of the viewBox this tier needs. Every tier except Hard fits inside the original
    // +/-VIEW square; Hard's re-laid 42-cell flake pushes its outer terminal pair out to radius 3.55,
    // so its topmost hexes reach ~3.83 and Hard needs a little more room. The frame is grown to the
    // WIDEST thing a cell ever draws — the outer blue A rim (RIM_R) on the outermost node, not just
    // the bare hexagon — plus a hair, so a selected rim is never clipped. No other tier's framing
    // changes: their extent still stays inside the old square.
    const extent = Object.values(positions).reduce((m, p) => {
      for (let k = 0; k < 6; k += 1) {
        const a = rad(60 * k - 90);
        m = Math.max(m, Math.abs(p.x + RIM_R * Math.cos(a)), Math.abs(p.y + RIM_R * Math.sin(a)));
      }
      return m;
    }, 0);
    const view = Math.max(VIEW, Math.ceil((extent + 0.05) * 100) / 100);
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
      view,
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
    // The 42-cell v3 board (the approved snowflake) carries the ornament it was signed off with.
    hard:     { tip: 0.32, layers: [
      { spread: 38, lenF: 0.16, f: [0.18, 0.44, 0.56, 0.66, 0.80, 0.92] },
      { spread: 26, lenF: 0.08, f: [0.30, 0.52, 0.72, 0.86] },
    ] },
    // The 30-cell board keeps the exact free-hand dendrite it shipped under as the old Hard.
    hell:     { tip: 0.30, layers: [
      { spread: 38, lenF: 0.16, f: [0.20, 0.44, 0.56, 0.66, 0.82, 0.92] },
      { spread: 26, lenF: 0.08, f: [0.32, 0.50, 0.74] },
    ] },
  };

  /** Where a bole leaves the centre crystal (just past the centre plate). */
  const CENTRE_R0 = 0.52;

  /**
   * The tiers whose dendrite is CELL-ALIGNED instead of free-hand (see skeletonDecoration). Only
   * Hard: at 42 cells the free-hand ornament is more noise than signal, so its twigs become the real
   * branch cells and the arm becomes one explicit, continuous main line. Every other tier - included
   * the 30-cell Hell - keeps the free-hand dendrite it has always had.
   */
  const SKELETON_TIERS = new Set(['hard']);

  /** How far a branch twig leaves the arm inboard of its cell, and how far it runs on past it. */
  const BONE_BACK = 0.45;
  const BONE_EXT = 0.50;

  /**
   * The dendritic crystal of a tier, as plain polyline data so BOTH the static picture and the win
   * animation can draw the very same fronds:
   *   sliversL / sliversR  each bole split into TWO filled halves (left lit facet, right shaded
   *            facet) so an arm is not a flat blade but a faceted crystal with a real refraction
   *            seam down its centre. A filled sliver reads as a BRANCH, where a plain line would read
   *            as a wheel spoke;
   *   edges    the two side edges of each bole, drawn as thin bright ice lines so the crystal catches
   *            the light along its rim;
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

    const sliversL = [];
    const sliversR = [];
    const edges = [];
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

      // The bole: a slender crystal arm tapering from a soft base to a sharp point, split into a lit
      // left facet and a shaded right facet so it reads as a faceted crystal, never a flat blade.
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
      const centreRev = centre.slice().reverse();
      sliversL.push([...left, ...centreRev]);
      sliversR.push([...right, ...centreRev]);
      edges.push(left, right);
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
    return { sliversL, sliversR, edges, boles, cores, barbs, spurs, twigs, sparkles };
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

    const sliversL = [];
    const sliversR = [];
    const edges = [];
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
      // BRANCH and never a spoke. Split into a lit left facet and a shaded right facet, exactly like
      // the free-hand dendrite, so Hell's arm is a faceted crystal too.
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
      const centreRev = centre.slice().reverse();
      sliversL.push([...left, ...centreRev]);
      sliversR.push([...right, ...centreRev]);
      edges.push(left, right);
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
    return { sliversL, sliversR, edges, boles, cores, barbs: [], spurs: [], twigs, sparkles, stems, bones };
  }

  /* --------------------------- static scene (per tier) --------------------------- */

  function buildStatic(svg, meta, layout) {
    svg.innerHTML = '';
    const V = layout.view || VIEW;
    svg.setAttribute('viewBox', `${-V} ${-V} ${V * 2} ${V * 2}`);

    const defs = el('defs');
    svg.appendChild(defs);

    // The ice sheen every fillable node wears: a translucent two-tone facet so a pedestal reads as a
    // cut crystal rather than a flat tile. It is mapped to each node's OWN bounding box, so the same
    // gradient gives every cell the identical diagonal refraction without a gradient per cell.
    const sheen = el('linearGradient', { id: 'se-ice-sheen', x1: '0', y1: '0', x2: '1', y2: '1' });
    [
      ['0%', '#ffffff', '0.30'],
      ['38%', '#bfe4ff', '0.10'],
      ['54%', '#ffffff', '0.24'],
      ['100%', '#6fb6f0', '0.06'],
    ].forEach(([offset, color, opacity]) => {
      sheen.appendChild(el('stop', { offset, 'stop-color': color, 'stop-opacity': opacity }));
    });
    defs.appendChild(sheen);

    // The dendritic crystal, drawn first so the playable cells always sit above it. Every bole is a
    // slender tapered crystal split into a LIT facet and a SHADED facet with a bright ice edge down
    // each rim (so an arm reads as a faceted branch, never a spoke), and every twig is a thin plain
    // line, so a crystal twig can never be mistaken for a hexagonal number cell. There is
    // deliberately no closed rim and no centre hub, so the flake reads as a snowflake, not a wheel.
    //
    // Hell draws the CELL-ALIGNED skeleton instead (see skeletonDecoration): the arm is still a
    // faceted bole but its twigs are real branch cells. Both are masked against the cell hexes below,
    // and both carry `data-petal` / `data-cell` so a selection can light the arm it belongs to and
    // the twig that hangs off it.
    const crystal = layout.crystal;
    const cellAligned = layout.stems.length > 0;
    const gCrystal = el('g', { class: 'se-crystal' });
    if (cellAligned) gCrystal.setAttribute('mask', 'url(#se-cell-mask)');
    const addBole = (poly, i, facet) => {
      const attrs = { class: `se-crystal-arm ${facet}`, d: `${pathOf(poly)} Z` };
      if (cellAligned) attrs['data-petal'] = String(layout.stems[i].petal);
      gCrystal.appendChild(el('path', attrs));
    };
    crystal.sliversL.forEach((poly, i) => addBole(poly, i, 'se-crystal-lit'));
    crystal.sliversR.forEach((poly, i) => addBole(poly, i, 'se-crystal-shade'));
    crystal.edges.forEach((seg, i) => {
      const attrs = { class: 'se-crystal-edge', d: pathOf(seg) };
      if (cellAligned) attrs['data-petal'] = String(layout.stems[Math.floor(i / 2)].petal);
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
        x: -V, y: -V, width: V * 2, height: V * 2,
      });
      mask.appendChild(el('rect', { x: -V, y: -V, width: V * 2, height: V * 2, fill: '#fff' }));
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
    centre.appendChild(el('polygon', { points: hexPoints(0, 0, dec.center.radius), class: 'se-decorHex' }));
    centre.appendChild(el('polygon', {
      points: hexPoints(0, 0, dec.center.radius * 0.52),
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

    svg.appendChild(el('g', { class: 'se-crystals' }));
    // The quiet ice hints (Rule B / Rule C / the branch twig). Drawn UNDER the pedestals, so a short
    // line only ever shows in the gaps between cells and can never sit over a digit.
    svg.appendChild(el('g', { class: 'se-hint-lines' }));
    svg.appendChild(el('g', { class: 'se-cells' }));
  }

  /* --------------------------- live layer --------------------------- */

  /** How long a single quiet hint line may grow, in flake units (a local stub, never a whole arm). */
  const HINT_STUB = 0.44;

  /** Walk from `from` toward `to`, but never further than `max` — a stub, not the whole line. */
  function stub(from, to, max) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, max / len);
    return { x: from.x + dx * k, y: from.y + dy * k };
  }

  /**
   * The quiet ice hints around the selected cell. Rule B (same petal) and Rule C (same diameter) are
   * no longer rims — a click would then light four overlapping outlines and the main relation would
   * drown. Instead they are a FEW SHORT, THIN, PALE lines right next to the cell: the nearest
   * petal-mate on each side, a stub of the one diameter the cell sits on, and (on the cell-aligned
   * tier) the single twig that carries the cell. They are drawn under the pedestals so they read in
   * the gaps between cells and can never cover a number, and they are thinner and fainter than the
   * blue primary rim by construction, so they can never compete with it.
   */
  function drawHintLines(svg, layout, model, selected) {
    const g = svg.querySelector('.se-hint-lines');
    if (!g) return;
    g.innerHTML = '';
    if (!selected) return;
    const from = layout.positions[selected];
    if (!from) return;
    const radius = (p) => Math.hypot(p.x, p.y);
    const add = (a, b, cls) => {
      if (!a || !b) return;
      g.appendChild(el('line', {
        class: `se-hint-line ${cls}`,
        x1: a.x.toFixed(4), y1: a.y.toFixed(4), x2: b.x.toFixed(4), y2: b.y.toFixed(4),
      }));
    };
    const nearest = (list, target) => list.slice().sort((a, b) => (
      Math.abs(radius(layout.positions[a]) - target) - Math.abs(radius(layout.positions[b]) - target)
    ))[0];

    // Rule B — the nearest petal-mate on each side and no more: a few directly related targets.
    // A tier whose petal cannot hold 1..6 (the 7-cell Hard shape) drops Rule B, and its petalGroups
    // stays empty; guard the lookup exactly as game-state's samePetal does, so a click there simply
    // draws no B stubs instead of throwing.
    const petal = (model.petalGroups[model.petalOf[selected]] || []).filter((id) => id !== selected);
    const mine = radius(from);
    const inward = nearest(petal.filter((id) => radius(layout.positions[id]) < mine), mine);
    const outward = nearest(petal.filter((id) => radius(layout.positions[id]) >= mine), mine);
    for (const id of [inward, outward]) if (id) add(from, stub(from, layout.positions[id], HINT_STUB), 'is-petal');

    // Rule C — a stub of the cell's own diameter (the spine cells line up on it), never the whole axis.
    const axis = layout.axes.find((a) => a.cells.includes(selected));
    if (axis) {
      const i = axis.cells.indexOf(selected);
      for (const j of [i - 1, i + 1]) {
        const p = j >= 0 ? axis.points[j] : null;
        if (p) add(from, stub(from, p, HINT_STUB), 'is-diam');
      }
    }

    // The cell-aligned tier's branch: only the one twig that carries this cell.
    const bone = (layout.bones || []).find((b) => b.cell === selected);
    if (bone) add(bone.seg[0], bone.seg[1], 'is-bone');
  }

  /**
   * Paint the current state.
   * view = { game, hint }
   *   - the selection drives TWO relation rims, and only two, so a click always reads "main +
   *     secondary" instead of a confusing pile of outlines:
   *       PRIMARY   blue    A  same layer (slot)   — the clean 1-6 group; the clicked cell itself is
   *                                                   one step brighter again than its own partners;
   *       SECONDARY violet  D  six-region band     — every cell of every region the cell belongs to,
   *                                                   thin and dotted, clearly quieter than the blue;
   *                                                   a cell on two regions shows them apart, light
   *                                                   violet dash for one and dark violet dots for
   *                                                   the other, so the overlap is legible.
   *     Rules B / C and the branch twig are demoted to a few short pale ice lines near the cell (see
   *     drawHintLines). Unrelated cells fade gently; the blue rim is never covered by anything.
   *   - `hint` = { cell, families } from game.buildHint(): its slot family joins the blue layer and
   *     its region families join the violet one.
   *
   * There are no relation arrows and no standing region panel anywhere: Rule D is a constraint of the
   * maths, so the picture is a coloured rim, never a pair of compared branches.
   */
  function render(svg, layout, view) {
    const { game, hint } = view;
    const model = game.model;
    const selected = game.state.selection;
    const conflicts = new Set(game.conflicts());

    const slotHl = new Set(selected ? game.sameSlot(selected) : []);
    // Rule D is the ONLY relation that overlaps, so a selected cell can sit on TWO regions at once.
    // They are kept apart (not merged into one set) so the picture can tell them apart: the first
    // region a light violet dash, the second dark violet dots (see the rim painting below). The two
    // regions of one cell share nothing but the cell itself, so every highlighted partner lands in
    // exactly one of the two.
    const selRegions = selected ? game.regionsOf(selected) : [];
    const regionMembers = selRegions.map((r) => game.regionCells(r).filter((x) => x !== selected));
    const regionHl = new Set();
    for (const members of regionMembers) for (const id of members) regionHl.add(id);

    const hintFamilies = hint ? hint.families : null;
    if (hintFamilies) {
      for (const id of hintFamilies.slot || []) slotHl.add(id);
      for (const group of hintFamilies.regions || []) for (const id of group) regionHl.add(id);
    }

    // A cell is "related" when it carries one of the two rims; every other cell fades — but only
    // gently, so the flake's structure stays readable instead of the board going dark.
    const related = new Set([...slotHl, ...regionHl]);
    if (selected) related.add(selected);

    drawHintLines(svg, layout, model, selected);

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
      if (selected && !related.has(id)) classes.push('is-dim');
      if (conflicts.has(id)) classes.push('is-conflict');
      g.appendChild(el('polygon', { points: hexPoints(0, 0, HEX_R), class: classes.join(' ') }));

      // The two rims, on DIFFERENT radii so neither can hide the other: the quiet violet sits just
      // outside the pedestal, the loud blue outside that. Both come straight from the solver's own
      // constraints (never from screen distance), and both are painted below the value text, so the
      // number always stays legible.
      if (regionHl.has(id)) {
        // When the selection straddles TWO regions the partner's region is spelled out — a light
        // violet dash for the first, dark violet dots for the second — so the overlap can be read,
        // not just felt. A single region (or a hint) keeps the plain quiet violet dash.
        let dCls = 'se-rim is-d';
        if (regionMembers.length >= 2) {
          if (regionMembers[0].includes(id)) dCls += ' is-d1';
          else if (regionMembers[1].includes(id)) dCls += ' is-d2';
        }
        g.appendChild(el('polygon', { points: hexPoints(0, 0, HEX_R * 1.05), class: dCls }));
      }
      if (slotHl.has(id) || id === selected) {
        const cls = id === selected ? 'se-rim is-a is-sel' : 'se-rim is-a';
        g.appendChild(el('polygon', { points: hexPoints(0, 0, RIM_R), class: cls }));
      }

      const v = game.state.values[id];
      const notes = game.state.notes[id];
      if (v != null) {
        g.appendChild(el('text', { class: 'se-val', x: 0, y: 0.15, 'text-anchor': 'middle' }, String(v)));
      } else if (notes.size > 0) {
        // A 3x2 candidate grid kept well inside the hexagon: the column/row pitch and the baseline
        // nudge are tuned together so even the outer corners of a two-digit-wide glyph stay within
        // the sloped edges of the pointy-top hex (see style.css .se-note for the matching font size).
        // The y nudge is half the cap height, so each pair of rows is centred on the hexagon rather
        // than hanging below it.
        const cols = [-0.155, 0, 0.155];
        const rowsY = [-0.1, 0.1];
        for (let n = 1; n <= 6; n += 1) {
          if (!notes.has(n)) continue;
          const cx = cols[(n - 1) % 3];
          const cy = rowsY[Math.floor((n - 1) / 3)];
          g.appendChild(el('text', { class: 'se-note', x: cx, y: cy + 0.074, 'text-anchor': 'middle' }, String(n)));
        }
      }
      gCells.appendChild(g);
    }
  }

  /** Attach a short "grow" animation to the crystal layer for the win sequence (see anim.js). */
  function crystalLayer(svg) { return svg.querySelector('.se-crystals'); }

  global.ShapeEchoRender = {
    buildLayout, buildStatic, render, el, hexPoints, pathOf, HEX_R, VIEW, crystalLayer,
  };
})(typeof window !== 'undefined' ? window : globalThis);
