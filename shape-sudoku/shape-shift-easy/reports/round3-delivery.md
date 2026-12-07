# Shape Shift – Easy : round 3 delivery

Round 3 turns the verified math prototype into a **playable butterfly demo**. Everything below is
confined to `shape-sudoku/shape-shift-easy/`. No production source (Classic / Ranked / Co-op /
Versus / Discord auth / VVIP themes / Playground) is touched, and nothing is pushed or deployed.

## 1. Files changed

| File | Change |
| --- | --- |
| `solver/shape-shift.js` | added the rule-preserving symmetry group (`geometricSymmetries`, `symmetryTransforms`, `puzzleSymmetryGroup`, `applySymmetry`, `symmetryForms`), canonical form (`serializeGivens`, `canonicalSignature`, `equivalenceKind`) |
| `solver/shape-shift.test.js` | new assertions for the order-8 group, canonical invariance and idempotence |
| `generator/shape-shift-generator.js` | canonical-aware `avoid` dedup so a generated puzzle never repeats an equivalent one |
| `reports/run-daily-sample.js` | reports the honest metric (distinct payloads / mirror+complement / full group) alongside the round-2 figures |
| `reports/daily-sample-30d.{json,md}` | regenerated with both metrics |
| `reports/daily-sample-100d.{json,md}` | regenerated with both metrics |
| `reports/daily-sample-365d.{json,md}` | regenerated with both metrics |
| `docs/math-validation.md` | rounds 2&ndash;3 validation: symmetry group, corrected duplication figures, strict release manifest, playable prototype, browser acceptance |

## 2. Files added

| File | Purpose |
| --- | --- |
| `generator/manifest.js` | immutable daily release manifest: rule version in the puzzle identity, canonical dedup, explicit failure instead of a repeat |
| `generator/manifest.test.js` | 11 manifest assertions (same-day fixed, cross-day distinct, no equivalent repeats, failure reporting, serialize/parse round-trip) |
| `build-engine.js` | bundles the six engine modules into `ui/engine.js` (`window.ShapeShiftEngine`) — the browser uses the *same* engine, there is no second rules engine |
| `ui/engine.js` | generated bundle (build artifact) |
| `ui/game-state.js` | pure-logic playable state: select, enter, note, undo, erase, restart, hint, autosave, per-day completion history |
| `ui/game-state.test.js` | 19 game-state assertions |
| `ui/index.html` | playable butterfly UI |
| `ui/styles.css` | butterfly board, OPEN/FOLD, layout |
| `ui/app.js` | DOM wiring over `window.ShapeShiftEngine` |
| `ui/daily-manifest.js` | 400-day checked-in puzzle snapshot (`window.ShapeShiftDailyManifest`) |
| `ui/browser-acceptance.cjs` | Playwright/WebKit browser acceptance runner |
| `reports/browser-acceptance.{md,json}` | browser acceptance report |
| `reports/build-manifest-snapshot.js` | freezes the manifest to `ui/daily-manifest.js` |

## 3. Automated test report

### 3.1 Full repository regression

```
node --test        # from the repository root
→ tests 321  pass 321  fail 0
```

The Classic / Ranked / Co-op / Versus / Discord-auth / VVIP-theme / Playground suites all still
pass unchanged; no file outside `shape-sudoku/shape-shift-easy/` was modified.

### 3.2 Shape Shift subset

```
node --test \
  shape-sudoku/shape-shift-easy/solver/shape-shift.test.js \
  shape-sudoku/shape-shift-easy/solver/logic-solver.test.js \
  shape-sudoku/shape-shift-easy/generator/shape-shift-generator.test.js \
  shape-sudoku/shape-shift-easy/generator/manifest.test.js \
  shape-sudoku/shape-shift-easy/ui/game-state.test.js
→ tests 83  pass 83  fail 0
```

### 3.3 Browser acceptance (Playwright / WebKit)

```
node shape-sudoku/shape-shift-easy/ui/browser-acceptance.cjs
→ 130 / 130 checks passed
```

| area | checks | result |
| --- | --- | --- |
| layout/desktop-1440x900 | 13/13 | pass |
| viewport/1440x900 | 3/3 | pass |
| layout/discord-1226x560 | 13/13 | pass |
| viewport/1226x560 | 2/2 | pass |
| fold/discord-1226x560 | 14/14 | pass |
| layout/mini-1000x520 | 13/13 | pass |
| viewport/1000x520 | 1/1 | pass |
| layout/phone-390x844 | 13/13 | pass |
| viewport/390x844 | 2/2 | pass |
| layout/phone-360x800 | 13/13 | pass |
| viewport/360x800 | 1/1 | pass |
| fold/desktop-1440x900 | 14/14 | pass |
| interaction | 12/12 | pass |
| fold/phone-390x844 | 14/14 | pass |
| reduced-motion | 2/2 | pass |

Covers: no horizontal overflow and clickable controls on every viewport (incl. the Discord
1226&times;560 short landscape), wing movement measured before/after a real FOLD with pointer
hit-tests on the folded cells, given cells rejecting input, entry/notes/undo/erase/restart,
six consecutive hints all matching the true solution, reload autosave restore, correct completion
detected and a full-but-wrong board rejected, per-date history not overwritten, same-date
re-resolution, and `prefers-reduced-motion`.

### 3.4 Daily supply and dedup

- 365/365 days publishable under the strict gate (dual necessity + no-guess logic), 0 failures.
- Naive stream: 346/365 distinct under the full order-8 group (19 equivalent days) — measured, reported.
- Strict release manifest: 365/365 distinct canonical puzzles, 0 failures, no relaxed condition.

## 4. Screenshots (test artifacts, not committed)

`screenshots/shape-shift-easy-ui/` — five viewports (1440&times;900, 1226&times;560, 1000&times;520,
390&times;844, 360&times;800) plus fold and in-progress states.

## 5. How to run

```bash
# tests
node --test

# regenerate the daily snapshot (optional)
node shape-sudoku/shape-shift-easy/reports/build-manifest-snapshot.js

# browser acceptance + screenshots
node shape-sudoku/shape-shift-easy/ui/browser-acceptance.cjs

# play: open shape-sudoku/shape-shift-easy/ui/index.html in a browser
```
