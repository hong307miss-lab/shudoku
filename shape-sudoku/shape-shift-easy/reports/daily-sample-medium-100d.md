# Shape Shift – medium : daily challenge sample verification

- Time zone: `Asia/Tokyo`
- Difficulty: `medium`
- ID template: `shape-shift-medium-YYYY-MM-DD`
- Rule version: `shape-shift-easy-rules-v3`
- Difficulty floor (min recorded deductions): 30
- Span: 2026-12-07 → 2027-03-16 (100 days)

## Summary

| metric | value |
| --- | --- |
| days | 100 |
| publishable (all checks passed) | 100 |
| failures | 0 |
| failure rate | 0.00% |
| dual-necessity pass rate | 100.00% |
| human-logic (no guessing) pass rate | 100.00% |
| same-day stability rate | 100.00% |
| total rejected candidates | 861 |
| max attempts in one day | 60 |
| average attempts per day | 9.61 |
| days that needed the deterministic fallback | 0 |
| generation time (total / avg / max) | 3530 ms / 16.59 ms / 94 ms |
| average logic steps | 31.6 |
| givens range | 3–4 |

## Duplication

| metric | value |
| --- | --- |
| distinct payloads | 97 / 100 |
| duplicate payload days | 3 |
| distinct up to mirror symmetry (round-2 metric) | 94 / 100 |
| mirror-equivalent days (round-2 metric) | 6 |
| distinct up to the FULL symmetry group | 90 / 100 |
| days equivalent to an earlier day (full group) | 10 |

Equivalence kinds (a day equivalent to an earlier day, by transform):

- `mirror+complement`: 4
- `identity`: 2
- `swap46+identity`: 2
- `mirror+identity`: 1
- `complement`: 1

## Strict release run (canonical dedup, rule version in identity)

| metric | value |
| --- | --- |
| published entries | 100 / 100 |
| distinct canonical signatures | 100 |
| unfillable days (reported, never repeated) | 0 |

Naive stream collisions the strict dedup replaced:

- `mirror+swap46+identity`: 2
- `identity`: 3
- `mirror+complement`: 5
- `mirror+swap46+complement`: 1

No failures: every day generated a legal, unique, gate-passing, guess-free puzzle.

## Per-day detail

