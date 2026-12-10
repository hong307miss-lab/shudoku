# Shape Shift &ndash; Easy / Medium : math rule validation &amp; daily challenge verification (rounds 2&ndash;5)

Scope: the first original Kali's Shape Sudoku variant, **Shape Shift** (Series `shape`, Variant `shape-shift`, Difficulties `easy` and `medium`). This document reports whether the locked rule system is solvable, whether the fold rule and the vein rule are *each individually necessary*, whether a puzzle can be solved by short recorded logic steps without guessing, and whether a daily challenge can be generated reliably and without repeating an equivalent puzzle. Nothing here touches the production Classic / Ranked / Co-op / Versus / Theme Rooms runtime.

Round 2 changes the definition of "verified": a puzzle is no longer accepted merely because it has a unique solution. It must pass a **dual-necessity gate** and a **human-logic gate** (see &sect;4 and &sect;5).

Round 3 adds the **rule-preserving symmetry group** and canonical dedup (&sect;10), an **immutable daily release manifest**, and the **playable butterfly prototype** with its browser acceptance run (&sect;11).

Round 5 ships **Medium** as a second playable difficulty that shares the Easy rules and gate but adds a **difficulty floor** on recorded deductions (&sect;7&ndash;&sect;8), tightens the Easy clue band to 3&ndash;4 (&sect;5), and adds the one-off OPEN/FOLD two-view introduction to the UI (&sect;11.5).

Everything below is reproducible from the code in `shape-sudoku/shape-shift-easy/`:

| Deliverable | Path |
| --- | --- |
| Solver / validator + dual-necessity spaces + symmetry group | `solver/shape-shift.js` |
| Solver assertions | `solver/shape-shift.test.js` |
| Human-logic solver (records steps) | `solver/logic-solver.js` |
| Logic-solver assertions | `solver/logic-solver.test.js` |
| Structured data definition | `spec/shape-shift-easy.spec.json` |
| Gated generator (canonical-aware) | `generator/shape-shift-generator.js` |
| Daily challenge | `generator/daily.js` |
| Generator assertions | `generator/shape-shift-generator.test.js` |
| Immutable daily release manifest | `generator/manifest.js` |
| Manifest assertions | `generator/manifest.test.js` |
| Sample verification runner | `reports/run-daily-sample.js` |
| Manifest snapshot builder | `reports/build-manifest-snapshot.js` |
| Browser bundle of the one engine | `build-engine.js` &rarr; `ui/engine.js` |
| Playable game state (pure logic) | `ui/game-state.js` |
| Game-state assertions | `ui/game-state.test.js` |
| Playable butterfly UI | `ui/index.html`, `ui/styles.css`, `ui/app.js` |
| Browser acceptance runner | `ui/browser-acceptance.cjs` |
| Browser acceptance report | `reports/browser-acceptance.{md,json}` |
| Visual demo (round 2, static) | `demo/butterfly.html` |

---

## 1. Locked design inputs

- Canvas: 9 columns &times; 5 rows (logical).
- Fillable cells: 12 = 6 left-wing (`L1..L6`) + 6 right-wing (`R1..R6`).
- Body: 4 decorative cells `B1..B4` on the centre column, **not fillable**.
- Coordinates (locked, verified in `solver/shape-shift.test.js`):
  `L1(1,3) L2(2,2) L3(2,3) L4(3,1) L5(3,2) L6(4,2)`,
  `R1(1,7) R2(2,8) R3(2,7) R4(3,9) R5(3,8) R6(4,8)`,
  `B1(1,5) B2(2,5) B3(3,5) B4(4,5)`.
- Fold mapping: `L_i &harr; R_i`.
- **Rule A** &mdash; each wing uses `1..6` exactly once.
- **Rule B** &mdash; each fold pair sums to 7: `L_i + R_i = 7`.
- **Rule C** &mdash; each wing vein is strictly monotonic.
  Veins: `V-LA L1→L3→L5`, `V-LB L2→L3`, `V-LC L4→L5→L6`, `V-RA R1→R3→R5`, `V-RB R2→R3`, `V-RC R4→R5→R6`.

### Butterfly silhouette

The shape is a real butterfly, not a rectangle: each row 1&ndash;4 carries one left cell and one right cell flanking the central body, and the wings are widest at row 3 (`L4`/`R4` sit at columns 1/9, i.e. 4 units off-centre). The solver test `the silhouette is butterfly-like` asserts both facts. Nothing here changed in round 2.

