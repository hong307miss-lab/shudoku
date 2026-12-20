#!/usr/bin/env node
'use strict';

/**
 * Shape Shift - Easy : browser acceptance.
 *
 * Opens the playable prototype in a real engine (WebKit) over a throwaway static server and checks
 * the things a headless DOM cannot: layout at the five required viewports, no horizontal overflow,
 * every control actually hittable, real clicking on the butterfly (before and after the fold
 * animation), and that the whole OPEN / FOLD switch is presentation-only.
 *
 * It also plays a full game through the UI: given cells are locked, entry / notes / undo / erase /
 * restart work, a correct board is recognised, a wrong board is not, and a reload restores the
 * saved position. Round 5.3 adds the in-page difficulty switch: Easy plays, and the three future
 * levels are present but disabled and provably inert.
 *
 * Playwright is not a dependency of this repository, so point NODE_PATH at an install:
 *   NODE_PATH="$(npm root -g)" node shape-sudoku/shape-shift-easy/ui/browser-acceptance.cjs
 * (Chromium is unavailable in this sandbox, so the run uses webkit.)
 *
 * Writes screenshots to screenshots/shape-shift-easy-ui/ and a report to
 * shape-sudoku/shape-shift-easy/reports/browser-acceptance.{md,json}.
 */

const assert = require('node:assert');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const UI_DIR = __dirname;
// Defaults keep the historical in-repo locations; the env overrides let a sandboxed run
// redirect the artefacts to a writable directory without touching the repo layout.
const SHOT_DIR = path.resolve(process.env.SHAPE_SHIFT_SHOT_DIR || path.join(__dirname, '../../../screenshots/shape-shift-easy-ui'));
const REPORT_DIR = path.resolve(process.env.SHAPE_SHIFT_REPORT_DIR || path.join(__dirname, '../reports'));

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
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

const VIEWPORTS = [
  { name: 'desktop-1440x900', width: 1440, height: 900, shots: true },
  { name: 'laptop-1280x720', width: 1280, height: 720, shots: true },
  { name: 'discord-1226x560', width: 1226, height: 560, shots: true },
  { name: 'mini-1000x520', width: 1000, height: 520, shots: true },
  { name: 'phone-390x844', width: 390, height: 844, shots: true },
  { name: 'phone-360x800', width: 360, height: 800, shots: true },
];

const CONTROLS = [
  '#openBtn', '#foldBtn', '#notesBtn', '#eraseBtn', '#undoBtn', '#hintBtn',
  '#restartBtn', '#rulesBtn', '#soundBtn', '#numpad button[data-digit="1"]', '#numpad button[data-digit="6"]',
  '#padErase',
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

/** A suite must never abort the run: any throw becomes one failed check. */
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
    const file = path.join(UI_DIR, rel);
    if (!file.startsWith(UI_DIR)) { res.writeHead(403); res.end('forbidden'); return; }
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

async function openGame(browser, base, viewport, extra = {}) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: 1,
    ...extra,
  });
  await context.addInitScript(MUTE_AUDIO);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(String(err)));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`console: ${msg.text()}`); });
  await page.goto(base, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__shapeShift && window.__shapeShift.game(), null, { timeout: 15000 });
  return { context, page, errors };
}

// V3 gating: `?date=` and `?regrade=` are only honoured behind `?debug=1`, and the default surface is
// already the season one once the season start date has passed. To keep the shipped-surface suites
// deterministic, legacy-era suites open and navigate with the explicit `debug=1&regrade=legacy` gate.
// `withQuery` merges parameters into an existing URL (a null value removes the parameter) so a gate
// survives in-suite navigation.
function withQuery(url, params) {
  const u = new URL(url);
  for (const [k, v] of Object.entries(params)) {
    if (v === null) u.searchParams.delete(k); else u.searchParams.set(k, v);
  }
  return u.href;
}
const LEGACY_GATE = { debug: '1', regrade: 'legacy' };
const SEASON_GATE = { debug: '1', regrade: 'season' };

const state = (page) => page.evaluate(() => {
  const g = window.__shapeShift.game();
  return { id: g.id, dateKey: g.dateKey, foldView: g.foldView, selected: g.selected, completed: g.completed, values: { ...g.values }, givens: { ...g.givens }, history: g.history.length, mode: g.mode, notes: JSON.parse(JSON.stringify(g.notes)) };
});

const faceRect = (page, id) => page.evaluate((cellId) => {
  const r = window.__shapeShift.image.cellRect(cellId);
  return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 };
}, id);

async function overflow(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const body = document.body;
    return {
      winWidth: window.innerWidth,
      docScrollWidth: doc.scrollWidth,
      bodyScrollWidth: body.scrollWidth,
      docScrollHeight: doc.scrollHeight,
      winHeight: window.innerHeight,
    };
  });
}

async function hitTest(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return { ok: false, reason: 'missing' };
    el.scrollIntoView({ block: 'center', inline: 'center' });
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return { ok: false, reason: `zero-size ${r.width}x${r.height}` };
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const top = document.elementFromPoint(cx, cy);
    const reachable = Boolean(top) && (top === el || el.contains(top));
    const inView = r.top >= -1 && r.left >= -1 && r.bottom <= window.innerHeight + 1 && r.right <= window.innerWidth + 1;
    return { ok: reachable && inView, reason: reachable ? (inView ? 'ok' : 'scrolled-out-of-view') : 'covered', rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } };
  }, selector);
}

async function canScroll(page) {
  return page.evaluate(async () => {
    const doc = document.documentElement;
    const fits = doc.scrollHeight <= doc.clientHeight + 1;
    window.scrollTo(0, 999999);
    await new Promise((r) => requestAnimationFrame(r));
    const reached = Math.round(window.scrollY);
    window.scrollTo(0, 0);
    return { fits, reached, scrollHeight: doc.scrollHeight, clientHeight: doc.clientHeight };
  });
}

/* ------------------------------ suites ------------------------------ */

async function runLayoutSuite(page, viewport, base) {
  const area = `layout/${viewport.name}`;
  const o = await overflow(page);
  check(area, 'no horizontal overflow', o.docScrollWidth <= o.winWidth + 1 && o.bodyScrollWidth <= o.winWidth + 1,
    `doc=${o.docScrollWidth} body=${o.bodyScrollWidth} window=${o.winWidth}`);

  const scroll = await canScroll(page);
  check(area, 'content reachable (fits or scrolls)', scroll.fits || scroll.reached > 0,
    `fits=${scroll.fits} scrolledTo=${scroll.reached} scrollHeight=${scroll.scrollHeight} clientHeight=${scroll.clientHeight}`);

  for (const sel of CONTROLS) {
    const hit = await hitTest(page, sel);
    check(area, `hittable ${sel}`, hit.ok, hit.reason);
  }

  // Round 5.3: the difficulty switch has to be visible and reachable at every required viewport, so a
  // player on a phone or in the short Discord frame can read the level bar and still pick a level.
  // All four levels ship and are enabled, so every control must lay out and be on screen.
  for (const id of ['easy', 'medium', 'hard', 'hell']) {
    const hit = await hitTest(page, `#difficultySwitch .difficulty-option[data-difficulty="${id}"]`);
    check(area, `difficulty option ${id} hittable`, hit.ok, hit.reason);
  }

  const good = results.filter((r) => r.area === area && r.ok).length;
  const total = results.filter((r) => r.area === area).length;
  if (viewport.shots) {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(SHOT_DIR, `${viewport.name}.png`) });
    await page.screenshot({ path: path.join(SHOT_DIR, `${viewport.name}-full.png`), fullPage: true });
  }
  return { good, total };
}

async function runFoldSuite(page, label, shotName) {
  const area = `fold/${label}`;
  // Start from a clean puzzle and a fresh guide flag, so the one-off explanation is observable.
  await page.evaluate(() => {
    window.localStorage.removeItem('shapeshift-easy:fold-guide');
    window.__shapeShift.actions.restart();
    window.__shapeShift.actions.setFold('open');
  });
  await page.waitForTimeout(120);

  const openState = await state(page);
  const openL1 = await faceRect(page, 'L1');
  const openR1 = await faceRect(page, 'R1');

  await page.evaluate(() => window.__shapeShift.actions.setFold('fold'));
  await page.waitForFunction(() => document.getElementById('board').classList.contains('is-fold'));
  await page.waitForTimeout(900); // the wing transition is 620ms

  const foldState = await state(page);
  const foldL1 = await faceRect(page, 'L1');
  const foldR1 = await faceRect(page, 'R1');

  // Thresholds are relative to the rendered cell width so they hold on a 390px phone as well as a
  // 1440px desktop: the fold shift is 112 SVG units against an 88-unit cell face.
  const unit = openL1.w;
  const shiftL = foldL1.cx - openL1.cx;
  const shiftR = openR1.cx - foldR1.cx;
  const gapOpen = openR1.cx - openL1.cx;
  const gapFold = foldR1.cx - foldL1.cx;

  check(area, 'left wing folds toward the body', shiftL > 0.25 * unit, `shift=${shiftL.toFixed(1)} cell=${unit.toFixed(1)}`);
  check(area, 'right wing folds toward the body', shiftR > 0.25 * unit, `shift=${shiftR.toFixed(1)} cell=${unit.toFixed(1)}`);
  check(area, 'fold brings L1 and R1 closer', gapOpen - gapFold > 0.5 * unit,
    `open gap=${gapOpen.toFixed(1)} fold gap=${gapFold.toFixed(1)}`);
  check(area, 'fold keeps the cells readable (no full overlap)', foldR1.x > foldL1.x + foldL1.w - 4,
    `L1 right=${(foldL1.x + foldL1.w).toFixed(1)} R1 left=${foldR1.x.toFixed(1)}`);

  // the fold workspace is the on-screen statement of the six mirror pairs, and every pair is a card
  // the player can type into: two real cells of the one game, plus the sum they must reach.
  const strip = await page.evaluate(() => {
    const node = document.getElementById('foldStrip');
    const pairs = Array.from(document.querySelectorAll('#foldPairs .fold-pair'));
    const s = node.getBoundingClientRect();
    const w = document.querySelector('.board-wrap').getBoundingClientRect();
    return {
      hidden: node.hidden,
      display: getComputedStyle(node).display,
      pairs: pairs.length,
      sums: pairs.map((p) => {
        const n = p.querySelector('.fold-pair-sum');
        return n ? n.textContent.replace(/\s+/g, ' ').trim() : '';
      }),
      slots: pairs.map((p) => Array.from(p.querySelectorAll('.fold-slot[data-cell]')).map((n) => n.dataset.cell)),
      stripTop: s.top,
      boardBottom: w.bottom,
    };
  });
  check(area, 'fold workspace appears with six mirror pairs',
    !strip.hidden && strip.display !== 'none' && strip.pairs === 6,
    `hidden=${strip.hidden} display=${strip.display} pairs=${strip.pairs}`);
  check(area, 'every folded pair states its sum', strip.sums.length === 6 && strip.sums.every((t) => t.includes('=')),
    strip.sums.join(' | '));
  check(area, 'every pair holds exactly two editable slots',
    strip.slots.length === 6 && strip.slots.every((ids) => ids.length === 2), JSON.stringify(strip.slots));
  const slotIds = strip.slots.flat();
  check(area, 'the twelve slots cover every cell exactly once',
    slotIds.length === 12 && new Set(slotIds).size === 12, slotIds.join(','));
  const pairLinked = await page.evaluate((pairs) => {
    const S = window.__shapeShift.engine.ShapeShift;
    return pairs.every(([l, r]) => S.wingOf(l) === 'left' && S.mirrorOf(l) === r);
  }, strip.slots);
  check(area, 'each pair links a left cell to its mirror', pairLinked, JSON.stringify(strip.slots));
  check(area, 'the pair workspace sits below the butterfly, never over its body',
    strip.stripTop >= strip.boardBottom - 1,
    `stripTop=${strip.stripTop.toFixed(1)} boardBottom=${strip.boardBottom.toFixed(1)}`);

  // the fold explains itself once, and can be dismissed and recalled
  const guide = await page.evaluate(() => {
    const g = document.getElementById('foldGuide');
    return { hidden: g.hidden, text: g.textContent.replace(/\s+/g, ' ').trim() };
  });
  check(area, 'the first fold explains the pairing',
    !guide.hidden && /pair/i.test(guide.text) && /7/.test(guide.text), guide.text.slice(0, 90));
  await page.click('#foldGuideClose');
  const dismissed = await page.evaluate(() => ({
    hidden: document.getElementById('foldGuide').hidden,
    stored: window.localStorage.getItem('shapeshift-easy:fold-guide'),
  }));
  check(area, 'dismissing the explanation remembers the choice',
    dismissed.hidden && dismissed.stored === '1', JSON.stringify(dismissed));
  await page.evaluate(() => window.__shapeShift.actions.setFold('open'));
  await page.waitForTimeout(700);
  await page.evaluate(() => window.__shapeShift.actions.setFold('fold'));
  await page.waitForTimeout(700);
  const guideAgain = await page.evaluate(() => document.getElementById('foldGuide').hidden);
  check(area, 'the explanation does not return on later folds', guideAgain === true, `hidden=${guideAgain}`);
  await page.click('#foldGuideBtn');
  const recalled = await page.evaluate(() => document.getElementById('foldGuide').hidden);
  check(area, 'the explanation can be recalled on demand', recalled === false, `hidden=${recalled}`);
  await page.click('#foldGuideClose');

  // one state, two views: a folded slot *is* its cell
  const editableA = await page.evaluate(() => {
    const g = window.__shapeShift.game();
    return window.__shapeShift.engine.ShapeShift.CELL_IDS.find((c) => g.givens[c] == null);
  });
  const mirrorA = await page.evaluate((id) => window.__shapeShift.engine.ShapeShift.mirrorOf(id), editableA);
  await page.click(`.fold-slot[data-cell="${editableA}"]`);
  const picked = await page.evaluate((id) => {
    const onBoard = Array.from(document.querySelectorAll('#board .cell[data-cell]'));
    const slot = Array.from(document.querySelectorAll('#foldPairs .fold-slot[data-cell]')).find((n) => n.dataset.cell === id);
    return {
      selected: window.__shapeShift.game().selected,
      boardSelected: onBoard.filter((n) => n.classList.contains('selected')).map((n) => n.dataset.cell),
      boardPartner: onBoard.filter((n) => n.classList.contains('partner')).map((n) => n.dataset.cell),
      slotClass: slot ? slot.className : '',
    };
  }, editableA);
  check(area, 'clicking a folded slot selects that cell', picked.selected === editableA, String(picked.selected));
  check(area, 'the board marks the same cell as selected',
    picked.boardSelected.includes(editableA), JSON.stringify(picked.boardSelected));
  check(area, 'the board marks the mirror partner',
    picked.boardPartner.includes(mirrorA), JSON.stringify(picked.boardPartner));
  check(area, 'the folded slot shows as active', String(picked.slotClass).includes('active'), picked.slotClass);

  // typing on the number pad while a folded slot is selected fills the cell in both views
  await page.click('#numpad button[data-digit="5"]');
  const typed = await page.evaluate((id) => {
    const g = window.__shapeShift.game();
    const slot = Array.from(document.querySelectorAll('#foldPairs .fold-slot[data-cell]')).find((n) => n.dataset.cell === id);
    return { value: g.values[id], slotText: slot ? slot.textContent.replace(/\s+/g, ' ').trim() : '' };
  }, editableA);
  check(area, 'a digit entered on a folded slot fills the cell', typed.value === 5, `value=${typed.value}`);
  check(area, 'the folded slot shows the entered digit', /(^|\D)5(\D|$)/.test(typed.slotText), typed.slotText);

  await page.click('#undoBtn');
  const undone = await page.evaluate((id) => window.__shapeShift.game().values[id], editableA);
  check(area, 'undo works from the folded workspace', undone == null, `value=${undone}`);

  await page.click(`.fold-slot[data-cell="${editableA}"]`);
  await page.click('#notesBtn');
  await page.click('#numpad button[data-digit="3"]');
  const noted = await page.evaluate((id) => {
    const g = window.__shapeShift.game();
    const slot = Array.from(document.querySelectorAll('#foldPairs .fold-slot[data-cell]')).find((n) => n.dataset.cell === id);
    return { notes: (g.notes[id] || []).slice(), slotText: slot ? slot.textContent.replace(/\s+/g, ' ').trim() : '' };
  }, editableA);
  check(area, 'notes can be made from a folded slot', noted.notes.includes(3), JSON.stringify(noted.notes));
  check(area, 'the folded slot mirrors the note', /(^|\D)3(\D|$)/.test(noted.slotText), noted.slotText);
  await page.click('#notesBtn');
  await page.click('#eraseBtn');
  const erasedNotes = await page.evaluate((id) => (window.__shapeShift.game().notes[id] || []).length, editableA);
  check(area, 'erase works from the folded workspace', erasedNotes === 0, `notes=${erasedNotes}`);

  // a clue slot is locked exactly like the board
  const givenId = await page.evaluate(() => {
    const g = window.__shapeShift.game();
    return window.__shapeShift.engine.ShapeShift.CELL_IDS.find((c) => g.givens[c] != null) || null;
  });
  if (givenId) {
    await page.click(`.fold-slot[data-cell="${givenId}"]`);
    await page.click('#numpad button[data-digit="1"]');
    const clue = await page.evaluate((id) => {
      const g = window.__shapeShift.game();
      return { value: g.values[id], given: g.givens[id] };
    }, givenId);
    check(area, 'a clue slot cannot be overwritten', clue.value === clue.given,
      `value=${clue.value} clue=${clue.given}`);
  }

  check(area, 'fold view flag set', foldState.foldView === 'fold', foldState.foldView);
  check(area, 'switching view keeps every entry', JSON.stringify(foldState.values) === JSON.stringify(openState.values));
  check(area, 'switching view keeps every clue', JSON.stringify(foldState.givens) === JSON.stringify(openState.givens));
  check(area, 'switching view keeps the puzzle id', foldState.id === openState.id, foldState.id);

  // click hit-testing against the folded geometry, using real pointer events. The workspace checks
  // above scroll the page down (the number pad and the pair cards sit below the board), so the
  // butterfly is scrolled back into view and the rects are read again before their pixels are hit.
  await page.evaluate(() => document.querySelector('.board-wrap').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(80);
  const foldL1Now = await faceRect(page, 'L1');
  const foldR1Now = await faceRect(page, 'R1');
  await page.mouse.click(foldL1Now.cx, foldL1Now.cy);
  const afterL1 = await state(page);
  check(area, 'clicking folded L1 selects L1', afterL1.selected === 'L1', afterL1.selected);

  await page.mouse.click(foldR1Now.cx, foldR1Now.cy);
  const afterR1 = await state(page);
  check(area, 'clicking folded R1 selects R1', afterR1.selected === 'R1', afterR1.selected);

  // and the same clicks must still work back in OPEN, at the *unshifted* positions
  await page.evaluate(() => window.__shapeShift.actions.setFold('open'));
  await page.waitForTimeout(900);
  const backL1 = await faceRect(page, 'L1');
  await page.mouse.click(backL1.cx, backL1.cy);
  const backState = await state(page);
  check(area, 'clicking opened L1 selects L1', backState.selected === 'L1', backState.selected);
  check(area, 'open position differs from folded position', Math.abs(backL1.cx - foldL1Now.cx) > 0.25 * unit,
    `open=${backL1.cx.toFixed(1)} fold=${foldL1Now.cx.toFixed(1)}`);

  const stripOpen = await page.evaluate(() => {
    const node = document.getElementById('foldStrip');
    return { hidden: node.hidden, display: getComputedStyle(node).display };
  });
  check(area, 'fold strip is hidden while open', stripOpen.hidden && stripOpen.display === 'none',
    `hidden=${stripOpen.hidden} display=${stripOpen.display}`);

  // a wrong entry must stay wrong after folding: the switch is presentation only.
  // Easy now ships lean 3-4 clue puzzles, and a lone stray entry into a nearly empty board often
  // breaks no rule yet (no wing mate, no filled mirror partner), so it would not register as a
  // conflict. Fill the board from the solution first and then break one cell: its wing then holds a
  // duplicate, so the entry is guaranteed to conflict, which is what the settle check below needs.
  await page.evaluate(() => {
    const api = window.__shapeShift;
    const S = api.engine.ShapeShift;
    const g = api.game();
    const id = S.CELL_IDS.find((c) => g.givens[c] == null);
    const solution = api.engine.ShapeShift.solve(g.givens)[0];
    S.CELL_IDS.forEach((c) => {
      if (c === id || g.givens[c] != null) return;
      api.actions.select(c);
      api.actions.input(solution[c]);
    });
    const wrong = [1, 2, 3, 4, 5, 6].find((v) => v !== solution[id]);
    api.actions.select(id);
    api.actions.input(wrong);
    return { id, wrong };
  });
  const before = await page.evaluate(() => window.__shapeShift.game().values);
  const conflictsBefore = await page.evaluate(() => window.__shapeShift.engine.GameState.conflicts(window.__shapeShift.game()).size);
  await page.evaluate(() => window.__shapeShift.actions.setFold('fold'));
  await page.waitForTimeout(700);
  const mid = await page.evaluate(() => window.__shapeShift.game().values);
  const conflictsMid = await page.evaluate(() => window.__shapeShift.engine.GameState.conflicts(window.__shapeShift.game()).size);
  // while folded, the pair that is already wrong has to read as wrong, and the rest as good
  const tones = await page.evaluate(() => Array.from(document.querySelectorAll('#foldPairs .fold-pair')).map((p) => p.dataset.tone));
  check(area, 'the broken pair reads as bad while folded',
    tones.filter((t) => t === 'bad').length === 1, tones.join(','));
  check(area, 'the intact pairs read as good while folded',
    tones.filter((t) => t === 'ok').length === 5, tones.join(','));
  await page.evaluate(() => window.__shapeShift.actions.setFold('open'));
  await page.waitForTimeout(700);
  const after = await page.evaluate(() => window.__shapeShift.game().values);
  check(area, 'a wrong entry stays wrong through the view switch',
    JSON.stringify(before) === JSON.stringify(mid) && JSON.stringify(mid) === JSON.stringify(after) && conflictsBefore === conflictsMid && conflictsMid > 0,
    `conflicts=${conflictsBefore}/${conflictsMid}`);
  check(area, 'view switch never completes a wrong board', !(await page.evaluate(() => window.__shapeShift.game().completed)));

  if (shotName) {
    // clear the filled board so the doc screenshot shows the fold on a clean puzzle
    await page.evaluate(() => window.__shapeShift.actions.restart());
    await page.evaluate(() => window.__shapeShift.actions.setFold('fold'));
    await page.waitForTimeout(900);
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    await page.screenshot({ path: path.join(SHOT_DIR, shotName) });
    await page.evaluate(() => window.__shapeShift.actions.setFold('open'));
    await page.waitForTimeout(700);
  }
}

async function runInteractionSuite(page) {
  const area = 'interaction';
  await page.evaluate(() => {
    window.localStorage.clear();
    window.__shapeShift.actions.restart();
  });
  await page.waitForTimeout(80);

  const givens = await page.evaluate(() => ({ ...window.__shapeShift.game().givens }));
  const solution = await page.evaluate(() => {
    const api = window.__shapeShift;
    return api.engine.ShapeShift.solve(api.game().givens)[0];
  });
  const editable = await page.evaluate(() => {
    const g = window.__shapeShift.game();
    return window.__shapeShift.engine.ShapeShift.CELL_IDS.filter((id) => g.givens[id] == null);
  });
  const givenIds = Object.keys(givens);

  // 1. clues are locked
  await guarded(area, 'given cell rejects input', async () => {
    const id = givenIds[0];
    const before = givens[id];
    await page.evaluate((cellId) => window.__shapeShift.actions.select(cellId), id);
    await page.evaluate(() => window.__shapeShift.actions.input((window.__shapeShift.game().givens[window.__shapeShift.game().selected] % 6) + 1));
    const after = await page.evaluate((cellId) => window.__shapeShift.game().values[cellId], id);
    assert.strictEqual(after, before, `given ${id} changed to ${after}`);
    return `${id} stays ${before}`;
  });

  // 2. entry + undo
  await guarded(area, 'entry then undo restores the cell', async () => {
    const id = editable[0];
    await page.evaluate((cellId) => window.__shapeShift.actions.select(cellId), id);
    await page.evaluate((v) => window.__shapeShift.actions.input(v), solution[id]);
    const filled = await page.evaluate((cellId) => window.__shapeShift.game().values[cellId], id);
    assert.strictEqual(filled, solution[id]);
    await page.evaluate(() => window.__shapeShift.actions.undo());
    const undone = await page.evaluate((cellId) => window.__shapeShift.game().values[cellId], id);
    assert.strictEqual(undone, null, `undo left ${undone}`);
    return `${id}: ${solution[id]} -> null`;
  });

  // 3. notes
  await guarded(area, 'notes toggle and appear', async () => {
    const id = editable[1];
    await page.evaluate((cellId) => window.__shapeShift.actions.select(cellId), id);
    await page.evaluate(() => window.__shapeShift.actions.toggleNotes());
    await page.evaluate(() => window.__shapeShift.actions.input(2));
    await page.evaluate(() => window.__shapeShift.actions.input(5));
    let notes = await page.evaluate((cellId) => window.__shapeShift.game().notes[cellId], id);
    assert.deepStrictEqual(notes, [2, 5], `notes=${JSON.stringify(notes)}`);
    const shown = await page.evaluate((cellId) => window.__shapeShift.game().values[cellId], id);
    assert.strictEqual(shown, null, 'notes must not fill the cell');
    await page.evaluate(() => window.__shapeShift.actions.input(5));
    notes = await page.evaluate((cellId) => window.__shapeShift.game().notes[cellId], id);
    assert.deepStrictEqual(notes, [2], `after untoggle notes=${JSON.stringify(notes)}`);
    await page.evaluate(() => window.__shapeShift.actions.toggleNotes());
    return 'notes add / remove';
  });

  // 4. erase
  await guarded(area, 'erase clears value and notes', async () => {
    const id = editable[2];
    await page.evaluate((cellId) => window.__shapeShift.actions.select(cellId), id);
    await page.evaluate((v) => window.__shapeShift.actions.input(v), solution[id]);
    await page.evaluate(() => window.__shapeShift.actions.erase());
    const v = await page.evaluate((cellId) => window.__shapeShift.game().values[cellId], id);
    assert.strictEqual(v, null, `erase left ${v}`);
    return 'cleared';
  });

  // 5. restart
  await guarded(area, 'restart returns to the clues and drops history', async () => {
    await page.evaluate(() => window.__shapeShift.actions.restart());
    const g = await page.evaluate(() => { const s = window.__shapeShift.game(); return { values: { ...s.values }, history: s.history.length, notes: JSON.parse(JSON.stringify(s.notes)) }; });
    assert.strictEqual(g.history, 0);
    for (const [id, v] of Object.entries(givens)) assert.strictEqual(g.values[id], v, `${id}=${g.values[id]}`);
    for (const id of editable) assert.strictEqual(g.values[id], null, `${id} not cleared`);
    for (const id of editable) assert.deepStrictEqual(g.notes[id], []);
    return 'clues only';
  });

  // 6. numpad buttons drive the same path
  await guarded(area, 'number pad button enters a digit', async () => {
    const id = editable[0];
    await page.evaluate((cellId) => window.__shapeShift.actions.select(cellId), id);
    await page.click('#numpad button[data-digit="4"]');
    const v = await page.evaluate((cellId) => window.__shapeShift.game().values[cellId], id);
    assert.strictEqual(v, 4, `numpad produced ${v}`);
    await page.evaluate(() => window.__shapeShift.actions.undo());
    return 'entered 4';
  });

  // 7. hint is always a correct digit
  await guarded(area, 'hint only ever offers a correct digit', async () => {
    await page.evaluate(() => window.__shapeShift.actions.restart());
    for (let i = 0; i < 6; i += 1) {
      const h = await page.evaluate(() => window.__shapeShift.actions.hint());
      if (!h) break;
      assert.strictEqual(h.value, solution[h.cell], `hint ${h.cell}=${h.value} but solution is ${solution[h.cell]}`);
      assert.ok(h.rule === 'A' || h.rule === 'B' || h.rule === 'C' || h.rule === 'unique', `rule=${h.rule}`);
      await page.evaluate((cell) => window.__shapeShift.actions.select(cell), h.cell);
      await page.evaluate((v) => window.__shapeShift.actions.input(v), h.value);
    }
    return 'hints matched the solution';
  });

  // 8. save / restore across a reload
  await guarded(area, 'reload restores the saved position', async () => {
    await page.evaluate(() => window.__shapeShift.actions.restart());
    await page.evaluate(() => { window.__shapeShift.actions.select(window.__shapeShift.engine.ShapeShift.CELL_IDS[0]); });
    const id = editable[0];
    await page.evaluate((cellId) => window.__shapeShift.actions.select(cellId), id);
    await page.evaluate((v) => window.__shapeShift.actions.input(v), solution[id]);
    await page.evaluate(() => window.__shapeShift.saveNow());
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__shapeShift && window.__shapeShift.game(), null, { timeout: 15000 });
    const restored = await page.evaluate((cellId) => window.__shapeShift.game().values[cellId], id);
    assert.strictEqual(restored, solution[id], `reload left ${restored}`);
    return `${id}=${solution[id]} survived`;
  });

  // 9. a correct board completes; a wrong board does not
  await guarded(area, 'correct completion is detected', async () => {
    await page.evaluate(() => window.__shapeShift.actions.restart());
    await page.evaluate((sol) => {
      const api = window.__shapeShift;
      const S = api.engine.ShapeShift;
      const g = api.game();
      for (const id of S.CELL_IDS.filter((c) => g.givens[c] == null)) { api.actions.select(id); api.actions.input(sol[id]); }
    }, solution);
    const g = await page.evaluate(() => { const s = window.__shapeShift.game(); return { completed: s.completed, conflict: window.__shapeShift.engine.GameState.conflicts(s).size }; });
    assert.strictEqual(g.completed, true, `completed=${g.completed}`);
    assert.strictEqual(g.conflict, 0);
    const banner = await page.evaluate(() => document.getElementById('doneBanner').classList.contains('show'));
    assert.strictEqual(banner, true, 'completion banner missing');
    const history = await page.evaluate(() => JSON.parse(window.localStorage.getItem('shapeshift-easy:history') || '{}'));
    const keys = Object.keys(history);
    assert.ok(keys.length >= 1, 'no completion recorded');
    return `recorded ${keys.join(',')}`;
  });

  // 9b. a completed board satisfies all six folded pairs (each mirror pair sums to 7)
  await guarded(area, 'folded pairs all read 7 once solved', async () => {
    await page.evaluate(() => window.__shapeShift.actions.setFold('fold'));
    await page.waitForTimeout(250);
    const pairs = await page.evaluate(() => Array.from(document.querySelectorAll('#foldPairs .fold-pair'))
      .map((p) => ({ tone: p.dataset.tone, text: p.textContent.replace(/\s+/g, ' ').trim() })));
    await page.evaluate(() => window.__shapeShift.actions.setFold('open'));
    assert.strictEqual(pairs.length, 6, `pairs=${pairs.length}`);
    assert.ok(pairs.every((p) => p.tone === 'ok'), JSON.stringify(pairs));
    assert.ok(pairs.every((p) => p.text.includes('= 7')), JSON.stringify(pairs));
    return 'all six pairs = 7';
  });

  await guarded(area, 'a wrong full board is not reported complete', async () => {
    await page.evaluate((sol) => {
      const api = window.__shapeShift;
      const S = api.engine.ShapeShift;
      const g = api.game();
      const id = S.CELL_IDS.filter((c) => g.givens[c] == null)[0];
      const wrong = [1, 2, 3, 4, 5, 6].find((v) => v !== sol[id]);
      api.actions.select(id);
      api.actions.input(wrong);
    }, solution);
    const g = await page.evaluate(() => { const s = window.__shapeShift.game(); return { completed: s.completed, filled: window.__shapeShift.engine.GameState.progress(s).filled, conflict: window.__shapeShift.engine.GameState.conflicts(s).size }; });
    assert.strictEqual(g.completed, false, 'wrong board reported complete');
    assert.strictEqual(g.filled, 12, 'expected a full board');
    assert.ok(g.conflict > 0, 'expected conflicts');
    return `filled=${g.filled} conflicts=${g.conflict}`;
  });

  // 10. completing one day never overwrites another day's record
  await guarded(area, 'history is per date and is not overwritten', async () => {
    const day = await page.evaluate(() => window.__shapeShift.game().dateKey);
    await page.goto(withQuery(page.url(), { date: '2026-12-08' }), { waitUntil: 'load' });
    await page.waitForFunction(() => window.__shapeShift && window.__shapeShift.game(), null, { timeout: 15000 });
    const sol2 = await page.evaluate(() => window.__shapeShift.engine.ShapeShift.solve(window.__shapeShift.game().givens)[0]);
    await page.evaluate((sol) => {
      const api = window.__shapeShift;
      const S = api.engine.ShapeShift;
      const g = api.game();
      for (const id of S.CELL_IDS.filter((c) => g.givens[c] == null)) { api.actions.select(id); api.actions.input(sol[id]); }
    }, sol2);
    const history = await page.evaluate(() => JSON.parse(window.localStorage.getItem('shapeshift-easy:history') || '{}'));
    assert.ok(history[`${day}|easy`], `today's record for ${day} was lost`);
    assert.ok(history['2026-12-08|easy'], 'the new day was not recorded');
    return Object.keys(history).join(', ');
  });

  // 11. daily puzzle identity is stable for the same date
  await guarded(area, 'same date always loads the same puzzle', async () => {
    await page.goto(withQuery(page.url(), { date: null }), { waitUntil: 'load' });
    await page.waitForFunction(() => window.__shapeShift && window.__shapeShift.game(), null, { timeout: 15000 });
    const first = await page.evaluate(() => ({ id: window.__shapeShift.puzzle.id, givens: JSON.stringify(window.__shapeShift.game().givens) }));
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__shapeShift && window.__shapeShift.game(), null, { timeout: 15000 });
    const again = await page.evaluate(() => ({ id: window.__shapeShift.puzzle.id, givens: JSON.stringify(window.__shapeShift.game().givens) }));
    assert.strictEqual(again.id, first.id, `${first.id} -> ${again.id}`);
    assert.strictEqual(again.givens, first.givens, 'clues changed between reloads');
    // A different calendar day must resolve to a different puzzle. The alternative date is chosen
    // away from the one that actually loaded, so the check holds whatever day the suite runs on.
    const other = await page.evaluate(async () => {
      const M = window.__shapeShift.engine.Manifest;
      const today = window.__shapeShift.puzzle.dateKey;
      const alt = ['2026-12-08', '2026-12-07', '2026-12-06', '2026-12-05', '2026-12-04']
        .find((date) => date !== today) || '2026-12-01';
      return { date: alt, id: M.resolveEntry(alt, 'easy', new Set()).id };
    });
    assert.notStrictEqual(other.id, first.id, `a different date (${other.date}) resolved to the same puzzle id`);
    return `${first.id}, and ${other.date} -> ${other.id}`;
  });
}

