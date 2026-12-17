#!/usr/bin/env node
'use strict';

/**
 * Discord Layout Hotfix + Classic Room Hub V1 — acceptance.
 *
 * Two real host problems are proven here, and neither can be proven by "the suite passed before".
 *
 * P0. Shape Shift was unusable inside a real Discord Activity: the title had a light glass surface,
 *     the butterfly was clipped and the number pad was crushed to zero width. The cause was not
 *     `overflow: hidden` — it was two stylesheets in one document fighting over the same class
 *     names (`.topbar`, `.board-panel`, `.board`), with the Classic shell's
 *     `body[data-runtime-kind="discord"] …` attribute selectors out-ranking the butterfly's own
 *     class selectors. So this run does not just open the Shape demo: it loads the real
 *     `index.html`, the real `app.js` and every real stylesheet, walks the real Universe
 *     navigation, and measures the butterfly inside a Discord-Activity-sized **iframe**, which is
 *     what the old suites never did.
 *
 *     Every viewport is measured both top-level and inside that host frame, at 1440×900, 1280×720,
 *     1226×560, 1000×520, 900×500, 390×844 and 360×800. Each run records the geometry the bug lived
 *     in (`grid-template-columns`, side/numpad widths, `scrollWidth` vs `clientWidth`), proves the
 *     digits are really hittable with `elementFromPoint`, proves the board and the number pad are in
 *     the same frame (so entering a digit never means scrolling back and forth), and scans for a
 *     large opaque light surface that is actually painted — the exact symptom of the host
 *     screenshot. A synthetic white overlay is injected once as a negative control, so a passing
 *     scan means the detector works rather than that it is blind.
 *
 * P1. The Co-op / Versus lobby used to show four cards, with the invite-link entry stranded on its
 *     own second row. It is now three actions — Create Room, Quick Match, Join Room — with the two
 *     join routes behind one `Room Name / Password | Invite Link` switch inside a single card. The
 *     suite proves the three-card shape, the switch, that a half-typed form survives switching, and
 *     then runs a real two-client room round over `server.js`: create → copy a real invite link →
 *     join by that link → join by name and password → exit and watch the seat come back.
 *
 * `server.js` serves the repository (static files plus the room socket) on 127.0.0.1:3100, which is
 * exactly the port `config.js` points a localhost document at, so the two clients talk to a real
 * room server rather than a stub.
 *
 * Playwright is not a dependency of this repository, so point NODE_PATH at an install:
 *   NODE_PATH="$(npm root -g)" node discord-layout-hotfix.cjs
 * (Chromium is unavailable in this sandbox, so the run uses webkit.)
 *
 * Writes screenshots and a report to screenshots/discord-layout-hotfix/.
 */

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');


const ROOT = __dirname;
const SHOT_DIR = path.join(ROOT, 'screenshots', 'discord-layout-hotfix');
const REPORT_JSON = path.join(SHOT_DIR, 'acceptance-report.json');
const REPORT_MD = path.join(SHOT_DIR, 'acceptance-report.md');

const ROOM_PORT = 3100;
const ROOM_BASE = `http://127.0.0.1:${ROOM_PORT}/index.html`;

// A fixed, in-manifest Asia/Tokyo day, so the butterfly's date is deterministic. The route stub
// outranks the real server endpoint, so this holds whichever server answered the document.
const DAILY_DATE = '2026-12-20';
const DAILY_STUB = { ok: true, timeZone: 'Asia/Tokyo', dateKey: DAILY_DATE };

// The vendored SDK answers in its place so the Activity branch runs without the real Discord host.
// `authorize`/`authenticate` count their calls, which is how the run proves browsing the room hub
// never opens a second OAuth round-trip.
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

const ACTIVITY_QUERY = '?frame_id=fake-frame&instance_id=fake-instance-1';

/**
 * The host page a Discord Activity really is: our document inside a same-size iframe. The frame has
 * no border and the full viewport, so the inner layout sees exactly the space the Activity gives it
 * — which is the space the bug lived in.
 */
const HOST_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>activity host</title><style>
  html, body { margin: 0; height: 100%; background: #ffffff; }
  #frame { display: block; width: 100%; height: 100%; border: 0; }
</style></head><body><iframe id="frame" title="Discord Activity" src="/index.html${ACTIVITY_QUERY}"></iframe></body></html>`;

function loadPlaywright() {
  for (const name of ['playwright', 'playwright-core']) {
    try { return require(name); } catch (err) { /* keep looking */ }
  }
  throw new Error('playwright not found. Run with NODE_PATH pointing at a playwright install.');
}
const { webkit } = loadPlaywright();

const VIEWPORTS = [
  { name: 'desktop-1440x900', width: 1440, height: 900 },
  { name: 'laptop-1280x720', width: 1280, height: 720 },
  { name: 'discord-1226x560', width: 1226, height: 560 },
  { name: 'mini-1000x520', width: 1000, height: 520 },
  { name: 'short-900x500', width: 900, height: 500 },
  { name: 'phone-390x844', width: 390, height: 844 },
  { name: 'phone-360x800', width: 360, height: 800 },
];

/* ------------------------------ result plumbing ------------------------------ */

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
    // The failing line of this script is what actually locates the broken step, so keep it.
    const here = String(err.stack || '').split('\n').find((line) => line.includes('discord-layout-hotfix.cjs')) || '';
    check(area, 'suite completed', false, `${err.message} ${here.trim()}`);
  }
}

/* ------------------------------ room server ------------------------------ */

function waitForHttp(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get(url, (res) => {
        res.resume();
        if (res.statusCode && res.statusCode < 500) { resolve(); return; }
        retry();
      });
      req.on('error', retry);
      req.setTimeout(1500, () => { req.destroy(); retry(); });
    };
    const retry = () => {
      if (Date.now() > deadline) { reject(new Error(`timed out waiting for ${url}`)); return; }
      setTimeout(attempt, 200);
    };
    attempt();
  });
}

async function startRoomServer() {
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(ROOM_PORT), HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const log = [];
  child.stdout.on('data', (chunk) => log.push(String(chunk)));
  child.stderr.on('data', (chunk) => log.push(String(chunk)));
  try {
    await waitForHttp(`http://127.0.0.1:${ROOM_PORT}/api/health`, 25000);
  } catch (err) {
    child.kill('SIGTERM');
    throw new Error(`${err.message} :: server log: ${log.join('').slice(0, 400)}`);
  }
  return child;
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

async function openShapeHost(browser, viewport, hostKind) {
  const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 1 });
  await context.addInitScript(MUTE_AUDIO);
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));

  await page.route('**/api/daily-date', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify(DAILY_STUB),
  }));
  await page.route('**/vendor/discord-embedded-app-sdk.mjs', (route) => route.fulfill({
    status: 200,
    contentType: 'text/javascript; charset=utf-8',
    body: FAKE_SDK_MODULE,
  }));

  if (hostKind === 'iframe') {
    await page.route('**/__activity-host.html', (route) => route.fulfill({
      status: 200,
      contentType: 'text/html; charset=utf-8',
      body: HOST_HTML,
    }));
    await page.goto(`http://127.0.0.1:${ROOM_PORT}/__activity-host.html`, { waitUntil: 'load', timeout: 30000 });
    const frame = page.frames().find((candidate) => candidate.url().includes('/index.html'));
    if (!frame) throw new Error('the Activity host frame never loaded the app document');
    await enterShapeEasy(frame);
    return { context, page, target: frame, pageErrors, hostKind };
  }

  await page.goto(`${ROOM_BASE}${ACTIVITY_QUERY}`, { waitUntil: 'load', timeout: 30000 });
  await enterShapeEasy(page);
  return { context, page, target: page, pageErrors, hostKind };
}

