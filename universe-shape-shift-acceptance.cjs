#!/usr/bin/env node
'use strict';

/**
 * Round 5 : Sudoku Universe -> Shape Sudoku -> Shape Shift -> Easy, in a real engine.
 *
 * The prototype harness (`shape-sudoku/shape-shift-easy/ui/browser-acceptance.cjs`) proves the
 * butterfly itself. This one proves the *integration*: that the game is reachable from the Universe
 * lobby, that only the shipped Easy level is enterable, that entering and leaving is an in-page
 * layer swap rather than a page load, that the production entry reveals no answer, and that the
 * butterfly's state, style and events never bleed into Classic. Round 5.3 adds the in-page
 * difficulty switch and the two step-out controls (Back to Shape, Back to Universe).
 *
 * It serves the whole repository root so the real `index.html`, `app.js`, `variant-registry.js` and
 * `styles.css` load exactly as they do in production, and it stubs two server endpoints over
 * Playwright routing: `/api/daily-date` (the read-only day the butterfly pins to) and the vendored
 * Discord SDK module (so the Activity path can be exercised without the real Discord host).
 *
 * Playwright is not a dependency of this repository, so point NODE_PATH at an install:
 *   NODE_PATH="$(npm root -g)" node universe-shape-shift-acceptance.cjs
 * (Chromium is unavailable in this sandbox, so the run uses webkit.)
 *
 * Writes screenshots and a report to screenshots/shape-shift-integration/.
 */

const assert = require('node:assert');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const ROOT = __dirname;
// The default keeps the historical in-repo location; the env override lets a sandboxed run
// redirect the artefacts to a writable directory without touching the repo layout.
const SHOT_DIR = path.resolve(process.env.SHAPE_SHIFT_INTEGRATION_SHOT_DIR || path.join(ROOT, 'screenshots', 'shape-shift-integration'));
const REPORT_JSON = path.join(SHOT_DIR, 'acceptance-report.json');
const REPORT_MD = path.join(SHOT_DIR, 'acceptance-report.md');

// A fixed, in-manifest Asia/Tokyo day. The butterfly must pin to the day the server confirms, so
// the run proves the server date wins over the (different) device day rather than merely matching it.
const DAILY_DATE = '2026-12-20';
const DAILY_STUB = { ok: true, timeZone: 'Asia/Tokyo', dateKey: DAILY_DATE };

// Storage owned by each game. Navigating to Shape must never write a Classic key, and Classic
// storage must come out byte-for-byte identical.
const CLASSIC_KEYS = [
  'discord-sudoku-prototype-v4',
  'discord-sudoku-solo-v1',
  'discord-sudoku-ranked-solo-v1',
  'discord-sudoku-game-mode-v1',
];

// The vendored SDK is imported from the same origin; this module answers in its place so the
// Activity branch runs without the real Discord host. `authorize`/`authenticate` record how often
// they were asked for, which is how the run proves the OAuth round-trip is never entered.
const FAKE_SDK_MODULE = `
const calls = (window.__fakeSdkCalls = window.__fakeSdkCalls || { authorize: 0, authenticate: 0, subscribe: 0, close: 0 });
export class DiscordSDK {
  constructor(clientId) {
    this.clientId = clientId;
    this.instanceId = 'fake-instance-1';
    this.guildId = 'fake-guild-1';
    this.channelId = 'fake-channel-1';
    this.commands = {
      getChannel: async () => ({ id: 'fake-channel-1', name: 'kali-test', type: 2 }),
      authorize: async () => { calls.authorize += 1; throw new Error('authorize must not be called'); },
      authenticate: async () => { calls.authenticate += 1; throw new Error('authenticate must not be called'); },
    };
  }
  async ready() { return { v: 1 }; }
  subscribe() { calls.subscribe += 1; return () => {}; }
  async close() { calls.close += 1; }
}
export default { DiscordSDK };
`;

function loadPlaywright() {
  for (const name of ['playwright', 'playwright-core']) {
    try { return require(name); } catch (err) { /* keep looking */ }
  }
  throw new Error('playwright not found. Run with NODE_PATH pointing at a playwright install.');
}
const { webkit } = loadPlaywright();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
};

const VIEWPORTS = [
  { name: 'desktop-1440x900', width: 1440, height: 900 },
  { name: 'laptop-1280x720', width: 1280, height: 720 },
  { name: 'discord-1226x560', width: 1226, height: 560 },
  { name: 'mini-1000x520', width: 1000, height: 520 },
  { name: 'phone-390x844', width: 390, height: 844 },
  { name: 'phone-360x800', width: 360, height: 800 },
];

const results = [];
function check(area, name, ok, detail) {
  results.push({ area, name, ok: Boolean(ok), detail: detail === undefined ? '' : String(detail) });
  return ok;
}
async function guarded(area, name, fn) {
  try {
    const detail = await fn();
    return check(area, name, true, detail);
  } catch (err) {
    return check(area, name, false, err.message);
  }
}
async function suite(area, fn) {
  try {
    await fn();
  } catch (err) {
    check(area, 'suite completed', false, err.message);
  }
}

/* ------------------------------ static server ------------------------------ */

function serve() {
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url, 'http://local').pathname);
    const rel = urlPath === '/' ? '/index.html' : urlPath;
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT)) { res.writeHead(403); res.end('forbidden'); return; }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
      res.end(data);
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/* ------------------------------ page helpers ------------------------------ */

