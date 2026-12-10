# Shape Shift – Medium : structured difficulty evidence (round 6.1, task 3)

Representative days: 12, sampled every ~30 days over a 365-day span from 2026-12-07.
Every number below is produced by `reports/run-medium-difficulty-evidence.js` from the shipped
generator and the human-style `logic-solver.js`; nothing here is asserted by hand.

## 1. The two models

| property | Easy | Medium |
| --- | --- | --- |
| fillable cells | 12 (2 x 6) | 16 (2 x 8) |
| value domain | 1..6 | 1..8 |
| fold sum | 7 | 9 |
| ribs (per board) | 6 | 4 |
| ribs of >= 3 cells (effective) | 4 | 4 |
| ribs of < 3 cells (decoration only) | 2 | 0 |
| cells per rib | 3 | 4 |
| A+B+C solution space | 72 | 280 |
| rule-preserving symmetry group | order 8 | order 32 |

## 2. What the recorded reasoning is made of (averages over the sampled days)

| metric | Easy | Medium |
| --- | --- | --- |
| days that solve with no guessing | 100% | 100% |
| clues per day | 3–4 | 4–5 |
| recorded deductions (min–max, avg) | 18–34, avg 29.2 | 31–52, avg 42.4 |
| of which wing rule (A) | 15.8 | 23.3 |
| of which fold rule (B) | 8.3 | 10.4 |
| of which rib rule (C) | 5.2 | 8.7 |
| distinct cells the deductions touch | 8.4 | 11.7 |
| cross-wing deductions (rule B) | 8.3 | 10.4 |
| days that use the fold rule at all | 12/12 | 12/12 |
| days that use the rib rule at all | 12/12 | 12/12 |
| days that need all three rules | 12/12 | 12/12 |

## 3. Which rules actually carry the level (averages of cells left unpinned)

A cell is "left unpinned" when it stays a multi-value domain even after propagation settles. A rule
family that leaves zero cells unpinned is not carrying the level — the player would never need it.

| rule set | cells left unpinned, Easy | cells left unpinned, Medium |
| --- | --- | --- |
| wing rule only (A) | 8.4 | 11.7 |
| fold dropped (A + C) | 7.6 | 9.2 |
| ribs dropped (A + B) | 5.2 | 7.7 |
| full rules (A + B + C) | 0 | 0 |

## 4. Dual necessity (the same rules, measured on the solution space)

With the fold dropped the board admits this many rule-valid solutions on average; with the ribs
dropped, this many. Both must stay above 1, i.e. both mechanics are load-bearing for uniqueness.

| solutions when a rule is dropped | Easy | Medium |
| --- | --- | --- |
| full rules | 1 | 1 |
| fold dropped | 39 | 117.5 |
| ribs dropped | 4.3 | 34 |

## 5. Per-day detail

| # | date | level | clues | deductions | A / B / C | cross-wing | unpinned: A-only | no fold | no ribs | solutions: full / no fold / no ribs |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-07 | medium | 4 | 50 | 26 / 12 / 12 | 12 | 12 | 12 | 8 | 1 / 96 / 24 |
| 1 | 2026-12-07 | easy | 3 | 32 | 15 / 9 / 8 | 9 | 9 | 9 | 6 | 1 / 48 / 6 |
| 2 | 2027-01-06 | medium | 4 | 52 | 30 / 12 / 10 | 12 | 12 | 12 | 8 | 1 / 120 / 24 |
| 2 | 2027-01-06 | easy | 4 | 28 | 16 / 8 / 4 | 8 | 8 | 8 | 4 | 1 / 32 / 2 |
| 3 | 2027-02-06 | medium | 4 | 46 | 26 / 12 / 8 | 12 | 12 | 12 | 8 | 1 / 72 / 24 |
| 3 | 2027-02-06 | easy | 4 | 28 | 18 / 8 / 2 | 8 | 8 | 8 | 4 | 1 / 32 / 2 |
| 4 | 2027-03-08 | medium | 4 | 44 | 24 / 12 / 8 | 12 | 12 | 11 | 8 | 1 / 120 / 24 |
| 4 | 2027-03-08 | easy | 3 | 32 | 17 / 9 / 6 | 9 | 9 | 8 | 6 | 1 / 32 / 6 |
| 5 | 2027-04-08 | medium | 4 | 45 | 24 / 7 / 14 | 7 | 12 | 7 | 10 | 1 / 10 / 120 |
| 5 | 2027-04-08 | easy | 4 | 26 | 14 / 8 / 4 | 8 | 8 | 7 | 4 | 1 / 16 / 2 |
| 6 | 2027-05-08 | medium | 5 | 31 | 17 / 8 / 6 | 8 | 11 | 8 | 6 | 1 / 280 / 6 |
| 6 | 2027-05-08 | easy | 4 | 34 | 18 / 8 / 8 | 8 | 8 | 8 | 6 | 1 / 20 / 6 |
| 7 | 2027-06-08 | medium | 4 | 36 | 18 / 8 / 10 | 8 | 12 | 8 | 8 | 1 / 280 / 24 |
| 7 | 2027-06-08 | easy | 4 | 18 | 10 / 6 / 2 | 6 | 8 | 6 | 4 | 1 / 72 / 2 |
| 8 | 2027-07-08 | medium | 5 | 44 | 27 / 11 / 6 | 11 | 11 | 6 | 6 | 1 / 18 / 6 |
| 8 | 2027-07-08 | easy | 3 | 32 | 15 / 9 / 8 | 9 | 9 | 9 | 6 | 1 / 32 / 6 |
| 9 | 2027-08-07 | medium | 5 | 42 | 25 / 11 / 6 | 11 | 11 | 7 | 6 | 1 / 60 / 6 |
| 9 | 2027-08-07 | easy | 4 | 32 | 20 / 8 / 4 | 8 | 8 | 2 | 6 | 1 / 2 / 6 |
| 10 | 2027-09-07 | medium | 4 | 42 | 22 / 12 / 8 | 12 | 12 | 7 | 8 | 1 / 50 / 24 |
| 10 | 2027-09-07 | easy | 3 | 32 | 17 / 9 / 6 | 9 | 9 | 9 | 6 | 1 / 56 / 6 |
| 11 | 2027-10-07 | medium | 5 | 31 | 17 / 8 / 6 | 8 | 11 | 8 | 6 | 1 / 280 / 6 |
| 11 | 2027-10-07 | easy | 3 | 28 | 13 / 9 / 6 | 9 | 9 | 9 | 6 | 1 / 96 / 6 |
| 12 | 2027-11-07 | medium | 4 | 46 | 24 / 12 / 10 | 12 | 12 | 12 | 10 | 1 / 24 / 120 |
| 12 | 2027-11-07 | easy | 4 | 28 | 16 / 8 / 4 | 8 | 8 | 8 | 4 | 1 / 30 / 2 |

