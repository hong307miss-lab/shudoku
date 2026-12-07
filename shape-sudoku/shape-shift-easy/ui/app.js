'use strict';

/**
 * Kali's Sudoku - Shape Shift Easy : browser demo.
 *
 * Thin view layer. Every rule, every puzzle and every state transition comes from
 * `window.ShapeShiftEngine` (the same solver / generator / manifest / game-state modules the node
 * tests use). This file only draws the butterfly and forwards clicks and keys.
 *
 * The player-facing UI never shows internal identifiers (series / variant / cell ids / rule jargon)
 * and never reveals the answer. A `?debug=1` query flag turns on a separate debug bar with cell ids
 * and a reveal button, so that test tooling exists without leaking into normal play.
 */

(function () {
  const E = window.ShapeShiftEngine;
  const S = E.ShapeShift;
  const GS = E.GameState;
  const M = E.Manifest;

  const STEP = 100;
  const PAD = 70;
  const CELL_HALF = 44;      // every digit box is the same 88x88 square
  const HIT_HALF = 50;       // a slightly larger, forgiving click/touch target
  const FOLD_SHIFT = 112;    // how far each wing slides toward the body when folded
  const VALUE_FONT = 46;

  const cx = (col) => PAD + (col - 1) * STEP;
  const cy = (row) => PAD + (row - 1) * STEP;
  const BODY_X = cx(5);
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

  const TEST_DATE = queryParam('date');
  const DEBUG = queryParam('debug') === '1';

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

  // Normal play always uses today's Asia/Tokyo challenge day. `?date=` is an explicit test mode.
  const dateKey = TEST_DATE || GS.todayKey('Asia/Tokyo');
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

  /** Smooth closed Catmull-Rom outline through `points`, so the wings are curves, not blobs. */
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

  // Two lobes per wing. The forewing sweeps up and outward; the hindwing is smaller and tucks
  // downward. Every cell of the left wing (L1..L6) sits inside one of the two lobes; the right
  // wing is the same geometry mirrored about the body, so the silhouette is symmetric by design.
  const LEFT_FOREWING = [
    [400, 96], [318, -44], [128, -104], [-44, -18], [-70, 150], [48, 266], [236, 252], [372, 196],
  ];
  const LEFT_HINDWING = [
    [304, 252], [150, 244], [-46, 270], [-70, 372], [40, 480], [196, 456], [268, 372], [304, 320],
  ];
  const LEFT_PATH_FORE = smoothClosedPath(LEFT_FOREWING);
  const LEFT_PATH_HIND = smoothClosedPath(LEFT_HINDWING);

  const cellById = Object.fromEntries(S.CELLS.map((c) => [c.id, c]));
  const cellCenter = (id) => [cx(cellById[id].col), cy(cellById[id].row)];

  /* ------------------------------ build board ------------------------------ */

  const board = $('board');
  const refs = { cells: {}, notes: {}, veins: [], wingFaces: [] };

  function buildDefs() {
    const defs = el('defs');
    const addGradient = (id, stops, x1, y1, x2, y2) => {
      const g = el('linearGradient', { id, x1, y1, x2, y2 });
      for (const [offset, color] of stops) g.appendChild(el('stop', { offset, 'stop-color': color }));
      defs.appendChild(g);
    };
    addGradient('gradWingL', [['0%', 'rgba(56,225,255,0.60)'], ['70%', 'rgba(96,140,255,0.42)'], ['100%', 'rgba(150,110,255,0.30)']], '0%', '0%', '100%', '100%');
    addGradient('gradWingR', [['0%', 'rgba(168,121,255,0.58)'], ['70%', 'rgba(96,160,255,0.42)'], ['100%', 'rgba(56,225,255,0.30)']], '0%', '0%', '100%', '100%');
    addGradient('gradBody', [['0%', 'rgba(206,176,255,0.96)'], ['100%', 'rgba(126,150,255,0.86)']], '0%', '0%', '0%', '100%');
    addGradient('gradThorax', [['0%', 'rgba(224,204,255,0.98)'], ['100%', 'rgba(150,170,255,0.9)']], '0%', '0%', '0%', '100%');
    addGradient('gradGiven', [['0%', 'rgba(74,120,196,0.98)'], ['100%', 'rgba(46,76,142,0.98)']], '0%', '0%', '0%', '100%');
    board.appendChild(defs);
  }

  function wingFaces(wing) {
    const grad = wing === 'left' ? 'grad-l' : 'grad-r';
    return [
      el('path', { class: `wing-face wing-fore ${grad}`, d: LEFT_PATH_FORE }),
      el('path', { class: `wing-face wing-hind ${grad}`, d: LEFT_PATH_HIND }),
    ];
  }

  function buildWingFill(wing) {
    const faces = wingFaces(wing);
    refs.wingFaces.push(...faces);
    if (wing === 'left') return el('g', { class: 'wing wing-left' }, faces);
    const mirrored = el('g', { transform: `translate(${2 * BODY_X},0) scale(-1,1)` }, faces);
    return el('g', { class: 'wing wing-right' }, [mirrored]);
  }

  function buildBody() {
    const g = el('g', { id: 'bodyLayer', class: 'deco' });
    const bx = BODY_X;
    // abdomen: one tapered shape, no row lines, so it never reads as four fillable boxes
    g.appendChild(el('path', {
      class: 'body-abdomen',
      d: `M ${bx} 148 C ${bx + 28} 148, ${bx + 32} 198, ${bx + 27} 248 C ${bx + 21} 300, ${bx + 28} 356, ${bx + 20} 406 C ${bx + 14} 444, ${bx + 7} 468, ${bx} 468 C ${bx - 7} 468, ${bx - 14} 444, ${bx - 20} 406 C ${bx - 28} 356, ${bx - 21} 300, ${bx - 27} 248 C ${bx - 32} 198, ${bx - 28} 148, ${bx} 148 Z`,
    }));
    for (const y of [236, 312, 388]) {
      g.appendChild(el('path', { class: 'body-seg', d: `M ${bx - 17} ${y} Q ${bx} ${y + 10} ${bx + 17} ${y}` }));
    }
    // thorax: a rounded shield between the wings
    g.appendChild(el('path', {
      class: 'body-thorax',
      d: `M ${bx} 60 C ${bx + 28} 60, ${bx + 37} 92, ${bx + 35} 124 C ${bx + 33} 150, ${bx + 20} 160, ${bx} 160 C ${bx - 20} 160, ${bx - 33} 150, ${bx - 35} 124 C ${bx - 37} 92, ${bx - 28} 60, ${bx} 60 Z`,
    }));
    g.appendChild(el('circle', { class: 'body-head', cx: bx, cy: 38, r: 15 }));
    g.appendChild(el('path', { class: 'antenna', d: `M ${bx - 8} 28 C ${bx - 38} -6, ${bx - 62} -40, ${bx - 94} -74` }));
    g.appendChild(el('path', { class: 'antenna', d: `M ${bx + 8} 28 C ${bx + 38} -6, ${bx + 62} -40, ${bx + 94} -74` }));
    g.appendChild(el('circle', { class: 'antenna-tip', cx: bx - 94, cy: -74, r: 5 }));
    g.appendChild(el('circle', { class: 'antenna-tip', cx: bx + 94, cy: -74, r: 5 }));
    g.appendChild(el('line', { class: 'fold-seam', x1: bx, y1: -92, x2: bx, y2: 486 }));
    return g;
  }

  function wingVeins(wing) {
    const group = el('g', { class: 'vein-layer deco' });
    for (const vein of S.VEINS.filter((v) => v.wing === wing)) {
      const effective = vein.cells.length >= 3;
      const parts = vein.cells.map((id) => cellCenter(id));
      const d = parts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' ');
      const path = el('path', { class: `vein${effective ? '' : ' decor'}`, d });
      group.appendChild(path);
      refs.veins.push(path);
    }
    return group;
  }

  function buildCell(cell) {
    const x = cx(cell.col);
    const y = cy(cell.row);
    const g = el('g', { class: 'cell', 'data-cell': cell.id, tabindex: '0', role: 'button', 'aria-label': `${cell.id}, empty` });
    g.appendChild(el('rect', { class: 'cell-hit', x: x - HIT_HALF, y: y - HIT_HALF, width: HIT_HALF * 2, height: HIT_HALF * 2, rx: 24 }));
    g.appendChild(el('rect', { class: 'cell-face', x: x - CELL_HALF, y: y - CELL_HALF, width: CELL_HALF * 2, height: CELL_HALF * 2, rx: 18 }));
    g.appendChild(el('text', { class: 'cell-value', x, y, 'data-role': 'value' }));
    const notes = {};
    for (let d = 1; d <= 6; d += 1) {
      const col = (d - 1) % 3;
      const row = Math.floor((d - 1) / 3);
      const t = el('text', { class: 'note', x: x + (col - 1) * 25, y: y + (row - 1) * 21, 'data-note': d });
      g.appendChild(t);
      notes[d] = t;
    }
    const cid = el('text', { class: 'cell-id', x: x - CELL_HALF + 9, y: y - CELL_HALF + 19, 'data-role': 'cid' });
    cid.textContent = cell.id;
    g.appendChild(cid);
    refs.cells[cell.id] = g;
    refs.notes[cell.id] = notes;
    return g;
  }

  function buildWingLayer(wing) {
    const group = el('g', { class: `wing wing-${wing}` });
    group.appendChild(wingVeins(wing));
    for (const cell of S.CELLS.filter((c) => c.role === 'cell' && c.wing === wing)) group.appendChild(buildCell(cell));
    return group;
  }

  function buildBoard() {
    buildDefs();
    const fills = el('g', { id: 'fillsLayer' });
    fills.appendChild(buildWingFill('left'));
    fills.appendChild(buildWingFill('right'));
    board.appendChild(fills);
    board.appendChild(buildBody());
    const cellsLayer = el('g', { id: 'cellsLayer' });
    cellsLayer.appendChild(buildWingLayer('left'));
    cellsLayer.appendChild(buildWingLayer('right'));
    board.appendChild(cellsLayer);
  }

  /* ------------------------------ render ------------------------------ */

  function fmtTime(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const m = String(Math.floor(total / 60)).padStart(2, '0');
    const s = String(total % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function renderHeader() {
    $('dateLabel').textContent = game.dateKey;
    $('timerLabel').textContent = fmtTime(game.elapsedMs);
    $('difficultyLabel').textContent = game.difficulty === 'easy' ? 'Easy' : game.difficulty;
    const badge = $('testBadge');
    if (badge) badge.hidden = !TEST_DATE;
    if (DEBUG) {
      $('debugBar').hidden = false;
      $('debugInfo').textContent = `${game.id} \u00b7 rule ${game.ruleVersion || 'v0'} \u00b7 ${Object.keys(game.givens).length} clues`;
    }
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
      g.querySelector('[data-role="value"]').textContent = value == null ? '' : String(value);
      for (let d = 1; d <= 6; d += 1) {
        const noteNode = refs.notes[id][d];
        noteNode.textContent = value == null && (game.notes[id] || []).includes(d) ? String(d) : '';
      }
      const label = value == null ? 'empty' : String(value);
      g.setAttribute('aria-label', `${id}, ${given ? 'given ' : ''}${label}`);
    }
    const wing = game.selected ? S.wingOf(game.selected) : null;
    const wingIds = wing === 'left' ? S.LEFT_IDS : wing === 'right' ? S.RIGHT_IDS : [];
    document.querySelectorAll('.numpad button[data-digit]').forEach((btn) => {
      btn.classList.toggle('used', wingIds.some((id) => game.values[id] === Number(btn.dataset.digit)));
    });
  }

  function renderFold() {
    const folded = game.foldView === 'fold';
    board.classList.toggle('is-fold', folded);
    document.body.classList.toggle('fold-view', folded);
    const strip = $('foldStrip');
    if (strip) {
      strip.hidden = !folded;
      strip.setAttribute('aria-hidden', String(!folded));
    }
    $('openBtn').setAttribute('aria-pressed', String(!folded));
    $('foldBtn').setAttribute('aria-pressed', String(folded));
    $('foldHint').textContent = folded
      ? 'Wings folded: each mirrored pair must sum to 7. Clues and your entries are unchanged.'
      : 'Wings open: each wing uses 1\u20136 exactly once, and every vein is strictly monotonic.';

    const pairs = GS.foldPairs(game);
    if (strip) {
      $('foldPairs').innerHTML = pairs.map((pair) => {
        const state = pair.sum == null ? 'pending' : pair.satisfied ? 'ok' : 'bad';
        const side = (v) => (v == null ? '<span class="side empty">\u00b7</span>' : `<span class="side">${v}</span>`);
        const eq = pair.sum == null ? '= ?' : `= ${pair.sum} ${pair.satisfied ? '\u2713' : '\u2717'}`;
        return `<div class="fold-pair ${state}">${side(pair.a)}<span class="op">+</span>${side(pair.b)}<span class="eq">${eq}</span></div>`;
      }).join('');
    }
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
      b.addEventListener('click', () => act(() => GS.input(game, d)));
      pad.appendChild(b);
    }
    const erase = document.createElement('button');
    erase.type = 'button';
    erase.className = 'pad-erase';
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
    board.addEventListener('click', (event) => {
      const g = event.target.closest('.cell');
      if (g) selectCell(g.dataset.cell);
    });
    board.addEventListener('keydown', (event) => {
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
      const names = { A: 'A wing already uses 1\u20136', B: 'the fold sums to 7', C: 'the vein must keep rising or falling', unique: 'only one answer fits' };
      toast(`<span class="rule">${names[h.rule] || h.rule}</span> \u2014 ${h.detail}.`, true);
    });

    $('rulesBtn').addEventListener('click', () => $('rulesModal').classList.add('show'));
    $('rulesClose').addEventListener('click', () => $('rulesModal').classList.remove('show'));
    $('rulesModal').addEventListener('click', (event) => { if (event.target === $('rulesModal')) $('rulesModal').classList.remove('show'); });

    if (DEBUG && $('debugReveal')) {
      $('debugReveal').addEventListener('click', () => {
        const sol = GS.solutionOf(game);
        if (!sol) { toast('Debug: no unique solution to reveal.'); return; }
        act(() => {
          for (const id of S.CELL_IDS) {
            if (GS.isGiven(game, id)) continue;
            GS.selectCell(game, id);
            GS.input(game, sol[id]);
          }
        });
      });
    }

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
    if (DEBUG) document.body.classList.add('debug');
    buildBoard();
    buildNumpad();
    wire();

    if (!game) {
      toast('No puzzle could be resolved for today.');
      return;
    }

    let saved = null;
    try { saved = JSON.parse(read(SAVE_KEY) || 'null'); } catch (err) { saved = null; }
    if (saved && saved.id === game.id && saved.ruleVersion === game.ruleVersion) GS.applySave(game, saved);
    const first = S.CELL_IDS.find((id) => !GS.isGiven(game, id)) || S.CELL_IDS[0];
    GS.selectCell(game, S.CELL_IDS.find((id) => !GS.isGiven(game, id)) || first);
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
      wingPath: (wing, lobe) => refs.wingFaces.find((p) => p.classList.contains(wing) && p.classList.contains(lobe)) || null,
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