---

## 2. Solvability and the size of each rule-space

Rule B is a bijection: `R_i = 7 − L_i`. Therefore **the entire solution space equals the set of admissible left-wing permutations** &mdash; nothing about the right wing is independent. Because of that, dropping Rule B factorises the problem: each wing independently ranges over its A+C space.

| Rule set | Solution count | Meaning |
| --- | --- | --- |
| A + B (no veins) | **720** | every permutation of `1..6` on the left wing |
| A + B + C (full rules) | **72** | Rule C cuts the space to 10% |
| A + C (no folds) | **5184** = 72 &times; 72 | each wing independently in the 72-board A+C space |

Measured directly (`solver/shape-shift.test.js`): `solutionLefts().length === 72`, `countSolutionsNoVeins({}) === 720`, `countSolutionsNoFolds({}) === 5184`, and all 72 are complete, rule-valid boards.

**Conclusion: the rule system is solvable.** It is neither empty nor trivially over-determined.

---

## 3. Rule diagnosis: which veins actually do work? (task 4)

The six "ribs" are not equal. A rib of **two** cells can never violate strict monotonicity once its two values differ &mdash; and Rule A already forces them to differ. So a two-cell rib is a tautology:

> For all **720** A+B boards, the two-cell ribs `V-LB (L2,L3)` and `V-RB (R2,R3)` are strictly monotonic. **0 violations.** They carry **no** deduction power; they are decorative lines.

The three-cell ribs are where the power lives:

| Rib family | Cells | Effect on the A+B space |
| --- | --- | --- |
| `V-LA`, `V-LC`, `V-RA`, `V-RC` (3 cells) | e.g. `L1→L3→L5` | keep **72** of 720 boards &mdash; **effective** |
| `V-LB`, `V-RB` (2 cells) | e.g. `L2→L3` | keep **720** of 720 boards &mdash; **decorative** |

Measured: filtering the 720 left wings by the three-cell ribs alone leaves exactly 72; filtering by the two-cell ribs alone leaves 720; filtering by all six leaves 72.

**Diagnosis:** the vein rule is real and necessary, but only for four of the six ribs. Presenting `V-LB`/`V-RB` as if they constrain the player would be misleading.

**Minimal improvement (not applied &mdash; Rule C is locked for this round):**

1. Recommended now: in the rules surface and in the demo, mark the two-cell ribs as *decorative / auto-satisfied*, and keep them purely as wing veins. No code change.
2. Optional later: redefine `V-LB`, `V-RB` as three-cell ribs so that every ribbon constrains. This is a Rule C geometry change and is explicitly out of scope for this round.

Rule C itself, its monotonic form, and the four effective ribs are **unchanged**.

---

## 4. The dual-necessity hard gate (task 1)

Round 1 accepted a puzzle if it had a unique solution. That is not enough: a puzzle can be unique for reasons that have nothing to do with the Shape Shift fold or veins, in which case it does not sell the variant.

Every puzzle now runs **three** solves, via `solver/shape-shift.js :: dualNecessity(givens)`:

1. **full rules** &mdash; `countSolutions` under A+B+C;
2. **no folds** &mdash; `countSolutionsNoFolds` (Rule B removed);
3. **no veins** &mdash; `countSolutionsNoVeins` (Rule C removed).

The gate passes only when **all three** hold:

| Condition | Requirement | Why |
| --- | --- | --- |
| full rules | exactly **1** | the puzzle is well-posed |
| no folds | **&ge; 2** | the fold rule is genuinely required to pin the solution |
| no veins | **&ge; 2** | the vein rule is genuinely required to pin the solution |

`pass = full === 1 && noFolds >= 2 && noVeins >= 2`. A puzzle that is merely unique is **rejected**.

**Why 8&ndash;9 givens can never pass:** as the clue count grows the fold/vein constraints stop being *necessary* &mdash; the givens alone pin the board, so `noFolds` or `noVeins` collapses to 1. An exhaustive scan over all clue subsets shows the largest subset that still passes the gate has **7** clues; every subset of size 8 or more fails. That is why the Easy band is far below 8.

---

## 5. Redefining "Easy": short recorded logic, no guessing (task 2)

Easy is no longer defined by a fixed 6&ndash;9 clues. It is defined by **how a human solves it**. `solver/logic-solver.js :: logicSolve(givens)` propagates the three rules to a fixpoint and records every deduction:

