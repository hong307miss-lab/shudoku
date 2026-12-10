'use strict';

/**
 * Kali's Sudoku - Shape Shift Easy : the playable butterfly view.
 *
 * Thin view layer. Every rule, every puzzle and every state transition comes from
 * `window.ShapeShiftEngine` (the same solver / generator / manifest / game-state modules the node
 * tests use). This file only draws the butterfly and forwards clicks and keys.
 *
 * It is a *mountable module*: `window.ShapeShiftUI.mount(root, options)` builds the whole surface
 * inside the element it is handed and returns a handle that tears it back down. Two callers share
 * that one entry:
 *   - the standalone demo page (`ui/index.html`) mounts it into the whole document;
 *   - the Sudoku Universe lobby mounts it into an overlay pane, so the butterfly is a view of the
 *     one document the Discord Activity already runs in rather than a separate page load.
 *
 * Everything it looks up is scoped to `root`, and every class it toggles lands on `root` rather than
 * `document.body`, so mounting it beside the Classic board can never restyle or re-key Classic.
 *
 * The player-facing UI never shows internal identifiers (series / variant / cell ids / rule jargon)
 * and never reveals the answer. Answer-revealing tooling exists only behind an explicit `debug`
 * option, which the production (Universe) caller never passes - see `ui/index.html` for the one
 * place the test tooling is switched on.
 */

