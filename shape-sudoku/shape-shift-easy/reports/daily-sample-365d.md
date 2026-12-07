# Shape Shift – Easy : daily challenge sample verification

- Time zone: `Asia/Tokyo`
- ID template: `shape-shift-easy-YYYY-MM-DD`
- Rule version: `shape-shift-easy-rules-v2`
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
| total rejected candidates | 540 |
| max attempts in one day | 16 |
| average attempts per day | 2.48 |
| days that needed the deterministic fallback | 0 |
| generation time (total / avg / max) | 2616 ms / 3.45 ms / 71 ms |
| average logic steps | 26.6 |
| givens range | 4–6 |

## Duplication

| metric | value |
| --- | --- |
| distinct payloads | 362 / 365 |
| duplicate payload days | 3 |
| distinct up to mirror symmetry (round-2 metric) | 359 / 365 |
| mirror-equivalent days (round-2 metric) | 6 |
| distinct up to the FULL symmetry group | 346 / 365 |
| days equivalent to an earlier day (full group) | 19 |

Equivalence kinds (a day equivalent to an earlier day, by transform):

- `mirror+identity`: 3
- `mirror+complement`: 3
- `mirror+swap46+complement`: 1
- `identity`: 3
- `complement`: 2
- `swap46+identity`: 1
- `swap46+complement`: 2
- `mirror+swap46+identity`: 4

## Strict release run (canonical dedup, rule version in identity)

| metric | value |
| --- | --- |
| published entries | 365 / 365 |
| distinct canonical signatures | 365 |
| unfillable days (reported, never repeated) | 0 |

Naive stream collisions the strict dedup replaced:

- `complement`: 1
- `mirror+identity`: 2
- `identity`: 1
- `mirror+complement`: 1
- `mirror+swap46+complement`: 3

No failures: every day generated a legal, unique, gate-passing, guess-free puzzle.

## Per-day detail

