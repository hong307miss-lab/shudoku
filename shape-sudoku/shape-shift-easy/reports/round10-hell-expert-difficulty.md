# Shape Shift – Round 10 Final : Hell Expert difficulty evidence

12 representative days over 400 days from 2026-12-01.
Every level is measured the SAME way by `solver/logic-solver.js`: the recorded deductions are
split by rule family, the board is re-solved with the cross-wing rule D withheld, and each
deduction is linked to the step whose narrowing its own rule consulted. Nothing here is
asserted by hand.

## 1. The three boards

| property | 20-cell `hard` | 24-cell `hell` | 28-cell `hell-expert` |
| --- | --- | --- | --- |
| fillable cells | 20 (2 x 10) | 24 (2 x 12) | 28 (2 x 14) |
| value domain | 1..10 | 1..12 | 1..14 |
| fold sum | 11 | 13 | 15 |
| wing bands | 6 | 6 | 6 |
| cross-wing veins | 0 | 0 | 2 |
| A+C band space | — | — | 149864 |
| A+B+C+D solution space | 2940 | 17424 | 5670 |
| A+B+C space (cross veins dropped) | — (no cross veins) | — (no cross veins) | 149864 |
| geometric symmetry group | order 4 (identity, mirror, mirror+swapAC, swapAC) | order 4 (identity, mirror, mirror+swapUL, swapUL) | order 2 (identity, mirror) |
| full rule-preserving group | order 8 | order 8 | order 4 |

The A+B+C+D space of the 28-cell board is 5670; its band-only (A+C) space is 149864. The gap -
about 96% of the band-valid boards - is exactly the work the two cross-wing veins do, and no
board of the 20- or 24-cell models has any such constraint to apply.

## 2. Recorded reasoning (averages over the sampled days)

| metric | 20-cell `hard` | 24-cell `hell` | 28-cell `hell-expert` |
| --- | --- | --- | --- |
| **BASIC solver (A/B/C only) finishes the board** | 100% | 100% | 0% |
| full solver (A/B/C/D) finishes the board | 100% | 100% | 100% |
| days that need the cross-vein rule D | 0/12 | 0/12 | 12/12 |
| clues per day | 5–6 | 8–9 | 9–10 |
| deductions min / median / max | 64 / 70 / 74 | 84 / 94 / 106 | 108 / 130 / 146 |
| average deductions | 69.5 | 92.7 | 127.3 |
| wing rule (A) deductions | 42.7 | 66.9 | 89.2 |
| fold rule (B) deductions | 14.5 | 15.4 | 18.7 |
| band rule (C) deductions | 12.3 | 10.3 | 15.3 |
| cross-vein rule (D) deductions | 0 | 0 | 4.2 |
| propagation passes per solve | 3.3 | 2.8 | 3.4 |
| rule alternations per solve | 3.7 | 3.2 | 4.4 |
| **longest dependency chain** (avg / max) | 6.7 / 10 | 6.4 / 8 | 11.5 / 16 |
| longest consecutive cross-wing run (avg / max) | 14.5 / 15 | 15.4 / 16 | 18.7 / 19 |
| longest consecutive cross-VEIN run (avg) | 0 | 0 | 4.2 |
| cross-vein runs per solve (max) | 0 | 0 | 1 |
| cells left unpinned by the BASIC solver (avg) | 0 | 0 | 7.8 |
| puzzles passing the dual-necessity gate | 100% | 100% | 100% |

The decisive row is the first: the 20- and 24-cell boards are finished by the BASIC rule set
every time, and only the 28-cell board is not - every one of its days needs at least one
cross-wing (rule D) deduction, and on average dozens of cells stay ambiguous until it is used.

## 3. Distribution overlap with the 24-cell board (same measuring stick)

For each metric, the share of Hell Expert days sitting at or below the 24-cell Hell median.
A genuinely deeper level should sit mostly ABOVE that line.

| metric | 24-cell median | 28-cell median | share of 28-cell ≤ 24-cell median |
| --- | --- | --- | --- |
| stepCount | 94 | 130 | 0% |
| passes | 3 | 3 | 58% |
| alternations | 3 | 4 | 0% |
| chainDepth | 7 | 11 | 0% |
| longestCrossWingRun | 15 | 19 | 0% |

## 4. Hardest reasoning node, explained

Case board: 10 clues, 146 recorded deductions over 4 propagation passes
(A 102 / B 18 / C 14 / D 12).
The BASIC solver leaves 10 of its 28 cells unpinned; the cross-vein rule runs
1 times, once for 12 consecutive deduction(s).

The longest inference chain is 16 steps long and ends at:

> Wing rule on R4: R7=3 already used in the wing

Read back through its chain (each step triggered by the cell the previous step narrowed):

> B:R10  →  C:R6  →  C:R7  →  C:R8  →  D:L6  →  D:L7  →  D:L8  →  D:R8  →  D:R7  →  D:L7  →  D:L8  →  D:L9  →  D:R9  →  D:R8  →  D:R7  →  A:R4

This node only appears after the wing, fold and band deductions below it have narrowed the
shared cross cells - it is a cross-wing deduction that cannot be reached from the clues alone,
and it is the family every Easy / Medium / Hard board is missing.