// Automation must never play the game's cues through the machine's speakers. WebKit has no
// `--mute-audio`, so instead of disabling audio we keep Web Audio fully functional — the context is
// still constructed, so `sound.available()` stays true and the Sound toggle and its persistence
// behave exactly as in production — and only route the graph through a zero-gain sink. Applies to
// every page of every context the harness opens.
const MUTE_AUDIO = () => {
  const Orig = window.AudioContext || window.webkitAudioContext;
  if (!Orig) return;
  const SilentAudioContext = function (...args) {
    const ctx = new Orig(...args);
    try {
      const sink = ctx.createGain();
      sink.gain.value = 0;
      sink.connect(ctx.destination);
      Object.defineProperty(ctx, 'destination', { get: () => sink, configurable: true });
    } catch (err) { /* keep the real destination if the shadow ever fails */ }
    return ctx;
  };
  SilentAudioContext.prototype = Orig.prototype;
  window.AudioContext = SilentAudioContext;
  if (window.webkitAudioContext) window.webkitAudioContext = SilentAudioContext;
};

async function openUniverse(browser, base, viewport, opts = {}) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: 1,
  });
  await context.addInitScript(MUTE_AUDIO);
  const page = await context.newPage();
  const pageErrors = [];
  const roomRequests = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('request', (request) => {
    // Only a real room endpoint counts. The static `socket.io.min.js?v=...-remote-room-server`
    // vendor URL merely has "room" in its cache-busting query, so assets are filtered out.
    let pathname = request.url();
    try { pathname = new URL(request.url()).pathname; } catch (err) { /* keep the raw url */ }
    if (/room/i.test(pathname) && !/\.(js|css|mjs|cjs|png|webp|jpg|svg|json|woff2?)$/i.test(pathname)) {
      roomRequests.push(`${request.method()} ${request.url()}`);
    }
  });

  // The one server endpoint the butterfly reads: a read-only Asia/Tokyo day. The App's room server
  // URL is on another port in this sandbox, so the route is matched by path rather than host.
  await page.route('**/api/daily-date', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify(DAILY_STUB),
  }));

  if (opts.fakeDiscord) {
    await page.route('**/vendor/discord-embedded-app-sdk.mjs', (route) => route.fulfill({
      status: 200,
      contentType: 'text/javascript; charset=utf-8',
      body: FAKE_SDK_MODULE,
    }));
  }

  // A random token per document load. It is a second, engine-independent proof that the whole
  // navigation stayed inside one document: any real page load re-runs this and changes the token.
  await context.addInitScript(() => { window.__pageToken = `${Date.now()}-${Math.random()}`; });

  const query = opts.query || '';
  await page.goto(`${base}${query}`, { waitUntil: 'load', timeout: 30000 });
  await page.waitForSelector('#universe-home:not(.hidden)', { timeout: 20000 });
  // The Discord startup mask (`body.discord-pending #universe-home { visibility: hidden }`) must be
  // gone before anything is clicked: until it is, the lobby's own controls are still invisible.
  await page.waitForSelector('body:not(.discord-pending)', { timeout: 20000 });
  return { context, page, pageErrors, roomRequests };
}

const isVisible = (page, selector) => page.evaluate((sel) => {
  const el = document.querySelector(sel);
  if (!el) return false;
  const rect = el.getBoundingClientRect();
  const style = getComputedStyle(el);
  return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
}, selector);

async function clickCard(page, selector) {
  await page.waitForSelector(selector, { timeout: 10000 });
  await page.click(selector);
}

/**
 * Walk the lobby back to the series root, the way a player uses Back. The lobby remembers where it
 * is, so a suite that starts from the catalogue (or a variant) must not click a series card that is
 * not on screen — it steps back first.
 */
async function goToSeriesRoot(page) {
  for (let i = 0; i < 5; i += 1) {
    if (await isVisible(page, '#universe-series-pane')) return;
    if (!(await isVisible(page, '#universe-home-back-button'))) break;
    await page.click('#universe-home-back-button');
    await page.waitForTimeout(120);
  }
}

async function openShapeCatalog(page) {
  await goToSeriesRoot(page);
  await clickCard(page, '[data-universe-action="open-series"][data-series-id="shape"]');
  await page.waitForSelector('#universe-catalog-pane:not(.hidden)', { timeout: 10000 });
}

async function openShapeShiftDetail(page) {
  // Idempotent: from the catalogue it opens Shape Shift, from anywhere shallower it walks down first.
  if (!(await isVisible(page, '#universe-catalog-pane'))) {
    await openShapeCatalog(page);
  }
  await clickCard(page, '[data-universe-action="open-variant"][data-variant-id="butterfly"]');
  await page.waitForSelector('#universe-variant-pane:not(.hidden)', { timeout: 10000 });
}

async function enterDifficulty(page, difficulty) {
  await openShapeShiftDetail(page);
  await clickCard(page, `[data-universe-difficulty="${difficulty}"]`);
  await page.waitForSelector('#shape-shift-view:not(.hidden)', { timeout: 10000 });
  await page.waitForFunction(() => window.__shapeShift && window.__shapeShift.game(), null, { timeout: 20000 });
}

async function enterEasy(page) {
  await enterDifficulty(page, 'easy');
}

const classicStorage = (page) => page.evaluate((keys) => {
  const out = {};
  for (const key of keys) out[key] = window.localStorage.getItem(key);
  return out;
}, CLASSIC_KEYS);

/* ------------------------------ suites ------------------------------ */

