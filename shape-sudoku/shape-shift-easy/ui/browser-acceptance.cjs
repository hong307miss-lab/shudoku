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
 * saved position.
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
const SHOT_DIR = path.resolve(__dirname, '../../../screenshots/shape-shift-easy-ui');
const REPORT_DIR = path.resolve(__dirname, '../reports');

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
  { name: 'discord-1226x560', width: 1226, height: 560, shots: true },
  { name: 'mini-1000x520', width: 1000, height: 520, shots: true },
  { name: 'phone-390x844', width: 390, height: 844, shots: true },
  { name: 'phone-360x800', width: 360, height: 800, shots: true },
];

const CONTROLS = [
  '#openBtn', '#foldBtn', '#notesBtn', '#eraseBtn', '#undoBtn', '#hintBtn',
  '#restartBtn', '#rulesBtn', '#numpad button[data-digit="1"]', '#numpad button[data-digit="6"]',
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

async function openGame(browser, base, viewport, extra = {}) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: 1,
    ...extra,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(String(err)));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`console: ${msg.text()}`); });
  await page.goto(base, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__shapeShift && window.__shapeShift.game(), null, { timeout: 15000 });
  return { context, page, errors };
}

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
  await page.evaluate(() => window.__shapeShift.actions.setFold('open'));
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
  // 1440px desktop: the fold shift is 46 SVG units against an 88-unit cell face.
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

  check(area, 'fold view flag set', foldState.foldView === 'fold', foldState.foldView);
  check(area, 'switching view keeps every entry', JSON.stringify(foldState.values) === JSON.stringify(openState.values));
  check(area, 'switching view keeps every clue', JSON.stringify(foldState.givens) === JSON.stringify(openState.givens));
  check(area, 'switching view keeps the puzzle id', foldState.id === openState.id, foldState.id);

  // click hit-testing against the folded geometry, using real pointer events
  await page.mouse.click(foldL1.cx, foldL1.cy);
  const afterL1 = await state(page);
  check(area, 'clicking folded L1 selects L1', afterL1.selected === 'L1', afterL1.selected);

  await page.mouse.click(foldR1.cx, foldR1.cy);
  const afterR1 = await state(page);
  check(area, 'clicking folded R1 selects R1', afterR1.selected === 'R1', afterR1.selected);

  // and the same clicks must still work back in OPEN, at the *unshifted* positions
  await page.evaluate(() => window.__shapeShift.actions.setFold('open'));
  await page.waitForTimeout(900);
  const backL1 = await faceRect(page, 'L1');
  await page.mouse.click(backL1.cx, backL1.cy);
  const backState = await state(page);
  check(area, 'clicking opened L1 selects L1', backState.selected === 'L1', backState.selected);
  check(area, 'open position differs from folded position', Math.abs(backL1.cx - foldL1.cx) > 0.25 * unit,
    `open=${backL1.cx.toFixed(1)} fold=${foldL1.cx.toFixed(1)}`);

  // a wrong entry must stay wrong after folding: the switch is presentation only
  await page.evaluate(() => {
    const api = window.__shapeShift;
    const S = api.engine.ShapeShift;
    const g = api.game();
    const id = S.CELL_IDS.find((c) => g.givens[c] == null);
    const solution = api.engine.ShapeShift.solve(g.givens)[0];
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
  await page.evaluate(() => window.__shapeShift.actions.setFold('open'));
  await page.waitForTimeout(700);
  const after = await page.evaluate(() => window.__shapeShift.game().values);
  check(area, 'a wrong entry stays wrong through the view switch',
    JSON.stringify(before) === JSON.stringify(mid) && JSON.stringify(mid) === JSON.stringify(after) && conflictsBefore === conflictsMid && conflictsMid > 0,
    `conflicts=${conflictsBefore}/${conflictsMid}`);
  check(area, 'view switch never completes a wrong board', !(await page.evaluate(() => window.__shapeShift.game().completed)));

  if (shotName) {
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
    await page.goto(`${page.url().split('?')[0]}?date=2026-12-08`, { waitUntil: 'load' });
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
    const plain = page.url().split('?')[0];
    await page.goto(plain, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__shapeShift && window.__shapeShift.game(), null, { timeout: 15000 });
    const first = await page.evaluate(() => ({ id: window.__shapeShift.puzzle.id, givens: JSON.stringify(window.__shapeShift.game().givens) }));
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__shapeShift && window.__shapeShift.game(), null, { timeout: 15000 });
    const again = await page.evaluate(() => ({ id: window.__shapeShift.puzzle.id, givens: JSON.stringify(window.__shapeShift.game().givens) }));
    assert.strictEqual(again.id, first.id, `${first.id} -> ${again.id}`);
    assert.strictEqual(again.givens, first.givens, 'clues changed between reloads');
    const other = await page.evaluate(async () => {
      const M = window.__shapeShift.engine.Manifest;
      return M.resolveEntry('2026-12-09', 'easy', new Set()).id;
    });
    assert.notStrictEqual(other, first.id, 'a different date resolved to the same puzzle id');
    return `${first.id}, and 2026-12-09 -> ${other}`;
  });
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
  await context.close();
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
  const openAndRun = async (viewport, fn) => {
    const { context, page, errors } = await openGame(browser, base, viewport);
    try {
      await fn(page);
    } finally {
      check(`viewport/${viewport.width}x${viewport.height}`, 'no page errors', errors.length === 0, errors.join(' | '));
      await context.close().catch(() => {});
    }
  };

  try {
    browser = await webkit.launch();

    for (const viewport of VIEWPORTS) {
      await suite(`layout/${viewport.name}`, () => openAndRun(viewport, (page) => runLayoutSuite(page, viewport, base)));
      if (viewport.name === 'discord-1226x560') {
        await suite(`fold/${viewport.name}`, () => openAndRun(viewport, (page) => runFoldSuite(page, viewport.name, 'discord-1226x560-fold.png')));
      }
    }

    await suite('fold/desktop-1440x900', () => openAndRun({ width: 1440, height: 900, name: 'desktop-1440x900' }, (page) => runFoldSuite(page, 'desktop-1440x900', 'desktop-1440x900-fold.png')));

    await suite('interaction', () => openAndRun({ width: 1440, height: 900, name: 'desktop-1440x900' }, async (page) => {
      await runInteractionSuite(page);
      await page.screenshot({ path: path.join(SHOT_DIR, 'desktop-1440x900-progress.png') });
    }));

    await suite('fold/phone-390x844', () => openAndRun({ width: 390, height: 844, name: 'phone-390x844' }, (page) => runFoldSuite(page, 'phone-390x844', 'phone-390x844-fold.png')));

    await suite('reduced-motion', () => runReducedMotionSuite(browser, base));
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
