# Shape Shift – Round 9 : Easy vs Medium vs Hard difficulty evidence

12 representative days, sampled every ~30 days over a 365-day span from 2026-12-07.
Every level is measured the SAME way, by `solver/logic-solver.js`: the recorded deductions are
split by rule family, the board is re-solved with one rule family withheld, and the fixpoint pass
count and rule-alternation count are recorded. Nothing here is asserted by hand.

## 1. The three models

| property | Easy | Medium | Hard |
| --- | --- | --- | --- |
| fillable cells | 12 (2 x 6) | 16 (2 x 8) | 20 (2 x 10) |
| value domain | 1..6 | 1..8 | 1..10 |
| fold sum | 7 | 9 | 11 |
| veins on the board | 6 | 4 | 6 |
| effective veins (>= 3 cells) | 4 | 4 | 6 |
| decorative veins (< 3 cells) | 2 | 0 | 0 |
| cells per vein | 2/3 | 4 | 4 |
| A+B+C solution space | 72 | 280 | 2940 |
| A+B space (veins dropped) | 720 | 40320 | 3628800 |
| A+C space (fold dropped) | 5184 | 78400 | 8643600 |
| geometric symmetry group | order 4 | order 16 | order 4 |
| full rule-preserving group | order 8 | order 32 | order 8 |

## 2. Recorded reasoning (averages over the sampled days)

| metric | Easy | Medium | Hard |
| --- | --- | --- | --- |
| days solved with no guessing | 100% | 100% | 100% |
| clues per day | 3–4 | 4–5 | 5–6 |
| deductions min / median / max | 18 / 32 / 34 | 31 / 44 / 52 | 56 / 70 / 74 |
| average deductions | 29.2 | 42.4 | 67.4 |
| wing rule (A) deductions | 15.8 | 23.3 | 42.2 |
| fold rule (B) deductions | 8.3 | 10.4 | 13.9 |
| rib rule (C) deductions | 5.2 | 8.7 | 11.3 |
| cross-wing deductions (rule B) | 8.3 | 10.4 | 13.9 |
| rule alternations per solve | 2.7 | 3.1 | 3.4 |
| propagation passes per solve | 2.7 | 2.8 | 3 |
| distinct cells touched | 8.4 | 11.7 | 14.3 |
| days using the fold rule | 12/12 | 12/12 | 12/12 |
| days using the rib rule | 12/12 | 12/12 | 12/12 |
| days needing all three rules | 12/12 | 12/12 | 12/12 |

## 3. Rule starvation (cells left unpinned once a rule family is withheld)

| rule set | Easy | Medium | Hard |
| --- | --- | --- | --- |
| wing rule only (A) | 8.4 | 11.7 | 14.3 |
| fold dropped (A + C) | 7.6 | 9.2 | 12 |
| ribs dropped (A + B) | 5.2 | 7.7 | 9.3 |
| full rules (A + B + C) | 0 | 0 | 0 |

## 4. Distribution overlap with Medium (same measuring stick)

For each metric, the share of Hard days that sit at or below the MEDIUM median. A level that is
genuinely harder should sit mostly ABOVE that line; heavy overlap would mean Hard is only a
bigger board, not a deeper one.

| metric | Medium median | Hard median | share of Hard ≤ Medium median |
| --- | --- | --- | --- |
| stepCount | 44 | 70 | 0% |
| crossWingSteps | 12 | 14 | 8% |
| alternations | 3 | 4 | 50% |
| unsolvedWithoutFold | 8 | 13 | 8% |
| passes | 3 | 3 | 92% |

## 5. Per-day detail