async function runFirstPaintSuite(page, shotPrefix) {
  const area = 'first-paint';
  const state = await page.evaluate(() => ({
    homeVisible: !document.querySelector('#universe-home').classList.contains('hidden'),
    seriesVisible: !document.querySelector('#universe-series-pane').classList.contains('hidden'),
    shapeViewCount: document.querySelectorAll('#shape-shift-view').length,
    shapeAppCount: document.querySelectorAll('.shiftshift-app').length,
    bodyClasses: document.body.className,
  }));

  check(area, 'a cold launch opens on the Universe, not a board', state.homeVisible && state.seriesVisible);
  check(area, 'no butterfly layer is built before it is asked for', state.shapeViewCount === 0 && state.shapeAppCount === 0, `views=${state.shapeViewCount} apps=${state.shapeAppCount}`);
  check(area, 'the launch body state is the lobby, not a game', /universe-home-open/.test(state.bodyClasses) && !/shape-shift-open/.test(state.bodyClasses), state.bodyClasses);

  // The Classic board is behind the lobby layer, but the lobby must be the thing on top: a player
  // must never see the 9x9 grid flash before the lobby paints.
  const topOverlay = await page.evaluate(() => {
    const home = document.querySelector('#universe-home');
    const centre = document.elementFromPoint(window.innerWidth / 2, 60);
    return { contains: Boolean(centre) && (home === centre || home.contains(centre)) };
  });
  check(area, 'the lobby owns the top of the first paint', topOverlay.contains);

  await page.screenshot({ path: path.join(SHOT_DIR, `${shotPrefix}-01-universe.png`) });
}

async function runNavigationSuite(page, shotPrefix) {
  const area = 'universe-nav';

  await guarded(area, 'Universe -> Shape Sudoku opens the Shape catalogue', async () => {
    await openShapeCatalog(page);
    const title = await page.textContent('#universe-catalog-title');
    check(area, 'the catalogue names the Shape series', title.trim() === 'Shape Sudoku', title);
  });

  await page.screenshot({ path: path.join(SHOT_DIR, `${shotPrefix}-02-shape-catalog.png`) });

  await guarded(area, 'the alphabet is a catalogue: Shape Shift is playable, the rest are not', async () => {
    const cards = await page.evaluate(() => [...document.querySelectorAll('#universe-variant-grid .universe-variant-card')].map((card) => ({
      variantId: card.dataset.variantId,
      tone: card.dataset.tone,
      action: card.querySelector('.universe-card-action')?.textContent || null,
      status: card.querySelector('.universe-card-status')?.textContent || null,
    })));
    const butterfly = cards.find((card) => card.variantId === 'butterfly');
    check(area, 'Shape Shift reads as available with a PLAY action', Boolean(butterfly) && butterfly.tone === 'available' && butterfly.action === 'PLAY', JSON.stringify(butterfly));
    const locked = cards.filter((card) => card.variantId !== 'butterfly');
    check(area, 'the other Shape entries stay Coming Soon', locked.length > 0 && locked.every((card) => card.tone === 'locked' && card.status === 'Coming Soon'), JSON.stringify(locked));
  });

  await guarded(area, 'Shape Sudoku -> Shape Shift opens its detail pane', async () => {
    await clickCard(page, '[data-universe-action="open-variant"][data-variant-id="butterfly"]');
    await page.waitForSelector('#universe-variant-pane:not(.hidden)', { timeout: 10000 });
    const title = await page.textContent('#universe-variant-title');
    check(area, 'the detail pane names Shape Shift', title.trim() === 'Shape Shift', title);
  });

  await page.screenshot({ path: path.join(SHOT_DIR, `${shotPrefix}-03-shape-shift-difficulties.png`) });
}

async function runDifficultyGatingSuite(page) {
  const area = 'difficulty-gating';

  const levels = await page.evaluate(() => [...document.querySelectorAll('#universe-variant-difficulties .universe-difficulty-card')].map((card) => ({
    difficultyId: card.dataset.universeDifficulty,
    action: card.dataset.universeAction,
    tone: card.dataset.tone,
    disabled: card.disabled,
    status: card.querySelector('.universe-card-status')?.textContent || null,
  })));

  check(area, 'all four levels are listed', levels.length === 4, JSON.stringify(levels.map((l) => l.difficultyId)));

  check(area, 'all four levels are shipped and playable', levels.length === 4
    && levels.every((l) => l.action === 'play-shape-shift' && l.tone === 'available' && l.disabled === false && l.status === null),
    JSON.stringify(levels));

  // Each shipped leaf opens its own board: Hard and Hell are no longer interface-only.
  await guarded(area, 'a click on Hard opens the butterfly on Hard', async () => {
    await enterDifficulty(page, 'hard');
    const state = await page.evaluate(() => ({ difficulty: window.__shapeShift.difficulty(), id: window.__shapeShift.puzzle.id }));
    check(area, 'Hard opens its own twenty-cell daily', state.difficulty === 'hard' && /-hard-/.test(state.id), JSON.stringify(state));
    await page.click('#shape-shift-view .shift-back-button');
    await page.waitForSelector('#universe-catalog-pane:not(.hidden)', { timeout: 10000 });
  });

  await guarded(area, 'a click on Hell opens the twenty-four-cell butterfly on Hell', async () => {
    await enterDifficulty(page, 'hell');
    const state = await page.evaluate(() => {
      const SH = window.__shapeShift.engine.Model.modelFor('hell');
      return {
        difficulty: window.__shapeShift.difficulty(),
        id: window.__shapeShift.puzzle.id,
        cells: SH.CELL_IDS.length,
        values: SH.WING_VALUES.length,
        ruleVersion: window.__shapeShift.game().ruleVersion,
      };
    });
    check(area, 'Hell opens its own daily', state.difficulty === 'hell' && /-hell-/.test(state.id), JSON.stringify(state));
    check(area, 'the Hell board is the 24-cell, 1..12 model', state.cells === 24 && state.values === 12, JSON.stringify(state));
    check(area, 'Hell carries its own rule version', state.ruleVersion === 'shape-shift-hell-rules-v1', state.ruleVersion);
    await page.click('#shape-shift-view .shift-back-button');
    await page.waitForSelector('#universe-catalog-pane:not(.hidden)', { timeout: 10000 });
  });
}