| # | date | puzzle id | givens | noFold | noVein | gate | logic | usedB | usedC | attempts | rej | ms | ok |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-07 | shape-shift-medium-2026-12-07 | 3 | 16 | 6 | true | true | true | true | 11 | 10 | 73 | ✅ |
| 2 | 2026-12-08 | shape-shift-medium-2026-12-08 | 4 | 8 | 6 | true | true | true | true | 4 | 3 | 15 | ✅ |
| 3 | 2026-12-09 | shape-shift-medium-2026-12-09 | 3 | 20 | 6 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 4 | 2026-12-10 | shape-shift-medium-2026-12-10 | 4 | 8 | 6 | true | true | true | true | 8 | 7 | 17 | ✅ |
| 5 | 2026-12-11 | shape-shift-medium-2026-12-11 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 6 | 2026-12-12 | shape-shift-medium-2026-12-12 | 3 | 20 | 6 | true | true | true | true | 3 | 2 | 9 | ✅ |
| 7 | 2026-12-13 | shape-shift-medium-2026-12-13 | 3 | 48 | 6 | true | true | true | true | 19 | 18 | 49 | ✅ |
| 8 | 2026-12-14 | shape-shift-medium-2026-12-14 | 3 | 36 | 6 | true | true | true | true | 7 | 6 | 20 | ✅ |
| 9 | 2026-12-15 | shape-shift-medium-2026-12-15 | 3 | 40 | 6 | true | true | true | true | 7 | 6 | 17 | ✅ |
| 10 | 2026-12-16 | shape-shift-medium-2026-12-16 | 3 | 24 | 6 | true | true | true | true | 3 | 2 | 7 | ✅ |
| 11 | 2026-12-17 | shape-shift-medium-2026-12-17 | 3 | 60 | 6 | true | true | true | true | 19 | 18 | 37 | ✅ |
| 12 | 2026-12-18 | shape-shift-medium-2026-12-18 | 3 | 48 | 6 | true | true | true | true | 11 | 10 | 26 | ✅ |
| 13 | 2026-12-19 | shape-shift-medium-2026-12-19 | 4 | 12 | 6 | true | true | true | true | 6 | 5 | 9 | ✅ |
| 14 | 2026-12-20 | shape-shift-medium-2026-12-20 | 4 | 4 | 6 | true | true | true | true | 26 | 25 | 41 | ✅ |
| 15 | 2026-12-21 | shape-shift-medium-2026-12-21 | 4 | 4 | 6 | true | true | true | true | 4 | 3 | 7 | ✅ |
| 16 | 2026-12-22 | shape-shift-medium-2026-12-22 | 4 | 20 | 6 | true | true | true | true | 8 | 7 | 12 | ✅ |
| 17 | 2026-12-23 | shape-shift-medium-2026-12-23 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 18 | 2026-12-24 | shape-shift-medium-2026-12-24 | 3 | 80 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 19 | 2026-12-25 | shape-shift-medium-2026-12-25 | 3 | 24 | 6 | true | true | true | true | 11 | 10 | 18 | ✅ |
| 20 | 2026-12-26 | shape-shift-medium-2026-12-26 | 3 | 48 | 6 | true | true | true | true | 13 | 12 | 19 | ✅ |
| 21 | 2026-12-27 | shape-shift-medium-2026-12-27 | 3 | 32 | 6 | true | true | true | true | 13 | 12 | 21 | ✅ |
| 22 | 2026-12-28 | shape-shift-medium-2026-12-28 | 3 | 16 | 6 | true | true | true | true | 23 | 22 | 37 | ✅ |
| 23 | 2026-12-29 | shape-shift-medium-2026-12-29 | 4 | 4 | 6 | true | true | true | true | 22 | 21 | 33 | ✅ |
| 24 | 2026-12-30 | shape-shift-medium-2026-12-30 | 3 | 20 | 6 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 25 | 2026-12-31 | shape-shift-medium-2026-12-31 | 4 | 4 | 6 | true | true | true | true | 10 | 9 | 13 | ✅ |
| 26 | 2027-01-01 | shape-shift-medium-2027-01-01 | 4 | 18 | 6 | true | true | true | true | 20 | 19 | 30 | ✅ |
| 27 | 2027-01-02 | shape-shift-medium-2027-01-02 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 28 | 2027-01-03 | shape-shift-medium-2027-01-03 | 4 | 8 | 6 | true | true | true | true | 6 | 5 | 9 | ✅ |
| 29 | 2027-01-04 | shape-shift-medium-2027-01-04 | 3 | 64 | 6 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 30 | 2027-01-05 | shape-shift-medium-2027-01-05 | 3 | 48 | 6 | true | true | true | true | 19 | 18 | 32 | ✅ |
| 31 | 2027-01-06 | shape-shift-medium-2027-01-06 | 3 | 28 | 6 | true | true | true | true | 3 | 2 | 7 | ✅ |
| 32 | 2027-01-07 | shape-shift-medium-2027-01-07 | 4 | 16 | 6 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 33 | 2027-01-08 | shape-shift-medium-2027-01-08 | 4 | 3 | 6 | true | true | true | true | 6 | 5 | 9 | ✅ |
| 34 | 2027-01-09 | shape-shift-medium-2027-01-09 | 3 | 64 | 6 | true | true | true | true | 7 | 6 | 11 | ✅ |
| 35 | 2027-01-10 | shape-shift-medium-2027-01-10 | 4 | 8 | 6 | true | true | true | true | 60 | 59 | 94 | ✅ |
| 36 | 2027-01-11 | shape-shift-medium-2027-01-11 | 3 | 16 | 6 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 37 | 2027-01-12 | shape-shift-medium-2027-01-12 | 4 | 32 | 6 | true | true | true | true | 12 | 11 | 16 | ✅ |
| 38 | 2027-01-13 | shape-shift-medium-2027-01-13 | 3 | 28 | 6 | true | true | true | true | 9 | 8 | 12 | ✅ |
| 39 | 2027-01-14 | shape-shift-medium-2027-01-14 | 4 | 18 | 6 | true | true | true | true | 8 | 7 | 12 | ✅ |
| 40 | 2027-01-15 | shape-shift-medium-2027-01-15 | 3 | 80 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 41 | 2027-01-16 | shape-shift-medium-2027-01-16 | 3 | 40 | 6 | true | true | true | true | 7 | 6 | 8 | ✅ |
| 42 | 2027-01-17 | shape-shift-medium-2027-01-17 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 43 | 2027-01-18 | shape-shift-medium-2027-01-18 | 3 | 112 | 6 | true | true | true | true | 9 | 8 | 12 | ✅ |
| 44 | 2027-01-19 | shape-shift-medium-2027-01-19 | 3 | 40 | 6 | true | true | true | true | 9 | 8 | 10 | ✅ |
| 45 | 2027-01-20 | shape-shift-medium-2027-01-20 | 3 | 8 | 24 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 46 | 2027-01-21 | shape-shift-medium-2027-01-21 | 3 | 112 | 6 | true | true | true | true | 27 | 26 | 34 | ✅ |
| 47 | 2027-01-22 | shape-shift-medium-2027-01-22 | 3 | 16 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 48 | 2027-01-23 | shape-shift-medium-2027-01-23 | 3 | 40 | 6 | true | true | true | true | 9 | 8 | 14 | ✅ |
| 49 | 2027-01-24 | shape-shift-medium-2027-01-24 | 3 | 28 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 50 | 2027-01-25 | shape-shift-medium-2027-01-25 | 3 | 28 | 6 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 51 | 2027-01-26 | shape-shift-medium-2027-01-26 | 3 | 20 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 52 | 2027-01-27 | shape-shift-medium-2027-01-27 | 3 | 24 | 6 | true | true | true | true | 5 | 4 | 10 | ✅ |
| 53 | 2027-01-28 | shape-shift-medium-2027-01-28 | 3 | 80 | 6 | true | true | true | true | 5 | 4 | 9 | ✅ |
| 54 | 2027-01-29 | shape-shift-medium-2027-01-29 | 3 | 24 | 6 | true | true | true | true | 13 | 12 | 23 | ✅ |
| 55 | 2027-01-30 | shape-shift-medium-2027-01-30 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 56 | 2027-01-31 | shape-shift-medium-2027-01-31 | 3 | 28 | 6 | true | true | true | true | 9 | 8 | 13 | ✅ |
| 57 | 2027-02-01 | shape-shift-medium-2027-02-01 | 3 | 24 | 6 | true | true | true | true | 7 | 6 | 10 | ✅ |
| 58 | 2027-02-02 | shape-shift-medium-2027-02-02 | 3 | 60 | 6 | true | true | true | true | 11 | 10 | 13 | ✅ |
| 59 | 2027-02-03 | shape-shift-medium-2027-02-03 | 3 | 20 | 6 | true | true | true | true | 7 | 6 | 9 | ✅ |
| 60 | 2027-02-04 | shape-shift-medium-2027-02-04 | 4 | 4 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 61 | 2027-02-05 | shape-shift-medium-2027-02-05 | 3 | 80 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 62 | 2027-02-06 | shape-shift-medium-2027-02-06 | 3 | 36 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 63 | 2027-02-07 | shape-shift-medium-2027-02-07 | 3 | 36 | 6 | true | true | true | true | 35 | 34 | 54 | ✅ |
| 64 | 2027-02-08 | shape-shift-medium-2027-02-08 | 3 | 84 | 6 | true | true | true | true | 19 | 18 | 27 | ✅ |
| 65 | 2027-02-09 | shape-shift-medium-2027-02-09 | 3 | 32 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 66 | 2027-02-10 | shape-shift-medium-2027-02-10 | 3 | 32 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 67 | 2027-02-11 | shape-shift-medium-2027-02-11 | 4 | 4 | 6 | true | true | true | true | 16 | 15 | 21 | ✅ |
| 68 | 2027-02-12 | shape-shift-medium-2027-02-12 | 4 | 4 | 6 | true | true | true | true | 12 | 11 | 18 | ✅ |
| 69 | 2027-02-13 | shape-shift-medium-2027-02-13 | 3 | 40 | 6 | true | true | true | true | 13 | 12 | 19 | ✅ |
| 70 | 2027-02-14 | shape-shift-medium-2027-02-14 | 3 | 80 | 6 | true | true | true | true | 3 | 2 | 5 | ✅ |
| 71 | 2027-02-15 | shape-shift-medium-2027-02-15 | 3 | 96 | 6 | true | true | true | true | 13 | 12 | 16 | ✅ |
| 72 | 2027-02-16 | shape-shift-medium-2027-02-16 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 73 | 2027-02-17 | shape-shift-medium-2027-02-17 | 3 | 16 | 6 | true | true | true | true | 11 | 10 | 17 | ✅ |
| 74 | 2027-02-18 | shape-shift-medium-2027-02-18 | 3 | 12 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 75 | 2027-02-19 | shape-shift-medium-2027-02-19 | 3 | 16 | 6 | true | true | true | true | 9 | 8 | 14 | ✅ |
| 76 | 2027-02-20 | shape-shift-medium-2027-02-20 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 77 | 2027-02-21 | shape-shift-medium-2027-02-21 | 4 | 20 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 78 | 2027-02-22 | shape-shift-medium-2027-02-22 | 3 | 20 | 6 | true | true | true | true | 17 | 16 | 32 | ✅ |
| 79 | 2027-02-23 | shape-shift-medium-2027-02-23 | 3 | 80 | 6 | true | true | true | true | 9 | 8 | 17 | ✅ |
| 80 | 2027-02-24 | shape-shift-medium-2027-02-24 | 3 | 40 | 6 | true | true | true | true | 25 | 24 | 46 | ✅ |
| 81 | 2027-02-25 | shape-shift-medium-2027-02-25 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 82 | 2027-02-26 | shape-shift-medium-2027-02-26 | 3 | 12 | 6 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 83 | 2027-02-27 | shape-shift-medium-2027-02-27 | 3 | 60 | 6 | true | true | true | true | 9 | 8 | 17 | ✅ |
| 84 | 2027-02-28 | shape-shift-medium-2027-02-28 | 3 | 40 | 6 | true | true | true | true | 13 | 12 | 25 | ✅ |
| 85 | 2027-03-01 | shape-shift-medium-2027-03-01 | 3 | 8 | 24 | true | true | true | true | 5 | 4 | 8 | ✅ |
| 86 | 2027-03-02 | shape-shift-medium-2027-03-02 | 3 | 40 | 6 | true | true | true | true | 11 | 10 | 24 | ✅ |
| 87 | 2027-03-03 | shape-shift-medium-2027-03-03 | 3 | 48 | 6 | true | true | true | true | 7 | 6 | 14 | ✅ |
| 88 | 2027-03-04 | shape-shift-medium-2027-03-04 | 3 | 60 | 6 | true | true | true | true | 17 | 16 | 35 | ✅ |
| 89 | 2027-03-05 | shape-shift-medium-2027-03-05 | 3 | 40 | 6 | true | true | true | true | 1 | 0 | 4 | ✅ |
| 90 | 2027-03-06 | shape-shift-medium-2027-03-06 | 3 | 60 | 6 | true | true | true | true | 5 | 4 | 10 | ✅ |
| 91 | 2027-03-07 | shape-shift-medium-2027-03-07 | 3 | 48 | 6 | true | true | true | true | 5 | 4 | 13 | ✅ |
| 92 | 2027-03-08 | shape-shift-medium-2027-03-08 | 3 | 40 | 6 | true | true | true | true | 7 | 6 | 13 | ✅ |
| 93 | 2027-03-09 | shape-shift-medium-2027-03-09 | 3 | 64 | 6 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 94 | 2027-03-10 | shape-shift-medium-2027-03-10 | 3 | 40 | 6 | true | true | true | true | 9 | 8 | 19 | ✅ |
| 95 | 2027-03-11 | shape-shift-medium-2027-03-11 | 3 | 64 | 6 | true | true | true | true | 3 | 2 | 6 | ✅ |
| 96 | 2027-03-12 | shape-shift-medium-2027-03-12 | 3 | 32 | 6 | true | true | true | true | 7 | 6 | 15 | ✅ |
| 97 | 2027-03-13 | shape-shift-medium-2027-03-13 | 3 | 16 | 6 | true | true | true | true | 45 | 44 | 78 | ✅ |
| 98 | 2027-03-14 | shape-shift-medium-2027-03-14 | 3 | 36 | 6 | true | true | true | true | 17 | 16 | 27 | ✅ |
| 99 | 2027-03-15 | shape-shift-medium-2027-03-15 | 4 | 8 | 6 | true | true | true | true | 38 | 37 | 65 | ✅ |
| 100 | 2027-03-16 | shape-shift-medium-2027-03-16 | 4 | 9 | 6 | true | true | true | true | 26 | 25 | 36 | ✅ |
