#!/usr/bin/env node
'use strict';

/**
 * Round 5.2 : Sudoku Universe navigation ownership, in a real engine.
 *
 * The Shape Shift suite (`universe-shape-shift-acceptance.cjs`) proves the butterfly and the
 * Shape-entry integration. This one proves the *navigation architecture* that Round 5.2 unified:
 *
 *   1. the root page offers the three series and nothing Classic-specific;
 *   2. Classic owns the four modes plus the Lobby / Theme Rooms doors, and nowhere else does;
 *   3. Shape and Dimension open their own catalogues and never present a door into the Classic lobby;
 *   4. Back always steps one level up, to the series it came from;
 *   5. the old Classic deep links (Lobby / VIP / VVIP) still resolve to their views;
 *   6. a player seated in a live Classic multiplayer room is asked before a cross-series switch, and
 *      the seat is only released through the server's own `room:leave` acknowledgement;
 *   7. (Round 5.3) a *fresh* launch opens on the Universe even when the browser still holds the mode
 *      the player last played, and the Classic board never shows for a single painted frame.
 *
 * Unlike the Shape suite, this one runs against the *real* `server.js`, because requirement 6 needs a
 * genuine room seat: the room cannot be faked through a static server. `server.js` serves both the
 * static site and the socket.io room protocol on one origin, so the page and its room server agree.
 * `config.js` points a localhost page at port 3100, so the run listens there.
 *
 * Playwright is not a dependency of this repository, so point NODE_PATH at an install:
 *   NODE_PATH="$(npm root -g)" node universe-navigation-acceptance.cjs
 * (Chromium is unavailable in this sandbox, so the run uses webkit.)
 *
 * Writes screenshots and a report to screenshots/universe-navigation/.
 */

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = __dirname;
const SHOT_DIR = path.join(ROOT, 'screenshots', 'universe-navigation');
const REPORT_JSON = path.join(SHOT_DIR, 'acceptance-report.json');
const REPORT_MD = path.join(SHOT_DIR, 'acceptance-report.md');

// `config.js` resolves the local room server to http://127.0.0.1:3100 for a localhost page.
const ROOM_PORT = 3100;
const BASE = `http://127.0.0.1:${ROOM_PORT}/index.html`;

// The five required viewports plus the wide desktop, matching the Shape suite so the two agree.
const VIEWPORTS = [
  { name: 'desktop-1440x900', width: 1440, height: 900, shots: true },
  { name: 'laptop-1280x720', width: 1280, height: 720, shots: false },
  { name: 'discord-1226x560', width: 1226, height: 560, shots: false },
  { name: 'mini-1000x520', width: 1000, height: 520, shots: false },
  { name: 'phone-390x844', width: 390, height: 844, shots: false },
  { name: 'phone-360x800', width: 360, height: 800, shots: false },
];

// The vendored SDK is imported from the same origin; this module answers in its place so the
// Activity branch runs without the real Discord host.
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

/* ------------------------------ the real room server ------------------------------ */

