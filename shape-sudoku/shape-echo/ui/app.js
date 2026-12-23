'use strict';

/**
 * Shape Echo — the game screen (production).
 *
 * It is built to be *mounted*, not to own the document: the Universe lobby mounts it into a layer
 * over the live board exactly like Shape Shift, and the standalone page mounts it into its own
 * root. Everything it paints lives inside one `shape-echo-root` element and every DOM id it uses is
 * local to that element, so it can never collide with Classic or Shape Shift and needs no global
 * id.
 *
 * What it owns:
 *   - the tier switch (Beginner 12 / Easy 18 / Medium 24 / Hard 30 / Hell 36);
 *   - Daily vs Free Play, with their own progress, clock and best, kept strictly apart;
 *   - the 1-6 keypad, Notes, Erase, Undo, the layered Hint, Restart and the sound toggle;
 *   - the six-region picker that drives Rule D's "colour the region" highlight;
 *   - the interface language (Simplified Chinese / Japanese / English), chosen once for the whole
 *     screen so no label is ever half-translated;
 *   - the save/restore of an unfinished board across a refresh;
 *   - the once-only completion performance (anim.js) and the result card.
 *
 * Rules A, B, C and D are NOT implemented here: game-state.js owns the maths and snowflake.js owns
 * the picture. This file only drives them. The retired Same / Reverse Echo relations are gone —
 * there is no relation list, no direction button and no Echo term anywhere on this screen.
 */