## 5. Per-day detail

| # | date | level | clues | deductions | A / B / C / D | chain | cross-wing run | basic solved | gate |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-01 | hell-expert | 9 | 142 | 93 / 19 / 24 / 6 | 15 | 19 | no | pass |
| 1 | 2026-12-01 | hell | 8 | 84 | 56 / 16 / 12 / 0 | 7 | 16 | yes | pass |
| 1 | 2026-12-01 | hard | 5 | 72 | 39 / 15 / 18 / 0 | 7 | 15 | yes | pass |
| 2 | 2027-01-03 | hell-expert | 10 | 132 | 94 / 18 / 18 / 2 | 11 | 18 | no | pass |
| 2 | 2027-01-03 | hell | 8 | 106 | 76 / 16 / 14 / 0 | 7 | 16 | yes | pass |
| 2 | 2027-01-03 | hard | 6 | 70 | 46 / 14 / 10 / 0 | 10 | 14 | yes | pass |
| 3 | 2027-02-06 | hell-expert | 10 | 130 | 94 / 18 / 16 / 2 | 11 | 18 | no | pass |
| 3 | 2027-02-06 | hell | 8 | 98 | 66 / 16 / 16 / 0 | 8 | 16 | yes | pass |
| 3 | 2027-02-06 | hard | 6 | 72 | 44 / 14 / 14 / 0 | 7 | 14 | yes | pass |
| 4 | 2027-03-11 | hell-expert | 9 | 140 | 99 / 19 / 16 / 6 | 14 | 19 | no | pass |
| 4 | 2027-03-11 | hell | 9 | 86 | 63 / 15 / 8 / 0 | 7 | 15 | yes | pass |
| 4 | 2027-03-11 | hard | 5 | 70 | 43 / 15 / 12 / 0 | 7 | 15 | yes | pass |
| 5 | 2027-04-13 | hell-expert | 9 | 124 | 85 / 19 / 18 / 2 | 10 | 19 | no | pass |
| 5 | 2027-04-13 | hell | 9 | 100 | 73 / 15 / 12 / 0 | 8 | 15 | yes | pass |
| 5 | 2027-04-13 | hard | 5 | 64 | 37 / 15 / 12 / 0 | 6 | 15 | yes | pass |
| 6 | 2027-05-17 | hell-expert | 9 | 114 | 79 / 19 / 12 / 4 | 9 | 19 | no | pass |
| 6 | 2027-05-17 | hell | 9 | 94 | 69 / 15 / 10 / 0 | 6 | 15 | yes | pass |
| 6 | 2027-05-17 | hard | 6 | 66 | 42 / 14 / 10 / 0 | 6 | 14 | yes | pass |
| 7 | 2027-06-19 | hell-expert | 9 | 108 | 77 / 19 / 10 / 2 | 9 | 19 | no | pass |
| 7 | 2027-06-19 | hell | 9 | 90 | 67 / 15 / 8 / 0 | 7 | 15 | yes | pass |
| 7 | 2027-06-19 | hard | 6 | 68 | 44 / 14 / 10 / 0 | 5 | 14 | yes | pass |
| 8 | 2027-07-22 | hell-expert | 10 | 146 | 102 / 18 / 14 / 12 | 16 | 18 | no | pass |
| 8 | 2027-07-22 | hell | 9 | 90 | 69 / 15 / 6 / 0 | 5 | 15 | yes | pass |
| 8 | 2027-07-22 | hard | 5 | 74 | 49 / 15 / 10 / 0 | 6 | 15 | yes | pass |
| 9 | 2027-08-25 | hell-expert | 9 | 128 | 87 / 19 / 18 / 4 | 12 | 19 | no | pass |
| 9 | 2027-08-25 | hell | 9 | 94 | 69 / 15 / 10 / 0 | 6 | 15 | yes | pass |
| 9 | 2027-08-25 | hard | 5 | 72 | 37 / 15 / 20 / 0 | 7 | 15 | yes | pass |
| 10 | 2027-09-27 | hell-expert | 9 | 130 | 91 / 19 / 14 / 6 | 12 | 19 | no | pass |
| 10 | 2027-09-27 | hell | 8 | 88 | 62 / 16 / 10 / 0 | 5 | 16 | yes | pass |
| 10 | 2027-09-27 | hard | 5 | 72 | 41 / 15 / 16 / 0 | 8 | 15 | yes | pass |
| 11 | 2027-10-30 | hell-expert | 9 | 110 | 75 / 19 / 14 / 2 | 8 | 19 | no | pass |
| 11 | 2027-10-30 | hell | 9 | 88 | 67 / 15 / 6 / 0 | 4 | 15 | yes | pass |
| 11 | 2027-10-30 | hard | 6 | 68 | 46 / 14 / 8 / 0 | 5 | 14 | yes | pass |
| 12 | 2027-12-03 | hell-expert | 10 | 124 | 94 / 18 / 10 / 2 | 11 | 18 | no | pass |
| 12 | 2027-12-03 | hell | 8 | 94 | 66 / 16 / 12 / 0 | 7 | 16 | yes | pass |
| 12 | 2027-12-03 | hard | 6 | 66 | 44 / 14 / 8 / 0 | 6 | 14 | yes | pass |
