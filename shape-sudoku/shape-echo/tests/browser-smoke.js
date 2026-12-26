'use strict';

/**
 * Shape Echo — browser acceptance, layout measurement and screenshots (production build).
 *
 * It boots the REAL production page (`shape-sudoku/shape-echo/ui/index.html`) in a real headless
 * Chrome over the DevTools protocol and drives it the way a player does — clicks, keys, the tier
 * bar — then MEASURES the real on-screen click areas of the Hell flake at the four viewports the
 * round names (Discord 1226x560, short landscape 800x450, phones 390x844 and 360x800).
 *
 * The test is self-contained: it starts its own tiny server that serves the repository root and
 * answers the three read-only `/api/shape-echo/*` routes by calling the same module `server.js`
 * calls, and it refuses `/shape-sudoku/shape-echo/data/` exactly as production does — so a leaked
 * answer key or the list of future puzzles would fail the "no leak" check.
 *
 * What it proves:
 *   * five tiers render 12 / 18 / 24 / 42 / 30 cells (Hard is the re-laid V3 flake, 7 cells per arm);
 *   * Medium / Hard / Hell open into three named rungs (Level 1 gentlest -> Level 3 the lean base)
 *     and EVERY rung is playable at once — finishing Medium-1 never locks Medium-2/3 — while Free
 *     Play files each rung under its own save key (rungs never share progress);
 *   * the served Daily rungs of one day carry three DIFFERENT answers on every tier backed by an
 *     official frozen bank (Level 3 is the day's own base, Level 1/2 draw an earlier base), and Level 1
 *     stays the gentlest — that standard is waived ONLY for a tier still sitting on the temporary sample;
 *   * clicking any node (filled or blank) lights exactly TWO relations straight from the solver's
 *     constraints — the BLUE primary rim (A same 1-6 layer group) and the VIOLET secondary rim (D
 *     six-region band) — and never a third one: B (same petal) and C (same diameter) are demoted to
 *     a few short pale ice lines near the cell, so unrelated cells fade but the board stays readable;
 *   * the 1-6 keypad, Notes, Erase, Undo and the three-layer Hint all work;
 *   * a correct finish plays the crystal sequence once, writes exactly one record and shows the
 *     result card; a wrong finish is reported as wrong and never celebrated;
 *   * Daily and Free Play keep separate board, saves and records;
 *   * an unfinished board survives a refresh;
 *   * `prefers-reduced-motion` skips the sweep and shows the lit crystal at once;
 *   * at every viewport the 30-cell Hell board has no overlapping click areas, every cell is the
 *     topmost hit at its centre, and the digits stay readable.
 *
 * Usage:
 *   node tests/browser-smoke.js
 *   CHROME_PATH=/path/to/chrome node tests/browser-smoke.js
 */

const fs = require('fs');
const net = require('net');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const REPO = path.resolve(__dirname, '..', '..', '..');
const PAGE = '/shape-sudoku/shape-echo/ui/index.html';
// The SAME read-only endpoint module the server (and this test's own server) answers from — used to
// learn the exact rung a tier opens on, so a switch can wait for the real board rather than a guess.
const ECHO_API = require(path.join(REPO, 'api', 'shape-echo-daily.js'));
const OUT = process.env.SHAPE_ECHO_SHOTS || path.join(__dirname, '..', 'reports', 'screenshots');
// The DevTools port is probed for FREEDOM, not drawn at random: a stale headless Chrome left by an
// interrupted run can still hold a debug port, and a random pick that collides would let our
// /json/version probe answer from THAT browser and then hang the CDP session - the intermittent
// smoke-test timeout. Asking the OS for a currently-free port removes the whole failure mode.
let PORT = 0;
const freePort = () => new Promise((resolve, reject) => {
  const probe = net.createServer();
  probe.on('error', reject);
  probe.listen(0, '127.0.0.1', () => {
    const { port } = probe.address();
    probe.close(() => resolve(port));
  });
});

const TIERS = ['beginner', 'easy', 'medium', 'hard', 'hell'];
// Cells per tier: Beginner 12, Easy 18, Medium 24, Hard 42 (the re-laid V3 flake, 7 per arm),
// Hell 30 (5 per arm).
const CELL_COUNTS = { beginner: 12, easy: 18, medium: 24, hard: 42, hell: 30 };

// Is a tier still backed by the TEMPORARY sample rather than the official 400-day freeze? Read
// straight off the bank's own audit fields: an official bank is `verified` with one unique canonical
// per stored day, while the temporary Hard sample collapses 180 days onto a single canonical, so every
// rung necessarily serves the same key. Deriving it here means the strict "three different answers"
// check re-arms by itself the moment Hard's official bank lands — nothing to remember to undo.
const BANK = require(path.join(REPO, 'shape-sudoku', 'shape-echo', 'data', 'daily-bank.json'));
const isTemporarySample = (tier) => {
  const b = BANK.tiers && BANK.tiers[tier];
  return Boolean(b) && !(b.verified === true && b.entryCount > 0 && b.uniqueCanonicals === b.entryCount);
};

const VIEWPORTS = [
  { name: 'discord-1226x560', w: 1226, h: 560, mobile: false },
  { name: 'landscape-800x450', w: 800, h: 450, mobile: false },
  { name: 'mobile-390x844', w: 390, h: 844, mobile: true },
  { name: 'mobile-360x800', w: 360, h: 800, mobile: true },
];

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

function findChrome() {
  for (const c of CHROME_CANDIDATES) if (fs.existsSync(c)) return c;
  throw new Error('Chrome not found; set CHROME_PATH');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------ the tiny server ------------------------------ */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

function startServer() {
  const api = require(path.join(REPO, 'api', 'shape-echo-daily.js'));
  const sendJson = (res, status, body) => {
    const text = JSON.stringify(body);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(text);
  };

  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://local');
    const p = decodeURIComponent(u.pathname);

    if (p === '/api/shape-echo/meta') return sendJson(res, 200, api.meta());
    // The Universe lobby asks its room server for the Tokyo day; in this sandbox the room server is
    // absent, so answer the shape it expects and let the lobby carry on to the Shape catalogue.
    if (p === '/api/daily-date') return sendJson(res, 200, { ok: true, timeZone: 'Asia/Tokyo', dateKey: api.meta().today });
    if (p === '/api/shape-echo/daily') {
      const r = api.daily(u.searchParams.get('tier'), u.searchParams.get('date'), u.searchParams.get('level'));
      return sendJson(res, r.status, r.body);
    }
    if (p === '/api/shape-echo/freeplay') {
      const r = api.freeplay(u.searchParams.get('tier'), Number(u.searchParams.get('index')), u.searchParams.get('level'));
      return sendJson(res, r.status, r.body);
    }
    // The frozen banks are server-side data: never downloadable, exactly like production.
    if (p.startsWith('/shape-sudoku/shape-echo/data/')) return sendJson(res, 404, { ok: false, error: 'Not found.' });

    const rel = p === '/' ? '/index.html' : p;
    const file = path.join(REPO, rel);
    if (!file.startsWith(REPO)) { res.writeHead(403); res.end('forbidden'); return; }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(data);
    });
  });

  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/* ------------------------------ CDP client ------------------------------ */

function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const pending = new Map();
    const events = [];
    let id = 0;
    ws.onopen = () => resolve({
      ws,
      events,
      send(method, params = {}) {
        return new Promise((res, rej) => {
          const i = (id += 1);
          pending.set(i, { res, rej, method });
          ws.send(JSON.stringify({ id: i, method, params }));
        });
      },
      close: () => ws.close(),
    });
    ws.onerror = (e) => reject(new Error(`ws error: ${e.message || e}`));
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && pending.has(m.id)) {
        const pr = pending.get(m.id);
        pending.delete(m.id);
        if (m.error) pr.rej(new Error(`${pr.method}: ${m.error.message}`));
        else pr.res(m.result);
      } else {
        events.push(m);
      }
    };
  });
}

async function waitForLoad(client, timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (client.events.some((e) => e.method === 'Page.loadEventFired')) return;
    await sleep(80);
  }
}

async function evaluate(client, expression) {
  const r = await client.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(`eval failed: ${r.exceptionDetails.text} ${JSON.stringify(r.exceptionDetails.exception || {})}`);
  return r.result.value;
}

/** Poll an in-page boolean expression until it is true (or throw on timeout). */
async function waitFor(client, expression, timeout = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await evaluate(client, `!!(${expression})`)) return true;
    await sleep(70);
  }
  throw new Error(`waitFor timed out: ${expression}`);
}

const setViewport = (client, vp) => client.send('Emulation.setDeviceMetricsOverride', {
  width: vp.w, height: vp.h, deviceScaleFactor: 2, mobile: vp.mobile,
});

