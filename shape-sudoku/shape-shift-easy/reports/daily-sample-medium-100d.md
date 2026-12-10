# Shape Shift – medium : daily challenge sample verification

- Time zone: `Asia/Tokyo`
- Difficulty: `medium`
- ID template: `shape-shift-medium-YYYY-MM-DD`
- Rule version: `shape-shift-medium-rules-v1`
- Difficulty floor (min recorded deductions): 24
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
| total rejected candidates | 220 |
| max attempts in one day | 14 |
| average attempts per day | 3.2 |
| days that needed the deterministic fallback | 0 |
| generation time (total / avg / max) | 1170 ms / 6.71 ms / 337 ms |
| average logic steps | 45.7 |
| givens range | 4–5 |

## Duplication

| metric | value |
| --- | --- |
| distinct payloads | 100 / 100 |
| duplicate payload days | 0 |
| distinct up to mirror symmetry (round-2 metric) | 100 / 100 |
| mirror-equivalent days (round-2 metric) | 0 |
| distinct up to the FULL symmetry group | 100 / 100 |
| days equivalent to an earlier day (full group) | 0 |

Equivalence kinds (a day equivalent to an earlier day, by transform):

- none

## Strict release run (canonical dedup, rule version in identity)

| metric | value |
| --- | --- |
| published entries | 100 / 100 |
| distinct canonical signatures | 100 |
| unfillable days (reported, never repeated) | 0 |

No failures: every day generated a legal, unique, gate-passing, guess-free puzzle.

## Per-day detail

