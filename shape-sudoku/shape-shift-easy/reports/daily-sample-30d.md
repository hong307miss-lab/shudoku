# Shape Shift – easy : daily challenge sample verification

- Time zone: `Asia/Tokyo`
- Difficulty: `easy`
- ID template: `shape-shift-easy-YYYY-MM-DD`
- Rule version: `shape-shift-easy-rules-v3`
- Difficulty floor (min recorded deductions): 0
- Span: 2026-12-07 → 2027-01-05 (30 days)

## Summary

| metric | value |
| --- | --- |
| days | 30 |
| publishable (all checks passed) | 30 |
| failures | 0 |
| failure rate | 0.00% |
| dual-necessity pass rate | 100.00% |
| human-logic (no guessing) pass rate | 100.00% |
| same-day stability rate | 100.00% |
| total rejected candidates | 60 |
| max attempts in one day | 12 |
| average attempts per day | 3 |
| days that needed the deterministic fallback | 0 |
| generation time (total / avg / max) | 345 ms / 5.97 ms / 68 ms |
| average logic steps | 28.8 |
| givens range | 3–4 |

## Duplication

| metric | value |
| --- | --- |
| distinct payloads | 30 / 30 |
| duplicate payload days | 0 |
| distinct up to mirror symmetry (round-2 metric) | 30 / 30 |
| mirror-equivalent days (round-2 metric) | 0 |
| distinct up to the FULL symmetry group | 30 / 30 |
| days equivalent to an earlier day (full group) | 0 |

Equivalence kinds (a day equivalent to an earlier day, by transform):

- none

## Strict release run (canonical dedup, rule version in identity)

| metric | value |
| --- | --- |
| published entries | 30 / 30 |
| distinct canonical signatures | 30 |
| unfillable days (reported, never repeated) | 0 |

No failures: every day generated a legal, unique, gate-passing, guess-free puzzle.

## Per-day detail

| # | date | puzzle id | givens | noFold | noVein | gate | logic | usedB | usedC | attempts | rej | ms | ok |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-07 | shape-shift-easy-2026-12-07 | 3 | 48 | 6 | true | true | true | true | 9 | 8 | 68 | ✅ |
| 2 | 2026-12-08 | shape-shift-easy-2026-12-08 | 4 | 24 | 2 | true | true | true | true | 4 | 3 | 7 | ✅ |
| 3 | 2026-12-09 | shape-shift-easy-2026-12-09 | 4 | 40 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 4 | 2026-12-10 | shape-shift-easy-2026-12-10 | 4 | 32 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 5 | 2026-12-11 | shape-shift-easy-2026-12-11 | 3 | 216 | 6 | true | true | true | true | 11 | 10 | 16 | ✅ |
| 6 | 2026-12-12 | shape-shift-easy-2026-12-12 | 3 | 12 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 7 | 2026-12-13 | shape-shift-easy-2026-12-13 | 4 | 72 | 2 | true | true | true | true | 12 | 11 | 17 | ✅ |
| 8 | 2026-12-14 | shape-shift-easy-2026-12-14 | 4 | 40 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 9 | 2026-12-15 | shape-shift-easy-2026-12-15 | 4 | 20 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 10 | 2026-12-16 | shape-shift-easy-2026-12-16 | 4 | 72 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 11 | 2026-12-17 | shape-shift-easy-2026-12-17 | 3 | 80 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 12 | 2026-12-18 | shape-shift-easy-2026-12-18 | 4 | 72 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 13 | 2026-12-19 | shape-shift-easy-2026-12-19 | 3 | 32 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 14 | 2026-12-20 | shape-shift-easy-2026-12-20 | 4 | 20 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 15 | 2026-12-21 | shape-shift-easy-2026-12-21 | 3 | 60 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 16 | 2026-12-22 | shape-shift-easy-2026-12-22 | 3 | 36 | 6 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 17 | 2026-12-23 | shape-shift-easy-2026-12-23 | 3 | 40 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 18 | 2026-12-24 | shape-shift-easy-2026-12-24 | 3 | 32 | 6 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 19 | 2026-12-25 | shape-shift-easy-2026-12-25 | 4 | 80 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 20 | 2026-12-26 | shape-shift-easy-2026-12-26 | 3 | 40 | 6 | true | true | true | true | 3 | 2 | 5 | ✅ |
| 21 | 2026-12-27 | shape-shift-easy-2026-12-27 | 3 | 16 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 22 | 2026-12-28 | shape-shift-easy-2026-12-28 | 3 | 64 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 23 | 2026-12-29 | shape-shift-easy-2026-12-29 | 4 | 24 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 24 | 2026-12-30 | shape-shift-easy-2026-12-30 | 4 | 24 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 25 | 2026-12-31 | shape-shift-easy-2026-12-31 | 4 | 32 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 26 | 2027-01-01 | shape-shift-easy-2027-01-01 | 4 | 12 | 2 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 27 | 2027-01-02 | shape-shift-easy-2027-01-02 | 4 | 5 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 28 | 2027-01-03 | shape-shift-easy-2027-01-03 | 4 | 15 | 2 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 29 | 2027-01-04 | shape-shift-easy-2027-01-04 | 4 | 4 | 6 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 30 | 2027-01-05 | shape-shift-easy-2027-01-05 | 4 | 8 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
