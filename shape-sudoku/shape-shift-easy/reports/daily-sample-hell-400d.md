# Shape Shift – hell : daily challenge sample verification

- Time zone: `Asia/Tokyo`
- Difficulty: `hell`
- ID template: `shape-shift-hell-YYYY-MM-DD`
- Rule version: `shape-shift-hell-rules-v1`
- Difficulty floor (min recorded deductions): 40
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
| total rejected candidates | 1910 |
| max attempts in one day | 40 |
| average attempts per day | 5.78 |
| days that needed the deterministic fallback | 0 |
| generation time (total / avg / max) | 5418 ms / 8.98 ms / 1879 ms |
| average logic steps | 91.1 |
| givens range | 8–9 |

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
| 1 | 2026-12-01 | shape-shift-hell-2026-12-01 | 8 | 246 | 120 | true | true | true | true | 5 | 4 | 1879 | ✅ |
| 2 | 2026-12-02 | shape-shift-hell-2026-12-02 | 8 | 300 | 120 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 3 | 2026-12-03 | shape-shift-hell-2026-12-03 | 9 | 108 | 120 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 4 | 2026-12-04 | shape-shift-hell-2026-12-04 | 8 | 162 | 120 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 5 | 2026-12-05 | shape-shift-hell-2026-12-05 | 9 | 119 | 24 | true | true | true | true | 12 | 11 | 10 | ✅ |
| 6 | 2026-12-06 | shape-shift-hell-2026-12-06 | 9 | 560 | 24 | true | true | true | true | 12 | 11 | 14 | ✅ |
| 7 | 2026-12-07 | shape-shift-hell-2026-12-07 | 9 | 588 | 120 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 8 | 2026-12-08 | shape-shift-hell-2026-12-08 | 8 | 640 | 24 | true | true | true | true | 1 | 0 | 4 | ✅ |
| 9 | 2026-12-09 | shape-shift-hell-2026-12-09 | 9 | 120 | 120 | true | true | true | true | 10 | 9 | 9 | ✅ |
| 10 | 2026-12-10 | shape-shift-hell-2026-12-10 | 8 | 17424 | 24 | true | true | true | true | 33 | 32 | 27 | ✅ |
| 11 | 2026-12-11 | shape-shift-hell-2026-12-11 | 9 | 56 | 24 | true | true | true | true | 6 | 5 | 6 | ✅ |
| 12 | 2026-12-12 | shape-shift-hell-2026-12-12 | 8 | 810 | 24 | true | true | true | true | 5 | 4 | 7 | ✅ |
| 13 | 2026-12-13 | shape-shift-hell-2026-12-13 | 8 | 300 | 720 | true | true | true | true | 9 | 8 | 9 | ✅ |
| 14 | 2026-12-14 | shape-shift-hell-2026-12-14 | 9 | 612 | 24 | true | true | true | true | 6 | 5 | 5 | ✅ |
| 15 | 2026-12-15 | shape-shift-hell-2026-12-15 | 9 | 420 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 16 | 2026-12-16 | shape-shift-hell-2026-12-16 | 8 | 1440 | 24 | true | true | true | true | 25 | 24 | 20 | ✅ |
| 17 | 2026-12-17 | shape-shift-hell-2026-12-17 | 8 | 780 | 120 | true | true | true | true | 9 | 8 | 7 | ✅ |
| 18 | 2026-12-18 | shape-shift-hell-2026-12-18 | 8 | 192 | 120 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 19 | 2026-12-19 | shape-shift-hell-2026-12-19 | 9 | 1176 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 20 | 2026-12-20 | shape-shift-hell-2026-12-20 | 9 | 900 | 24 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 21 | 2026-12-21 | shape-shift-hell-2026-12-21 | 8 | 48 | 120 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 22 | 2026-12-22 | shape-shift-hell-2026-12-22 | 9 | 240 | 120 | true | true | true | true | 10 | 9 | 9 | ✅ |
| 23 | 2026-12-23 | shape-shift-hell-2026-12-23 | 8 | 96 | 24 | true | true | true | true | 5 | 4 | 4 | ✅ |
| 24 | 2026-12-24 | shape-shift-hell-2026-12-24 | 9 | 40 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 25 | 2026-12-25 | shape-shift-hell-2026-12-25 | 8 | 2688 | 24 | true | true | true | true | 7 | 6 | 7 | ✅ |
| 26 | 2026-12-26 | shape-shift-hell-2026-12-26 | 9 | 1904 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 27 | 2026-12-27 | shape-shift-hell-2026-12-27 | 9 | 240 | 24 | true | true | true | true | 6 | 5 | 6 | ✅ |
| 28 | 2026-12-28 | shape-shift-hell-2026-12-28 | 9 | 1185 | 24 | true | true | true | true | 8 | 7 | 7 | ✅ |
| 29 | 2026-12-29 | shape-shift-hell-2026-12-29 | 9 | 144 | 6 | true | true | true | true | 14 | 13 | 11 | ✅ |
| 30 | 2026-12-30 | shape-shift-hell-2026-12-30 | 9 | 1296 | 24 | true | true | true | true | 12 | 11 | 9 | ✅ |
| 31 | 2026-12-31 | shape-shift-hell-2026-12-31 | 8 | 135 | 24 | true | true | true | true | 13 | 12 | 14 | ✅ |
| 32 | 2027-01-01 | shape-shift-hell-2027-01-01 | 9 | 300 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 33 | 2027-01-02 | shape-shift-hell-2027-01-02 | 9 | 64 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 34 | 2027-01-03 | shape-shift-hell-2027-01-03 | 8 | 120 | 720 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 35 | 2027-01-04 | shape-shift-hell-2027-01-04 | 9 | 192 | 24 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 36 | 2027-01-05 | shape-shift-hell-2027-01-05 | 8 | 120 | 720 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 37 | 2027-01-06 | shape-shift-hell-2027-01-06 | 9 | 129 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 38 | 2027-01-07 | shape-shift-hell-2027-01-07 | 9 | 2268 | 6 | true | true | true | true | 22 | 21 | 13 | ✅ |
| 39 | 2027-01-08 | shape-shift-hell-2027-01-08 | 8 | 324 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 40 | 2027-01-09 | shape-shift-hell-2027-01-09 | 9 | 180 | 120 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 41 | 2027-01-10 | shape-shift-hell-2027-01-10 | 8 | 21 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 42 | 2027-01-11 | shape-shift-hell-2027-01-11 | 8 | 42 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 43 | 2027-01-12 | shape-shift-hell-2027-01-12 | 9 | 360 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 44 | 2027-01-13 | shape-shift-hell-2027-01-13 | 9 | 500 | 24 | true | true | true | true | 8 | 7 | 5 | ✅ |
| 45 | 2027-01-14 | shape-shift-hell-2027-01-14 | 9 | 35 | 24 | true | true | true | true | 20 | 19 | 14 | ✅ |
| 46 | 2027-01-15 | shape-shift-hell-2027-01-15 | 9 | 90 | 24 | true | true | true | true | 30 | 29 | 19 | ✅ |
| 47 | 2027-01-16 | shape-shift-hell-2027-01-16 | 8 | 3528 | 24 | true | true | true | true | 3 | 2 | 2 | ✅ |
| 48 | 2027-01-17 | shape-shift-hell-2027-01-17 | 8 | 210 | 120 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 49 | 2027-01-18 | shape-shift-hell-2027-01-18 | 9 | 240 | 24 | true | true | true | true | 18 | 17 | 11 | ✅ |
| 50 | 2027-01-19 | shape-shift-hell-2027-01-19 | 8 | 1050 | 120 | true | true | true | true | 9 | 8 | 6 | ✅ |
| 51 | 2027-01-20 | shape-shift-hell-2027-01-20 | 9 | 33 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 52 | 2027-01-21 | shape-shift-hell-2027-01-21 | 9 | 252 | 6 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 53 | 2027-01-22 | shape-shift-hell-2027-01-22 | 9 | 1620 | 24 | true | true | true | true | 24 | 23 | 15 | ✅ |
| 54 | 2027-01-23 | shape-shift-hell-2027-01-23 | 9 | 28 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 55 | 2027-01-24 | shape-shift-hell-2027-01-24 | 8 | 20 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 56 | 2027-01-25 | shape-shift-hell-2027-01-25 | 9 | 46 | 6 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 57 | 2027-01-26 | shape-shift-hell-2027-01-26 | 9 | 45 | 720 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 58 | 2027-01-27 | shape-shift-hell-2027-01-27 | 9 | 360 | 120 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 59 | 2027-01-28 | shape-shift-hell-2027-01-28 | 9 | 60 | 120 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 60 | 2027-01-29 | shape-shift-hell-2027-01-29 | 8 | 288 | 120 | true | true | true | true | 7 | 6 | 5 | ✅ |
| 61 | 2027-01-30 | shape-shift-hell-2027-01-30 | 9 | 2250 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 62 | 2027-01-31 | shape-shift-hell-2027-01-31 | 9 | 144 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 63 | 2027-02-01 | shape-shift-hell-2027-02-01 | 9 | 1890 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 64 | 2027-02-02 | shape-shift-hell-2027-02-02 | 9 | 64 | 24 | true | true | true | true | 6 | 5 | 5 | ✅ |
| 65 | 2027-02-03 | shape-shift-hell-2027-02-03 | 8 | 704 | 24 | true | true | true | true | 11 | 10 | 7 | ✅ |
| 66 | 2027-02-04 | shape-shift-hell-2027-02-04 | 9 | 72 | 24 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 67 | 2027-02-05 | shape-shift-hell-2027-02-05 | 9 | 16 | 24 | true | true | true | true | 6 | 5 | 5 | ✅ |
| 68 | 2027-02-06 | shape-shift-hell-2027-02-06 | 8 | 192 | 120 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 69 | 2027-02-07 | shape-shift-hell-2027-02-07 | 9 | 130 | 120 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 70 | 2027-02-08 | shape-shift-hell-2027-02-08 | 8 | 216 | 720 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 71 | 2027-02-09 | shape-shift-hell-2027-02-09 | 8 | 750 | 720 | true | true | true | true | 5 | 4 | 4 | ✅ |
| 72 | 2027-02-10 | shape-shift-hell-2027-02-10 | 8 | 320 | 120 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 73 | 2027-02-11 | shape-shift-hell-2027-02-11 | 9 | 30 | 120 | true | true | true | true | 6 | 5 | 3 | ✅ |
| 74 | 2027-02-12 | shape-shift-hell-2027-02-12 | 8 | 24 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 75 | 2027-02-13 | shape-shift-hell-2027-02-13 | 9 | 72 | 24 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 76 | 2027-02-14 | shape-shift-hell-2027-02-14 | 8 | 186 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 77 | 2027-02-15 | shape-shift-hell-2027-02-15 | 8 | 1620 | 24 | true | true | true | true | 13 | 12 | 8 | ✅ |
| 78 | 2027-02-16 | shape-shift-hell-2027-02-16 | 9 | 160 | 6 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 79 | 2027-02-17 | shape-shift-hell-2027-02-17 | 8 | 448 | 120 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 80 | 2027-02-18 | shape-shift-hell-2027-02-18 | 9 | 1600 | 6 | true | true | true | true | 8 | 7 | 5 | ✅ |
| 81 | 2027-02-19 | shape-shift-hell-2027-02-19 | 8 | 1404 | 24 | true | true | true | true | 3 | 2 | 2 | ✅ |
| 82 | 2027-02-20 | shape-shift-hell-2027-02-20 | 9 | 30 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 83 | 2027-02-21 | shape-shift-hell-2027-02-21 | 9 | 72 | 24 | true | true | true | true | 12 | 11 | 11 | ✅ |
| 84 | 2027-02-22 | shape-shift-hell-2027-02-22 | 9 | 36 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 85 | 2027-02-23 | shape-shift-hell-2027-02-23 | 9 | 336 | 24 | true | true | true | true | 8 | 7 | 5 | ✅ |
| 86 | 2027-02-24 | shape-shift-hell-2027-02-24 | 9 | 36 | 120 | true | true | true | true | 12 | 11 | 8 | ✅ |
| 87 | 2027-02-25 | shape-shift-hell-2027-02-25 | 9 | 18 | 120 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 88 | 2027-02-26 | shape-shift-hell-2027-02-26 | 9 | 144 | 24 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 89 | 2027-02-27 | shape-shift-hell-2027-02-27 | 9 | 108 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 90 | 2027-02-28 | shape-shift-hell-2027-02-28 | 9 | 900 | 24 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 91 | 2027-03-01 | shape-shift-hell-2027-03-01 | 8 | 1680 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 92 | 2027-03-02 | shape-shift-hell-2027-03-02 | 8 | 924 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 93 | 2027-03-03 | shape-shift-hell-2027-03-03 | 9 | 760 | 24 | true | true | true | true | 6 | 5 | 5 | ✅ |
| 94 | 2027-03-04 | shape-shift-hell-2027-03-04 | 9 | 342 | 24 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 95 | 2027-03-05 | shape-shift-hell-2027-03-05 | 9 | 36 | 120 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 96 | 2027-03-06 | shape-shift-hell-2027-03-06 | 9 | 220 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 97 | 2027-03-07 | shape-shift-hell-2027-03-07 | 9 | 18 | 120 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 98 | 2027-03-08 | shape-shift-hell-2027-03-08 | 9 | 352 | 120 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 99 | 2027-03-09 | shape-shift-hell-2027-03-09 | 9 | 77 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 100 | 2027-03-10 | shape-shift-hell-2027-03-10 | 8 | 864 | 24 | true | true | true | true | 3 | 2 | 2 | ✅ |
| 101 | 2027-03-11 | shape-shift-hell-2027-03-11 | 9 | 207 | 24 | true | true | true | true | 6 | 5 | 3 | ✅ |
| 102 | 2027-03-12 | shape-shift-hell-2027-03-12 | 9 | 216 | 6 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 103 | 2027-03-13 | shape-shift-hell-2027-03-13 | 9 | 2100 | 6 | true | true | true | true | 16 | 15 | 10 | ✅ |
| 104 | 2027-03-14 | shape-shift-hell-2027-03-14 | 8 | 144 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 105 | 2027-03-15 | shape-shift-hell-2027-03-15 | 9 | 150 | 24 | true | true | true | true | 10 | 9 | 6 | ✅ |
| 106 | 2027-03-16 | shape-shift-hell-2027-03-16 | 8 | 160 | 24 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 107 | 2027-03-17 | shape-shift-hell-2027-03-17 | 9 | 100 | 24 | true | true | true | true | 14 | 13 | 9 | ✅ |
| 108 | 2027-03-18 | shape-shift-hell-2027-03-18 | 8 | 128 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 109 | 2027-03-19 | shape-shift-hell-2027-03-19 | 9 | 504 | 24 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 110 | 2027-03-20 | shape-shift-hell-2027-03-20 | 9 | 270 | 24 | true | true | true | true | 8 | 7 | 5 | ✅ |
| 111 | 2027-03-21 | shape-shift-hell-2027-03-21 | 9 | 45 | 6 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 112 | 2027-03-22 | shape-shift-hell-2027-03-22 | 9 | 84 | 24 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 113 | 2027-03-23 | shape-shift-hell-2027-03-23 | 9 | 78 | 24 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 114 | 2027-03-24 | shape-shift-hell-2027-03-24 | 9 | 240 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 115 | 2027-03-25 | shape-shift-hell-2027-03-25 | 9 | 5712 | 6 | true | true | true | true | 8 | 7 | 6 | ✅ |
| 116 | 2027-03-26 | shape-shift-hell-2027-03-26 | 9 | 1080 | 24 | true | true | true | true | 8 | 7 | 5 | ✅ |
| 117 | 2027-03-27 | shape-shift-hell-2027-03-27 | 9 | 300 | 120 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 118 | 2027-03-28 | shape-shift-hell-2027-03-28 | 8 | 63 | 720 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 119 | 2027-03-29 | shape-shift-hell-2027-03-29 | 9 | 156 | 120 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 120 | 2027-03-30 | shape-shift-hell-2027-03-30 | 9 | 810 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 121 | 2027-03-31 | shape-shift-hell-2027-03-31 | 8 | 300 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 122 | 2027-04-01 | shape-shift-hell-2027-04-01 | 9 | 840 | 6 | true | true | true | true | 10 | 9 | 5 | ✅ |
| 123 | 2027-04-02 | shape-shift-hell-2027-04-02 | 9 | 20 | 24 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 124 | 2027-04-03 | shape-shift-hell-2027-04-03 | 9 | 360 | 24 | true | true | true | true | 8 | 7 | 5 | ✅ |
| 125 | 2027-04-04 | shape-shift-hell-2027-04-04 | 9 | 360 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 126 | 2027-04-05 | shape-shift-hell-2027-04-05 | 9 | 420 | 120 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 127 | 2027-04-06 | shape-shift-hell-2027-04-06 | 9 | 1020 | 6 | true | true | true | true | 4 | 3 | 2 | ✅ |
| 128 | 2027-04-07 | shape-shift-hell-2027-04-07 | 9 | 1652 | 6 | true | true | true | true | 14 | 13 | 10 | ✅ |
| 129 | 2027-04-08 | shape-shift-hell-2027-04-08 | 9 | 780 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 130 | 2027-04-09 | shape-shift-hell-2027-04-09 | 8 | 450 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 131 | 2027-04-10 | shape-shift-hell-2027-04-10 | 8 | 1840 | 120 | true | true | true | true | 7 | 6 | 5 | ✅ |
| 132 | 2027-04-11 | shape-shift-hell-2027-04-11 | 9 | 220 | 24 | true | true | true | true | 26 | 25 | 20 | ✅ |
| 133 | 2027-04-12 | shape-shift-hell-2027-04-12 | 8 | 330 | 720 | true | true | true | true | 17 | 16 | 11 | ✅ |
| 134 | 2027-04-13 | shape-shift-hell-2027-04-13 | 9 | 60 | 120 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 135 | 2027-04-14 | shape-shift-hell-2027-04-14 | 8 | 252 | 24 | true | true | true | true | 3 | 2 | 2 | ✅ |
| 136 | 2027-04-15 | shape-shift-hell-2027-04-15 | 8 | 12 | 120 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 137 | 2027-04-16 | shape-shift-hell-2027-04-16 | 9 | 240 | 24 | true | true | true | true | 10 | 9 | 6 | ✅ |
| 138 | 2027-04-17 | shape-shift-hell-2027-04-17 | 8 | 444 | 24 | true | true | true | true | 13 | 12 | 8 | ✅ |
| 139 | 2027-04-18 | shape-shift-hell-2027-04-18 | 8 | 360 | 120 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 140 | 2027-04-19 | shape-shift-hell-2027-04-19 | 9 | 540 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 141 | 2027-04-20 | shape-shift-hell-2027-04-20 | 9 | 192 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 142 | 2027-04-21 | shape-shift-hell-2027-04-21 | 9 | 100 | 120 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 143 | 2027-04-22 | shape-shift-hell-2027-04-22 | 9 | 216 | 24 | true | true | true | true | 18 | 17 | 12 | ✅ |
| 144 | 2027-04-23 | shape-shift-hell-2027-04-23 | 8 | 2000 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 145 | 2027-04-24 | shape-shift-hell-2027-04-24 | 9 | 448 | 24 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 146 | 2027-04-25 | shape-shift-hell-2027-04-25 | 9 | 756 | 6 | true | true | true | true | 26 | 25 | 15 | ✅ |
| 147 | 2027-04-26 | shape-shift-hell-2027-04-26 | 9 | 36 | 24 | true | true | true | true | 4 | 3 | 2 | ✅ |
| 148 | 2027-04-27 | shape-shift-hell-2027-04-27 | 9 | 21 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 149 | 2027-04-28 | shape-shift-hell-2027-04-28 | 9 | 306 | 6 | true | true | true | true | 10 | 9 | 7 | ✅ |
| 150 | 2027-04-29 | shape-shift-hell-2027-04-29 | 8 | 1728 | 24 | true | true | true | true | 9 | 8 | 7 | ✅ |
| 151 | 2027-04-30 | shape-shift-hell-2027-04-30 | 8 | 432 | 120 | true | true | true | true | 5 | 4 | 3 | ✅ |
| 152 | 2027-05-01 | shape-shift-hell-2027-05-01 | 8 | 3600 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 153 | 2027-05-02 | shape-shift-hell-2027-05-02 | 9 | 18 | 24 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 154 | 2027-05-03 | shape-shift-hell-2027-05-03 | 9 | 36 | 120 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 155 | 2027-05-04 | shape-shift-hell-2027-05-04 | 9 | 140 | 120 | true | true | true | true | 4 | 3 | 2 | ✅ |
| 156 | 2027-05-05 | shape-shift-hell-2027-05-05 | 9 | 200 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 157 | 2027-05-06 | shape-shift-hell-2027-05-06 | 9 | 175 | 120 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 158 | 2027-05-07 | shape-shift-hell-2027-05-07 | 9 | 640 | 6 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 159 | 2027-05-08 | shape-shift-hell-2027-05-08 | 9 | 40 | 24 | true | true | true | true | 6 | 5 | 5 | ✅ |
| 160 | 2027-05-09 | shape-shift-hell-2027-05-09 | 8 | 1104 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 161 | 2027-05-10 | shape-shift-hell-2027-05-10 | 9 | 70 | 24 | true | true | true | true | 18 | 17 | 11 | ✅ |
| 162 | 2027-05-11 | shape-shift-hell-2027-05-11 | 8 | 1152 | 120 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 163 | 2027-05-12 | shape-shift-hell-2027-05-12 | 9 | 24 | 120 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 164 | 2027-05-13 | shape-shift-hell-2027-05-13 | 9 | 84 | 24 | true | true | true | true | 18 | 17 | 16 | ✅ |
| 165 | 2027-05-14 | shape-shift-hell-2027-05-14 | 9 | 96 | 24 | true | true | true | true | 6 | 5 | 5 | ✅ |
| 166 | 2027-05-15 | shape-shift-hell-2027-05-15 | 8 | 180 | 720 | true | true | true | true | 3 | 2 | 2 | ✅ |
| 167 | 2027-05-16 | shape-shift-hell-2027-05-16 | 9 | 420 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 168 | 2027-05-17 | shape-shift-hell-2027-05-17 | 9 | 2700 | 24 | true | true | true | true | 14 | 13 | 10 | ✅ |
| 169 | 2027-05-18 | shape-shift-hell-2027-05-18 | 9 | 420 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 170 | 2027-05-19 | shape-shift-hell-2027-05-19 | 9 | 3780 | 24 | true | true | true | true | 8 | 7 | 6 | ✅ |
| 171 | 2027-05-20 | shape-shift-hell-2027-05-20 | 9 | 90 | 120 | true | true | true | true | 12 | 11 | 8 | ✅ |
| 172 | 2027-05-21 | shape-shift-hell-2027-05-21 | 9 | 186 | 24 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 173 | 2027-05-22 | shape-shift-hell-2027-05-22 | 8 | 300 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 174 | 2027-05-23 | shape-shift-hell-2027-05-23 | 9 | 28 | 720 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 175 | 2027-05-24 | shape-shift-hell-2027-05-24 | 9 | 48 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 176 | 2027-05-25 | shape-shift-hell-2027-05-25 | 8 | 360 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 177 | 2027-05-26 | shape-shift-hell-2027-05-26 | 9 | 150 | 6 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 178 | 2027-05-27 | shape-shift-hell-2027-05-27 | 9 | 1020 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 179 | 2027-05-28 | shape-shift-hell-2027-05-28 | 8 | 1680 | 24 | true | true | true | true | 11 | 10 | 10 | ✅ |
| 180 | 2027-05-29 | shape-shift-hell-2027-05-29 | 8 | 504 | 120 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 181 | 2027-05-30 | shape-shift-hell-2027-05-30 | 9 | 2800 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 182 | 2027-05-31 | shape-shift-hell-2027-05-31 | 8 | 320 | 120 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 183 | 2027-06-01 | shape-shift-hell-2027-06-01 | 8 | 560 | 120 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 184 | 2027-06-02 | shape-shift-hell-2027-06-02 | 9 | 180 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 185 | 2027-06-03 | shape-shift-hell-2027-06-03 | 9 | 108 | 24 | true | true | true | true | 28 | 27 | 19 | ✅ |
| 186 | 2027-06-04 | shape-shift-hell-2027-06-04 | 8 | 24 | 120 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 187 | 2027-06-05 | shape-shift-hell-2027-06-05 | 9 | 30 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 188 | 2027-06-06 | shape-shift-hell-2027-06-06 | 9 | 765 | 120 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 189 | 2027-06-07 | shape-shift-hell-2027-06-07 | 8 | 1904 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 190 | 2027-06-08 | shape-shift-hell-2027-06-08 | 9 | 416 | 24 | true | true | true | true | 12 | 11 | 10 | ✅ |
| 191 | 2027-06-09 | shape-shift-hell-2027-06-09 | 8 | 630 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 192 | 2027-06-10 | shape-shift-hell-2027-06-10 | 9 | 600 | 24 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 193 | 2027-06-11 | shape-shift-hell-2027-06-11 | 9 | 240 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 194 | 2027-06-12 | shape-shift-hell-2027-06-12 | 8 | 18 | 120 | true | true | true | true | 9 | 8 | 5 | ✅ |
| 195 | 2027-06-13 | shape-shift-hell-2027-06-13 | 8 | 1820 | 24 | true | true | true | true | 7 | 6 | 5 | ✅ |
| 196 | 2027-06-14 | shape-shift-hell-2027-06-14 | 9 | 12 | 120 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 197 | 2027-06-15 | shape-shift-hell-2027-06-15 | 9 | 616 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 198 | 2027-06-16 | shape-shift-hell-2027-06-16 | 8 | 840 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 199 | 2027-06-17 | shape-shift-hell-2027-06-17 | 9 | 52 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 200 | 2027-06-18 | shape-shift-hell-2027-06-18 | 8 | 21 | 120 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 201 | 2027-06-19 | shape-shift-hell-2027-06-19 | 9 | 210 | 24 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 202 | 2027-06-20 | shape-shift-hell-2027-06-20 | 8 | 700 | 120 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 203 | 2027-06-21 | shape-shift-hell-2027-06-21 | 8 | 480 | 24 | true | true | true | true | 7 | 6 | 5 | ✅ |
| 204 | 2027-06-22 | shape-shift-hell-2027-06-22 | 9 | 270 | 120 | true | true | true | true | 14 | 13 | 10 | ✅ |
| 205 | 2027-06-23 | shape-shift-hell-2027-06-23 | 9 | 718 | 6 | true | true | true | true | 12 | 11 | 8 | ✅ |
| 206 | 2027-06-24 | shape-shift-hell-2027-06-24 | 8 | 144 | 24 | true | true | true | true | 11 | 10 | 7 | ✅ |
| 207 | 2027-06-25 | shape-shift-hell-2027-06-25 | 9 | 276 | 120 | true | true | true | true | 8 | 7 | 5 | ✅ |
| 208 | 2027-06-26 | shape-shift-hell-2027-06-26 | 9 | 240 | 24 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 209 | 2027-06-27 | shape-shift-hell-2027-06-27 | 9 | 1372 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 210 | 2027-06-28 | shape-shift-hell-2027-06-28 | 9 | 600 | 6 | true | true | true | true | 8 | 7 | 6 | ✅ |
| 211 | 2027-06-29 | shape-shift-hell-2027-06-29 | 9 | 54 | 120 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 212 | 2027-06-30 | shape-shift-hell-2027-06-30 | 8 | 90 | 720 | true | true | true | true | 7 | 6 | 5 | ✅ |
| 213 | 2027-07-01 | shape-shift-hell-2027-07-01 | 8 | 800 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 214 | 2027-07-02 | shape-shift-hell-2027-07-02 | 8 | 84 | 120 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 215 | 2027-07-03 | shape-shift-hell-2027-07-03 | 8 | 175 | 720 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 216 | 2027-07-04 | shape-shift-hell-2027-07-04 | 8 | 1080 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 217 | 2027-07-05 | shape-shift-hell-2027-07-05 | 9 | 81 | 24 | true | true | true | true | 4 | 3 | 2 | ✅ |
| 218 | 2027-07-06 | shape-shift-hell-2027-07-06 | 9 | 160 | 6 | true | true | true | true | 8 | 7 | 7 | ✅ |
| 219 | 2027-07-07 | shape-shift-hell-2027-07-07 | 8 | 560 | 120 | true | true | true | true | 5 | 4 | 4 | ✅ |
| 220 | 2027-07-08 | shape-shift-hell-2027-07-08 | 9 | 384 | 24 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 221 | 2027-07-09 | shape-shift-hell-2027-07-09 | 9 | 180 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 222 | 2027-07-10 | shape-shift-hell-2027-07-10 | 9 | 45 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 223 | 2027-07-11 | shape-shift-hell-2027-07-11 | 8 | 3360 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 224 | 2027-07-12 | shape-shift-hell-2027-07-12 | 9 | 1344 | 24 | true | true | true | true | 20 | 19 | 12 | ✅ |
| 225 | 2027-07-13 | shape-shift-hell-2027-07-13 | 8 | 1456 | 24 | true | true | true | true | 7 | 6 | 4 | ✅ |
| 226 | 2027-07-14 | shape-shift-hell-2027-07-14 | 8 | 80 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 227 | 2027-07-15 | shape-shift-hell-2027-07-15 | 9 | 1974 | 24 | true | true | true | true | 8 | 7 | 4 | ✅ |
| 228 | 2027-07-16 | shape-shift-hell-2027-07-16 | 9 | 270 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 229 | 2027-07-17 | shape-shift-hell-2027-07-17 | 9 | 420 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 230 | 2027-07-18 | shape-shift-hell-2027-07-18 | 9 | 420 | 120 | true | true | true | true | 28 | 27 | 18 | ✅ |
| 231 | 2027-07-19 | shape-shift-hell-2027-07-19 | 9 | 180 | 24 | true | true | true | true | 10 | 9 | 7 | ✅ |
| 232 | 2027-07-20 | shape-shift-hell-2027-07-20 | 8 | 855 | 720 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 233 | 2027-07-21 | shape-shift-hell-2027-07-21 | 8 | 252 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 234 | 2027-07-22 | shape-shift-hell-2027-07-22 | 9 | 27 | 6 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 235 | 2027-07-23 | shape-shift-hell-2027-07-23 | 9 | 180 | 24 | true | true | true | true | 10 | 9 | 6 | ✅ |
| 236 | 2027-07-24 | shape-shift-hell-2027-07-24 | 9 | 644 | 6 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 237 | 2027-07-25 | shape-shift-hell-2027-07-25 | 9 | 162 | 24 | true | true | true | true | 8 | 7 | 6 | ✅ |
| 238 | 2027-07-26 | shape-shift-hell-2027-07-26 | 9 | 240 | 120 | true | true | true | true | 20 | 19 | 12 | ✅ |
| 239 | 2027-07-27 | shape-shift-hell-2027-07-27 | 9 | 486 | 24 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 240 | 2027-07-28 | shape-shift-hell-2027-07-28 | 8 | 24 | 24 | true | true | true | true | 9 | 8 | 5 | ✅ |
| 241 | 2027-07-29 | shape-shift-hell-2027-07-29 | 9 | 44 | 6 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 242 | 2027-07-30 | shape-shift-hell-2027-07-30 | 9 | 450 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 243 | 2027-07-31 | shape-shift-hell-2027-07-31 | 8 | 120 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 244 | 2027-08-01 | shape-shift-hell-2027-08-01 | 9 | 180 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 245 | 2027-08-02 | shape-shift-hell-2027-08-02 | 8 | 4158 | 24 | true | true | true | true | 7 | 6 | 4 | ✅ |
| 246 | 2027-08-03 | shape-shift-hell-2027-08-03 | 9 | 240 | 120 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 247 | 2027-08-04 | shape-shift-hell-2027-08-04 | 8 | 480 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 248 | 2027-08-05 | shape-shift-hell-2027-08-05 | 9 | 288 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 249 | 2027-08-06 | shape-shift-hell-2027-08-06 | 8 | 1008 | 120 | true | true | true | true | 5 | 4 | 4 | ✅ |
| 250 | 2027-08-07 | shape-shift-hell-2027-08-07 | 9 | 120 | 24 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 251 | 2027-08-08 | shape-shift-hell-2027-08-08 | 9 | 960 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 252 | 2027-08-09 | shape-shift-hell-2027-08-09 | 9 | 840 | 24 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 253 | 2027-08-10 | shape-shift-hell-2027-08-10 | 8 | 420 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 254 | 2027-08-11 | shape-shift-hell-2027-08-11 | 9 | 1080 | 24 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 255 | 2027-08-12 | shape-shift-hell-2027-08-12 | 8 | 1080 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 256 | 2027-08-13 | shape-shift-hell-2027-08-13 | 8 | 828 | 720 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 257 | 2027-08-14 | shape-shift-hell-2027-08-14 | 9 | 144 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 258 | 2027-08-15 | shape-shift-hell-2027-08-15 | 9 | 288 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 259 | 2027-08-16 | shape-shift-hell-2027-08-16 | 9 | 4 | 120 | true | true | true | true | 4 | 3 | 2 | ✅ |
| 260 | 2027-08-17 | shape-shift-hell-2027-08-17 | 8 | 480 | 24 | true | true | true | true | 7 | 6 | 5 | ✅ |
| 261 | 2027-08-18 | shape-shift-hell-2027-08-18 | 8 | 108 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 262 | 2027-08-19 | shape-shift-hell-2027-08-19 | 8 | 1368 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 263 | 2027-08-20 | shape-shift-hell-2027-08-20 | 9 | 210 | 120 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 264 | 2027-08-21 | shape-shift-hell-2027-08-21 | 9 | 210 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 265 | 2027-08-22 | shape-shift-hell-2027-08-22 | 9 | 112 | 24 | true | true | true | true | 4 | 3 | 2 | ✅ |
| 266 | 2027-08-23 | shape-shift-hell-2027-08-23 | 9 | 180 | 120 | true | true | true | true | 24 | 23 | 15 | ✅ |
| 267 | 2027-08-24 | shape-shift-hell-2027-08-24 | 9 | 540 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 268 | 2027-08-25 | shape-shift-hell-2027-08-25 | 9 | 81 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 269 | 2027-08-26 | shape-shift-hell-2027-08-26 | 9 | 496 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 270 | 2027-08-27 | shape-shift-hell-2027-08-27 | 8 | 66 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 271 | 2027-08-28 | shape-shift-hell-2027-08-28 | 8 | 840 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 272 | 2027-08-29 | shape-shift-hell-2027-08-29 | 9 | 6 | 120 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 273 | 2027-08-30 | shape-shift-hell-2027-08-30 | 9 | 35 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 274 | 2027-08-31 | shape-shift-hell-2027-08-31 | 8 | 27 | 24 | true | true | true | true | 11 | 10 | 12 | ✅ |
| 275 | 2027-09-01 | shape-shift-hell-2027-09-01 | 8 | 300 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 276 | 2027-09-02 | shape-shift-hell-2027-09-02 | 8 | 180 | 120 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 277 | 2027-09-03 | shape-shift-hell-2027-09-03 | 9 | 3675 | 24 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 278 | 2027-09-04 | shape-shift-hell-2027-09-04 | 8 | 108 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 279 | 2027-09-05 | shape-shift-hell-2027-09-05 | 9 | 32 | 24 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 280 | 2027-09-06 | shape-shift-hell-2027-09-06 | 9 | 72 | 24 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 281 | 2027-09-07 | shape-shift-hell-2027-09-07 | 9 | 72 | 24 | true | true | true | true | 6 | 5 | 5 | ✅ |
| 282 | 2027-09-08 | shape-shift-hell-2027-09-08 | 9 | 320 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 283 | 2027-09-09 | shape-shift-hell-2027-09-09 | 9 | 240 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 284 | 2027-09-10 | shape-shift-hell-2027-09-10 | 8 | 5640 | 24 | true | true | true | true | 3 | 2 | 2 | ✅ |
| 285 | 2027-09-11 | shape-shift-hell-2027-09-11 | 8 | 5640 | 24 | true | true | true | true | 7 | 6 | 4 | ✅ |
| 286 | 2027-09-12 | shape-shift-hell-2027-09-12 | 9 | 2790 | 6 | true | true | true | true | 4 | 3 | 2 | ✅ |
| 287 | 2027-09-13 | shape-shift-hell-2027-09-13 | 9 | 280 | 24 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 288 | 2027-09-14 | shape-shift-hell-2027-09-14 | 9 | 24 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 289 | 2027-09-15 | shape-shift-hell-2027-09-15 | 9 | 480 | 6 | true | true | true | true | 10 | 9 | 6 | ✅ |
| 290 | 2027-09-16 | shape-shift-hell-2027-09-16 | 9 | 1356 | 24 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 291 | 2027-09-17 | shape-shift-hell-2027-09-17 | 9 | 40 | 24 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 292 | 2027-09-18 | shape-shift-hell-2027-09-18 | 9 | 480 | 6 | true | true | true | true | 8 | 7 | 5 | ✅ |
| 293 | 2027-09-19 | shape-shift-hell-2027-09-19 | 9 | 224 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 294 | 2027-09-20 | shape-shift-hell-2027-09-20 | 9 | 360 | 24 | true | true | true | true | 6 | 5 | 5 | ✅ |
| 295 | 2027-09-21 | shape-shift-hell-2027-09-21 | 8 | 126 | 24 | true | true | true | true | 5 | 4 | 3 | ✅ |
| 296 | 2027-09-22 | shape-shift-hell-2027-09-22 | 9 | 216 | 6 | true | true | true | true | 12 | 11 | 7 | ✅ |
| 297 | 2027-09-23 | shape-shift-hell-2027-09-23 | 9 | 600 | 6 | true | true | true | true | 6 | 5 | 5 | ✅ |
| 298 | 2027-09-24 | shape-shift-hell-2027-09-24 | 8 | 340 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 299 | 2027-09-25 | shape-shift-hell-2027-09-25 | 8 | 48 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 300 | 2027-09-26 | shape-shift-hell-2027-09-26 | 8 | 150 | 120 | true | true | true | true | 3 | 2 | 2 | ✅ |
| 301 | 2027-09-27 | shape-shift-hell-2027-09-27 | 8 | 900 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 302 | 2027-09-28 | shape-shift-hell-2027-09-28 | 8 | 350 | 720 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 303 | 2027-09-29 | shape-shift-hell-2027-09-29 | 8 | 392 | 120 | true | true | true | true | 5 | 4 | 3 | ✅ |
| 304 | 2027-09-30 | shape-shift-hell-2027-09-30 | 8 | 760 | 24 | true | true | true | true | 13 | 12 | 9 | ✅ |
| 305 | 2027-10-01 | shape-shift-hell-2027-10-01 | 9 | 1200 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 306 | 2027-10-02 | shape-shift-hell-2027-10-02 | 9 | 924 | 24 | true | true | true | true | 6 | 5 | 3 | ✅ |
| 307 | 2027-10-03 | shape-shift-hell-2027-10-03 | 9 | 2520 | 120 | true | true | true | true | 22 | 21 | 15 | ✅ |
| 308 | 2027-10-04 | shape-shift-hell-2027-10-04 | 8 | 896 | 120 | true | true | true | true | 13 | 12 | 8 | ✅ |
| 309 | 2027-10-05 | shape-shift-hell-2027-10-05 | 9 | 168 | 120 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 310 | 2027-10-06 | shape-shift-hell-2027-10-06 | 9 | 432 | 24 | true | true | true | true | 24 | 23 | 14 | ✅ |
| 311 | 2027-10-07 | shape-shift-hell-2027-10-07 | 9 | 840 | 24 | true | true | true | true | 12 | 11 | 6 | ✅ |
| 312 | 2027-10-08 | shape-shift-hell-2027-10-08 | 9 | 336 | 24 | true | true | true | true | 4 | 3 | 2 | ✅ |
| 313 | 2027-10-09 | shape-shift-hell-2027-10-09 | 9 | 1200 | 6 | true | true | true | true | 4 | 3 | 2 | ✅ |
| 314 | 2027-10-10 | shape-shift-hell-2027-10-10 | 8 | 256 | 120 | true | true | true | true | 5 | 4 | 4 | ✅ |
| 315 | 2027-10-11 | shape-shift-hell-2027-10-11 | 8 | 40 | 120 | true | true | true | true | 9 | 8 | 5 | ✅ |
| 316 | 2027-10-12 | shape-shift-hell-2027-10-12 | 9 | 804 | 6 | true | true | true | true | 6 | 5 | 3 | ✅ |
| 317 | 2027-10-13 | shape-shift-hell-2027-10-13 | 9 | 162 | 24 | true | true | true | true | 12 | 11 | 9 | ✅ |
| 318 | 2027-10-14 | shape-shift-hell-2027-10-14 | 9 | 160 | 120 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 319 | 2027-10-15 | shape-shift-hell-2027-10-15 | 8 | 784 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 320 | 2027-10-16 | shape-shift-hell-2027-10-16 | 8 | 392 | 720 | true | true | true | true | 9 | 8 | 6 | ✅ |
| 321 | 2027-10-17 | shape-shift-hell-2027-10-17 | 8 | 464 | 120 | true | true | true | true | 7 | 6 | 5 | ✅ |
| 322 | 2027-10-18 | shape-shift-hell-2027-10-18 | 9 | 140 | 24 | true | true | true | true | 8 | 7 | 5 | ✅ |
| 323 | 2027-10-19 | shape-shift-hell-2027-10-19 | 9 | 48 | 6 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 324 | 2027-10-20 | shape-shift-hell-2027-10-20 | 8 | 88 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 325 | 2027-10-21 | shape-shift-hell-2027-10-21 | 8 | 700 | 120 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 326 | 2027-10-22 | shape-shift-hell-2027-10-22 | 9 | 4620 | 24 | true | true | true | true | 40 | 39 | 23 | ✅ |
| 327 | 2027-10-23 | shape-shift-hell-2027-10-23 | 9 | 64 | 120 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 328 | 2027-10-24 | shape-shift-hell-2027-10-24 | 8 | 42 | 720 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 329 | 2027-10-25 | shape-shift-hell-2027-10-25 | 9 | 108 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 330 | 2027-10-26 | shape-shift-hell-2027-10-26 | 9 | 756 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 331 | 2027-10-27 | shape-shift-hell-2027-10-27 | 9 | 540 | 120 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 332 | 2027-10-28 | shape-shift-hell-2027-10-28 | 8 | 1036 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 333 | 2027-10-29 | shape-shift-hell-2027-10-29 | 9 | 30 | 120 | true | true | true | true | 8 | 7 | 6 | ✅ |
| 334 | 2027-10-30 | shape-shift-hell-2027-10-30 | 9 | 2100 | 6 | true | true | true | true | 20 | 19 | 12 | ✅ |
| 335 | 2027-10-31 | shape-shift-hell-2027-10-31 | 9 | 72 | 24 | true | true | true | true | 14 | 13 | 9 | ✅ |
| 336 | 2027-11-01 | shape-shift-hell-2027-11-01 | 9 | 30 | 120 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 337 | 2027-11-02 | shape-shift-hell-2027-11-02 | 8 | 270 | 24 | true | true | true | true | 9 | 8 | 6 | ✅ |
| 338 | 2027-11-03 | shape-shift-hell-2027-11-03 | 9 | 400 | 24 | true | true | true | true | 6 | 5 | 3 | ✅ |
| 339 | 2027-11-04 | shape-shift-hell-2027-11-04 | 9 | 1200 | 24 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 340 | 2027-11-05 | shape-shift-hell-2027-11-05 | 9 | 300 | 24 | true | true | true | true | 6 | 5 | 3 | ✅ |
| 341 | 2027-11-06 | shape-shift-hell-2027-11-06 | 8 | 24 | 720 | true | true | true | true | 7 | 6 | 5 | ✅ |
| 342 | 2027-11-07 | shape-shift-hell-2027-11-07 | 9 | 900 | 120 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 343 | 2027-11-08 | shape-shift-hell-2027-11-08 | 9 | 180 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 344 | 2027-11-09 | shape-shift-hell-2027-11-09 | 9 | 120 | 120 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 345 | 2027-11-10 | shape-shift-hell-2027-11-10 | 9 | 16 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 346 | 2027-11-11 | shape-shift-hell-2027-11-11 | 8 | 420 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 347 | 2027-11-12 | shape-shift-hell-2027-11-12 | 8 | 765 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 348 | 2027-11-13 | shape-shift-hell-2027-11-13 | 9 | 16 | 720 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 349 | 2027-11-14 | shape-shift-hell-2027-11-14 | 9 | 72 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 350 | 2027-11-15 | shape-shift-hell-2027-11-15 | 9 | 24 | 120 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 351 | 2027-11-16 | shape-shift-hell-2027-11-16 | 9 | 420 | 24 | true | true | true | true | 8 | 7 | 5 | ✅ |
| 352 | 2027-11-17 | shape-shift-hell-2027-11-17 | 8 | 360 | 24 | true | true | true | true | 5 | 4 | 3 | ✅ |
| 353 | 2027-11-18 | shape-shift-hell-2027-11-18 | 9 | 1440 | 6 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 354 | 2027-11-19 | shape-shift-hell-2027-11-19 | 9 | 360 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 355 | 2027-11-20 | shape-shift-hell-2027-11-20 | 8 | 126 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 356 | 2027-11-21 | shape-shift-hell-2027-11-21 | 9 | 160 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 357 | 2027-11-22 | shape-shift-hell-2027-11-22 | 8 | 2400 | 120 | true | true | true | true | 13 | 12 | 7 | ✅ |
| 358 | 2027-11-23 | shape-shift-hell-2027-11-23 | 9 | 162 | 24 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 359 | 2027-11-24 | shape-shift-hell-2027-11-24 | 9 | 12 | 120 | true | true | true | true | 14 | 13 | 9 | ✅ |
| 360 | 2027-11-25 | shape-shift-hell-2027-11-25 | 8 | 150 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 361 | 2027-11-26 | shape-shift-hell-2027-11-26 | 8 | 1440 | 24 | true | true | true | true | 15 | 14 | 9 | ✅ |
| 362 | 2027-11-27 | shape-shift-hell-2027-11-27 | 8 | 3432 | 24 | true | true | true | true | 5 | 4 | 3 | ✅ |
| 363 | 2027-11-28 | shape-shift-hell-2027-11-28 | 8 | 2080 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 364 | 2027-11-29 | shape-shift-hell-2027-11-29 | 9 | 136 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 365 | 2027-11-30 | shape-shift-hell-2027-11-30 | 8 | 900 | 24 | true | true | true | true | 3 | 2 | 2 | ✅ |
| 366 | 2027-12-01 | shape-shift-hell-2027-12-01 | 9 | 99 | 24 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 367 | 2027-12-02 | shape-shift-hell-2027-12-02 | 8 | 270 | 720 | true | true | true | true | 5 | 4 | 4 | ✅ |
| 368 | 2027-12-03 | shape-shift-hell-2027-12-03 | 8 | 165 | 120 | true | true | true | true | 5 | 4 | 3 | ✅ |
| 369 | 2027-12-04 | shape-shift-hell-2027-12-04 | 9 | 720 | 24 | true | true | true | true | 8 | 7 | 5 | ✅ |
| 370 | 2027-12-05 | shape-shift-hell-2027-12-05 | 9 | 320 | 24 | true | true | true | true | 10 | 9 | 6 | ✅ |
| 371 | 2027-12-06 | shape-shift-hell-2027-12-06 | 8 | 1880 | 24 | true | true | true | true | 11 | 10 | 6 | ✅ |
| 372 | 2027-12-07 | shape-shift-hell-2027-12-07 | 8 | 24 | 720 | true | true | true | true | 5 | 4 | 3 | ✅ |
| 373 | 2027-12-08 | shape-shift-hell-2027-12-08 | 8 | 720 | 120 | true | true | true | true | 1 | 0 | 0 | ✅ |
| 374 | 2027-12-09 | shape-shift-hell-2027-12-09 | 8 | 180 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 375 | 2027-12-10 | shape-shift-hell-2027-12-10 | 8 | 1440 | 120 | true | true | true | true | 9 | 8 | 4 | ✅ |
| 376 | 2027-12-11 | shape-shift-hell-2027-12-11 | 9 | 570 | 24 | true | true | true | true | 18 | 17 | 11 | ✅ |
| 377 | 2027-12-12 | shape-shift-hell-2027-12-12 | 9 | 3360 | 24 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 378 | 2027-12-13 | shape-shift-hell-2027-12-13 | 8 | 441 | 120 | true | true | true | true | 7 | 6 | 4 | ✅ |
| 379 | 2027-12-14 | shape-shift-hell-2027-12-14 | 8 | 924 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 380 | 2027-12-15 | shape-shift-hell-2027-12-15 | 9 | 18 | 120 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 381 | 2027-12-16 | shape-shift-hell-2027-12-16 | 9 | 864 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 382 | 2027-12-17 | shape-shift-hell-2027-12-17 | 8 | 810 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 383 | 2027-12-18 | shape-shift-hell-2027-12-18 | 9 | 540 | 6 | true | true | true | true | 12 | 11 | 7 | ✅ |
| 384 | 2027-12-19 | shape-shift-hell-2027-12-19 | 9 | 1080 | 24 | true | true | true | true | 10 | 9 | 8 | ✅ |
| 385 | 2027-12-20 | shape-shift-hell-2027-12-20 | 8 | 1890 | 120 | true | true | true | true | 5 | 4 | 3 | ✅ |
| 386 | 2027-12-21 | shape-shift-hell-2027-12-21 | 9 | 144 | 6 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 387 | 2027-12-22 | shape-shift-hell-2027-12-22 | 9 | 234 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 388 | 2027-12-23 | shape-shift-hell-2027-12-23 | 9 | 165 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 389 | 2027-12-24 | shape-shift-hell-2027-12-24 | 9 | 144 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 390 | 2027-12-25 | shape-shift-hell-2027-12-25 | 9 | 135 | 24 | true | true | true | true | 6 | 5 | 5 | ✅ |
| 391 | 2027-12-26 | shape-shift-hell-2027-12-26 | 9 | 72 | 6 | true | true | true | true | 10 | 9 | 6 | ✅ |
| 392 | 2027-12-27 | shape-shift-hell-2027-12-27 | 8 | 432 | 24 | true | true | true | true | 5 | 4 | 5 | ✅ |
| 393 | 2027-12-28 | shape-shift-hell-2027-12-28 | 8 | 396 | 24 | true | true | true | true | 33 | 32 | 22 | ✅ |
| 394 | 2027-12-29 | shape-shift-hell-2027-12-29 | 8 | 3168 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 395 | 2027-12-30 | shape-shift-hell-2027-12-30 | 9 | 36 | 120 | true | true | true | true | 12 | 11 | 7 | ✅ |
| 396 | 2027-12-31 | shape-shift-hell-2027-12-31 | 9 | 1200 | 24 | true | true | true | true | 10 | 9 | 7 | ✅ |
| 397 | 2028-01-01 | shape-shift-hell-2028-01-01 | 8 | 280 | 120 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 398 | 2028-01-02 | shape-shift-hell-2028-01-02 | 9 | 84 | 120 | true | true | true | true | 12 | 11 | 7 | ✅ |
| 399 | 2028-01-03 | shape-shift-hell-2028-01-03 | 8 | 708 | 24 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 400 | 2028-01-04 | shape-shift-hell-2028-01-04 | 9 | 25 | 120 | true | true | true | true | 4 | 3 | 3 | ✅ |
