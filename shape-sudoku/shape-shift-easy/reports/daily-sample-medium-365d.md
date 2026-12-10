# Shape Shift – medium : daily challenge sample verification

- Time zone: `Asia/Tokyo`
- Difficulty: `medium`
- ID template: `shape-shift-medium-YYYY-MM-DD`
- Rule version: `shape-shift-easy-rules-v3`
- Difficulty floor (min recorded deductions): 30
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
| total rejected candidates | 3195 |
| max attempts in one day | 66 |
| average attempts per day | 9.75 |
| days that needed the deterministic fallback | 0 |
| generation time (total / avg / max) | 13778 ms / 18.88 ms / 139 ms |
| average logic steps | 31.8 |
| givens range | 3–4 |

## Duplication

| metric | value |
| --- | --- |
| distinct payloads | 342 / 365 |
| duplicate payload days | 23 |
| distinct up to mirror symmetry (round-2 metric) | 330 / 365 |
| mirror-equivalent days (round-2 metric) | 35 |
| distinct up to the FULL symmetry group | 262 / 365 |
| days equivalent to an earlier day (full group) | 103 |

Equivalence kinds (a day equivalent to an earlier day, by transform):

- `mirror+complement`: 10
- `identity`: 18
- `swap46+identity`: 12
- `mirror+identity`: 19
- `complement`: 9
- `swap46+complement`: 17
- `mirror+swap46+identity`: 5
- `mirror+swap46+complement`: 13

## Strict release run (canonical dedup, rule version in identity)

| metric | value |
| --- | --- |
| published entries | 365 / 365 |
| distinct canonical signatures | 365 |
| unfillable days (reported, never repeated) | 0 |

Naive stream collisions the strict dedup replaced:

- `mirror+swap46+identity`: 15
- `identity`: 13
- `mirror+complement`: 19
- `mirror+swap46+complement`: 13
- `mirror+identity`: 19
- `swap46+complement`: 21
- `swap46+identity`: 10
- `complement`: 12

No failures: every day generated a legal, unique, gate-passing, guess-free puzzle.

## Per-day detail

