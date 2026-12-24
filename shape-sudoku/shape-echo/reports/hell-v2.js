'use strict';

/**
 * Shape Echo - Hell V2 evidence harness (NOT shipped code).
 *
 * One deterministic run that proves the re-laid Hell board is sound and writes the two evidence
 * artefacts the round is judged on:
 *
 *   reports/hell-v2-math.json / .md   the mathematical validation: the 3-spine / 18-18 geometry,
 *                                     the three SIX-cell diameters (each a full 1..6), the six
 *                                     SIX-cell regions (each a full 1..6), a legal A/B/C/D terminal
 *                                     board exists, Rule D is non-redundant and the clue set is
 *                                     unique;
 *   reports/hell-v2-sample.json       three real, playable Hell boards (Level 3 lean / 2 / 1) plus
 *                                     the OLD and NEW geometry, for the standalone prototype page.
 *
 * It never touches the frozen banks and never writes anywhere but `--out` (default: this reports
 * dir, next to the prototype page), so the shipped data is left exactly as it is.
 *
 * With `--shots` it also serves this very work tree and screenshots the standalone prototype page
 * (`hell-v2-prototype.html`) through the REAL renderer, so the acceptance images show the real board.
 *
 * Usage:
 *   node shape-sudoku/shape-echo/reports/hell-v2.js [--out=<dir>] [--seed=<n>] [--shots]
 */

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');

const G = require('../solver/geometry.js');
const L = require('../solver/latin.js');
const S = require('../solver/solver.js');
const LS = require('../solver/logic-solver.js');
const Gen = require('../solver/generator.js');
const Diff = require('../solver/difficulty.js');
const { makeRng } = require('../solver/rng.js');

const TIER = 'hell';

/* ------------------------------ args ------------------------------ */

const cfg = { out: __dirname, seed: 20261225, shots: false };
for (const arg of process.argv.slice(2)) {
  const m = /^--([a-zA-Z-]+)=?(.*)$/.exec(arg);
  if (!m) continue;
  if (m[1] === 'out') cfg.out = m[2];
  else if (m[1] === 'seed') cfg.seed = Number(m[2]);
  else if (m[1] === 'shots') cfg.shots = true;
}

const round = (n, d = 2) => Number(n.toFixed(d));
const rad = (deg) => (deg * Math.PI) / 180;

/* ------------------------------ geometry facts ------------------------------ */

/** The live (NEW) geometry of a tier, as the meta endpoint would expose it. */
function geometrySnapshot(tier) {
  const layout = G.tierLayout(tier);
  const branchPaths = {};
  for (const name of G.branchPathNames(tier)) branchPaths[name] = G.BRANCH_PATHS[tier][name].slice();
  return {
    perPetal: G.perPetal(tier),
    totalCells: G.cellCount(tier),
    layout: layout.nodes.map((n) => ({ ...n })),
    branchPaths,
    spineSlots: G.spineSlots(tier),
    diameters: G.diameterSpecs(tier).map((d) => ({ index: d.index, petals: d.petals.slice(), slots: d.slots.slice(), cells: d.cells.slice() })),
    regions: G.regionSpecs(tier).map((r) => ({ index: r.index, id: r.id, labelKey: r.labelKey, cells: r.cells.slice() })),
    regionOfCell: G.regionOfCell(tier),
  };
}

/** The SHIPPED V1 Hell geometry, captured by temporarily swapping the live layout back. */
function oldHellSnapshot() {
  const saved = G.TIER_LAYOUT.hell;
  const savedPaths = G.BRANCH_PATHS.hell;
  G.TIER_LAYOUT.hell = {
    perPetal: 6,
    nodes: [
      { slot: 0, kind: 'spine', layer: 1, radius: 1.00, angle: 0, attach: null, side: null },
      { slot: 1, kind: 'spine', layer: 2, radius: 2.75, angle: 0, attach: null, side: null },
      { slot: 2, kind: 'branch', layer: 2, radius: 1.70, angle: -13, attach: 1, side: 'L' },
      { slot: 3, kind: 'branch', layer: 2, radius: 1.70, angle: 13, attach: 1, side: 'R' },
      { slot: 4, kind: 'branch', layer: 3, radius: 2.50, angle: -19, attach: 1, side: 'L' },
      { slot: 5, kind: 'branch', layer: 3, radius: 2.50, angle: 19, attach: 1, side: 'R' },
    ],
  };
  G.BRANCH_PATHS.hell = { spine: [0, 1], left: [1, 2], right: [1, 3], leftOuter: [1, 4], rightOuter: [1, 5] };
  const snap = geometrySnapshot('hell');
  G.TIER_LAYOUT.hell = saved;
  G.BRANCH_PATHS.hell = savedPaths;
  return snap;
}