/* --------------------- player / debug / test-mode suites --------------------- */

/** Substrings the player-facing surface must never show: internal ids and rule jargon. */
const FORBIDDEN_IN_PLAY = [
  'Series', 'Variant', 'Reveal solution', 'Cell ids',
  'effective rib', 'decorative rib', 'shape-shift-easy-',
];

const todayInTokyo = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());

/** What a normal player actually sees: no dev markers, the right date, everything reachable. */
async function runPlayerSuite(page) {
  const area = 'player';
  const ui = await page.evaluate(() => {
    const cellIds = Array.from(document.querySelectorAll('.board .cell-id'));
    const debugBar = document.getElementById('debugBar');
    const testBadge = document.getElementById('testBadge');
    const rules = document.getElementById('rulesModal');
    return {
      bodyText: document.body.innerText,
      bodyClass: document.body.className,
      debugHidden: debugBar.hidden || getComputedStyle(debugBar).display === 'none',
      testBadgeHidden: testBadge.hidden,
      cellIdCount: cellIds.length,
      cellIdVisible: cellIds.filter((n) => getComputedStyle(n).display !== 'none').length,
      dateLabel: document.getElementById('dateLabel').textContent.trim(),
      heading: document.querySelector('.brand').innerText.replace(/\s+/g, ' ').trim(),
      rulesHidden: getComputedStyle(rules).display === 'none',
    };
  });

  // "Normal play" is the production surface, which the deployment's own season decides. The level
  // specific numbers (cell count, wing domain, fold sum) are therefore read from the LIVE model, so
  // this suite stays true whichever season is active.
  const surface = await page.evaluate(() => {
    const api = window.__shapeShift;
    const model = api.engine.Model.modelFor(api.game().difficulty);
    return {
      cells: model.CELL_IDS.length,
      domain: model.WING_VALUES.length,
      foldSum: model.FOLD_SUM,
      label: document.getElementById('difficultyLabel').textContent.trim(),
    };
  });

  check(area, 'heading is Shape Shift / Butterfly at the active level',
    /Shape Shift/.test(ui.heading) && /Butterfly/.test(ui.heading)
      && surface.label.length > 0 && ui.heading.includes(surface.label),
    `${ui.heading} (label=${surface.label})`);
  check(area, 'normal play shows today on the Asia/Tokyo calendar', ui.dateLabel === todayInTokyo(),
    `shown=${ui.dateLabel} tokyo=${todayInTokyo()}`);
  check(area, 'no test-date badge in normal play', ui.testBadgeHidden, String(ui.testBadgeHidden));
  check(area, 'debug bar stays hidden in normal play', ui.debugHidden && !/\bdebug\b/i.test(ui.bodyClass),
    `hidden=${ui.debugHidden} class="${ui.bodyClass}"`);
  check(area, 'cell ids are hidden in normal play',
    ui.cellIdCount === surface.cells && ui.cellIdVisible === 0,
    `count=${ui.cellIdCount} visible=${ui.cellIdVisible} expected=${surface.cells}`);
  check(area, 'rules dialog starts closed', ui.rulesHidden, String(ui.rulesHidden));

  const leaked = FORBIDDEN_IN_PLAY.filter((needle) => ui.bodyText.includes(needle));
  check(area, 'no internal identifiers or rule jargon on screen', leaked.length === 0,
    leaked.length ? `leaked: ${leaked.join(', ')}` : 'clean');

  await guarded(area, 'rules open from the header and stay jargon-free', async () => {
    await page.click('#rulesBtn');
    await page.waitForFunction(() => document.getElementById('rulesModal').classList.contains('show'));
    const text = await page.evaluate(() => document.getElementById('rulesModal').innerText);
    const bad = FORBIDDEN_IN_PLAY.filter((needle) => text.includes(needle));
    await page.click('#rulesClose');
    assert.strictEqual(bad.length, 0, `rules leaked: ${bad.join(', ')}`);
    assert.ok(new RegExp(`1\\s*(to|\\u2013|-)\\s*${surface.domain}`).test(text)
      || text.includes(`1\u2013${surface.domain}`),
      `rules must state the 1-${surface.domain} wing rule`);
    assert.ok(text.includes(`sum to ${surface.foldSum}`), `rules must state the fold sum of ${surface.foldSum}`);
    return 'rules readable';
  });
}

/** The silhouette must actually hold the board: every cell inside its wing, nothing on the body. */
async function runGeometrySuite(page) {
  const area = 'geometry';
  const geo = await page.evaluate(() => {
    const S = window.__shapeShift.engine.ShapeShift;
    const board = document.getElementById('board');
    const faces = Array.from(board.querySelectorAll('.wing-face'));
    const body = Array.from(board.querySelectorAll('.body-abdomen, .body-thorax, .body-head'));
    // `isPointInFill` reads the point in the element's *own* user space, so a right-wing cell has to
    // be folded back about the body first (the right wing is the left wing under `scale(-1,1)`).
    // Passing the point through `getCTM().inverse()` - as an earlier round did - quietly rescales it
    // by the viewBox, which is not the same test at all.
    const rawIn = (node, pt) => node.isPointInFill(new DOMPoint(pt.x, pt.y));
    const centreOf = (id) => { const c = S.CELLS.find((x) => x.id === id); return { x: 70 + (c.col - 1) * 100, y: 70 + (c.row - 1) * 100 }; };
    const axis = (() => {
      const [l, r] = S.MIRROR_PAIRS[0];
      return (centreOf(l).x + centreOf(r).x) / 2;
    })();
    const localOf = (id) => { const p = centreOf(id); return S.wingOf(id) === 'left' ? p : { x: 2 * axis - p.x, y: p.y }; };
    const lobesOf = (wing) => faces.filter((f) => f.classList.contains(wing === 'left' ? 'grad-l' : 'grad-r'));

    const outside = [];
    const onBody = [];
    for (const id of S.CELL_IDS) {
      const pt = localOf(id);
      if (!lobesOf(S.wingOf(id)).some((f) => rawIn(f, pt))) outside.push(id);
      if (body.some((b) => rawIn(b, pt))) onBody.push(id);
    }

    const boxes = () => S.CELL_IDS.map((id) => {
      const r = board.querySelector(`.cell[data-cell="${id}"] .cell-face`).getBoundingClientRect();
      return { id, x: r.left, y: r.top, w: r.width, h: r.height };
    });
    const openBoxes = boxes();

    // settle the folded geometry without animating, so the boxes are the final ones
    const kill = document.createElement('style');
    kill.textContent = '.board .wing{transition:none !important}';
    document.head.appendChild(kill);
    board.classList.add('is-fold');
    void board.getBoundingClientRect();
    const foldBoxes = boxes();
    const bodyRects = Array.from(board.querySelectorAll('.body-abdomen, .body-thorax')).map((b) => b.getBoundingClientRect());
    board.classList.remove('is-fold');
    kill.remove();

    const overlap = [];
    for (let i = 0; i < foldBoxes.length; i += 1) {
      for (let j = i + 1; j < foldBoxes.length; j += 1) {
        const a = foldBoxes[i];
        const d = foldBoxes[j];
        if (a.x < d.x + d.w - 1 && d.x < a.x + a.w - 1 && a.y < d.y + d.h - 1 && d.y < a.y + a.h - 1) overlap.push(`${a.id}/${d.id}`);
      }
    }
    const onBodyFolded = foldBoxes.filter((c) => {
      const cx = c.x + c.w / 2;
      const cy = c.y + c.h / 2;
      return bodyRects.some((r) => cx > r.left && cx < r.right && cy > r.top && cy < r.bottom);
    }).map((c) => c.id);
    const notMoved = ["L1", "R1"].filter((id) => {
      const o = openBoxes.find((x) => x.id === id);
      const f = foldBoxes.find((x) => x.id === id);
      return Math.abs(o.x - f.x) < 1;
    });
    return { outside, onBody, overlap, onBodyFolded, notMoved };
  });

  check(area, 'all 12 number cells sit inside their wing silhouette', geo.outside.length === 0,
    geo.outside.join(',') || 'all inside');
  check(area, 'no number cell covers the butterfly body', geo.onBody.length === 0,
    geo.onBody.join(',') || 'clear of the body');
  check(area, 'folding really moves the wing cells', geo.notMoved.length === 0, geo.notMoved.join(',') || 'moved');
  check(area, 'folded cells never overlap each other', geo.overlap.length === 0, geo.overlap.join(',') || 'no overlap');
  check(area, 'folded cells never sit on the body', geo.onBodyFolded.length === 0, geo.onBodyFolded.join(',') || 'clear');
}

/** Switch the live surface to Medium through the shipped control, and wait for the board to redraw. */
async function switchToMedium(page) {
  await page.evaluate(() => window.__shapeShift.actions.setDifficulty('medium'));
  await page.waitForFunction(() => window.__shapeShift.difficulty() === 'medium'
    && document.querySelectorAll('#board .cell').length === 16, null, { timeout: 5000 });
}

/**
 * Round 6.1 : the Medium 16-cell board, on the real silhouettes.
 *
 * The eight-cell wing is a longer wing than Easy's six, so the first thing to prove is that the
 * existing butterfly outline still *holds* it: every one of the 16 cells inside its own wing, none
 * on the non-numbered body, and after folding no two cells sharing space. It also proves every new
 * cell (L7, L8, R7, R8 are the ones Easy does not have) is a real, hittable target.
 */
async function runMediumGeometrySuite(page) {
  const area = 'geometry/medium';
  await switchToMedium(page);

  const geo = await page.evaluate(() => {
    const E = window.__shapeShift.engine;
    const SM = E.Model.modelFor('medium');
    const board = document.getElementById('board');
    const faces = Array.from(board.querySelectorAll('.wing-face'));
    const body = Array.from(board.querySelectorAll('.body-abdomen, .body-thorax, .body-head'));
    const inFill = (node, pt) => node.isPointInFill(new DOMPoint(pt.x, pt.y));
    const centreOf = (id) => { const c = SM.CELLS.find((x) => x.id === id); return { x: 70 + (c.col - 1) * 100, y: 70 + (c.row - 1) * 100 }; };
    const axis = (() => {
      const [l, r] = SM.MIRROR_PAIRS[0];
      return (centreOf(l).x + centreOf(r).x) / 2;
    })();
    const localOf = (id) => { const p = centreOf(id); return SM.wingOf(id) === 'left' ? p : { x: 2 * axis - p.x, y: p.y }; };
    const lobesOf = (wing) => faces.filter((f) => f.classList.contains(wing === 'left' ? 'grad-l' : 'grad-r'));

    const outside = [];
    const onBody = [];
    for (const id of SM.CELL_IDS) {
      const pt = localOf(id);
      if (!lobesOf(SM.wingOf(id)).some((f) => inFill(f, pt))) outside.push(id);
      if (body.some((b) => inFill(b, pt))) onBody.push(id);
    }

    const boxes = () => SM.CELL_IDS.map((id) => {
      const r = board.querySelector(`.cell[data-cell="${id}"] .cell-face`).getBoundingClientRect();
      return { id, x: r.left, y: r.top, w: r.width, h: r.height };
    });
    const openBoxes = boxes();

    const kill = document.createElement('style');
    kill.textContent = '.board .wing{transition:none !important}';
    document.head.appendChild(kill);
    board.classList.add('is-fold');
    void board.getBoundingClientRect();
    const foldBoxes = boxes();
    const bodyRects = Array.from(board.querySelectorAll('.body-abdomen, .body-thorax')).map((b) => b.getBoundingClientRect());
    board.classList.remove('is-fold');
    kill.remove();

    const overlap = [];
    for (let i = 0; i < foldBoxes.length; i += 1) {
      for (let j = i + 1; j < foldBoxes.length; j += 1) {
        const a = foldBoxes[i];
        const d = foldBoxes[j];
        if (a.x < d.x + d.w - 1 && d.x < a.x + a.w - 1 && a.y < d.y + d.h - 1 && d.y < a.y + a.h - 1) overlap.push(`${a.id}/${d.id}`);
      }
    }
    const onBodyFolded = foldBoxes.filter((c) => {
      const cx = c.x + c.w / 2;
      const cy = c.y + c.h / 2;
      return bodyRects.some((r) => cx > r.left && cx < r.right && cy > r.top && cy < r.bottom);
    }).map((c) => c.id);
    const notMoved = ['L1', 'R1'].filter((id) => {
      const o = openBoxes.find((x) => x.id === id);
      const f = foldBoxes.find((x) => x.id === id);
      return Math.abs(o.x - f.x) < 1;
    });
    // The four cells that only Medium has must exist in the DOM like any other.
    const mediumOnly = ['L7', 'L8', 'R7', 'R8'].filter((id) => !board.querySelector(`.cell[data-cell="${id}"]`));
    return { outside, onBody, overlap, onBodyFolded, notMoved, mediumOnly };
  });

  check(area, 'all 16 Medium number cells sit inside their wing silhouette', geo.outside.length === 0,
    geo.outside.join(',') || 'all inside');
  check(area, 'no Medium number cell covers the butterfly body', geo.onBody.length === 0,
    geo.onBody.join(',') || 'clear of the body');
  check(area, 'the four Medium-only cells (L7, L8, R7, R8) are drawn', geo.mediumOnly.length === 0,
    geo.mediumOnly.join(',') || 'all present');
  check(area, 'folding really moves the Medium wing cells', geo.notMoved.length === 0, geo.notMoved.join(',') || 'moved');
  check(area, 'folded Medium cells never overlap each other', geo.overlap.length === 0, geo.overlap.join(',') || 'no overlap');
  check(area, 'folded Medium cells never sit on the body', geo.onBodyFolded.length === 0, geo.onBodyFolded.join(',') || 'clear');

  // Every cell of the sixteen is a real target, not just painted. The hit target is the cell *group*:
  // its own transparent `.cell-hit` sits under the drawn face, and the group is what owns the click.
  const unhittable = [];
  for (const id of ['L1', 'L4', 'L5', 'L8', 'R1', 'R4', 'R5', 'R8']) {
    const hit = await hitTest(page, `#board .cell[data-cell="${id}"]`);
    if (!hit.ok) unhittable.push(`${id}:${hit.reason}`);
  }
  check(area, 'the Medium cell targets are all hittable', unhittable.length === 0, unhittable.join(', ') || 'all hittable');

  // A real click on a Medium-only cell selects it and takes a digit from the 1..8 pad.
  await guarded(area, 'a Medium-only cell can be clicked and filled', async () => {
    const filled = await page.evaluate(() => {
      const api = window.__shapeShift;
      api.actions.restart();
      const doll = document.querySelector('#board .cell[data-cell="L8"] .cell-hit');
      const r = doll.getBoundingClientRect();
      doll.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
      const selected = api.game().selected;
      const g = api.game();
      const E = api.engine;
      const SM = E.Model.modelFor('medium');
      if (g.givens.L8 == null) {
        api.actions.input(SM.solve(g.givens)[0].L8);
      }
      return { selected, value: api.game().values.L8 };
    });
    assert.strictEqual(filled.selected, 'L8', 'clicking L8 did not select it');
    assert.ok(filled.value != null, 'L8 did not take a value from the pad');
    return `L8 selected and filled (${filled.value})`;
  });

  await page.screenshot({ path: path.join(SHOT_DIR, 'medium-16cell-board.png') });
}

