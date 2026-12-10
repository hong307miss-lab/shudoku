# Shape Shift &ndash; Easy / Medium : math rule validation &amp; daily challenge verification (rounds 2&ndash;6.1)

Scope: the first original Kali's Shape Sudoku variant, **Shape Shift** (Series `shape`, Variant `shape-shift`, Difficulties `easy` and `medium`). This document reports whether each unlocked rule system is solvable, whether the fold rule and the rib rule are *each individually necessary*, whether a puzzle can be solved by short recorded logic steps without guessing, and whether a daily challenge can be generated reliably and without repeating an equivalent puzzle. Nothing here touches the production Classic / Ranked / Co-op / Versus / Theme Rooms runtime.

Round 2 changes the definition of "verified": a puzzle is no longer accepted merely because it has a unique solution. It must pass a **dual-necessity gate** and a **human-logic gate** (see &sect;4 and &sect;5).

Round 3 adds the **rule-preserving symmetry group** and canonical dedup (&sect;10), an **immutable daily release manifest**, and the **playable butterfly prototype** with its browser acceptance run (&sect;11).

Round 5 adds the one-off OPEN/FOLD two-view introduction to the UI (&sect;11.5 and &sect;11.7).

**Round 6.1 separates the two levels into two rule models.** Easy keeps the frozen 6-cell wing it shipped with; Medium stops being "Easy on the same board with a step-count floor" and gets its **own** locked rule system: an 8-cell wing, a value domain of `1..8`, a fold sum of 9 and four four-cell ribs (&sect;1.2). The two models live in separate files, are chosen by difficulty through `solver/model.js`, carry **separate rule versions** and **separate daily manifests and save slots** (&sect;7, &sect;10.5). The Easy board, its published dates and its puzzles are byte-for-byte unchanged. The felt difficulty of Medium is now measured against the geometry rather than against a single step count (&sect;8.3, `reports/medium-difficulty-evidence.md`).

Everything below is reproducible from the code in `shape-sudoku/shape-shift-easy/`:

| Deliverable | Path |
| --- | --- |
| Easy model: solver / validator + dual-necessity spaces + symmetry group | `solver/shape-shift.js` |
| Easy model assertions | `solver/shape-shift.test.js` |
| Medium model: 8-cell wing solver / validator (round 6.1) | `solver/shape-shift-medium.js` |
| Medium model assertions | `solver/shape-shift-medium.test.js` |
| Model registry &mdash; level name &rarr; rule set | `solver/model.js` |
| Human-logic solver (records steps, model-parameterised) | `solver/logic-solver.js` |
| Logic-solver assertions | `solver/logic-solver.test.js` |
| Structured data definition (Easy sheet + Medium profile) | `spec/shape-shift-easy.spec.json` |
| Gated generator (canonical-aware, model-parameterised) | `generator/shape-shift-generator.js` |
| Daily challenge | `generator/daily.js` |
| Generator assertions | `generator/shape-shift-generator.test.js` |
| Immutable daily release manifest (per-level rule version) | `generator/manifest.js` |
| Manifest assertions | `generator/manifest.test.js` |
| Sample verification runner (30 / 100 / 365 days, per level) | `reports/run-daily-sample.js` |
| Structured difficulty evidence runner (round 6.1, task 3) | `reports/run-medium-difficulty-evidence.js` |
| Difficulty evidence report | `reports/medium-difficulty-evidence.{md,json}` |
| Manifest snapshot builder | `reports/build-manifest-snapshot.js` |
| Browser bundle of the one engine | `build-engine.js` &rarr; `ui/engine.js` |
| Playable game state (pure logic, model-parameterised) | `ui/game-state.js` |
| Game-state assertions | `ui/game-state.test.js` |
| Playable butterfly UI | `ui/index.html`, `ui/styles.css`, `ui/app.js` |
| Browser acceptance runner | `ui/browser-acceptance.cjs` |
| Browser acceptance report | `reports/browser-acceptance.{md,json}` |
| Visual demo (round 2, static) | `demo/butterfly.html` |

---

## 1. Locked design inputs

Both levels share the **canvas** (9 columns &times; 5 rows, butterfly silhouette) and the **fold-pair map** `L_i &harr; R_i` (the reflection `c -> 10 - c` about the body). Everything else is per level.

### 1.1 Easy (frozen since round 5)

- Fillable cells: 12 = 6 left-wing (`L1..L6`) + 6 right-wing (`R1..R6`).
- Body: 4 decorative cells `B1..B4` on the centre column, **not fillable**.
- Coordinates (locked, verified in `solver/shape-shift.test.js`):
  `L1(1,3) L2(2,2) L3(2,3) L4(3,1) L5(3,2) L6(4,2)`,
  `R1(1,7) R2(2,8) R3(2,7) R4(3,9) R5(3,8) R6(4,8)`,
  `B1(1,5) B2(2,5) B3(3,5) B4(4,5)`.
- Value domain: `1..6`.
- **Rule A** &mdash; each wing uses `1..6` exactly once.
- **Rule B** &mdash; each fold pair sums to 7: `L_i + R_i = 7`.
- **Rule C** &mdash; each wing rib is strictly monotonic.
  Ribs: `V-LA L1→L3→L5`, `V-LB L2→L3`, `V-LC L4→L5→L6`, `V-RA R1→R3→R5`, `V-RB R2→R3`, `V-RC R4→R5→R6`.

### 1.2 Medium (round 6.1)

This is **not** the Easy rule set applied to more cells. The wing, the value domain, the fold constant and the rib geometry were all re-derived, and `solver/shape-shift-medium.js` enumerates its own solution spaces from them.

- Fillable cells: 16 = 8 left-wing (`L1..L8`) + 8 right-wing (`R1..R8`).
- Body: 5 decorative cells `B1..B5` on the centre column, **not fillable**.
- Coordinates (locked, verified in `solver/shape-shift-medium.test.js`):
  `L1(1,4) L2(2,3) L3(2,4) L4(3,2) L5(3,1) L6(4,2) L7(4,3) L8(5,3)`,
  `R1(1,6) R2(2,7) R3(2,6) R4(3,8) R5(3,9) R6(4,8) R7(4,7) R8(5,7)`,
  `B1(1,5) B2(2,5) B3(3,5) B4(4,5) B5(5,5)`.
- Value domain: `1..8`.
- **Rule A** &mdash; each wing uses `1..8` exactly once.
- **Rule B** &mdash; each fold pair sums to 9: `L_i + R_i = 9`.
- **Rule C** &mdash; each wing rib is strictly monotonic, on **four four-cell ribs**:
  `V-LA L1→L2→L3→L4` and `V-LB L5→L6→L7→L8` (the upper and lower lobes of the left wing),
  `V-RA R1→R2→R3→R4` and `V-RB R5→R6→R7→R8` (the same on the right).

Each wing carries two cells more than Easy's, one row further down, and the wing is widest at row 3 (`L5`/`R5` at columns 1/9). The butterfly silhouette therefore still has a distinct upper and lower lobe, and the UI draws a longer, deeper hindwing lobe for the bigger wing so those extra cells stay *inside* the wing the player is reasoning about (&sect;11.5, geometry suite).

