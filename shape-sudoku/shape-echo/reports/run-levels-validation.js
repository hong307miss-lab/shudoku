'use strict';

/**
 * Shape Echo — sub-level (Level 1 / 2 / 3) representative-sample validation.
 *
 * This is the FIRST, gated step of "difficulty subdivision V2": before any full bank is built, it
 * draws ONE representative puzzle per rung for Medium, Hard and Hell and records, for each:
 *
 *   - the given count (the first lever: 1 reveals most, 3 reveals least);
 *   - UNIQUENESS and D-necessity (exact search; Rule D must stay load-bearing);
 *   - the human-style logic solve, with the reasoning vector the ladder is judged by
 *     (stepCount / advancedStepCount / probeCount / rule-D steps / layer);
 *   - that the three rungs of a tier SHARE one answer key (the Daily board's contract);
 *   - the gradient itself: givens 1 > 2 > 3 and recorded work 1 < 2 < 3, with Hard/Hell still
 *     requiring the advanced layer at every rung.
 *
 * It also writes `levels-sample.json` and screenshots every sample board through the REAL renderer
 * (`levels-sample.html`) so the acceptance shows the actual initial board.
 *
 * Usage:  node reports/run-levels-validation.js [--no-shots]
 */

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');

const Gen = require('../solver/generator.js');
const S = require('../solver/solver.js');
const LS = require('../solver/logic-solver.js');
const Diff = require('../solver/difficulty.js');

const REPO = path.resolve(__dirname, '..', '..', '..');
const TIERS = ['medium', 'hard', 'hell'];
const LEVELS = [3, 2, 1];
// Deterministic seeds, one per tier, chosen so all three rungs of the tier fill on the first base.
const SEEDS = { medium: 90210, hard: 73331, hell: 61117 };
const VIEWPORT = { name: 'discord-1226x560', w: 1226, h: 560, mobile: false };
const WITH_SHOTS = !process.argv.includes('--no-shots');

const round = (n, d = 1) => Number(Number(n).toFixed(d));

/* ------------------------------ draw + verify ------------------------------ */

function describe(tier, puzzle) {
  const report = S.puzzleReport(tier, puzzle.givens);
  const advanced = LS.logicSolve(tier, puzzle.givens);
  const basic = LS.logicSolve(tier, puzzle.givens, { advanced: false });
  return {
    difficultyId: puzzle.difficultyId,
    level: puzzle.level,
    label: Diff.difficultyLabel(tier, puzzle.level),
    givenCount: report.givenCount,
    unique: report.unique,
    dNecessary: report.dNecessary,
    solutionsWithD: report.solutionsWithD,
    solutionsWithoutD: report.solutionsWithoutD,
    logicSolvable: advanced.solved,
    layer: advanced.maxLayer,
    stepCount: advanced.stepCount,
    advancedStepCount: advanced.advancedStepCount,
    probeCount: advanced.probeCount,
    ruleDSteps: advanced.regionStepCount,
    basicSolves: basic.solved,
    usedRuleA: advanced.usedRuleA,
    usedRuleB: advanced.usedRuleB,
    usedRuleC: advanced.usedRuleC,
    usedRuleD: advanced.usedRuleD,
  };
}