/** The Medium board's layout: no overflow, every new control reachable, at each key viewport. */
async function runMediumLayoutSuite(page, viewport) {
  const area = `layout-medium/${viewport.name}`;
  await switchToMedium(page);
  const o = await overflow(page);
  check(area, 'no horizontal overflow', o.docScrollWidth <= o.winWidth + 1 && o.bodyScrollWidth <= o.winWidth + 1,
    `doc=${o.docScrollWidth} body=${o.bodyScrollWidth} window=${o.winWidth}`);

  const scroll = await canScroll(page);
  check(area, 'content reachable (fits or scrolls)', scroll.fits || scroll.reached > 0,
    `fits=${scroll.fits} scrolledTo=${scroll.reached}`);

  const controls = ['#openBtn', '#foldBtn', '#notesBtn', '#eraseBtn', '#undoBtn', '#hintBtn', '#restartBtn', '#rulesBtn'];
  for (let d = 1; d <= 8; d += 1) controls.push(`#numpad button[data-digit="${d}"]`);
  controls.push('#padErase');
  for (const sel of controls) {
    const hit = await hitTest(page, sel);
    check(area, `hittable ${sel}`, hit.ok, hit.reason);
  }

  for (const id of ['L1', 'L5', 'L8', 'R1', 'R5', 'R8']) {
    const hit = await hitTest(page, `#board .cell[data-cell="${id}"]`);
    check(area, `hittable cell ${id}`, hit.ok, hit.reason);
  }

  fs.mkdirSync(SHOT_DIR, { recursive: true });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(SHOT_DIR, `medium-${viewport.name}.png`) });
}

/** The Medium FOLD workspace: eight pair cards, each a working two-cell control. */
async function runMediumFoldSuite(page, label, shotName) {
  const area = `fold-medium/${label}`;
  await switchToMedium(page);
  await page.evaluate(() => {
    window.localStorage.removeItem('shapeshift-medium:fold-guide');
    window.__shapeShift.actions.setFold('fold');
  });
  await page.waitForTimeout(650);

  const fold = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('#foldPairs .fold-pair'));
    const text = document.getElementById('foldStripNote').textContent.replace(/\s+/g, ' ').trim();
    const guide = document.getElementById('foldGuide').textContent.replace(/\s+/g, ' ').trim();
    return {
      count: cards.length,
      slots: document.querySelectorAll('#foldPairs .fold-slot').length,
      readouts: cards.map((c) => c.querySelector('.fold-pair-sum').textContent.trim()),
      cols: getComputedStyle(document.getElementById('foldPairs')).gridTemplateColumns.split(' ').length,
      text,
      guide,
      overflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
    };
  });
  check(area, 'FOLD renders eight pair cards', fold.count === 8, String(fold.count));
  check(area, 'each pair card holds two real cells (16 slots)', fold.slots === 16, String(fold.slots));
  check(area, 'the pair cards are laid out in a wider grid than Easy', fold.cols >= 4, `columns=${fold.cols}`);
  check(area, 'the FOLD copy names the Medium rule (pairs summing to 9)',
    /\b8 pairs\b/i.test(fold.text) && /adding up to 9/.test(fold.text), fold.text.slice(0, 140));
  check(area, 'the one-off guide also names the fold target 9',
    /adds up to 9/.test(fold.guide), fold.guide.slice(0, 140));
  const sample = fold.readouts.slice(0, 2).join(' | ');
  check(area, 'every pair readout states the sum relation', fold.readouts.every((r) => /= 9/.test(r)), sample);
  check(area, 'folding the Medium board causes no horizontal overflow', fold.overflow, String(fold.overflow));

  const unhittable = [];
  for (const id of ['L1', 'L4', 'L5', 'L8', 'R1', 'R4', 'R5', 'R8']) {
    const hit = await hitTest(page, `#foldPairs .fold-slot[data-cell="${id}"]`);
    if (!hit.ok) unhittable.push(`${id}:${hit.reason}`);
  }
  check(area, 'every Medium pair slot is a hittable target', unhittable.length === 0, unhittable.join(', ') || 'all hittable');

  await guarded(area, 'a value typed in the FOLD workspace lands on the board', async () => {
    const linked = await page.evaluate(() => {
      const api = window.__shapeShift;
      api.actions.restart();
      const slot = document.querySelector('#foldPairs .fold-slot[data-cell="R3"]');
      const r = slot.getBoundingClientRect();
      slot.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
      const selected = api.game().selected;
      const E = api.engine;
      const SM = E.Model.modelFor('medium');
      const g = api.game();
      if (g.givens.R3 == null) api.actions.input(SM.solve(g.givens)[0].R3);
      return { selected, board: api.game().values.R3, foldView: api.game().foldView };
    });
    assert.strictEqual(linked.selected, 'R3', 'the fold slot did not select its cell');
    assert.ok(linked.board != null, 'the entry did not reach the board');
    assert.strictEqual(linked.foldView, 'fold', 'folding was silently left');
    return `R3 = ${linked.board} from the fold workspace`;
  });

  await page.screenshot({ path: path.join(SHOT_DIR, shotName) });
}

async function switchToHard(page) {
  await page.evaluate(() => window.__shapeShift.actions.setDifficulty('hard'));
  await page.waitForFunction(() => window.__shapeShift.difficulty() === 'hard'
    && document.querySelectorAll('#board .cell').length === 20, null, { timeout: 5000 });
}

/**
 * Round 9.1 : the Hard 20-cell butterfly, on the real silhouettes.
 *
 * Hard's ten-cell wing reaches one column further out and one row deeper than Medium's, so the same
 * three questions are asked again: does the wing outline still hold every one of the twenty cells,
 * do the four new cells (L9, L10, R9, R10) exist as real hit targets, and does folding really move
 * the wing without piling cells on top of each other or onto the body.
 */
async function runHardGeometrySuite(page) {
  const area = 'geometry/hard';
  await switchToHard(page);

  const geo = await page.evaluate(() => {
    const E = window.__shapeShift.engine;
    const SH = E.Model.modelFor('hard');
    const board = document.getElementById('board');
    const faces = Array.from(board.querySelectorAll('.wing-face'));
    const body = Array.from(board.querySelectorAll('.body-abdomen, .body-thorax, .body-head'));
    const inFill = (node, pt) => node.isPointInFill(new DOMPoint(pt.x, pt.y));
    const centreOf = (id) => { const c = SH.CELLS.find((x) => x.id === id); return { x: 70 + (c.col - 1) * 100, y: 70 + (c.row - 1) * 100 }; };
    const axis = (() => {
      const [l, r] = SH.MIRROR_PAIRS[0];
      return (centreOf(l).x + centreOf(r).x) / 2;
    })();
    const localOf = (id) => { const p = centreOf(id); return SH.wingOf(id) === 'left' ? p : { x: 2 * axis - p.x, y: p.y }; };
    const lobesOf = (wing) => faces.filter((f) => f.classList.contains(wing === 'left' ? 'grad-l' : 'grad-r'));

    const outside = [];
    const onBody = [];
    for (const id of SH.CELL_IDS) {
      const pt = localOf(id);
      if (!lobesOf(SH.wingOf(id)).some((f) => inFill(f, pt))) outside.push(id);
      if (body.some((b) => inFill(b, pt))) onBody.push(id);
    }

    const boxes = () => SH.CELL_IDS.map((id) => {
      const r = board.querySelector(`.cell[data-cell="${id}"] .cell-face`).getBoundingClientRect();
      return { id, x: r.left, y: r.top, w: r.width, h: r.height };
    });
    const openBoxes = boxes();

    const kill = document.createElement('style');
    kill.textContent = '.board .wing{transition:none !important}';
    document.head.appendChild(kill);
    board.classList.add('is-fold');
    void board.getBoundingClientRect();
    const foldBoxes = boxes();
    const bodyRects = Array.from(board.querySelectorAll('.body-abdomen, .body-thorax')).map((b) => b.getBoundingClientRect());
    board.classList.remove('is-fold');
    kill.remove();

    const overlap = [];
    for (let i = 0; i < foldBoxes.length; i += 1) {
      for (let j = i + 1; j < foldBoxes.length; j += 1) {
        const a = foldBoxes[i];
        const d = foldBoxes[j];
        if (a.x < d.x + d.w - 1 && d.x < a.x + a.w - 1 && a.y < d.y + d.h - 1 && d.y < a.y + a.h - 1) overlap.push(`${a.id}/${d.id}`);
      }
    }
    const onBodyFolded = foldBoxes.filter((c) => {
      const cx = c.x + c.w / 2;
      const cy = c.y + c.h / 2;
      return bodyRects.some((r) => cx > r.left && cx < r.right && cy > r.top && cy < r.bottom);
    }).map((c) => c.id);
    const notMoved = ['L1', 'R1'].filter((id) => {
      const o = openBoxes.find((x) => x.id === id);
      const f = foldBoxes.find((x) => x.id === id);
      return Math.abs(o.x - f.x) < 1;
    });
    // The four cells that only Hard has must exist in the DOM like any other.
    const hardOnly = ['L9', 'L10', 'R9', 'R10'].filter((id) => !board.querySelector(`.cell[data-cell="${id}"]`));
    return { outside, onBody, overlap, onBodyFolded, notMoved, hardOnly };
  });

  check(area, 'all 20 Hard number cells sit inside their wing silhouette', geo.outside.length === 0,
    geo.outside.join(',') || 'all inside');
  check(area, 'no Hard number cell covers the butterfly body', geo.onBody.length === 0,
    geo.onBody.join(',') || 'clear of the body');
  check(area, 'the four Hard-only cells (L9, L10, R9, R10) are drawn', geo.hardOnly.length === 0,
    geo.hardOnly.join(',') || 'all present');
  check(area, 'folding really moves the Hard wing cells', geo.notMoved.length === 0, geo.notMoved.join(',') || 'moved');
  check(area, 'folded Hard cells never overlap each other', geo.overlap.length === 0, geo.overlap.join(',') || 'no overlap');
  check(area, 'folded Hard cells never sit on the body', geo.onBodyFolded.length === 0, geo.onBodyFolded.join(',') || 'clear');

  const unhittable = [];
  for (const id of ['L1', 'L5', 'L10', 'R1', 'R5', 'R10']) {
    const hit = await hitTest(page, `#board .cell[data-cell="${id}"]`);
    if (!hit.ok) unhittable.push(`${id}:${hit.reason}`);
  }
  check(area, 'the Hard cell targets are all hittable', unhittable.length === 0, unhittable.join(', ') || 'all hittable');

  // A real click on a Hard-only cell selects it and takes a digit from the 1..10 pad.
  await guarded(area, 'a Hard-only cell can be clicked and filled', async () => {
    const filled = await page.evaluate(() => {
      const api = window.__shapeShift;
      api.actions.restart();
      const doll = document.querySelector('#board .cell[data-cell="L10"] .cell-hit');
      const r = doll.getBoundingClientRect();
      doll.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
      const selected = api.game().selected;
      const g = api.game();
      const SH = api.engine.Model.modelFor('hard');
      if (g.givens.L10 == null) api.actions.input(SH.solve(g.givens)[0].L10);
      return { selected, value: api.game().values.L10 };
    });
    assert.strictEqual(filled.selected, 'L10', 'clicking L10 did not select it');
    assert.ok(filled.value != null, 'L10 did not take a value from the pad');
    return `L10 selected and filled (${filled.value})`;
  });

  await page.screenshot({ path: path.join(SHOT_DIR, 'hard-20cell-board.png') });
}

/** The Hard board's layout: no overflow, every new control reachable, at each key viewport. */
async function runHardLayoutSuite(page, viewport) {
  const area = `layout-hard/${viewport.name}`;
  await switchToHard(page);
  const o = await overflow(page);
  check(area, 'no horizontal overflow', o.docScrollWidth <= o.winWidth + 1 && o.bodyScrollWidth <= o.winWidth + 1,
    `doc=${o.docScrollWidth} body=${o.bodyScrollWidth} window=${o.winWidth}`);

  const scroll = await canScroll(page);
  check(area, 'content reachable (fits or scrolls)', scroll.fits || scroll.reached > 0,
    `fits=${scroll.fits} scrolledTo=${scroll.reached}`);

  const controls = ['#openBtn', '#foldBtn', '#notesBtn', '#eraseBtn', '#undoBtn', '#hintBtn', '#restartBtn', '#rulesBtn'];
  for (let d = 1; d <= 10; d += 1) controls.push(`#numpad button[data-digit="${d}"]`);
  controls.push('#padErase');
  for (const sel of controls) {
    const hit = await hitTest(page, sel);
    check(area, `hittable ${sel}`, hit.ok, hit.reason);
  }

  for (const id of ['L1', 'L5', 'L10', 'R1', 'R5', 'R10']) {
    const hit = await hitTest(page, `#board .cell[data-cell="${id}"]`);
    check(area, `hittable cell ${id}`, hit.ok, hit.reason);
  }

  fs.mkdirSync(SHOT_DIR, { recursive: true });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(SHOT_DIR, `hard-${viewport.name}.png`) });
}

/** The Hard FOLD workspace: ten pair cards, each summing to 11, each a working two-cell control. */
async function runHardFoldSuite(page, label, shotName) {
  const area = `fold-hard/${label}`;
  await switchToHard(page);
  await page.evaluate(() => {
    window.localStorage.removeItem('shapeshift-hard:fold-guide');
    window.__shapeShift.actions.setFold('fold');
  });
  await page.waitForTimeout(650);

  const fold = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('#foldPairs .fold-pair'));
    const text = document.getElementById('foldStripNote').textContent.replace(/\s+/g, ' ').trim();
    const guide = document.getElementById('foldGuide').textContent.replace(/\s+/g, ' ').trim();
    return {
      count: cards.length,
      slots: document.querySelectorAll('#foldPairs .fold-slot').length,
      readouts: cards.map((c) => c.querySelector('.fold-pair-sum').textContent.trim()),
      cols: getComputedStyle(document.getElementById('foldPairs')).gridTemplateColumns.split(' ').length,
      text,
      guide,
      overflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
    };
  });
  check(area, 'FOLD renders ten pair cards', fold.count === 10, String(fold.count));
  check(area, 'each pair card holds two real cells (20 slots)', fold.slots === 20, String(fold.slots));
  check(area, 'the pair cards are laid out in the widest grid', fold.cols >= 5, `columns=${fold.cols}`);
  check(area, 'the FOLD copy names the Hard rule (pairs summing to 11)',
    /\b10 pairs\b/i.test(fold.text) && /adding up to 11/.test(fold.text), fold.text.slice(0, 160));
  check(area, 'the one-off guide also names the fold target 11',
    /adds up to 11/.test(fold.guide), fold.guide.slice(0, 160));
  const sample = fold.readouts.slice(0, 2).join(' | ');
  check(area, 'every pair readout states the sum relation', fold.readouts.every((r) => /= 11/.test(r)), sample);
  check(area, 'folding the Hard board causes no horizontal overflow', fold.overflow, String(fold.overflow));

  const unhittable = [];
  for (const id of ['L1', 'L5', 'L10', 'R1', 'R5', 'R10']) {
    const hit = await hitTest(page, `#foldPairs .fold-slot[data-cell="${id}"]`);
    if (!hit.ok) unhittable.push(`${id}:${hit.reason}`);
  }
  check(area, 'every Hard pair slot is a hittable target', unhittable.length === 0, unhittable.join(', ') || 'all hittable');

  await guarded(area, 'a value typed in the FOLD workspace lands on the board', async () => {
    const linked = await page.evaluate(() => {
      const api = window.__shapeShift;
      api.actions.restart();
      const slot = document.querySelector('#foldPairs .fold-slot[data-cell="R3"]');
      const r = slot.getBoundingClientRect();
      slot.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
      const selected = api.game().selected;
      const g = api.game();
      const SH = api.engine.Model.modelFor('hard');
      if (g.givens.R3 == null) api.actions.input(SH.solve(g.givens)[0].R3);
      return { selected, board: api.game().values.R3, foldView: api.game().foldView };
    });
    assert.strictEqual(linked.selected, 'R3', 'the fold slot did not select its cell');
    assert.ok(linked.board != null, 'the entry did not reach the board');
    assert.strictEqual(linked.foldView, 'fold', 'folding was silently left');
    return `R3 = ${linked.board} from the fold workspace`;
  });

  await page.screenshot({ path: path.join(SHOT_DIR, shotName) });
}

async function switchToHell(page) {
  await page.evaluate(() => window.__shapeShift.actions.setDifficulty('hell'));
  await page.waitForFunction(() => window.__shapeShift.difficulty() === 'hell'
    && document.querySelectorAll('#board .cell').length === 24, null, { timeout: 5000 });
}

/**
 * Round 10 / V3 : the new Hell tier on a season page. On a season page the Hell button addresses the
 * brand-new `hell-efg` stream key (28-cell board, 1..14 wing, plus Balance/Triad/Equal Gap), so
 * switching the tier - not the stream - is exactly what a player does.
 */
async function switchToHellExpert(page) {
  await page.evaluate(() => window.__shapeShift.actions.setDifficulty('hell'));
  await page.waitForFunction(() => window.__shapeShift.difficulty() === 'hell-efg'
    && document.querySelectorAll('#board .cell').length === 28, null, { timeout: 8000 });
}

/**
 * Round 10 : the Hell 24-cell butterfly, on the real silhouettes.
 *
 * Hell's twelve-cell wing reaches to one more row and adds L11/L12 (the longest band), so the three
 * questions are asked once more: does the wing outline hold every one of the twenty-four cells, do
 * the four Hell-only cells (L11, L12, R11, R12) exist as real hit targets, and does folding really
 * move the wing without piling cells on top of each other or onto the body.
 */
async function runHellGeometrySuite(page) {
  const area = 'geometry/hell';
  await switchToHell(page);

  const geo = await page.evaluate(() => {
    const E = window.__shapeShift.engine;
    const SH = E.Model.modelFor('hell');
    const board = document.getElementById('board');
    const faces = Array.from(board.querySelectorAll('.wing-face'));
    const body = Array.from(board.querySelectorAll('.body-abdomen, .body-thorax, .body-head'));
    const inFill = (node, pt) => node.isPointInFill(new DOMPoint(pt.x, pt.y));
    const centreOf = (id) => { const c = SH.CELLS.find((x) => x.id === id); return { x: 70 + (c.col - 1) * 100, y: 70 + (c.row - 1) * 100 }; };
    const axis = (() => {
      const [l, r] = SH.MIRROR_PAIRS[0];
      return (centreOf(l).x + centreOf(r).x) / 2;
    })();
    const localOf = (id) => { const p = centreOf(id); return SH.wingOf(id) === 'left' ? p : { x: 2 * axis - p.x, y: p.y }; };
    const lobesOf = (wing) => faces.filter((f) => f.classList.contains(wing === 'left' ? 'grad-l' : 'grad-r'));

    const outside = [];
    const onBody = [];
    for (const id of SH.CELL_IDS) {
      const pt = localOf(id);
      if (!lobesOf(SH.wingOf(id)).some((f) => inFill(f, pt))) outside.push(id);
      if (body.some((b) => inFill(b, pt))) onBody.push(id);
    }

    const boxes = () => SH.CELL_IDS.map((id) => {
      const r = board.querySelector(`.cell[data-cell="${id}"] .cell-face`).getBoundingClientRect();
      return { id, x: r.left, y: r.top, w: r.width, h: r.height };
    });
    const openBoxes = boxes();

    const kill = document.createElement('style');
    kill.textContent = '.board .wing{transition:none !important}';
    document.head.appendChild(kill);
    board.classList.add('is-fold');
    void board.getBoundingClientRect();
    const foldBoxes = boxes();
    const bodyRects = Array.from(board.querySelectorAll('.body-abdomen, .body-thorax')).map((b) => b.getBoundingClientRect());
    board.classList.remove('is-fold');
    kill.remove();

    const overlap = [];
    for (let i = 0; i < foldBoxes.length; i += 1) {
      for (let j = i + 1; j < foldBoxes.length; j += 1) {
        const a = foldBoxes[i];
        const d = foldBoxes[j];
        if (a.x < d.x + d.w - 1 && d.x < a.x + a.w - 1 && a.y < d.y + d.h - 1 && d.y < a.y + a.h - 1) overlap.push(`${a.id}/${d.id}`);
      }
    }
    const onBodyFolded = foldBoxes.filter((c) => {
      const cx = c.x + c.w / 2;
      const cy = c.y + c.h / 2;
      return bodyRects.some((r) => cx > r.left && cx < r.right && cy > r.top && cy < r.bottom);
    }).map((c) => c.id);
    const notMoved = ['L1', 'R1'].filter((id) => {
      const o = openBoxes.find((x) => x.id === id);
      const f = foldBoxes.find((x) => x.id === id);
      return Math.abs(o.x - f.x) < 1;
    });
    // The four cells that only Hell has must exist in the DOM like any other.
    const hellOnly = ['L11', 'L12', 'R11', 'R12'].filter((id) => !board.querySelector(`.cell[data-cell="${id}"]`));
    return { outside, onBody, overlap, onBodyFolded, notMoved, hellOnly };
  });

  check(area, 'all 24 Hell number cells sit inside their wing silhouette', geo.outside.length === 0,
    geo.outside.join(',') || 'all inside');
  check(area, 'no Hell number cell covers the butterfly body', geo.onBody.length === 0,
    geo.onBody.join(',') || 'clear of the body');
  check(area, 'the four Hell-only cells (L11, L12, R11, R12) are drawn', geo.hellOnly.length === 0,
    geo.hellOnly.join(',') || 'all present');
  check(area, 'folding really moves the Hell wing cells', geo.notMoved.length === 0, geo.notMoved.join(',') || 'moved');
  check(area, 'folded Hell cells never overlap each other', geo.overlap.length === 0, geo.overlap.join(',') || 'no overlap');
  check(area, 'folded Hell cells never sit on the body', geo.onBodyFolded.length === 0, geo.onBodyFolded.join(',') || 'clear');

  const unhittable = [];
  for (const id of ['L1', 'L5', 'L12', 'R1', 'R5', 'R12']) {
    const hit = await hitTest(page, `#board .cell[data-cell="${id}"]`);
    if (!hit.ok) unhittable.push(`${id}:${hit.reason}`);
  }
  check(area, 'the Hell cell targets are all hittable', unhittable.length === 0, unhittable.join(', ') || 'all hittable');

  // A real click on a Hell-only cell selects it and takes a digit from the 1..12 pad.
  await guarded(area, 'a Hell-only cell can be clicked and filled', async () => {
    const filled = await page.evaluate(() => {
      const api = window.__shapeShift;
      api.actions.restart();
      const doll = document.querySelector('#board .cell[data-cell="L12"] .cell-hit');
      const r = doll.getBoundingClientRect();
      doll.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
      const selected = api.game().selected;
      const g = api.game();
      const SH = api.engine.Model.modelFor('hell');
      if (g.givens.L12 == null) api.actions.input(SH.solve(g.givens)[0].L12);
      return { selected, value: api.game().values.L12 };
    });
    assert.strictEqual(filled.selected, 'L12', 'clicking L12 did not select it');
    assert.ok(filled.value != null, 'L12 did not take a value from the pad');
    return `L12 selected and filled (${filled.value})`;
  });

  await page.screenshot({ path: path.join(SHOT_DIR, 'hell-24cell-board.png') });
}

