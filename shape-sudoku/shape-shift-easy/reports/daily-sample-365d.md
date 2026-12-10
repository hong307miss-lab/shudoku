# Shape Shift – easy : daily challenge sample verification

- Time zone: `Asia/Tokyo`
- Difficulty: `easy`
- ID template: `shape-shift-easy-YYYY-MM-DD`
- Rule version: `shape-shift-easy-rules-v3`
- Difficulty floor (min recorded deductions): 0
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
| total rejected candidates | 797 |
| max attempts in one day | 15 |
| average attempts per day | 3.18 |
| days that needed the deterministic fallback | 0 |
| generation time (total / avg / max) | 3302 ms / 4.37 ms / 66 ms |
| average logic steps | 27.9 |
| givens range | 3–4 |

## Duplication

| metric | value |
| --- | --- |
| distinct payloads | 362 / 365 |
| duplicate payload days | 3 |
| distinct up to mirror symmetry (round-2 metric) | 354 / 365 |
| mirror-equivalent days (round-2 metric) | 11 |
| distinct up to the FULL symmetry group | 336 / 365 |
| days equivalent to an earlier day (full group) | 29 |

Equivalence kinds (a day equivalent to an earlier day, by transform):

- `mirror+complement`: 8
- `identity`: 3
- `mirror+swap46+identity`: 5
- `swap46+complement`: 8
- `swap46+identity`: 1
- `complement`: 3
- `mirror+swap46+complement`: 1

## Strict release run (canonical dedup, rule version in identity)

| metric | value |
| --- | --- |
| published entries | 365 / 365 |
| distinct canonical signatures | 365 |
| unfillable days (reported, never repeated) | 0 |

Naive stream collisions the strict dedup replaced:

- `mirror+swap46+complement`: 8
- `swap46+identity`: 5
- `identity`: 2
- `mirror+swap46+identity`: 2
- `complement`: 5
- `mirror+complement`: 3
- `mirror+identity`: 7
- `swap46+complement`: 2

No failures: every day generated a legal, unique, gate-passing, guess-free puzzle.

## Per-day detail