function verifyTier(tier, drawn) {
  const problems = [];
  const byLevel = {};
  for (const level of LEVELS) byLevel[level] = describe(tier, drawn.difficulties[level]);

  const l3 = byLevel[3];
  const l2 = byLevel[2];
  const l1 = byLevel[1];

  for (const level of LEVELS) {
    const r = byLevel[level];
    if (!r.unique) problems.push(`${tier}-${level}: not unique`);
    if (!r.dNecessary) problems.push(`${tier}-${level}: rule D not necessary`);
    if (!r.logicSolvable) problems.push(`${tier}-${level}: needs guessing`);
    if (!r.usedRuleD) problems.push(`${tier}-${level}: rule D unused in the logic solve`);
    if (r.ruleDSteps <= 0) problems.push(`${tier}-${level}: rule D contributes nothing`);
  }

  // Clue gradient: Level 1 reveals the most, Level 3 the fewest.
  if (!(l1.givenCount > l2.givenCount && l2.givenCount > l3.givenCount)) {
    problems.push(`${tier}: clue gradient is not 1 > 2 > 3 (${l1.givenCount}/${l2.givenCount}/${l3.givenCount})`);
  }
  // Reasoning gradient: the recorded human work must fall from Level 3 to Level 1 (or stay level).
  if (!(l3.stepCount >= l2.stepCount && l2.stepCount >= l1.stepCount)) {
    problems.push(`${tier}: reasoning gradient is not 3 >= 2 >= 1 (${l3.stepCount}/${l2.stepCount}/${l1.stepCount})`);
  }

  // Layer: Hard/Hell must keep stalling the basic layer at every rung; Medium must be basic-solvable.
  const profile = Diff.profileFor(tier);
  for (const level of LEVELS) {
    const r = byLevel[level];
    if (profile.layer === 'advanced' && r.basicSolves) problems.push(`${tier}-${level}: basic layer suffices`);
    if (profile.layer === 'basic' && !r.basicSolves) problems.push(`${tier}-${level}: basic layer cannot finish it`);
  }

  // The three rungs must share one answer key (the Daily board's contract).
  const key = (level) => JSON.stringify(drawn.difficulties[level].solution);
  if (!(key(1) === key(2) && key(2) === key(3))) problems.push(`${tier}: the three rungs do not share one answer key`);

  return { problems, levels: byLevel, baseGivenCount: drawn.baseGivens_count, attempts: drawn.attempts, rejections: drawn.rejections };
}

/* ------------------------------ report ------------------------------ */

function mdTable(report) {
  const lines = [];
  lines.push('# Shape Echo — difficulty sub-level samples (representative)', '');
  lines.push('One representative puzzle per rung, drawn offline from a fixed seed. Level 1 reveals the');
  lines.push('most known cells, Level 3 the fewest; the three rungs of a tier share one answer key.');
  lines.push('');
  for (const tier of TIERS) {
    const t = report.tiers[tier];
    lines.push(`## ${Diff.difficultyLabel(tier, 1).split(' · ')[0]} (base ${t.baseGivenCount} givens, seed ${t.seed}, ${t.attempts} draws)`);
    lines.push('');
    lines.push('| rung | givens | unique | D necessary | layer | recordings | advanced | refutations | rule-D |');
    lines.push('|---|---:|---:|---:|---|---:|---:|---:|---:|');
    for (const level of LEVELS) {
      const r = t.levels[level];
      lines.push(`| ${r.label} | ${r.givenCount} | ${r.unique ? 'yes' : 'NO'} | ${r.dNecessary ? 'yes' : 'NO'} | ${r.layer} | ${r.stepCount} | ${r.advancedStepCount} | ${r.probeCount} | ${r.ruleDSteps} |`);
    }
    lines.push('');
    lines.push(`Gradient: givens ${t.levels[1].givenCount} > ${t.levels[2].givenCount} > ${t.levels[3].givenCount}; `
      + `recorded work ${t.levels[3].stepCount} > ${t.levels[2].stepCount} > ${t.levels[1].stepCount}.`);
    lines.push('');
  }
  const failed = TIERS.flatMap((tier) => report.tiers[tier].problems.map((p) => `${tier}: ${p}`));
  lines.push(failed.length ? `Problems: ${failed.join('; ')}` : 'No problems: every sample passes every check.');
  lines.push('');
  return lines.join('\n');
}

/* ------------------------------ screenshots (CDP) ------------------------------ */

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