| # | date | level | clues | deductions | A / B / C | cross-wing | alternations | passes | unpinned no-fold | unpinned no-rib | ok |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-07 | hard | 5 | 57 | 35 / 10 / 12 | 10 | 4 | 3 | 10 | 10 | yes |
| 1 | 2026-12-07 | medium | 4 | 50 | 26 / 12 / 12 | 12 | 4 | 3 | 12 | 8 | yes |
| 1 | 2026-12-07 | easy | 3 | 32 | 15 / 9 / 8 | 9 | 3 | 3 | 9 | 6 | yes |
| 2 | 2027-01-06 | hard | 5 | 70 | 41 / 15 / 14 | 15 | 3 | 3 | 13 | 12 | yes |
| 2 | 2027-01-06 | medium | 4 | 52 | 30 / 12 / 10 | 12 | 4 | 3 | 12 | 8 | yes |
| 2 | 2027-01-06 | easy | 4 | 28 | 16 / 8 / 4 | 8 | 2 | 2 | 8 | 4 | yes |
| 3 | 2027-02-06 | hard | 6 | 68 | 44 / 14 / 10 | 14 | 3 | 3 | 14 | 8 | yes |
| 3 | 2027-02-06 | medium | 4 | 46 | 26 / 12 / 8 | 12 | 3 | 3 | 12 | 8 | yes |
| 3 | 2027-02-06 | easy | 4 | 28 | 18 / 8 / 2 | 8 | 3 | 3 | 8 | 4 | yes |
| 4 | 2027-03-08 | hard | 6 | 74 | 48 / 14 / 12 | 14 | 4 | 3 | 12 | 10 | yes |
| 4 | 2027-03-08 | medium | 4 | 44 | 24 / 12 / 8 | 12 | 3 | 3 | 11 | 8 | yes |
| 4 | 2027-03-08 | easy | 3 | 32 | 17 / 9 / 6 | 9 | 3 | 3 | 8 | 6 | yes |
| 5 | 2027-04-08 | hard | 6 | 70 | 42 / 14 / 14 | 14 | 4 | 3 | 10 | 8 | yes |
| 5 | 2027-04-08 | medium | 4 | 45 | 24 / 7 / 14 | 7 | 4 | 3 | 7 | 10 | yes |
| 5 | 2027-04-08 | easy | 4 | 26 | 14 / 8 / 4 | 8 | 2 | 2 | 7 | 4 | yes |
| 6 | 2027-05-08 | hard | 6 | 68 | 44 / 14 / 10 | 14 | 4 | 3 | 14 | 8 | yes |
| 6 | 2027-05-08 | medium | 5 | 31 | 17 / 8 / 6 | 8 | 3 | 3 | 8 | 6 | yes |
| 6 | 2027-05-08 | easy | 4 | 34 | 18 / 8 / 8 | 8 | 3 | 3 | 8 | 6 | yes |
| 7 | 2027-06-08 | hard | 6 | 72 | 46 / 14 / 12 | 14 | 4 | 4 | 14 | 10 | yes |
| 7 | 2027-06-08 | medium | 4 | 36 | 18 / 8 / 10 | 8 | 4 | 3 | 8 | 8 | yes |
| 7 | 2027-06-08 | easy | 4 | 18 | 10 / 6 / 2 | 6 | 3 | 3 | 6 | 4 | yes |
| 8 | 2027-07-08 | hard | 6 | 68 | 44 / 14 / 10 | 14 | 3 | 3 | 12 | 10 | yes |
| 8 | 2027-07-08 | medium | 5 | 44 | 27 / 11 / 6 | 11 | 2 | 2 | 6 | 6 | yes |
| 8 | 2027-07-08 | easy | 3 | 32 | 15 / 9 / 8 | 9 | 3 | 3 | 9 | 6 | yes |
| 9 | 2027-08-07 | hard | 5 | 70 | 43 / 15 / 12 | 15 | 3 | 3 | 13 | 10 | yes |
| 9 | 2027-08-07 | medium | 5 | 42 | 25 / 11 / 6 | 11 | 3 | 3 | 7 | 6 | yes |
| 9 | 2027-08-07 | easy | 4 | 32 | 20 / 8 / 4 | 8 | 3 | 3 | 2 | 6 | yes |
| 10 | 2027-09-07 | hard | 5 | 70 | 41 / 15 / 14 | 15 | 4 | 3 | 13 | 10 | yes |
| 10 | 2027-09-07 | medium | 4 | 42 | 22 / 12 / 8 | 12 | 2 | 2 | 7 | 8 | yes |
| 10 | 2027-09-07 | easy | 3 | 32 | 17 / 9 / 6 | 9 | 3 | 3 | 9 | 6 | yes |
| 11 | 2027-10-07 | hard | 6 | 56 | 34 / 14 / 8 | 14 | 2 | 2 | 13 | 8 | yes |
| 11 | 2027-10-07 | medium | 5 | 31 | 17 / 8 / 6 | 8 | 3 | 3 | 8 | 6 | yes |
| 11 | 2027-10-07 | easy | 3 | 28 | 13 / 9 / 6 | 9 | 2 | 2 | 9 | 6 | yes |
| 12 | 2027-11-07 | hard | 6 | 66 | 44 / 14 / 8 | 14 | 3 | 3 | 6 | 8 | yes |
| 12 | 2027-11-07 | medium | 4 | 46 | 24 / 12 / 10 | 12 | 2 | 2 | 12 | 10 | yes |
| 12 | 2027-11-07 | easy | 4 | 28 | 16 / 8 / 4 | 8 | 2 | 2 | 8 | 4 | yes |
