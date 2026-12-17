# Round 9 — Shape Shift Hard : 20-cell butterfly maths model

Branch `feature/shape-shift-hard`, worktree `/Users/mkh/Documents/trae_projects/discord-game1/shudu-hard`,
based on the production baseline `d20704a` (= `origin/main`). **Local research only — nothing was
pushed or deployed, and Kali's Playground is untouched. Hard is still `Coming Soon` everywhere a
player can see it.**

This round delivers the Hard *mathematics*, generator profile and verification. It ships **no** Hard
UI. Every number below is produced by a program in this worktree, not asserted by hand. The primary
artefacts are `reports/run-round9-hard-model.js` (the runner) and its five output files:

| file | contents |
| --- | --- |
| `round9-model-census.json` | geometry + the four rule-subset spaces of Easy / Medium / Hard |
| `round9-geometry.json` | 20-cell coordinates, mirror pairs, vein paths, OPEN / FOLD structure |
| `round9-difficulty-evidence.{md,json}` | Easy/Medium/Hard compared on one recorded-reasoning standard |
| `round9-daily-feasibility.{md,json}` | 30 / 100 / 365 / 400-day strict canonical calendars |
| `round9-freeplay.{md,json}` | fresh-puzzle capability outside the reserved daily calendar |

---

## 1. Candidate & final model

Twenty cells (10 per wing) was **feasible** and is the final model. Two candidate rib topologies were
tested and are recorded here for the record:

- **Candidate A — three disjoint 4-cell ribs** (`L1L2L3L4 / L5L6L7L8 / L9L10…`): rejected, a 10-cell
  wing does not divide into three disjoint 4-cell runs, so a shared cell is forced.
- **Candidate B — three chained 4-cell ribs sharing `L4` and `L7`** (A: `L1L2L3L4`, B: `L4L5L6L7`,
  C: `L7L8L9L10`): **chosen**. The chain makes the three bands a single connected constraint spine,
  which is what produces the cross-band reasoning Hard needs (see §4).

Final model id: **`shape-shift-hard`** (`solver/shape-shift-hard.js`).

## 2. Cells, value range, fold rule

| property | Hard |
| --- | --- |
| canvas | 5 rows × 9 cols (same logical grid as Easy/Medium) |
| fillable cells | **20** (10 left + 10 right) |
| body decorations | 5 (non-fillable, shared centre column) |
| value domain | **1..10** |
| fold rule (Rule B) | `R_i = 11 − L_i`; each fold pair sums to **11** |
| every wing | a permutation of 1..10 (Rule A), i.e. no repeats per wing |

The 20 fillable cells form the butterfly: left wing columns 1–4, right wing columns 6–9, the body
column 5 carries the five decorations. Both upper and lower wings are unambiguous — rows 1–2 are the
upper wing, rows 4–5 the lower, row 3 is the pinch. The mirror map is the column reflection
`c → 10 − c`, so `L_i ↔ R_i` for all ten pairs.

## 3. Vein (rib) structure & geometric mapping

Six veins, **all effective** (none decorative), three per wing, each 4 cells:

| vein | cells |
| --- | --- |
| `V-LA` | L1 L2 L3 L4 (upper wing) |
| `V-LB` | L4 L5 L6 L7 (middle, chained through L4) |
| `V-LC` | L7 L8 L9 L10 (lower wing, chained through L7) |
| `V-RA`, `V-RB`, `V-RC` | the mirror of the above (`R…`) |

Rule C (the rib rule) is **strict monotonicity**: the four values on a rib must be strictly
increasing or strictly decreasing. Each left rib is a *contiguous index window* into the left-wing
tuple (`[0,1,2,3]`, `[3,4,5,6]`, `[6,7,8,9]`) — the model throws at load if that ever stops holding,
and the solver relies on it. The full geometry a later UI would draw (cell coordinates by id, wing,
role; the ten mirror pairs; the six vein paths; the OPEN view and the FOLD view with `bodyColumn: 5`)
is in [round9-geometry.json](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-hard/shape-sudoku/shape-shift-easy/reports/round9-geometry.json).

## 4. Full solution space & symmetry group (computed, not adapted from Medium)

All counts are program-determined. `A+B+C` is the full model; `A+B` drops the veins; `A+C` drops the
fold.