(function () {
  const STEP = 100;
  const PAD = 70;
  const CELL_HALF = 44;      // every digit box is the same 88x88 square
  const HIT_HALF = 50;       // a slightly larger, forgiving click/touch target
  const VALUE_FONT = 46;

  const cx = (col) => PAD + (col - 1) * STEP;
  const cy = (row) => PAD + (row - 1) * STEP;
  const BODY_X = cx(5);
  const svgNS = 'http://www.w3.org/2000/svg';

  // The four levels Shape Shift offers. Easy and Medium are generated, verified and wired to play;
  // the two above them are named so the level bar reads as the product's roadmap, and each is
  // *disabled* rather than hidden, so a player sees what is coming without being able to start a
  // board that does not exist. `playable` is the single source of that truth: no click path may
  // enter a level it does not mark playable, and the UI never dresses one level's board as another.
  const DIFFICULTIES = [
    { id: 'easy', label: 'Easy', playable: true },
    { id: 'medium', label: 'Medium', playable: true },
    { id: 'hard', label: 'Hard', playable: false },
    { id: 'hell', label: 'Hell', playable: false },
  ];
  const DIFFICULTY_BY_ID = Object.fromEntries(DIFFICULTIES.map((d) => [d.id, d]));
  const DEFAULT_DIFFICULTY = DIFFICULTIES[0].id;

  // One storage namespace per level. Easy keeps the exact `shapeshift-easy:*` keys it shipped with,
  // so a save written before this round is read unchanged; every other level gets its own keys, so
  // switching a level can never read, overwrite or clear another level's board, timer or results.
  const saveKeyFor = (difficulty) => `shapeshift-${difficulty}:save`;
  const historyKeyFor = (difficulty) => `shapeshift-${difficulty}:history`;
  // Remembers, per level, that the one-off FOLD explanation has been read.
  const foldGuideKeyFor = (difficulty) => `shapeshift-${difficulty}:fold-guide`;
  // Remembers, per level, that the one-off two-view introduction has been read.
  const viewsGuideKeyFor = (difficulty) => `shapeshift-${difficulty}:views-guide`;

  /* ------------------------------ markup ------------------------------ */

  // The whole surface, built inside `root`. Kept as one string so a mount is a single DOM write and
  // every id below is local to the mount's own subtree.
  const TEMPLATE = `
    <header class="topbar">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <path d="M12 5.4v13.2" stroke="#08101f" stroke-width="1.8" stroke-linecap="round" />
            <path d="M11.2 11c-1-3.9-3.4-6.4-5.9-6.4C2.3 4.6 2.2 9.2 5.1 11.3c-2 1-2.2 3.9.4 4.5 2.3.6 4.5-1.1 5.7-2.7Z" fill="#08101f" opacity=".88" />
            <path d="M12.8 11c1-3.9 3.4-6.4 5.9-6.4 3 .0 3.1 4.6.2 6.7 2 1 2.2 3.9-.4 4.5-2.3.6-4.5-1.1-5.7-2.7Z" fill="#08101f" opacity=".88" />
            <path d="M11.4 4.4 9 2.1m3.6 2.3L15 2.1" stroke="#08101f" stroke-width="1.4" stroke-linecap="round" />
          </svg>
        </span>
        <span class="brand-text">
          <span class="brand-title">Shape Shift</span>
          <span class="brand-sub">Butterfly <span class="dot">&middot;</span> <span class="shift-difficulty-label" id="difficultyLabel"></span></span>
        </span>
      </div>

      <div class="topbar-right">
        <span class="chip date"><span class="k">Today</span><span class="v" data-role="date-label" id="dateLabel">&mdash;</span></span>
        <span class="chip timer"><span class="k">Time</span><span class="v" data-role="timer-label" id="timerLabel">00:00</span></span>
        <span class="chip test shift-test-badge" id="testBadge" hidden><span class="k">Test date</span></span>
        <button class="btn shift-rules-button" id="rulesBtn" type="button">Rules</button>
      </div>
    </header>

    <div class="difficulty-bar shift-difficulty-bar">
      <span class="difficulty-bar-label" id="difficultyBarLabel">Difficulty</span>
      <div class="difficulty-switch shift-difficulty-switch" id="difficultySwitch" role="group" aria-labelledby="difficultyBarLabel"></div>
    </div>

    <div class="debug-bar shift-debug-bar" id="debugBar" hidden>
      <span class="debug-tag">DEBUG</span>
      <span class="debug-info shift-debug-info" id="debugInfo"></span>
      <button class="btn shift-debug-reveal" id="debugReveal" type="button">Reveal solution</button>
    </div>

    <div class="layout">
      <section class="panel board-panel" aria-label="Butterfly board">
        <div class="board-toolbar">
          <div class="seg shift-view-switch" role="group" aria-label="Board view">
            <button type="button" class="shift-open-button" id="openBtn" aria-pressed="true">
              <span class="seg-title">OPEN</span>
              <span class="seg-sub" data-role="open-sub">Wing rule: each wing uses 1&ndash;6 once.</span>
            </button>
            <button type="button" class="shift-fold-button" id="foldBtn" aria-pressed="false">
              <span class="seg-title">FOLD</span>
              <span class="seg-sub" data-role="fold-sub">Mirror rule: each left/right pair sums to 7.</span>
            </button>
          </div>
          <div class="board-hintline shift-fold-hint" id="foldHint">Solve each wing on its own. A three-cell stroke must keep rising or falling.</div>
        </div>

        <div class="views-guide shift-views-guide" id="viewsGuide" hidden>
          <p class="views-guide-title" data-role="views-title">Same 12 cells, two views</p>
          <ul class="views-guide-list">
            <li><b>OPEN</b> &mdash; solve each wing.</li>
            <li><b>FOLD</b> &mdash; check the mirrored pairs.</li>
          </ul>
          <p class="views-guide-note">Your entries do not change; only the visible rule focus changes.</p>
          <button class="btn shift-views-guide-close" id="viewsGuideClose" type="button">Got it</button>
        </div>

        <div class="board-wrap">
          <svg class="board shift-board" id="board" viewBox="-100 -120 1140 648" role="group" aria-label="Shape Shift butterfly board" preserveAspectRatio="xMidYMid meet"></svg>
        </div>

        <div class="fold-strip shift-fold-strip" id="foldStrip" hidden>
          <div class="fold-strip-head">
            <div class="fold-strip-heading">
              <div class="fold-strip-title">Mirror pairs</div>
              <p class="fold-strip-note" id="foldStripNote">Folded, the board reads as six pairs: left and right at the same spot, each pair adding up to 7. Pick either cell of a pair and enter its digit.</p>
            </div>
            <button class="btn shift-fold-guide-show" id="foldGuideBtn" type="button">How FOLD works</button>
          </div>

          <div class="fold-guide shift-fold-guide" id="foldGuide" hidden>
            <p class="fold-guide-text" data-role="fold-guide-text">
              The butterfly folds along its body, so the two wings meet: left and right at the same
              spot become a <em>pair</em>, and every pair adds up to <strong>7</strong>. For example,
              a left cell showing <strong>3</strong> is paired with a right cell showing <strong>4</strong>
              &mdash; 3 + 4 = 7. It is the same board and the same entries as OPEN; folding only
              changes which rule the view is showing you.
            </p>
            <button class="btn shift-fold-guide-close" id="foldGuideClose" type="button">Got it</button>
          </div>

          <div class="fold-pairs shift-fold-pairs" id="foldPairs"></div>
        </div>
      </section>

      <aside class="side">
        <div class="panel card">
          <h2 class="card-title">Progress</h2>
          <div class="progress-bar"><div class="progress-fill shift-progress-fill" id="progressFill"></div></div>
          <div class="progress-meta">
            <span>Filled <b class="shift-filled-label" id="filledLabel">0/12</b></span>
            <span>Conflicts <b class="shift-conflict-label" id="conflictLabel">0</b></span>
          </div>
          <div class="banner shift-done-banner" id="doneBanner" role="status" aria-live="polite">
            <span aria-hidden="true">&#129419;</span>
            <span>
              <span class="big">Puzzle complete</span><br />
              <span class="sub shift-done-sub" id="doneSub"></span>
            </span>
          </div>
        </div>

        <div class="panel card">
          <h2 class="card-title">Number pad</h2>
          <div class="numpad shift-numpad" id="numpad"></div>
          <div class="pad-actions">
            <button class="btn shift-notes-button" id="notesBtn" type="button" aria-pressed="false">Notes</button>
            <button class="btn shift-erase-button" id="eraseBtn" type="button">Erase</button>
            <button class="btn shift-undo-button" id="undoBtn" type="button">Undo</button>
            <button class="btn shift-hint-button" id="hintBtn" type="button">Hint</button>
            <button class="btn wide shift-restart-button" id="restartBtn" type="button">Restart</button>
          </div>
        </div>
      </aside>
    </div>

    <div class="modal shift-rules-modal" id="rulesModal" role="dialog" aria-modal="true" aria-labelledby="shape-shift-rules-title">
      <div class="modal-card">
        <h2 id="shape-shift-rules-title">How the butterfly works</h2>
        <p class="note" data-role="rules-intro">A butterfly of 12 cells: two wings of six, meeting at a non-numbered body. A clue is already printed; the rest is yours to fill.</p>

        <h3 data-role="rules-wing-h">1 &mdash; Each wing is 1 to 6</h3>
        <p data-role="rules-wing-p">Every wing uses the digits 1&ndash;6 exactly once. A digit already used in a wing cannot appear again in that same wing.</p>

        <h3>2 &mdash; The fold</h3>
        <p data-role="rules-fold-p">Let the two wings fold together: mirrored cells meet and their digits sum to 7. The first cell on the left pairs with the first on the right, and so on.</p>

        <h3>3 &mdash; The veins</h3>
        <p data-role="rules-vein-p">Each wing has two long veins of three cells. Reading along a vein the digits must strictly increase or strictly decrease &mdash; they may not repeat and may not turn back. The direction is not fixed in advance.</p>
        <p class="note" data-role="rules-vein-note">The two short strokes in each wing are decoration only &mdash; they add no rule.</p>

        <h3>OPEN and FOLD</h3>
        <p>These change how you <em>look</em> at the board, never the puzzle. The clues, your entries, the answer and the rules are identical in both views.</p>
        <ul class="rules-view-list">
          <li data-role="rules-open-li"><strong>OPEN</strong> &mdash; wing rule: each wing uses 1&ndash;6 once. Read the left wing and the right wing as two separate sets.</li>
          <li data-role="rules-fold-li"><strong>FOLD</strong> &mdash; mirror rule: each left/right pair sums to 7. Read the board as six pairs instead.</li>
        </ul>
        <p class="note" data-role="rules-tail-note">Both views show the same twelve cells; only the rule the board is showing you changes.</p>

        <div class="modal-close">
          <button class="btn shift-rules-intro-button" id="rulesShowIntro" type="button">Show the two-view intro</button>
          <button class="btn shift-rules-close-button" id="rulesClose" type="button">Close</button>
        </div>
      </div>
    </div>

    <div class="toast shift-toast" id="toast" role="status" aria-live="polite"></div>
  `;

  /* ------------------------------ svg helpers ------------------------------ */

  function el(name, attrs, children) {
    const node = document.createElementNS(svgNS, name);
    if (attrs) for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (children) for (const child of children) node.appendChild(child);
    return node;
  }

  /** Smooth closed Catmull-Rom outline through `points`, so the wings are curves, not blobs. */
  function smoothClosedPath(points) {
    const n = points.length;
    const at = (i) => points[((i % n) + n) % n];
    let d = `M ${at(0)[0].toFixed(1)} ${at(0)[1].toFixed(1)}`;
    for (let i = 0; i < n; i += 1) {
      const p0 = at(i - 1);
      const p1 = at(i);
      const p2 = at(i + 1);
      const p3 = at(i + 2);
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += ` C ${c1[0].toFixed(1)} ${c1[1].toFixed(1)}, ${c2[0].toFixed(1)} ${c2[1].toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    }
    return d + ' Z';
  }

  // Two lobes per wing. The forewing sweeps up and outward; the hindwing is smaller and tucks
  // downward. Every cell of the left wing (L1..L6) sits inside one of the two lobes; the right
  // wing is the same geometry mirrored about the body, so the silhouette is symmetric by design.
  const LEFT_FOREWING = [
    [400, 96], [318, -44], [128, -104], [-44, -18], [-70, 150], [48, 266], [236, 252], [372, 196],
  ];
  const LEFT_HINDWING = [
    [304, 252], [150, 244], [-46, 270], [-70, 372], [40, 480], [196, 456], [268, 372], [304, 320],
  ];
  // Medium's wing carries two cells more than Easy's, reaching one row further down (L7, L8). The
  // forewing is unchanged, so the upper wing - and the whole upper silhouette - is identical; only
  // the hindwing lobe is drawn longer and deeper so the two new cells are still *inside* the wing
  // they belong to. Without this the extra cells would sit on empty background and the butterfly
  // would stop holding its own board.
  const MEDIUM_HINDWING = [
    [318, 250], [150, 242], [-48, 272], [-74, 376], [40, 494], [200, 500], [304, 486], [326, 330],
  ];
  const LEFT_PATH_FORE = smoothClosedPath(LEFT_FOREWING);
  const LEFT_PATH_HIND = smoothClosedPath(LEFT_HINDWING);
  const MEDIUM_PATH_HIND = smoothClosedPath(MEDIUM_HINDWING);

  /* ------------------------------ storage ------------------------------ */

  function makeStore() {
    const memory = {};
    return {
      write(key, value) {
        try { window.localStorage.setItem(key, value); } catch (err) { memory[key] = value; }
      },
      read(key) {
        try {
          const v = window.localStorage.getItem(key);
          if (v != null) return v;
        } catch (err) { /* fall through to memory */ }
        return Object.prototype.hasOwnProperty.call(memory, key) ? memory[key] : null;
      },
    };
  }

  /* ------------------------------ mount ------------------------------ */

  /**
   * Build the butterfly inside `root` and start playing.
   *
   * `options`:
   *   - `date`      explicit test date (YYYY-MM-DD) that also flags itself as a test date. Only the
   *                 standalone demo shell passes it; the Universe never does.
   *   - `dailyDate` authoritative date confirmed elsewhere (e.g. the server). Pins the day without
   *                 flagging a test.
   *   - `debug`     switch on the answer-revealing tooling. Production never passes it.
   *   - `fold`      open the board folded (presentation only).
   *   - `onBack`    when given, adds a "Back to Shape" control that calls this — the Shape catalogue
   *                 one level up.
   *   - `onUniverse` when given, adds a "Back to Universe" control that calls this — the three-series
   *                 home, for a player who wants the top level directly instead of stepping up.
   *                 The standalone demo passes neither, so it keeps exactly the markup it was
   *                 verified with.
   */
  function mount(root, options) {
    if (!root) throw new Error('Shape Shift: mount() needs a root element');
    const opts = options || {};
    const E = window.ShapeShiftEngine;
    if (!E) throw new Error('Shape Shift: the engine is not loaded');
    // The level's rule model is picked per level, never hard-coded: Easy keeps the 12-cell butterfly
    // (wing 1..6, fold 7) and Medium is the 16-cell butterfly (wing 1..8, fold 9). `S` below is the
    // live model of the active level and is rebound whenever the level changes.
    const MODEL = E.Model;
    const GS = E.GameState;
    const M = E.Manifest;

    const store = makeStore();
    const DEBUG = opts.debug === true;
    const TEST_DATE = typeof opts.date === 'string' && opts.date ? opts.date : null;
    const DAILY_DATE = typeof opts.dailyDate === 'string' && opts.dailyDate ? opts.dailyDate : null;

    root.classList.add('shiftshift-app');
    root.innerHTML = TEMPLATE;
    root.classList.toggle('debug', DEBUG);

    const pick = (selector) => root.querySelector(selector);

    // The Universe mounts the butterfly into a layer of a document that also holds the Classic
    // board, so it needs a way out that is always on screen. It is built here rather than baked into
    // TEMPLATE so the standalone demo — the surface the prototype tests were written against —
    // keeps the exact markup it was verified with. Both controls step straight out: one level up to
    // the Shape series, or all the way up to the Universe home, so adding levels never forces the
    // player through extra directories.
    let backButton = null;
    let universeButton = null;

    if (typeof opts.onBack === 'function' || typeof opts.onUniverse === 'function') {
      const nav = document.createElement('div');
      nav.className = 'shift-nav';

      if (typeof opts.onBack === 'function') {
        backButton = document.createElement('button');
        backButton.type = 'button';
        backButton.className = 'btn shift-back-button';
        backButton.textContent = 'Back to Shape';
        backButton.setAttribute('aria-label', 'Back to Shape Sudoku');
        nav.appendChild(backButton);
      }

      if (typeof opts.onUniverse === 'function') {
        universeButton = document.createElement('button');
        universeButton.type = 'button';
        universeButton.className = 'btn shift-universe-button';
        universeButton.textContent = 'Back to Universe';
        universeButton.setAttribute('aria-label', 'Back to the Universe home');
        nav.appendChild(universeButton);
      }

      root.insertBefore(nav, root.firstChild);
    }

    const nodes = {
      board: pick('.shift-board'),
      dateLabel: pick('[data-role="date-label"]'),
      timerLabel: pick('[data-role="timer-label"]'),
      testBadge: pick('.shift-test-badge'),
      difficultyLabel: pick('.shift-difficulty-label'),
      difficultySwitch: pick('.shift-difficulty-switch'),
      debugBar: pick('.shift-debug-bar'),
      debugInfo: pick('.shift-debug-info'),
      debugReveal: pick('.shift-debug-reveal'),
      rulesBtn: pick('.shift-rules-button'),
      rulesModal: pick('.shift-rules-modal'),
      rulesClose: pick('.shift-rules-close-button'),
      rulesShowIntro: pick('.shift-rules-intro-button'),
      openBtn: pick('.shift-open-button'),
      foldBtn: pick('.shift-fold-button'),
      foldHint: pick('.shift-fold-hint'),
      viewsGuide: pick('.shift-views-guide'),
      viewsGuideClose: pick('.shift-views-guide-close'),
      foldStrip: pick('.shift-fold-strip'),
      foldStripNote: pick('#foldStripNote'),
      foldPairs: pick('.shift-fold-pairs'),
      foldGuide: pick('.shift-fold-guide'),
      foldGuideBtn: pick('.shift-fold-guide-show'),
      foldGuideClose: pick('.shift-fold-guide-close'),
      progressFill: pick('.shift-progress-fill'),
      filledLabel: pick('.shift-filled-label'),
      conflictLabel: pick('.shift-conflict-label'),
      doneBanner: pick('.shift-done-banner'),
      doneSub: pick('.shift-done-sub'),
      numpad: pick('.shift-numpad'),
      notesBtn: pick('.shift-notes-button'),
      eraseBtn: pick('.shift-erase-button'),
      undoBtn: pick('.shift-undo-button'),
      hintBtn: pick('.shift-hint-button'),
      restartBtn: pick('.shift-restart-button'),
      toast: pick('.shift-toast'),
      // Copy nodes: every sentence that names a wing size, fold constant, pair count or cell count.
      openSub: pick('[data-role="open-sub"]'),
      foldSub: pick('[data-role="fold-sub"]'),
      viewsTitle: pick('[data-role="views-title"]'),
      foldGuideText: pick('[data-role="fold-guide-text"]'),
      rulesIntro: pick('[data-role="rules-intro"]'),
      rulesWingH: pick('[data-role="rules-wing-h"]'),
      rulesWingP: pick('[data-role="rules-wing-p"]'),
      rulesFoldP: pick('[data-role="rules-fold-p"]'),
      rulesVeinP: pick('[data-role="rules-vein-p"]'),
      rulesVeinNote: pick('[data-role="rules-vein-note"]'),
      rulesOpenLi: pick('[data-role="rules-open-li"]'),
      rulesFoldLi: pick('[data-role="rules-fold-li"]'),
      rulesTailNote: pick('[data-role="rules-tail-note"]'),
    };

    /* ------------------------------ puzzle ------------------------------ */

    // Normal play always uses today's Asia/Tokyo challenge day; `dailyDate` is a date confirmed
    // elsewhere, `date` is an explicit test override. Both pin the day; only `date` flags a test.
    const dateKey = TEST_DATE || DAILY_DATE || GS.todayKey('Asia/Tokyo');

    /** Snapshot first (the immutable daily list), engine as the fallback for dates outside it. */
    function puzzleFor(dayKey, difficulty) {
      // Each level ships its OWN frozen daily list, so a Medium day is drawn from the Medium
      // snapshot on the Medium rule version and an Easy day from the Easy snapshot on the Easy rule
      // version. A snapshot is only trusted when its rule version matches the level's, so bumping
      // the rules cannot silently serve a stale calendar. Anything outside the window (or a level
      // with no snapshot) resolves live through the engine, the one authority on which levels exist.
      const snap = difficulty === 'medium'
        ? window.ShapeShiftDailyManifestMedium
        : window.ShapeShiftDailyManifest;
      if (snap && snap.ruleVersion === M.ruleVersionFor(difficulty)) {
        const hit = snap.entries.find((e) => e.dateKey === dayKey);
        if (hit) return { ...hit, difficulty, source: 'snapshot' };
      }
      const entry = M.resolveEntry(dayKey, difficulty, new Set());
      if (!entry) return null;
      return { id: entry.id, dateKey: entry.dateKey, difficulty: entry.difficulty, ruleVersion: entry.ruleVersion, givens: entry.givens, source: 'engine' };
    }

    /**
     * Everything that belongs to one level: its own daily board, its own completion history and its
     * own once-only FOLD note. Keeping them together is what lets a switch save the level being left
     * and restore the level being entered without ever re-mounting the module or re-registering an
     * event handler. The board, the number pad and every listener are shared; only the state moves.
     */
    function buildSession(difficulty) {
      const puzzle = puzzleFor(dateKey, difficulty);
      const sessionGame = puzzle ? GS.createGame(puzzle) : null;
      let sessionHistory = {};
      try { sessionHistory = JSON.parse(store.read(historyKeyFor(difficulty)) || '{}') || {}; } catch (err) { sessionHistory = {}; }

      if (sessionGame) {
        // Resume this level's own saved board. `applySave` itself refuses a save from another day's
        // puzzle or another rule version, so a level can only ever pick up its own position.
        let saved = null;
        try { saved = JSON.parse(store.read(saveKeyFor(difficulty)) || 'null'); } catch (err) { saved = null; }
        if (saved) GS.applySave(sessionGame, saved);
        const firstEditable = S.CELL_IDS.find((id) => !GS.isGiven(sessionGame, id)) || S.CELL_IDS[0];
        GS.selectCell(sessionGame, firstEditable);
      }

      return {
        difficulty,
        puzzle,
        game: sessionGame,
        history: sessionHistory,
        foldGuideSeen: store.read(foldGuideKeyFor(difficulty)) === '1',
        viewsGuideSeen: store.read(viewsGuideKeyFor(difficulty)) === '1',
      };
    }

    const sessions = new Map();
    // The entry point may hand the mount a level to open on — the Universe catalogue opens Medium
    // straight from its own tile. Only a playable level is honoured, so a stray id can never boot a
    // board that does not exist; anything else falls back to the default level.
    const requested = DIFFICULTY_BY_ID[opts.initialDifficulty];
    let currentDifficulty = requested && requested.playable ? requested.id : DEFAULT_DIFFICULTY;
    // The live rule model of the active level. Rebound by `activateSession`, so every draw and every
    // render below always reads the geometry and the value domain of the level on screen.
    let S = MODEL.modelFor(currentDifficulty);
    // The live view of the active level. These are the *same* objects the session map holds, so
    // progress is never copied — it is simply the level's own record, shown while it is active.
    let game = null;
    let history = {};
    let foldGuideSeen = false;
    let viewsGuideSeen = false;
    let toastTimer = null;
    let destroyed = false;

    /** Load a level's session (building it on first visit) and make it the live one. */
    function activateSession(difficulty) {
      // Rebind the rule model first: `buildSession` resolves this level's board against it.
      S = MODEL.modelFor(difficulty);
      if (!sessions.has(difficulty)) {
        sessions.set(difficulty, buildSession(difficulty));
      }
      const session = sessions.get(difficulty);
      currentDifficulty = difficulty;
      game = session.game;
      history = session.history;
      foldGuideSeen = session.foldGuideSeen;
      viewsGuideSeen = session.viewsGuideSeen;
      return session;
    }

    /** Flush the live level back into its own record before leaving it, so nothing is lost. */
    function captureSession() {
      const session = sessions.get(currentDifficulty);
      if (!session) return;
      if (game) persist(true);
      session.game = game;
      session.history = history;
      session.foldGuideSeen = foldGuideSeen;
      session.viewsGuideSeen = viewsGuideSeen;
    }

    activateSession(currentDifficulty);

    // Cell geometry is read from the active model every time rather than cached, so a level switch
    // that swaps the board from 12 to 16 cells can never read a stale coordinate.
    const cellCenter = (id) => {
      const cell = S.CELLS.find((c) => c.id === id);
      return [cx(cell.col), cy(cell.row)];
    };

    const refs = { cells: {}, notes: {}, veins: [], wingFaces: [] };

    /* ------------------------------ level copy ------------------------------ */

    /**
     * Everything the surface *says* about board size is derived from the active model, so switching
     * levels can never leave a sentence claiming the wrong wing size, fold constant, pair count or
     * cell count. Easy: wing 1..6, fold 7, 12 cells, six pairs, three-cell veins. Medium: wing 1..8,
     * fold 9, 16 cells, eight pairs, four-cell veins.
     */
    function levelCopy(model = S) {
      const n = model.WING_VALUES.length;
      const foldSum = model.FOLD_SUM;
      const cells = model.CELL_IDS.length;
      const pairs = model.MIRROR_PAIRS.length;
      const veinLen = Math.max(...model.VEINS.map((v) => v.cells.length));
      const half = Math.floor(foldSum / 2);
      return { n, foldSum, cells, pairs, veinLen, half, other: foldSum - half, digits: `1\u2013${n}` };
    }

    /* ------------------------------ build board ------------------------------ */

    function buildDefs() {
      const defs = el('defs');
      const addGradient = (id, stops, x1, y1, x2, y2) => {
        const g = el('linearGradient', { id, x1, y1, x2, y2 });
        for (const [offset, color] of stops) g.appendChild(el('stop', { offset, 'stop-color': color }));
        defs.appendChild(g);
      };
      addGradient('gradWingL', [['0%', 'rgba(56,225,255,0.60)'], ['70%', 'rgba(96,140,255,0.42)'], ['100%', 'rgba(150,110,255,0.30)']], '0%', '0%', '100%', '100%');
      addGradient('gradWingR', [['0%', 'rgba(168,121,255,0.58)'], ['70%', 'rgba(96,160,255,0.42)'], ['100%', 'rgba(56,225,255,0.30)']], '0%', '0%', '100%', '100%');
      addGradient('gradBody', [['0%', 'rgba(206,176,255,0.96)'], ['100%', 'rgba(126,150,255,0.86)']], '0%', '0%', '0%', '100%');
      addGradient('gradThorax', [['0%', 'rgba(224,204,255,0.98)'], ['100%', 'rgba(150,170,255,0.9)']], '0%', '0%', '0%', '100%');
      addGradient('gradGiven', [['0%', 'rgba(74,120,196,0.98)'], ['100%', 'rgba(46,76,142,0.98)']], '0%', '0%', '0%', '100%');
      nodes.board.appendChild(defs);
    }

    function wingFaces(wing) {
      const grad = wing === 'left' ? 'grad-l' : 'grad-r';
      // The hindwing lobe is the one thing that grows with the wing: a 1..8 wing needs the longer
      // lobe to hold L7/L8, a 1..6 wing keeps the silhouette it shipped with.
      const hind = S.WING_VALUES.length > 6 ? MEDIUM_PATH_HIND : LEFT_PATH_HIND;
      return [
        el('path', { class: `wing-face wing-fore ${grad}`, d: LEFT_PATH_FORE }),
        el('path', { class: `wing-face wing-hind ${grad}`, d: hind }),
      ];
    }

    function buildWingFill(wing) {
      const faces = wingFaces(wing);
      refs.wingFaces.push(...faces);
      if (wing === 'left') return el('g', { class: 'wing wing-left' }, faces);
      const mirrored = el('g', { transform: `translate(${2 * BODY_X},0) scale(-1,1)` }, faces);
      return el('g', { class: 'wing wing-right' }, [mirrored]);
    }

    function buildBody() {
      const g = el('g', { id: 'bodyLayer', class: 'deco' });
      const bx = BODY_X;
      // abdomen: one tapered shape, no row lines, so it never reads as four fillable boxes
      g.appendChild(el('path', {
        class: 'body-abdomen',
        d: `M ${bx} 148 C ${bx + 28} 148, ${bx + 32} 198, ${bx + 27} 248 C ${bx + 21} 300, ${bx + 28} 356, ${bx + 20} 406 C ${bx + 14} 444, ${bx + 7} 468, ${bx} 468 C ${bx - 7} 468, ${bx - 14} 444, ${bx - 20} 406 C ${bx - 28} 356, ${bx - 21} 300, ${bx - 27} 248 C ${bx - 32} 198, ${bx - 28} 148, ${bx} 148 Z`,
      }));
      for (const y of [236, 312, 388]) {
        g.appendChild(el('path', { class: 'body-seg', d: `M ${bx - 17} ${y} Q ${bx} ${y + 10} ${bx + 17} ${y}` }));
      }
      // thorax: a rounded shield between the wings
      g.appendChild(el('path', {
        class: 'body-thorax',
        d: `M ${bx} 60 C ${bx + 28} 60, ${bx + 37} 92, ${bx + 35} 124 C ${bx + 33} 150, ${bx + 20} 160, ${bx} 160 C ${bx - 20} 160, ${bx - 33} 150, ${bx - 35} 124 C ${bx - 37} 92, ${bx - 28} 60, ${bx} 60 Z`,
      }));
      g.appendChild(el('circle', { class: 'body-head', cx: bx, cy: 38, r: 15 }));
      g.appendChild(el('path', { class: 'antenna', d: `M ${bx - 8} 28 C ${bx - 38} -6, ${bx - 62} -40, ${bx - 94} -74` }));
      g.appendChild(el('path', { class: 'antenna', d: `M ${bx + 8} 28 C ${bx + 38} -6, ${bx + 62} -40, ${bx + 94} -74` }));
      g.appendChild(el('circle', { class: 'antenna-tip', cx: bx - 94, cy: -74, r: 5 }));
      g.appendChild(el('circle', { class: 'antenna-tip', cx: bx + 94, cy: -74, r: 5 }));
      g.appendChild(el('line', { class: 'fold-seam', x1: bx, y1: -92, x2: bx, y2: 486 }));
      return g;
    }

    function wingVeins(wing) {
      const group = el('g', { class: 'vein-layer deco' });
      for (const vein of S.VEINS.filter((v) => v.wing === wing)) {
        const effective = vein.cells.length >= 3;
        const parts = vein.cells.map((id) => cellCenter(id));
        const d = parts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' ');
        const path = el('path', { class: `vein${effective ? '' : ' decor'}`, d });
        group.appendChild(path);
        refs.veins.push(path);
      }
      return group;
    }

    function buildCell(cell) {
      const x = cx(cell.col);
      const y = cy(cell.row);
      const g = el('g', { class: 'cell', 'data-cell': cell.id, tabindex: '0', role: 'button', 'aria-label': `${cell.id}, empty` });
      g.appendChild(el('rect', { class: 'cell-hit', x: x - HIT_HALF, y: y - HIT_HALF, width: HIT_HALF * 2, height: HIT_HALF * 2, rx: 24 }));
      g.appendChild(el('rect', { class: 'cell-face', x: x - CELL_HALF, y: y - CELL_HALF, width: CELL_HALF * 2, height: CELL_HALF * 2, rx: 18 }));
      g.appendChild(el('text', { class: 'cell-value', x, y, 'data-role': 'value', style: `font-size:${VALUE_FONT}px` }));
      const notes = {};
      // One pencil mark per legal digit of the level: 1..6 on Easy, 1..8 on Medium. Laid out in a
      // three-column grid, so a 1..8 domain simply gains a third row inside the same box.
      for (let d = 1; d <= S.WING_VALUES.length; d += 1) {
        const col = (d - 1) % 3;
        const row = Math.floor((d - 1) / 3);
        const t = el('text', { class: 'note', x: x + (col - 1) * 25, y: y + (row - 1) * 21, 'data-note': d });
        g.appendChild(t);
        notes[d] = t;
      }
      const cid = el('text', { class: 'cell-id', x: x - CELL_HALF + 9, y: y - CELL_HALF + 19, 'data-role': 'cid' });
      cid.textContent = cell.id;
      g.appendChild(cid);
      refs.cells[cell.id] = g;
      refs.notes[cell.id] = notes;
      return g;
    }

    function buildWingLayer(wing) {
      const group = el('g', { class: `wing wing-${wing}` });
      group.appendChild(wingVeins(wing));
      for (const cell of S.CELLS.filter((c) => c.role === 'cell' && c.wing === wing)) group.appendChild(buildCell(cell));
      return group;
    }

    function buildBoard() {
      buildDefs();
      const fills = el('g', { id: 'fillsLayer' });
      fills.appendChild(buildWingFill('left'));
      fills.appendChild(buildWingFill('right'));
      nodes.board.appendChild(fills);
      nodes.board.appendChild(buildBody());
      const cellsLayer = el('g', { id: 'cellsLayer' });
      cellsLayer.appendChild(buildWingLayer('left'));
      cellsLayer.appendChild(buildWingLayer('right'));
      nodes.board.appendChild(cellsLayer);
    }

    /* ------------------------------ render ------------------------------ */

    function fmtTime(ms) {
      const total = Math.max(0, Math.floor(ms / 1000));
      const m = String(Math.floor(total / 60)).padStart(2, '0');
      const s = String(total % 60).padStart(2, '0');
      return `${m}:${s}`;
    }

    function renderHeader() {
      nodes.dateLabel.textContent = game ? game.dateKey : dateKey;
      nodes.timerLabel.textContent = game ? fmtTime(game.elapsedMs) : '00:00';
      // The level is the one the player is on, not a property of the board: it comes from the level
      // bar, so it stays right even at the instant a switch is in flight.
      nodes.difficultyLabel.textContent = (DIFFICULTY_BY_ID[currentDifficulty] || {}).label || currentDifficulty;
      if (nodes.testBadge) nodes.testBadge.hidden = !TEST_DATE;
      if (DEBUG && game) {
        nodes.debugBar.hidden = false;
        nodes.debugInfo.textContent = `${game.id} \u00b7 rule ${game.ruleVersion || 'v0'} \u00b7 ${Object.keys(game.givens).length} clues`;
      }
    }

    function renderCells() {
      const bad = GS.conflicts(game);
      // Each view marks the one relation it is about. OPEN marks the rest of the selected cell's
      // wing, because that wing is one 1–6 set; FOLD marks the mirror partner, because that is the
      // pair. Showing both at once is what made the two rules blur into one.
      const folded = game.foldView === 'fold';
      const wing = !folded && game.selected ? S.wingOf(game.selected) : null;
      const partner = folded ? GS.partnerOf(game) : null;
      for (const id of S.CELL_IDS) {
        const g = refs.cells[id];
        const value = game.values[id];
        const given = GS.isGiven(game, id);
        g.classList.toggle('given', given);
        g.classList.toggle('selected', game.selected === id);
        g.classList.toggle('wing-mate', Boolean(wing) && game.selected !== id && S.wingOf(id) === wing);
        g.classList.toggle('partner', partner === id && game.selected !== id);
        g.classList.toggle('conflict', bad.has(id));
        g.classList.toggle('solved', game.completed);
        g.querySelector('[data-role="value"]').textContent = value == null ? '' : String(value);
        for (let d = 1; d <= S.WING_VALUES.length; d += 1) {
          const noteNode = refs.notes[id][d];
          noteNode.textContent = value == null && (game.notes[id] || []).includes(d) ? String(d) : '';
        }
        const label = value == null ? 'empty' : String(value);
        g.setAttribute('aria-label', `${id}, ${given ? 'given ' : ''}${label}`);
      }
      const selectedWing = game.selected ? S.wingOf(game.selected) : null;
      const wingIds = selectedWing === 'left' ? S.LEFT_IDS : selectedWing === 'right' ? S.RIGHT_IDS : [];
      root.querySelectorAll('.numpad button[data-digit]').forEach((btn) => {
        btn.classList.toggle('used', wingIds.some((id) => game.values[id] === Number(btn.dataset.digit)));
      });
    }

    function renderFold() {
      const folded = game.foldView === 'fold';
      nodes.board.classList.toggle('is-fold', folded);
      root.classList.toggle('fold-view', folded);
      if (nodes.foldStrip) {
        nodes.foldStrip.hidden = !folded;
        nodes.foldStrip.setAttribute('aria-hidden', String(!folded));
      }
      nodes.openBtn.setAttribute('aria-pressed', String(!folded));
      nodes.foldBtn.setAttribute('aria-pressed', String(folded));
      const c = levelCopy();
      nodes.foldHint.textContent = folded
        ? `Check the ${c.pairs} pairs: pick either cell of a pair and enter its digit. The pair line below tells you what the two cells still need to add up to.`
        : `Solve each wing on its own: the left wing and the right wing are two separate ${c.digits} sets. A ${c.veinLen}-cell stroke must keep rising or falling.`;

      // The one-off explanation is a note inside the workspace, never a dialog: it must not cover
      // the very cells it is describing, and it must never sit between the player and the board.
      if (nodes.foldGuide) {
        nodes.foldGuide.hidden = !folded || foldGuideSeen;
      }

      if (!nodes.foldPairs) {
        return;
      }

      // Eight pairs need a wider card grid than six, so the workspace stays readable on every
      // viewport (see `.pairs-8` in styles.css). The grid columns stay a CSS concern; the app only
      // says how many pairs the active level has.
      nodes.foldPairs.classList.toggle('pairs-8', S.MIRROR_PAIRS.length > 6);

      // A re-render rebuilds every slot, so the focused slot would lose focus mid-typing. Remember
      // which one it was and hand focus straight back.
      const focusedSlot = document.activeElement && document.activeElement.classList
        && document.activeElement.classList.contains('fold-slot')
        ? document.activeElement.dataset.cell
        : null;

      const bad = GS.conflicts(game);
      const pairs = GS.foldPairs(game);

      nodes.foldPairs.innerHTML = pairs.map((pair, index) => renderFoldPair(pair, index, bad)).join('');

      if (focusedSlot) {
        const restored = nodes.foldPairs.querySelector(`.fold-slot[data-cell="${focusedSlot}"]`);
        if (restored) restored.focus();
      }
    }

    /**
     * One mirror pair as a working card: the left-wing cell, the right-wing cell and the sum they
     * must reach. Both slots are real cells of the one game, so selecting one here selects it on the
     * board too, and the number pad, the keyboard, Notes, Erase and Undo all act on it unchanged.
     *
     * The pair line is where FOLD explains itself, so it writes the whole relation rather than a bare
     * number: "3 + 4 = 7 ✓" once both cells hold a digit, "4 + ? = 7" while one side is still open,
     * and "? + ? = 7" before either is. Nothing here can reveal an answer: every term is the player's
     * own entry, an unfilled side reads as "?" rather than a digit, and the target 7 is the rule the
     * view already publishes.
     */
    function renderFoldPair(pair, index, bad) {
      const complete = pair.sum != null;
      const tone = !complete ? 'pending' : pair.satisfied ? 'ok' : 'bad';
      // The pair line is the whole point of FOLD, so it states the relation in full rather than
      // showing a bare number: "3 + 4 = 7 ✓" when both cells are filled, "4 + ? = 7" while only one
      // is, and "? + ? = 7" before either (the target is the level's own fold sum). Every term is
      // the player's own entry, and the target is the published rule — nothing here reaches for the
      // answer.
      const readout = complete
        ? `${pair.a} + ${pair.b} = ${pair.sum} ${pair.satisfied ? '\u2713' : '\u2717'}`
        : `${pair.a == null ? '?' : pair.a} + ${pair.b == null ? '?' : pair.b} = ${S.FOLD_SUM}`;
      const aria = complete
        ? `Pair ${index + 1}: ${pair.a} plus ${pair.b} equals ${pair.sum}, ${pair.satisfied ? `sums to ${S.FOLD_SUM}` : `does not sum to ${S.FOLD_SUM}`}`
        : `Pair ${index + 1}: ${pair.a == null ? 'the left cell' : pair.a} and ${pair.b == null ? 'the right cell' : pair.b} must add up to ${S.FOLD_SUM}`;

      const slot = (id, side) => {
        const value = game.values[id];
        const given = GS.isGiven(game, id);
        const active = game.selected === id;
        const partner = !active && Boolean(game.selected) && S.mirrorOf(game.selected) === id;
        const notes = value == null ? (game.notes[id] || []) : [];
        const classes = ['fold-slot'];
        if (given) classes.push('given-clue');
        if (active) classes.push('active');
        if (partner) classes.push('partner');
        if (bad.has(id)) classes.push('conflict');
        const label = `${side} cell${given ? ', clue' : ''}, ${value == null ? 'not filled yet' : `shows ${value}`}`;
        const noteLine = notes.length
          ? `<span class="fold-slot-notes" aria-hidden="true">${notes.join(' ')}</span>`
          : '';
        return `<button type="button" class="${classes.join(' ')}" data-cell="${id}" aria-label="${label}">`
          + `<span class="fold-slot-side" aria-hidden="true">${side}</span>`
          + `<span class="fold-slot-value">${value == null ? '' : String(value)}</span>`
          + noteLine
          + `</button>`;
      };

      return `<div class="fold-pair" data-tone="${tone}" role="group" aria-label="${aria}">`
        + `<div class="fold-pair-head">`
        + `<span class="fold-pair-index">Pair ${index + 1}</span>`
        + `<span class="fold-pair-sum" aria-hidden="true">${readout}</span>`
        + `</div>`
        + `<div class="fold-pair-slots">`
        + slot(pair.left, 'Left')
        + `<span class="fold-pair-op" aria-hidden="true">+</span>`
        + slot(pair.right, 'Right')
        + `</div>`
        + `</div>`;
    }

    function renderStatus() {
      const p = GS.progress(game);
      nodes.filledLabel.textContent = `${p.filled}/${p.total}`;
      nodes.conflictLabel.textContent = String(p.conflicts);
      nodes.progressFill.style.width = `${Math.round((p.filled / p.total) * 100)}%`;
      nodes.undoBtn.disabled = game.history.length === 0;
      nodes.notesBtn.classList.toggle('toggled', game.mode === 'notes');
      nodes.notesBtn.setAttribute('aria-pressed', String(game.mode === 'notes'));
      nodes.doneBanner.classList.toggle('show', game.completed);
      if (game.completed) {
        const record = GS.completionFor(history, game.dateKey, game.difficulty);
        const best = record ? fmtTime(record.elapsedMs) : fmtTime(game.elapsedMs);
        nodes.doneSub.textContent = `Solved in ${fmtTime(game.elapsedMs)}. Best today ${best}.`;
      }
    }

    /**
     * Paint the level bar: four level buttons, the shipped level live and the three roadmap levels
     * disabled in place. Disabled carries both the native attribute and `aria-disabled`, so a mouse,
     * a keyboard and a screen reader are told the same thing: this level cannot be started yet. The
     * bar only redraws on mount and on a level change, never on every entry, so typing never churns
     * the control under the player's finger.
     */
    function renderDifficultySwitch() {
      if (!nodes.difficultySwitch) return;
      nodes.difficultySwitch.innerHTML = DIFFICULTIES.map((level) => {
        const active = level.id === currentDifficulty;
        const soon = level.playable ? '' : ' <span class="difficulty-soon" aria-hidden="true">Soon</span>';
        return `<button type="button"`
          + ` class="difficulty-option${active ? ' active' : ''}${level.playable ? '' : ' locked'}"`
          + ` data-difficulty="${level.id}"`
          + ` aria-pressed="${active}"`
          + (level.playable ? '' : ' aria-disabled="true" disabled')
          + ` title="${level.playable ? `Play ${level.label}` : `${level.label} - coming soon`}">`
          + `${level.label}${soon}</button>`;
      }).join('');
    }

    /**
     * The one-off two-view note. Like the FOLD explanation it is a note in the workspace, never a
     * dialog, so it sits above the board without covering it; unlike the FOLD note it is view-
     * independent, so it appears once per level on first open rather than on every fold.
     */
    function renderViewsGuide() {
      if (!nodes.viewsGuide) return;
      nodes.viewsGuide.hidden = viewsGuideSeen;
    }

    /**
     * Rewrite every sentence that names a board size from the active model. Called on mount and on a
     * level switch (never on a keystroke), so the player never sees a line claiming 12 cells while a
     * 16-cell board is on screen.
     */
    function renderCopy() {
      const c = levelCopy();
      const setText = (node, text) => { if (node) node.textContent = text; };
      setText(nodes.openSub, `Wing rule: each wing uses ${c.digits} once.`);
      setText(nodes.foldSub, `Mirror rule: each left/right pair sums to ${c.foldSum}.`);
      setText(nodes.foldStripNote, `Folded, the board reads as ${c.pairs} pairs: left and right at the same spot, each pair adding up to ${c.foldSum}. Pick either cell of a pair and enter its digit.`);
      setText(nodes.viewsTitle, `Same ${c.cells} cells, two views`);
      if (nodes.foldGuideText) {
        nodes.foldGuideText.innerHTML = 'The butterfly folds along its body, so the two wings meet: left and right at the same spot become a <em>pair</em>, '
          + `and every pair adds up to <strong>${c.foldSum}</strong>. For example, a left cell showing <strong>${c.half}</strong> is paired with a right cell showing `
          + `<strong>${c.other}</strong> &mdash; ${c.half} + ${c.other} = ${c.foldSum}. It is the same board and the same entries as OPEN; folding only changes `
          + 'which rule the view is showing you.';
      }
      setText(nodes.rulesIntro, `A butterfly of ${c.cells} cells: two wings of ${c.n}, meeting at a non-numbered body. A clue is already printed; the rest is yours to fill.`);
      setText(nodes.rulesWingH, `1 \u2014 Each wing is 1 to ${c.n}`);
      setText(nodes.rulesWingP, `Every wing uses the digits ${c.digits} exactly once. A digit already used in a wing cannot appear again in that same wing.`);
      setText(nodes.rulesFoldP, `Let the two wings fold together: mirrored cells meet and their digits sum to ${c.foldSum}. The first cell on the left pairs with the first on the right, and so on.`);
      setText(nodes.rulesVeinP, `Each wing has two long veins of ${c.veinLen} cells. Reading along a vein the digits must strictly increase or strictly decrease \u2014 they may not repeat and may not turn back. The direction is not fixed in advance.`);
      // Easy has two tautological two-cell strokes; Medium's ribs are all four cells, so nothing in a
      // Medium wing is decoration. Saying so keeps the panel honest for the level on screen.
      setText(nodes.rulesVeinNote, S.decorativeVeins().length === 0
        ? 'Every stroke in each wing is a rule \u2014 none of them is decoration.'
        : 'The two short strokes in each wing are decoration only \u2014 they add no rule.');
      if (nodes.rulesOpenLi) {
        nodes.rulesOpenLi.innerHTML = `<strong>OPEN</strong> &mdash; wing rule: each wing uses ${c.digits} once. Read the left wing and the right wing as two separate sets.`;
      }
      if (nodes.rulesFoldLi) {
        nodes.rulesFoldLi.innerHTML = `<strong>FOLD</strong> &mdash; mirror rule: each left/right pair sums to ${c.foldSum}. Read the board as ${c.pairs} pairs instead.`;
      }
      setText(nodes.rulesTailNote, `Both views show the same ${c.cells} cells; only the rule the board is showing you changes.`);
    }

    function renderAll() {
      renderHeader();
      renderCells();
      renderFold();
      renderViewsGuide();
      renderStatus();
    }

    /* ------------------------------ toast ------------------------------ */

    function toast(message, html) {
      const node = nodes.toast;
      if (html) node.innerHTML = message;
      else node.textContent = message;
      node.classList.add('show');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => node.classList.remove('show'), 3400);
    }

    /* ------------------------------ persist ------------------------------ */

    let lastSave = 0;
    function persist(force) {
      if (!game) return;
      const now = Date.now();
      if (!force && now - lastSave < 800) return;
      lastSave = now;
      // Saved under the active level's own key, so a board can never land in another level's slot.
      store.write(saveKeyFor(currentDifficulty), JSON.stringify({ ...GS.toSave(game), savedAt: now }));
    }

    function maybeFinish() {
      if (!game || !game.completed) return;
      history = GS.recordCompletion(history, {
        dateKey: game.dateKey,
        difficulty: game.difficulty,
        ruleVersion: game.ruleVersion,
        elapsedMs: game.elapsedMs,
        completedAt: game.completedAt || Date.now(),
      });
      store.write(historyKeyFor(currentDifficulty), JSON.stringify(history));
      toast('Solved. Your time is saved for today.');
      renderStatus();
    }

    function act(fn) {
      fn();
      renderAll();
      persist(true);
      maybeFinish();
    }

    /* ------------------------------ interaction ------------------------------ */

    function selectCell(id) {
      GS.selectCell(game, id);
      renderAll();
      persist();
    }

    /**
     * Move the one mounted board from the level being played to another, without leaving Shape Shift
     * and without rebuilding anything: the level being left is flushed into its own save, the target
     * level's own session (its board, notes, timer and completion record) becomes live, and the same
     * board, number pad and listeners simply redraw for it. No component is re-mounted and no
     * listener is re-registered. Only a level marked playable may be entered, so a click on a
     * roadmap level changes nothing at all.
     */
    function switchDifficulty(difficulty) {
      const level = DIFFICULTY_BY_ID[difficulty];
      if (!level || !level.playable || difficulty === currentDifficulty) {
        return;
      }
      captureSession();
      const previous = currentDifficulty;
      activateSession(difficulty);
      if (!game) {
        // A level with no resolvable puzzle must never leave the surface without a board.
        activateSession(previous);
        toast('That level has no puzzle for today.');
        return;
      }
      // The two levels are physically different butterflies: Easy is 12 cells (wing 1..6, fold 7),
      // Medium is 16 (wing 1..8, fold 9). So a switch rebuilds the board geometry, the pencil-mark
      // grid, the number pad and the copy against the new model — while the same mounted surface,
      // the same listeners and the same per-level saves are kept, so the level left behind is intact.
      rebuildBoard();
      buildNumpad();
      renderCopy();
      renderAll();
      renderDifficultySwitch();
    }

    /** Re-draw the butterfly from scratch for the active model (used only when the level changes). */
    function rebuildBoard() {
      nodes.board.innerHTML = '';
      refs.cells = {};
      refs.notes = {};
      refs.veins = [];
      refs.wingFaces = [];
      buildBoard();
    }

    function buildNumpad() {
      const pad = nodes.numpad;
      pad.innerHTML = '';
      // An 8-value level gets a wider 4-column pad, so 1..8 still fills two clean rows and the
      // Erase key spans the full width underneath either way (see `.pad-8` in styles.css).
      pad.classList.toggle('pad-8', S.WING_VALUES.length > 6);
      // One key per legal digit of the level, so the pad shows 1..6 on Easy and 1..8 on Medium.
      for (let d = 1; d <= S.WING_VALUES.length; d += 1) {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.digit = String(d);
        b.textContent = String(d);
        b.setAttribute('aria-label', `Enter ${d}`);
        b.addEventListener('click', () => act(() => GS.input(game, d)));
        pad.appendChild(b);
      }
      const erase = document.createElement('button');
      erase.type = 'button';
      erase.className = 'pad-erase';
      erase.id = 'padErase';
      erase.textContent = 'Erase cell';
      erase.addEventListener('click', () => act(() => GS.erase(game)));
      pad.appendChild(erase);
    }

    function setFoldView(view) {
      GS.setFoldView(game, view);
      renderFold();
      persist(true);
    }

    /** Is this surface on screen? Used to keep the keyboard handler from acting while hidden. */
    function isVisible() {
      return !destroyed && root.getClientRects().length > 0;
    }

    function onDocumentKeydown(event) {
      // The butterfly only owns the keyboard while it is the visible surface: mounted-but-hidden
      // (the Universe lobby behind) must forward nothing.
      if (!isVisible()) return;
      if (!event.target.closest || !root.contains(event.target)) {
        // Focus may sit on the document body; still only act when nothing outside is focused.
        if (event.target !== document.body && event.target !== document.documentElement) return;
      }
      if (event.metaKey || event.ctrlKey) {
        if (event.key.toLowerCase() === 'z') { event.preventDefault(); act(() => GS.undo(game)); }
        return;
      }
      if (event.target.closest && event.target.closest('.shift-rules-modal')) return;
      // Digit keys follow the level's own domain: 1..6 on Easy, 1..8 on Medium.
      if (/^[1-9]$/.test(event.key) && Number(event.key) <= S.WING_VALUES.length) {
        event.preventDefault();
        act(() => GS.input(game, Number(event.key)));
        return;
      }
      if (event.key === 'Backspace' || event.key === 'Delete') { event.preventDefault(); act(() => GS.erase(game)); return; }
      if (event.key.toLowerCase() === 'n') { act(() => GS.setMode(game, game.mode === 'notes' ? 'value' : 'notes')); return; }
      if (event.key.toLowerCase() === 'f') { setFoldView(game.foldView === 'fold' ? 'open' : 'fold'); return; }
      if (event.key === 'Escape') nodes.rulesModal.classList.remove('show');
    }

    function onHidePersist() { if (document.hidden) persist(true); }
    function onUnload() { persist(true); }

    function wire() {
      nodes.board.addEventListener('click', (event) => {
        const g = event.target.closest('.cell');
        if (g) selectCell(g.dataset.cell);
      });
      nodes.board.addEventListener('keydown', (event) => {
        const g = event.target.closest('.cell');
        if (!g) return;
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectCell(g.dataset.cell); }
        const step = { ArrowLeft: -1, ArrowRight: 1 };
        if (event.key in step) {
          event.preventDefault();
          const idx = S.CELL_IDS.indexOf(g.dataset.cell);
          selectCell(S.CELL_IDS[(idx + step[event.key] + S.CELL_IDS.length) % S.CELL_IDS.length]);
        }
      });

      nodes.openBtn.addEventListener('click', () => setFoldView('open'));
      nodes.foldBtn.addEventListener('click', () => setFoldView('fold'));

      // One delegated listener on the bar for the whole lifetime of the mount. A disabled level
      // button never fires a click, and `switchDifficulty` refuses a non-playable level again, so
      // there is no path from this control into a board that does not exist.
      if (nodes.difficultySwitch) {
        nodes.difficultySwitch.addEventListener('click', (event) => {
          const button = event.target.closest('.difficulty-option');
          if (!button || button.disabled) return;
          switchDifficulty(button.dataset.difficulty);
        });
      }

      // A folded slot *is* its cell: selecting it here selects it on the board, so the same number
      // pad, keys, Notes, Erase and Undo apply, and the board lights up both this cell and its
      // mirror partner. No second input path, no second state.
      if (nodes.foldPairs) {
        nodes.foldPairs.addEventListener('click', (event) => {
          const slot = event.target.closest('.fold-slot');
          if (slot && slot.dataset.cell) selectCell(slot.dataset.cell);
        });
      }

      function dismissFoldGuide() {
        foldGuideSeen = true;
        store.write(foldGuideKeyFor(currentDifficulty), '1');
        if (nodes.foldGuide) nodes.foldGuide.hidden = true;
      }

      // The explanation is offered once by itself, and can be asked for again at any time.
      nodes.foldGuideClose?.addEventListener('click', dismissFoldGuide);
      nodes.foldGuideBtn?.addEventListener('click', () => {
        // `renderFold()` re-applies the seen-once rule, so the panel is forced back open after it.
        renderFold();
        if (nodes.foldGuide) {
          nodes.foldGuide.hidden = false;
          nodes.foldGuide.scrollIntoView({ block: 'nearest' });
        }
      });

      // The two-view introduction is offered once per level, then remembered. It can be asked for
      // again from the Rules panel; reopening it clears the in-memory "seen" flag so it stays up
      // until it is dismissed again, without ever writing a "not seen" marker back to storage.
      function dismissViewsGuide() {
        viewsGuideSeen = true;
        store.write(viewsGuideKeyFor(currentDifficulty), '1');
        renderViewsGuide();
      }

      nodes.viewsGuideClose?.addEventListener('click', dismissViewsGuide);
      nodes.rulesShowIntro?.addEventListener('click', () => {
        nodes.rulesModal.classList.remove('show');
        viewsGuideSeen = false;
        renderViewsGuide();
        if (nodes.viewsGuide) nodes.viewsGuide.scrollIntoView({ block: 'nearest' });
      });

      if (backButton) {
        backButton.addEventListener('click', () => opts.onBack());
      }
      if (universeButton) {
        universeButton.addEventListener('click', () => opts.onUniverse());
      }

      nodes.notesBtn.addEventListener('click', () => act(() => GS.setMode(game, game.mode === 'notes' ? 'value' : 'notes')));
      nodes.eraseBtn.addEventListener('click', () => act(() => GS.erase(game)));
      nodes.undoBtn.addEventListener('click', () => act(() => GS.undo(game)));
      nodes.restartBtn.addEventListener('click', () => {
        act(() => GS.restart(game));
        toast('Board reset to the starting clues.');
      });
      nodes.hintBtn.addEventListener('click', () => {
        const h = GS.hint(game);
        if (!h) { toast('No hint available: there is no unique deduction from here.'); return; }
        GS.selectCell(game, h.cell);
        act(() => GS.input(game, h.value));
        const c = levelCopy();
        const names = { A: `A wing already uses ${c.digits}`, B: `the fold sums to ${c.foldSum}`, C: `the vein must keep rising or falling`, unique: 'only one answer fits' };
        toast(`<span class="rule">${names[h.rule] || h.rule}</span> \u2014 ${h.detail}.`, true);
      });

      nodes.rulesBtn.addEventListener('click', () => nodes.rulesModal.classList.add('show'));
      nodes.rulesClose.addEventListener('click', () => nodes.rulesModal.classList.remove('show'));
      nodes.rulesModal.addEventListener('click', (event) => { if (event.target === nodes.rulesModal) nodes.rulesModal.classList.remove('show'); });

      if (DEBUG && nodes.debugReveal) {
        nodes.debugReveal.addEventListener('click', () => {
          const sol = GS.solutionOf(game);
          if (!sol) { toast('Debug: no unique solution to reveal.'); return; }
          act(() => {
            for (const id of S.CELL_IDS) {
              if (GS.isGiven(game, id)) continue;
              GS.selectCell(game, id);
              GS.input(game, sol[id]);
            }
          });
        });
      }

      document.addEventListener('keydown', onDocumentKeydown);
      window.addEventListener('beforeunload', onUnload);
      document.addEventListener('visibilitychange', onHidePersist);
    }

    /* ------------------------------ clock ------------------------------ */

    let clockId = null;
    let saveId = null;

    function startClock() {
      clockId = setInterval(() => {
        if (!game || game.completed || document.hidden || !isVisible()) return;
        game.elapsedMs += 1000;
        nodes.timerLabel.textContent = fmtTime(game.elapsedMs);
      }, 1000);
      saveId = setInterval(() => persist(), 5000);
    }

    /* ------------------------------ boot ------------------------------ */

    buildBoard();
    buildNumpad();
    renderCopy();
    renderDifficultySwitch();
    wire();

    if (!game) {
      toast('No puzzle could be resolved for today.');
    } else {
      // The level's saved position and its starting selection were restored when its session was
      // built, so boot only has to honour the one presentation option it was given.
      if (opts.fold === true) game.foldView = 'fold';

      renderAll();
      startClock();
    }

    // Exposed so the browser acceptance test can assert on the same state the UI renders.
    window.__shapeShift = {
      engine: E,
      game: () => game,
      history: () => history,
      difficulty: () => currentDifficulty,
      image: {
        cellRect: (id) => refs.cells[id].querySelector('.cell-face').getBoundingClientRect(),
        boardRect: () => nodes.board.getBoundingClientRect(),
        foldView: () => (game ? game.foldView : 'open'),
        wingPath: (wing, lobe) => refs.wingFaces.find((p) => p.classList.contains(wing) && p.classList.contains(lobe)) || null,
      },
      actions: {
        select: (id) => selectCell(id),
        input: (v) => act(() => GS.input(game, v)),
        erase: () => act(() => GS.erase(game)),
        undo: () => act(() => GS.undo(game)),
        restart: () => act(() => GS.restart(game)),
        hint: () => GS.hint(game),
        toggleNotes: () => act(() => GS.setMode(game, game.mode === 'notes' ? 'value' : 'notes')),
        setFold: (v) => setFoldView(v),
        setDifficulty: (d) => switchDifficulty(d),
      },
      // Follows the active level, so a test can always ask for the board on screen right now.
      get puzzle() {
        const session = sessions.get(currentDifficulty);
        return session ? session.puzzle : null;
      },
      saveNow: () => persist(true),
    };

    return {
      root,
      isVisible,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        persist(true);
        if (clockId) clearInterval(clockId);
        if (saveId) clearInterval(saveId);
        if (toastTimer) clearTimeout(toastTimer);
        document.removeEventListener('keydown', onDocumentKeydown);
        window.removeEventListener('beforeunload', onUnload);
        document.removeEventListener('visibilitychange', onHidePersist);
        if (window.__shapeShift && window.__shapeShift.engine === E) delete window.__shapeShift;
        root.classList.remove('shiftshift-app', 'debug', 'fold-view');
        root.innerHTML = '';
      },
    };
  }

  window.ShapeShiftUI = { mount };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { mount };
  }
})();