async function runEntrySuite(page, shotPrefix) {
  const area = 'shape-shift-entry';

  await clickCard(page, '[data-universe-difficulty="easy"]');
  await page.waitForSelector('#shape-shift-view:not(.hidden)', { timeout: 10000 });
  await page.waitForFunction(() => window.__shapeShift && window.__shapeShift.game(), null, { timeout: 20000 });

  const info = await page.evaluate(() => {
    const game = window.__shapeShift.game();
    return {
      viewVisible: !document.querySelector('#shape-shift-view').classList.contains('hidden'),
      appCount: document.querySelectorAll('#shape-shift-view .shiftshift-app').length,
      views: document.querySelectorAll('#shape-shift-view').length,
      dateKey: game.dateKey,
      id: game.id,
      givenCount: Object.keys(game.givens).length,
      lobbyVisible: !document.querySelector('#universe-home').classList.contains('hidden'),
      bodyClass: document.body.classList.contains('shape-shift-open'),
    };
  });

  check(area, 'Easy opens the butterfly layer', info.viewVisible && info.appCount === 1, JSON.stringify(info));
  check(area, 'the layer is a single mount, not a duplicate', info.views === 1 && info.appCount === 1, `views=${info.views} apps=${info.appCount}`);
  check(area, 'the day is the one the server confirmed, not the device day', info.dateKey === DAILY_DATE, info.dateKey);
  check(area, 'the daily puzzle carries givens', info.givenCount > 0, String(info.givenCount));
  check(area, 'the lobby has stepped aside for the butterfly', !info.lobbyVisible && info.bodyClass, JSON.stringify(info));

  // The board is playable: a real cell click plus a keypad click must write a digit.
  await guarded(area, 'a digit can be entered on the real board', async () => {
    const result = await page.evaluate(() => {
      const game = window.__shapeShift.game();
      const editable = window.__shapeShift.engine.ShapeShift.CELL_IDS.find((id) => game.givens[id] == null);
      window.__shapeShift.actions.select(editable);
      return editable;
    });
    await page.click('#shape-shift-view #numpad button[data-digit="1"]');
    const value = await page.evaluate((cell) => window.__shapeShift.game().values[cell], result);
    check(area, 'the entered digit lands on the selected cell', value === 1, `cell=${result} value=${value}`);
  });

  await page.screenshot({ path: path.join(SHOT_DIR, `${shotPrefix}-04-shape-shift-easy.png`) });
}

/**
 * Round 5.2 : the butterfly's own difficulty switch, its two step-out controls, and the Medium
 * level it now ships.
 *
 * The level bar lives inside the game page, so a player can switch level, read the roadmap and step
 * back to Shape or straight to the Universe without walking the catalogue again. All four levels are
 * wired to real boards. This suite proves the bar's structure, an in-place switch to Medium and
 * back, the two exits, and that a level switch never carries an entry across boards.
 */
async function runInGameDifficultySuite(page, shotPrefix) {
  const area = 'in-game-difficulty';

  await enterEasy(page);

  const bar = await page.evaluate(() => {
    const options = Array.from(document.querySelectorAll('#shape-shift-view .difficulty-switch .difficulty-option'));
    return {
      ids: options.map((b) => b.dataset.difficulty),
      labels: options.map((b) => b.textContent.replace(/\s+/g, ' ').trim()),
      disabled: options.map((b) => b.disabled),
      active: options.map((b) => b.classList.contains('active')),
      difficulty: window.__shapeShift.difficulty(),
    };
  });
  check(area, 'the game page carries the four-level switch',
    JSON.stringify(bar.ids) === JSON.stringify(['easy', 'medium', 'hard', 'hell']), JSON.stringify(bar.ids));
  check(area, 'Easy is active and every level is switchable',
    bar.difficulty === 'easy' && bar.active[0] === true
      && bar.disabled.every((d) => d === false), JSON.stringify(bar));
  check(area, 'all four levels read as their playable names',
    JSON.stringify(bar.labels) === JSON.stringify(['Easy', 'Medium', 'Hard', 'Hell']),
    JSON.stringify(bar.labels));

  // Switching level is an in-place move to that level's own board: no navigation, no reload, and
  // each level keeps its own puzzle id.
  const switched = await page.evaluate(() => {
    const easyId = window.__shapeShift.puzzle.id;
    window.__shapeShift.actions.setDifficulty('medium');
    const mediumId = window.__shapeShift.puzzle.id;
    const activeMedium = document.querySelector('#shape-shift-view .difficulty-option[data-difficulty="medium"]');
    return {
      easyId,
      mediumId,
      difficulty: window.__shapeShift.difficulty(),
      active: activeMedium ? activeMedium.classList.contains('active') : false,
    };
  });
  check(area, 'switching to Medium shows Medium\'s own daily in place',
    switched.difficulty === 'medium' && switched.active === true
      && switched.mediumId !== switched.easyId && /-medium-/.test(switched.mediumId),
    JSON.stringify(switched));

  await page.screenshot({ path: path.join(SHOT_DIR, `${shotPrefix}-09-difficulty-switch.png`) });

  // Each level keeps its own board: a digit entered on Medium must never appear on Easy.
  const isolation = await page.evaluate(() => {
    const S = window.__shapeShift.engine.ShapeShift;
    window.__shapeShift.actions.setDifficulty('medium');
    const cell = S.CELL_IDS.find((id) => window.__shapeShift.game().givens[id] == null);
    window.__shapeShift.actions.select(cell);
    window.__shapeShift.actions.input(5);
    const mediumValue = window.__shapeShift.game().values[cell];
    window.__shapeShift.actions.setDifficulty('easy');
    const easyGame = window.__shapeShift.game();
    return {
      cell,
      mediumValue,
      easyValue: easyGame.values[cell] == null ? null : easyGame.values[cell],
      easyGiven: easyGame.givens[cell] == null ? null : easyGame.givens[cell],
      difficulty: window.__shapeShift.difficulty(),
    };
  });
  check(area, 'switching level never carries an entry across boards',
    isolation.mediumValue === 5 && isolation.easyValue === isolation.easyGiven && isolation.difficulty === 'easy',
    JSON.stringify(isolation));

  // The two step-out controls exist exactly when their callbacks were wired.
  const nav = await page.evaluate(() => ({
    back: Boolean(document.querySelector('#shape-shift-view .shift-back-button')),
    universe: Boolean(document.querySelector('#shape-shift-view .shift-universe-button')),
  }));
  check(area, 'the game page offers Back to Shape and Back to Universe', nav.back && nav.universe, JSON.stringify(nav));

  // Back to Universe steps straight to the three-series root, not back through the Shape catalogue.
  await page.click('#shape-shift-view .shift-universe-button');
  await page.waitForSelector('#universe-series-pane:not(.hidden)', { timeout: 10000 });
  const landed = await page.evaluate(() => ({
    seriesVisible: !document.querySelector('#universe-series-pane').classList.contains('hidden'),
    catalogVisible: !document.querySelector('#universe-catalog-pane').classList.contains('hidden'),
    shapeHidden: document.querySelector('#shape-shift-view').classList.contains('hidden'),
    handle: Boolean(window.__shapeShift),
  }));
  check(area, 'Back to Universe lands on the three-series root, skipping the catalogue',
    landed.seriesVisible && !landed.catalogVisible, JSON.stringify(landed));
  check(area, 'Back to Universe tears the butterfly down', landed.shapeHidden && !landed.handle, JSON.stringify(landed));
}