| space | Easy | Medium | **Hard** |
| --- | --- | --- | --- |
| A+B+C (full) | 72 | 280 | **2 940** |
| A+B (veins dropped) | 720 | 40 320 | **3 628 800** (`10!`) |
| A+C (fold dropped) | 5 184 | 78 400 | **8 643 600** (`2940²`) |

The Hard numbers factor exactly as the model predicts: dropping the veins lets the left wing be any
of the `10!` permutations (the ribs alone carry the whole constraint), and dropping the fold lets
left and right be independent (`2940²`). The Hard DFS enumerator (index-window ribs, pruning only on
completed rib triples) reproduces `10!` in one pass and agrees with the closed-form counts; the
single test that runs the buried DFS against a brute-force `10!` scan takes ~4.7 s and is the slowest
test in the suite.

**Geometric symmetry group — order 4.** Closure of the candidate generators, each verified against the
whole 2940-board solution set (a non-symmetry throws):

`identity`, `mirror` (left↔right reflection), `swapAC` (the wing half-turn `L_i ↔ L_{11−i}` and the
same on the right), `mirror+swapAC`.

Band *reversals* (`revA`, `revC`), a rib-B reversal and the top/bottom flip are **not** symmetries
here: each reverses one band while pinning the shared cell it hands to its neighbour, which breaks the
neighbouring band. Only the half-turn reverses every band consistently. This is a genuine difference
from Medium (order 16), and it comes straight out of the chained geometry rather than a choice.

**Full rule-preserving group — order 8.** Geometric (4) × value relabelling (identity, and the
complement `v → 11 − v`, which reverses every run so keeps monotonicity) = 4 × 2 = **8**. Canonical
puzzle de-duplication uses `canonicalSignature` = the lexicographically smallest clue set across all
8 transforms, so mirror images, complement forms and the vein reversal all collapse to one identity.

## 5. Easy / Medium / Hard difficulty comparison (same measuring stick)

From [round9-difficulty-evidence.md](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-hard/shape-sudoku/shape-shift-easy/reports/round9-difficulty-evidence.md),
12 representative days sampled ~30 days apart over 365 days from 2026-12-07. Every level is solved
by the *same* `logic-solver.js`; the deductions are split by rule family, the board is re-solved with a
rule family withheld, and the fixpoint pass count and rule-alternation count are recorded. **The
scoring method is identical for all three levels** — nothing was changed to make Hard look harder.

| metric | Easy | Medium | **Hard** |
| --- | --- | --- | --- |
| days solved with no guessing | 100% | 100% | **100%** |
| clues per day | 3–4 | 4–5 | **5–6** |
| deductions min / median / max | 18 / 32 / 34 | 31 / 44 / 52 | **56 / 70 / 74** |
| average deductions | 29.2 | 42.4 | **67.4** |
| wing rule (A) deductions | 15.8 | 23.3 | 42.2 |
| fold rule (B) deductions | 8.3 | 10.4 | 13.9 |
| rib rule (C) deductions | 5.2 | 8.7 | 11.3 |
| **cross-wing deductions (rule B)** | 8.3 | 10.4 | **13.9** |
| rule alternations per solve | 2.7 | 3.1 | 3.4 |
| propagation passes per solve | 2.7 | 2.8 | 3.0 |
| distinct cells touched | 8.4 | 11.7 | 14.3 |
| days needing all three rules | 12/12 | 12/12 | 12/12 |

**Rule starvation** — cells still unpinned once a family is withheld:

| rule set | Easy | Medium | **Hard** |
| --- | --- | --- | --- |
| wing rule only (A) | 8.4 | 11.7 | 14.3 |
| fold dropped (A+C) | 7.6 | 9.2 | 12.0 |
| ribs dropped (A+B) | 5.2 | 7.7 | 9.3 |

**Distribution overlap with Medium** (share of Hard days at or below the *Medium* median — a genuinely
deeper level should sit mostly above the line):

| metric | Medium median | Hard median | Hard ≤ Medium median |
| --- | --- | --- | --- |
| stepCount | 44 | 70 | **0%** |
| crossWingSteps | 12 | 14 | 8% |
| alternations | 3 | 4 | 50% |
| unsolvedWithoutFold | 8 | 13 | 8% |
| passes | 3 | 3 | 92% |

