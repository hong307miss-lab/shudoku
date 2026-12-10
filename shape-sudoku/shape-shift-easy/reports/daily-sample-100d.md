# Shape Shift – easy : daily challenge sample verification

- Time zone: `Asia/Tokyo`
- Difficulty: `easy`
- ID template: `shape-shift-easy-YYYY-MM-DD`
- Rule version: `shape-shift-easy-rules-v3`
- Difficulty floor (min recorded deductions): 0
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
| total rejected candidates | 229 |
| max attempts in one day | 15 |
| average attempts per day | 3.29 |
| days that needed the deterministic fallback | 0 |
| generation time (total / avg / max) | 1061 ms / 5.37 ms / 55 ms |
| average logic steps | 27.7 |
| givens range | 3–4 |

## Duplication

| metric | value |
| --- | --- |
| distinct payloads | 99 / 100 |
| duplicate payload days | 1 |
| distinct up to mirror symmetry (round-2 metric) | 97 / 100 |
| mirror-equivalent days (round-2 metric) | 3 |
| distinct up to the FULL symmetry group | 97 / 100 |
| days equivalent to an earlier day (full group) | 3 |

Equivalence kinds (a day equivalent to an earlier day, by transform):

- `mirror+complement`: 2
- `identity`: 1

## Strict release run (canonical dedup, rule version in identity)

| metric | value |
| --- | --- |
| published entries | 100 / 100 |
| distinct canonical signatures | 100 |
| unfillable days (reported, never repeated) | 0 |

Naive stream collisions the strict dedup replaced:

- `mirror+swap46+complement`: 1

No failures: every day generated a legal, unique, gate-passing, guess-free puzzle.

## Per-day detail