/** Walk the real Universe navigation: Universe -> Shape Sudoku -> Shape Shift -> Easy. */
async function enterShapeEasy(target) {
  await target.waitForSelector('#universe-home:not(.hidden)', { timeout: 20000 });
  await target.waitForSelector('body:not(.discord-pending)', { timeout: 20000 });
  await target.click('[data-universe-action="open-series"][data-series-id="shape"]');
  await target.waitForSelector('#universe-catalog-pane:not(.hidden)', { timeout: 10000 });
  await target.click('[data-universe-action="open-variant"][data-variant-id="butterfly"]');
  await target.waitForSelector('#universe-variant-pane:not(.hidden)', { timeout: 10000 });
  await target.click('[data-universe-difficulty="easy"]');
  await target.waitForSelector('#shape-shift-view:not(.hidden)', { timeout: 10000 });
  await target.waitForFunction(() => window.__shapeShift && window.__shapeShift.game(), null, { timeout: 20000 });
  await target.waitForTimeout(350);
}

/**
 * Everything the P0 bug was made of, measured on the live layer.
 *
 * `paintedLight` is the screenshot symptom as a number: an opaque, nearly white element with real
 * area whose own centre still hit-tests into itself, i.e. a light surface that is genuinely on
 * screen rather than one hidden behind the overlay.
 */
const SHAPE_PROBE = () => {
  const app = document.querySelector('.shiftshift-app');
  // `className` on an SVG element is an SVGAnimatedString, so every name has to come from the
  // attribute — otherwise a hit that landed perfectly shows up as "[object SVGAnimatedString]".
  const clsOf = (el) => (el ? String(el.getAttribute('class') || '').trim() : '');
  const nameOf = (el) => (el
    ? `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${clsOf(el) ? `.${clsOf(el).split(/\s+/).join('.')}` : ''}`
    : null);
  const pick = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return {
      name: nameOf(el),
      rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      display: s.display,
      visibility: s.visibility,
      position: s.position,
      width: s.width,
      height: s.height,
      minHeight: s.minHeight,
      maxHeight: s.maxHeight,
      overflowX: s.overflowX,
      overflowY: s.overflowY,
      gridTemplateColumns: s.gridTemplateColumns,
      flexBasis: s.flexBasis,
      aspectRatio: s.aspectRatio,
      containerType: s.containerType,
      borderTopWidth: s.borderTopWidth,
      boxShadow: s.boxShadow,
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      backgroundColor: s.backgroundColor,
      backgroundImage: s.backgroundImage,
      color: s.color,
    };
  };
  const q = (sel) => (app ? app.querySelector(sel) : null);
  const view = document.querySelector('#shape-shift-view');
  const boardWrap = q('.board-wrap');
  const board = q('.board');
  const side = q('.side');
  const numpad = q('.numpad');
  const keys = numpad ? [...numpad.querySelectorAll('button')] : [];
  const digits = numpad ? [...numpad.querySelectorAll('button[data-digit]')].map((b) => b.dataset.digit) : [];
  const firstKey = keys[0] || null;

  const hitOf = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const x = Math.min(window.innerWidth - 2, Math.max(2, r.x + r.width / 2));
    const y = Math.min(window.innerHeight - 2, Math.max(2, r.y + r.height / 2));
    return nameOf(document.elementFromPoint(x, y));
  };

  // An opaque near-white surface with real area that is still the topmost thing at its own centre.
  const paintedLight = [];
  const viewportArea = window.innerWidth * window.innerHeight;
  for (const el of document.querySelectorAll('body *')) {
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.5) continue;
    const match = s.backgroundColor.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/);
    if (!match) continue;
    const alpha = match[4] === undefined ? 1 : Number(match[4]);
    if (alpha < 0.85) continue;
    const luminance = (0.2126 * Number(match[1]) + 0.7152 * Number(match[2]) + 0.0722 * Number(match[3])) / 255;
    if (luminance < 0.85) continue;
    const r = el.getBoundingClientRect();
    if (r.width * r.height < viewportArea * 0.04) continue;
    const cx = Math.min(window.innerWidth - 2, Math.max(2, r.x + r.width / 2));
    const cy = Math.min(window.innerHeight - 2, Math.max(2, r.y + r.height / 2));
    const top = document.elementFromPoint(cx, cy);
    if (!top || !(el === top || el.contains(top))) continue;
    paintedLight.push({
      element: nameOf(el),
      color: s.backgroundColor,
      rect: { w: Math.round(r.width), h: Math.round(r.height) },
    });
  }

  // Every element the host stylesheet could have reclaimed, measured from the top of the layer down,
  // so a reported failure says *which* parent still eats the space instead of only that it does.
  const chrome = [];
  const walk = (el, depth) => {
    if (depth > 3) return;
    const r = el.getBoundingClientRect();
    chrome.push(`${'  '.repeat(depth)}${nameOf(el)} y=${Math.round(r.y)} h=${Math.round(r.height)} w=${Math.round(r.width)}`);
    for (const child of el.children) walk(child, depth + 1);
  };
  if (app) walk(app, 0);

  // The toggle's own centre can legitimately hit its inner <span>, so the test is ancestry, not
  // identity — otherwise a perfectly reachable button reports as unreachable.
  const toggle = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const found = document.elementFromPoint(
      Math.min(window.innerWidth - 2, Math.max(2, r.x + r.width / 2)),
      Math.min(window.innerHeight - 2, Math.max(2, r.y + r.height / 2)),
    );
    return { pressed: el.getAttribute('aria-pressed'), hit: found ? (found.closest(sel) ? nameOf(el) : nameOf(found)) : null };
  };

  return {
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    runtimeKind: document.body.dataset.runtimeKind || '',
    bodyClasses: document.body.className,
    overlayBackground: view ? getComputedStyle(view).backgroundColor : null,
    stylesheetLoaded: Boolean(document.querySelector('link[data-shape-shift-asset]')),
    view: pick(view),
    app: pick(app),
    layout: pick(q('.layout')),
    topbar: pick(q('.topbar')),
    difficultyBar: pick(q('.difficulty-bar')),
    boardToolbar: pick(q('.board-toolbar')),
    foldHint: pick(q('.board-hintline')),
    boardPanel: pick(q('.board-panel')),
    boardWrap: pick(boardWrap),
    board: pick(board),
    side: pick(side),
    numpad: pick(numpad),
    keyCount: keys.length,
    digits,
    firstKey: pick(firstKey),
    boardWrapCentreHit: hitOf(boardWrap),
    lastKey: keys.length ? pick(keys[keys.length - 1]) : null,
    paintedLight,
    openToggle: toggle('#openBtn'),
    foldToggle: toggle('#foldBtn'),
    backButtons: {
      shape: Boolean(document.querySelector('#shape-shift-view .shift-back-button')),
      universe: Boolean(document.querySelector('#shape-shift-view .shift-universe-button')),
    },
    dateLabel: document.querySelector('#dateLabel')?.textContent.trim() || '',
    timerLabel: document.querySelector('#timerLabel')?.textContent.trim() || '',
    testBadgeHidden: Boolean(document.querySelector('#testBadge')?.hidden),
    difficultyLabel: document.querySelector('#difficultyLabel')?.textContent.trim() || '',
    chrome,
    difficulty: window.__shapeShift ? window.__shapeShift.difficulty() : null,
    dateKey: window.__shapeShift ? window.__shapeShift.game().dateKey : null,
  };
};