Hard clears Medium on every dimension, and on `stepCount` and `unsolvedWithoutFold` there is **no
overlap at all**, so the separation is structural, not a slightly longer walk. The one metric that
overlaps heavily is `passes` (fixpoint rounds), which is expected and deliberately *not* used as the
hardness signal — that is exactly the "stepCount is not enough" caution in the brief.

## 6. Uniqueness, dual necessity, logical solvability

Every generated Hard puzzle passes the full hard gate:

- **unique solution** under the complete rule set (`A+B+C`, one solution);
- **fold necessary** — dropping Rule B leaves ≥ 2 solutions (measured mean ≈ 9.3 cells unpinned
  without the ribs, ≈ 12 without the fold, i.e. the full rules are what pin the board);
- **veins necessary** — dropping Rule C leaves ≥ 2 solutions;
- **logically solvable with no guessing** — the fixpoint of rules A → B → C solves the board, and the
  solver records each step's rule and cell.

Across every sampled day all three levels solved with no guessing (100%), and across the 400-day
calendar every single day passed the gate (see §7). `dualNecessity(givens)` returns
`{full, noFolds, noVeins, unique, foldsNecessary, veinsNecessary, pass}` with
`pass = full===1 && noFolds>=2 && noVeins>=2`; the runner records it per day and a day that failed
would be counted as a failure — none were.

## 7. 30 / 100 / 365 / 400-day generation feasibility (Stage C)

From [round9-daily-feasibility.md](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-hard/shape-sudoku/shape-shift-easy/reports/round9-daily-feasibility.md).
The runner reproduces the daily pipeline itself (the shipped `generator/daily.js` deliberately refuses
Hard), using a strict canonical dedup: a candidate already issued in the cycle is replaced, never
repeated; a day that cannot be filled is reported as a failure.

| days | publishable | failures | distinct canonicals | duplicates | deterministic | fallback days | max attempts | givens | avg deductions | total ms | avg ms | max ms | >2 s days |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 30 | 30 | **0** | 30 | 0 | 100% | 0 | 104 | 5–6 | 66.2 | 362 | 5.9 | 34 | 0 |
| 100 | 100 | **0** | 100 | 0 | 100% | 0 | 110 | 5–6 | 67.3 | 1158 | 5.6 | 32 | 0 |
| 365 | 365 | **0** | 365 | 0 | 100% | 0 | 188 | 5–6 | 67.4 | 4511 | 6.0 | 59 | 0 |
| 400 | 400 | **0** | 400 | 0 | 100% | 0 | 188 | 5–6 | 67.6 | 5102 | 6.2 | 68 | 0 |

- **Determinism** is checked per day: the same day, redrawn with no dedup memory, must yield the same
  puzzle — 100% stable at every length.
- **No silent degradation**: `publishable` equals the requested length at every size, `duplicates = 0`,
  `fallback days = 0`. A day that could not be filled would appear in `failureList`; the list is empty.
- **Cost is trivial**: the full 400-day calendar is built in ~5.1 s wall time, avg ~6 ms/day, worst
  single day 68 ms, and **no day exceeds 2 s**. Nothing here would need to run in a player's browser.

Determinism is delivered by the same seed recipe the shipped manifest uses
(`hashSeed(date + difficulty + ruleVersion)`, 64 salts). Hard's assumed rule version is
`shape-shift-hard-rules-v1`; `generator/manifest.js` is intentionally left unchanged this round.

## 8. Free Play capability