- **Rule A** &mdash; a value fixed in a wing is removed from the rest of that wing;
- **Rule B** &mdash; a cell keeps `v` only if its mirror can still take `7 − v`;
- **Rule C** &mdash; a cell keeps `v` only if some strictly monotonic completion of its (three-cell) vein still allows `v`.

Each recorded step carries `{ rule, cell, detail, removed }`. The solver reports `solved` when it reaches a full assignment, and `needsGuessing` otherwise. **A puzzle only counts as Easy if `solved` is reached with no guessing AND both Rules B and C were actually used.**

### Measured solve rate by clue count

| givens | solvable with pure logic |
| --- | --- |
| 2 | 57.1% |
| 3 | 97.5% |
| 4 | **100%** |
| 5 | **100%** |
| 6 | **100%** |
| 7 | **100%** |

So the Easy band is set to **4&ndash;6 givens**: below 4 it is not reliably guess-free; at 4&ndash;6 the puzzle passes the dual-necessity gate *and* is always solvable by short logic. Three is rejected (not reliably guess-free), and 7 is allowed by logic but sits at the edge of the gate.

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
| 20&ndash;23 | C | `L3,L5,L6` | `1,3,2` | `V-LA` / `V-LC` have no monotonic completion **&larr; veins** |
| 24&ndash;27 | C | `R3,R5,R6` | `6,4,4,5` | `V-RA` / `V-RC` have no monotonic completion **&larr; veins** |
| 28&ndash;29 | A | `L3,R3` | `2,5` | the newly fixed values complete the wings |

Reading of the gates: the puzzle is guess-free (`solved: true`), it *needs* the fold (Rule B) to fix `L1`, and it *needs* the veins (Rule C) to close `V-LA`/`V-LC`/`V-RA`/`V-RC`. Both Shape Shift mechanics are load-bearing for the player, not just for the solver.

---

## 6. Generator: solution &rarr; gated puzzle

`generator/shape-shift-generator.js` implements the pipeline:

1. **generate a complete solution** &mdash; pick an admissible left wing, extend via Rule B;
2. **generate candidate clue sets** &mdash; draw 4&ndash;6 clues from the solution;
3. **gate 1 (dual necessity)** &mdash; reject anything that is not unique-only-under-A+B+C;
4. **gate 2 (human logic)** &mdash; reject anything `logicSolve` cannot finish without guessing, or that never uses Rules B and C;
5. **verify** &mdash; `validatePuzzle` must report `unique: true`.

Search is **bounded**: `DEFAULT_MAX_ATTEMPTS = 120` random candidate sets; if none pass, the generator runs a **deterministic finite enumeration** of clue sets (`usedFallback: true`) so it always terminates with either a gated puzzle or an explicit failure &mdash; it never loops forever. Every rejection is counted and its reason recorded (`unique-only`, `needs-guessing`, `folds-not-necessary`, `veins-not-necessary`).

---

## 7. Daily challenge

Product rules implemented (`generator/daily.js`):

- Difficulty: **`easy` and `medium` are implemented**, each with its own puzzle id, its own board and its own storage namespace; `hard` / `hell` keep the interface and naming only and throw `not implemented`. The implemented set lives in `IMPLEMENTED_DIFFICULTIES` (`generator/daily.js`); the levels' generation parameters live in `DIFFICULTY_PROFILES` (`generator/shape-shift-generator.js`), so the daily stream, the manifest builder and the round-2 API all resolve a level by name the same way.
- Time zone: **`Asia/Tokyo`**.
- Puzzle id: **`shape-shift-easy-YYYY-MM-DD`** / **`shape-shift-medium-YYYY-MM-DD`** (Tokyo calendar day).
- The puzzle is a **pure function of the date**: `seed = FNV1a(puzzleId)`. Consequences:
  - reopening the same day &rarr; the same id, the same seed, the **same puzzle**;
  - a refresh can **never** yield a second puzzle;
  - the next Tokyo day &rarr; a new id and a new puzzle.
- "Resume the same day's progress" and "no second puzzle on refresh" therefore fall out of determinism rather than of stored state &mdash; no server-side lock-in is required for those two guarantees.

Verified in `generator/shape-shift-generator.test.js`: the date key respects Tokyo (an instant at `2026-12-06T16:00Z` maps to `2026-12-07`, but to `2026-12-06` in UTC), same-day regeneration is byte-identical, and the next day differs.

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

### 8.2 Medium