/**
 * Round 5.2 : Medium is a real, generated, gate-passing daily — reachable from its own catalogue
 * card and carrying the difficulty floor the release documents.
 */
async function runMediumSuite(page, shotPrefix) {
  const area = 'shape-shift-medium';

  await enterDifficulty(page, 'medium');

  const info = await page.evaluate(() => {
    const E = window.__shapeShift.engine;
    const game = window.__shapeShift.game();
    const active = document.querySelector('#shape-shift-view .difficulty-option[data-difficulty="medium"]');
    // Medium is its own sixteen-cell model, so the gate and the logic solver have to be asked for the
    // model the board is actually on — the Easy model reports a Medium grid as non-unique.
    const model = E.Model.modelFor(window.__shapeShift.difficulty());
    const gate = model.dualNecessity(game.givens);
    const logic = E.LogicSolver.logicSolve(game.givens, model);
    return {
      difficulty: window.__shapeShift.difficulty(),
      id: game.id,
      dateKey: game.dateKey,
      givenCount: Object.keys(game.givens).length,
      active: active ? active.classList.contains('active') && !active.disabled : false,
      unique: gate.unique,
      foldsNecessary: gate.foldsNecessary,
      veinsNecessary: gate.veinsNecessary,
      solved: logic.solved,
      stepCount: logic.stepCount,
    };
  });

  check(area, 'the Medium card opens the butterfly on Medium',
    info.difficulty === 'medium' && info.active === true && /-medium-/.test(info.id), JSON.stringify(info));
  check(area, 'the Medium board pins to the confirmed day', info.dateKey === DAILY_DATE, info.dateKey);
  check(area, 'the Medium daily is a real board with clues', info.givenCount >= 3, String(info.givenCount));
  check(area, 'the Medium puzzle stays unique under the full rule set', info.unique === true, JSON.stringify(info));
  check(area, 'the Medium puzzle keeps both rules necessary', info.foldsNecessary === true && info.veinsNecessary === true, JSON.stringify(info));
  check(area, 'the Medium puzzle is solvable by pure logic and meets the difficulty floor',
    info.solved === true && info.stepCount >= 30, JSON.stringify({ solved: info.solved, stepCount: info.stepCount }));

  await page.screenshot({ path: path.join(SHOT_DIR, `${shotPrefix}-10-shape-shift-medium.png`) });

  // The only way out is the same layer teardown every other exit uses.
  await page.click('#shape-shift-view .shift-back-button');
  await page.waitForSelector('#universe-catalog-pane:not(.hidden)', { timeout: 10000 });
}

async function runExitSuite(page, shotPrefix) {
  const area = 'shape-shift-exit';

  await page.click('#shape-shift-view .shift-back-button');
  await page.waitForSelector('#universe-home:not(.hidden)', { timeout: 10000 });

  const after = await page.evaluate(() => ({
    shapeViewHidden: document.querySelector('#shape-shift-view').classList.contains('hidden'),
    apps: document.querySelectorAll('#shape-shift-view .shiftshift-app').length,
    handle: Boolean(window.__shapeShift),
    catalogVisible: !document.querySelector('#universe-catalog-pane').classList.contains('hidden'),
    seriesVisible: !document.querySelector('#universe-series-pane').classList.contains('hidden'),
    bodyClass: document.body.classList.contains('shape-shift-open'),
  }));

  check(area, 'Back tears the game down', !after.handle && after.apps === 0, JSON.stringify(after));
  check(area, 'Back lands on the Shape catalogue it was entered from', after.shapeViewHidden && after.catalogVisible, JSON.stringify(after));
  check(area, 'the body no longer owns the butterfly', !after.bodyClass);

  await page.screenshot({ path: path.join(SHOT_DIR, `${shotPrefix}-05-back-to-catalog.png`) });

  // One more step up: the Shape catalogue's Back returns to the series root.
  await page.click('#universe-home-back-button');
  await page.waitForSelector('#universe-series-pane:not(.hidden)', { timeout: 10000 });
  const root = await isVisible(page, '#universe-series-pane');
  check(area, 'Shape -> Back returns to the Universe series root', root);

  await page.screenshot({ path: path.join(SHOT_DIR, `${shotPrefix}-06-back-to-series.png`) });
}

