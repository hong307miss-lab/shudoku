# Kali's Sudoku — Round 5.2 delivery : Universe navigation ownership + FOLD as a working view

Round 5.2 settles **who owns navigation** in the Sudoku Universe (Universe / Classic / Shape /
Dimension), moves the Classic-only Lobby and Theme Rooms doors back inside the Classic series, and
turns Shape Shift's **FOLD** from a decorative wing fold into a view a player can actually work in.

It is a **local-only** change: nothing is pushed, nothing is deployed, and no Railway variable,
Discord Portal setting or Kali's Playground file was touched.

- Base commit at start: `57ff393` (HEAD), local ahead of `origin/main` (`e8cae1a`).
- Goal met: the root shows the three series and nothing else; Lobby / Theme Rooms appear **only** on
  the Classic series page; Shape and Dimension can no longer walk into the Classic lobby; FOLD edits
  the same cells as the board.

## 1. Navigation root cause and the original trigger chain

The Universe home overlay (Round 5) reused one header — the `.universe-arena-bar` — as a single
shared surface for every series page. Its `.universe-arena-nav` was **never conditioned on the
current series**, so it was painted on every page of the overlay:

1. `.universe-arena-nav` was `display: flex` in [styles.css](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu/styles.css) with no visibility rule of its own.
2. The two links it held — `Lobby / 大厅` (`./index.html`) and `Theme Rooms / 主题房间`
   (`./player-b.html?view=vip&rooms=vvip`) — are **Classic-only destinations**.
3. `renderUniverseHome()` therefore rendered those two doors on the **root**, on the **Shape** series
   page and on the **Dimension** series page alike. A player browsing Shape or Dimension could click
   straight into the Classic Lobby or the VIP theme rooms — the precise "cross-series entry into the
   Classic lobby" the round forbids.
4. The bar also carried a leftover `Home` button (`data-universe-action="home"`) that was permanently
   `hidden` in the markup but still a real, stale control in every entry document — a dead control
   the brief rules out.
5. Because navigation state was spread across the overlay and Classic's own `state.gameMode`, a
   "Home" step and a series step were not clearly owned by one place.

## 2. Final navigation structure

One nav state owns the whole overlay, and it is deliberately separate from the game:

```js
universeNav = { view: "series" | "cards" | "variant" | "room", seriesId: null, variantId: null }
```

It never writes `state.gameMode`, `state.sessions` or `state.roomId`. The only Universe path that
touches the game is Classic's `choose-mode`, which goes through `applyGameModeSelection(mode)`.

| Level | Pane | Shows |
| --- | --- | --- |
| Root | `#universe-series-pane` | brand only + **Classic / Shape / Dimension** (no Home, no Classic Lobby, no Theme Rooms) |
| Classic | `#universe-catalog-pane` `#universe-variant-grid` | Solo / Ranked / Co-op / Versus + the **Lobby** and **Theme Rooms** doors + **Back** |
| Shape | `#universe-catalog-pane` `#universe-variant-grid` | Shape Shift (playable) + Shape Echo / Shape Path / Irregular Regions / Snowflake / Diamond / Star / Maze / Honeycomb (Coming Soon) + **Back** |
| Shape Shift | `#universe-variant-pane` `#universe-variant-difficulties` | Easy (playable) / Medium / Hard / Hell (disabled) + **Back** |
| Dimension | `#universe-catalog-pane` `#universe-variant-grid` | Voxel / Projection / Hollow / Cube / Hyper / Quantum, all still disabled + **Back** |
| Back | `#universe-home-back-button` | steps one level up, label tracks the level (`Back to Classic`, …) |