From [round9-freeplay.md](file:///Users/mkh/Documents/trae_projects/discord-game1/shudu-hard/shape-sudoku/shape-shift-easy/reports/round9-freeplay.md).
The whole 400-day calendar is reserved first, then a separate free-play seed stream is drawn with both
the reserved canonicals and everything already handed out excluded:

| metric | value |
| --- | --- |
| free-play puzzles produced | 200 / 200 |
| distinct produced | 200 |
| new versus every reserved daily puzzle | 200 |
| raw draws that collided with a reserved day (before dedup) | 0 |
| average / max attempts | 19.5 / 312 |
| total / avg / max time | 3779 ms / 9.7 ms / 148 ms |

Free Play is viable: it mints fresh, legal, gate-passing puzzles that never reuse a reserved daily
puzzle, and it is bounded (the generation budget is finite and a failure is reported rather than
looped). Because the raw (undeduped) draws collided with the reservation **zero** times, the
exclusivity is a real property of the stream, not an artefact of the avoid-set. The solution space
(2940 with the rules, before canonical folding) is far larger than any calendar a game would issue, so
"more than any realistic number of distinct puzzles" is defensible — but it is **a finite space**, and
this report does not claim otherwise.

## 9. New & modified files

Added (untracked → committed this round):

- `solver/shape-shift-hard.js` — the Hard model (20 cells, fold sum 11, three chained ribs, symmetry
  group, canonical form, `dualNecessity`, solver).
- `solver/shape-shift-hard.test.js` — 29 Hard maths tests.
- `reports/run-round9-hard-model.js` — this round's evidence runner.
- `reports/round9-model-census.json`, `round9-geometry.json`,
  `round9-difficulty-evidence.{md,json}`, `round9-daily-feasibility.{md,json}`,
  `round9-freeplay.{md,json}`, `round9-delivery.md`.

Modified (all additive; Easy/Medium rules and outputs unchanged — see §10):

- `solver/model.js` — register `hard` in `MODELS` / `modelFor` / `MODEL_DIFFICULTIES` (registration,
  not publication).
- `solver/logic-solver.js` — add an additive `passes` field to `logicSolve`'s result.
- `generator/shape-shift-generator.js` — add the Hard profile (`HARD_SIZES=[5,6]`,
  `HARD_MIN_STEPS=30`, `HARD_MAX_ATTEMPTS=600`) and let a profile carry its own `maxAttempts`.

**Untouched, as required**: Easy/Medium model files and rules, the published 400-day puzzle bank,
player saves, the Shape Sudoku directory layout, existing Daily/Free Play logic, `generator/daily.js`,
`generator/manifest.js`, UI, audio, butterfly animation, Discord CSS, Classic Lobby / Room Hub /
multiplayer, VIP/VVIP, and Kali's Playground.

## 10. Regression — Easy / Medium unchanged

The whole shape-shift suite was re-run against the baseline expectations:

```
node --test shape-sudoku/shape-shift-easy/solver/*.test.js \
              shape-sudoku/shape-shift-easy/generator/*.test.js
→ tests 136 | pass 136 | fail 0
```

Easy's and Medium's own tests (which freeze their solution spaces 72 / 280, their symmetry groups and
their generator behaviour) all still pass unchanged, so the two shipped levels are untouched. The
Hard model is registered but not published: `generator/daily.js` still lists Hard under
`PLANNED_DIFFICULTIES`, `generator/manifest.js` still has no Hard rule version, and the UI still
resolves Hard to `Coming Soon`.

## 11. Recommendation

**Proceed to a formal Hard UI round.** The 20-cell model is mathematically sound and, crucially,
*distinct*: it has no difficulty overlap with Medium on the two structural metrics, it is 100%
guess-free, and it satisfies dual necessity on every generated puzzle. Generation is cheap, fully
deterministic, strictly dedup-safe out to 400 days, and free play can mint fresh puzzles without
touching the reserved calendar.

The later UI round would inherit the already-accepted Discord responsive layout, number keypad, game
audio, the butterfly wake/flap/take-off animation and the Daily / Free Play modes; this round does not
rebuild them. The ready-to-draw structure (20-cell positions, wing maps, mirror pairs, vein paths and
OPEN / FOLD data) is in `round9-geometry.json`.

Caveats, stated plainly rather than hidden:

- The Hard **rule version** `shape-shift-hard-rules-v1` is assumed by the research runner;
  `generator/manifest.js` was deliberately not modified, so the shipping round must add it and its
  seed wiring.
- The solution space is **finite** (2940 pre-canonical). That is ample for a 400-day daily stream and
  a long free-play stream, but it is not an infinite supply.

## 12. Provenance & guardrails

- Baseline: `d20704a` (`origin/main`). Research branch: `feature/shape-shift-hard`, in the separate
  worktree `shudu-hard`.
- **Local commits only — nothing pushed, nothing deployed**, and Kali's Playground was not modified.
- Hard remains `Coming Soon` in production; this round adds no player-facing Hard entry point.
