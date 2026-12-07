# Shape Shift – Easy : round 4 delivery

Round 4 upgrades the playable 12-cell butterfly prototype into a UI that **looks like a butterfly**
and makes the **OPEN / FOLD** switch visibly different. Everything below is confined to
`shape-sudoku/shape-shift-easy/`. The verified math is untouched: the 12 cell ids, the L↔R mirror
pairs, the daily puzzle bank, the unique solution and the dual-necessity gate are all unchanged, and
nothing is pushed or deployed.

## 1. Scope and constraints

| Kept locked | Touched |
| --- | --- |
| `solver/shape-shift.js` geometry (cells, ids, mirror pairs, veins, fold sum 7) | `ui/index.html` |
| `solver/*`, `generator/*` (rules, unique solution, dual necessity, daily bank) | `ui/styles.css` |
| `ui/game-state.js` (pure play logic) | `ui/app.js` |
| Classic / Discord multiplayer / Playground / VVIP themes | `ui/browser-acceptance.cjs` |
| — | `reports/browser-acceptance.{md,json}` |

Base commit: `5cff22b`.

## 2. Files changed

| File | Change |
| --- | --- |
| `ui/app.js` | rebuilt the SVG board: two-lobe (fore/hind) wing silhouettes, a tapered body, antennae, veins under the cells, unified cell faces, a real fold translation, a fold-pair readout; split the day key into an explicit `?date=` test mode vs. the normal Asia/Tokyo day |
| `ui/styles.css` | rewrote the butterfly skin to match the new DOM: fore/hind wing gradients, body/antenna layers, cell states, fold translation, `fold-strip`, `debug-bar`, responsive rules, `prefers-reduced-motion` |
| `ui/index.html` | tightened the board `viewBox` to `-100 -120 1140 648`; player header, debug bar (hidden), fold strip (hidden), side panel |
| `ui/browser-acceptance.cjs` | added fold-strip assertions, a `player` suite, a `geometry` suite, a `debug-mode` suite and a `test-mode` suite (130 → 167 checks) |
| `reports/browser-acceptance.{md,json}` | regenerated |

No file outside `shape-sudoku/shape-shift-easy/` was modified.

## 3. Butterfly silhouette

- Each side now has a **large forewing** sweeping out and up, and a **smaller hindwing** tapering
  down — drawn as original Catmull-Rom SVG paths, not circles.
- The two lobes join the centre **body** (a tapered abdomen, thorax, head and two antennae); the
  old left/right circle faces and the dashed rectangle frame are gone.
- The right wing is the left wing reflected (`translate(2·cx, 0) scale(-1,1)`), so the mirror
  relation and every cell id stay exactly as the engine defines them.

`geometry` suite: all 12 number cells sit inside their own wing silhouette, and none covers the body.

## 4. OPEN vs FOLD

- **OPEN** — both wings spread out, the left/right fore/hind lobes are clear, the wings' 1–6 rule
  and the four effective three-cell veins are drawn, and the optional/partner cells highlight.
- **FOLD** — the two wings translate inward (measured `91.6 px` at 1440×900), the wing text fades,
  and a **fold strip below the butterfly** lists the six mirror pairs with each pair's running sum,
  marking `= 7 ✓` once a pair is right. The strip is asserted to sit **below** the board
  (`stripTop ≥ boardBottom`), so no text ever overlaps the body or another pair line, and folded
  cells stay selectable and readable.
- The switch is **presentation only**: `setFoldView` writes `foldView` and nothing else. The
  `fold/*` and `interaction` suites verify that switching views keeps every clue, entry, note and
  the puzzle id, and can never turn a wrong board into a complete one.
- `prefers-reduced-motion`: the fold still applies, transitions are suppressed.

## 5. Number cells

- Cells share one size (`.cell-face`), with a larger transparent `.cell-hit` target.
- Given vs. player values differ in fill/font; the selected cell and its fold partner get distinct
  strokes; conflicts are outlined.
- Veins are drawn **under** the cells, so notes are never covered.
- The centre body reads as a body (abdomen/thorax/head/antennae), not as four fillable squares.

## 6. Player UI is clean of dev info