async function runNoReloadSuite(page) {
  const area = 'no-reload-nav';

  await page.evaluate(() => { window.__tokenBeforeShape = window.__pageToken; });
  await openShapeCatalog(page);
  await openShapeShiftDetail(page);
  await enterEasy(page);
  await page.click('#shape-shift-view .shift-back-button');
  await page.waitForSelector('#universe-catalog-pane:not(.hidden)', { timeout: 10000 });

  const token = await page.evaluate(() => ({
    before: window.__tokenBeforeShape,
    after: window.__pageToken,
  }));
  check(area, 'the whole round trip stays inside one document', token.before === token.after, JSON.stringify(token));
}

async function runInventorySuite(page) {
  const area = 'inventory';

  const before = await page.evaluate(() => {
    const board = document.querySelector('#sudoku-board');
    return { cells: board ? board.children.length : -1, body: document.body.className };
  });

  await enterEasy(page);
  const during = await page.evaluate(() => {
    const board = document.querySelector('#sudoku-board');
    return {
      cells: board ? board.children.length : -1,
      body: document.body.className,
      inShape: Boolean(document.querySelector('#shape-shift-view .shiftshift-app')),
    };
  });
  await page.click('#shape-shift-view .shift-back-button');
  await page.waitForSelector('#universe-catalog-pane:not(.hidden)', { timeout: 10000 });
  const after = await page.evaluate(() => {
    const board = document.querySelector('#sudoku-board');
    return { cells: board ? board.children.length : -1, body: document.body.className };
  });

  check(area, 'the Classic board is untouched by the butterfly', before.cells === during.cells && before.cells === after.cells, `${before.cells}/${during.cells}/${after.cells}`);
  check(area, 'the butterfly owns its own layer, not the document body', during.inShape && !/\bshiftshift-app\b/.test(during.body), during.body);
  check(area, 'Classic styling is not left on the body after leaving', after.body === before.body, `${before.body} -> ${after.body}`);
}

async function runStateIsolationSuite(page) {
  const area = 'state-isolation';

  const before = await classicStorage(page);

  for (let round = 0; round < 3; round += 1) {
    // eslint-disable-next-line no-await-in-loop
    await enterEasy(page);
    // eslint-disable-next-line no-await-in-loop
    const mounted = await page.evaluate(() => ({
      apps: document.querySelectorAll('#shape-shift-view .shiftshift-app').length,
      views: document.querySelectorAll('#shape-shift-view').length,
    }));
    check(area, `entry ${round + 1} mounts exactly one butterfly`, mounted.apps === 1 && mounted.views === 1, JSON.stringify(mounted));
    // eslint-disable-next-line no-await-in-loop
    await page.click('#shape-shift-view .shift-back-button');
    // eslint-disable-next-line no-await-in-loop
    await page.waitForSelector('#universe-catalog-pane:not(.hidden)', { timeout: 10000 });
    // eslint-disable-next-line no-await-in-loop
    const torn = await page.evaluate(() => ({
      apps: document.querySelectorAll('#shape-shift-view .shiftshift-app').length,
      handle: Boolean(window.__shapeShift),
    }));
    check(area, `exit ${round + 1} leaves nothing behind`, torn.apps === 0 && !torn.handle, JSON.stringify(torn));
  }

  const after = await classicStorage(page);
  check(area, 'Classic storage is byte-for-byte unchanged', JSON.stringify(before) === JSON.stringify(after), `${JSON.stringify(before)} -> ${JSON.stringify(after)}`);

  const mode = await page.evaluate(() => window.localStorage.getItem('discord-sudoku-game-mode-v1'));
  check(area, 'no Classic mode was chosen by browsing Shape', mode === null, String(mode));

  // `#universe-home-board-button` is shown exactly when `state.gameMode` is set, so it staying
  // hidden proves the Shape round trip left the authoritative mode at null.
  const boardButtonHidden = await page.evaluate(() => document.querySelector('#universe-home-board-button').hidden);
  check(area, 'the authoritative game mode is still unset', boardButtonHidden);
}

async function runProductionIsolationSuite(page, shotPrefix) {
  const area = 'production-isolation';

  await enterEasy(page);

  const leak = await page.evaluate(() => {
    const app = document.querySelector('#shape-shift-view .shiftshift-app');
    const text = app ? app.innerText : '';
    const forbidden = ['Reveal solution', 'Test date', 'Cell ids', 'Series', 'Variant'];
    return {
      debugBarHidden: document.querySelector('#shape-shift-view .shift-debug-bar').hidden,
      testBadgeHidden: document.querySelector('#shape-shift-view .shift-test-badge').hidden,
      reveals: forbidden.filter((needle) => text.includes(needle)),
      dateKey: window.__shapeShift.game().dateKey,
    };
  });

  check(area, 'no debug bar is present in the production mount', leak.debugBarHidden);
  check(area, 'no test-day badge is present in the production mount', leak.testBadgeHidden);
  check(area, 'no internal identifier leaks into the playable text', leak.reveals.length === 0, JSON.stringify(leak.reveals));

  await page.screenshot({ path: path.join(SHOT_DIR, `${shotPrefix}-07-production-no-leak.png`) });
}