function startRoomServer() {
  const child = spawn('node', ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(ROOM_PORT), HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const log = [];
  child.stdout.on('data', (chunk) => log.push(String(chunk)));
  child.stderr.on('data', (chunk) => log.push(String(chunk)));
  return { child, log };
}

async function waitForHealth(timeoutMs = 20000) {
  const started = Date.now();
  for (;;) {
    try {
      const res = await fetch(`http://127.0.0.1:${ROOM_PORT}/api/health`);
      if (res.ok) return true;
    } catch (err) { /* not up yet */ }
    if (Date.now() - started > timeoutMs) return false;
    // eslint-disable-next-line no-await-in-loop
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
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

async function openPage(browser, viewport, opts = {}) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: 1,
  });
  await context.addInitScript(MUTE_AUDIO);
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));

  if (opts.fakeDiscord) {
    await page.route('**/vendor/discord-embedded-app-sdk.mjs', (route) => route.fulfill({
      status: 200,
      contentType: 'text/javascript; charset=utf-8',
      body: FAKE_SDK_MODULE,
    }));
  }

  // A random token per document load: a second, engine-independent proof that a navigation never
  // left the document.
  await context.addInitScript(() => { window.__pageToken = `${Date.now()}-${Math.random()}`; });

  // Seeded local storage, for the launch-contract checks: player data written before the very first
  // document of the context, exactly as a returning player would arrive. It seeds once per context,
  // not once per document: a refresh must see the storage the app left behind, which is how a real
  // refresh behaves, rather than a re-seeded copy that would hide what the launch decision did.
  if (opts.seedStorage) {
    await context.addInitScript((entries) => {
      try {
        if (window.sessionStorage.getItem('__acceptanceSeeded') === '1') return;
        window.sessionStorage.setItem('__acceptanceSeeded', '1');
        for (const [key, value] of Object.entries(entries)) window.localStorage.setItem(key, value);
      } catch (err) { /* private mode: the check will simply see no seed */ }
    }, opts.seedStorage);
  }

  // Records the *painted* surface of the launch, frame by frame from the first one. The launch
  // contract is about what a player's eyes see first, which a settled-DOM assertion cannot prove:
  // the Classic board must never be the surface for even one frame before the Universe takes over.
  if (opts.probeFirstPaint) {
    await context.addInitScript(() => {
      const probe = (window.__launchProbe = { frames: 0, firstSurface: null, homeFrames: 0, boardSurfaceFrames: 0 });
      const surface = () => {
        if (document.body.classList.contains('discord-pending')) return 'pending';
        const home = document.querySelector('#universe-home');
        if (!home) return null;
        return home.classList.contains('hidden') ? 'board' : 'universe';
      };
      const step = () => {
        const now = surface();
        if (now && now !== 'pending') {
          if (!probe.firstSurface) probe.firstSurface = now;
          if (now === 'universe') probe.homeFrames += 1;
          else probe.boardSurfaceFrames += 1;
        }
        probe.frames += 1;
        if (probe.frames < 90) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  const target = opts.file ? `${new URL(opts.file, BASE).toString()}${opts.query || ''}` : `${BASE}${opts.query || ''}`;
  await page.goto(target, { waitUntil: 'load', timeout: 30000 });
  if (opts.awaitHome !== false) {
    await page.waitForSelector('#universe-home:not(.hidden)', { timeout: 20000 });
  }
  await page.waitForSelector('body:not(.discord-pending)', { timeout: 20000 });
  return { context, page, pageErrors };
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
  await page.waitForTimeout(150);
}

async function goToSeriesRoot(page) {
  // A running mode closes the lobby, so the first step is always to summon it back from the board.
  const lobbyOpen = await page.evaluate(() => !document.querySelector('#universe-home').classList.contains('hidden'));
  if (!lobbyOpen) {
    await page.click('#open-universe-home-button');
    await page.waitForSelector('#universe-home:not(.hidden)', { timeout: 10000 });
    await page.waitForTimeout(150);
  }
  for (let i = 0; i < 6; i += 1) {
    if (await isVisible(page, '#universe-series-pane')) return;
    if (!(await isVisible(page, '#universe-home-back-button'))) break;
    await page.click('#universe-home-back-button');
    await page.waitForTimeout(120);
  }
}

const lobbyState = (page) => page.evaluate(() => {
  const visible = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
  };
  const arena = document.querySelector('#universe-home .universe-arena-nav');
  return {
    seriesPane: visible('#universe-series-pane'),
    catalogPane: visible('#universe-catalog-pane'),
    variantPane: visible('#universe-variant-pane'),
    roomPane: visible('#universe-room-pane'),
    catalogTitle: (document.querySelector('#universe-catalog-title')?.textContent || '').trim(),
    arenaNavHidden: arena ? arena.hidden : null,
    arenaNavVisible: Boolean(arena) && !arena.hidden && visible('.universe-arena-nav'),
    arenaLinks: Array.from(document.querySelectorAll('#universe-home .universe-arena-nav [data-page-view]')).map((el) => el.dataset.pageView),
    hasHomeAction: Boolean(document.querySelector('[data-universe-action="home"]')),
    seriesCards: Array.from(document.querySelectorAll('#universe-series-grid .universe-series-card')).map((el) => el.dataset.seriesId),
    variantCards: Array.from(document.querySelectorAll('#universe-variant-grid .universe-variant-card')).map((el) => el.dataset.variantId),
    modeCards: Array.from(document.querySelectorAll('#universe-variant-grid .universe-mode-card')).map((el) => el.dataset.universeMode),
    homeVisible: !document.querySelector('#universe-home').classList.contains('hidden'),
  };
});

/* ------------------------------ suites ------------------------------ */

async function runRootSuite(page) {
  const area = 'nav-ceiling/root';
  const state = await lobbyState(page);

  check(area, 'the root shows the three series and nothing else', JSON.stringify(state.seriesCards) === JSON.stringify(['classic', 'shape', 'dimension']), JSON.stringify(state.seriesCards));
  check(area, 'the root does not open Classic rooms', state.arenaNavHidden === true && state.arenaLinks.length === 2, `hidden=${state.arenaNavHidden} links=${JSON.stringify(state.arenaLinks)}`);
  check(area, 'the classic rooms links are out of the tab order on the root', !state.arenaNavVisible);
  check(area, 'the root offers no dead Home control', state.hasHomeAction === false);
}

async function runClassicSuite(page, shotPrefix) {
  const area = 'nav-classic';

  await guarded(area, 'Classic opens the four modes and the Classic rooms doors', async () => {
    await goToSeriesRoot(page);
    await clickCard(page, '[data-universe-action="open-series"][data-series-id="classic"]');
    await page.waitForSelector('#universe-catalog-pane:not(.hidden)', { timeout: 10000 });
    const state = await lobbyState(page);
    check(area, 'the Classic page names the series', state.catalogTitle === 'Classic Sudoku', state.catalogTitle);
    check(area, 'all four Classic modes are offered', JSON.stringify(state.modeCards) === JSON.stringify(['single', 'ranked', 'coop', 'versus']), JSON.stringify(state.modeCards));
    check(area, 'the Classic page carries the Lobby and Theme Rooms doors', state.arenaNavVisible && JSON.stringify(state.arenaLinks) === JSON.stringify(['lobby', 'vvip']), `visible=${state.arenaNavVisible} links=${JSON.stringify(state.arenaLinks)}`);
    if (shotPrefix) await page.screenshot({ path: path.join(SHOT_DIR, `${shotPrefix}-classic.png`) });
  });

  await guarded(area, 'Back returns from Classic to the Universe root', async () => {
    await page.click('#universe-home-back-button');
    await page.waitForSelector('#universe-series-pane:not(.hidden)', { timeout: 10000 });
    const state = await lobbyState(page);
    check(area, 'the series root is shown and the rooms doors are gone', state.seriesPane && state.arenaNavHidden === true, JSON.stringify(state));
  });
}

async function runSeriesCatalogueSuite(page, seriesId, expectedTitle, expectedIds) {
  const area = `nav-series/${seriesId}`;

  await guarded(area, `${expectedTitle} opens its own catalogue`, async () => {
    await goToSeriesRoot(page);
    await clickCard(page, `[data-universe-action="open-series"][data-series-id="${seriesId}"]`);
    await page.waitForSelector('#universe-catalog-pane:not(.hidden)', { timeout: 10000 });
    const state = await lobbyState(page);
    check(area, 'the catalogue names the series', state.catalogTitle === expectedTitle, state.catalogTitle);
    check(area, 'the catalogue lists that series variants', JSON.stringify(state.variantCards) === JSON.stringify(expectedIds), JSON.stringify(state.variantCards));
    // The Classic Lobby / Theme Rooms doors belong to Classic alone; anywhere else they are hidden,
    // out of the tab order and out of the accessibility tree — never merely painted over.
    check(area, 'no Classic rooms door is offered off the Classic series', state.arenaNavHidden === true && state.arenaNavVisible === false, `hidden=${state.arenaNavHidden} visible=${state.arenaNavVisible}`);
  });

  await guarded(area, `Back returns from ${expectedTitle} to the Universe root`, async () => {
    await page.click('#universe-home-back-button');
    await page.waitForSelector('#universe-series-pane:not(.hidden)', { timeout: 10000 });
    const state = await lobbyState(page);
    check(area, 'the series root is shown', state.seriesPane);
  });
}

async function runClassicModeSuite(page) {
  const area = 'nav-classic-modes';

  await guarded(area, 'Solo starts the Classic board and steps the lobby aside', async () => {
    await goToSeriesRoot(page);
    await clickCard(page, '[data-universe-action="open-series"][data-series-id="classic"]');
    await clickCard(page, '[data-universe-action="choose-mode"][data-universe-mode="single"]');
    await page.waitForTimeout(400);
    const after = await lobbyState(page);
    check(area, 'the lobby is dismissed and no Classic board is left behind the picker', !after.homeVisible, JSON.stringify(after));

    // Reopening the lobby over a running mode is the "Back to board" affordance, shown exactly when
    // the authoritative mode is set. It proves the mode write landed on the one shared state.
    await page.click('#open-universe-home-button');
    await page.waitForTimeout(200);
    const boardButtonHidden = await page.evaluate(() => document.querySelector('#universe-home-board-button').hidden);
    check(area, 'reopening the lobby offers Back to board for the running mode', boardButtonHidden === false);
    await page.click('#universe-home-board-button');
    await page.waitForTimeout(200);
    const closed = await lobbyState(page);
    check(area, 'Back to board dismisses the lobby again', !closed.homeVisible);
  });

  await guarded(area, 'the Co-op room lobby is a pane of Classic and Back returns to the modes', async () => {
    await goToSeriesRoot(page);
    await clickCard(page, '[data-universe-action="open-series"][data-series-id="classic"]');
    await clickCard(page, '[data-universe-action="choose-mode"][data-universe-mode="coop"]');
    await page.waitForTimeout(300);
    const room = await lobbyState(page);
    check(area, 'Co-op opens the room pane inside the lobby', room.roomPane && room.homeVisible, JSON.stringify(room));
    const backLabel = await page.textContent('#universe-home-back-button');
    check(area, 'the room pane Back names the modes it returns to', backLabel.trim() === 'Back to modes', backLabel.trim());
    await page.click('#universe-home-back-button');
    await page.waitForSelector('#universe-catalog-pane:not(.hidden)', { timeout: 10000 });
    const modes = await lobbyState(page);
    check(area, 'Back from the room pane lands on the Classic modes', modes.modeCards.length === 4, JSON.stringify(modes.modeCards));
  });

  await guarded(area, 'the Versus room lobby behaves exactly like Co-op', async () => {
    await clickCard(page, '[data-universe-action="choose-mode"][data-universe-mode="versus"]');
    await page.waitForTimeout(300);
    const room = await lobbyState(page);
    check(area, 'Versus opens the same room pane', room.roomPane && room.homeVisible, JSON.stringify(room));
    await page.click('#universe-home-back-button');
    await page.waitForSelector('#universe-catalog-pane:not(.hidden)', { timeout: 10000 });
    const modes = await lobbyState(page);
    check(area, 'Back from the Versus room pane lands on the Classic modes', modes.modeCards.length === 4, JSON.stringify(modes.modeCards));
  });
}

async function runDeepLinkSuite(browser) {
  const area = 'deep-links';

  // The three old Classic destinations are still real documents on the open web.
  await guarded(area, 'the Lobby link still serves the Lobby document', async () => {
    const { context, page } = await openPage(browser, { width: 1440, height: 900 });
    try {
      const label = await page.evaluate(() => document.body.dataset.pageLabel);
      check(area, 'index.html resolves to the Lobby view', label === 'Lobby', label);
    } finally {
      await context.close().catch(() => {});
    }
  });

  await guarded(area, 'the VIP Room deep link still resolves to the VIP Room', async () => {
    const { context, page } = await openPage(browser, { width: 1440, height: 900 }, { file: 'player-b.html', query: '?view=vip', awaitHome: false });
    try {
      const label = await page.evaluate(() => document.body.dataset.pageLabel);
      check(area, 'player-b.html?view=vip keeps the VIP Room view', label === 'VIP Room', label);
    } finally {
      await context.close().catch(() => {});
    }
  });

  await guarded(area, 'the VVIP / Theme Rooms deep link still opens the dream rooms', async () => {
    const { context, page } = await openPage(browser, { width: 1440, height: 900 }, { file: 'player-b.html', query: '?view=vip&rooms=vvip', awaitHome: false });
    try {
      const state = await page.evaluate(() => ({
        label: document.body.dataset.pageLabel,
        vvip: Boolean(document.querySelector('#vvip-rooms-view')) && !document.querySelector('#vvip-rooms-view').classList.contains('hidden'),
      }));
      check(area, 'player-b.html?view=vip&rooms=vvip is the VIP Room with its rooms layer open', state.label === 'VIP Room' && state.vvip, JSON.stringify(state));
    } finally {
      await context.close().catch(() => {});
    }
  });
}

async function runLaunchContractSuite(browser) {
  const area = 'launch-contract';

  // 1. A returning player. The browser still holds the mode they last played, but they have *opened*
  //    the game: this is the very first document of the context. The stored mode is their resume
  //    data and nothing more - it must never decide what a fresh visit sees, and it must never flash
  //    the old Classic board before the Universe lobby takes the screen.
  await suite(area, async () => {
    const { context, page, pageErrors } = await openPage(browser, { width: 1440, height: 900 }, {
      probeFirstPaint: true,
      seedStorage: { 'discord-sudoku-game-mode-v1': 'single' },
    });
    try {
      const probe = await page.evaluate(() => window.__launchProbe);
      const state = await lobbyState(page);
      check(area, 'a stored gameMode does not decide a fresh launch: the first painted surface is the Universe', probe.firstSurface === 'universe', JSON.stringify(probe));
      check(area, 'the fresh launch lands on the Universe series root', state.homeVisible && state.seriesPane, JSON.stringify(state));
      check(area, 'the Classic board is never the surface, not for a single frame', probe.boardSurfaceFrames === 0, JSON.stringify(probe));

      // The next document of that same context *is* a continuation, so the launch decision is now
      // allowed to resume - but a fresh Universe launch left no mode behind, so the legal page to
      // restore is still the Universe rather than a board the player never started.
      await page.reload({ waitUntil: 'load' });
      await page.waitForSelector('#universe-home:not(.hidden)', { timeout: 20000 });
      await page.waitForTimeout(200);
      const refreshed = await page.evaluate(() => ({ probe: window.__launchProbe, state: null }));
      const afterReload = await lobbyState(page);
      check(area, 'a plain refresh restores the legal current page, still the Universe', afterReload.homeVisible && afterReload.seriesPane, JSON.stringify(afterReload));
      check(area, 'the refresh never flashes the Classic board either', refreshed.probe.boardSurfaceFrames === 0, JSON.stringify(refreshed.probe));
      check(area, 'the launch contract raised no page error', pageErrors.length === 0, pageErrors.join(' | '));
    } finally {
      await context.close().catch(() => {});
    }
  });

  // 2. The same rule for a multiplayer mode: a stored Co-op mode is resume data, not an instruction
  //    to reopen the room lobby on a launch that is not a continuation.
  await suite(area, async () => {
    const { context, page } = await openPage(browser, { width: 1440, height: 900 }, {
      probeFirstPaint: true,
      seedStorage: { 'discord-sudoku-game-mode-v1': 'coop' },
    });
    try {
      const probe = await page.evaluate(() => window.__launchProbe);
      const state = await lobbyState(page);
      check(area, 'a stored Co-op mode opens the Universe, not the room pane', state.homeVisible && state.seriesPane && !state.roomPane, JSON.stringify(state));
      check(area, 'and its first painted surface is the Universe, never a board', probe.firstSurface === 'universe' && probe.boardSurfaceFrames === 0, JSON.stringify(probe));
    } finally {
      await context.close().catch(() => {});
    }
  });
}

async function runRoomSeatGuardSuite(browser) {
  const area = 'room-seat-guard';
  const { context, page, pageErrors } = await openPage(browser, { width: 1440, height: 900 });

  try {
    await guarded(area, 'a Quick Match seats the player in a live Classic room', async () => {
      await goToSeriesRoot(page);
      await clickCard(page, '[data-universe-action="open-series"][data-series-id="classic"]');
      await clickCard(page, '[data-universe-action="choose-mode"][data-universe-mode="coop"]');
      await clickCard(page, '#room-join-auto-button');
      await page.waitForFunction(() => {
        const lobbyHidden = document.querySelector('#universe-home').classList.contains('hidden');
        const summary = document.querySelector('#room-summary-title')?.textContent || '';
        return lobbyHidden && /Room/.test(summary);
      }, null, { timeout: 15000 });
      await page.waitForTimeout(400);
      const summary = await page.textContent('#room-summary-title');
      check(area, 'the player holds a seat in a real room', /Room/.test(summary), summary.trim());
      const bodyClass = await page.evaluate(() => document.body.className);
      check(area, 'the lobby has stepped aside for the live board', !/universe-home-open/.test(bodyClass), bodyClass);
    });

    // Reopening the lobby over the live room is how a player would go looking for another series.
    await guarded(area, 'a cross-series click asks before it costs the seat', async () => {
      await page.click('#open-universe-home-button');
      await page.waitForTimeout(200);
      await page.evaluate(() => { window.__tokenBeforeGuard = window.__pageToken; });
      await clickCard(page, '[data-universe-action="open-series"][data-series-id="shape"]');
      await page.waitForSelector('#series-switch-guard:not(.hidden)', { timeout: 10000 });
      const guard = await page.evaluate(() => ({
        text: document.querySelector('#series-switch-guard').innerText,
        continueLabel: document.querySelector('[data-series-switch-guard="continue"]')?.textContent?.trim(),
        leaveLabel: document.querySelector('[data-series-switch-guard="leave"]')?.textContent?.trim(),
        seriesStillRoot: !document.querySelector('#universe-series-pane').classList.contains('hidden'),
        sameDocument: window.__tokenBeforeGuard === window.__pageToken,
      }));
      check(area, 'the guard names both outcomes', guard.continueLabel === 'Continue current room' && guard.leaveLabel === 'Leave room and switch', JSON.stringify(guard));
      check(area, 'the guard is a question, not a silent exit', guard.seriesStillRoot, JSON.stringify(guard));
      check(area, 'asking never leaves the document', guard.sameDocument);
    });

    await guarded(area, 'Continue keeps the player where they are', async () => {
      await page.click('[data-series-switch-guard="continue"]');
      await page.waitForTimeout(300);
      const state = await lobbyState(page);
      const guardHidden = await page.evaluate(() => document.querySelector('#series-switch-guard').classList.contains('hidden'));
      const summary = await page.textContent('#room-summary-title');
      check(area, 'the guard closes without switching series', guardHidden && state.seriesPane, JSON.stringify(state));
      check(area, 'the seat is untouched after Continue', /Room/.test(summary), summary.trim());
    });

    await guarded(area, 'Leave releases the seat through the server and switches series', async () => {
      await clickCard(page, '[data-universe-action="open-series"][data-series-id="shape"]');
      await page.waitForSelector('#series-switch-guard:not(.hidden)', { timeout: 10000 });
      await page.click('[data-series-switch-guard="leave"]');
      await page.waitForSelector('#universe-catalog-pane:not(.hidden)', { timeout: 15000 });
      await page.waitForTimeout(400);
      const state = await lobbyState(page);
      check(area, 'the catalogue is now Shape Sudoku', state.catalogTitle === 'Shape Sudoku', state.catalogTitle);
      check(area, 'the Shape catalogue lists the butterfly first', state.variantCards[0] === 'butterfly', JSON.stringify(state.variantCards.slice(0, 3)));
    });

    await guarded(area, 'the released seat is gone: a second switch is silent', async () => {
      // With the seat released, `hasActiveMultiplayerRoom()` is false again, so walking back to the
      // root and into another series must not raise the guard.
      await goToSeriesRoot(page);
      await clickCard(page, '[data-universe-action="open-series"][data-series-id="dimension"]');
      await page.waitForSelector('#universe-catalog-pane:not(.hidden)', { timeout: 10000 });
      const guardVisible = await isVisible(page, '#series-switch-guard');
      const title = await page.textContent('#universe-catalog-title');
      check(area, 'no guard appears once the seat is released', !guardVisible);
      check(area, 'the switch lands on the Dimension catalogue', title.trim() === 'Dimension Sudoku', title.trim());
    });

    check(area, 'the room round trip raised no page error', pageErrors.length === 0, pageErrors.join(' | '));
  } finally {
    await context.close().catch(() => {});
  }
}

async function runActivityNavSuite(browser) {
  const area = 'activity-nav';
  const { context, page, pageErrors } = await openPage(
    browser, { width: 1226, height: 560 },
    { fakeDiscord: true, query: '?frame_id=fake-frame&instance_id=fake-instance-1' },
  );

  try {
    const runtime = await page.evaluate(() => ({
      kind: document.body.dataset.runtimeKind || '',
      homeVisible: !document.querySelector('#universe-home').classList.contains('hidden'),
      seriesVisible: !document.querySelector('#universe-series-pane').classList.contains('hidden'),
    }));
    check(area, 'a fresh Activity resolves to the Discord runtime', runtime.kind === 'discord', JSON.stringify(runtime));
    check(area, 'a fresh Activity opens on the Universe, never a board', runtime.homeVisible && runtime.seriesVisible, JSON.stringify(runtime));

    await page.evaluate(() => { window.__tokenBefore = window.__pageToken; });
    await clickCard(page, '[data-universe-action="open-series"][data-series-id="classic"]');
    const classic = await lobbyState(page);
    check(area, 'the Activity Classic page carries the rooms doors', classic.arenaNavVisible, JSON.stringify(classic));

    await clickCard(page, '#universe-home .universe-arena-nav [data-page-view="lobby"]');
    const afterLobby = await page.evaluate(() => ({
      label: document.body.dataset.pageLabel,
      homeVisible: !document.querySelector('#universe-home').classList.contains('hidden'),
      sameDocument: window.__tokenBefore === window.__pageToken,
    }));
    check(area, 'the Lobby door swaps the view in place, never a document load', afterLobby.sameDocument, JSON.stringify(afterLobby));
    check(area, 'the Lobby door lands on the Lobby view and dismisses the overlay', afterLobby.label === 'Lobby' && !afterLobby.homeVisible, JSON.stringify(afterLobby));

    await page.click('#open-universe-home-button');
    await page.waitForTimeout(200);
    await clickCard(page, '[data-universe-action="open-series"][data-series-id="classic"]');
    await clickCard(page, '#universe-home .universe-arena-nav [data-page-view="vvip"]');
    const afterVvip = await page.evaluate(() => ({
      label: document.body.dataset.pageLabel,
      vvip: Boolean(document.querySelector('#vvip-rooms-view')) && !document.querySelector('#vvip-rooms-view').classList.contains('hidden'),
      sameDocument: window.__tokenBefore === window.__pageToken,
    }));
    check(area, 'the Theme Rooms door swaps to the VIP view in place', afterVvip.sameDocument && afterVvip.label === 'VIP Room', JSON.stringify(afterVvip));
    check(area, 'the Theme Rooms door opens the dream rooms layer', afterVvip.vvip, JSON.stringify(afterVvip));

    check(area, 'the Activity navigation raised no page error', pageErrors.length === 0, pageErrors.join(' | '));
  } finally {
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
    base: BASE,
    viewports: VIEWPORTS.map((v) => `${v.width}x${v.height}`),
    total: results.length,
    passed,
    failed: failed.length,
    ok: failed.length === 0,
    results,
  };
  fs.writeFileSync(REPORT_JSON, `${JSON.stringify(json, null, 2)}\n`);

  const lines = [];
  lines.push('# Round 5.2 \u2013 Sudoku Universe navigation : acceptance');
  lines.push('');
  lines.push(`- Engine: \`${meta.engine}\``);
  lines.push(`- Served by: real \`server.js\` on port ${ROOM_PORT} (static site + socket.io room protocol)`);
  lines.push(`- Viewports: ${VIEWPORTS.map((v) => `${v.width}\u00d7${v.height}`).join(', ')}`);
  lines.push(`- Result: **${passed}/${results.length} checks passed**`);
  lines.push(`- Screenshots: \`screenshots/universe-navigation/\``);
  lines.push('');
  for (const area of byArea) {
    const rows = results.filter((r) => r.area === area);
    const bad = rows.filter((r) => !r.ok).length;
    lines.push(`## ${area} \u2014 ${rows.length - bad}/${rows.length}`);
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
  const server = startRoomServer();
  const ready = await waitForHealth();
  if (!ready) {
    server.child.kill('SIGKILL');
    throw new Error(`the room server did not answer on port ${ROOM_PORT}. Log:\n${server.log.join('')}`);
  }

  let browser = null;
  try {
    browser = await webkit.launch();

    // The hierarchy is checked at every required viewport.
    for (const viewport of VIEWPORTS) {
      // eslint-disable-next-line no-await-in-loop
      await suite(`nav-ceiling/${viewport.name}`, async () => {
        const { context, page, pageErrors } = await openPage(browser, viewport);
        try {
          await runRootSuite(page);
          await runClassicSuite(page, viewport.shots ? `vp-${viewport.name}` : null);
          await runSeriesCatalogueSuite(page, 'shape', 'Shape Sudoku', ['butterfly', 'shape-echo', 'shape-path', 'irregular-regions', 'snowflake', 'diamond', 'star', 'maze', 'honeycomb']);
          if (viewport.shots) await page.screenshot({ path: path.join(SHOT_DIR, `vp-${viewport.name}-shape.png`) });
          await runSeriesCatalogueSuite(page, 'dimension', 'Dimension Sudoku', ['voxel', 'projection', 'hollow', 'cube', 'hyper', 'quantum']);
          if (viewport.shots) await page.screenshot({ path: path.join(SHOT_DIR, `vp-${viewport.name}-dimension.png`) });
        } finally {
          check(`nav/${viewport.name}`, 'no uncaught page error', pageErrors.length === 0, pageErrors.join(' | '));
          await context.close().catch(() => {});
        }
      });
    }

    await suite('nav-classic-modes', async () => {
      const { context, page } = await openPage(browser, VIEWPORTS[0]);
      try { await runClassicModeSuite(page); } finally { await context.close().catch(() => {}); }
    });

    await suite('deep-links', () => runDeepLinkSuite(browser));
    await suite('launch-contract', () => runLaunchContractSuite(browser));
    await suite('room-seat-guard', () => runRoomSeatGuardSuite(browser));
    await suite('activity-nav', () => runActivityNavSuite(browser));
  } finally {
    if (browser) await browser.close().catch(() => {});
    server.child.kill('SIGKILL');
  }

  const summary = writeReport({ engine: 'webkit' });
  console.log(`universe navigation acceptance: ${summary.passed}/${summary.total} passed, ${summary.failed} failed`);
  for (const r of results.filter((x) => !x.ok)) console.log(`  FAIL ${r.area} :: ${r.name} :: ${r.detail}`);
  console.log(`report: ${REPORT_MD}`);
  console.log(`shots:  ${SHOT_DIR}`);
  process.exitCode = summary.failed === 0 ? 0 : 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
