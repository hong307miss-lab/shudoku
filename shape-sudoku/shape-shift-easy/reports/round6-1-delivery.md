# Shape Shift – Round 6.1 delivery

Round 6.1 gives **Medium a mathematics of its own**. Until now Medium was a cosmetic clone of Easy:
the same 12 cells, the same 6-value domain, the same fold sum and the same six veins, separated only
by a recorded step-count floor. The task's §1 is explicit that a step-count floor is not difficulty a
player can feel. This round replaces that clone with a genuinely larger butterfly rule model, proves
it by measurement, and wires it into the existing UI without touching Easy, Classic or Discord.

Everything below is confined to `shape-sudoku/shape-shift-easy/`. Nothing is pushed or deployed.

- Base commit: `0ff0438` (`feat(shape): rework the Shape catalogue, make FOLD legible, and ship Shape Shift Medium`).
- Delivery: one local commit on top of `0ff0438` (see §7).

---

## 1. Medium's final cell count and butterfly structure

Medium is a **16-cell (8 + 8)** board on the same logical `9 × 5` canvas.

| property | Easy | **Medium (new)** |
| --- | --- | --- |
| wings | 2 × 6 = 12 cells | **2 × 8 = 16 cells** |
| value domain | 1..6 | **1..8** |
| fold sum (each L↔R pair) | 7 | **9** |
| mirror pairs | 6 | **8** |
| body cells (decoration, column 5) | 4 | **5** |
| veins | 6 (4 effective 3-cell + 2 decorative 2-cell) | **4, all effective, 4-cell** |
| A+B+C solution space | 72 | **280** |
| rule-preserving symmetry group | order 8 | **order 32** |
| rule version | `shape-shift-easy-rules-v3` | **`shape-shift-medium-rules-v1`** |

Medium left-wing coordinates (row, col):

| cell | L1 | L2 | L3 | L4 | L5 | L6 | L7 | L8 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| row | 1 | 2 | 2 | 3 | 3 | 4 | 4 | 5 |
| col | 4 | 3 | 4 | 2 | 1 | 2 | 3 | 3 |

Medium right wing (the left wing reflected about the body):

| cell | R1 | R2 | R3 | R4 | R5 | R6 | R7 | R8 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| row | 1 | 2 | 2 | 3 | 3 | 4 | 4 | 5 |
| col | 6 | 7 | 6 | 8 | 9 | 8 | 7 | 7 |

The two new cells per wing (**L7/L8**, **R7/R8**) push each wing one row deeper and one band wider, so
the silhouette needs a **larger, deeper hindwing** — `MEDIUM_HINDWING` in `ui/app.js` — for those cells
to sit inside the wing lobes. `ui/app.js` keeps Easy's forewing/hindwing and switches the hind path on
`S.WING_VALUES.length > 6`. The body grows to five decorative cells (column 5, rows 1..5).

Geometry suite `geometry/medium` (8/8) asserts all 16 cells sit inside their wing silhouette, none
covers the body, L7/L8/R7/R8 are drawn, folding moves them, folded cells never overlap, and a
Medium-only cell (L8) can be clicked and filled.

## 2. Medium's core mathematical rules

Medium has its **own model** (`solver/shape-shift-medium.js`), not a parameterisation of Easy. The
rules keep Easy's three-family shape but with Medium's numbers:

- **Rule A — wing permutation.** Each wing (left and right) uses the values **1..8** exactly once.
- **Rule B — fold sum.** Each mirror pair `Li + Ri` sums to **9**.
- **Rule C — vein monotonicity.** Along each **4-cell** vein the values are strictly monotone. All four
  veins (`V-LA = L1..L4`, `V-LB = L5..L8`, `V-RA = R1..R4`, `V-RB = R5..R8`) are `effective`; because
  they are four cells long, Rule C is a **real constraint on every one of them** (unlike Easy's 2-cell
  decorative veins, where two distinct values are always monotone).

The model is its own module so the frozen Easy model is never touched:

- `solver/shape-shift-medium.js` — `MODEL_ID='shape-shift-medium'`, `DIFFICULTY='medium'`,
  `CANVAS={rows:5,cols:9}`, `FOLD_SUM=9`, `WING_VALUES=[1..8]`, `effectiveVeins()` (4) and
  `decorativeVeins()` (none), `dualNecessity`, `geometricSymmetries`, `symmetryTransforms` (order 32).
- `solver/model.js` — `MODELS={easy,medium}`, `modelFor(difficulty)` (unknown → easy),
  `MODEL_DIFFICULTIES`.
- `solver/logic-solver.js` — generalised to `logicSolve(givens, model)`; `directionFeasible` /
  `ribFeasible` handle a vein of any length and iterate `model.effectiveVeins()` only. Steps are
  recorded as `{rule, cell, detail, removed}` so every deduction is auditable.
- `generator/shape-shift-generator.js` — `DIFFICULTY_PROFILES={easy:{sizes:[3,4],minSteps:0},
  medium:{sizes:[4,5],minSteps:24}}`; `profileFor(difficulty)`; `evaluateClues(givens, minSteps, model)`.
- `generator/manifest.js` — `RULE_VERSIONS={easy:'shape-shift-easy-rules-v3',
  medium:'shape-shift-medium-rules-v1'}`; `ruleVersionFor(difficulty)`; `puzzleIdentity(dateKey,
  difficulty)` folds the rule version into the id so a 16-cell Medium puzzle can never be mistaken for
  the old 12-cell one.
- `ui/daily-manifest-medium.js` — `window.ShapeShiftDailyManifestMedium` (Easy's `ui/daily-manifest.js`
  is left byte-identical).

Solution-space counts are exact, and two of them are closed-form rather than enumerated:

| space | Medium | how |
| --- | --- | --- |
| A+B+C (all rules) | **280** | `countSolutions({})` |
| A+B (fold only, no veins) | **40320** = 8! | closed form `free!` (right wing is a function of the left) |
| A+C (veins only, no fold) | **78400** | factorised into two independent wings |

Every shipped Medium puzzle must pass the same **dual-necessity gate** as Easy — unique under A+B+C,
and **not** unique if either the fold or the veins are dropped — plus the human-logic gate
(`logicSolve` finishes with no guessing and uses both B and C) and Medium's `minSteps: 24` floor.

## 3. Evidence that Easy and Medium are genuinely different

Full structured report: `reports/medium-difficulty-evidence.md` (generator:
`reports/run-medium-difficulty-evidence.js`, 12 representative days sampled every ~30 days across a
365-day span). Every number is produced by the shipped generator + `logic-solver.js`, nothing is
asserted by hand.

Difficulty is separated on **board size and reasoning volume**, not on a single step count:

| metric (avg over sampled days) | Easy | Medium |
| --- | --- | --- |
| clues per day | 3–4 | 4–5 |
| recorded deductions | 29.2 | **42.4** |
| — of which wing rule (A) | 15.8 | 23.3 |
| — of which fold rule (B) | 8.3 | 10.4 |
| — of which vein rule (C) | 5.2 | 8.7 |
| distinct cells touched | 8.4 | 11.7 |
| **cross-wing (Rule B) deductions** | 8.3 | **10.4** |
| days that solve with no guessing | 100% | 100% |
| days that need all three rules | 12/12 | 12/12 |

**Both mechanics are load-bearing.** Drop a rule and the board is no longer uniquely solvable:

| solutions when a rule is dropped | Easy | Medium |
| --- | --- | --- |
| full rules | 1 | 1 |
| fold dropped (A+C) | 39 | **117.5** |
| veins dropped (A+B) | 4.3 | **34** |

The tail of the first Medium day (`shape-shift-medium-2026-12-07`: 4 clues, 50 deductions) reads
`A×24 → B×12 → C×8 → A×2 → C×4`: the fold and the veins hand information back and forth across the
body, and the final answers appear only after both have pruned each wing. No wing can be finished in
isolation — which is exactly what a 12-cell board the player can read off cannot force.