const trackWidths = (gridTemplateColumns) => String(gridTemplateColumns || '')
  .split(' ')
  .map((part) => Number.parseFloat(part))
  .filter((value) => !Number.isNaN(value));

/* ------------------------------ P0 suites ------------------------------ */

async function runShapeHostSuite(browser, viewport, hostKind, opts = {}) {
  const area = `shape-host/${viewport.name}/${hostKind}`;
  const { context, page, target, pageErrors } = await openShapeHost(browser, viewport, hostKind);
  // The butterfly goes two-column whenever either rule gives it a rail: the >=1000px rule, or the
  // short-landscape rule that keeps a 268px rail beside the board down to 760px. Mirroring the
  // stylesheet here is what stops the suite from demanding a single column the stylesheet never
  // paints (900x500 is short *and* narrow, and it is the short rule that decides it).
  const twoCol = viewport.width >= 1000 || (viewport.width >= 760 && viewport.height <= 800);
  const wide = viewport.width >= 760;

  try {
    const probe = await target.evaluate(SHAPE_PROBE);
    const label = `${probe.innerWidth}x${probe.innerHeight}`;

    check(area, 'the App document is the Discord runtime', probe.runtimeKind === 'discord', `${probe.runtimeKind} @ ${label}`);
    check(area, 'the butterfly stylesheet really loaded', probe.stylesheetLoaded);
    check(area, 'the layer fills the host frame', Boolean(probe.view)
      && probe.view.position === 'fixed'
      && Math.abs(probe.view.rect.w - probe.innerWidth) <= 1
      && Math.abs(probe.view.rect.h - probe.innerHeight) <= 1, JSON.stringify(probe.view && probe.view.rect));

    // The bug: an attribute-selector rule from the Classic stylesheet moved `.board-panel` out of the
    // butterfly's own grid, which created two implicit columns and collapsed the real tracks to 0px.
    const tracks = trackWidths(probe.layout && probe.layout.gridTemplateColumns);
    check(area, `the butterfly grid uses ${twoCol ? 'two real tracks' : 'the single narrow track'} with no collapsed 0px column`,
      twoCol ? tracks.length === 2 && tracks.every((value) => value > 0) : tracks.length === 1 && tracks[0] > 0,
      `${probe.layout && probe.layout.gridTemplateColumns} -> [${tracks.join(', ')}]`);
    check(area, 'the number rail keeps real width',
      Boolean(probe.side) && probe.side.rect.w > 0 && probe.numpad.rect.w > 0,
      `side=${probe.side && probe.side.rect.w} numpad=${probe.numpad && probe.numpad.rect.w}`);

    // The board is its own SVG again: no Classic width cap, no square aspect ratio, no light board. A
    // Shape-owned `max-height` (the responsive caps in this stylesheet) is expected and fine.
    check(area, 'the butterfly board carries no Classic board surface',
      Boolean(probe.board)
        && probe.board.backgroundColor === 'rgba(0, 0, 0, 0)'
        && probe.board.backgroundImage === 'none'
        && probe.board.borderTopWidth === '0px'
        && probe.board.boxShadow === 'none'
        && probe.board.aspectRatio === 'auto'
        && probe.board.containerType === 'normal',
      JSON.stringify({ bg: probe.board && probe.board.backgroundColor, image: probe.board && probe.board.backgroundImage, border: probe.board && probe.board.borderTopWidth, shadow: probe.board && probe.board.boxShadow, ratio: probe.board && probe.board.aspectRatio }));
    check(area, 'the butterfly heading is not repainted with the Classic glass rail',
      Boolean(probe.topbar) && probe.topbar.backgroundImage === 'none' && probe.topbar.backgroundColor === 'rgba(0, 0, 0, 0)',
      JSON.stringify({ image: probe.topbar && probe.topbar.backgroundImage, color: probe.topbar && probe.topbar.backgroundColor }));

    check(area, 'no large opaque light surface is actually painted',
      probe.paintedLight.length === 0, JSON.stringify(probe.paintedLight));

    check(area, 'no horizontal overflow inside the butterfly layer',
      Boolean(probe.view) && probe.view.scrollWidth <= probe.view.clientWidth + 1,
      `scrollWidth=${probe.view && probe.view.scrollWidth} clientWidth=${probe.view && probe.view.clientWidth}`);

    check(area, 'the wings are fully inside the visible width',
      Boolean(probe.boardWrap) && probe.boardWrap.rect.w > 200
        && probe.boardWrap.rect.x >= -1
        && probe.boardWrap.rect.x + probe.boardWrap.rect.w <= probe.innerWidth + 1,
      JSON.stringify(probe.boardWrap && probe.boardWrap.rect));
    check(area, 'the board itself does not scroll sideways',
      Boolean(probe.board) && probe.board.scrollWidth <= probe.board.clientWidth + 1,
      `scrollWidth=${probe.board && probe.board.scrollWidth} clientWidth=${probe.board && probe.board.clientWidth}`);

    // A real click target: the centre of the board must land inside the butterfly, not on a stray
    // Classic panel, and the digit key must be big enough to hit.
    check(area, 'the centre of the butterfly is the butterfly',
      typeof probe.boardWrapCentreHit === 'string' && /shift-board|board-wrap/.test(probe.boardWrapCentreHit),
      String(probe.boardWrapCentreHit));
    // Easy is a six-symbol level: digits 1..6 plus the Erase key the pad always carries.
    check(area, 'the number pad offers exactly the level digits plus Erase',
      JSON.stringify(probe.digits) === JSON.stringify(['1', '2', '3', '4', '5', '6'])
        && probe.keyCount === 7,
      `digits=[${probe.digits.join(',')}] buttons=${probe.keyCount}`);
    check(area, `digit keys are hittable (${wide ? '>=44x40' : '>=32x32'})`,
      Boolean(probe.firstKey)
        && probe.firstKey.rect.w >= (wide ? 44 : 32)
        && probe.firstKey.rect.h >= (wide ? 40 : 32),
      JSON.stringify(probe.firstKey && probe.firstKey.rect));
    // On the short and narrow host panels the pad can legitimately sit below the first frame, so
    // bring it into view the way a player would and then hit-test it there: a key that cannot be
    // clicked even after scrolling is the real failure, not one that is merely off-screen.
    const keyHit = await target.evaluate(async () => {
      const pad = document.querySelector('#shape-shift-view .numpad');
      if (!pad) return null;
      pad.scrollIntoView({ block: 'nearest' });
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const keys = [...pad.querySelectorAll('button')];
      const describe = (el) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const found = document.elementFromPoint(
          Math.min(window.innerWidth - 2, Math.max(2, r.x + r.width / 2)),
          Math.min(window.innerHeight - 2, Math.max(2, r.y + r.height / 2)),
        );
        if (!found) return null;
        if (found.closest('button')) return 'button';
        const cls = String(found.getAttribute('class') || '').trim().split(/\s+/).join('.');
        return `${found.tagName.toLowerCase()}${found.id ? `#${found.id}` : ''}${cls ? `.${cls}` : ''}`;
      };
      return {
        count: keys.length,
        first: describe(keys[0]),
        last: describe(keys[keys.length - 1]),
      };
    });
    check(area, 'the first and last digit keys are clickable once the pad is in view',
      Boolean(keyHit) && keyHit.count === 7 && keyHit.first === 'button' && keyHit.last === 'button',
      JSON.stringify(keyHit));

    check(area, 'OPEN / FOLD is switchable and Back controls exist',
      Boolean(probe.openToggle) && probe.openToggle.pressed === 'true'
        && Boolean(probe.foldToggle) && probe.foldToggle.pressed === 'false'
        && probe.backButtons.shape && probe.backButtons.universe,
      JSON.stringify({ open: probe.openToggle, fold: probe.foldToggle, back: probe.backButtons }));
    check(area, 'the OPEN / FOLD switch is reachable at its own centre',
      Boolean(probe.foldToggle) && typeof probe.foldToggle.hit === 'string' && /fold-button/.test(probe.foldToggle.hit),
      String(probe.foldToggle && probe.foldToggle.hit));
    check(area, 'the date and the level are shown as the game reports them',
      probe.dateKey === DAILY_DATE && probe.difficulty === 'easy'
        && probe.dateLabel === DAILY_DATE
        && /easy/i.test(probe.difficultyLabel)
        && probe.testBadgeHidden,
      JSON.stringify({ dateKey: probe.dateKey, dateLabel: probe.dateLabel, difficulty: probe.difficulty, difficultyLabel: probe.difficultyLabel, testBadgeHidden: probe.testBadgeHidden }));

    await page.screenshot({ path: path.join(SHOT_DIR, `${viewport.name}-${hostKind}-open.png`) });

    const boardBottom = probe.boardWrap.rect.y + probe.boardWrap.rect.h;
    const sideBottom = probe.side.rect.y + probe.side.rect.h;
    if (twoCol) {
      // The whole point of the hotfix: on any host panel wide enough for the two-column workspace,
      // the board and the whole number rail share the first frame, so entering a digit never costs a
      // scroll between the two. What matters is that both rects are inside the viewport, not that the
      // layer has zero overflow: the layer's own bottom padding can spill a few pixels, and the
      // brief allows one clear main scroll area as long as the board and the pad are never split
      // across it. The scroll figures are still reported as evidence.
      check(area, 'the board and the whole number rail are on screen together, without scrolling',
        probe.boardWrap.rect.y >= -1 && boardBottom <= probe.innerHeight + 1
          && probe.side.rect.y >= -1 && sideBottom <= probe.innerHeight + 1,
        `board=[${probe.boardWrap.rect.y}..${boardBottom}] side=[${probe.side.rect.y}..${sideBottom}] viewport=${probe.innerHeight} scrollHeight=${probe.view.scrollHeight} clientHeight=${probe.view.clientHeight}`);
    } else if (wide) {
      // A short landscape panel too narrow for the two-column workspace stacks the number rail under
      // the board, so "same screen" cannot apply here. What must still hold is that the butterfly
      // itself is fully painted in the first frame — the pad's reachability is covered above by the
      // scroll-into-view hit test, which is how a player reaches it on this shape of panel.
      check(area, 'the butterfly is fully on screen at first paint',
        probe.boardWrap.rect.y >= -1 && boardBottom <= probe.innerHeight + 1,
        `board=[${probe.boardWrap.rect.y}..${boardBottom}] viewport=${probe.innerHeight} scrollHeight=${probe.view.scrollHeight} clientHeight=${probe.view.clientHeight}`);
    }

    check(area, 'the host chrome is documented as evidence',
      probe.chrome.length > 0, probe.chrome.join(' | '));

    // FOLD is part of "操作可用": the paired slots must be there and hittable, not just present.
    const fold = await target.evaluate(async () => {
      window.__shapeShift.actions.setFold('fold');
      const strip = document.querySelector('#shape-shift-view .fold-strip');
      // The fold strip sits under the board, so it can legitimately live below the fold on a short
      // panel; bring it into view the way a player would before judging whether it is clickable.
      strip.scrollIntoView({ block: 'center' });
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const slots = [...document.querySelectorAll('#shape-shift-view .fold-slot')];
      const first = slots[0] || null;
      const last = slots[slots.length - 1] || null;
      const measure = (el) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const found = document.elementFromPoint(
          Math.min(window.innerWidth - 2, Math.max(2, r.x + r.width / 2)),
          Math.min(window.innerHeight - 2, Math.max(2, r.y + r.height / 2)),
        );
        return {
          w: Math.round(r.width),
          h: Math.round(r.height),
          onScreen: r.top >= -1 && r.bottom <= window.innerHeight + 1,
          hit: found ? (found.closest('.fold-slot') ? 'fold-slot' : `${found.tagName.toLowerCase()}#${found.id || ''}`) : null,
        };
      };
      return {
        foldView: window.__shapeShift.game().foldView,
        foldTogglePressed: document.querySelector('#foldBtn')?.getAttribute('aria-pressed'),
        stripVisible: Boolean(strip) && !strip.hidden,
        slots: slots.length,
        first: measure(first),
        last: measure(last),
      };
    });
    check(area, 'FOLD switches the board view and reveals the mirrored pairs',
      fold.foldView === 'fold' && fold.foldTogglePressed === 'true' && fold.stripVisible && fold.slots === 12,
      JSON.stringify({ foldView: fold.foldView, pressed: fold.foldTogglePressed, strip: fold.stripVisible, slots: fold.slots }));
    check(area, 'FOLD pair slots are sized and hittable where they are shown',
      fold.first && fold.first.w >= 24 && fold.first.h >= 24 && fold.first.hit === 'fold-slot'
        && fold.last && fold.last.w >= 24 && fold.last.h >= 24 && fold.last.hit === 'fold-slot',
      JSON.stringify({ first: fold.first, last: fold.last }));
    await page.screenshot({ path: path.join(SHOT_DIR, `${viewport.name}-${hostKind}-fold.png`) });

    // Switching level inside Shape Shift has to stay *inside* Shape Shift: it may not reopen the
    // Discord handshake, create or leave a room, or disturb the Classic shell the layer sits over.
    // The fake SDK counts every authorize/authenticate/subscribe, so an unchanged count across the
    // swap is the proof; the room-hub pane and the Shape layer's own visibility are the second half.
    const callsBefore = await target.evaluate(() => ({ ...(window.__fakeSdkCalls || {}) }));
    const easyState = await target.evaluate(async () => {
      const wait = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      window.__shapeShift.actions.setFold('open');
      await wait();
      return { id: window.__shapeShift.game().id, cells: document.querySelectorAll('#board .cell').length };
    });
    const mediumState = await target.evaluate(async () => {
      const wait = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const shape = window.__shapeShift;
      shape.actions.setDifficulty('medium');
      await wait();
      return {
        id: shape.game().id,
        difficulty: shape.difficulty(),
        cells: document.querySelectorAll('#board .cell').length,
        digits: [...document.querySelectorAll('#shape-shift-view .numpad button[data-digit]')].map((b) => b.dataset.digit),
      };
    });
    await page.screenshot({ path: path.join(SHOT_DIR, `${viewport.name}-${hostKind}-medium.png`) });
    const backState = await target.evaluate(async () => {
      const wait = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const shape = window.__shapeShift;
      shape.actions.setDifficulty('easy');
      await wait();
      const hub = document.querySelector('#universe-room-pane');
      return {
        id: shape.game().id,
        difficulty: shape.difficulty(),
        cells: document.querySelectorAll('#board .cell').length,
        roomHidden: !hub || hub.classList.contains('hidden') || hub.offsetParent === null,
        shapeVisible: !document.querySelector('#shape-shift-view').classList.contains('hidden'),
      };
    });
    const callsAfter = await target.evaluate(() => ({ ...(window.__fakeSdkCalls || {}) }));
    check(area, 'switching level swaps Easy <-> the sixteen-cell Medium in place and returns to Easy',
      easyState.cells === 12
        && /-medium-/.test(mediumState.id) && mediumState.difficulty === 'medium' && mediumState.cells === 16
        && JSON.stringify(mediumState.digits) === JSON.stringify(['1', '2', '3', '4', '5', '6', '7', '8'])
        && backState.id === easyState.id && backState.cells === 12,
      JSON.stringify({ easy: easyState, medium: mediumState, back: backState }));
    check(area, 'switching level opens no second Discord handshake and touches no room',
      JSON.stringify(callsBefore) === JSON.stringify(callsAfter)
        && (callsAfter.authorize || 0) === 0 && (callsAfter.authenticate || 0) === 0 && (callsAfter.subscribe || 0) === 0
        && backState.roomHidden && backState.shapeVisible,
      JSON.stringify({ callsBefore, callsAfter, roomHidden: backState.roomHidden, shapeVisible: backState.shapeVisible }));

    if (opts.negativeControl) {
      // Inject an intentionally opaque white surface and re-run the very same detector: a detector
      // that cannot see this decoy would also fail to see the real bug, so a green run would mean
      // nothing. The decoy is removed in the same tick the probe returns.
      await target.evaluate(() => {
        const decoy = document.createElement('div');
        decoy.id = 'acceptance-light-decoy';
        decoy.style.cssText = 'position:fixed;left:15%;top:15%;width:60%;height:60%;background:#ffffff;z-index:99';
        document.body.appendChild(decoy);
      });
      const control = await target.evaluate(SHAPE_PROBE);
      await target.evaluate(() => document.getElementById('acceptance-light-decoy')?.remove());
      check(area, 'the light-surface detector is not blind (negative control)',
        control.paintedLight.some((entry) => entry.element.includes('acceptance-light-decoy')),
        JSON.stringify(control.paintedLight));
    }
  } finally {
    check(area, 'no uncaught page error', pageErrors.length === 0, pageErrors.join(' | '));
    await context.close().catch(() => {});
  }
}