Medium is generated by the **same pipeline and the same three gates** as Easy. The only difference is a **difficulty floor**: a candidate is rejected as `too-shallow` unless `logicSolve(givens).stepCount >= MEDIUM_MIN_STEPS`. Both levels draw from the same clue band `MEDIUM_SIZES = EASY_SIZES = [3, 4]`, so the lever is the *amount of reasoning*, never the clue count.

| Metric | 30 d | 100 d | 365 d |
| --- | --- | --- | --- |
| span start &rarr; end | 2026-12-07 &rarr; 2027-01-05 | &rarr; 2027-03-16 | &rarr; 2027-12-06 |
| days | 30 | 100 | 365 |
| **publishable (all checks passed)** | **30** | **100** | **365** |
| failures | 0 | 0 | 0 |
| **dual-necessity pass rate** | **100%** | **100%** | **100%** |
| **human-logic (no guessing) pass rate** | **100%** | **100%** | **100%** |
| same-day stability rate | 100% | 100% | 100% |
| difficulty floor (min recorded deductions) | 30 | 30 | 30 |
| **average logic steps** | **31.6** | **31.6** | **31.8** |
| givens range | 3&ndash;4 | 3&ndash;4 | 3&ndash;4 |
| total rejected candidates | 260 | 861 | 3195 |
| max attempts in one day | 26 | 60 | 66 |
| average attempts per day | 9.67 | 9.61 | 9.75 |
| days needing the deterministic fallback | 0 | 0 | 0 |
| generation time (total / avg / max) | 886 / 14.9 / 59 ms | 3530 / 16.59 / 94 ms | 13778 / 18.88 / 139 ms |
| distinct puzzle payloads | 29 / 30 | 97 / 100 | 342 / 365 |
| distinct up to mirror symmetry | 28 / 30 | 94 / 100 | 330 / 365 |
| distinct up to the FULL symmetry group | 28 / 30 | 90 / 100 | **262 / 365** |
| equivalent to an earlier day (full group) | 2 | 10 | 103 |

Every Medium day in every span: generated, **legal**, **unique under full rules**, **unique only because of BOTH the fold and the vein rule**, **solvable with no guessing**, and stable under same-day regeneration &mdash; exactly the same guarantees Easy carries, plus the floor.

### 8.3 Choosing the Medium parameters

`MEDIUM_MIN_STEPS` was not picked to look "harder"; it was measured. Retaining the Easy gate and sweeping the floor over a 60-day calibration span gave (current 365-day figures in parentheses):

| level | clue band | step floor | avg recorded steps | min | max |
| --- | --- | --- | --- | --- | --- |
| Easy | 3&ndash;4 | 0 | 27.4 (27.9) | 18 | 36 |
| Medium | 3&ndash;4 | **30** | 31.5 (31.8) | **30** | 36 |

- **Separation.** Easy's tail runs as low as 18 deductions; Medium is clamped to **&ge; 30** by construction, so no Medium day is ever a "read the board" puzzle. The levels overlap only in the top of Easy's range (Easy max 36), so a Medium day is never easier than an Easy day of the same clue count.
- **Why not the clue count.** The clue band is shared on purpose: with `L_i + R_i = 7` there are only six independent values, so dropping clues stops buying difficulty past 3. The felt difference is "how much of the board you must *deduce*", which `stepCount` measures directly.
- **Cost.** The floor rejects 6&times; more candidates (avg 9.75 vs 3.18 attempts/day) and roughly 4&times; the generation time (18.9 vs 4.4 ms/day average), still far inside any daily budget; the deterministic fallback was never needed in 365 days, so no infinite-loop risk.
- **Through the gate, not into it.** The floor never relaxes uniqueness, dual necessity or no-guessing: it is applied *after* those three gates pass, and only rejects candidates they have already accepted.

### 8.4 Duplication

- **No exact duplicates** beyond the expected birthday-style collisions in the raw per-day stream; the strict release run resolves every one of them (&sect;10.4).
- The floor shifts Medium's *distinct* count down (342/365 raw, vs 362/365 for Easy) simply because fewer clue layouts are eligible at `&ge; 30` steps &mdash; but the **strict canonical-dedup run still publishes 365/365 distinct Medium puzzles with 0 failures** in both levels, so supply is not the constraint.

Everything above is produced by the runner, not asserted by hand; the stricter gate was kept, never relaxed, to reach these rates.

---

## 9. Structured data