async function runUrlTrickSuite(browser, base) {
  const area = 'url-trick';

  // A production entry must ignore the developer query strings entirely: `?debug=1` may not switch
  // on answer tooling and `?date=` may not rewrite the day or the puzzle.
  const { context, page } = await openUniverse(browser, base, { width: 1440, height: 900 }, { query: '?debug=1&date=2020-01-01' });
  try {
    await enterEasy(page);
    const state = await page.evaluate(() => ({
      dateKey: window.__shapeShift.game().dateKey,
      id: window.__shapeShift.puzzle.id,
      debugBarHidden: document.querySelector('#shape-shift-view .shift-debug-bar').hidden,
      testBadgeHidden: document.querySelector('#shape-shift-view .shift-test-badge').hidden,
    }));
    check(area, '?debug=1 does not switch on the answer tooling', state.debugBarHidden && state.testBadgeHidden, JSON.stringify(state));
    check(area, '?date= does not rewrite the official daily', state.dateKey === DAILY_DATE, state.dateKey);
  } finally {
    await context.close().catch(() => {});
  }

  // The same puzzle id must come back on a second, independent launch of the same day: refreshing
  // may never hand the player a different daily.
  const a = await openUniverse(browser, base, { width: 1440, height: 900 });
  let firstId;
  try {
    await enterEasy(a.page);
    firstId = await a.page.evaluate(() => window.__shapeShift.puzzle.id);
  } finally {
    await a.context.close().catch(() => {});
  }
  const b = await openUniverse(browser, base, { width: 1440, height: 900 });
  try {
    await enterEasy(b.page);
    const secondId = await b.page.evaluate(() => window.__shapeShift.puzzle.id);
    check(area, 'the same day yields the same puzzle after a refresh', firstId === secondId && Boolean(firstId), `${firstId} vs ${secondId}`);
  } finally {
    await b.context.close().catch(() => {});
  }
}

async function runReloadSafetySuite(page) {
  const area = 'reload-safety';

  await enterEasy(page);
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#universe-home:not(.hidden)', { timeout: 20000 });

  const state = await page.evaluate(() => ({
    seriesVisible: !document.querySelector('#universe-series-pane').classList.contains('hidden'),
    shapeVisible: document.querySelector('#shape-shift-view') ? !document.querySelector('#shape-shift-view').classList.contains('hidden') : false,
    handle: Boolean(window.__shapeShift),
  }));

  check(area, 'a refresh returns to the Universe, never into the butterfly', state.seriesVisible && !state.shapeVisible && !state.handle, JSON.stringify(state));
}

async function runDiscordSuite(browser, base) {
  const area = 'discord-sim';

  const { context, page, roomRequests } = await openUniverse(
    browser, base, { width: 1226, height: 560 },
    { fakeDiscord: true, query: '?frame_id=fake-frame&instance_id=fake-instance-1' },
  );

  try {
    const runtime = await page.evaluate(() => ({
      kind: document.body.dataset.runtimeKind || '',
      homeVisible: !document.querySelector('#universe-home').classList.contains('hidden'),
      seriesVisible: !document.querySelector('#universe-series-pane').classList.contains('hidden'),
    }));
    check(area, 'a fresh Activity resolves to the Discord runtime', runtime.kind === 'discord', JSON.stringify(runtime));
    check(area, 'a fresh Activity opens on the Universe', runtime.homeVisible && runtime.seriesVisible, JSON.stringify(runtime));

    await page.screenshot({ path: path.join(SHOT_DIR, 'discord-activity-01-universe.png') });

    await page.evaluate(() => { window.__tokenBeforeShape = window.__pageToken; });
    await enterEasy(page);
    await page.screenshot({ path: path.join(SHOT_DIR, 'discord-activity-02-shape-shift-easy.png') });
    await page.click('#shape-shift-view .shift-back-button');
    await page.waitForSelector('#universe-catalog-pane:not(.hidden)', { timeout: 10000 });
    await page.screenshot({ path: path.join(SHOT_DIR, 'discord-activity-03-back-to-catalog.png') });

    const after = await page.evaluate(() => ({
      sameDocument: window.__tokenBeforeShape === window.__pageToken,
      runtimeKind: document.body.dataset.runtimeKind || '',
      calls: window.__fakeSdkCalls,
      roomPaneVisible: document.querySelector('#universe-room-pane') ? !document.querySelector('#universe-room-pane').classList.contains('hidden') : false,
      shapeHidden: document.querySelector('#shape-shift-view').classList.contains('hidden'),
      seriesVisible: !document.querySelector('#universe-series-pane').classList.contains('hidden'),
    }));

    check(area, 'Activity navigation to Shape is in-page, never a document load', after.sameDocument, JSON.stringify(after));
    check(area, 'the Discord SDK context survives the round trip', after.runtimeKind === 'discord', after.runtimeKind);
    check(area, 'no OAuth round-trip is triggered by browsing Shape', after.calls.authorize === 0 && after.calls.authenticate === 0, JSON.stringify(after.calls));
    check(area, 'no room is created or joined', !after.roomPaneVisible && roomRequests.length === 0, `${after.roomPaneVisible} / ${JSON.stringify(roomRequests)}`);
    check(area, 'Shape Shift -> Back lands back on the Shape catalogue', after.shapeHidden && !after.seriesVisible, JSON.stringify(after));

    const backButtonVisible = await isVisible(page, '#universe-home-back-button');
    check(area, 'the lobby Back control is reachable to return to the series root', backButtonVisible);
  } finally {
    await context.close().catch(() => {});
  }
}