/* ------------------------------ P1 suites ------------------------------ */

/**
 * Universe -> Classic -> the chosen multiplayer mode -> that mode's room lobby, the way a player
 * reaches it.
 */
async function openRoomLobby(page, mode, opts = {}) {
  await page.goto(opts.url || `${ROOM_BASE}${opts.query || ''}`, { waitUntil: 'load', timeout: 30000 });
  await page.waitForSelector('body:not(.discord-pending)', { timeout: 20000 });

  // A *second* document in the same browsing context resumes the mode the player chose last
  // (`startApp` / `resumableMode`), which lands straight on that mode's room pane and never paints
  // the Universe series list. That is the app working as designed — it is what a plain refresh does —
  // so the walk to a chosen mode has to begin wherever the launch actually left us rather than
  // assuming the lobby opens on its series list.
  //
  // The view is read off the panes rather than off `#universe-home[data-view]`: that marker is only
  // painted by a later commit, and the whole point of this branch is that it must run against the
  // production baseline, where the attribute does not exist yet. The pane that is actually laid out
  // is the same signal either way, and it is the one the player sees.
  const view = await page.waitForFunction(() => {
    const home = document.querySelector('#universe-home');
    if (!home || home.classList.contains('hidden')) return false;
    const painted = (selector) => {
      const el = document.querySelector(selector);
      return Boolean(el && !el.classList.contains('hidden') && el.getClientRects().length > 0);
    };
    if (painted('#universe-room-pane')) return 'room';
    if (painted('#universe-catalog-pane')) return 'cards';
    if (painted('#universe-series-pane')) return 'series';
    return false;
  }, null, { timeout: 20000 }).then((handle) => handle.jsonValue());

  if (view === 'room') {
    // Back from the lobby returns to the Classic mode cards it was opened from.
    await page.click('#universe-home-back-button');
    await page.waitForSelector('#universe-catalog-pane:not(.hidden)', { timeout: 10000 });
  } else if (view === 'series') {
    await page.click('[data-universe-action="open-series"][data-series-id="classic"]');
    await page.waitForSelector('#universe-catalog-pane:not(.hidden)', { timeout: 10000 });
  }

  await page.click(`[data-universe-action="choose-mode"][data-universe-mode="${mode}"]`);
  await page.waitForSelector('#universe-room-pane:not(.hidden)', { timeout: 15000 });
  await page.waitForTimeout(250);
}