/** Every pair of the drawn hexes, for a separation / extent reading of a layout. */
function separation(layout) {
  const pts = [];
  for (let p = 0; p < G.PETALS; p += 1) {
    for (const n of layout) {
      const th = rad(p * G.PETAL_ANGLE + n.angle);
      pts.push({ id: `P${p}S${n.slot}`, x: Math.sin(th) * n.radius, y: -Math.cos(th) * n.radius });
    }
  }
  let min = Infinity;
  let pair = null;
  for (let i = 0; i < pts.length; i += 1) {
    for (let j = i + 1; j < pts.length; j += 1) {
      const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
      if (d < min) { min = d; pair = [pts[i].id, pts[j].id]; }
    }
  }
  return { min: round(min), pair, extent: round(Math.max(...pts.map((p) => Math.hypot(p.x, p.y)))) };
}

/* ------------------------------ rule validation ------------------------------ */

const sortedVals = (board, cells) => cells.map((id) => board[id]).slice().sort((a, b) => a - b);
const isOneToSix = (vals) => vals.length === 6 && vals.every((v, i) => v === i + 1);

/** Draw one legal terminal board and prove every rule, on the LIVE new geometry. */
function validateTerminal(seed) {
  const rng = makeRng(seed);
  const board = L.randomSolution(TIER, rng);
  if (!board) return { ok: false, reason: 'no-answer-key-drawn' };

  const cells = G.cellIds(TIER);
  const complete = cells.every((id) => board[id] != null);
  const A = L.ruleA(board, TIER);
  const B = L.ruleB(board, TIER);
  const C = L.ruleC(board, TIER);
  const D = L.ruleD(board, TIER);
  const diameters = G.diameterGroups(TIER).map((cells2, i) => ({ index: i, cells: cells2, values: sortedVals(board, cells2), full: isOneToSix(sortedVals(board, cells2)) }));
  const regions = G.regionGroups(TIER).map((cells2, i) => ({ index: i, cells: cells2, values: sortedVals(board, cells2), full: isOneToSix(sortedVals(board, cells2)) }));
  return {
    ok: complete && A && B && C && D,
    complete, ruleA: A, ruleB: B, ruleC: C, ruleD: D,
    board,
    diameters,
    regions,
    allDiametersFull: diameters.every((d) => d.full),
    allRegionsFull: regions.every((r) => r.full),
  };
}

/** Per-region / per-diameter shape audit (contains 1..6, is distinct, is local-ish). */
function groupAudit(groups) {
  return groups.map((cells, index) => ({
    index,
    size: cells.length,
    distinct: new Set(cells).size,
    cells: cells.slice(),
  }));
}

/* ------------------------------ samples ------------------------------ */

/**
 * Draw three real Hell boards from ONE answer key: Level 3 (lean base), Level 2 and Level 1, all
 * gated (unique + D-necessary + logic-solvable on the advanced layer), with a rising clue count.
 * Returns null when a seed cannot fill the ladder (a bounded, reported miss - the caller moves on).
 */
function drawSamples(seed) {
  const drawn = Gen.generateTierLevels(TIER, seed);
  if (!drawn) return null;
  const rows = {};
  for (const level of [3, 2, 1]) {
    const lv = drawn.difficulties[level];
    if (!lv) return null;
    const report = S.puzzleReport(TIER, lv.givens);
    const logic = LS.logicSolve(TIER, lv.givens);
    const basic = LS.logicSolve(TIER, lv.givens, { advanced: false });
    rows[level] = {
      difficultyId: Diff.difficultyId(TIER, level),
      level,
      label: Diff.difficultyInfo(Diff.difficultyId(TIER, level)).label,
      givenCount: lv.givenCount,
      unique: report.unique,
      dNecessary: report.dNecessary,
      solutionsWithD: report.solutionsWithD,
      solutionsWithoutD: report.solutionsWithoutD,
      logicSolved: logic.solved,
      advancedRequired: logic.solved && !basic.solved,
      layer: logic.maxLayer,
      steps: logic.stepCount,
      regionSteps: logic.regionStepCount,
      probeCount: logic.probeCount,
      advancedSteps: logic.advancedStepCount,
      usedRuleD: logic.usedRuleD,
      givens: lv.givens,
      solution: drawn.solution,
    };
  }
  // enforce the honest ladder before accepting the seed
  if (!(rows[1].givenCount > rows[2].givenCount && rows[2].givenCount > rows[3].givenCount)) return null;
  for (const level of [1, 2, 3]) {
    const r = rows[level];
    if (!(r.unique && r.dNecessary && r.logicSolved && r.advancedRequired)) return null;
  }
  return { seed, rows };
}

