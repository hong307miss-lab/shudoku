# Shape Shift – medium : daily challenge sample verification

- Time zone: `Asia/Tokyo`
- Difficulty: `medium`
- ID template: `shape-shift-medium-YYYY-MM-DD`
- Rule version: `shape-shift-medium-rules-v1`
- Difficulty floor (min recorded deductions): 24
- Span: 2026-12-07 → 2027-12-06 (365 days)

## Summary

| metric | value |
| --- | --- |
| days | 365 |
| publishable (all checks passed) | 365 |
| failures | 0 |
| failure rate | 0.00% |
| dual-necessity pass rate | 100.00% |
| human-logic (no guessing) pass rate | 100.00% |
| same-day stability rate | 100.00% |
| total rejected candidates | 1014 |
| max attempts in one day | 36 |
| average attempts per day | 3.78 |
| days that needed the deterministic fallback | 0 |
| generation time (total / avg / max) | 3557 ms / 5.23 ms / 409 ms |
| average logic steps | 45.4 |
| givens range | 4–5 |

## Duplication

| metric | value |
| --- | --- |
| distinct payloads | 363 / 365 |
| duplicate payload days | 2 |
| distinct up to mirror symmetry (round-2 metric) | 363 / 365 |
| mirror-equivalent days (round-2 metric) | 2 |
| distinct up to the FULL symmetry group | 362 / 365 |
| days equivalent to an earlier day (full group) | 3 |

Equivalence kinds (a day equivalent to an earlier day, by transform):

- `mirror+revA+revB+complement`: 1
- `identity`: 2

## Strict release run (canonical dedup, rule version in identity)

| metric | value |
| --- | --- |
| published entries | 365 / 365 |
| distinct canonical signatures | 365 |
| unfillable days (reported, never repeated) | 0 |

Naive stream collisions the strict dedup replaced:

- `revA+swapAB+complement`: 1

No failures: every day generated a legal, unique, gate-passing, guess-free puzzle.

## Per-day detail