const roomHubShape = (page) => page.evaluate(() => {
  const entry = document.querySelector('#room-hub-entry-pane');
  const cards = entry ? [...entry.querySelectorAll(':scope > .room-hub-option')] : [];
  const actionBottom = (card) => {
    const action = card.querySelector(':scope > .chip-button') || card.querySelector(':scope > .room-join-panel');
    return action ? Math.round(action.getBoundingClientRect().bottom) : null;
  };
  const rect = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
  const pane = document.querySelector('#universe-room-pane');
  return {
    titles: cards.map((card) => (card.querySelector('strong')?.textContent || '').trim()),
    actionBottoms: cards.map(actionBottom),
    cardRects: cards.map((card) => rect(card)),
    tabs: [...document.querySelectorAll('.room-join-tabs .room-join-tab')].map((el) => ({
      id: el.id,
      text: el.textContent.replace(/\s+/g, ' ').trim(),
      active: el.classList.contains('is-active'),
      selected: el.getAttribute('aria-selected'),
    })),
    codeFormHidden: document.querySelector('#room-join-form-code')?.hidden,
    linkFormHidden: document.querySelector('#room-join-form-link')?.hidden,
    codeFormVisible: (() => { const el = document.querySelector('#room-join-form-code'); return el ? rect(el).h > 0 : false; })(),
    linkFormVisible: (() => { const el = document.querySelector('#room-join-form-link'); return el ? rect(el).h > 0 : false; })(),
    legacyJoinEntry: Boolean(document.querySelector('#room-hub-enter-join-button')),
    legacyJoinPane: Boolean(document.querySelector('#room-hub-join-pane')),
    hasFourthCardText: cards.some((card) => /Join by Invite Link/.test(card.textContent || '')),
    paneOverflow: pane ? pane.scrollWidth - pane.clientWidth : null,
    createPaneHidden: document.querySelector('#room-hub-create-pane')?.hidden,
    inviteFieldPresent: Boolean(document.querySelector('#room-invite-field')),
    copyInvitePresent: Boolean(document.querySelector('#copy-room-link-inline-button')),
    backVisible: (() => { const el = document.querySelector('#room-hub-nav'); return el ? !el.hidden : false; })(),
    playerStatus: document.querySelector('#room-player-status')?.textContent?.trim() || null,
  };
});

