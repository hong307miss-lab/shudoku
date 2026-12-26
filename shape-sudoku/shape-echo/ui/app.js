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
 *   - the sub-level strip: Medium / Hard / Hell each open into three INDEPENDENT daily challenges
 *     (Level 1 gentlest -> Level 3 the lean base), every rung with its own start, save, clock, best
 *     and "done today" mark — picking one never locks or disables the others;
 *   - the passive relation legend for the board highlight (A / B / C / D colours);
 *   - the 1-6 keypad, Notes, Erase, Undo, the layered Hint, Restart and the sound toggle;
 *   - the interface language (Simplified Chinese / Japanese / English), chosen once for the whole
 *     screen so no label is ever half-translated;
 *   - the save/restore of an unfinished board across a refresh;
 *   - the once-only completion performance (anim.js) and the result card.
 *
 * Rules A, B, C and D are NOT implemented here: game-state.js owns the maths and snowflake.js owns
 * the picture. This file only drives them. The retired Same / Reverse Echo relations are gone —
 * there is no relation list, no direction button and no Echo term anywhere on this screen. The old
 * six-region picker is gone too: the six regions live on as Rule D's maths AND as the purple D-band
 * of the click-to-highlight, never as a standing panel.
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

  /* ------------------------------ cross-site return ------------------------------ *
   * A Sudoku game can be linked from Kali's Playground. When the player arrives that way the top bar
   * offers a "Back to Playground" exit — drawn exactly like Playground's own button — and the two
   * in-site back buttons step aside, so there is exactly one way out. The source travels in the URL
   * (`?from=playground`) and is remembered
   * for THIS TAB in sessionStorage, so a refresh, a tier switch or a Daily / Free Play switch keeps
   * the same way out. An explicit `from` always beats the remembered value, and any other value
   * (e.g. `?from=sudoku`) restores the ordinary navigation, so the Sudoku entrance is never stuck on
   * the Playground exit.
   *
   * Only the standalone page opts in (see `boot`), so the Universe lobby — the Sudoku entrance —
   * keeps its original back / universe callbacks untouched. The map is keyed by game id and the
   * helper takes the id as an argument, so the other Sudoku titles can adopt it unchanged; this
   * round only Shape Echo is wired up. The source never touches the puzzle, the save namespace, the
   * scores, the language, the theme or the progress.
   * ------------------------------------------------------------------------------ */

  // Where each Sudoku game returns to when the player came from Playground. Every entry points at
  // Playground's own games index, so the back button lands the player on the Playground menu rather
  // than on a per-game description page.
  const PLAYGROUND_RETURN = {
    'shape-echo': 'https://play.kalis-sweetsecret.com/games',
  };

  /**
   * The source THIS TAB arrived from, resolved once per load: an explicit `from` in the URL wins,
   * otherwise the value already remembered for the tab. The result is written back (or cleared) so
   * the remembered state always matches the last explicit instruction. Returns '' for the Sudoku
   * entrance.
   */
  function readReturnSource(gameId) {
    const key = `kali:sudoku:from:${gameId}`;
    let param = null;
    try {
      const search = global.location && global.location.search;
      if (typeof search === 'string' && typeof URLSearchParams === 'function') {
        const query = new URLSearchParams(search);
        if (query.has('from')) param = (query.get('from') || '').trim().toLowerCase();
      }
    } catch (err) { param = null; }

    let stored = null;
    try { stored = global.sessionStorage ? global.sessionStorage.getItem(key) : null; } catch (err) { stored = null; }

    const value = param != null ? param : (stored || '');
    try {
      if (global.sessionStorage) {
        if (value) global.sessionStorage.setItem(key, value);
        else global.sessionStorage.removeItem(key);
      }
    } catch (err) { /* private mode / storage disabled: the URL alone still decides */ }
    return value;
  }

  /* ------------------------------ persistence ------------------------------ *
   * Every key carries the rule-version ROOT the server reported, so a change to the rule set moves
   * new records to a fresh namespace and can never reinterpret an old save, best or streak. The root
   * is PER TIER: a tier re-laid under fresh rules (Hell V2) carries its OWN root, so its fresh saves
   * and records can never collide with — or reinterpret — the records the four unchanged tiers (and
   * the old Hell) share under the family root. Daily and Free Play write to different sub-keys, so a
   * Free Play score can never enter a Daily record.
   * Everything a sub-levelled tier records is keyed by the DIFFICULTY id (medium-1 / medium-2 /
   * medium-3), never the bare tier: a rung with a different given count is a different game, so its
   * save, best and "solved today" mark must not mix with another rung's. The three rungs of a tier
   * are FULLY INDEPENDENT daily challenges — solving one never locks or finishes the others.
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
      // Which rungs of a tier were SOLVED today, keyed by the Tokyo day: `{ 'medium-1': true }`.
      // One rung finishing never marks, locks or blocks another; every rung keeps its own clock,
      // save and best, so the eleven daily challenges are eleven independent games.
      dailyDone: (tier, dateKey) => read(`dailydone:${tier}:${dateKey}`, {}),
      markDailyDone: (tier, dateKey, difficultyId) => {
        const done = read(`dailydone:${tier}:${dateKey}`, {});
        done[difficultyId] = true;
        write(`dailydone:${tier}:${dateKey}`, done);
      },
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
      // Which game this mount is, and the cross-site source it arrived from ('' for the Sudoku
      // entrance). Only the standalone page hands a source in; the Universe lobby leaves it ''.
      gameId: typeof opts.gameId === 'string' && opts.gameId ? opts.gameId : 'shape-echo',
      returnSource: typeof opts.returnSource === 'string' ? opts.returnSource : '',
      tier: TIERS.includes(opts.initialTier) ? opts.initialTier : 'beginner',
      level: null,
      mode: 'daily',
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
    // Two in-site exits sit in the top bar — Back to the Shape selection page and Back to the
    // Universe home. They are the game's own navigation and are drawn from one catalogue, so they
    // never go blank. The cross-site "Back to Playground" pill (data-el="back") is a third, separate
    // control: on the Playground source it is the ONLY exit and these two step aside, and on the
    // Sudoku entrance it is the one that hides, so the two are never offered at once.
    app.innerHTML = [
      '<header class="se-topbar">',
      '  <div class="se-brand"><span class="se-dot"></span>Shape&nbsp;Echo<small data-el="brandSub"></small></div>',
      '  <nav class="se-nav" data-el="nav">',
      '    <button type="button" class="se-navbtn" data-el="navShape">Shape</button>',
      '    <button type="button" class="se-navbtn" data-el="navUniverse">Universe</button>',
      '  </nav>',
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
      '    <div class="se-legend" data-el="legend">',
      '      <span class="se-legend-item"><i class="se-chip se-chip-sel"></i><span data-el="legendSel"></span></span>',
      '      <span class="se-legend-item"><i class="se-chip se-chip-a"></i><span data-el="legendA"></span></span>',
      '      <span class="se-legend-item"><i class="se-chip se-chip-d"></i><span data-el="legendD"></span></span>',
      '      <span class="se-legend-item"><i class="se-chip se-chip-weak"></i><span data-el="legendWeak"></span></span>',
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

    // Whether Rule B applies on a tier, straight from the served geometry. The 7-cell Hard shape has
    // no Rule B (a petal cannot hold 1..6 without a repeat), so the rules panel, the status line and
    // the highlight legend must not advertise it there. Defaults to true before the meta lands (or
    // for any tier the geometry does not flag), which is the correct answer for every other tier.
    const tierHasRuleB = (tier) => {
      const g = ui.meta && ui.meta.geometry && ui.meta.geometry[tier];
      return g ? g.ruleB !== false : true;
    };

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

    // The two in-site exits live in `syncNavButtons`; this one control is the CROSS-SITE exit. It
    // is the Playground-styled "Back to Playground" pill — carrying the same right-arrow glyph
    // Playground's own buttons use so the two sites match — and it is shown ONLY when the player
    // arrived from Playground. On the Sudoku entrance it is hidden and the two in-site exits above
    // are the whole navigation, so the two never overlap.
    const isFromPlayground = () => ui.returnSource === 'playground';
    function syncBackButton() {
      const fromPlayground = isFromPlayground();
      const label = fromPlayground ? tr('return.playground') : tr('back');
      ui.el.back.hidden = !fromPlayground;
      ui.el.back.classList.toggle('is-playground', fromPlayground);
      ui.el.back.textContent = label;
      ui.el.back.setAttribute('aria-label', label);
      ui.el.back.title = fromPlayground ? label : '';
      if (fromPlayground) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '1.6');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');
        const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        arrow.setAttribute('d', 'M5 12h13M12.5 6l6 6-6 6');
        svg.appendChild(arrow);
        ui.el.back.appendChild(svg);
      }
    }

    /**
     * The two in-site exits, painted from the shared catalogue like every other label. They are the
     * Sudoku entrance's own navigation, so they are shown ONLY when the player did not arrive from
     * Playground: on the Playground source the cross-site pill below is the single exit and these two
     * are hidden, so the player is never handed two competing ways out.
     */
    function syncNavButtons() {
      ui.el.nav.hidden = isFromPlayground();
      ui.el.navShape.textContent = tr('nav.shape');
      ui.el.navShape.title = tr('nav.shape.title');
      ui.el.navShape.setAttribute('aria-label', tr('nav.shape.title'));
      ui.el.navUniverse.textContent = tr('nav.universe');
      ui.el.navUniverse.title = tr('nav.universe.title');
      ui.el.navUniverse.setAttribute('aria-label', tr('nav.universe.title'));
    }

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
      syncBackButton();
      syncNavButtons();
      ui.el.flake.setAttribute('aria-label', tr('flake.aria'));
      ui.el.keypad.setAttribute('aria-label', tr('keypad.aria'));
      ui.el.notes.textContent = tr('tool.notes'); ui.el.notes.title = tr('tool.notes.title');
      ui.el.erase.textContent = tr('tool.erase'); ui.el.erase.title = tr('tool.erase.title');
      ui.el.undo.textContent = tr('tool.undo'); ui.el.undo.title = tr('tool.undo.title');
      ui.el.hint.textContent = tr('tool.hint'); ui.el.hint.title = tr('tool.hint.title');
      ui.el.restart.textContent = tr('tool.restart'); ui.el.restart.title = tr('tool.restart.title');
      ui.el.check.textContent = tr('tool.check');
      ui.el.legend.title = tr('legend.title');
      ui.el.legendSel.textContent = tr('legend.sel');
      ui.el.legendA.textContent = tr('legend.a');
      ui.el.legendD.textContent = tr('legend.d');
      ui.el.legendWeak.textContent = tr('legend.weak');
      ui.el.rulesSummary.textContent = tr('rules.summary');
      ui.el.ruleA.innerHTML = tr('rules.a');
      ui.el.ruleB.innerHTML = tr('rules.b');
      ui.el.ruleC.innerHTML = tr('rules.c');
      ui.el.ruleD.innerHTML = tr('rules.d');
      ui.el.rulesNote.textContent = tr('rules.note');
      ui.el.modeLabel.textContent = ui.mode === 'daily' ? tr('mode.daily') : tr('mode.free');
      applyRules();
      buildLevels();
    }

    /**
     * The tier-dependent rule chrome: Rule B is HIDDEN and the legend's petal wording dropped on a
     * tier that has no Rule B (the 7-cell Hard shape), so the panel, the legend and the status line
     * always describe exactly the rules the current board plays.
     */
    function applyRules() {
      const withB = tierHasRuleB(ui.tier);
      if (ui.el.ruleB) ui.el.ruleB.hidden = !withB;
      if (ui.el.legendWeak) ui.el.legendWeak.textContent = tr(withB ? 'legend.weak' : 'legend.weak.nob');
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

    // The store ROOT a tier's records live under, straight from the server metadata: a tier the
    // server reports its OWN root for (Hell V2) gets a fresh namespace; every other tier falls back
    // to the family root. `settings` always use the family root (they are screen-wide, not per-tier).
    const rootOf = (tier) => (ui.meta && ui.meta.tierRuleVersionRoot && ui.meta.tierRuleVersionRoot[tier])
      || (ui.meta && ui.meta.ruleVersionRoot) || 'v0';
    const stores = new Map();
    const storeFor = (tier) => {
      const root = rootOf(tier);
      if (!stores.has(root)) stores.set(root, makeStore(root));
      return stores.get(root);
    };

    function persist() {
      if (!ui.meta || !ui.game || !ui.puzzle) return;
      const store = storeFor(ui.tier);
      const id = ui.puzzle.id;
      const key = puzzleKey();
      const payload = { ...ui.game.serialize(), elapsed: currentElapsed() };
      const empties = Object.keys(payload.values).length === 0 && Object.keys(payload.notes).length === 0;
      if (empties && payload.elapsed === 0) store.clearSave(ui.mode, key, id);
      else store.putSave(ui.mode, key, id, payload);
    }

    /* -------- rendering -------- */

    /**
     * Whether a digit is barred RIGHT NOW. A digit is "full" once the board already holds as many
     * copies of it as there are Rule-A layers (Beginner 2 … Hell 6) — every layer may hold it once, so
     * that is the hard ceiling. Three things the ceiling must never do:
     *   - in Notes mode the digit is only a candidate, not a placed copy, so the ceiling never applies;
     *   - a cell that ALREADY carries the digit may always take it again (the tap toggles it off), so
     *     the ceiling can never block CORRECTING an existing entry — only adding a fresh copy;
     *   - it is a COUNT, never a verdict: it says nothing about whether the placed copies are right.
     */
    function numberBlocked(n) {
      if (!ui.game || ui.celebrated) return true;
      if (ui.game.state.notesMode) return false;
      const id = ui.game.state.selection;
      const cur = id ? ui.game.state.values[id] : null;
      if (cur === n) return false;
      return ui.game.valueCount(n) >= ui.game.valueLimit();
    }

    /**
     * Enter a digit into the selected cell, then play the tiny crystal glint and its cue. The glint
     * and the cue are NEUTRAL ice feedback — they never say whether the digit is right — so they can
     * never leak the answer; they only confirm "something landed here" and whether it fits the rules.
     * A candidate (Notes mode) gets the lightest tick and no glint: it is a pencil mark, not a digit.
     */
    function place(n) {
      if (!ui.game) return;
      if (numberBlocked(n)) { if (!ui.celebrated) Anim.Sound.deny(); return; }
      const id = ui.game.state.selection;
      const notes = ui.game.state.notesMode;
      ui.game.setValue(n);
      ui.hint = null;
      hideHintBox();
      persist();
      draw();
      // A candidate is a pencil mark, not a digit: confirm it with the lightest tick and no glint.
      if (notes) { Anim.Sound.tick(); return; }
      if (!id) return;
      // Tapping the digit the cell already holds removes it — that reads as an erase, not a landing.
      if (ui.game.state.values[id] == null) { Anim.Sound.erase(); return; }
      // A landing that clashes gets the muted "not quite" and a gentle rim pulse; a clean one, the
      // crisp two-note crystal. Neither ever says whether the digit is RIGHT — only whether it fits.
      const clash = ui.game.conflicts().has(id);
      if (clash) { Anim.Sound.deny(); flash(id, 'is-clash'); } else { Anim.Sound.place(); flash(id, 'is-flash'); }
    }

    /** A short, neutral crystal cue on one cell — restarted cleanly on a rapid second entry. */
    function flash(id, cls = 'is-flash') {
      const ped = ui.el.flake.querySelector(`.se-cell[data-cell="${id}"] .se-pedestal`);
      if (!ped) return;
      ped.classList.remove('is-flash', 'is-erase', 'is-clash');
      void ped.getBoundingClientRect();
      ped.classList.add(cls);
      global.setTimeout(() => ped.classList.remove(cls), 460);
    }

    /** Wipe the selected cell and mark the loss with the low erase breath — the mirror of place(). */
    function eraseSelected() {
      if (!ui.game) return;
      const id = ui.game.state.selection;
      if (!id || ui.game.isGiven(id)) return;
      const had = ui.game.state.values[id] != null || (ui.game.state.notes[id] && ui.game.state.notes[id].size > 0);
      ui.game.erase();
      persist();
      draw();
      if (had) { Anim.Sound.erase(); flash(id, 'is-erase'); }
    }

    function markWrong() {
      if (ui.wrong.size === 0) return;
      for (const id of ui.wrong) {
        const ped = ui.el.flake.querySelector(`.se-cell[data-cell="${id}"] .se-pedestal`);
        if (ped) ped.classList.add('is-wrong');
      }
    }

    function syncButtons() {
      const notesOn = Boolean(ui.game && ui.game.state.notesMode);
      ui.el.notes.classList.toggle('is-on', notesOn);
      ui.el.notes.setAttribute('aria-pressed', String(notesOn));
      // The whole keypad switches to a pencil look in Notes mode, so a tap recording a candidate can
      // never be mistaken for a placed digit.
      ui.el.keypad.classList.toggle('is-notes', notesOn);
      ui.el.sound.classList.toggle('is-off', ui.muted);
      ui.el.sound.setAttribute('aria-pressed', String(ui.muted));
      if (!ui.game) return;
      // Each key reflects its OWN count against the layer ceiling: `is-full` is the spent-copies fact,
      // and `disabled` is the hard block — which only bites in the formal fill mode, and never on a
      // cell that already carries the digit (so correcting an entry is always allowed).
      const limit = ui.game.valueLimit();
      ui.el.keypad.querySelectorAll('.se-key').forEach((b) => {
        const n = Number(b.dataset.val);
        const full = ui.game.valueCount(n) >= limit;
        b.classList.toggle('is-full', full);
        b.disabled = numberBlocked(n);
        b.setAttribute('aria-disabled', String(b.disabled));
        b.title = full ? tr('key.full', { n, max: limit }) : '';
      });
    }

    function updateStatus() {
      const filled = ui.game.filledCount();
      const total = ui.game.model.cells.length;
      const parts = [tr('status.filled', { filled, total })];
      parts.push(tr(tierHasRuleB(ui.tier) ? 'status.rules' : 'status.rules.nob'));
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
     * entirely. The three rungs are INDEPENDENT daily challenges: picking one never disables another,
     * and each shows its own "solved today" mark once that rung is finished. On Free Play the strip
     * simply switches between the three pools, each with its own progress.
     */
    function buildLevels() {
      if (!ui.meta) return;
      const show = hasSublevels(ui.tier);
      ui.el.levelbar.hidden = !show;
      ui.el.levels.innerHTML = '';
      if (!show) return;

      const done = ui.mode === 'daily' ? storeFor(ui.tier).dailyDone(ui.tier, ui.meta.today) : null;
      for (let lv = 1; lv <= sublevelsOf(ui.tier); lv += 1) {
        const b = document.createElement('button');
        b.type = 'button';
        const finished = Boolean(done && done[difficultyOf(ui.tier, lv)]);
        b.className = `se-level${ui.level === lv ? ' is-active' : ''}${finished ? ' is-done' : ''}`;
        b.dataset.level = String(lv);
        b.textContent = tr('level.n', { n: lv });
        b.title = finished ? `${tr(`level.${lv}.desc`)} · ${tr('level.done')}` : tr(`level.${lv}.desc`);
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
        b.dataset.val = String(n);
        b.textContent = String(n);
        b.addEventListener('click', () => place(n));
        ui.el.keypad.appendChild(b);
      }
    }

    function setMode(mode) {
      if (ui.mode === mode) return;
      if (isProgressed() && !global.confirm(tr('confirm.mode'))) return;
      ui.mode = mode;
      ui.el.modes.querySelectorAll('.se-mode').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === mode));
      ui.el.modeLabel.textContent = mode === 'daily' ? tr('mode.daily') : tr('mode.free');
      // Either mode needs a rung to open on; the rung carries over, and each rung keeps its own game.
      if (ui.level == null) ui.level = defaultLevel(ui.tier);
      loadCurrent();
    }

    function requestTier(t) {
      if (t === ui.tier) return;
      if (isProgressed() && !global.confirm(tr('confirm.tier', { tier: TIER_LABEL[t] }))) return;
      ui.tier = t;
      // Open on the last rung the player used (or the lean base); every rung keeps its own game.
      ui.level = defaultLevel(t);
      ui.el.tabs.querySelectorAll('.se-tab').forEach((b) => b.classList.toggle('is-active', b.dataset.tier === t));
      ui.store.putSettings({ tier: t });
      applyRules();
      loadCurrent();
    }

    /**
     * Pick a sub-level. Every rung of a tier — Daily or Free Play — is its own game with its own
     * save, clock and best, so switching simply opens that rung; the others stay exactly as they
     * were. Nothing is ever locked: solving Medium 1 never blocks Medium 2 or 3, and an unfinished
     * rung is restored untouched when the player comes back to it.
     */
    function requestLevel(lv) {
      if (!hasSublevels(ui.tier) || lv === ui.level) return;
      ui.level = lv;
      ui.store.putSettings({ level: lv });
      buildLevels();
      if (ui.mode === 'daily') loadDailyPuzzle(); else loadFreePuzzle();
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
      const store = storeFor(ui.tier);
      const stats = store.stats(ui.mode, key);
      const next = { solved: stats.solved + 1, best: stats.best == null ? seconds : Math.min(stats.best, seconds), bestMoves: stats.bestMoves == null ? moves : Math.min(stats.bestMoves, moves) };
      store.putStats(ui.mode, key, next);
      // Mark just THIS rung solved today (keyed by its difficulty id), then repaint the strip so its
      // own button shows the "solved today" tick — the other rungs are untouched.
      if (ui.mode === 'daily') { store.markDailyDone(ui.tier, ui.meta.today, key); buildLevels(); }
      if (ui.puzzle) store.clearSave(ui.mode, key, ui.puzzle.id);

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
      hideHintBox();
      hideBanner();
      ui.el.result.hidden = true;

      ui.model = State.createModel(ui.tier, ui.meta.geometry[ui.tier]);
      ui.layout = R.buildLayout(ui.meta, ui.tier);
      R.buildStatic(ui.el.flake, ui.meta, ui.layout);
      ui.game = State.createGame(ui.model, puzzle);

      const save = storeFor(ui.tier).loadSave(ui.mode, puzzleKey(), puzzle.id);
      ui.elapsedMs = 0;
      if (save) { ui.game.hydrate(save); ui.elapsedMs = Math.max(0, save.elapsed || 0); }
      startClock();

      refreshBest();
      draw();
    }

    function refreshBest() {
      const stats = storeFor(ui.tier).stats(ui.mode, puzzleKey());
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

    /**
     * Open today's Daily for the current rung. Every rung is its own challenge with its own board,
     * save and "solved today" mark, so nothing is gated: the lean base (Level 3) is what a bare tier
     * used to be, and Levels 1 and 2 are independent puzzles that simply open when picked.
     */
    function loadDailyPuzzle() {
      if (hasSublevels(ui.tier) && ui.level == null) { ui.level = defaultLevel(ui.tier); buildLevels(); }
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
        const recent = storeFor(tier).recent(key);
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
        storeFor(tier).pushRecent(key, res.body.id);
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
      const changed = ui.game.state.selection !== id;
      ui.game.select(id);
      if (ui.hint && ui.hint.cell !== id) { ui.hint = null; hideHintBox(); }
      draw();
      if (changed) Anim.Sound.tick();
    };
    ui.el.flake.addEventListener('click', onFlakeClick);

    const onKey = (ev) => {
      if (!ui.game || ui.destroyed) return;
      if (ev.key >= '1' && ev.key <= '6') { place(Number(ev.key)); ev.preventDefault(); }
      else if (ev.key === 'Backspace' || ev.key === 'Delete') { eraseSelected(); ev.preventDefault(); }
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

    // Step out to Playground. The live board is saved first — values AND notes — so the round trip
    // back in restores the exact position; the jump is in the same tab, never a new window.
    function leaveToPlayground() {
      persist();
      const target = PLAYGROUND_RETURN[ui.gameId];
      if (target) global.location.href = target;
    }

    // The cross-site pill is only ever the Playground exit; it is hidden on the Sudoku entrance.
    ui.el.back.addEventListener('click', () => {
      if (isFromPlayground()) leaveToPlayground();
    });
    // Stepping into the Sudoku site is the game's OWN navigation, so it also FORGETS any Playground
    // origin remembered for this tab: once the player is inside the Sudoku site the Sudoku entrance
    // must never inherit a Playground source from an earlier visit in the same tab, or the cross-site
    // pill would reappear on a later plain visit. The Playground pill's own exit never does this — it
    // is the one path that keeps the source.
    function forgetReturnSource() {
      try {
        if (global.sessionStorage) global.sessionStorage.removeItem(`kali:sudoku:from:${ui.gameId}`);
      } catch (err) { /* storage disabled: nothing was remembered either */ }
    }
    // The two in-site exits. Each saves the live board — values AND notes — before leaving, so
    // returning to the page and re-entering restores the exact position. A mount that supplies no
    // callback (none does today) leaves the button a harmless no-op rather than a broken link.
    ui.el.navShape.addEventListener('click', () => {
      persist();
      forgetReturnSource();
      if (typeof opts.onBack === 'function') opts.onBack();
    });
    ui.el.navUniverse.addEventListener('click', () => {
      persist();
      forgetReturnSource();
      if (typeof opts.onUniverse === 'function') opts.onUniverse();
    });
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
    ui.el.erase.addEventListener('click', eraseSelected);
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
    const gameId = 'shape-echo';
    // The two in-site exits use the site's REAL routes: the Shape selection page is the Universe's
    // Shape catalogue (`?series=shape`, which opens the lobby one level deeper on the Shape series)
    // and the top level is the Universe home (`/`). Both are resolved relative to this document, so
    // the page works however deep it is mounted.
    const siteRoot = new URL('../../../', global.location.href);
    return mount(root, {
      gameId,
      // Playground links here with `?from=playground`; that source is remembered for the tab so a
      // refresh or a mode switch keeps the way out. A plain visit (the Sudoku entrance) resolves to
      // '' and hides the cross-site pill, leaving the two in-site exits as the navigation.
      returnSource: readReturnSource(gameId),
      onBack: () => { global.location.href = `${siteRoot.href}?series=shape`; },
      onUniverse: () => { global.location.href = siteRoot.href; },
    });
  }

  global.ShapeEchoUI = { mount, boot };
})(typeof window !== 'undefined' ? window : globalThis);