The monotone rule alone is not enough, either: **with only the wing rule (A)** the solver still leaves
11.7 cells unpinned on Medium vs 8.4 on Easy. The player has to reach for B and C.

## 4. Daily-generation validation (30 / 100 / 365 days)

`reports/run-daily-sample.js` run per span (`reports/daily-sample-medium-{30,100,365}d.{md,json}`).
Medium uses its own list, its own rule version and its own salts; Easy's published puzzles are
byte-identical.

| span | days | publishable | failures | avg logic steps | givens | distinct (payload) | distinct (full group) | fallback days |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 30 d | 30 | 30 | **0** | 46.5 | 4–5 | 30/30 | 30/30 | 0 |
| 100 d | 100 | 100 | **0** | 45.7 | 4–5 | 100/100 | 100/100 | 0 |
| 365 d | 365 | 365 | **0** | 45.4 | 4–5 | 363/365 | 362/365 | 0 |

- **100%** dual-necessity pass, **100%** no-guessing pass, **100%** same-day stability, on every span.
- 365 d: 2 duplicate payloads / 3 full-group-equivalent days are collapsed by canonical dedup, so the
  **strict release run publishes 365/365 distinct canonical signatures with 0 unfillable days**.
- Easy is fully isolated: the published Easy day `2026-12-07` still resolves to
  `shape-shift-easy-2026-12-07` with the unchanged canonical givens `L1=1, R2=5, R4=3`, and Medium's
  daily manifest lives in a separate file (`ui/daily-manifest-medium.js`).

## 5. Modified files and test results

### 5.1 Modified / added files

| File | Change |
| --- | --- |
| `solver/shape-shift-medium.js` | **new** — Medium's 16-cell rule model |
| `solver/model.js` | **new** — model registry + `modelFor(difficulty)` |
| `solver/shape-shift-medium.test.js` | **new** — Medium model tests |
| `solver/logic-solver.js` | generalised to any model/vein length |
| `generator/shape-shift-generator.js` | Medium profile (sizes 4–5, floor 24) |
| `generator/manifest.js` | split `RULE_VERSIONS`, `ruleVersionFor`, `puzzleIdentity` |
| `generator/manifest.test.js` | Medium rule-version + isolation tests |
| `ui/daily-manifest-medium.js` | **new** — Medium daily snapshot |
| `ui/game-state.js` | model-parameterised play logic; per-level storage keys |
| `ui/game-state.test.js` | Medium game + cross-level save isolation tests |
| `ui/app.js` | Medium hindwing, 16-cell rendering, digit pad by domain, level switch in place |
| `ui/index.html`, `ui/styles.css` | Medium board / pad / level-bar styling |
| `ui/engine.js` | regenerated bundle (8 modules) |
| `build-engine.js` | bundle now includes `solver/model.js`, `solver/shape-shift-medium.js` |
| `ui/browser-acceptance.cjs` | `layout-medium`, `fold-medium`, `geometry/medium`, `difficulty`, `player` suites |
| `spec/shape-shift-easy.spec.json` | Medium profile corrected to 4–5 givens / floor 24 |
| `docs/math-validation.md` | full rewrite for the two models |
| `reports/run-daily-sample.js` | per-difficulty report names |
| `reports/run-medium-difficulty-evidence.js` | **new** — §3 evidence generator |
| `reports/medium-difficulty-evidence.{md,json}` | **new** — §3 evidence |
| `reports/daily-sample-medium-{30,100,365}d.{md,json}` | regenerated |
| `reports/browser-acceptance.{md,json}` | regenerated |
| `reports/round6-1-delivery.md` | **new** — this report |

Nothing outside `shape-sudoku/shape-shift-easy/` was modified.

### 5.2 Test results

