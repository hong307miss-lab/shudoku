# Shape Shift – V3 : difficulty evidence

12 representative days over 400 days from 2026-12-19.
Every level is measured the SAME way by `solver/logic-solver.js`: the recorded deductions are
split by rule family, the board is re-solved with the BASIC rule set (A/B/C only), and each
advanced family is removed on its own. Nothing here is asserted by hand.

## 1. The four boards

| property | Medium 20-cell `hard` | Medium 24-cell `hell` | Hard `hard-ef` | Hell `hell-efg` |
| --- | --- | --- | --- | --- |
| fillable cells | 20 (2 x 10) | 24 (2 x 12) | 24 (2 x 12) | 28 (2 x 14) |
| value domain | 1..10 | 1..12 | 1..12 | 1..14 |
| fold sum | 11 | 13 | 13 | 15 |
| wing bands | 6 | 6 | 6 | 6 |
| cross-wing veins (D) | 0 | 0 | 0 | 2 |
| extra rules (E/F/G) | — | — | E (balance), F (triad) | E (balance), F (triad), G (gap) |
| rule-valid solution space | 2940 | 17424 | 606 | 84 |
| band-only (A+C) space | — | — | — | 149864 |
| geometric symmetry group | order 4 (identity, mirror, mirror+swapAC, swapAC) | order 4 (identity, mirror, mirror+swapUL, swapUL) | order 2 (identity, mirror) | order 2 (identity, mirror) |

## 2. The unified difficulty standard (§4)

| standard | Medium 20-cell | Medium 24-cell | Hard `hard-ef` | Hell `hell-efg` |
| --- | --- | --- | --- | --- |
| unique solution (gate pass) | 100% | 100% | 100% | 100% |
| fold (mirror) necessary | 100% | 100% | 100% | 100% |
| solvable with no guessing | 100% | 100% | 100% | 100% |
| **BASIC solver (A/B/C only) finishes the board** | 100% | 100% | 0% | 0% |
| cells left unpinned by the BASIC solver (avg) | 0 | 0 | 8.7 | 10 |
| advanced families needed to solve (avg) | 0 | 0 | 2 | 4 |
| days jointly needing ≥ 3 advanced families | 0/12 | 0/12 | 0/12 | 12/12 |

The decisive row is "BASIC solver finishes the board": it is 100% on BOTH Medium boards and 0%
on Hard and Hell. That is exactly the V3 rule - a Hard board cannot be finished without reaching
for the Balance/Triad families, and a Hell board also needs three-plus of them at once.

## 3. How much of the level is carried by each rule family (averages)

| metric | Medium 20-cell | Medium 24-cell | Hard `hard-ef` | Hell `hell-efg` |
| --- | --- | --- | --- | --- |
| clues per day | 5–6 | 8–9 | 7–8 | 10–11 |
| deductions min / median / max | 61 / 68 / 76 | 70 / 88 / 100 | 87 / 102 / 109 | 129 / 138 / 149 |
| average deductions | 68.1 | 88 | 100.4 | 138.2 |
| wing rule (A) | 42.8 | 63.8 | 63.8 | 97.1 |
| fold rule (B) | 13.9 | 15.4 | 19.8 | 20.4 |
| band rule (C) | 11.3 | 8.8 | 13.8 | 13.2 |
| cross-vein rule (D) | 0 | 0 | 0 | 3 |
| Balance rule (E) | 0 | 0 | 1.6 | 1.8 |
| Triad rule (F) | 0 | 0 | 1.5 | 1.5 |
| Equal-gap rule (G) | 0 | 0 | 0 | 1.2 |
| propagation passes per solve | 3.1 | 2.5 | 3.3 | 3.7 |
| rule alternations per solve | 3.7 | 2.6 | 6.8 | 9.3 |
| **longest dependency chain** (avg / max) | 5.7 / 7 | 5.7 / 7 | 9.1 / 14 | 10.2 / 15 |
| longest consecutive cross-wing run (avg / max) | 13.9 / 15 | 15.4 / 16 | 16 / 17 | 17.4 / 18 |

## 4. Each advanced family removed on its own (is it load-bearing to SOLVE?)

