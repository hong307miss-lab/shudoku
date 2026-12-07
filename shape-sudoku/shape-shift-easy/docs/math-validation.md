# Shape Shift &ndash; Easy : math rule validation &amp; daily challenge verification (round 2)

Scope: the first original Kali's Shape Sudoku variant, **Shape Shift &ndash; Easy** (Series `shape`, Variant `shape-shift`, Difficulty `easy`). This document reports whether the locked rule system is solvable, whether the fold rule and the vein rule are *each individually necessary*, whether an Easy puzzle can be solved by short recorded logic steps without guessing, and whether a daily challenge can be generated reliably. Nothing here touches the production Classic / Ranked / Co-op / Versus / Theme Rooms runtime.

Round 2 changes the definition of "verified": a puzzle is no longer accepted merely because it has a unique solution. It must pass a **dual-necessity gate** and a **human-logic gate** (see &sect;4 and &sect;5).

Everything below is reproducible from the code in `shape-sudoku/shape-shift-easy/`:

| Deliverable | Path |
| --- | --- |
| Solver / validator + dual-necessity spaces | `solver/shape-shift.js` |
| Solver assertions | `solver/shape-shift.test.js` |
| Human-logic solver (records steps) | `solver/logic-solver.js` |
| Logic-solver assertions | `solver/logic-solver.test.js` |
| Structured data definition | `spec/shape-shift-easy.spec.json` |
| Gated generator | `generator/shape-shift-generator.js` |
| Daily challenge | `generator/daily.js` |
| Generator assertions | `generator/shape-shift-generator.test.js` |
| Sample verification runner | `reports/run-daily-sample.js` |
| Visual demo | `demo/butterfly.html` |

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

- Difficulty: **Easy only**; `medium` / `hard` / `hell` keep the interface and naming but throw `not implemented`.
- Time zone: **`Asia/Tokyo`**.
- Puzzle id: **`shape-shift-easy-YYYY-MM-DD`** (Tokyo calendar day).
- The puzzle is a **pure function of the date**: `seed = FNV1a(puzzleId)`. Consequences:
  - reopening the same day &rarr; the same id, the same seed, the **same puzzle**;
  - a refresh can **never** yield a second puzzle;
  - the next Tokyo day &rarr; a new id and a new puzzle.
- "Resume the same day's progress" and "no second puzzle on refresh" therefore fall out of determinism rather than of stored state &mdash; no server-side lock-in is required for those two guarantees.

Verified in `generator/shape-shift-generator.test.js`: the date key respects Tokyo (an instant at `2026-12-06T16:00Z` maps to `2026-12-07`, but to `2026-12-06` in UTC), same-day regeneration is byte-identical, and the next day differs.

---

## 8. Sample verification, round 2 (30 / 100 / 365 days)

Run: `node shape-sudoku/shape-shift-easy/reports/run-daily-sample.js <days> <start>`
(from the repository root; default `30` days from `2026-12-07`).

Reports written to `reports/daily-sample-<days>d.{md,json}`.

| Metric | 30 d | 100 d | 365 d |
| --- | --- | --- | --- |
| span start &rarr; end | 2026-12-07 &rarr; 2027-01-05 | &rarr; 2027-03-16 | &rarr; 2027-12-06 |
| days | 30 | 100 | 365 |
| **publishable (all checks passed)** | **30** | **100** | **365** |
| failures | 0 | 0 | 0 |
| **dual-necessity pass rate** | **100%** | **100%** | **100%** |
| **human-logic (no guessing) pass rate** | **100%** | **100%** | **100%** |
| same-day stability rate | 100% | 100% | 100% |
| total rejected candidates | 25 | 139 | 540 |
| max attempts in one day | 6 | 11 | 16 |
| average attempts per day | 1.83 | 2.39 | 2.48 |
| days needing the deterministic fallback | 0 | 0 | 0 |
| generation time (total / avg / max) | 303 / 4.87 / 17 ms | 660 / 3.05 / 13 ms | 2220 / 2.86 / 17 ms |
| average logic steps | 26.2 | 26.7 | 26.6 |
| givens range | 4&ndash;6 | 4&ndash;6 | 4&ndash;6 |
| distinct puzzle payloads | 30 / 30 | 100 / 100 | 365 / 365 |
| distinct up to mirror symmetry | 30 / 30 | 99 / 100 | 359 / 365 |
| mirror-equivalent days | 0 | 1 | 6 |