| # | date | puzzle id | givens | noFold | noVein | gate | logic | usedB | usedC | attempts | rej | ms | ok |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-07 | shape-shift-easy-2026-12-07 | 3 | 48 | 6 | true | true | true | true | 9 | 8 | 66 | ✅ |
| 2 | 2026-12-08 | shape-shift-easy-2026-12-08 | 4 | 24 | 2 | true | true | true | true | 4 | 3 | 10 | ✅ |
| 3 | 2026-12-09 | shape-shift-easy-2026-12-09 | 4 | 40 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 4 | 2026-12-10 | shape-shift-easy-2026-12-10 | 4 | 32 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 5 | 2026-12-11 | shape-shift-easy-2026-12-11 | 3 | 216 | 6 | true | true | true | true | 11 | 10 | 22 | ✅ |
| 6 | 2026-12-12 | shape-shift-easy-2026-12-12 | 3 | 12 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 7 | 2026-12-13 | shape-shift-easy-2026-12-13 | 4 | 72 | 2 | true | true | true | true | 12 | 11 | 20 | ✅ |
| 8 | 2026-12-14 | shape-shift-easy-2026-12-14 | 4 | 40 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 9 | 2026-12-15 | shape-shift-easy-2026-12-15 | 4 | 20 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 10 | 2026-12-16 | shape-shift-easy-2026-12-16 | 4 | 72 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 11 | 2026-12-17 | shape-shift-easy-2026-12-17 | 3 | 80 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 12 | 2026-12-18 | shape-shift-easy-2026-12-18 | 4 | 72 | 2 | true | true | true | true | 2 | 1 | 5 | ✅ |
| 13 | 2026-12-19 | shape-shift-easy-2026-12-19 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 14 | 2026-12-20 | shape-shift-easy-2026-12-20 | 4 | 20 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 15 | 2026-12-21 | shape-shift-easy-2026-12-21 | 3 | 60 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 16 | 2026-12-22 | shape-shift-easy-2026-12-22 | 3 | 36 | 6 | true | true | true | true | 3 | 2 | 6 | ✅ |
| 17 | 2026-12-23 | shape-shift-easy-2026-12-23 | 3 | 40 | 6 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 18 | 2026-12-24 | shape-shift-easy-2026-12-24 | 3 | 32 | 6 | true | true | true | true | 3 | 2 | 5 | ✅ |
| 19 | 2026-12-25 | shape-shift-easy-2026-12-25 | 4 | 80 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 20 | 2026-12-26 | shape-shift-easy-2026-12-26 | 3 | 40 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 21 | 2026-12-27 | shape-shift-easy-2026-12-27 | 3 | 16 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 22 | 2026-12-28 | shape-shift-easy-2026-12-28 | 3 | 64 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 23 | 2026-12-29 | shape-shift-easy-2026-12-29 | 4 | 24 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 24 | 2026-12-30 | shape-shift-easy-2026-12-30 | 4 | 24 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 25 | 2026-12-31 | shape-shift-easy-2026-12-31 | 4 | 32 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 26 | 2027-01-01 | shape-shift-easy-2027-01-01 | 4 | 12 | 2 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 27 | 2027-01-02 | shape-shift-easy-2027-01-02 | 4 | 5 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 28 | 2027-01-03 | shape-shift-easy-2027-01-03 | 4 | 15 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 29 | 2027-01-04 | shape-shift-easy-2027-01-04 | 4 | 4 | 6 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 30 | 2027-01-05 | shape-shift-easy-2027-01-05 | 4 | 8 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 31 | 2027-01-06 | shape-shift-easy-2027-01-06 | 4 | 32 | 2 | true | true | true | true | 8 | 7 | 11 | ✅ |
| 32 | 2027-01-07 | shape-shift-easy-2027-01-07 | 4 | 32 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 33 | 2027-01-08 | shape-shift-easy-2027-01-08 | 4 | 24 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 34 | 2027-01-09 | shape-shift-easy-2027-01-09 | 4 | 16 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 35 | 2027-01-10 | shape-shift-easy-2027-01-10 | 4 | 32 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 36 | 2027-01-11 | shape-shift-easy-2027-01-11 | 4 | 28 | 2 | true | true | true | true | 6 | 5 | 7 | ✅ |
| 37 | 2027-01-12 | shape-shift-easy-2027-01-12 | 3 | 24 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 38 | 2027-01-13 | shape-shift-easy-2027-01-13 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 39 | 2027-01-14 | shape-shift-easy-2027-01-14 | 4 | 48 | 2 | true | true | true | true | 10 | 9 | 12 | ✅ |
| 40 | 2027-01-15 | shape-shift-easy-2027-01-15 | 4 | 32 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 41 | 2027-01-16 | shape-shift-easy-2027-01-16 | 4 | 72 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 42 | 2027-01-17 | shape-shift-easy-2027-01-17 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 43 | 2027-01-18 | shape-shift-easy-2027-01-18 | 4 | 12 | 6 | true | true | true | true | 12 | 11 | 16 | ✅ |
| 44 | 2027-01-19 | shape-shift-easy-2027-01-19 | 4 | 36 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 45 | 2027-01-20 | shape-shift-easy-2027-01-20 | 4 | 72 | 2 | true | true | true | true | 4 | 3 | 7 | ✅ |
| 46 | 2027-01-21 | shape-shift-easy-2027-01-21 | 4 | 28 | 2 | true | true | true | true | 6 | 5 | 9 | ✅ |
| 47 | 2027-01-22 | shape-shift-easy-2027-01-22 | 4 | 6 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 48 | 2027-01-23 | shape-shift-easy-2027-01-23 | 4 | 12 | 2 | true | true | true | true | 12 | 11 | 17 | ✅ |
| 49 | 2027-01-24 | shape-shift-easy-2027-01-24 | 3 | 32 | 6 | true | true | true | true | 3 | 2 | 5 | ✅ |
| 50 | 2027-01-25 | shape-shift-easy-2027-01-25 | 4 | 20 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 51 | 2027-01-26 | shape-shift-easy-2027-01-26 | 4 | 72 | 2 | true | true | true | true | 6 | 5 | 7 | ✅ |
| 52 | 2027-01-27 | shape-shift-easy-2027-01-27 | 4 | 20 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 53 | 2027-01-28 | shape-shift-easy-2027-01-28 | 3 | 60 | 6 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 54 | 2027-01-29 | shape-shift-easy-2027-01-29 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 55 | 2027-01-30 | shape-shift-easy-2027-01-30 | 3 | 40 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 56 | 2027-01-31 | shape-shift-easy-2027-01-31 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 57 | 2027-02-01 | shape-shift-easy-2027-02-01 | 4 | 28 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 58 | 2027-02-02 | shape-shift-easy-2027-02-02 | 3 | 12 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 59 | 2027-02-03 | shape-shift-easy-2027-02-03 | 4 | 12 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 60 | 2027-02-04 | shape-shift-easy-2027-02-04 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 61 | 2027-02-05 | shape-shift-easy-2027-02-05 | 4 | 72 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 62 | 2027-02-06 | shape-shift-easy-2027-02-06 | 4 | 32 | 2 | true | true | true | true | 6 | 5 | 9 | ✅ |
| 63 | 2027-02-07 | shape-shift-easy-2027-02-07 | 3 | 12 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 64 | 2027-02-08 | shape-shift-easy-2027-02-08 | 3 | 40 | 6 | true | true | true | true | 3 | 2 | 7 | ✅ |
| 65 | 2027-02-09 | shape-shift-easy-2027-02-09 | 4 | 72 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 66 | 2027-02-10 | shape-shift-easy-2027-02-10 | 4 | 12 | 2 | true | true | true | true | 6 | 5 | 9 | ✅ |
| 67 | 2027-02-11 | shape-shift-easy-2027-02-11 | 4 | 12 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 68 | 2027-02-12 | shape-shift-easy-2027-02-12 | 4 | 16 | 2 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 69 | 2027-02-13 | shape-shift-easy-2027-02-13 | 3 | 32 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 70 | 2027-02-14 | shape-shift-easy-2027-02-14 | 4 | 6 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 71 | 2027-02-15 | shape-shift-easy-2027-02-15 | 4 | 12 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 72 | 2027-02-16 | shape-shift-easy-2027-02-16 | 3 | 20 | 6 | true | true | true | true | 7 | 6 | 9 | ✅ |
| 73 | 2027-02-17 | shape-shift-easy-2027-02-17 | 4 | 72 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 74 | 2027-02-18 | shape-shift-easy-2027-02-18 | 3 | 12 | 6 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 75 | 2027-02-19 | shape-shift-easy-2027-02-19 | 3 | 8 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 76 | 2027-02-20 | shape-shift-easy-2027-02-20 | 4 | 24 | 6 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 77 | 2027-02-21 | shape-shift-easy-2027-02-21 | 3 | 72 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 78 | 2027-02-22 | shape-shift-easy-2027-02-22 | 4 | 8 | 6 | true | true | true | true | 14 | 13 | 18 | ✅ |
| 79 | 2027-02-23 | shape-shift-easy-2027-02-23 | 4 | 40 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 80 | 2027-02-24 | shape-shift-easy-2027-02-24 | 4 | 20 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 81 | 2027-02-25 | shape-shift-easy-2027-02-25 | 4 | 36 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 82 | 2027-02-26 | shape-shift-easy-2027-02-26 | 4 | 24 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 83 | 2027-02-27 | shape-shift-easy-2027-02-27 | 3 | 28 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 84 | 2027-02-28 | shape-shift-easy-2027-02-28 | 4 | 8 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 85 | 2027-03-01 | shape-shift-easy-2027-03-01 | 3 | 36 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 86 | 2027-03-02 | shape-shift-easy-2027-03-02 | 3 | 48 | 6 | true | true | true | true | 15 | 14 | 19 | ✅ |
| 87 | 2027-03-03 | shape-shift-easy-2027-03-03 | 4 | 12 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 88 | 2027-03-04 | shape-shift-easy-2027-03-04 | 4 | 8 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 89 | 2027-03-05 | shape-shift-easy-2027-03-05 | 3 | 8 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 90 | 2027-03-06 | shape-shift-easy-2027-03-06 | 4 | 56 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 91 | 2027-03-07 | shape-shift-easy-2027-03-07 | 4 | 72 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 92 | 2027-03-08 | shape-shift-easy-2027-03-08 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 93 | 2027-03-09 | shape-shift-easy-2027-03-09 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 94 | 2027-03-10 | shape-shift-easy-2027-03-10 | 4 | 54 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 95 | 2027-03-11 | shape-shift-easy-2027-03-11 | 3 | 64 | 6 | true | true | true | true | 7 | 6 | 9 | ✅ |
| 96 | 2027-03-12 | shape-shift-easy-2027-03-12 | 4 | 24 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 97 | 2027-03-13 | shape-shift-easy-2027-03-13 | 4 | 20 | 6 | true | true | true | true | 6 | 5 | 9 | ✅ |
| 98 | 2027-03-14 | shape-shift-easy-2027-03-14 | 3 | 80 | 6 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 99 | 2027-03-15 | shape-shift-easy-2027-03-15 | 3 | 28 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 100 | 2027-03-16 | shape-shift-easy-2027-03-16 | 3 | 60 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 101 | 2027-03-17 | shape-shift-easy-2027-03-17 | 4 | 32 | 2 | true | true | true | true | 6 | 5 | 8 | ✅ |
| 102 | 2027-03-18 | shape-shift-easy-2027-03-18 | 4 | 12 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 103 | 2027-03-19 | shape-shift-easy-2027-03-19 | 4 | 16 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 104 | 2027-03-20 | shape-shift-easy-2027-03-20 | 3 | 72 | 6 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 105 | 2027-03-21 | shape-shift-easy-2027-03-21 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 106 | 2027-03-22 | shape-shift-easy-2027-03-22 | 3 | 36 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 107 | 2027-03-23 | shape-shift-easy-2027-03-23 | 4 | 2 | 6 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 108 | 2027-03-24 | shape-shift-easy-2027-03-24 | 4 | 8 | 2 | true | true | true | true | 6 | 5 | 9 | ✅ |
| 109 | 2027-03-25 | shape-shift-easy-2027-03-25 | 4 | 12 | 2 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 110 | 2027-03-26 | shape-shift-easy-2027-03-26 | 4 | 24 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 111 | 2027-03-27 | shape-shift-easy-2027-03-27 | 4 | 6 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 112 | 2027-03-28 | shape-shift-easy-2027-03-28 | 4 | 12 | 2 | true | true | true | true | 10 | 9 | 14 | ✅ |
| 113 | 2027-03-29 | shape-shift-easy-2027-03-29 | 3 | 64 | 6 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 114 | 2027-03-30 | shape-shift-easy-2027-03-30 | 4 | 12 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 115 | 2027-03-31 | shape-shift-easy-2027-03-31 | 3 | 112 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 116 | 2027-04-01 | shape-shift-easy-2027-04-01 | 4 | 72 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 117 | 2027-04-02 | shape-shift-easy-2027-04-02 | 3 | 4 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 118 | 2027-04-03 | shape-shift-easy-2027-04-03 | 4 | 24 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 119 | 2027-04-04 | shape-shift-easy-2027-04-04 | 4 | 6 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 120 | 2027-04-05 | shape-shift-easy-2027-04-05 | 4 | 8 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 121 | 2027-04-06 | shape-shift-easy-2027-04-06 | 4 | 28 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 122 | 2027-04-07 | shape-shift-easy-2027-04-07 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 123 | 2027-04-08 | shape-shift-easy-2027-04-08 | 4 | 16 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 124 | 2027-04-09 | shape-shift-easy-2027-04-09 | 4 | 12 | 2 | true | true | true | true | 4 | 3 | 7 | ✅ |
| 125 | 2027-04-10 | shape-shift-easy-2027-04-10 | 3 | 8 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 126 | 2027-04-11 | shape-shift-easy-2027-04-11 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 127 | 2027-04-12 | shape-shift-easy-2027-04-12 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 128 | 2027-04-13 | shape-shift-easy-2027-04-13 | 4 | 32 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 129 | 2027-04-14 | shape-shift-easy-2027-04-14 | 3 | 60 | 6 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 130 | 2027-04-15 | shape-shift-easy-2027-04-15 | 3 | 24 | 6 | true | true | true | true | 7 | 6 | 8 | ✅ |
| 131 | 2027-04-16 | shape-shift-easy-2027-04-16 | 4 | 32 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 132 | 2027-04-17 | shape-shift-easy-2027-04-17 | 4 | 32 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 133 | 2027-04-18 | shape-shift-easy-2027-04-18 | 4 | 72 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 134 | 2027-04-19 | shape-shift-easy-2027-04-19 | 4 | 20 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 135 | 2027-04-20 | shape-shift-easy-2027-04-20 | 4 | 48 | 2 | true | true | true | true | 8 | 7 | 10 | ✅ |
| 136 | 2027-04-21 | shape-shift-easy-2027-04-21 | 3 | 24 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 137 | 2027-04-22 | shape-shift-easy-2027-04-22 | 4 | 20 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 138 | 2027-04-23 | shape-shift-easy-2027-04-23 | 4 | 36 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 139 | 2027-04-24 | shape-shift-easy-2027-04-24 | 4 | 32 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 140 | 2027-04-25 | shape-shift-easy-2027-04-25 | 4 | 16 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 141 | 2027-04-26 | shape-shift-easy-2027-04-26 | 3 | 16 | 6 | true | true | true | true | 5 | 4 | 5 | ✅ |
| 142 | 2027-04-27 | shape-shift-easy-2027-04-27 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 143 | 2027-04-28 | shape-shift-easy-2027-04-28 | 3 | 72 | 6 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 144 | 2027-04-29 | shape-shift-easy-2027-04-29 | 4 | 72 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 145 | 2027-04-30 | shape-shift-easy-2027-04-30 | 4 | 12 | 6 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 146 | 2027-05-01 | shape-shift-easy-2027-05-01 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 147 | 2027-05-02 | shape-shift-easy-2027-05-02 | 4 | 72 | 2 | true | true | true | true | 8 | 7 | 9 | ✅ |
| 148 | 2027-05-03 | shape-shift-easy-2027-05-03 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 149 | 2027-05-04 | shape-shift-easy-2027-05-04 | 4 | 30 | 2 | true | true | true | true | 6 | 5 | 6 | ✅ |
| 150 | 2027-05-05 | shape-shift-easy-2027-05-05 | 4 | 72 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 151 | 2027-05-06 | shape-shift-easy-2027-05-06 | 4 | 16 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 152 | 2027-05-07 | shape-shift-easy-2027-05-07 | 3 | 80 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 153 | 2027-05-08 | shape-shift-easy-2027-05-08 | 4 | 20 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 154 | 2027-05-09 | shape-shift-easy-2027-05-09 | 3 | 12 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 155 | 2027-05-10 | shape-shift-easy-2027-05-10 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 156 | 2027-05-11 | shape-shift-easy-2027-05-11 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 157 | 2027-05-12 | shape-shift-easy-2027-05-12 | 4 | 56 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 158 | 2027-05-13 | shape-shift-easy-2027-05-13 | 4 | 8 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 159 | 2027-05-14 | shape-shift-easy-2027-05-14 | 3 | 32 | 6 | true | true | true | true | 9 | 8 | 10 | ✅ |
| 160 | 2027-05-15 | shape-shift-easy-2027-05-15 | 3 | 64 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 161 | 2027-05-16 | shape-shift-easy-2027-05-16 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 162 | 2027-05-17 | shape-shift-easy-2027-05-17 | 4 | 64 | 2 | true | true | true | true | 6 | 5 | 8 | ✅ |
| 163 | 2027-05-18 | shape-shift-easy-2027-05-18 | 4 | 12 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 164 | 2027-05-19 | shape-shift-easy-2027-05-19 | 3 | 16 | 6 | true | true | true | true | 7 | 6 | 8 | ✅ |
| 165 | 2027-05-20 | shape-shift-easy-2027-05-20 | 4 | 72 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 166 | 2027-05-21 | shape-shift-easy-2027-05-21 | 3 | 12 | 6 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 167 | 2027-05-22 | shape-shift-easy-2027-05-22 | 4 | 24 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 168 | 2027-05-23 | shape-shift-easy-2027-05-23 | 3 | 32 | 6 | true | true | true | true | 15 | 14 | 23 | ✅ |
| 169 | 2027-05-24 | shape-shift-easy-2027-05-24 | 3 | 32 | 6 | true | true | true | true | 3 | 2 | 5 | ✅ |
| 170 | 2027-05-25 | shape-shift-easy-2027-05-25 | 4 | 28 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 171 | 2027-05-26 | shape-shift-easy-2027-05-26 | 4 | 6 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 172 | 2027-05-27 | shape-shift-easy-2027-05-27 | 4 | 18 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 173 | 2027-05-28 | shape-shift-easy-2027-05-28 | 3 | 40 | 6 | true | true | true | true | 11 | 10 | 14 | ✅ |
| 174 | 2027-05-29 | shape-shift-easy-2027-05-29 | 4 | 6 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 175 | 2027-05-30 | shape-shift-easy-2027-05-30 | 4 | 6 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 176 | 2027-05-31 | shape-shift-easy-2027-05-31 | 4 | 8 | 6 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 177 | 2027-06-01 | shape-shift-easy-2027-06-01 | 3 | 20 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 178 | 2027-06-02 | shape-shift-easy-2027-06-02 | 4 | 40 | 2 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 179 | 2027-06-03 | shape-shift-easy-2027-06-03 | 4 | 12 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 180 | 2027-06-04 | shape-shift-easy-2027-06-04 | 4 | 16 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 181 | 2027-06-05 | shape-shift-easy-2027-06-05 | 4 | 16 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 182 | 2027-06-06 | shape-shift-easy-2027-06-06 | 4 | 16 | 6 | true | true | true | true | 6 | 5 | 7 | ✅ |
| 183 | 2027-06-07 | shape-shift-easy-2027-06-07 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 184 | 2027-06-08 | shape-shift-easy-2027-06-08 | 4 | 72 | 2 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 185 | 2027-06-09 | shape-shift-easy-2027-06-09 | 4 | 32 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 186 | 2027-06-10 | shape-shift-easy-2027-06-10 | 4 | 8 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 187 | 2027-06-11 | shape-shift-easy-2027-06-11 | 4 | 72 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 188 | 2027-06-12 | shape-shift-easy-2027-06-12 | 4 | 12 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 189 | 2027-06-13 | shape-shift-easy-2027-06-13 | 3 | 12 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 190 | 2027-06-14 | shape-shift-easy-2027-06-14 | 3 | 36 | 6 | true | true | true | true | 5 | 4 | 5 | ✅ |
| 191 | 2027-06-15 | shape-shift-easy-2027-06-15 | 4 | 32 | 2 | true | true | true | true | 8 | 7 | 11 | ✅ |
| 192 | 2027-06-16 | shape-shift-easy-2027-06-16 | 4 | 8 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 193 | 2027-06-17 | shape-shift-easy-2027-06-17 | 3 | 36 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 194 | 2027-06-18 | shape-shift-easy-2027-06-18 | 4 | 80 | 2 | true | true | true | true | 10 | 9 | 12 | ✅ |
| 195 | 2027-06-19 | shape-shift-easy-2027-06-19 | 4 | 8 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 196 | 2027-06-20 | shape-shift-easy-2027-06-20 | 4 | 5 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 197 | 2027-06-21 | shape-shift-easy-2027-06-21 | 3 | 8 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 198 | 2027-06-22 | shape-shift-easy-2027-06-22 | 4 | 8 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 199 | 2027-06-23 | shape-shift-easy-2027-06-23 | 4 | 9 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 200 | 2027-06-24 | shape-shift-easy-2027-06-24 | 4 | 32 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 201 | 2027-06-25 | shape-shift-easy-2027-06-25 | 4 | 36 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 202 | 2027-06-26 | shape-shift-easy-2027-06-26 | 3 | 32 | 6 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 203 | 2027-06-27 | shape-shift-easy-2027-06-27 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 204 | 2027-06-28 | shape-shift-easy-2027-06-28 | 4 | 8 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 205 | 2027-06-29 | shape-shift-easy-2027-06-29 | 4 | 24 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 206 | 2027-06-30 | shape-shift-easy-2027-06-30 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 207 | 2027-07-01 | shape-shift-easy-2027-07-01 | 3 | 96 | 6 | true | true | true | true | 5 | 4 | 5 | ✅ |
| 208 | 2027-07-02 | shape-shift-easy-2027-07-02 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 209 | 2027-07-03 | shape-shift-easy-2027-07-03 | 4 | 48 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 210 | 2027-07-04 | shape-shift-easy-2027-07-04 | 4 | 24 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 211 | 2027-07-05 | shape-shift-easy-2027-07-05 | 3 | 48 | 6 | true | true | true | true | 3 | 2 | 5 | ✅ |
| 212 | 2027-07-06 | shape-shift-easy-2027-07-06 | 4 | 36 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 213 | 2027-07-07 | shape-shift-easy-2027-07-07 | 3 | 72 | 6 | true | true | true | true | 5 | 4 | 7 | ✅ |
| 214 | 2027-07-08 | shape-shift-easy-2027-07-08 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 215 | 2027-07-09 | shape-shift-easy-2027-07-09 | 3 | 64 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 216 | 2027-07-10 | shape-shift-easy-2027-07-10 | 4 | 24 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 217 | 2027-07-11 | shape-shift-easy-2027-07-11 | 4 | 24 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 218 | 2027-07-12 | shape-shift-easy-2027-07-12 | 4 | 24 | 6 | true | true | true | true | 4 | 3 | 7 | ✅ |
| 219 | 2027-07-13 | shape-shift-easy-2027-07-13 | 4 | 8 | 6 | true | true | true | true | 8 | 7 | 13 | ✅ |
| 220 | 2027-07-14 | shape-shift-easy-2027-07-14 | 4 | 28 | 2 | true | true | true | true | 6 | 5 | 8 | ✅ |
| 221 | 2027-07-15 | shape-shift-easy-2027-07-15 | 4 | 12 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 222 | 2027-07-16 | shape-shift-easy-2027-07-16 | 4 | 20 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 223 | 2027-07-17 | shape-shift-easy-2027-07-17 | 4 | 4 | 6 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 224 | 2027-07-18 | shape-shift-easy-2027-07-18 | 4 | 24 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 225 | 2027-07-19 | shape-shift-easy-2027-07-19 | 4 | 24 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 226 | 2027-07-20 | shape-shift-easy-2027-07-20 | 4 | 72 | 2 | true | true | true | true | 6 | 5 | 9 | ✅ |
| 227 | 2027-07-21 | shape-shift-easy-2027-07-21 | 4 | 12 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 228 | 2027-07-22 | shape-shift-easy-2027-07-22 | 4 | 72 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 229 | 2027-07-23 | shape-shift-easy-2027-07-23 | 4 | 32 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 230 | 2027-07-24 | shape-shift-easy-2027-07-24 | 4 | 20 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 231 | 2027-07-25 | shape-shift-easy-2027-07-25 | 4 | 18 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 232 | 2027-07-26 | shape-shift-easy-2027-07-26 | 4 | 20 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 233 | 2027-07-27 | shape-shift-easy-2027-07-27 | 3 | 72 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 234 | 2027-07-28 | shape-shift-easy-2027-07-28 | 4 | 8 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 235 | 2027-07-29 | shape-shift-easy-2027-07-29 | 3 | 40 | 6 | true | true | true | true | 7 | 6 | 9 | ✅ |
| 236 | 2027-07-30 | shape-shift-easy-2027-07-30 | 4 | 28 | 6 | true | true | true | true | 6 | 5 | 8 | ✅ |
| 237 | 2027-07-31 | shape-shift-easy-2027-07-31 | 4 | 48 | 2 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 238 | 2027-08-01 | shape-shift-easy-2027-08-01 | 3 | 72 | 6 | true | true | true | true | 7 | 6 | 7 | ✅ |
| 239 | 2027-08-02 | shape-shift-easy-2027-08-02 | 4 | 8 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 240 | 2027-08-03 | shape-shift-easy-2027-08-03 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 241 | 2027-08-04 | shape-shift-easy-2027-08-04 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 242 | 2027-08-05 | shape-shift-easy-2027-08-05 | 3 | 40 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 243 | 2027-08-06 | shape-shift-easy-2027-08-06 | 3 | 36 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 244 | 2027-08-07 | shape-shift-easy-2027-08-07 | 4 | 2 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 245 | 2027-08-08 | shape-shift-easy-2027-08-08 | 3 | 48 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 246 | 2027-08-09 | shape-shift-easy-2027-08-09 | 3 | 48 | 6 | true | true | true | true | 3 | 2 | 5 | ✅ |
| 247 | 2027-08-10 | shape-shift-easy-2027-08-10 | 4 | 16 | 2 | true | true | true | true | 10 | 9 | 12 | ✅ |
| 248 | 2027-08-11 | shape-shift-easy-2027-08-11 | 4 | 16 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 249 | 2027-08-12 | shape-shift-easy-2027-08-12 | 4 | 28 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 250 | 2027-08-13 | shape-shift-easy-2027-08-13 | 4 | 80 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 251 | 2027-08-14 | shape-shift-easy-2027-08-14 | 3 | 48 | 6 | true | true | true | true | 3 | 2 | 6 | ✅ |
| 252 | 2027-08-15 | shape-shift-easy-2027-08-15 | 4 | 12 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 253 | 2027-08-16 | shape-shift-easy-2027-08-16 | 4 | 20 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 254 | 2027-08-17 | shape-shift-easy-2027-08-17 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 255 | 2027-08-18 | shape-shift-easy-2027-08-18 | 3 | 16 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 256 | 2027-08-19 | shape-shift-easy-2027-08-19 | 3 | 48 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 257 | 2027-08-20 | shape-shift-easy-2027-08-20 | 4 | 12 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 258 | 2027-08-21 | shape-shift-easy-2027-08-21 | 4 | 6 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 259 | 2027-08-22 | shape-shift-easy-2027-08-22 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 260 | 2027-08-23 | shape-shift-easy-2027-08-23 | 3 | 12 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 261 | 2027-08-24 | shape-shift-easy-2027-08-24 | 4 | 4 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 262 | 2027-08-25 | shape-shift-easy-2027-08-25 | 4 | 56 | 2 | true | true | true | true | 6 | 5 | 8 | ✅ |
| 263 | 2027-08-26 | shape-shift-easy-2027-08-26 | 3 | 8 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 264 | 2027-08-27 | shape-shift-easy-2027-08-27 | 3 | 24 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 265 | 2027-08-28 | shape-shift-easy-2027-08-28 | 3 | 36 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 266 | 2027-08-29 | shape-shift-easy-2027-08-29 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 267 | 2027-08-30 | shape-shift-easy-2027-08-30 | 3 | 48 | 6 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 268 | 2027-08-31 | shape-shift-easy-2027-08-31 | 4 | 40 | 2 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 269 | 2027-09-01 | shape-shift-easy-2027-09-01 | 4 | 24 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 270 | 2027-09-02 | shape-shift-easy-2027-09-02 | 3 | 8 | 6 | true | true | true | true | 5 | 4 | 7 | ✅ |
| 271 | 2027-09-03 | shape-shift-easy-2027-09-03 | 4 | 20 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 272 | 2027-09-04 | shape-shift-easy-2027-09-04 | 3 | 60 | 6 | true | true | true | true | 3 | 2 | 5 | ✅ |
| 273 | 2027-09-05 | shape-shift-easy-2027-09-05 | 4 | 9 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 274 | 2027-09-06 | shape-shift-easy-2027-09-06 | 4 | 28 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 275 | 2027-09-07 | shape-shift-easy-2027-09-07 | 3 | 56 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 276 | 2027-09-08 | shape-shift-easy-2027-09-08 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 277 | 2027-09-09 | shape-shift-easy-2027-09-09 | 4 | 30 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 278 | 2027-09-10 | shape-shift-easy-2027-09-10 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 279 | 2027-09-11 | shape-shift-easy-2027-09-11 | 4 | 28 | 2 | true | true | true | true | 10 | 9 | 11 | ✅ |
| 280 | 2027-09-12 | shape-shift-easy-2027-09-12 | 4 | 36 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 281 | 2027-09-13 | shape-shift-easy-2027-09-13 | 3 | 36 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 282 | 2027-09-14 | shape-shift-easy-2027-09-14 | 4 | 40 | 2 | true | true | true | true | 14 | 13 | 16 | ✅ |
| 283 | 2027-09-15 | shape-shift-easy-2027-09-15 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 284 | 2027-09-16 | shape-shift-easy-2027-09-16 | 4 | 36 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 285 | 2027-09-17 | shape-shift-easy-2027-09-17 | 4 | 12 | 2 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 286 | 2027-09-18 | shape-shift-easy-2027-09-18 | 3 | 64 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 287 | 2027-09-19 | shape-shift-easy-2027-09-19 | 4 | 5 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 288 | 2027-09-20 | shape-shift-easy-2027-09-20 | 4 | 72 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 289 | 2027-09-21 | shape-shift-easy-2027-09-21 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 290 | 2027-09-22 | shape-shift-easy-2027-09-22 | 4 | 24 | 6 | true | true | true | true | 8 | 7 | 9 | ✅ |
| 291 | 2027-09-23 | shape-shift-easy-2027-09-23 | 4 | 16 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 292 | 2027-09-24 | shape-shift-easy-2027-09-24 | 4 | 6 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 293 | 2027-09-25 | shape-shift-easy-2027-09-25 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 294 | 2027-09-26 | shape-shift-easy-2027-09-26 | 4 | 4 | 6 | true | true | true | true | 6 | 5 | 7 | ✅ |
| 295 | 2027-09-27 | shape-shift-easy-2027-09-27 | 3 | 112 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 296 | 2027-09-28 | shape-shift-easy-2027-09-28 | 3 | 24 | 6 | true | true | true | true | 5 | 4 | 5 | ✅ |
| 297 | 2027-09-29 | shape-shift-easy-2027-09-29 | 3 | 24 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 298 | 2027-09-30 | shape-shift-easy-2027-09-30 | 4 | 24 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 299 | 2027-10-01 | shape-shift-easy-2027-10-01 | 4 | 20 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 300 | 2027-10-02 | shape-shift-easy-2027-10-02 | 4 | 20 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 301 | 2027-10-03 | shape-shift-easy-2027-10-03 | 4 | 36 | 2 | true | true | true | true | 10 | 9 | 14 | ✅ |
| 302 | 2027-10-04 | shape-shift-easy-2027-10-04 | 4 | 32 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 303 | 2027-10-05 | shape-shift-easy-2027-10-05 | 4 | 20 | 2 | true | true | true | true | 4 | 3 | 7 | ✅ |
| 304 | 2027-10-06 | shape-shift-easy-2027-10-06 | 4 | 8 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 305 | 2027-10-07 | shape-shift-easy-2027-10-07 | 3 | 96 | 6 | true | true | true | true | 7 | 6 | 7 | ✅ |
| 306 | 2027-10-08 | shape-shift-easy-2027-10-08 | 3 | 60 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 307 | 2027-10-09 | shape-shift-easy-2027-10-09 | 3 | 32 | 6 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 308 | 2027-10-10 | shape-shift-easy-2027-10-10 | 4 | 16 | 2 | true | true | true | true | 10 | 9 | 11 | ✅ |
| 309 | 2027-10-11 | shape-shift-easy-2027-10-11 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 310 | 2027-10-12 | shape-shift-easy-2027-10-12 | 4 | 20 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 311 | 2027-10-13 | shape-shift-easy-2027-10-13 | 3 | 28 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 312 | 2027-10-14 | shape-shift-easy-2027-10-14 | 4 | 24 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 313 | 2027-10-15 | shape-shift-easy-2027-10-15 | 4 | 8 | 6 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 314 | 2027-10-16 | shape-shift-easy-2027-10-16 | 3 | 32 | 6 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 315 | 2027-10-17 | shape-shift-easy-2027-10-17 | 4 | 8 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 316 | 2027-10-18 | shape-shift-easy-2027-10-18 | 4 | 6 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 317 | 2027-10-19 | shape-shift-easy-2027-10-19 | 3 | 20 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 318 | 2027-10-20 | shape-shift-easy-2027-10-20 | 4 | 36 | 2 | true | true | true | true | 6 | 5 | 9 | ✅ |
| 319 | 2027-10-21 | shape-shift-easy-2027-10-21 | 4 | 48 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 320 | 2027-10-22 | shape-shift-easy-2027-10-22 | 4 | 12 | 2 | true | true | true | true | 6 | 5 | 16 | ✅ |
| 321 | 2027-10-23 | shape-shift-easy-2027-10-23 | 3 | 12 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 322 | 2027-10-24 | shape-shift-easy-2027-10-24 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 323 | 2027-10-25 | shape-shift-easy-2027-10-25 | 4 | 24 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 324 | 2027-10-26 | shape-shift-easy-2027-10-26 | 4 | 8 | 6 | true | true | true | true | 4 | 3 | 7 | ✅ |
| 325 | 2027-10-27 | shape-shift-easy-2027-10-27 | 3 | 36 | 6 | true | true | true | true | 5 | 4 | 7 | ✅ |
| 326 | 2027-10-28 | shape-shift-easy-2027-10-28 | 4 | 32 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 327 | 2027-10-29 | shape-shift-easy-2027-10-29 | 4 | 16 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 328 | 2027-10-30 | shape-shift-easy-2027-10-30 | 4 | 72 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 329 | 2027-10-31 | shape-shift-easy-2027-10-31 | 4 | 8 | 6 | true | true | true | true | 6 | 5 | 8 | ✅ |
| 330 | 2027-11-01 | shape-shift-easy-2027-11-01 | 4 | 24 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 331 | 2027-11-02 | shape-shift-easy-2027-11-02 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 332 | 2027-11-03 | shape-shift-easy-2027-11-03 | 3 | 64 | 6 | true | true | true | true | 5 | 4 | 5 | ✅ |
| 333 | 2027-11-04 | shape-shift-easy-2027-11-04 | 3 | 60 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 334 | 2027-11-05 | shape-shift-easy-2027-11-05 | 4 | 32 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 335 | 2027-11-06 | shape-shift-easy-2027-11-06 | 4 | 24 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 336 | 2027-11-07 | shape-shift-easy-2027-11-07 | 4 | 30 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 337 | 2027-11-08 | shape-shift-easy-2027-11-08 | 4 | 60 | 2 | true | true | true | true | 6 | 5 | 9 | ✅ |
| 338 | 2027-11-09 | shape-shift-easy-2027-11-09 | 4 | 6 | 6 | true | true | true | true | 6 | 5 | 7 | ✅ |
| 339 | 2027-11-10 | shape-shift-easy-2027-11-10 | 4 | 16 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 340 | 2027-11-11 | shape-shift-easy-2027-11-11 | 4 | 60 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 341 | 2027-11-12 | shape-shift-easy-2027-11-12 | 4 | 28 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 342 | 2027-11-13 | shape-shift-easy-2027-11-13 | 3 | 40 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 343 | 2027-11-14 | shape-shift-easy-2027-11-14 | 4 | 12 | 6 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 344 | 2027-11-15 | shape-shift-easy-2027-11-15 | 4 | 12 | 2 | true | true | true | true | 6 | 5 | 6 | ✅ |
| 345 | 2027-11-16 | shape-shift-easy-2027-11-16 | 4 | 56 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 346 | 2027-11-17 | shape-shift-easy-2027-11-17 | 4 | 20 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 347 | 2027-11-18 | shape-shift-easy-2027-11-18 | 4 | 12 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 348 | 2027-11-19 | shape-shift-easy-2027-11-19 | 4 | 16 | 2 | true | true | true | true | 6 | 5 | 6 | ✅ |
| 349 | 2027-11-20 | shape-shift-easy-2027-11-20 | 4 | 12 | 2 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 350 | 2027-11-21 | shape-shift-easy-2027-11-21 | 4 | 24 | 2 | true | true | true | true | 6 | 5 | 6 | ✅ |
| 351 | 2027-11-22 | shape-shift-easy-2027-11-22 | 4 | 24 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 352 | 2027-11-23 | shape-shift-easy-2027-11-23 | 4 | 8 | 6 | true | true | true | true | 6 | 5 | 7 | ✅ |
| 353 | 2027-11-24 | shape-shift-easy-2027-11-24 | 4 | 8 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 354 | 2027-11-25 | shape-shift-easy-2027-11-25 | 3 | 24 | 6 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 355 | 2027-11-26 | shape-shift-easy-2027-11-26 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 356 | 2027-11-27 | shape-shift-easy-2027-11-27 | 4 | 8 | 6 | true | true | true | true | 6 | 5 | 7 | ✅ |
| 357 | 2027-11-28 | shape-shift-easy-2027-11-28 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 358 | 2027-11-29 | shape-shift-easy-2027-11-29 | 4 | 12 | 6 | true | true | true | true | 8 | 7 | 10 | ✅ |
| 359 | 2027-11-30 | shape-shift-easy-2027-11-30 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 360 | 2027-12-01 | shape-shift-easy-2027-12-01 | 3 | 24 | 6 | true | true | true | true | 5 | 4 | 8 | ✅ |
| 361 | 2027-12-02 | shape-shift-easy-2027-12-02 | 3 | 48 | 6 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 362 | 2027-12-03 | shape-shift-easy-2027-12-03 | 4 | 40 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 363 | 2027-12-04 | shape-shift-easy-2027-12-04 | 4 | 32 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 364 | 2027-12-05 | shape-shift-easy-2027-12-05 | 3 | 24 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 365 | 2027-12-06 | shape-shift-easy-2027-12-06 | 4 | 12 | 6 | true | true | true | true | 4 | 3 | 5 | ✅ |