async function runViewportSuite(browser, base, viewport) {
  const area = `viewport/${viewport.name}`;
  const prefix = `vp-${viewport.name}`;
  const { context, page, pageErrors } = await openUniverse(browser, base, viewport);
  try {
    await runFirstPaintSuite(page, prefix);
    await runNavigationSuite(page, prefix);
    await runEntrySuite(page, prefix);

    // The fold is presentation only and must still be readable at every size. Taken while the
    // butterfly is up, before Back tears it down.
    await page.evaluate(() => window.__shapeShift && window.__shapeShift.actions.setFold('fold'));
    await page.waitForTimeout(200);
    const folded = await page.evaluate(() => ({
      boardVisible: Boolean(document.querySelector('#shape-shift-view .shift-board')),
      foldView: window.__shapeShift.game().foldView,
    }));
    await page.screenshot({ path: path.join(SHOT_DIR, `${prefix}-08-fold.png`) });
    check(area, 'the fold view leaves the board in place', folded.boardVisible && folded.foldView === 'fold', JSON.stringify(folded));

    await runExitSuite(page, prefix);
  } finally {
    check(area, 'no uncaught page error', pageErrors.length === 0, pageErrors.join(' | '));
    await context.close().catch(() => {});
  }
}

/* ------------------------------ report ------------------------------ */

function writeReport(meta) {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);
  const byArea = [...new Set(results.map((r) => r.area))];

  const json = {
    generatedAt: new Date().toISOString(),
    engine: meta.engine,
    base: meta.base,
    dailyDate: DAILY_DATE,
    viewports: VIEWPORTS.map((v) => `${v.width}x${v.height}`),
    total: results.length,
    passed,
    failed: failed.length,
    ok: failed.length === 0,
    results,
  };
  fs.writeFileSync(REPORT_JSON, `${JSON.stringify(json, null, 2)}\n`);

  const lines = [];
  lines.push('# Round 5 \u2013 Shape Shift Easy : Universe integration acceptance');
  lines.push('');
  lines.push(`- Engine: \`${meta.engine}\``);
  lines.push(`- Viewports: ${VIEWPORTS.map((v) => `${v.width}\u00d7${v.height}`).join(', ')}`);
  lines.push(`- Pinned daily day: \`${DAILY_DATE}\` (Asia/Tokyo)`);
  lines.push(`- Result: **${passed}/${results.length} checks passed**`);
  lines.push(`- Screenshots: \`screenshots/shape-shift-integration/\``);
  lines.push('');
  for (const area of byArea) {
    const rows = results.filter((r) => r.area === area);
    const bad = rows.filter((r) => !r.ok).length;
    lines.push(`## ${area} — ${rows.length - bad}/${rows.length}`);
    lines.push('');
    lines.push('| check | result | detail |');
    lines.push('| --- | --- | --- |');
    for (const r of rows) lines.push(`| ${r.name} | ${r.ok ? '\u2705' : '\u274c'} | ${r.detail.replace(/\|/g, '\\|')} |`);
    lines.push('');
  }
  fs.writeFileSync(REPORT_MD, `${lines.join('\n')}\n`);
  return { passed, total: results.length, failed: failed.length };
}

/* ------------------------------ main ------------------------------ */

async function main() {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const server = await serve();
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}/index.html`;
  let browser = null;

  try {
    browser = await webkit.launch();

    for (const viewport of VIEWPORTS) {
      // eslint-disable-next-line no-await-in-loop
      await suite(`viewport/${viewport.name}`, () => runViewportSuite(browser, base, viewport));
    }

    await suite('difficulty-gating', async () => {
      const { context, page } = await openUniverse(browser, base, { width: 1440, height: 900 });
      try {
        await openShapeShiftDetail(page);
        await runDifficultyGatingSuite(page);
      } finally {
        await context.close().catch(() => {});
      }
    });

    await suite('no-reload-nav', async () => {
      const { context, page } = await openUniverse(browser, base, { width: 1440, height: 900 });
      try {
        await runNoReloadSuite(page);
      } finally {
        await context.close().catch(() => {});
      }
    });

    await suite('inventory', async () => {
      const { context, page } = await openUniverse(browser, base, { width: 1440, height: 900 });
      try {
        await runInventorySuite(page);
      } finally {
        await context.close().catch(() => {});
      }
    });

    await suite('state-isolation', async () => {
      const { context, page } = await openUniverse(browser, base, { width: 1440, height: 900 });
      try {
        await runStateIsolationSuite(page);
      } finally {
        await context.close().catch(() => {});
      }
    });

    await suite('production-isolation', async () => {
      const { context, page } = await openUniverse(browser, base, { width: 1440, height: 900 });
      try {
        await runProductionIsolationSuite(page, 'production');
      } finally {
        await context.close().catch(() => {});
      }
    });

    await suite('url-trick', () => runUrlTrickSuite(browser, base));

    await suite('in-game-difficulty', async () => {
      const { context, page } = await openUniverse(browser, base, { width: 1226, height: 560 });
      try {
        await runInGameDifficultySuite(page, 'ingame');
      } finally {
        await context.close().catch(() => {});
      }
    });

    await suite('shape-shift-medium', async () => {
      const { context, page } = await openUniverse(browser, base, { width: 1440, height: 900 });
      try {
        await runMediumSuite(page, 'medium');
      } finally {
        await context.close().catch(() => {});
      }
    });

    await suite('reload-safety', async () => {
      const { context, page } = await openUniverse(browser, base, { width: 1440, height: 900 });
      try {
        await runReloadSafetySuite(page);
      } finally {
        await context.close().catch(() => {});
      }
    });

    await suite('discord-sim', () => runDiscordSuite(browser, base));
  } finally {
    if (browser) await browser.close().catch(() => {});
    server.close();
  }

  const summary = writeReport({ engine: 'webkit', base });
  console.log(`universe shape-shift acceptance: ${summary.passed}/${summary.total} passed, ${summary.failed} failed`);
  for (const r of results.filter((x) => !x.ok)) console.log(`  FAIL ${r.area} :: ${r.name} :: ${r.detail}`);
  console.log(`report: ${REPORT_MD}`);
  console.log(`shots:  ${SHOT_DIR}`);
  process.exitCode = summary.failed === 0 ? 0 : 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
