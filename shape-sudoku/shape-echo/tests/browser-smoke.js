'use strict';

/**
 * Shape Echo - browser smoke test + layout screenshots.
 *
 * Boots the prototype in a real headless Chrome over the DevTools protocol, asserts the page comes
 * up clean (no console errors), that each tier renders the right number of playable cells, that
 * selection / typing / notes / echo chips all work, and captures the two layouts the round asks for
 * (Discord 1226x560 and mobile 390x844).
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

async function snapshot(client, width, height, file) {
  await client.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: width < 500 });
  await sleep(350);
  const shot = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const target = path.join(OUT, file);
  const tmp = `${target}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, Buffer.from(shot.data, 'base64'));
  fs.rmSync(target, { force: true });
  fs.renameSync(tmp, target);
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
  await client.send('Emulation.setDeviceMetricsOverride', { width: 1226, height: 560, deviceScaleFactor: 2, mobile: false });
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

  // 3. typing + notes + erase
  await evaluate(client, 'document.querySelector(".key").click()'); // key "1"
  await sleep(50);
  const v1 = await evaluate(client, 'window.ShapeEcho.getGame().state.values["P0S1"]');
  check('keypad writes a value', v1 === 1, `got ${v1}`);
  await evaluate(client, 'document.getElementById("btn-notes").click(); document.querySelectorAll(".key")[3].click()');
  await sleep(50);
  const note = await evaluate(client, '[...window.ShapeEcho.getGame().state.notes["P0S1"]].join(",")');
  check('notes mode records candidates', note.includes('4'), `notes=${note}`);
  await evaluate(client, 'document.getElementById("btn-erase").click()');
  await sleep(50);
  check('erase clears the cell', (await evaluate(client, 'window.ShapeEcho.getGame().state.values["P0S1"]')) == null);

  // 4. echo chips exist and focus draws the two branches
  const chipCount = await evaluate(client, 'document.querySelectorAll(".chip").length');
  check('echo chips rendered', chipCount >= 2, `chips=${chipCount}`);
  await evaluate(client, 'document.querySelectorAll(".chip")[1].click()');
  await sleep(80);
  const lines = await evaluate(client, 'document.querySelectorAll(".echo-line").length');
  check('echo chip draws two branches', lines === 2, `lines=${lines}`);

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

  // -------- screenshots --------
  await evaluate(client, 'window.ShapeEcho.selectMode("puzzle"); window.ShapeEcho.selectTier("medium")');
  await sleep(250);
  await snapshot(client, 1226, 560, 'discord-1226x560-medium.png');
  await snapshot(client, 390, 844, 'mobile-390x844-medium.png');

  await evaluate(client, 'window.ShapeEcho.selectTier("hell"); document.querySelectorAll(".chip")[1] && document.querySelectorAll(".chip")[1].click()');
  await sleep(250);
  await snapshot(client, 1226, 560, 'discord-1226x560-hell-echo.png');
  await snapshot(client, 390, 844, 'mobile-390x844-hell-echo.png');

  // the five complete solution flakes, one image per tier
  await evaluate(client, 'window.ShapeEcho.selectMode("solution")');
  for (const t of ['beginner', 'easy', 'medium', 'hard', 'hell']) {
    await evaluate(client, `window.ShapeEcho.selectTier('${t}')`);
    await sleep(200);
    await snapshot(client, 1226, 560, `solution-${t}.png`);
  }

  await evaluate(client, 'window.ShapeEcho.selectTier("beginner")');
  await sleep(200);
  await snapshot(client, 1226, 560, 'discord-1226x560-beginner-solution.png');

  await evaluate(client, 'window.ShapeEcho.selectMode("puzzle")');
  await sleep(150);
  await snapshot(client, 390, 844, 'mobile-390x844-beginner.png');

  const failed = results.filter((r) => !r.pass);
  console.log('Shape Echo browser smoke');
  for (const r of results) console.log(`  ${r.pass ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
  console.log(`  ${results.length - failed.length}/${results.length} passed`);
  console.log(`  screenshots -> ${path.relative(process.cwd(), OUT)}`);
  client.close();
  cleanup();
  return failed.length;
}

main()
  .then((failed) => process.exit(failed ? 1 : 0))
  .catch((err) => { console.error(err); cleanup(); process.exit(1); });