/** The Hell board's layout: no overflow, every new control reachable (incl. digits 11 and 12), at each key viewport. */
async function runHellLayoutSuite(page, viewport) {
  const area = `layout-hell/${viewport.name}`;
  await switchToHell(page);
  const o = await overflow(page);
  check(area, 'no horizontal overflow', o.docScrollWidth <= o.winWidth + 1 && o.bodyScrollWidth <= o.winWidth + 1,
    `doc=${o.docScrollWidth} body=${o.bodyScrollWidth} window=${o.winWidth}`);

  const scroll = await canScroll(page);
  check(area, 'content reachable (fits or scrolls)', scroll.fits || scroll.reached > 0,
    `fits=${scroll.fits} scrolledTo=${scroll.reached}`);

  const controls = ['#openBtn', '#foldBtn', '#notesBtn', '#eraseBtn', '#undoBtn', '#hintBtn', '#restartBtn', '#rulesBtn'];
  for (let d = 1; d <= 12; d += 1) controls.push(`#numpad button[data-digit="${d}"]`);
  controls.push('#padErase');
  for (const sel of controls) {
    const hit = await hitTest(page, sel);
    check(area, `hittable ${sel}`, hit.ok, hit.reason);
  }

  for (const id of ['L1', 'L5', 'L12', 'R1', 'R5', 'R12']) {
    const hit = await hitTest(page, `#board .cell[data-cell="${id}"]`);
    check(area, `hittable cell ${id}`, hit.ok, hit.reason);
  }

  fs.mkdirSync(SHOT_DIR, { recursive: true });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(SHOT_DIR, `hell-${viewport.name}.png`) });
}

/** The Hell FOLD workspace: twelve pair cards, each summing to 13, each a working two-cell control. */
async function runHellFoldSuite(page, label, shotName) {
  const area = `fold-hell/${label}`;
  await switchToHell(page);
  await page.evaluate(() => {
    window.localStorage.removeItem('shapeshift-hell:fold-guide');
    window.__shapeShift.actions.setFold('fold');
  });
  await page.waitForTimeout(650);

  const fold = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('#foldPairs .fold-pair'));
    const text = document.getElementById('foldStripNote').textContent.replace(/\s+/g, ' ').trim();
    const guide = document.getElementById('foldGuide').textContent.replace(/\s+/g, ' ').trim();
    return {
      count: cards.length,
      slots: document.querySelectorAll('#foldPairs .fold-slot').length,
      readouts: cards.map((c) => c.querySelector('.fold-pair-sum').textContent.trim()),
      cols: getComputedStyle(document.getElementById('foldPairs')).gridTemplateColumns.split(' ').length,
      text,
      guide,
      overflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
    };
  });
  check(area, 'FOLD renders twelve pair cards', fold.count === 12, String(fold.count));
  check(area, 'each pair card holds two real cells (24 slots)', fold.slots === 24, String(fold.slots));
  check(area, 'the pair cards are laid out in the widest grid', fold.cols >= 5, `columns=${fold.cols}`);
  check(area, 'the FOLD copy names the Hell rule (pairs summing to 13)',
    /\b12 pairs\b/i.test(fold.text) && /adding up to 13/.test(fold.text), fold.text.slice(0, 160));
  check(area, 'the one-off guide also names the fold target 13',
    /adds up to 13/.test(fold.guide), fold.guide.slice(0, 160));
  const sample = fold.readouts.slice(0, 2).join(' | ');
  check(area, 'every pair readout states the sum relation', fold.readouts.every((r) => /= 13/.test(r)), sample);
  check(area, 'folding the Hell board causes no horizontal overflow', fold.overflow, String(fold.overflow));

  const unhittable = [];
  for (const id of ['L1', 'L5', 'L12', 'R1', 'R5', 'R12']) {
    const hit = await hitTest(page, `#foldPairs .fold-slot[data-cell="${id}"]`);
    if (!hit.ok) unhittable.push(`${id}:${hit.reason}`);
  }
  check(area, 'every Hell pair slot is a hittable target', unhittable.length === 0, unhittable.join(', ') || 'all hittable');

  await guarded(area, 'a value typed in the FOLD workspace lands on the board', async () => {
    const linked = await page.evaluate(() => {
      const api = window.__shapeShift;
      api.actions.restart();
      const slot = document.querySelector('#foldPairs .fold-slot[data-cell="R3"]');
      const r = slot.getBoundingClientRect();
      slot.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
      const selected = api.game().selected;
      const g = api.game();
      const SH = api.engine.Model.modelFor('hell');
      if (g.givens.R3 == null) api.actions.input(SH.solve(g.givens)[0].R3);
      return { selected, board: api.game().values.R3, foldView: api.game().foldView };
    });
    assert.strictEqual(linked.selected, 'R3', 'the fold slot did not select its cell');
    assert.ok(linked.board != null, 'the entry did not reach the board');
    assert.strictEqual(linked.foldView, 'fold', 'folding was silently left');
    return `R3 = ${linked.board} from the fold workspace`;
  });

  await page.screenshot({ path: path.join(SHOT_DIR, shotName) });
}

/**
 * Round 10 : the new Hell Expert 28-cell butterfly, on the real silhouettes.
 *
 * The expert wing reaches a seventh row and adds L13/L14 (the longest band), so the same three
 * questions are asked once more: does the wing outline hold every one of the twenty-eight cells, do
 * the four expert-only cells (L13, L14, R13, R14) exist as real hit targets, and does folding really
 * move the wing without piling cells on top of each other or onto the body.
 */
async function runHellExpertGeometrySuite(page) {
  const area = 'geometry/hell-expert';
  await switchToHellExpert(page);

  const geo = await page.evaluate(() => {
    const E = window.__shapeShift.engine;
    const SH = E.Model.modelFor('hell-efg');
    const board = document.getElementById('board');
    const faces = Array.from(board.querySelectorAll('.wing-face'));
    const body = Array.from(board.querySelectorAll('.body-abdomen, .body-thorax, .body-head'));
    const inFill = (node, pt) => node.isPointInFill(new DOMPoint(pt.x, pt.y));
    const centreOf = (id) => { const c = SH.CELLS.find((x) => x.id === id); return { x: 70 + (c.col - 1) * 100, y: 70 + (c.row - 1) * 100 }; };
    const axis = (() => {
      const [l, r] = SH.MIRROR_PAIRS[0];
      return (centreOf(l).x + centreOf(r).x) / 2;
    })();
    const localOf = (id) => { const p = centreOf(id); return SH.wingOf(id) === 'left' ? p : { x: 2 * axis - p.x, y: p.y }; };
    const lobesOf = (wing) => faces.filter((f) => f.classList.contains(wing === 'left' ? 'grad-l' : 'grad-r'));

    const outside = [];
    const onBody = [];
    for (const id of SH.CELL_IDS) {
      const pt = localOf(id);
      if (!lobesOf(SH.wingOf(id)).some((f) => inFill(f, pt))) outside.push(id);
      if (body.some((b) => inFill(b, pt))) onBody.push(id);
    }

    const boxes = () => SH.CELL_IDS.map((id) => {
      const r = board.querySelector(`.cell[data-cell="${id}"] .cell-face`).getBoundingClientRect();
      return { id, x: r.left, y: r.top, w: r.width, h: r.height };
    });
    const openBoxes = boxes();

    const kill = document.createElement('style');
    kill.textContent = '.board .wing{transition:none !important}';
    document.head.appendChild(kill);
    board.classList.add('is-fold');
    void board.getBoundingClientRect();
    const foldBoxes = boxes();
    const bodyRects = Array.from(board.querySelectorAll('.body-abdomen, .body-thorax')).map((b) => b.getBoundingClientRect());
    board.classList.remove('is-fold');
    kill.remove();

    const overlap = [];
    for (let i = 0; i < foldBoxes.length; i += 1) {
      for (let j = i + 1; j < foldBoxes.length; j += 1) {
        const a = foldBoxes[i];
        const d = foldBoxes[j];
        if (a.x < d.x + d.w - 1 && d.x < a.x + a.w - 1 && a.y < d.y + d.h - 1 && d.y < a.y + a.h - 1) overlap.push(`${a.id}/${d.id}`);
      }
    }
    const onBodyFolded = foldBoxes.filter((c) => {
      const cx = c.x + c.w / 2;
      const cy = c.y + c.h / 2;
      return bodyRects.some((r) => cx > r.left && cx < r.right && cy > r.top && cy < r.bottom);
    }).map((c) => c.id);
    const notMoved = ['L1', 'R1'].filter((id) => {
      const o = openBoxes.find((x) => x.id === id);
      const f = foldBoxes.find((x) => x.id === id);
      return Math.abs(o.x - f.x) < 1;
    });
    // The four cells that only the expert board has must exist in the DOM like any other.
    const expertOnly = ['L13', 'L14', 'R13', 'R14'].filter((id) => !board.querySelector(`.cell[data-cell="${id}"]`));
    return { outside, onBody, overlap, onBodyFolded, notMoved, expertOnly, cells: SH.CELL_IDS.length };
  });

  check(area, 'the board is a 28-cell expert butterfly', geo.cells === 28, String(geo.cells));
  check(area, 'all 28 expert number cells sit inside their wing silhouette', geo.outside.length === 0,
    geo.outside.join(',') || 'all inside');
  check(area, 'no expert number cell covers the butterfly body', geo.onBody.length === 0,
    geo.onBody.join(',') || 'clear of the body');
  check(area, 'the four expert-only cells (L13, L14, R13, R14) are drawn', geo.expertOnly.length === 0,
    geo.expertOnly.join(',') || 'all present');
  check(area, 'folding really moves the expert wing cells', geo.notMoved.length === 0, geo.notMoved.join(',') || 'moved');
  check(area, 'folded expert cells never overlap each other', geo.overlap.length === 0, geo.overlap.join(',') || 'no overlap');
  check(area, 'folded expert cells never sit on the body', geo.onBodyFolded.length === 0, geo.onBodyFolded.join(',') || 'clear');

  const unhittable = [];
  for (const id of ['L1', 'L7', 'L14', 'R1', 'R7', 'R14']) {
    const hit = await hitTest(page, `#board .cell[data-cell="${id}"]`);
    if (!hit.ok) unhittable.push(`${id}:${hit.reason}`);
  }
  check(area, 'the expert cell targets are all hittable', unhittable.length === 0, unhittable.join(', ') || 'all hittable');

  // A real click on an expert-only cell selects it and takes a digit from the 1..14 pad.
  await guarded(area, 'an expert-only cell can be clicked and filled', async () => {
    const filled = await page.evaluate(() => {
      const api = window.__shapeShift;
      api.actions.restart();
      const doll = document.querySelector('#board .cell[data-cell="L14"] .cell-hit');
      const r = doll.getBoundingClientRect();
      doll.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
      const selected = api.game().selected;
      const g = api.game();
      const SH = api.engine.Model.modelFor('hell-efg');
      if (g.givens.L14 == null) api.actions.input(SH.solve(g.givens)[0].L14);
      return { selected, value: api.game().values.L14 };
    });
    assert.strictEqual(filled.selected, 'L14', 'clicking L14 did not select it');
    assert.ok(filled.value != null, 'L14 did not take a value from the pad');
    return `L14 selected and filled (${filled.value})`;
  });

  await page.screenshot({ path: path.join(SHOT_DIR, 'hell-expert-28cell-board.png') });
}

/** The expert board's layout: no overflow, every control reachable (incl. digits 13 and 14), at each key viewport. */
async function runHellExpertLayoutSuite(page, viewport) {
  const area = `layout-hell-expert/${viewport.name}`;
  await switchToHellExpert(page);
  const o = await overflow(page);
  check(area, 'no horizontal overflow', o.docScrollWidth <= o.winWidth + 1 && o.bodyScrollWidth <= o.winWidth + 1,
    `doc=${o.docScrollWidth} body=${o.bodyScrollWidth} window=${o.winWidth}`);

  const scroll = await canScroll(page);
  check(area, 'content reachable (fits or scrolls)', scroll.fits || scroll.reached > 0,
    `fits=${scroll.fits} scrolledTo=${scroll.reached}`);

  const controls = ['#openBtn', '#foldBtn', '#notesBtn', '#eraseBtn', '#undoBtn', '#hintBtn', '#restartBtn', '#rulesBtn'];
  for (let d = 1; d <= 14; d += 1) controls.push(`#numpad button[data-digit="${d}"]`);
  controls.push('#padErase');
  for (const sel of controls) {
    const hit = await hitTest(page, sel);
    check(area, `hittable ${sel}`, hit.ok, hit.reason);
  }

  for (const id of ['L1', 'L7', 'L14', 'R1', 'R7', 'R14']) {
    const hit = await hitTest(page, `#board .cell[data-cell="${id}"]`);
    check(area, `hittable cell ${id}`, hit.ok, hit.reason);
  }

  fs.mkdirSync(SHOT_DIR, { recursive: true });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(SHOT_DIR, `hell-expert-${viewport.name}.png`) });
}

/** The expert FOLD workspace: fourteen pair cards, each summing to 15, each a working two-cell control. */
async function runHellExpertFoldSuite(page, label, shotName) {
  const area = `fold-hell-expert/${label}`;
  await switchToHellExpert(page);
  await page.evaluate(() => {
    window.localStorage.removeItem('shapeshift-hell-efg:fold-guide');
    window.__shapeShift.actions.setFold('fold');
  });
  await page.waitForTimeout(650);

  const fold = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('#foldPairs .fold-pair'));
    const text = document.getElementById('foldStripNote').textContent.replace(/\s+/g, ' ').trim();
    const guide = document.getElementById('foldGuide').textContent.replace(/\s+/g, ' ').trim();
    return {
      count: cards.length,
      slots: document.querySelectorAll('#foldPairs .fold-slot').length,
      readouts: cards.map((c) => c.querySelector('.fold-pair-sum').textContent.trim()),
      cols: getComputedStyle(document.getElementById('foldPairs')).gridTemplateColumns.split(' ').length,
      text,
      guide,
      overflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
    };
  });
  check(area, 'FOLD renders fourteen pair cards', fold.count === 14, String(fold.count));
  check(area, 'each pair card holds two real cells (28 slots)', fold.slots === 28, String(fold.slots));
  check(area, 'the pair cards are laid out in the widest grid', fold.cols >= 5, `columns=${fold.cols}`);
  check(area, 'the FOLD copy names the expert rule (pairs summing to 15)',
    /\b14 pairs\b/i.test(fold.text) && /adding up to 15/.test(fold.text), fold.text.slice(0, 160));
  check(area, 'the one-off guide also names the fold target 15',
    /adds up to 15/.test(fold.guide), fold.guide.slice(0, 160));
  const sample = fold.readouts.slice(0, 2).join(' | ');
  check(area, 'every pair readout states the sum relation', fold.readouts.every((r) => /= 15/.test(r)), sample);
  check(area, 'folding the expert board causes no horizontal overflow', fold.overflow, String(fold.overflow));

  const unhittable = [];
  for (const id of ['L1', 'L7', 'L14', 'R1', 'R7', 'R14']) {
    const hit = await hitTest(page, `#foldPairs .fold-slot[data-cell="${id}"]`);
    if (!hit.ok) unhittable.push(`${id}:${hit.reason}`);
  }
  check(area, 'every expert pair slot is a hittable target', unhittable.length === 0, unhittable.join(', ') || 'all hittable');

  await guarded(area, 'a value typed in the FOLD workspace lands on the board', async () => {
    const linked = await page.evaluate(() => {
      const api = window.__shapeShift;
      api.actions.restart();
      const slot = document.querySelector('#foldPairs .fold-slot[data-cell="R3"]');
      const r = slot.getBoundingClientRect();
      slot.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
      const selected = api.game().selected;
      const g = api.game();
      const SH = api.engine.Model.modelFor('hell-efg');
      if (g.givens.R3 == null) api.actions.input(SH.solve(g.givens)[0].R3);
      return { selected, board: api.game().values.R3, foldView: api.game().foldView };
    });
    assert.strictEqual(linked.selected, 'R3', 'the fold slot did not select its cell');
    assert.ok(linked.board != null, 'the entry did not reach the board');
    assert.strictEqual(linked.foldView, 'fold', 'folding was silently left');
    return `R3 = ${linked.board} from the fold workspace`;
  });

  await page.screenshot({ path: path.join(SHOT_DIR, shotName) });
}

/**
 * V3 : the added-rule surface. A V3 board carries relations the wing/fold strokes cannot show (Rule
 * D's cross-wing veins, and rules E Balance / F Triad / G Equal Gap). The brief's contract is that no
 * key restriction lives only in the solver: every rule the board enforces must appear both as a rail
 * chip the player can tap and as an explained line in the Rules panel. This suite proves that against
 * the very state the UI renders, and that focusing one rule lights its cells while dimming the rest.
 */
async function runExtraRulesSuite(page) {
  const area = 'extra-rules';

  // Hard (season) addresses the brand-new hard-ef stream: 24 cells, rules E and F, no D.
  await page.evaluate(() => window.__shapeShift.actions.setDifficulty('hard'));
  await page.waitForFunction(() => window.__shapeShift.difficulty() === 'hard-ef'
    && document.querySelectorAll('#board .cell').length === 24, null, { timeout: 8000 });
  const hard = await page.evaluate(() => {
    const api = window.__shapeShift;
    const rail = document.getElementById('rulesRail');
    const extra = document.querySelector('[data-role="rules-extra"]');
    return {
      rules: api.rules().map((r) => r.id),
      samples: api.rules().map((r) => r.sample),
      chips: Array.from(rail.querySelectorAll('.rule-chip')).map((c) => c.dataset.rule),
      railHidden: rail.hidden,
      items: Array.from(extra.querySelectorAll('.rules-extra-item')).map((p) => p.dataset.rule),
      extraHidden: extra.hidden,
    };
  });
  check(area, 'Hard (hard-ef) enforces exactly the E and F families', JSON.stringify(hard.rules) === JSON.stringify(['E', 'F']), JSON.stringify(hard.rules));
  check(area, 'Hard shows one rail chip per enforced rule', JSON.stringify(hard.chips) === JSON.stringify(['E', 'F']) && hard.railHidden === false, JSON.stringify(hard.chips));
  check(area, 'Hard names every enforced rule in the Rules panel', JSON.stringify(hard.items) === JSON.stringify(['E', 'F']) && hard.extraHidden === false, JSON.stringify(hard.items));

  // Hell (season) addresses hell-efg: 28 cells, rules D, E, F and G.
  await switchToHellExpert(page);
  const hell = await page.evaluate(() => {
    const api = window.__shapeShift;
    const rail = document.getElementById('rulesRail');
    const extra = document.querySelector('[data-role="rules-extra"]');
    return {
      rules: api.rules().map((r) => r.id),
      samples: api.rules().map((r) => r.sample),
      chips: Array.from(rail.querySelectorAll('.rule-chip')).map((c) => c.dataset.rule),
      items: Array.from(extra.querySelectorAll('.rules-extra-item')).map((p) => p.dataset.rule),
    };
  });
  check(area, 'Hell (hell-efg) enforces D, E, F and G with no duplicate chip', JSON.stringify(hell.rules) === JSON.stringify(['D', 'E', 'F', 'G']), JSON.stringify(hell.rules));
  check(area, 'Hell shows one rail chip per enforced rule', JSON.stringify(hell.chips) === JSON.stringify(['D', 'E', 'F', 'G']), JSON.stringify(hell.chips));
  check(area, 'Hell names every enforced rule in the Rules panel', JSON.stringify(hell.items) === JSON.stringify(['D', 'E', 'F', 'G']), JSON.stringify(hell.items));
  check(area, 'every enforced rule carries a readable worked example', hell.samples.every((s) => typeof s === 'string' && s.length > 3), JSON.stringify(hell.samples));

  await guarded(area, 'tapping a rule chip lights its cells and dims the rest', async () => {
    const focus = await page.evaluate(() => {
      const api = window.__shapeShift;
      const fRule = api.rules().find((r) => r.id === 'F');
      api.setRuleFocus('F');
      const lines = Array.from(document.querySelectorAll('#board .rule-line'));
      return {
        focus: api.ruleFocus(),
        fCells: fRule.cells.slice(),
        dimmed: Array.from(new Set(lines.filter((l) => l.classList.contains('dimmed')).map((l) => l.getAttribute('data-rule')))),
        litCells: Array.from(document.querySelectorAll('#board .cell.rule-focus')).map((c) => c.dataset.cell),
        pressed: Array.from(document.querySelectorAll('#rulesRail .rule-chip'))
          .filter((c) => c.getAttribute('aria-pressed') === 'true').map((c) => c.dataset.rule),
      };
    });
    assert.strictEqual(focus.focus, 'F', 'the chip did not focus its rule');
    assert.deepStrictEqual(focus.pressed, ['F'], 'the rail did not mark exactly the focused chip pressed');
    assert.ok(!focus.dimmed.includes('F'), 'the focused rule lines were dimmed');
    assert.ok(focus.dimmed.length > 0, 'no other rule lines were dimmed');
    assert.strictEqual(focus.litCells.slice().sort().join(','), focus.fCells.slice().sort().join(','),
      `focus lit ${focus.litCells.join(',')}, expected ${focus.fCells.join(',')}`);
    return `focus F lit ${focus.litCells.length} cells, dimmed ${focus.dimmed.join('/')}`;
  });

  await page.evaluate(() => window.__shapeShift.setRuleFocus(null));
  const cleared = await page.evaluate(() => ({
    focus: window.__shapeShift.ruleFocus(),
    dimmed: document.querySelectorAll('#board .rule-line.dimmed').length,
    lit: document.querySelectorAll('#board .cell.rule-focus').length,
  }));
  check(area, 'clearing the focus dims nothing and lights nothing', cleared.focus === null && cleared.dimmed === 0 && cleared.lit === 0, JSON.stringify(cleared));

  await page.screenshot({ path: path.join(SHOT_DIR, 'hell-efg-extra-rules.png') });

  // §7 - the completion feedback on the NEW board. Because hell-efg adds E/F/G on top of the base
  // rules, a finished board can satisfy every A/B/C/D rule and still break an added family. That
  // case must read as "full but not solved" (a rule-conflict count plus the Check Board affordance),
  // never as a silent dead end, and a finished board that satisfies every rule must play the win.
  // The conflicting board is built from the base model itself: the wrapped model has one solution
  // per clue set, but the base model has several, so one of them breaks the new rules - a real
  // violating completion rather than a synthetic counter.
  await guarded(area, 'a hell-efg board that breaks only E/F/G is flagged, not completed', async () => {
    await page.evaluate(() => window.__shapeShift.actions.restart());
    await page.waitForTimeout(60);
    const built = await page.evaluate(() => {
      const api = window.__shapeShift;
      const base = api.engine.Model.modelFor('hell-expert');
      const wrap = api.engine.Model.modelFor('hell-efg');
      const givens = api.game().givens;
      const violating = base.solve(givens).find((b) => wrap.extraViolations(b).size > 0);
      if (!violating) return { found: false };
      for (const id of wrap.CELL_IDS.filter((c) => givens[c] == null)) { api.actions.select(id); api.actions.input(violating[id]); }
      const s = api.game();
      return {
        found: true,
        completed: s.completed,
        ...api.engine.GameState.progress(s),
        stuck: document.getElementById('stuckBanner').classList.contains('show'),
        title: document.getElementById('stuckTitle').textContent,
        sub: document.getElementById('stuckSub').textContent,
        done: document.getElementById('doneBanner').classList.contains('show'),
        flying: api.flightActive(),
        modal: api.completeModalVisible(),
      };
    });
    assert.ok(built.found, 'the wrapped model exposed no base-legal but extra-illegal completion');
    assert.strictEqual(built.completed, false, 'a rule-breaking full board was reported complete');
    assert.strictEqual(built.filled, built.total, `board not full (${built.filled}/${built.total})`);
    assert.ok(built.conflicts > 0, 'the E/F/G conflict was invisible to the player');
    assert.strictEqual(built.stuck, true, 'the stuck banner never showed on a full-but-wrong board');
    assert.strictEqual(built.title, 'Not solved yet', built.title);
    assert.ok(/break a rule/.test(built.sub) && /Check Board/.test(built.sub), built.sub);
    assert.strictEqual(built.done, false, 'the done banner showed on an unsolved board');
    assert.strictEqual(built.flying, false, 'the win flight ran on an unsolved board');
    assert.strictEqual(built.modal, false, 'the result card showed on an unsolved board');
    const checkBtn = await page.evaluate(() => {
      const b = document.getElementById('checkBoardBtn');
      return { present: Boolean(b), visible: b ? getComputedStyle(b).display !== 'none' : false };
    });
    assert.ok(checkBtn.present && checkBtn.visible, 'Check Board is not offered');
    return `full=${built.filled}/${built.total} conflicts=${built.conflicts}`;
  });

  await guarded(area, 'Check Board points at the cells that break a rule', async () => {
    const flagged = await page.evaluate(() => {
      const api = window.__shapeShift;
      const n = api.actions.checkBoard();
      return {
        n,
        pulsing: document.getElementById('board').classList.contains('shift-flagging'),
        marked: Array.from(document.querySelectorAll('#board .cell.conflict')).map((c) => c.dataset.cell),
      };
    });
    assert.ok(flagged.n > 0, `checkBoard flagged ${flagged.n} cells`);
    assert.strictEqual(flagged.pulsing, true, 'the board did not pulse after Check Board');
    assert.strictEqual(flagged.marked.length, flagged.n, `marked ${flagged.marked.length} of ${flagged.n}`);
    return `flagged ${flagged.n}: ${flagged.marked.join(',')}`;
  });

  await guarded(area, 'a fully valid hell-efg board plays the win', async () => {
    await page.evaluate(() => window.__shapeShift.actions.restart());
    await page.waitForTimeout(60);
    await solveBoard(page);
    const flying = await mountedFlight(page);
    assert.strictEqual(flying.active, true, 'the win flight did not start on a valid board');
    await page.waitForFunction(() => window.__shapeShift.completeModalVisible(), null, { timeout: 8000 });
    const done = await page.evaluate(() => ({
      modal: window.__shapeShift.completeModalVisible(),
      flying: window.__shapeShift.flightActive(),
      banner: document.getElementById('doneBanner').classList.contains('show'),
      stuck: document.getElementById('stuckBanner').classList.contains('show'),
      completed: window.__shapeShift.game().completed,
    }));
    assert.strictEqual(done.completed, true, 'a valid board was not reported complete');
    assert.strictEqual(done.modal, true, 'the result card did not arrive');
    assert.strictEqual(done.flying, false, 'the flight did not retire when the card arrived');
    assert.strictEqual(done.banner, true, 'the done banner did not show');
    assert.strictEqual(done.stuck, false, 'the stuck banner showed on a solved board');
    return 'flight -> card -> banner';
  });
}