| # | date | puzzle id | givens | noFold | noVein | gate | logic | usedB | usedC | attempts | rej | ms | ok |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-07 | shape-shift-medium-2026-12-07 | 4 | 96 | 24 | true | true | true | true | 3 | 2 | 337 | ✅ |
| 2 | 2026-12-08 | shape-shift-medium-2026-12-08 | 4 | 210 | 24 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 3 | 2026-12-09 | shape-shift-medium-2026-12-09 | 4 | 120 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 4 | 2026-12-10 | shape-shift-medium-2026-12-10 | 5 | 12 | 24 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 5 | 2026-12-11 | shape-shift-medium-2026-12-11 | 5 | 60 | 6 | true | true | true | true | 6 | 5 | 6 | ✅ |
| 6 | 2026-12-12 | shape-shift-medium-2026-12-12 | 5 | 24 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 7 | 2026-12-13 | shape-shift-medium-2026-12-13 | 5 | 24 | 6 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 8 | 2026-12-14 | shape-shift-medium-2026-12-14 | 5 | 120 | 6 | true | true | true | true | 8 | 7 | 5 | ✅ |
| 9 | 2026-12-15 | shape-shift-medium-2026-12-15 | 4 | 150 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 10 | 2026-12-16 | shape-shift-medium-2026-12-16 | 5 | 60 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 11 | 2026-12-17 | shape-shift-medium-2026-12-17 | 5 | 90 | 6 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 12 | 2026-12-18 | shape-shift-medium-2026-12-18 | 4 | 180 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 13 | 2026-12-19 | shape-shift-medium-2026-12-19 | 4 | 120 | 24 | true | true | true | true | 5 | 4 | 5 | ✅ |
| 14 | 2026-12-20 | shape-shift-medium-2026-12-20 | 5 | 20 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 15 | 2026-12-21 | shape-shift-medium-2026-12-21 | 4 | 70 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 16 | 2026-12-22 | shape-shift-medium-2026-12-22 | 5 | 15 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 17 | 2026-12-23 | shape-shift-medium-2026-12-23 | 5 | 36 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 18 | 2026-12-24 | shape-shift-medium-2026-12-24 | 5 | 8 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 19 | 2026-12-25 | shape-shift-medium-2026-12-25 | 4 | 40 | 120 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 20 | 2026-12-26 | shape-shift-medium-2026-12-26 | 4 | 40 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 21 | 2026-12-27 | shape-shift-medium-2026-12-27 | 5 | 20 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 22 | 2026-12-28 | shape-shift-medium-2026-12-28 | 5 | 4 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 23 | 2026-12-29 | shape-shift-medium-2026-12-29 | 5 | 120 | 6 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 24 | 2026-12-30 | shape-shift-medium-2026-12-30 | 4 | 60 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 25 | 2026-12-31 | shape-shift-medium-2026-12-31 | 5 | 10 | 6 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 26 | 2027-01-01 | shape-shift-medium-2027-01-01 | 5 | 60 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 27 | 2027-01-02 | shape-shift-medium-2027-01-02 | 5 | 24 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 28 | 2027-01-03 | shape-shift-medium-2027-01-03 | 4 | 150 | 24 | true | true | true | true | 3 | 2 | 2 | ✅ |
| 29 | 2027-01-04 | shape-shift-medium-2027-01-04 | 5 | 4 | 120 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 30 | 2027-01-05 | shape-shift-medium-2027-01-05 | 5 | 60 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 31 | 2027-01-06 | shape-shift-medium-2027-01-06 | 4 | 120 | 24 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 32 | 2027-01-07 | shape-shift-medium-2027-01-07 | 5 | 60 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 33 | 2027-01-08 | shape-shift-medium-2027-01-08 | 5 | 60 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 34 | 2027-01-09 | shape-shift-medium-2027-01-09 | 5 | 54 | 6 | true | true | true | true | 14 | 13 | 9 | ✅ |
| 35 | 2027-01-10 | shape-shift-medium-2027-01-10 | 4 | 24 | 120 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 36 | 2027-01-11 | shape-shift-medium-2027-01-11 | 5 | 50 | 24 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 37 | 2027-01-12 | shape-shift-medium-2027-01-12 | 5 | 10 | 120 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 38 | 2027-01-13 | shape-shift-medium-2027-01-13 | 5 | 20 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 39 | 2027-01-14 | shape-shift-medium-2027-01-14 | 4 | 70 | 24 | true | true | true | true | 5 | 4 | 4 | ✅ |
| 40 | 2027-01-15 | shape-shift-medium-2027-01-15 | 5 | 8 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 41 | 2027-01-16 | shape-shift-medium-2027-01-16 | 4 | 50 | 24 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 42 | 2027-01-17 | shape-shift-medium-2027-01-17 | 4 | 40 | 24 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 43 | 2027-01-18 | shape-shift-medium-2027-01-18 | 5 | 12 | 24 | true | true | true | true | 6 | 5 | 5 | ✅ |
| 44 | 2027-01-19 | shape-shift-medium-2027-01-19 | 4 | 280 | 24 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 45 | 2027-01-20 | shape-shift-medium-2027-01-20 | 4 | 40 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 46 | 2027-01-21 | shape-shift-medium-2027-01-21 | 5 | 36 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 47 | 2027-01-22 | shape-shift-medium-2027-01-22 | 5 | 108 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 48 | 2027-01-23 | shape-shift-medium-2027-01-23 | 4 | 50 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 49 | 2027-01-24 | shape-shift-medium-2027-01-24 | 5 | 60 | 6 | true | true | true | true | 6 | 5 | 5 | ✅ |
| 50 | 2027-01-25 | shape-shift-medium-2027-01-25 | 5 | 28 | 6 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 51 | 2027-01-26 | shape-shift-medium-2027-01-26 | 5 | 20 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 52 | 2027-01-27 | shape-shift-medium-2027-01-27 | 5 | 60 | 6 | true | true | true | true | 12 | 11 | 7 | ✅ |
| 53 | 2027-01-28 | shape-shift-medium-2027-01-28 | 5 | 60 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 54 | 2027-01-29 | shape-shift-medium-2027-01-29 | 5 | 4 | 120 | true | true | true | true | 6 | 5 | 5 | ✅ |
| 55 | 2027-01-30 | shape-shift-medium-2027-01-30 | 5 | 27 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 56 | 2027-01-31 | shape-shift-medium-2027-01-31 | 5 | 9 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 57 | 2027-02-01 | shape-shift-medium-2027-02-01 | 4 | 12 | 24 | true | true | true | true | 3 | 2 | 2 | ✅ |
| 58 | 2027-02-02 | shape-shift-medium-2027-02-02 | 4 | 72 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 59 | 2027-02-03 | shape-shift-medium-2027-02-03 | 5 | 48 | 6 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 60 | 2027-02-04 | shape-shift-medium-2027-02-04 | 4 | 90 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 61 | 2027-02-05 | shape-shift-medium-2027-02-05 | 5 | 48 | 6 | true | true | true | true | 10 | 9 | 12 | ✅ |
| 62 | 2027-02-06 | shape-shift-medium-2027-02-06 | 4 | 72 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 63 | 2027-02-07 | shape-shift-medium-2027-02-07 | 5 | 50 | 24 | true | true | true | true | 8 | 7 | 11 | ✅ |
| 64 | 2027-02-08 | shape-shift-medium-2027-02-08 | 5 | 64 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 65 | 2027-02-09 | shape-shift-medium-2027-02-09 | 4 | 160 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 66 | 2027-02-10 | shape-shift-medium-2027-02-10 | 5 | 280 | 6 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 67 | 2027-02-11 | shape-shift-medium-2027-02-11 | 5 | 280 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 68 | 2027-02-12 | shape-shift-medium-2027-02-12 | 4 | 40 | 24 | true | true | true | true | 3 | 2 | 6 | ✅ |
| 69 | 2027-02-13 | shape-shift-medium-2027-02-13 | 4 | 20 | 120 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 70 | 2027-02-14 | shape-shift-medium-2027-02-14 | 5 | 50 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 71 | 2027-02-15 | shape-shift-medium-2027-02-15 | 4 | 70 | 120 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 72 | 2027-02-16 | shape-shift-medium-2027-02-16 | 4 | 120 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 73 | 2027-02-17 | shape-shift-medium-2027-02-17 | 4 | 180 | 24 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 74 | 2027-02-18 | shape-shift-medium-2027-02-18 | 5 | 40 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 75 | 2027-02-19 | shape-shift-medium-2027-02-19 | 4 | 20 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 76 | 2027-02-20 | shape-shift-medium-2027-02-20 | 5 | 40 | 24 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 77 | 2027-02-21 | shape-shift-medium-2027-02-21 | 4 | 120 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 78 | 2027-02-22 | shape-shift-medium-2027-02-22 | 4 | 60 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 79 | 2027-02-23 | shape-shift-medium-2027-02-23 | 4 | 360 | 24 | true | true | true | true | 1 | 0 | 4 | ✅ |
| 80 | 2027-02-24 | shape-shift-medium-2027-02-24 | 4 | 120 | 24 | true | true | true | true | 11 | 10 | 5 | ✅ |
| 81 | 2027-02-25 | shape-shift-medium-2027-02-25 | 4 | 60 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 82 | 2027-02-26 | shape-shift-medium-2027-02-26 | 5 | 24 | 24 | true | true | true | true | 6 | 5 | 4 | ✅ |
| 83 | 2027-02-27 | shape-shift-medium-2027-02-27 | 5 | 108 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 84 | 2027-02-28 | shape-shift-medium-2027-02-28 | 5 | 120 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 85 | 2027-03-01 | shape-shift-medium-2027-03-01 | 4 | 60 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 86 | 2027-03-02 | shape-shift-medium-2027-03-02 | 5 | 32 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 87 | 2027-03-03 | shape-shift-medium-2027-03-03 | 5 | 50 | 24 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 88 | 2027-03-04 | shape-shift-medium-2027-03-04 | 5 | 30 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 89 | 2027-03-05 | shape-shift-medium-2027-03-05 | 5 | 80 | 6 | true | true | true | true | 2 | 1 | 1 | ✅ |
| 90 | 2027-03-06 | shape-shift-medium-2027-03-06 | 4 | 60 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 91 | 2027-03-07 | shape-shift-medium-2027-03-07 | 4 | 30 | 24 | true | true | true | true | 3 | 2 | 2 | ✅ |
| 92 | 2027-03-08 | shape-shift-medium-2027-03-08 | 4 | 120 | 24 | true | true | true | true | 5 | 4 | 3 | ✅ |
| 93 | 2027-03-09 | shape-shift-medium-2027-03-09 | 5 | 60 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 94 | 2027-03-10 | shape-shift-medium-2027-03-10 | 4 | 70 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 95 | 2027-03-11 | shape-shift-medium-2027-03-11 | 5 | 40 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 96 | 2027-03-12 | shape-shift-medium-2027-03-12 | 4 | 140 | 24 | true | true | true | true | 7 | 6 | 5 | ✅ |
| 97 | 2027-03-13 | shape-shift-medium-2027-03-13 | 5 | 30 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 98 | 2027-03-14 | shape-shift-medium-2027-03-14 | 5 | 140 | 6 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 99 | 2027-03-15 | shape-shift-medium-2027-03-15 | 5 | 30 | 6 | true | true | true | true | 6 | 5 | 7 | ✅ |
| 100 | 2027-03-16 | shape-shift-medium-2027-03-16 | 4 | 280 | 24 | true | true | true | true | 11 | 10 | 9 | ✅ |