/** The first seed (walking up from `start`) that yields a clean three-rung Hell ladder. */
function findSamples(start, tries = 400) {
  for (let seed = start; seed < start + tries; seed += 1) {
    const s = drawSamples(seed);
    if (s) return s;
  }
  return null;
}

/* ------------------------------ prototype screenshots (CDP) ------------------------------ */

const REPO = path.resolve(__dirname, '..', '..', '..');
const VIEWPORT = { w: 1280, h: 860 };
const SHOT_VIEWS = ['compare', 'diameters', 'regions', 'play-hell-1', 'play-hell-2', 'play-hell-3'];
const PROTO_PATH = '/shape-sudoku/shape-echo/reports/hell-v2-prototype.html';

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);
const findChrome = () => { for (const c of CHROME_CANDIDATES) if (fs.existsSync(c)) return c; throw new Error('Chrome not found; set CHROME_PATH'); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8' };

/** A tiny static file server rooted at the work tree, so the prototype page loads its own assets. */
function startServer() {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://local').pathname);
    const file = path.join(REPO, p === '/' ? PROTO_PATH : p);
    if (!file.startsWith(REPO)) { res.writeHead(403); res.end('forbidden'); return; }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(data);
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const pending = new Map();
    const events = [];
    let id = 0;
    ws.onopen = () => resolve({
      ws, events,
      send(method, params = {}) { return new Promise((res, rej) => { const i = (id += 1); pending.set(i, { res, rej, method }); ws.send(JSON.stringify({ id: i, method, params })); }); },
      close: () => ws.close(),
    });
    ws.onerror = (e) => reject(new Error(`ws error: ${e.message || e}`));
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && pending.has(m.id)) { const pr = pending.get(m.id); pending.delete(m.id); if (m.error) pr.rej(new Error(`${pr.method}: ${m.error.message}`)); else pr.res(m.result); }
      else events.push(m);
    };
  });
}

async function waitForLoad(client, timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) { if (client.events.some((e) => e.method === 'Page.loadEventFired')) return; await sleep(80); }
}
async function evaluate(client, expression) {
  const r = await client.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(`eval failed: ${r.exceptionDetails.text}`);
  return r.result.value;
}
async function waitFor(client, expression, timeout = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeout) { if (await evaluate(client, `!!(${expression})`)) return true; await sleep(70); }
  throw new Error(`waitFor timed out: ${expression}`);
}

let chromeProc = null;
const cleanup = () => { try { if (chromeProc) chromeProc.kill('SIGKILL'); } catch (_) { /* ignore */ } };
process.on('exit', cleanup);

