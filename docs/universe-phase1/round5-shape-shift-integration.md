# Kali's Sudoku — Round 5 delivery : Shape Shift Easy joins the Universe

Round 5 wires the already-verified Shape Shift butterfly (finished standalone in Round 4) into the
existing **Sudoku Universe → Shape Sudoku** series as a playable daily challenge. It is a
**local-only** change: nothing is pushed, nothing is deployed, and no Railway variable, Discord
Portal setting or Kali's Playground file was touched.

- Base commit at start: `6b064b0` (HEAD), local ahead of `origin/main` (`e8cae1a`) by 3 commits.
- Goal met: **Universe → Shape Sudoku → Shape Shift → Easy → play** works end to end, with Medium /
  Hard / Hell unreachable.
- The whole butterfly is mounted **in-page** — no full-page location jump to the standalone demo, so
  one Discord SDK context, one socket and one live room survive browsing to Shape.

## 1. Where the Shape Shift entry lives

| Step | Surface | Implementation |
| --- | --- | --- |
| Series root | `#universe-home` → `#universe-series-grid` | `renderUniverseSeriesGrid` |
| Shape catalogue | `#universe-catalog-pane` | `renderUniverseCardsGrid` (`open-variant`) |
| Shape Shift detail | `#universe-variant-pane` (+ `#universe-variant-difficulties`) | `renderUniverseVariantDetail` |
| Play Easy | `#shape-shift-view` overlay | `openShapeShiftDifficulty("easy")` |

- The Shape Shift card shows the butterfly icon, a one-line rules blurb and **PLAY**
  (`tone: "available"`, `actionLabel: "PLAY"`); every other Shape entry stays a catalogue leaf with
  **Coming Soon** and no action.
- Detail difficulty grid lists **Easy / Medium / Hard / Hell**. Only Easy is interactive
  (`data-universe-action="play-shape-shift"`); the other three are `disabled` with `aria-disabled`
  and carry **Coming Soon** (`data-universe-action="locked-difficulty"`). A forced click opens
  nothing.
- Back from the butterfly lands on the **Shape catalogue** it was entered from, then Back again
  returns to the series root. No path rebuilds the Universe navigation.

## 2. New and modified files

Modified (tracked):

| File | Change |
| --- | --- |
| `app.js` | Shape Shift integration block: `#shape-shift-view` overlay, lazy asset load (`engine.js` / `daily-manifest.js` / `app.js` + `ui/styles.css`), `fetchShapeShiftDailyDate()`, `openShapeShiftDifficulty()`, `closeShapeShiftView()`, difficulty-card rendering in `renderUniverseVariantDetail` |
| `styles.css` | `.shape-shift-view` fixed overlay (z-index 25) + `body.shape-shift-open` |
| `variant-registry.js` | `butterfly` → `implementationStatus: "available"`, `availableModes: ["single"]`, difficulty `easy` available, `ruleVersion: "shape-shift-easy-rules-v3"` |
| `server.js` | read-only `GET /api/daily-date` route |
| `app.phase-e.universe.test.js` | assertions updated for the newly playable butterfly |
| `room-service.phase-b.test.js` | kept the room protocol test aligned with the current server surface |
| `docs/universe-phase1/product-structure-and-navigation.md` | Shape series now documented as 1 playable variant + 3 new navigation contracts (11–13) |
| `shape-sudoku/shape-shift-easy/ui/app.js` | exported `window.ShapeShiftUI.mount` reuse for the overlay; `?date=`/`?debug=` split kept test-only |
| `shape-sudoku/shape-shift-easy/ui/styles.css` | scoped prototype skin reused under `.shiftshift-app` |
| `shape-sudoku/shape-shift-easy/ui/index.html` | standalone demo kept as the isolated test entry |
| `shape-sudoku/shape-shift-easy/ui/browser-acceptance.cjs` | prototype harness re-run under the integrated root |
| `shape-sudoku/shape-shift-easy/reports/browser-acceptance.json` | regenerated prototype report |

Added (untracked → to be committed):

| File | Purpose |
| --- | --- |
| `api/daily-date.js` | server-side Asia/Tokyo challenge day, reusing `todayKey("Asia/Tokyo")` |
| `api.daily-date.test.js` | unit tests for the date endpoint |
| `app.shape-shift-integration.test.js` | integration unit tests (overlay lifecycle, difficulty gating, production isolation) |
| `universe-shape-shift-acceptance.cjs` | Universe integration browser acceptance (5 viewports, 154 checks) |

Not committed (generated evidence / unrelated binaries): `screenshots/`, `test-results/`,
`.trae-html-share-packages/`, `skins/*.zip`, `skins/*.png`.

## 3. Daily challenge: one fixed puzzle per day

- Day boundary: **Asia/Tokyo**, computed by one function (`todayKey("Asia/Tokyo")`) shared by client
  and server, so the two can never disagree about when a new day opens.
- Online safety: the client prefers `GET /api/daily-date` (server-confirmed date, `cache: no-store`)
  and only falls back to the device clock when the request fails. The endpoint is deliberately
  minimal — a date, no puzzle, no room id — and never touches the multiplayer protocol.