/**
 * V3 fold-connector fix : an added-rule connector (Rule D cross-wing veins, Rule E balances, Rule F
 * triads, Rule G equal gaps) is stored as the *cell ids* it joins, and its path is re-derived from
 * those ids in the same user space as the cells, with the fold's own affine map applied to the whole
 * layer. So every connector vertex must land on the rendered centre of the cell it names - in OPEN
 * and in FOLD alike - whatever the viewBox scale, the fold transform or a resize.
 *
 * The proof is taken in *screen* space, after every transform (`getScreenCTM` on the path, the cell
 * face's `getBoundingClientRect`), so a line that merely looks close, or that keeps its OPEN
 * coordinates once folded, is caught. The id-to-vertex binding is asserted too (one vertex per named
 * cell), so "fixing only the start of the line" cannot pass. `labelConnectorNodes` marks each real
 * node before the shot, so the saved pictures name D/E/F/G's cells instead of leaving it to the eye.
 */
function labelConnectorNodes(page) {
  return page.evaluate(() => {
    const api = window.__shapeShift;
    const layer = document.querySelector('#board .extra-rule-layer');
    document.querySelectorAll('.connector-node-overlay').forEach((n) => n.remove());
    const colors = { D: '#ffb060', E: '#4fd0b0', F: '#a89aff', G: '#ff96be' };
    const overlay = document.createElement('div');
    overlay.className = 'connector-node-overlay';
    overlay.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9';
    for (const line of layer.querySelectorAll('.rule-line')) {
      const rule = line.getAttribute('data-rule');
      for (const id of (line.getAttribute('data-cells') || '').split(' ').filter(Boolean)) {
        const r = api.image.cellRect(id);
        const tag = document.createElement('span');
        tag.textContent = `${rule}\u00b7${id}`;
        tag.style.cssText = `position:fixed;left:${r.x + r.width / 2}px;top:${r.y + r.height * 0.16}px;`
          + 'transform:translate(-50%,-100%);white-space:nowrap;font:700 11px/1.1 system-ui,sans-serif;'
          + `color:${colors[rule] || '#fff'};text-shadow:0 0 3px #05070f,0 0 3px #05070f,0 0 3px #05070f`;
        overlay.appendChild(tag);
      }
    }
    document.body.appendChild(overlay);
  });
}
function clearConnectorNodes(page) {
  return page.evaluate(() => document.querySelectorAll('.connector-node-overlay').forEach((n) => n.remove()));
}

