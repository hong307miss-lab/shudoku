# Shape Shift – hard : daily challenge sample verification

- Time zone: `Asia/Tokyo`
- Difficulty: `hard`
- ID template: `shape-shift-hard-YYYY-MM-DD`
- Rule version: `shape-shift-hard-rules-v1`
- Difficulty floor (min recorded deductions): 30
- Span: 2026-12-01 → 2028-01-04 (400 days)

## Summary

| metric | value |
| --- | --- |
| days | 400 |
| publishable (all checks passed) | 400 |
| failures | 0 |
| failure rate | 0.00% |
| dual-necessity pass rate | 100.00% |
| human-logic (no guessing) pass rate | 100.00% |
| same-day stability rate | 100.00% |
| total rejected candidates | 6477 |
| max attempts in one day | 260 |
| average attempts per day | 17.19 |
| days that needed the deterministic fallback | 0 |
| generation time (total / avg / max) | 2146 ms / 2.9 ms / 350 ms |
| average logic steps | 68.3 |
| givens range | 5–6 |

## Duplication (raw single-salt day stream, before cross-day dedup)

These counts describe `daily.dailyPuzzle` taken **one day at a time, in isolation** (a single
salt, no memory of earlier days). They are diagnostics for the generator, not the published
calendar: the list a player actually receives is de-duplicated (see the strict release run
below), which is the figure that has to clear the "no repeat" bar.

| metric | value |
| --- | --- |
| distinct payloads | 400 / 400 |
| duplicate payload days | 0 |
| distinct up to mirror symmetry (round-2 metric) | 400 / 400 |
| mirror-equivalent days (round-2 metric) | 0 |
| distinct up to the FULL symmetry group | 400 / 400 |
| days equivalent to an earlier day (full group) | 0 |

Equivalence kinds (a day equivalent to an earlier day, by transform):

- none

## Strict release run (the published, de-duplicated calendar)

This is the caliber the UI serves, through the frozen `ui/daily-manifest*.js` snapshot. The same
canonical-deduped list, one entry per day, no repeat; a day that cannot be filled without
repeating is reported, never silently duplicated.

| metric | value |
| --- | --- |
| published entries | 400 / 400 |
| distinct canonical signatures | 400 |
| unfillable days (reported, never repeated) | 0 |

No failures: every day generated a legal, unique, gate-passing, guess-free puzzle.

## Per-day detail