function startServer(sampleFile) {
  const api = require(path.join(REPO, 'api', 'shape-echo-daily.js'));
  const sendJson = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://local');
    const p = decodeURIComponent(u.pathname);
    if (p === '/api/shape-echo/meta') return sendJson(res, 200, api.meta());
    if (p === '/levels-sample.json') return sendJson(res, 200, JSON.parse(fs.readFileSync(sampleFile, 'utf8')));
    const file = path.join(REPO, p === '/' ? '/index.html' : p);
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

async function shootSampleBorders(sample, shotsDir) {
  fs.mkdirSync(shotsDir, { recursive: true });
  const server = await startServer(path.join(__dirname, 'levels-sample.json'));
  const BASE = `http://127.0.0.1:${server.address().port}`;
  const chrome = findChrome();
  const userDir = fs.mkdtempSync('/tmp/shape-echo-levels-chrome-');
  const port = 9300 + Math.floor(Math.random() * 400);
  chromeProc = spawn(chrome, ['--headless=new', '--disable-gpu', '--mute-audio', '--no-first-run', '--no-default-browser-check', `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`, 'about:blank'], { stdio: 'ignore' });

  let version = null;
  for (let i = 0; i < 60; i += 1) { try { version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); break; } catch (_) { await sleep(200); } }
  if (!version) throw new Error('Chrome debugging endpoint never came up');

  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent('about:blank')}`, { method: 'PUT' })).json();
  const client = await connect(target.webSocketDebuggerUrl);
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Emulation.setDeviceMetricsOverride', { width: VIEWPORT.w, height: VIEWPORT.h, deviceScaleFactor: 2, mobile: VIEWPORT.mobile });

  const shotFiles = [];
  for (const p of sample) {
    client.events.length = 0;
    await client.send('Page.navigate', { url: `${BASE}/shape-sudoku/shape-echo/reports/levels-sample.html?d=${encodeURIComponent(p.difficultyId)}` });
    await waitForLoad(client);
    await waitFor(client, 'window.__levelsReady === true', 8000);
    await sleep(220);
    const shot = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    const file = `level-${p.difficultyId}-${VIEWPORT.name}.png`;
    fs.writeFileSync(path.join(shotsDir, file), Buffer.from(shot.data, 'base64'));
    shotFiles.push(file);
  }

  client.close();
  cleanup();
  chromeProc = null;
  server.close();
  return shotFiles;
}

/* ------------------------------ main ------------------------------ */

async function main() {
  const report = { generatedAt: new Date().toISOString(), tiers: {}, shots: [] };
  const sample = [];
  let totalProblems = 0;

  for (const tier of TIERS) {
    const t0 = Date.now();
    const drawn = Gen.generateTierLevels(tier, SEEDS[tier]);
    if (!drawn) { report.tiers[tier] = { seed: SEEDS[tier], fatal: 'could not fill all rungs', problems: ['could not fill all rungs'], levels: {} }; totalProblems += 1; continue; }
    const check = verifyTier(tier, drawn);
    report.tiers[tier] = { seed: SEEDS[tier], baseGivenCount: check.baseGivenCount, attempts: check.attempts, rejections: check.rejections, levels: check.levels, problems: check.problems, elapsedMs: Date.now() - t0 };
    totalProblems += check.problems.length;

    for (const level of LEVELS) {
      const puzzle = drawn.difficulties[level];
      sample.push({
        difficultyId: puzzle.difficultyId,
        tier,
        level,
        label: Diff.difficultyLabel(tier, level),
        layer: puzzle.logic.layer,
        givenCount: puzzle.givenCount,
        givens: puzzle.givens,
        solution: puzzle.solution,
      });
    }
    console.log(`${tier}: base=${check.baseGivenCount} givens, ${check.attempts} draws  ->  `
      + LEVELS.map((l) => `L${l} ${check.levels[l].givenCount}g/${check.levels[l].stepCount}steps/${check.levels[l].advancedStepCount}adv`).join('  ')
      + (check.problems.length ? `  PROBLEMS: ${check.problems.join('; ')}` : '  OK'));
  }

  fs.writeFileSync(path.join(__dirname, 'levels-validation.json'), JSON.stringify(report, null, 2));
  fs.writeFileSync(path.join(__dirname, 'levels-sample.json'), JSON.stringify(sample, null, 2));
  fs.writeFileSync(path.join(__dirname, 'levels-validation.md'), mdTable(report));

  if (WITH_SHOTS) {
    try {
      const shots = await shootSampleBorders(sample, path.join(__dirname, 'screenshots'));
      report.shots = shots;
      fs.writeFileSync(path.join(__dirname, 'levels-validation.json'), JSON.stringify(report, null, 2));
      console.log(`screenshots: ${shots.length} -> reports/screenshots/`);
    } catch (err) {
      console.error('screenshots skipped:', err.message);
    }
  }

  console.log(totalProblems ? `\n${totalProblems} problem(s) found` : '\nall samples pass');
  process.exit(totalProblems ? 1 : 0);
}

main().catch((err) => { console.error(err); cleanup(); process.exit(1); });