### Butterfly silhouette

The shape is a real butterfly, not a rectangle: every row 1&ndash;4 (Easy) / 1&ndash;5 (Medium) carries one left cell and one right cell flanking the central body, and the wings are widest at row 3. The solver tests `the silhouette is butterfly-like` (Easy) and the Medium model test assert the same facts on each board.

---

## 2. Solvability and the size of each rule-space

Rule B is a bijection: `R_i = FOLD_SUM − L_i`. Therefore **the entire solution space equals the set of admissible left-wing permutations** &mdash; nothing about the right wing is independent. Because of that, dropping Rule B factorises the problem: each wing independently ranges over its A+C space.

### 2.1 Easy

| Rule set | Solution count | Meaning |
| --- | --- | --- |
| A + B (no ribs) | **720** | every permutation of `1..6` on the left wing |
| A + B + C (full rules) | **72** | Rule C cuts the space to 10% |
| A + C (no folds) | **5184** = 72 &times; 72 | each wing independently in the 72-board A+C space |

Measured directly (`solver/shape-shift.test.js`): `solutionLefts().length === 72`, `countSolutionsNoVeins({}) === 720`, `countSolutionsNoFolds({}) === 5184`, and all 72 are complete, rule-valid boards.

### 2.2 Medium

| Rule set | Solution count | Meaning |
| --- | --- | --- |
| A + B (no ribs) | **40320** = 8! | every permutation of `1..8` on the left wing |
| A + B + C (full rules) | **280** | Rule C cuts the space to 0.7% |
| A + C (no folds) | **78400** = 280 &times; 280 | each wing independently in the 280-board A+C space |

Measured directly (`solver/shape-shift-medium.test.js`): `solutionLefts().length === 280`, `allLeftPermutations().length === 40320`, `countSolutions({}) === 280`, `countSolutionsNoVeins({}) === 40320`, `countSolutionsNoFolds({}) === 78400`.

Two exact closed forms keep generation fast: `countSolutionsNoVeins` counts the free left positions (`free!`) instead of scanning 8! permutations per candidate, and `countSolutionsNoFolds` multiplies the two wings' left-permutation counts (they are independent once Rule B is gone). Both are asserted against brute force in `solver/shape-shift-medium.test.js`.