Every day in every span: generated, **legal**, **unique under full rules**, **unique only because of BOTH the fold and the vein rule**, **solvable with no guessing**, and stable under same-day regeneration.

### Failure &amp; duplicate analysis

- **No generation failures** in any span, and the deterministic fallback was never needed: the bounded random search always found a gated puzzle within 16 attempts.
- **No exact duplicates:** all 365 payloads are distinct.
- **Mirror symmetry is the only near-duplicate:** 6 of 365 days (1 of 100, 0 of 30) are *mirror-equivalent* to another day. The map `L_i &harr; R_i` with `v → 7 − v` preserves A, B and C, so a puzzle and its mirror are the same puzzle to a player. That is a **1.6%** overlap over a year, all of it cosmetic (a different clue layout), never a repeated clue set. 365 days therefore yield **365 distinct, publishable** puzzles, of which **359 are distinct even up to mirror symmetry**.

Everything above is produced by the runner, not asserted by hand; a stricter gate was kept, never relaxed, to reach these rates.

---

## 9. Structured data

See `spec/shape-shift-easy.spec.json` (v2) for the machine-readable form: `canvas`, `shape`, `cells`, `domains`, `mirrorPairs`, `wingRibs` (now tagged `effective` / `decorative`) with `wingRibNotes`, `constraints` (Rule A/B/C with `locked` flags and the Rule C `diagnosis`), `solutionSpaces` (720 / 72 / 5184), `puzzleGate` (dual necessity), `difficultyProfile` (Easy = 4&ndash;6 givens), `task`, and `dailyChallenge`.

---

## 10. Reproduce

```bash
# from the repository root
node --test shape-sudoku/shape-shift-easy/solver/shape-shift.test.js \
           shape-sudoku/shape-shift-easy/solver/logic-solver.test.js
node --test shape-sudoku/shape-shift-easy/generator/shape-shift-generator.test.js
node shape-sudoku/shape-shift-easy/reports/run-daily-sample.js 30
node shape-sudoku/shape-shift-easy/reports/run-daily-sample.js 100
node shape-sudoku/shape-shift-easy/reports/run-daily-sample.js 365
# visual demo: open shape-sudoku/shape-shift-easy/demo/butterfly.html in a browser
```

All assertions above pass. This variant is an independent prototype; it is not wired into the production site, the Playground, or any Railway / Discord deployment.

---

## 11. Verdict

| Question | Answer |
| --- | --- |
| Is the rule system solvable? | yes (72 full-rule boards) |
| Is the fold rule necessary? | yes, enforced as a hard gate on every shipped puzzle |
| Is the vein rule necessary? | yes, enforced as a hard gate; the four three-cell ribs carry it |
| Are all six ribs load-bearing? | **no** &mdash; `V-LB`/`V-RB` are decorative; documented, not silently implied |
| Is Easy guess-free? | yes &mdash; 100% of 495 sampled days solve with recorded logic, no trial and error |
| Are both mechanics visible to the player? | yes &mdash; every shipped puzzle needs Rules B and C in its solution steps |
| Is a year of daily challenges supplyable? | yes &mdash; 365/365 publishable, 359/365 distinct up to mirror symmetry |
| Rule C changed this round? | no &mdash; diagnosis and a minimal suggestion only |

**Go / no-go for official UI work: GO.** The rule system is sound, the fold and vein rules are each provably necessary, the Easy tier is backed by a recorded-logic solver rather than a clue count, and a full year of dailies generates with zero failures and no infinite-loop risk. Two conditions for the UI build:

1. present `V-LB`/`V-RB` as decorative (or adopt the optional three-cell redefinition) so the rules surface never over-promises;
2. keep the dual-necessity + guess-free gates in the shipping generator so no un-Shape-Shift puzzle can ever be published.