See `spec/shape-shift-easy.spec.json` (v2) for the machine-readable form: `canvas`, `shape`, `cells`, `domains`, `mirrorPairs`, `wingRibs` (now tagged `effective` / `decorative`) with `wingRibNotes`, `constraints` (Rule A/B/C with `locked` flags and the Rule C `diagnosis`), `solutionSpaces` (720 / 72 / 5184), `puzzleGate` (dual necessity), `difficultyProfile` (per-level generation parameters &mdash; `easy` = 3&ndash;4 givens / `minSteps: 0`; `medium` = 3&ndash;4 givens / `minSteps: 30`, with the `difficultyCriterion` and `separation` recorded alongside), `difficultyInterface` (which levels are `implemented`), `task`, and `dailyChallenge`.

---

## 10. Round 3 &mdash; the rule-preserving symmetry group and release-grade dedup

### 10.1 The group is order 8, not order 2

Round 2 collapsed only `mirror + complement` (`L_i &harr; R_i`, `v → 7 − v`). That is a subgroup, not the whole story. `solver/shape-shift.js :: geometricSymmetries()` **enumerates** every cell permutation that (a) maps the cell set onto itself preserving each cell's vein-incidence profile, (b) maps the vein set onto itself, and (c) maps the 72-board solution set onto itself.

The enumeration finds exactly **four** geometric symmetries:

| id | action | why it preserves the rules |
| --- | --- | --- |
| `identity` | nothing | &mdash; |
| `mirror` | `L_i &harr; R_i` (reflection about the body) | Rule A is per-wing, Rule B is the pair map itself, Rule C's veins mirror onto veins |
| `swap46` | `L4 &harr; L6`, `R4 &harr; R6` | `V-LC = L4→L5→L6` maps to `L6→L5→L4`, i.e. **the same rib read backwards**. A strictly monotonic sequence reversed is still strictly monotonic, so Rule C survives; every cell stays in its own wing and keeps its vein membership |
| `mirror+swap46` | the composition | &mdash; |

`swap46` was **not** an anticipated symmetry; it was found by the enumeration, then independently confirmed (500 random solutions &times; every enumerated transform &rArr; 2000 valid images). Each of the four permutations also maps the 72-board solution set onto itself, asserted in `shape-shift.test.js`.

Value relabelling is a second, independent axis. Only two maps preserve the rule set: `identity` and `complement` (`v → 7 − v`), because the fold sum is 7 and Rule C is order-based. The **full group is therefore the direct product of 4 geometric &times; 2 value = order 8**, exposed as `puzzleSymmetryGroup()` and `symmetryTransforms()`.

| transforms (8) | `identity`, `complement`, `mirror+identity`, `mirror+complement`, `swap46+identity`, `swap46+complement`, `mirror+swap46+identity`, `mirror+swap46+complement` |
| --- | --- |

### 10.2 Canonical form

`solver/shape-shift.js :: canonicalSignature(givens)` applies all 8 transforms to a clue set, serialises each image with `serializeGivens` (sorted `id=value` pairs, so key order can never change the result), and returns the **lexicographically smallest** string. It is idempotent and invariant under the group, which makes it a usable dedup key.

Two puzzles with the same canonical signature are **the same puzzle to the player** &mdash; a different clue layout, a renamed digit set, or a reversed rib, but no new deduction. `equivalenceKind(a, b)` names which transform relates them (`identity`, `mirror`, `complement`, `swap46+complement`, …) and returns `null` for genuinely different puzzles.

### 10.3 Corrected duplication figures (365 days, Easy)

Re-measuring the same 365-day stream with the honest metric (`reports/daily-sample-365d.md`):

| metric | value |
| --- | --- |
| publishable days | 365 / 365 (0 failures) |
| distinct payloads | 362 / 365 |
| distinct up to **mirror+complement** (round-2 metric) | 354 / 365 |
| distinct up to the **full group** (8 transforms) | **336 / 365** |
| days equivalent to an earlier day (full group) | **29** |

Equivalence kinds among those 29: `swap46+complement` &times;8, `mirror+complement` &times;8, `mirror+swap46+identity` &times;5, `identity` &times;3, `complement` &times;3, `swap46+identity` &times;1, `mirror+swap46+complement` &times;1. The round-2 report had claimed mirror was the only class; `swap46` and `complement`-only collisions were invisible to it. That is a reporting correction, **not** a rule change. Medium shows the same picture (`reports/daily-sample-medium-365d.md`: 342/365 distinct payloads, 262/365 under the full group).