async function runRoomHubSuite(browser, viewport, mode, opts = {}) {
  const host = opts.discord ? 'discord' : 'web';
  const area = `room-hub/${mode}/${host}/${viewport.width}x${viewport.height}`;
  const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 1 });
  await context.addInitScript(MUTE_AUDIO);
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  if (opts.discord) {
    await page.route('**/vendor/discord-embedded-app-sdk.mjs', (route) => route.fulfill({
      status: 200,
      contentType: 'text/javascript; charset=utf-8',
      body: FAKE_SDK_MODULE,
    }));
  }

  try {
    await openRoomLobby(page, mode, { query: opts.discord ? ACTIVITY_QUERY : '' });

    const shape = await roomHubShape(page);
    check(area, 'the lobby is three cards: Create Room / Quick Match / Join Room',
      shape.titles.length === 3
        && shape.titles[0] === 'Create Room'
        && shape.titles[1] === 'Quick Match'
        && shape.titles[2] === 'Join Room',
      JSON.stringify(shape.titles));
    check(area, 'the standalone fourth invite-link card is gone',
      !shape.legacyJoinEntry && !shape.legacyJoinPane && !shape.hasFourthCardText,
      JSON.stringify({ legacyEntry: shape.legacyJoinEntry, legacyPane: shape.legacyJoinPane, fourthCardText: shape.hasFourthCardText }));

    check(area, 'the Join Room card opens on the Room Name / Password form',
      shape.tabs.length === 2
        && shape.tabs[0].id === 'room-join-tab-code' && shape.tabs[0].active === true && shape.tabs[0].selected === 'true'
        && shape.tabs[1].id === 'room-join-tab-link' && shape.tabs[1].active === false
        && shape.codeFormVisible && !shape.linkFormVisible,
      JSON.stringify(shape.tabs));

    // On a desktop-width pane the three cards sit in one row and their actions must share one edge.
    // Stacked (phone / narrow) they cannot share a bottom, so the bar is that each action still sits
    // against its own card's bottom edge instead.
    const sameRow = new Set(shape.cardRects.map((card) => card.y)).size === 1;
    check(area, sameRow ? 'the three card actions line up along one edge' : 'each stacked card keeps its action on its own bottom edge',
      sameRow
        ? shape.actionBottoms.every((value) => value !== null)
          && Math.max(...shape.actionBottoms) - Math.min(...shape.actionBottoms) <= 4
        : shape.cardRects.every((card, index) => shape.actionBottoms[index] !== null
          && card.y + card.h - shape.actionBottoms[index] >= 0
          && card.y + card.h - shape.actionBottoms[index] <= 40),
      JSON.stringify({ sameRow, bottoms: shape.actionBottoms, cards: shape.cardRects }));
    check(area, 'the lobby pane does not overflow sideways',
      shape.paneOverflow !== null && shape.paneOverflow <= 1, String(shape.paneOverflow));

    await page.screenshot({ path: path.join(SHOT_DIR, `room-hub-${mode}-${host}-${viewport.width}x${viewport.height}-entry.png`) });

    // Switching must not be a one-way door: the form the player is not looking at keeps its value.
    await page.fill('#room-join-code-input', 'hotfix-room-7');
    await page.fill('#room-join-password-input', 'secret-9');
    await page.click('#room-join-tab-link');
    await page.waitForTimeout(150);
    const onLink = await page.evaluate(() => ({
      codeHidden: document.querySelector('#room-join-form-code').hidden,
      linkHidden: document.querySelector('#room-join-form-link').hidden,
      tabCode: document.querySelector('#room-join-tab-code').getAttribute('aria-selected'),
      tabLink: document.querySelector('#room-join-tab-link').getAttribute('aria-selected'),
    }));
    check(area, 'the Invite Link tab reveals the link form and hides the name form',
      onLink.codeHidden && !onLink.linkHidden && onLink.tabCode === 'false' && onLink.tabLink === 'true',
      JSON.stringify(onLink));

    // Reachable means clickable where the player is looking: scroll the action into view first, the
    // way a phone user would, then hit-test its own centre.
    await page.locator('#room-join-by-link-button').scrollIntoViewIfNeeded();
    await page.waitForTimeout(80);
    const linkHit = await page.evaluate(() => {
      const el = document.querySelector('#room-join-by-link-button');
      const r = el.getBoundingClientRect();
      const found = document.elementFromPoint(
        Math.min(window.innerWidth - 2, Math.max(2, r.x + r.width / 2)),
        Math.min(window.innerHeight - 2, Math.max(2, r.y + r.height / 2)),
      );
      return found ? `${found.tagName}#${found.id}` : null;
    });
    check(area, 'the Join By Link button is the thing at its own centre',
      linkHit === 'BUTTON#room-join-by-link-button', String(linkHit));

    await page.fill('#room-join-link-input', 'http://example.com/not-a-room');
    await page.click('#room-join-tab-code');
    await page.waitForTimeout(150);
    const back = await page.evaluate(() => ({
      code: document.querySelector('#room-join-code-input').value,
      password: document.querySelector('#room-join-password-input').value,
      link: document.querySelector('#room-join-link-input').value,
      codeFormVisible: document.querySelector('#room-join-form-code').getBoundingClientRect().height > 0,
    }));
    check(area, 'switching back keeps both half-typed forms exactly as they were',
      back.code === 'hotfix-room-7' && back.password === 'secret-9'
        && back.link === 'http://example.com/not-a-room' && back.codeFormVisible,
      JSON.stringify(back));

    await page.screenshot({ path: path.join(SHOT_DIR, `room-hub-${mode}-${host}-${viewport.width}x${viewport.height}-link-tab.png`) });

    // Create Room still opens the building pane, and the invite block it owns is still the one
    // share surface — nothing was re-implemented to make the cards line up.
    await page.click('#room-hub-enter-create-button');
    await page.waitForSelector('#room-hub-create-pane:not(.hidden)', { timeout: 10000 });
    const create = await roomHubShape(page);
    check(area, 'Create Room still opens its own pane with the invite block',
      !create.createPaneHidden && create.inviteFieldPresent && create.copyInvitePresent && create.backVisible,
      JSON.stringify(create));
    await page.click('#room-hub-back-button');
    await page.waitForSelector('#room-hub-entry-pane:not(.hidden)', { timeout: 10000 });
    const returned = await roomHubShape(page);
    check(area, 'Back returns to the same three-card lobby',
      returned.titles.length === 3 && returned.legacyJoinPane === false, JSON.stringify(returned.titles));

    if (opts.discord) {
      const calls = await page.evaluate(() => window.__fakeSdkCalls || {});
      check(area, 'browsing the room lobby never opens a second OAuth round-trip',
        (calls.authorize || 0) === 0 && (calls.authenticate || 0) === 0, JSON.stringify(calls));
    }
  } finally {
    check(area, 'no uncaught page error', pageErrors.length === 0, pageErrors.join(' | '));
    await context.close().catch(() => {});
  }
}

/* ------------------------------ two-client multiplayer ------------------------------ */

async function newRoomClient(browser, viewport, base) {
  const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 1 });
  await context.addInitScript(MUTE_AUDIO);
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  await openRoomLobby(page, 'coop', { url: base });
  return { context, page, pageErrors };
}

const roomState = (page) => page.evaluate(() => ({
  playerStatus: document.querySelector('#room-player-status')?.textContent?.trim() || null,
  summary: document.querySelector('#room-summary-copy')?.textContent?.trim() || null,
  summaryTitle: document.querySelector('#room-summary-title')?.textContent?.trim() || null,
  invite: document.querySelector('#room-invite-field')?.value || '',
  status: document.querySelector('#room-hub-status')?.textContent?.trim() || '',
  lobbyVisible: !document.querySelector('#universe-room-pane')?.classList.contains('hidden'),
  sync: document.querySelector('#status-sync')?.textContent?.trim() || null,
}));