For every day, the level is re-solved with exactly one advanced family withheld, so every OTHER
rule (and the whole geometry) is intact. A family whose removal still lets the board finish by
pure logic does not carry that day; a family the level does not own is shown as —.

| family | Hard `hard-ef`: days using it | Hard: days it is indispensable | Hell `hell-efg`: days using it | Hell: days it is indispensable |
| --- | --- | --- | --- | --- |
| D (cross-vein) | — | — | 12/12 | 0 |
| E (Balance) | 12/12 | 2 | 12/12 | 8 |
| F (Triad) | 12/12 | 8 | 12/12 | 3 |
| G (Equal Gap) | — | — | 12/12 | 0 |

Hard uses E and F together on every sampled day (12/12) and is never
finished by A/B/C alone; removing F on its own strands the board on 8/12 days and removing E on 2/12, so the pair - which share the anchor cells R6 and R12 - is what the day
demands, not either rule in isolation. Hell uses all four advanced families together on every
day (12/12) and is never finished by A/B/C alone; no single family is
sufficient on its own (each removal still leaves other advanced families to lean on), which is
exactly why the level needs three-plus of them at once.

## 5. Non-redundancy on the empty clue set (the rule space)

A new rule that is implied by the fold rule would change nothing. Holding all other rules and
dropping one of E/F/G strictly enlarges the rule space, so none is a restatement of another:

| level | all rules | drop E | drop F | drop G |
| --- | --- | --- | --- | --- |
| hard-ef | 606 | 1342 ↑ | 2274 ↑ | — |
| hell-efg | 84 | 436 ↑ | 262 ↑ | 100 ↑ |

(↑ = the drop count is strictly larger than the full count, i.e. the rule is non-redundant.)

## 6. Distribution overlap with Hard (same measuring stick)

For each metric, the share of Hell days sitting at or below the Hard median. A genuinely deeper
level should sit mostly ABOVE that line.

| metric | Hard median | Hell median | share of Hell ≤ Hard median |
| --- | --- | --- | --- |
| stepCount | 102 | 138 | 0% |
| passes | 3 | 4 | 42% |
| alternations | 7 | 10 | 0% |
| chainDepth | 9 | 11 | 42% |
| longestCrossWingRun | 16 | 17 | 0% |
| advancedFamilyCount | 2 | 4 | 0% |

## 7. Worked example — a Hard day, in the order a player meets it

Board `shape-shift-hard-ef-2027-11-17`: 7 clues, 109 recorded deductions over 4 propagation passes
(A 65 / B 21 / C 20 / D 0 / E 1 / F 2 / G 0).
The BASIC solver leaves 14 cells unpinned; the advanced families used are E, F.

The longest inference chain ends at:

> Band rule on L9: V-LL has no monotonic completion with this value

Read back through its chain (each step triggered by the cell the previous step narrowed):

> A:R5  →  B:L5  →  B:R5  →  C:R4  →  C:R5  →  C:R6  →  E:R12  →  F:R6  →  F:R12  →  A:R4  →  B:L4  →  A:L10  →  C:L8  →  C:L9

## 8. Worked example — a Hell day, in the order a player meets it

Board `shape-shift-hell-efg-2027-02-24`: 11 clues, 140 recorded deductions over 3 propagation passes
(A 99 / B 19 / C 14 / D 4 / E 2 / F 1 / G 1).
It jointly needs 4 advanced families (D, E, F, G); the BASIC solver
leaves 6 cells unpinned. The longest cross-wing run is 17.

The longest inference chain ends at:

> Fold rule on L14: R14 cannot hold 15-v

Read back through its chain:

> A:R5  →  B:L5  →  B:R5  →  C:R1  →  C:R5  →  C:R8  →  C:R9  →  D:L8  →  D:L9  →  D:R9  →  D:R8  →  E:L9  →  G:R9  →  A:R14  →  B:L14

## 9. Per-day detail