async function runConnectorSuite(page, viewport) {
  const area = `connectors/${viewport.name}`;
  const shot = (name) => page.screenshot({ path: path.join(SHOT_DIR, name) });
  // The labelled shots are taken of the whole butterfly, so the board is centred in the viewport
  // first (the cells and the overlay labels are read afterwards, at the settled scroll position).
  const frameBoard = async () => {
    await page.evaluate(() => document.querySelector('.board-wrap').scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(120);
  };

  const measure = () => page.evaluate(() => {
    const board = document.getElementById('board');
    const layer = board.querySelector('.extra-rule-layer');
    const cellsLayer = document.getElementById('cellsLayer');
    const api = window.__shapeShift;
    const lines = Array.from(layer.querySelectorAll('.rule-line'));
    const items = lines.map((node) => {
      const ids = (node.getAttribute('data-cells') || '').split(' ').filter(Boolean);
      const verts = (node.getAttribute('d') || '').split(/[ML]/).slice(1)
        .map((s) => s.trim().split(/\s+/).map(Number));
      const m = node.getScreenCTM();
      let worst = 0;
      let at = '';
      ids.forEach((id, i) => {
        const [ux, uy] = verts[i];
        const pt = new DOMPoint(ux, uy).matrixTransform(m);
        const r = api.image.cellRect(id);
        const d = Math.hypot(pt.x - (r.x + r.width / 2), pt.y - (r.y + r.height / 2));
        if (d > worst) { worst = d; at = id; }
      });
      return { rule: node.getAttribute('data-rule'), cells: ids, verts: verts.length, worst, at };
    });
    return {
      folded: board.classList.contains('is-fold'),
      lines: items,
      underCells: Boolean(layer.compareDocumentPosition(cellsLayer) & Node.DOCUMENT_POSITION_FOLLOWING),
      inert: getComputedStyle(layer).pointerEvents === 'none',
      restOpacity: lines.length ? Number(getComputedStyle(lines[0]).opacity) : null,
    };
  });

  const verify = async (label, count, rules, folded) => {
    const m = await measure();
    const worst = Math.max(0, ...m.lines.map((l) => l.worst));
    const bound = m.lines.every((l) => l.verts === l.cells.length && l.cells.length >= 2);
    check(area, `${label}: ${count} connectors bind every node of every relation`, m.lines.length === count,
      m.lines.map((l) => `${l.rule}[${l.cells.join('+')}]`).join(' '));
    check(area, `${label}: the families are exactly ${rules.join('/')}`,
      m.lines.map((l) => l.rule).sort().join(',') === rules.slice().sort().join(','),
      m.lines.map((l) => l.rule).join(','));
    check(area, `${label}: every vertex lands on its named cell (<=1px)`, worst <= 1,
      `worst=${worst.toFixed(2)}px @${(m.lines.find((l) => l.worst === worst) || {}).at || ''}`);
    check(area, `${label}: one vertex per named cell (not just the start)`, bound,
      m.lines.map((l) => `${l.rule}:${l.verts}/${l.cells.length}`).join(' '));
    check(area, `${label}: the board is ${folded ? 'folded' : 'open'}`, m.folded === folded, `folded=${m.folded}`);
    return m;
  };

  // Hard (hard-ef, 24 cells): Rule E's two balances + Rule F's triad = 3 connectors.
  await page.evaluate(() => window.__shapeShift.actions.setDifficulty('hard'));
  await page.waitForFunction(() => window.__shapeShift.difficulty() === 'hard-ef'
    && document.querySelectorAll('#board .cell').length === 24, null, { timeout: 8000 });
  await page.evaluate(() => window.__shapeShift.actions.setFold('open'));
  await page.waitForTimeout(700);

  const hardOpen = await verify('Hard OPEN', 3, ['E', 'E', 'F'], false);
  check(area, 'Hard OPEN: the connector layer is inert and painted under the cells',
    hardOpen.inert && hardOpen.underCells, `inert=${hardOpen.inert} underCells=${hardOpen.underCells}`);
  check(area, 'Hard OPEN: connectors rest at a low opacity',
    hardOpen.restOpacity !== null && hardOpen.restOpacity <= 0.7, `opacity=${hardOpen.restOpacity}`);
  await frameBoard();
  await labelConnectorNodes(page);
  await shot(`connectors-hard-OPEN-${viewport.name}.png`);
  await clearConnectorNodes(page);

  await page.evaluate(() => window.__shapeShift.actions.setFold('fold'));
  await page.waitForFunction(() => document.getElementById('board').classList.contains('is-fold'));
  await page.waitForTimeout(900);
  await verify('Hard FOLD', 3, ['E', 'E', 'F'], true);
  await frameBoard();
  await labelConnectorNodes(page);
  await shot(`connectors-hard-FOLD-${viewport.name}.png`);
  await clearConnectorNodes(page);

  await page.evaluate(() => window.__shapeShift.actions.setFold('open'));
  await page.waitForFunction(() => !document.getElementById('board').classList.contains('is-fold'));
  await page.waitForTimeout(700);
  const hardBack = await verify('Hard OPEN again', 3, ['E', 'E', 'F'], false);
  check(area, 'Hard: folding and unfolding leaves no stale connector',
    hardBack.lines.length === hardOpen.lines.length, `${hardBack.lines.length} vs ${hardOpen.lines.length}`);

  // Hell (hell-efg, 28 cells): D's two veins + E's two balances + F's triad + G's two gaps = 7.
  await switchToHellExpert(page);
  await page.evaluate(() => window.__shapeShift.actions.setFold('open'));
  await page.waitForTimeout(700);
  await verify('Hell OPEN', 7, ['D', 'D', 'E', 'E', 'F', 'G', 'G'], false);
  await frameBoard();
  await labelConnectorNodes(page);
  await shot(`connectors-hell-OPEN-${viewport.name}.png`);
  await clearConnectorNodes(page);

  await page.evaluate(() => window.__shapeShift.actions.setFold('fold'));
  await page.waitForFunction(() => document.getElementById('board').classList.contains('is-fold'));
  await page.waitForTimeout(900);
  await verify('Hell FOLD', 7, ['D', 'D', 'E', 'E', 'F', 'G', 'G'], true);
  await frameBoard();
  await labelConnectorNodes(page);
  await shot(`connectors-hell-FOLD-${viewport.name}.png`);
  await clearConnectorNodes(page);

  await page.evaluate(() => window.__shapeShift.actions.setFold('open'));
  await page.waitForFunction(() => !document.getElementById('board').classList.contains('is-fold'));
  await page.waitForTimeout(700);
  const hellBack = await verify('Hell OPEN again', 7, ['D', 'D', 'E', 'E', 'F', 'G', 'G'], false);
  check(area, 'Hell: folding and unfolding leaves no stale connector', hellBack.lines.length === 7,
    `${hellBack.lines.length}`);

  // Visual de-noising: focusing one rule brightens its connectors and fades the rest.
  await guarded(area, 'focusing a rule brightens its line and fades the others', async () => {
    const read = () => page.evaluate(() => {
      const of = (rule) => {
        const line = Array.from(document.querySelectorAll('#board .rule-line'))
          .find((n) => n.getAttribute('data-rule') === rule);
        return line ? { o: Number(getComputedStyle(line).opacity), dim: line.classList.contains('dimmed') } : null;
      };
      return { D: of('D'), E: of('E') };
    });
    await page.evaluate(() => window.__shapeShift.setRuleFocus('D'));
    await page.waitForTimeout(260);
    const focused = await read();
    await page.evaluate(() => window.__shapeShift.setRuleFocus(null));
    await page.waitForTimeout(260);
    const rest = await read();
    assert.ok(focused.D.o > focused.E.o, `focused D ${focused.D.o} not above faded E ${focused.E.o}`);
    assert.strictEqual(focused.D.dim, false, 'the focused rule line was dimmed');
    assert.strictEqual(focused.E.dim, true, 'the unrelated rule line was not dimmed');
    return `focus D=${focused.D.o} faded E=${focused.E.o} rest E=${rest.E.o}`;
  });
  await clearConnectorNodes(page);
}

/**
 * Round 10 / V3 : the difficulty regrade.
 *
 * The legacy layout (before the season) keeps the four shipped tiers and their four stream keys
 * byte-for-byte. The season layout relabels them (Beginner | Easy | Medium | Hard | Hell), adds the
 * two brand-new V3 boards as Hard and Hell, and keeps every published puzzle, save and rule version
 * keyed by the OLD stream key. The browser-level proof of that is: for each shipped key the season
 * still addresses, the legacy tier and the season tier that share the key open the SAME puzzle.
 */
async function runRegradeSuite(browser, base) {
  const area = 'regrade';

  const legacy = await openGame(browser, withQuery(base, LEGACY_GATE), { width: 1440, height: 900 });
  const season = await openGame(browser, withQuery(base, SEASON_GATE), { width: 1440, height: 900 });
  try {
    const readBar = (page) => page.evaluate(() => {
      const api = window.__shapeShift;
      const opts = Array.from(document.querySelectorAll('#difficultySwitch .difficulty-option'))
        .map((b) => ({ id: b.dataset.difficulty, label: b.textContent.replace(/\s+/g, ' ').trim() }));
      return {
        opts,
        tiers: api.tiers(),
        regradeActive: api.regradeActive(),
        report: api.regradeReport(),
      };
    });

    const lbar = await readBar(legacy.page);
    check(area, 'legacy: the bar is the four shipped tiers, in order',
      JSON.stringify(lbar.opts.map((o) => o.id)) === JSON.stringify(['easy', 'medium', 'hard', 'hell']),
      JSON.stringify(lbar.opts.map((o) => o.id)));
    check(area, 'legacy: the labels are Easy, Medium, Hard, Hell',
      JSON.stringify(lbar.opts.map((o) => o.label)) === JSON.stringify(['Easy', 'Medium', 'Hard', 'Hell']),
      JSON.stringify(lbar.opts.map((o) => o.label)));
    check(area, 'legacy: the regrade reports itself off', lbar.regradeActive === false, String(lbar.regradeActive));
    check(area, 'legacy: each tier addresses its own stream key',
      JSON.stringify(lbar.tiers.map((t) => [t.tier, t.streamKey]))
        === JSON.stringify([['easy', 'easy'], ['medium', 'medium'], ['hard', 'hard'], ['hell', 'hell']]),
      JSON.stringify(lbar.tiers.map((t) => [t.tier, t.streamKey])));

    const sbar = await readBar(season.page);
    check(area, 'season: the bar is Beginner | Easy | Medium | Hard | Hell, in order',
      JSON.stringify(sbar.opts.map((o) => o.id)) === JSON.stringify(['beginner', 'easy', 'medium', 'hard', 'hell']),
      JSON.stringify(sbar.opts.map((o) => o.id)));
    check(area, 'season: the labels read Beginner, Easy, Medium, Hard, Hell',
      JSON.stringify(sbar.opts.map((o) => o.label)) === JSON.stringify(['Beginner', 'Easy', 'Medium', 'Hard', 'Hell']),
      JSON.stringify(sbar.opts.map((o) => o.label)));
    check(area, 'season: the regrade reports itself on', sbar.regradeActive === true, String(sbar.regradeActive));
    // The Medium tier is the one DUAL tier: its stream key is the day's pre-determined variant, so it
    // is resolved to one of the two shipped keys rather than a fixed one.
    const mediumStream = (sbar.tiers.find((t) => t.tier === 'medium') || {}).streamKey;
    const mapping = sbar.tiers.map((t) => [t.tier, t.streamKey]);
    check(area, 'season: the four stable tiers address their V3 stream keys; Medium the day\'s variant',
      mapping.length === 5
        && mapping[0][0] === 'beginner' && mapping[0][1] === 'easy'
        && mapping[1][0] === 'easy' && mapping[1][1] === 'medium'
        && mapping[2][0] === 'medium' && (mapping[2][1] === 'hard' || mapping[2][1] === 'hell')
        && mapping[3][0] === 'hard' && mapping[3][1] === 'hard-ef'
        && mapping[4][0] === 'hell' && mapping[4][1] === 'hell-efg',
      JSON.stringify(mapping));
    check(area, 'season: Beginner is reachable but is not a ranked tier',
      sbar.tiers[0].beginner === true && sbar.tiers[0].ranking === false
        && sbar.tiers.slice(1).every((t) => t.ranking === true && t.beginner === false),
      JSON.stringify(sbar.tiers.map((t) => [t.tier, t.ranking, t.beginner])));

    const rep = sbar.report || {};
    check(area, 'the data-protection report keeps all four legacy keys and adds only hard-ef and hell-efg',
      rep.preservedLegacyKeys === true
        && JSON.stringify(rep.addedStreamKeys) === JSON.stringify(['hard-ef', 'hell-efg'])
        && JSON.stringify(rep.renamedStreamKeys) === JSON.stringify([]),
      JSON.stringify(rep));

    // For each shipped key the season still addresses, the legacy tier and the season tier that share
    // the key must open the very same puzzle - id, rule version and givens. This is the browser-level
    // proof that the regrade relabels levels without touching a single published byte. The Medium tier
    // is checked against whichever of the two shipped streams the day picked; the two new V3 streams
    // (hard-ef, hell-efg) are brand-new and never claim an old puzzle.
    const pairsToCheck = [['easy', 'beginner'], ['medium', 'easy'], [mediumStream, 'medium']];
    for (const [legacyTier, seasonTier] of pairsToCheck) {
      await guarded(area, `the ${legacyTier} puzzle is identical under the legacy and season labels`, async () => {
        await legacy.page.evaluate((id) => window.__shapeShift.actions.setDifficulty(id), legacyTier);
        await legacy.page.waitForFunction((id) => window.__shapeShift.difficulty() === id, legacyTier, { timeout: 5000 });
        await season.page.evaluate((id) => window.__shapeShift.actions.setDifficulty(id), seasonTier);
        await season.page.waitForFunction((s) => window.__shapeShift.difficulty() === s, legacyTier, { timeout: 8000 });
        const grab = (page) => page.evaluate(() => {
          const g = window.__shapeShift.game();
          return { stream: window.__shapeShift.difficulty(), id: g.id, ruleVersion: g.ruleVersion, givens: JSON.stringify(g.givens) };
        });
        const a = await grab(legacy.page);
        const b = await grab(season.page);
        assert.strictEqual(a.stream, legacyTier, `legacy tier resolved to ${a.stream}`);
        assert.strictEqual(b.stream, legacyTier, `season tier resolved to ${b.stream}`);
        assert.strictEqual(b.id, a.id, `puzzle id differs: ${a.id} vs ${b.id}`);
        assert.strictEqual(b.ruleVersion, a.ruleVersion, `rule version differs: ${a.ruleVersion} vs ${b.ruleVersion}`);
        assert.strictEqual(b.givens, a.givens, 'the published givens differ under the two labels');
        return `${legacyTier} \u2261 season "${seasonTier}" \u00b7 ${a.id}`;
      });
    }

    // Every season tier opens the board its stream key ships: 12 / 16 / (20 or 24) / 24 / 28 cells.
    const mediumCells = mediumStream === 'hard' ? 20 : 24;
    const expected = [
      ['beginner', 'easy', 12], ['easy', 'medium', 16], ['medium', mediumStream, mediumCells],
      ['hard', 'hard-ef', 24], ['hell', 'hell-efg', 28],
    ];
    for (const [tier, stream, cells] of expected) {
      await guarded(area, `the season "${tier}" tier opens the ${cells}-cell board`, async () => {
        await season.page.evaluate((id) => window.__shapeShift.actions.setDifficulty(id), tier);
        await season.page.waitForFunction((s) => window.__shapeShift.difficulty() === s, stream, { timeout: 8000 });
        const got = await season.page.evaluate(() => {
          const api = window.__shapeShift;
          const g = api.game();
          return {
            tier: api.tier(), stream: api.difficulty(), cells: document.querySelectorAll('#board .cell').length,
            pad: document.querySelectorAll('#numpad button[data-digit]').length, givens: Object.keys(g.givens).length,
          };
        });
        assert.strictEqual(got.tier, tier, `active tier is ${got.tier}`);
        assert.strictEqual(got.stream, stream, `active stream is ${got.stream}`);
        assert.strictEqual(got.cells, cells, `board drew ${got.cells} cells`);
        assert.strictEqual(got.pad, cells / 2, `number pad shows ${got.pad} digits`);
        return `${tier} -> ${stream} \u00b7 ${cells} cells \u00b7 ${got.givens} clues`;
      });
    }

    // Switching across all five season tiers must never leak one board into another.
    await guarded(area, 'switching across the five season tiers never leaks a board', async () => {
      const before = await season.page.evaluate(() => {
        const api = window.__shapeShift;
        api.actions.setDifficulty('beginner');
        const S = api.engine.ShapeShift;
        const g = api.game();
        const id = S.CELL_IDS.find((c) => g.givens[c] == null);
        api.actions.select(id);
        api.actions.input(S.solve(g.givens)[0][id]);
        return { stream: api.difficulty(), values: JSON.stringify(api.game().values), id: api.puzzle.id };
      });
      for (const tier of ['easy', 'medium', 'hard', 'hell', 'beginner']) {
        await season.page.evaluate((id) => window.__shapeShift.actions.setDifficulty(id), tier);
        await season.page.waitForTimeout(60);
      }
      const after = await season.page.evaluate(() => ({ stream: window.__shapeShift.difficulty(), values: JSON.stringify(window.__shapeShift.game().values), id: window.__shapeShift.puzzle.id }));
      assert.strictEqual(after.stream, 'easy', `landed on ${after.stream}`);
      assert.strictEqual(after.id, before.id, 'the Beginner daily changed while other tiers were open');
      assert.strictEqual(after.values, before.values, 'the Beginner board changed while other tiers were open');
      return 'Beginner board intact after a full five-tier round trip';
    });
  } finally {
    await legacy.context.close().catch(() => {});
    await season.context.close().catch(() => {});
  }
}

/**
 * Round 5.4 : the in-page difficulty switch.
 *
 * Easy and Medium each ship a real, generated daily board. The bar names the two levels above them
 * so the roadmap is visible, and both are *disabled* rather than hidden: a click may do nothing at
 * all, and it must never start a board the generator never produced, never change the daily puzzle
 * and never write into another level's namespace. Switching to Medium is an in-place move to
 * Medium's own board, and a level switch must never carry an entry across boards. These checks pin
 * all of that down.
 */
async function runDifficultySuite(page) {
  const area = 'difficulty';

  const bar = await page.evaluate(() => {
    const options = Array.from(document.querySelectorAll('#difficultySwitch .difficulty-option'));
    return {
      ids: options.map((b) => b.dataset.difficulty),
      labels: options.map((b) => b.textContent.replace(/\s+/g, ' ').trim()),
      disabled: options.map((b) => b.disabled),
      ariaDisabled: options.map((b) => b.getAttribute('aria-disabled')),
      pressed: options.map((b) => b.getAttribute('aria-pressed')),
      active: options.map((b) => b.classList.contains('active')),
      activeDifficulty: window.__shapeShift.difficulty(),
    };
  });

  check(area, 'the bar offers Easy, Medium, Hard and Hell in that order',
    JSON.stringify(bar.ids) === JSON.stringify(['easy', 'medium', 'hard', 'hell']), JSON.stringify(bar.ids));
  check(area, 'Easy is the selected level of the four',
    bar.activeDifficulty === 'easy' && bar.active[0] === true && bar.pressed[0] === 'true',
    `active=${JSON.stringify(bar.active)} pressed=${JSON.stringify(bar.pressed)}`);
  check(area, 'Easy, Medium, Hard and Hell are all playable and enabled',
    bar.disabled.every((d) => d === false) && bar.ariaDisabled.every((a) => a == null),
    `disabled=${JSON.stringify(bar.disabled)} aria=${JSON.stringify(bar.ariaDisabled)}`);
  check(area, 'every level reads as its own playable name',
    bar.labels[0] === 'Easy' && bar.labels[1] === 'Medium' && bar.labels[2] === 'Hard'
      && bar.labels[3] === 'Hell',
    JSON.stringify(bar.labels));

  // A real, in-progress Easy position, remembered so the Hell switch can prove it hands the board
  // back untouched.
  await page.evaluate(() => { window.localStorage.clear(); window.__shapeShift.actions.restart(); });
  const before = await page.evaluate(() => {
    const api = window.__shapeShift;
    const S = api.engine.ShapeShift;
    const g = api.game();
    const id = S.CELL_IDS.find((c) => g.givens[c] == null);
    api.actions.select(id);
    api.actions.input(S.solve(g.givens)[0][id]);
    return { values: JSON.stringify(api.game().values), puzzleId: api.puzzle.id, difficulty: api.difficulty() };
  });

  await guarded(area, "clicking Hell switches in place to Hell's own 24-cell butterfly", async () => {
    await page.evaluate(() => {
      document.querySelector('#difficultySwitch .difficulty-option[data-difficulty="hell"]').click();
    });
    await page.waitForTimeout(150);
    const hell = await page.evaluate(() => {
      const E = window.__shapeShift.engine;
      const SH = E.Model.modelFor('hell');
      const g = window.__shapeShift.game();
      const active = document.querySelector('#difficultySwitch .difficulty-option[data-difficulty="hell"]');
      const gate = SH.dualNecessity(g.givens);
      const logic = E.LogicSolver.logicSolve(g.givens, SH);
      return {
        difficulty: window.__shapeShift.difficulty(),
        id: window.__shapeShift.puzzle.id,
        puzzleDifficulty: window.__shapeShift.puzzle.difficulty,
        active: active ? active.classList.contains('active') : false,
        ruleVersion: g.ruleVersion,
        unique: gate.unique,
        foldsNecessary: gate.foldsNecessary,
        veinsNecessary: gate.veinsNecessary,
        solved: logic.solved,
        cells: SH.CELL_IDS.length,
        wing: SH.WING_VALUES.length,
        foldSum: SH.FOLD_SUM,
        pairs: E.GameState.foldPairs(g).length,
        domCells: document.querySelectorAll('#board .cell').length,
        padDigits: document.querySelectorAll('#numpad button[data-digit]').length,
        elevenKey: document.querySelector('#numpad button[data-digit="11"]') ? 'yes' : 'no',
        twelveKey: document.querySelector('#numpad button[data-digit="12"]') ? 'yes' : 'no',
        notesPerCell: document.querySelectorAll('#board .cell[data-cell="L1"] .note').length,
        givenCount: Object.keys(g.givens).length,
      };
    });
    assert.strictEqual(hell.difficulty, 'hell', 'Hell did not become the active level');
    assert.strictEqual(hell.active, true, 'the Hell button is not marked active');
    assert.ok(/-hell-/.test(hell.id), `puzzle id is not a Hell id: ${hell.id}`);
    assert.strictEqual(hell.puzzleDifficulty, 'hell', 'the payload disagrees with the active level');
    assert.strictEqual(hell.ruleVersion, 'shape-shift-hell-rules-v1', 'Hell is not on its own rule version');
    // The 24-cell geometry: twelve cells per wing, values 1..12, fold sum 13, twelve pairs.
    assert.strictEqual(hell.cells, 24, 'Hell is not a 24-cell board');
    assert.strictEqual(hell.domCells, 24, 'the board did not draw all 24 cells');
    assert.strictEqual(hell.wing, 12, 'Hell is not a 12-value wing');
    assert.strictEqual(hell.foldSum, 13, 'Hell fold sum is not 13');
    assert.strictEqual(hell.pairs, 12, 'Hell does not have twelve fold pairs');
    assert.strictEqual(hell.padDigits, 12, 'the number pad does not show the 1..12 domain');
    assert.strictEqual(hell.elevenKey, 'yes', 'the number pad is missing the eleven key');
    assert.strictEqual(hell.twelveKey, 'yes', 'the number pad is missing the twelve key');
    assert.strictEqual(hell.notesPerCell, 12, 'the pencil-mark grid is not the 1..12 domain');
    assert.ok(hell.givenCount >= 8 && hell.givenCount <= 9, `Hell clue count is out of band: ${hell.givenCount}`);
    assert.strictEqual(hell.unique, true, 'Hell puzzle is not unique');
    assert.strictEqual(hell.foldsNecessary, true, 'Hell puzzle does not need the fold rule');
    assert.strictEqual(hell.veinsNecessary, true, 'Hell puzzle does not need the vein rule');
    assert.strictEqual(hell.solved, true, 'Hell puzzle needs guessing');
    return `${hell.id} · ${hell.givenCount} clues · 24 cells · 12 pairs`;
  });

  await guarded(area, 'Hell hands the level back to Easy with the Easy board intact', async () => {
    const back = await page.evaluate(() => {
      window.__shapeShift.actions.setDifficulty('easy');
      return { difficulty: window.__shapeShift.difficulty(), values: JSON.stringify(window.__shapeShift.game().values), puzzleId: window.__shapeShift.puzzle.id };
    });
    assert.strictEqual(back.difficulty, 'easy', 'Hell did not hand the level back to Easy');
    assert.strictEqual(back.values, before.values, 'the Easy board changed while Hell was open');
    assert.strictEqual(back.puzzleId, before.puzzleId, 'the Easy daily changed while Hell was open');
    return 'Hell hands back to Easy';
  });

  await guarded(area, "clicking Medium switches in place to Medium's own 16-cell board", async () => {
    await page.evaluate(() => {
      document.querySelector('#difficultySwitch .difficulty-option[data-difficulty="medium"]').click();
    });
    await page.waitForTimeout(150);
    const medium = await page.evaluate(() => {
      const E = window.__shapeShift.engine;
      const SM = E.Model.modelFor('medium');
      const g = window.__shapeShift.game();
      const active = document.querySelector('#difficultySwitch .difficulty-option[data-difficulty="medium"]');
      const gate = SM.dualNecessity(g.givens);
      const logic = E.LogicSolver.logicSolve(g.givens, SM);
      return {
        difficulty: window.__shapeShift.difficulty(),
        id: window.__shapeShift.puzzle.id,
        puzzleDifficulty: window.__shapeShift.puzzle.difficulty,
        label: document.getElementById('difficultyLabel').textContent.trim(),
        active: active ? active.classList.contains('active') : false,
        ruleVersion: g.ruleVersion,
        unique: gate.unique,
        foldsNecessary: gate.foldsNecessary,
        veinsNecessary: gate.veinsNecessary,
        solved: logic.solved,
        cells: SM.CELL_IDS.length,
        wing: SM.WING_VALUES.length,
        foldSum: SM.FOLD_SUM,
        pairs: E.GameState.foldPairs(g).length,
        domCells: document.querySelectorAll('#board .cell').length,
        padDigits: document.querySelectorAll('#numpad button[data-digit]').length,
        notesPerCell: document.querySelectorAll(`#board .cell[data-cell="L1"] .note`).length,
        givenCount: Object.keys(g.givens).length,
      };
    });
    assert.strictEqual(medium.difficulty, 'medium', 'Medium did not become the active level');
    assert.strictEqual(medium.active, true, 'the Medium button is not marked active');
    assert.ok(/-medium-/.test(medium.id), `puzzle id is not a Medium id: ${medium.id}`);
    assert.strictEqual(medium.puzzleDifficulty, 'medium', 'the payload disagrees with the active level');
    assert.strictEqual(medium.ruleVersion, 'shape-shift-medium-rules-v1', 'Medium is not on its own rule version');
    // The 16-cell geometry: eight cells per wing, values 1..8, fold sum 9, eight pairs.
    assert.strictEqual(medium.cells, 16, 'Medium is not a 16-cell board');
    assert.strictEqual(medium.domCells, 16, 'the board did not draw all 16 cells');
    assert.strictEqual(medium.wing, 8, 'Medium is not an 8-value wing');
    assert.strictEqual(medium.foldSum, 9, 'Medium fold sum is not 9');
    assert.strictEqual(medium.pairs, 8, 'Medium does not have eight fold pairs');
    assert.strictEqual(medium.padDigits, 8, 'the number pad does not show the 1..8 domain');
    assert.strictEqual(medium.notesPerCell, 8, 'the pencil-mark grid is not the 1..8 domain');
    assert.ok(medium.givenCount >= 4 && medium.givenCount <= 5, `Medium clue count is out of band: ${medium.givenCount}`);
    assert.strictEqual(medium.unique, true, 'Medium puzzle is not unique');
    assert.strictEqual(medium.foldsNecessary, true, 'Medium puzzle does not need the fold rule');
    assert.strictEqual(medium.veinsNecessary, true, 'Medium puzzle does not need the vein rule');
    assert.strictEqual(medium.solved, true, 'Medium puzzle needs guessing');
    return `${medium.id} · ${medium.givenCount} clues · 16 cells · 8 pairs`;
  });

  await guarded(area, "clicking Hard switches in place to Hard's own 20-cell butterfly", async () => {
    await page.evaluate(() => {
      document.querySelector('#difficultySwitch .difficulty-option[data-difficulty="hard"]').click();
    });
    await page.waitForTimeout(150);
    const hard = await page.evaluate(() => {
      const E = window.__shapeShift.engine;
      const SH = E.Model.modelFor('hard');
      const g = window.__shapeShift.game();
      const active = document.querySelector('#difficultySwitch .difficulty-option[data-difficulty="hard"]');
      const gate = SH.dualNecessity(g.givens);
      const logic = E.LogicSolver.logicSolve(g.givens, SH);
      return {
        difficulty: window.__shapeShift.difficulty(),
        id: window.__shapeShift.puzzle.id,
        puzzleDifficulty: window.__shapeShift.puzzle.difficulty,
        label: document.getElementById('difficultyLabel').textContent.trim(),
        active: active ? active.classList.contains('active') : false,
        ruleVersion: g.ruleVersion,
        unique: gate.unique,
        foldsNecessary: gate.foldsNecessary,
        veinsNecessary: gate.veinsNecessary,
        solved: logic.solved,
        cells: SH.CELL_IDS.length,
        wing: SH.WING_VALUES.length,
        foldSum: SH.FOLD_SUM,
        pairs: E.GameState.foldPairs(g).length,
        domCells: document.querySelectorAll('#board .cell').length,
        padDigits: document.querySelectorAll('#numpad button[data-digit]').length,
        tenKey: document.querySelector('#numpad button[data-digit="10"]') ? 'yes' : 'no',
        notesPerCell: document.querySelectorAll('#board .cell[data-cell="L1"] .note').length,
        givenCount: Object.keys(g.givens).length,
      };
    });
    assert.strictEqual(hard.difficulty, 'hard', 'Hard did not become the active level');
    assert.strictEqual(hard.active, true, 'the Hard button is not marked active');
    assert.ok(/-hard-/.test(hard.id), `puzzle id is not a Hard id: ${hard.id}`);
    assert.strictEqual(hard.puzzleDifficulty, 'hard', 'the payload disagrees with the active level');
    assert.strictEqual(hard.ruleVersion, 'shape-shift-hard-rules-v1', 'Hard is not on its own rule version');
    // The 20-cell geometry: ten cells per wing, values 1..10, fold sum 11, ten pairs.
    assert.strictEqual(hard.cells, 20, 'Hard is not a 20-cell board');
    assert.strictEqual(hard.domCells, 20, 'the board did not draw all 20 cells');
    assert.strictEqual(hard.wing, 10, 'Hard is not a 10-value wing');
    assert.strictEqual(hard.foldSum, 11, 'Hard fold sum is not 11');
    assert.strictEqual(hard.pairs, 10, 'Hard does not have ten fold pairs');
    assert.strictEqual(hard.padDigits, 10, 'the number pad does not show the 1..10 domain');
    assert.strictEqual(hard.tenKey, 'yes', 'the number pad is missing the ten key');
    assert.strictEqual(hard.notesPerCell, 10, 'the pencil-mark grid is not the 1..10 domain');
    assert.ok(hard.givenCount >= 5 && hard.givenCount <= 6, `Hard clue count is out of band: ${hard.givenCount}`);
    assert.strictEqual(hard.unique, true, 'Hard puzzle is not unique');
    assert.strictEqual(hard.foldsNecessary, true, 'Hard puzzle does not need the fold rule');
    assert.strictEqual(hard.veinsNecessary, true, 'Hard puzzle does not need the vein rule');
    assert.strictEqual(hard.solved, true, 'Hard puzzle needs guessing');
    return `${hard.id} · ${hard.givenCount} clues · 20 cells · 10 pairs`;
  });

  await guarded(area, 'each level keeps its own board and its own storage', async () => {
    const isolation = await page.evaluate(() => {
      const E = window.__shapeShift.engine;
      const SM = E.Model.modelFor('medium');
      const api = window.__shapeShift;
      // Start on Easy and remember its exact board, so any leak from Medium is provable.
      api.actions.setDifficulty('easy');
      const easyBefore = JSON.stringify(api.game().values);
      api.actions.setDifficulty('medium');
      const cell = SM.CELL_IDS.find((id) => api.game().givens[id] == null);
      api.actions.select(cell);
      api.actions.input(5);
      const mediumValue = api.game().values[cell];
      const mediumRuleVersion = api.game().ruleVersion;
      api.saveNow();
      api.actions.setDifficulty('easy');
      return {
        keys: Object.keys(window.localStorage),
        cell,
        mediumValue,
        mediumRuleVersion,
        easyUnchanged: easyBefore === JSON.stringify(api.game().values),
        difficulty: api.difficulty(),
      };
    });
    assert.ok(isolation.cell, 'no empty Medium cell was found');
    assert.strictEqual(isolation.mediumValue, 5, 'the Medium entry was not recorded');
    assert.strictEqual(isolation.mediumRuleVersion, 'shape-shift-medium-rules-v1', 'Medium saved under the wrong rule version');
    assert.ok(isolation.easyUnchanged, 'an Easy value changed while Medium was edited');
    assert.strictEqual(isolation.difficulty, 'easy', 'Medium did not hand the level back to Easy');
    assert.ok(isolation.keys.some((k) => k.startsWith('shapeshift-easy:save')), 'no Easy save was written');
    assert.ok(isolation.keys.some((k) => k.startsWith('shapeshift-medium:save')), 'no Medium save was written');
    return isolation.keys.filter((k) => k.startsWith('shapeshift-')).sort().join(', ');
  });

  await guarded(area, "Hell keeps its own board, its own save and a real 11 / 12 entry", async () => {
    const isolation = await page.evaluate(() => {
      const E = window.__shapeShift.engine;
      const SH = E.Model.modelFor('hell');
      const api = window.__shapeShift;
      // Start on Easy and remember its exact board, so any leak from Hell is provable.
      api.actions.setDifficulty('easy');
      const easyBefore = JSON.stringify(api.game().values);
      api.actions.setDifficulty('hell');
      const cell = SH.CELL_IDS.find((id) => api.game().givens[id] == null);
      api.actions.select(cell);
      // Eleven and twelve are single values on Hell, so a two-digit entry is impossible and one
      // key press must land the whole value.
      api.actions.input(11);
      const elevenValue = api.game().values[cell];
      api.actions.undo();
      api.actions.input(12);
      const twelveValue = api.game().values[cell];
      const hellRuleVersion = api.game().ruleVersion;
      api.saveNow();
      api.actions.setDifficulty('easy');
      const keys = Object.keys(window.localStorage);
      return {
        cell,
        elevenValue,
        twelveValue,
        hellRuleVersion,
        easyUnchanged: easyBefore === JSON.stringify(api.game().values),
        difficulty: api.difficulty(),
        hellKey: keys.some((k) => k.startsWith('shapeshift-hell:save')),
      };
    });
    assert.ok(isolation.cell, 'no empty Hell cell was found');
    assert.strictEqual(isolation.elevenValue, 11, 'eleven was not entered as a single value');
    assert.strictEqual(isolation.twelveValue, 12, 'twelve was not entered as a single value');
    assert.strictEqual(isolation.hellRuleVersion, 'shape-shift-hell-rules-v1', 'Hell saved under the wrong rule version');
    assert.ok(isolation.easyUnchanged, 'an Easy value changed while Hell was edited');
    assert.strictEqual(isolation.difficulty, 'easy', 'Hell did not hand the level back to Easy');
    assert.ok(isolation.hellKey, 'no Hell save was written');
    return `cell ${isolation.cell} · 11 then 12 as single values · Hell save present`;
  });

  // The bar must not have re-mounted the game: the same mount still answers and its controls work.
  await guarded(area, 'the play controls still work after touching the bar', async () => {
    const worked = await page.evaluate(() => {
      const api = window.__shapeShift;
      const S = api.engine.ShapeShift;
      const g = api.game();
      const id = S.CELL_IDS.find((c) => g.givens[c] == null && g.values[c] == null);
      api.actions.select(id);
      api.actions.input(S.solve(g.givens)[0][id]);
      const filled = api.game().values[id];
      api.actions.undo();
      return { filled, undone: api.game().values[id] };
    });
    assert.ok(worked.filled, 'entry stopped working after touching the bar');
    assert.strictEqual(worked.undone, null, 'undo stopped working after touching the bar');
    return 'entry and undo still work';
  });

  await page.screenshot({ path: path.join(SHOT_DIR, 'difficulty-switch.png') });
}

/**
 * Round 5.4 : the one-off two-view introduction.
 *
 * It is offered once per level on first open, remembers being read, never returns on its own, and
 * can be recalled from the Rules panel. The note must be a note (never a dialog over the board) and
 * must name both views and the fact that entries do not change; this suite proves each part.
 */
async function runViewsGuideSuite(page) {
  const area = 'views-guide';

  // A first visit: fresh storage, so the note has never been read.
  await page.evaluate(() => {
    window.localStorage.removeItem('shapeshift-easy:views-guide');
    window.__shapeShift.actions.restart();
    window.__shapeShift.actions.setFold('open');
  });
  await page.waitForTimeout(120);

  const first = await page.evaluate(() => {
    const g = document.getElementById('viewsGuide');
    const board = document.querySelector('.board-wrap').getBoundingClientRect();
    const rect = g.getBoundingClientRect();
    return {
      hidden: g.hidden,
      display: getComputedStyle(g).display,
      text: g.textContent.replace(/\s+/g, ' ').trim(),
      role: g.getAttribute('role'),
      isDialog: g.getAttribute('role') === 'dialog' || g.classList.contains('modal'),
      coversBoard: g.hidden ? false : (rect.top < board.bottom && rect.bottom > board.top),
    };
  });
  check(area, 'the intro appears on a first visit', !first.hidden && first.display !== 'none',
    `hidden=${first.hidden} display=${first.display}`);
  check(area, 'the intro states both views and that entries do not change',
    /Same 12 cells/i.test(first.text) && /\bOPEN\b/.test(first.text) && /\bFOLD\b/.test(first.text)
      && /entries do not change/i.test(first.text), first.text.slice(0, 160));
  check(area, 'the intro is a note, not a dialog, and never covers the board',
    !first.isDialog && !first.coversBoard, `role=${first.role} coversBoard=${first.coversBoard}`);

  // Dismissing it remembers the choice under the level's own key.
  await page.click('#viewsGuideClose');
  const dismissed = await page.evaluate(() => ({
    hidden: document.getElementById('viewsGuide').hidden,
    stored: window.localStorage.getItem('shapeshift-easy:views-guide'),
  }));
  check(area, 'dismissing the intro remembers the choice',
    dismissed.hidden && dismissed.stored === '1', JSON.stringify(dismissed));

  // It must not come back on its own: switching views leaves it hidden.
  await page.evaluate(() => window.__shapeShift.actions.setFold('fold'));
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__shapeShift.actions.setFold('open'));
  await page.waitForTimeout(200);
  const later = await page.evaluate(() => document.getElementById('viewsGuide').hidden);
  check(area, 'the intro does not return on later views', later === true, `hidden=${later}`);

  // And it stays dismissed across a reload.
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__shapeShift && window.__shapeShift.game(), null, { timeout: 15000 });
  const afterReload = await page.evaluate(() => document.getElementById('viewsGuide').hidden);
  check(area, 'the intro stays dismissed across a reload', afterReload === true, `hidden=${afterReload}`);

  // It can be asked for again from the Rules panel, without writing a "not read" marker.
  await page.click('#rulesBtn');
  await page.waitForFunction(() => document.getElementById('rulesModal').classList.contains('show'));
  await page.click('#rulesShowIntro');
  const recalled = await page.evaluate(() => ({
    hidden: document.getElementById('viewsGuide').hidden,
    rulesShut: !document.getElementById('rulesModal').classList.contains('show'),
    stored: window.localStorage.getItem('shapeshift-easy:views-guide'),
  }));
  check(area, 'the Rules panel brings the intro back', recalled.hidden === false, String(recalled.hidden));
  check(area, 'recalling shuts the Rules panel and leaves the read marker intact',
    recalled.rulesShut && recalled.stored === '1', JSON.stringify(recalled));

  // Dismissing it again hides it and keeps the marker.
  await page.click('#viewsGuideClose');
  const reDismissed = await page.evaluate(() => ({
    hidden: document.getElementById('viewsGuide').hidden,
    stored: window.localStorage.getItem('shapeshift-easy:views-guide'),
  }));
  check(area, 're-dismissing the intro hides it and keeps the marker',
    reDismissed.hidden && reDismissed.stored === '1', JSON.stringify(reDismissed));
}

/** The separate debug mode: it may show ids and reveal the answer, but only behind `?debug=1`. */
async function runDebugSuite(browser, base) {
  const area = 'debug-mode';
  // `base` already carries the debug gate (opened via the legacy gate), so debug mode is on.
  const { context, page } = await openGame(browser, base, { width: 1440, height: 900 });
  try {
    const debug = await page.evaluate(() => {
      const bar = document.getElementById('debugBar');
      const cellIds = Array.from(document.querySelectorAll('.board .cell-id'));
      return {
        bodyDebug: document.querySelector('.shiftshift-app').classList.contains('debug'),
        barVisible: !bar.hidden && getComputedStyle(bar).display !== 'none',
        info: document.getElementById('debugInfo').textContent,
        cellIdVisible: cellIds.filter((n) => getComputedStyle(n).display !== 'none').length,
      };
    });
    check(area, 'debug bar appears only with ?debug=1', debug.bodyDebug && debug.barVisible,
      `class=${debug.bodyDebug} bar=${debug.barVisible}`);
    check(area, 'debug info carries the puzzle id and rule version',
      /shape-shift-easy-\d{4}-\d{2}-\d{2}/.test(debug.info), debug.info);
    check(area, 'cell ids are visible in debug mode', debug.cellIdVisible === 12, String(debug.cellIdVisible));

    await guarded(area, 'reveal fills the unique solution and completes the game', async () => {
      await page.click('#debugReveal');
      await page.waitForTimeout(200);
      const result = await page.evaluate(() => {
        const api = window.__shapeShift;
        const S = api.engine.ShapeShift;
        const g = api.game();
        const sol = S.solve(g.givens)[0];
        const mismatched = S.CELL_IDS.filter((id) => g.values[id] !== sol[id]);
        return { completed: g.completed, mismatched };
      });
      assert.strictEqual(result.completed, true, 'reveal did not complete the board');
      assert.deepStrictEqual(result.mismatched, [], `cells off the solution: ${result.mismatched.join(',')}`);
      return 'revealed';
    });
  } finally {
    await context.close().catch(() => {});
  }
}

/**
 * `?date=` is an explicit test mode. Because it can re-attribute a day's record it is honoured only
 * behind `?debug=1`: a stray (or shared) `?date=` must be ignored, and only the debug-gated page may
 * open the requested day - which then flags itself and keeps the published puzzle byte-identical.
 */
async function runTestModeSuite(browser, base) {
  const area = 'test-mode';
  // 1. The production-safety half: no `?debug=1`, so the override is dropped.
  const plain = await openGame(browser, withQuery(base, { debug: null, date: '2026-12-07' }), { width: 1440, height: 900 });
  try {
    const t = await plain.page.evaluate(() => {
      const badge = document.getElementById('testBadge');
      return {
        dateLabel: document.getElementById('dateLabel').textContent.trim(),
        badgeVisible: !badge.hidden && getComputedStyle(badge).display !== 'none',
        id: window.__shapeShift.game().id,
      };
    });
    check(area, 'a stray ?date= is ignored without ?debug=1',
      t.dateLabel === todayInTokyo() && !t.badgeVisible && t.id !== 'shape-shift-easy-2026-12-07',
      JSON.stringify(t));
  } finally {
    await plain.context.close().catch(() => {});
  }

  // 2. The tooling half: `?debug=1` unlocks the override, which flags itself.
  const gated = await openGame(browser, withQuery(base, { date: '2026-12-07' }), { width: 1440, height: 900 });
  try {
    const t = await gated.page.evaluate(() => {
      const badge = document.getElementById('testBadge');
      const bar = document.getElementById('debugBar');
      const g = window.__shapeShift.game();
      const snap = window.ShapeShiftDailyManifest.entries.find((e) => e.dateKey === '2026-12-07');
      return {
        dateLabel: document.getElementById('dateLabel').textContent.trim(),
        badgeVisible: !badge.hidden && getComputedStyle(badge).display !== 'none',
        debugVisible: !bar.hidden && getComputedStyle(bar).display !== 'none',
        id: g.id,
        givens: JSON.stringify(g.givens),
        snapshotGivens: snap ? JSON.stringify(snap.givens) : null,
      };
    });
    check(area, 'behind ?debug=1, ?date= shows the requested day', t.dateLabel === '2026-12-07', t.dateLabel);
    check(area, '?date= flags itself as a test date', t.badgeVisible, String(t.badgeVisible));
    check(area, '?date= is only reachable with the debug tooling on', t.debugVisible, String(t.debugVisible));
    check(area, '?date= resolves the published puzzle id', t.id === 'shape-shift-easy-2026-12-07', t.id);
    check(area, '?date= uses the immutable published givens',
      t.snapshotGivens != null && t.givens === t.snapshotGivens,
      t.snapshotGivens == null ? 'no manifest entry for that day'
        : t.givens === t.snapshotGivens ? 'matches the manifest snapshot' : 'differs from the manifest');
  } finally {
    await gated.context.close().catch(() => {});
  }
}