- Puzzle source: an immutable, pre-verified daily manifest
  (`shape-sudoku/shape-shift-easy/ui/daily-manifest.js`, 400 entries, `2026-12-01 → 2028-01-04`).
  The client uses a snapshot only when `M.RULE_VERSION` matches, otherwise it falls back to
  `M.resolveEntry`.
- Same day ⇒ same puzzle, on refresh and on re-entry; a completed day cannot be refreshed into a
  different puzzle. Published days are immutable, so a later deploy cannot rewrite a live day.
- Out-of-range dates fail closed to the manifest's own resolver — no unbounded generation loop, no
  silent repeat of an old puzzle.

## 4. Test entry vs. production entry are separated

- The production caller (`openShapeShiftDifficulty`) passes **only** `{ dailyDate, onBack }` — never
  `date` or `debug`. So no Test-date badge, Reveal-solution, Cell-ids, internal Series/Variant
  params or dev buttons can be switched on from the real player path.
- `?debug=1` and `?date=` in the production URL do **not** enable the answer tooling, do **not**
  rewrite the official daily, and do **not** enter a test mode (verified in the `url-trick` suite).
- Test tooling lives only in the isolated entries: the standalone demo
  (`shape-sudoku/shape-shift-easy/ui/index.html`) and the acceptance harnesses.

## 5. Shape / Classic isolation

- Shape Shift is a **layer** above the live Classic board, not a page load. It never writes
  `state.gameMode` or `state.sessions`, never creates or joins a room, and never triggers Discord
  OAuth.
- Its storage keys, event handlers and CSS are all namespaced away from Classic. After leaving, the
  overlay is torn down (`destroy()` + cleared mount + `window.__shapeShift` removed) and
  `body.shape-shift-open` is dropped.
- Production evidence: the `state-isolation` suite enters and leaves three times and confirms
  exactly one mount each time, zero residue each exit, and Classic localStorage **byte-for-byte
  unchanged**; `inventory` confirms the Classic board DOM is untouched and body classes are clean.

## 6. Automated results

| Suite | Command | Result |
| --- | --- | --- |
| Whole-repo unit tests | `node --test` | **334 pass / 0 fail** |
| Shape Shift prototype browser acceptance | `node shape-sudoku/shape-shift-easy/ui/browser-acceptance.cjs` | **167/167** |
| Universe integration browser acceptance | `node universe-shape-shift-acceptance.cjs` | **154/154** |

The integration suite (`universe-shape-shift-acceptance.cjs`) covers, per the Round 5 checklist:
first paint, Universe→Shape→Shape Shift→Easy navigation, difficulty gating (Medium/Hard/Hell
unreachable), single-mount overlay entry with server-confirmed day and real digit input, Back →
catalogue → series root, **no full reload** (`__pageToken` unchanged), Classic inventory/state
isolation, production isolation (no debug/test leak), `?debug=1` / `?date=` safety, refresh safety,
and a simulated Discord Activity (runtime resolves to `discord`, in-page navigation, SDK context
survives, zero authorize/authenticate calls, no room created, Back reachable).

## 7. Screenshots

Under `screenshots/shape-shift-integration/` (generated, not committed):

- 5 viewports × 7 shots — `vp-<name>-01-universe`, `-02-shape-catalog`,
  `-03-shape-shift-difficulties`, `-04-shape-shift-easy`, `-05-back-to-catalog`,
  `-06-back-to-series`, `-08-fold` — for **1440×900, 1226×560, 1000×520, 390×844, 360×800**.
- `production-07-production-no-leak.png` — the production mount with no debug/test text.
- `discord-activity-01-universe.png`, `discord-activity-02-shape-shift-easy.png`,
  `discord-activity-03-back-to-catalog.png` — simulated Discord Activity round trip.
- `acceptance-report.{md,json}` — the full 154-check report.

## 8. Still needs a real Discord host

Browser simulation cannot stand in for the real Discord host. The following must be confirmed by a
human on an actual Activity before publishing:

- The Activity launches straight into the Universe and the butterfly's first paint is not clipped on
  a short Activity window.
- The butterfly overlay is fully usable over the real SDK (channel context, no accidental OAuth).
- If a Classic multiplayer room is live, entering Shape does **not** silently release the seat, and
  the Discord SDK context is not dropped.

## 9. Release readiness and remaining risk

- **Ready for local human acceptance.** All listed tests pass and the navigation contract holds on
  all five viewports.
- Remaining risks:
  - No public Shape ranked/leaderboard in this round; local records only. Cross-device/cross-browser
    duplicate completion cannot be strictly prevented by `localStorage` alone — a future public
    leaderboard needs server-side records and trusted identity.
  - The daily manifest must be regenerated and verified before its 2028-01-04 horizon is reached.
  - Clients can run the game, so answers are ultimately derivable; this round's scope was to remove
    the direct answer-leaking debug entries and not to claim full anti-cheat.