| # | date | puzzle id | givens | noFold | noVein | gate | logic | usedB | usedC | attempts | rej | ms | ok |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-07 | shape-shift-easy-2026-12-07 | 3 | 48 | 6 | true | true | true | true | 9 | 8 | 55 | ✅ |
| 2 | 2026-12-08 | shape-shift-easy-2026-12-08 | 4 | 24 | 2 | true | true | true | true | 4 | 3 | 8 | ✅ |
| 3 | 2026-12-09 | shape-shift-easy-2026-12-09 | 4 | 40 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 4 | 2026-12-10 | shape-shift-easy-2026-12-10 | 4 | 32 | 2 | true | true | true | true | 2 | 1 | 5 | ✅ |
| 5 | 2026-12-11 | shape-shift-easy-2026-12-11 | 3 | 216 | 6 | true | true | true | true | 11 | 10 | 19 | ✅ |
| 6 | 2026-12-12 | shape-shift-easy-2026-12-12 | 3 | 12 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 7 | 2026-12-13 | shape-shift-easy-2026-12-13 | 4 | 72 | 2 | true | true | true | true | 12 | 11 | 22 | ✅ |
| 8 | 2026-12-14 | shape-shift-easy-2026-12-14 | 4 | 40 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 9 | 2026-12-15 | shape-shift-easy-2026-12-15 | 4 | 20 | 6 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 10 | 2026-12-16 | shape-shift-easy-2026-12-16 | 4 | 72 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 11 | 2026-12-17 | shape-shift-easy-2026-12-17 | 3 | 80 | 6 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 12 | 2026-12-18 | shape-shift-easy-2026-12-18 | 4 | 72 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 13 | 2026-12-19 | shape-shift-easy-2026-12-19 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 14 | 2026-12-20 | shape-shift-easy-2026-12-20 | 4 | 20 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 15 | 2026-12-21 | shape-shift-easy-2026-12-21 | 3 | 60 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 16 | 2026-12-22 | shape-shift-easy-2026-12-22 | 3 | 36 | 6 | true | true | true | true | 3 | 2 | 6 | ✅ |
| 17 | 2026-12-23 | shape-shift-easy-2026-12-23 | 3 | 40 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 18 | 2026-12-24 | shape-shift-easy-2026-12-24 | 3 | 32 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 19 | 2026-12-25 | shape-shift-easy-2026-12-25 | 4 | 80 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 20 | 2026-12-26 | shape-shift-easy-2026-12-26 | 3 | 40 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 21 | 2026-12-27 | shape-shift-easy-2026-12-27 | 3 | 16 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 22 | 2026-12-28 | shape-shift-easy-2026-12-28 | 3 | 64 | 6 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 23 | 2026-12-29 | shape-shift-easy-2026-12-29 | 4 | 24 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 24 | 2026-12-30 | shape-shift-easy-2026-12-30 | 4 | 24 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 25 | 2026-12-31 | shape-shift-easy-2026-12-31 | 4 | 32 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 26 | 2027-01-01 | shape-shift-easy-2027-01-01 | 4 | 12 | 2 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 27 | 2027-01-02 | shape-shift-easy-2027-01-02 | 4 | 5 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 28 | 2027-01-03 | shape-shift-easy-2027-01-03 | 4 | 15 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 29 | 2027-01-04 | shape-shift-easy-2027-01-04 | 4 | 4 | 6 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 30 | 2027-01-05 | shape-shift-easy-2027-01-05 | 4 | 8 | 6 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 31 | 2027-01-06 | shape-shift-easy-2027-01-06 | 4 | 32 | 2 | true | true | true | true | 8 | 7 | 13 | ✅ |
| 32 | 2027-01-07 | shape-shift-easy-2027-01-07 | 4 | 32 | 2 | true | true | true | true | 2 | 1 | 5 | ✅ |
| 33 | 2027-01-08 | shape-shift-easy-2027-01-08 | 4 | 24 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 34 | 2027-01-09 | shape-shift-easy-2027-01-09 | 4 | 16 | 2 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 35 | 2027-01-10 | shape-shift-easy-2027-01-10 | 4 | 32 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 36 | 2027-01-11 | shape-shift-easy-2027-01-11 | 4 | 28 | 2 | true | true | true | true | 6 | 5 | 11 | ✅ |
| 37 | 2027-01-12 | shape-shift-easy-2027-01-12 | 3 | 24 | 6 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 38 | 2027-01-13 | shape-shift-easy-2027-01-13 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 39 | 2027-01-14 | shape-shift-easy-2027-01-14 | 4 | 48 | 2 | true | true | true | true | 10 | 9 | 15 | ✅ |
| 40 | 2027-01-15 | shape-shift-easy-2027-01-15 | 4 | 32 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 41 | 2027-01-16 | shape-shift-easy-2027-01-16 | 4 | 72 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 42 | 2027-01-17 | shape-shift-easy-2027-01-17 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 43 | 2027-01-18 | shape-shift-easy-2027-01-18 | 4 | 12 | 6 | true | true | true | true | 12 | 11 | 17 | ✅ |
| 44 | 2027-01-19 | shape-shift-easy-2027-01-19 | 4 | 36 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 45 | 2027-01-20 | shape-shift-easy-2027-01-20 | 4 | 72 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 46 | 2027-01-21 | shape-shift-easy-2027-01-21 | 4 | 28 | 2 | true | true | true | true | 6 | 5 | 8 | ✅ |
| 47 | 2027-01-22 | shape-shift-easy-2027-01-22 | 4 | 6 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 48 | 2027-01-23 | shape-shift-easy-2027-01-23 | 4 | 12 | 2 | true | true | true | true | 12 | 11 | 15 | ✅ |
| 49 | 2027-01-24 | shape-shift-easy-2027-01-24 | 3 | 32 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 50 | 2027-01-25 | shape-shift-easy-2027-01-25 | 4 | 20 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 51 | 2027-01-26 | shape-shift-easy-2027-01-26 | 4 | 72 | 2 | true | true | true | true | 6 | 5 | 8 | ✅ |
| 52 | 2027-01-27 | shape-shift-easy-2027-01-27 | 4 | 20 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 53 | 2027-01-28 | shape-shift-easy-2027-01-28 | 3 | 60 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 54 | 2027-01-29 | shape-shift-easy-2027-01-29 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 55 | 2027-01-30 | shape-shift-easy-2027-01-30 | 3 | 40 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 56 | 2027-01-31 | shape-shift-easy-2027-01-31 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 57 | 2027-02-01 | shape-shift-easy-2027-02-01 | 4 | 28 | 2 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 58 | 2027-02-02 | shape-shift-easy-2027-02-02 | 3 | 12 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 59 | 2027-02-03 | shape-shift-easy-2027-02-03 | 4 | 12 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 60 | 2027-02-04 | shape-shift-easy-2027-02-04 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 61 | 2027-02-05 | shape-shift-easy-2027-02-05 | 4 | 72 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 62 | 2027-02-06 | shape-shift-easy-2027-02-06 | 4 | 32 | 2 | true | true | true | true | 6 | 5 | 12 | ✅ |
| 63 | 2027-02-07 | shape-shift-easy-2027-02-07 | 3 | 12 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 64 | 2027-02-08 | shape-shift-easy-2027-02-08 | 3 | 40 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 65 | 2027-02-09 | shape-shift-easy-2027-02-09 | 4 | 72 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 66 | 2027-02-10 | shape-shift-easy-2027-02-10 | 4 | 12 | 2 | true | true | true | true | 6 | 5 | 8 | ✅ |
| 67 | 2027-02-11 | shape-shift-easy-2027-02-11 | 4 | 12 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 68 | 2027-02-12 | shape-shift-easy-2027-02-12 | 4 | 16 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 69 | 2027-02-13 | shape-shift-easy-2027-02-13 | 3 | 32 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 70 | 2027-02-14 | shape-shift-easy-2027-02-14 | 4 | 6 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 71 | 2027-02-15 | shape-shift-easy-2027-02-15 | 4 | 12 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 72 | 2027-02-16 | shape-shift-easy-2027-02-16 | 3 | 20 | 6 | true | true | true | true | 7 | 6 | 9 | ✅ |
| 73 | 2027-02-17 | shape-shift-easy-2027-02-17 | 4 | 72 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 74 | 2027-02-18 | shape-shift-easy-2027-02-18 | 3 | 12 | 6 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 75 | 2027-02-19 | shape-shift-easy-2027-02-19 | 3 | 8 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 76 | 2027-02-20 | shape-shift-easy-2027-02-20 | 4 | 24 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 77 | 2027-02-21 | shape-shift-easy-2027-02-21 | 3 | 72 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 78 | 2027-02-22 | shape-shift-easy-2027-02-22 | 4 | 8 | 6 | true | true | true | true | 14 | 13 | 18 | ✅ |
| 79 | 2027-02-23 | shape-shift-easy-2027-02-23 | 4 | 40 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 80 | 2027-02-24 | shape-shift-easy-2027-02-24 | 4 | 20 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 81 | 2027-02-25 | shape-shift-easy-2027-02-25 | 4 | 36 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 82 | 2027-02-26 | shape-shift-easy-2027-02-26 | 4 | 24 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 83 | 2027-02-27 | shape-shift-easy-2027-02-27 | 3 | 28 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 84 | 2027-02-28 | shape-shift-easy-2027-02-28 | 4 | 8 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 85 | 2027-03-01 | shape-shift-easy-2027-03-01 | 3 | 36 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 86 | 2027-03-02 | shape-shift-easy-2027-03-02 | 3 | 48 | 6 | true | true | true | true | 15 | 14 | 20 | ✅ |
| 87 | 2027-03-03 | shape-shift-easy-2027-03-03 | 4 | 12 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 88 | 2027-03-04 | shape-shift-easy-2027-03-04 | 4 | 8 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 89 | 2027-03-05 | shape-shift-easy-2027-03-05 | 3 | 8 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 90 | 2027-03-06 | shape-shift-easy-2027-03-06 | 4 | 56 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 91 | 2027-03-07 | shape-shift-easy-2027-03-07 | 4 | 72 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 92 | 2027-03-08 | shape-shift-easy-2027-03-08 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 93 | 2027-03-09 | shape-shift-easy-2027-03-09 | 3 | 72 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 94 | 2027-03-10 | shape-shift-easy-2027-03-10 | 4 | 54 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 95 | 2027-03-11 | shape-shift-easy-2027-03-11 | 3 | 64 | 6 | true | true | true | true | 7 | 6 | 8 | ✅ |
| 96 | 2027-03-12 | shape-shift-easy-2027-03-12 | 4 | 24 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 97 | 2027-03-13 | shape-shift-easy-2027-03-13 | 4 | 20 | 6 | true | true | true | true | 6 | 5 | 6 | ✅ |
| 98 | 2027-03-14 | shape-shift-easy-2027-03-14 | 3 | 80 | 6 | true | true | true | true | 5 | 4 | 5 | ✅ |
| 99 | 2027-03-15 | shape-shift-easy-2027-03-15 | 3 | 28 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 100 | 2027-03-16 | shape-shift-easy-2027-03-16 | 3 | 60 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