| # | date | puzzle id | givens | noFold | noVein | gate | logic | usedB | usedC | attempts | rej | ms | ok |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-07 | shape-shift-easy-2026-12-07 | 4 | 12 | 6 | true | true | true | true | 1 | 0 | 43 | ✅ |
| 2 | 2026-12-08 | shape-shift-easy-2026-12-08 | 4 | 24 | 2 | true | true | true | true | 4 | 3 | 11 | ✅ |
| 3 | 2026-12-09 | shape-shift-easy-2026-12-09 | 5 | 6 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 4 | 2026-12-10 | shape-shift-easy-2026-12-10 | 6 | 8 | 2 | true | true | true | true | 6 | 5 | 8 | ✅ |
| 5 | 2026-12-11 | shape-shift-easy-2026-12-11 | 6 | 12 | 2 | true | true | true | true | 3 | 2 | 5 | ✅ |
| 6 | 2026-12-12 | shape-shift-easy-2026-12-12 | 4 | 12 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 7 | 2026-12-13 | shape-shift-easy-2026-12-13 | 5 | 20 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 8 | 2026-12-14 | shape-shift-easy-2026-12-14 | 5 | 8 | 2 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 9 | 2026-12-15 | shape-shift-easy-2026-12-15 | 4 | 18 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 10 | 2026-12-16 | shape-shift-easy-2026-12-16 | 5 | 12 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 11 | 2026-12-17 | shape-shift-easy-2026-12-17 | 4 | 40 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 12 | 2026-12-18 | shape-shift-easy-2026-12-18 | 5 | 20 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 13 | 2026-12-19 | shape-shift-easy-2026-12-19 | 4 | 16 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 14 | 2026-12-20 | shape-shift-easy-2026-12-20 | 4 | 40 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 15 | 2026-12-21 | shape-shift-easy-2026-12-21 | 4 | 60 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 16 | 2026-12-22 | shape-shift-easy-2026-12-22 | 4 | 40 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 17 | 2026-12-23 | shape-shift-easy-2026-12-23 | 4 | 20 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 18 | 2026-12-24 | shape-shift-easy-2026-12-24 | 4 | 8 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 19 | 2026-12-25 | shape-shift-easy-2026-12-25 | 5 | 36 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 20 | 2026-12-26 | shape-shift-easy-2026-12-26 | 4 | 80 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 21 | 2026-12-27 | shape-shift-easy-2026-12-27 | 4 | 16 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 22 | 2026-12-28 | shape-shift-easy-2026-12-28 | 4 | 32 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 23 | 2026-12-29 | shape-shift-easy-2026-12-29 | 6 | 4 | 2 | true | true | true | true | 3 | 2 | 5 | ✅ |
| 24 | 2026-12-30 | shape-shift-easy-2026-12-30 | 5 | 16 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 25 | 2026-12-31 | shape-shift-easy-2026-12-31 | 4 | 36 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 26 | 2027-01-01 | shape-shift-easy-2027-01-01 | 4 | 36 | 2 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 27 | 2027-01-02 | shape-shift-easy-2027-01-02 | 4 | 32 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 28 | 2027-01-03 | shape-shift-easy-2027-01-03 | 6 | 2 | 2 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 29 | 2027-01-04 | shape-shift-easy-2027-01-04 | 5 | 20 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 30 | 2027-01-05 | shape-shift-easy-2027-01-05 | 4 | 12 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 31 | 2027-01-06 | shape-shift-easy-2027-01-06 | 4 | 24 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 32 | 2027-01-07 | shape-shift-easy-2027-01-07 | 5 | 8 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 33 | 2027-01-08 | shape-shift-easy-2027-01-08 | 6 | 4 | 2 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 34 | 2027-01-09 | shape-shift-easy-2027-01-09 | 4 | 32 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 35 | 2027-01-10 | shape-shift-easy-2027-01-10 | 4 | 56 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 36 | 2027-01-11 | shape-shift-easy-2027-01-11 | 5 | 4 | 6 | true | true | true | true | 11 | 10 | 14 | ✅ |
| 37 | 2027-01-12 | shape-shift-easy-2027-01-12 | 4 | 4 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 38 | 2027-01-13 | shape-shift-easy-2027-01-13 | 4 | 12 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 39 | 2027-01-14 | shape-shift-easy-2027-01-14 | 4 | 16 | 2 | true | true | true | true | 7 | 6 | 8 | ✅ |
| 40 | 2027-01-15 | shape-shift-easy-2027-01-15 | 5 | 8 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 41 | 2027-01-16 | shape-shift-easy-2027-01-16 | 4 | 32 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 42 | 2027-01-17 | shape-shift-easy-2027-01-17 | 4 | 32 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 43 | 2027-01-18 | shape-shift-easy-2027-01-18 | 5 | 9 | 2 | true | true | true | true | 5 | 4 | 8 | ✅ |
| 44 | 2027-01-19 | shape-shift-easy-2027-01-19 | 5 | 6 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 45 | 2027-01-20 | shape-shift-easy-2027-01-20 | 6 | 8 | 2 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 46 | 2027-01-21 | shape-shift-easy-2027-01-21 | 4 | 4 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 47 | 2027-01-22 | shape-shift-easy-2027-01-22 | 5 | 12 | 2 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 48 | 2027-01-23 | shape-shift-easy-2027-01-23 | 5 | 8 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 49 | 2027-01-24 | shape-shift-easy-2027-01-24 | 4 | 36 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 50 | 2027-01-25 | shape-shift-easy-2027-01-25 | 6 | 2 | 2 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 51 | 2027-01-26 | shape-shift-easy-2027-01-26 | 5 | 12 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 52 | 2027-01-27 | shape-shift-easy-2027-01-27 | 5 | 8 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 53 | 2027-01-28 | shape-shift-easy-2027-01-28 | 4 | 20 | 6 | true | true | true | true | 7 | 6 | 8 | ✅ |
| 54 | 2027-01-29 | shape-shift-easy-2027-01-29 | 4 | 12 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 55 | 2027-01-30 | shape-shift-easy-2027-01-30 | 4 | 16 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 56 | 2027-01-31 | shape-shift-easy-2027-01-31 | 4 | 20 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 57 | 2027-02-01 | shape-shift-easy-2027-02-01 | 4 | 20 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 58 | 2027-02-02 | shape-shift-easy-2027-02-02 | 4 | 6 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 59 | 2027-02-03 | shape-shift-easy-2027-02-03 | 4 | 8 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 60 | 2027-02-04 | shape-shift-easy-2027-02-04 | 4 | 6 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 61 | 2027-02-05 | shape-shift-easy-2027-02-05 | 4 | 72 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 62 | 2027-02-06 | shape-shift-easy-2027-02-06 | 6 | 3 | 2 | true | true | true | true | 9 | 8 | 9 | ✅ |
| 63 | 2027-02-07 | shape-shift-easy-2027-02-07 | 4 | 12 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 64 | 2027-02-08 | shape-shift-easy-2027-02-08 | 4 | 32 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 65 | 2027-02-09 | shape-shift-easy-2027-02-09 | 5 | 20 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 66 | 2027-02-10 | shape-shift-easy-2027-02-10 | 4 | 56 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 67 | 2027-02-11 | shape-shift-easy-2027-02-11 | 5 | 6 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 68 | 2027-02-12 | shape-shift-easy-2027-02-12 | 4 | 16 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 69 | 2027-02-13 | shape-shift-easy-2027-02-13 | 5 | 9 | 2 | true | true | true | true | 8 | 7 | 9 | ✅ |
| 70 | 2027-02-14 | shape-shift-easy-2027-02-14 | 5 | 6 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 71 | 2027-02-15 | shape-shift-easy-2027-02-15 | 4 | 48 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 72 | 2027-02-16 | shape-shift-easy-2027-02-16 | 4 | 20 | 6 | true | true | true | true | 7 | 6 | 9 | ✅ |
| 73 | 2027-02-17 | shape-shift-easy-2027-02-17 | 5 | 20 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 74 | 2027-02-18 | shape-shift-easy-2027-02-18 | 4 | 4 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 75 | 2027-02-19 | shape-shift-easy-2027-02-19 | 4 | 8 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 76 | 2027-02-20 | shape-shift-easy-2027-02-20 | 5 | 3 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 77 | 2027-02-21 | shape-shift-easy-2027-02-21 | 4 | 20 | 6 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 78 | 2027-02-22 | shape-shift-easy-2027-02-22 | 4 | 36 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 79 | 2027-02-23 | shape-shift-easy-2027-02-23 | 4 | 40 | 2 | true | true | true | true | 10 | 9 | 12 | ✅ |
| 80 | 2027-02-24 | shape-shift-easy-2027-02-24 | 6 | 8 | 2 | true | true | true | true | 3 | 2 | 5 | ✅ |
| 81 | 2027-02-25 | shape-shift-easy-2027-02-25 | 4 | 72 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 82 | 2027-02-26 | shape-shift-easy-2027-02-26 | 5 | 12 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 83 | 2027-02-27 | shape-shift-easy-2027-02-27 | 4 | 2 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 84 | 2027-02-28 | shape-shift-easy-2027-02-28 | 5 | 2 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 85 | 2027-03-01 | shape-shift-easy-2027-03-01 | 4 | 12 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 86 | 2027-03-02 | shape-shift-easy-2027-03-02 | 5 | 20 | 2 | true | true | true | true | 8 | 7 | 11 | ✅ |
| 87 | 2027-03-03 | shape-shift-easy-2027-03-03 | 5 | 12 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 88 | 2027-03-04 | shape-shift-easy-2027-03-04 | 5 | 8 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 89 | 2027-03-05 | shape-shift-easy-2027-03-05 | 6 | 5 | 2 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 90 | 2027-03-06 | shape-shift-easy-2027-03-06 | 5 | 16 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 91 | 2027-03-07 | shape-shift-easy-2027-03-07 | 5 | 20 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 92 | 2027-03-08 | shape-shift-easy-2027-03-08 | 4 | 12 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 93 | 2027-03-09 | shape-shift-easy-2027-03-09 | 4 | 72 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 94 | 2027-03-10 | shape-shift-easy-2027-03-10 | 4 | 54 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 95 | 2027-03-11 | shape-shift-easy-2027-03-11 | 5 | 16 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 96 | 2027-03-12 | shape-shift-easy-2027-03-12 | 4 | 24 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 97 | 2027-03-13 | shape-shift-easy-2027-03-13 | 4 | 64 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 98 | 2027-03-14 | shape-shift-easy-2027-03-14 | 5 | 20 | 2 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 99 | 2027-03-15 | shape-shift-easy-2027-03-15 | 4 | 9 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 100 | 2027-03-16 | shape-shift-easy-2027-03-16 | 4 | 15 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 101 | 2027-03-17 | shape-shift-easy-2027-03-17 | 4 | 16 | 2 | true | true | true | true | 10 | 9 | 10 | ✅ |
| 102 | 2027-03-18 | shape-shift-easy-2027-03-18 | 4 | 36 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 103 | 2027-03-19 | shape-shift-easy-2027-03-19 | 5 | 20 | 2 | true | true | true | true | 5 | 4 | 9 | ✅ |
| 104 | 2027-03-20 | shape-shift-easy-2027-03-20 | 5 | 9 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 105 | 2027-03-21 | shape-shift-easy-2027-03-21 | 4 | 20 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 106 | 2027-03-22 | shape-shift-easy-2027-03-22 | 4 | 12 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 107 | 2027-03-23 | shape-shift-easy-2027-03-23 | 6 | 4 | 2 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 108 | 2027-03-24 | shape-shift-easy-2027-03-24 | 5 | 20 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 109 | 2027-03-25 | shape-shift-easy-2027-03-25 | 4 | 12 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 110 | 2027-03-26 | shape-shift-easy-2027-03-26 | 5 | 12 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 111 | 2027-03-27 | shape-shift-easy-2027-03-27 | 5 | 4 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 112 | 2027-03-28 | shape-shift-easy-2027-03-28 | 6 | 6 | 2 | true | true | true | true | 6 | 5 | 6 | ✅ |
| 113 | 2027-03-29 | shape-shift-easy-2027-03-29 | 4 | 36 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 114 | 2027-03-30 | shape-shift-easy-2027-03-30 | 4 | 28 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 115 | 2027-03-31 | shape-shift-easy-2027-03-31 | 4 | 36 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 116 | 2027-04-01 | shape-shift-easy-2027-04-01 | 5 | 24 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 117 | 2027-04-02 | shape-shift-easy-2027-04-02 | 4 | 4 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 118 | 2027-04-03 | shape-shift-easy-2027-04-03 | 5 | 8 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 119 | 2027-04-04 | shape-shift-easy-2027-04-04 | 5 | 2 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 120 | 2027-04-05 | shape-shift-easy-2027-04-05 | 5 | 4 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 121 | 2027-04-06 | shape-shift-easy-2027-04-06 | 5 | 8 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 122 | 2027-04-07 | shape-shift-easy-2027-04-07 | 4 | 24 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 123 | 2027-04-08 | shape-shift-easy-2027-04-08 | 4 | 24 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 124 | 2027-04-09 | shape-shift-easy-2027-04-09 | 4 | 12 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 125 | 2027-04-10 | shape-shift-easy-2027-04-10 | 4 | 12 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 126 | 2027-04-11 | shape-shift-easy-2027-04-11 | 4 | 72 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 127 | 2027-04-12 | shape-shift-easy-2027-04-12 | 4 | 28 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 128 | 2027-04-13 | shape-shift-easy-2027-04-13 | 6 | 4 | 2 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 129 | 2027-04-14 | shape-shift-easy-2027-04-14 | 4 | 40 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 130 | 2027-04-15 | shape-shift-easy-2027-04-15 | 5 | 4 | 6 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 131 | 2027-04-16 | shape-shift-easy-2027-04-16 | 4 | 8 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 132 | 2027-04-17 | shape-shift-easy-2027-04-17 | 5 | 8 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 133 | 2027-04-18 | shape-shift-easy-2027-04-18 | 4 | 12 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 134 | 2027-04-19 | shape-shift-easy-2027-04-19 | 4 | 12 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 135 | 2027-04-20 | shape-shift-easy-2027-04-20 | 4 | 72 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 136 | 2027-04-21 | shape-shift-easy-2027-04-21 | 4 | 9 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 137 | 2027-04-22 | shape-shift-easy-2027-04-22 | 5 | 20 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 138 | 2027-04-23 | shape-shift-easy-2027-04-23 | 4 | 24 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 139 | 2027-04-24 | shape-shift-easy-2027-04-24 | 6 | 2 | 2 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 140 | 2027-04-25 | shape-shift-easy-2027-04-25 | 4 | 24 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 141 | 2027-04-26 | shape-shift-easy-2027-04-26 | 5 | 8 | 2 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 142 | 2027-04-27 | shape-shift-easy-2027-04-27 | 4 | 12 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 143 | 2027-04-28 | shape-shift-easy-2027-04-28 | 4 | 28 | 6 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 144 | 2027-04-29 | shape-shift-easy-2027-04-29 | 4 | 24 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 145 | 2027-04-30 | shape-shift-easy-2027-04-30 | 4 | 12 | 6 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 146 | 2027-05-01 | shape-shift-easy-2027-05-01 | 4 | 16 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 147 | 2027-05-02 | shape-shift-easy-2027-05-02 | 4 | 24 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 148 | 2027-05-03 | shape-shift-easy-2027-05-03 | 4 | 32 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 149 | 2027-05-04 | shape-shift-easy-2027-05-04 | 5 | 8 | 2 | true | true | true | true | 5 | 4 | 5 | ✅ |
| 150 | 2027-05-05 | shape-shift-easy-2027-05-05 | 5 | 8 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 151 | 2027-05-06 | shape-shift-easy-2027-05-06 | 4 | 8 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 152 | 2027-05-07 | shape-shift-easy-2027-05-07 | 4 | 32 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 153 | 2027-05-08 | shape-shift-easy-2027-05-08 | 5 | 8 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 154 | 2027-05-09 | shape-shift-easy-2027-05-09 | 4 | 12 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 155 | 2027-05-10 | shape-shift-easy-2027-05-10 | 4 | 8 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 156 | 2027-05-11 | shape-shift-easy-2027-05-11 | 4 | 24 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 157 | 2027-05-12 | shape-shift-easy-2027-05-12 | 5 | 16 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 158 | 2027-05-13 | shape-shift-easy-2027-05-13 | 5 | 8 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 159 | 2027-05-14 | shape-shift-easy-2027-05-14 | 5 | 24 | 2 | true | true | true | true | 5 | 4 | 5 | ✅ |
| 160 | 2027-05-15 | shape-shift-easy-2027-05-15 | 4 | 24 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 161 | 2027-05-16 | shape-shift-easy-2027-05-16 | 4 | 8 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 162 | 2027-05-17 | shape-shift-easy-2027-05-17 | 6 | 8 | 2 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 163 | 2027-05-18 | shape-shift-easy-2027-05-18 | 4 | 12 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 164 | 2027-05-19 | shape-shift-easy-2027-05-19 | 6 | 8 | 2 | true | true | true | true | 3 | 2 | 5 | ✅ |
| 165 | 2027-05-20 | shape-shift-easy-2027-05-20 | 4 | 24 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 166 | 2027-05-21 | shape-shift-easy-2027-05-21 | 4 | 12 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 167 | 2027-05-22 | shape-shift-easy-2027-05-22 | 5 | 8 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 168 | 2027-05-23 | shape-shift-easy-2027-05-23 | 4 | 20 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 169 | 2027-05-24 | shape-shift-easy-2027-05-24 | 4 | 8 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 170 | 2027-05-25 | shape-shift-easy-2027-05-25 | 5 | 3 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 171 | 2027-05-26 | shape-shift-easy-2027-05-26 | 5 | 3 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 172 | 2027-05-27 | shape-shift-easy-2027-05-27 | 4 | 12 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 173 | 2027-05-28 | shape-shift-easy-2027-05-28 | 5 | 8 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 174 | 2027-05-29 | shape-shift-easy-2027-05-29 | 5 | 8 | 2 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 175 | 2027-05-30 | shape-shift-easy-2027-05-30 | 6 | 2 | 2 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 176 | 2027-05-31 | shape-shift-easy-2027-05-31 | 4 | 8 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 177 | 2027-06-01 | shape-shift-easy-2027-06-01 | 4 | 8 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 178 | 2027-06-02 | shape-shift-easy-2027-06-02 | 4 | 20 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 179 | 2027-06-03 | shape-shift-easy-2027-06-03 | 4 | 12 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 180 | 2027-06-04 | shape-shift-easy-2027-06-04 | 4 | 28 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 181 | 2027-06-05 | shape-shift-easy-2027-06-05 | 5 | 8 | 2 | true | true | true | true | 5 | 4 | 5 | ✅ |
| 182 | 2027-06-06 | shape-shift-easy-2027-06-06 | 5 | 12 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 183 | 2027-06-07 | shape-shift-easy-2027-06-07 | 4 | 24 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 184 | 2027-06-08 | shape-shift-easy-2027-06-08 | 6 | 8 | 2 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 185 | 2027-06-09 | shape-shift-easy-2027-06-09 | 4 | 12 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 186 | 2027-06-10 | shape-shift-easy-2027-06-10 | 4 | 32 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 187 | 2027-06-11 | shape-shift-easy-2027-06-11 | 4 | 72 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 188 | 2027-06-12 | shape-shift-easy-2027-06-12 | 4 | 18 | 2 | true | true | true | true | 13 | 12 | 14 | ✅ |
| 189 | 2027-06-13 | shape-shift-easy-2027-06-13 | 5 | 2 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 190 | 2027-06-14 | shape-shift-easy-2027-06-14 | 5 | 8 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 191 | 2027-06-15 | shape-shift-easy-2027-06-15 | 4 | 12 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 192 | 2027-06-16 | shape-shift-easy-2027-06-16 | 4 | 12 | 2 | true | true | true | true | 7 | 6 | 8 | ✅ |
| 193 | 2027-06-17 | shape-shift-easy-2027-06-17 | 4 | 6 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 194 | 2027-06-18 | shape-shift-easy-2027-06-18 | 5 | 12 | 2 | true | true | true | true | 5 | 4 | 5 | ✅ |
| 195 | 2027-06-19 | shape-shift-easy-2027-06-19 | 4 | 24 | 2 | true | true | true | true | 7 | 6 | 8 | ✅ |
| 196 | 2027-06-20 | shape-shift-easy-2027-06-20 | 5 | 3 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 197 | 2027-06-21 | shape-shift-easy-2027-06-21 | 4 | 8 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 198 | 2027-06-22 | shape-shift-easy-2027-06-22 | 5 | 8 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 199 | 2027-06-23 | shape-shift-easy-2027-06-23 | 5 | 3 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 200 | 2027-06-24 | shape-shift-easy-2027-06-24 | 5 | 8 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 201 | 2027-06-25 | shape-shift-easy-2027-06-25 | 5 | 24 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 202 | 2027-06-26 | shape-shift-easy-2027-06-26 | 6 | 9 | 2 | true | true | true | true | 6 | 5 | 6 | ✅ |
| 203 | 2027-06-27 | shape-shift-easy-2027-06-27 | 4 | 16 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 204 | 2027-06-28 | shape-shift-easy-2027-06-28 | 4 | 8 | 2 | true | true | true | true | 4 | 3 | 71 | ✅ |
| 205 | 2027-06-29 | shape-shift-easy-2027-06-29 | 5 | 12 | 2 | true | true | true | true | 2 | 1 | 5 | ✅ |
| 206 | 2027-06-30 | shape-shift-easy-2027-06-30 | 4 | 16 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 207 | 2027-07-01 | shape-shift-easy-2027-07-01 | 5 | 6 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 208 | 2027-07-02 | shape-shift-easy-2027-07-02 | 4 | 12 | 2 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 209 | 2027-07-03 | shape-shift-easy-2027-07-03 | 4 | 24 | 2 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 210 | 2027-07-04 | shape-shift-easy-2027-07-04 | 4 | 72 | 2 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 211 | 2027-07-05 | shape-shift-easy-2027-07-05 | 6 | 2 | 2 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 212 | 2027-07-06 | shape-shift-easy-2027-07-06 | 4 | 72 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 213 | 2027-07-07 | shape-shift-easy-2027-07-07 | 5 | 4 | 2 | true | true | true | true | 5 | 4 | 7 | ✅ |
| 214 | 2027-07-08 | shape-shift-easy-2027-07-08 | 4 | 8 | 2 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 215 | 2027-07-09 | shape-shift-easy-2027-07-09 | 4 | 32 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 216 | 2027-07-10 | shape-shift-easy-2027-07-10 | 5 | 12 | 2 | true | true | true | true | 2 | 1 | 5 | ✅ |
| 217 | 2027-07-11 | shape-shift-easy-2027-07-11 | 6 | 8 | 2 | true | true | true | true | 3 | 2 | 5 | ✅ |
| 218 | 2027-07-12 | shape-shift-easy-2027-07-12 | 6 | 9 | 2 | true | true | true | true | 3 | 2 | 7 | ✅ |
| 219 | 2027-07-13 | shape-shift-easy-2027-07-13 | 5 | 8 | 2 | true | true | true | true | 8 | 7 | 12 | ✅ |
| 220 | 2027-07-14 | shape-shift-easy-2027-07-14 | 4 | 28 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 221 | 2027-07-15 | shape-shift-easy-2027-07-15 | 5 | 6 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 222 | 2027-07-16 | shape-shift-easy-2027-07-16 | 4 | 12 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 223 | 2027-07-17 | shape-shift-easy-2027-07-17 | 4 | 4 | 6 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 224 | 2027-07-18 | shape-shift-easy-2027-07-18 | 6 | 3 | 2 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 225 | 2027-07-19 | shape-shift-easy-2027-07-19 | 4 | 56 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 226 | 2027-07-20 | shape-shift-easy-2027-07-20 | 4 | 72 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 227 | 2027-07-21 | shape-shift-easy-2027-07-21 | 5 | 12 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 228 | 2027-07-22 | shape-shift-easy-2027-07-22 | 4 | 72 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 229 | 2027-07-23 | shape-shift-easy-2027-07-23 | 5 | 12 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 230 | 2027-07-24 | shape-shift-easy-2027-07-24 | 4 | 20 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 231 | 2027-07-25 | shape-shift-easy-2027-07-25 | 4 | 18 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 232 | 2027-07-26 | shape-shift-easy-2027-07-26 | 4 | 40 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 233 | 2027-07-27 | shape-shift-easy-2027-07-27 | 4 | 8 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 234 | 2027-07-28 | shape-shift-easy-2027-07-28 | 5 | 8 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 235 | 2027-07-29 | shape-shift-easy-2027-07-29 | 4 | 20 | 2 | true | true | true | true | 7 | 6 | 7 | ✅ |
| 236 | 2027-07-30 | shape-shift-easy-2027-07-30 | 6 | 2 | 2 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 237 | 2027-07-31 | shape-shift-easy-2027-07-31 | 4 | 48 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 238 | 2027-08-01 | shape-shift-easy-2027-08-01 | 5 | 4 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 239 | 2027-08-02 | shape-shift-easy-2027-08-02 | 4 | 40 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 240 | 2027-08-03 | shape-shift-easy-2027-08-03 | 4 | 12 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 241 | 2027-08-04 | shape-shift-easy-2027-08-04 | 4 | 24 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 242 | 2027-08-05 | shape-shift-easy-2027-08-05 | 4 | 20 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 243 | 2027-08-06 | shape-shift-easy-2027-08-06 | 4 | 12 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 244 | 2027-08-07 | shape-shift-easy-2027-08-07 | 4 | 24 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 245 | 2027-08-08 | shape-shift-easy-2027-08-08 | 5 | 4 | 2 | true | true | true | true | 8 | 7 | 8 | ✅ |
| 246 | 2027-08-09 | shape-shift-easy-2027-08-09 | 4 | 60 | 2 | true | true | true | true | 10 | 9 | 10 | ✅ |
| 247 | 2027-08-10 | shape-shift-easy-2027-08-10 | 4 | 24 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 248 | 2027-08-11 | shape-shift-easy-2027-08-11 | 6 | 8 | 2 | true | true | true | true | 6 | 5 | 6 | ✅ |
| 249 | 2027-08-12 | shape-shift-easy-2027-08-12 | 4 | 20 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 250 | 2027-08-13 | shape-shift-easy-2027-08-13 | 4 | 20 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 251 | 2027-08-14 | shape-shift-easy-2027-08-14 | 5 | 12 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 252 | 2027-08-15 | shape-shift-easy-2027-08-15 | 5 | 12 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 253 | 2027-08-16 | shape-shift-easy-2027-08-16 | 5 | 2 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 254 | 2027-08-17 | shape-shift-easy-2027-08-17 | 4 | 72 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 255 | 2027-08-18 | shape-shift-easy-2027-08-18 | 4 | 4 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 256 | 2027-08-19 | shape-shift-easy-2027-08-19 | 4 | 36 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 257 | 2027-08-20 | shape-shift-easy-2027-08-20 | 5 | 12 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 258 | 2027-08-21 | shape-shift-easy-2027-08-21 | 4 | 18 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 259 | 2027-08-22 | shape-shift-easy-2027-08-22 | 4 | 24 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 260 | 2027-08-23 | shape-shift-easy-2027-08-23 | 4 | 4 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 261 | 2027-08-24 | shape-shift-easy-2027-08-24 | 5 | 2 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 262 | 2027-08-25 | shape-shift-easy-2027-08-25 | 4 | 40 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 263 | 2027-08-26 | shape-shift-easy-2027-08-26 | 4 | 8 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 264 | 2027-08-27 | shape-shift-easy-2027-08-27 | 4 | 8 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 265 | 2027-08-28 | shape-shift-easy-2027-08-28 | 4 | 36 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 266 | 2027-08-29 | shape-shift-easy-2027-08-29 | 4 | 16 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 267 | 2027-08-30 | shape-shift-easy-2027-08-30 | 5 | 12 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 268 | 2027-08-31 | shape-shift-easy-2027-08-31 | 4 | 40 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 269 | 2027-09-01 | shape-shift-easy-2027-09-01 | 5 | 2 | 2 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 270 | 2027-09-02 | shape-shift-easy-2027-09-02 | 5 | 4 | 2 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 271 | 2027-09-03 | shape-shift-easy-2027-09-03 | 4 | 12 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 272 | 2027-09-04 | shape-shift-easy-2027-09-04 | 4 | 12 | 6 | true | true | true | true | 10 | 9 | 11 | ✅ |
| 273 | 2027-09-05 | shape-shift-easy-2027-09-05 | 5 | 9 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 274 | 2027-09-06 | shape-shift-easy-2027-09-06 | 4 | 40 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 275 | 2027-09-07 | shape-shift-easy-2027-09-07 | 4 | 4 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 276 | 2027-09-08 | shape-shift-easy-2027-09-08 | 4 | 72 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 277 | 2027-09-09 | shape-shift-easy-2027-09-09 | 4 | 72 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 278 | 2027-09-10 | shape-shift-easy-2027-09-10 | 4 | 12 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 279 | 2027-09-11 | shape-shift-easy-2027-09-11 | 6 | 9 | 2 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 280 | 2027-09-12 | shape-shift-easy-2027-09-12 | 4 | 12 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 281 | 2027-09-13 | shape-shift-easy-2027-09-13 | 4 | 12 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 282 | 2027-09-14 | shape-shift-easy-2027-09-14 | 4 | 20 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 283 | 2027-09-15 | shape-shift-easy-2027-09-15 | 4 | 72 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 284 | 2027-09-16 | shape-shift-easy-2027-09-16 | 4 | 36 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 285 | 2027-09-17 | shape-shift-easy-2027-09-17 | 4 | 12 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 286 | 2027-09-18 | shape-shift-easy-2027-09-18 | 4 | 56 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 287 | 2027-09-19 | shape-shift-easy-2027-09-19 | 4 | 32 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 288 | 2027-09-20 | shape-shift-easy-2027-09-20 | 4 | 12 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 289 | 2027-09-21 | shape-shift-easy-2027-09-21 | 4 | 20 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 290 | 2027-09-22 | shape-shift-easy-2027-09-22 | 6 | 9 | 2 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 291 | 2027-09-23 | shape-shift-easy-2027-09-23 | 4 | 12 | 6 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 292 | 2027-09-24 | shape-shift-easy-2027-09-24 | 4 | 72 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 293 | 2027-09-25 | shape-shift-easy-2027-09-25 | 4 | 8 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 294 | 2027-09-26 | shape-shift-easy-2027-09-26 | 5 | 12 | 2 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 295 | 2027-09-27 | shape-shift-easy-2027-09-27 | 4 | 36 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 296 | 2027-09-28 | shape-shift-easy-2027-09-28 | 4 | 6 | 6 | true | true | true | true | 7 | 6 | 9 | ✅ |
| 297 | 2027-09-29 | shape-shift-easy-2027-09-29 | 4 | 18 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 298 | 2027-09-30 | shape-shift-easy-2027-09-30 | 4 | 72 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 299 | 2027-10-01 | shape-shift-easy-2027-10-01 | 5 | 12 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 300 | 2027-10-02 | shape-shift-easy-2027-10-02 | 5 | 9 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 301 | 2027-10-03 | shape-shift-easy-2027-10-03 | 6 | 3 | 2 | true | true | true | true | 9 | 8 | 10 | ✅ |
| 302 | 2027-10-04 | shape-shift-easy-2027-10-04 | 6 | 6 | 2 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 303 | 2027-10-05 | shape-shift-easy-2027-10-05 | 4 | 20 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 304 | 2027-10-06 | shape-shift-easy-2027-10-06 | 5 | 4 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 305 | 2027-10-07 | shape-shift-easy-2027-10-07 | 4 | 48 | 2 | true | true | true | true | 7 | 6 | 7 | ✅ |
| 306 | 2027-10-08 | shape-shift-easy-2027-10-08 | 4 | 36 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 307 | 2027-10-09 | shape-shift-easy-2027-10-09 | 5 | 28 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 308 | 2027-10-10 | shape-shift-easy-2027-10-10 | 4 | 12 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 309 | 2027-10-11 | shape-shift-easy-2027-10-11 | 4 | 12 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 310 | 2027-10-12 | shape-shift-easy-2027-10-12 | 4 | 20 | 2 | true | true | true | true | 16 | 15 | 16 | ✅ |
| 311 | 2027-10-13 | shape-shift-easy-2027-10-13 | 4 | 8 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 312 | 2027-10-14 | shape-shift-easy-2027-10-14 | 4 | 20 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 313 | 2027-10-15 | shape-shift-easy-2027-10-15 | 6 | 2 | 2 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 314 | 2027-10-16 | shape-shift-easy-2027-10-16 | 4 | 12 | 6 | true | true | true | true | 1 | 0 | 5 | ✅ |
| 315 | 2027-10-17 | shape-shift-easy-2027-10-17 | 5 | 20 | 2 | true | true | true | true | 5 | 4 | 18 | ✅ |
| 316 | 2027-10-18 | shape-shift-easy-2027-10-18 | 6 | 3 | 2 | true | true | true | true | 3 | 2 | 20 | ✅ |
| 317 | 2027-10-19 | shape-shift-easy-2027-10-19 | 4 | 20 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 318 | 2027-10-20 | shape-shift-easy-2027-10-20 | 5 | 12 | 2 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 319 | 2027-10-21 | shape-shift-easy-2027-10-21 | 5 | 24 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 320 | 2027-10-22 | shape-shift-easy-2027-10-22 | 5 | 20 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 321 | 2027-10-23 | shape-shift-easy-2027-10-23 | 4 | 6 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 322 | 2027-10-24 | shape-shift-easy-2027-10-24 | 4 | 4 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 323 | 2027-10-25 | shape-shift-easy-2027-10-25 | 4 | 20 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 324 | 2027-10-26 | shape-shift-easy-2027-10-26 | 4 | 8 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 325 | 2027-10-27 | shape-shift-easy-2027-10-27 | 5 | 36 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 326 | 2027-10-28 | shape-shift-easy-2027-10-28 | 5 | 4 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 327 | 2027-10-29 | shape-shift-easy-2027-10-29 | 4 | 18 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 328 | 2027-10-30 | shape-shift-easy-2027-10-30 | 5 | 6 | 2 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 329 | 2027-10-31 | shape-shift-easy-2027-10-31 | 4 | 72 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 330 | 2027-11-01 | shape-shift-easy-2027-11-01 | 4 | 24 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 331 | 2027-11-02 | shape-shift-easy-2027-11-02 | 4 | 20 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 332 | 2027-11-03 | shape-shift-easy-2027-11-03 | 5 | 8 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 333 | 2027-11-04 | shape-shift-easy-2027-11-04 | 4 | 10 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 334 | 2027-11-05 | shape-shift-easy-2027-11-05 | 4 | 32 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 335 | 2027-11-06 | shape-shift-easy-2027-11-06 | 5 | 24 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 336 | 2027-11-07 | shape-shift-easy-2027-11-07 | 5 | 6 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 337 | 2027-11-08 | shape-shift-easy-2027-11-08 | 5 | 3 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 338 | 2027-11-09 | shape-shift-easy-2027-11-09 | 5 | 28 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 339 | 2027-11-10 | shape-shift-easy-2027-11-10 | 5 | 12 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 340 | 2027-11-11 | shape-shift-easy-2027-11-11 | 5 | 20 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 341 | 2027-11-12 | shape-shift-easy-2027-11-12 | 4 | 28 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 342 | 2027-11-13 | shape-shift-easy-2027-11-13 | 4 | 16 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 343 | 2027-11-14 | shape-shift-easy-2027-11-14 | 4 | 12 | 6 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 344 | 2027-11-15 | shape-shift-easy-2027-11-15 | 5 | 12 | 2 | true | true | true | true | 5 | 4 | 5 | ✅ |
| 345 | 2027-11-16 | shape-shift-easy-2027-11-16 | 6 | 8 | 2 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 346 | 2027-11-17 | shape-shift-easy-2027-11-17 | 5 | 20 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 347 | 2027-11-18 | shape-shift-easy-2027-11-18 | 5 | 6 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 348 | 2027-11-19 | shape-shift-easy-2027-11-19 | 6 | 6 | 2 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 349 | 2027-11-20 | shape-shift-easy-2027-11-20 | 4 | 12 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 350 | 2027-11-21 | shape-shift-easy-2027-11-21 | 5 | 4 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 351 | 2027-11-22 | shape-shift-easy-2027-11-22 | 4 | 24 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 352 | 2027-11-23 | shape-shift-easy-2027-11-23 | 5 | 8 | 2 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 353 | 2027-11-24 | shape-shift-easy-2027-11-24 | 5 | 3 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 354 | 2027-11-25 | shape-shift-easy-2027-11-25 | 4 | 8 | 6 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 355 | 2027-11-26 | shape-shift-easy-2027-11-26 | 4 | 72 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 356 | 2027-11-27 | shape-shift-easy-2027-11-27 | 5 | 6 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 357 | 2027-11-28 | shape-shift-easy-2027-11-28 | 4 | 8 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 358 | 2027-11-29 | shape-shift-easy-2027-11-29 | 5 | 2 | 6 | true | true | true | true | 8 | 7 | 10 | ✅ |
| 359 | 2027-11-30 | shape-shift-easy-2027-11-30 | 4 | 24 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 360 | 2027-12-01 | shape-shift-easy-2027-12-01 | 6 | 2 | 2 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 361 | 2027-12-02 | shape-shift-easy-2027-12-02 | 4 | 16 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 362 | 2027-12-03 | shape-shift-easy-2027-12-03 | 4 | 20 | 6 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 363 | 2027-12-04 | shape-shift-easy-2027-12-04 | 5 | 12 | 2 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 364 | 2027-12-05 | shape-shift-easy-2027-12-05 | 4 | 24 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 365 | 2027-12-06 | shape-shift-easy-2027-12-06 | 4 | 12 | 6 | true | true | true | true | 4 | 3 | 6 | ✅ |