**Conclusion: both rule systems are solvable, and neither is trivially over-determined.** Medium's full-rule space is 280 boards (vs Easy's 72) and its rib rule removes 99.3% of the A+B space (vs Easy's 90%).

---

## 3. Rule diagnosis: which ribs actually do work? (task 4)

### 3.1 Easy &mdash; two of the six ribs are decoration

The six "ribs" are not equal. A rib of **two** cells can never violate strict monotonicity once its two values differ &mdash; and Rule A already forces them to differ. So a two-cell rib is a tautology:

> For all **720** A+B boards, the two-cell ribs `V-LB (L2,L3)` and `V-RB (R2,R3)` are strictly monotonic. **0 violations.** They carry **no** deduction power; they are decorative lines.

The three-cell ribs are where the power lives:

| Rib family | Cells | Effect on the A+B space |
| --- | --- | --- |
| `V-LA`, `V-LC`, `V-RA`, `V-RC` (3 cells) | e.g. `L1→L3→L5` | keep **72** of 720 boards &mdash; **effective** |
| `V-LB`, `V-RB` (2 cells) | e.g. `L2→L3` | keep **720** of 720 boards &mdash; **decorative** |

Measured: filtering the 720 left wings by the three-cell ribs alone leaves exactly 72; filtering by the two-cell ribs alone leaves 720; filtering by all six leaves 72.

**Diagnosis:** the rib rule is real and necessary, but only for four of the six ribs. Presenting `V-LB`/`V-RB` as if they constrain the player would be misleading. `ui/styles.css` / `ui/app.js` therefore draw them dashed and the rules surface marks them decoration &mdash; and, since `update()` only ever runs Rule C over `model.effectiveVeins()`, a decorative rib can never silently start constraining the game.

### 3.2 Medium &mdash; every rib constrains

Medium's ribs are all four cells long (two per wing: the upper lobe and the lower lobe), so **all four are effective** and `decorativeVeins()` is empty. There is no tautological rib to explain away and no split between "drawn" and "obeyed" ribs: the four strokes the player sees are exactly the four the solver uses. This is asserted in `solver/shape-shift-medium.test.js` (`decorativeVeins()` is empty; `effectiveVeins()` has four entries of four cells).

**Minimal improvement, still not applied to Easy (Rule C is locked for the Easy board):**

1. Recommended now: in the rules surface and in the demo, mark the two-cell Easy ribs as *decorative / auto-satisfied*, and keep them purely as wing veins. No code change.
2. Optional later: redefine Easy's `V-LB`, `V-RB` as three-cell ribs so that every ribbon constrains. This is a Rule C geometry change and is explicitly out of scope while the Easy board is frozen.

Rule C itself, its monotonic form and Easy's four effective ribs are **unchanged**.

---

## 4. The dual-necessity hard gate (task 1)

Round 1 accepted a puzzle if it had a unique solution. That is not enough: a puzzle can be unique for reasons that have nothing to do with the Shape Shift fold or ribs, in which case it does not sell the variant.

Every puzzle now runs **three** solves, through the level's own model (`model.dualNecessity(givens)`):

1. **full rules** &mdash; `countSolutions` under A+B+C;
2. **no folds** &mdash; `countSolutionsNoFolds` (Rule B removed);
3. **no ribs** &mdash; `countSolutionsNoVeins` (Rule C removed).

The gate passes only when **all three** hold:

| Condition | Requirement | Why |
| --- | --- | --- |
| full rules | exactly **1** | the puzzle is well-posed |
| no folds | **&ge; 2** | the fold rule is genuinely required to pin the solution |
| no ribs | **&ge; 2** | the rib rule is genuinely required to pin the solution |

`pass = full === 1 && noFolds >= 2 && noVeins >= 2`. A puzzle that is merely unique is **rejected**. The gate is the same contract for both levels; only the model behind it differs.

**Why very large clue counts can never pass:** as the clue count grows the fold/rib constraints stop being *necessary* &mdash; the givens alone pin the board, so `noFolds` or `noVeins` collapses to 1. On the Easy board an exhaustive scan over all clue subsets shows the largest subset that still passes the gate has **7** clues. Medium's 16-cell board is far looser (a 4&ndash;5 clue puzzle still leaves 10&ndash;280 solutions once a rule family is dropped &mdash; see `reports/medium-difficulty-evidence.md`), so its band stays around a quarter of the board, the same ratio Easy uses.

---

## 5. Redefining "Easy": short recorded logic, no guessing (task 2)

Easy is no longer defined by a fixed 6&ndash;9 clues. It is defined by **how a human solves it**. `solver/logic-solver.js :: logicSolve(givens, model)` propagates the three rules to a fixpoint and records every deduction:

- **Rule A** &mdash; a value fixed in a wing is removed from the rest of that wing;
- **Rule B** &mdash; a cell keeps `v` only if its mirror can still take `FOLD_SUM − v`;
- **Rule C** &mdash; a cell keeps `v` only if some strictly monotonic completion of an **effective** rib still allows `v`.

The solver takes the model as a parameter, so one implementation drives both levels. Round 6.1 generalised Rule C from Easy's hard-coded three-cell triple to **a rib of any length**: the feasible values come from a forward/backward monotonic reachability pass (`directionFeasible` / `ribFeasible`), which is exact for a four-cell rib and still exactly reproduces the old three-cell behaviour on Easy. The recorded step format `{ rule, cell, detail, removed }` is unchanged.

Round 6.1 also generalised the *reported* rule set: the solver walks `model.effectiveVeins()`, so Easy skips its two decorative ribs and Medium walks all four of its four-cell ribs &mdash; without either level knowing about the other.

Each recorded step carries `{ rule, cell, detail, removed }`. The solver reports `solved` when it reaches a full assignment, and `needsGuessing` otherwise. **A puzzle only counts as publishable if `solved` is reached with no guessing AND both Rules B and C were actually used.**

### Measured solve rate by clue count (Easy board)

| givens | solvable with pure logic |
| --- | --- |
| 2 | 57.1% |
| 3 | 97.5% |
| 4 | **100%** |
| 5 | **100%** |
| 6 | **100%** |
| 7 | **100%** |

So the Easy band is set to **3&ndash;4 givens**: below 3 it is not reliably guess-free; at 3&ndash;4 (with 4 as the fallback) the puzzle passes the dual-necessity gate *and* is always solvable by short logic.

> **Round-5 update:** play-testing showed 4&ndash;6 clues made Easy read rather than reason (a 12-cell board with `L_i + R_i = 7` has only six independent values, so four clues already pin most of it). Easy now prefers the leanest guess-free puzzles the gate allows &mdash; `EASY_SIZES = [3, 4]`. Uniqueness, dual necessity and no-guessing are unchanged; only the *clue band* moved. See `generator/shape-shift-generator.js`.

### Worked example &mdash; `shape-shift-easy-2026-12-07`

Givens: `L2=4`, `R1=1`, `R2=3`, `R4=2` (4 clues). Gate: `full=1, noFolds=12, noVeins=6` &rarr; **pass**. Solved in **29 recorded steps** using **all of A, B, C**; no guess. The steps read, in order:

| # | rule | cell | removed | where it came from |
| --- | --- | --- | --- | --- |
| 1&ndash;5 | A | `L1,L3,L4,L5,L6` | `4` | `L2=4` already used on the left wing |
| 6&ndash;8 | A | `R3,R5,R6` | `1` | `R1=1` already used on the right wing |
| 9&ndash;11 | A | `R3,R5,R6` | `3` | `R2=3` |
| 12&ndash;14 | A | `R3,R5,R6` | `2` | `R4=2` |
| 15 | B | `L1` | `1,2,3,5` | `R1=1` &rArr; `L1` must be `6` (its mirror can't take `7−v`) **&larr; fold** |
| 16&ndash;19 | B | `L3,L4,L5,L6` | several | mirror of `R3,R4,R5,R6` fixed by step 15 **&larr; fold** |
| 20&ndash;23 | C | `L3,L5,L6` | `1,3,2` | `V-LA` / `V-LC` have no monotonic completion **&larr; ribs** |
| 24&ndash;27 | C | `R3,R5,R6` | `6,4,4,5` | `V-RA` / `V-RC` have no monotonic completion **&larr; ribs** |
| 28&ndash;29 | A | `L3,R3` | `2,5` | the newly fixed values complete the wings |

Reading of the gates: the puzzle is guess-free (`solved: true`), it *needs* the fold (Rule B) to fix `L1`, and it *needs* the ribs (Rule C) to close `V-LA`/`V-LC`/`V-RA`/`V-RC`. Both Shape Shift mechanics are load-bearing for the player, not just for the solver. The Medium counterpart of this table is in &sect;8.5.

---

## 6. Generator: solution &rarr; gated puzzle

`generator/shape-shift-generator.js` implements the pipeline:

1. **generate a complete solution** &mdash; pick an admissible left wing from the level's model, extend via Rule B;
2. **generate candidate clue sets** &mdash; draw a clue subset from the solution using the level's clue band (`EASY_SIZES = [3, 4]`, `MEDIUM_SIZES = [4, 5]`);
3. **gate 1 (dual necessity)** &mdash; reject anything that is not unique-only-under-A+B+C;
4. **gate 2 (human logic)** &mdash; reject anything `logicSolve` cannot finish without guessing, or that never uses Rules B and C;
5. **gate 3 (difficulty floor)** &mdash; on levels that ask for one, reject anything with fewer than `minSteps` recorded deductions (`too-shallow`);
6. **verify** &mdash; `validatePuzzle` must report `unique: true`.

The level is resolved once, from its name, and everything else follows from it: `modelFor(difficulty)` picks the rule model, `profileFor(difficulty)` picks the clue band and the floor. `evaluateClues(givens, minSteps, model)`, `model.canonicalSignature(givens)` and `model.CELL_IDS` mean a Medium candidate is never judged by Easy's rules, and an Easy candidate is never judged by Medium's.

Search is **bounded**: `DEFAULT_MAX_ATTEMPTS = 120` random candidate sets; if none pass, the generator runs a **deterministic finite enumeration** of clue sets (`usedFallback: true`) so it always terminates with either a gated puzzle or an explicit failure &mdash; it never loops forever. Every rejection is counted and its reason recorded (`gate`, `needs-guessing`, `too-shallow`, `duplicate`).

---

## 7. Daily challenge

Product rules implemented (`generator/daily.js`):

- Difficulty: **`easy` and `medium` are implemented**, each with its own puzzle id, its own board, its own rule version and its own storage namespace; `hard` / `hell` keep the interface and naming only and throw `not implemented`. The implemented set lives in `IMPLEMENTED_DIFFICULTIES` (`generator/daily.js`); the levels' generation parameters live in `DIFFICULTY_PROFILES` (`generator/shape-shift-generator.js`), so the daily stream, the manifest builder and the round-2 API all resolve a level by name the same way.
- **Rule version** (round 6.1): `RULE_VERSIONS = { easy: 'shape-shift-easy-rules-v3', medium: 'shape-shift-medium-rules-v1' }`, read through `ruleVersionFor(difficulty)`. The version is part of the puzzle identity (`<id>@<ruleVersion>`) and of the save key, so a rules change can never silently re-serve an old day's board, and a **pre-6.1 twelve-cell Medium save can never be restored onto the sixteen-cell board** (asserted in `ui/game-state.test.js`).
- Time zone: **`Asia/Tokyo`**.
- Puzzle id: **`shape-shift-easy-YYYY-MM-DD`** / **`shape-shift-medium-YYYY-MM-DD`** (Tokyo calendar day).
- The puzzle is a **pure function of the date** (plus difficulty and rule version): `seed = FNV1a(puzzleId)`. Consequences:
  - reopening the same day &rarr; the same id, the same seed, the **same puzzle**;
  - a refresh can **never** yield a second puzzle;
  - the next Tokyo day &rarr; a new id and a new puzzle.
- "Resume the same day's progress" and "no second puzzle on refresh" therefore fall out of determinism rather than of stored state &mdash; no server-side lock-in is required for those two guarantees.
- Editing the Medium rules cannot disturb Easy: the two levels share no seed, no clue band and no model, and the Easy daily manifest snapshot (`ui/daily-manifest.js`) is not touched by a Medium run.

Verified in `generator/shape-shift-generator.test.js` and `generator/manifest.test.js`: the date key respects Tokyo (an instant at `2026-12-06T16:00Z` maps to `2026-12-07`, but to `2026-12-06` in UTC), same-day regeneration is byte-identical, the next day differs, and each level resolves under its own rule version.

---

## 8. Sample verification (30 / 100 / 365 days)

Run: `node shape-sudoku/shape-shift-easy/reports/run-daily-sample.js <days> <start> [difficulty]`
(from the repository root; defaults `30` days from `2026-12-07` on `easy`).

Reports: `reports/daily-sample-<days>d.{md,json}` for Easy, and `reports/daily-sample-<difficulty>-<days>d.{md,json}` for any other level, so a Medium run never overwrites the Easy baseline.

### 8.1 Easy

| Metric | 30 d | 100 d | 365 d |
| --- | --- | --- | --- |
| span start &rarr; end | 2026-12-07 &rarr; 2027-01-05 | &rarr; 2027-03-16 | &rarr; 2027-12-06 |
| days | 30 | 100 | 365 |
| **publishable (all checks passed)** | **30** | **100** | **365** |
| failures | 0 | 0 | 0 |
| **dual-necessity pass rate** | **100%** | **100%** | **100%** |
| **human-logic (no guessing) pass rate** | **100%** | **100%** | **100%** |
| same-day stability rate | 100% | 100% | 100% |
| difficulty floor (min recorded deductions) | 0 | 0 | 0 |
| average logic steps | 28.8 | 27.7 | 27.9 |
| givens range | 3&ndash;4 | 3&ndash;4 | 3&ndash;4 |
| total rejected candidates | 60 | 229 | 797 |
| max attempts in one day | 12 | 15 | 15 |
| average attempts per day | 3.00 | 3.29 | 3.18 |
| days needing the deterministic fallback | 0 | 0 | 0 |
| generation time (total / avg / max) | 345 / 5.97 / 68 ms | 1061 / 5.37 / 55 ms | 3302 / 4.37 / 66 ms |
| distinct puzzle payloads | 30 / 30 | 99 / 100 | 362 / 365 |
| distinct up to mirror symmetry | 30 / 30 | 97 / 100 | 354 / 365 |
| distinct up to the FULL symmetry group | 30 / 30 | 97 / 100 | **336 / 365** |
| equivalent to an earlier day (full group) | 0 | 3 | 29 |

Easy's numbers are unchanged from round 5 &mdash; the level was not touched by round 6.1, and its published daily list is byte-for-byte the same.

### 8.2 Medium (round 6.1 &mdash; the extended butterfly)

Medium runs the **same three gates** as Easy, on its **own rule model** (`solver/shape-shift-medium.js`): an 8-cell wing, values `1..8`, fold sum 9, four four-cell ribs. The clue band is `MEDIUM_SIZES = [4, 5]` (about a quarter of the 16 cells, the same ratio Easy uses) and a light floor of `MEDIUM_MIN_STEPS = 24` trims only the shallowest tail.

| Metric | 30 d | 100 d | 365 d |
| --- | --- | --- | --- |
| span start &rarr; end | 2026-12-07 &rarr; 2027-01-05 | &rarr; 2027-03-16 | &rarr; 2027-12-06 |
| days | 30 | 100 | 365 |
| **publishable (all checks passed)** | **30** | **100** | **365** |
| failures | 0 | 0 | 0 |
| **dual-necessity pass rate** | **100%** | **100%** | **100%** |
| **human-logic (no guessing) pass rate** | **100%** | **100%** | **100%** |
| same-day stability rate | 100% | 100% | 100% |
| difficulty floor (min recorded deductions) | 24 | 24 | 24 |
| **average logic steps** | **46.5** | **45.7** | **45.4** |
| givens range | 4&ndash;5 | 4&ndash;5 | 4&ndash;5 |
| total rejected candidates | 43 | 220 | 1014 |
| max attempts in one day | 8 | 14 | 36 |
| average attempts per day | 2.43 | 3.20 | 3.78 |
| days needing the deterministic fallback | 0 | 0 | 0 |
| generation time (total / avg / max) | 700 / 16.5 / 391 ms | 1170 / 6.7 / 337 ms | 3557 / 5.2 / 409 ms |
| distinct puzzle payloads | 30 / 30 | 100 / 100 | 363 / 365 |
| distinct up to mirror symmetry | 30 / 30 | 100 / 100 | 363 / 365 |
| distinct up to the FULL symmetry group | 30 / 30 | 100 / 100 | **362 / 365** |
| equivalent to an earlier day (full group) | 0 | 0 | 3 |

Every Medium day in every span: generated, **legal**, **unique under full rules**, **unique only because of BOTH the fold and the rib rule**, **solvable with no guessing**, and stable under same-day regeneration &mdash; exactly the same guarantees Easy carries. Rule version: `shape-shift-medium-rules-v1`. Equivalence kinds among the 3 equivalent 365-day days: `mirror+revA+revB+complement` &times;1, `identity` &times;2 (Medium's symmetry group is bigger &mdash; &sect;10.2). The strict canonical-dedup run publishes **365 / 365 distinct Medium puzzles with 0 failures**, replacing exactly one naive-stream collision (`revA+swapAB+complement`).

### 8.3 Why Medium is harder than Easy (round 6.1, task 3)

Round 5 made Medium "Easy plus more recorded steps". Play-testing showed that is not a difficulty a player can feel, so round 6.1 moves the lever back to the geometry and the runner `reports/run-medium-difficulty-evidence.js` measures it on 12 representative days of the shipped daily stream (both levels, same dates):

| | Easy | Medium |
| --- | --- | --- |
| fillable cells / value domain | 12 / `1..6` | 16 / `1..8` |
| fold sum | 7 | 9 |
| ribs, all effective | 4 effective + 2 decorative (3 cells) | 4 effective, no decoration (4 cells) |
| A+B+C solution space | 72 | 280 |
| clues per day | 3&ndash;4 | 4&ndash;5 |
| recorded deductions | 18&ndash;34, avg **29.2** | 31&ndash;52, avg **42.4** |
| of which fold (B) / rib (C) | 8.3 / 5.2 | 10.4 / 8.7 |
| deductions that cross the body (B) | 8.3 | 10.4 |
| cells left unpinned with the wing rule alone | 8.4 | 11.7 |
| cells left unpinned with the fold dropped (A+C) | 7.6 | 9.2 |
| cells left unpinned with the ribs dropped (A+B) | 5.2 | 7.7 |
| solutions with the fold dropped | 39 | 117.5 |
| solutions with the ribs dropped | 4.3 | 34 |
| days needing all three rules | 12 / 12 | 12 / 12 |

What that says, in order of importance:

- **Both mechanics are load-bearing on both levels.** Every sampled day uses Rules A, B *and* C; no day is solvable by reading one wing.
- **The wing rule alone pins nothing** (the "unpinned" count equals cells minus clues on both boards). The fold and the ribs do all the pinning &mdash; on Medium there is simply more of the board for them to pin, and more ways to be wrong: dropping the fold leaves **117.5** solutions on average (vs 39 on Easy) and dropping the ribs leaves **34** (vs 4.3).
- **The reasoning crosses the body more often.** Rule B deductions *always* link a cell to its mirror, so they measure how often the player must reason through the body rather than inside one wing: 10.4 per Medium day vs 8.3 per Easy day, on a longer step list.
- **The cascade is longer.** The worked example in &sect;8.5 shows a Medium day where the rib rule has to prune the wing before the wing rule can pin its next two cells, and those two fixes then let the ribs prune four more.
- **The floor is not the lever.** Every gate-passing Medium puzzle already records far more than 24 deductions (min 31 across the sampled days, min 24 over the full year), so `MEDIUM_MIN_STEPS` only trims the shallowest tail; the model is what makes the level.

Run it: `node shape-sudoku/shape-shift-easy/reports/run-medium-difficulty-evidence.js`. Output: `reports/medium-difficulty-evidence.{md,json}`.

#### 8.3.1 Choosing the Medium parameters

- **Clue band `4..5`.** Four clues is the leanest Medium puzzle the gate accepts reliably; five is the same quarter-of-the-board ratio, but by construction not the difficulty lever (the clue band is shared *on purpose* between the two levels: the felt difference is how much has to be *deduced*, which the rule model and the board size set).
- **Floor `24`.** Measured over the whole year: Medium's minimum recorded step count is 24 and its average 45.4, so the floor rejects only the shallowest tail (avg 3.78 attempts/day, 1014 rejections over 365 days, 0 fallback days). It is applied **after** the uniqueness, dual-necessity and no-guessing gates pass, and only rejects candidates they have already accepted.
- **Cost.** 5.2 ms/day average over the year, versus 4.37 ms for Easy. Well inside any daily budget; no infinite-loop risk.

### 8.4 Duplication

- **No exact duplicates** beyond the expected birthday-style collisions in the raw per-day stream; the strict release run resolves every one of them (&sect;10.4).
- Medium's stream is *cleaner* than Easy's (363/365 distinct payloads and 362/365 under the full group, vs Easy's 362/365 and 336/365), because its gate is pickier: a 16-cell board with a 9-fold and four-cell ribs admits far fewer equivalent clue layouts.
- The **strict canonical-dedup run still publishes 365/365 distinct puzzles with 0 failures** for both levels, so supply is not the constraint.

Everything above is produced by the runner, not asserted by hand; the stricter gate was kept, never relaxed, to reach these rates.

### 8.5 Worked example &mdash; `shape-shift-medium-2026-12-07`

Givens: 4 clues, 50 recorded deductions. The solver records `rule sequence = AAAAAAAAAAAAAAAAAAAAAAAABBBBBBBBBBBBCCCCCCCCAACCCC`, i.e. `A x24 -> B x12 -> C x8 -> A x2 -> C x4`:

- **A x24** &mdash; `L2=4` etc. are ruled out of the rest of their wing (the wing telling itself what it cannot hold);
- **B x12** &mdash; the fold is consulted across the body twelve times (`R1` loses `1,2,4,6,7`, `L2` loses `1,2,3,5,7`, …); this is where information crosses from one wing to the other;
- **C x8** &mdash; the four-cell ribs rule out values with no monotonic completion (`V-LA` prunes `L3` of `2,3,5`, …);
- **A x2, then C x4 again** &mdash; only after the ribs have pruned the wing does the wing rule pin its next two cells (`L8`, `R8`), and those two fixes let the ribs rule out four more candidates.

That tail is the Medium level: the last answers appear only after the fold and the ribs have handed information back and forth. Twelve of the 50 deductions take place across the body, and no wing can be finished in isolation.

---

## 9. Structured data

See `spec/shape-shift-easy.spec.json` for the machine-readable form of the **Easy** sheet: `canvas`, `shape`, `cells`, `domains`, `mirrorPairs`, `wingRibs` (tagged `effective` / `decorative`) with `wingRibNotes`, `constraints` (Rule A/B/C with `locked` flags and the Rule C `diagnosis`), `solutionSpaces` (720 / 72 / 5184), `puzzleGate` (dual necessity), `difficultyProfile`, `difficultyInterface` (which levels are `implemented`), `task`, and `dailyChallenge`.

`difficultyProfile.medium` points at the **separate** Medium model and records round 6.1's parameters: `givens 4-5`, `minSteps 24`, and a note that the level's difficulty comes from its own geometry (8-cell wing, `1..8`, fold 9, four-cell ribs) rather than from the step floor. Medium's own solution spaces (40320 / 280 / 78400) and symmetry group (order 32) live in `solver/shape-shift-medium.js`, which is the authoritative source for that level.

---

## 10. Round 3 &mdash; the rule-preserving symmetry group and release-grade dedup

### 10.1 The Easy group is order 8, not order 2

Round 2 collapsed only `mirror + complement` (`L_i &harr; R_i`, `v → 7 − v`). That is a subgroup, not the whole story. `solver/shape-shift.js :: geometricSymmetries()` **enumerates** every cell permutation that (a) maps the cell set onto itself preserving each cell's rib-incidence profile, (b) maps the rib set onto itself, and (c) maps the 72-board solution set onto itself.

The enumeration finds exactly **four** geometric symmetries:

| id | action | why it preserves the rules |
| --- | --- | --- |
| `identity` | nothing | &mdash; |
| `mirror` | `L_i &harr; R_i` (reflection about the body) | Rule A is per-wing, Rule B is the pair map itself, Rule C's ribs mirror onto ribs |
| `swap46` | `L4 &harr; L6`, `R4 &harr; R6` | `V-LC = L4→L5→L6` maps to `L6→L5→L4`, i.e. **the same rib read backwards**. A strictly monotonic sequence reversed is still strictly monotonic, so Rule C survives; every cell stays in its own wing and keeps its rib membership |
| `mirror+swap46` | the composition | &mdash; |

`swap46` was **not** an anticipated symmetry; it was found by the enumeration, then independently confirmed (500 random solutions &times; every enumerated transform &rArr; 2000 valid images). Each of the four permutations also maps the 72-board solution set onto itself, asserted in `shape-shift.test.js`.

Value relabelling is a second, independent axis. Only two maps preserve the rule set: `identity` and `complement` (`v → 7 − v`), because the fold sum is 7 and Rule C is order-based. The **Easy group is therefore the direct product of 4 geometric &times; 2 value = order 8**, exposed as `puzzleSymmetryGroup()` and `symmetryTransforms()`.

| transforms (8) | `identity`, `complement`, `mirror+identity`, `mirror+complement`, `swap46+identity`, `swap46+complement`, `mirror+swap46+identity`, `mirror+swap46+complement` |
| --- | --- |

### 10.2 The Medium group is order 32 (round 6.1)

Enumerating permutations by search is impossible on 16 cells, so `solver/shape-shift-medium.js :: geometricSymmetries()` instead **closes up a group from four rule-preserving generators** and then verifies every element against the full 280-board solution set (a non-symmetry would throw):

| generator | action | why it preserves the rules |
| --- | --- | --- |
| `revA` | `L1&harr;L4, L2&harr;L3`, the same on the right | a strictly monotone rib read backwards is still strictly monotone |
| `revB` | `L5&harr;L8, L6&harr;L7`, the same on the right | the same, for the lower lobe |
| `swapAB` | `L1..L4 &harr; L5..L8`, the same on the right | each rib's cell sequence is carried onto the other rib's sequence in order, so monotonicity survives |
| `mirror` | `L_i &harr; R_i` | rib `LA` maps onto rib `RA` and a fold pair maps to a fold pair |

Those four generate **16** cell permutations; with the two order-preserving value relabellings (`identity`, `complement` = `v -> 9 − v`) the combined group has **order 32**. `canonicalSignature` and `equivalenceKind` are the same API as Easy's, so the dedup layer needed no new concept &mdash; only the level's own model.

### 10.3 Canonical form

`model.canonicalSignature(givens)` applies all of the level's transforms to a clue set, serialises each image with `serializeGivens` (sorted `id=value` pairs, so key order can never change the result), and returns the **lexicographically smallest** string. It is idempotent and invariant under the group, which makes it a usable dedup key.

Two puzzles with the same canonical signature are **the same puzzle to the player** &mdash; a different clue layout, a renamed digit set, or a reversed rib, but no new deduction. `model.equivalenceKind(a, b)` names which transform relates them (`identity`, `mirror`, `revA+revB+complement`, …) and returns `null` for genuinely different puzzles.

### 10.4 Corrected duplication figures (365 days, Easy)

Re-measuring the same 365-day stream with the honest metric (`reports/daily-sample-365d.md`):

| metric | value |
| --- | --- |
| publishable days | 365 / 365 (0 failures) |
| distinct payloads | 362 / 365 |
| distinct up to **mirror+complement** (round-2 metric) | 354 / 365 |
| distinct up to the **full group** (8 transforms) | **336 / 365** |
| days equivalent to an earlier day (full group) | **29** |

Equivalence kinds among those 29: `swap46+complement` &times;8, `mirror+complement` &times;8, `mirror+swap46+identity` &times;5, `identity` &times;3, `complement` &times;3, `swap46+identity` &times;1, `mirror+swap46+complement` &times;1. The round-2 report had claimed mirror was the only class; `swap46` and `complement`-only collisions were invisible to it. That is a reporting correction, **not** a rule change.

Medium's 365-day stream is cleaner (`reports/daily-sample-medium-365d.md`: 363/365 distinct payloads, 362/365 under the full group, 3 equivalent days) &mdash; its bigger domino of rules leaves less room for two days to be the same puzzle.

### 10.5 Strict release manifest

`generator/manifest.js` turns the stream into an **immutable daily list**, one list per level:

- `RULE_VERSIONS = { easy: 'shape-shift-easy-rules-v3', medium: 'shape-shift-medium-rules-v1' }` is part of the puzzle identity: `puzzleIdentity(dateKey, difficulty)` mixes date + difficulty + rule version into the seed, so changing the rules can never silently re-serve an old day's board. The level's own clue band, floor and model ride with every salt, so no Easy-only default can leak into a Medium day.
- `resolveEntry(dateKey, difficulty, avoid)` generates, and **rejects any candidate whose canonical signature is already taken** (reason `duplicate`), retrying with deterministic salted seeds up to `MAX_SALTS = 64`. If no non-equivalent candidate can be found it returns **`null`**, which the manifest reports as a failure &mdash; it never repeats a puzzle and never relaxes the uniqueness or dual-necessity gates.
- `buildManifest({ startDate, days, difficulty })` returns `{ ruleVersion, difficulty, startDate, days, entryCount, uniqueCanonicals, failures, equivalence, entries }`, plus `isCollisionFree`, `verifyManifest`, `serializeManifest` / `parseManifest` for snapshotting.

Measured over 365 days: **365 published, 365 distinct canonical signatures, 0 failures** for *both* levels.

> **Supply verdict:** a full year of daily Shape Shift puzzles is available for **both Easy and Medium** under strict canonical dedup with **zero** failures and **zero** relaxed conditions. The pool is not exhausted; no repeat was forced.

### 10.6 Stable release

`reports/build-manifest-snapshot.js` freezes a manifest to a browser snapshot. Easy keeps its historical global `ui/daily-manifest.js` (`window.ShapeShiftDailyManifest`): 400 days from `2026-12-01` to `2028-01-04`, 400 entries, 0 failures. Round 6.1 gives **Medium its own snapshot** at `ui/daily-manifest-medium.js` (`window.ShapeShiftDailyManifestMedium`), built from the Medium rule version, so the two levels' published lists are independent files and a Medium rebuild cannot alter an Easy day (or vice versa).

The UI reads the level's snapshot first and only falls back to on-the-fly generation for dates outside it. Because each list is a checked-in, immutable artifact keyed by date + difficulty + rule version, the same calendar day resolves to the same puzzle for every player, a redeploy cannot swap the current day's puzzle, and a date rollover cannot delete yesterday's record. The prototype does **not** touch any production server; a real deployment would serve these same snapshots (or equivalent server-side ones) as the source of truth.

---

## 11. Round 3 &mdash; the playable prototype

### 11.1 One engine, two front doors

`build-engine.js` bundles the *same* solver / generator modules the node tests use &mdash; `solver/model.js`, `solver/shape-shift.js`, `solver/shape-shift-medium.js`, `solver/logic-solver.js`, `generator/shape-shift-generator.js`, `generator/daily.js`, `generator/manifest.js`, `ui/game-state.js` &mdash; into `ui/engine.js`, exposing them as `window.ShapeShiftEngine`. The browser demo therefore cannot drift from the validated rules: **there is no second rules engine, and no second Medium implementation**. `ui/game-state.js` holds every player action (select, enter, note, undo, erase, restart, hint) plus autosave and the per-day completion history as pure logic with no DOM, and it reads the cell list, value domain, fold constant and ribs off the puzzle's own model &mdash; so the same code is unit-tested in node for both levels (`ui/game-state.test.js`).

### 11.2 OPEN / FOLD is presentation only

`setFoldView(state, view)` writes one field, `state.foldView`. It never touches `givens`, `values`, `notes`, `history` or `completed`. The UI test asserts, and `ui/game-state.test.js` + the browser run independently confirm:

- entries and clues are byte-identical across a switch;
- a **wrong** entry stays wrong (and still conflicted) through a switch;
- a **full wrong board is never reported complete** by switching views.

`prefers-reduced-motion: reduce` removes the transition and the fold still applies instantly.

### 11.3 Wing ribs in the UI

The rules modal and the legend state that the **four 3-cell veins** are the load-bearing ones and that the **two 2-cell ribs are dashed decoration with no extra rule** &mdash; matching &sect;3.1 exactly, so the Easy rules text never over-promises. On Medium the same surface shows its four four-cell ribs, all of which constrain (&sect;3.2), so the two levels' rule text is drawn from the model rather than hard-coded.

### 11.4 Hints

`hint(state)` prefers `logic-solver`'s own recorded deductions: it looks for a cell whose propagated domain is a singleton and returns it with the `rule` (`A`/`B`/`C`) and `detail` that pinned it. Only if propagation cannot fix any cell does it fall back to the guaranteed-unique solution. It returns `null` (no hint) when the entries are contradictory, so the UI can never show a wrong number. It runs on the level's own model, so a Medium hint is a Medium deduction. Covered by unit tests and re-checked in the browser run (6 consecutive hints, each compared against the true solution).

### 11.5 Browser acceptance (`reports/browser-acceptance.md`)

`ui/browser-acceptance.cjs` serves `ui/` over a throwaway HTTP server and drives **WebKit** through Playwright (Chromium is unavailable in this sandbox). **471 / 471 checks pass**, of which the new round 6.1 Medium suites are:

| area | what is checked |
| --- | --- |
| `layout` &times;6 viewports (1440&times;900, **1280&times;720**, 1226&times;560, 1000&times;520, 390&times;844, 360&times;800) | no horizontal overflow, content fits or scrolls, and all 11 controls (OPEN, FOLD, Notes, Erase, Undo, Hint, Restart, Rules, digit 1, digit 6, pad-erase) are **hit-tested with `elementFromPoint`** &mdash; i.e. actually clickable, not covered |
| **`layout-medium` &times;6 viewports** | the same no-overflow / reachability contract on the 16-cell board, plus every control **and the number pad 1&ndash;8** hit-tested, plus a representative cell from each wing row (`L1, L5, L8, R1, R5, R8`) hit-tested &mdash; the four Medium-only cells are all clickable targets |
| **`geometry/medium`** | all **16** cells sit inside their wing silhouette, none covers the body, the four Medium-only cells (`L7, L8, R7, R8`) are drawn, folding moves the wing cells, folded cells never overlap or land on the body, and a Medium-only cell (`L8`) can be clicked and filled |
| fold &times;3 sizes | the wings measurably move toward the body, the L1/R1 gap shrinks, the folded cells do **not** fully overlap (still readable), real pointer clicks land on folded `L1` / `R1`, clicks still land after switching back to OPEN, values and clues are unchanged, and a wrong entry stays wrong through the switch |
| **`fold-medium` &times;2 sizes** | FOLD renders **8** pair cards holding **16** real slots, laid out in a wider grid than Easy's 6, the FOLD copy and the one-off guide both name the Medium rule ("8 pairs … each pair adding up to 9"), every pair readout states `= 9`, folding causes no horizontal overflow, every slot is hittable, and a value typed in the fold workspace lands on the board |
| interaction | given cells reject input, entry / notes / undo / erase / restart behave, the number pad works, 6 consecutive hints all match the solution, a reload restores the autosaved position, a correct completion is detected and recorded, a **full but wrong** board is not, history is per date and is not overwritten, and the same date re-resolves to the same puzzle |
| difficulty switch | **Easy and Medium play**; **Hard and Hell are disabled and provably inert** (clicking them changes nothing, `setDifficulty('hell')` is refused). Switching to Medium switches **in place** (no exit from Shape Shift) to a `shape-shift-medium-…` board with **16 cells and 8 pairs** that passes its own gate (`foldsNecessary && veinsNecessary`, `solved`). The two levels keep **separate storage** (`shapeshift-easy:save` and `shapeshift-medium:save` both persist, Easy's board is untouched), and the play controls still work after touching the bar |
| two-view intro | on a first visit the one-off `#viewsGuide` note appears, names **OPEN** and **FOLD** and states that entries do not change, is a note (not a dialog) and **never covers the board**; dismissing it writes `shapeshift-easy:views-guide = '1'`, it never returns on its own (view switches or reload), and it can be asked for again from the Rules panel without clearing the read marker |
| reduced motion | the fold still applies and transitions are suppressed |

Screenshots for the six viewports (plus fold, in-progress and the new Medium board / fold states, e.g. `medium-16cell-board.png`, `medium-<viewport>.png`, `medium-*-fold.png`) are written to `screenshots/shape-shift-easy-ui/` as test artifacts.

The **Universe integration** is proved separately by `universe-shape-shift-acceptance.cjs` (**192 / 192**): the game is reachable from the Universe lobby, only the shipped levels are enterable, entering and leaving is an in-page layer swap, the production entry reveals no answer, the difficulty bar works in-game without touching OAuth / rooms / `gameMode`, and the butterfly's state, style and events never bleed into Classic. The reworked Shape Sudoku **catalogue page** is re-checked by `universe-navigation-acceptance.cjs` (**188 / 188**) at the same six viewports: the Shape catalogue opens, lists the butterflies first, offers no Classic rooms door, and `Back` returns to the Universe root. (The 3-column desktop / 2-column tablet / 1-column mobile reflow of the catalogue is CSS-only and is captured in the screenshots at each viewport.)

### 11.6 Regression

`node --test` from the repository root, Classic / Ranked / Co-op / Versus / Discord-auth / VVIP-theme / Playground suites: **254 tests, 254 pass, 0 fail.** The Shape Shift suite is **127 / 127** (`solver/shape-shift.test.js`, `solver/shape-shift-medium.test.js`, `solver/logic-solver.test.js`, `generator/shape-shift-generator.test.js`, `generator/manifest.test.js`, `ui/game-state.test.js`) &mdash; up from 85 in round 5, the new tests being the Medium model (`shape-shift-medium.test.js`), the manifest's per-level rule versions and the Medium game-state slot isolation. The Classic / Ranked / Co-op / Versus / Discord-auth / VVIP-theme / Playground sources are **untouched** &mdash; the Shape Shift change set is confined to `shape-sudoku/shape-shift-easy/` plus the Shape Sudoku catalogue/registry wiring in `variant-registry.js`, `app.js` and `styles.css`.

### 11.7 Making FOLD legible (round 5)

Play-testing found the fold's *meaning* was unclear &mdash; the board moved but the rule did not read. Three changes, none of which touch the state model (still **one board, one state, two views** per &sect;11.2):

1. **Each view states its own rule.** `OPEN` carries the wing-rule sub-title and `FOLD` carries the mirror-rule sub-title &mdash; named with the level's own numbers ("each wing uses 1&ndash;6 once" / "each pair sums to 7" on Easy, "1&ndash;8" / "sums to 9" on Medium).
2. **A one-off introduction.** On the first open of a level the `#viewsGuide` note explains: *two views; OPEN solves each wing, FOLD checks the mirrored pairs; your entries do not change &mdash; only the rule in focus changes.* It is a note, not a dialog (never covers the board), shown **once per level** (flag `shapeshift-<level>:views-guide`), and can be recalled from the Rules panel.
3. **The fold view shows the pairs as equations.** Every mirrored pair renders its arithmetic from the player's own entries &mdash; `3 + 4 = 7 &#10003;` when both cells are right, `a + b = x` when both are filled but wrong, `4 + ? = 7` when only one side is filled, `? + ? = 7` when neither is. On Medium the same readouts use its own fold constant (`… = 9`, eight pair cards instead of six). This is the rule *stated in the player's own numbers*; it exposes no answer (a `?` is exactly what is unknown).

Both views also highlight the *right* relation for their rule &mdash; OPEN marks the same-wing mate, FOLD marks the mirror partner &mdash; so the highlight itself teaches which pair to reason about.

---

## 12. Reproduce

```bash
# from the repository root
node --test api.daily-date.test.js app.phase-b.policy.test.js app.phase-c.policy.test.js \
  app.phase-d.policy.test.js app.phase-e.universe.test.js app.shape-shift-integration.test.js \
  room-round-engine.test.js room-service.discord-intent.test.js room-service.phase-a.test.js \
  room-service.phase-b.test.js room-service.phase-c.test.js room-service.phase-d.test.js \
  room-service.phase-f.test.js vvip-theme.test.js                      # 254 / 254
node --test shape-sudoku/shape-shift-easy/solver/shape-shift.test.js \
           shape-sudoku/shape-shift-easy/solver/shape-shift-medium.test.js \
           shape-sudoku/shape-shift-easy/solver/logic-solver.test.js \
           shape-sudoku/shape-shift-easy/generator/shape-shift-generator.test.js \
           shape-sudoku/shape-shift-easy/generator/manifest.test.js \
           shape-sudoku/shape-shift-easy/ui/game-state.test.js         # 127 / 127
node shape-sudoku/shape-shift-easy/reports/run-daily-sample.js 30   # Easy
node shape-sudoku/shape-shift-easy/reports/run-daily-sample.js 100
node shape-sudoku/shape-shift-easy/reports/run-daily-sample.js 365
node shape-sudoku/shape-shift-easy/reports/run-daily-sample.js 30 2026-12-07 medium   # Medium
node shape-sudoku/shape-shift-easy/reports/run-daily-sample.js 100 2026-12-07 medium
node shape-sudoku/shape-shift-easy/reports/run-daily-sample.js 365 2026-12-07 medium
node shape-sudoku/shape-shift-easy/reports/run-medium-difficulty-evidence.js          # task 3
node shape-sudoku/shape-shift-easy/reports/build-manifest-snapshot.js                 # refresh the snapshots
# browser runs (Playwright/WebKit; Chromium is unavailable in this sandbox)
NODE_PATH="$(npm root -g)" node shape-sudoku/shape-shift-easy/ui/browser-acceptance.cjs        # 471 / 471
NODE_PATH="$(npm root -g)" node universe-shape-shift-acceptance.cjs                            # 192 / 192
NODE_PATH="$(npm root -g)" node universe-navigation-acceptance.cjs                             # 188 / 188
# rebuild the shared engine after editing any bundled module
node shape-sudoku/shape-shift-easy/build-engine.js
# visual demo: open shape-sudoku/shape-shift-easy/demo/butterfly.html in a browser
```

All assertions above pass. This variant is an independent prototype; it is not wired into the production site, the Playground, or any Railway / Discord deployment.

---

## 13. Verdict

| Question | Answer |
| --- | --- |
| Is each rule system solvable? | yes &mdash; Easy 72 full-rule boards, Medium 280 |
| Is the fold rule necessary? | yes, enforced as a hard gate on every shipped puzzle, both levels |
| Is the rib rule necessary? | yes, enforced as a hard gate, both levels |
| Are all ribs load-bearing? | Easy: **no** &mdash; `V-LB`/`V-RB` are decorative and documented as such. Medium: **yes** &mdash; all four four-cell ribs constrain |
| Is Easy guess-free? | yes &mdash; 100% of every sampled day (30 / 100 / 365) solves with recorded logic, no trial and error |
| Is **Medium** a genuinely different level? | yes &mdash; its **own** model, not Easy rescaled: 16 cells, values `1..8`, fold sum 9, four four-cell ribs, A+B+C space 280 (vs 72), clue band 4&ndash;5, own rule version `shape-shift-medium-rules-v1` |
| Is **Medium** guess-free and gated? | yes &mdash; the same three gates as Easy; 365/365 sampled days publish with 0 failures, avg **45.4** recorded deductions, 100% dual-necessity and 100% no-guessing |
| Are both mechanics visible to the player on both levels? | yes &mdash; every sampled puzzle on either level needs Rules B and C in its recorded steps (12/12 sampled days, all three families) |
| Do Easy and Medium separate? | yes &mdash; and on the geometry, not a number: 12 vs 16 cells, 1&ndash;6 vs 1&ndash;8, fold 7 vs 9, 3-cell vs 4-cell ribs; dropping the fold leaves 39 vs 117.5 solutions and dropping the ribs 4.3 vs 34; recorded deductions 18&ndash;34 (avg 29.2) vs 31&ndash;52 (avg 42.4), with 10.4 vs 8.3 of them crossing the body (`reports/medium-difficulty-evidence.md`) |
| Is a year of daily challenges supplyable? | yes &mdash; 365/365 publishable for **both** levels; strict canonical dedup publishes 365/365 distinct puzzles with 0 failures (Easy naive stream: 336/365 distinct under the order-8 group; Medium: 362/365 under the order-32 group) |
| Can a round-5 Medium save corrupt a round-6.1 board? | no &mdash; the rule version rides in the save key and `applySave` refuses a mismatched id or rule version; a pre-6.1 twelve-cell Medium save is provably refused by the sixteen-cell board (`ui/game-state.test.js`) |
| Are Easy's published days / puzzles changed by round 6.1? | no &mdash; the Easy model, its clue band, its rule version and its snapshot are untouched; `ui/daily-manifest.js` is byte-for-byte the same |
| Rule C changed for Easy this round? | no &mdash; Easy's diagnosis and its minimal suggestion are unchanged; Medium simply uses four-cell ribs, where the same rule is exactly computable |

**Go / no-go for the shipped levels: GO.** Both rule systems are sound, the fold and rib rules are each provably necessary on both levels, both **Easy and Medium** are backed by a recorded-logic solver rather than a clue count, a full year of dailies generates for each with zero failures and no infinite-loop risk, and Medium is now justified by its own geometry rather than by a step threshold. Conditions that stay in force:

1. on Easy, keep presenting `V-LB`/`V-RB` as decorative (or adopt the optional three-cell redefinition) so the rules surface never over-promises; on Medium there is nothing to disclaim;
2. keep the dual-necessity + guess-free gates in the shipping generator so no un-Shape-Shift puzzle can ever be published;
3. the Medium floor is applied **on top of** those gates, never instead of them &mdash; and **Hard / Hell stay interface-only** until they get their own measured model.