| # | date | puzzle id | givens | noFold | noVein | gate | logic | usedB | usedC | attempts | rej | ms | ok |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-07 | shape-shift-medium-2026-12-07 | 3 | 16 | 6 | true | true | true | true | 11 | 10 | 95 | ✅ |
| 2 | 2026-12-08 | shape-shift-medium-2026-12-08 | 4 | 8 | 6 | true | true | true | true | 4 | 3 | 7 | ✅ |
| 3 | 2026-12-09 | shape-shift-medium-2026-12-09 | 3 | 20 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 4 | 2026-12-10 | shape-shift-medium-2026-12-10 | 4 | 8 | 6 | true | true | true | true | 8 | 7 | 12 | ✅ |
| 5 | 2026-12-11 | shape-shift-medium-2026-12-11 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 6 | 2026-12-12 | shape-shift-medium-2026-12-12 | 3 | 20 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 7 | 2026-12-13 | shape-shift-medium-2026-12-13 | 3 | 48 | 6 | true | true | true | true | 19 | 18 | 26 | ✅ |
| 8 | 2026-12-14 | shape-shift-medium-2026-12-14 | 3 | 36 | 6 | true | true | true | true | 7 | 6 | 12 | ✅ |
| 9 | 2026-12-15 | shape-shift-medium-2026-12-15 | 3 | 40 | 6 | true | true | true | true | 7 | 6 | 8 | ✅ |
| 10 | 2026-12-16 | shape-shift-medium-2026-12-16 | 3 | 24 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 11 | 2026-12-17 | shape-shift-medium-2026-12-17 | 3 | 60 | 6 | true | true | true | true | 19 | 18 | 30 | ✅ |
| 12 | 2026-12-18 | shape-shift-medium-2026-12-18 | 3 | 48 | 6 | true | true | true | true | 11 | 10 | 14 | ✅ |
| 13 | 2026-12-19 | shape-shift-medium-2026-12-19 | 4 | 12 | 6 | true | true | true | true | 6 | 5 | 9 | ✅ |
| 14 | 2026-12-20 | shape-shift-medium-2026-12-20 | 4 | 4 | 6 | true | true | true | true | 26 | 25 | 33 | ✅ |
| 15 | 2026-12-21 | shape-shift-medium-2026-12-21 | 4 | 4 | 6 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 16 | 2026-12-22 | shape-shift-medium-2026-12-22 | 4 | 20 | 6 | true | true | true | true | 8 | 7 | 12 | ✅ |
| 17 | 2026-12-23 | shape-shift-medium-2026-12-23 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 18 | 2026-12-24 | shape-shift-medium-2026-12-24 | 3 | 80 | 6 | true | true | true | true | 3 | 2 | 5 | ✅ |
| 19 | 2026-12-25 | shape-shift-medium-2026-12-25 | 3 | 24 | 6 | true | true | true | true | 11 | 10 | 14 | ✅ |
| 20 | 2026-12-26 | shape-shift-medium-2026-12-26 | 3 | 48 | 6 | true | true | true | true | 13 | 12 | 15 | ✅ |
| 21 | 2026-12-27 | shape-shift-medium-2026-12-27 | 3 | 32 | 6 | true | true | true | true | 13 | 12 | 17 | ✅ |
| 22 | 2026-12-28 | shape-shift-medium-2026-12-28 | 3 | 16 | 6 | true | true | true | true | 23 | 22 | 34 | ✅ |
| 23 | 2026-12-29 | shape-shift-medium-2026-12-29 | 4 | 4 | 6 | true | true | true | true | 22 | 21 | 31 | ✅ |
| 24 | 2026-12-30 | shape-shift-medium-2026-12-30 | 3 | 20 | 6 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 25 | 2026-12-31 | shape-shift-medium-2026-12-31 | 4 | 4 | 6 | true | true | true | true | 10 | 9 | 12 | ✅ |
| 26 | 2027-01-01 | shape-shift-medium-2027-01-01 | 4 | 18 | 6 | true | true | true | true | 20 | 19 | 36 | ✅ |
| 27 | 2027-01-02 | shape-shift-medium-2027-01-02 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 4 | ✅ |
| 28 | 2027-01-03 | shape-shift-medium-2027-01-03 | 4 | 8 | 6 | true | true | true | true | 6 | 5 | 8 | ✅ |
| 29 | 2027-01-04 | shape-shift-medium-2027-01-04 | 3 | 64 | 6 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 30 | 2027-01-05 | shape-shift-medium-2027-01-05 | 3 | 48 | 6 | true | true | true | true | 19 | 18 | 24 | ✅ |
| 31 | 2027-01-06 | shape-shift-medium-2027-01-06 | 3 | 28 | 6 | true | true | true | true | 3 | 2 | 5 | ✅ |
| 32 | 2027-01-07 | shape-shift-medium-2027-01-07 | 4 | 16 | 6 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 33 | 2027-01-08 | shape-shift-medium-2027-01-08 | 4 | 3 | 6 | true | true | true | true | 6 | 5 | 9 | ✅ |
| 34 | 2027-01-09 | shape-shift-medium-2027-01-09 | 3 | 64 | 6 | true | true | true | true | 7 | 6 | 10 | ✅ |
| 35 | 2027-01-10 | shape-shift-medium-2027-01-10 | 4 | 8 | 6 | true | true | true | true | 60 | 59 | 85 | ✅ |
| 36 | 2027-01-11 | shape-shift-medium-2027-01-11 | 3 | 16 | 6 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 37 | 2027-01-12 | shape-shift-medium-2027-01-12 | 4 | 32 | 6 | true | true | true | true | 12 | 11 | 16 | ✅ |
| 38 | 2027-01-13 | shape-shift-medium-2027-01-13 | 3 | 28 | 6 | true | true | true | true | 9 | 8 | 14 | ✅ |
| 39 | 2027-01-14 | shape-shift-medium-2027-01-14 | 4 | 18 | 6 | true | true | true | true | 8 | 7 | 11 | ✅ |
| 40 | 2027-01-15 | shape-shift-medium-2027-01-15 | 3 | 80 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 41 | 2027-01-16 | shape-shift-medium-2027-01-16 | 3 | 40 | 6 | true | true | true | true | 7 | 6 | 7 | ✅ |
| 42 | 2027-01-17 | shape-shift-medium-2027-01-17 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 43 | 2027-01-18 | shape-shift-medium-2027-01-18 | 3 | 112 | 6 | true | true | true | true | 9 | 8 | 12 | ✅ |
| 44 | 2027-01-19 | shape-shift-medium-2027-01-19 | 3 | 40 | 6 | true | true | true | true | 9 | 8 | 10 | ✅ |
| 45 | 2027-01-20 | shape-shift-medium-2027-01-20 | 3 | 8 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 46 | 2027-01-21 | shape-shift-medium-2027-01-21 | 3 | 112 | 6 | true | true | true | true | 27 | 26 | 40 | ✅ |
| 47 | 2027-01-22 | shape-shift-medium-2027-01-22 | 3 | 16 | 6 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 48 | 2027-01-23 | shape-shift-medium-2027-01-23 | 3 | 40 | 6 | true | true | true | true | 9 | 8 | 13 | ✅ |
| 49 | 2027-01-24 | shape-shift-medium-2027-01-24 | 3 | 28 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 50 | 2027-01-25 | shape-shift-medium-2027-01-25 | 3 | 28 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 51 | 2027-01-26 | shape-shift-medium-2027-01-26 | 3 | 20 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 52 | 2027-01-27 | shape-shift-medium-2027-01-27 | 3 | 24 | 6 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 53 | 2027-01-28 | shape-shift-medium-2027-01-28 | 3 | 80 | 6 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 54 | 2027-01-29 | shape-shift-medium-2027-01-29 | 3 | 24 | 6 | true | true | true | true | 13 | 12 | 17 | ✅ |
| 55 | 2027-01-30 | shape-shift-medium-2027-01-30 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 56 | 2027-01-31 | shape-shift-medium-2027-01-31 | 3 | 28 | 6 | true | true | true | true | 9 | 8 | 11 | ✅ |
| 57 | 2027-02-01 | shape-shift-medium-2027-02-01 | 3 | 24 | 6 | true | true | true | true | 7 | 6 | 7 | ✅ |
| 58 | 2027-02-02 | shape-shift-medium-2027-02-02 | 3 | 60 | 6 | true | true | true | true | 11 | 10 | 14 | ✅ |
| 59 | 2027-02-03 | shape-shift-medium-2027-02-03 | 3 | 20 | 6 | true | true | true | true | 7 | 6 | 9 | ✅ |
| 60 | 2027-02-04 | shape-shift-medium-2027-02-04 | 4 | 4 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 61 | 2027-02-05 | shape-shift-medium-2027-02-05 | 3 | 80 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 62 | 2027-02-06 | shape-shift-medium-2027-02-06 | 3 | 36 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 63 | 2027-02-07 | shape-shift-medium-2027-02-07 | 3 | 36 | 6 | true | true | true | true | 35 | 34 | 41 | ✅ |
| 64 | 2027-02-08 | shape-shift-medium-2027-02-08 | 3 | 84 | 6 | true | true | true | true | 19 | 18 | 21 | ✅ |
| 65 | 2027-02-09 | shape-shift-medium-2027-02-09 | 3 | 32 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 66 | 2027-02-10 | shape-shift-medium-2027-02-10 | 3 | 32 | 6 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 67 | 2027-02-11 | shape-shift-medium-2027-02-11 | 4 | 4 | 6 | true | true | true | true | 16 | 15 | 19 | ✅ |
| 68 | 2027-02-12 | shape-shift-medium-2027-02-12 | 4 | 4 | 6 | true | true | true | true | 12 | 11 | 19 | ✅ |
| 69 | 2027-02-13 | shape-shift-medium-2027-02-13 | 3 | 40 | 6 | true | true | true | true | 13 | 12 | 19 | ✅ |
| 70 | 2027-02-14 | shape-shift-medium-2027-02-14 | 3 | 80 | 6 | true | true | true | true | 3 | 2 | 5 | ✅ |
| 71 | 2027-02-15 | shape-shift-medium-2027-02-15 | 3 | 96 | 6 | true | true | true | true | 13 | 12 | 19 | ✅ |
| 72 | 2027-02-16 | shape-shift-medium-2027-02-16 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 73 | 2027-02-17 | shape-shift-medium-2027-02-17 | 3 | 16 | 6 | true | true | true | true | 11 | 10 | 12 | ✅ |
| 74 | 2027-02-18 | shape-shift-medium-2027-02-18 | 3 | 12 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 75 | 2027-02-19 | shape-shift-medium-2027-02-19 | 3 | 16 | 6 | true | true | true | true | 9 | 8 | 11 | ✅ |
| 76 | 2027-02-20 | shape-shift-medium-2027-02-20 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 77 | 2027-02-21 | shape-shift-medium-2027-02-21 | 4 | 20 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 78 | 2027-02-22 | shape-shift-medium-2027-02-22 | 3 | 20 | 6 | true | true | true | true | 17 | 16 | 22 | ✅ |
| 79 | 2027-02-23 | shape-shift-medium-2027-02-23 | 3 | 80 | 6 | true | true | true | true | 9 | 8 | 11 | ✅ |
| 80 | 2027-02-24 | shape-shift-medium-2027-02-24 | 3 | 40 | 6 | true | true | true | true | 25 | 24 | 31 | ✅ |
| 81 | 2027-02-25 | shape-shift-medium-2027-02-25 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 82 | 2027-02-26 | shape-shift-medium-2027-02-26 | 3 | 12 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 83 | 2027-02-27 | shape-shift-medium-2027-02-27 | 3 | 60 | 6 | true | true | true | true | 9 | 8 | 13 | ✅ |
| 84 | 2027-02-28 | shape-shift-medium-2027-02-28 | 3 | 40 | 6 | true | true | true | true | 13 | 12 | 18 | ✅ |
| 85 | 2027-03-01 | shape-shift-medium-2027-03-01 | 3 | 8 | 24 | true | true | true | true | 5 | 4 | 5 | ✅ |
| 86 | 2027-03-02 | shape-shift-medium-2027-03-02 | 3 | 40 | 6 | true | true | true | true | 11 | 10 | 14 | ✅ |
| 87 | 2027-03-03 | shape-shift-medium-2027-03-03 | 3 | 48 | 6 | true | true | true | true | 7 | 6 | 9 | ✅ |
| 88 | 2027-03-04 | shape-shift-medium-2027-03-04 | 3 | 60 | 6 | true | true | true | true | 17 | 16 | 22 | ✅ |
| 89 | 2027-03-05 | shape-shift-medium-2027-03-05 | 3 | 40 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 90 | 2027-03-06 | shape-shift-medium-2027-03-06 | 3 | 60 | 6 | true | true | true | true | 5 | 4 | 8 | ✅ |
| 91 | 2027-03-07 | shape-shift-medium-2027-03-07 | 3 | 48 | 6 | true | true | true | true | 5 | 4 | 7 | ✅ |
| 92 | 2027-03-08 | shape-shift-medium-2027-03-08 | 3 | 40 | 6 | true | true | true | true | 7 | 6 | 10 | ✅ |
| 93 | 2027-03-09 | shape-shift-medium-2027-03-09 | 3 | 64 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 94 | 2027-03-10 | shape-shift-medium-2027-03-10 | 3 | 40 | 6 | true | true | true | true | 9 | 8 | 13 | ✅ |
| 95 | 2027-03-11 | shape-shift-medium-2027-03-11 | 3 | 64 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 96 | 2027-03-12 | shape-shift-medium-2027-03-12 | 3 | 32 | 6 | true | true | true | true | 7 | 6 | 10 | ✅ |
| 97 | 2027-03-13 | shape-shift-medium-2027-03-13 | 3 | 16 | 6 | true | true | true | true | 45 | 44 | 56 | ✅ |
| 98 | 2027-03-14 | shape-shift-medium-2027-03-14 | 3 | 36 | 6 | true | true | true | true | 17 | 16 | 23 | ✅ |
| 99 | 2027-03-15 | shape-shift-medium-2027-03-15 | 4 | 8 | 6 | true | true | true | true | 38 | 37 | 48 | ✅ |
| 100 | 2027-03-16 | shape-shift-medium-2027-03-16 | 4 | 9 | 6 | true | true | true | true | 26 | 25 | 36 | ✅ |
| 101 | 2027-03-17 | shape-shift-medium-2027-03-17 | 3 | 32 | 6 | true | true | true | true | 13 | 12 | 15 | ✅ |
| 102 | 2027-03-18 | shape-shift-medium-2027-03-18 | 3 | 48 | 6 | true | true | true | true | 13 | 12 | 17 | ✅ |
| 103 | 2027-03-19 | shape-shift-medium-2027-03-19 | 3 | 16 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 104 | 2027-03-20 | shape-shift-medium-2027-03-20 | 3 | 20 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 105 | 2027-03-21 | shape-shift-medium-2027-03-21 | 3 | 24 | 6 | true | true | true | true | 23 | 22 | 35 | ✅ |
| 106 | 2027-03-22 | shape-shift-medium-2027-03-22 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 107 | 2027-03-23 | shape-shift-medium-2027-03-23 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 4 | ✅ |
| 108 | 2027-03-24 | shape-shift-medium-2027-03-24 | 4 | 24 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 109 | 2027-03-25 | shape-shift-medium-2027-03-25 | 3 | 24 | 6 | true | true | true | true | 5 | 4 | 14 | ✅ |
| 110 | 2027-03-26 | shape-shift-medium-2027-03-26 | 4 | 16 | 6 | true | true | true | true | 24 | 23 | 62 | ✅ |
| 111 | 2027-03-27 | shape-shift-medium-2027-03-27 | 3 | 48 | 6 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 112 | 2027-03-28 | shape-shift-medium-2027-03-28 | 3 | 96 | 6 | true | true | true | true | 33 | 32 | 46 | ✅ |
| 113 | 2027-03-29 | shape-shift-medium-2027-03-29 | 3 | 48 | 6 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 114 | 2027-03-30 | shape-shift-medium-2027-03-30 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 115 | 2027-03-31 | shape-shift-medium-2027-03-31 | 3 | 20 | 6 | true | true | true | true | 9 | 8 | 10 | ✅ |
| 116 | 2027-04-01 | shape-shift-medium-2027-04-01 | 3 | 48 | 6 | true | true | true | true | 27 | 26 | 32 | ✅ |
| 117 | 2027-04-02 | shape-shift-medium-2027-04-02 | 4 | 6 | 6 | true | true | true | true | 12 | 11 | 19 | ✅ |
| 118 | 2027-04-03 | shape-shift-medium-2027-04-03 | 3 | 48 | 6 | true | true | true | true | 19 | 18 | 24 | ✅ |
| 119 | 2027-04-04 | shape-shift-medium-2027-04-04 | 3 | 84 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 120 | 2027-04-05 | shape-shift-medium-2027-04-05 | 3 | 24 | 6 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 121 | 2027-04-06 | shape-shift-medium-2027-04-06 | 3 | 60 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 122 | 2027-04-07 | shape-shift-medium-2027-04-07 | 3 | 40 | 6 | true | true | true | true | 15 | 14 | 19 | ✅ |
| 123 | 2027-04-08 | shape-shift-medium-2027-04-08 | 3 | 12 | 6 | true | true | true | true | 15 | 14 | 21 | ✅ |
| 124 | 2027-04-09 | shape-shift-medium-2027-04-09 | 3 | 4 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 125 | 2027-04-10 | shape-shift-medium-2027-04-10 | 3 | 16 | 6 | true | true | true | true | 9 | 8 | 14 | ✅ |
| 126 | 2027-04-11 | shape-shift-medium-2027-04-11 | 3 | 16 | 6 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 127 | 2027-04-12 | shape-shift-medium-2027-04-12 | 3 | 36 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 128 | 2027-04-13 | shape-shift-medium-2027-04-13 | 3 | 40 | 6 | true | true | true | true | 31 | 30 | 49 | ✅ |
| 129 | 2027-04-14 | shape-shift-medium-2027-04-14 | 3 | 112 | 6 | true | true | true | true | 25 | 24 | 29 | ✅ |
| 130 | 2027-04-15 | shape-shift-medium-2027-04-15 | 3 | 40 | 6 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 131 | 2027-04-16 | shape-shift-medium-2027-04-16 | 3 | 84 | 6 | true | true | true | true | 9 | 8 | 10 | ✅ |
| 132 | 2027-04-17 | shape-shift-medium-2027-04-17 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 133 | 2027-04-18 | shape-shift-medium-2027-04-18 | 3 | 48 | 6 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 134 | 2027-04-19 | shape-shift-medium-2027-04-19 | 3 | 48 | 6 | true | true | true | true | 9 | 8 | 11 | ✅ |
| 135 | 2027-04-20 | shape-shift-medium-2027-04-20 | 3 | 28 | 6 | true | true | true | true | 9 | 8 | 12 | ✅ |
| 136 | 2027-04-21 | shape-shift-medium-2027-04-21 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 137 | 2027-04-22 | shape-shift-medium-2027-04-22 | 4 | 8 | 6 | true | true | true | true | 10 | 9 | 15 | ✅ |
| 138 | 2027-04-23 | shape-shift-medium-2027-04-23 | 4 | 12 | 6 | true | true | true | true | 16 | 15 | 23 | ✅ |
| 139 | 2027-04-24 | shape-shift-medium-2027-04-24 | 4 | 6 | 6 | true | true | true | true | 4 | 3 | 7 | ✅ |
| 140 | 2027-04-25 | shape-shift-medium-2027-04-25 | 3 | 24 | 6 | true | true | true | true | 7 | 6 | 11 | ✅ |
| 141 | 2027-04-26 | shape-shift-medium-2027-04-26 | 4 | 4 | 6 | true | true | true | true | 12 | 11 | 19 | ✅ |
| 142 | 2027-04-27 | shape-shift-medium-2027-04-27 | 4 | 8 | 6 | true | true | true | true | 4 | 3 | 7 | ✅ |
| 143 | 2027-04-28 | shape-shift-medium-2027-04-28 | 4 | 4 | 6 | true | true | true | true | 8 | 7 | 13 | ✅ |
| 144 | 2027-04-29 | shape-shift-medium-2027-04-29 | 3 | 24 | 6 | true | true | true | true | 15 | 14 | 19 | ✅ |
| 145 | 2027-04-30 | shape-shift-medium-2027-04-30 | 3 | 20 | 6 | true | true | true | true | 31 | 30 | 52 | ✅ |
| 146 | 2027-05-01 | shape-shift-medium-2027-05-01 | 3 | 60 | 6 | true | true | true | true | 27 | 26 | 45 | ✅ |
| 147 | 2027-05-02 | shape-shift-medium-2027-05-02 | 4 | 4 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 148 | 2027-05-03 | shape-shift-medium-2027-05-03 | 4 | 6 | 6 | true | true | true | true | 12 | 11 | 22 | ✅ |
| 149 | 2027-05-04 | shape-shift-medium-2027-05-04 | 3 | 16 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 150 | 2027-05-05 | shape-shift-medium-2027-05-05 | 3 | 16 | 6 | true | true | true | true | 3 | 2 | 6 | ✅ |
| 151 | 2027-05-06 | shape-shift-medium-2027-05-06 | 3 | 96 | 6 | true | true | true | true | 17 | 16 | 30 | ✅ |
| 152 | 2027-05-07 | shape-shift-medium-2027-05-07 | 3 | 24 | 6 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 153 | 2027-05-08 | shape-shift-medium-2027-05-08 | 3 | 60 | 6 | true | true | true | true | 17 | 16 | 26 | ✅ |
| 154 | 2027-05-09 | shape-shift-medium-2027-05-09 | 3 | 32 | 6 | true | true | true | true | 3 | 2 | 9 | ✅ |
| 155 | 2027-05-10 | shape-shift-medium-2027-05-10 | 3 | 20 | 6 | true | true | true | true | 45 | 44 | 85 | ✅ |
| 156 | 2027-05-11 | shape-shift-medium-2027-05-11 | 3 | 12 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 157 | 2027-05-12 | shape-shift-medium-2027-05-12 | 3 | 64 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 158 | 2027-05-13 | shape-shift-medium-2027-05-13 | 3 | 16 | 6 | true | true | true | true | 7 | 6 | 8 | ✅ |
| 159 | 2027-05-14 | shape-shift-medium-2027-05-14 | 3 | 40 | 6 | true | true | true | true | 5 | 4 | 8 | ✅ |
| 160 | 2027-05-15 | shape-shift-medium-2027-05-15 | 4 | 16 | 6 | true | true | true | true | 2 | 1 | 16 | ✅ |
| 161 | 2027-05-16 | shape-shift-medium-2027-05-16 | 4 | 12 | 6 | true | true | true | true | 14 | 13 | 63 | ✅ |
| 162 | 2027-05-17 | shape-shift-medium-2027-05-17 | 3 | 16 | 6 | true | true | true | true | 23 | 22 | 61 | ✅ |
| 163 | 2027-05-18 | shape-shift-medium-2027-05-18 | 4 | 8 | 6 | true | true | true | true | 12 | 11 | 40 | ✅ |
| 164 | 2027-05-19 | shape-shift-medium-2027-05-19 | 4 | 8 | 6 | true | true | true | true | 4 | 3 | 12 | ✅ |
| 165 | 2027-05-20 | shape-shift-medium-2027-05-20 | 3 | 60 | 6 | true | true | true | true | 9 | 8 | 24 | ✅ |
| 166 | 2027-05-21 | shape-shift-medium-2027-05-21 | 3 | 24 | 6 | true | true | true | true | 13 | 12 | 46 | ✅ |
| 167 | 2027-05-22 | shape-shift-medium-2027-05-22 | 3 | 80 | 6 | true | true | true | true | 5 | 4 | 18 | ✅ |
| 168 | 2027-05-23 | shape-shift-medium-2027-05-23 | 3 | 32 | 6 | true | true | true | true | 3 | 2 | 8 | ✅ |
| 169 | 2027-05-24 | shape-shift-medium-2027-05-24 | 4 | 12 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 170 | 2027-05-25 | shape-shift-medium-2027-05-25 | 4 | 4 | 6 | true | true | true | true | 12 | 11 | 32 | ✅ |
| 171 | 2027-05-26 | shape-shift-medium-2027-05-26 | 4 | 24 | 6 | true | true | true | true | 20 | 19 | 49 | ✅ |
| 172 | 2027-05-27 | shape-shift-medium-2027-05-27 | 3 | 56 | 6 | true | true | true | true | 7 | 6 | 16 | ✅ |
| 173 | 2027-05-28 | shape-shift-medium-2027-05-28 | 4 | 8 | 6 | true | true | true | true | 2 | 1 | 6 | ✅ |
| 174 | 2027-05-29 | shape-shift-medium-2027-05-29 | 4 | 4 | 6 | true | true | true | true | 8 | 7 | 21 | ✅ |
| 175 | 2027-05-30 | shape-shift-medium-2027-05-30 | 4 | 20 | 6 | true | true | true | true | 2 | 1 | 6 | ✅ |
| 176 | 2027-05-31 | shape-shift-medium-2027-05-31 | 4 | 8 | 6 | true | true | true | true | 8 | 7 | 19 | ✅ |
| 177 | 2027-06-01 | shape-shift-medium-2027-06-01 | 4 | 72 | 6 | true | true | true | true | 46 | 45 | 121 | ✅ |
| 178 | 2027-06-02 | shape-shift-medium-2027-06-02 | 4 | 8 | 6 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 179 | 2027-06-03 | shape-shift-medium-2027-06-03 | 3 | 16 | 6 | true | true | true | true | 11 | 10 | 23 | ✅ |
| 180 | 2027-06-04 | shape-shift-medium-2027-06-04 | 4 | 4 | 6 | true | true | true | true | 14 | 13 | 36 | ✅ |
| 181 | 2027-06-05 | shape-shift-medium-2027-06-05 | 4 | 8 | 6 | true | true | true | true | 22 | 21 | 55 | ✅ |
| 182 | 2027-06-06 | shape-shift-medium-2027-06-06 | 3 | 20 | 24 | true | true | true | true | 15 | 14 | 36 | ✅ |
| 183 | 2027-06-07 | shape-shift-medium-2027-06-07 | 3 | 20 | 6 | true | true | true | true | 15 | 14 | 43 | ✅ |
| 184 | 2027-06-08 | shape-shift-medium-2027-06-08 | 3 | 64 | 6 | true | true | true | true | 7 | 6 | 16 | ✅ |
| 185 | 2027-06-09 | shape-shift-medium-2027-06-09 | 3 | 12 | 6 | true | true | true | true | 3 | 2 | 9 | ✅ |
| 186 | 2027-06-10 | shape-shift-medium-2027-06-10 | 3 | 16 | 6 | true | true | true | true | 9 | 8 | 26 | ✅ |
| 187 | 2027-06-11 | shape-shift-medium-2027-06-11 | 3 | 12 | 6 | true | true | true | true | 3 | 2 | 9 | ✅ |
| 188 | 2027-06-12 | shape-shift-medium-2027-06-12 | 4 | 8 | 6 | true | true | true | true | 12 | 11 | 31 | ✅ |
| 189 | 2027-06-13 | shape-shift-medium-2027-06-13 | 3 | 48 | 6 | true | true | true | true | 25 | 24 | 59 | ✅ |
| 190 | 2027-06-14 | shape-shift-medium-2027-06-14 | 3 | 36 | 6 | true | true | true | true | 7 | 6 | 18 | ✅ |
| 191 | 2027-06-15 | shape-shift-medium-2027-06-15 | 4 | 8 | 6 | true | true | true | true | 6 | 5 | 16 | ✅ |
| 192 | 2027-06-16 | shape-shift-medium-2027-06-16 | 3 | 36 | 6 | true | true | true | true | 3 | 2 | 10 | ✅ |
| 193 | 2027-06-17 | shape-shift-medium-2027-06-17 | 3 | 80 | 6 | true | true | true | true | 3 | 2 | 8 | ✅ |
| 194 | 2027-06-18 | shape-shift-medium-2027-06-18 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 195 | 2027-06-19 | shape-shift-medium-2027-06-19 | 3 | 16 | 6 | true | true | true | true | 9 | 8 | 14 | ✅ |
| 196 | 2027-06-20 | shape-shift-medium-2027-06-20 | 3 | 20 | 6 | true | true | true | true | 21 | 20 | 66 | ✅ |
| 197 | 2027-06-21 | shape-shift-medium-2027-06-21 | 3 | 24 | 6 | true | true | true | true | 3 | 2 | 7 | ✅ |
| 198 | 2027-06-22 | shape-shift-medium-2027-06-22 | 3 | 60 | 6 | true | true | true | true | 17 | 16 | 44 | ✅ |
| 199 | 2027-06-23 | shape-shift-medium-2027-06-23 | 3 | 48 | 6 | true | true | true | true | 7 | 6 | 18 | ✅ |
| 200 | 2027-06-24 | shape-shift-medium-2027-06-24 | 4 | 3 | 6 | true | true | true | true | 14 | 13 | 32 | ✅ |
| 201 | 2027-06-25 | shape-shift-medium-2027-06-25 | 4 | 16 | 6 | true | true | true | true | 8 | 7 | 20 | ✅ |
| 202 | 2027-06-26 | shape-shift-medium-2027-06-26 | 3 | 16 | 6 | true | true | true | true | 3 | 2 | 8 | ✅ |
| 203 | 2027-06-27 | shape-shift-medium-2027-06-27 | 4 | 12 | 6 | true | true | true | true | 26 | 25 | 70 | ✅ |
| 204 | 2027-06-28 | shape-shift-medium-2027-06-28 | 3 | 32 | 6 | true | true | true | true | 7 | 6 | 20 | ✅ |
| 205 | 2027-06-29 | shape-shift-medium-2027-06-29 | 4 | 4 | 6 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 206 | 2027-06-30 | shape-shift-medium-2027-06-30 | 3 | 60 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 207 | 2027-07-01 | shape-shift-medium-2027-07-01 | 3 | 60 | 6 | true | true | true | true | 3 | 2 | 7 | ✅ |
| 208 | 2027-07-02 | shape-shift-medium-2027-07-02 | 3 | 80 | 6 | true | true | true | true | 13 | 12 | 32 | ✅ |
| 209 | 2027-07-03 | shape-shift-medium-2027-07-03 | 3 | 60 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 210 | 2027-07-04 | shape-shift-medium-2027-07-04 | 3 | 20 | 6 | true | true | true | true | 3 | 2 | 5 | ✅ |
| 211 | 2027-07-05 | shape-shift-medium-2027-07-05 | 4 | 4 | 6 | true | true | true | true | 16 | 15 | 36 | ✅ |
| 212 | 2027-07-06 | shape-shift-medium-2027-07-06 | 3 | 48 | 6 | true | true | true | true | 9 | 8 | 19 | ✅ |
| 213 | 2027-07-07 | shape-shift-medium-2027-07-07 | 3 | 16 | 6 | true | true | true | true | 5 | 4 | 10 | ✅ |
| 214 | 2027-07-08 | shape-shift-medium-2027-07-08 | 3 | 28 | 6 | true | true | true | true | 9 | 8 | 20 | ✅ |
| 215 | 2027-07-09 | shape-shift-medium-2027-07-09 | 4 | 8 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 216 | 2027-07-10 | shape-shift-medium-2027-07-10 | 3 | 12 | 6 | true | true | true | true | 15 | 14 | 33 | ✅ |
| 217 | 2027-07-11 | shape-shift-medium-2027-07-11 | 3 | 80 | 6 | true | true | true | true | 11 | 10 | 25 | ✅ |
| 218 | 2027-07-12 | shape-shift-medium-2027-07-12 | 3 | 32 | 6 | true | true | true | true | 5 | 4 | 14 | ✅ |
| 219 | 2027-07-13 | shape-shift-medium-2027-07-13 | 4 | 8 | 6 | true | true | true | true | 20 | 19 | 41 | ✅ |
| 220 | 2027-07-14 | shape-shift-medium-2027-07-14 | 3 | 16 | 6 | true | true | true | true | 3 | 2 | 9 | ✅ |
| 221 | 2027-07-15 | shape-shift-medium-2027-07-15 | 3 | 28 | 6 | true | true | true | true | 17 | 16 | 32 | ✅ |
| 222 | 2027-07-16 | shape-shift-medium-2027-07-16 | 3 | 24 | 6 | true | true | true | true | 5 | 4 | 18 | ✅ |
| 223 | 2027-07-17 | shape-shift-medium-2027-07-17 | 3 | 32 | 6 | true | true | true | true | 5 | 4 | 10 | ✅ |
| 224 | 2027-07-18 | shape-shift-medium-2027-07-18 | 3 | 40 | 6 | true | true | true | true | 7 | 6 | 12 | ✅ |
| 225 | 2027-07-19 | shape-shift-medium-2027-07-19 | 4 | 8 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 226 | 2027-07-20 | shape-shift-medium-2027-07-20 | 4 | 4 | 6 | true | true | true | true | 4 | 3 | 8 | ✅ |
| 227 | 2027-07-21 | shape-shift-medium-2027-07-21 | 3 | 32 | 6 | true | true | true | true | 21 | 20 | 42 | ✅ |
| 228 | 2027-07-22 | shape-shift-medium-2027-07-22 | 4 | 6 | 6 | true | true | true | true | 4 | 3 | 10 | ✅ |
| 229 | 2027-07-23 | shape-shift-medium-2027-07-23 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 230 | 2027-07-24 | shape-shift-medium-2027-07-24 | 4 | 3 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 231 | 2027-07-25 | shape-shift-medium-2027-07-25 | 3 | 64 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 232 | 2027-07-26 | shape-shift-medium-2027-07-26 | 4 | 24 | 6 | true | true | true | true | 10 | 9 | 24 | ✅ |
| 233 | 2027-07-27 | shape-shift-medium-2027-07-27 | 4 | 8 | 6 | true | true | true | true | 12 | 11 | 34 | ✅ |
| 234 | 2027-07-28 | shape-shift-medium-2027-07-28 | 3 | 24 | 6 | true | true | true | true | 55 | 54 | 139 | ✅ |
| 235 | 2027-07-29 | shape-shift-medium-2027-07-29 | 4 | 12 | 6 | true | true | true | true | 12 | 11 | 31 | ✅ |
| 236 | 2027-07-30 | shape-shift-medium-2027-07-30 | 3 | 40 | 6 | true | true | true | true | 3 | 2 | 8 | ✅ |
| 237 | 2027-07-31 | shape-shift-medium-2027-07-31 | 4 | 6 | 6 | true | true | true | true | 4 | 3 | 9 | ✅ |
| 238 | 2027-08-01 | shape-shift-medium-2027-08-01 | 3 | 20 | 6 | true | true | true | true | 9 | 8 | 18 | ✅ |
| 239 | 2027-08-02 | shape-shift-medium-2027-08-02 | 3 | 40 | 6 | true | true | true | true | 11 | 10 | 24 | ✅ |
| 240 | 2027-08-03 | shape-shift-medium-2027-08-03 | 3 | 40 | 6 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 241 | 2027-08-04 | shape-shift-medium-2027-08-04 | 3 | 28 | 6 | true | true | true | true | 7 | 6 | 14 | ✅ |
| 242 | 2027-08-05 | shape-shift-medium-2027-08-05 | 3 | 32 | 6 | true | true | true | true | 5 | 4 | 10 | ✅ |
| 243 | 2027-08-06 | shape-shift-medium-2027-08-06 | 4 | 16 | 6 | true | true | true | true | 4 | 3 | 10 | ✅ |
| 244 | 2027-08-07 | shape-shift-medium-2027-08-07 | 3 | 56 | 6 | true | true | true | true | 5 | 4 | 12 | ✅ |
| 245 | 2027-08-08 | shape-shift-medium-2027-08-08 | 4 | 16 | 6 | true | true | true | true | 14 | 13 | 31 | ✅ |
| 246 | 2027-08-09 | shape-shift-medium-2027-08-09 | 3 | 24 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 247 | 2027-08-10 | shape-shift-medium-2027-08-10 | 4 | 10 | 6 | true | true | true | true | 26 | 25 | 57 | ✅ |
| 248 | 2027-08-11 | shape-shift-medium-2027-08-11 | 3 | 36 | 6 | true | true | true | true | 9 | 8 | 18 | ✅ |
| 249 | 2027-08-12 | shape-shift-medium-2027-08-12 | 3 | 8 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 250 | 2027-08-13 | shape-shift-medium-2027-08-13 | 4 | 24 | 6 | true | true | true | true | 12 | 11 | 28 | ✅ |
| 251 | 2027-08-14 | shape-shift-medium-2027-08-14 | 3 | 36 | 6 | true | true | true | true | 17 | 16 | 26 | ✅ |
| 252 | 2027-08-15 | shape-shift-medium-2027-08-15 | 3 | 24 | 6 | true | true | true | true | 3 | 2 | 7 | ✅ |
| 253 | 2027-08-16 | shape-shift-medium-2027-08-16 | 3 | 8 | 6 | true | true | true | true | 5 | 4 | 10 | ✅ |
| 254 | 2027-08-17 | shape-shift-medium-2027-08-17 | 4 | 4 | 6 | true | true | true | true | 6 | 5 | 11 | ✅ |
| 255 | 2027-08-18 | shape-shift-medium-2027-08-18 | 4 | 8 | 6 | true | true | true | true | 24 | 23 | 53 | ✅ |
| 256 | 2027-08-19 | shape-shift-medium-2027-08-19 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 257 | 2027-08-20 | shape-shift-medium-2027-08-20 | 3 | 64 | 6 | true | true | true | true | 15 | 14 | 22 | ✅ |
| 258 | 2027-08-21 | shape-shift-medium-2027-08-21 | 3 | 40 | 6 | true | true | true | true | 17 | 16 | 41 | ✅ |
| 259 | 2027-08-22 | shape-shift-medium-2027-08-22 | 4 | 2 | 6 | true | true | true | true | 6 | 5 | 11 | ✅ |
| 260 | 2027-08-23 | shape-shift-medium-2027-08-23 | 4 | 6 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 261 | 2027-08-24 | shape-shift-medium-2027-08-24 | 3 | 8 | 24 | true | true | true | true | 9 | 8 | 27 | ✅ |
| 262 | 2027-08-25 | shape-shift-medium-2027-08-25 | 3 | 60 | 6 | true | true | true | true | 19 | 18 | 36 | ✅ |
| 263 | 2027-08-26 | shape-shift-medium-2027-08-26 | 3 | 24 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 264 | 2027-08-27 | shape-shift-medium-2027-08-27 | 3 | 84 | 6 | true | true | true | true | 33 | 32 | 68 | ✅ |
| 265 | 2027-08-28 | shape-shift-medium-2027-08-28 | 3 | 160 | 6 | true | true | true | true | 9 | 8 | 22 | ✅ |
| 266 | 2027-08-29 | shape-shift-medium-2027-08-29 | 4 | 16 | 6 | true | true | true | true | 8 | 7 | 12 | ✅ |
| 267 | 2027-08-30 | shape-shift-medium-2027-08-30 | 4 | 4 | 6 | true | true | true | true | 6 | 5 | 12 | ✅ |
| 268 | 2027-08-31 | shape-shift-medium-2027-08-31 | 3 | 8 | 6 | true | true | true | true | 5 | 4 | 11 | ✅ |
| 269 | 2027-09-01 | shape-shift-medium-2027-09-01 | 4 | 16 | 6 | true | true | true | true | 4 | 3 | 7 | ✅ |
| 270 | 2027-09-02 | shape-shift-medium-2027-09-02 | 3 | 16 | 6 | true | true | true | true | 11 | 10 | 24 | ✅ |
| 271 | 2027-09-03 | shape-shift-medium-2027-09-03 | 4 | 10 | 6 | true | true | true | true | 8 | 7 | 10 | ✅ |
| 272 | 2027-09-04 | shape-shift-medium-2027-09-04 | 3 | 28 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 273 | 2027-09-05 | shape-shift-medium-2027-09-05 | 3 | 48 | 6 | true | true | true | true | 27 | 26 | 123 | ✅ |
| 274 | 2027-09-06 | shape-shift-medium-2027-09-06 | 3 | 60 | 6 | true | true | true | true | 3 | 2 | 10 | ✅ |
| 275 | 2027-09-07 | shape-shift-medium-2027-09-07 | 3 | 80 | 6 | true | true | true | true | 5 | 4 | 7 | ✅ |
| 276 | 2027-09-08 | shape-shift-medium-2027-09-08 | 4 | 16 | 6 | true | true | true | true | 10 | 9 | 27 | ✅ |
| 277 | 2027-09-09 | shape-shift-medium-2027-09-09 | 3 | 24 | 6 | true | true | true | true | 11 | 10 | 28 | ✅ |
| 278 | 2027-09-10 | shape-shift-medium-2027-09-10 | 4 | 6 | 6 | true | true | true | true | 2 | 1 | 6 | ✅ |
| 279 | 2027-09-11 | shape-shift-medium-2027-09-11 | 3 | 16 | 6 | true | true | true | true | 3 | 2 | 8 | ✅ |
| 280 | 2027-09-12 | shape-shift-medium-2027-09-12 | 4 | 4 | 6 | true | true | true | true | 2 | 1 | 5 | ✅ |
| 281 | 2027-09-13 | shape-shift-medium-2027-09-13 | 3 | 84 | 6 | true | true | true | true | 31 | 30 | 62 | ✅ |
| 282 | 2027-09-14 | shape-shift-medium-2027-09-14 | 4 | 3 | 6 | true | true | true | true | 4 | 3 | 12 | ✅ |
| 283 | 2027-09-15 | shape-shift-medium-2027-09-15 | 3 | 80 | 6 | true | true | true | true | 11 | 10 | 27 | ✅ |
| 284 | 2027-09-16 | shape-shift-medium-2027-09-16 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 4 | ✅ |
| 285 | 2027-09-17 | shape-shift-medium-2027-09-17 | 3 | 48 | 6 | true | true | true | true | 17 | 16 | 41 | ✅ |
| 286 | 2027-09-18 | shape-shift-medium-2027-09-18 | 4 | 20 | 6 | true | true | true | true | 28 | 27 | 75 | ✅ |
| 287 | 2027-09-19 | shape-shift-medium-2027-09-19 | 4 | 16 | 6 | true | true | true | true | 2 | 1 | 7 | ✅ |
| 288 | 2027-09-20 | shape-shift-medium-2027-09-20 | 4 | 8 | 6 | true | true | true | true | 10 | 9 | 24 | ✅ |
| 289 | 2027-09-21 | shape-shift-medium-2027-09-21 | 4 | 16 | 6 | true | true | true | true | 24 | 23 | 60 | ✅ |
| 290 | 2027-09-22 | shape-shift-medium-2027-09-22 | 3 | 8 | 24 | true | true | true | true | 27 | 26 | 43 | ✅ |
| 291 | 2027-09-23 | shape-shift-medium-2027-09-23 | 4 | 4 | 6 | true | true | true | true | 10 | 9 | 17 | ✅ |
| 292 | 2027-09-24 | shape-shift-medium-2027-09-24 | 4 | 4 | 6 | true | true | true | true | 16 | 15 | 33 | ✅ |
| 293 | 2027-09-25 | shape-shift-medium-2027-09-25 | 3 | 16 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 294 | 2027-09-26 | shape-shift-medium-2027-09-26 | 3 | 112 | 6 | true | true | true | true | 3 | 2 | 9 | ✅ |
| 295 | 2027-09-27 | shape-shift-medium-2027-09-27 | 4 | 16 | 6 | true | true | true | true | 4 | 3 | 10 | ✅ |
| 296 | 2027-09-28 | shape-shift-medium-2027-09-28 | 3 | 24 | 6 | true | true | true | true | 7 | 6 | 13 | ✅ |
| 297 | 2027-09-29 | shape-shift-medium-2027-09-29 | 4 | 16 | 6 | true | true | true | true | 18 | 17 | 36 | ✅ |
| 298 | 2027-09-30 | shape-shift-medium-2027-09-30 | 4 | 6 | 6 | true | true | true | true | 8 | 7 | 23 | ✅ |
| 299 | 2027-10-01 | shape-shift-medium-2027-10-01 | 4 | 8 | 6 | true | true | true | true | 22 | 21 | 52 | ✅ |
| 300 | 2027-10-02 | shape-shift-medium-2027-10-02 | 3 | 36 | 6 | true | true | true | true | 15 | 14 | 32 | ✅ |
| 301 | 2027-10-03 | shape-shift-medium-2027-10-03 | 3 | 40 | 6 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 302 | 2027-10-04 | shape-shift-medium-2027-10-04 | 3 | 28 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 303 | 2027-10-05 | shape-shift-medium-2027-10-05 | 3 | 40 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 304 | 2027-10-06 | shape-shift-medium-2027-10-06 | 3 | 32 | 6 | true | true | true | true | 11 | 10 | 17 | ✅ |
| 305 | 2027-10-07 | shape-shift-medium-2027-10-07 | 3 | 36 | 6 | true | true | true | true | 27 | 26 | 70 | ✅ |
| 306 | 2027-10-08 | shape-shift-medium-2027-10-08 | 3 | 32 | 6 | true | true | true | true | 5 | 4 | 15 | ✅ |
| 307 | 2027-10-09 | shape-shift-medium-2027-10-09 | 3 | 28 | 6 | true | true | true | true | 11 | 10 | 29 | ✅ |
| 308 | 2027-10-10 | shape-shift-medium-2027-10-10 | 3 | 84 | 6 | true | true | true | true | 1 | 0 | 5 | ✅ |
| 309 | 2027-10-11 | shape-shift-medium-2027-10-11 | 3 | 16 | 6 | true | true | true | true | 11 | 10 | 18 | ✅ |
| 310 | 2027-10-12 | shape-shift-medium-2027-10-12 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 311 | 2027-10-13 | shape-shift-medium-2027-10-13 | 3 | 40 | 6 | true | true | true | true | 9 | 8 | 20 | ✅ |
| 312 | 2027-10-14 | shape-shift-medium-2027-10-14 | 3 | 112 | 6 | true | true | true | true | 5 | 4 | 9 | ✅ |
| 313 | 2027-10-15 | shape-shift-medium-2027-10-15 | 3 | 40 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 314 | 2027-10-16 | shape-shift-medium-2027-10-16 | 3 | 48 | 6 | true | true | true | true | 3 | 2 | 8 | ✅ |
| 315 | 2027-10-17 | shape-shift-medium-2027-10-17 | 3 | 32 | 6 | true | true | true | true | 17 | 16 | 39 | ✅ |
| 316 | 2027-10-18 | shape-shift-medium-2027-10-18 | 4 | 6 | 6 | true | true | true | true | 2 | 1 | 5 | ✅ |
| 317 | 2027-10-19 | shape-shift-medium-2027-10-19 | 3 | 80 | 6 | true | true | true | true | 23 | 22 | 48 | ✅ |
| 318 | 2027-10-20 | shape-shift-medium-2027-10-20 | 4 | 32 | 6 | true | true | true | true | 10 | 9 | 42 | ✅ |
| 319 | 2027-10-21 | shape-shift-medium-2027-10-21 | 4 | 4 | 6 | true | true | true | true | 10 | 9 | 29 | ✅ |
| 320 | 2027-10-22 | shape-shift-medium-2027-10-22 | 3 | 64 | 6 | true | true | true | true | 17 | 16 | 35 | ✅ |
| 321 | 2027-10-23 | shape-shift-medium-2027-10-23 | 4 | 8 | 6 | true | true | true | true | 6 | 5 | 15 | ✅ |
| 322 | 2027-10-24 | shape-shift-medium-2027-10-24 | 3 | 48 | 6 | true | true | true | true | 3 | 2 | 9 | ✅ |
| 323 | 2027-10-25 | shape-shift-medium-2027-10-25 | 4 | 20 | 6 | true | true | true | true | 12 | 11 | 26 | ✅ |
| 324 | 2027-10-26 | shape-shift-medium-2027-10-26 | 4 | 8 | 6 | true | true | true | true | 10 | 9 | 23 | ✅ |
| 325 | 2027-10-27 | shape-shift-medium-2027-10-27 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 326 | 2027-10-28 | shape-shift-medium-2027-10-28 | 4 | 4 | 6 | true | true | true | true | 26 | 25 | 52 | ✅ |
| 327 | 2027-10-29 | shape-shift-medium-2027-10-29 | 3 | 48 | 6 | true | true | true | true | 3 | 2 | 7 | ✅ |
| 328 | 2027-10-30 | shape-shift-medium-2027-10-30 | 3 | 24 | 6 | true | true | true | true | 3 | 2 | 7 | ✅ |
| 329 | 2027-10-31 | shape-shift-medium-2027-10-31 | 4 | 12 | 6 | true | true | true | true | 4 | 3 | 8 | ✅ |
| 330 | 2027-11-01 | shape-shift-medium-2027-11-01 | 3 | 56 | 6 | true | true | true | true | 7 | 6 | 10 | ✅ |
| 331 | 2027-11-02 | shape-shift-medium-2027-11-02 | 4 | 8 | 6 | true | true | true | true | 2 | 1 | 8 | ✅ |
| 332 | 2027-11-03 | shape-shift-medium-2027-11-03 | 3 | 64 | 6 | true | true | true | true | 13 | 12 | 30 | ✅ |
| 333 | 2027-11-04 | shape-shift-medium-2027-11-04 | 3 | 40 | 6 | true | true | true | true | 7 | 6 | 16 | ✅ |
| 334 | 2027-11-05 | shape-shift-medium-2027-11-05 | 3 | 28 | 6 | true | true | true | true | 1 | 0 | 4 | ✅ |
| 335 | 2027-11-06 | shape-shift-medium-2027-11-06 | 3 | 12 | 6 | true | true | true | true | 15 | 14 | 28 | ✅ |
| 336 | 2027-11-07 | shape-shift-medium-2027-11-07 | 3 | 36 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 337 | 2027-11-08 | shape-shift-medium-2027-11-08 | 3 | 24 | 6 | true | true | true | true | 25 | 24 | 47 | ✅ |
| 338 | 2027-11-09 | shape-shift-medium-2027-11-09 | 4 | 10 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 339 | 2027-11-10 | shape-shift-medium-2027-11-10 | 3 | 16 | 6 | true | true | true | true | 5 | 4 | 13 | ✅ |
| 340 | 2027-11-11 | shape-shift-medium-2027-11-11 | 4 | 8 | 6 | true | true | true | true | 4 | 3 | 10 | ✅ |
| 341 | 2027-11-12 | shape-shift-medium-2027-11-12 | 4 | 6 | 6 | true | true | true | true | 6 | 5 | 10 | ✅ |
| 342 | 2027-11-13 | shape-shift-medium-2027-11-13 | 3 | 48 | 6 | true | true | true | true | 17 | 16 | 36 | ✅ |
| 343 | 2027-11-14 | shape-shift-medium-2027-11-14 | 3 | 32 | 6 | true | true | true | true | 5 | 4 | 12 | ✅ |
| 344 | 2027-11-15 | shape-shift-medium-2027-11-15 | 4 | 20 | 6 | true | true | true | true | 66 | 65 | 128 | ✅ |
| 345 | 2027-11-16 | shape-shift-medium-2027-11-16 | 3 | 48 | 6 | true | true | true | true | 13 | 12 | 19 | ✅ |
| 346 | 2027-11-17 | shape-shift-medium-2027-11-17 | 3 | 80 | 6 | true | true | true | true | 11 | 10 | 18 | ✅ |
| 347 | 2027-11-18 | shape-shift-medium-2027-11-18 | 4 | 8 | 6 | true | true | true | true | 4 | 3 | 8 | ✅ |
| 348 | 2027-11-19 | shape-shift-medium-2027-11-19 | 3 | 56 | 6 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 349 | 2027-11-20 | shape-shift-medium-2027-11-20 | 4 | 32 | 6 | true | true | true | true | 4 | 3 | 10 | ✅ |
| 350 | 2027-11-21 | shape-shift-medium-2027-11-21 | 3 | 48 | 6 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 351 | 2027-11-22 | shape-shift-medium-2027-11-22 | 3 | 32 | 6 | true | true | true | true | 7 | 6 | 13 | ✅ |
| 352 | 2027-11-23 | shape-shift-medium-2027-11-23 | 4 | 16 | 6 | true | true | true | true | 4 | 3 | 7 | ✅ |
| 353 | 2027-11-24 | shape-shift-medium-2027-11-24 | 4 | 20 | 6 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 354 | 2027-11-25 | shape-shift-medium-2027-11-25 | 4 | 20 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 355 | 2027-11-26 | shape-shift-medium-2027-11-26 | 3 | 48 | 6 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 356 | 2027-11-27 | shape-shift-medium-2027-11-27 | 3 | 24 | 6 | true | true | true | true | 27 | 26 | 45 | ✅ |
| 357 | 2027-11-28 | shape-shift-medium-2027-11-28 | 4 | 18 | 6 | true | true | true | true | 8 | 7 | 11 | ✅ |
| 358 | 2027-11-29 | shape-shift-medium-2027-11-29 | 3 | 40 | 6 | true | true | true | true | 39 | 38 | 61 | ✅ |
| 359 | 2027-11-30 | shape-shift-medium-2027-11-30 | 3 | 48 | 6 | true | true | true | true | 3 | 2 | 9 | ✅ |
| 360 | 2027-12-01 | shape-shift-medium-2027-12-01 | 3 | 32 | 6 | true | true | true | true | 11 | 10 | 18 | ✅ |
| 361 | 2027-12-02 | shape-shift-medium-2027-12-02 | 3 | 12 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 362 | 2027-12-03 | shape-shift-medium-2027-12-03 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 363 | 2027-12-04 | shape-shift-medium-2027-12-04 | 3 | 8 | 24 | true | true | true | true | 7 | 6 | 11 | ✅ |
| 364 | 2027-12-05 | shape-shift-medium-2027-12-05 | 4 | 8 | 6 | true | true | true | true | 14 | 13 | 28 | ✅ |
| 365 | 2027-12-06 | shape-shift-medium-2027-12-06 | 4 | 3 | 6 | true | true | true | true | 40 | 39 | 71 | ✅ |