```
# repository-wide regression (root)
node --test api.daily-date.test.js app.phase-*.test.js app.shape-shift-integration.test.js \
            room-*.test.js vvip-theme.test.js
→ tests 254  pass 254  fail 0

# Shape Shift subset
node --test shape-sudoku/shape-shift-easy/solver/*.test.js \
            shape-sudoku/shape-shift-easy/generator/*.test.js \
            shape-sudoku/shape-shift-easy/ui/game-state.test.js
→ tests 127  pass 127  fail 0

# browser acceptance (Playwright / WebKit)
node shape-sudoku/shape-shift-easy/ui/browser-acceptance.cjs
→ 471 / 471 checks passed, 0 failed
```

Browser coverage includes desktop 1440×900, laptop 1280×720, Discord 1226×560, mini 1000×520,
phone 390×844 and 360×800; the new supervising suites are `layout-medium/*` (25 checks × 6 viewports),
`fold-medium/discord-1226x560` (9) and `fold-medium/desktop-1440x900` (9), `geometry/medium` (8),
`difficulty` (9) and `player` (8). Together they assert Medium's 16 cells are readable, all eight cells
per wing are clickable, OPEN/FOLD map onto Medium's fold sum 9 and eight pairs, the FOLD workspace lays
out eight pair cards without overflow, difficulty switches in place without leaving Shape Shift, each
level keeps its own save, and Easy is unchanged.

## 6. New butterfly OPEN / FOLD screenshots

Test artifacts (not committed), under `screenshots/shape-shift-easy-ui/`:

| file | shows |
| --- | --- |
| `medium-16cell-board.png` | the new 16-cell Medium butterfly, OPEN |
| `medium-desktop-1440x900.png` | Medium, desktop, OPEN |
| `medium-desktop-1440x900-fold.png` | Medium, desktop, **FOLD** (8 pair cards) |
| `medium-discord-1226x560.png` | Medium, Discord short-landscape, OPEN |
| `medium-discord-1226x560-fold.png` | Medium, Discord short-landscape, **FOLD** |
| `medium-laptop-1280x720.png` | Medium, laptop |
| `medium-mini-1000x520.png` | Medium, mini |
| `medium-phone-390x844.png`, `medium-phone-360x800.png` | Medium, phones |
| `difficulty-switch.png` | Easy ↔ Medium switch in place |
| `desktop-1440x900-fold.png`, `discord-1226x560-fold.png`, `phone-390x844-fold.png` | Easy FOLD (unchanged) |

## 7. Final local Git commit

- Base: `0ff0438`.
- This round adds one local commit on `main` containing the files in §5.1 (including this report).
- **Not pushed. Not deployed.** No change to Playground, Railway, Discord Portal or the Classic
  multiplayer system.

## 8. Does Medium meet the product acceptance bar?

**Yes, with the caveats stated.**

- The §1 defect is fixed at the root: Medium is no longer Easy with a bigger step count. It is a
  **16-cell / 1..8 / fold-9 / four-4-cell-vein** model with its own solution space (280 vs 72) and its
  own symmetry group (order 32 vs 8).
- Both mechanics are provably load-bearing (drop the fold → 117.5 solutions; drop the veins → 34), and
  no-guessing solving succeeds on every sampled day, with 0 failures across 30/100/365-day generation.
- The difference is measured on quantities a player can feel — clues, per-rule deduction volume,
  cross-wing deductions, cells left unpinned by the wing rule alone — never on a lone averaged step
  count.
- The UI integration passes real-browser acceptance at 471/471 across desktop, Discord short-landscape
  and phone viewports; level switching keeps the player inside Shape Shift; each level owns its save;
  published Easy puzzles are immutable.

Caveats, stated honestly:

- Hard / Hell remain interface-only and disabled, per the task (not developed early).
- Two of 365 days resolve to payloads already seen (collapsed by canonical dedup); they are not
  repeated in the release manifest.
- `styles.css` still carries an unrelated pre-existing WebKit warning
  (`backdrop-filter: blur(6px)` on `.modal`); it is not introduced by this round and does not affect
  any acceptance check.