async function shoot(shotsDir) {
  fs.mkdirSync(shotsDir, { recursive: true });
  const server = await startServer();
  const BASE = `http://127.0.0.1:${server.address().port}`;
  const chrome = findChrome();
  const userDir = fs.mkdtempSync('/tmp/shape-echo-hellv2-chrome-');
  const port = 9400 + Math.floor(Math.random() * 400);
  chromeProc = spawn(chrome, ['--headless=new', '--disable-gpu', '--mute-audio', '--no-first-run', '--no-default-browser-check', `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`, 'about:blank'], { stdio: 'ignore' });

  let version = null;
  for (let i = 0; i < 60; i += 1) { try { version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); break; } catch (_) { await sleep(200); } }
  if (!version) throw new Error('Chrome debugging endpoint never came up');

  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent('about:blank')}`, { method: 'PUT' })).json();
  const client = await connect(target.webSocketDebuggerUrl);
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Emulation.setDeviceMetricsOverride', { width: VIEWPORT.w, height: VIEWPORT.h, deviceScaleFactor: 2, mobile: false });

  const files = [];
  for (const view of SHOT_VIEWS) {
    client.events.length = 0;
    await client.send('Page.navigate', { url: `${BASE}${PROTO_PATH}?focus=${view}` });
    await waitForLoad(client);
    await waitFor(client, 'window.__hellProtoReady === true', 8000);
    await sleep(260);
    const shot = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    const file = `hell-v2-${view}-${VIEWPORT.w}x${VIEWPORT.h}.png`;
    fs.writeFileSync(path.join(shotsDir, file), Buffer.from(shot.data, 'base64'));
    files.push(file);
  }

  client.close();
  cleanup();
  chromeProc = null;
  server.close();
  return files;
}

/* ------------------------------ run ------------------------------ */

async function main() {
  fs.mkdirSync(cfg.out, { recursive: true });

  const nowSnap = geometrySnapshot(TIER);
  const geo = separation(nowSnap.layout);
  const terminal = validateTerminal(cfg.seed + 1);
  const drawn = findSamples(cfg.seed);

  if (!terminal.ok) {
    console.log('!! terminal board invalid:', JSON.stringify({ complete: terminal.complete, A: terminal.ruleA, B: terminal.ruleB, C: terminal.ruleC, D: terminal.ruleD }));
    process.exitCode = 1;
    return;
  }
  if (!drawn) {
    console.log('!! no clean three-rung Hell ladder found in seed window');
    process.exitCode = 1;
    return;
  }

  const old = oldHellSnapshot();

  const math = {
    tier: TIER,
    ruleVersion: require('../solver/daily.js').ruleVersionFor(TIER),
    generatedAt: new Date().toISOString(),
    geometry: {
      petals: G.PETALS,
      cells: nowSnap.totalCells,
      perPetal: nowSnap.perPetal,
      spineCells: nowSnap.spineSlots.length * G.PETALS,
      branchCells: (nowSnap.perPetal - nowSnap.spineSlots.length) * G.PETALS,
      spineSlots: nowSnap.spineSlots,
      separation: geo,
      diameters: groupAudit(G.diameterGroups(TIER)),
      regions: groupAudit(G.regionGroups(TIER)),
      regionOfCell: nowSnap.regionOfCell,
      regionComposition: (() => {
        const of = nowSnap.regionOfCell;
        let shared = 0; let uncovered = 0;
        for (const id of G.cellIds(TIER)) {
          const n = (of[id] || []).length;
          if (n > 1) shared += 1;
          if (n === 0) uncovered += 1;
        }
        return { shared, uncovered };
      })(),
    },
    terminal: {
      complete: terminal.complete,
      ruleA: terminal.ruleA,
      ruleB: terminal.ruleB,
      ruleC: terminal.ruleC,
      ruleD: terminal.ruleD,
      allDiametersFull: terminal.allDiametersFull,
      allRegionsFull: terminal.allRegionsFull,
      diameters: terminal.diameters,
      regions: terminal.regions,
    },
    samples: [3, 2, 1].map((lvl) => {
      const r = drawn.rows[lvl];
      return {
        difficultyId: r.difficultyId, level: r.level, label: r.label,
        givenCount: r.givenCount, unique: r.unique, dNecessary: r.dNecessary,
        solutionsWithD: r.solutionsWithD, solutionsWithoutD: r.solutionsWithoutD,
        logicSolved: r.logicSolved, advancedRequired: r.advancedRequired, layer: r.layer,
        steps: r.steps, regionSteps: r.regionSteps, probeCount: r.probeCount,
        advancedSteps: r.advancedSteps, usedRuleD: r.usedRuleD,
      };
    }),
    sampleSeed: drawn.seed,
    oldGeometry: { spineSlots: old.spineSlots, diameters: groupAudit(old.diameters.map((d) => d.cells)), separation: separation(old.layout) },
  };

  const sampleFile = {
    tier: TIER,
    ruleVersion: math.ruleVersion,
    seed: drawn.seed,
    petals: G.PETALS,
    petalAngle: G.PETAL_ANGLE,
    decorations: G.DECORATIONS,
    stats: {
      perPetal: nowSnap.perPetal,
      totalCells: nowSnap.totalCells,
      spineSlots: nowSnap.spineSlots,
      spineCells: math.geometry.spineCells,
      branchCells: math.geometry.branchCells,
      separation: math.geometry.separation,
      diameters: math.geometry.diameters.map((d) => d.size),
      regions: math.geometry.regions.map((r) => r.size),
      regionComposition: math.geometry.regionComposition,
      oldDiameters: math.oldGeometry.diameters.map((d) => d.size),
    },
    new: nowSnap,
    old,
    samples: [3, 2, 1].map((lvl) => {
      const r = drawn.rows[lvl];
      return {
        difficultyId: r.difficultyId, level: r.level, label: r.label,
        givenCount: r.givenCount, unique: r.unique, dNecessary: r.dNecessary,
        advancedRequired: r.advancedRequired, layer: r.layer,
        steps: r.steps, regionSteps: r.regionSteps, probeCount: r.probeCount,
        givens: r.givens, solution: r.solution,
      };
    }),
  };

  fs.writeFileSync(path.join(cfg.out, 'hell-v2-math.json'), JSON.stringify(math, null, 2));
  fs.writeFileSync(path.join(cfg.out, 'hell-v2-sample.json'), JSON.stringify(sampleFile, null, 2));
  fs.writeFileSync(path.join(cfg.out, 'hell-v2-math.md'), renderMarkdown(math));

  console.log(JSON.stringify({
    out: cfg.out,
    spine: math.geometry.spineSlots,
    spineCells: math.geometry.spineCells,
    branchCells: math.geometry.branchCells,
    separation: math.geometry.separation,
    diameters: math.geometry.diameters.map((d) => d.size),
    regions: math.geometry.regions.map((r) => r.size),
    regionComposition: math.geometry.regionComposition,
    terminalOk: math.terminal.complete && math.terminal.ruleA && math.terminal.ruleB && math.terminal.ruleC && math.terminal.ruleD,
    allDiametersFull: math.terminal.allDiametersFull,
    allRegionsFull: math.terminal.allRegionsFull,
    samples: math.samples,
    oldDiameters: math.oldGeometry.diameters.map((d) => d.size),
  }, null, 2));

  if (cfg.shots) {
    try {
      const shots = await shoot(path.join(cfg.out, 'screenshots'));
      console.log(`screenshots: ${shots.length} -> ${path.join(cfg.out, 'screenshots')}`);
    } catch (err) {
      console.error('screenshots skipped:', err.message);
      process.exitCode = 1;
    }
  }
}

function renderMarkdown(m) {
  const L2 = [];
  L2.push('# Shape Echo - Hell V2 mathematical validation', '');
  L2.push(`Rule version: \`${m.ruleVersion}\`  ·  generated ${m.generatedAt}`, '');
  L2.push('## Geometry', '');
  L2.push(`- cells: ${m.geometry.cells} (${m.geometry.perPetal}/petal)`);
  L2.push(`- spine cells: ${m.geometry.spineCells} (slots ${m.geometry.spineSlots.join(',')})  ·  branch cells: ${m.geometry.branchCells}`);
  L2.push(`- min hex separation: ${m.geometry.separation.min} (closest ${m.geometry.separation.pair.join(' - ')})  ·  extent ${m.geometry.separation.extent}`);
  L2.push(`- diameters: ${m.geometry.diameters.map((d) => d.size).join(' / ')} cells  ·  regions: ${m.geometry.regions.map((r) => r.size).join(' / ')} cells`);
  L2.push(`- region composition: ${m.geometry.regionComposition.shared} shared cells, ${m.geometry.regionComposition.uncovered} uncovered cells`);
  L2.push('');
  L2.push('## Terminal board (A/B/C/D)', '');
  L2.push(`- complete ${m.terminal.complete} · A ${m.terminal.ruleA} · B ${m.terminal.ruleB} · C ${m.terminal.ruleC} · D ${m.terminal.ruleD}`);
  L2.push(`- every diameter is a full 1..6: ${m.terminal.allDiametersFull}  ·  every region is a full 1..6: ${m.terminal.allRegionsFull}`);
  m.terminal.diameters.forEach((d) => L2.push(`  - D${d.index + 1} [${d.cells.join(' ')}] = ${d.values.join(',')}`));
  m.terminal.regions.forEach((r) => L2.push(`  - R${r.index + 1} [${r.cells.join(' ')}] = ${r.values.join(',')}`));
  L2.push('');
  L2.push('## Sample ladder (seed ' + m.sampleSeed + ')', '');
  L2.push('| rung | clues | unique | D-necessary | logic | layer | steps | D-steps | probes |');
  L2.push('| --- | ---: | --- | --- | --- | --- | ---: | ---: | ---: |');
  for (const s of m.samples) {
    L2.push(`| ${s.difficultyId} | ${s.givenCount} | ${s.unique} | ${s.dNecessary} | ${s.logicSolved} | ${s.layer} | ${s.steps} | ${s.regionSteps} | ${s.probeCount} |`);
  }
  L2.push('');
  L2.push('## Old (shipped V1) geometry for comparison', '');
  L2.push(`- spine slots ${m.oldGeometry.spineSlots.join(',')} · diameters ${m.oldGeometry.diameters.map((d) => d.size).join(' / ')} cells · min separation ${m.oldGeometry.separation.min}`);
  L2.push('');
  return L2.join('\n');
}

main().catch((err) => { console.error(err); cleanup(); process.exit(1); });
