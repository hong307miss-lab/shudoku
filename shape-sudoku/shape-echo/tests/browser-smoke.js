'use strict';

/**
 * Shape Echo - browser smoke test, layout measurement and screenshots.
 *
 * Boots the prototype in a real headless Chrome over the DevTools protocol, asserts the page comes
 * up clean (no console errors), that each tier renders the right number of playable cells, that
 * selection / typing / notes / echo focus all work, MEASURES the real on-screen click areas of the
 * Hell flake at the four viewports the round names (Discord 1226x560, short landscape 800x450,
 * phones 390x844 and 360x800) and captures the screenshots.
 *
 * Usage:
 *   node tests/browser-smoke.js
 *   BASE_URL=http://127.0.0.1:8765 node tests/browser-smoke.js
 */

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:8765';
const PAGE = `${BASE_URL}/ui/index.html`;
const OUT = path.join(__dirname, '..', 'reports', 'screenshots');
const PORT = 9200 + Math.floor(Math.random() * 500);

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
        const p = pending.get(m.id);
        pending.delete(m.id);
        if (m.error) p.rej(new Error(`${p.method}: ${m.error.message}`));
        else p.res(m.result);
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

const setViewport = (client, vp) => client.send('Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: 2, mobile: vp.mobile });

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

/**
 * Measure every on-screen cell: its real SCREEN-space hexagon outline (via the SVG CTM), its centre
 * and bbox, and the actual rendered digit size. The click area of a cell is its hexagon, so
 * "click areas do not occlude" is decided by an exact convex-polygon intersection (SAT), not by a
 * crude centre-distance proxy.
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
    const cells = [...document.querySelectorAll('.cell')].map((c) => {
      const poly = c.querySelector('polygon.pedestal');
      const r = poly.getBoundingClientRect();
      return { id: c.dataset.cell, cx: r.x + r.width / 2, cy: r.y + r.height / 2, w: r.width, h: r.height, pts: screenPts(poly) };
    });
    const svg = document.getElementById('flake');
    const vb = svg.viewBox.baseVal;
    const rb = svg.getBoundingClientRect();
    const scale = Math.min(rb.width / vb.width, rb.height / vb.height);
    const val = document.querySelector('.val');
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
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const len = Math.hypot(-ey, ex) || 1;
      ax.push({ x: -ey / len, y: ex / len });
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
  for (let i = 0; i < cells.length; i += 1) {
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
  const hexH = cells.length ? cells[0].h : 0;
  return {
    count: cells.length,
    minCenter: Math.round(minCenter * 10) / 10,
    requiredCenter: Math.round(hexW * 10) / 10, // point-up hexagons touch when centres are one bbox-width apart
    overlapPairs,
    overlapSample,
    hexW: Math.round(hexW * 10) / 10,
    hexH: Math.round(hexH * 10) / 10,
    valFont: Math.round(data.valFont * 10) / 10,
    svg: { w: Math.round(data.svg.w), h: Math.round(data.svg.h) },
  };
}

let chromeProc = null;
const cleanup = () => { try { if (chromeProc) chromeProc.kill('SIGKILL'); } catch (_) {} };
process.on('exit', cleanup);
process.on('SIGINT', () => { cleanup(); process.exit(130); });

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const chrome = findChrome();
  const userDir = fs.mkdtempSync('/tmp/shape-echo-chrome-');
  chromeProc = spawn(chrome, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${userDir}`,
    'about:blank',
  ], { stdio: 'ignore' });

  // wait for the debug endpoint
  let version = null;
  for (let i = 0; i < 60; i += 1) {
    try { version = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch (_) { await sleep(200); }
  }
  if (!version) throw new Error('Chrome debugging endpoint never came up');

  const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent('about:blank')}`, { method: 'PUT' })).json();
  const client = await connect(target.webSocketDebuggerUrl);
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Log.enable');
  await setViewport(client, VIEWPORTS[0]);
  await client.send('Page.addScriptToEvaluateOnNewDocument', {
    source: 'window.__errors = []; window.addEventListener("error", e => window.__errors.push(String(e.message))); window.addEventListener("unhandledrejection", e => window.__errors.push("rejection: " + e.reason));',
  });

  await client.send('Page.navigate', { url: PAGE });
  await waitForLoad(client);
  await sleep(500);

  const results = [];
  const check = (name, pass, detail) => { results.push({ name, pass, detail }); };

  // 0. no console errors, app booted
  const errors = await evaluate(client, 'window.__errors || []');
  check('no page errors', errors.length === 0, errors.join(' | '));
  check('app booted', await evaluate(client, '!!window.ShapeEcho && !!window.SHAPE_ECHO_PACK'));

  // 1. tabs + default tier
  check('five difficulty tabs', (await evaluate(client, 'document.querySelectorAll(".tab").length')) === 5);
  const counts = { beginner: 12, easy: 18, medium: 24, hard: 30, hell: 36 };
  for (const [t, n] of Object.entries(counts)) {
    await evaluate(client, `window.ShapeEcho.selectTier('${t}')`);
    await sleep(120);
    const cells = await evaluate(client, 'document.querySelectorAll(".cell").length');
    check(`${t} renders ${n} cells`, cells === n, `got ${cells}`);
  }

  // 2. selection highlights the other five petals of the same slot
  await evaluate(client, `window.ShapeEcho.selectTier('medium')`);
  await sleep(120);
  await evaluate(client, 'document.querySelector(\'.cell[data-cell="P0S1"]\').dispatchEvent(new MouseEvent("click",{bubbles:true}))');
  await sleep(80);
  const hl = await evaluate(client, 'document.querySelectorAll(".pedestal.slot-hl").length');
  check('clicking a node highlights its five same-slot twins', hl === 5, `got ${hl}`);

  // 3. typing + notes + erase on a genuinely blank cell (printed clues stay locked)
  const blank = await evaluate(client, '(function(){const g=window.ShapeEcho.getGame();return g.model.cells.find((id)=>!g.isGiven(id));})()');
  await evaluate(client, `document.querySelector('.cell[data-cell="${blank}"]').dispatchEvent(new MouseEvent("click",{bubbles:true}))`);
  await sleep(60);
  await evaluate(client, 'document.querySelector(".key").click()'); // key "1"
  await sleep(50);
  const v1 = await evaluate(client, `window.ShapeEcho.getGame().state.values["${blank}"]`);
  check('keypad writes a value', v1 === 1, `cell=${blank} got ${v1}`);
  await evaluate(client, 'document.getElementById("btn-erase").click()');
  await sleep(50);
  check('erase clears the cell', (await evaluate(client, `window.ShapeEcho.getGame().state.values["${blank}"]`)) == null);
  await evaluate(client, 'document.getElementById("btn-notes").click(); document.querySelectorAll(".key")[3].click()');
  await sleep(50);
  const note = await evaluate(client, `[...window.ShapeEcho.getGame().state.notes["${blank}"]].join(",")`);
  check('notes mode records candidates', note.includes('4'), `notes=${note}`);
  await evaluate(client, 'document.getElementById("btn-notes").click()'); // notes mode back off

  // 4. echo focus: two branch arrows + four endpoint rings + two direction labels + caption + dim
  await evaluate(client, `window.ShapeEcho.selectTier('medium')`);
  await sleep(120);
  const chipCount = await evaluate(client, 'document.querySelectorAll(".chip").length');
  check('echo chips rendered', chipCount >= 2, `chips=${chipCount}`);
  // Default: no echo strokes at all (the flake is not permanently littered with lines).
  check('no echo strokes before focus', (await evaluate(client, 'document.querySelectorAll(".echo-line").length')) === 0);
  await evaluate(client, 'document.querySelectorAll(".chip")[1].click()');
  await sleep(100);
  const lines = await evaluate(client, 'document.querySelectorAll(".echo-line").length');
  check('echo focus draws two branches', lines === 2, `lines=${lines}`);
  const ends = await evaluate(client, 'document.querySelectorAll(".echo-end").length');
  check('echo focus highlights four endpoints', ends === 4, `ends=${ends}`);
  const dirs = await evaluate(client, 'document.querySelectorAll(".echo-dir").length');
  check('each branch gets a direction label', dirs === 2, `dirs=${dirs}`);
  const dimmed = await evaluate(client, 'document.querySelectorAll(".pedestal.dim").length');
  check('unrelated cells are faded', dimmed > 0, `dim=${dimmed}`);
  const capVisible = await evaluate(client, 'document.getElementById("echo-caption").hidden === false && document.getElementById("echo-caption").textContent.length > 4');
  check('focus shows a Same/Reverse caption', capVisible === true);
  const linePE = await evaluate(client, 'getComputedStyle(document.querySelector(".echo-lines")).pointerEvents');
  check('echo strokes never steal clicks', linePE === 'none', linePE);
  // focusing a relation must not block the digits underneath: click through and confirm still selectable
  await evaluate(client, `document.querySelectorAll(".chip")[0].click()`); // overview
  await sleep(80);
  check('overview draws faint lines for all relations', (await evaluate(client, 'document.querySelectorAll(".echo-line.echo-ov").length')) >= 2);

  // 5. solution mode shows every cell locked with numbers
  await evaluate(client, 'window.ShapeEcho.selectMode("solution")');
  await sleep(150);
  const vals = await evaluate(client, 'document.querySelectorAll(".cell text.val").length');
  check('solution mode fills every cell', vals === 24, `vals=${vals}`);
  await evaluate(client, 'window.ShapeEcho.selectMode("puzzle")');
  await sleep(150);

  // 6. solving a beginner puzzle end-to-end yields the success banner
  await evaluate(client, 'window.ShapeEcho.selectTier("beginner")');
  await sleep(150);
  await evaluate(client, `(function(){const g=window.ShapeEcho.getGame();for(const id of g.model.cells){if(!g.isGiven(id)){g.select(id);g.setValue(g.state.solution[id]);}}})()`);
  await evaluate(client, 'window.ShapeEcho.refresh()');
  await sleep(200);
  const banner = await evaluate(client, 'document.getElementById("banner").hidden === false');
  check('finishing the flake celebrates', banner === true);
  const bannerText = await evaluate(client, 'document.getElementById("banner").textContent');
  check('celebration message is clear', /完成/.test(bannerText || ''), bannerText);

  // 7. a wrong completion is reported as wrong, not celebrated
  await evaluate(client, 'window.ShapeEcho.selectTier("easy")');
  await sleep(150);
  await evaluate(client, `(function(){const g=window.ShapeEcho.getGame();const cells=g.model.cells;for(const id of cells){if(!g.isGiven(id)){g.select(id);g.setValue(g.state.solution[id]);}}const first=cells.find(id=>!g.isGiven(id));g.select(first);g.setValue((g.state.solution[first]%6)+1);})()`);
  const wrongRes = await evaluate(client, 'JSON.stringify(window.ShapeEcho.getGame().check())');
  const wrong = JSON.parse(wrongRes);
  check('wrong completion is flagged (not ok)', wrong.ok === false && wrong.wrong.length > 0, `wrong=${wrong.wrong.length}`);
  check('wrong completion shows no banner', (await evaluate(client, 'document.getElementById("banner").hidden === true')));

  // 8. data isolation: switching tiers loads that tier's own board and clue set
  await evaluate(client, 'window.ShapeEcho.selectTier("hard")');
  await sleep(120);
  const hardInfo = JSON.parse(await evaluate(client, 'JSON.stringify({n:window.ShapeEcho.getGame().model.cells.length,givens:window.ShapeEcho.getGame().model.cells.filter((id)=>window.ShapeEcho.getGame().isGiven(id))})'));
  await evaluate(client, 'window.ShapeEcho.selectTier("hell")');
  await sleep(120);
  const hellInfo = JSON.parse(await evaluate(client, 'JSON.stringify({n:window.ShapeEcho.getGame().model.cells.length,givens:window.ShapeEcho.getGame().model.cells.filter((id)=>window.ShapeEcho.getGame().isGiven(id))})'));
  check('tier switch swaps to an isolated board', hellInfo.n === 36 && hardInfo.n === 30 && hardInfo.givens.join(',') !== hellInfo.givens.join(','), `hard=${hardInfo.n} hell=${hellInfo.n}`);

  // -------- Hell click-area measurement at every viewport --------
  const measures = {};
  await evaluate(client, 'window.ShapeEcho.focusEcho(null); window.ShapeEcho.selectMode("puzzle"); window.ShapeEcho.selectTier("hell")');
  await sleep(120);
  for (const vp of VIEWPORTS) {
    await setViewport(client, vp);
    await sleep(300);
    const m = await measureCells(client);
    measures[vp.name] = m;
    check(`${vp.name}: hell has 36 cells`, m.count === 36, `got ${m.count}`);
    check(`${vp.name}: no overlapping click areas`, m.overlapPairs === 0, `minCenter=${m.minCenter} need=${m.requiredCenter} pairs=${m.overlapPairs}`);
    check(`${vp.name}: digits readable (>=10px)`, m.valFont >= 10, `font=${m.valFont}px`);
  }

  // -------- screenshots --------
  await evaluate(client, 'window.ShapeEcho.selectMode("puzzle"); window.ShapeEcho.selectTier("medium")');
  await sleep(200);
  for (const vp of VIEWPORTS) await snapshot(client, vp, `${vp.name}-medium.png`);

  await evaluate(client, 'window.ShapeEcho.selectTier("hell")');
  await sleep(150);
  for (const vp of VIEWPORTS) {
    await snapshot(client, vp, `${vp.name}-hell.png`);
  }
  // Hell with one relation focused, at the two extreme viewports.
  await evaluate(client, 'document.querySelectorAll(".chip")[1] && document.querySelectorAll(".chip")[1].click()');
  await sleep(150);
  await snapshot(client, VIEWPORTS[0], 'discord-1226x560-hell-echo.png');
  await snapshot(client, VIEWPORTS[3], 'mobile-360x800-hell-echo.png');

  const distanceSeries = {
    labels: VIEWPORTS.map((v) => v.name),
    minCenterPx: VIEWPORTS.map((v) => measures[v.name].minCenter),
    hexWidthPx: VIEWPORTS.map((v) => measures[v.name].hexW),
    valFontPx: VIEWPORTS.map((v) => measures[v.name].valFont),
    overlaps: VIEWPORTS.map((v) => measures[v.name].overlapPairs),
  };
  fs.writeFileSync(path.join(OUT, 'click-areas.json'), JSON.stringify({ generatedAt: new Date().toISOString(), viewports: measures, series: distanceSeries }, null, 2));

  // the five complete solution flakes, one image per tier
  await evaluate(client, 'window.ShapeEcho.selectMode("solution")');
  for (const t of ['beginner', 'easy', 'medium', 'hard', 'hell']) {
    await evaluate(client, `window.ShapeEcho.selectTier('${t}')`);
    await sleep(180);
    await snapshot(client, VIEWPORTS[0], `solution-${t}.png`);
  }

  const failed = results.filter((r) => !r.pass);
  console.log('Shape Echo browser smoke');
  for (const r of results) console.log(`  ${r.pass ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
  console.log(`  ${results.length - failed.length}/${results.length} passed`);
  console.log('  Hell click areas:');
  for (const vp of VIEWPORTS) {
    const m = measures[vp.name];
    console.log(`    ${vp.name.padEnd(18)} hex=${m.hexW}x${m.hexH}px  centerGap=${m.minCenter}px (need ${m.requiredCenter})  digit=${m.valFont}px  overlaps=${m.overlapPairs}`);
  }
  console.log(`  screenshots + click-areas.json -> ${path.relative(process.cwd(), OUT)}`);
  client.close();
  cleanup();
  return failed.length;
}

main()
  .then((failed) => process.exit(failed ? 1 : 0))
  .catch((err) => { console.error(err); cleanup(); process.exit(1); });