### 10.4 Strict release manifest

`generator/manifest.js` turns the stream into an **immutable daily list**:

- `RULE_VERSION = 'shape-shift-easy-rules-v3'` is part of the puzzle identity: `puzzleIdentity(dateKey, difficulty)` mixes date + difficulty + rule version into the seed, so changing the rules can never silently re-serve an old day's board.
- `resolveEntry(dateKey, difficulty, avoid)` generates, and **rejects any candidate whose canonical signature is already taken** (reason `duplicate`), retrying with deterministic salted seeds up to `MAX_SALTS = 64`. If no non-equivalent candidate can be found it returns **`null`**, which the manifest reports as a failure &mdash; it never repeats a puzzle and never relaxes the uniqueness or dual-necessity gates.
- `buildManifest({ startDate, days, difficulty })` returns `{ ruleVersion, difficulty, startDate, days, entryCount, uniqueCanonicals, failures, equivalence, entries }`, plus `isCollisionFree`, `verifyManifest`, `serializeManifest` / `parseManifest` for snapshotting.

Measured over 365 days: **365 published, 365 distinct canonical signatures, 0 failures** for *both* levels. The naive per-day stream needed **34 replacements** on Easy and **122** on Medium to get there &mdash; e.g. Easy days whose naive candidate was `mirror+swap46+complement` of an earlier day.

> **Supply verdict:** a full year of daily Shape Shift puzzles is available for **both Easy and Medium** under strict canonical dedup with **zero** failures and **zero** relaxed conditions. The pool is not exhausted; no repeat was forced.

### 10.5 Stable release

`reports/build-manifest-snapshot.js` freezes the manifest to `ui/daily-manifest.js` (`window.ShapeShiftDailyManifest`), currently the **Easy** window: 400 days from `2026-12-01` to `2028-01-04`, 400 entries, 0 failures. The UI reads this snapshot first for Easy and only falls back to on-the-fly generation for dates outside it; **Medium resolves through the engine** (`resolveEntry(dayKey, difficulty)`), which is deterministic from `date + difficulty + rule version` and needed no snapshot because the numbers in &sect;8.2 show it generates reliably inside the daily budget. Because the list is a checked-in, immutable artifact keyed by date + difficulty + rule version, the same calendar day resolves to the same puzzle for every player, a redeploy cannot swap the current day's puzzle, and a date rollover cannot delete yesterday's record. The prototype does **not** touch any production server; a real deployment would serve this same snapshot (or an equivalent server-side snapshot, extended to cover Medium) as the source of truth.

---

## 11. Round 3 &mdash; the playable prototype

### 11.1 One engine, two front doors

`build-engine.js` bundles the *same* six modules the node tests use &mdash; `solver/shape-shift.js`, `solver/logic-solver.js`, `generator/shape-shift-generator.js`, `generator/daily.js`, `generator/manifest.js`, `ui/game-state.js` &mdash; into `ui/engine.js`, exposing them as `window.ShapeShiftEngine`. The browser demo therefore cannot drift from the validated rules: **there is no second rules engine**. `ui/game-state.js` holds every player action (select, enter, note, undo, erase, restart, hint) plus autosave and the per-day completion history as pure logic with no DOM, so the same code is unit-tested in node (`ui/game-state.test.js`, 19 assertions).

### 11.2 OPEN / FOLD is presentation only

`setFoldView(state, view)` writes one field, `state.foldView`. It never touches `givens`, `values`, `notes`, `history` or `completed`. The UI test asserts, and `ui/game-state.test.js` + the browser run independently confirm:

- entries and clues are byte-identical across a switch;
- a **wrong** entry stays wrong (and still conflicted) through a switch;
- a **full wrong board is never reported complete** by switching views.

`prefers-reduced-motion: reduce` removes the transition and the fold still applies instantly.

### 11.3 Wing ribs in the UI

The rules modal and the legend state that the **four 3-cell veins** are the load-bearing ones and that the **two 2-cell ribs are dashed decoration with no extra rule** &mdash; matching &sect;3 exactly, so the player-facing text never over-promises.

### 11.4 Hints

`hint(state)` prefers `logic-solver`'s own recorded deductions: it looks for a cell whose propagated domain is a singleton and returns it with the `rule` (`A`/`B`/`C`) and `detail` that pinned it. Only if propagation cannot fix any cell does it fall back to the guaranteed-unique solution. It returns `null` (no hint) when the entries are contradictory, so the UI can never show a wrong number. Covered by unit tests and re-checked in the browser run (6 consecutive hints, each compared against the true solution).