(function (global) {
  'use strict';

  const State = global.ShapeEchoState;
  const R = global.ShapeEchoRender;
  const Anim = global.ShapeEchoAnim;

  const TIERS = ['beginner', 'easy', 'medium', 'hard', 'hell'];
  const TIER_LABEL = { beginner: 'Beginner', easy: 'Easy', medium: 'Medium', hard: 'Hard', hell: 'Hell' };
  const ADVISE_KEY = { beginner: 'advise.beginner', easy: 'advise.easy' };
  const LANG_LABEL = { 'zh-CN': '中文', ja: '日本語', en: 'EN' };

  const API_BASE = '/api/shape-echo';

  /** Translate through the shared language pack; falls back to the key if the pack is absent. */
  const tr = (key, vars) => {
    const i18n = global.ShapeEchoI18n;
    return i18n ? i18n.t(key, vars) : key;
  };

  /* ------------------------------ the read-only server ------------------------------ */

  function getJson(url) {
    return global.fetch(url, { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then((res) => res.json().then((body) => ({ ok: res.ok, status: res.status, body })));
  }

  const API = {
    meta: () => getJson(`${API_BASE}/meta`),
    daily: (tier, date, level) => getJson(`${API_BASE}/daily?tier=${encodeURIComponent(tier)}${date ? `&date=${encodeURIComponent(date)}` : ''}${level ? `&level=${level}` : ''}`),
    freeplay: (tier, index, level) => getJson(`${API_BASE}/freeplay?tier=${encodeURIComponent(tier)}&index=${index}${level ? `&level=${level}` : ''}`),
  };

  /* ------------------------------ persistence ------------------------------ *
   * Every key carries the rule-version ROOT the server reported, so a change to the rule set moves
   * new records to a fresh namespace and can never reinterpret an old save, best or streak. Daily
   * and Free Play write to different sub-keys, so a Free Play score can never enter a Daily record.
   * Everything a sub-levelled tier records is keyed by the DIFFICULTY id (medium-1 / medium-2 /
   * medium-3), never the bare tier: a rung with a different given count is a different game, so its
   * save, best and Daily lock must not mix with another rung's. That is also why an easier Daily
   * rung can never be swapped for a harder one after the day is chosen.
   * ------------------------------------------------------------------------------- */

  function makeStore(root) {
    const PREFIX = `kali:shape-echo:${root || 'v0'}`;
    const read = (key, fallback) => {
      try {
        const raw = global.localStorage.getItem(`${PREFIX}:${key}`);
        return raw == null ? fallback : JSON.parse(raw);
      } catch (err) { return fallback; }
    };
    const write = (key, value) => {
      try { global.localStorage.setItem(`${PREFIX}:${key}`, JSON.stringify(value)); } catch (err) { /* quota / private mode */ }
    };
    const remove = (key) => { try { global.localStorage.removeItem(`${PREFIX}:${key}`); } catch (err) { /* ignore */ } };

    return {
      settings: () => read('settings', {}),
      putSettings: (patch) => write('settings', { ...read('settings', {}), ...patch }),
      saveKey: (mode, difficulty, id) => `save:${mode}:${difficulty}:${id}`,
      loadSave: (mode, difficulty, id) => read(`save:${mode}:${difficulty}:${id}`, null),
      putSave: (mode, difficulty, id, payload) => write(`save:${mode}:${difficulty}:${id}`, payload),
      clearSave: (mode, difficulty, id) => remove(`save:${mode}:${difficulty}:${id}`),
      stats: (mode, difficulty) => read(`stats:${mode}:${difficulty}`, { solved: 0, best: null, bestMoves: null }),
      putStats: (mode, difficulty, value) => write(`stats:${mode}:${difficulty}`, value),
      recent: (difficulty) => read(`recent:${difficulty}`, []),
      pushRecent: (difficulty, id) => write(`recent:${difficulty}`, [id, ...read(`recent:${difficulty}`, []).filter((x) => x !== id)].slice(0, 8)),
      dailyLock: (tier, dateKey) => read(`dailylock:${tier}:${dateKey}`, null),
      putDailyLock: (tier, dateKey, level) => write(`dailylock:${tier}:${dateKey}`, level),
      raw: { read, write, remove },
    };
  }

  /* ------------------------------ formatting ------------------------------ */

  const two = (n) => String(n).padStart(2, '0');
  const fmtClock = (ms) => {
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
  };

  /* ------------------------------ the mount ------------------------------ */

  function mount(mountEl, options) {
    const opts = options || {};
    const ui = {
      destroyed: false,
      meta: null,
      store: null,
      tier: TIERS.includes(opts.initialTier) ? opts.initialTier : 'beginner',
      level: null,
      mode: 'daily',
      activeRegion: null,
      model: null,
      layout: null,
      game: null,
      puzzle: null,
      hint: null,
      celebrated: false,
      anim: null,
      wrong: new Set(),
      freeCount: {},
      recentIds: {},
      elapsedMs: 0,
      startedAt: 0,
      running: false,
      muted: false,
      tick: null,
      el: null,
    };

    /* -------- DOM skeleton (one template, every id local to the mount) -------- */

    mountEl.classList.add('shape-echo-root');
    mountEl.innerHTML = '';

    const app = document.createElement('div');
    app.className = 'se-app';
    app.innerHTML = [
      '<header class="se-topbar">',
      '  <div class="se-brand"><span class="se-dot"></span>Shape&nbsp;Echo<small data-el="brandSub"></small></div>',
      '  <nav class="se-tabs" data-el="tabs" data-aria="tier.aria"></nav>',
      '  <div class="se-right">',
      '    <div class="se-modes" data-el="modes">',
      '      <button type="button" data-mode="daily" class="se-mode is-active"></button>',
      '      <button type="button" data-mode="free" class="se-mode"></button>',
      '    </div>',
      '    <button type="button" class="se-iconbtn" data-el="lang"></button>',
      '    <button type="button" class="se-iconbtn" data-el="sound" aria-pressed="false"></button>',
      '    <button type="button" class="se-iconbtn se-back" data-el="back"></button>',
      '  </div>',
      '</header>',
      '<div class="se-levelbar" data-el="levelbar" hidden>',
      '  <span class="se-levelbar-label" data-el="levelbarLabel"></span>',
      '  <nav class="se-levels" data-el="levels" data-aria="level.aria"></nav>',
      '  <span class="se-levelbar-note" data-el="levelbarNote"></span>',
      '</div>',
      '<main class="se-stage">',
      '  <section class="se-board">',
      '    <svg class="se-flake" data-el="flake" role="img"></svg>',
      '    <div class="se-banner" data-el="banner" hidden></div>',
      '    <div class="se-result" data-el="result" hidden></div>',
      '  </section>',
      '  <aside class="se-side">',
      '    <div class="se-metabar">',
      '      <span class="se-modelabel" data-el="modeLabel"></span>',
      '      <span class="se-clock" data-el="clock">00:00</span>',
      '      <span class="se-best" data-el="best"></span>',
      '    </div>',
      '    <div class="se-region-panel">',
      '      <div class="se-region-head"><span data-el="regionHead"></span> <span class="se-hintsub" data-el="regionSub"></span></div>',
      '      <div class="se-region-btns" data-el="regionBtns"></div>',
      '      <div class="se-region-caption" data-el="regionCaption"></div>',
      '    </div>',
      '    <div class="se-keypad" data-el="keypad" data-aria="keypad.aria"></div>',
      '    <div class="se-tools">',
      '      <button type="button" class="se-tool" data-el="notes"></button>',
      '      <button type="button" class="se-tool" data-el="erase"></button>',
      '      <button type="button" class="se-tool" data-el="undo"></button>',
      '      <button type="button" class="se-tool" data-el="hint"></button>',
      '      <button type="button" class="se-tool" data-el="restart"></button>',
      '    </div>',
      '    <button type="button" class="se-primary" data-el="check"></button>',
      '    <div class="se-status" data-el="status" role="status"></div>',
      '    <div class="se-hintbox" data-el="hintbox" hidden></div>',
      '    <details class="se-rules">',
      '      <summary data-el="rulesSummary"></summary>',
      '      <ul>',
      '        <li data-el="ruleA"></li>',
      '        <li data-el="ruleB"></li>',
      '        <li data-el="ruleC"></li>',
      '        <li data-el="ruleD"></li>',
      '      </ul>',
      '      <p class="se-muted" data-el="rulesNote"></p>',
      '    </details>',
      '  </aside>',
      '</main>',
    ].join('\n');
    mountEl.appendChild(app);

    const el = {};
    app.querySelectorAll('[data-el]').forEach((node) => { el[node.dataset.el] = node; });
    ui.el = { app, ...el };

    /* -------- helpers -------- */

    const setStatus = (text, cls) => {
      ui.el.status.textContent = text || '';
      ui.el.status.className = `se-status${cls ? ` ${cls}` : ''}`;
    };
    const hideBanner = () => { ui.el.banner.hidden = true; };

    const isProgressed = () => Boolean(ui.game) && !ui.celebrated
      && (ui.game.filledCount() > ui.game.givenCount() || ui.game.state.history.length > 0);

    /* -------- difficulty (tier + sub-level) -------- */

    // How many rungs a tier opens into, straight from the server metadata. Beginner and Easy are a
    // single rung (value 1); Medium / Hard / Hell are three.
    const sublevelsOf = (tier) => ((ui.meta && ui.meta.sublevels && ui.meta.sublevels[tier]) || 1);
    const hasSublevels = (tier) => sublevelsOf(tier) > 1;

    // The difficulty id the server keys a rung by: `medium-2` on a sub-levelled tier, else the tier.
    const difficultyOf = (tier, level) => (hasSublevels(tier) && level ? `${tier}-${level}` : tier);

    // The key every save / best / Daily lock is filed under, taken from the SERVED puzzle (so the
    // board the player actually solved decides its own record, not the picker's current state).
    const puzzleKey = () => (ui.puzzle && (ui.puzzle.difficultyId || ui.puzzle.tier)) || ui.tier;

    // The full name of a rung: `Medium` on a single-rung tier, `Medium · Level 2` on a sub-level.
    const levelName = (tier, level) => (hasSublevels(tier) && level ? `${TIER_LABEL[tier]} · ${tr('level.n', { n: level })}` : TIER_LABEL[tier]);

    // The rung to open a tier on: the last one the player picked, or the lean base (Level 3), which
    // is exactly what the bare tier used to be.
    function defaultLevel(tier) {
      if (!hasSublevels(tier)) return null;
      const saved = Number(ui.store ? ui.store.settings().level : NaN);
      return saved >= 1 && saved <= sublevelsOf(tier) ? saved : 3;
    }

    /* -------- language -------- */

    // Every visible string is painted from ONE catalogue, so switching language repaints the whole
    // screen and can never leave a label in the previous language.
    function applyLocale() {
      const i18n = global.ShapeEchoI18n;
      if (!i18n) return;
      ui.el.brandSub.textContent = tr('brand.sub');
      ui.el.tabs.setAttribute('aria-label', tr('tier.aria'));
      ui.el.levels.setAttribute('aria-label', tr('level.aria'));
      ui.el.levelbarLabel.textContent = tr('level.head');
      ui.el.levelbarNote.textContent = tr('level.order');
      ui.el.modes.querySelector('[data-mode="daily"]').textContent = tr('mode.daily');
      ui.el.modes.querySelector('[data-mode="free"]').textContent = tr('mode.free');
      ui.el.lang.textContent = LANG_LABEL[i18n.locale()] || i18n.locale();
      ui.el.lang.title = tr('lang.title');
      ui.el.lang.setAttribute('aria-label', tr('lang.aria'));
      ui.el.sound.textContent = tr('sound');
      ui.el.sound.title = tr('sound.title');
      ui.el.back.textContent = tr('back');
      ui.el.back.setAttribute('aria-label', tr('back'));
      ui.el.flake.setAttribute('aria-label', tr('flake.aria'));
      ui.el.keypad.setAttribute('aria-label', tr('keypad.aria'));
      ui.el.notes.textContent = tr('tool.notes'); ui.el.notes.title = tr('tool.notes.title');
      ui.el.erase.textContent = tr('tool.erase'); ui.el.erase.title = tr('tool.erase.title');
      ui.el.undo.textContent = tr('tool.undo'); ui.el.undo.title = tr('tool.undo.title');
      ui.el.hint.textContent = tr('tool.hint'); ui.el.hint.title = tr('tool.hint.title');
      ui.el.restart.textContent = tr('tool.restart'); ui.el.restart.title = tr('tool.restart.title');
      ui.el.check.textContent = tr('tool.check');
      ui.el.regionHead.textContent = tr('panel.regions');
      ui.el.regionSub.textContent = tr('panel.regions.sub');
      ui.el.regionCaption.textContent = tr('region.caption');
      ui.el.rulesSummary.textContent = tr('rules.summary');
      ui.el.ruleA.innerHTML = tr('rules.a');
      ui.el.ruleB.innerHTML = tr('rules.b');
      ui.el.ruleC.innerHTML = tr('rules.c');
      ui.el.ruleD.innerHTML = tr('rules.d');
      ui.el.rulesNote.textContent = tr('rules.note');
      ui.el.modeLabel.textContent = ui.mode === 'daily' ? tr('mode.daily') : tr('mode.free');
      buildRegionButtons();
      buildLevels();
    }

    /* -------- clock -------- */

    const stopClock = () => { ui.running = false; if (ui.tick) { global.clearInterval(ui.tick); ui.tick = null; } };
    const startClock = () => {
      stopClock();
      ui.startedAt = Date.now();
      ui.running = true;
      ui.tick = global.setInterval(() => {
        if (!ui.running) return;
        ui.el.clock.textContent = fmtClock(ui.elapsedMs + (Date.now() - ui.startedAt));
      }, 500);
      ui.el.clock.textContent = fmtClock(ui.elapsedMs);
    };
    const currentElapsed = () => ui.elapsedMs + (ui.running ? Date.now() - ui.startedAt : 0);

    /* -------- persistence of the live board -------- */

    function persist() {
      if (!ui.store || !ui.game || !ui.puzzle) return;
      const id = ui.puzzle.id;
      const key = puzzleKey();
      const payload = { ...ui.game.serialize(), elapsed: currentElapsed() };
      const empties = Object.keys(payload.values).length === 0 && Object.keys(payload.notes).length === 0;
      if (empties && payload.elapsed === 0) ui.store.clearSave(ui.mode, key, id);
      else ui.store.putSave(ui.mode, key, id, payload);
    }

    /* -------- rendering -------- */

    function markWrong() {
      if (ui.wrong.size === 0) return;
      for (const id of ui.wrong) {
        const ped = ui.el.flake.querySelector(`.se-cell[data-cell="${id}"] .se-pedestal`);
        if (ped) ped.classList.add('is-wrong');
      }
    }

    function syncButtons() {
      ui.el.notes.classList.toggle('is-on', ui.game.state.notesMode);
      ui.el.sound.classList.toggle('is-off', ui.muted);
      ui.el.sound.setAttribute('aria-pressed', String(ui.muted));
      const locked = ui.celebrated;
      ui.el.keypad.querySelectorAll('button').forEach((b) => { b.disabled = locked; });
    }

    function updateStatus() {
      const filled = ui.game.filledCount();
      const total = ui.game.model.cells.length;
      const parts = [tr('status.filled', { filled, total })];
      parts.push(tr('status.rules'));
      if (ui.mode === 'free') parts.push(tr('status.free'));
      setStatus(parts.join(' · '));
    }

    function draw() {
      if (ui.destroyed) return;
      ui.wrong = new Set();
      if (ui.game.isComplete()) {
        const res = ui.game.check();
        if (!res.ok) ui.wrong = new Set(res.wrong);
      }
      R.render(ui.el.flake, ui.layout, {
        game: ui.game,
        activeRegion: ui.activeRegion,
        hint: ui.hint,
      });
      markWrong();
      syncButtons();
      updateStatus();
      maybeCelebrate();
    }

    /* -------- tabs / modes / regions -------- */

    function buildTabs() {
      ui.el.tabs.innerHTML = '';
      for (const t of TIERS) {
        const count = ui.meta.geometry[t].totalCells;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `se-tab${t === ui.tier ? ' is-active' : ''}`;
        b.dataset.tier = t;
        b.textContent = `${TIER_LABEL[t]} · ${count}`;
        b.addEventListener('click', () => requestTier(t));
        ui.el.tabs.appendChild(b);
      }
    }

    /**
     * The sub-level strip. It only exists for Medium / Hard / Hell; on Beginner and Easy it is hidden
     * entirely, so those tiers keep their single-rung screen. On a Daily the rung is LOCKED once the
     * day is chosen — the other two buttons go inert — so a player can never read an easier rung's
     * answer and then switch to the harder one on the same day.
     */
    function buildLevels() {
      if (!ui.meta) return;
      const show = hasSublevels(ui.tier);
      ui.el.levelbar.hidden = !show;
      ui.el.levels.innerHTML = '';
      if (!show) return;

      const lock = ui.mode === 'daily' ? ui.store.dailyLock(ui.tier, ui.meta.today) : null;
      for (let lv = 1; lv <= sublevelsOf(ui.tier); lv += 1) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `se-level${ui.level === lv ? ' is-active' : ''}`;
        b.dataset.level = String(lv);
        b.textContent = tr('level.n', { n: lv });
        b.title = tr(`level.${lv}.desc`);
        if (lock && lock !== lv) {
          b.disabled = true;
          b.title = tr('level.locked', { n: lock });
        }
        b.addEventListener('click', () => requestLevel(lv));
        ui.el.levels.appendChild(b);
      }
    }

    function buildKeypad() {
      ui.el.keypad.innerHTML = '';
      for (let n = 1; n <= 6; n += 1) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'se-key';
        b.textContent = String(n);
        b.addEventListener('click', () => { ui.game.setValue(n); ui.hint = null; hideHintBox(); persist(); draw(); });
        ui.el.keypad.appendChild(b);
      }
    }

    /**
     * The Rule-D picker: "all" plus one button per crystal region, each wearing its own hue so the
     * button itself is the six-region diagram. Picking a region lights only that region's six cells
     * (a cell shared with a neighbour lights for BOTH regions, because it appears in both lists).
     */
    function buildRegionButtons() {
      const wrap = ui.el.regionBtns;
      if (!wrap) return;
      wrap.innerHTML = '';
      const regions = (ui.model && ui.model.regions) || [];

      const all = document.createElement('button');
      all.type = 'button';
      all.className = `se-region-btn se-region-all${ui.activeRegion == null ? ' is-active' : ''}`;
      all.textContent = tr('region.all');
      all.addEventListener('click', () => { ui.activeRegion = null; buildRegionButtons(); draw(); });
      wrap.appendChild(all);

      if (regions.length === 0) {
        const note = document.createElement('span');
        note.className = 'se-muted se-smb';
        note.textContent = tr('region.none');
        wrap.appendChild(note);
        return;
      }

      for (const r of regions) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `se-region-btn${ui.activeRegion === r.index ? ' is-active' : ''}`;
        b.style.setProperty('--se-hue', String(R.regionHue(r.index)));
        const sw = document.createElement('span');
        sw.className = 'se-region-swatch';
        b.appendChild(sw);
        const label = document.createElement('span');
        label.textContent = tr('region.n', { n: r.index + 1 });
        b.appendChild(label);
        b.addEventListener('click', () => {
          ui.activeRegion = ui.activeRegion === r.index ? null : r.index;
          buildRegionButtons();
          draw();
        });
        wrap.appendChild(b);
      }
    }

    function setMode(mode) {
      if (ui.mode === mode) return;
      if (isProgressed() && !global.confirm(tr('confirm.mode'))) return;
      ui.mode = mode;
      ui.el.modes.querySelectorAll('.se-mode').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === mode));
      ui.el.modeLabel.textContent = mode === 'daily' ? tr('mode.daily') : tr('mode.free');
      // Leaving a Daily gate (no rung picked yet) for Free Play needs a rung to open on.
      if (mode === 'free' && ui.level == null) ui.level = defaultLevel(ui.tier);
      loadCurrent();
    }

    function requestTier(t) {
      if (t === ui.tier) return;
      if (isProgressed() && !global.confirm(tr('confirm.tier', { tier: TIER_LABEL[t] }))) return;
      ui.tier = t;
      // The rung carries over from the last pick; on a Daily the day's lock (if any) wins in the load.
      ui.level = defaultLevel(t);
      ui.el.tabs.querySelectorAll('.se-tab').forEach((b) => b.classList.toggle('is-active', b.dataset.tier === t));
      ui.store.putSettings({ tier: t });
      loadCurrent();
    }

    /**
     * Pick a sub-level. On Free Play this just opens another rung and keeps each rung's own progress.
     * On a Daily the choice is written as the day's lock and can never be changed again today: that
     * is the anti-cheat — you cannot read a gentler rung's answer and then replay the harder one.
     */
    function requestLevel(lv) {
      if (!hasSublevels(ui.tier) || lv === ui.level) return;
      if (ui.mode === 'daily') {
        const lock = ui.store.dailyLock(ui.tier, ui.meta.today);
        if (lock) { setStatus(tr('level.locked', { n: lock })); return; }
        ui.level = lv;
        ui.store.putDailyLock(ui.tier, ui.meta.today, lv);
        ui.store.putSettings({ level: lv });
        buildLevels();
        loadDailyPuzzle();
        return;
      }
      if (isProgressed() && !global.confirm(tr('confirm.level', { n: lv }))) return;
      ui.level = lv;
      ui.store.putSettings({ level: lv });
      buildLevels();
      loadFreePuzzle();
    }

    /* -------- hints -------- */

    function hideHintBox() { ui.el.hintbox.hidden = true; ui.el.hintbox.innerHTML = ''; }

    function showHintBox(hint) {
      ui.el.hintbox.hidden = false;
      ui.el.hintbox.innerHTML = [
        `<div class="se-hint-title">${hint.title}<span class="se-hint-stage">${tr('hint.stage', { n: hint.stage })}</span></div>`,
        ...hint.lines.map((l) => `<p>${l}</p>`),
        `<div class="se-hint-more">${tr('hint.more')}</div>`,
      ].join('');
    }

    function doHint() {
      if (ui.celebrated) return;
      const hint = ui.game.buildHint();
      if (!hint) { setStatus(tr('hint.none')); return; }
      ui.hint = hint;
      showHintBox(hint);
      draw();
    }

    /* -------- completion -------- */

    function celebrate(res) {
      if (ui.celebrated) return;
      ui.celebrated = true;
      ui.anim && ui.anim.stop();
      stopClock();
      hideHintBox();
      hideBanner();

      const seconds = Math.round(currentElapsed() / 1000);
      const moves = ui.game.state.history.length;
      const key = puzzleKey();
      const stats = ui.store.stats(ui.mode, key);
      const next = { solved: stats.solved + 1, best: stats.best == null ? seconds : Math.min(stats.best, seconds), bestMoves: stats.bestMoves == null ? moves : Math.min(stats.bestMoves, moves) };
      ui.store.putStats(ui.mode, key, next);
      if (ui.puzzle) ui.store.clearSave(ui.mode, key, ui.puzzle.id);

      const reduced = Anim.prefersReduced();
      ui.anim = Anim.run({
        svg: ui.el.flake,
        layout: ui.layout,
        tier: ui.tier,
        reduced,
        onDone: () => showResult(seconds, moves, next),
      });

      if (reduced) showResult(seconds, moves, next);
    }

    function showResult(seconds, moves, stats) {
      if (ui.destroyed) return;
      const box = ui.el.result;
      const advise = ADVISE_KEY[ui.tier] ? `<p class="se-result-note">${tr(ADVISE_KEY[ui.tier])}</p>` : '';
      box.hidden = false;
      box.innerHTML = [
        '<div class="se-result-card">',
        `  <div class="se-result-title">${tr('result.done', { tier: levelName(ui.tier, ui.level) })}</div>`,
        `  <div class="se-result-rows">`,
        `    <span>${tr('result.mode')}</span><b>${ui.mode === 'daily' ? tr('result.mode.daily') : tr('result.mode.free')}</b>`,
        `    <span>${tr('result.time')}</span><b>${fmtClock(seconds * 1000)}</b>`,
        `    <span>${tr('result.moves')}</span><b>${moves}</b>`,
        `    <span>${tr('result.best')}</span><b>${fmtClock((stats.best || seconds) * 1000)}</b>`,
        `  </div>`,
        advise,
        '  <div class="se-result-actions">',
        `    <button type="button" class="se-primary" data-act="next">${ui.mode === 'free' ? tr('result.nextFree') : tr('result.toFree')}</button>`,
        `    <button type="button" class="se-tool" data-act="replay">${tr('result.replay')}</button>`,
        `    <button type="button" class="se-tool" data-act="close">${tr('result.close')}</button>`,
        '  </div>',
        '</div>',
      ].join('\n');

      box.querySelector('[data-act="next"]').addEventListener('click', () => {
        if (ui.mode === 'daily') setMode('free'); else loadFreePuzzle();
      });
      box.querySelector('[data-act="replay"]').addEventListener('click', () => {
        box.hidden = true;
        newPuzzle(ui.puzzle);
      });
      box.querySelector('[data-act="close"]').addEventListener('click', () => { box.hidden = true; });
    }

    function maybeCelebrate() {
      if (ui.celebrated || ui.destroyed) return;
      if (!ui.game.isComplete()) return;
      const res = ui.game.check();
      if (res.ok) celebrate(res);
    }

    function checkNow() {
      const res = ui.game.check();
      if (res.ok) { setStatus(tr('check.ok'), 'se-ok'); return; }
      if (res.conflicts.length) {
        setStatus(tr('check.conflict', { n: res.conflicts.length }), 'se-bad');
      } else if (res.complete) {
        setStatus(tr('check.wrong', { n: res.wrong.length }), 'se-bad');
      } else {
        setStatus(tr('check.partial', { filled: res.filled, total: res.total }));
      }
    }

    /* -------- puzzle loading -------- */

    function newPuzzle(puzzle) {
      if (ui.anim) { ui.anim.stop(); ui.anim = null; }
      ui.celebrated = false;
      ui.puzzle = puzzle;
      ui.hint = null;
      ui.wrong = new Set();
      ui.activeRegion = null;
      hideHintBox();
      hideBanner();
      ui.el.result.hidden = true;

      ui.model = State.createModel(ui.tier, ui.meta.geometry[ui.tier]);
      ui.layout = R.buildLayout(ui.meta, ui.tier);
      R.buildStatic(ui.el.flake, ui.meta, ui.layout);
      ui.game = State.createGame(ui.model, puzzle);

      const save = ui.store.loadSave(ui.mode, puzzleKey(), puzzle.id);
      ui.elapsedMs = 0;
      if (save) { ui.game.hydrate(save); ui.elapsedMs = Math.max(0, save.elapsed || 0); }
      startClock();

      buildRegionButtons();
      refreshBest();
      draw();
    }

    function refreshBest() {
      const stats = ui.store.stats(ui.mode, puzzleKey());
      ui.el.best.textContent = stats.best == null ? '' : `${tr('result.best')} ${fmtClock(stats.best * 1000)}`;
    }

    function loadCurrent() {
      setStatus(tr('load.daily'));
      if (ui.anim) { ui.anim.stop(); ui.anim = null; }
      ui.celebrated = false;
      stopClock();
      buildLevels();
      if (ui.mode === 'daily') loadDailyPuzzle(); else loadFreePuzzle();
    }

    /** A Daily rung the player has not chosen yet: hold the board back until the day's lock is set. */
    function showDailyGate() {
      ui.game = null;
      ui.puzzle = null;
      ui.el.flake.innerHTML = '';
      ui.el.result.hidden = true;
      ui.el.best.textContent = '';
      hideHintBox();
      hideBanner();
      stopClock();
      setStatus(tr('level.pickDaily', { tier: TIER_LABEL[ui.tier] }));
    }

    function loadDailyPuzzle() {
      if (hasSublevels(ui.tier)) {
        const lock = ui.store.dailyLock(ui.tier, ui.meta.today);
        if (lock) ui.level = lock;
        else { ui.level = null; buildLevels(); showDailyGate(); return; }
      }
      API.daily(ui.tier, null, ui.level).then(({ ok, body }) => {
        if (ui.destroyed) return;
        if (!ok) {
          hideHintBox();
          ui.el.flake.innerHTML = '';
          setStatus(body && body.error ? tr('load.dailyFailReason', { reason: body.error }) : tr('load.dailyFail'), 'se-bad');
          ui.game = null;
          return;
        }
        newPuzzle(body);
      }).catch(() => { if (!ui.destroyed) setStatus(tr('load.netDaily'), 'se-bad'); });
    }

    function loadFreePuzzle() {
      const tier = ui.tier;
      const level = ui.level;
      const key = difficultyOf(tier, level);
      const ensureCount = ui.freeCount[key]
        ? Promise.resolve(ui.freeCount[key])
        : API.freeplay(tier, 0, level).then(({ ok, body }) => {
          if (!ok) throw new Error(body && body.error ? body.error : 'free play unavailable');
          ui.freeCount[key] = body.count;
          return body.count;
        });

      ensureCount.then((count) => {
        if (ui.destroyed) return null;
        const recent = ui.store.recent(key);
        const pick = () => Math.floor(Math.random() * count);
        const attempt = (n) => {
          if (n <= 0) return API.freeplay(tier, pick(), level);
          return API.freeplay(tier, pick(), level).then((res) => (
            res.ok && !recent.includes(res.body.id) ? res : attempt(n - 1)
          ));
        };
        return attempt(12);
      }).then((res) => {
        if (ui.destroyed || !res) return;
        if (!res.ok) { setStatus(res.body && res.body.error ? res.body.error : tr('load.freeFail'), 'se-bad'); return; }
        ui.store.pushRecent(key, res.body.id);
        newPuzzle(res.body);
      }).catch(() => { if (!ui.destroyed) setStatus(tr('load.netFree'), 'se-bad'); });
    }

    /* -------- events -------- */

    // One delegated listener on the flake: cells are repainted on every draw, so a per-cell
    // listener would be lost. The decorative crystals carry no `se-cell` and never reach here.
    const onFlakeClick = (ev) => {
      const cell = ev.target.closest && ev.target.closest('.se-cell');
      if (!cell || !ui.game) return;
      const id = cell.dataset.cell;
      ui.game.select(id);
      if (ui.hint && ui.hint.cell !== id) { ui.hint = null; hideHintBox(); }
      draw();
    };
    ui.el.flake.addEventListener('click', onFlakeClick);

    const onKey = (ev) => {
      if (!ui.game || ui.destroyed) return;
      if (ev.key >= '1' && ev.key <= '6') { ui.game.setValue(Number(ev.key)); ui.hint = null; hideHintBox(); persist(); draw(); ev.preventDefault(); }
      else if (ev.key === 'Backspace' || ev.key === 'Delete') { ui.game.erase(); persist(); draw(); ev.preventDefault(); }
      else if (ev.key === 'n' || ev.key === 'N') { ui.game.toggleNotes(); draw(); }
      else if (ev.key === 'h' || ev.key === 'H') { doHint(); }
      else if (ev.key === 'r' || ev.key === 'R') { restart(); }
      else if ((ev.key === 'z' || ev.key === 'Z') && !ev.metaKey && !ev.ctrlKey) { ui.game.undo(); persist(); draw(); }
    };
    document.addEventListener('keydown', onKey);

    function restart() {
      ui.game.restart();
      ui.celebrated = false;
      ui.el.result.hidden = true;
      hideBanner();
      hideHintBox();
      ui.elapsedMs = 0;
      startClock();
      persist();
      draw();
    }

    ui.el.back.addEventListener('click', () => { if (typeof opts.onBack === 'function') opts.onBack(); else if (typeof opts.onUniverse === 'function') opts.onUniverse(); });
    ui.el.lang.addEventListener('click', () => {
      const i18n = global.ShapeEchoI18n;
      if (!i18n) return;
      const loc = i18n.setLocale(i18n.next());
      if (ui.store) ui.store.putSettings({ lang: loc });
      applyLocale();
      draw();
    });
    ui.el.sound.addEventListener('click', () => {
      ui.muted = !ui.muted;
      Anim.Sound.setMuted(ui.muted);
      ui.store.putSettings({ muted: ui.muted });
      syncButtons();
    });
    ui.el.notes.addEventListener('click', () => { ui.game.toggleNotes(); draw(); });
    ui.el.erase.addEventListener('click', () => { ui.game.erase(); persist(); draw(); });
    ui.el.undo.addEventListener('click', () => { ui.game.undo(); persist(); draw(); });
    ui.el.hint.addEventListener('click', doHint);
    ui.el.restart.addEventListener('click', restart);
    // draw() rewrites the status line, so repaint first and report the check result afterwards —
    // otherwise the correct / wrong verdict would be wiped before the player could read it.
    ui.el.check.addEventListener('click', () => { draw(); checkNow(); });
    ui.el.modes.querySelectorAll('.se-mode').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

    const onHide = () => persist();
    global.addEventListener('pagehide', onHide);

    /* -------- boot -------- */

    // Paint the skeleton in the language the player is most likely to read before the first request
    // lands; the saved choice (below) then wins if it differs.
    if (global.ShapeEchoI18n) {
      global.ShapeEchoI18n.setLocale(global.ShapeEchoI18n.detect());
      applyLocale();
    }

    API.meta().then(({ ok, body }) => {
      if (ui.destroyed) return;
      if (!ok) { setStatus(tr('load.metaFail'), 'se-bad'); return; }
      ui.meta = body;
      ui.store = makeStore(body.ruleVersionRoot || 'v0');
      const settings = ui.store.settings();
      // An explicitly opened tier (the tile the player clicked in the Universe) wins; the saved
      // tier is only the fallback for the standalone page, which opens with no initial tier.
      if (!TIERS.includes(opts.initialTier) && TIERS.includes(settings.tier)) ui.tier = settings.tier;
      if (settings.lang && global.ShapeEchoI18n) {
        global.ShapeEchoI18n.setLocale(global.ShapeEchoI18n.detect(settings.lang));
      }
      ui.muted = Boolean(settings.muted);
      Anim.Sound.setMuted(ui.muted);
      ui.level = defaultLevel(ui.tier);
      buildTabs();
      buildKeypad();
      applyLocale();
      loadCurrent();
    }).catch(() => { if (!ui.destroyed) setStatus(tr('load.netMeta'), 'se-bad'); });

    return {
      destroy() {
        ui.destroyed = true;
        stopClock();
        if (ui.anim) { ui.anim.stop(); ui.anim = null; }
        document.removeEventListener('keydown', onKey);
        global.removeEventListener('pagehide', onHide);
        mountEl.classList.remove('shape-echo-root');
        mountEl.innerHTML = '';
      },
      setTier(t) { requestTier(t); },
    };
  }

  /** The standalone page: mount into the page's own root and offer the same two step-out routes. */
  function boot() {
    const root = document.getElementById('shape-echo-root');
    if (!root) return null;
    return mount(root, {
      onBack: () => { global.location.hash = ''; },
      onUniverse: () => { global.location.href = './index.html'; },
    });
  }

  global.ShapeEchoUI = { mount, boot };
})(typeof window !== 'undefined' ? window : globalThis);
