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

  // The butterfly's levels are shown through the difficulty-regrade layer (solver/difficulty-regrade.js,
  // bundled as `window.ShapeShiftEngine.Regrade`). A TIER is what the player reads; a STREAM KEY is the
  // permanent id every published puzzle, save, score and rule version is keyed by. The regrade only
  // ever changes the tier -> streamKey mapping, so relabelling a level can never reinterpret a shipped
  // record. The tier list is date-driven (the season switch) and is rebuilt inside `mount` for the day
  // being played; `TIER_FALLBACK` is the four legacy tiers the UI shipped with, used only if the
  // regrade module is somehow absent.
  const TIER_FALLBACK = [
    { tier: 'easy', streamKey: 'easy', label: 'Easy', ranking: true, beginner: false },
    { tier: 'medium', streamKey: 'medium', label: 'Medium', ranking: true, beginner: false },
    { tier: 'hard', streamKey: 'hard', label: 'Hard', ranking: true, beginner: false },
    { tier: 'hell', streamKey: 'hell', label: 'Hell', ranking: true, beginner: false },
  ];
  // The stream keys that ship a real board. A tier is only `playable` when its stream key is in here,
  // so a roadmap level can never be entered even if a catalogue entry names it. V3 adds the two new
  // levels: `hard-ef` (24-cell + Balance/Triad) and `hell-efg` (28-cell + veins/Balance/Triad/Gap).
  const PLAYABLE_STREAMS = new Set(['easy', 'medium', 'hard', 'hell', 'hell-expert', 'hard-ef', 'hell-efg']);

  // One storage namespace per level. Easy keeps the exact `shapeshift-easy:*` keys it shipped with,
  // so a save written before this round is read unchanged; every other level gets its own keys, so
  // switching a level can never read, overwrite or clear another level's board, timer or results.
  const saveKeyFor = (difficulty) => `shapeshift-${difficulty}:save`;
  const historyKeyFor = (difficulty) => `shapeshift-${difficulty}:history`;
  // Remembers, per level, that the one-off FOLD explanation has been read.
  const foldGuideKeyFor = (difficulty) => `shapeshift-${difficulty}:fold-guide`;
  // Remembers, per level, that the one-off two-view introduction has been read.
  const viewsGuideKeyFor = (difficulty) => `shapeshift-${difficulty}:views-guide`;
  // The sound preference is one player-wide switch, not a per-level one: turning it off on Medium
  // must keep it off on Easy, across a reload and across a level switch.
  const SOUND_KEY = 'shapeshift:sound';

  // Round 8 — two ways to play the same butterfly. DAILY CHALLENGE is the shipped one-puzzle-a-day
  // contract; FREE PLAY draws a fresh, gate-passing puzzle on demand with no daily limit. The mode
  // is one player-wide preference (default Daily), so a reload mid-free-play comes back to the very
  // board it left rather than silently jumping to a new puzzle.
  const MODES = [
    { id: 'daily', label: 'Daily Challenge' },
    { id: 'freeplay', label: 'Free Play', badge: '\u221e' },
  ];
  const MODE_BY_ID = Object.fromEntries(MODES.map((m) => [m.id, m]));
  const DEFAULT_MODE = 'daily';
  const MODE_KEY = 'shapeshift:mode';
  // Free Play keys are entirely separate from the daily ones, so the two modes can never read or
  // overwrite each other's board, timer or results. Everything is per level, so Easy and Medium
  // free-play progress never meets either.
  const freePlaySaveKeyFor = (difficulty) => `shapeshift-${difficulty}:freeplay:save`;
  const freePlayStatsKeyFor = (difficulty) => `shapeshift-${difficulty}:freeplay:stats`;
  const freePlayRecentKeyFor = (difficulty) => `shapeshift-${difficulty}:freeplay:recent`;
  // How many recently-played free-play puzzles to steer away from, and the bounds on one request.
  const FREE_PLAY_RECENT_MAX = 40;
  const FREE_PLAY_MAX_SALTS = 8;
  // A short throttle that absorbs a double click so one intent never queues two generations.
  const FREE_PLAY_MIN_INTERVAL = 400;

  // The completion flight, in milliseconds. Four beats sum to ~2.9s, the band this round asks for:
  // the board's veins light (awaken), the butterfly opens and starts to flap (unfold), it leaves the
  // board and comes toward the player (flight), then it dissolves into the result card. Reduced
  // motion keeps only one short glow and hands straight over to the card.
  const FLIGHT = { awaken: 620, unfold: 560, flight: 1180, dissolve: 520 };
  const FLIGHT_TOTAL = FLIGHT.awaken + FLIGHT.unfold + FLIGHT.flight + FLIGHT.dissolve;
  const FLIGHT_REDUCED = 650;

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
        <span class="chip date"><span class="k" data-role="date-key">Today</span><span class="v" data-role="date-label" id="dateLabel">&mdash;</span></span>
        <span class="chip timer"><span class="k">Time</span><span class="v" data-role="timer-label" id="timerLabel">00:00</span></span>
        <span class="chip test shift-test-badge" id="testBadge" hidden><span class="k">Test date</span></span>
        <button class="btn shift-sound-button" id="soundBtn" type="button" aria-pressed="true">Sound On</button>
        <button class="btn shift-rules-button" id="rulesBtn" type="button">Rules</button>
      </div>
    </header>

    <div class="difficulty-bar shift-difficulty-bar">
      <span class="difficulty-bar-label" id="difficultyBarLabel">Difficulty</span>
      <div class="difficulty-switch shift-difficulty-switch" id="difficultySwitch" role="group" aria-labelledby="difficultyBarLabel"></div>
      <div class="mode-switch shift-mode-switch" id="modeSwitch" role="group" aria-label="Game mode"></div>
      <button class="btn shift-new-puzzle-button" id="newPuzzleBtn" type="button" hidden>New Puzzle</button>
      <span class="daily-reminder shift-daily-reminder">Daily Challenge &middot; New puzzle every day</span>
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

        <div class="rules-rail shift-rules-rail" id="rulesRail" role="group" aria-label="Active extra rules" hidden></div>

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
              <span class="big shift-done-title" id="doneTitle">Completed Today</span><br />
              <span class="sub shift-done-sub" id="doneSub"></span>
            </span>
          </div>
          <div class="banner shift-stuck-banner" id="stuckBanner" role="alert" aria-live="assertive">
            <span aria-hidden="true">&#9888;&#65039;</span>
            <span>
              <span class="big shift-stuck-title" id="stuckTitle">Not solved yet</span><br />
              <span class="sub shift-stuck-sub" id="stuckSub"></span>
            </span>
            <button class="btn shift-check-board" id="checkBoardBtn" type="button">Check Board</button>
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

        <section class="rules-extra" data-role="rules-extra" hidden></section>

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

    <div class="modal shift-complete-modal" id="completeModal" role="dialog" aria-modal="true" aria-labelledby="shift-complete-title">
      <div class="modal-card shift-complete-card">
        <div class="complete-emblem" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <path d="M12 5.4v13.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
            <path d="M11.2 11c-1-3.9-3.4-6.4-5.9-6.4C2.3 4.6 2.2 9.2 5.1 11.3c-2 1-2.2 3.9.4 4.5 2.3.6 4.5-1.1 5.7-2.7Z" fill="currentColor" opacity=".9" />
            <path d="M12.8 11c1-3.9 3.4-6.4 5.9-6.4 3 .0 3.1 4.6.2 6.7 2 1 2.2 3.9-.4 4.5-2.3.6-4.5-1.1-5.7-2.7Z" fill="currentColor" opacity=".9" />
            <path d="M11.4 4.4 9 2.1m3.6 2.3L15 2.1" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
          </svg>
        </div>
        <h2 class="complete-title" id="shift-complete-title">Butterfly Complete!</h2>
        <div class="complete-meta">
          <span class="complete-chip shift-complete-difficulty" id="completeDifficulty">Easy</span>
          <span class="complete-chip shift-complete-time" id="completeTime">Time 00:00</span>
        </div>
        <p class="complete-line shift-complete-solved">You solved today's challenge!</p>
        <p class="complete-line shift-complete-next">A new puzzle arrives every day.</p>
        <p class="complete-sub shift-complete-eta">Next challenge at 00:00 Japan Time.</p>
        <p class="complete-sub shift-complete-stats" id="completeStats" hidden></p>
        <div class="modal-close shift-complete-actions">
          <button class="btn shift-complete-play-again" id="completePlayAgain" type="button" aria-label="Next Puzzle" hidden>Next Puzzle</button>
          <button class="btn shift-complete-back" id="completeBack" type="button">Back to Shape Sudoku</button>
        </div>
      </div>
    </div>

    <div class="modal shift-confirm-modal" id="confirmModal" role="dialog" aria-modal="true" aria-labelledby="shift-confirm-title">
      <div class="modal-card shift-confirm-card">
        <h2 id="shift-confirm-title">Start a new puzzle?</h2>
        <p class="note" id="confirmBody">This free play puzzle is not finished. Starting a new one replaces it and your progress here cannot be recovered.</p>
        <div class="modal-close shift-confirm-actions">
          <button class="btn shift-confirm-cancel" id="confirmCancel" type="button">Keep playing</button>
          <button class="btn shift-confirm-accept" id="confirmAccept" type="button">New Puzzle</button>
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
  // Hard's wing carries ten cells, and its extra pair sits on the bottom row's outer column (L9/L10
  // at col 3/4, row 5). The Medium lobe's right edge tops out near x326, so that outermost bottom
  // cell would hang on empty background. The Hard lobe keeps the same top and left silhouette as
  // Medium - so the two boards read as one family - and only widens/deepens its right flank so every
  // one of the ten cells still sits inside the wing it belongs to. The forewing is unchanged: Hard's
  // upper cells all fall inside the region Medium's fore already covers.
  const HARD_HINDWING = [
    [320, 250], [150, 242], [-48, 272], [-74, 378], [40, 498], [212, 514], [352, 508], [410, 442], [396, 348], [330, 288],
  ];
  // Hell's wing carries twelve cells and reaches a sixth row, whose outer cells (L11/L12 at col 3/4,
  // row 6) sit a full row below Hard's deepest cell. The lobe keeps Hard's top and left silhouette -
  // so the four boards still read as one butterfly family - and only deepens its lower flank so the
  // two new bottom cells stay inside the wing the player is reasoning about.
  const HELL_HINDWING = [
    [322, 248], [150, 240], [-52, 276], [-78, 392], [28, 546], [176, 622], [352, 620], [430, 528], [424, 400], [334, 286],
  ];
  // Hell Expert's wing carries fourteen cells and reaches a seventh row, whose outer cells (L13/L14 at
  // col 3/4, row 7) sit a full row below Hell's deepest cell. The lobe keeps Hell's top and left
  // silhouette - so the five boards still read as one butterfly family - and only deepens its lower
  // flank so the two new bottom cells stay inside the wing the player is reasoning about.
  const EXPERT_HINDWING = [
    [324, 246], [150, 238], [-54, 278], [-84, 408], [10, 600], [180, 706], [366, 704], [452, 596], [448, 420], [336, 286],
  ];
  const LEFT_PATH_FORE = smoothClosedPath(LEFT_FOREWING);
  const LEFT_PATH_HIND = smoothClosedPath(LEFT_HINDWING);
  const MEDIUM_PATH_HIND = smoothClosedPath(MEDIUM_HINDWING);
  const HARD_PATH_HIND = smoothClosedPath(HARD_HINDWING);
  const HELL_PATH_HIND = smoothClosedPath(HELL_HINDWING);
  const EXPERT_PATH_HIND = smoothClosedPath(EXPERT_HINDWING);

  /** The hindwing lobe for a level: it grows with the wing, one lobe per value domain. */
  function hindPathFor(model) {
    const n = model.WING_VALUES.length;
    if (n >= 14) return EXPERT_PATH_HIND;
    if (n >= 12) return HELL_PATH_HIND;
    if (n >= 10) return HARD_PATH_HIND;
    return n > 6 ? MEDIUM_PATH_HIND : LEFT_PATH_HIND;
  }

  // The board frame. Easy, Medium and Hard share the five-row frame they shipped with. The 24-cell
  // Hell board reaches a sixth row (cells at y up to 614) plus a deeper hindwing, so its frame is
  // taller; the 28-cell expert board reaches a seventh row (y up to 670) and is taller again. A taller
  // frame would rescale every other level, so it is derived per level rather than made global, and the
  // shorter levels keep their exact viewBox.
  function boardViewBox(model) {
    if (model.CANVAS.rows >= 7) return '-100 -120 1140 848';
    return model.CANVAS.rows >= 6 ? '-100 -120 1140 748' : '-100 -120 1140 648';
  }

  // The body silhouette. It is drawn to hold five rows; the Hell board's sixth row needs the abdomen
  // and the fold seam to stretch one row deeper. Easy / Medium / Hard pass the shipped numbers, so
  // their body is byte-for-byte what it always was.
  function abdomenPath(bx, bottom, bend) {
    return `M ${bx} 148 C ${bx + 28} 148, ${bx + 32} 198, ${bx + 27} 248 `
      + `C ${bx + 21} 300, ${bx + 28} 356, ${bx + 20} 406 `
      + `C ${bx + 14} ${bend}, ${bx + 7} ${bottom}, ${bx} ${bottom} `
      + `C ${bx - 7} ${bottom}, ${bx - 14} ${bend}, ${bx - 20} 406 `
      + `C ${bx - 28} 356, ${bx - 21} 300, ${bx - 27} 248 `
      + `C ${bx - 32} 198, ${bx - 28} 148, ${bx} 148 Z`;
  }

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

  /* ------------------------------ sound ------------------------------ */

  /**
   * A tiny synthesised sound layer. Every cue is a short Web Audio envelope built on the fly, so the
   * game ships no audio files — nothing to license, nothing to download — and mute is one boolean
   * read from, and written to, one player-wide key. The context is created and resumed inside the
   * gesture that asks for a sound, which is what the browser autoplay policy and the Discord
   * Activity both require before any audio may start; a cue asked for with no gesture simply stays
   * silent rather than throwing.
   */
  function createSound(store) {
    const lastAt = {};
    let enabled = store.read(SOUND_KEY) !== '0';
    let ctx = null;
    let master = null;
    const live = new Set();

    function ensure() {
      if (ctx) return ctx;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.5;
        master.connect(ctx.destination);
      } catch (err) { ctx = null; master = null; }
      return ctx;
    }

    /** Create-or-resume, always from inside a user gesture. A no-op when audio is unavailable. */
    function unlock() {
      const c = ensure();
      // `resume()` returns a promise: a context that is closing or has no audio device rejects it,
      // and an uncaught rejection would surface as a page error for no user-visible reason.
      if (c && c.state === 'suspended') { try { const p = c.resume(); if (p && p.catch) p.catch(() => {}); } catch (err) { /* ignore */ } }
    }

    function voice(freq, dur, { type = 'sine', gain = 0.14, at = 0, glide = 0 } = {}) {
      const c = ensure();
      if (!c) return;
      const t0 = c.currentTime + at;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (glide) osc.frequency.exponentialRampToValueAtTime(Math.max(1, glide), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.02, dur / 2));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(master);
      live.add(osc);
      osc.onended = () => live.delete(osc);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    }

    function play(kind) {
      if (!enabled) return;
      const now = (window.performance && window.performance.now) ? window.performance.now() : Date.now();
      // A single operation plays a single cue; the short floor only stops a key held down from
      // stacking one tick on top of the last, never a different cue on top of a different one.
      if (kind !== 'win') {
        if (now - (lastAt[kind] || 0) < 45) return;
        lastAt[kind] = now;
      }
      unlock();
      switch (kind) {
        case 'digit': voice(523.25, 0.085, { gain: 0.09 }); break;
        case 'fold': voice(392.0, 0.16, { type: 'triangle', gain: 0.07, glide: 587.33 }); break;
        case 'pair': voice(659.25, 0.09, { gain: 0.11 }); voice(987.77, 0.12, { at: 0.055, gain: 0.09 }); break;
        case 'error': voice(155.56, 0.2, { gain: 0.11, glide: 130.81 }); break;
        case 'win':
          voice(523.25, 0.26, { at: 0.0, gain: 0.12 });
          voice(659.25, 0.26, { at: 0.11, gain: 0.12 });
          voice(783.99, 0.3, { at: 0.22, gain: 0.12 });
          voice(1046.5, 0.6, { at: 0.36, gain: 0.14 });
          break;
        default: break;
      }
    }

    /** Cut every sounding voice and park the context, e.g. when the page is hidden or left. */
    function stopAll() {
      for (const osc of live) { try { osc.stop(); } catch (err) { /* already stopped */ } }
      live.clear();
      if (ctx && ctx.state === 'running') { try { const p = ctx.suspend(); if (p && p.catch) p.catch(() => {}); } catch (err) { /* ignore */ } }
    }

    return {
      play,
      unlock,
      stopAll,
      available() { return Boolean(window.AudioContext || window.webkitAudioContext); },
      get enabled() { return enabled; },
      setEnabled(next) {
        const wasOn = enabled;
        enabled = Boolean(next);
        store.write(SOUND_KEY, enabled ? '1' : '0');
        if (enabled) { unlock(); if (!wasOn) play('digit'); }
        else stopAll();
      },
      close() {
        stopAll();
        if (ctx) { try { const p = ctx.close(); if (p && p.catch) p.catch(() => {}); } catch (err) { /* ignore */ } }
        ctx = null;
        master = null;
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
    // One player-wide sound switch, shared by every level and remembered across reloads.
    const sound = createSound(store);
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
      modeSwitch: pick('.shift-mode-switch'),
      newPuzzleBtn: pick('.shift-new-puzzle-button'),
      dateKeyLabel: pick('[data-role="date-key"]'),
      doneTitle: pick('.shift-done-title'),
      debugBar: pick('.shift-debug-bar'),
      debugInfo: pick('.shift-debug-info'),
      debugReveal: pick('.shift-debug-reveal'),
      rulesBtn: pick('.shift-rules-button'),
      rulesModal: pick('.shift-rules-modal'),
      rulesClose: pick('.shift-rules-close-button'),
      rulesShowIntro: pick('.shift-rules-intro-button'),
      soundBtn: pick('.shift-sound-button'),
      dailyReminder: pick('.shift-daily-reminder'),
      // The completion card: the level, the real time, and the way back out.
      completeModal: pick('.shift-complete-modal'),
      completeDifficulty: pick('.shift-complete-difficulty'),
      completeTime: pick('.shift-complete-time'),
      completeBack: pick('.shift-complete-back'),
      completeEta: pick('.shift-complete-eta'),
      completeSolved: pick('.shift-complete-solved'),
      completeNext: pick('.shift-complete-next'),
      completeStats: pick('.shift-complete-stats'),
      completePlayAgain: pick('#completePlayAgain'),
      confirmModal: pick('.shift-confirm-modal'),
      confirmBody: pick('#confirmBody'),
      confirmCancel: pick('.shift-confirm-cancel'),
      confirmAccept: pick('.shift-confirm-accept'),
      openBtn: pick('.shift-open-button'),
      foldBtn: pick('.shift-fold-button'),
      foldHint: pick('.shift-fold-hint'),
      rulesRail: pick('#rulesRail'),
      rulesExtra: pick('[data-role="rules-extra"]'),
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
      stuckBanner: pick('.shift-stuck-banner'),
      stuckTitle: pick('.shift-stuck-title'),
      stuckSub: pick('.shift-stuck-sub'),
      checkBoardBtn: pick('.shift-check-board'),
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

    /**
     * Each level ships its OWN frozen daily list, so a Hard day is drawn from the Hard snapshot on
     * the Hard rule version, a Medium day from the Medium snapshot, an Easy day from the Easy
     * snapshot. A snapshot is only trusted when its rule version matches the level's, so bumping the
     * rules cannot silently serve a stale calendar. Anything outside the window (or a level with no
     * snapshot) resolves live through the engine, the one authority on which levels exist.
     */
    function dailySnapshotFor(difficulty) {
      if (difficulty === 'hard') return window.ShapeShiftDailyManifestHard;
      if (difficulty === 'medium') return window.ShapeShiftDailyManifestMedium;
      if (difficulty === 'hell') return window.ShapeShiftDailyManifestHell;
      if (difficulty === 'hell-expert') return window.ShapeShiftDailyManifestHellExpert;
      // V3 levels ship their own frozen calendars, loaded from `daily-manifest-hard-ef.js` and
      // `daily-manifest-hell-efg.js`. Their rule versions gate the snapshot, so a stale file is
      // ignored and the date resolves live through the engine instead.
      if (difficulty === 'hard-ef') return window.ShapeShiftDailyManifestHardEf;
      if (difficulty === 'hell-efg') return window.ShapeShiftDailyManifestHellEfg;
      return window.ShapeShiftDailyManifest;
    }

    /** Snapshot first (the immutable daily list), engine as the fallback for dates outside it. */
    function puzzleFor(dayKey, difficulty) {
      const snap = dailySnapshotFor(difficulty);
      if (snap && snap.ruleVersion === M.ruleVersionFor(difficulty)) {
        const hit = snap.entries.find((e) => e.dateKey === dayKey);
        if (hit) return { ...hit, difficulty, source: 'snapshot' };
      }
      const entry = M.resolveEntry(dayKey, difficulty, new Set());
      if (!entry) return null;
      return { id: entry.id, dateKey: entry.dateKey, difficulty: entry.difficulty, ruleVersion: entry.ruleVersion, givens: entry.givens, source: 'engine' };
    }

    /* ------------------------------ free play ------------------------------ */

    // Every canonical signature the shipped daily manifests already reserve, per level. The daily
    // calendar never changes within one page life, so the set is built once and reused. Canonical
    // form folds every rule-preserving symmetry (mirror, relabelling, vein reversal) into one
    // string, so excluding by it excludes an entire equivalence class - not just the byte-identical
    // clue set. Never written back anywhere: it is a live read of the one manifest authority.
    const dailyCanonicalCache = new Map();
    function dailyCanonicals(difficulty) {
      if (dailyCanonicalCache.has(difficulty)) return dailyCanonicalCache.get(difficulty);
      const set = new Set();
      const model = MODEL.modelFor(difficulty);
      const snap = dailySnapshotFor(difficulty);
      if (snap && snap.ruleVersion === M.ruleVersionFor(difficulty)) {
        for (const entry of snap.entries) {
          if (entry && entry.givens) set.add(model.canonicalSignature(entry.givens));
        }
      }
      dailyCanonicalCache.set(difficulty, set);
      return set;
    }

    /** The canonical signatures of puzzles this level's player recently drew, most recent last. */
    function readRecentCanonicals(difficulty) {
      try {
        const raw = JSON.parse(store.read(freePlayRecentKeyFor(difficulty)) || '[]');
        return Array.isArray(raw) ? raw.filter((s) => typeof s === 'string') : [];
      } catch (err) { return []; }
    }

    /** Remember a drawn puzzle so the next draw steers clear of it; the list stays bounded. */
    function rememberCanonical(difficulty, canonical) {
      if (!canonical) return;
      const list = readRecentCanonicals(difficulty).filter((s) => s !== canonical);
      list.push(canonical);
      while (list.length > FREE_PLAY_RECENT_MAX) list.shift();
      store.write(freePlayRecentKeyFor(difficulty), JSON.stringify(list));
    }

    // Monotonic, so two draws in the same millisecond still land on different streams.
    let freePlayNonce = 0;

    /**
     * Draw one fresh free-play puzzle for a level.
     *
     * The whole rules contract is the shipped one: `generatePuzzle` is the same generator the daily
     * manifest uses, and it returns a puzzle only when uniqueness, dual necessity (fold and vein both
     * necessary) and the pure-logic no-guess gate all pass - the gate is never relaxed to keep the
     * supply coming. The only difference from daily is the seed and the avoid set: daily's seed is
     * the date, free play's is a monotonic nonce, and the avoid set adds the player's own recent
     * draws on top of every canonically-reserved daily puzzle. Returns null (never a weaker puzzle)
     * when the bounded retries are all turned away, so the caller can offer a retry instead.
     */
    function generateFreePlayPuzzle(difficulty) {
      const avoid = new Set([...dailyCanonicals(difficulty), ...readRecentCanonicals(difficulty)]);
      const ruleVersion = M.ruleVersionFor(difficulty);
      for (let salt = 0; salt < FREE_PLAY_MAX_SALTS; salt += 1) {
        freePlayNonce += 1;
        const seed = E.Generator.hashSeed(`freeplay|${difficulty}|${ruleVersion}|${freePlayNonce}|${Date.now()}|${salt}`);
        const puzzle = E.Generator.generatePuzzle(seed, { difficulty, avoid });
        if (puzzle) {
          rememberCanonical(difficulty, puzzle.canonical);
          return {
            id: `shape-shift-${difficulty}-free-${seed}`,
            dateKey,
            difficulty,
            ruleVersion,
            givens: puzzle.givens,
            canonical: puzzle.canonical,
          };
        }
      }
      return null;
    }

    // A free-play board is drawn at random, so - unlike a daily board, which the date reproduces -
    // it only survives a reload if the puzzle itself is persisted next to the moves. This is the
    // one place that happens; the record keeps the mode, the level, the rule version and the puzzle
    // id alongside the clues, so a free-play save can never be read as a daily one and vice versa.
    function readFreePlaySave(difficulty) {
      let raw = null;
      try { raw = JSON.parse(store.read(freePlaySaveKeyFor(difficulty)) || 'null'); } catch (err) { raw = null; }
      if (!raw || raw.mode !== 'freeplay' || raw.difficulty !== difficulty) return null;
      if (raw.ruleVersion !== M.ruleVersionFor(difficulty)) return null;
      if (!raw.puzzle || typeof raw.puzzle.givens !== 'object' || !raw.puzzle.givens) return null;
      if (!raw.save || typeof raw.save !== 'object') return null;
      const puzzle = {
        id: raw.puzzle.id || raw.save.id,
        dateKey: raw.puzzle.dateKey || raw.save.dateKey || dateKey,
        difficulty,
        ruleVersion: raw.ruleVersion,
        givens: raw.puzzle.givens,
      };
      return { puzzle, save: raw.save };
    }

    function writeFreePlaySave() {
      if (!game) return;
      store.write(freePlaySaveKeyFor(currentDifficulty), JSON.stringify({
        v: 1,
        mode: 'freeplay',
        difficulty: currentDifficulty,
        ruleVersion: game.ruleVersion,
        puzzle: { id: game.id, dateKey: game.dateKey, givens: { ...game.givens } },
        save: { ...GS.toSave(game), savedAt: Date.now() },
      }));
    }

    /** This level's own free-play tally: how many finished, and the fastest one. */
    function readFreePlayStats(difficulty) {
      try {
        const raw = JSON.parse(store.read(freePlayStatsKeyFor(difficulty)) || 'null');
        if (raw && typeof raw === 'object') {
          return {
            completed: Number(raw.completed) || 0,
            bestMs: raw.bestMs == null ? null : Number(raw.bestMs),
            lastMs: raw.lastMs == null ? null : Number(raw.lastMs),
          };
        }
      } catch (err) { /* fall through to a fresh tally */ }
      return { completed: 0, bestMs: null, lastMs: null };
    }

    function recordFreePlayCompletion(difficulty, elapsedMs) {
      const stats = readFreePlayStats(difficulty);
      const ms = Number(elapsedMs) || 0;
      stats.completed += 1;
      if (stats.bestMs == null || ms < stats.bestMs) stats.bestMs = ms;
      stats.lastMs = ms;
      store.write(freePlayStatsKeyFor(difficulty), JSON.stringify(stats));
      return stats;
    }

    /**
     * Everything that belongs to one level *in one mode*: its own board, its own completion history
     * and its own once-only FOLD note. Daily and Free Play keep separate records per level, so
     * switching mode saves the board being left and restores the one being entered without ever
     * re-mounting the module or re-registering an event handler. The board, the number pad and every
     * listener are shared; only the state moves.
     */
    function buildSession(mode, difficulty) {
      let puzzle = null;
      let restored = null;
      if (mode === 'freeplay') {
        // Restore the persisted free-play board when there is one; otherwise draw a fresh puzzle
        // now. A reload mid-puzzle therefore comes back to the very board it left, never a new one.
        restored = readFreePlaySave(difficulty);
        puzzle = restored ? restored.puzzle : generateFreePlayPuzzle(difficulty);
      } else {
        puzzle = puzzleFor(dateKey, difficulty);
      }
      const sessionGame = puzzle ? GS.createGame(puzzle) : null;

      if (sessionGame) {
        // Resume this record's own saved board. `applySave` itself refuses a save from another
        // puzzle or another rule version, so a record can only ever pick up its own position.
        let saved = null;
        if (mode === 'freeplay') {
          saved = restored ? restored.save : null;
        } else {
          try { saved = JSON.parse(store.read(saveKeyFor(difficulty)) || 'null'); } catch (err) { saved = null; }
        }
        if (saved) GS.applySave(sessionGame, saved);
        const firstEditable = S.CELL_IDS.find((id) => !GS.isGiven(sessionGame, id)) || S.CELL_IDS[0];
        GS.selectCell(sessionGame, firstEditable);
      }

      let sessionHistory = {};
      if (mode === 'daily') {
        // Only the daily challenge keeps a per-day completion history; free play records its own
        // tally instead (see `recordFreePlayCompletion`), so the two can never overwrite each other.
        try { sessionHistory = JSON.parse(store.read(historyKeyFor(difficulty)) || '{}') || {}; } catch (err) { sessionHistory = {}; }
      }

      return {
        mode,
        difficulty,
        puzzle,
        game: sessionGame,
        history: sessionHistory,
        foldGuideSeen: store.read(foldGuideKeyFor(difficulty)) === '1',
        viewsGuideSeen: store.read(viewsGuideKeyFor(difficulty)) === '1',
        // Set the first time this record's board is finished by real play. It is what keeps a
        // restore, a reload or a step away and back from re-recording the result or replaying the
        // celebration. A record restored already finished must never celebrate again, so a completed
        // save seeds this flag as already announced.
        completionAnnounced: Boolean(sessionGame && sessionGame.completed),
      };
    }

    // The difficulty bar is an *addressed layer*: the player reads TIERS (Beginner | Easy | Medium |
    // Hard | Hell), each tier maps to a permanent STREAM KEY, and every model lookup, save key,
    // daily manifest and rule version below stays keyed by that stream key. `difficulty-regrade.js`
    // owns the tier -> streamKey mapping and is date-driven (the season switch); without it the four
    // legacy tiers are used, so the surface still works even if the module is ever absent.
    const Regrade = E.Regrade;
    // The regrade switch is the deployment's own; a URL query parameter may only pin it when the
    // answer-revealing test tooling is explicitly on (`?debug=1`). The production (Universe) caller
    // passes neither, so no crafted link can move the season boundary or re-attribute a score.
    const tierOptions = DEBUG && opts.regrade === 'season' ? { forced: true }
      : DEBUG && opts.regrade === 'legacy' ? { forced: false } : undefined;
    const TIERS = (Regrade ? Regrade.tiersForDate(dateKey, tierOptions) : TIER_FALLBACK)
      .map((t) => ({ ...t, playable: PLAYABLE_STREAMS.has(t.streamKey) }));
    const TIER_BY_ID = Object.fromEntries(TIERS.map((t) => [t.tier, t]));
    const TIER_BY_STREAM = Object.fromEntries(TIERS.map((t) => [t.streamKey, t]));

    // V3 dual-variant support. A tier may open more than one stream key: the Medium tier draws the
    // 20-cell `hard` board or the 24-cell `hell` board. In Daily the day's pre-determined mapping picks
    // one (see difficulty-regrade.js); in Free Play both are reachable, and the chosen variant is the
    // stream key itself, so its rules, its save, its stats and its history stay fully isolated.
    const FREE_PLAY_VARIANT_KEY = (tier) => `shapeshift-${tier}:freeplay:variant`;
    const dualTierFor = (streamKey) => {
      const tier = TIER_BY_STREAM[streamKey];
      return tier && tier.variants && tier.variants.length > 1 ? tier : null;
    };
    // Which variant a *fresh* free-play entry into a dual tier opens: the tier's rotation counter,
    // advanced each time so both boards are reached, unless a record already exists for one (resumed).
    function freePlayVariantTarget(tier) {
      const n = Number(store.read(FREE_PLAY_VARIANT_KEY(tier.tier))) || 0;
      return tier.variants[n % tier.variants.length];
    }
    function bumpFreePlayVariant(tier) {
      const n = Number(store.read(FREE_PLAY_VARIANT_KEY(tier.tier))) || 0;
      store.write(FREE_PLAY_VARIANT_KEY(tier.tier), String(n + 1));
    }
    // Resolve a level id to the stream key it opens *in the given mode*: Daily pins a dual tier to the
    // day's variant, Free Play may open either and resumes an existing record when there is one.
    function resolveStreamForMode(mode, id) {
      const base = resolveStream(id);
      if (mode !== 'freeplay') return base;
      const tier = id != null && TIER_BY_ID[id] ? TIER_BY_ID[id] : (base && TIER_BY_STREAM[base]);
      if (!tier || !tier.playable || !tier.variants || tier.variants.length < 2) return base;
      const existing = tier.variants.find((v) => sessions.has(`${'freeplay'}:${v}`) || readFreePlaySave(v));
      if (existing) return existing;
      const target = freePlayVariantTarget(tier);
      bumpFreePlayVariant(tier);
      return target;
    }
    // Resolve a level id to the stream key it opens: a tier id wins (the difficulty bar), else a raw
    // stream key (the catalogue hands one of those). Null means "not reachable on this day".
    const resolveStream = (id) => {
      if (id != null && TIER_BY_ID[id] && TIER_BY_ID[id].playable) return TIER_BY_ID[id].streamKey;
      if (id != null && PLAYABLE_STREAMS.has(id) && TIER_BY_STREAM[id]) return id;
      return null;
    };

    const sessions = new Map();
    // The mode is one player-wide preference, remembered across reloads: a free-play board opened
    // once comes back as a free-play board, not silently as the day's challenge. Default Daily.
    const storedMode = store.read(MODE_KEY);
    let currentMode = MODE_BY_ID[storedMode] ? storedMode : DEFAULT_MODE;
    // The entry point may hand the mount a level to open on — the Universe catalogue opens a level
    // straight from its own tile. Only a reachable level is honoured, so a stray id can never boot a
    // board that does not exist; anything else falls back to the default tier (the softest ranked
    // one, "Easy" — the 16-cell board from the season on). A dual tier resolves to the day's variant
    // in Daily and to a rotated, isolated variant in Free Play.
    const defaultStream = (TIER_BY_ID.easy || TIERS[0] || {}).streamKey || 'easy';
    let currentDifficulty = resolveStreamForMode(currentMode, opts.initialDifficulty) || defaultStream;
    // The live rule model of the active level. Rebound by `activateSession`, so every draw and every
    // render below always reads the geometry and the value domain of the level on screen.
    let S = MODEL.modelFor(currentDifficulty);
    // A record is one level *in one mode*, so Daily-Easy, FreePlay-Easy, Daily-Medium and
    // FreePlay-Medium are four independent records that can never read or overwrite each other.
    const sessionKey = (mode, difficulty) => `${mode}:${difficulty}`;
    // The live view of the active level. These are the *same* objects the session map holds, so
    // progress is never copied — it is simply the level's own record, shown while it is active.
    let game = null;
    let history = {};
    let foldGuideSeen = false;
    let viewsGuideSeen = false;
    let completionAnnounced = false;
    let toastTimer = null;
    let flightStop = null;
    let destroyed = false;

    /** Load one mode+level record (building it on first visit) and make it the live one. */
    function activateSession(mode, difficulty) {
      // Rebind the rule model first: `buildSession` resolves this record's board against it.
      S = MODEL.modelFor(difficulty);
      const key = sessionKey(mode, difficulty);
      if (!sessions.has(key)) {
        sessions.set(key, buildSession(mode, difficulty));
      }
      const session = sessions.get(key);
      currentMode = mode;
      currentDifficulty = difficulty;
      game = session.game;
      history = session.history;
      foldGuideSeen = session.foldGuideSeen;
      viewsGuideSeen = session.viewsGuideSeen;
      completionAnnounced = session.completionAnnounced;
      return session;
    }

    /** Flush the live record back into its own slot before leaving it, so nothing is lost. */
    function captureSession() {
      const session = sessions.get(sessionKey(currentMode, currentDifficulty));
      if (!session) return;
      if (game) persist(true);
      session.game = game;
      session.history = history;
      session.foldGuideSeen = foldGuideSeen;
      session.viewsGuideSeen = viewsGuideSeen;
      session.completionAnnounced = completionAnnounced;
    }

    activateSession(currentMode, currentDifficulty);

    // Cell geometry is read from the active model every time rather than cached, so a level switch
    // that swaps the board from 12 to 16 cells can never read a stale coordinate.
    const cellCenter = (id) => {
      const cell = S.CELLS.find((c) => c.id === id);
      return [cx(cell.col), cy(cell.row)];
    };

    const refs = { cells: {}, notes: {}, veins: [], wingFaces: [], ruleLines: [] };

    // Which added rule the player has tapped in the rail, or null for "show them all". Only one at
    // a time: the point of the focus is to make one relation legible against the rest, so the other
    // lines dim while its cells light up.
    let ruleFocus = null;

    /* ------------------------------ level copy ------------------------------ */

    /**
     * Everything the surface *says* about board size is derived from the active model, so switching
     * levels can never leave a sentence claiming the wrong wing size, fold constant, pair count or
     * cell count. Easy: wing 1..6, fold 7, 12 cells, six pairs, three-cell veins. Medium: wing 1..8,
     * fold 9, 16 cells, eight pairs, four-cell veins. Hard: wing 1..10, fold 11, 20 cells, ten pairs,
     * four-cell veins. Hell: wing 1..12, fold 13, 24 cells, twelve pairs, five-cell veins.
     */
    function levelCopy(model = S) {
      const n = model.WING_VALUES.length;
      const foldSum = model.FOLD_SUM;
      const cells = model.CELL_IDS.length;
      const pairs = model.MIRROR_PAIRS.length;
      const veinLen = Math.max(...model.VEINS.map((v) => v.cells.length));
      // Long (rule-bearing) veins per wing: Easy and Medium have two, Hard and Hell three.
      const veins = model.effectiveVeins().filter((v) => v.wing === 'left').length;
      const half = Math.floor(foldSum / 2);
      return { n, foldSum, cells, pairs, veinLen, veins, half, other: foldSum - half, digits: `1\u2013${n}` };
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
      // The soft halo the flight butterfly carries while it lifts off the board. A radial fall-off,
      // not a flat disc, so the light reads as a glow rather than a grey circle.
      const glow = el('radialGradient', { id: 'gradFlightGlow' });
      glow.appendChild(el('stop', { offset: '0%', 'stop-color': 'rgba(220,240,255,0.60)' }));
      glow.appendChild(el('stop', { offset: '45%', 'stop-color': 'rgba(150,195,255,0.30)' }));
      glow.appendChild(el('stop', { offset: '100%', 'stop-color': 'rgba(150,120,255,0)' }));
      defs.appendChild(glow);
      nodes.board.appendChild(defs);
    }

    function wingFaces(wing) {
      const grad = wing === 'left' ? 'grad-l' : 'grad-r';
      // The hindwing lobe is the one thing that grows with the wing: a 1..10 wing needs the deepest
      // lobe to hold L9/L10, a 1..8 wing the longer Medium lobe, a 1..6 wing keeps the silhouette it
      // shipped with.
      const hind = hindPathFor(S);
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
      // The seventh row and its fold seam: a five-row board keeps the shipped numbers, the six-row
      // Hell board stretches its abdomen and seam one row deeper, and the seven-row expert board one
      // row deeper again.
      const rows = S.CANVAS.rows;
      const deep = rows >= 6;
      const bottom = rows >= 7 ? 668 : deep ? 568 : 468;
      const bend = rows >= 7 ? 644 : deep ? 544 : 444;
      const segRows = rows >= 7 ? [236, 312, 388, 464, 540] : deep ? [236, 312, 388, 464] : [236, 312, 388];
      // abdomen: one tapered shape, no row lines, so it never reads as four fillable boxes
      g.appendChild(el('path', {
        class: 'body-abdomen',
        d: abdomenPath(bx, bottom, bend),
      }));
      for (const y of segRows) {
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
      g.appendChild(el('line', { class: 'fold-seam', x1: bx, y1: -92, x2: bx, y2: rows >= 7 ? 686 : deep ? 586 : 486 }));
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
      // One pencil mark per legal digit of the level: 1..6 on Easy, 1..8 on Medium, 1..10 on Hard,
      // 1..12 on Hell, 1..14 on the expert board. Up to eight digits keep the original three-column
      // grid (a 1..8 domain simply gains a third row inside the same box). A ten/twelve-value domain
      // switches to a four-column grid so it is a tidy block and the two-character "10" still fits; the
      // fourteen-value expert domain switches to a five-column grid so 1..14 is a tidy 5x3 block.
      const noteCount = S.WING_VALUES.length;
      const noteCols = noteCount >= 14 ? 5 : noteCount > 8 ? 4 : 3;
      for (let d = 1; d <= noteCount; d += 1) {
        const col = (d - 1) % noteCols;
        const row = Math.floor((d - 1) / noteCols);
        let nx;
        let ny;
        if (noteCols === 5) { nx = x + (col - 2) * 20; ny = y + (row - 1) * 22; } else if (noteCols === 4) { nx = x + col * 20 - 30; ny = y + row * 20 - 20; } else { nx = x + (col - 1) * 25; ny = y + (row - 1) * 21; }
        const t = el('text', { class: 'note', x: nx, y: ny, 'data-note': d });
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

    /**
     * The path one connector draws: a vertex per cell, pinned to that cell's *own* centre. The
     * vertex cells are the only thing stored on the node (`data-cells`); the coordinates are always
     * re-derived from them, so a connector can never hold a stale screen position - it follows the
     * cells wherever they are, in OPEN and in FOLD alike.
     */
    function ruleLineGeometry(node) {
      const ids = (node.getAttribute('data-cells') || '').split(' ').filter(Boolean);
      return ids.map((id, i) => {
        const [x, y] = cellCenter(id);
        return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
      }).join(' ');
    }

    /**
     * (Re)draw every connector from the live cell ids. Run when the layer is built and every time
     * the view changes, so the endpoints are recomputed on an OPEN/FOLD switch, a level switch or a
     * resize. The fold mapping itself is applied by the layer's own transform (see styles.css), the
     * *same* affine map the wing groups get, so the lines sweep with the cells and never detach.
     */
    function layoutRuleLines() {
      for (const node of refs.ruleLines || []) node.setAttribute('d', ruleLineGeometry(node));
    }

    /**
     * The added rule families as board lines: the V3 levels carry relations the wing/fold strokes do
     * not show (Rule D's cross-wing veins, and Rules E Balance / F Triad / G Equal Gap). Each line is
     * drawn from the live model's own anchors - the very coordinates the solver enforces - and tagged
     * with its rule id, so the rail can dim every line except the one the player is reading. Nothing
     * here reveals a value: a line only says which cells take part in which relation.
     */
    function extraRuleLayer() {
      const group = el('g', { class: 'extra-rule-layer deco' });
      const add = (ruleId, node) => {
        node.setAttribute('data-rule', ruleId);
        group.appendChild(node);
        refs.ruleLines.push(node);
      };
      const line = (ruleId, cls, ids) => {
        // Only the cell ids are recorded here; `layoutRuleLines` turns them into the path. A family
        // that owns several lines (Rule D's veins, Rule E's two bridges) records them all, so every
        // node of the relation is bound - not just the line's start.
        add(ruleId, el('path', { class: `rule-line ${cls}`, 'data-cells': ids.join(' ') }));
      };
      for (const vein of (typeof S.effectiveCrossVeins === 'function' ? S.effectiveCrossVeins() : [])) {
        line('D', 'rule-cross', vein.cells);
      }
      for (const rule of (typeof S.extraRules === 'function' ? S.extraRules() : [])) {
        if (rule.kind === 'balance') { for (const pair of rule.bridges) line(rule.id, 'rule-E', pair); }
        else if (rule.kind === 'triad') line(rule.id, 'rule-F', rule.triad);
        else if (rule.kind === 'gap') { for (const pair of rule.pairs) line(rule.id, 'rule-G', pair); }
      }
      layoutRuleLines();
      return group;
    }

    /**
     * Every added rule the active board actually enforces, as flat descriptors the rail and the
     * Rules panel share: id, short label, the cells it involves, a one-line description and a short
     * worked example built from the model's own anchors. Empty for a level whose whole rule set is
     * the wing/fold/rib core, which keeps the rail hidden there.
     */
    function activeRuleList() {
      // One entry per rule id: a family may own several lines on the board (Rule D draws one vein
      // per crossing stroke, Rule E two bridges), but the player reads it as a single rule, so the
      // cells are unioned and the worked example is taken from the first line.
      const byId = new Map();
      const push = (entry) => {
        const seen = byId.get(entry.id);
        if (seen) {
          for (const id of entry.cells) if (!seen.cells.includes(id)) seen.cells.push(id);
          return;
        }
        byId.set(entry.id, entry);
      };
      for (const vein of (typeof S.effectiveCrossVeins === 'function' ? S.effectiveCrossVeins() : [])) {
        push({
          id: 'D',
          label: 'Cross-wing',
          cells: vein.cells.slice(),
          desc: 'Each stroke that crosses the body is a vein: along it the digits must strictly rise or strictly fall.',
          sample: `follow ${vein.cells[0]} \u2192 ${vein.cells[vein.cells.length - 1]} without turning back`,
        });
      }
      for (const rule of (typeof S.extraRules === 'function' ? S.extraRules() : [])) {
        if (rule.kind === 'balance') {
          const [[a, b], [c, d]] = rule.bridges;
          push({
            id: rule.id,
            label: rule.label,
            cells: rule.cells.slice(),
            desc: 'Two bridges that are not mirror pairs carry the same digit sum.',
            sample: `${a} + ${b} = ${c} + ${d}`,
          });
        } else if (rule.kind === 'triad') {
          const [a, b, c] = rule.triad;
          push({
            id: rule.id,
            label: rule.label,
            cells: rule.cells.slice(),
            desc: 'Three cells in a run: the middle one is exactly the average of the two ends.',
            sample: `${a} + ${c} = 2 \u00d7 ${b}`,
          });
        } else if (rule.kind === 'gap') {
          const [[a, b], [c, d]] = rule.pairs;
          push({
            id: rule.id,
            label: rule.label,
            cells: rule.cells.slice(),
            desc: 'Two digit pairs share the same non-zero gap between their two digits.',
            sample: `|${a} \u2212 ${b}| = |${c} \u2212 ${d}| \u2260 0`,
          });
        }
      }
      return Array.from(byId.values());
    }

    /** Apply the rail's focus: light the chosen rule's cells, dim every other rule's lines. */
    function syncRuleFocus() {
      root.dataset.ruleFocus = ruleFocus || '';
      if (nodes.board) nodes.board.classList.toggle('rule-focusing', Boolean(ruleFocus));
      for (const line of refs.ruleLines || []) {
        line.classList.toggle('dimmed', Boolean(ruleFocus) && line.getAttribute('data-rule') !== ruleFocus);
      }
      if (nodes.rulesRail) {
        nodes.rulesRail.querySelectorAll('.rule-chip').forEach((chip) => {
          chip.setAttribute('aria-pressed', String(chip.dataset.rule === ruleFocus));
        });
      }
    }

    /**
     * The rail of added-rule chips above the board. Every rule the board enforces gets one chip; a
     * tap focuses it (and re-tap clears the focus), so a player can isolate one relation on a board
     * that carries up to four. Hidden entirely on a level with no added rules.
     */
    function renderRulesRail() {
      if (!nodes.rulesRail) return;
      const rules = activeRuleList();
      if (ruleFocus && !rules.some((r) => r.id === ruleFocus)) ruleFocus = null;
      nodes.rulesRail.innerHTML = rules.length
        ? `<span class="rules-rail-label">Extra rules</span>`
          + rules.map((r) => `<button type="button" class="rule-chip rule-chip-${r.id}"`
            + ` data-rule="${r.id}" aria-pressed="${ruleFocus === r.id}"`
            + ` title="${r.desc}">`
            + `<span class="rule-chip-tag" aria-hidden="true">${r.id}</span>${r.label}</button>`).join('')
        : '';
      nodes.rulesRail.hidden = rules.length === 0;
      syncRuleFocus();
    }

    /**
     * The Rules panel's added-rule section: every enforced rule named, explained and given a short
     * worked example from the model's own anchors. The contract is that no key restriction lives
     * only in the solver - if the board enforces it, the player can read it here.
     */
    function renderExtraRulesCopy() {
      if (!nodes.rulesExtra) return;
      const rules = activeRuleList();
      nodes.rulesExtra.innerHTML = rules.length
        ? `<h3>Added rules on this board</h3>`
          + rules.map((r) => `<p class="rules-extra-item" data-rule="${r.id}">`
            + `<b>${r.label} (${r.id})</b> \u2014 ${r.desc} `
            + `For example, <code>${r.sample}</code>.</p>`).join('')
        : '';
      nodes.rulesExtra.hidden = rules.length === 0;
    }

    function buildWingLayer(wing) {
      const group = el('g', { class: `wing wing-${wing}` });
      group.appendChild(wingVeins(wing));
      for (const cell of S.CELLS.filter((c) => c.role === 'cell' && c.wing === wing)) group.appendChild(buildCell(cell));
      return group;
    }

    function buildBoard() {
      // The frame follows the active level: a five-row board keeps the shipped viewBox, the six-row
      // Hell board gets a taller one so its bottom row is never clipped.
      nodes.board.setAttribute('viewBox', boardViewBox(S));
      buildDefs();
      const fills = el('g', { id: 'fillsLayer' });
      fills.appendChild(buildWingFill('left'));
      fills.appendChild(buildWingFill('right'));
      nodes.board.appendChild(fills);
      nodes.board.appendChild(buildBody());
      // The connectors sit above the wing fills and the body but *under* the cells, so a line is
      // never painted across a digit - the cell face masks the few pixels that would cross it - while
      // the long runs between the cells stay fully visible. They are inert (`deco`), so they never
      // take a click from a cell.
      nodes.board.appendChild(extraRuleLayer());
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

    /**
     * The calendar day the current challenge rolls over to, named in English so it matches the rest
     * of the copy. `dateKey` is already an Asia/Tokyo day key (the one authority on "today"), so the
     * next day is one UTC step from it — no local clock, no timezone guesswork.
     */
    function nextDailyLabel(dateKey) {
      const parts = String(dateKey || '').split('-').map(Number);
      if (parts.length !== 3 || !parts[0]) return 'tomorrow';
      const next = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + 1));
      return next.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    }

    function renderHeader() {
      // The date chip is the day's challenge in Daily and a mode badge in Free Play: a free-play
      // board is not tied to a date, so showing one there would be a lie.
      if (currentMode === 'freeplay') {
        if (nodes.dateKeyLabel) nodes.dateKeyLabel.textContent = 'Mode';
        nodes.dateLabel.textContent = 'Free Play';
      } else {
        if (nodes.dateKeyLabel) nodes.dateKeyLabel.textContent = 'Today';
        nodes.dateLabel.textContent = game ? game.dateKey : dateKey;
      }
      nodes.timerLabel.textContent = game ? fmtTime(game.elapsedMs) : '00:00';
      // The level is the one the player is on, not a property of the board: it comes from the level
      // bar, so it stays right even at the instant a switch is in flight. When the day has no tier
      // for the stream (a legacy layout opened on the new expert board, say) the stream's own
      // shipped label is used, so the header never invents a name.
      const headerTier = TIER_BY_STREAM[currentDifficulty];
      nodes.difficultyLabel.textContent = headerTier ? headerTier.label
        : (Regrade ? Regrade.legacyLabelForStreamKey(currentDifficulty) : currentDifficulty);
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
      // The rail's focus, resolved once: the cells of the one rule the player is reading light up so
      // a long cross-board line is legible as its endpoints.
      const focus = ruleFocus ? activeRuleList().find((r) => r.id === ruleFocus) : null;
      const focusCells = focus ? new Set(focus.cells) : null;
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
        g.classList.toggle('rule-focus', Boolean(focusCells && focusCells.has(id)));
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
      // Re-derive every connector from its cell ids on the switch, so the endpoints are rebuilt for
      // the view the player is entering rather than kept from the one they left.
      layoutRuleLines();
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

      // More pairs need a wider card grid than six, so the workspace stays readable on every
      // viewport (see `.pairs-8` / `.pairs-10` / `.pairs-12` in styles.css). The grid columns stay a
      // CSS concern; the app only says how many pairs the active level has.
      const pairCount = S.MIRROR_PAIRS.length;
      nodes.foldPairs.classList.toggle('pairs-8', pairCount > 6 && pairCount < 10);
      nodes.foldPairs.classList.toggle('pairs-10', pairCount >= 10 && pairCount < 12);
      nodes.foldPairs.classList.toggle('pairs-12', pairCount >= 12);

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
      // A board can be filled completely and still be wrong (a broken cross-wing vein on the 28-cell
      // board, or an added E/F/G line). That used to be a dead end: no completion, no message. Say it
      // plainly, point at the flagged cells and offer the Check Board action, so a full board is
      // never silent. Since conflicts() now covers every rule family, "full but not complete" always
      // has at least one flagged cell behind this count.
      const full = p.filled === p.total;
      const stuck = full && !game.completed;
      if (nodes.stuckBanner) {
        nodes.stuckBanner.classList.toggle('show', stuck);
        if (stuck) {
          if (nodes.stuckTitle) nodes.stuckTitle.textContent = 'Not solved yet';
          if (nodes.stuckSub) nodes.stuckSub.textContent = `${p.conflicts} cell${p.conflicts === 1 ? '' : 's'} break a rule. Tap Check Board to see which.`;
        }
      }
      if (game.completed) {
        // The banner says the board is done — never the answer, never an internal id. The finished
        // board stays exactly as the player left it, so it can be studied. Daily promises the next
        // calendar day; free play has no such clock, so it points at the New Puzzle control instead.
        if (nodes.doneTitle) nodes.doneTitle.textContent = currentMode === 'freeplay' ? 'Completed' : 'Completed Today';
        nodes.doneSub.textContent = currentMode === 'freeplay'
          ? 'Free Play solved. Start a new puzzle whenever you like.'
          : `Next puzzle ${nextDailyLabel(game.dateKey)} at 00:00 Japan Time.`;
      }
    }

    /**
     * Re-run the rule check on demand and make the offending cells obvious: repaint them from
     * conflicts() and pulse them once. Returns the number of flagged cells so a caller (and the
     * browser test) can assert on it. Reveals no value and never edits the board.
     */
    function checkBoard() {
      const bad = GS.conflicts(game);
      renderCells();
      renderStatus();
      if (nodes.board) {
        nodes.board.classList.remove('shift-flagging');
        // Force a reflow so the pulse restarts even when the button is pressed twice in a row.
        void nodes.board.offsetWidth;
        nodes.board.classList.add('shift-flagging');
        window.setTimeout(() => nodes.board.classList.remove('shift-flagging'), 1400);
      }
      return bad.size;
    }

    /**
     * Paint the level bar: four level buttons, all four shipped and live, so no level is locked any
     * more. A lock (native `disabled` plus `aria-disabled`, and a `Soon` tag) would still be drawn
     * for any level the list marks unplayable, so the mechanism stays honest if a future level is
     * added ahead of its maths. The bar only redraws on mount and on a level change, never on every
     * entry, so typing never churns the control under the player's finger.
     */
    function renderDifficultySwitch() {
      if (!nodes.difficultySwitch) return;
      nodes.difficultySwitch.innerHTML = TIERS.map((level) => {
        const active = level.streamKey === currentDifficulty;
        const soon = level.playable ? '' : ' <span class="difficulty-soon" aria-hidden="true">Soon</span>';
        return `<button type="button"`
          + ` class="difficulty-option${active ? ' active' : ''}${level.playable ? '' : ' locked'}${level.beginner ? ' beginner' : ''}"`
          + ` data-difficulty="${level.tier}"`
          + ` aria-pressed="${active}"`
          + (level.playable ? '' : ' aria-disabled="true" disabled')
          + ` title="${level.playable ? `Play ${level.label}` : `${level.label} - coming soon`}">`
          + `${level.label}${soon}</button>`;
      }).join('');
    }

    /**
     * Paint the compact mode switch: Daily Challenge and Free Play, the live one marked. It sits on
     * the same row as the level bar and never grows it into a card, so it costs the Discord short
     * landscape panel almost nothing. Only redrawn on mount and on a mode change, never on a
     * keystroke, so the control never churns under the player's finger. The same call also shows the
     * New Puzzle control (free play only) and rewrites the one-line mode reminder.
     */
    function renderModeSwitch() {
      if (nodes.modeSwitch) {
        nodes.modeSwitch.innerHTML = MODES.map((m) => {
          const active = m.id === currentMode;
          const badge = m.badge ? ` <span class="mode-badge" aria-hidden="true">${m.badge}</span>` : '';
          return `<button type="button"`
            + ` class="mode-option${active ? ' active' : ''}"`
            + ` data-mode="${m.id}"`
            + ` aria-pressed="${active}"`
            + ` title="${m.label}">${m.label}${badge}</button>`;
        }).join('');
      }
      // New Puzzle only means something where puzzles are drawn on demand, so it appears with free
      // play and is hidden (taking no space) in Daily.
      if (nodes.newPuzzleBtn) nodes.newPuzzleBtn.hidden = currentMode !== 'freeplay';
      if (nodes.dailyReminder) {
        nodes.dailyReminder.textContent = currentMode === 'freeplay'
          ? 'Free Play \u00b7 Unlimited puzzles'
          : 'Daily Challenge \u00b7 New puzzle every day';
      }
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
      // A ten-value board needs the tighter pencil-mark grid and type the CSS keys off this class; the
      // fourteen-value expert board needs it tighter still.
      root.classList.toggle('ten-value', c.n >= 10);
      root.classList.toggle('fourteen-value', c.n >= 14);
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
      setText(nodes.rulesVeinP, `Each wing has ${c.veins} long veins of ${c.veinLen} cells. Reading along a vein the digits must strictly increase or strictly decrease \u2014 they may not repeat and may not turn back. The direction is not fixed in advance.`);
      // Easy has two tautological two-cell strokes; Medium's and Hard's ribs are all four cells, so
      // nothing in those wings is decoration. Saying so keeps the panel honest for the level on
      // screen.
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
      // The added-rule section of the Rules panel is rebuilt from the live model, so a level that
      // carries E/F/G (or the cross-wing veins) always explains them - never solver-only.
      renderExtraRulesCopy();
    }

    function renderAll() {
      renderHeader();
      renderCells();
      renderFold();
      renderViewsGuide();
      renderRulesRail();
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
      // Each mode saves under its own key, so a board can never land in the other mode's slot, nor
      // in another level's: the four records never meet.
      if (currentMode === 'freeplay') {
        writeFreePlaySave();
        return;
      }
      store.write(saveKeyFor(currentDifficulty), JSON.stringify({ ...GS.toSave(game), savedAt: now }));
    }

    /**
     * The one-shot completion path. Records the day's result the first time the board is finished by
     * real play, then fires the celebration — the signature flight, the win cue and the result card.
     * Every later act on the same finished board is a no-op: the flag is per level, so a restore, a
     * reload, a step away and back, or a second look at the solved board never records or celebrates
     * twice. Leaving the finished state (Restart, or Undo) re-arms it, so a genuine re-solve tells
     * the story again.
     */
    function maybeFinish() {
      if (!game) return;
      if (!game.completed) { completionAnnounced = false; return; }
      if (completionAnnounced) return;
      completionAnnounced = true;
      const session = sessions.get(sessionKey(currentMode, currentDifficulty));
      if (session) session.completionAnnounced = true;
      if (currentMode === 'freeplay') {
        // Free play keeps its own tally and touches nothing else: no daily history, no ranked or
        // classic record, no multiplayer path. The board that is now solved has already been added
        // to the recent list when it was drawn, so it will not be handed back to this player next.
        persist(true);
        recordFreePlayCompletion(currentDifficulty, game.elapsedMs);
        renderStatus();
        celebrate();
        return;
      }
      history = GS.recordCompletion(history, {
        dateKey: game.dateKey,
        difficulty: game.difficulty,
        ruleVersion: game.ruleVersion,
        elapsedMs: game.elapsedMs,
        completedAt: game.completedAt || Date.now(),
      });
      store.write(historyKeyFor(currentDifficulty), JSON.stringify(history));
      renderStatus();
      celebrate();
    }

    /** The win moment: the butterfly flight plays, and the melody carries it when sound is on. */
    function celebrate() {
      playCompletionFlight();
      sound.play('win');
    }

    /**
     * One operation, one cue. Sound is keyed off the transition the game state actually recorded, so
     * it can never fire for an action that changed nothing: a rejected clue, an out-of-domain digit
     * and a Notes toggle all stay quiet. A digit that lands a valid mirror pair plays the bright pair
     * cue instead of the plain keystroke, and a digit that conflicts plays the soft error tone — never
     * both, and never a success tone on a wrong entry.
     */
    function announceAction(action) {
      if (!action || !sound.enabled) return;
      if (action.type === 'value') {
        const bad = GS.conflicts(game);
        if (action.id && bad.has(action.id)) { sound.play('error'); return; }
        if (action.id && pairSatisfied(action.id)) { sound.play('pair'); return; }
        sound.play('digit');
        return;
      }
      if (action.type === 'note') { sound.play('digit'); return; }
      // erase / undo / restart change the board without a single-cell keystroke; they stay silent.
    }

    /** True when `id` and its mirror partner now both hold digits summing to the fold constant. */
    function pairSatisfied(id) {
      if (!S.mirrorOf) return false;
      const mirror = S.mirrorOf(id);
      if (!mirror || mirror === id) return false;
      const a = game.values[id];
      const b = game.values[mirror];
      return a != null && b != null && a + b === S.FOLD_SUM;
    }

    function act(fn) {
      // `lastAction` is a fresh object every time the state actually changes and is left untouched by
      // a no-op, so identity is the honest "did this operation do anything" signal for the sound.
      const prevAction = game ? game.lastAction : null;
      fn();
      renderAll();
      persist(true);
      // Was this the move that finished the board? If so the celebration, which plays the win cue,
      // owns the sound; otherwise the action gets its own single cue.
      const finishedNow = Boolean(game && game.completed && !completionAnnounced);
      const action = game && game.lastAction !== prevAction ? game.lastAction : null;
      maybeFinish();
      if (!finishedNow) announceAction(action);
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
    function switchDifficulty(id) {
      // The bar hands a tier id; the catalogue/test handle may hand a stream key. Both resolve to
      // the one stream key that level is stored under, so switching never rewrites any record. In
      // Free Play a dual tier (Medium) may open either variant; Daily pins the day's own.
      const target = resolveStreamForMode(currentMode, id);
      if (!target || target === currentDifficulty) {
        return;
      }
      // Leaving a level tears down anything its win moment had on screen, so a flight or a result
      // card never bleeds into the board being entered.
      stopFlight();
      if (nodes.completeModal) nodes.completeModal.classList.remove('show');
      closeConfirm();
      captureSession();
      const previous = currentDifficulty;
      activateSession(currentMode, target);
      if (!game) {
        // A record with no resolvable puzzle must never leave the surface without a board.
        activateSession(currentMode, previous);
        toast(currentMode === 'freeplay'
          ? 'Could not build a free play puzzle just now. Please try again.'
          : 'That level has no puzzle for today.');
        return;
      }
      // The levels are physically different butterflies: Easy is 12 cells (wing 1..6, fold 7),
      // Medium 16 (wing 1..8, fold 9), Hard 20 (wing 1..10, fold 11). So a switch rebuilds the board
      // geometry, the pencil-mark grid, the number pad and the copy against the new model — while
      // the same mounted surface, the same listeners and the same per-record saves are kept, so the
      // record left behind is intact, and the record entered resumes exactly where it was in this
      // same mode.
      rebuildBoard();
      buildNumpad();
      renderCopy();
      renderAll();
      renderDifficultySwitch();
      renderModeSwitch();
    }

    /**
     * Move the one mounted board between Daily Challenge and Free Play without leaving Shape Shift.
     * The level is untouched, so the butterfly geometry does not change and nothing needs rebuilding:
     * the record being left is flushed into its own save, the target mode's own record (its board,
     * notes, timer and completion state) becomes live, and the same surface redraws for it. Daily and
     * free play therefore never see or overwrite each other's board, timer or results.
     */
    function switchMode(mode) {
      if (!MODE_BY_ID[mode] || mode === currentMode) return;
      const previous = currentMode;
      // A dual tier may open a different variant in Free Play than it does in Daily, and the two
      // variants are physically different boards, so the geometry is re-checked across the switch.
      const currentTier = TIER_BY_STREAM[currentDifficulty];
      const target = resolveStreamForMode(mode, currentTier ? currentTier.tier : currentDifficulty) || currentDifficulty;
      const geometryChanged = MODEL.modelFor(target) !== S;
      stopFlight();
      if (nodes.completeModal) nodes.completeModal.classList.remove('show');
      closeConfirm();
      captureSession();
      store.write(MODE_KEY, mode);
      activateSession(mode, target);
      if (!game) {
        // A mode with no resolvable board (an exhausted free-play draw) rolls straight back.
        store.write(MODE_KEY, previous);
        activateSession(previous, currentDifficulty);
        renderModeSwitch();
        toast(mode === 'freeplay'
          ? 'Could not build a free play puzzle just now. Please try again.'
          : 'That mode has no puzzle for today.');
        return;
      }
      if (geometryChanged) {
        rebuildBoard();
        buildNumpad();
      }
      renderCopy();
      renderAll();
      renderDifficultySwitch();
      renderModeSwitch();
    }

    /**
     * A pure predicate: is a fresh draw allowed right now? Generation is synchronous and bounded, so
     * the only thing left to absorb is a double click, and the short interval does that. It must not
     * *consume* the window itself - opening the New Puzzle confirmation spends no draw, and a player
     * who cancels and taps again straight away would otherwise be refused for no reason. The window
     * is claimed in `startNewPuzzle`, the one place that actually generates.
     */
    let lastGenerateAt = 0;
    function canDrawNow() {
      return Date.now() - lastGenerateAt >= FREE_PLAY_MIN_INTERVAL;
    }

    /**
     * Draw and start a fresh free-play board on the current level, replacing whatever board is live.
     * Generation is synchronous and bounded, so nothing here can interleave; `canDrawNow` gates the
     * draw itself and claims the floor, and the modal is dismissed in the same breath so a
     * result card can never float over the new board. Used by New Puzzle (after its confirmation)
     * and by the result card's Next Puzzle — both start a brand-new puzzle without leaving Shape
     * Shift and without waiting for a calendar day. Daily is untouched: this only runs in free play.
     */
    function startNewPuzzle() {
      if (currentMode !== 'freeplay') return;
      if (!canDrawNow()) return;
      const puzzle = generateFreePlayPuzzle(currentDifficulty);
      if (!puzzle) {
        // Never serve a puzzle that did not pass the gate; offer a retry instead.
        toast('Could not build a fresh puzzle just now. Please try again.');
        return;
      }
      stopFlight();
      if (nodes.completeModal) nodes.completeModal.classList.remove('show');
      const session = sessions.get(sessionKey(currentMode, currentDifficulty));
      const nextGame = GS.createGame(puzzle);
      const firstEditable = S.CELL_IDS.find((id) => !GS.isGiven(nextGame, id)) || S.CELL_IDS[0];
      GS.selectCell(nextGame, firstEditable);
      if (session) {
        session.puzzle = puzzle;
        session.game = nextGame;
        session.history = {};
        session.completionAnnounced = false;
      }
      game = nextGame;
      history = {};
      completionAnnounced = false;
      lastGenerateAt = Date.now();
      persist(true);
      renderAll();
    }

    /**
     * The New Puzzle control. A finished or brand-new board is replaced straight away; a board that
     * is still in progress asks first, so the player never loses work to a stray tap.
     */
    function requestNewPuzzle() {
      if (currentMode !== 'freeplay') return;
      // Opening the guard spends no draw, so it never trips the floor; only the draw below does,
      // through `startNewPuzzle`. A cancel-and-retry therefore always re-opens the confirmation.
      if (game && !game.completed) { openConfirm(); return; }
      startNewPuzzle();
    }

    /** The result card's Next Puzzle: an immediate fresh board, never a wait for a day. */
    function playAgain() {
      if (currentMode !== 'freeplay') {
        if (nodes.completeModal) nodes.completeModal.classList.remove('show');
        return;
      }
      startNewPuzzle();
    }

    function openConfirm() {
      if (nodes.confirmModal) nodes.confirmModal.classList.add('show');
    }
    function closeConfirm() {
      if (nodes.confirmModal) nodes.confirmModal.classList.remove('show');
    }

    /** Re-draw the butterfly from scratch for the active model (used only when the level changes). */
    function rebuildBoard() {
      nodes.board.innerHTML = '';
      refs.cells = {};
      refs.notes = {};
      refs.veins = [];
      refs.wingFaces = [];
      refs.ruleLines = [];
      buildBoard();
    }

    function buildNumpad() {
      const pad = nodes.numpad;
      pad.innerHTML = '';
      // An 8-value level gets a wider 4-column pad, a 10-value level a 5-column pad, the 12-value
      // Hell level a 6-column pad and the 14-value expert level a 7-column pad, so 1..N still fills
      // clean rows and the Erase key spans the full width underneath either way (see `.pad-8` /
      // `.pad-10` / `.pad-12` / `.pad-14` in styles.css). Easy's six values keep the original three
      // columns.
      const values = S.WING_VALUES.length;
      pad.classList.toggle('pad-8', values > 6 && values < 10);
      pad.classList.toggle('pad-10', values >= 10 && values < 12);
      pad.classList.toggle('pad-12', values >= 12 && values < 14);
      pad.classList.toggle('pad-14', values >= 14);
      // One key per legal digit of the level: 1..6 on Easy, 1..8 on Medium, 1..10 on Hard, 1..12 on
      // Hell, 1..14 on the expert board. A two-digit key (10, 11, 12, 13, 14) is a single control
      // labelled with the whole value - clicking it enters that value, never "1" then "0".
      for (let d = 1; d <= values; d += 1) {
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
      // Only a real switch makes a sound: clicking the view already showing changes nothing, so it
      // stays silent, the same rule the entry cues follow.
      const changed = Boolean(game) && game.foldView !== view;
      GS.setFoldView(game, view);
      if (changed) sound.play('fold');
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
      // Digit keys follow the level's own domain: 1..6 on Easy, 1..8 on Medium, 1..10 on Hard. `0`
      // maps to the value ten so the whole domain is reachable without a second key per digit; on a
      // level that has no ten the key simply does nothing.
      if (/^[0-9]$/.test(event.key)) {
        const digit = event.key === '0' ? S.WING_VALUES.length : Number(event.key);
        if (digit <= S.WING_VALUES.length) {
          event.preventDefault();
          act(() => GS.input(game, digit));
          return;
        }
      }
      if (event.key === 'Backspace' || event.key === 'Delete') { event.preventDefault(); act(() => GS.erase(game)); return; }
      if (event.key.toLowerCase() === 'n') { act(() => GS.setMode(game, game.mode === 'notes' ? 'value' : 'notes')); return; }
      if (event.key.toLowerCase() === 'f') { setFoldView(game.foldView === 'fold' ? 'open' : 'fold'); return; }
      if (event.key === 'Escape') {
        nodes.rulesModal.classList.remove('show');
        if (nodes.completeModal) nodes.completeModal.classList.remove('show');
        closeConfirm();
      }
    }

    // A hidden tab must not keep sounding, and must not keep animating off screen either.
    function onHidePersist() {
      if (document.hidden) { persist(true); sound.stopAll(); }
    }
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
      // A *layered* hint: the first tap gives the idea only — the rule that fixes a cell and the
      // cells that justify it — and only a second tap on the exact same deduction fills the value
      // in. The idea is never the whole answer, so a hint teaches before it reveals. The staged
      // deduction is recomputed against the live board every tap, so a stale one that no longer
      // matches simply re-stages instead of filling a value the board no longer forces.
      let stagedHint = null;
      nodes.hintBtn.addEventListener('click', () => {
        const h = GS.hint(game);
        if (!h) { toast('No hint available: there is no unique deduction from here.'); return; }
        const c = levelCopy();
        const names = {
          A: `a wing already uses ${c.digits}`,
          B: `the fold sums to ${c.foldSum}`,
          C: `a vein must keep rising or falling`,
          D: `a shared cross-wing vein must keep rising or falling`,
          unique: 'only one answer fits',
        };
        const same = Boolean(stagedHint) && stagedHint.cell === h.cell && stagedHint.value === h.value;
        // Highlight where the reasoning applies (the cell, and through the board its wing or its
        // fold partner) before any value appears.
        selectCell(h.cell);
        if (same) {
          stagedHint = null;
          act(() => GS.input(game, h.value));
          toast(`<span class="rule">${names[h.rule] || h.rule}</span> \u2014 filled in.`, true);
          return;
        }
        stagedHint = { cell: h.cell, value: h.value };
        toast(`<span class="rule">${names[h.rule] || h.rule}</span> \u2014 ${h.detail}. <span class="rule">Tap Hint again to fill it.</span>`, true);
      });

      nodes.rulesBtn.addEventListener('click', () => nodes.rulesModal.classList.add('show'));
      nodes.rulesClose.addEventListener('click', () => nodes.rulesModal.classList.remove('show'));
      nodes.rulesModal.addEventListener('click', (event) => { if (event.target === nodes.rulesModal) nodes.rulesModal.classList.remove('show'); });

      // The one switch for the whole player, not one per level. Its label is the visible state and
      // `aria-pressed` carries it to a screen reader; the choice is written to storage on every flip
      // and read back on the next mount, so it survives a reload and a level change.
      if (nodes.soundBtn) {
        const syncSoundButton = () => {
          const on = sound.enabled;
          nodes.soundBtn.textContent = on ? 'Sound On' : 'Sound Off';
          nodes.soundBtn.setAttribute('aria-pressed', String(on));
          nodes.soundBtn.classList.toggle('muted', !on);
        };
        nodes.soundBtn.addEventListener('click', () => { sound.setEnabled(!sound.enabled); syncSoundButton(); });
        syncSoundButton();
      }

      // The result card's only exit. In the Universe it steps up to the Shape catalogue, the same way
      // the "Back to Shape" control does; in the standalone demo it simply closes the card.
      if (nodes.completeBack) {
        nodes.completeBack.addEventListener('click', () => {
          if (nodes.completeModal) nodes.completeModal.classList.remove('show');
          if (typeof opts.onBack === 'function') opts.onBack();
        });
      }

      // One delegated listener for the whole mount, like the difficulty bar: the mode buttons carry
      // their own refusal for a level that has no Free Play puzzle ready.
      if (nodes.modeSwitch) {
        nodes.modeSwitch.addEventListener('click', (event) => {
          const button = event.target.closest('.mode-option');
          if (!button || button.disabled) return;
          switchMode(button.dataset.mode);
        });
      }
      if (nodes.newPuzzleBtn) nodes.newPuzzleBtn.addEventListener('click', () => requestNewPuzzle());

      // Free Play's own exit from the result card: another puzzle at once, no trip through the
      // catalogue and no wait for tomorrow.
      if (nodes.completePlayAgain) nodes.completePlayAgain.addEventListener('click', () => playAgain());

      // The light guard before New Puzzle throws away an unfinished free play board.
      if (nodes.confirmCancel) nodes.confirmCancel.addEventListener('click', () => closeConfirm());
      if (nodes.confirmAccept) nodes.confirmAccept.addEventListener('click', () => { closeConfirm(); startNewPuzzle(); });
      if (nodes.confirmModal) nodes.confirmModal.addEventListener('click', (event) => { if (event.target === nodes.confirmModal) closeConfirm(); });

      // Check Board: the deliberate second look at a full-but-wrong board. It repaints the flagged
      // cells and pulses them, so a player who missed a cross-wing vein or an added E/F/G line can
      // see exactly which cells to re-examine. It never reveals a value and never changes the board.
      if (nodes.checkBoardBtn) nodes.checkBoardBtn.addEventListener('click', () => checkBoard());

      // One delegated listener for the rail's whole lifetime. A tap focuses a rule's line and lights
      // its cells; tapping the same chip again clears the focus. It never edits the board.
      if (nodes.rulesRail) {
        nodes.rulesRail.addEventListener('click', (event) => {
          const chip = event.target.closest('.rule-chip');
          if (!chip) return;
          ruleFocus = ruleFocus === chip.dataset.rule ? null : chip.dataset.rule;
          syncRuleFocus();
          renderCells();
        });
      }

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

    /* ------------------------------ completion flight ------------------------------ */

    /** True when the player asked the system to keep motion to a minimum. */
    function prefersReducedMotion() {
      return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    /** The result card: the level, the real time, and the two exits — the daily line or Free Play stats. */
    function showCompleteModal() {
      if (!nodes.completeModal) return;
      const level = TIER_BY_STREAM[currentDifficulty]
        ? TIER_BY_STREAM[currentDifficulty].label
        : (Regrade ? Regrade.legacyLabelForStreamKey(currentDifficulty) : currentDifficulty);
      if (nodes.completeDifficulty) nodes.completeDifficulty.textContent = level;
      if (nodes.completeTime) nodes.completeTime.textContent = `Time ${fmtTime(game ? game.elapsedMs : 0)}`;
      const freePlay = currentMode === 'freeplay';
      // Free Play keeps no daily line and always offers another draw on the spot; the Daily card
      // keeps the Tokyo-midnight notice and no Next Puzzle, because tomorrow is the next puzzle.
      if (nodes.completeSolved) nodes.completeSolved.textContent = freePlay ? 'Free Play Completed' : "You solved today's challenge!";
      if (nodes.completeNext) nodes.completeNext.hidden = freePlay;
      if (nodes.completeEta) nodes.completeEta.hidden = freePlay;
      if (nodes.completeStats) {
        nodes.completeStats.hidden = !freePlay;
        if (freePlay) {
          const stats = readFreePlayStats(currentDifficulty);
          const parts = [`${stats.completed} completed`];
          if (stats.bestMs != null) parts.push(`Best ${fmtTime(stats.bestMs)}`);
          nodes.completeStats.textContent = parts.join(' \u00b7 ');
        }
      }
      if (nodes.completePlayAgain) nodes.completePlayAgain.hidden = !freePlay;
      nodes.completeModal.classList.add('show');
      if (nodes.completeBack && nodes.completeBack.focus) nodes.completeBack.focus();
    }

    /** The full butterfly the flight carries: the same geometry and colours as the board it left. */
    function flightButterflyMarkup() {
      const hind = hindPathFor(S);
      const bx = BODY_X;
      const deep = S.CANVAS.rows >= 6;
      const bodyBottom = deep ? 568 : 468;
      const bodyBend = deep ? 544 : 444;
      return `
        <svg class="flight-svg" viewBox="${boardViewBox(S)}" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
          <defs>
            <linearGradient id="flightGradL" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="rgba(56,225,255,0.92)"></stop>
              <stop offset="70%" stop-color="rgba(96,140,255,0.74)"></stop>
              <stop offset="100%" stop-color="rgba(150,110,255,0.56)"></stop>
            </linearGradient>
            <linearGradient id="flightGradR" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="rgba(168,121,255,0.90)"></stop>
              <stop offset="70%" stop-color="rgba(96,160,255,0.74)"></stop>
              <stop offset="100%" stop-color="rgba(56,225,255,0.56)"></stop>
            </linearGradient>
            <radialGradient id="flightGradBody" cx="50%" cy="28%" r="82%">
              <stop offset="0%" stop-color="rgba(232,216,255,0.99)"></stop>
              <stop offset="100%" stop-color="rgba(126,150,255,0.94)"></stop>
            </radialGradient>
          </defs>
          <g class="flight-wing-left">
            <path class="flight-face" fill="url(#flightGradL)" d="${LEFT_PATH_FORE}"></path>
            <path class="flight-face" fill="url(#flightGradL)" d="${hind}"></path>
          </g>
          <g class="flight-wing-right">
            <g transform="translate(${2 * bx} 0) scale(-1 1)">
              <path class="flight-face" fill="url(#flightGradR)" d="${LEFT_PATH_FORE}"></path>
              <path class="flight-face" fill="url(#flightGradR)" d="${hind}"></path>
            </g>
          </g>
          <g class="flight-body-group">
            <path class="flight-abdomen" fill="url(#flightGradBody)" d="${abdomenPath(bx, bodyBottom, bodyBend)}"></path>
            <path class="flight-thorax" fill="url(#flightGradBody)" d="M ${bx} 60 C ${bx + 28} 60, ${bx + 37} 92, ${bx + 35} 124 C ${bx + 33} 150, ${bx + 20} 160, ${bx} 160 C ${bx - 20} 160, ${bx - 33} 150, ${bx - 35} 124 C ${bx - 37} 92, ${bx - 28} 60, ${bx} 60 Z"></path>
            <circle class="flight-head" fill="url(#flightGradBody)" cx="${bx}" cy="38" r="15"></circle>
            <path class="flight-antenna" d="M ${bx - 8} 28 C ${bx - 38} -6, ${bx - 62} -40, ${bx - 94} -74" fill="none" stroke="rgba(226,214,255,0.92)" stroke-width="4" stroke-linecap="round"></path>
            <path class="flight-antenna" d="M ${bx + 8} 28 C ${bx + 38} -6, ${bx + 62} -40, ${bx + 94} -74" fill="none" stroke="rgba(226,214,255,0.92)" stroke-width="4" stroke-linecap="round"></path>
          </g>
        </svg>`;
    }

    function buildFlightLayer() {
      const layerEl = document.createElement('div');
      layerEl.className = 'shift-flight-layer';
      layerEl.setAttribute('aria-hidden', 'true');

      const converge = document.createElement('div');
      converge.className = 'shift-flight-converge';
      layerEl.appendChild(converge);

      const canvas = document.createElement('canvas');
      canvas.className = 'shift-flight-particles';
      layerEl.appendChild(canvas);

      const butterfly = document.createElement('div');
      butterfly.className = 'shift-flight-butterfly';
      butterfly.innerHTML = flightButterflyMarkup();
      layerEl.appendChild(butterfly);

      return {
        root: layerEl,
        converge,
        canvas,
        butterfly,
        wingLeft: butterfly.querySelector('.flight-wing-left'),
        wingRight: butterfly.querySelector('.flight-wing-right'),
      };
    }

    /** Light the board's own veins in sequence — the butterfly waking on the board it just filled. */
    function awakenBoard(reduce) {
      const touched = [];
      if (!nodes.board || reduce) return touched;
      const lastId = game && game.lastAction && game.lastAction.type === 'value' ? game.lastAction.id : null;
      if (lastId && refs.cells[lastId]) { refs.cells[lastId].classList.add('flight-last'); touched.push(refs.cells[lastId]); }
      nodes.board.classList.add('is-awakening');
      (refs.veins || []).forEach((vein, i) => { vein.style.animationDelay = `${i * 70}ms`; touched.push(vein); });
      return touched;
    }

    /** Undo everything the flight added to the board, so a switch or a teardown leaves it clean. */
    function clearAwaken(touched) {
      if (nodes.board) nodes.board.classList.remove('is-awakening');
      for (const node of touched || []) {
        node.classList.remove('flight-last');
        if (node.style) node.style.animationDelay = '';
      }
    }

    /** A few drifting light motes for the flight; the cap keeps it sparkle, never confetti. */
    function runParticles(canvas, startDelay, duration) {
      const context2d = canvas.getContext('2d');
      if (!context2d) return () => {};
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth || 420;
      const h = canvas.clientHeight || 420;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      context2d.scale(dpr, dpr);
      const parts = [];
      let raf = 0;
      let t0 = 0;
      let stopped = false;
      const spawn = () => {
        parts.push({
          x: w / 2 + (Math.random() - 0.5) * w * 0.55,
          y: h / 2 + (Math.random() - 0.5) * h * 0.45,
          vx: (Math.random() - 0.5) * 0.35,
          vy: -0.25 - Math.random() * 0.5,
          r: 0.9 + Math.random() * 2.1,
          life: 1,
          decay: 0.008 + Math.random() * 0.01,
        });
      };
      const frame = (ts) => {
        if (stopped) return;
        if (!t0) t0 = ts;
        const elapsed = ts - t0;
        if (elapsed >= startDelay && parts.length < 18 && Math.random() < 0.55) spawn();
        context2d.clearRect(0, 0, w, h);
        for (const p of parts) {
          p.x += p.vx; p.y += p.vy; p.life -= p.decay;
          if (p.life <= 0) continue;
          context2d.globalAlpha = Math.max(0, p.life) * 0.75;
          context2d.beginPath();
          context2d.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          context2d.fillStyle = 'rgba(205,228,255,1)';
          context2d.fill();
        }
        context2d.globalAlpha = 1;
        for (let i = parts.length - 1; i >= 0; i -= 1) if (parts[i].life <= 0) parts.splice(i, 1);
        if (elapsed < startDelay + duration + 420) raf = requestAnimationFrame(frame);
        else context2d.clearRect(0, 0, w, h);
      };
      raf = requestAnimationFrame(frame);
      return () => { stopped = true; if (raf) cancelAnimationFrame(raf); };
    }

    /** Stop and dismantle whatever flight is in progress. Safe to call when nothing is playing. */
    function stopFlight() {
      if (!flightStop) return;
      const stop = flightStop;
      flightStop = null;
      try { stop(); } catch (err) { /* teardown must never throw */ }
    }

    /**
     * Butterfly Awakening & Flight. Four beats over ~2.9s — the board's veins wake and light gathers
     * at the centre, the butterfly opens and flaps, it lifts off and swoops toward the player through
     * perspective and scale while the wings keep beating, then it dissolves into light and the result
     * card arrives. Every moving part is one declarative Web Animations API timeline on an SVG layer,
     * so teardown is just cancelling it. Reduced motion collapses the whole thing to one short glow
     * and hands straight over to the card.
     */
    function playCompletionFlight() {
      stopFlight();
      const wrapEl = nodes.board && nodes.board.closest ? nodes.board.closest('.board-wrap') : null;
      if (!wrapEl) { showCompleteModal(); return; }

      const reduce = prefersReducedMotion();
      const layer = buildFlightLayer();
      root.classList.add('is-flighting');
      wrapEl.appendChild(layer.root);

      const anims = [];
      const timers = [];
      const wa = (node, keyframes, options) => {
        if (!node || !node.animate) return null;
        const anim = node.animate(keyframes, options);
        anims.push(anim);
        return anim;
      };
      let rafStop = null;
      let touched = [];
      // The card arrives when the ride ends, and the layer is retired in the same breath so nothing
      // is left hovering over the board (and `is-flighting` stops holding the board-wrap open).
      const finish = () => { showCompleteModal(); stopFlight(); };

      if (reduce) {
        wa(layer.butterfly, [
          { opacity: 0, transform: 'scale(0.94)' },
          { opacity: 1, transform: 'scale(1)', offset: 0.45 },
          { opacity: 1, transform: 'scale(1)', offset: 0.72 },
          { opacity: 0, transform: 'scale(1.04)' },
        ], { duration: FLIGHT_REDUCED, easing: 'ease-out', fill: 'both' });
        timers.push(setTimeout(finish, FLIGHT_REDUCED));
      } else {
        touched = awakenBoard(false);

        wa(layer.converge, [
          { opacity: 0, transform: 'translate(-50%, -50%) scale(0.45)' },
          { opacity: 0.9, transform: 'translate(-50%, -50%) scale(1.05)', offset: 0.45 },
          { opacity: 0.45, transform: 'translate(-50%, -50%) scale(1.28)', offset: 0.72 },
          { opacity: 0, transform: 'translate(-50%, -50%) scale(1.5)' },
        ], { duration: FLIGHT.awaken + FLIGHT.unfold, easing: 'ease-out', fill: 'both' });

        // One continuous timeline: gather, open, swoop toward the viewer, dissolve. The curve leans
        // up and away before it comes back down and in, so the path never reads as a straight lift.
        // The scale tops out where the butterfly still fits the board's own frame — it fills the
        // stage and dissolves rather than growing into a hard edge.
        wa(layer.butterfly, [
          { opacity: 0, transform: 'translate3d(0, 0, 0) scale(0.36) rotateY(0deg) rotateZ(0deg)', offset: 0 },
          { opacity: 0.5, transform: 'translate3d(0, 3%, -60px) scale(0.52) rotateY(0deg) rotateZ(0deg)', offset: 0.13, easing: 'ease-out' },
          { opacity: 1, transform: 'translate3d(0, 0, 0) scale(0.82) rotateY(0deg) rotateZ(0deg)', offset: 0.41, easing: 'ease-out' },
          { transform: 'translate3d(7%, -6%, 90px) scale(1.02) rotateY(-12deg) rotateZ(-4deg)', offset: 0.56, easing: 'ease-in-out' },
          { transform: 'translate3d(-6%, -2%, 170px) scale(1.24) rotateY(9deg) rotateZ(5deg)', offset: 0.7, easing: 'ease-in-out' },
          { opacity: 1, transform: 'translate3d(3%, 6%, 260px) scale(1.48) rotateY(-5deg) rotateZ(-3deg)', offset: 0.82, easing: 'ease-in' },
          { opacity: 0.4, transform: 'translate3d(-3%, -4%, 330px) scale(1.66) rotateY(20deg) rotateZ(3deg)', offset: 0.92, easing: 'ease-in' },
          { opacity: 0, transform: 'translate3d(-9%, -18%, 420px) scale(1.9) rotateY(46deg) rotateZ(6deg)', offset: 1 },
        ], { duration: FLIGHT_TOTAL, easing: 'linear', fill: 'both' });

        // Wings beat for the whole ride: a real flap about the body axis, not a wobble of the whole
        // image. The right wing runs a touch off-phase so the two never beat in perfect lockstep.
        const flap = { transform: ['scaleX(1)', 'scaleX(0.42)', 'scaleX(1)'] };
        wa(layer.wingLeft, flap, { duration: 440, iterations: Math.max(1, Math.round(FLIGHT_TOTAL / 440)), easing: 'ease-in-out' });
        wa(layer.wingRight, flap, { duration: 470, iterations: Math.max(1, Math.round(FLIGHT_TOTAL / 470)), easing: 'ease-in-out' });

        rafStop = runParticles(layer.canvas, FLIGHT.awaken + FLIGHT.unfold, FLIGHT.flight + FLIGHT.dissolve);
        timers.push(setTimeout(finish, FLIGHT_TOTAL));
      }

      flightStop = () => {
        for (const anim of anims) { try { anim.cancel(); } catch (err) { /* already gone */ } }
        if (rafStop) rafStop();
        for (const id of timers) clearTimeout(id);
        clearAwaken(touched);
        if (layer.root.parentNode) layer.root.parentNode.removeChild(layer.root);
        root.classList.remove('is-flighting');
      };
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
    renderModeSwitch();
    wire();

    if (!game) {
      toast('No puzzle could be resolved for today.');
    } else {
      // The level's saved position and its starting selection were restored when its session was
      // built, so boot only has to honour the one presentation option it was given.
      if (opts.fold === true) game.foldView = 'fold';

      renderAll();
      // A freshly drawn free-play board is only recoverable if its clues are on disk, and the first
      // autosave is five seconds out. Write it once here so a reload a moment later resumes the very
      // same board instead of silently drawing a new one.
      persist(true);
      startClock();
    }

    // Exposed so the browser acceptance test can assert on the same state the UI renders.
    window.__shapeShift = {
      engine: E,
      game: () => game,
      history: () => history,
      // `difficulty()` is the permanent stream key the record is stored under; `tier()` is the
      // addressed display level the player is reading. They differ from the season on, and the
      // regrade's whole promise is that no record is keyed by the tier.
      difficulty: () => currentDifficulty,
      tier: () => (TIER_BY_STREAM[currentDifficulty] ? TIER_BY_STREAM[currentDifficulty].tier : null),
      tiers: () => TIERS.map((t) => ({ tier: t.tier, streamKey: t.streamKey, label: t.label, playable: t.playable, ranking: t.ranking, beginner: t.beginner })),
      regradeActive: () => Boolean(Regrade && Regrade.isRegradeActive(dateKey, tierOptions)),
      regradeReport: () => (Regrade ? Regrade.dataProtectionReport() : null),
      // The added-rule surface, so acceptance can assert the board exposes exactly the rules it
      // enforces and that focusing one lights the right cells and dims the rest.
      rules: () => activeRuleList().map((r) => ({ id: r.id, label: r.label, sample: r.sample, cells: r.cells.slice() })),
      ruleFocus: () => ruleFocus,
      setRuleFocus: (id) => { ruleFocus = id || null; syncRuleFocus(); renderCells(); },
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
        checkBoard: () => checkBoard(),
      },
      // Follows the active level, so a test can always ask for the board on screen right now.
      get puzzle() {
        const session = sessions.get(sessionKey(currentMode, currentDifficulty));
        return session ? session.puzzle : null;
      },
      mode: () => currentMode,
      setMode: (m) => switchMode(m),
      newPuzzle: () => requestNewPuzzle(),
      forceNewPuzzle: () => startNewPuzzle(),
      confirmVisible: () => Boolean(nodes.confirmModal && nodes.confirmModal.classList.contains('show')),
      freePlayStats: (d) => readFreePlayStats(d || currentDifficulty),
      saveNow: () => persist(true),
      // The game-feel surface this round adds, exposed on the same handle so acceptance can assert on
      // the very state the UI renders: the sound switch, the result card and whether a flight is up.
      sound: {
        enabled: () => sound.enabled,
        setEnabled: (value) => sound.setEnabled(value),
        available: () => sound.available(),
      },
      completeModalVisible: () => Boolean(nodes.completeModal && nodes.completeModal.classList.contains('show')),
      flightActive: () => Boolean(flightStop),
    };

    return {
      root,
      isVisible,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        persist(true);
        // Tear the game-feel layer down completely: no animation left running, no sound context left
        // alive, so leaving Shape Shift can never keep playing into Classic or another view.
        stopFlight();
        sound.close();
        if (clockId) clearInterval(clockId);
        if (saveId) clearInterval(saveId);
        if (toastTimer) clearTimeout(toastTimer);
        document.removeEventListener('keydown', onDocumentKeydown);
        window.removeEventListener('beforeunload', onUnload);
        document.removeEventListener('visibilitychange', onHidePersist);
        if (window.__shapeShift && window.__shapeShift.engine === E) delete window.__shapeShift;
        root.classList.remove('shiftshift-app', 'debug', 'fold-view', 'is-flighting');
        root.innerHTML = '';
      },
    };
  }

  window.ShapeShiftUI = { mount };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { mount };
  }
})();