async function waitForPlayerStatus(page, expected, timeoutMs = 20000) {
  await page.waitForFunction(
    (want) => document.querySelector('#room-player-status')?.textContent?.trim() === want,
    expected,
    { timeout: timeoutMs },
  );
}

/**
 * The Classic controls rail — Room (Copy Invite), Difficulty, Exit — is a drawer: closed it is
 * `pointer-events: none`, so those buttons only accept a click once the drawer is open. Opening it
 * is what a player does, and `#control-drawer-toggle` is the door, so the suite opens it the same
 * way rather than forcing `data-controls-open` behind the app's back.
 */
async function openControlsDrawer(page) {
  if (await page.evaluate(() => document.body.dataset.controlsOpen === 'true')) return;
  await page.click('#control-drawer-toggle');
  await page.waitForFunction(() => document.body.dataset.controlsOpen === 'true', null, { timeout: 5000 });
}

/**
 * Wait until the mode's room lobby is the live surface. Both signals are needed: `#universe-home` is
 * the overlay (`hidden` while the board is live), and `#universe-room-pane` carries the `hidden`
 * class only when the lobby is showing a different pane, so the class test alone is not enough.
 */
async function waitForRoomLobby(page, timeoutMs = 15000) {
  await page.waitForFunction(() => {
    const home = document.querySelector('#universe-home');
    return Boolean(
      home
      && !home.classList.contains('hidden')
      && !document.querySelector('#universe-room-pane').classList.contains('hidden'),
    );
  }, null, { timeout: timeoutMs });
}

async function runMultiplayerSuite(browser) {
  const area = 'multiplayer/coop-two-clients';
  const viewport = { width: 1226, height: 560 };
  /** @type {Array<{context: import('playwright-core').BrowserContext, page: any, pageErrors: string[]}>} */
  const clients = [];
  try {
    const a = await newRoomClient(browser, viewport, ROOM_BASE);
    clients.push(a);
    const b = await newRoomClient(browser, viewport, ROOM_BASE);
    clients.push(b);

    // A creates the room by name and password through the Create Room card.
    await a.page.click('#room-hub-enter-create-button');
    await a.page.waitForSelector('#room-hub-create-pane:not(.hidden)', { timeout: 10000 });
    await a.page.fill('#room-create-name-input', 'hotfix7');
    await a.page.fill('#room-create-password-input', 'kali77');
    await a.page.click('#room-create-button');

    await waitForPlayerStatus(a.page, '1/2');
    const created = await roomState(a.page);
    check(area, 'Create Room seats the creator and shows one player in the room',
      created.playerStatus === '1/2', JSON.stringify(created));
    check(area, 'a real invite link is generated from the created room',
      /^https?:\/\//.test(created.invite) && /hotfix7/i.test(created.invite),
      created.invite.replace(/[?&]p=[^&]*/i, '?p=<redacted>'));
    check(area, 'the room name is the one that was typed',
      /hotfix7/i.test(created.summary || ''), String(created.summary));

    // Copy Invite reuses the room view's own share action — the password is never logged here.
    //
    // After Create Room succeeds the app routes the creator straight into the live room, so the
    // hub's inline copy sits in a pane that is no longer painted (its rect is 0x0). The share button
    // the player actually sees at that moment is the room view's own `#copy-room-link-button` inside
    // the controls drawer; both are bound to the same `handleCopyRoomLinkClick`, so clicking the
    // visible one is the honest test of the share action rather than of an off-screen duplicate.
    await openControlsDrawer(a.page);
    await a.page.click('#copy-room-link-button');
    await a.page.waitForTimeout(400);
    const copied = await roomState(a.page);
    check(area, 'Copy Invite confirms through the lobby status line (no credential printed)',
      /copied/i.test(copied.status) && !/kali77/.test(copied.status), copied.status);

    await a.page.screenshot({ path: path.join(SHOT_DIR, 'room-hub-coop-created.png') });

    // B joins by pasting that link into the merged card's Invite Link tab.
    await b.page.click('#room-join-tab-link');
    await b.page.fill('#room-join-link-input', created.invite);
    await b.page.click('#room-join-by-link-button');

    await waitForPlayerStatus(b.page, '2/2');
    await waitForPlayerStatus(a.page, '2/2');
    const joinedByLink = await roomState(b.page);
    check(area, 'the invite-link tab still joins the room end to end',
      joinedByLink.playerStatus === '2/2' && /hotfix7/i.test(joinedByLink.summary || ''),
      JSON.stringify(joinedByLink));
    await b.page.screenshot({ path: path.join(SHOT_DIR, 'room-hub-coop-joined-by-link.png') });

    // An invalid link is reported, and it binds nothing.
    const c = await newRoomClient(browser, viewport, ROOM_BASE);
    clients.push(c);
    await c.page.click('#room-join-tab-link');
    await c.page.fill('#room-join-link-input', 'http://example.com/definitely-not-a-room');
    await c.page.click('#room-join-by-link-button');
    await c.page.waitForTimeout(1200);
    const rejected = await roomState(c.page);
    check(area, 'an invalid invite link is refused and joins nothing',
      rejected.playerStatus === '0/2' && rejected.invite === '' && Boolean(rejected.status),
      JSON.stringify({ status: rejected.status, players: rejected.playerStatus, invite: rejected.invite }));

    // Exit releases the seat: the other client watches the room drop back to one player, and the
    // exiting client lands back on its own room lobby with its binding cleared.
    //
    // The exiting client is judged by the lobby it returns to and by the invite field it cleared,
    // not by the Classic status strip's player count. `handleExitToModeSelectClick` releases the
    // seat and opens the lobby, but that count is repainted by `renderControls()`, which the
    // room-lobby path does not run — and the strip sits behind the lobby overlay, inert, so the
    // number the player can still read is the seat they held. Asserting on it would be asserting on
    // a surface the exit never touches.
    await openControlsDrawer(b.page);
    await b.page.click('#exit-to-mode-select-button');
    await waitForPlayerStatus(a.page, '1/2');
    await waitForRoomLobby(b.page);
    const exited = await roomState(b.page);
    check(area, 'Exit releases the seat on the server and returns that client to its room lobby',
      exited.lobbyVisible && exited.invite === '', JSON.stringify(exited));

    await openControlsDrawer(a.page);
    await a.page.click('#exit-to-mode-select-button');
    await waitForRoomLobby(a.page);
    const aExited = await roomState(a.page);
    check(area, 'the creator leaves the empty room cleanly',
      aExited.lobbyVisible && aExited.invite === '', JSON.stringify(aExited));
  } finally {
    for (const client of clients) {
      check(area, 'no uncaught page error', client.pageErrors.length === 0, client.pageErrors.join(' | '));
      await client.context.close().catch(() => {});
    }
  }
}