async function runReducedMotionSuite(browser, base) {
  const area = 'reduced-motion';
  const { context, page } = await openGame(browser, base, { width: 1226, height: 560 }, { reducedMotion: 'reduce' });
  const openL1 = await faceRect(page, 'L1');
  await page.evaluate(() => window.__shapeShift.actions.setFold('fold'));
  await page.waitForTimeout(150);
  const foldL1 = await faceRect(page, 'L1');
  check(area, 'fold still applies without animation', foldL1.cx - openL1.cx > 0.25 * openL1.w,
    `open=${openL1.cx.toFixed(1)} fold=${foldL1.cx.toFixed(1)}`);
  const dur = await page.evaluate(() => getComputedStyle(document.querySelector('.wing-left')).transitionDuration);
  check(area, 'transitions are suppressed', /^0(\.0+)?s?(,|$)/.test(dur) || parseFloat(dur) < 0.01, `transition-duration=${dur}`);
  const pairDur = await page.evaluate(() => getComputedStyle(document.querySelector('.fold-pairs')).animationDuration);
  check(area, 'the pair workspace does not animate', /^0(\.0+)?s?(,|$)/.test(pairDur) || parseFloat(pairDur) < 0.01, `animation-duration=${pairDur}`);
  await context.close();
}

/* --------------------- Round 7.2 : game feel --------------------- */

/** Fill every editable cell with the solved digit; the last entry trips the completion event. */
async function solveBoard(page) {
  const solution = await page.evaluate(() => {
    const api = window.__shapeShift;
    const model = api.engine.Model.modelFor(api.game().difficulty);
    return model.solve(api.game().givens)[0];
  });
  await page.evaluate((sol) => {
    const api = window.__shapeShift;
    const model = api.engine.Model.modelFor(api.game().difficulty);
    const g = api.game();
    for (const id of model.CELL_IDS.filter((c) => g.givens[c] == null)) { api.actions.select(id); api.actions.input(sol[id]); }
  }, solution);
  return solution;
}

const dayHistory = (page, difficulty) => page.evaluate(
  (d) => JSON.parse(window.localStorage.getItem(`shapeshift-${d}:history`) || '{}'), difficulty);

const readCard = (page) => page.evaluate(() => ({
  visible: document.getElementById('completeModal').classList.contains('show'),
  difficulty: document.getElementById('completeDifficulty').textContent,
  time: document.getElementById('completeTime').textContent,
  solved: document.querySelector('.shift-complete-solved').textContent,
  next: document.querySelector('.shift-complete-next').textContent,
  eta: document.querySelector('.shift-complete-eta').textContent,
  back: document.getElementById('completeBack').textContent,
}));

const mountedFlight = (page) => page.evaluate(() => ({
  active: window.__shapeShift.flightActive(),
  layer: Boolean(document.querySelector('.shift-flight-layer')),
}));

/** The daily reminder, the Sound On/Off switch and its persistence across reload and level change. */
async function runGameFeelSwitchSuite(browser, base) {
  const area = 'game-feel/sound';
  const { context, page, errors } = await openGame(browser, base, { width: 1440, height: 900 });
  try {
    const reminder = await page.evaluate(() => {
      const el = document.querySelector('.shift-daily-reminder');
      return { exists: Boolean(el), text: el ? el.textContent.trim() : '', visible: el ? getComputedStyle(el).display !== 'none' : false };
    });
    check(area, 'a standing daily reminder sits by the level switch',
      reminder.exists && reminder.visible && /Daily Challenge/.test(reminder.text) && /New puzzle every day/.test(reminder.text),
      reminder.text || 'missing');

    const initial = await page.evaluate(() => ({ label: document.getElementById('soundBtn').textContent, on: window.__shapeShift.sound.enabled(), available: window.__shapeShift.sound.available() }));
    check(area, 'sound starts on', initial.label === 'Sound On' && initial.on === true, JSON.stringify(initial));

    await page.click('#soundBtn');
    const off = await page.evaluate(() => ({
      label: document.getElementById('soundBtn').textContent,
      on: window.__shapeShift.sound.enabled(),
      stored: window.localStorage.getItem('shapeshift:sound'),
      pressed: document.getElementById('soundBtn').getAttribute('aria-pressed'),
    }));
    check(area, 'Sound Off is stated, exposed and remembered',
      off.label === 'Sound Off' && off.on === false && off.stored === '0' && off.pressed === 'false', JSON.stringify(off));

    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__shapeShift && window.__shapeShift.game(), null, { timeout: 15000 });
    const afterReload = await page.evaluate(() => ({ label: document.getElementById('soundBtn').textContent, on: window.__shapeShift.sound.enabled() }));
    check(area, 'the sound choice survives a reload', afterReload.label === 'Sound Off' && afterReload.on === false, JSON.stringify(afterReload));

    await page.click('#soundBtn');
    await page.evaluate(() => window.__shapeShift.actions.setDifficulty('medium'));
    await page.waitForTimeout(60);
    const onMedium = await page.evaluate(() => ({ on: window.__shapeShift.sound.enabled(), label: document.getElementById('soundBtn').textContent }));
    check(area, 'the sound choice is player-wide, not per level', onMedium.on === true && onMedium.label === 'Sound On', JSON.stringify(onMedium));

    check(area, 'no page errors around the sound switch', errors.length === 0, errors.join(' | '));
  } finally {
    await context.close().catch(() => {});
  }
}

/** A real completion: the flight plays once, the card arrives once, the day records once. */
async function runGameFeelCompletionSuite(browser, base) {
  const area = 'game-feel/completion';
  const { context, page, errors } = await openGame(browser, base, { width: 1226, height: 560 });
  try {
    await page.evaluate(() => { window.localStorage.clear(); window.__shapeShift.actions.restart(); });
    await page.waitForTimeout(80);
    await solveBoard(page);

    const flying = await mountedFlight(page);
    check(area, 'completing a board starts the butterfly flight', flying.active && flying.layer, JSON.stringify(flying));

    await page.waitForTimeout(1300);
    await page.screenshot({ path: path.join(SHOT_DIR, 'discord-1226x560-flight.png') });

    await page.waitForFunction(() => window.__shapeShift.completeModalVisible(), null, { timeout: 8000 });
    const settled = await mountedFlight(page);
    check(area, 'the flight retires the moment the card arrives', settled.active === false && settled.layer === false, JSON.stringify(settled));

    const card = await readCard(page);
    check(area, 'the card names the level and the real time', card.visible && card.difficulty === 'Easy' && /^Time \d\d:\d\d$/.test(card.time), JSON.stringify(card));
    check(area, 'the card carries the daily lines',
      card.solved === "You solved today's challenge!" && card.next === 'A new puzzle arrives every day.' && card.eta === 'Next challenge at 00:00 Japan Time.',
      JSON.stringify(card));
    check(area, 'the card offers the way back', /Back to Shape Sudoku/.test(card.back), card.back);

    await page.screenshot({ path: path.join(SHOT_DIR, 'discord-1226x560-complete.png') });

    const day = await page.evaluate(() => window.__shapeShift.game().dateKey);
    const keys = Object.keys(await dayHistory(page, 'easy'));
    check(area, 'the solved day is recorded exactly once', keys.length === 1 && keys[0] === `${day}|easy`, keys.join(', ') || 'none');

    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__shapeShift && window.__shapeShift.game(), null, { timeout: 15000 });
    const after = await page.evaluate(() => ({
      modal: window.__shapeShift.completeModalVisible(),
      flying: window.__shapeShift.flightActive(),
      banner: document.getElementById('doneBanner').classList.contains('show'),
      bannerTitle: document.getElementById('doneTitle').textContent,
      bannerSub: document.getElementById('doneSub').textContent,
      completed: window.__shapeShift.game().completed,
    }));
    check(area, 'reloading an already-solved day replays neither the flight nor the card',
      after.modal === false && after.flying === false && after.completed === true, JSON.stringify(after));
    check(area, 'the solved day reads Completed Today with the next reset',
      after.banner === true && after.bannerTitle === 'Completed Today' && /Next puzzle .+ at 00:00 Japan Time\./.test(after.bannerSub),
      `${after.bannerTitle} / ${after.bannerSub}`);

    const keys2 = Object.keys(await dayHistory(page, 'easy'));
    check(area, 'reloading never records the day a second time', keys2.length === 1, keys2.join(', ') || 'none');
    check(area, 'no page errors through completion and reload', errors.length === 0, errors.join(' | '));
  } finally {
    await context.close().catch(() => {});
  }
}

/** The card has to fit a phone, and Medium has to name itself on it. */
async function runGameFeelResponsiveSuite(browser, base) {
  const area = 'game-feel/responsive';
  {
    const { context, page } = await openGame(browser, base, { width: 390, height: 844 });
    try {
      await page.evaluate(() => { window.localStorage.clear(); window.__shapeShift.actions.restart(); });
      await solveBoard(page);
      await page.waitForFunction(() => window.__shapeShift.completeModalVisible(), null, { timeout: 8000 });
      const fits = await page.evaluate(() => {
        const r = document.querySelector('.shift-complete-card').getBoundingClientRect();
        const back = document.getElementById('completeBack').getBoundingClientRect();
        return {
          w: Math.round(r.width), h: Math.round(r.height),
          vw: window.innerWidth, vh: window.innerHeight,
          backBottom: Math.round(back.bottom),
          overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
        };
      });
      check(area, 'the card fits a phone without sideways scroll or a cut-off button',
        fits.w <= fits.vw && fits.h <= fits.vh && fits.backBottom <= fits.vh && !fits.overflowX, JSON.stringify(fits));
      await page.screenshot({ path: path.join(SHOT_DIR, 'phone-390x844-complete.png') });
    } finally {
      await context.close().catch(() => {});
    }
  }
  {
    const { context, page } = await openGame(browser, base, { width: 1440, height: 900 });
    try {
      await page.evaluate(() => { window.localStorage.clear(); window.__shapeShift.actions.setDifficulty('medium'); });
      await page.waitForFunction(() => window.__shapeShift.difficulty() === 'medium' && window.__shapeShift.game(), null, { timeout: 8000 });
      await solveBoard(page);
      await page.waitForFunction(() => window.__shapeShift.completeModalVisible(), null, { timeout: 8000 });
      const card = await readCard(page);
      check(area, 'Medium completes and the card says Medium', card.visible && card.difficulty === 'Medium', JSON.stringify(card));
      const keys = Object.keys(await dayHistory(page, 'medium'));
      check(area, 'Medium records its own day', keys.length === 1 && /medium$/.test(keys[0]), keys.join(', ') || 'none');
    } finally {
      await context.close().catch(() => {});
    }
  }
}

/** Reduced motion skips the ride but still delivers the card. */
async function runGameFeelReducedSuite(browser, base) {
  const area = 'game-feel/reduced-motion';
  const { context, page, errors } = await openGame(browser, base, { width: 1226, height: 560 }, { reducedMotion: 'reduce' });
  try {
    await page.evaluate(() => { window.localStorage.clear(); window.__shapeShift.actions.restart(); });
    await solveBoard(page);
    await page.waitForFunction(() => window.__shapeShift.completeModalVisible(), null, { timeout: 4000 });
    const r = await mountedFlight(page);
    check(area, 'reduced motion slides straight to the card, leaving no flight behind', r.active === false && r.layer === false, JSON.stringify(r));
    check(area, 'no page errors under reduced motion', errors.length === 0, errors.join(' | '));
  } finally {
    await context.close().catch(() => {});
  }
}

/* ------------------------------ free play ------------------------------ */

/** The live board's full gate report, read from the very engine the UI draws with. */
const freePlayGate = (page) => page.evaluate(() => {
  const api = window.__shapeShift;
  const g = api.game();
  const model = api.engine.Model.modelFor(g.difficulty);
  const gate = model.dualNecessity(g.givens);
  const logic = api.engine.LogicSolver.logicSolve(g.givens, model);
  const canonical = model.canonicalSignature(g.givens);
  const snap = g.difficulty === 'hell' ? window.ShapeShiftDailyManifestHell
    : g.difficulty === 'hard' ? window.ShapeShiftDailyManifestHard
      : g.difficulty === 'medium' ? window.ShapeShiftDailyManifestMedium
        : window.ShapeShiftDailyManifest;
  let collision = false;
  if (snap) for (const e of snap.entries) { if (model.canonicalSignature(e.givens) === canonical) { collision = true; break; } }
  return {
    id: g.id, difficulty: g.difficulty, givenCount: Object.keys(g.givens).length,
    domain: model.WING_VALUES.length, completed: g.completed,
    unique: gate.unique, foldsNecessary: gate.foldsNecessary, veinsNecessary: gate.veinsNecessary,
    legal: model.isLegalClues(g.givens), logicSolved: logic.solved, canonical, collision,
  };
});

const freePlayStore = (page) => page.evaluate(() => {
  const out = {};
  for (let i = 0; i < window.localStorage.length; i += 1) { const k = window.localStorage.key(i); out[k] = window.localStorage.getItem(k); }
  return out;
});

/** Fill one empty cell with a correct digit through the real input path, so a board reads "started". */
async function enterOne(page) {
  return page.evaluate(() => {
    const api = window.__shapeShift;
    const g = api.game();
    const model = api.engine.Model.modelFor(g.difficulty);
    const sol = model.solve(g.givens)[0];
    const id = model.CELL_IDS.find((c) => g.givens[c] == null && g.values[c] == null);
    api.actions.select(id);
    api.actions.input(sol[id]);
    return { cell: id, value: sol[id] };
  });
}

const filledCount = (page) => page.evaluate(() => {
  const g = window.__shapeShift.game();
  return Object.keys(g.values).filter((c) => g.values[c] != null).length;
});

/**
 * Free Play end to end: the Daily / Free Play switch, per-mode and per-level save isolation, the
 * math gate on every drawn board (and no canonical collision with the shipped Daily manifests), the
 * New Puzzle guard, Play Again, three back-to-back completions, the anti-double-draw floor, the
 * Tokyo-midnight rollover and the layout at the Discord and phone frames.
 */