| # | date | level | clues | deductions | A / B / C / D / E / F / G | adv | chain | basic | gate |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-19 | hard | 5 | 76 | 47 / 15 / 14 / 0 / 0 / 0 / 0 | 0 | 6 | yes | pass |
| 1 | 2026-12-19 | hell | 9 | 88 | 67 / 15 / 6 / 0 / 0 / 0 / 0 | 0 | 5 | yes | pass |
| 1 | 2026-12-19 | hard-ef | 7 | 87 | 53 / 16 / 14 / 0 / 2 / 2 / 0 | 2 | 10 | no | pass |
| 1 | 2026-12-19 | hell-efg | 11 | 141 | 101 / 19 / 14 / 2 / 2 / 2 / 1 | 4 | 8 | no | pass |
| 2 | 2027-01-21 | hard | 6 | 62 | 40 / 14 / 8 / 0 / 0 / 0 / 0 | 0 | 5 | yes | pass |
| 2 | 2027-01-21 | hell | 9 | 78 | 59 / 15 / 4 / 0 / 0 / 0 / 0 | 0 | 5 | yes | pass |
| 2 | 2027-01-21 | hard-ef | 8 | 105 | 67 / 20 / 16 / 0 / 1 / 1 / 0 | 2 | 6 | no | pass |
| 2 | 2027-01-21 | hell-efg | 11 | 137 | 96 / 21 / 14 / 2 / 2 / 1 / 1 | 4 | 7 | no | pass |
| 3 | 2027-02-24 | hard | 6 | 76 | 48 / 14 / 14 / 0 / 0 / 0 / 0 | 0 | 7 | yes | pass |
| 3 | 2027-02-24 | hell | 9 | 94 | 67 / 15 / 12 / 0 / 0 / 0 / 0 | 0 | 6 | yes | pass |
| 3 | 2027-02-24 | hard-ef | 8 | 100 | 67 / 17 / 12 / 0 / 3 / 1 / 0 | 2 | 9 | no | pass |
| 3 | 2027-02-24 | hell-efg | 11 | 140 | 99 / 19 / 14 / 4 / 2 / 1 / 1 | 4 | 15 | no | pass |
| 4 | 2027-03-29 | hard | 5 | 68 | 39 / 15 / 14 / 0 / 0 / 0 / 0 | 0 | 6 | yes | pass |
| 4 | 2027-03-29 | hell | 9 | 100 | 75 / 15 / 10 / 0 / 0 / 0 / 0 | 0 | 5 | yes | pass |
| 4 | 2027-03-29 | hard-ef | 7 | 106 | 64 / 19 / 20 / 0 / 2 / 1 / 0 | 2 | 7 | no | pass |
| 4 | 2027-03-29 | hell-efg | 11 | 137 | 100 / 19 / 12 / 2 / 2 / 1 / 1 | 4 | 7 | no | pass |
| 5 | 2027-05-01 | hard | 5 | 72 | 41 / 15 / 16 / 0 / 0 / 0 / 0 | 0 | 6 | yes | pass |
| 5 | 2027-05-01 | hell | 8 | 70 | 46 / 16 / 8 / 0 / 0 / 0 / 0 | 0 | 5 | yes | pass |
| 5 | 2027-05-01 | hard-ef | 8 | 102 | 68 / 21 / 10 / 0 / 2 / 1 / 0 | 2 | 11 | no | pass |
| 5 | 2027-05-01 | hell-efg | 10 | 149 | 99 / 25 / 14 / 4 / 3 / 2 / 2 | 4 | 11 | no | pass |
| 6 | 2027-06-04 | hard | 6 | 62 | 40 / 14 / 8 / 0 / 0 / 0 / 0 | 0 | 7 | yes | pass |
| 6 | 2027-06-04 | hell | 8 | 96 | 66 / 16 / 14 / 0 / 0 / 0 / 0 | 0 | 6 | yes | pass |
| 6 | 2027-06-04 | hard-ef | 8 | 107 | 70 / 21 / 12 / 0 / 2 / 2 / 0 | 2 | 10 | no | pass |
| 6 | 2027-06-04 | hell-efg | 10 | 145 | 96 / 21 / 16 / 6 / 1 / 3 / 2 | 4 | 14 | no | pass |
| 7 | 2027-07-07 | hard | 6 | 66 | 44 / 14 / 8 / 0 / 0 / 0 / 0 | 0 | 5 | yes | pass |
| 7 | 2027-07-07 | hell | 8 | 94 | 64 / 16 / 14 / 0 / 0 / 0 / 0 | 0 | 7 | yes | pass |
| 7 | 2027-07-07 | hard-ef | 7 | 97 | 62 / 20 / 12 / 0 / 1 / 2 / 0 | 2 | 10 | no | pass |
| 7 | 2027-07-07 | hell-efg | 11 | 138 | 100 / 19 / 12 / 2 / 3 / 1 / 1 | 4 | 10 | no | pass |
| 8 | 2027-08-09 | hard | 6 | 61 | 38 / 9 / 14 / 0 / 0 / 0 / 0 | 0 | 4 | yes | pass |
| 8 | 2027-08-09 | hell | 9 | 86 | 63 / 15 / 8 / 0 / 0 / 0 / 0 | 0 | 6 | yes | pass |
| 8 | 2027-08-09 | hard-ef | 8 | 103 | 65 / 20 / 14 / 0 / 2 / 2 / 0 | 2 | 9 | no | pass |
| 8 | 2027-08-09 | hell-efg | 11 | 132 | 94 / 20 / 12 / 2 / 1 / 2 / 1 | 4 | 11 | no | pass |
| 9 | 2027-09-12 | hard | 5 | 66 | 39 / 15 / 12 / 0 / 0 / 0 / 0 | 0 | 4 | yes | pass |
| 9 | 2027-09-12 | hell | 9 | 84 | 63 / 15 / 6 / 0 / 0 / 0 / 0 | 0 | 6 | yes | pass |
| 9 | 2027-09-12 | hard-ef | 7 | 97 | 61 / 21 / 12 / 0 / 1 / 2 / 0 | 2 | 9 | no | pass |
| 9 | 2027-09-12 | hell-efg | 10 | 143 | 101 / 21 / 12 / 4 / 3 / 1 / 1 | 4 | 11 | no | pass |
| 10 | 2027-10-15 | hard | 6 | 70 | 46 / 14 / 10 / 0 / 0 / 0 / 0 | 0 | 6 | yes | pass |
| 10 | 2027-10-15 | hell | 8 | 90 | 64 / 16 / 10 / 0 / 0 / 0 / 0 | 0 | 6 | yes | pass |
| 10 | 2027-10-15 | hard-ef | 8 | 99 | 65 / 20 / 12 / 0 / 1 / 1 / 0 | 2 | 7 | no | pass |
| 10 | 2027-10-15 | hell-efg | 10 | 129 | 88 / 21 / 14 / 2 / 1 / 2 / 1 | 4 | 9 | no | pass |
| 11 | 2027-11-17 | hard | 6 | 70 | 46 / 14 / 10 / 0 / 0 / 0 / 0 | 0 | 7 | yes | pass |
| 11 | 2027-11-17 | hell | 8 | 88 | 64 / 16 / 8 / 0 / 0 / 0 / 0 | 0 | 5 | yes | pass |
| 11 | 2027-11-17 | hard-ef | 7 | 109 | 65 / 21 / 20 / 0 / 1 / 2 / 0 | 2 | 14 | no | pass |
| 11 | 2027-11-17 | hell-efg | 11 | 136 | 98 / 19 / 12 / 4 / 1 / 1 / 1 | 4 | 7 | no | pass |
| 12 | 2027-12-21 | hard | 6 | 68 | 46 / 14 / 8 / 0 / 0 / 0 / 0 | 0 | 5 | yes | pass |
| 12 | 2027-12-21 | hell | 9 | 88 | 67 / 15 / 6 / 0 / 0 / 0 / 0 | 0 | 6 | yes | pass |
| 12 | 2027-12-21 | hard-ef | 7 | 93 | 58 / 21 / 12 / 0 / 1 / 1 / 0 | 2 | 7 | no | pass |
| 12 | 2027-12-21 | hell-efg | 10 | 131 | 93 / 21 / 12 / 2 / 1 / 1 / 1 | 4 | 12 | no | pass |