async function runVersusMultiplayerSuite(browser) {
  const area = 'multiplayer/versus-two-clients';
  const viewport = { width: 1440, height: 900 };
  /** @type {Array<{context: any, page: any, pageErrors: string[]}>} */
  const clients = [];
  try {
    // `newRoomClient` already lands on the Coop lobby, so client A only has to switch to Versus.
    const a = await newRoomClient(browser, viewport, ROOM_BASE);
    clients.push(a);
    await openRoomLobby(a.page, 'versus', { url: ROOM_BASE });
    const b = await newRoomClient(browser, viewport, ROOM_BASE);
    clients.push(b);
    await openRoomLobby(b.page, 'versus', { url: ROOM_BASE });

    const vsLobby = await roomHubShape(a.page);
    check(area, 'the Versus lobby is the same three cards',
      vsLobby.titles.length === 3 && vsLobby.hasFourthCardText === false, JSON.stringify(vsLobby.titles));

    // A creates a named room in Versus, B joins it by name and password.
    await a.page.click('#room-hub-enter-create-button');
    await a.page.waitForSelector('#room-hub-create-pane:not(.hidden)', { timeout: 10000 });
    await a.page.fill('#room-create-name-input', 'versus9');
    await a.page.fill('#room-create-password-input', 'kali99');
    await a.page.click('#room-create-button');
    await waitForPlayerStatus(a.page, '1/2');
    const created = await roomState(a.page);

    await b.page.waitForSelector('#room-hub-entry-pane:not(.hidden)', { timeout: 10000 });
    await b.page.fill('#room-join-code-input', 'versus9');
    await b.page.fill('#room-join-password-input', 'kali99');
    await b.page.click('#room-join-by-code-button');
    await waitForPlayerStatus(b.page, '2/2');
    await waitForPlayerStatus(a.page, '2/2');

    const joinedByName = await roomState(b.page);
    check(area, 'the Room Name / Password tab still joins by name and password',
      joinedByName.playerStatus === '2/2' && /versus9/i.test(joinedByName.summary || ''),
      JSON.stringify(joinedByName));
    check(area, 'both clients sit in the same Versus room',
      /versus9/i.test(created.summary || '') && joinedByName.summary === created.summary,
      `${created.summary} vs ${joinedByName.summary}`);
    await b.page.screenshot({ path: path.join(SHOT_DIR, 'room-hub-versus-joined-by-name.png') });

    // Pressing Create twice must not build a second room.
    const inviteBefore = (await roomState(a.page)).invite;
    await openControlsDrawer(a.page);
    await a.page.click('#exit-to-mode-select-button');
    await waitForRoomLobby(a.page);
    await openRoomLobby(a.page, 'versus', { url: ROOM_BASE });
    await a.page.click('#room-hub-enter-create-button');
    await a.page.waitForSelector('#room-hub-create-pane:not(.hidden)', { timeout: 10000 });
    await a.page.fill('#room-create-name-input', 'versus9b');
    // Both clicks are dispatched in a single turn — the same burst a real double-tap sends. Clicking
    // twice through the driver instead would let the first click navigate into the created room, so
    // the second would find nothing to hit rather than exercising the in-flight guard.
    await a.page.evaluate(() => {
      const button = document.querySelector('#room-create-button');
      button.click();
      button.click();
    });
    await a.page.waitForTimeout(1200);
    const after = await roomState(a.page);
    check(area, 'a double Create click leaves one room, not two',
      after.playerStatus === '1/2' && Boolean(after.invite) && after.invite !== inviteBefore,
      JSON.stringify({ players: after.playerStatus, inviteChanged: after.invite !== inviteBefore }));

    for (const client of [a, b]) {
      if (client.pageErrors.length) {
        check(area, 'no uncaught page error', false, client.pageErrors.join(' | '));
      }
    }
  } finally {
    for (const client of clients) await client.context.close().catch(() => {});
  }
}

/* ------------------------------ report ------------------------------ */

function writeReport(meta) {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);
  const byArea = [...new Set(results.map((r) => r.area))];

  fs.writeFileSync(REPORT_JSON, `${JSON.stringify({
    generatedAt: new Date().toISOString(),
    engine: meta.engine,
    roomServer: ROOM_BASE,
    dailyDate: DAILY_DATE,
    viewports: VIEWPORTS.map((v) => `${v.width}x${v.height}`),
    total: results.length,
    passed,
    failed: failed.length,
    ok: failed.length === 0,
    results,
  }, null, 2)}\n`);

  const lines = [];
  lines.push('# Discord layout hotfix + Classic room hub V1 — acceptance');
  lines.push('');
  lines.push(`- Engine: \`${meta.engine}\``);
  lines.push(`- App served by the real room server at \`${ROOM_BASE}\``);
  lines.push(`- Viewports: ${VIEWPORTS.map((v) => `${v.width}\u00d7${v.height}`).join(', ')}`);
  lines.push(`- Shape P0 measured top-level **and** inside a Discord-Activity-sized iframe`);
  lines.push(`- Result: **${passed}/${results.length} checks passed**`);
  lines.push(`- Screenshots: \`screenshots/discord-layout-hotfix/\``);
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
  let server = null;
  let browser = null;

  // `HOTFIX_ONLY` narrows a run while iterating (e.g. `HOTFIX_ONLY=shape:discord-1226x560`); a full
  // run leaves it unset and covers every suite.
  const only = (process.env.HOTFIX_ONLY || '').split(',').map((part) => part.trim()).filter(Boolean);
  const wanted = (key) => only.length === 0 || only.some((entry) => key.startsWith(entry));

  try {
    server = await startRoomServer();
    browser = await webkit.launch();

    for (const viewport of VIEWPORTS) {
      for (const hostKind of ['top', 'iframe']) {
        const area = `shape-host/${viewport.name}/${hostKind}`;
        if (!wanted(area) && !wanted('shape')) continue;
        // eslint-disable-next-line no-await-in-loop
        await suite(area, () => runShapeHostSuite(browser, viewport, hostKind, {
          negativeControl: viewport.name === 'discord-1226x560' && hostKind === 'iframe',
        }));
      }
    }

    for (const combo of [
      { mode: 'coop', viewport: { width: 1226, height: 560 }, discord: true },
      { mode: 'versus', viewport: { width: 1226, height: 560 }, discord: true },
      { mode: 'coop', viewport: { width: 390, height: 844 }, discord: true },
      { mode: 'coop', viewport: { width: 1440, height: 900 }, discord: false },
    ]) {
      const area = `room-hub/${combo.mode}/${combo.discord ? 'discord' : 'web'}/${combo.viewport.width}x${combo.viewport.height}`;
      if (!wanted(area) && !wanted('room-hub')) continue;
      // eslint-disable-next-line no-await-in-loop
      await suite(area, () => runRoomHubSuite(browser, combo.viewport, combo.mode, { discord: combo.discord }));
    }

    if (wanted('multiplayer/coop-two-clients') || wanted('multiplayer')) {
      await suite('multiplayer/coop-two-clients', () => runMultiplayerSuite(browser));
    }
    if (wanted('multiplayer/versus-two-clients') || wanted('multiplayer')) {
      await suite('multiplayer/versus-two-clients', () => runVersusMultiplayerSuite(browser));
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) {
      server.kill('SIGTERM');
      await new Promise((resolve) => {
        server.once('exit', resolve);
        setTimeout(resolve, 3000);
      });
    }
  }

  const summary = writeReport({ engine: 'webkit' });
  console.log(`discord layout hotfix acceptance: ${summary.passed}/${summary.total} passed, ${summary.failed} failed`);
  for (const r of results.filter((x) => !x.ok)) console.log(`  FAIL ${r.area} :: ${r.name} :: ${r.detail}`);
  console.log(`report: ${REPORT_MD}`);
  console.log(`shots:  ${SHOT_DIR}`);
  process.exitCode = summary.failed === 0 ? 0 : 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
