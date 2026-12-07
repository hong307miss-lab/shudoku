# Shape Shift – Easy : daily challenge sample verification

- Time zone: `Asia/Tokyo`
- ID template: `shape-shift-easy-YYYY-MM-DD`
- Rule version: `shape-shift-easy-rules-v2`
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
| total rejected candidates | 139 |
| max attempts in one day | 11 |
| average attempts per day | 2.39 |
| days that needed the deterministic fallback | 0 |
| generation time (total / avg / max) | 848 ms / 4.29 ms / 68 ms |
| average logic steps | 26.7 |
| givens range | 4–6 |

## Duplication

| metric | value |
| --- | --- |
| distinct payloads | 100 / 100 |
| duplicate payload days | 0 |
| distinct up to mirror symmetry (round-2 metric) | 99 / 100 |
| mirror-equivalent days (round-2 metric) | 1 |
| distinct up to the FULL symmetry group | 98 / 100 |
| days equivalent to an earlier day (full group) | 2 |

Equivalence kinds (a day equivalent to an earlier day, by transform):

- `mirror+identity`: 1
- `mirror+complement`: 1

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
| 1 | 2026-12-07 | shape-shift-easy-2026-12-07 | 4 | 12 | 6 | true | true | true | true | 1 | 0 | 68 | ✅ |
| 2 | 2026-12-08 | shape-shift-easy-2026-12-08 | 4 | 24 | 2 | true | true | true | true | 4 | 3 | 14 | ✅ |
| 3 | 2026-12-09 | shape-shift-easy-2026-12-09 | 5 | 6 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 4 | 2026-12-10 | shape-shift-easy-2026-12-10 | 6 | 8 | 2 | true | true | true | true | 6 | 5 | 10 | ✅ |
| 5 | 2026-12-11 | shape-shift-easy-2026-12-11 | 6 | 12 | 2 | true | true | true | true | 3 | 2 | 10 | ✅ |
| 6 | 2026-12-12 | shape-shift-easy-2026-12-12 | 4 | 12 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 7 | 2026-12-13 | shape-shift-easy-2026-12-13 | 5 | 20 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 8 | 2026-12-14 | shape-shift-easy-2026-12-14 | 5 | 8 | 2 | true | true | true | true | 5 | 4 | 9 | ✅ |
| 9 | 2026-12-15 | shape-shift-easy-2026-12-15 | 4 | 18 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 10 | 2026-12-16 | shape-shift-easy-2026-12-16 | 5 | 12 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 11 | 2026-12-17 | shape-shift-easy-2026-12-17 | 4 | 40 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 12 | 2026-12-18 | shape-shift-easy-2026-12-18 | 5 | 20 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 13 | 2026-12-19 | shape-shift-easy-2026-12-19 | 4 | 16 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 14 | 2026-12-20 | shape-shift-easy-2026-12-20 | 4 | 40 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 15 | 2026-12-21 | shape-shift-easy-2026-12-21 | 4 | 60 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 16 | 2026-12-22 | shape-shift-easy-2026-12-22 | 4 | 40 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 17 | 2026-12-23 | shape-shift-easy-2026-12-23 | 4 | 20 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 18 | 2026-12-24 | shape-shift-easy-2026-12-24 | 4 | 8 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 19 | 2026-12-25 | shape-shift-easy-2026-12-25 | 5 | 36 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 20 | 2026-12-26 | shape-shift-easy-2026-12-26 | 4 | 80 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 21 | 2026-12-27 | shape-shift-easy-2026-12-27 | 4 | 16 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 22 | 2026-12-28 | shape-shift-easy-2026-12-28 | 4 | 32 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 23 | 2026-12-29 | shape-shift-easy-2026-12-29 | 6 | 4 | 2 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 24 | 2026-12-30 | shape-shift-easy-2026-12-30 | 5 | 16 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 25 | 2026-12-31 | shape-shift-easy-2026-12-31 | 4 | 36 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 26 | 2027-01-01 | shape-shift-easy-2027-01-01 | 4 | 36 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 27 | 2027-01-02 | shape-shift-easy-2027-01-02 | 4 | 32 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 28 | 2027-01-03 | shape-shift-easy-2027-01-03 | 6 | 2 | 2 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 29 | 2027-01-04 | shape-shift-easy-2027-01-04 | 5 | 20 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 30 | 2027-01-05 | shape-shift-easy-2027-01-05 | 4 | 12 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 31 | 2027-01-06 | shape-shift-easy-2027-01-06 | 4 | 24 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 32 | 2027-01-07 | shape-shift-easy-2027-01-07 | 5 | 8 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 33 | 2027-01-08 | shape-shift-easy-2027-01-08 | 6 | 4 | 2 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 34 | 2027-01-09 | shape-shift-easy-2027-01-09 | 4 | 32 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 35 | 2027-01-10 | shape-shift-easy-2027-01-10 | 4 | 56 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 36 | 2027-01-11 | shape-shift-easy-2027-01-11 | 5 | 4 | 6 | true | true | true | true | 11 | 10 | 13 | ✅ |
| 37 | 2027-01-12 | shape-shift-easy-2027-01-12 | 4 | 4 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 38 | 2027-01-13 | shape-shift-easy-2027-01-13 | 4 | 12 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 39 | 2027-01-14 | shape-shift-easy-2027-01-14 | 4 | 16 | 2 | true | true | true | true | 7 | 6 | 9 | ✅ |
| 40 | 2027-01-15 | shape-shift-easy-2027-01-15 | 5 | 8 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 41 | 2027-01-16 | shape-shift-easy-2027-01-16 | 4 | 32 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 42 | 2027-01-17 | shape-shift-easy-2027-01-17 | 4 | 32 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 43 | 2027-01-18 | shape-shift-easy-2027-01-18 | 5 | 9 | 2 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 44 | 2027-01-19 | shape-shift-easy-2027-01-19 | 5 | 6 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 45 | 2027-01-20 | shape-shift-easy-2027-01-20 | 6 | 8 | 2 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 46 | 2027-01-21 | shape-shift-easy-2027-01-21 | 4 | 4 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 47 | 2027-01-22 | shape-shift-easy-2027-01-22 | 5 | 12 | 2 | true | true | true | true | 5 | 4 | 9 | ✅ |
| 48 | 2027-01-23 | shape-shift-easy-2027-01-23 | 5 | 8 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 49 | 2027-01-24 | shape-shift-easy-2027-01-24 | 4 | 36 | 2 | true | true | true | true | 4 | 3 | 7 | ✅ |
| 50 | 2027-01-25 | shape-shift-easy-2027-01-25 | 6 | 2 | 2 | true | true | true | true | 3 | 2 | 5 | ✅ |
| 51 | 2027-01-26 | shape-shift-easy-2027-01-26 | 5 | 12 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 52 | 2027-01-27 | shape-shift-easy-2027-01-27 | 5 | 8 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 53 | 2027-01-28 | shape-shift-easy-2027-01-28 | 4 | 20 | 6 | true | true | true | true | 7 | 6 | 11 | ✅ |
| 54 | 2027-01-29 | shape-shift-easy-2027-01-29 | 4 | 12 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 55 | 2027-01-30 | shape-shift-easy-2027-01-30 | 4 | 16 | 6 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 56 | 2027-01-31 | shape-shift-easy-2027-01-31 | 4 | 20 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 57 | 2027-02-01 | shape-shift-easy-2027-02-01 | 4 | 20 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 58 | 2027-02-02 | shape-shift-easy-2027-02-02 | 4 | 6 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 59 | 2027-02-03 | shape-shift-easy-2027-02-03 | 4 | 8 | 6 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 60 | 2027-02-04 | shape-shift-easy-2027-02-04 | 4 | 6 | 6 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 61 | 2027-02-05 | shape-shift-easy-2027-02-05 | 4 | 72 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 62 | 2027-02-06 | shape-shift-easy-2027-02-06 | 6 | 3 | 2 | true | true | true | true | 9 | 8 | 14 | ✅ |
| 63 | 2027-02-07 | shape-shift-easy-2027-02-07 | 4 | 12 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 64 | 2027-02-08 | shape-shift-easy-2027-02-08 | 4 | 32 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 65 | 2027-02-09 | shape-shift-easy-2027-02-09 | 5 | 20 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 66 | 2027-02-10 | shape-shift-easy-2027-02-10 | 4 | 56 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 67 | 2027-02-11 | shape-shift-easy-2027-02-11 | 5 | 6 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 68 | 2027-02-12 | shape-shift-easy-2027-02-12 | 4 | 16 | 2 | true | true | true | true | 4 | 3 | 8 | ✅ |
| 69 | 2027-02-13 | shape-shift-easy-2027-02-13 | 5 | 9 | 2 | true | true | true | true | 8 | 7 | 14 | ✅ |
| 70 | 2027-02-14 | shape-shift-easy-2027-02-14 | 5 | 6 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 71 | 2027-02-15 | shape-shift-easy-2027-02-15 | 4 | 48 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 72 | 2027-02-16 | shape-shift-easy-2027-02-16 | 4 | 20 | 6 | true | true | true | true | 7 | 6 | 11 | ✅ |
| 73 | 2027-02-17 | shape-shift-easy-2027-02-17 | 5 | 20 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 74 | 2027-02-18 | shape-shift-easy-2027-02-18 | 4 | 4 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 75 | 2027-02-19 | shape-shift-easy-2027-02-19 | 4 | 8 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 76 | 2027-02-20 | shape-shift-easy-2027-02-20 | 5 | 3 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 77 | 2027-02-21 | shape-shift-easy-2027-02-21 | 4 | 20 | 6 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 78 | 2027-02-22 | shape-shift-easy-2027-02-22 | 4 | 36 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 79 | 2027-02-23 | shape-shift-easy-2027-02-23 | 4 | 40 | 2 | true | true | true | true | 10 | 9 | 12 | ✅ |
| 80 | 2027-02-24 | shape-shift-easy-2027-02-24 | 6 | 8 | 2 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 81 | 2027-02-25 | shape-shift-easy-2027-02-25 | 4 | 72 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 82 | 2027-02-26 | shape-shift-easy-2027-02-26 | 5 | 12 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 83 | 2027-02-27 | shape-shift-easy-2027-02-27 | 4 | 2 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 84 | 2027-02-28 | shape-shift-easy-2027-02-28 | 5 | 2 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 85 | 2027-03-01 | shape-shift-easy-2027-03-01 | 4 | 12 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 86 | 2027-03-02 | shape-shift-easy-2027-03-02 | 5 | 20 | 2 | true | true | true | true | 8 | 7 | 8 | ✅ |
| 87 | 2027-03-03 | shape-shift-easy-2027-03-03 | 5 | 12 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 88 | 2027-03-04 | shape-shift-easy-2027-03-04 | 5 | 8 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 89 | 2027-03-05 | shape-shift-easy-2027-03-05 | 6 | 5 | 2 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 90 | 2027-03-06 | shape-shift-easy-2027-03-06 | 5 | 16 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 91 | 2027-03-07 | shape-shift-easy-2027-03-07 | 5 | 20 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 92 | 2027-03-08 | shape-shift-easy-2027-03-08 | 4 | 12 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 93 | 2027-03-09 | shape-shift-easy-2027-03-09 | 4 | 72 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 94 | 2027-03-10 | shape-shift-easy-2027-03-10 | 4 | 54 | 2 | true | true | true | true | 4 | 3 | 4 | ✅ |
| 95 | 2027-03-11 | shape-shift-easy-2027-03-11 | 5 | 16 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 96 | 2027-03-12 | shape-shift-easy-2027-03-12 | 4 | 24 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 97 | 2027-03-13 | shape-shift-easy-2027-03-13 | 4 | 64 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 98 | 2027-03-14 | shape-shift-easy-2027-03-14 | 5 | 20 | 2 | true | true | true | true | 5 | 4 | 8 | ✅ |
| 99 | 2027-03-15 | shape-shift-easy-2027-03-15 | 4 | 9 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 100 | 2027-03-16 | shape-shift-easy-2027-03-16 | 4 | 15 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