- The Classic rooms nav is shown by exactly one condition:
  `universeArenaNav.hidden = !(view === "cards" && universeNav.seriesId === "classic")`
  ([app.js](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu/app.js#L2335)). Because the whole `<nav>` is `hidden`, its two links leave the **tab order and the
  accessibility tree** together — they are not merely painted over.
- The `Home` button is gone from all three entry documents. `data-universe-action="home"` survives
  only as an unreached fallback branch for any older document
  ([app.js](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu/app.js#L2491-L2499)).
- The `Back` label is derived from real page state (`getSeriesShortName`), never from Classic's
  `gameMode`, so a Shape page can never read "Back to Classic".

## 3. Lobby / Theme Rooms compatibility handling

Nothing was deleted. Lobby and Theme Rooms are still fully reachable — **from Classic**:

- `Lobby / 大厅` → `./index.html`; `Theme Rooms / 主题房间` → `./player-b.html?view=vip&rooms=vvip`.
- Old deep links still resolve to the Classic surface, not to an error: `index.html` = Lobby,
  `player-b.html?view=vip` = VIP Room, `player-b.html?view=vip&rooms=vvip` = VIP Room with the
  Theme Rooms view open. `normalizeActivityViewFromLocation()` still only *raises* the view inside an
  Activity and never downgrades it.
- Inside a Discord Activity the same two doors swap the current document's view in place
  (`switchPageView`), so the resolved SDK session, the socket and a live room survive — no full-page
  jump.
- Preserved as before: OAuth state, valid room invites, multiplayer room binding, Ranked timing,
  Solo save, VVIP themes, Exit-room logic.

## 4. Cross-series live-room safety

A player standing in a live Classic multiplayer room may browse Shape or Dimension, but never
silently:

- `hasActiveMultiplayerRoom()` = `isRoomMultiplayerMode() && Boolean(state.roomId)`.
- Clicking a **non-Classic** series while that is true opens `#series-switch-guard` —
  a question with two named outcomes: `Continue current room`
  (`[data-series-switch-guard="continue"]`) and `Leave room and switch`
  (`[data-series-switch-guard="leave"]`).
- **Continue** closes the guard and changes nothing — the seat, the room binding and the round are
  untouched.
- **Leave** is the only path that releases the seat, and it does so through the server:
  `leaveCurrentRoom()` (the single `room:leave` emitter) resolves **on the ack**, and only then
  `clearMultiplayerRoomBinding()` runs and the pending series switch is executed.
- The guard is a question, not a silent exit: while it is open the series pane is still the current
  page (`nav-series-root` stays true in the acceptance suite).

## 5. FOLD as a working view, and the maths/state isolation

FOLD is no longer a folded read-out; it is a second **view of the same puzzle**.

- Every mirror pair is now a card of **real cells**: `.fold-slot[data-cell]` buttons. Clicking a slot
  calls the same `selectCell(cell)` the board uses, so the board lights up both the selected cell and
  its mirror partner.
- Because a folded slot **is** its cell, the number pad, the keyboard, Notes, Erase and Undo all act
  on it unchanged and land on the board — one input path, one game state, one timer, one Undo, one
  save. There is no second engine.
- The workspace states the maths honestly: each pair card shows its two cells and `= 7`, and an
  unfilled cell reads "not filled yet" (no digit, no dot that could be mistaken for one). The read-out
  only ever restates what the player has entered — it never reveals an answer.
- A one-off "How FOLD works" note explains the pairing (left and right at the same spot form a pair;
  every pair sums to 7) and is remember-once (`shapeshift-easy:fold-guide`), recallable at any time
  via **How FOLD works**, and dismissible via **Got it**. It is a note inside the workspace, never a
  dialog that covers the cells it describes.
- OPEN and FOLD share the same game object and the same storage; switching between them changes only
  the view, so the same puzzle, the same entries and the same Undo history appear on both sides.

## 6. Modified and added files

Modified (tracked):

| File | Change |
| --- | --- |
| `app.js` | `universeNav` ownership, `renderUniverseHome` arena-nav condition, `getSeriesShortName`, `hasActiveMultiplayerRoom` + `openSeriesSwitchGuard` / `ensureSeriesSwitchGuard` / `closeSeriesSwitchGuard`, `setAppShellInert` / `syncAppShellInert`, guarded `open-series` branch |
| `index.html` | arena nav → `aria-label="Classic rooms"` + `hidden`, dead `Home` button removed |
| `lobby-b.html` | same arena-nav change |
| `player-b.html` | same arena-nav change |
| `styles.css` | `.universe-arena-nav[hidden] { display: none }` so the whole nav leaves the tab order, not just the pill |
| `variant-registry.js` | Shape catalogue re-ordered so the playable Shape Shift leads; Shape Echo / Shape Path added as planned catalogue entries; new `var-echo` icon |
| `app.phase-e.universe.test.js` | 3 new source guard-rails (arena nav条件 / guard question / leave-before-switch order) + Shape ordering and entry-document assertions |
| `shape-sudoku/shape-shift-easy/ui/app.js` | FOLD rebuilt: `renderFoldPair` + `.fold-slot` real cells, one-off FOLD guide, focus preserved across re-render |
| `shape-sudoku/shape-shift-easy/ui/styles.css` | `.fold-pair` / `.fold-slot` / `.fold-guide` styling |
| `shape-sudoku/shape-shift-easy/ui/browser-acceptance.cjs` | FOLD suites: six pairs, sums, guide dismiss/recall, slot selects cell, typing fills both views, Undo from the folded workspace |
| `shape-sudoku/shape-shift-easy/reports/browser-acceptance.{json,md}` | regenerated prototype report |

Added (untracked → committed this round):

| File | Purpose |
| --- | --- |
| `universe-navigation-acceptance.cjs` | Whole-Universe navigation acceptance on the **real** server, 6 viewports, 180 checks |

Not committed (generated evidence / unrelated binaries): `screenshots/`, `test-results/`,
`.trae-html-share-packages/`, `skins/*.zip`, `skins/*.png`.

## 7. Automated tests and browser interaction tests

| Suite | Command | Result |
| --- | --- | --- |
| Whole-repo unit tests | `node --test` | **337 pass / 0 fail** |
| Universe navigation browser acceptance | `node universe-navigation-acceptance.cjs` | **180/180** |
| Universe Shape Shift integration acceptance | `node universe-shape-shift-acceptance.cjs` | **154/154** |
| Shape Shift prototype browser acceptance | `node shape-sudoku/shape-shift-easy/ui/browser-acceptance.cjs` | **228/228** |

`universe-navigation-acceptance.cjs` runs against the **real** `server.js` (static site + socket.io
room protocol) on port 3100, in webkit, across **1440×900, 1280×720, 1226×560, 1000×520, 390×844,
360×800**, and drives real clicks:

- `nav-ceiling/root` — the root shows the three series and nothing else, does not open Classic rooms,
  keeps those links out of the tab order, and offers no dead Home control.
- `nav-classic` — the four modes plus the Lobby and Theme Rooms doors plus Back.
- `nav-series/shape` · `nav-series/dimension` — exact catalogue title and variant list, **no** Classic
  rooms door, Back.
- `nav-classic-modes` — Solo starts the board and closes the lobby; Back reopens it; Co-op / Versus
  open the room lobby and Back returns to the modes.
- `deep-links` — `index.html` = Lobby, `player-b.html?view=vip` = VIP Room,
  `player-b.html?view=vip&rooms=vvip` = VIP Room + Theme Rooms.
- `room-seat-guard` — Quick Match binds a real room; a cross-series click raises the guard; **Continue**
  keeps the seat; **Leave** releases it through `room:leave` and switches to Shape; a later switch to
  Dimension raises no guard.
- `activity-nav` — a fake SDK first launch shows the Universe; the Classic doors swap the view
  in-place with `__pageToken` unchanged (no full-page jump).

The three new `app.phase-e.universe.test.js` guard-rails lock the source so a regression cannot
quietly re-show the Classic nav on Shape/Dimension, drop the cross-series question, or reorder the
seat release ahead of the `room:leave` ack.

## 8. Screenshots

Generated (not committed), under `screenshots/`:

- `universe-navigation/vp-desktop-1440x900-{classic,shape,dimension}.png` — the three series pages.
- `universe-navigation/acceptance-report.{md,json}` — the full 180-check report.
- `shape-shift-easy-ui/*-fold.png` — OPEN/FOLD across desktop, 1226×560 and phone widths.
- `shape-shift-integration/` — Universe → Shape → Shape Shift navigation round trip.

## 9. Git commit

- Base: `57ff393`.
- This round: one local commit of the files in §6 — see `git log -1` for the hash.
- **Not pushed, not deployed.** The working tree has no product change left uncommitted.

## 10. Remaining risk and what still needs a real Discord host

Browser simulation cannot stand in for the real Discord host. Before publishing, a human must confirm
on an actual Activity:

- The Activity launches into the Universe, and the root first paint is not clipped on a short window.
- The two Classic doors swap the view in place with the SDK session intact and no accidental OAuth.
- With a live Classic multiplayer room, a cross-series click shows the guard, **Continue** keeps the
  seat, and **Leave** releases it only after the server ack.

Other remaining risks:

- The cross-series guard covers runtime series clicks only; a hand-edited URL that names a Classic
  room still lands on the Classic surface by design.
- FOLD shows the sum only from the player's own entries; it does not and cannot validate the puzzle,
  so it must never be read as an answer check.
- The daily manifest still needs regenerating before its 2028-01-04 horizon.