## 6. Worked example — the first sampled Medium day, in the order a player meets it

Puzzle `shape-shift-medium-2026-12-07`: 4 clues, 50 recorded deductions.

| # | rule | cell | candidates removed |
| --- | --- | --- | --- |
| 1 | A | L2 | 4 |
| 2 | A | L3 | 4 |
| 3 | A | L5 | 4 |
| 4 | A | L6 | 4 |
| 5 | A | L7 | 4 |
| 6 | A | L8 | 4 |
| 7 | A | L2 | 8 |
| 8 | A | L3 | 8 |
| 9 | A | L5 | 8 |
| 10 | A | L6 | 8 |
| 11 | A | L7 | 8 |
| 12 | A | L8 | 8 |
| 13 | A | R1 | 3 |
| 14 | A | R3 | 3 |
| 15 | A | R4 | 3 |
| 16 | A | R6 | 3 |
| 17 | A | R7 | 3 |
| 18 | A | R8 | 3 |
| 19 | A | R1 | 8 |
| 20 | A | R3 | 8 |
| 21 | A | R4 | 8 |
| 22 | A | R6 | 8 |
| 23 | A | R7 | 8 |
| 24 | A | R8 | 8 |
| 25 | B | R1 | 1,2,4,6,7 |
| 26 | B | L2 | 1,2,3,5,7 |
| 27 | B | L3 | 1,6 |
| 28 | B | R3 | 1,5 |
| 29 | B | R4 | 2,4,5,6,7 |
| 30 | B | L5 | 2,3,5,6,7 |
| 31 | B | L6 | 1,6 |
| 32 | B | R6 | 1,5 |
| 33 | B | L7 | 1,6 |
| 34 | B | R7 | 1,5 |
| 35 | B | L8 | 1,6 |
| 36 | B | R8 | 1,5 |
| 37 | C | L3 | 2,3,5 |
| 38 | C | L6 | 5,7 |
| 39 | C | L7 | 2,7 |
| 40 | C | L8 | 2,3 |
| 41 | C | R3 | 4,6,7 |
| 42 | C | R6 | 2,4 |
| 43 | C | R7 | 2,7 |
| 44 | C | R8 | 6,7 |
| 45 | A | L8 | 7 |
| 46 | A | R8 | 2 |
| 47 | C | L6 | 3 |
| 48 | C | L7 | 5 |
| 49 | C | R6 | 6 |
| 50 | C | R7 | 4 |

Rule sequence: `AAAAAAAAAAAAAAAAAAAAAAAABBBBBBBBBBBBCCCCCCCCAACCCC`

Read as runs, the reasoning is `A x24 → B x12 → C x8 → A x2 → C x4`: the wing rule prunes each wing,
the fold then carries deductions across the body, the ribs close in, and only after those ribs have
pruned the wing does the wing rule pin its next two cells — which the ribs then use again.
The tail is the point: 12 of the 50 deductions take place across the body, and the final
answers appear only after the fold and the ribs have handed information back and forth. No wing can be
finished in isolation, which is what separates this from a 12-cell board the player can read off.