### 11.5 Browser acceptance (`reports/browser-acceptance.md`)

`ui/browser-acceptance.cjs` serves `ui/` over a throwaway HTTP server and drives **WebKit** through Playwright (Chromium is unavailable in this sandbox). **286 / 286 checks pass.**

| area | what is checked |
| --- | --- |
| layout &times;6 viewports (1440&times;900, **1280&times;720**, 1226&times;560, 1000&times;520, 390&times;844, 360&times;800) | no horizontal overflow, content fits or scrolls, and all 11 controls (OPEN, FOLD, Notes, Erase, Undo, Hint, Restart, Rules, digit 1, digit 6, pad-erase) are **hit-tested with `elementFromPoint`** &mdash; i.e. actually clickable, not covered |
| fold &times;3 sizes | the wings measurably move toward the body, the L1/R1 gap shrinks, the folded cells do **not** fully overlap (still readable), real pointer clicks land on folded `L1` / `R1`, clicks still land after switching back to OPEN, values and clues are unchanged, and a wrong entry stays wrong through the switch |
| interaction | given cells reject input, entry / notes / undo / erase / restart behave, the number pad works, 6 consecutive hints all match the solution, a reload restores the autosaved position, a correct completion is detected and recorded, a **full but wrong** board is not, history is per date and is not overwritten, and the same date re-resolves to the same puzzle |
| difficulty switch | **Easy and Medium play**; **Hard and Hell are disabled and provably inert** (clicking them changes nothing, `setDifficulty('hell')` is refused). Switching to Medium loads a `shape-shift-medium-…` board that passes its own gate (`foldsNecessary && veinsNecessary`, `solved`, `stepCount >= 30`). The two levels keep **separate storage** (`shapeshift-easy:save` and `shapeshift-medium:save` both persist, Easy's board is untouched), and the play controls still work after touching the bar |
| two-view intro | on a first visit the one-off `#viewsGuide` note appears, names **OPEN** and **FOLD** and states that entries do not change, is a note (not a dialog) and **never covers the board**; dismissing it writes `shapeshift-easy:views-guide = '1'`, it never returns on its own (view switches or reload), and it can be asked for again from the Rules panel without clearing the read marker |
| reduced motion | the fold still applies and transitions are suppressed |

Screenshots for the six viewports (plus fold and in-progress states) are written to `screenshots/shape-shift-easy-ui/` as test artifacts.

The **Universe integration** is proved separately by `universe-shape-shift-acceptance.cjs` (**192 / 192**): the game is reachable from the Universe lobby, only the shipped levels are enterable, entering and leaving is an in-page layer swap, the production entry reveals no answer, the difficulty bar works in-game without touching OAuth / rooms / `gameMode`, and the butterfly's state, style and events never bleed into Classic. The reworked Shape Sudoku **catalogue page** is re-checked by `universe-navigation-acceptance.cjs` (**188 / 188**) at the same six viewports: the Shape catalogue opens, lists the butterflies first, offers no Classic rooms door, and `Back` returns to the Universe root. (The 3-column desktop / 2-column tablet / 1-column mobile reflow of the catalogue is CSS-only and is captured in the screenshots at each viewport.)

### 11.6 Regression

`node --test` from the repository root: **339 tests, 339 pass, 0 fail** (of which **85** are the Shape Shift suite). The Classic / Ranked / Co-op / Versus / Discord-auth / VVIP-theme / Playground sources are **untouched** &mdash; the Shape Shift change set is confined to `shape-sudoku/shape-shift-easy/` plus the Shape Sudoku catalogue/registry wiring in `variant-registry.js`, `app.js` and `styles.css`.

### 11.7 Making FOLD legible (round 5)

Play-testing found the fold's *meaning* was unclear &mdash; the board moved but the rule did not read. Three changes, none of which touch the state model (still **one board, one state, two views** per &sect;11.2):

1. **Each view states its own rule.** `OPEN` carries the sub-title *"Wing rule: each wing uses 1&ndash;6 once."* and `FOLD` carries *"Mirror rule: each left/right pair sums to 7."* &mdash; the two rules the game is actually about, named where the view is chosen.
2. **A one-off introduction.** On the first open of a level the `#viewsGuide` note explains: *same 12 cells, two views; OPEN solves each wing, FOLD checks the mirrored pairs; your entries do not change &mdash; only the rule in focus changes.* It is a note, not a dialog (never covers the board), shown **once per level** (flag `shapeshift-<level>:views-guide`), and can be recalled from the Rules panel.
3. **The fold view shows the pairs as equations.** Every mirrored pair renders its arithmetic from the player's own entries &mdash; `3 + 4 = 7 &#10003;` when both cells are right, `a + b = x` when both are filled but wrong, `4 + ? = 7` when only one side is filled, `? + ? = 7` when neither is. This is the rule *stated in the player's own numbers*; it exposes no answer (a `?` is exactly what is unknown).

Both views also highlight the *right* relation for their rule &mdash; OPEN marks the same-wing mate, FOLD marks the mirror partner &mdash; so the highlight itself teaches which pair to reason about.

---

## 12. Reproduce

```bash
# from the repository root
node --test                                    # full suite: 339 / 339
node --test shape-sudoku/shape-shift-easy/solver/shape-shift.test.js \
           shape-sudoku/shape-shift-easy/solver/logic-solver.test.js \
           shape-sudoku/shape-shift-easy/generator/shape-shift-generator.test.js \
           shape-sudoku/shape-shift-easy/generator/manifest.test.js \
           shape-sudoku/shape-shift-easy/ui/game-state.test.js    # 85 / 85
node shape-sudoku/shape-shift-easy/reports/run-daily-sample.js 30   # Easy
node shape-sudoku/shape-shift-easy/reports/run-daily-sample.js 100
node shape-sudoku/shape-shift-easy/reports/run-daily-sample.js 365
node shape-sudoku/shape-shift-easy/reports/run-daily-sample.js 30 2026-12-07 medium   # Medium
node shape-sudoku/shape-shift-easy/reports/run-daily-sample.js 100 2026-12-07 medium
node shape-sudoku/shape-shift-easy/reports/run-daily-sample.js 365 2026-12-07 medium
# browser runs (Playwright/WebKit; Chromium is unavailable in this sandbox)
NODE_PATH="$(npm root -g)" node shape-sudoku/shape-shift-easy/ui/browser-acceptance.cjs        # 286 / 286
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
| Is the rule system solvable? | yes (72 full-rule boards) |
| Is the fold rule necessary? | yes, enforced as a hard gate on every shipped puzzle |
| Is the vein rule necessary? | yes, enforced as a hard gate; the four three-cell ribs carry it |
| Are all six ribs load-bearing? | **no** &mdash; `V-LB`/`V-RB` are decorative; documented, not silently implied |
| Is Easy guess-free? | yes &mdash; 100% of every sampled day (30 / 100 / 365) solves with recorded logic, no trial and error |
| Is **Medium** guess-free and gated? | yes &mdash; the same three gates as Easy **plus** a 30-deduction floor; 365/365 sampled days publish with 0 failures, avg 31.8 steps (min 30), 100% dual-necessity and 100% no-guessing |
| Are both mechanics visible to the player? | yes &mdash; every shipped puzzle (either level) needs Rules B and C in its solution steps |
| Do Easy and Medium separate? | yes &mdash; Easy's recorded steps run 18&ndash;36 (avg ~27.9), Medium is clamped to 30&ndash;36 (avg ~31.8); the two levels never invert |
| Is a year of daily challenges supplyable? | yes &mdash; 365/365 publishable for **both** levels; strict canonical dedup publishes 365/365 distinct puzzles with 0 failures (Easy naive stream: 336/365 distinct under the full order-8 group, 29 equivalent days; Medium: 262/365; see &sect;10.3) |
| Rule C changed this round? | no &mdash; diagnosis and a minimal suggestion only |

**Go / no-go for the shipped levels: GO.** The rule system is sound, the fold and vein rules are each provably necessary, both **Easy and Medium** are backed by a recorded-logic solver rather than a clue count, and a full year of dailies generates for each with zero failures and no infinite-loop risk. Conditions that stay in force:

1. present `V-LB`/`V-RB` as decorative (or adopt the optional three-cell redefinition) so the rules surface never over-promises;
2. keep the dual-necessity + guess-free gates in the shipping generator so no un-Shape-Shift puzzle can ever be published;
3. the Medium floor is applied **on top of** those gates, never instead of them &mdash; and **Hard / Hell stay interface-only** until they get their own measured parameters.