async function runFreePlaySuite(browser, base) {
  const area = 'free-play';
  const waitGame = (page) => page.waitForFunction(() => window.__shapeShift && window.__shapeShift.game(), null, { timeout: 15000 });

  /* --- Easy: switch, isolation, refresh, gates, Play Again, three in a row --- */
  {
    const { context, page, errors } = await openGame(browser, base, { width: 1226, height: 560 });
    try {
      await page.evaluate(() => window.localStorage.clear());
      await page.reload({ waitUntil: 'load' });
      await waitGame(page);

      const start = await page.evaluate(() => ({
        mode: window.__shapeShift.mode(),
        active: (document.querySelector('.mode-option.active') || {}).textContent || '',
        newHidden: document.getElementById('newPuzzleBtn').hidden,
        reminder: document.querySelector('.shift-daily-reminder').textContent.trim(),
      }));
      check(area, 'the page opens in Daily Challenge, with Free Play one tap away',
        start.mode === 'daily' && /Daily Challenge/.test(start.active) && start.newHidden === true && /New puzzle every day/.test(start.reminder),
        JSON.stringify(start));

      await enterOne(page);
      const daily = await page.evaluate(() => {
        const g = window.__shapeShift.game();
        const id = Object.keys(g.values).find((c) => g.values[c] != null);
        return { id: g.id, value: id ? g.values[id] : null };
      });

      await page.click('.mode-option[data-mode="freeplay"]');
      await page.waitForTimeout(80);
      const fp = await page.evaluate(() => ({
        mode: window.__shapeShift.mode(),
        id: window.__shapeShift.game().id,
        newHidden: document.getElementById('newPuzzleBtn').hidden,
        reminder: document.querySelector('.shift-daily-reminder').textContent.trim(),
        active: (document.querySelector('.mode-option.active') || {}).textContent || '',
      }));
      check(area, 'Free Play switches on the same screen and is clearly marked',
        fp.mode === 'freeplay' && fp.newHidden === false && /Free Play/.test(fp.reminder) && /Free Play/.test(fp.active), JSON.stringify(fp));
      check(area, 'the Free Play draw is a fresh, distinct puzzle', /-free-/.test(fp.id) && fp.id !== daily.id, fp.id);

      const gate = await freePlayGate(page);
      // Easy draws 3-4 clues on a 12-cell board over a 1-6 domain (EASY_SIZES in the generator).
      check(area, 'Easy Free Play clears the full math gate (unique + fold + vein + no-guess)',
        gate.givenCount >= 3 && gate.givenCount <= 4 && gate.domain === 6 && gate.unique && gate.foldsNecessary && gate.veinsNecessary && gate.legal && gate.logicSolved === true,
        JSON.stringify(gate));
      check(area, 'an Easy Free Play board never collides with the Daily manifest', gate.collision === false, gate.canonical);

      const dailySaved = await page.evaluate(() => JSON.parse(window.localStorage.getItem('shapeshift-easy:save') || 'null'));
      check(area, 'Daily keeps its own board while Free Play is live', Boolean(dailySaved) && dailySaved.id === daily.id, String(dailySaved && dailySaved.id));

      await page.click('.mode-option[data-mode="daily"]');
      await page.waitForTimeout(80);
      const back = await page.evaluate(() => {
        const g = window.__shapeShift.game();
        const id = Object.keys(g.values).find((c) => g.values[c] != null);
        return { mode: window.__shapeShift.mode(), id: g.id, value: id ? g.values[id] : null };
      });
      check(area, 'returning to Daily restores the untouched original board',
        back.mode === 'daily' && back.id === daily.id && back.value === daily.value, JSON.stringify(back));

      await page.click('.mode-option[data-mode="freeplay"]');
      await page.waitForTimeout(80);
      const fpAgain = await page.evaluate(() => window.__shapeShift.game().id);
      check(area, 're-entering Free Play resumes the same board', fpAgain === fp.id, `${fpAgain} vs ${fp.id}`);

      await page.reload({ waitUntil: 'load' });
      await waitGame(page);
      const reloaded = await page.evaluate(() => ({ mode: window.__shapeShift.mode(), id: window.__shapeShift.game().id }));
      check(area, 'a reload comes back to the very same Free Play board',
        reloaded.mode === 'freeplay' && reloaded.id === fp.id, JSON.stringify(reloaded));

      await page.click('#newPuzzleBtn');
      await page.waitForTimeout(60);
      const guard = await page.evaluate(() => window.__shapeShift.confirmVisible());
      check(area, 'New Puzzle asks before discarding an unfinished board', guard === true, `confirmVisible=${guard}`);

      await page.click('#confirmCancel');
      await page.waitForTimeout(60);
      const cancelled = await page.evaluate(() => ({ modal: window.__shapeShift.confirmVisible(), id: window.__shapeShift.game().id }));
      check(area, 'declining the confirm keeps the board', cancelled.modal === false && cancelled.id === fp.id, JSON.stringify(cancelled));

      await page.click('#newPuzzleBtn');
      await page.click('#confirmAccept');
      await page.waitForTimeout(80);
      const fresh = await freePlayGate(page);
      check(area, 'confirming New Puzzle draws a brand-new board that still clears the gate',
        fresh.id !== fp.id && fresh.unique && fresh.foldsNecessary && fresh.veinsNecessary && fresh.logicSolved === true && fresh.collision === false,
        JSON.stringify(fresh));

      // Completion #1: flight, card, tally, and nothing written to Daily.
      await solveBoard(page);
      const flying = await mountedFlight(page);
      check(area, 'a finished Free Play board flies the butterfly', flying.active && flying.layer, JSON.stringify(flying));
      await page.waitForTimeout(1300);
      await page.screenshot({ path: path.join(SHOT_DIR, 'discord-1226x560-freeplay-flight.png') });
      await page.waitForFunction(() => window.__shapeShift.completeModalVisible(), null, { timeout: 8000 });
      const card = await readCard(page);
      const extra = await page.evaluate(() => ({
        nextHidden: document.querySelector('.shift-complete-next').hidden,
        etaHidden: document.querySelector('.shift-complete-eta').hidden,
        statsHidden: document.getElementById('completeStats').hidden,
        stats: document.getElementById('completeStats').textContent,
        playAgainHidden: document.getElementById('completePlayAgain').hidden,
      }));
      check(area, 'the Free Play card shows Butterfly Complete! with level and time',
        card.visible && card.difficulty === 'Easy' && /^Time \d\d:\d\d$/.test(card.time), JSON.stringify(card));
      check(area, 'the Free Play card says Free Play Completed and drops the daily lines',
        card.solved === 'Free Play Completed' && extra.nextHidden === true && extra.etaHidden === true, JSON.stringify({ solved: card.solved, ...extra }));
      check(area, 'the Free Play card offers Play Again and a tally line',
        extra.playAgainHidden === false && extra.statsHidden === false && /completed/.test(extra.stats), JSON.stringify(extra));
      await page.screenshot({ path: path.join(SHOT_DIR, 'discord-1226x560-freeplay-complete.png') });

      const stats1 = await page.evaluate(() => window.__shapeShift.freePlayStats('easy'));
      check(area, 'one completion is recorded exactly once', stats1.completed === 1, JSON.stringify(stats1));
      const dailyHist1 = Object.keys(await dayHistory(page, 'easy'));
      check(area, 'Free Play never writes the Daily result', dailyHist1.length === 0, `daily keys=${dailyHist1.join(',') || '(none)'}`);

      // Play Again: an immediate new board, no wait, no catalogue.
      const beforePa = await page.evaluate(() => window.__shapeShift.game().id);
      await page.click('#completePlayAgain');
      await page.waitForTimeout(80);
      const afterPa = await page.evaluate(() => ({ id: window.__shapeShift.game().id, modal: window.__shapeShift.completeModalVisible(), completed: window.__shapeShift.game().completed }));
      check(area, 'Play Again starts another board at once on the same screen',
        afterPa.id !== beforePa && afterPa.modal === false && afterPa.completed === false, JSON.stringify(afterPa));

      // Completions #2 and #3 through the same Play Again path.
      await solveBoard(page);
      await page.waitForFunction(() => window.__shapeShift.completeModalVisible(), null, { timeout: 8000 });
      await page.click('#completePlayAgain');
      await page.waitForTimeout(80);
      await solveBoard(page);
      await page.waitForFunction(() => window.__shapeShift.completeModalVisible(), null, { timeout: 8000 });
      const stats3 = await page.evaluate(() => window.__shapeShift.freePlayStats('easy'));
      check(area, 'three Free Play games complete back-to-back, each recorded once',
        stats3.completed === 3 && stats3.bestMs != null && stats3.lastMs != null && stats3.bestMs <= stats3.lastMs, JSON.stringify(stats3));
      const dailyHist3 = Object.keys(await dayHistory(page, 'easy'));
      check(area, 'three completions still leave Daily untouched', dailyHist3.length === 0, `daily keys=${dailyHist3.join(',') || '(none)'}`);

      // The anti-double-draw floor: a burst of New Puzzle requests draws exactly one board.
      await page.keyboard.press('Escape');
      await page.waitForTimeout(40);
      const burst = await page.evaluate(() => {
        const before = window.__shapeShift.game().id;
        const recentBefore = JSON.parse(window.localStorage.getItem('shapeshift-easy:freeplay:recent') || '[]').length;
        let changed = 0; let last = before;
        for (let i = 0; i < 6; i += 1) {
          window.__shapeShift.newPuzzle();
          const now = window.__shapeShift.game().id;
          if (now !== last) { changed += 1; last = now; }
        }
        const recentAfter = JSON.parse(window.localStorage.getItem('shapeshift-easy:freeplay:recent') || '[]').length;
        return { before, changed, last, recentBefore, recentAfter };
      });
      check(area, 'a rapid burst of New Puzzle requests draws exactly one board',
        burst.changed === 1 && burst.last !== burst.before && (burst.recentAfter - burst.recentBefore) === 1, JSON.stringify(burst));

      // A reload of a finished board replays neither the flight nor the tally.
      await solveBoard(page);
      await page.waitForFunction(() => window.__shapeShift.completeModalVisible(), null, { timeout: 8000 });
      const statsAfter4 = await page.evaluate(() => window.__shapeShift.freePlayStats('easy').completed);
      await page.reload({ waitUntil: 'load' });
      await waitGame(page);
      const settled = await page.evaluate(() => ({
        modal: window.__shapeShift.completeModalVisible(),
        flying: window.__shapeShift.flightActive(),
        completed: window.__shapeShift.game().completed,
        stats: window.__shapeShift.freePlayStats('easy').completed,
        banner: document.getElementById('doneTitle').textContent,
      }));
      check(area, 'reloading a finished Free Play board replays nothing and re-records nothing',
        settled.modal === false && settled.flying === false && settled.completed === true && settled.stats === statsAfter4 && settled.banner === 'Completed',
        JSON.stringify(settled));

      check(area, 'no page errors through the Easy Free Play flow', errors.length === 0, errors.join(' | '));
    } finally {
      await context.close().catch(() => {});
    }
  }

  /* --- Medium: gate, and Daily/Free Play + Easy/Medium save isolation --- */
  {
    const { context, page, errors } = await openGame(browser, base, { width: 1440, height: 900 });
    try {
      await page.evaluate(() => window.localStorage.clear());
      await page.reload({ waitUntil: 'load' });
      await waitGame(page);

      // Start a Daily Medium board first.
      await page.evaluate(() => window.__shapeShift.actions.setDifficulty('medium'));
      await page.waitForTimeout(80);
      await enterOne(page);
      const dailyMed = await page.evaluate(() => {
        const g = window.__shapeShift.game();
        const id = Object.keys(g.values).find((c) => g.values[c] != null);
        return { id: g.id, value: id ? g.values[id] : null };
      });

      await page.click('.mode-option[data-mode="freeplay"]');
      await page.waitForTimeout(80);
      const gateMed = await freePlayGate(page);
      // Medium draws 4-5 clues on a 16-cell board over a 1-8 domain, fold sum 9 (MEDIUM_SIZES).
      check(area, 'Medium Free Play clears the full math gate (16 cells, 1-8, fold 9)',
        gateMed.givenCount >= 4 && gateMed.givenCount <= 5 && gateMed.domain === 8 && gateMed.unique && gateMed.foldsNecessary && gateMed.veinsNecessary && gateMed.legal && gateMed.logicSolved === true,
        JSON.stringify(gateMed));
      check(area, 'a Medium Free Play board never collides with the Daily manifest', gateMed.collision === false, gateMed.canonical);
      await enterOne(page);

      await page.evaluate(() => window.__shapeShift.actions.setDifficulty('easy'));
      await page.waitForTimeout(80);
      const easyId = await page.evaluate(() => ({ id: window.__shapeShift.game().id, mode: window.__shapeShift.mode() }));
      check(area, 'each level draws its own Free Play board', easyId.id !== gateMed.id && easyId.mode === 'freeplay', JSON.stringify(easyId));

      await page.evaluate(() => window.__shapeShift.actions.setDifficulty('medium'));
      await page.waitForTimeout(80);
      const medBack = await page.evaluate(() => window.__shapeShift.game().id);
      const medFilled = await filledCount(page);
      check(area, 'switching level and back resumes the same Medium Free Play board with its move',
        medBack === gateMed.id && medFilled >= 1, JSON.stringify({ medBack, medFilled }));

      await page.click('.mode-option[data-mode="daily"]');
      await page.waitForTimeout(80);
      const backDaily = await page.evaluate(() => {
        const g = window.__shapeShift.game();
        const id = Object.keys(g.values).find((c) => g.values[c] != null);
        return { mode: window.__shapeShift.mode(), id: g.id, value: id ? g.values[id] : null };
      });
      check(area, 'Medium Daily keeps its original board, untouched by Free Play',
        backDaily.mode === 'daily' && backDaily.id === dailyMed.id && backDaily.value === dailyMed.value, JSON.stringify(backDaily));

      const store = await freePlayStore(page);
      // Stats are only written once a level finishes a game, and this block never completes one, so
      // the isolation claim here is about the two boards: each level keeps its own, keyed and
      // labelled apart, and neither can be read as the other.
      const easyFp = JSON.parse(store['shapeshift-easy:freeplay:save'] || 'null');
      const medFp = JSON.parse(store['shapeshift-medium:freeplay:save'] || 'null');
      check(area, 'each level owns its own Free Play save, keyed and labelled apart',
        Boolean(easyFp) && Boolean(medFp)
          && easyFp.mode === 'freeplay' && medFp.mode === 'freeplay'
          && easyFp.difficulty === 'easy' && medFp.difficulty === 'medium'
          && easyFp.puzzle.id !== medFp.puzzle.id,
        JSON.stringify({ easy: easyFp && easyFp.puzzle.id, medium: medFp && medFp.puzzle.id }));

      check(area, 'no page errors through the Medium Free Play flow', errors.length === 0, errors.join(' | '));
    } finally {
      await context.close().catch(() => {});
    }
  }

  /* --- Hard: the 20-cell butterfly draws, gates and completes three in a row --- */
  {
    const { context, page, errors } = await openGame(browser, base, { width: 1440, height: 900 });
    try {
      await page.evaluate(() => window.localStorage.clear());
      await page.reload({ waitUntil: 'load' });
      await waitGame(page);

      await page.evaluate(() => window.__shapeShift.actions.setDifficulty('hard'));
      await page.waitForTimeout(80);
      await page.click('.mode-option[data-mode="freeplay"]');
      await page.waitForTimeout(80);

      const gateHard = await freePlayGate(page);
      // Hard draws 5-6 clues on a 20-cell board over a 1..10 domain, fold sum 11 (HARD_SIZES).
      check(area, 'Hard Free Play clears the full math gate (20 cells, 1-10, fold 11)',
        gateHard.givenCount >= 5 && gateHard.givenCount <= 6 && gateHard.domain === 10 && gateHard.unique && gateHard.foldsNecessary && gateHard.veinsNecessary && gateHard.legal && gateHard.logicSolved === true,
        JSON.stringify(gateHard));
      check(area, 'a Hard Free Play board never collides with the Daily manifest', gateHard.collision === false, gateHard.canonical);
      check(area, 'the Hard Free Play draw is a fresh, distinct puzzle', /-hard-free-/.test(gateHard.id), gateHard.id);

      await solveBoard(page);
      await page.waitForFunction(() => window.__shapeShift.completeModalVisible(), null, { timeout: 8000 });
      const cardHard = await readCard(page);
      check(area, 'the Hard Free Play card names the Hard level', cardHard.visible && cardHard.difficulty === 'Hard', JSON.stringify(cardHard));

      await page.click('#completePlayAgain');
      await page.waitForTimeout(80);
      await solveBoard(page);
      await page.waitForFunction(() => window.__shapeShift.completeModalVisible(), null, { timeout: 8000 });
      await page.click('#completePlayAgain');
      await page.waitForTimeout(80);
      await solveBoard(page);
      await page.waitForFunction(() => window.__shapeShift.completeModalVisible(), null, { timeout: 8000 });
      const statsHard = await page.evaluate(() => window.__shapeShift.freePlayStats('hard'));
      check(area, 'three Hard Free Play games complete back-to-back, each recorded once',
        statsHard.completed === 3 && statsHard.bestMs != null && statsHard.lastMs != null && statsHard.bestMs <= statsHard.lastMs, JSON.stringify(statsHard));
      const dailyHistHard = Object.keys(await dayHistory(page, 'hard'));
      check(area, 'Hard Free Play never writes the Daily result', dailyHistHard.length === 0, `daily keys=${dailyHistHard.join(',') || '(none)'}`);

      check(area, 'no page errors through the Hard Free Play flow', errors.length === 0, errors.join(' | '));
    } finally {
      await context.close().catch(() => {});
    }
  }

  /* --- Hell: the 24-cell, 1..12 butterfly draws, gates and completes three in a row --- */
  {
    const { context, page, errors } = await openGame(browser, base, { width: 1440, height: 900 });
    try {
      await page.evaluate(() => window.localStorage.clear());
      await page.reload({ waitUntil: 'load' });
      await waitGame(page);

      await page.evaluate(() => window.__shapeShift.actions.setDifficulty('hell'));
      await page.waitForTimeout(80);
      await page.click('.mode-option[data-mode="freeplay"]');
      await page.waitForTimeout(80);

      const gateHell = await freePlayGate(page);
      // Hell draws 8-9 clues on a 24-cell butterfly over a 1..12 domain, fold sum 13 (HELL_SIZES).
      check(area, 'Hell Free Play clears the full math gate (24 cells, 1-12, fold 13)',
        gateHell.givenCount >= 8 && gateHell.givenCount <= 9 && gateHell.domain === 12 && gateHell.unique && gateHell.foldsNecessary && gateHell.veinsNecessary && gateHell.legal && gateHell.logicSolved === true,
        JSON.stringify(gateHell));
      check(area, 'a Hell Free Play board never collides with the Daily manifest', gateHell.collision === false, gateHell.canonical);
      check(area, 'the Hell Free Play draw is a fresh, distinct puzzle', /-hell-free-/.test(gateHell.id), gateHell.id);

      await solveBoard(page);
      await page.waitForFunction(() => window.__shapeShift.completeModalVisible(), null, { timeout: 8000 });
      const cardHell = await readCard(page);
      check(area, 'the Hell Free Play card names the Hell level', cardHell.visible && cardHell.difficulty === 'Hell', JSON.stringify(cardHell));

      await page.click('#completePlayAgain');
      await page.waitForTimeout(80);
      await solveBoard(page);
      await page.waitForFunction(() => window.__shapeShift.completeModalVisible(), null, { timeout: 8000 });
      await page.click('#completePlayAgain');
      await page.waitForTimeout(80);
      await solveBoard(page);
      await page.waitForFunction(() => window.__shapeShift.completeModalVisible(), null, { timeout: 8000 });
      const statsHell = await page.evaluate(() => window.__shapeShift.freePlayStats('hell'));
      check(area, 'three Hell Free Play games complete back-to-back, each recorded once',
        statsHell.completed === 3 && statsHell.bestMs != null && statsHell.lastMs != null && statsHell.bestMs <= statsHell.lastMs, JSON.stringify(statsHell));
      const dailyHistHell = Object.keys(await dayHistory(page, 'hell'));
      check(area, 'Hell Free Play never writes the Daily result', dailyHistHell.length === 0, `daily keys=${dailyHistHell.join(',') || '(none)'}`);

      check(area, 'no page errors through the Hell Free Play flow', errors.length === 0, errors.join(' | '));
    } finally {
      await context.close().catch(() => {});
    }
  }

  /* --- Tokyo midnight rollover must not touch an open Free Play board --- */
  {
    const { context, page, errors } = await openGame(browser, withQuery(base, { date: '2026-12-07' }), { width: 1440, height: 900 });
    try {
      await page.evaluate(() => window.localStorage.clear());
      await page.reload({ waitUntil: 'load' });
      await waitGame(page);

      await page.click('.mode-option[data-mode="freeplay"]');
      await page.waitForTimeout(80);
      const before = await page.evaluate(() => window.__shapeShift.game().id);
      await enterOne(page);
      await page.evaluate(() => window.__shapeShift.saveNow());

      await page.goto(withQuery(base, { date: '2026-12-08' }), { waitUntil: 'load' });
      await waitGame(page);
      const after = await page.evaluate(() => ({ mode: window.__shapeShift.mode(), id: window.__shapeShift.game().id, completed: window.__shapeShift.game().completed }));
      check(area, 'the Tokyo day rolling over leaves the Free Play board exactly as it was',
        after.mode === 'freeplay' && after.id === before && after.completed === false, JSON.stringify(after));

      await page.click('.mode-option[data-mode="daily"]');
      await page.waitForTimeout(80);
      const newDaily = await page.evaluate(() => window.__shapeShift.game().id);
      check(area, 'the new day still serves its own Daily puzzle', newDaily === 'shape-shift-easy-2026-12-08', newDaily);

      await page.click('.mode-option[data-mode="freeplay"]');
      await page.waitForTimeout(80);
      const stillThere = await page.evaluate(() => window.__shapeShift.game().id);
      check(area, 'the Free Play board is still there on the far side of midnight', stillThere === before, stillThere);

      check(area, 'no page errors across the date rollover', errors.length === 0, errors.join(' | '));
    } finally {
      await context.close().catch(() => {});
    }
  }

  /* --- Layout: the mode switch must not re-clip the board --- */
  for (const vp of [{ name: 'discord-1226x560', width: 1226, height: 560 }, { name: 'phone-390x844', width: 390, height: 844 }, { name: 'desktop-1440x900', width: 1440, height: 900 }]) {
    const { context, page, errors } = await openGame(browser, base, { width: vp.width, height: vp.height });
    try {
      await page.evaluate(() => window.localStorage.clear());
      await page.reload({ waitUntil: 'load' });
      await waitGame(page);
      await page.click('.mode-option[data-mode="freeplay"]');
      await page.waitForTimeout(120);
      // This suite runs on the gated legacy surface, so `?debug=1` and its bar are on. A player's
      // own link never carries the gate, so drop the debug chrome before measuring the layout - it
      // would otherwise push the board down and reflow everything below it.
      await page.evaluate(() => {
        const app = document.querySelector('.shiftshift-app');
        if (app) app.classList.remove('debug');
        const bar = document.getElementById('debugBar');
        if (bar) bar.hidden = true;
      });
      await page.waitForTimeout(80);

      const o = await overflow(page);
      check(area, `${vp.name}: the mode switch adds no horizontal overflow`,
        o.docScrollWidth <= o.winWidth + 1 && o.bodyScrollWidth <= o.winWidth + 1,
        `doc=${o.docScrollWidth} body=${o.bodyScrollWidth} window=${o.winWidth}`);

      for (const sel of ['#modeSwitch .mode-option[data-mode="daily"]', '#modeSwitch .mode-option[data-mode="freeplay"]', '#newPuzzleBtn', '#difficultySwitch .difficulty-option[data-difficulty="easy"]', '#difficultySwitch .difficulty-option[data-difficulty="medium"]']) {
        const hit = await hitTest(page, sel);
        check(area, `${vp.name}: hittable ${sel}`, hit.ok, hit.reason);
      }

      const fit = await page.evaluate(() => {
        const b = document.getElementById('board').getBoundingClientRect();
        return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height), vh: window.innerHeight };
      });
      check(area, `${vp.name}: the whole board stays in frame`, fit.h > 0 && fit.top >= -1 && fit.bottom <= fit.vh + 1, JSON.stringify(fit));

      fs.mkdirSync(SHOT_DIR, { recursive: true });
      await page.screenshot({ path: path.join(SHOT_DIR, `${vp.name}-freeplay.png`) });

      check(area, `${vp.name}: no page errors with Free Play up`, errors.length === 0, errors.join(' | '));
    } finally {
      await context.close().catch(() => {});
    }
  }
}

/* ------------------------------ report ------------------------------ */

function writeReport(meta) {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);
  const byArea = [...new Set(results.map((r) => r.area))];

  const json = {
    generatedAt: new Date().toISOString(),
    engine: meta.engine,
    base: meta.base,
    viewports: VIEWPORTS.map((v) => `${v.width}x${v.height}`),
    total: results.length,
    passed,
    failed: failed.length,
    ok: failed.length === 0,
    results,
  };
  fs.writeFileSync(path.join(REPORT_DIR, 'browser-acceptance.json'), `${JSON.stringify(json, null, 2)}\n`);

  const lines = [];
  lines.push('# Shape Shift \u2013 Easy : browser acceptance');
  lines.push('');
  lines.push(`- Engine: \`${meta.engine}\``);
  lines.push(`- Viewports: ${VIEWPORTS.map((v) => `${v.width}\u00d7${v.height}`).join(', ')}`);
  lines.push(`- Result: **${passed}/${results.length} checks passed**`);
  lines.push(`- Screenshots: \`screenshots/shape-shift-easy-ui/\``);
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
  fs.writeFileSync(path.join(REPORT_DIR, 'browser-acceptance.md'), `${lines.join('\n')}\n`);
  return { passed, total: results.length, failed: failed.length };
}

/* ------------------------------ main ------------------------------ */

async function main() {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const server = await serve();
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}/index.html`;
  let browser = null;
  // Legacy-era suites pin the shipped four-tier surface with `?debug=1&regrade=legacy` so they stay
  // deterministic regardless of the current season date; the V3 surface is covered by the dedicated
  // regrade / extra-rules / hell-expert suites (which open with `?debug=1&regrade=season`).
  const openAndRun = async (viewport, fn) => {
    const { context, page, errors } = await openGame(browser, withQuery(base, LEGACY_GATE), viewport);
    try {
      await fn(page);
    } finally {
      check(`viewport/${viewport.width}x${viewport.height}`, 'no page errors', errors.length === 0, errors.join(' | '));
      await context.close().catch(() => {});
    }
  };
  // The Hell Expert tier and the E/F/G rules only exist on a season page (their stream keys are added
  // by the regrade), so their layout, fold and geometry suites open with `?debug=1&regrade=season`.
  const openAndRunSeason = async (viewport, fn) => {
    const { context, page, errors } = await openGame(browser, withQuery(base, SEASON_GATE), viewport);
    try {
      await fn(page);
    } finally {
      check(`viewport/${viewport.width}x${viewport.height}`, 'no page errors (season)', errors.length === 0, errors.join(' | '));
      await context.close().catch(() => {});
    }
  };
  // The player-facing surface must be measured with no tooling at all: a plain URL is exactly what a
  // player's shared link resolves to, so the deployment's own season decides what they see.
  const openAndRunPlain = async (viewport, fn) => {
    const { context, page, errors } = await openGame(browser, base, viewport);
    try {
      await fn(page);
    } finally {
      check(`viewport/${viewport.width}x${viewport.height}`, 'no page errors (plain)', errors.length === 0, errors.join(' | '));
      await context.close().catch(() => {});
    }
  };

  try {
    browser = await webkit.launch();

    for (const viewport of VIEWPORTS) {
      await suite(`layout/${viewport.name}`, () => openAndRun(viewport, (page) => runLayoutSuite(page, viewport, base)));
      await suite(`layout-medium/${viewport.name}`, () => openAndRun(viewport, (page) => runMediumLayoutSuite(page, viewport)));
      await suite(`layout-hard/${viewport.name}`, () => openAndRun(viewport, (page) => runHardLayoutSuite(page, viewport)));
      await suite(`layout-hell/${viewport.name}`, () => openAndRun(viewport, (page) => runHellLayoutSuite(page, viewport)));
      await suite(`layout-hell-expert/${viewport.name}`, () => openAndRunSeason(viewport, (page) => runHellExpertLayoutSuite(page, viewport)));
      if (viewport.name === 'discord-1226x560') {
        await suite(`fold/${viewport.name}`, () => openAndRun(viewport, (page) => runFoldSuite(page, viewport.name, 'discord-1226x560-fold.png')));
        await suite(`fold-medium/${viewport.name}`, () => openAndRun(viewport, (page) => runMediumFoldSuite(page, viewport.name, 'medium-discord-1226x560-fold.png')));
        await suite(`fold-hard/${viewport.name}`, () => openAndRun(viewport, (page) => runHardFoldSuite(page, viewport.name, 'hard-discord-1226x560-fold.png')));
        await suite(`fold-hell/${viewport.name}`, () => openAndRun(viewport, (page) => runHellFoldSuite(page, viewport.name, 'hell-discord-1226x560-fold.png')));
        await suite(`fold-hell-expert/${viewport.name}`, () => openAndRunSeason(viewport, (page) => runHellExpertFoldSuite(page, viewport.name, 'hell-expert-discord-1226x560-fold.png')));
      }
    }

    await suite('fold/desktop-1440x900', () => openAndRun({ width: 1440, height: 900, name: 'desktop-1440x900' }, (page) => runFoldSuite(page, 'desktop-1440x900', 'desktop-1440x900-fold.png')));
    await suite('fold-medium/desktop-1440x900', () => openAndRun({ width: 1440, height: 900, name: 'desktop-1440x900' }, (page) => runMediumFoldSuite(page, 'desktop-1440x900', 'medium-desktop-1440x900-fold.png')));
    await suite('fold-hard/desktop-1440x900', () => openAndRun({ width: 1440, height: 900, name: 'desktop-1440x900' }, (page) => runHardFoldSuite(page, 'desktop-1440x900', 'hard-desktop-1440x900-fold.png')));
    await suite('fold-hell/desktop-1440x900', () => openAndRun({ width: 1440, height: 900, name: 'desktop-1440x900' }, (page) => runHellFoldSuite(page, 'desktop-1440x900', 'hell-desktop-1440x900-fold.png')));

    await suite('interaction', () => openAndRun({ width: 1440, height: 900, name: 'desktop-1440x900' }, async (page) => {
      await runInteractionSuite(page);
      await page.screenshot({ path: path.join(SHOT_DIR, 'desktop-1440x900-progress.png') });
    }));

    await suite('fold/phone-390x844', () => openAndRun({ width: 390, height: 844, name: 'phone-390x844' }, (page) => runFoldSuite(page, 'phone-390x844', 'phone-390x844-fold.png')));

    await suite('player', () => openAndRunPlain({ width: 1440, height: 900, name: 'desktop-1440x900' }, (page) => runPlayerSuite(page)));
    await suite('geometry', () => openAndRun({ width: 1440, height: 900, name: 'desktop-1440x900' }, (page) => runGeometrySuite(page)));
    await suite('geometry/medium', () => openAndRun({ width: 1440, height: 900, name: 'desktop-1440x900' }, (page) => runMediumGeometrySuite(page)));
    await suite('geometry/hard', () => openAndRun({ width: 1440, height: 900, name: 'desktop-1440x900' }, (page) => runHardGeometrySuite(page)));
    await suite('geometry/hell', () => openAndRun({ width: 1440, height: 900, name: 'desktop-1440x900' }, (page) => runHellGeometrySuite(page)));
    await suite('geometry/hell-expert', () => openAndRunSeason({ width: 1440, height: 900, name: 'desktop-1440x900' }, (page) => runHellExpertGeometrySuite(page)));
    await suite('extra-rules', () => openAndRunSeason({ width: 1440, height: 900, name: 'desktop-1440x900' }, (page) => runExtraRulesSuite(page)));
    await suite('connectors', () => openAndRunSeason({ width: 1440, height: 900, name: 'desktop-1440x900' }, (page) => runConnectorSuite(page, { name: 'desktop-1440x900' })));
    await suite('connectors/discord', () => openAndRunSeason({ width: 1226, height: 560, name: 'discord-1226x560' }, (page) => runConnectorSuite(page, { name: 'discord-1226x560' })));
    await suite('connectors/phone', () => openAndRunSeason({ width: 390, height: 844, name: 'phone-390x844' }, (page) => runConnectorSuite(page, { name: 'phone-390x844' })));
    await suite('difficulty', () => openAndRun({ width: 1440, height: 900, name: 'desktop-1440x900' }, (page) => runDifficultySuite(page)));
    const legacyBase = withQuery(base, LEGACY_GATE);
    await suite('regrade', () => runRegradeSuite(browser, base));
    await suite('views-guide', () => openAndRun({ width: 1440, height: 900, name: 'desktop-1440x900' }, (page) => runViewsGuideSuite(page)));
    await suite('debug-mode', () => runDebugSuite(browser, legacyBase));
    await suite('test-mode', () => runTestModeSuite(browser, legacyBase));

    await suite('game-feel/sound', () => runGameFeelSwitchSuite(browser, legacyBase));
    await suite('game-feel/completion', () => runGameFeelCompletionSuite(browser, legacyBase));
    await suite('game-feel/responsive', () => runGameFeelResponsiveSuite(browser, legacyBase));
    await suite('game-feel/reduced-motion', () => runGameFeelReducedSuite(browser, legacyBase));

    await suite('free-play', () => runFreePlaySuite(browser, legacyBase));

    await suite('reduced-motion', () => runReducedMotionSuite(browser, legacyBase));
  } finally {
    if (browser) await browser.close().catch(() => {});
    server.close();
  }

  const summary = writeReport({ engine: 'webkit', base: `http://127.0.0.1:${port}/index.html` });
  console.log(`browser acceptance: ${summary.passed}/${summary.total} passed, ${summary.failed} failed`);
  for (const r of results.filter((x) => !x.ok)) console.log(`  FAIL ${r.area} :: ${r.name} :: ${r.detail}`);
  console.log(`report: ${path.join(REPORT_DIR, 'browser-acceptance.md')}`);
  console.log(`shots:  ${SHOT_DIR}`);
  process.exitCode = summary.failed === 0 ? 0 : 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