async function snapshot(client, vp, file) {
  await setViewport(client, vp);
  await sleep(320);
  const shot = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const target = path.join(OUT, file);
  const tmp = `${target}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, Buffer.from(shot.data, 'base64'));
  fs.rmSync(target, { force: true });
  fs.renameSync(tmp, target);
}

/* ------------------------------ click-area measurement ------------------------------ */

/**
 * Measure every on-screen cell: its real SCREEN-space hexagon outline (via the SVG CTM), its centre,
 * bbox and digit size, and whether it is actually the topmost element at its own centre. "Click areas
 * do not occlude" is decided by an exact convex-polygon intersection (SAT), not a centre-distance
 * proxy; "still clickable" is decided by `elementFromPoint`.
 */
async function measureCells(client) {
  const raw = await evaluate(client, `JSON.stringify((() => {
    const screenPts = (poly) => {
      const m = poly.getScreenCTM();
      return poly.getAttribute('points').trim().split(/\\s+/).map((pair) => {
        const [x, y] = pair.split(',').map(Number);
        return { x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f };
      });
    };
    const cells = [...document.querySelectorAll('.se-cell')].map((c) => {
      const poly = c.querySelector('polygon.se-pedestal');
      const r = poly.getBoundingClientRect();
      const cx = r.x + r.width / 2;
      const cy = r.y + r.height / 2;
      const top = document.elementFromPoint(cx, cy);
      const hitCell = top && top.closest ? top.closest('.se-cell') : null;
      return { id: c.dataset.cell, cx, cy, w: r.width, h: r.height, pts: screenPts(poly),
        hit: Boolean(hitCell) && hitCell.dataset.cell === c.dataset.cell };
    });
    const svg = document.querySelector('.se-flake');
    const vb = svg.viewBox.baseVal;
    const rb = svg.getBoundingClientRect();
    const scale = Math.min(rb.width / vb.width, rb.height / vb.height);
    const val = document.querySelector('.se-val');
    const em = val ? parseFloat(getComputedStyle(val).fontSize) : 0.42;
    return { cells, valFont: em * scale, svg: { w: rb.width, h: rb.height } };
  })())`);
  const data = JSON.parse(raw);
  const cells = data.cells;

  const axesOf = (poly) => {
    const ax = [];
    for (let i = 0; i < poly.length; i += 1) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const len = Math.hypot(-(b.y - a.y), b.x - a.x) || 1;
      ax.push({ x: -(b.y - a.y) / len, y: (b.x - a.x) / len });
    }
    return ax;
  };
  const project = (poly, ax) => {
    let mn = Infinity;
    let mx = -Infinity;
    for (const p of poly) { const d = p.x * ax.x + p.y * ax.y; mn = Math.min(mn, d); mx = Math.max(mx, d); }
    return [mn, mx];
  };
  const hexesOverlap = (A, B) => {
    for (const ax of [...axesOf(A), ...axesOf(B)]) {
      const [a0, a1] = project(A, ax);
      const [b0, b1] = project(B, ax);
      if (a1 <= b0 + 0.01 || b1 <= a0 + 0.01) return false;
    }
    return true;
  };

  let minCenter = Infinity;
  let overlapPairs = 0;
  let overlapSample = '';
  let unreachable = 0;
  let unreachableSample = '';
  for (let i = 0; i < cells.length; i += 1) {
    if (!cells[i].hit) { unreachable += 1; if (!unreachableSample) unreachableSample = cells[i].id; }
    for (let j = i + 1; j < cells.length; j += 1) {
      const d = Math.hypot(cells[i].cx - cells[j].cx, cells[i].cy - cells[j].cy);
      if (d < minCenter) minCenter = d;
      if (hexesOverlap(cells[i].pts, cells[j].pts)) {
        overlapPairs += 1;
        if (!overlapSample) overlapSample = `${cells[i].id}-${cells[j].id}`;
      }
    }
  }
  const hexW = cells.length ? cells[0].w : 0;
  return {
    count: cells.length,
    minCenter: Math.round(minCenter * 10) / 10,
    requiredCenter: Math.round(hexW * 10) / 10,
    overlapPairs,
    overlapSample,
    unreachable,
    unreachableSample,
    hexW: Math.round(hexW * 10) / 10,
    valFont: Math.round(data.valFont * 10) / 10,
    svg: { w: Math.round(data.svg.w), h: Math.round(data.svg.h) },
  };
}

/* ------------------------------ page actions (in-page) ------------------------------ */

const clickSel = (sel) => `(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; el.dispatchEvent(new MouseEvent('click', { bubbles: true })); return true; })()`;

/** Click a cell, then type a digit into it through the document keydown path. */
const fillCell = (id, value) => `(() => {
  const cell = document.querySelector('.se-cell[data-cell="' + ${JSON.stringify(id)} + '"]');
  if (!cell) return false;
  cell.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  document.dispatchEvent(new KeyboardEvent('keydown', { key: String(${JSON.stringify(value)}), bubbles: true }));
  return true;
})()`;

/** Fill many cells in one round-trip: { id: value, ... }. */
const fillMany = (plan) => `(() => {
  const plan = ${JSON.stringify(plan)};
  let n = 0;
  for (const id of Object.keys(plan)) {
    const cell = document.querySelector('.se-cell[data-cell="' + id + '"]');
    if (!cell) continue;
    cell.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: String(plan[id]), bubbles: true }));
    n += 1;
  }
  return n;
})()`;

/** The first still-editable cell of the board on screen (null when the board is fully given). */
const BLANK_CELL = `(() => {
  const given = new Set([...document.querySelectorAll('.se-pedestal.is-given')].map((p) => p.closest('.se-cell').dataset.cell));
  return [...document.querySelectorAll('.se-cell')].map((c) => c.dataset.cell).find((x) => !given.has(x)) || null;
})()`;

/** The painted given-cell set right now — the board's own fingerprint, used to tell one painted
 *  board from the next when a rung is switched and the change is asynchronous. */
const GIVEN_FINGERPRINT = `JSON.stringify([...document.querySelectorAll('.se-pedestal.is-given')].map((p) => p.closest('.se-cell').dataset.cell).sort())`;

/**
 * Wait until the painted board is no longer `before` — the moment a rung switch has really landed.
 * A sub-level button reads `is-active` the instant it is clicked, but the rung's board is fetched and
 * painted ASYNCHRONOUSLY. Free Play is the worse case: unlike Daily it may issue SEVERAL sequential
 * requests (it re-rolls its random pick to dodge recently seen puzzles), so the window between the
 * button turning active and the new board appearing is wide enough that a fill can land on the rung
 * just left and be filed under ITS save key. Rungs of a tier carry different given counts, so their
 * fingerprints always differ; waiting for that difference pins the board to the rung that was picked.
 */
async function waitForBoardChange(client, before, timeout = 8000) {
  await waitFor(client, `(${GIVEN_FINGERPRINT}) !== ${JSON.stringify(before)}`, timeout);
}

/**
 * A digit the FORMAL keypad still offers — never one whose copies already hit the board's layer
 * ceiling (Beginner 2 … Hell 6). The fill aid must take a digit that still has a FREE copy: a key
 * that is only "usable" because the current cell already carries it (the correction exemption) would
 * be blocked the moment the fill aid clicks a different, blank cell, so we key off `is-full` (the
 * spent-copies fact) rather than `disabled` (which folds in that exemption).
 */
const AVAIL_DIGIT = `(() => { const b = [...document.querySelectorAll('.se-keypad .se-key')].find((k) => !k.classList.contains('is-full') && k.dataset.val); return b ? Number(b.dataset.val) : null; })()`;

/** The first cell that holds no REAL digit yet (given or placed) — a neutral selection to judge the
 *  spent-key block from, since a cell that already carries the spent digit keeps its key usable. */
const EMPTY_CELL = `(() => [...document.querySelectorAll('.se-cell')].map((c) => c.dataset.cell).find((id) => !document.querySelector('.se-cell[data-cell="' + id + '"] text.se-val')) || null)()`;

async function switchTier(client, tier, level = 3) {
  await evaluate(client, clickSel(`.se-tab[data-tier="${tier}"]`));
  // A sub-levelled tier (Medium / Hard / Hell) shows the rung strip; pick the requested rung. No rung
  // is locked any more, so the click always takes. Every rung draws the same board size, so the wait
  // below is on the cell count, not the rung.
  const bar = await evaluate(client, `(() => { const b = document.querySelector('.se-levelbar'); return !!b && !b.hidden; })()`);
  if (bar) await evaluate(client, clickSel(`.se-level[data-level="${level}"]`));
  await waitFor(client, `document.querySelectorAll('.se-cell').length === ${CELL_COUNTS[tier]}`);
  // The board arrives ASYNCHRONOUSLY: `loadDailyPuzzle` fetches then calls `newPuzzle`, so the tab /
  // rung click returns long before the new puzzle is painted. A caller that acts at once (a restart, a
  // fill) would then be looking at the PREVIOUS board — and a save left on the previous rung can carry
  // digits that a same-valued fill then TOGGLES OFF, leaving the board short of a win. Wait here, once,
  // until the painted givens are exactly the ones the server serves for this tier and rung: that is the
  // precise moment the board really is the new one. Daily only — Free Play opens a different puzzle.
  const mode = await evaluate(client, `(() => { const a = document.querySelector('.se-mode.is-active'); return a ? a.dataset.mode : 'daily'; })()`);
  if (mode === 'daily') {
    const givens = ECHO_API.daily(tier, null, Number(level)).body.givens;
    const want = JSON.stringify(Object.keys(givens).sort());
    await waitFor(client, `JSON.stringify([...document.querySelectorAll('.se-pedestal.is-given')].map((p) => p.closest('.se-cell').dataset.cell).sort()) === ${JSON.stringify(want)}`);
  }
}

/* ------------------------------ relation reference (from the frozen geometry) ------------------------------ */

const parseId = (id) => ({ id, petal: Number(id.slice(1, id.indexOf('S'))), slot: Number(id.slice(id.indexOf('S') + 1)) });

/**
 * Independently re-derive the four relations of a cell from the frozen geometry meta — NEVER from the
 * page — so the highlight assertions are checked against the rule's own definition rather than against
 * the renderer that produced them.
 */
function relationsFrom(geo, cell) {
  const cells = [];
  for (let p = 0; p < 6; p += 1) for (const n of geo.layout) cells.push({ id: `P${p}S${n.slot}`, petal: p, slot: n.slot });
  const slot = cells.filter((c) => c.slot === cell.slot && c.id !== cell.id).map((c) => c.id);
  const petal = cells.filter((c) => c.petal === cell.petal && c.id !== cell.id).map((c) => c.id);
  const diamCells = (geo.diameters.find((d) => d.cells.includes(cell.id)) || { cells: [] }).cells;
  const diam = diamCells.filter((id) => id !== cell.id);
  const region = [...new Set((geo.regionOfCell[cell.id] || []).flatMap((i) => geo.regions[i].cells))].filter((id) => id !== cell.id);
  const related = new Set([...slot, ...petal, ...diam, ...region]);
  related.add(cell.id);
  return { slot, petal, diam, region, related };
}

const addDays = (iso, n) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/* ------------------------------ main ------------------------------ */

let chromeProc = null;
const cleanup = () => { try { if (chromeProc) chromeProc.kill('SIGKILL'); } catch (_) { /* ignore */ } };
process.on('exit', cleanup);
process.on('SIGINT', () => { cleanup(); process.exit(130); });

async function main() {
  fs.mkdirSync(OUT, { recursive: true });

  const api = require(path.join(REPO, 'api', 'shape-echo-daily.js'));
  const meta = api.meta();
  const ROOT = meta.ruleVersionRoot;
  const storePrefix = `kali:shape-echo:${ROOT}`;

  // One frozen day per tier, straight from the same module the server uses.
  const daily = {};
  for (const t of TIERS) daily[t] = api.daily(t).body;

  const server = await startServer();
  const BASE = `http://127.0.0.1:${server.address().port}`;
  PORT = await freePort();
  const chrome = findChrome();
  const userDir = fs.mkdtempSync('/tmp/shape-echo-chrome-');

  chromeProc = spawn(chrome, [
    '--headless=new',
    '--disable-gpu',
    '--mute-audio',
    '--no-first-run',
    '--no-default-browser-check',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${userDir}`,
    'about:blank',
  ], { stdio: 'ignore' });

  let version = null;
  for (let i = 0; i < 60; i += 1) {
    try { version = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch (_) { await sleep(200); }
  }
  if (!version) throw new Error('Chrome debugging endpoint never came up');

  const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent('about:blank')}`, { method: 'PUT' })).json();
  const client = await connect(target.webSocketDebuggerUrl);
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await setViewport(client, VIEWPORTS[0]);
  await client.send('Page.addScriptToEvaluateOnNewDocument', {
    source: [
      'window.__errors = [];',
      'window.addEventListener("error", e => window.__errors.push(String(e.message)));',
      'window.addEventListener("unhandledrejection", e => window.__errors.push("rejection: " + e.reason));',
      'window.confirm = () => true;', // automation must not stall on the "abandon this board?" guard
    ].join('\n'),
  });

  const results = [];
  const check = (name, pass, detail) => { results.push({ name, pass: Boolean(pass), detail: detail == null ? '' : String(detail) }); };

  const goto = async () => {
    client.events.length = 0;
    await client.send('Page.navigate', { url: `${BASE}${PAGE}` });
    await waitForLoad(client);
    await waitFor(client, 'document.querySelector("#shape-echo-root .se-app")');
    // The board reopens on the tier the player last used, so wait for *a* rendered board,
    // not a fixed count; the per-tier counts are asserted explicitly further down.
    await waitFor(client, 'document.querySelectorAll(".se-cell").length > 0');
  };

  await goto();

  /* -------- 0. boot -------- */
  await sleep(300);
  const errors = await evaluate(client, 'window.__errors || []');
  check('no page errors', errors.length === 0, errors.join(' | '));
  check('the four modules are present',
    await evaluate(client, '!!window.ShapeEchoUI && !!window.ShapeEchoState && !!window.ShapeEchoRender && !!window.ShapeEchoAnim'));
  check('the game mounted into #shape-echo-root', await evaluate(client, '!!document.querySelector("#shape-echo-root .se-app")'));
  check('five difficulty tabs', (await evaluate(client, 'document.querySelectorAll(".se-tab").length')) === 5);

  /* -------- 1. every tier renders its cell count -------- */
  for (const t of TIERS) {
    await switchTier(client, t);
    const n = await evaluate(client, 'document.querySelectorAll(".se-cell").length');
    check(`${t} renders ${CELL_COUNTS[t]} cells`, n === CELL_COUNTS[t], `got ${n}`);
  }

  /* -------- 1b. difficulty sub-levels: three rungs, all playable -------- *
   * Medium, Hard and Hell each expose three rungs (Level 1 gentlest -> Level 3 the lean base);
   * Beginner and Easy stay a single rung. A Daily rung is NO LONGER locked, so finishing Medium-1
   * must never block Medium-2 or Medium-3 — that is the whole "11 independent challenges" rule.
   * --------------------------------------------------------------------- */
  await switchTier(client, 'beginner');
  check('Beginner has no sub-level bar',
    await evaluate(client, `(() => { const b = document.querySelector('.se-levelbar'); return !b || b.hidden; })()`));
  await switchTier(client, 'easy');
  check('Easy has no sub-level bar',
    await evaluate(client, `(() => { const b = document.querySelector('.se-levelbar'); return !b || b.hidden; })()`));

  await switchTier(client, 'medium');
  const expectLevels = await evaluate(client, `[1, 2, 3].map((n) => window.ShapeEchoI18n.t('level.n', { n }))`);
  const levels = await evaluate(client, `(() => ({
    bar: (() => { const b = document.querySelector('.se-levelbar'); return !!b && !b.hidden; })(),
    labels: [...document.querySelectorAll('.se-level')].map((b) => b.textContent),
    disabled: [...document.querySelectorAll('.se-level')].filter((b) => b.disabled).length,
    active: (() => { const a = document.querySelector('.se-level.is-active'); return a ? a.dataset.level : null; })(),
  }))()`);
  check('Medium shows a sub-level bar with three rungs',
    levels.bar && levels.labels.length === 3, JSON.stringify(levels));
  check('the rungs read Level 1 / Level 2 / Level 3 in order',
    levels.labels.join('|') === expectLevels.join('|'), levels.labels.join('|'));
  check('no rung is ever locked out', levels.disabled === 0, String(levels.disabled));

  // Every rung can be entered in turn — the click always takes and the active rung follows.
  const walked = [];
  for (const lv of ['1', '2', '3', '1']) {
    await evaluate(client, clickSel(`.se-level[data-level="${lv}"]`));
    await sleep(120);
    walked.push(await evaluate(client, `(() => { const a = document.querySelector('.se-level.is-active'); return a ? a.dataset.level : null; })()`));
  }
  check('every rung of Medium can be entered freely (Medium-1 done never blocks 2/3)',
    walked.join(',') === '1,2,3,1', walked.join(','));

  // Each rung keeps its OWN Daily save: placing a value in rung N adds exactly one more namespace and
  // never overwrites another rung's board.
  const rungKeyCounts = [];
  for (const lv of [1, 2, 3]) {
    await evaluate(client, clickSel(`.se-level[data-level="${lv}"]`));
    await waitFor(client, `(() => { const a = document.querySelector('.se-level.is-active'); return !!a && a.dataset.level === '${lv}'; })()`);
    const blank = await evaluate(client, BLANK_CELL);
    // Take a digit the keypad still offers, never a hard-coded one (the fill ceiling may have spent
    // it). All we need here is one move landing so the rung files its own save.
    const lvDigit = await evaluate(client, AVAIL_DIGIT);
    if (blank && lvDigit) { await evaluate(client, fillCell(blank, lvDigit)); await sleep(160); }
    rungKeyCounts.push(await evaluate(client, `Object.keys(localStorage).filter((k) => k.indexOf(':save:daily:medium-') >= 0).length`));
  }
  check('each Medium rung files its own independent Daily save',
    rungKeyCounts.join(',') === '1,2,3', JSON.stringify(rungKeyCounts));

  /* -------- 1c. the served Daily rungs of one day hold three DIFFERENT answers -------- *
   * Level 3 is the day's own lean base (a shipped day is byte-for-byte unchanged); Level 1 and 2
   * draw an EARLIER day's base, so the three rungs of one day can never share an answer key. That is
   * a REQUIREMENT OF THE OFFICIAL FROZEN BANK and is enforced for every tier that has one (Medium,
   * Hell). Hard is still on the temporary V3 sample, whose 180 days all resolve to ONE canonical, so
   * its three rungs serve the SAME key by construction — see isTemporarySample(). The standard is not
   * deleted for Hard: it is deferred, and re-arms the moment the official bank lands.
   * ---------------------------------------------------------------------------------- */
  const probeDay = addDays(meta.startDate, 12) <= meta.today ? addDays(meta.startDate, 12) : meta.today;
  for (const tier of ['medium', 'hard', 'hell']) {
    const d1 = api.daily(tier, probeDay, 1);
    const d2 = api.daily(tier, probeDay, 2);
    const d3 = api.daily(tier, probeDay, 3);
    const r1 = d1.body;
    const r2 = d2.body;
    const r3 = d3.body;
    check(`${tier}: all three Daily rungs of ${probeDay} are served`,
      d1.status === 200 && d2.status === 200 && d3.status === 200 && r1.ok && r2.ok && r3.ok,
      `L1=${d1.status} L2=${d2.status} L3=${d3.status}`);
    const answers = [r1, r2, r3].map((b) => JSON.stringify(b.solution || null));
    if (isTemporarySample(tier)) {
      // Not a relaxation of the rule — a statement of the current bank: one canonical sits behind all
      // three rungs. The strict check below returns once the official bank does.
      check(`${tier}: still on the temporary sample, so its three rungs share the sample key (the distinct-answer standard waits for the official bank)`,
        new Set(answers).size === 1, `distinct=${new Set(answers).size}`);
    } else {
      check(`${tier}: the three Daily rungs of ${probeDay} hold three different answers`,
        new Set(answers).size === 3, answers.map((a) => String(a).slice(0, 16)).join(' | '));
    }
    check(`${tier}: Level 1 is the gentlest rung (more known cells than Level 3)`,
      r1.givenCount > r3.givenCount && r1.givenCount >= r2.givenCount && r2.givenCount >= r3.givenCount,
      `${r1.givenCount}/${r2.givenCount}/${r3.givenCount}`);
    check(`${tier}: Level 3 is served from the day's own base`,
      r3.sourceDateKey === probeDay, String(r3.sourceDateKey));
    check(`${tier}: Level 1 draws a base two days earlier`,
      r1.sourceDateKey === addDays(probeDay, -2), String(r1.sourceDateKey));
  }
  const begDay = api.daily('beginner', probeDay).body;
  const easyDay = api.daily('easy', probeDay).body;
  check('Beginner and Easy are single-rung days (no sub-levels)',
    begDay.sublevels === 1 && easyDay.sublevels === 1, `${begDay.sublevels}/${easyDay.sublevels}`);

  /* -------- 2. one click lights TWO relations, and only two (A main / D secondary) -------- *
   * Clicking a node lights exactly two rims, straight from the same model the solver checks: the BLUE
   * primary A rim (every cell of the clicked cell's own 1-6 layer group, the clicked cell brighter
   * again) and the VIOLET secondary D rim (every cell of every six-region the cell belongs to). There
   * is NO third rim any more: B (same petal) and C (same diameter) are demoted to a few short pale ice
   * lines, and no diameter axis is lit. Unrelated cells fade gently.
   * ---------------------------------------------------------------------------------------- */
  await switchTier(client, 'hard');
  await evaluate(client, clickSel('.se-cell[data-cell="P0S0"]'));
  await sleep(140);
  const rel = await evaluate(client, `(() => {
    const ids = (sel) => [...document.querySelectorAll(sel)].map((p) => p.closest('.se-cell').dataset.cell).sort();
    return {
      a: ids('.se-rim.is-a'), b: ids('.se-rim.is-b'), c: ids('.se-rim.is-c'), d: ids('.se-rim.is-d'),
      litAxes: [...document.querySelectorAll('.se-diam-axis.is-lit')].map((p) => p.getAttribute('data-diam')),
      hintLines: document.querySelectorAll('.se-hint-line').length,
      selRim: document.querySelectorAll('.se-rim.is-a.is-sel').length,
      sel: document.querySelectorAll('.se-pedestal.is-sel').length,
      dim: document.querySelectorAll('.se-pedestal.is-dim').length,
    };
  })()`);
  const hardRef = relationsFrom(meta.geometry.hard, parseId('P0S0'));
  const hardMain = new Set([...hardRef.slot, ...hardRef.region]);
  hardMain.add('P0S0');
  check('hard: the blue A rim marks every same-layer partner plus the cell itself',
    rel.a.join(',') === [...hardRef.slot, 'P0S0'].sort().join(','), JSON.stringify(rel.a));
  check('hard: the violet D rim marks every cell of every region the cell belongs to',
    rel.d.join(',') === hardRef.region.slice().sort().join(','), JSON.stringify(rel.d));
  check('hard: there is no third rim (the B / C rims are gone)',
    rel.b.length === 0 && rel.c.length === 0, JSON.stringify({ b: rel.b, c: rel.c }));
  check('hard: no diameter axis is lit any more (Rule C is a quiet hint now)',
    rel.litAxes.length === 0, JSON.stringify(rel.litAxes));
  check('hard: the demoted B / C relations survive as short pale ice lines',
    rel.hintLines > 0, String(rel.hintLines));
  check('hard: the clicked cell wears the brighter selection rim',
    rel.selRim === 1 && rel.sel === 1, JSON.stringify({ selRim: rel.selRim, sel: rel.sel }));
  check('hard: the root cell lies in no region, so it shows no D rims', rel.d.length === 0, JSON.stringify(rel.d));
  check('hard: every unrelated cell fades',
    rel.dim === CELL_COUNTS.hard - hardMain.size, `${rel.dim} vs ${CELL_COUNTS.hard - hardMain.size}`);

  /* -------- 3. keypad, erase, notes, undo -------- */
  await switchTier(client, 'medium');
  // Pick a cell that is neither given NOR already carrying a value or a note: placing a digit TWICE
  // toggles it off, so a leftover value from the rung-save test above would silently erase it.
  const blank = await evaluate(client, `(() => {
    const given = new Set([...document.querySelectorAll('.se-pedestal.is-given')].map((p) => p.closest('.se-cell').dataset.cell));
    const used = (x) => document.querySelector('.se-cell[data-cell="' + x + '"] text.se-val, .se-cell[data-cell="' + x + '"] text.se-note');
    return [...document.querySelectorAll('.se-cell')].map((c) => c.dataset.cell).find((x) => !given.has(x) && !used(x)) || null;
  })()`);
  check('medium has an editable cell', Boolean(blank), String(blank));
  await evaluate(client, clickSel(`.se-cell[data-cell="${blank}"]`));
  // Never hard-code a digit: one whose copies already hit medium's layer ceiling (4) would be spent
  // by the fill aid, and the click would be a no-op. Take whatever the keypad still offers here.
  const keyOf = (n) => `.se-keypad .se-key[data-val="${n}"]`;
  const availDigit = await evaluate(client, `(() => { const b = [...document.querySelectorAll('.se-keypad .se-key')].find((k) => !k.disabled); return b ? Number(b.dataset.val) : null; })()`);
  check('medium offers a digit the fill aid has not spent', availDigit != null, String(availDigit));
  await evaluate(client, clickSel(keyOf(availDigit)));
  await sleep(60);
  const v3 = await evaluate(client, `(() => { const t = document.querySelector('.se-cell[data-cell="${blank}"] text.se-val'); return t ? t.textContent : null; })()`);
  check('the keypad writes a value', v3 === String(availDigit), `cell=${blank} got ${v3} want ${availDigit}`);
  await evaluate(client, clickSel('.se-tool[data-el="erase"]'));
  await sleep(60);
  check('erase clears the cell', (await evaluate(client, `!document.querySelector('.se-cell[data-cell="${blank}"] text.se-val')`)));
  // undo brings the erased digit back
  await evaluate(client, clickSel('.se-tool[data-el="undo"]'));
  await sleep(60);
  check('undo restores the erased digit', (await evaluate(client, `(() => { const t = document.querySelector('.se-cell[data-cell="${blank}"] text.se-val'); return t ? t.textContent : null; })()`)) === String(availDigit));
  await evaluate(client, clickSel('.se-tool[data-el="erase"]'));
  await evaluate(client, clickSel('.se-tool[data-el="notes"]'));
  await sleep(40);
  // Notes are signalled twice — the tool lights gold AND the whole keypad turns pencil — so a tap
  // recording a candidate can never be confused with one placing a digit.
  check('notes mode lights the tool and turns the keypad to pencil',
    await evaluate(client, `(() => { const t = document.querySelector('.se-tool[data-el="notes"]'); return t.classList.contains('is-on') && t.getAttribute('aria-pressed') === 'true' && document.querySelector('.se-keypad').classList.contains('is-notes'); })()`));
  await evaluate(client, clickSel('.se-keypad .se-key:nth-child(4)')); // note 4
  await evaluate(client, clickSel('.se-keypad .se-key:nth-child(6)')); // note 6
  await sleep(60);
  const notes = await evaluate(client, `[...document.querySelectorAll('.se-cell[data-cell="${blank}"] text.se-note')].map((t) => t.textContent).join(',')`);
  check('notes mode records multiple candidates', notes.includes('4') && notes.includes('6'), `notes=${notes}`);
  // tapping an existing candidate cancels it
  await evaluate(client, clickSel('.se-keypad .se-key:nth-child(4)'));
  await sleep(60);
  const notes2 = await evaluate(client, `[...document.querySelectorAll('.se-cell[data-cell="${blank}"] text.se-note')].map((t) => t.textContent).join(',')`);
  check('tapping an existing candidate cancels it', !notes2.includes('4') && notes2.includes('6'), `notes=${notes2}`);
  await evaluate(client, clickSel('.se-tool[data-el="notes"]')); // notes off
  await sleep(40);
  check('notes off restores the ink keypad', await evaluate(client, `!document.querySelector('.se-keypad').classList.contains('is-notes')`));

  /* -------- 3b. the fill aid: a digit is spent once it fills every layer -------- *
   * Rule A puts each value exactly once per layer, so a value can hold at most one copy per layer:
   * Beginner 2 … Hell 6. Filling a digit to that ceiling marks its key spent and — in the formal fill
   * mode — blocks it, and erasing one copy instantly restores it. The ceiling is a COUNT, never a
   * verdict, it must never block correcting an existing entry, and Notes never count toward it.
   * ---------------------------------------------------------------------------- */
  // Fill ONE value up to its ceiling, one blank cell per layer, and report the plan.
  async function fillToCeiling(tier, level) {
    await switchTier(client, tier, level);
    await evaluate(client, clickSel('.se-tool[data-el="restart"]'));
    await sleep(80);
    if (await evaluate(client, `document.querySelector('.se-tool[data-el="notes"]').classList.contains('is-on')`)) {
      await evaluate(client, clickSel('.se-tool[data-el="notes"]'));
      await sleep(40);
    }
    const plan = await evaluate(client, `(() => {
      const cells = [...document.querySelectorAll('.se-cell')].map((c) => c.dataset.cell);
      const slotOf = (id) => Number(id.slice(id.indexOf('S') + 1));
      const layerCount = new Set(cells.map(slotOf)).size;
      const valOf = (id) => { const t = document.querySelector('.se-cell[data-cell="' + id + '"] text.se-val'); return t ? Number(t.textContent) : null; };
      const counts = {}; for (let n = 1; n <= 6; n += 1) counts[n] = 0;
      for (const id of cells) { const v = valOf(id); if (v) counts[v] += 1; }
      let value = 1, room = -1;
      for (let n = 1; n <= 6; n += 1) { const r = layerCount - counts[n]; if (r > room) { room = r; value = n; } }
      const targets = [];
      for (let s = 0; s < layerCount; s += 1) {
        const layerCells = cells.filter((id) => slotOf(id) === s);
        if (layerCells.some((id) => valOf(id) === value)) continue;
        const spare = layerCells.find((id) => valOf(id) == null);
        if (spare) targets.push(spare);
      }
      return { layerCount, value, start: counts[value], targets };
    })()`);
    for (const id of plan.targets) {
      await evaluate(client, clickSel(`.se-cell[data-cell="${id}"]`));
      await evaluate(client, clickSel(keyOf(plan.value)));
      await sleep(30);
    }
    return plan;
  }

  // --- Medium: ceiling is 4 ---
  const medFill = await fillToCeiling('medium', 3);
  const medKey = keyOf(medFill.value);
  // Judge the "spent" block from a cell that does NOT already hold the digit: correcting an existing
  // entry is deliberately still allowed, so the block only shows on some other target.
  const medEmpty = await evaluate(client, EMPTY_CELL);
  await evaluate(client, clickSel(`.se-cell[data-cell="${medEmpty}"]`));
  await sleep(40);
  const medSpent = await evaluate(client, `(() => { const b = document.querySelector('${medKey}'); return { full: b.classList.contains('is-full'), disabled: b.disabled, count: [...document.querySelectorAll('text.se-val')].filter((t) => t.textContent === '${medFill.value}').length }; })()`);
  check(`medium: a digit filled to ${medFill.layerCount} copies marks its key spent and blocks it`,
    medSpent.full && medSpent.disabled && medSpent.count === medFill.layerCount, JSON.stringify(medSpent));
  await snapshot(client, VIEWPORTS[0], 'accept-medium-full-key-discord-1226x560.png');
  // Erasing one copy releases the key at once.
  await evaluate(client, clickSel(`.se-cell[data-cell="${medFill.targets[0]}"]`));
  await sleep(40);
  await evaluate(client, clickSel('.se-tool[data-el="erase"]'));
  await sleep(60);
  const medErased = await evaluate(client, `(() => { const b = document.querySelector('${medKey}'); return { full: b.classList.contains('is-full'), disabled: b.disabled }; })()`);
  check('medium: erasing one copy releases the spent key immediately',
    !medErased.full && !medErased.disabled, JSON.stringify(medErased));
  // Refill the erased copy so the digit is spent again, then prove the ceiling still lets a cell that
  // ALREADY carries the digit take it again — correcting an entry is never blocked.
  await evaluate(client, clickSel(keyOf(medFill.value)));
  await sleep(40);
  await evaluate(client, clickSel(`.se-cell[data-cell="${medFill.targets[0]}"]`));
  await sleep(60);
  const medCorrect = await evaluate(client, `(() => { const b = document.querySelector('${medKey}'); return { full: b.classList.contains('is-full'), disabled: b.disabled }; })()`);
  check('medium: a cell that already holds the spent digit keeps its key usable (correction stays possible)',
    medCorrect.full === true && medCorrect.disabled === false, JSON.stringify(medCorrect));
  // Notes never count toward the ceiling: on a BLANK cell in Notes mode the spent digit is not blocked.
  const medNoteBlank = await evaluate(client, `(() => [...document.querySelectorAll('.se-cell')].map((c) => c.dataset.cell).find((id) => !document.querySelector('.se-cell[data-cell="' + id + '"] text.se-val')) || null)()`);
  await evaluate(client, clickSel(`.se-cell[data-cell="${medNoteBlank}"]`));
  await evaluate(client, clickSel('.se-tool[data-el="notes"]'));
  await sleep(40);
  const medNotes = await evaluate(client, `document.querySelector('${medKey}').disabled`);
  check('medium: in Notes mode the spent digit is not blocked (candidates never count)', medNotes === false, `blank=${medNoteBlank}`);
  await evaluate(client, clickSel('.se-tool[data-el="notes"]'));
  await sleep(40);

  // --- Hell: ceiling is 6 ---
  const hell = await fillToCeiling('hell', 3);
  const hellKey = keyOf(hell.value);
  const hellEmpty = await evaluate(client, EMPTY_CELL);
  await evaluate(client, clickSel(`.se-cell[data-cell="${hellEmpty}"]`));
  await sleep(40);
  const hellSpent = await evaluate(client, `(() => { const b = document.querySelector('${hellKey}'); return { full: b.classList.contains('is-full'), disabled: b.disabled, count: [...document.querySelectorAll('text.se-val')].filter((t) => t.textContent === '${hell.value}').length }; })()`);
  check(`hell: a digit filled to ${hell.layerCount} copies marks its key spent and blocks it`,
    hellSpent.full && hellSpent.disabled && hellSpent.count === hell.layerCount, JSON.stringify(hellSpent));
  await snapshot(client, VIEWPORTS[0], 'accept-hell-full-key-discord-1226x560.png');

  /* -------- 4. the three-layer hint -------- */
  await evaluate(client, clickSel('.se-tool[data-el="restart"]'));
  await sleep(80);
  const hintBox = '.se-hintbox';
  // The screen speaks exactly one of zh-CN / ja / en; read the stage markers from that same pack so
  // the assertions hold whichever language the boot resolved to (headless Chrome resolves to `en`).
  const hintStages = await evaluate(client, `(() => { const I = window.ShapeEchoI18n; return {
    loc: I.locale(),
    s1: I.t('hint.stage', { n: 1 }), s2: I.t('hint.stage', { n: 2 }), s3: I.t('hint.stage', { n: 3 }),
  }; })()`);
  await evaluate(client, clickSel('.se-tool[data-el="hint"]'));
  await sleep(80);
  const h1 = await evaluate(client, `document.querySelector('${hintBox}') && !document.querySelector('${hintBox}').hidden ? document.querySelector('${hintBox}').textContent : ''`);
  check(`hint stage 1 names a cell and its families (${hintStages.loc})`,
    h1.includes(hintStages.s1) && h1.length > hintStages.s1.length + 8, h1.slice(0, 80));
  await evaluate(client, clickSel('.se-tool[data-el="hint"]'));
  await sleep(60);
  const h2 = await evaluate(client, `document.querySelector('${hintBox}').textContent`);
  check('hint stage 2 explains the elimination', h2.includes(hintStages.s2) && h2.length > hintStages.s2.length + 8, h2.slice(0, 80));
  await evaluate(client, clickSel('.se-tool[data-el="hint"]'));
  await sleep(60);
  const h3 = await evaluate(client, `document.querySelector('${hintBox}').textContent`);
  check('hint stage 3 narrows to a candidate list', h3.includes(hintStages.s3) && /[1-6]/.test(h3), h3.slice(0, 80));

  /* -------- 5. the six crystal regions (Rule D) are still a real constraint -------- *
   * Rule D is the game's overlap rule: each of the six coloured regions must read 1-6 exactly once,
   * and neighbouring regions SHARE cells — a shared cell is bound by BOTH regions at once. The old
   * eight-button region picker (one button per region plus "all") is gone; the rule now shows through
   * the same click highlight as A/B/C: clicking a cell lights a violet D rim on every cell of EVERY
   * region it belongs to. So Rule D is checked here as MATHS first, then as the D rim itself.
   * -------------------------------------------------------------------------------- */
  const regionTier = 'medium';
  await switchTier(client, regionTier);
  const regionGeo = meta.geometry[regionTier];
  check('medium ships exactly six crystal regions', regionGeo.regions.length === 6, String(regionGeo.regions.length));
  check('every medium region holds exactly six distinct cells',
    regionGeo.regions.every((r) => r.cells.length === 6 && new Set(r.cells).size === 6),
    JSON.stringify(regionGeo.regions.map((r) => r.cells.length)));
  check('the six regions overlap (some cell belongs to two of them at once)',
    regionGeo.regions.some((r) => r.cells.some((id) => (regionGeo.regionOfCell[id] || []).length > 1)),
    JSON.stringify(regionGeo.regions.map((r) => r.cells.filter((id) => (regionGeo.regionOfCell[id] || []).length > 1))));
  check('the eight-button region picker is gone from the page',
    (await evaluate(client, 'document.querySelectorAll(".se-region-btn, .se-regions, .se-region-hull").length')) === 0);

  // Click a cell that sits in TWO regions: the violet D rims must cover every cell of BOTH regions at
  // once, and the blue A rims must still show, so the two layers genuinely stack (and nothing else).
  const regionCellId = regionGeo.regions[0].cells.find((id) => (regionGeo.regionOfCell[id] || []).length > 1)
    || regionGeo.regions[0].cells[0];
  const regionRef = relationsFrom(regionGeo, parseId(regionCellId));
  const regionMain = new Set([...regionRef.slot, ...regionRef.region]);
  regionMain.add(regionCellId);
  await evaluate(client, clickSel(`.se-cell[data-cell="${regionCellId}"]`));
  await sleep(140);
  const regionRims = await evaluate(client, `(() => {
    const ids = (sel) => [...document.querySelectorAll(sel)].map((p) => p.closest('.se-cell').dataset.cell).sort();
    return {
      a: ids('.se-rim.is-a'), d: ids('.se-rim.is-d'),
      b: document.querySelectorAll('.se-rim.is-b').length, c: document.querySelectorAll('.se-rim.is-c').length,
      sel: document.querySelectorAll('.se-pedestal.is-sel').length,
      dim: document.querySelectorAll('.se-pedestal.is-dim').length,
    };
  })()`);
  check('a click on a region cell lights a D rim on every cell of every region it belongs to',
    regionRims.d.join(',') === regionRef.region.slice().sort().join(','),
    `cell=${regionCellId} regions=${JSON.stringify(regionGeo.regionOfCell[regionCellId])} got=${JSON.stringify(regionRims.d)}`);
  check('the two overlapping regions light more than either region alone',
    regionRef.region.length > 5, String(regionRef.region.length));
  check('the blue A layer still shows at the same time (the two rims stack, one never hides another)',
    regionRims.a.length === regionRef.slot.length + 1 && regionRims.d.length > 0,
    `A=${regionRims.a.length}/${regionRef.slot.length + 1} D=${regionRims.d.length}`);
  check('no third rim appears on the region click either',
    regionRims.b === 0 && regionRims.c === 0, JSON.stringify({ b: regionRims.b, c: regionRims.c }));
  check('the clicked region cell is itself the selection', regionRims.sel === 1, String(regionRims.sel));
  check('cells outside the two relations fade', regionRims.dim === CELL_COUNTS[regionTier] - regionMain.size,
    `${regionRims.dim} vs ${CELL_COUNTS[regionTier] - regionMain.size}`);

  /* -------- 6. a correct finish: crystal sequence, one record, result card -------- */
  await switchTier(client, 'beginner');
  const beg = daily.beginner;
  const begPlan = {};
  const begCells = await evaluate(client, '[...document.querySelectorAll(".se-cell")].map((c) => c.dataset.cell)');
  for (const id of begCells) if (beg.givens[id] == null) begPlan[id] = beg.solution[id];
  await evaluate(client, fillMany(begPlan));
  await sleep(1500);
  const midAnim = await evaluate(client, `(() => ({
    motes: document.querySelectorAll('.se-anim-motes').length,
    arms: document.querySelectorAll('.se-anim-arm').length,
    lift: document.querySelectorAll('.se-anim-lift').length,
    result: !document.querySelector('.se-result').hidden,
  }))()`);
  check('the crystal sequence draws six real arms', midAnim.arms === 6, String(midAnim.arms));
  check('the crystal sequence lifts a growing layer', midAnim.lift === 1, String(midAnim.lift));
  check('the crystal sequence sheds light motes', midAnim.motes === 1, String(midAnim.motes));
  await snapshot(client, VIEWPORTS[0], 'completion-beginner.png');
  await waitFor(client, '!document.querySelector(".se-result").hidden', 4000);
  const result = await evaluate(client, `(() => {
    const c = document.querySelector('.se-result-card');
    return { text: c ? c.textContent : '', action: c ? c.querySelector('[data-act="next"]').textContent : '' };
  })()`);
  const resultTitle = await evaluate(client, `window.ShapeEchoI18n.t('result.done', { tier: 'Beginner' })`);
  check('the result card shows the finish', result.text.includes(resultTitle), result.text.slice(0, 90));
  check('the result card offers the next step', /Free Play|Next Puzzle/.test(result.action), result.action);
  const solved1 = await evaluate(client, `(() => { const v = JSON.parse(localStorage.getItem(${JSON.stringify(`${storePrefix}:stats:daily:beginner`)}) || 'null'); return v ? v.solved : null; })()`);
  check('a finished daily writes exactly one record', solved1 === 1, String(solved1));
  // Touch the board again: the sequence must not replay and the record must not grow.
  await evaluate(client, clickSel('.se-cell[data-cell="P0S1"]'));
  await sleep(200);
  const solvedAfter = await evaluate(client, `(() => { const v = JSON.parse(localStorage.getItem(${JSON.stringify(`${storePrefix}:stats:daily:beginner`)}) || 'null'); return v ? v.solved : null; })()`);
  check('the completion never re-records', solvedAfter === 1, String(solvedAfter));

  /* -------- 7. Free Play is its own board, save and record -------- */
  await evaluate(client, clickSel('.se-mode[data-mode="free"]'));
  await waitFor(client, `document.querySelector('.se-modelabel').textContent === 'Free Play'`, 8000);
  await waitFor(client, 'document.querySelectorAll(".se-cell").length === 12', 8000);
  const freeId = await evaluate(client, `document.querySelector('.se-tab.is-active') ? 'ok' : 'x'`);
  check('Free Play mode labels itself', freeId === 'ok');
  const freeBlank = await evaluate(client, `(() => {
    const given = new Set([...document.querySelectorAll('.se-pedestal.is-given')].map((p) => p.closest('.se-cell').dataset.cell));
    return [...document.querySelectorAll('.se-cell')].map((c) => c.dataset.cell).find((x) => !given.has(x)) || null;
  })()`);
  if (freeBlank) {
    const d = await evaluate(client, AVAIL_DIGIT);
    if (d) { await evaluate(client, fillCell(freeBlank, d)); await sleep(120); }
  }
  const freeSave = await evaluate(client, `Object.keys(localStorage).filter((k) => k.startsWith(${JSON.stringify(`${storePrefix}:save:free:`)})).length`);
  check('a Free Play move writes a Free Play save key', freeSave >= 1, String(freeSave));
  const dailySave = await evaluate(client, `Object.keys(localStorage).filter((k) => k.startsWith(${JSON.stringify(`${storePrefix}:save:daily:`)})).length`);
  // A Free Play move must land under its OWN `save:free:` prefix, never under the Daily prefix —
  // so no key exists that is claimed by both namespaces.
  const sharedKeys = await evaluate(client, `Object.keys(localStorage).filter((k) => k.startsWith(${JSON.stringify(`${storePrefix}:save:`)}) && !/^[^]*:save:(free|daily):/.test(k)).length`);
  check('Daily and Free Play saves live in separate namespaces', freeSave >= 1 && sharedKeys === 0, `free=${freeSave} daily=${dailySave} shared=${sharedKeys}`);
  const freeSolved = await evaluate(client, `(() => { const v = JSON.parse(localStorage.getItem(${JSON.stringify(`${storePrefix}:stats:free:beginner`)}) || 'null'); return v ? v.solved : 0; })()`);
  check('Free Play never enters the Daily record', freeSolved === 0, String(freeSolved));

  // Free Play opens a sub-levelled tier's rungs independently, each filed under its OWN save key, so
  // a Level-2 move can never leak into the Level-3 board's progress.
  await switchTier(client, 'medium');
  // The rung button reads active the instant it is clicked, but Free Play fetches the rung's board
  // asynchronously (and may re-roll several times). Wait for the painted board to actually change
  // before reading a cell, so the move below lands on — and files under — Medium-2, never Medium-3.
  const beforeRung2 = await evaluate(client, GIVEN_FINGERPRINT);
  await evaluate(client, clickSel('.se-level[data-level="2"]'));
  await waitFor(client, `(() => { const a = document.querySelector('.se-level.is-active'); return !!a && a.dataset.level === '2'; })()`, 8000);
  await waitForBoardChange(client, beforeRung2);
  const medBlank = await evaluate(client, `(() => {
    const given = new Set([...document.querySelectorAll('.se-pedestal.is-given')].map((p) => p.closest('.se-cell').dataset.cell));
    return [...document.querySelectorAll('.se-cell')].map((c) => c.dataset.cell).find((x) => !given.has(x)) || null;
  })()`);
  if (medBlank) {
    const d = await evaluate(client, AVAIL_DIGIT);
    if (d) { await evaluate(client, fillCell(medBlank, d)); await sleep(150); }
  }
  const rung2 = await evaluate(client, `Object.keys(localStorage).filter((k) => k.indexOf(':save:free:medium-2:') >= 0).length`);
  const rung3 = await evaluate(client, `Object.keys(localStorage).filter((k) => k.indexOf(':save:free:medium-3:') >= 0).length`);
  check('Free Play files each rung under its own save key', rung2 >= 1 && rung3 === 0, `L2=${rung2} L3=${rung3}`);

  // Notes ride inside whichever save is current, so a Free Play candidate lands under `save:free:` and
  // can never appear in the Daily board (the two modes never share a save key).
  await switchTier(client, 'beginner');
  await evaluate(client, clickSel('.se-tool[data-el="restart"]'));
  await sleep(80);
  const fpNoteCell = await evaluate(client, EMPTY_CELL);
  await evaluate(client, clickSel(`.se-cell[data-cell="${fpNoteCell}"]`));
  await evaluate(client, clickSel('.se-tool[data-el="notes"]'));
  for (const n of [2, 5]) await evaluate(client, clickSel(`.se-keypad .se-key[data-val="${n}"]`));
  await evaluate(client, clickSel('.se-tool[data-el="notes"]'));
  await sleep(80);
  const fpNote = await evaluate(client, `(() => {
    const notes = (k) => { const v = JSON.parse(localStorage.getItem(k)); return (v && v.notes && v.notes['${fpNoteCell}']) || []; };
    const freeKeys = Object.keys(localStorage).filter((k) => k.indexOf(':save:free:beginner') >= 0);
    const dailyKeys = Object.keys(localStorage).filter((k) => k.indexOf(':save:daily:beginner') >= 0);
    return {
      inFree: freeKeys.some((k) => notes(k).length === 2),
      inDaily: dailyKeys.some((k) => notes(k).length > 0),
    };
  })()`);
  check('a Free Play note is stored in the Free Play save, never the Daily one',
    fpNote.inFree === true && fpNote.inDaily === false, JSON.stringify(fpNote));

  await switchTier(client, 'beginner');
  await evaluate(client, clickSel('.se-mode[data-mode="daily"]'));
  await waitFor(client, `document.querySelector('.se-modelabel').textContent === 'Daily'`, 8000);
  await waitFor(client, 'document.querySelectorAll(".se-cell").length === 12', 8000);

  /* -------- 8. a wrong finish is reported, never celebrated -------- */
  await switchTier(client, 'easy');
  await evaluate(client, clickSel('.se-tool[data-el="restart"]'));
  await sleep(80);
  const easy = daily.easy;
  const easyCells = await evaluate(client, '[...document.querySelectorAll(".se-cell")].map((c) => c.dataset.cell)');
  const easyBlanks = easyCells.filter((id) => easy.givens[id] == null);
  // Build a wrong board by SWAPPING two entries of the correct solution rather than nudging one cell
  // to a value that has no room left: a swap is a permutation, so every value keeps its true copy
  // count and the fill ceiling never blocks it, yet it forces a duplicate inside one 1-6 layer — a
  // real rule-A violation the Check button must flag.
  const sw1 = easyBlanks[easyBlanks.length - 1];
  const sw2 = easyBlanks.find((id) => easy.solution[id] !== easy.solution[sw1]) || easyBlanks[0];
  const plan = {};
  for (const id of easyBlanks) plan[id] = easy.solution[id];
  plan[sw1] = easy.solution[sw2];
  plan[sw2] = easy.solution[sw1];
  await evaluate(client, fillMany(plan));
  await sleep(300);
  await evaluate(client, clickSel('.se-primary[data-el="check"]'));
  await sleep(120);
  const wrongState = await evaluate(client, `(() => ({
    status: document.querySelector('.se-status').textContent,
    bad: document.querySelector('.se-status').classList.contains('se-bad'),
    result: !document.querySelector('.se-result').hidden,
  }))()`);
  check('a wrong finish is flagged as wrong', wrongState.bad && wrongState.status.length > 0, wrongState.status);
  check('a wrong finish shows no result card', wrongState.result === false);

  /* -------- 9. prefers-reduced-motion skips the sweep -------- */
  await client.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await switchTier(client, 'medium');
  await evaluate(client, clickSel('.se-tool[data-el="restart"]'));
  await sleep(80);
  const med = daily.medium;
  const medCells = await evaluate(client, '[...document.querySelectorAll(".se-cell")].map((c) => c.dataset.cell)');
  const medPlan = {};
  for (const id of medCells) if (med.givens[id] == null) medPlan[id] = med.solution[id];
  await evaluate(client, fillMany(medPlan));
  await waitFor(client, '!document.querySelector(".se-result").hidden', 2000);
  const reduced = await evaluate(client, `(() => ({
    motes: document.querySelectorAll('.se-anim-motes').length,
    lit: document.querySelectorAll('.se-anim-centre.is-lit').length,
  }))()`);
  check('reduced motion shows the lit crystal at once', reduced.lit === 1, JSON.stringify(reduced));
  check('reduced motion sheds no motes', reduced.motes === 0, String(reduced.motes));
  await client.send('Emulation.setEmulatedMedia', { features: [] });

  /* -------- 10. an unfinished board survives a refresh -------- */
  await switchTier(client, 'hard');
  const hardBlank = await evaluate(client, `(() => {
    const given = new Set([...document.querySelectorAll('.se-pedestal.is-given')].map((p) => p.closest('.se-cell').dataset.cell));
    return [...document.querySelectorAll('.se-cell')].map((c) => c.dataset.cell).find((x) => !given.has(x)) || null;
  })()`);
  const hardDigit = await evaluate(client, AVAIL_DIGIT);
  if (hardBlank && hardDigit) { await evaluate(client, fillCell(hardBlank, hardDigit)); await sleep(150); }
  await goto();
  await sleep(200);
  const restored = await evaluate(client, `(() => {
    const t = document.querySelector('.se-cell[data-cell="${hardBlank}"] text.se-val');
    const active = document.querySelector('.se-tab.is-active');
    return { value: t ? t.textContent : null, tier: active ? active.dataset.tier : null };
  })()`);
  check('an unfinished board is restored after a refresh', restored.value === String(hardDigit), JSON.stringify(restored));
  check('the restored board opens on the tier it was left on', restored.tier === 'hard', String(restored.tier));

  /* -------- 11. no answer key or future puzzle is downloadable -------- */
  const leak = await evaluate(client, `fetch('/shape-sudoku/shape-echo/data/daily-bank.json').then((r) => r.status)`);
  check('the frozen bank is not downloadable', leak === 404, String(leak));

  /* -------- 12. Hell click areas at every viewport -------- */
  await switchTier(client, 'hell');
  const measures = {};
  for (const vp of VIEWPORTS) {
    await setViewport(client, vp);
    await sleep(320);
    const m = await measureCells(client);
    measures[vp.name] = m;
    check(`${vp.name}: hell has 30 cells`, m.count === 30, `got ${m.count}`);
    check(`${vp.name}: no overlapping click areas`, m.overlapPairs === 0, `minCenter=${m.minCenter} need=${m.requiredCenter} pairs=${m.overlapPairs} (${m.overlapSample})`);
    check(`${vp.name}: every cell is reachable at its centre`, m.unreachable === 0, `unreachable=${m.unreachable} (${m.unreachableSample})`);
    check(`${vp.name}: digits stay readable (>=10px)`, m.valFont >= 10, `font=${m.valFont}px`);
    // Layout: the page must never scroll sideways and the flake must not be cropped horizontally.
    const fit = await evaluate(client, `(() => {
      const r = document.querySelector('.se-flake').getBoundingClientRect();
      return {
        overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        left: Math.round(r.left), right: Math.round(r.right), vw: window.innerWidth,
      };
    })()`);
    check(`${vp.name}: no horizontal scroll`, fit.overflowX <= 1, `overflowX=${fit.overflowX}px`);
    check(`${vp.name}: the board is not cropped horizontally`, fit.left >= -1 && fit.right <= fit.vw + 1, JSON.stringify(fit));
  }
  // Hell's filled nodes vs decorative branches are clearly distinguished.
  const hellParts = await evaluate(client, `(() => ({
    branch: document.querySelectorAll('.se-pedestal.is-branch').length,
    spine: document.querySelectorAll('.se-cell .se-pedestal:not(.is-branch)').length,
  }))()`);
  // Hell walks each arm all the way out with three spine cells, so the 30 nodes split 18 spine / 12 branch.
  check('hell: 18 spine nodes are distinct from 12 branch nodes', hellParts.spine === 18 && hellParts.branch === 12, JSON.stringify(hellParts));

  /* -------- 12a. Notes: six candidates sit inside the hex and stay legible on a phone -------- *
   * The note grid is 3x2 inside one hexagon; the highlight rims are drawn under the digits, so the
   * candidates must read clearly down to a 360px phone without ever leaving their cell.
   * ------------------------------------------------------------------------------------------ */
  await switchTier(client, 'hell');
  await evaluate(client, clickSel('.se-tool[data-el="restart"]'));
  await sleep(80);
  const noteCell = await evaluate(client, EMPTY_CELL);
  await evaluate(client, clickSel(`.se-cell[data-cell="${noteCell}"]`)); // selected -> highlights lit
  await evaluate(client, clickSel('.se-tool[data-el="notes"]'));
  for (const n of [1, 2, 3, 4, 5, 6]) await evaluate(client, clickSel(`.se-keypad .se-key[data-val="${n}"]`));
  await sleep(80);
  for (const vp of VIEWPORTS) {
    await setViewport(client, vp);
    await sleep(320);
    const note = JSON.parse(await evaluate(client, `JSON.stringify((() => {
      const cell = document.querySelector('.se-cell[data-cell="${noteCell}"]');
      const hex = cell.querySelector('polygon.se-pedestal');
      const svg = document.querySelector('.se-flake');
      // Everything is compared in the SVG's own user units: the hexagon corners are the raw points
      // and the glyph ink comes from canvas measureText at the same font size, so no scaling is
      // needed for the containment test.
      const pts = hex.getAttribute('points').trim().split(/\\s+/).map((p) => {
        const [x, y] = p.split(',').map(Number);
        return { x, y };
      });
      const inPoly = (px, py) => {
        let c = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
          const a = pts[i], b = pts[j];
          if (((a.y > py) !== (b.y > py)) && (px < ((b.x - a.x) * (py - a.y)) / (b.y - a.y) + a.x)) c = !c;
        }
        return c;
      };
      const texts = [...cell.querySelectorAll('text.se-note')];
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      // Ink, not em box: measureText's actual bounding box is the PAINTED glyph, so a candidate may
      // not merely sit inside the cell's bbox — its real strokes must clear the sloped hex edges.
      // The font is run at K x the real size and the result divided back, so a sub-pixel size (the
      // note font is well under 1 user unit) still measures exactly.
      const K = 100;
      const inkBox = (t) => {
        const cs = getComputedStyle(t);
        ctx.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + parseFloat(cs.fontSize) * K + 'px ' + cs.fontFamily;
        const mt = ctx.measureText(t.textContent);
        const ax = parseFloat(t.getAttribute('x'));
        const ay = parseFloat(t.getAttribute('y'));
        return {
          l: ax - (mt.actualBoundingBoxLeft || 0) / K,
          r: ax + (mt.actualBoundingBoxRight || 0) / K,
          t: ay - (mt.actualBoundingBoxAscent || 0) / K,
          b: ay + (mt.actualBoundingBoxDescent || 0) / K,
        };
      };
      const boxes = texts.map(inkBox);
      const inside = boxes.every((g) => [[g.l, g.t], [g.r, g.t], [g.l, g.b], [g.r, g.b]].every(([x, y]) => inPoly(x, y)));
      const M = svg.getScreenCTM();
      const em = texts.length ? parseFloat(getComputedStyle(texts[0]).fontSize) : 0;
      const font = em * Math.hypot(M.a, M.b); // user units -> on-screen CSS px
      return { count: texts.length, font, inside, glyphs: texts.map((t) => t.textContent).join(''),
        ink: boxes.map((g) => Math.round((g.r - g.l) * 1000) / 1000 + 'x' + Math.round((g.b - g.t) * 1000) / 1000) };
    })())`));
    check(`${vp.name}: all six candidates show, inside the hex`, note.count === 6 && note.inside, JSON.stringify(note));
    check(`${vp.name}: candidate digits stay legible (>=7px)`, note.font >= 7, `noteFont=${Math.round(note.font * 10) / 10}px`);
  }
  await snapshot(client, VIEWPORTS[0], 'accept-notes-candidates-discord-1226x560.png');
  await snapshot(client, VIEWPORTS[2], 'accept-notes-candidates-mobile-390x844.png');
  await setViewport(client, VIEWPORTS[0]);
  await evaluate(client, clickSel('.se-tool[data-el="notes"]')); // notes off
  await sleep(40);

  /* -------- screenshots -------- */
  await switchTier(client, 'medium');
  for (const vp of VIEWPORTS) await snapshot(client, vp, `${vp.name}-medium.png`);
  await switchTier(client, 'hell');
  for (const vp of VIEWPORTS) await snapshot(client, vp, `${vp.name}-hell.png`);

  // Rule-D highlight: click a Hell cell that sits in TWO regions, so the shot shows the violet D rims
  // of both overlapping regions at once (the "重叠区域关联" acceptance shot).
  const hellGeo = meta.geometry.hell;
  const sharedRegionCell = hellGeo.regions.flatMap((r) => r.cells)
    .find((id) => (hellGeo.regionOfCell[id] || []).length > 1) || hellGeo.regions[0].cells[0];
  await evaluate(client, clickSel(`.se-cell[data-cell="${sharedRegionCell}"]`));
  await sleep(160);
  await snapshot(client, VIEWPORTS[0], 'discord-1226x560-hell-region.png');
  await snapshot(client, VIEWPORTS[3], 'mobile-360x800-hell-region.png');

  // Every region in turn at Medium, so the acceptance shows all six Rule-D bands.
  await switchTier(client, 'medium');
  for (let r = 0; r < 6; r += 1) {
    const id = regionGeo.regions[r].cells[0];
    await evaluate(client, clickSel(`.se-cell[data-cell="${id}"]`));
    await sleep(140);
    await snapshot(client, VIEWPORTS[0], `region-${r + 1}-medium-discord-1226x560.png`);
  }
  await switchTier(client, 'hell'); // the readability states below are the Hell flake's free-hand dendrite
  await sleep(120);

  /* -------- 12b. acceptance shots: the Hell readability states -------- */
  // The round is judged at Discord 1226x560 and the phone 390x844, so those are the two we shoot.
  const disc = VIEWPORTS[0];
  const phone = VIEWPORTS[2];
  await sleep(160);

  // (a) the default board: nothing selected, the six arms at their quiet weight.
  await snapshot(client, disc, 'accept-hell-default-discord-1226x560.png');
  await snapshot(client, phone, 'accept-hell-default-mobile-390x844.png');

  const pick = await evaluate(client, `(() => {
    const cells = [...document.querySelectorAll('.se-cell')];
    const spine = cells.find((c) => !c.querySelector('.se-pedestal.is-branch'));
    const branch = cells.find((c) => c.querySelector('.se-pedestal.is-branch'));
    return { spine: spine ? spine.dataset.cell : null, branch: branch ? branch.dataset.cell : null };
  })()`);
  check('hell: a spine cell and a branch cell can be found to photograph',
    Boolean(pick.spine && pick.branch), JSON.stringify(pick));

  // (b) a SPINE selection: the BLUE primary rim lights plus the quiet ice hints (Rule B / C stubs) —
  // and NEVER a third rim: no B/C rim and no lit diameter axis.
  await evaluate(client, clickSel(`.se-cell[data-cell="${pick.spine}"]`));
  await sleep(200);
  const spineState = await evaluate(client, `(() => ({
    a: document.querySelectorAll('.se-rim.is-a').length,
    b: document.querySelectorAll('.se-rim.is-b').length,
    c: document.querySelectorAll('.se-rim.is-c').length,
    diam: document.querySelectorAll('.se-hint-line.is-diam').length,
    hints: document.querySelectorAll('.se-hint-line').length,
    litAxes: document.querySelectorAll('.se-diam-axis.is-lit').length,
    sel: document.querySelectorAll('.se-pedestal.is-sel').length,
  }))()`);
  check('hell: a spine selection lights the blue rim plus quiet ice hints only',
    spineState.a > 0 && spineState.hints > 0 && spineState.diam > 0
    && spineState.b === 0 && spineState.c === 0 && spineState.litAxes === 0 && spineState.sel === 1,
    JSON.stringify(spineState));
  await snapshot(client, disc, 'accept-hell-spine-selected-discord-1226x560.png');
  await snapshot(client, phone, 'accept-hell-spine-selected-mobile-390x844.png');

  // (c) a BRANCH selection on Hell: the 30-cell flake's dendrite is free-hand, so a branch cell has no
  // twig bone — its selection lights the blue primary rim plus the Rule-B petal ice stubs, and never a
  // B/C rim or a lit axis.
  await evaluate(client, clickSel(`.se-cell[data-cell="${pick.branch}"]`));
  await sleep(200);
  const branchState = await evaluate(client, `(() => ({
    bone: document.querySelectorAll('.se-hint-line.is-bone').length,
    petal: document.querySelectorAll('.se-hint-line.is-petal').length,
    b: document.querySelectorAll('.se-rim.is-b').length,
    c: document.querySelectorAll('.se-rim.is-c').length,
    litAxes: document.querySelectorAll('.se-diam-axis.is-lit').length,
    sel: document.querySelectorAll('.se-pedestal.is-sel').length,
  }))()`);
  check('hell: a branch selection lights the blue rim plus petal stubs, and the free-hand dendrite draws no twig bone',
    branchState.bone === 0 && branchState.petal > 0 && branchState.b === 0 && branchState.c === 0
    && branchState.litAxes === 0 && branchState.sel === 1, JSON.stringify(branchState));
  await snapshot(client, disc, 'accept-hell-branch-selected-discord-1226x560.png');

  // (c2) the twig bone belongs to the CELL-ALIGNED skeleton tier — Hard — not Hell. At Hard a branch
  // cell hangs off its own twig, so its selection lights exactly that ONE bone (and still no B/C rim,
  // no lit axis), which is the readability mark the 42-cell flake carries.
  await switchTier(client, 'hard');
  await sleep(160);
  const hardPick = await evaluate(client, `(() => {
    const branch = [...document.querySelectorAll('.se-cell')].find((c) => c.querySelector('.se-pedestal.is-branch'));
    return { branch: branch ? branch.dataset.cell : null };
  })()`);
  check('hard: a branch cell can be found to check its twig bone', Boolean(hardPick.branch), JSON.stringify(hardPick));
  await evaluate(client, clickSel(`.se-cell[data-cell="${hardPick.branch}"]`));
  await sleep(200);
  const hardBranchState = await evaluate(client, `(() => ({
    bone: document.querySelectorAll('.se-hint-line.is-bone').length,
    b: document.querySelectorAll('.se-rim.is-b').length,
    c: document.querySelectorAll('.se-rim.is-c').length,
    litAxes: document.querySelectorAll('.se-diam-axis.is-lit').length,
    sel: document.querySelectorAll('.se-pedestal.is-sel').length,
  }))()`);
  check('hard: a branch selection lights only its own twig bone and no diameter axis',
    hardBranchState.bone === 1 && hardBranchState.b === 0 && hardBranchState.c === 0
    && hardBranchState.litAxes === 0 && hardBranchState.sel === 1, JSON.stringify(hardBranchState));
  await snapshot(client, disc, 'accept-hard-branch-selected-discord-1226x560.png');
  await switchTier(client, 'hell');
  await sleep(160);

  // (d) a REGION (Rule D) selection: click a cell that sits in TWO regions, so the shot shows the
  // violet D rims of both overlapping regions at once, while everything unrelated fades.
  await evaluate(client, clickSel(`.se-cell[data-cell="${sharedRegionCell}"]`));
  await sleep(200);
  const regionState = await evaluate(client, `(() => ({
    d: document.querySelectorAll('.se-rim.is-d').length,
    b: document.querySelectorAll('.se-rim.is-b').length,
    c: document.querySelectorAll('.se-rim.is-c').length,
    sel: document.querySelectorAll('.se-pedestal.is-sel').length,
  }))()`);
  check('hell: a region selection lights the D rims of every region the cell belongs to',
    regionState.d > 0 && regionState.b === 0 && regionState.c === 0 && regionState.sel === 1,
    JSON.stringify(regionState));
  await snapshot(client, disc, 'accept-hell-region-focus-discord-1226x560.png');
  await snapshot(client, phone, 'accept-hell-region-focus-mobile-390x844.png');

  /* -------- 12c. the two-layer highlight acceptance: Medium / Hard / Hell, three states each -------- *
   * For every sub-levelled tier we shoot the round's states at the Discord viewport: the default board
   * (nothing selected) and an ordinary cell (one region -> blue main rim + a single violet band).
   * Medium and Hell ALSO lay their six Rule-D regions so neighbours OVERLAP, so they have a dual-
   * relation cell (a cell in TWO regions at once -> blue main rim + a widened violet band) to shoot;
   * Hard's 42-cell flake lays its regions as six DISJOINT outer cell-sets, so no hard cell sits on two
   * at once and there is no dual state there — that fact is asserted instead. Nothing else may ever
   * appear on any state: no B/C rim and no lit axis.
   * ------------------------------------------------------------------------------------------------- */
  for (const tier of ['medium', 'hard', 'hell']) {
    const geo = meta.geometry[tier];
    const cellIds = [];
    for (let p = 0; p < 6; p += 1) for (const n of geo.layout) cellIds.push(`P${p}S${n.slot}`);
    const regionsOf = (id) => (geo.regionOfCell[id] || []).length;
    const ordinary = cellIds.find((id) => regionsOf(id) === 1);
    const dual = cellIds.find((id) => regionsOf(id) > 1) || null;
    check(`${tier}: an ordinary single-region cell exists to photograph`,
      Boolean(ordinary), JSON.stringify({ tier, ordinary }));
    check(dual
      ? `${tier}: a two-region cell exists to photograph`
      : `${tier}: its regions do not overlap, so no cell sits on two at once`,
      dual ? true : cellIds.every((id) => regionsOf(id) <= 1),
      JSON.stringify({ tier, dual, maxRegions: Math.max(...cellIds.map(regionsOf)) }));

    await goto();                 // a fresh board, then clear any restored selection with Restart
    await switchTier(client, tier);
    await evaluate(client, clickSel('.se-tool[data-el="restart"]'));
    await sleep(180);
    check(`${tier}: the default board shows no rim at all`,
      (await evaluate(client, 'document.querySelectorAll(".se-rim").length')) === 0);
    // The rule set follows the tier's own petal size: Hard holds SEVEN cells per petal, which cannot
    // take 1..6, so Rule B is unsatisfiable there and its panel is hidden (Hard plays A/C/D). Every
    // other sub-levelled tier fits 1..6 in a petal and keeps Rule B (A/B/C/D).
    const ruleBShown = await evaluate(client, `(() => { const li = document.querySelector('.se-rules [data-el="ruleB"]'); return !!li && !li.hidden; })()`);
    check(`${tier}: Rule B panel is ${tier === 'hard' ? 'hidden (Hard plays A/C/D only)' : 'shown (A/B/C/D)'}`,
      ruleBShown === (tier !== 'hard'), String(ruleBShown));
    await snapshot(client, disc, `accept-${tier}-none-discord-1226x560.png`);

    await evaluate(client, clickSel(`.se-cell[data-cell="${ordinary}"]`));
    await sleep(180);
    const ordinaryState = await evaluate(client, `(() => ({
      a: document.querySelectorAll('.se-rim.is-a').length, d: document.querySelectorAll('.se-rim.is-d').length,
      b: document.querySelectorAll('.se-rim.is-b').length, c: document.querySelectorAll('.se-rim.is-c').length,
    }))()`);
    await snapshot(client, disc, `accept-${tier}-normal-discord-1226x560.png`);
    check(`${tier}: the ordinary cell shows the blue main rim plus one violet band, and no third rim`,
      ordinaryState.a > 0 && ordinaryState.d > 0 && ordinaryState.b === 0 && ordinaryState.c === 0,
      JSON.stringify(ordinaryState));

    if (dual) {
      await evaluate(client, clickSel(`.se-cell[data-cell="${dual}"]`));
      await sleep(180);
      const dualState = await evaluate(client, `(() => ({
        a: document.querySelectorAll('.se-rim.is-a').length, d: document.querySelectorAll('.se-rim.is-d').length,
        b: document.querySelectorAll('.se-rim.is-b').length, c: document.querySelectorAll('.se-rim.is-c').length,
      }))()`);
      await snapshot(client, disc, `accept-${tier}-dual-discord-1226x560.png`);
      check(`${tier}: the dual-relation cell widens the violet band over both regions and adds no third rim`,
        dualState.a > 0 && dualState.d > ordinaryState.d && dualState.b === 0 && dualState.c === 0,
        JSON.stringify({ ordinary: ordinaryState, dual: dualState }));
    }
  }

  const series = {
    labels: VIEWPORTS.map((v) => v.name),
    minCenterPx: VIEWPORTS.map((v) => measures[v.name].minCenter),
    hexWidthPx: VIEWPORTS.map((v) => measures[v.name].hexW),
    valFontPx: VIEWPORTS.map((v) => measures[v.name].valFont),
    overlaps: VIEWPORTS.map((v) => measures[v.name].overlapPairs),
    unreachable: VIEWPORTS.map((v) => measures[v.name].unreachable),
  };
  fs.writeFileSync(path.join(OUT, 'click-areas.json'), JSON.stringify({ generatedAt: new Date().toISOString(), viewports: measures, series }, null, 2));

  /* -------- 13. the interface language: zh-CN / ja / en, never half-translated -------- *
   * The language switch walks the pack's own cycle, so clicking it reaches every language. For each
   * one the visible labels must come from THAT catalogue only (a mixed screen is a failure), and the
   * document's own `lang` attribute must follow.
   * ---------------------------------------------------------------------------------- */
  await switchTier(client, 'medium');
  for (const want of ['zh-CN', 'ja', 'en']) {
    for (let i = 0; i < 4 && (await evaluate(client, 'window.ShapeEchoI18n.locale()')) !== want; i += 1) {
      await evaluate(client, clickSel('.se-iconbtn[data-el="lang"]'));
      await sleep(80);
    }
    const loc = await evaluate(client, 'window.ShapeEchoI18n.locale()');
    const expected = await evaluate(client, `(() => { const I = window.ShapeEchoI18n; const strip = (s) => s.replace(/<[^>]*>/g, ''); return {
      brand: I.t('brand.sub'), check: I.t('tool.check'), ruleD: strip(I.t('rules.d')),
      mode: I.t('mode.free'), legend: I.t('legend.title'), legendD: I.t('legend.d'),
    }; })()`);
    const shown = await evaluate(client, `(() => ({
      brand: document.querySelector('[data-el="brandSub"]').textContent,
      check: document.querySelector('[data-el="check"]').textContent,
      ruleD: document.querySelector('[data-el="ruleD"]').textContent,
      mode: document.querySelector('.se-mode[data-mode="free"]').textContent,
      legend: document.querySelector('.se-legend').getAttribute('title'),
      legendD: document.querySelector('[data-el="legendD"]').textContent,
      html: document.documentElement.lang,
    }))()`);
    check(`language ${want}: every visible label comes from that one catalogue`,
      loc === want && shown.html === want && shown.brand === expected.brand && shown.check === expected.check
      && shown.ruleD === expected.ruleD && shown.mode === expected.mode
      && shown.legend === expected.legend && shown.legendD === expected.legendD,
      JSON.stringify({ loc, ...shown }));
    await snapshot(client, VIEWPORTS[0], `lang-${want}-discord-1226x560.png`);
  }

  /* -------- 14. the Universe reaches Shape Echo, and Shape Shift keeps its entrance -------- */
  await client.send('Page.navigate', { url: `${BASE}/index.html` });
  await waitForLoad(client, 20000);
  await waitFor(client, 'document.querySelector("#universe-home") && !document.querySelector("#universe-home").classList.contains("hidden")', 20000);
  await waitFor(client, '!document.body.classList.contains("discord-pending")', 20000);
  // Remember a marker on the live document so we can prove the whole walk stayed in one page (no reload).
  await evaluate(client, `window.__echoUniverseToken = ${JSON.stringify(`token-${Date.now()}-${Math.random()}`)}`);

  await evaluate(client, clickSel('[data-universe-action="open-series"][data-series-id="shape"]'));
  await waitFor(client, 'document.querySelector("#universe-catalog-pane") && !document.querySelector("#universe-catalog-pane").classList.contains("hidden")', 12000);
  check('the Shape catalogue carries a playable Shape Echo tile',
    await evaluate(client, '!!document.querySelector(\'[data-universe-action="open-variant"][data-variant-id="shape-echo"]\')'));

  await evaluate(client, clickSel('[data-universe-action="open-variant"][data-variant-id="shape-echo"]'));
  await waitFor(client, 'document.querySelector("#universe-variant-pane") && !document.querySelector("#universe-variant-pane").classList.contains("hidden")', 12000);
  const echoLevels = await evaluate(client, `[...document.querySelectorAll('#universe-variant-difficulties .universe-difficulty-card')].map((c) => ({ d: c.dataset.universeDifficulty, a: c.dataset.universeAction }))`);
  check('Shape Echo exposes five levels, each opening the snowflake (not Shape Shift)',
    echoLevels.length === 5 && echoLevels.every((l) => l.a === 'play-shape-echo'),
    JSON.stringify(echoLevels));

  await evaluate(client, clickSel('[data-universe-difficulty="hell"]'));
  await waitFor(client, 'document.querySelector("#shape-echo-view") && !document.querySelector("#shape-echo-view").classList.contains("hidden")', 15000);
  // Hell is a sub-levelled tier, so its rung strip is always present. No rung is ever locked, but pick
  // Level 3 (the lean base) so the 30-cell wait below opens on the intended board.
  const uniBar = await evaluate(client, `(() => { const b = document.querySelector('#shape-echo-view .se-levelbar'); return !!b && !b.hidden; })()`);
  if (uniBar) await evaluate(client, clickSel('#shape-echo-view .se-level[data-level="3"]'));
  await waitFor(client, 'document.querySelectorAll("#shape-echo-view .se-cell").length === 30', 15000);
  const echoInUniverse = await evaluate(client, `(() => ({
    views: document.querySelectorAll('#shape-echo-view').length,
    cells: document.querySelectorAll('#shape-echo-view .se-cell').length,
    navShape: !!document.querySelector('#shape-echo-view [data-el="navShape"]'),
    navUniverse: !!document.querySelector('#shape-echo-view [data-el="navUniverse"]'),
    sameDocument: Boolean(window.__echoUniverseToken),
  }))()`);
  check('Shape Echo mounts inside the Universe document at Hell (30 cells) with both in-site exits',
    echoInUniverse.views === 1 && echoInUniverse.cells === 30 && echoInUniverse.navShape && echoInUniverse.navUniverse && echoInUniverse.sameDocument,
    JSON.stringify(echoInUniverse));

  // Leave through the game's own in-site "Shape" exit: the catalogue returns and the layer hides,
  // still in-page. (The cross-site "Back to Playground" pill is a separate control that only shows
  // when the player arrived from Playground — never in this Universe mount.)
  await evaluate(client, clickSel('#shape-echo-view [data-el="navShape"]'));
  await waitFor(client, 'document.querySelector("#universe-catalog-pane") && !document.querySelector("#universe-catalog-pane").classList.contains("hidden")', 10000);
  const echoClosed = await evaluate(client, `(() => ({
    hidden: document.querySelector('#shape-echo-view').classList.contains('hidden'),
    views: document.querySelectorAll('#shape-echo-view').length,
    cells: document.querySelectorAll('#shape-echo-view .se-cell').length,
    sameDocument: Boolean(window.__echoUniverseToken),
  }))()`);
  check('leaving the snowflake returns to the Shape catalogue without a page load',
    echoClosed.hidden && echoClosed.views === 1 && echoClosed.cells === 0 && echoClosed.sameDocument,
    JSON.stringify(echoClosed));

  // Shape Shift keeps its own entrance: the butterfly still opens through play-shape-shift.
  await evaluate(client, clickSel('[data-universe-action="open-variant"][data-variant-id="butterfly"]'));
  await waitFor(client, 'document.querySelector("#universe-variant-pane") && !document.querySelector("#universe-variant-pane").classList.contains("hidden")', 12000);
  const butterflyLevels = await evaluate(client, `[...document.querySelectorAll('#universe-variant-difficulties .universe-difficulty-card')].map((c) => c.dataset.universeAction)`);
  check('Shape Shift still enters through play-shape-shift',
    butterflyLevels.length > 0 && butterflyLevels.every((a) => a === 'play-shape-shift'),
    JSON.stringify(butterflyLevels));

  /* -------- 10. Playground cross-site return -------- *
   * A Sudoku game linked from Kali's Playground arrives with `?from=playground`; the top bar then
   * offers a Playground-styled "Back to Playground" exit (the same gradient pill + arrow Playground
   * serves on its own cards), for THIS TAB only, remembered across a refresh and across tier / mode
   * switches. A plain visit keeps the ordinary in-site back button. The exit saves the live board
   * (values AND notes) and leaves in the SAME tab.
   * --------------------------------------------------------------------- */
  const returnButton = () => evaluate(client, `(() => {
    const b = document.querySelector('#shape-echo-root .se-back');
    const i18n = window.ShapeEchoI18n;
    return {
      exists: !!b,
      playground: !!(b && b.classList.contains('is-playground')),
      label: b ? b.textContent.trim() : null,
      svg: !!(b && b.querySelector('svg')),
      plain: i18n ? i18n.t('back') : 'back',
      wanted: i18n ? i18n.t('return.playground') : 'return.playground',
    };
  })()`);
  const navTo = async (url) => {
    client.events.length = 0;
    await client.send('Page.navigate', { url });
    await waitForLoad(client);
    await waitFor(client, 'document.querySelector("#shape-echo-root .se-app") && document.querySelectorAll(".se-cell").length > 0');
  };

  // A) the Sudoku entrance: no `from` → the quiet in-site back button, no Playground styling.
  await navTo(`${BASE}${PAGE}`);
  const directEntry = await returnButton();
  check('Sudoku direct entry keeps the plain in-site back button',
    directEntry.exists && !directEntry.playground && directEntry.label === directEntry.plain && !directEntry.svg,
    JSON.stringify(directEntry));

  // B) the Playground entrance: `?from=playground` → the Playground-styled "Back to Playground".
  await navTo(`${BASE}${PAGE}?from=playground`);
  const fromPlayground = await returnButton();
  check('the Playground entry shows the Playground-styled "Back to Playground"',
    fromPlayground.exists && fromPlayground.playground && fromPlayground.label === fromPlayground.wanted && fromPlayground.svg,
    JSON.stringify(fromPlayground));

  await snapshot(client, VIEWPORTS[0], 'return-nav-desktop-1226x560.png');
  await snapshot(client, VIEWPORTS[2], 'return-nav-mobile-390x844.png');
  await setViewport(client, VIEWPORTS[0]);

  // C) the entry survives a tier switch, a Daily/Free Play switch and a refresh — and it is the TAB
  //    MEMORY, not the URL: opening the same page with no `from` in this tab still shows the exit.
  await switchTier(client, 'easy');
  await evaluate(client, clickSel('#shape-echo-root .se-mode[data-mode="free"]'));
  await waitFor(client, `!!document.querySelector('#shape-echo-root .se-mode.is-active[data-mode="free"]')`);
  await navTo(`${BASE}${PAGE}`);
  const fromMemory = await returnButton();
  check('the return entry survives tier / mode switches and a refresh without the URL parameter',
    fromMemory.playground && fromMemory.label === fromMemory.wanted && fromMemory.svg,
    JSON.stringify(fromMemory));

  // D) an explicit non-playground source beats the remembered one.
  await navTo(`${BASE}${PAGE}?from=sudoku`);
  const overridden = await returnButton();
  check('an explicit `from=sudoku` restores the plain in-site navigation',
    !overridden.playground && overridden.label === overridden.plain && !overridden.svg,
    JSON.stringify(overridden));

  // E) leaving saves the live board (values AND notes) and jumps in the same tab. The cross-site
  //    request is intercepted so the jump can be observed without loading the live Playground.
  await navTo(`${BASE}${PAGE}?from=playground`);
  await switchTier(client, 'beginner');
  await evaluate(client, 'localStorage.clear()'); // start the move/note from a clean save
  const valueCell = await evaluate(client, BLANK_CELL);
  await evaluate(client, fillCell(valueCell, 1));
  await evaluate(client, clickSel('#shape-echo-root .se-tool[data-el="notes"]'));
  const noteCellId = await evaluate(client, EMPTY_CELL);
  await evaluate(client, fillCell(noteCellId, 2));
  const savedBoard = await evaluate(client, `(() => {
    const key = Object.keys(localStorage).find((n) => n.indexOf(':save:') !== -1);
    return key ? JSON.parse(localStorage.getItem(key)) : null;
  })()`);
  check('the board — values AND notes — is saved before leaving',
    Boolean(savedBoard) && Object.keys(savedBoard.values || {}).length >= 1 && Object.keys(savedBoard.notes || {}).length >= 1,
    savedBoard ? JSON.stringify({ values: savedBoard.values, notes: savedBoard.notes }) : 'no save');

  await client.send('Fetch.enable', { patterns: [{ urlPattern: '*play.kalis-sweetsecret.com*', requestStage: 'Request' }] });
  client.events.length = 0;
  await evaluate(client, clickSel('#shape-echo-root .se-back'));
  let leftUrl = null;
  for (let i = 0; i < 120 && !leftUrl; i += 1) {
    const paused = client.events.find((e) => e.method === 'Fetch.requestPaused');
    if (paused) {
      leftUrl = paused.params.request.url;
      await client.send('Fetch.fulfillRequest', {
        requestId: paused.params.requestId,
        responseCode: 200,
        responseHeaders: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }],
        body: Buffer.from('<!doctype html><title>playground stub</title>').toString('base64'),
      });
      break;
    }
    await sleep(50);
  }
  await sleep(400);
  const landed = await evaluate(client, 'location.href').catch(() => null);
  check('the exit leaves to the trusted Playground Shape Echo page in the same tab',
    leftUrl === 'https://play.kalis-sweetsecret.com/shape-echo' && landed === 'https://play.kalis-sweetsecret.com/shape-echo',
    `requested=${leftUrl} landed=${landed}`);
  check('no page errors across the cross-site return flows',
    (await evaluate(client, 'window.__errors || []')).length === 0);

  // F) the round trip. Coming back in — same tab, no `from` in the URL this time — restores the exact
  //    board the player left (the filled value AND the pencil note), and the tab STILL remembers the
  //    Playground source. The source is a navigation detail only: the save key it re-hydrated from is
  //    the ordinary one, so the puzzle id, the namespace and the progress are untouched.
  await navTo(`${BASE}${PAGE}`);
  const roundTrip = await evaluate(client, `(() => {
    const cell = (id) => document.querySelector('#shape-echo-root .se-cell[data-cell="' + id + '"]');
    const v = cell('${valueCell}');
    const n = cell('${noteCellId}');
    return {
      value: v ? (v.querySelector('text.se-val') || {}).textContent : null,
      note: n ? [...n.querySelectorAll('text.se-note')].map((t) => t.textContent).join('') : '',
      playground: !!document.querySelector('#shape-echo-root .se-back.is-playground'),
    };
  })()`);
  check('the round trip restores the saved board and keeps the Playground exit',
    String(roundTrip.value).indexOf('1') !== -1 && roundTrip.note.indexOf('2') !== -1 && roundTrip.playground === true,
    JSON.stringify(roundTrip));

  // G) the Sudoku entrance never inherits a Playground origin. A Playground visit remembers the
  //    source for the tab; stepping into the Sudoku site through the game's OWN in-site exit FORGETS
  //    it, so a later plain visit (the Sudoku entrance) keeps the ordinary navigation instead of
  //    resurrecting the cross-site pill.
  const FROM_KEY = 'kali:sudoku:from:shape-echo';
  await navTo(`${BASE}${PAGE}?from=playground`);
  const beforeForget = await evaluate(client, `(() => ({
    pill: !!document.querySelector('#shape-echo-root .se-back.is-playground'),
    remembered: sessionStorage.getItem(${JSON.stringify(FROM_KEY)}),
  }))()`);
  client.events.length = 0;
  await evaluate(client, clickSel('#shape-echo-root [data-el="navUniverse"]'));
  await waitForLoad(client);
  const afterNav = await evaluate(client, `({ url: location.pathname, remembered: sessionStorage.getItem(${JSON.stringify(FROM_KEY)}) })`);
  await navTo(`${BASE}${PAGE}`);
  const plainAgain = await returnButton();
  check('the Sudoku in-site exit forgets the Playground origin, so the Sudoku entrance stays plain',
    beforeForget.pill && beforeForget.remembered === 'playground' && afterNav.url === '/' && afterNav.remembered === null && !plainAgain.playground,
    JSON.stringify({ before: beforeForget, afterNav, after: plainAgain.playground }));

  /* -------- summary -------- */
  const failed = results.filter((r) => !r.pass);
  console.log('Shape Echo browser acceptance');
  for (const r of results) console.log(`  ${r.pass ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
  console.log(`  ${results.length - failed.length}/${results.length} passed`);
  console.log('  Hell click areas:');
  for (const vp of VIEWPORTS) {
    const m = measures[vp.name];
    console.log(`    ${vp.name.padEnd(18)} hex=${m.hexW}px  centerGap=${m.minCenter}px  digit=${m.valFont}px  overlaps=${m.overlapPairs}  unreachable=${m.unreachable}`);
  }
  console.log(`  screenshots + click-areas.json -> ${path.relative(process.cwd(), OUT)}`);

  client.close();
  cleanup();
  server.close();
  return failed.length;
}

main()
  .then((failed) => process.exit(failed ? 1 : 0))
  .catch((err) => { console.error(err); cleanup(); process.exit(1); });