| # | date | puzzle id | givens | noFold | noVein | gate | logic | usedB | usedC | attempts | rej | ms | ok |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-01 | shape-shift-hard-2026-12-01 | 5 | 792 | 120 | true | true | true | true | 29 | 28 | 350 | ✅ |
| 2 | 2026-12-02 | shape-shift-hard-2026-12-02 | 6 | 300 | 120 | true | true | true | true | 6 | 5 | 2 | ✅ |
| 3 | 2026-12-03 | shape-shift-hard-2026-12-03 | 6 | 90 | 120 | true | true | true | true | 36 | 35 | 11 | ✅ |
| 4 | 2026-12-04 | shape-shift-hard-2026-12-04 | 5 | 1485 | 120 | true | true | true | true | 15 | 14 | 2 | ✅ |
| 5 | 2026-12-05 | shape-shift-hard-2026-12-05 | 6 | 960 | 24 | true | true | true | true | 4 | 3 | 0 | ✅ |
| 6 | 2026-12-06 | shape-shift-hard-2026-12-06 | 6 | 800 | 24 | true | true | true | true | 80 | 79 | 8 | ✅ |
| 7 | 2026-12-07 | shape-shift-hard-2026-12-07 | 5 | 450 | 120 | true | true | true | true | 49 | 48 | 6 | ✅ |
| 8 | 2026-12-08 | shape-shift-hard-2026-12-08 | 5 | 225 | 720 | true | true | true | true | 1 | 0 | 0 | ✅ |
| 9 | 2026-12-09 | shape-shift-hard-2026-12-09 | 5 | 195 | 120 | true | true | true | true | 1 | 0 | 0 | ✅ |
| 10 | 2026-12-10 | shape-shift-hard-2026-12-10 | 6 | 120 | 24 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 11 | 2026-12-11 | shape-shift-hard-2026-12-11 | 6 | 540 | 24 | true | true | true | true | 14 | 13 | 2 | ✅ |
| 12 | 2026-12-12 | shape-shift-hard-2026-12-12 | 6 | 585 | 24 | true | true | true | true | 20 | 19 | 2 | ✅ |
| 13 | 2026-12-13 | shape-shift-hard-2026-12-13 | 5 | 102 | 120 | true | true | true | true | 1 | 0 | 0 | ✅ |
| 14 | 2026-12-14 | shape-shift-hard-2026-12-14 | 5 | 270 | 120 | true | true | true | true | 13 | 12 | 1 | ✅ |
| 15 | 2026-12-15 | shape-shift-hard-2026-12-15 | 6 | 1848 | 24 | true | true | true | true | 10 | 9 | 1 | ✅ |
| 16 | 2026-12-16 | shape-shift-hard-2026-12-16 | 6 | 540 | 24 | true | true | true | true | 30 | 29 | 4 | ✅ |
| 17 | 2026-12-17 | shape-shift-hard-2026-12-17 | 6 | 1200 | 24 | true | true | true | true | 24 | 23 | 4 | ✅ |
| 18 | 2026-12-18 | shape-shift-hard-2026-12-18 | 5 | 756 | 720 | true | true | true | true | 3 | 2 | 1 | ✅ |
| 19 | 2026-12-19 | shape-shift-hard-2026-12-19 | 5 | 1260 | 120 | true | true | true | true | 23 | 22 | 3 | ✅ |
| 20 | 2026-12-20 | shape-shift-hard-2026-12-20 | 6 | 252 | 120 | true | true | true | true | 12 | 11 | 2 | ✅ |
| 21 | 2026-12-21 | shape-shift-hard-2026-12-21 | 6 | 144 | 24 | true | true | true | true | 8 | 7 | 1 | ✅ |
| 22 | 2026-12-22 | shape-shift-hard-2026-12-22 | 6 | 280 | 24 | true | true | true | true | 26 | 25 | 3 | ✅ |
| 23 | 2026-12-23 | shape-shift-hard-2026-12-23 | 6 | 370 | 120 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 24 | 2026-12-24 | shape-shift-hard-2026-12-24 | 5 | 560 | 120 | true | true | true | true | 1 | 0 | 0 | ✅ |
| 25 | 2026-12-25 | shape-shift-hard-2026-12-25 | 6 | 2940 | 24 | true | true | true | true | 10 | 9 | 1 | ✅ |
| 26 | 2026-12-26 | shape-shift-hard-2026-12-26 | 5 | 400 | 120 | true | true | true | true | 9 | 8 | 1 | ✅ |
| 27 | 2026-12-27 | shape-shift-hard-2026-12-27 | 5 | 720 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 28 | 2026-12-28 | shape-shift-hard-2026-12-28 | 6 | 69 | 120 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 29 | 2026-12-29 | shape-shift-hard-2026-12-29 | 6 | 1110 | 24 | true | true | true | true | 60 | 59 | 7 | ✅ |
| 30 | 2026-12-30 | shape-shift-hard-2026-12-30 | 5 | 288 | 120 | true | true | true | true | 1 | 0 | 0 | ✅ |
| 31 | 2026-12-31 | shape-shift-hard-2026-12-31 | 6 | 126 | 24 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 32 | 2027-01-01 | shape-shift-hard-2027-01-01 | 6 | 720 | 24 | true | true | true | true | 8 | 7 | 1 | ✅ |
| 33 | 2027-01-02 | shape-shift-hard-2027-01-02 | 6 | 408 | 24 | true | true | true | true | 8 | 7 | 1 | ✅ |
| 34 | 2027-01-03 | shape-shift-hard-2027-01-03 | 6 | 220 | 24 | true | true | true | true | 14 | 13 | 2 | ✅ |
| 35 | 2027-01-04 | shape-shift-hard-2027-01-04 | 5 | 1008 | 120 | true | true | true | true | 5 | 4 | 1 | ✅ |
| 36 | 2027-01-05 | shape-shift-hard-2027-01-05 | 6 | 150 | 120 | true | true | true | true | 30 | 29 | 2 | ✅ |
| 37 | 2027-01-06 | shape-shift-hard-2027-01-06 | 6 | 200 | 24 | true | true | true | true | 8 | 7 | 1 | ✅ |
| 38 | 2027-01-07 | shape-shift-hard-2027-01-07 | 5 | 750 | 120 | true | true | true | true | 7 | 6 | 1 | ✅ |
| 39 | 2027-01-08 | shape-shift-hard-2027-01-08 | 6 | 84 | 24 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 40 | 2027-01-09 | shape-shift-hard-2027-01-09 | 6 | 704 | 24 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 41 | 2027-01-10 | shape-shift-hard-2027-01-10 | 6 | 36 | 24 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 42 | 2027-01-11 | shape-shift-hard-2027-01-11 | 6 | 108 | 120 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 43 | 2027-01-12 | shape-shift-hard-2027-01-12 | 6 | 300 | 24 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 44 | 2027-01-13 | shape-shift-hard-2027-01-13 | 6 | 750 | 24 | true | true | true | true | 58 | 57 | 6 | ✅ |
| 45 | 2027-01-14 | shape-shift-hard-2027-01-14 | 6 | 756 | 24 | true | true | true | true | 30 | 29 | 4 | ✅ |
| 46 | 2027-01-15 | shape-shift-hard-2027-01-15 | 5 | 600 | 120 | true | true | true | true | 11 | 10 | 3 | ✅ |
| 47 | 2027-01-16 | shape-shift-hard-2027-01-16 | 6 | 432 | 24 | true | true | true | true | 8 | 7 | 3 | ✅ |
| 48 | 2027-01-17 | shape-shift-hard-2027-01-17 | 6 | 144 | 24 | true | true | true | true | 4 | 3 | 2 | ✅ |
| 49 | 2027-01-18 | shape-shift-hard-2027-01-18 | 6 | 440 | 24 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 50 | 2027-01-19 | shape-shift-hard-2027-01-19 | 6 | 504 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 51 | 2027-01-20 | shape-shift-hard-2027-01-20 | 6 | 1515 | 24 | true | true | true | true | 30 | 29 | 6 | ✅ |
| 52 | 2027-01-21 | shape-shift-hard-2027-01-21 | 6 | 540 | 24 | true | true | true | true | 18 | 17 | 3 | ✅ |
| 53 | 2027-01-22 | shape-shift-hard-2027-01-22 | 6 | 45 | 24 | true | true | true | true | 8 | 7 | 1 | ✅ |
| 54 | 2027-01-23 | shape-shift-hard-2027-01-23 | 6 | 72 | 24 | true | true | true | true | 10 | 9 | 1 | ✅ |
| 55 | 2027-01-24 | shape-shift-hard-2027-01-24 | 6 | 120 | 24 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 56 | 2027-01-25 | shape-shift-hard-2027-01-25 | 6 | 160 | 24 | true | true | true | true | 16 | 15 | 2 | ✅ |
| 57 | 2027-01-26 | shape-shift-hard-2027-01-26 | 5 | 924 | 120 | true | true | true | true | 1 | 0 | 0 | ✅ |
| 58 | 2027-01-27 | shape-shift-hard-2027-01-27 | 6 | 81 | 24 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 59 | 2027-01-28 | shape-shift-hard-2027-01-28 | 6 | 1040 | 24 | true | true | true | true | 14 | 13 | 2 | ✅ |
| 60 | 2027-01-29 | shape-shift-hard-2027-01-29 | 6 | 336 | 24 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 61 | 2027-01-30 | shape-shift-hard-2027-01-30 | 6 | 234 | 24 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 62 | 2027-01-31 | shape-shift-hard-2027-01-31 | 5 | 648 | 120 | true | true | true | true | 9 | 8 | 2 | ✅ |
| 63 | 2027-02-01 | shape-shift-hard-2027-02-01 | 5 | 2394 | 120 | true | true | true | true | 1 | 0 | 0 | ✅ |
| 64 | 2027-02-02 | shape-shift-hard-2027-02-02 | 5 | 1197 | 120 | true | true | true | true | 13 | 12 | 1 | ✅ |
| 65 | 2027-02-03 | shape-shift-hard-2027-02-03 | 6 | 336 | 120 | true | true | true | true | 20 | 19 | 2 | ✅ |
| 66 | 2027-02-04 | shape-shift-hard-2027-02-04 | 6 | 1200 | 24 | true | true | true | true | 32 | 31 | 3 | ✅ |
| 67 | 2027-02-05 | shape-shift-hard-2027-02-05 | 5 | 1620 | 120 | true | true | true | true | 39 | 38 | 4 | ✅ |
| 68 | 2027-02-06 | shape-shift-hard-2027-02-06 | 6 | 144 | 24 | true | true | true | true | 10 | 9 | 1 | ✅ |
| 69 | 2027-02-07 | shape-shift-hard-2027-02-07 | 5 | 1134 | 120 | true | true | true | true | 93 | 92 | 9 | ✅ |
| 70 | 2027-02-08 | shape-shift-hard-2027-02-08 | 6 | 105 | 120 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 71 | 2027-02-09 | shape-shift-hard-2027-02-09 | 6 | 252 | 120 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 72 | 2027-02-10 | shape-shift-hard-2027-02-10 | 6 | 900 | 24 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 73 | 2027-02-11 | shape-shift-hard-2027-02-11 | 6 | 924 | 24 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 74 | 2027-02-12 | shape-shift-hard-2027-02-12 | 6 | 40 | 120 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 75 | 2027-02-13 | shape-shift-hard-2027-02-13 | 6 | 520 | 24 | true | true | true | true | 4 | 3 | 0 | ✅ |
| 76 | 2027-02-14 | shape-shift-hard-2027-02-14 | 6 | 100 | 120 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 77 | 2027-02-15 | shape-shift-hard-2027-02-15 | 6 | 37 | 120 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 78 | 2027-02-16 | shape-shift-hard-2027-02-16 | 6 | 285 | 24 | true | true | true | true | 34 | 33 | 3 | ✅ |
| 79 | 2027-02-17 | shape-shift-hard-2027-02-17 | 5 | 720 | 120 | true | true | true | true | 9 | 8 | 1 | ✅ |
| 80 | 2027-02-18 | shape-shift-hard-2027-02-18 | 6 | 846 | 24 | true | true | true | true | 260 | 259 | 24 | ✅ |
| 81 | 2027-02-19 | shape-shift-hard-2027-02-19 | 5 | 453 | 120 | true | true | true | true | 11 | 10 | 1 | ✅ |
| 82 | 2027-02-20 | shape-shift-hard-2027-02-20 | 6 | 120 | 24 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 83 | 2027-02-21 | shape-shift-hard-2027-02-21 | 6 | 252 | 24 | true | true | true | true | 20 | 19 | 2 | ✅ |
| 84 | 2027-02-22 | shape-shift-hard-2027-02-22 | 5 | 800 | 120 | true | true | true | true | 11 | 10 | 1 | ✅ |
| 85 | 2027-02-23 | shape-shift-hard-2027-02-23 | 6 | 384 | 120 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 86 | 2027-02-24 | shape-shift-hard-2027-02-24 | 6 | 90 | 120 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 87 | 2027-02-25 | shape-shift-hard-2027-02-25 | 6 | 372 | 24 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 88 | 2027-02-26 | shape-shift-hard-2027-02-26 | 6 | 810 | 24 | true | true | true | true | 16 | 15 | 1 | ✅ |
| 89 | 2027-02-27 | shape-shift-hard-2027-02-27 | 5 | 1188 | 120 | true | true | true | true | 25 | 24 | 2 | ✅ |
| 90 | 2027-02-28 | shape-shift-hard-2027-02-28 | 6 | 336 | 120 | true | true | true | true | 12 | 11 | 2 | ✅ |
| 91 | 2027-03-01 | shape-shift-hard-2027-03-01 | 6 | 252 | 24 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 92 | 2027-03-02 | shape-shift-hard-2027-03-02 | 6 | 252 | 24 | true | true | true | true | 8 | 7 | 1 | ✅ |
| 93 | 2027-03-03 | shape-shift-hard-2027-03-03 | 6 | 329 | 120 | true | true | true | true | 20 | 19 | 2 | ✅ |
| 94 | 2027-03-04 | shape-shift-hard-2027-03-04 | 6 | 18 | 120 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 95 | 2027-03-05 | shape-shift-hard-2027-03-05 | 6 | 720 | 24 | true | true | true | true | 12 | 11 | 2 | ✅ |
| 96 | 2027-03-06 | shape-shift-hard-2027-03-06 | 5 | 720 | 120 | true | true | true | true | 7 | 6 | 2 | ✅ |
| 97 | 2027-03-07 | shape-shift-hard-2027-03-07 | 5 | 175 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 98 | 2027-03-08 | shape-shift-hard-2027-03-08 | 6 | 96 | 120 | true | true | true | true | 24 | 23 | 3 | ✅ |
| 99 | 2027-03-09 | shape-shift-hard-2027-03-09 | 5 | 1608 | 120 | true | true | true | true | 1 | 0 | 0 | ✅ |
| 100 | 2027-03-10 | shape-shift-hard-2027-03-10 | 6 | 609 | 24 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 101 | 2027-03-11 | shape-shift-hard-2027-03-11 | 5 | 720 | 120 | true | true | true | true | 3 | 2 | 1 | ✅ |
| 102 | 2027-03-12 | shape-shift-hard-2027-03-12 | 6 | 576 | 24 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 103 | 2027-03-13 | shape-shift-hard-2027-03-13 | 6 | 1200 | 24 | true | true | true | true | 24 | 23 | 3 | ✅ |
| 104 | 2027-03-14 | shape-shift-hard-2027-03-14 | 6 | 1134 | 24 | true | true | true | true | 64 | 63 | 6 | ✅ |
| 105 | 2027-03-15 | shape-shift-hard-2027-03-15 | 6 | 658 | 24 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 106 | 2027-03-16 | shape-shift-hard-2027-03-16 | 5 | 300 | 720 | true | true | true | true | 5 | 4 | 0 | ✅ |
| 107 | 2027-03-17 | shape-shift-hard-2027-03-17 | 6 | 450 | 24 | true | true | true | true | 46 | 45 | 4 | ✅ |
| 108 | 2027-03-18 | shape-shift-hard-2027-03-18 | 6 | 288 | 24 | true | true | true | true | 14 | 13 | 2 | ✅ |
| 109 | 2027-03-19 | shape-shift-hard-2027-03-19 | 6 | 432 | 24 | true | true | true | true | 26 | 25 | 3 | ✅ |
| 110 | 2027-03-20 | shape-shift-hard-2027-03-20 | 6 | 336 | 24 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 111 | 2027-03-21 | shape-shift-hard-2027-03-21 | 6 | 378 | 24 | true | true | true | true | 30 | 29 | 3 | ✅ |
| 112 | 2027-03-22 | shape-shift-hard-2027-03-22 | 6 | 840 | 24 | true | true | true | true | 130 | 129 | 12 | ✅ |
| 113 | 2027-03-23 | shape-shift-hard-2027-03-23 | 6 | 540 | 24 | true | true | true | true | 44 | 43 | 5 | ✅ |
| 114 | 2027-03-24 | shape-shift-hard-2027-03-24 | 6 | 2310 | 24 | true | true | true | true | 6 | 5 | 0 | ✅ |
| 115 | 2027-03-25 | shape-shift-hard-2027-03-25 | 6 | 148 | 24 | true | true | true | true | 4 | 3 | 0 | ✅ |
| 116 | 2027-03-26 | shape-shift-hard-2027-03-26 | 6 | 672 | 24 | true | true | true | true | 60 | 59 | 9 | ✅ |
| 117 | 2027-03-27 | shape-shift-hard-2027-03-27 | 6 | 288 | 120 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 118 | 2027-03-28 | shape-shift-hard-2027-03-28 | 6 | 340 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 119 | 2027-03-29 | shape-shift-hard-2027-03-29 | 5 | 720 | 120 | true | true | true | true | 27 | 26 | 3 | ✅ |
| 120 | 2027-03-30 | shape-shift-hard-2027-03-30 | 5 | 540 | 120 | true | true | true | true | 41 | 40 | 4 | ✅ |
| 121 | 2027-03-31 | shape-shift-hard-2027-03-31 | 6 | 204 | 24 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 122 | 2027-04-01 | shape-shift-hard-2027-04-01 | 6 | 1122 | 24 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 123 | 2027-04-02 | shape-shift-hard-2027-04-02 | 6 | 36 | 720 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 124 | 2027-04-03 | shape-shift-hard-2027-04-03 | 5 | 3640 | 120 | true | true | true | true | 17 | 16 | 2 | ✅ |
| 125 | 2027-04-04 | shape-shift-hard-2027-04-04 | 6 | 350 | 24 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 126 | 2027-04-05 | shape-shift-hard-2027-04-05 | 6 | 1008 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 127 | 2027-04-06 | shape-shift-hard-2027-04-06 | 6 | 480 | 24 | true | true | true | true | 36 | 35 | 4 | ✅ |
| 128 | 2027-04-07 | shape-shift-hard-2027-04-07 | 6 | 312 | 120 | true | true | true | true | 10 | 9 | 1 | ✅ |
| 129 | 2027-04-08 | shape-shift-hard-2027-04-08 | 6 | 192 | 120 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 130 | 2027-04-09 | shape-shift-hard-2027-04-09 | 5 | 1008 | 120 | true | true | true | true | 1 | 0 | 0 | ✅ |
| 131 | 2027-04-10 | shape-shift-hard-2027-04-10 | 6 | 408 | 24 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 132 | 2027-04-11 | shape-shift-hard-2027-04-11 | 5 | 399 | 120 | true | true | true | true | 3 | 2 | 0 | ✅ |
| 133 | 2027-04-12 | shape-shift-hard-2027-04-12 | 6 | 880 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 134 | 2027-04-13 | shape-shift-hard-2027-04-13 | 5 | 453 | 120 | true | true | true | true | 3 | 2 | 1 | ✅ |
| 135 | 2027-04-14 | shape-shift-hard-2027-04-14 | 6 | 816 | 24 | true | true | true | true | 54 | 53 | 5 | ✅ |
| 136 | 2027-04-15 | shape-shift-hard-2027-04-15 | 6 | 100 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 137 | 2027-04-16 | shape-shift-hard-2027-04-16 | 6 | 120 | 120 | true | true | true | true | 14 | 13 | 1 | ✅ |
| 138 | 2027-04-17 | shape-shift-hard-2027-04-17 | 5 | 420 | 120 | true | true | true | true | 15 | 14 | 1 | ✅ |
| 139 | 2027-04-18 | shape-shift-hard-2027-04-18 | 6 | 315 | 24 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 140 | 2027-04-19 | shape-shift-hard-2027-04-19 | 6 | 360 | 24 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 141 | 2027-04-20 | shape-shift-hard-2027-04-20 | 5 | 21 | 720 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 142 | 2027-04-21 | shape-shift-hard-2027-04-21 | 6 | 675 | 24 | true | true | true | true | 14 | 13 | 2 | ✅ |
| 143 | 2027-04-22 | shape-shift-hard-2027-04-22 | 5 | 1134 | 120 | true | true | true | true | 7 | 6 | 1 | ✅ |
| 144 | 2027-04-23 | shape-shift-hard-2027-04-23 | 6 | 252 | 24 | true | true | true | true | 40 | 39 | 4 | ✅ |
| 145 | 2027-04-24 | shape-shift-hard-2027-04-24 | 6 | 360 | 24 | true | true | true | true | 56 | 55 | 6 | ✅ |
| 146 | 2027-04-25 | shape-shift-hard-2027-04-25 | 5 | 504 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 147 | 2027-04-26 | shape-shift-hard-2027-04-26 | 6 | 480 | 24 | true | true | true | true | 8 | 7 | 1 | ✅ |
| 148 | 2027-04-27 | shape-shift-hard-2027-04-27 | 6 | 252 | 24 | true | true | true | true | 44 | 43 | 5 | ✅ |
| 149 | 2027-04-28 | shape-shift-hard-2027-04-28 | 6 | 368 | 24 | true | true | true | true | 88 | 87 | 9 | ✅ |
| 150 | 2027-04-29 | shape-shift-hard-2027-04-29 | 5 | 1200 | 120 | true | true | true | true | 33 | 32 | 3 | ✅ |
| 151 | 2027-04-30 | shape-shift-hard-2027-04-30 | 6 | 252 | 120 | true | true | true | true | 30 | 29 | 3 | ✅ |
| 152 | 2027-05-01 | shape-shift-hard-2027-05-01 | 5 | 300 | 120 | true | true | true | true | 11 | 10 | 2 | ✅ |
| 153 | 2027-05-02 | shape-shift-hard-2027-05-02 | 6 | 850 | 24 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 154 | 2027-05-03 | shape-shift-hard-2027-05-03 | 6 | 84 | 720 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 155 | 2027-05-04 | shape-shift-hard-2027-05-04 | 6 | 240 | 24 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 156 | 2027-05-05 | shape-shift-hard-2027-05-05 | 6 | 252 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 157 | 2027-05-06 | shape-shift-hard-2027-05-06 | 6 | 960 | 24 | true | true | true | true | 48 | 47 | 6 | ✅ |
| 158 | 2027-05-07 | shape-shift-hard-2027-05-07 | 6 | 15 | 120 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 159 | 2027-05-08 | shape-shift-hard-2027-05-08 | 5 | 1512 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 160 | 2027-05-09 | shape-shift-hard-2027-05-09 | 5 | 108 | 120 | true | true | true | true | 7 | 6 | 1 | ✅ |
| 161 | 2027-05-10 | shape-shift-hard-2027-05-10 | 6 | 846 | 24 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 162 | 2027-05-11 | shape-shift-hard-2027-05-11 | 6 | 180 | 120 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 163 | 2027-05-12 | shape-shift-hard-2027-05-12 | 6 | 180 | 24 | true | true | true | true | 32 | 31 | 3 | ✅ |
| 164 | 2027-05-13 | shape-shift-hard-2027-05-13 | 6 | 160 | 24 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 165 | 2027-05-14 | shape-shift-hard-2027-05-14 | 6 | 660 | 24 | true | true | true | true | 16 | 15 | 2 | ✅ |
| 166 | 2027-05-15 | shape-shift-hard-2027-05-15 | 6 | 1120 | 24 | true | true | true | true | 54 | 53 | 6 | ✅ |
| 167 | 2027-05-16 | shape-shift-hard-2027-05-16 | 5 | 210 | 120 | true | true | true | true | 3 | 2 | 1 | ✅ |
| 168 | 2027-05-17 | shape-shift-hard-2027-05-17 | 6 | 720 | 24 | true | true | true | true | 14 | 13 | 2 | ✅ |
| 169 | 2027-05-18 | shape-shift-hard-2027-05-18 | 6 | 330 | 120 | true | true | true | true | 106 | 105 | 10 | ✅ |
| 170 | 2027-05-19 | shape-shift-hard-2027-05-19 | 6 | 393 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 171 | 2027-05-20 | shape-shift-hard-2027-05-20 | 5 | 27 | 720 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 172 | 2027-05-21 | shape-shift-hard-2027-05-21 | 6 | 3120 | 24 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 173 | 2027-05-22 | shape-shift-hard-2027-05-22 | 6 | 396 | 24 | true | true | true | true | 24 | 23 | 3 | ✅ |
| 174 | 2027-05-23 | shape-shift-hard-2027-05-23 | 6 | 270 | 120 | true | true | true | true | 8 | 7 | 1 | ✅ |
| 175 | 2027-05-24 | shape-shift-hard-2027-05-24 | 6 | 140 | 120 | true | true | true | true | 4 | 3 | 0 | ✅ |
| 176 | 2027-05-25 | shape-shift-hard-2027-05-25 | 6 | 672 | 24 | true | true | true | true | 22 | 21 | 2 | ✅ |
| 177 | 2027-05-26 | shape-shift-hard-2027-05-26 | 6 | 360 | 24 | true | true | true | true | 16 | 15 | 2 | ✅ |
| 178 | 2027-05-27 | shape-shift-hard-2027-05-27 | 6 | 225 | 24 | true | true | true | true | 12 | 11 | 1 | ✅ |
| 179 | 2027-05-28 | shape-shift-hard-2027-05-28 | 6 | 132 | 120 | true | true | true | true | 12 | 11 | 2 | ✅ |
| 180 | 2027-05-29 | shape-shift-hard-2027-05-29 | 5 | 90 | 720 | true | true | true | true | 5 | 4 | 1 | ✅ |
| 181 | 2027-05-30 | shape-shift-hard-2027-05-30 | 6 | 63 | 24 | true | true | true | true | 8 | 7 | 1 | ✅ |
| 182 | 2027-05-31 | shape-shift-hard-2027-05-31 | 6 | 204 | 24 | true | true | true | true | 6 | 5 | 0 | ✅ |
| 183 | 2027-06-01 | shape-shift-hard-2027-06-01 | 6 | 88 | 24 | true | true | true | true | 12 | 11 | 1 | ✅ |
| 184 | 2027-06-02 | shape-shift-hard-2027-06-02 | 6 | 1050 | 120 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 185 | 2027-06-03 | shape-shift-hard-2027-06-03 | 5 | 1092 | 120 | true | true | true | true | 3 | 2 | 0 | ✅ |
| 186 | 2027-06-04 | shape-shift-hard-2027-06-04 | 6 | 60 | 24 | true | true | true | true | 14 | 13 | 1 | ✅ |
| 187 | 2027-06-05 | shape-shift-hard-2027-06-05 | 5 | 380 | 120 | true | true | true | true | 1 | 0 | 0 | ✅ |
| 188 | 2027-06-06 | shape-shift-hard-2027-06-06 | 6 | 630 | 24 | true | true | true | true | 4 | 3 | 0 | ✅ |
| 189 | 2027-06-07 | shape-shift-hard-2027-06-07 | 6 | 396 | 24 | true | true | true | true | 100 | 99 | 9 | ✅ |
| 190 | 2027-06-08 | shape-shift-hard-2027-06-08 | 5 | 756 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 191 | 2027-06-09 | shape-shift-hard-2027-06-09 | 6 | 432 | 24 | true | true | true | true | 194 | 193 | 18 | ✅ |
| 192 | 2027-06-10 | shape-shift-hard-2027-06-10 | 6 | 360 | 24 | true | true | true | true | 22 | 21 | 5 | ✅ |
| 193 | 2027-06-11 | shape-shift-hard-2027-06-11 | 6 | 108 | 120 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 194 | 2027-06-12 | shape-shift-hard-2027-06-12 | 6 | 198 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 195 | 2027-06-13 | shape-shift-hard-2027-06-13 | 6 | 135 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 196 | 2027-06-14 | shape-shift-hard-2027-06-14 | 6 | 132 | 24 | true | true | true | true | 54 | 53 | 6 | ✅ |
| 197 | 2027-06-15 | shape-shift-hard-2027-06-15 | 6 | 1155 | 24 | true | true | true | true | 46 | 45 | 4 | ✅ |
| 198 | 2027-06-16 | shape-shift-hard-2027-06-16 | 6 | 120 | 120 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 199 | 2027-06-17 | shape-shift-hard-2027-06-17 | 6 | 84 | 120 | true | true | true | true | 12 | 11 | 1 | ✅ |
| 200 | 2027-06-18 | shape-shift-hard-2027-06-18 | 6 | 528 | 24 | true | true | true | true | 50 | 49 | 6 | ✅ |
| 201 | 2027-06-19 | shape-shift-hard-2027-06-19 | 6 | 120 | 24 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 202 | 2027-06-20 | shape-shift-hard-2027-06-20 | 6 | 480 | 120 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 203 | 2027-06-21 | shape-shift-hard-2027-06-21 | 5 | 800 | 120 | true | true | true | true | 65 | 64 | 7 | ✅ |
| 204 | 2027-06-22 | shape-shift-hard-2027-06-22 | 6 | 480 | 24 | true | true | true | true | 104 | 103 | 10 | ✅ |
| 205 | 2027-06-23 | shape-shift-hard-2027-06-23 | 6 | 510 | 24 | true | true | true | true | 60 | 59 | 5 | ✅ |
| 206 | 2027-06-24 | shape-shift-hard-2027-06-24 | 6 | 270 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 207 | 2027-06-25 | shape-shift-hard-2027-06-25 | 6 | 120 | 24 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 208 | 2027-06-26 | shape-shift-hard-2027-06-26 | 5 | 1344 | 120 | true | true | true | true | 3 | 2 | 0 | ✅ |
| 209 | 2027-06-27 | shape-shift-hard-2027-06-27 | 5 | 220 | 120 | true | true | true | true | 1 | 0 | 0 | ✅ |
| 210 | 2027-06-28 | shape-shift-hard-2027-06-28 | 5 | 300 | 120 | true | true | true | true | 1 | 0 | 0 | ✅ |
| 211 | 2027-06-29 | shape-shift-hard-2027-06-29 | 6 | 120 | 120 | true | true | true | true | 4 | 3 | 0 | ✅ |
| 212 | 2027-06-30 | shape-shift-hard-2027-06-30 | 5 | 1155 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 213 | 2027-07-01 | shape-shift-hard-2027-07-01 | 6 | 480 | 24 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 214 | 2027-07-02 | shape-shift-hard-2027-07-02 | 6 | 36 | 120 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 215 | 2027-07-03 | shape-shift-hard-2027-07-03 | 6 | 810 | 24 | true | true | true | true | 8 | 7 | 1 | ✅ |
| 216 | 2027-07-04 | shape-shift-hard-2027-07-04 | 6 | 576 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 217 | 2027-07-05 | shape-shift-hard-2027-07-05 | 5 | 400 | 120 | true | true | true | true | 5 | 4 | 1 | ✅ |
| 218 | 2027-07-06 | shape-shift-hard-2027-07-06 | 6 | 864 | 24 | true | true | true | true | 38 | 37 | 4 | ✅ |
| 219 | 2027-07-07 | shape-shift-hard-2027-07-07 | 6 | 756 | 24 | true | true | true | true | 72 | 71 | 10 | ✅ |
| 220 | 2027-07-08 | shape-shift-hard-2027-07-08 | 6 | 80 | 120 | true | true | true | true | 50 | 49 | 6 | ✅ |
| 221 | 2027-07-09 | shape-shift-hard-2027-07-09 | 6 | 760 | 24 | true | true | true | true | 76 | 75 | 11 | ✅ |
| 222 | 2027-07-10 | shape-shift-hard-2027-07-10 | 6 | 144 | 120 | true | true | true | true | 70 | 69 | 6 | ✅ |
| 223 | 2027-07-11 | shape-shift-hard-2027-07-11 | 6 | 900 | 24 | true | true | true | true | 84 | 83 | 8 | ✅ |
| 224 | 2027-07-12 | shape-shift-hard-2027-07-12 | 5 | 7800 | 120 | true | true | true | true | 21 | 20 | 2 | ✅ |
| 225 | 2027-07-13 | shape-shift-hard-2027-07-13 | 6 | 98 | 24 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 226 | 2027-07-14 | shape-shift-hard-2027-07-14 | 5 | 630 | 120 | true | true | true | true | 7 | 6 | 1 | ✅ |
| 227 | 2027-07-15 | shape-shift-hard-2027-07-15 | 6 | 924 | 24 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 228 | 2027-07-16 | shape-shift-hard-2027-07-16 | 6 | 1848 | 24 | true | true | true | true | 6 | 5 | 0 | ✅ |
| 229 | 2027-07-17 | shape-shift-hard-2027-07-17 | 6 | 180 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 230 | 2027-07-18 | shape-shift-hard-2027-07-18 | 6 | 1536 | 24 | true | true | true | true | 106 | 105 | 13 | ✅ |
| 231 | 2027-07-19 | shape-shift-hard-2027-07-19 | 6 | 192 | 24 | true | true | true | true | 22 | 21 | 2 | ✅ |
| 232 | 2027-07-20 | shape-shift-hard-2027-07-20 | 6 | 60 | 24 | true | true | true | true | 18 | 17 | 2 | ✅ |
| 233 | 2027-07-21 | shape-shift-hard-2027-07-21 | 6 | 120 | 120 | true | true | true | true | 4 | 3 | 0 | ✅ |
| 234 | 2027-07-22 | shape-shift-hard-2027-07-22 | 5 | 630 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 235 | 2027-07-23 | shape-shift-hard-2027-07-23 | 6 | 184 | 24 | true | true | true | true | 52 | 51 | 5 | ✅ |
| 236 | 2027-07-24 | shape-shift-hard-2027-07-24 | 6 | 522 | 120 | true | true | true | true | 18 | 17 | 2 | ✅ |
| 237 | 2027-07-25 | shape-shift-hard-2027-07-25 | 6 | 36 | 120 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 238 | 2027-07-26 | shape-shift-hard-2027-07-26 | 6 | 420 | 24 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 239 | 2027-07-27 | shape-shift-hard-2027-07-27 | 6 | 126 | 120 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 240 | 2027-07-28 | shape-shift-hard-2027-07-28 | 6 | 40 | 24 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 241 | 2027-07-29 | shape-shift-hard-2027-07-29 | 6 | 144 | 120 | true | true | true | true | 16 | 15 | 2 | ✅ |
| 242 | 2027-07-30 | shape-shift-hard-2027-07-30 | 5 | 315 | 120 | true | true | true | true | 1 | 0 | 0 | ✅ |
| 243 | 2027-07-31 | shape-shift-hard-2027-07-31 | 6 | 2400 | 24 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 244 | 2027-08-01 | shape-shift-hard-2027-08-01 | 6 | 200 | 720 | true | true | true | true | 10 | 9 | 1 | ✅ |
| 245 | 2027-08-02 | shape-shift-hard-2027-08-02 | 6 | 34 | 720 | true | true | true | true | 14 | 13 | 2 | ✅ |
| 246 | 2027-08-03 | shape-shift-hard-2027-08-03 | 6 | 453 | 120 | true | true | true | true | 40 | 39 | 4 | ✅ |
| 247 | 2027-08-04 | shape-shift-hard-2027-08-04 | 5 | 3780 | 120 | true | true | true | true | 33 | 32 | 3 | ✅ |
| 248 | 2027-08-05 | shape-shift-hard-2027-08-05 | 5 | 264 | 120 | true | true | true | true | 3 | 2 | 0 | ✅ |
| 249 | 2027-08-06 | shape-shift-hard-2027-08-06 | 5 | 200 | 120 | true | true | true | true | 1 | 0 | 0 | ✅ |
| 250 | 2027-08-07 | shape-shift-hard-2027-08-07 | 6 | 175 | 120 | true | true | true | true | 12 | 11 | 2 | ✅ |
| 251 | 2027-08-08 | shape-shift-hard-2027-08-08 | 6 | 594 | 24 | true | true | true | true | 20 | 19 | 2 | ✅ |
| 252 | 2027-08-09 | shape-shift-hard-2027-08-09 | 6 | 370 | 120 | true | true | true | true | 8 | 7 | 1 | ✅ |
| 253 | 2027-08-10 | shape-shift-hard-2027-08-10 | 6 | 864 | 24 | true | true | true | true | 54 | 53 | 6 | ✅ |
| 254 | 2027-08-11 | shape-shift-hard-2027-08-11 | 6 | 330 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 255 | 2027-08-12 | shape-shift-hard-2027-08-12 | 6 | 165 | 24 | true | true | true | true | 18 | 17 | 2 | ✅ |
| 256 | 2027-08-13 | shape-shift-hard-2027-08-13 | 6 | 180 | 120 | true | true | true | true | 8 | 7 | 1 | ✅ |
| 257 | 2027-08-14 | shape-shift-hard-2027-08-14 | 6 | 36 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 258 | 2027-08-15 | shape-shift-hard-2027-08-15 | 6 | 740 | 24 | true | true | true | true | 10 | 9 | 2 | ✅ |
| 259 | 2027-08-16 | shape-shift-hard-2027-08-16 | 6 | 260 | 24 | true | true | true | true | 16 | 15 | 2 | ✅ |
| 260 | 2027-08-17 | shape-shift-hard-2027-08-17 | 6 | 180 | 24 | true | true | true | true | 12 | 11 | 1 | ✅ |
| 261 | 2027-08-18 | shape-shift-hard-2027-08-18 | 6 | 1680 | 24 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 262 | 2027-08-19 | shape-shift-hard-2027-08-19 | 6 | 440 | 120 | true | true | true | true | 10 | 9 | 1 | ✅ |
| 263 | 2027-08-20 | shape-shift-hard-2027-08-20 | 6 | 850 | 24 | true | true | true | true | 20 | 19 | 3 | ✅ |
| 264 | 2027-08-21 | shape-shift-hard-2027-08-21 | 6 | 924 | 24 | true | true | true | true | 8 | 7 | 1 | ✅ |
| 265 | 2027-08-22 | shape-shift-hard-2027-08-22 | 5 | 140 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 266 | 2027-08-23 | shape-shift-hard-2027-08-23 | 6 | 1080 | 24 | true | true | true | true | 70 | 69 | 8 | ✅ |
| 267 | 2027-08-24 | shape-shift-hard-2027-08-24 | 5 | 420 | 120 | true | true | true | true | 3 | 2 | 0 | ✅ |
| 268 | 2027-08-25 | shape-shift-hard-2027-08-25 | 5 | 770 | 120 | true | true | true | true | 5 | 4 | 0 | ✅ |
| 269 | 2027-08-26 | shape-shift-hard-2027-08-26 | 5 | 3120 | 120 | true | true | true | true | 3 | 2 | 1 | ✅ |
| 270 | 2027-08-27 | shape-shift-hard-2027-08-27 | 6 | 396 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 271 | 2027-08-28 | shape-shift-hard-2027-08-28 | 6 | 108 | 24 | true | true | true | true | 10 | 9 | 2 | ✅ |
| 272 | 2027-08-29 | shape-shift-hard-2027-08-29 | 6 | 228 | 24 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 273 | 2027-08-30 | shape-shift-hard-2027-08-30 | 6 | 261 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 274 | 2027-08-31 | shape-shift-hard-2027-08-31 | 6 | 324 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 275 | 2027-09-01 | shape-shift-hard-2027-09-01 | 5 | 1155 | 120 | true | true | true | true | 25 | 24 | 2 | ✅ |
| 276 | 2027-09-02 | shape-shift-hard-2027-09-02 | 6 | 112 | 24 | true | true | true | true | 22 | 21 | 2 | ✅ |
| 277 | 2027-09-03 | shape-shift-hard-2027-09-03 | 6 | 693 | 24 | true | true | true | true | 24 | 23 | 3 | ✅ |
| 278 | 2027-09-04 | shape-shift-hard-2027-09-04 | 6 | 690 | 24 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 279 | 2027-09-05 | shape-shift-hard-2027-09-05 | 6 | 27 | 120 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 280 | 2027-09-06 | shape-shift-hard-2027-09-06 | 6 | 126 | 120 | true | true | true | true | 14 | 13 | 2 | ✅ |
| 281 | 2027-09-07 | shape-shift-hard-2027-09-07 | 6 | 540 | 24 | true | true | true | true | 14 | 13 | 2 | ✅ |
| 282 | 2027-09-08 | shape-shift-hard-2027-09-08 | 6 | 396 | 24 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 283 | 2027-09-09 | shape-shift-hard-2027-09-09 | 6 | 399 | 24 | true | true | true | true | 14 | 13 | 1 | ✅ |
| 284 | 2027-09-10 | shape-shift-hard-2027-09-10 | 6 | 180 | 120 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 285 | 2027-09-11 | shape-shift-hard-2027-09-11 | 6 | 420 | 120 | true | true | true | true | 68 | 67 | 6 | ✅ |
| 286 | 2027-09-12 | shape-shift-hard-2027-09-12 | 5 | 594 | 120 | true | true | true | true | 33 | 32 | 4 | ✅ |
| 287 | 2027-09-13 | shape-shift-hard-2027-09-13 | 6 | 288 | 24 | true | true | true | true | 128 | 127 | 12 | ✅ |
| 288 | 2027-09-14 | shape-shift-hard-2027-09-14 | 6 | 200 | 120 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 289 | 2027-09-15 | shape-shift-hard-2027-09-15 | 5 | 126 | 720 | true | true | true | true | 5 | 4 | 1 | ✅ |
| 290 | 2027-09-16 | shape-shift-hard-2027-09-16 | 6 | 924 | 24 | true | true | true | true | 64 | 63 | 6 | ✅ |
| 291 | 2027-09-17 | shape-shift-hard-2027-09-17 | 6 | 135 | 120 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 292 | 2027-09-18 | shape-shift-hard-2027-09-18 | 6 | 1200 | 24 | true | true | true | true | 4 | 3 | 0 | ✅ |
| 293 | 2027-09-19 | shape-shift-hard-2027-09-19 | 6 | 329 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 294 | 2027-09-20 | shape-shift-hard-2027-09-20 | 5 | 99 | 120 | true | true | true | true | 7 | 6 | 1 | ✅ |
| 295 | 2027-09-21 | shape-shift-hard-2027-09-21 | 6 | 55 | 24 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 296 | 2027-09-22 | shape-shift-hard-2027-09-22 | 6 | 2940 | 24 | true | true | true | true | 20 | 19 | 2 | ✅ |
| 297 | 2027-09-23 | shape-shift-hard-2027-09-23 | 6 | 1200 | 24 | true | true | true | true | 34 | 33 | 4 | ✅ |
| 298 | 2027-09-24 | shape-shift-hard-2027-09-24 | 6 | 360 | 24 | true | true | true | true | 16 | 15 | 2 | ✅ |
| 299 | 2027-09-25 | shape-shift-hard-2027-09-25 | 6 | 96 | 24 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 300 | 2027-09-26 | shape-shift-hard-2027-09-26 | 6 | 64 | 24 | true | true | true | true | 28 | 27 | 3 | ✅ |
| 301 | 2027-09-27 | shape-shift-hard-2027-09-27 | 5 | 924 | 120 | true | true | true | true | 5 | 4 | 1 | ✅ |
| 302 | 2027-09-28 | shape-shift-hard-2027-09-28 | 6 | 216 | 24 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 303 | 2027-09-29 | shape-shift-hard-2027-09-29 | 6 | 1260 | 24 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 304 | 2027-09-30 | shape-shift-hard-2027-09-30 | 6 | 192 | 120 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 305 | 2027-10-01 | shape-shift-hard-2027-10-01 | 6 | 12 | 120 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 306 | 2027-10-02 | shape-shift-hard-2027-10-02 | 6 | 90 | 120 | true | true | true | true | 4 | 3 | 0 | ✅ |
| 307 | 2027-10-03 | shape-shift-hard-2027-10-03 | 6 | 144 | 120 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 308 | 2027-10-04 | shape-shift-hard-2027-10-04 | 5 | 232 | 720 | true | true | true | true | 3 | 2 | 0 | ✅ |
| 309 | 2027-10-05 | shape-shift-hard-2027-10-05 | 6 | 220 | 120 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 310 | 2027-10-06 | shape-shift-hard-2027-10-06 | 6 | 270 | 24 | true | true | true | true | 40 | 39 | 3 | ✅ |
| 311 | 2027-10-07 | shape-shift-hard-2027-10-07 | 6 | 2940 | 24 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 312 | 2027-10-08 | shape-shift-hard-2027-10-08 | 6 | 330 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 313 | 2027-10-09 | shape-shift-hard-2027-10-09 | 6 | 216 | 24 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 314 | 2027-10-10 | shape-shift-hard-2027-10-10 | 5 | 138 | 720 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 315 | 2027-10-11 | shape-shift-hard-2027-10-11 | 5 | 600 | 120 | true | true | true | true | 1 | 0 | 0 | ✅ |
| 316 | 2027-10-12 | shape-shift-hard-2027-10-12 | 5 | 144 | 120 | true | true | true | true | 11 | 10 | 1 | ✅ |
| 317 | 2027-10-13 | shape-shift-hard-2027-10-13 | 6 | 63 | 24 | true | true | true | true | 12 | 11 | 2 | ✅ |
| 318 | 2027-10-14 | shape-shift-hard-2027-10-14 | 6 | 540 | 24 | true | true | true | true | 14 | 13 | 2 | ✅ |
| 319 | 2027-10-15 | shape-shift-hard-2027-10-15 | 6 | 800 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 320 | 2027-10-16 | shape-shift-hard-2027-10-16 | 6 | 660 | 24 | true | true | true | true | 22 | 21 | 3 | ✅ |
| 321 | 2027-10-17 | shape-shift-hard-2027-10-17 | 5 | 2940 | 120 | true | true | true | true | 3 | 2 | 0 | ✅ |
| 322 | 2027-10-18 | shape-shift-hard-2027-10-18 | 5 | 384 | 120 | true | true | true | true | 23 | 22 | 3 | ✅ |
| 323 | 2027-10-19 | shape-shift-hard-2027-10-19 | 6 | 54 | 24 | true | true | true | true | 14 | 13 | 2 | ✅ |
| 324 | 2027-10-20 | shape-shift-hard-2027-10-20 | 5 | 680 | 120 | true | true | true | true | 9 | 8 | 1 | ✅ |
| 325 | 2027-10-21 | shape-shift-hard-2027-10-21 | 6 | 210 | 24 | true | true | true | true | 40 | 39 | 4 | ✅ |
| 326 | 2027-10-22 | shape-shift-hard-2027-10-22 | 5 | 1400 | 120 | true | true | true | true | 9 | 8 | 2 | ✅ |
| 327 | 2027-10-23 | shape-shift-hard-2027-10-23 | 5 | 225 | 120 | true | true | true | true | 3 | 2 | 0 | ✅ |
| 328 | 2027-10-24 | shape-shift-hard-2027-10-24 | 6 | 370 | 120 | true | true | true | true | 18 | 17 | 2 | ✅ |
| 329 | 2027-10-25 | shape-shift-hard-2027-10-25 | 5 | 528 | 120 | true | true | true | true | 15 | 14 | 1 | ✅ |
| 330 | 2027-10-26 | shape-shift-hard-2027-10-26 | 6 | 906 | 24 | true | true | true | true | 66 | 65 | 6 | ✅ |
| 331 | 2027-10-27 | shape-shift-hard-2027-10-27 | 6 | 280 | 120 | true | true | true | true | 8 | 7 | 1 | ✅ |
| 332 | 2027-10-28 | shape-shift-hard-2027-10-28 | 6 | 360 | 24 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 333 | 2027-10-29 | shape-shift-hard-2027-10-29 | 6 | 120 | 120 | true | true | true | true | 4 | 3 | 0 | ✅ |
| 334 | 2027-10-30 | shape-shift-hard-2027-10-30 | 6 | 675 | 24 | true | true | true | true | 32 | 31 | 3 | ✅ |
| 335 | 2027-10-31 | shape-shift-hard-2027-10-31 | 6 | 924 | 24 | true | true | true | true | 18 | 17 | 2 | ✅ |
| 336 | 2027-11-01 | shape-shift-hard-2027-11-01 | 6 | 324 | 24 | true | true | true | true | 62 | 61 | 8 | ✅ |
| 337 | 2027-11-02 | shape-shift-hard-2027-11-02 | 6 | 224 | 24 | true | true | true | true | 18 | 17 | 1 | ✅ |
| 338 | 2027-11-03 | shape-shift-hard-2027-11-03 | 6 | 2940 | 24 | true | true | true | true | 18 | 17 | 1 | ✅ |
| 339 | 2027-11-04 | shape-shift-hard-2027-11-04 | 6 | 18 | 120 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 340 | 2027-11-05 | shape-shift-hard-2027-11-05 | 6 | 252 | 120 | true | true | true | true | 12 | 11 | 2 | ✅ |
| 341 | 2027-11-06 | shape-shift-hard-2027-11-06 | 6 | 24 | 120 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 342 | 2027-11-07 | shape-shift-hard-2027-11-07 | 6 | 240 | 24 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 343 | 2027-11-08 | shape-shift-hard-2027-11-08 | 6 | 306 | 24 | true | true | true | true | 16 | 15 | 2 | ✅ |
| 344 | 2027-11-09 | shape-shift-hard-2027-11-09 | 6 | 108 | 24 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 345 | 2027-11-10 | shape-shift-hard-2027-11-10 | 6 | 1560 | 24 | true | true | true | true | 30 | 29 | 3 | ✅ |
| 346 | 2027-11-11 | shape-shift-hard-2027-11-11 | 6 | 90 | 24 | true | true | true | true | 8 | 7 | 2 | ✅ |
| 347 | 2027-11-12 | shape-shift-hard-2027-11-12 | 6 | 1260 | 24 | true | true | true | true | 20 | 19 | 2 | ✅ |
| 348 | 2027-11-13 | shape-shift-hard-2027-11-13 | 5 | 546 | 120 | true | true | true | true | 1 | 0 | 0 | ✅ |
| 349 | 2027-11-14 | shape-shift-hard-2027-11-14 | 6 | 24 | 120 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 350 | 2027-11-15 | shape-shift-hard-2027-11-15 | 6 | 75 | 120 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 351 | 2027-11-16 | shape-shift-hard-2027-11-16 | 6 | 585 | 24 | true | true | true | true | 18 | 17 | 2 | ✅ |
| 352 | 2027-11-17 | shape-shift-hard-2027-11-17 | 6 | 180 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 353 | 2027-11-18 | shape-shift-hard-2027-11-18 | 5 | 453 | 120 | true | true | true | true | 3 | 2 | 1 | ✅ |
| 354 | 2027-11-19 | shape-shift-hard-2027-11-19 | 5 | 30 | 720 | true | true | true | true | 3 | 2 | 0 | ✅ |
| 355 | 2027-11-20 | shape-shift-hard-2027-11-20 | 5 | 315 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 356 | 2027-11-21 | shape-shift-hard-2027-11-21 | 6 | 726 | 24 | true | true | true | true | 48 | 47 | 6 | ✅ |
| 357 | 2027-11-22 | shape-shift-hard-2027-11-22 | 6 | 216 | 24 | true | true | true | true | 16 | 15 | 2 | ✅ |
| 358 | 2027-11-23 | shape-shift-hard-2027-11-23 | 6 | 120 | 120 | true | true | true | true | 18 | 17 | 3 | ✅ |
| 359 | 2027-11-24 | shape-shift-hard-2027-11-24 | 6 | 1008 | 24 | true | true | true | true | 34 | 33 | 3 | ✅ |
| 360 | 2027-11-25 | shape-shift-hard-2027-11-25 | 5 | 500 | 120 | true | true | true | true | 1 | 0 | 0 | ✅ |
| 361 | 2027-11-26 | shape-shift-hard-2027-11-26 | 6 | 21 | 720 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 362 | 2027-11-27 | shape-shift-hard-2027-11-27 | 6 | 224 | 24 | true | true | true | true | 12 | 11 | 1 | ✅ |
| 363 | 2027-11-28 | shape-shift-hard-2027-11-28 | 6 | 300 | 120 | true | true | true | true | 4 | 3 | 0 | ✅ |
| 364 | 2027-11-29 | shape-shift-hard-2027-11-29 | 6 | 336 | 24 | true | true | true | true | 30 | 29 | 3 | ✅ |
| 365 | 2027-11-30 | shape-shift-hard-2027-11-30 | 6 | 216 | 24 | true | true | true | true | 16 | 15 | 2 | ✅ |
| 366 | 2027-12-01 | shape-shift-hard-2027-12-01 | 5 | 2970 | 120 | true | true | true | true | 15 | 14 | 2 | ✅ |
| 367 | 2027-12-02 | shape-shift-hard-2027-12-02 | 6 | 124 | 120 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 368 | 2027-12-03 | shape-shift-hard-2027-12-03 | 6 | 324 | 24 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 369 | 2027-12-04 | shape-shift-hard-2027-12-04 | 6 | 420 | 24 | true | true | true | true | 16 | 15 | 2 | ✅ |
| 370 | 2027-12-05 | shape-shift-hard-2027-12-05 | 6 | 200 | 24 | true | true | true | true | 14 | 13 | 2 | ✅ |
| 371 | 2027-12-06 | shape-shift-hard-2027-12-06 | 5 | 1359 | 120 | true | true | true | true | 3 | 2 | 1 | ✅ |
| 372 | 2027-12-07 | shape-shift-hard-2027-12-07 | 6 | 96 | 120 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 373 | 2027-12-08 | shape-shift-hard-2027-12-08 | 6 | 340 | 24 | true | true | true | true | 16 | 15 | 2 | ✅ |
| 374 | 2027-12-09 | shape-shift-hard-2027-12-09 | 5 | 1000 | 120 | true | true | true | true | 1 | 0 | 0 | ✅ |
| 375 | 2027-12-10 | shape-shift-hard-2027-12-10 | 6 | 168 | 24 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 376 | 2027-12-11 | shape-shift-hard-2027-12-11 | 6 | 2268 | 24 | true | true | true | true | 46 | 45 | 5 | ✅ |
| 377 | 2027-12-12 | shape-shift-hard-2027-12-12 | 5 | 275 | 120 | true | true | true | true | 1 | 0 | 0 | ✅ |
| 378 | 2027-12-13 | shape-shift-hard-2027-12-13 | 6 | 33 | 120 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 379 | 2027-12-14 | shape-shift-hard-2027-12-14 | 6 | 200 | 120 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 380 | 2027-12-15 | shape-shift-hard-2027-12-15 | 6 | 100 | 120 | true | true | true | true | 10 | 9 | 1 | ✅ |
| 381 | 2027-12-16 | shape-shift-hard-2027-12-16 | 6 | 864 | 24 | true | true | true | true | 12 | 11 | 2 | ✅ |
| 382 | 2027-12-17 | shape-shift-hard-2027-12-17 | 6 | 1056 | 24 | true | true | true | true | 38 | 37 | 5 | ✅ |
| 383 | 2027-12-18 | shape-shift-hard-2027-12-18 | 6 | 480 | 24 | true | true | true | true | 50 | 49 | 5 | ✅ |
| 384 | 2027-12-19 | shape-shift-hard-2027-12-19 | 5 | 324 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 385 | 2027-12-20 | shape-shift-hard-2027-12-20 | 5 | 399 | 120 | true | true | true | true | 7 | 6 | 1 | ✅ |
| 386 | 2027-12-21 | shape-shift-hard-2027-12-21 | 6 | 2448 | 24 | true | true | true | true | 16 | 15 | 1 | ✅ |
| 387 | 2027-12-22 | shape-shift-hard-2027-12-22 | 6 | 360 | 24 | true | true | true | true | 20 | 19 | 2 | ✅ |
| 388 | 2027-12-23 | shape-shift-hard-2027-12-23 | 6 | 160 | 24 | true | true | true | true | 6 | 5 | 0 | ✅ |
| 389 | 2027-12-24 | shape-shift-hard-2027-12-24 | 6 | 240 | 24 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 390 | 2027-12-25 | shape-shift-hard-2027-12-25 | 6 | 400 | 120 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 391 | 2027-12-26 | shape-shift-hard-2027-12-26 | 6 | 420 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 392 | 2027-12-27 | shape-shift-hard-2027-12-27 | 6 | 56 | 120 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 393 | 2027-12-28 | shape-shift-hard-2027-12-28 | 6 | 132 | 120 | true | true | true | true | 62 | 61 | 6 | ✅ |
| 394 | 2027-12-29 | shape-shift-hard-2027-12-29 | 6 | 720 | 24 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 395 | 2027-12-30 | shape-shift-hard-2027-12-30 | 6 | 390 | 120 | true | true | true | true | 50 | 49 | 5 | ✅ |
| 396 | 2027-12-31 | shape-shift-hard-2027-12-31 | 5 | 855 | 120 | true | true | true | true | 53 | 52 | 5 | ✅ |
| 397 | 2028-01-01 | shape-shift-hard-2028-01-01 | 6 | 300 | 24 | true | true | true | true | 6 | 5 | 1 | ✅ |
| 398 | 2028-01-02 | shape-shift-hard-2028-01-02 | 6 | 48 | 120 | true | true | true | true | 22 | 21 | 3 | ✅ |
| 399 | 2028-01-03 | shape-shift-hard-2028-01-03 | 6 | 40 | 24 | true | true | true | true | 2 | 1 | 0 | ✅ |
| 400 | 2028-01-04 | shape-shift-hard-2028-01-04 | 6 | 156 | 120 | true | true | true | true | 22 | 21 | 3 | ✅ |
