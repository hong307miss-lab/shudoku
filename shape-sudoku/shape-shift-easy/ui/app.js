'use strict';

/**
 * Kali's Sudoku - Shape Shift Easy : browser demo.
 *
 * Thin view layer. Every rule, every puzzle and every state transition comes from
 * `window.ShapeShiftEngine` (the same solver / generator / manifest / game-state modules the node
 * tests use). This file only draws the butterfly and forwards clicks and keys.
 */

(function () {
  const E = window.ShapeShiftEngine;
  const S = E.ShapeShift;
  const GS = E.GameState;
  const M = E.Manifest;

  const STEP = 100;
  const PAD = 70;
  const CELL_HALF = 44;
  const FOLD_SHIFT = 46;

  const cx = (col) => PAD + (col - 1) * STEP;
  const cy = (row) => PAD + (row - 1) * STEP;
  const svgNS = 'http://www.w3.org/2000/svg';

  const $ = (id) => document.getElementById(id);

  /* ------------------------------ storage ------------------------------ */

  const memory = {};
  function store(key, value) {
    try { window.localStorage.setItem(key, value); } catch (err) { memory[key] = value; }
  }
  function read(key) {
    try {
      const v = window.localStorage.getItem(key);
      if (v != null) return v;
    } catch (err) { /* fall through to memory */ }
    return Object.prototype.hasOwnProperty.call(memory, key) ? memory[key] : null;
  }

  const SAVE_KEY = 'shapeshift-easy:save';
  const HISTORY_KEY = 'shapeshift-easy:history';

  function loadHistory() {
    try { return JSON.parse(read(HISTORY_KEY) || '{}') || {}; } catch (err) { return {}; }
  }
  const saveHistory = (h) => store(HISTORY_KEY, JSON.stringify(h));

  /* ------------------------------ puzzle ------------------------------ */

  function queryParam(name) {
    const m = new RegExp('[?&]' + name + '=([^&]+)').exec(window.location.search);
    return m ? decodeURIComponent(m[1]) : null;
  }

  /** Snapshot first (the immutable daily list), engine as the fallback for dates outside it. */
  function puzzleFor(dateKey) {
    const snap = window.ShapeShiftDailyManifest;
    if (snap && snap.ruleVersion === M.RULE_VERSION) {
      const hit = snap.entries.find((e) => e.dateKey === dateKey);
      if (hit) return { ...hit, difficulty: 'easy', source: 'snapshot' };
    }
    const entry = M.resolveEntry(dateKey, 'easy', new Set());
    if (!entry) return null;
    return { id: entry.id, dateKey: entry.dateKey, difficulty: entry.difficulty, ruleVersion: entry.ruleVersion, givens: entry.givens, source: 'engine' };
  }

  const dateKey = queryParam('date') || GS.todayKey('Asia/Tokyo');
  const puzzle = puzzleFor(dateKey);

  let game = puzzle ? GS.createGame(puzzle) : null;
  let history = loadHistory();
  let toastTimer = null;

  /* ------------------------------ svg helpers ------------------------------ */

  function el(name, attrs, children) {
    const node = document.createElementNS(svgNS, name);
    if (attrs) for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (children) for (const child of children) node.appendChild(child);
    return node;
  }

  /** Smooth closed Catmull-Rom outline through `points`, so the wing hugs its cells by design. */
  function smoothClosedPath(points) {
    const n = points.length;
    const at = (i) => points[((i % n) + n) % n];
    let d = `M ${at(0)[0].toFixed(1)} ${at(0)[1].toFixed(1)}`;
    for (let i = 0; i < n; i += 1) {
      const p0 = at(i - 1);
      const p1 = at(i);
      const p2 = at(i + 1);
      const p3 = at(i + 2);
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += ` C ${c1[0].toFixed(1)} ${c1[1].toFixed(1)}, ${c2[0].toFixed(1)} ${c2[1].toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    }
    return d + ' Z';
  }

  // Outline chosen so all six left-wing cells sit comfortably inside; the upper lobe spreads
  // outward and up while the lower lobe stays tucked toward the body.
  const LEFT_OUTLINE = [
    [398, 205], [352, 56], [232, -24], [66, 12], [-30, 162], [24, 316], [166, 452], [332, 420], [372, 298],
  ];

  const cellById = Object.fromEntries(S.CELLS.map((c) => [c.id, c]));
  const cellCenter = (id) => [cx(cellById[id].col), cy(cellById[id].row)];

  /* ------------------------------ build board ------------------------------ */

  const board = $('board');
  const refs = { cells: {}, notes: {}, pairLines: {}, pairLabels: {} };

  function buildDefs() {
    const defs = el('defs');
    const addGradient = (id, from, to, x1, y1, x2, y2) => {
      const g = el('linearGradient', { id, x1, y1, x2, y2 });
      g.appendChild(el('stop', { offset: '0%', 'stop-color': from }));
      g.appendChild(el('stop', { offset: '100%', 'stop-color': to }));
      defs.appendChild(g);
    };
    addGradient('gradWingL', 'rgba(56,225,255,0.30)', 'rgba(120,110,255,0.16)', '0%', '0%', '100%', '100%');
    addGradient('gradWingR', 'rgba(168,121,255,0.30)', 'rgba(56,225,255,0.16)', '0%', '0%', '100%', '100%');
    addGradient('gradBody', 'rgba(190,150,255,0.55)', 'rgba(120,200,255,0.35)', '0%', '0%', '0%', '100%');
    addGradient('gradGiven', 'rgba(58,96,168,0.95)', 'rgba(40,68,132,0.95)', '0%', '0%', '0%', '100%');
    board.appendChild(defs);
  }

  function buildBoard() {
    buildDefs();

    const leftPath = smoothClosedPath(LEFT_OUTLINE);

    // 1. wing fills (the mirrored right wing needs its own frozen transform on an inner node so the
    //    CSS fold animation can still apply to the outer group).
    const fills = el('g', { id: 'fillsLayer' });
    fills.appendChild(el('g', { class: 'wing wing-left' }, [el('path', { class: 'wing-fill-left', d: leftPath })]));
    const rightFillInner = el('g', { transform: `translate(${2 * cx(5)},0) scale(-1,1)` }, [el('path', { class: 'wing-fill-right', d: leftPath })]);
    fills.appendChild(el('g', { class: 'wing wing-right' }, [rightFillInner]));
    board.appendChild(fills);

    // 2. body, antennae, fold seam
    const body = el('g', { id: 'bodyLayer', class: 'deco' });
    const bc = cx(5);
    body.appendChild(el('line', { class: 'fold-seam', x1: bc, y1: -60, x2: bc, y2: 470, stroke: 'rgba(168,121,255,0.75)', 'stroke-width': 2.5, 'stroke-dasharray': '10 10' }));
    body.appendChild(el('path', {
      class: 'body-fill',
      d: `M ${bc} 24 C ${bc + 30} 24, ${bc + 42} 62, ${bc + 42} 112 C ${bc + 42} 172, ${bc + 30} 222, ${bc + 30} 252 C ${bc + 30} 302, ${bc + 42} 352, ${bc + 42} 402 C ${bc + 42} 442, ${bc + 25} 460, ${bc} 460 C ${bc - 25} 460, ${bc - 42} 442, ${bc - 42} 402 C ${bc - 42} 352, ${bc - 30} 302, ${bc - 30} 252 C ${bc - 30} 222, ${bc - 42} 172, ${bc - 42} 112 C ${bc - 42} 62, ${bc - 30} 24, ${bc} 24 Z`,
    }));
    body.appendChild(el('path', { class: 'antenna', d: `M ${bc - 12} 36 C ${bc - 30} -4, ${bc - 46} -22, ${bc - 68} -50` }));
    body.appendChild(el('path', { class: 'antenna', d: `M ${bc + 12} 36 C ${bc + 30} -4, ${bc + 46} -22, ${bc + 68} -50` }));
    for (const row of [2, 3, 4]) {
      body.appendChild(el('line', { class: 'body-line', x1: bc - 38, y1: cy(row), x2: bc + 38, y2: cy(row) }));
    }
    body.appendChild(el('circle', { class: 'body-line', cx: bc, cy: 24, r: 5, fill: 'rgba(190,160,255,0.75)', stroke: 'none' }));
    board.appendChild(body);

    // 3. veins + cells, one group per wing so the fold animation moves them together
    const cellsLayer = el('g', { id: 'cellsLayer' });
    const wingVeins = { left: el('g', { class: 'deco' }), right: el('g', { class: 'deco' }) };
    for (const vein of S.VEINS) {
      const effective = vein.cells.length >= 3;
      const parts = vein.cells.map((id) => cellCenter(id));
      const d = parts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' ');
      wingVeins[vein.wing].appendChild(el('path', { class: `vein${effective ? '' : ' decor'}`, d }));
    }

    for (const wing of ['left', 'right']) {
      const group = el('g', { class: `wing wing-${wing}` });
      group.appendChild(wingVeins[wing]);
      for (const cell of S.CELLS.filter((c) => c.role === 'cell' && c.wing === wing)) {
        group.appendChild(buildCell(cell));
      }
      cellsLayer.appendChild(group);
    }
    board.appendChild(cellsLayer);

    // 4. fold overlay: pair lines + sum labels, drawn between the *folded* cell positions
    const overlay = el('g', { id: 'overlayLayer', class: 'deco' });
    for (const [left, right] of S.MIRROR_PAIRS) {
      const y = cy(cellById[left].row);
      const x1 = cx(cellById[left].col) + FOLD_SHIFT;
      const x2 = cx(cellById[right].col) - FOLD_SHIFT;
      const path = el('path', { class: 'pairline', d: `M ${x1} ${y} C ${x1 + 70} ${y - 30}, ${x2 - 70} ${y - 30}, ${x2} ${y}` });
      overlay.appendChild(path);
      refs.pairLines[left] = path;
      const label = el('text', { class: 'pairlabel', x: cx(5), y: y - 26 });
      overlay.appendChild(label);
      refs.pairLabels[left] = label;
    }
    board.appendChild(overlay);
  }

  function buildCell(cell) {
    const x = cx(cell.col);
    const y = cy(cell.row);
    const g = el('g', { class: 'cell', 'data-cell': cell.id, tabindex: '0', role: 'button', 'aria-label': `${cell.id}, empty` });
    g.appendChild(el('rect', { class: 'cell-hit', x: x - 46, y: y - 46, width: 92, height: 92, rx: 24 }));
    g.appendChild(el('rect', { class: 'cell-face', x: x - CELL_HALF, y: y - CELL_HALF, width: CELL_HALF * 2, height: CELL_HALF * 2, rx: 20 }));
    g.appendChild(el('text', { class: 'cell-value', x, y, 'data-role': 'value' }));
    const notes = {};
    for (let d = 1; d <= 6; d += 1) {
      const col = (d - 1) % 3;
      const row = Math.floor((d - 1) / 3);
      const t = el('text', { class: 'note', x: x + (col - 1) * 26, y: y + (row - 1) * 22, 'data-note': d });
      g.appendChild(t);
      notes[d] = t;
    }
    refs.cells[cell.id] = g;
    refs.notes[cell.id] = notes;
    return g;
  }

  /* ------------------------------ render ------------------------------ */

  let historyCache = null;

  function fmtTime(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const m = String(Math.floor(total / 60)).padStart(2, '0');
    const s = String(total % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function renderHeader() {
    $('difficultyLabel').textContent = game.difficulty.charAt(0).toUpperCase() + game.difficulty.slice(1);
    $('dateLabel').textContent = game.dateKey;
    $('puzzleIdLabel').textContent = game.id.replace('shape-shift-easy-', '');
    $('timerLabel').textContent = fmtTime(game.elapsedMs);
  }

  function renderCells() {
    const bad = GS.conflicts(game);
    const partner = GS.partnerOf(game);
    for (const id of S.CELL_IDS) {
      const g = refs.cells[id];
      const value = game.values[id];
      const given = GS.isGiven(game, id);
      g.classList.toggle('given', given);
      g.classList.toggle('selected', game.selected === id);
      g.classList.toggle('partner', partner === id && game.selected !== id);
      g.classList.toggle('conflict', bad.has(id));
      g.classList.toggle('solved', game.completed);
      const valueNode = g.querySelector('[data-role="value"]');
      valueNode.textContent = value == null ? '' : String(value);
      for (let d = 1; d <= 6; d += 1) {
        const noteNode = refs.notes[id][d];
        const show = value == null && (game.notes[id] || []).includes(d);
        noteNode.textContent = show ? String(d) : '';
      }
      const label = value == null ? 'empty' : String(value);
      g.setAttribute('aria-label', `${id}, ${given ? 'given ' : ''}${label}`);
    }
    // Dim digits already committed elsewhere in the selected cell's wing.
    const wing = game.selected ? S.wingOf(game.selected) : null;
    const wingIds = wing === 'left' ? S.LEFT_IDS : wing === 'right' ? S.RIGHT_IDS : [];
    document.querySelectorAll('.numpad button[data-digit]').forEach((btn) => {
      const d = Number(btn.dataset.digit);
      const used = wingIds.some((id) => game.values[id] === d);
      btn.classList.toggle('used', used);
    });
  }

  function renderFold() {
    const folded = game.foldView === 'fold';
    board.classList.toggle('is-fold', folded);
    $('openBtn').setAttribute('aria-pressed', String(!folded));
    $('foldBtn').setAttribute('aria-pressed', String(folded));
    $('foldHint').textContent = folded
      ? 'Wings folded: each pair Lx + Rx must sum to 7. Clues and your entries are unchanged.'
      : 'Wings open: each wing uses 1\u20136 exactly once, and every vein is strictly monotonic.';

    for (const pair of GS.foldPairs(game)) {
      const line = refs.pairLines[pair.left];
      const label = refs.pairLabels[pair.left];
      const pending = pair.sum == null;
      const ok = pair.satisfied;
      line.classList.toggle('bad', !pending && !ok);
      label.classList.toggle('bad', !pending && !ok);
      label.textContent = pending ? `${pair.left[1]}\u2194${pair.right[1]}` : (ok ? '7 \u2713' : `${pair.sum} \u2717`);
    }

    const rows = GS.foldPairs(game).map((pair) => {
      const state = pair.sum == null ? 'pending' : pair.satisfied ? 'ok' : 'bad';
      const sum = pair.sum == null ? '\u2013' : `${pair.sum}${pair.satisfied ? ' \u2713' : ' \u2717'}`;
      const cls = (v) => (v == null ? 'val empty' : 'val');
      return `<div class="pair-row ${state}"><span class="c">${pair.left}</span><span class="${cls(pair.a)}">${pair.a == null ? '\u00b7' : pair.a}</span><span class="c">+</span><span class="${cls(pair.b)}">${pair.b == null ? '\u00b7' : pair.b}</span><span class="c">${pair.right}</span><span class="sum">${sum}</span></div>`;
    });
    $('pairs').innerHTML = rows.join('');
  }

  function renderStatus() {
    const p = GS.progress(game);
    $('filledLabel').textContent = `${p.filled}/${p.total}`;
    $('conflictLabel').textContent = String(p.conflicts);
    $('progressFill').style.width = `${Math.round((p.filled / p.total) * 100)}%`;
    $('undoBtn').disabled = game.history.length === 0;
    $('notesBtn').classList.toggle('toggled', game.mode === 'notes');
    $('notesBtn').setAttribute('aria-pressed', String(game.mode === 'notes'));
    const banner = $('doneBanner');
    banner.classList.toggle('show', game.completed);
    if (game.completed) {
      const record = GS.completionFor(history, game.dateKey, game.difficulty);
      const best = record ? fmtTime(record.elapsedMs) : fmtTime(game.elapsedMs);
      $('doneSub').textContent = `Solved in ${fmtTime(game.elapsedMs)}. Best today ${best}.`;
    }
  }

  function renderAll() {
    renderHeader();
    renderCells();
    renderFold();
    renderStatus();
  }

  /* ------------------------------ toast ------------------------------ */

  function toast(message, html) {
    const node = $('toast');
    if (html) node.innerHTML = message;
    else node.textContent = message;
    node.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove('show'), 3400);
  }

  /* ------------------------------ persist ------------------------------ */

  let lastSave = 0;
  function persist(force) {
    const now = Date.now();
    if (!force && now - lastSave < 800) return;
    lastSave = now;
    store(SAVE_KEY, JSON.stringify({ ...GS.toSave(game), savedAt: now }));
  }

  function maybeFinish() {
    if (!game.completed) return;
    history = GS.recordCompletion(history, {
      dateKey: game.dateKey,
      difficulty: game.difficulty,
      ruleVersion: game.ruleVersion,
      elapsedMs: game.elapsedMs,
      completedAt: game.completedAt || Date.now(),
    });
    saveHistory(history);
    toast('Solved. Your time is saved for today.');
    renderStatus();
  }

  function act(fn) {
    fn();
    renderAll();
    persist(true);
    maybeFinish();
  }

  /* ------------------------------ interaction ------------------------------ */

  function selectCell(id) {
    GS.selectCell(game, id);
    renderAll();
    persist();
  }

  function buildNumpad() {
    const pad = $('numpad');
    pad.innerHTML = '';
    for (let d = 1; d <= 6; d += 1) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.digit = String(d);
      b.textContent = String(d);
      b.setAttribute('aria-label', `Enter ${d}`);
      b.addEventListener('click', () => act(() => {
        const before = game.completed;
        GS.input(game, d);
        if (game.mode === 'notes' && !before) {
          // notes are a preview, keep the read-out quiet
        }
      }));
      pad.appendChild(b);
    }
    const erase = document.createElement('button');
    erase.type = 'button';
    erase.className = 'pad-erase wide';
    erase.id = 'padErase';
    erase.textContent = 'Erase cell';
    erase.style.gridColumn = 'span 3';
    erase.addEventListener('click', () => act(() => GS.erase(game)));
    pad.appendChild(erase);
  }

  function setFoldView(view) {
    GS.setFoldView(game, view);
    renderFold();
    persist(true);
  }

  function wire() {
    const cellLayer = board;
    cellLayer.addEventListener('click', (event) => {
      const g = event.target.closest('.cell');
      if (g) selectCell(g.dataset.cell);
    });
    cellLayer.addEventListener('keydown', (event) => {
      const g = event.target.closest('.cell');
      if (!g) return;
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectCell(g.dataset.cell); }
      const step = { ArrowLeft: -1, ArrowRight: 1 };
      if (event.key in step) {
        event.preventDefault();
        const idx = S.CELL_IDS.indexOf(g.dataset.cell);
        selectCell(S.CELL_IDS[(idx + step[event.key] + S.CELL_IDS.length) % S.CELL_IDS.length]);
      }
    });

    $('openBtn').addEventListener('click', () => setFoldView('open'));
    $('foldBtn').addEventListener('click', () => setFoldView('fold'));

    $('notesBtn').addEventListener('click', () => act(() => GS.setMode(game, game.mode === 'notes' ? 'value' : 'notes')));
    $('eraseBtn').addEventListener('click', () => act(() => GS.erase(game)));
    $('undoBtn').addEventListener('click', () => act(() => GS.undo(game)));
    $('restartBtn').addEventListener('click', () => {
      act(() => GS.restart(game));
      toast('Board reset to the starting clues.');
    });
    $('hintBtn').addEventListener('click', () => {
      const h = GS.hint(game);
      if (!h) { toast('No hint available: there is no unique deduction from here.'); return; }
      GS.selectCell(game, h.cell);
      act(() => GS.input(game, h.value));
      const names = { A: 'Rule A (unique digits in the wing)', B: 'Rule B (fold sum 7)', C: 'Rule C (strictly monotonic vein)', unique: 'the unique solution' };
      toast(`<span class="rule">${names[h.rule] || h.rule}</span> \u2014 ${h.detail}.`, true);
    });

    $('rulesBtn').addEventListener('click', () => $('rulesModal').classList.add('show'));
    $('rulesClose').addEventListener('click', () => $('rulesModal').classList.remove('show'));
    $('rulesModal').addEventListener('click', (event) => { if (event.target === $('rulesModal')) $('rulesModal').classList.remove('show'); });

    document.addEventListener('keydown', (event) => {
      if (event.metaKey || event.ctrlKey) {
        if (event.key.toLowerCase() === 'z') { event.preventDefault(); act(() => GS.undo(game)); }
        return;
      }
      if (event.target.closest && event.target.closest('.modal')) return;
      if (event.key >= '1' && event.key <= '6') { event.preventDefault(); act(() => GS.input(game, Number(event.key))); return; }
      if (event.key === 'Backspace' || event.key === 'Delete') { event.preventDefault(); act(() => GS.erase(game)); return; }
      if (event.key.toLowerCase() === 'n') { act(() => GS.setMode(game, game.mode === 'notes' ? 'value' : 'notes')); return; }
      if (event.key.toLowerCase() === 'f') { setFoldView(game.foldView === 'fold' ? 'open' : 'fold'); return; }
      if (event.key === 'Escape') $('rulesModal').classList.remove('show');
    });

    window.addEventListener('beforeunload', () => persist(true));
    document.addEventListener('visibilitychange', () => { if (document.hidden) persist(true); });
  }

  /* ------------------------------ boot ------------------------------ */

  function startClock() {
    setInterval(() => {
      if (!game || game.completed || document.hidden) return;
      game.elapsedMs += 1000;
      $('timerLabel').textContent = fmtTime(game.elapsedMs);
    }, 1000);
    setInterval(() => persist(), 5000);
  }

  function boot() {
    buildBoard();
    buildNumpad();
    wire();

    if (!game) {
      toast('No puzzle could be resolved for today.');
      return;
    }

    const saved = (() => { try { return JSON.parse(read(SAVE_KEY) || 'null'); } catch (err) { return null; } })();
    if (saved && saved.id === game.id && saved.ruleVersion === game.ruleVersion) {
      GS.applySave(game, saved);
      GS.selectCell(game, S.CELL_IDS.find((id) => !GS.isGiven(game, id)) || S.CELL_IDS[0]);
    } else {
      GS.selectCell(game, S.CELL_IDS.find((id) => !GS.isGiven(game, id)) || S.CELL_IDS[0]);
    }
    if (queryParam('fold') === '1') game.foldView = 'fold';

    renderAll();
    startClock();
  }

  // Exposed so the browser acceptance test can assert on the same state the UI renders.
  window.__shapeShift = {
    engine: E,
    game: () => game,
    history: () => history,
    image: {
      cellRect: (id) => refs.cells[id].querySelector('.cell-face').getBoundingClientRect(),
      boardRect: () => board.getBoundingClientRect(),
      foldView: () => game.foldView,
    },
    actions: {
      select: (id) => selectCell(id),
      input: (v) => act(() => GS.input(game, v)),
      erase: () => act(() => GS.erase(game)),
      undo: () => act(() => GS.undo(game)),
      restart: () => act(() => GS.restart(game)),
      hint: () => GS.hint(game),
      toggleNotes: () => act(() => GS.setMode(game, game.mode === 'notes' ? 'value' : 'notes')),
      setFold: (v) => setFoldView(v),
    },
    puzzle,
    saveNow: () => persist(true),
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
