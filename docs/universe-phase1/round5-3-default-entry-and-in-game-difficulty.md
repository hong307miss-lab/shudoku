# Kali's Sudoku — Round 5.3 delivery : default entry fix + in-game Shape Shift difficulty switch

Round 5.3 fixes the one thing a returning player noticed first — a fresh visit to the site could open
straight onto the old **Classic board** instead of the three-series **Universe** home — and adds a
**difficulty switch inside the butterfly game page** (`Easy | Medium | Hard | Hell`), where only Easy
is playable and the three levels above it are honestly disabled.

It is a **local-only** change: nothing is pushed, nothing is deployed, and no Railway variable,
Discord Portal setting, Kali's Playground file, Classic rule or OAuth path was touched. No
Medium / Hard / Hell ruleset was written.

- Base commit at start: `a9b8efd` (HEAD, local ahead of `origin/main`).
- Goal met: a fresh visit opens on the Universe, a plain refresh restores the legal page, and the
  butterfly carries a four-level switch whose three future levels are disabled, inert and named.

## 1. Root cause : why a fresh visit could open onto the Classic board

The launch decision in [startApp()](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu/app.js#L4003-L4080)
resumed the stored `gameMode` **unconditionally** whenever one existed:

```js
// before this round
const resumableMode = state.runtime.activitySession === "new"
  || isVvipRoomsDeepLink()
  || hasPendingRoomAction
  ? null
  : storedMode;          // <- on the open web this branch always won
```

`state.runtime.activitySession === "new"` only ever becomes true **inside a Discord Activity**. On the
open web it is never `"new"`, so the only way that gate could hold `storedMode` back was `?rooms=vvip`
or a pending room action. Everything else — including a brand-new tab and a first-ever visit — fell
through to `activateGameMode(storedMode)`, which starts the Classic board immediately.

So the bug was not in the deep links or the lobby markup; it was that **the open web had no signal at
all for "the player opened the game" versus "the player continued it"**. The stored mode is resume
data, and it was being read as an instruction. A player whose browser still held
`discord-sudoku-game-mode-v1 = "single"` from last week therefore saw the 9×9 board on the very first
frame of a brand-new visit.

The only other anti-flash mechanism, `body.discord-pending`, hides the board until
`revealDiscordActivitySurface()` runs, but it is removed **before** `startApp()` — so by the time the
wrong mode had been decided and the launch had settled, the board was the only thing left to show.

## 2. The fix and the entry / deep-link contract

One new bit of state answers the open-web half of the question. It lives in **sessionStorage**, which
is exactly the store that separates the two cases: it survives a refresh and every in-app page jump
(the Lobby → VIP Room → back trip is three real documents) but is empty in a brand-new tab or a
freshly launched Activity.

```js
const APP_SESSION_STORAGE_KEY = "discord-sudoku-app-session-v1";   // sessionStorage

function hasLiveAppSession() { return readSessionValue(APP_SESSION_STORAGE_KEY) === "live"; }
function markAppSessionLive() { writeSessionValue(APP_SESSION_STORAGE_KEY, "live"); }
```

[startApp()](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu/app.js#L4003-L4080) now
reads the marker **before** it writes it, so the first document of a context is treated as an opening
and every later document as a continuation:

```js
const isContinuation = hasLiveAppSession();
markAppSessionLive();
...
const resumableMode = state.runtime.activitySession === "new"
  || isVvipRoomsDeepLink()
  || hasPendingRoomAction
  || !isContinuation          // <- the new gate: a first visit is not a continuation
  ? null
  : storedMode;
```

Nothing else moved. The marker is never cleared (it describes the browsing context, never the
player's round), Solo / Ranked saves are untouched, and the stored `gameMode` is still cleared by
`shouldPromptModeSelectionOnLaunch()` on a fresh launch exactly as before — so the *next* refresh has
no mode to resume and correctly lands on the Universe again.

| Situation | Result | Owning rule |
| --- | --- | --- |
| New visit to `/` (even with a stored mode) | **Universe** root | `!isContinuation` → `openUniverseHome()` |
| Plain refresh of an open-web document | resumes the **legal current page** | `isContinuation` + whatever mode is stored |
| New Discord Activity | **Universe** root | `activitySession === "new"` |
| Refresh inside an Activity that is continuing | resumes the legal current page | `activitySession === "continuing"` |
| Shape → Easy → **Back to Shape** | **Shape catalogue** | `closeShapeShiftView()` with no landing |
| Shape → Easy → **Back to Universe** | **three-series root** | `closeShapeShiftView(openUniverseHome)` |
| Old Classic Lobby deep link (`index.html` as a Lobby document) | Lobby view, unchanged | document contract, untouched |
| Old VIP / VVIP deep links (`player-b.html?view=vip[&rooms=vvip]`) | VIP Room / dream rooms, unchanged | `isVvipRoomsDeepLink()` etc., untouched |
| `?rooms=vvip` explicit entry | dream rooms over a live board | `isVvipRoomsDeepLink()` branch, untouched |
| OAuth continuing / valid room invitation | existing recovery rules | `getCrossPageRoomContextOnLaunch()` / pending action, untouched |
| Solo / Ranked save | kept byte-for-byte | nothing in this round reads or writes those keys |

The first-visible-screen claim is verified in a **real engine**, frame by frame, not from the settled
DOM: a first-paint probe samples which surface is painted until the app is settled and asserts the
Universe is the first surface and the Classic board is **never** surfaced for a single frame. See
§7 (`launch-contract`).

## 3. Shape Shift : the in-game difficulty switch

In [ui/app.js](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu/shape-sudoku/shape-shift-easy/ui/app.js#L43-L48)
the four levels are one table, and `playable` is the single source of truth:

```js
const DIFFICULTIES = [
  { id: 'easy',   label: 'Easy',   playable: true  },
  { id: 'medium', label: 'Medium', playable: false },
  { id: 'hard',   label: 'Hard',   playable: false },
  { id: 'hell',   label: 'Hell',   playable: false },
];
```

The bar renders at the top of the game page, next to OPEN / FOLD, from one template slot
(`.difficulty-bar > .difficulty-switch#difficultySwitch`). Each option is a real `<button>`; the three
unplayable ones are `disabled` + `aria-disabled="true"` and carry a small **Soon** badge, so the
roadmap is visible but nothing undeveloped can be started:

| Level | State | Can start? |
| --- | --- | --- |
| Easy | `active`, `aria-pressed="true"` | ✅ plays today's daily butterfly |
| Medium | `disabled`, `aria-disabled="true"`, **Soon** | ❌ no click path |
| Hard | `disabled`, `aria-disabled="true"`, **Soon** | ❌ no click path |
| Hell | `disabled`, `aria-disabled="true"`, **Soon** | ❌ no click path |

No Easy puzzle is ever relabelled, and no placeholder puzzle is generated for a level that has no
ruleset — the disabled levels simply have no board.

Screenshots:

- Desktop in-game switch: [ingame-09-difficulty-switch.png](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu/screenshots/shape-shift-integration/ingame-09-difficulty-switch.png)
  (1226×560, shows both step-out controls, the switch and an intact board / keypad).
- Prototype switch: [difficulty-switch.png](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu/screenshots/shape-shift-easy-ui/difficulty-switch.png)
- Phone wrap (no horizontal scroll): [phone-360x800-full.png](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu/screenshots/shape-shift-easy-ui/phone-360x800-full.png)

## 4. Disabled states : how they were verified

- **Per viewport (all five required sizes):** every option — including the disabled three — is
  hit-tested and asserted on screen with no horizontal overflow. A disabled control must still lay
  out and be reachable, it just does nothing.
- **A real click on a disabled level changes nothing:** the selected level, the board, the puzzle id
  and the four storage keys are captured before and after clicking Medium / Hard / Hell; all four must
  be identical and **no** `shapeshift-medium:*` / `shapeshift-hard:*` / `shapeshift-hell:*` key may
  appear.
- **The direct entry point is gated too:** `actions.setDifficulty('hard')` is refused, so the bar is
  not the only guard — the switch function itself checks `playable`.

The tests deliberately do **not** claim Medium / Hard / Hell are playable. They assert the opposite:
that the three are present, named, disabled and inert.

## 5. Storage isolation and the design for future levels

Each level owns three private keys, so switching can never read, overwrite or clear another level's
board, timer or results:

```js
const saveKeyFor       = (difficulty) => `shapeshift-${difficulty}:save`;
const historyKeyFor    = (difficulty) => `shapeshift-${difficulty}:history`;
const foldGuideKeyFor  = (difficulty) => `shapeshift-${difficulty}:fold-guide`;
```

Easy deliberately keeps the exact legacy keys (`shapeshift-easy:save`, `shapeshift-easy:history`) so a
save written before this round is read unchanged.

Inside a **single mount**, the live level is a `sessions` map plus two functions — no component is
ever re-mounted and no listener is ever re-registered when the level changes:

```js
sessions.set(difficulty, buildSession(difficulty));  // one session per level: puzzle, game, history, foldGuide
activateSession(difficulty);   // point the live view (`game`, `history`, `foldGuideSeen`) at that level
captureSession();              // persist the outgoing level and keep its objects in the map
```

`switchDifficulty(difficulty)` is the one entry point. It refuses a level that is not `playable`;
otherwise it captures the outgoing level, activates (or lazily builds) the target level's own daily
puzzle, and re-renders — so when a future level becomes playable the whole path already exists:

1. the outgoing level is saved (`captureSession()` → `persist(true)`);
2. the target level's **own** daily puzzle is built for the same day (`buildSession` → `puzzleFor(dateKey, difficulty)`);
3. a target level with an unfinished save continues from it (`applySave`, which itself refuses a save
   from another day or another rule version);
4. switching back restores that level's board, notes, timer and completion straight from its session;
5. the player never leaves Shape Shift and never re-walks the Shape directory;
6. the bar is rendered by one function and the listener is attached once (event delegation), so a
   switch can neither duplicate the mount nor double-register a handler;
7. puzzle ids, `ruleVersion` and storage namespaces are per-level by construction.

The switch never touches Classic: it does not read or write `state.gameMode`, never creates or joins a
room, and never starts an OAuth round-trip.

## 6. Player-visible clean-up

The Shape Shift detail pane used to print an internal bookkeeping table — `STATUS`, `RULE VERSION`,
`PLANNED MODES`, `REQUIREMENTS`. It is now cleared in
[renderUniverseVariantDetail()](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu/app.js#L2234-L2244)
(`innerHTML = ""` + `hidden = true`), so a player reads only the title, the short butterfly
introduction, the level list, the way in, and the way back. The Easy card no longer repeats the long
description the pane above already carries; it says what the pane does not:

```js
copy: isPlayable ? "Play today's daily butterfly." : "Not available yet."
```

This is a minimum, layout-only trim. No accepted visual style was redesigned.

## 7. Tests and results

### Full unit / policy suite

```
node --test
  337 tests, 337 pass, 0 fail
```

### Browser integration suites (real engine, WebKit)

| Script | Result | Notes |
| --- | --- | --- |
| [universe-navigation-acceptance.cjs](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu/universe-navigation-acceptance.cjs) | **188 / 188** | +8 new `launch-contract` checks |
| [universe-shape-shift-acceptance.cjs](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu/universe-shape-shift-acceptance.cjs) | **160 / 160** | +6 new `in-game-difficulty` checks |
| [browser-acceptance.cjs](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu/shape-sudoku/shape-shift-easy/ui/browser-acceptance.cjs) | **256 / 256** | +28 new difficulty checks (bar, inertness, namespaces, per-viewport) |

New coverage added this round:

- **`launch-contract`** (universe-navigation-acceptance.cjs) — a **frame-by-frame first-paint probe**
  seeds a stored `gameMode` before the very first document of a fresh context, then asserts the first
  painted surface is the Universe and the Classic board is never the surface for even one frame; a
  plain refresh is asserted to keep the player on the legal page. A stored `coop` mode is asserted not
  to open the room pane either. This is the requirement "verify the first visible screen, not only the
  final DOM".
- **`in-game-difficulty`** (universe-shape-shift-acceptance.cjs) — the switch inside the game page, the
  two step-out controls, and that **Back to Universe** lands on the three-series root while
  **Back to Shape** lands on the catalogue.
- **`difficulty`** + per-viewport bar checks (browser-acceptance.cjs) — bar labels, active/disabled
  states, inert clicks, namespace isolation, and hittability of all four options at each viewport.

The `launch-contract` suite immediately caught a real defect while it was being written: the
**Back to Universe** button was rendered but its click listener had never been attached. Fixed in
[ui/app.js](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu/shape-sudoku/shape-shift-easy/ui/app.js#L951-L953).

### Viewports exercised by the suites

1440×900, 1280×720, 1226×560, 1000×520, 390×844, 360×800. The five required sizes
(**1440×900, 1226×560, 1000×520, 390×844, 360×800**) are all covered by the layout suite, which checks
no horizontal overflow and reachability of every control — including the new difficulty options — at
each one.

### Regression scope checked

- Classic Solo / Ranked / Co-op / Versus navigation — `nav-classic-modes`, `room-seat-guard`.
- Multiplayer Lobby / Theme Rooms doors — `nav-classic`, `activity-nav`, deep links.
- Discord first screen — `activity-nav`, `discord-sim`.
- Existing Shape Shift entry / exit / FOLD / OPEN / Notes / Undo / Erase / Hint — `shape-shift-*`,
  `interaction`, `fold/*`, `geometry`.
- Storage isolation — `state-isolation` (Classic keys byte-for-byte unchanged; no Classic mode chosen
  by browsing Shape).

## 8. Files added / changed

Changed (tracked):

| File | Change |
| --- | --- |
| [app.js](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu/app.js) | launch-contract gate (`APP_SESSION_STORAGE_KEY`, `hasLiveAppSession`, `markAppSessionLive`); `onUniverse` mount option; `closeShapeShiftView(landing)`; variant-detail metadata cleared; Easy card copy trimmed |
| [app.shape-shift-integration.test.js](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu/app.shape-shift-integration.test.js) | assertions updated for the two-intent mount handover and the `landing` teardown |
| [shape-shift-easy/ui/app.js](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu/shape-sudoku/shape-shift-easy/ui/app.js) | difficulty table + bar, `sessions` map, `switchDifficulty`, per-level storage keys, `Back to Shape` / `Back to Universe` controls |
| [shape-shift-easy/ui/styles.css](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu/shape-sudoku/shape-shift-easy/ui/styles.css) | `.difficulty-*` bar and `.shift-nav` styling + compact/phone media rules |
| [shape-shift-easy/ui/browser-acceptance.cjs](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu/shape-sudoku/shape-shift-easy/ui/browser-acceptance.cjs) | `difficulty` suite + per-viewport option hit-tests |
| [shape-shift-easy/reports/browser-acceptance.json](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu/shape-sudoku/shape-shift-easy/reports/browser-acceptance.json) / [.md](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu/shape-sudoku/shape-shift-easy/reports/browser-acceptance.md) | regenerated by the run |
| [universe-navigation-acceptance.cjs](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu/universe-navigation-acceptance.cjs) | `seedStorage` + first-paint probe + `launch-contract` suite |
| [universe-shape-shift-acceptance.cjs](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu/universe-shape-shift-acceptance.cjs) | `in-game-difficulty` suite |

Added: this report.

Screenshot artifacts (untracked, regenerated by the runs): `screenshots/shape-shift-integration/`,
`screenshots/shape-shift-easy-ui/`, `screenshots/universe-navigation/`.

## 9. Acceptance checklist

Entry navigation:

- [x] Root address, fresh open → **Universe**.
- [x] Plain refresh → correctly restores the legal current page.
- [x] New Discord session → **Universe**.
- [x] Shape → Easy → Back → **Shape**.
- [x] Shape → Easy → **Universe**.
- [x] Old Classic Lobby deep link still opens the Lobby.
- [x] VIP / VVIP entries still work.
- [x] No old-board first-frame flash (asserted frame by frame).

Difficulty switch:

- [x] Easy is playable.
- [x] Medium / Hard / Hell cannot be entered.
- [x] The options are visible and operable on desktop, Discord landscape and phone.
- [x] The daily puzzle does not change when the bar is touched.
- [x] Easy progress survives a refresh.
- [x] OPEN / FOLD, Notes, Undo, Erase, Hint still work.
- [x] An independent test covers future multi-level save switching without claiming the undeveloped
      levels are playable.

## 10. Boundary

Local development, testing and commit only. **Not pushed, not deployed.** Railway, the Discord Portal,
Kali's Playground, the Classic game rules and the OAuth flow were not modified, and no Medium / Hard /
Hell ruleset was started.
