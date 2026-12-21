'use strict';

/**
 * Shape Echo — the snowflake renderer.
 *
 * Turns the tier geometry into an SVG. The six petals are the same petal definition rotated
 * 0/60/.../300 degrees, so the picture is exactly the rotationally symmetric shape the maths uses.
 * Every fillable cell is a hexagonal pedestal; the centre crystal and the sparkle ring are
 * DECORATION — drawn in a different, non-editable style and never reacting to clicks.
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
    const arms = [];
    const twigs = [];
    const spine = spec.layout.filter((n) => n.kind === 'spine').sort((a, b) => a.radius - b.radius);
    for (let p = 0; p < meta.petals; p += 1) {
      arms.push([{ x: 0, y: 0 }, ...spine.map((n) => positions[`P${p}S${n.slot}`])]);
      for (const n of spec.layout) {
        if (n.kind !== 'branch') continue;
        twigs.push([positions[`P${p}S${n.attach}`], positions[`P${p}S${n.slot}`]]);
      }
    }
    const guides = [];
    for (let s = 0; s < spec.perPetal; s += 1) {
      const ring = [];
      for (let p = 0; p < meta.petals; p += 1) ring.push(positions[`P${p}S${s}`]);
      guides.push(ring);
    }
    // The three diameter axes, each the tip-to-tip polyline of one opposite petal pair.
    const axes = (spec.diameters || []).map((d) => ({
      index: d.index,
      cells: d.cells.slice(),
      points: d.cells.map((id) => positions[id]).filter(Boolean),
    }));
    return { spec, positions, arms, twigs, guides, axes };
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

    const gGuides = el('g', { class: 'se-guides' });
    for (const ring of layout.guides) gGuides.appendChild(el('path', { class: 'se-guide', d: `${pathOf(ring)} Z` }));
    svg.appendChild(gGuides);

    const gArms = el('g', { class: 'se-arms' });
    for (const arm of layout.arms) gArms.appendChild(el('path', { class: 'se-arm', d: pathOf(arm) }));
    for (const twig of layout.twigs) gArms.appendChild(el('path', { class: 'se-twig', d: pathOf(twig) }));
    svg.appendChild(gArms);

    // The three diameter axes, faint by default; a selection lights one of them.
    const gDiam = el('g', { class: 'se-diams' });
    layout.axes.forEach((axis, i) => {
      gDiam.appendChild(el('path', { class: 'se-diam-axis', 'data-diam': String(i), d: pathOf(axis.points) }));
    });
    svg.appendChild(gDiam);

    const dec = meta.decorations;
    const gDeco = el('g', { class: 'se-decor' });
    const centre = el('g', { class: 'se-icicle se-centre' });
    centre.appendChild(el('path', { d: hexPoints(0, 0, dec.center.radius), class: 'se-decorHex' }));
    for (let k = 0; k < 6; k += 1) {
      const a = rad(60 * k);
      centre.appendChild(el('line', {
        x1: 0, y1: 0,
        x2: (Math.sin(a) * dec.center.radius * 1.7).toFixed(4),
        y2: (-Math.cos(a) * dec.center.radius * 1.7).toFixed(4),
        class: 'se-decorSpoke',
      }));
    }
    gDeco.appendChild(centre);
    for (let i = 0; i < dec.sparkleRing.count; i += 1) {
      const a = rad((360 / dec.sparkleRing.count) * i);
      const x = Math.sin(a) * dec.sparkleRing.radius;
      const y = -Math.cos(a) * dec.sparkleRing.radius;
      const s = el('g', { class: 'se-sparkle' });
      s.appendChild(el('line', { x1: (x - 0.14).toFixed(4), y1: y.toFixed(4), x2: (x + 0.14).toFixed(4), y2: y.toFixed(4) }));
      s.appendChild(el('line', { x1: x.toFixed(4), y1: (y - 0.14).toFixed(4), x2: x.toFixed(4), y2: (y + 0.14).toFixed(4) }));
      gDeco.appendChild(s);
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
   *   - viewMode 'flake': selection drives slot/petal/diameter highlighting (no Echo strokes);
   *   - viewMode 'echo' : activeEcho is a relation id to spotlight, or 'ALL' for a faint overview.
   * `hint` = { cell, families } from game.buildHint(), used to light the families of a hint.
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
    const hintFamilies = hint ? hint.families : null;
    if (hintFamilies) {
      for (const id of hintFamilies.slot) slotHl.add(id);
      for (const id of hintFamilies.petal) petalHl.add(id);
      for (const id of hintFamilies.diam) diamHl.add(id);
    }

    const rels = game.relations;
    const focus = !flake && activeEcho && activeEcho !== 'ALL' ? rels.find((r) => r.id === activeEcho) || null : null;
    const overview = !flake && activeEcho === 'ALL';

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

    // diameter axes
    const gDiam = svg.querySelector('.se-diams');
    [...gDiam.children].forEach((path, i) => {
      path.classList.toggle('is-lit', litDiam.has(i));
    });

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