Normal play shows only: **Shape Shift**, **Butterfly · Easy**, today's date, a short rules blurb,
**OPEN / FOLD**, digits 1–6, **Notes / Undo / Erase / Restart**, and progress/timer/completion.

Removed from the player view: `Series shape` / `Variant shape-shift`, `Reveal solution`, cell ids,
and `effective rib` / `decorative rib` jargon. These survive **only** behind explicit modes:

- `?debug=1` → debug bar (puzzle id, rule version, clue count), visible cell ids, and a *Reveal
  solution* button.
- `?date=YYYY-MM-DD` → a test badge for a fixed day (no debug).

`player` suite asserts the normal view shows none of the forbidden strings and hides cell ids /
debug; `debug-mode` and `test-mode` suites assert the gated features only appear when asked.

## 7. Layout priority (Playability First)

Board, then OPEN/FOLD, then the number pad, then Notes/Undo/Erase, then game state, then help /
Restart. The `layout/*` suites check all five required viewports for no horizontal overflow and for
every control being genuinely hittable.

| viewport | overflow | content |
| --- | --- | --- |
| 1440×900 | none | fits |
| 1226×560 | none | fits |
| 1000×520 | none | fits |
| 390×844 | none | scrolls (all controls reachable) |
| 360×800 | none | scrolls (all controls reachable) |

## 8. Daily-challenge date check

The screenshot at 2026-12-08 00:xx JST showed `shape-shift-easy-2026-12-07`. Cause: the previous
code was `const dateKey = queryParam('date') || GS.todayKey('Asia/Tokyo')`, which let a stale `?date=`
sit in the URL and quietly override today. Fix: the normal path always uses `GS.todayKey('Asia/Tokyo')`;
`?date=` is now an **explicit** test mode that shows a badge. Published puzzles are immutable — the
`test-mode` suite confirms `?date=2026-12-07` still resolves the published id and the exact
manifest givens, and `player` confirms the normal view equals the Tokyo day.

## 9. Test report

### 9.1 Full repository regression

```
node --test        # from the repository root
→ tests 321  pass 321  fail 0
```

### 9.2 Shape Shift subset

```
node --test shape-sudoku/shape-shift-easy/solver/*.test.js \
           shape-sudoku/shape-shift-easy/generator/*.test.js \
           shape-sudoku/shape-shift-easy/ui/game-state.test.js
→ tests 83  pass 83  fail 0
```

### 9.3 Browser acceptance (Playwright / WebKit)

```
node shape-sudoku/shape-shift-easy/ui/browser-acceptance.cjs
→ 167 / 167 checks passed
```

| area | checks |
| --- | --- |
| layout × 5 viewports | 13 each |
| viewport × 5 viewports | 1–5 each |
| fold / discord 1226×560 | 18 |
| fold / desktop 1440×900 | 18 |
| fold / phone 390×844 | 18 |
| interaction | 13 |
| player | 8 |
| geometry | 5 |
| debug-mode | 4 |
| test-mode | 5 |
| reduced-motion | 2 |

New in round 4: the fold strip (six pairs, each stating its sum, always below the board), the
`player` suite (no dev info, Tokyo day, hidden ids/debug), the `geometry` suite (cells inside their
wing, none over the body, folding moves them, folded cells neither overlap nor sit on the body),
and the `debug-mode` / `test-mode` suites for the gated features.

## 10. Screenshots (test artifacts, not committed)

`screenshots/shape-shift-easy-ui/`:

- `desktop-1440x900.png`, `discord-1226x560.png`, `mini-1000x520.png`, `phone-390x844.png`,
  `phone-360x800.png` (plus `*-full`)
- `desktop-1440x900-fold.png`, `discord-1226x560-fold.png`, `phone-390x844-fold.png`
- `desktop-1440x900-progress.png`

## 11. How to run

```bash
# tests
node --test

# browser acceptance + screenshots
NODE_PATH="$(npm root -g)" node shape-sudoku/shape-shift-easy/ui/browser-acceptance.cjs

# play
#   normal:      open shape-sudoku/shape-shift-easy/ui/index.html
#   test day:    ...?date=2026-12-07
#   debug:       ...?debug=1
```