| # | date | puzzle id | givens | noFold | noVein | gate | logic | usedB | usedC | attempts | rej | ms | ok |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-07 | shape-shift-medium-2026-12-07 | 4 | 96 | 24 | true | true | true | true | 3 | 2 | 409 | ✅ |
| 2 | 2026-12-08 | shape-shift-medium-2026-12-08 | 4 | 210 | 24 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 3 | 2026-12-09 | shape-shift-medium-2026-12-09 | 4 | 120 | 24 | true | true | true | true | 1 | 0 | 10 | ✅ |
| 4 | 2026-12-10 | shape-shift-medium-2026-12-10 | 5 | 12 | 24 | true | true | true | true | 4 | 3 | 8 | ✅ |
| 5 | 2026-12-11 | shape-shift-medium-2026-12-11 | 5 | 60 | 6 | true | true | true | true | 6 | 5 | 5 | ✅ |
| 6 | 2026-12-12 | shape-shift-medium-2026-12-12 | 5 | 24 | 6 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 7 | 2026-12-13 | shape-shift-medium-2026-12-13 | 5 | 24 | 6 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 8 | 2026-12-14 | shape-shift-medium-2026-12-14 | 5 | 120 | 6 | true | true | true | true | 8 | 7 | 9 | ✅ |
| 9 | 2026-12-15 | shape-shift-medium-2026-12-15 | 4 | 150 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 10 | 2026-12-16 | shape-shift-medium-2026-12-16 | 5 | 60 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 11 | 2026-12-17 | shape-shift-medium-2026-12-17 | 5 | 90 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 12 | 2026-12-18 | shape-shift-medium-2026-12-18 | 4 | 180 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 13 | 2026-12-19 | shape-shift-medium-2026-12-19 | 4 | 120 | 24 | true | true | true | true | 5 | 4 | 9 | ✅ |
| 14 | 2026-12-20 | shape-shift-medium-2026-12-20 | 5 | 20 | 6 | true | true | true | true | 2 | 1 | 6 | ✅ |
| 15 | 2026-12-21 | shape-shift-medium-2026-12-21 | 4 | 70 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 16 | 2026-12-22 | shape-shift-medium-2026-12-22 | 5 | 15 | 6 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 17 | 2026-12-23 | shape-shift-medium-2026-12-23 | 5 | 36 | 6 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 18 | 2026-12-24 | shape-shift-medium-2026-12-24 | 5 | 8 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 19 | 2026-12-25 | shape-shift-medium-2026-12-25 | 4 | 40 | 120 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 20 | 2026-12-26 | shape-shift-medium-2026-12-26 | 4 | 40 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 21 | 2026-12-27 | shape-shift-medium-2026-12-27 | 5 | 20 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 22 | 2026-12-28 | shape-shift-medium-2026-12-28 | 5 | 4 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 23 | 2026-12-29 | shape-shift-medium-2026-12-29 | 5 | 120 | 6 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 24 | 2026-12-30 | shape-shift-medium-2026-12-30 | 4 | 60 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 25 | 2026-12-31 | shape-shift-medium-2026-12-31 | 5 | 10 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 26 | 2027-01-01 | shape-shift-medium-2027-01-01 | 5 | 60 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 27 | 2027-01-02 | shape-shift-medium-2027-01-02 | 5 | 24 | 24 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 28 | 2027-01-03 | shape-shift-medium-2027-01-03 | 4 | 150 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 29 | 2027-01-04 | shape-shift-medium-2027-01-04 | 5 | 4 | 120 | true | true | true | true | 2 | 1 | 5 | ✅ |
| 30 | 2027-01-05 | shape-shift-medium-2027-01-05 | 5 | 60 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 31 | 2027-01-06 | shape-shift-medium-2027-01-06 | 4 | 120 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 32 | 2027-01-07 | shape-shift-medium-2027-01-07 | 5 | 60 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 33 | 2027-01-08 | shape-shift-medium-2027-01-08 | 5 | 60 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 34 | 2027-01-09 | shape-shift-medium-2027-01-09 | 5 | 54 | 6 | true | true | true | true | 14 | 13 | 10 | ✅ |
| 35 | 2027-01-10 | shape-shift-medium-2027-01-10 | 4 | 24 | 120 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 36 | 2027-01-11 | shape-shift-medium-2027-01-11 | 5 | 50 | 24 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 37 | 2027-01-12 | shape-shift-medium-2027-01-12 | 5 | 10 | 120 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 38 | 2027-01-13 | shape-shift-medium-2027-01-13 | 5 | 20 | 24 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 39 | 2027-01-14 | shape-shift-medium-2027-01-14 | 4 | 70 | 24 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 40 | 2027-01-15 | shape-shift-medium-2027-01-15 | 5 | 8 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 41 | 2027-01-16 | shape-shift-medium-2027-01-16 | 4 | 50 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 42 | 2027-01-17 | shape-shift-medium-2027-01-17 | 4 | 40 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 43 | 2027-01-18 | shape-shift-medium-2027-01-18 | 5 | 12 | 24 | true | true | true | true | 6 | 5 | 5 | ✅ |
| 44 | 2027-01-19 | shape-shift-medium-2027-01-19 | 4 | 280 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 45 | 2027-01-20 | shape-shift-medium-2027-01-20 | 4 | 40 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 46 | 2027-01-21 | shape-shift-medium-2027-01-21 | 5 | 36 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 47 | 2027-01-22 | shape-shift-medium-2027-01-22 | 5 | 108 | 6 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 48 | 2027-01-23 | shape-shift-medium-2027-01-23 | 4 | 50 | 24 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 49 | 2027-01-24 | shape-shift-medium-2027-01-24 | 5 | 60 | 6 | true | true | true | true | 6 | 5 | 6 | ✅ |
| 50 | 2027-01-25 | shape-shift-medium-2027-01-25 | 5 | 28 | 6 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 51 | 2027-01-26 | shape-shift-medium-2027-01-26 | 5 | 20 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 52 | 2027-01-27 | shape-shift-medium-2027-01-27 | 5 | 60 | 6 | true | true | true | true | 12 | 11 | 8 | ✅ |
| 53 | 2027-01-28 | shape-shift-medium-2027-01-28 | 5 | 60 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 54 | 2027-01-29 | shape-shift-medium-2027-01-29 | 5 | 4 | 120 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 55 | 2027-01-30 | shape-shift-medium-2027-01-30 | 5 | 27 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 56 | 2027-01-31 | shape-shift-medium-2027-01-31 | 5 | 9 | 24 | true | true | true | true | 2 | 1 | 5 | ✅ |
| 57 | 2027-02-01 | shape-shift-medium-2027-02-01 | 4 | 12 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 58 | 2027-02-02 | shape-shift-medium-2027-02-02 | 4 | 72 | 24 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 59 | 2027-02-03 | shape-shift-medium-2027-02-03 | 5 | 48 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 60 | 2027-02-04 | shape-shift-medium-2027-02-04 | 4 | 90 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 61 | 2027-02-05 | shape-shift-medium-2027-02-05 | 5 | 48 | 6 | true | true | true | true | 10 | 9 | 6 | ✅ |
| 62 | 2027-02-06 | shape-shift-medium-2027-02-06 | 4 | 72 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 63 | 2027-02-07 | shape-shift-medium-2027-02-07 | 5 | 50 | 24 | true | true | true | true | 8 | 7 | 6 | ✅ |
| 64 | 2027-02-08 | shape-shift-medium-2027-02-08 | 5 | 64 | 6 | true | true | true | true | 4 | 3 | 2 | ✅ |
| 65 | 2027-02-09 | shape-shift-medium-2027-02-09 | 4 | 160 | 24 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 66 | 2027-02-10 | shape-shift-medium-2027-02-10 | 5 | 280 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 67 | 2027-02-11 | shape-shift-medium-2027-02-11 | 5 | 280 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 68 | 2027-02-12 | shape-shift-medium-2027-02-12 | 4 | 40 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 69 | 2027-02-13 | shape-shift-medium-2027-02-13 | 4 | 20 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 70 | 2027-02-14 | shape-shift-medium-2027-02-14 | 5 | 50 | 6 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 71 | 2027-02-15 | shape-shift-medium-2027-02-15 | 4 | 70 | 120 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 72 | 2027-02-16 | shape-shift-medium-2027-02-16 | 4 | 120 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 73 | 2027-02-17 | shape-shift-medium-2027-02-17 | 4 | 180 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 74 | 2027-02-18 | shape-shift-medium-2027-02-18 | 5 | 40 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 75 | 2027-02-19 | shape-shift-medium-2027-02-19 | 4 | 20 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 76 | 2027-02-20 | shape-shift-medium-2027-02-20 | 5 | 40 | 24 | true | true | true | true | 4 | 3 | 2 | ✅ |
| 77 | 2027-02-21 | shape-shift-medium-2027-02-21 | 4 | 120 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 78 | 2027-02-22 | shape-shift-medium-2027-02-22 | 4 | 60 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 79 | 2027-02-23 | shape-shift-medium-2027-02-23 | 4 | 360 | 24 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 80 | 2027-02-24 | shape-shift-medium-2027-02-24 | 4 | 120 | 24 | true | true | true | true | 11 | 10 | 6 | ✅ |
| 81 | 2027-02-25 | shape-shift-medium-2027-02-25 | 4 | 60 | 24 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 82 | 2027-02-26 | shape-shift-medium-2027-02-26 | 5 | 24 | 24 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 83 | 2027-02-27 | shape-shift-medium-2027-02-27 | 5 | 108 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 84 | 2027-02-28 | shape-shift-medium-2027-02-28 | 5 | 120 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 85 | 2027-03-01 | shape-shift-medium-2027-03-01 | 4 | 60 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 86 | 2027-03-02 | shape-shift-medium-2027-03-02 | 5 | 32 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 87 | 2027-03-03 | shape-shift-medium-2027-03-03 | 5 | 50 | 24 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 88 | 2027-03-04 | shape-shift-medium-2027-03-04 | 5 | 30 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 89 | 2027-03-05 | shape-shift-medium-2027-03-05 | 5 | 80 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 90 | 2027-03-06 | shape-shift-medium-2027-03-06 | 4 | 60 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 91 | 2027-03-07 | shape-shift-medium-2027-03-07 | 4 | 30 | 24 | true | true | true | true | 3 | 2 | 5 | ✅ |
| 92 | 2027-03-08 | shape-shift-medium-2027-03-08 | 4 | 120 | 24 | true | true | true | true | 5 | 4 | 4 | ✅ |
| 93 | 2027-03-09 | shape-shift-medium-2027-03-09 | 5 | 60 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 94 | 2027-03-10 | shape-shift-medium-2027-03-10 | 4 | 70 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 95 | 2027-03-11 | shape-shift-medium-2027-03-11 | 5 | 40 | 6 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 96 | 2027-03-12 | shape-shift-medium-2027-03-12 | 4 | 140 | 24 | true | true | true | true | 7 | 6 | 6 | ✅ |
| 97 | 2027-03-13 | shape-shift-medium-2027-03-13 | 5 | 30 | 6 | true | true | true | true | 2 | 1 | 10 | ✅ |
| 98 | 2027-03-14 | shape-shift-medium-2027-03-14 | 5 | 140 | 6 | true | true | true | true | 4 | 3 | 18 | ✅ |
| 99 | 2027-03-15 | shape-shift-medium-2027-03-15 | 5 | 30 | 6 | true | true | true | true | 6 | 5 | 100 | ✅ |
| 100 | 2027-03-16 | shape-shift-medium-2027-03-16 | 4 | 280 | 24 | true | true | true | true | 11 | 10 | 10 | ✅ |
| 101 | 2027-03-17 | shape-shift-medium-2027-03-17 | 5 | 280 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 102 | 2027-03-18 | shape-shift-medium-2027-03-18 | 4 | 144 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 103 | 2027-03-19 | shape-shift-medium-2027-03-19 | 5 | 72 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 104 | 2027-03-20 | shape-shift-medium-2027-03-20 | 5 | 48 | 24 | true | true | true | true | 2 | 1 | 6 | ✅ |
| 105 | 2027-03-21 | shape-shift-medium-2027-03-21 | 5 | 60 | 6 | true | true | true | true | 4 | 3 | 20 | ✅ |
| 106 | 2027-03-22 | shape-shift-medium-2027-03-22 | 5 | 20 | 24 | true | true | true | true | 4 | 3 | 10 | ✅ |
| 107 | 2027-03-23 | shape-shift-medium-2027-03-23 | 5 | 48 | 24 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 108 | 2027-03-24 | shape-shift-medium-2027-03-24 | 5 | 96 | 6 | true | true | true | true | 10 | 9 | 13 | ✅ |
| 109 | 2027-03-25 | shape-shift-medium-2027-03-25 | 5 | 12 | 6 | true | true | true | true | 2 | 1 | 5 | ✅ |
| 110 | 2027-03-26 | shape-shift-medium-2027-03-26 | 5 | 60 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 111 | 2027-03-27 | shape-shift-medium-2027-03-27 | 4 | 60 | 120 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 112 | 2027-03-28 | shape-shift-medium-2027-03-28 | 5 | 30 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 113 | 2027-03-29 | shape-shift-medium-2027-03-29 | 5 | 30 | 6 | true | true | true | true | 2 | 1 | 5 | ✅ |
| 114 | 2027-03-30 | shape-shift-medium-2027-03-30 | 5 | 36 | 6 | true | true | true | true | 6 | 5 | 7 | ✅ |
| 115 | 2027-03-31 | shape-shift-medium-2027-03-31 | 5 | 100 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 116 | 2027-04-01 | shape-shift-medium-2027-04-01 | 4 | 120 | 24 | true | true | true | true | 3 | 2 | 6 | ✅ |
| 117 | 2027-04-02 | shape-shift-medium-2027-04-02 | 4 | 60 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 118 | 2027-04-03 | shape-shift-medium-2027-04-03 | 4 | 60 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 119 | 2027-04-04 | shape-shift-medium-2027-04-04 | 4 | 100 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 120 | 2027-04-05 | shape-shift-medium-2027-04-05 | 5 | 280 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 121 | 2027-04-06 | shape-shift-medium-2027-04-06 | 5 | 60 | 24 | true | true | true | true | 14 | 13 | 9 | ✅ |
| 122 | 2027-04-07 | shape-shift-medium-2027-04-07 | 4 | 120 | 24 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 123 | 2027-04-08 | shape-shift-medium-2027-04-08 | 4 | 10 | 120 | true | true | true | true | 3 | 2 | 2 | ✅ |
| 124 | 2027-04-09 | shape-shift-medium-2027-04-09 | 4 | 20 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 125 | 2027-04-10 | shape-shift-medium-2027-04-10 | 5 | 90 | 6 | true | true | true | true | 10 | 9 | 8 | ✅ |
| 126 | 2027-04-11 | shape-shift-medium-2027-04-11 | 5 | 36 | 6 | true | true | true | true | 6 | 5 | 5 | ✅ |
| 127 | 2027-04-12 | shape-shift-medium-2027-04-12 | 5 | 15 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 128 | 2027-04-13 | shape-shift-medium-2027-04-13 | 4 | 180 | 24 | true | true | true | true | 7 | 6 | 6 | ✅ |
| 129 | 2027-04-14 | shape-shift-medium-2027-04-14 | 5 | 24 | 24 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 130 | 2027-04-15 | shape-shift-medium-2027-04-15 | 4 | 81 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 131 | 2027-04-16 | shape-shift-medium-2027-04-16 | 5 | 9 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 132 | 2027-04-17 | shape-shift-medium-2027-04-17 | 5 | 30 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 133 | 2027-04-18 | shape-shift-medium-2027-04-18 | 5 | 18 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 134 | 2027-04-19 | shape-shift-medium-2027-04-19 | 5 | 60 | 24 | true | true | true | true | 6 | 5 | 5 | ✅ |
| 135 | 2027-04-20 | shape-shift-medium-2027-04-20 | 5 | 210 | 6 | true | true | true | true | 8 | 7 | 6 | ✅ |
| 136 | 2027-04-21 | shape-shift-medium-2027-04-21 | 4 | 140 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 137 | 2027-04-22 | shape-shift-medium-2027-04-22 | 5 | 60 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 138 | 2027-04-23 | shape-shift-medium-2027-04-23 | 5 | 24 | 6 | true | true | true | true | 14 | 13 | 10 | ✅ |
| 139 | 2027-04-24 | shape-shift-medium-2027-04-24 | 5 | 36 | 6 | true | true | true | true | 30 | 29 | 18 | ✅ |
| 140 | 2027-04-25 | shape-shift-medium-2027-04-25 | 5 | 280 | 6 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 141 | 2027-04-26 | shape-shift-medium-2027-04-26 | 4 | 160 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 142 | 2027-04-27 | shape-shift-medium-2027-04-27 | 4 | 60 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 143 | 2027-04-28 | shape-shift-medium-2027-04-28 | 4 | 100 | 24 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 144 | 2027-04-29 | shape-shift-medium-2027-04-29 | 5 | 48 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 145 | 2027-04-30 | shape-shift-medium-2027-04-30 | 5 | 100 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 146 | 2027-05-01 | shape-shift-medium-2027-05-01 | 4 | 60 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 147 | 2027-05-02 | shape-shift-medium-2027-05-02 | 5 | 20 | 6 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 148 | 2027-05-03 | shape-shift-medium-2027-05-03 | 4 | 80 | 24 | true | true | true | true | 3 | 2 | 2 | ✅ |
| 149 | 2027-05-04 | shape-shift-medium-2027-05-04 | 5 | 96 | 6 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 150 | 2027-05-05 | shape-shift-medium-2027-05-05 | 5 | 6 | 24 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 151 | 2027-05-06 | shape-shift-medium-2027-05-06 | 5 | 140 | 6 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 152 | 2027-05-07 | shape-shift-medium-2027-05-07 | 5 | 24 | 24 | true | true | true | true | 6 | 5 | 5 | ✅ |
| 153 | 2027-05-08 | shape-shift-medium-2027-05-08 | 5 | 280 | 6 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 154 | 2027-05-09 | shape-shift-medium-2027-05-09 | 4 | 54 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 155 | 2027-05-10 | shape-shift-medium-2027-05-10 | 4 | 280 | 24 | true | true | true | true | 25 | 24 | 15 | ✅ |
| 156 | 2027-05-11 | shape-shift-medium-2027-05-11 | 5 | 64 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 157 | 2027-05-12 | shape-shift-medium-2027-05-12 | 4 | 30 | 24 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 158 | 2027-05-13 | shape-shift-medium-2027-05-13 | 5 | 32 | 6 | true | true | true | true | 10 | 9 | 7 | ✅ |
| 159 | 2027-05-14 | shape-shift-medium-2027-05-14 | 4 | 120 | 24 | true | true | true | true | 5 | 4 | 4 | ✅ |
| 160 | 2027-05-15 | shape-shift-medium-2027-05-15 | 5 | 6 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 161 | 2027-05-16 | shape-shift-medium-2027-05-16 | 4 | 10 | 120 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 162 | 2027-05-17 | shape-shift-medium-2027-05-17 | 5 | 16 | 24 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 163 | 2027-05-18 | shape-shift-medium-2027-05-18 | 4 | 280 | 24 | true | true | true | true | 1 | 0 | 4 | ✅ |
| 164 | 2027-05-19 | shape-shift-medium-2027-05-19 | 5 | 90 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 165 | 2027-05-20 | shape-shift-medium-2027-05-20 | 4 | 20 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 166 | 2027-05-21 | shape-shift-medium-2027-05-21 | 5 | 12 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 167 | 2027-05-22 | shape-shift-medium-2027-05-22 | 5 | 70 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 168 | 2027-05-23 | shape-shift-medium-2027-05-23 | 5 | 20 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 169 | 2027-05-24 | shape-shift-medium-2027-05-24 | 5 | 40 | 24 | true | true | true | true | 8 | 7 | 7 | ✅ |
| 170 | 2027-05-25 | shape-shift-medium-2027-05-25 | 5 | 27 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 171 | 2027-05-26 | shape-shift-medium-2027-05-26 | 5 | 80 | 6 | true | true | true | true | 6 | 5 | 5 | ✅ |
| 172 | 2027-05-27 | shape-shift-medium-2027-05-27 | 4 | 30 | 24 | true | true | true | true | 7 | 6 | 9 | ✅ |
| 173 | 2027-05-28 | shape-shift-medium-2027-05-28 | 4 | 20 | 120 | true | true | true | true | 3 | 2 | 7 | ✅ |
| 174 | 2027-05-29 | shape-shift-medium-2027-05-29 | 5 | 280 | 6 | true | true | true | true | 10 | 9 | 7 | ✅ |
| 175 | 2027-05-30 | shape-shift-medium-2027-05-30 | 4 | 160 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 176 | 2027-05-31 | shape-shift-medium-2027-05-31 | 5 | 120 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 177 | 2027-06-01 | shape-shift-medium-2027-06-01 | 4 | 42 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 178 | 2027-06-02 | shape-shift-medium-2027-06-02 | 5 | 30 | 24 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 179 | 2027-06-03 | shape-shift-medium-2027-06-03 | 4 | 60 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 180 | 2027-06-04 | shape-shift-medium-2027-06-04 | 4 | 280 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 181 | 2027-06-05 | shape-shift-medium-2027-06-05 | 5 | 24 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 182 | 2027-06-06 | shape-shift-medium-2027-06-06 | 5 | 10 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 183 | 2027-06-07 | shape-shift-medium-2027-06-07 | 4 | 150 | 24 | true | true | true | true | 11 | 10 | 9 | ✅ |
| 184 | 2027-06-08 | shape-shift-medium-2027-06-08 | 4 | 280 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 185 | 2027-06-09 | shape-shift-medium-2027-06-09 | 4 | 10 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 186 | 2027-06-10 | shape-shift-medium-2027-06-10 | 4 | 60 | 24 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 187 | 2027-06-11 | shape-shift-medium-2027-06-11 | 5 | 30 | 6 | true | true | true | true | 6 | 5 | 39 | ✅ |
| 188 | 2027-06-12 | shape-shift-medium-2027-06-12 | 5 | 36 | 24 | true | true | true | true | 8 | 7 | 7 | ✅ |
| 189 | 2027-06-13 | shape-shift-medium-2027-06-13 | 5 | 50 | 24 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 190 | 2027-06-14 | shape-shift-medium-2027-06-14 | 4 | 288 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 191 | 2027-06-15 | shape-shift-medium-2027-06-15 | 4 | 280 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 192 | 2027-06-16 | shape-shift-medium-2027-06-16 | 5 | 180 | 6 | true | true | true | true | 8 | 7 | 6 | ✅ |
| 193 | 2027-06-17 | shape-shift-medium-2027-06-17 | 5 | 48 | 24 | true | true | true | true | 12 | 11 | 9 | ✅ |
| 194 | 2027-06-18 | shape-shift-medium-2027-06-18 | 5 | 64 | 6 | true | true | true | true | 8 | 7 | 7 | ✅ |
| 195 | 2027-06-19 | shape-shift-medium-2027-06-19 | 4 | 280 | 24 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 196 | 2027-06-20 | shape-shift-medium-2027-06-20 | 5 | 48 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 197 | 2027-06-21 | shape-shift-medium-2027-06-21 | 5 | 70 | 6 | true | true | true | true | 2 | 1 | 9 | ✅ |
| 198 | 2027-06-22 | shape-shift-medium-2027-06-22 | 5 | 70 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 199 | 2027-06-23 | shape-shift-medium-2027-06-23 | 5 | 60 | 24 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 200 | 2027-06-24 | shape-shift-medium-2027-06-24 | 5 | 16 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 201 | 2027-06-25 | shape-shift-medium-2027-06-25 | 5 | 80 | 6 | true | true | true | true | 2 | 1 | 5 | ✅ |
| 202 | 2027-06-26 | shape-shift-medium-2027-06-26 | 5 | 20 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 203 | 2027-06-27 | shape-shift-medium-2027-06-27 | 5 | 40 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 204 | 2027-06-28 | shape-shift-medium-2027-06-28 | 5 | 64 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 205 | 2027-06-29 | shape-shift-medium-2027-06-29 | 5 | 50 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 206 | 2027-06-30 | shape-shift-medium-2027-06-30 | 5 | 60 | 6 | true | true | true | true | 6 | 5 | 5 | ✅ |
| 207 | 2027-07-01 | shape-shift-medium-2027-07-01 | 5 | 50 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 208 | 2027-07-02 | shape-shift-medium-2027-07-02 | 4 | 10 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 209 | 2027-07-03 | shape-shift-medium-2027-07-03 | 4 | 100 | 24 | true | true | true | true | 3 | 2 | 2 | ✅ |
| 210 | 2027-07-04 | shape-shift-medium-2027-07-04 | 4 | 60 | 24 | true | true | true | true | 7 | 6 | 5 | ✅ |
| 211 | 2027-07-05 | shape-shift-medium-2027-07-05 | 4 | 40 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 212 | 2027-07-06 | shape-shift-medium-2027-07-06 | 5 | 72 | 24 | true | true | true | true | 10 | 9 | 6 | ✅ |
| 213 | 2027-07-07 | shape-shift-medium-2027-07-07 | 4 | 50 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 214 | 2027-07-08 | shape-shift-medium-2027-07-08 | 5 | 18 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 215 | 2027-07-09 | shape-shift-medium-2027-07-09 | 4 | 280 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 216 | 2027-07-10 | shape-shift-medium-2027-07-10 | 4 | 40 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 217 | 2027-07-11 | shape-shift-medium-2027-07-11 | 4 | 20 | 120 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 218 | 2027-07-12 | shape-shift-medium-2027-07-12 | 4 | 90 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 219 | 2027-07-13 | shape-shift-medium-2027-07-13 | 5 | 60 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 220 | 2027-07-14 | shape-shift-medium-2027-07-14 | 4 | 80 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 221 | 2027-07-15 | shape-shift-medium-2027-07-15 | 5 | 60 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 222 | 2027-07-16 | shape-shift-medium-2027-07-16 | 4 | 180 | 24 | true | true | true | true | 7 | 6 | 4 | ✅ |
| 223 | 2027-07-17 | shape-shift-medium-2027-07-17 | 4 | 162 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 224 | 2027-07-18 | shape-shift-medium-2027-07-18 | 4 | 200 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 225 | 2027-07-19 | shape-shift-medium-2027-07-19 | 5 | 30 | 6 | true | true | true | true | 6 | 5 | 3 | ✅ |
| 226 | 2027-07-20 | shape-shift-medium-2027-07-20 | 4 | 280 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 227 | 2027-07-21 | shape-shift-medium-2027-07-21 | 5 | 24 | 6 | true | true | true | true | 10 | 9 | 5 | ✅ |
| 228 | 2027-07-22 | shape-shift-medium-2027-07-22 | 5 | 140 | 6 | true | true | true | true | 2 | 1 | 7 | ✅ |
| 229 | 2027-07-23 | shape-shift-medium-2027-07-23 | 5 | 36 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 230 | 2027-07-24 | shape-shift-medium-2027-07-24 | 5 | 50 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 231 | 2027-07-25 | shape-shift-medium-2027-07-25 | 5 | 72 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 232 | 2027-07-26 | shape-shift-medium-2027-07-26 | 5 | 36 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 233 | 2027-07-27 | shape-shift-medium-2027-07-27 | 5 | 10 | 24 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 234 | 2027-07-28 | shape-shift-medium-2027-07-28 | 5 | 90 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 235 | 2027-07-29 | shape-shift-medium-2027-07-29 | 5 | 30 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 236 | 2027-07-30 | shape-shift-medium-2027-07-30 | 5 | 72 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 237 | 2027-07-31 | shape-shift-medium-2027-07-31 | 5 | 18 | 24 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 238 | 2027-08-01 | shape-shift-medium-2027-08-01 | 5 | 20 | 24 | true | true | true | true | 2 | 1 | 8 | ✅ |
| 239 | 2027-08-02 | shape-shift-medium-2027-08-02 | 4 | 4 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 240 | 2027-08-03 | shape-shift-medium-2027-08-03 | 5 | 32 | 6 | true | true | true | true | 12 | 11 | 9 | ✅ |
| 241 | 2027-08-04 | shape-shift-medium-2027-08-04 | 5 | 280 | 6 | true | true | true | true | 36 | 35 | 20 | ✅ |
| 242 | 2027-08-05 | shape-shift-medium-2027-08-05 | 4 | 96 | 120 | true | true | true | true | 3 | 2 | 2 | ✅ |
| 243 | 2027-08-06 | shape-shift-medium-2027-08-06 | 4 | 10 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 244 | 2027-08-07 | shape-shift-medium-2027-08-07 | 5 | 60 | 6 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 245 | 2027-08-08 | shape-shift-medium-2027-08-08 | 4 | 70 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 246 | 2027-08-09 | shape-shift-medium-2027-08-09 | 5 | 16 | 6 | true | true | true | true | 6 | 5 | 12 | ✅ |
| 247 | 2027-08-10 | shape-shift-medium-2027-08-10 | 4 | 280 | 24 | true | true | true | true | 3 | 2 | 2 | ✅ |
| 248 | 2027-08-11 | shape-shift-medium-2027-08-11 | 5 | 9 | 120 | true | true | true | true | 4 | 3 | 2 | ✅ |
| 249 | 2027-08-12 | shape-shift-medium-2027-08-12 | 4 | 280 | 24 | true | true | true | true | 1 | 0 | 0 | ✅ |
| 250 | 2027-08-13 | shape-shift-medium-2027-08-13 | 5 | 120 | 6 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 251 | 2027-08-14 | shape-shift-medium-2027-08-14 | 5 | 16 | 6 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 252 | 2027-08-15 | shape-shift-medium-2027-08-15 | 5 | 70 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 253 | 2027-08-16 | shape-shift-medium-2027-08-16 | 4 | 180 | 24 | true | true | true | true | 11 | 10 | 7 | ✅ |
| 254 | 2027-08-17 | shape-shift-medium-2027-08-17 | 4 | 60 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 255 | 2027-08-18 | shape-shift-medium-2027-08-18 | 5 | 54 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 256 | 2027-08-19 | shape-shift-medium-2027-08-19 | 4 | 280 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 257 | 2027-08-20 | shape-shift-medium-2027-08-20 | 5 | 80 | 6 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 258 | 2027-08-21 | shape-shift-medium-2027-08-21 | 4 | 70 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 259 | 2027-08-22 | shape-shift-medium-2027-08-22 | 5 | 60 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 260 | 2027-08-23 | shape-shift-medium-2027-08-23 | 5 | 10 | 24 | true | true | true | true | 8 | 7 | 5 | ✅ |
| 261 | 2027-08-24 | shape-shift-medium-2027-08-24 | 5 | 18 | 6 | true | true | true | true | 4 | 3 | 2 | ✅ |
| 262 | 2027-08-25 | shape-shift-medium-2027-08-25 | 5 | 120 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 263 | 2027-08-26 | shape-shift-medium-2027-08-26 | 5 | 80 | 24 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 264 | 2027-08-27 | shape-shift-medium-2027-08-27 | 5 | 72 | 6 | true | true | true | true | 22 | 21 | 10 | ✅ |
| 265 | 2027-08-28 | shape-shift-medium-2027-08-28 | 5 | 18 | 6 | true | true | true | true | 14 | 13 | 5 | ✅ |
| 266 | 2027-08-29 | shape-shift-medium-2027-08-29 | 4 | 70 | 120 | true | true | true | true | 7 | 6 | 9 | ✅ |
| 267 | 2027-08-30 | shape-shift-medium-2027-08-30 | 4 | 60 | 24 | true | true | true | true | 7 | 6 | 6 | ✅ |
| 268 | 2027-08-31 | shape-shift-medium-2027-08-31 | 4 | 280 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 269 | 2027-09-01 | shape-shift-medium-2027-09-01 | 4 | 120 | 24 | true | true | true | true | 3 | 2 | 2 | ✅ |
| 270 | 2027-09-02 | shape-shift-medium-2027-09-02 | 5 | 210 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 271 | 2027-09-03 | shape-shift-medium-2027-09-03 | 5 | 70 | 6 | true | true | true | true | 8 | 7 | 4 | ✅ |
| 272 | 2027-09-04 | shape-shift-medium-2027-09-04 | 5 | 9 | 6 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 273 | 2027-09-05 | shape-shift-medium-2027-09-05 | 5 | 36 | 6 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 274 | 2027-09-06 | shape-shift-medium-2027-09-06 | 5 | 72 | 6 | true | true | true | true | 6 | 5 | 3 | ✅ |
| 275 | 2027-09-07 | shape-shift-medium-2027-09-07 | 4 | 50 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 276 | 2027-09-08 | shape-shift-medium-2027-09-08 | 5 | 40 | 24 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 277 | 2027-09-09 | shape-shift-medium-2027-09-09 | 4 | 70 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 278 | 2027-09-10 | shape-shift-medium-2027-09-10 | 5 | 24 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 279 | 2027-09-11 | shape-shift-medium-2027-09-11 | 5 | 40 | 6 | true | true | true | true | 8 | 7 | 9 | ✅ |
| 280 | 2027-09-12 | shape-shift-medium-2027-09-12 | 4 | 210 | 24 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 281 | 2027-09-13 | shape-shift-medium-2027-09-13 | 5 | 64 | 24 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 282 | 2027-09-14 | shape-shift-medium-2027-09-14 | 5 | 60 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 283 | 2027-09-15 | shape-shift-medium-2027-09-15 | 4 | 10 | 24 | true | true | true | true | 1 | 0 | 5 | ✅ |
| 284 | 2027-09-16 | shape-shift-medium-2027-09-16 | 4 | 40 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 285 | 2027-09-17 | shape-shift-medium-2027-09-17 | 5 | 120 | 6 | true | true | true | true | 10 | 9 | 5 | ✅ |
| 286 | 2027-09-18 | shape-shift-medium-2027-09-18 | 5 | 120 | 6 | true | true | true | true | 22 | 21 | 14 | ✅ |
| 287 | 2027-09-19 | shape-shift-medium-2027-09-19 | 5 | 45 | 24 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 288 | 2027-09-20 | shape-shift-medium-2027-09-20 | 4 | 70 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 289 | 2027-09-21 | shape-shift-medium-2027-09-21 | 4 | 120 | 24 | true | true | true | true | 11 | 10 | 6 | ✅ |
| 290 | 2027-09-22 | shape-shift-medium-2027-09-22 | 4 | 20 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 291 | 2027-09-23 | shape-shift-medium-2027-09-23 | 4 | 30 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 292 | 2027-09-24 | shape-shift-medium-2027-09-24 | 5 | 21 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 293 | 2027-09-25 | shape-shift-medium-2027-09-25 | 4 | 320 | 24 | true | true | true | true | 7 | 6 | 5 | ✅ |
| 294 | 2027-09-26 | shape-shift-medium-2027-09-26 | 4 | 12 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 295 | 2027-09-27 | shape-shift-medium-2027-09-27 | 4 | 20 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 296 | 2027-09-28 | shape-shift-medium-2027-09-28 | 5 | 280 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 297 | 2027-09-29 | shape-shift-medium-2027-09-29 | 5 | 40 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 298 | 2027-09-30 | shape-shift-medium-2027-09-30 | 5 | 120 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 299 | 2027-10-01 | shape-shift-medium-2027-10-01 | 5 | 20 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 300 | 2027-10-02 | shape-shift-medium-2027-10-02 | 4 | 80 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 301 | 2027-10-03 | shape-shift-medium-2027-10-03 | 5 | 100 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 302 | 2027-10-04 | shape-shift-medium-2027-10-04 | 5 | 60 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 303 | 2027-10-05 | shape-shift-medium-2027-10-05 | 4 | 280 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 304 | 2027-10-06 | shape-shift-medium-2027-10-06 | 5 | 30 | 24 | true | true | true | true | 2 | 1 | 7 | ✅ |
| 305 | 2027-10-07 | shape-shift-medium-2027-10-07 | 5 | 280 | 6 | true | true | true | true | 14 | 13 | 11 | ✅ |
| 306 | 2027-10-08 | shape-shift-medium-2027-10-08 | 4 | 240 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 307 | 2027-10-09 | shape-shift-medium-2027-10-09 | 5 | 36 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 308 | 2027-10-10 | shape-shift-medium-2027-10-10 | 4 | 140 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 309 | 2027-10-11 | shape-shift-medium-2027-10-11 | 5 | 18 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 310 | 2027-10-12 | shape-shift-medium-2027-10-12 | 4 | 120 | 24 | true | true | true | true | 1 | 0 | 0 | ✅ |
| 311 | 2027-10-13 | shape-shift-medium-2027-10-13 | 5 | 8 | 24 | true | true | true | true | 6 | 5 | 3 | ✅ |
| 312 | 2027-10-14 | shape-shift-medium-2027-10-14 | 5 | 36 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 313 | 2027-10-15 | shape-shift-medium-2027-10-15 | 5 | 3 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 314 | 2027-10-16 | shape-shift-medium-2027-10-16 | 4 | 280 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 315 | 2027-10-17 | shape-shift-medium-2027-10-17 | 5 | 100 | 6 | true | true | true | true | 4 | 3 | 2 | ✅ |
| 316 | 2027-10-18 | shape-shift-medium-2027-10-18 | 4 | 20 | 120 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 317 | 2027-10-19 | shape-shift-medium-2027-10-19 | 4 | 10 | 120 | true | true | true | true | 3 | 2 | 2 | ✅ |
| 318 | 2027-10-20 | shape-shift-medium-2027-10-20 | 5 | 108 | 6 | true | true | true | true | 4 | 3 | 2 | ✅ |
| 319 | 2027-10-21 | shape-shift-medium-2027-10-21 | 5 | 24 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 320 | 2027-10-22 | shape-shift-medium-2027-10-22 | 5 | 60 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 321 | 2027-10-23 | shape-shift-medium-2027-10-23 | 5 | 9 | 24 | true | true | true | true | 4 | 3 | 1 | ✅ |
| 322 | 2027-10-24 | shape-shift-medium-2027-10-24 | 5 | 6 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 323 | 2027-10-25 | shape-shift-medium-2027-10-25 | 4 | 280 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 324 | 2027-10-26 | shape-shift-medium-2027-10-26 | 4 | 8 | 120 | true | true | true | true | 3 | 2 | 2 | ✅ |
| 325 | 2027-10-27 | shape-shift-medium-2027-10-27 | 5 | 10 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 326 | 2027-10-28 | shape-shift-medium-2027-10-28 | 4 | 200 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 327 | 2027-10-29 | shape-shift-medium-2027-10-29 | 4 | 300 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 328 | 2027-10-30 | shape-shift-medium-2027-10-30 | 5 | 280 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 329 | 2027-10-31 | shape-shift-medium-2027-10-31 | 4 | 80 | 24 | true | true | true | true | 3 | 2 | 13 | ✅ |
| 330 | 2027-11-01 | shape-shift-medium-2027-11-01 | 5 | 36 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 331 | 2027-11-02 | shape-shift-medium-2027-11-02 | 4 | 280 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 332 | 2027-11-03 | shape-shift-medium-2027-11-03 | 4 | 90 | 24 | true | true | true | true | 3 | 2 | 2 | ✅ |
| 333 | 2027-11-04 | shape-shift-medium-2027-11-04 | 4 | 54 | 24 | true | true | true | true | 7 | 6 | 3 | ✅ |
| 334 | 2027-11-05 | shape-shift-medium-2027-11-05 | 5 | 8 | 24 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 335 | 2027-11-06 | shape-shift-medium-2027-11-06 | 4 | 280 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 336 | 2027-11-07 | shape-shift-medium-2027-11-07 | 4 | 24 | 120 | true | true | true | true | 9 | 8 | 4 | ✅ |
| 337 | 2027-11-08 | shape-shift-medium-2027-11-08 | 5 | 70 | 6 | true | true | true | true | 20 | 19 | 8 | ✅ |
| 338 | 2027-11-09 | shape-shift-medium-2027-11-09 | 4 | 80 | 24 | true | true | true | true | 11 | 10 | 9 | ✅ |
| 339 | 2027-11-10 | shape-shift-medium-2027-11-10 | 5 | 100 | 6 | true | true | true | true | 6 | 5 | 3 | ✅ |
| 340 | 2027-11-11 | shape-shift-medium-2027-11-11 | 5 | 18 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 341 | 2027-11-12 | shape-shift-medium-2027-11-12 | 5 | 30 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 342 | 2027-11-13 | shape-shift-medium-2027-11-13 | 5 | 16 | 24 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 343 | 2027-11-14 | shape-shift-medium-2027-11-14 | 4 | 162 | 24 | true | true | true | true | 1 | 0 | 4 | ✅ |
| 344 | 2027-11-15 | shape-shift-medium-2027-11-15 | 5 | 60 | 6 | true | true | true | true | 10 | 9 | 5 | ✅ |
| 345 | 2027-11-16 | shape-shift-medium-2027-11-16 | 4 | 120 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 346 | 2027-11-17 | shape-shift-medium-2027-11-17 | 5 | 20 | 24 | true | true | true | true | 6 | 5 | 2 | ✅ |
| 347 | 2027-11-18 | shape-shift-medium-2027-11-18 | 5 | 72 | 6 | true | true | true | true | 10 | 9 | 17 | ✅ |
| 348 | 2027-11-19 | shape-shift-medium-2027-11-19 | 5 | 40 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 349 | 2027-11-20 | shape-shift-medium-2027-11-20 | 4 | 150 | 24 | true | true | true | true | 7 | 6 | 4 | ✅ |
| 350 | 2027-11-21 | shape-shift-medium-2027-11-21 | 5 | 6 | 24 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 351 | 2027-11-22 | shape-shift-medium-2027-11-22 | 4 | 30 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 352 | 2027-11-23 | shape-shift-medium-2027-11-23 | 5 | 10 | 24 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 353 | 2027-11-24 | shape-shift-medium-2027-11-24 | 4 | 60 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 354 | 2027-11-25 | shape-shift-medium-2027-11-25 | 5 | 60 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 355 | 2027-11-26 | shape-shift-medium-2027-11-26 | 5 | 20 | 6 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 356 | 2027-11-27 | shape-shift-medium-2027-11-27 | 4 | 140 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 357 | 2027-11-28 | shape-shift-medium-2027-11-28 | 4 | 108 | 24 | true | true | true | true | 3 | 2 | 2 | ✅ |
| 358 | 2027-11-29 | shape-shift-medium-2027-11-29 | 4 | 256 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 359 | 2027-11-30 | shape-shift-medium-2027-11-30 | 5 | 24 | 6 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 360 | 2027-12-01 | shape-shift-medium-2027-12-01 | 4 | 150 | 24 | true | true | true | true | 7 | 6 | 5 | ✅ |
| 361 | 2027-12-02 | shape-shift-medium-2027-12-02 | 5 | 280 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 362 | 2027-12-03 | shape-shift-medium-2027-12-03 | 4 | 210 | 24 | true | true | true | true | 15 | 14 | 7 | ✅ |
| 363 | 2027-12-04 | shape-shift-medium-2027-12-04 | 4 | 240 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 364 | 2027-12-05 | shape-shift-medium-2027-12-05 | 5 | 150 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 365 | 2027-12-06 | shape-shift-medium-2027-12-06 | 5 | 108 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
