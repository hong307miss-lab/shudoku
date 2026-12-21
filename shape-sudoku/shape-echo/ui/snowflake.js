'use strict';

/**
 * Shape Echo - the snowflake renderer.
 *
 * Turns the tier geometry into an SVG. Six petals are the same petal definition rotated 0/60/.../300
 * degrees, so the picture is exactly the rotationally symmetric shape the maths uses. Every fillable
 * cell is a hexagonal pedestal; the centre flake and the sparkle ring are DECORATION - drawn in a
 * different, non-editable style and never reacting to clicks.
 *
 * The renderer only reads state (values, notes, selection, active echo relation) and paints it. All
 * rule logic lives in game-state.js.
 */
(function (global) {
  'use strict';

  const SVGNS = 'http://www.w3.org/2000/svg';
  const HEX_R = 0.33;          // pedestal radius, in flake units
  const VIEW = 3.5;            // the flake is drawn inside a 7 x 7 unit box

  const el = (name, attrs = {}, text) => {
    const node = document.createElementNS(SVGNS, name);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (text != null) node.textContent = text;
    return node;
  };

  const rad = (deg) => (deg * Math.PI) / 180;

  /** Positions and skeleton of one tier, in flake units. */
  function buildLayout(pack, tier) {
    const spec = pack.geometry[tier];
    const { petals, petalAngle } = pack;
    const positions = {};
    const nodeBySlot = {};
    for (const n of spec.layout) nodeBySlot[n.slot] = n;
    for (let p = 0; p < petals; p += 1) {
      for (const n of spec.layout) {
        const theta = rad(p * petalAngle + n.angle);
        positions[`P${p}S${n.slot}`] = { x: Math.sin(theta) * n.radius, y: -Math.cos(theta) * n.radius };
      }
    }
    const arms = [];
    const twigs = [];
    const spine = spec.layout.filter((n) => n.kind === 'spine').sort((a, b) => a.radius - b.radius);
    for (let p = 0; p < petals; p += 1) {
      arms.push([{ x: 0, y: 0 }, ...spine.map((n) => positions[`P${p}S${n.slot}`])]);
      for (const n of spec.layout) {
        if (n.kind !== 'branch') continue;
        twigs.push([positions[`P${p}S${n.attach}`], positions[`P${p}S${n.slot}`]]);
      }
    }
    // The auxiliary guide hexagons: one per slot, joining that slot's six rotationally-equal cells.
    const guides = [];
    for (let s = 0; s < spec.perPetal; s += 1) {
      const ring = [];
      for (let p = 0; p < petals; p += 1) ring.push(positions[`P${p}S${s}`]);
      guides.push(ring);
    }
    return { spec, positions, arms, twigs, guides, nodeBySlot };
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

  /* --------------------------- static scene (per tier) --------------------------- */

  function buildStatic(svg, pack, layout) {
    svg.innerHTML = '';
    svg.setAttribute('viewBox', `${-VIEW} ${-VIEW} ${VIEW * 2} ${VIEW * 2}`);

    const defs = el('defs');
    for (const [id, cls] of [['arrow-a', 'echoArrowA'], ['arrow-b', 'echoArrowB']]) {
      // viewBox 0 0 10 10 keeps the "M0,0 L10,5 L0,10 Z" triangle a sane arrowhead; the marker is
      // placed in userSpaceOnUse so markerWidth/Height (0.36 flake units) are the real size.
      const marker = el('marker', {
        id, viewBox: '0 0 10 10', refX: '9.5', refY: '5',
        markerWidth: '0.36', markerHeight: '0.36',
        orient: 'auto', markerUnits: 'userSpaceOnUse',
      });
      marker.appendChild(el('path', { d: 'M0,0 L10,5 L0,10 Z', class: cls }));
      defs.appendChild(marker);
    }
    svg.appendChild(defs);

    const gGuides = el('g', { class: 'guides' });
    for (const ring of layout.guides) {
      gGuides.appendChild(el('path', { class: 'guide', d: `${pathOf(ring)} Z` }));
    }
    svg.appendChild(gGuides);

    const gArms = el('g', { class: 'arms' });
    for (const arm of layout.arms) gArms.appendChild(el('path', { class: 'arm', d: pathOf(arm) }));
    for (const twig of layout.twigs) gArms.appendChild(el('path', { class: 'twig', d: pathOf(twig) }));
    svg.appendChild(gArms);

    // Decoration - clearly not fillable: no hex, softer/whiter style, no pointer events.
    const dec = pack.decorations;
    const gDeco = el('g', { class: 'decor' });
    const centre = el('g', { class: 'icicle centre' });
    centre.appendChild(el('path', { d: hexPoints(0, 0, dec.center.radius), class: 'decorHex' }));
    for (let k = 0; k < 6; k += 1) {
      const a = rad(60 * k);
      centre.appendChild(el('line', {
        x1: 0, y1: 0,
        x2: (Math.sin(a) * dec.center.radius * 1.7).toFixed(4),
        y2: (-Math.cos(a) * dec.center.radius * 1.7).toFixed(4),
        class: 'decorSpoke',
      }));
    }
    gDeco.appendChild(centre);
    for (let i = 0; i < dec.sparkleRing.count; i += 1) {
      const a = rad((360 / dec.sparkleRing.count) * i);
      const x = Math.sin(a) * dec.sparkleRing.radius;
      const y = -Math.cos(a) * dec.sparkleRing.radius;
      const s = el('g', { class: 'sparkle' });
      s.appendChild(el('line', { x1: (x - 0.14).toFixed(4), y1: y.toFixed(4), x2: (x + 0.14).toFixed(4), y2: y.toFixed(4) }));
      s.appendChild(el('line', { x1: x.toFixed(4), y1: (y - 0.14).toFixed(4), x2: x.toFixed(4), y2: (y + 0.14).toFixed(4) }));
      gDeco.appendChild(s);
    }
    svg.appendChild(gDeco);

    svg.appendChild(el('g', { class: 'echo-lines' }));
    svg.appendChild(el('g', { class: 'cells' }));
  }

  /* --------------------------- live layer --------------------------- */

  /**
   * Paint the current state.
   * `view` = { game, activeEcho } where activeEcho is the id of the echo relation to spotlight, or
   * 'ALL' to show every relation, or null.
   */
  function render(svg, pack, layout, view) {
    const { game, activeEcho } = view;
    const { model } = game;
    const selected = game.state.selection;
    const conflicts = new Set(game.conflicts());
    const echoes = new Set(game.echoViolations());

    const slotHl = new Set(selected ? game.sameSlot(selected) : []);
    const petalHl = new Set(selected ? game.samePetal(selected) : []);

    // which echoes are spotlighted, and the a/b membership
    const rels = game.relations;
    const spot = new Set();
    if (activeEcho && activeEcho !== 'ALL') spot.add(activeEcho);
    else if (activeEcho === 'ALL') for (const r of rels) spot.add(r.id);
    const echoA = new Set();
    const echoB = new Set();
    for (const r of rels) if (spot.has(r.id)) { r.a.forEach((id) => echoA.add(id)); r.b.forEach((id) => echoB.add(id)); }

    // cells
    const gCells = svg.querySelector('.cells');
    gCells.innerHTML = '';
    for (const id of model.cells) {
      const pos = layout.positions[id];
      const g = el('g', { class: 'cell', 'data-cell': id, transform: `translate(${pos.x.toFixed(4)} ${pos.y.toFixed(4)})` });
      const classes = ['pedestal'];
      if (game.isGiven(id)) classes.push('given');
      if (id === selected) classes.push('sel');
      if (slotHl.has(id)) classes.push('slot-hl');
      else if (petalHl.has(id)) classes.push('petal-hl');
      if (conflicts.has(id) || echoes.has(id)) classes.push('conflict');
      if (echoA.has(id)) classes.push('echo-a');
      if (echoB.has(id)) classes.push('echo-b');
      g.appendChild(el('polygon', { points: hexPoints(0, 0, HEX_R), class: classes.join(' ') }));

      const v = game.state.values[id];
      const notes = game.state.notes[id];
      if (v != null) {
        g.appendChild(el('text', { class: 'val', x: 0, y: 0.15, 'text-anchor': 'middle' }, String(v)));
      } else if (notes.size > 0) {
        const cols = [-0.19, 0, 0.19];
        const rowsY = [-0.17, 0.17];
        for (let n = 1; n <= 6; n += 1) {
          if (!notes.has(n)) continue;
          const cx = cols[(n - 1) % 3];
          const cy = rowsY[Math.floor((n - 1) / 3)];
          g.appendChild(el('text', { class: 'note', x: cx, y: cy + 0.06, 'text-anchor': 'middle' }, String(n)));
        }
      }
      gCells.appendChild(g);
    }

    // echo branch lines on top of the cells
    const gEcho = svg.querySelector('.echo-lines');
    gEcho.innerHTML = '';
    for (const r of rels) {
      if (!spot.has(r.id)) continue;
      const lineA = r.a.map((id) => layout.positions[id]);
      const lineB = r.b.map((id) => layout.positions[id]);
      gEcho.appendChild(el('path', { class: 'echo-line echo-a', d: pathOf(lineA), 'marker-end': 'url(#arrow-a)' }));
      gEcho.appendChild(el('path', { class: 'echo-line echo-b', d: pathOf(lineB), 'marker-end': 'url(#arrow-b)' }));
    }
  }

  global.ShapeEchoRender = { buildLayout, buildStatic, render, el, hexPoints, pathOf, HEX_R };
})(window);
