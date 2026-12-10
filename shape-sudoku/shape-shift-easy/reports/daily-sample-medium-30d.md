# Shape Shift – medium : daily challenge sample verification

- Time zone: `Asia/Tokyo`
- Difficulty: `medium`
- ID template: `shape-shift-medium-YYYY-MM-DD`
- Rule version: `shape-shift-medium-rules-v1`
- Difficulty floor (min recorded deductions): 24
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
| total rejected candidates | 43 |
| max attempts in one day | 8 |
| average attempts per day | 2.43 |
| days that needed the deterministic fallback | 0 |
| generation time (total / avg / max) | 700 ms / 16.53 ms / 391 ms |
| average logic steps | 46.5 |
| givens range | 4–5 |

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
| 1 | 2026-12-07 | shape-shift-medium-2026-12-07 | 4 | 96 | 24 | true | true | true | true | 3 | 2 | 391 | ✅ |
| 2 | 2026-12-08 | shape-shift-medium-2026-12-08 | 4 | 210 | 24 | true | true | true | true | 3 | 2 | 5 | ✅ |
| 3 | 2026-12-09 | shape-shift-medium-2026-12-09 | 4 | 120 | 24 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 4 | 2026-12-10 | shape-shift-medium-2026-12-10 | 5 | 12 | 24 | true | true | true | true | 4 | 3 | 3 | ✅ |
| 5 | 2026-12-11 | shape-shift-medium-2026-12-11 | 5 | 60 | 6 | true | true | true | true | 6 | 5 | 5 | ✅ |
| 6 | 2026-12-12 | shape-shift-medium-2026-12-12 | 5 | 24 | 6 | true | true | true | true | 4 | 3 | 7 | ✅ |
| 7 | 2026-12-13 | shape-shift-medium-2026-12-13 | 5 | 24 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 8 | 2026-12-14 | shape-shift-medium-2026-12-14 | 5 | 120 | 6 | true | true | true | true | 8 | 7 | 8 | ✅ |
| 9 | 2026-12-15 | shape-shift-medium-2026-12-15 | 4 | 150 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 10 | 2026-12-16 | shape-shift-medium-2026-12-16 | 5 | 60 | 24 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 11 | 2026-12-17 | shape-shift-medium-2026-12-17 | 5 | 90 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 12 | 2026-12-18 | shape-shift-medium-2026-12-18 | 4 | 180 | 24 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 13 | 2026-12-19 | shape-shift-medium-2026-12-19 | 4 | 120 | 24 | true | true | true | true | 5 | 4 | 5 | ✅ |
| 14 | 2026-12-20 | shape-shift-medium-2026-12-20 | 5 | 20 | 6 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 15 | 2026-12-21 | shape-shift-medium-2026-12-21 | 4 | 70 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 16 | 2026-12-22 | shape-shift-medium-2026-12-22 | 5 | 15 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 17 | 2026-12-23 | shape-shift-medium-2026-12-23 | 5 | 36 | 6 | true | true | true | true | 2 | 1 | 6 | ✅ |
| 18 | 2026-12-24 | shape-shift-medium-2026-12-24 | 5 | 8 | 24 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 19 | 2026-12-25 | shape-shift-medium-2026-12-25 | 4 | 40 | 120 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 20 | 2026-12-26 | shape-shift-medium-2026-12-26 | 4 | 40 | 24 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 21 | 2026-12-27 | shape-shift-medium-2026-12-27 | 5 | 20 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 22 | 2026-12-28 | shape-shift-medium-2026-12-28 | 5 | 4 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
| 23 | 2026-12-29 | shape-shift-medium-2026-12-29 | 5 | 120 | 6 | true | true | true | true | 2 | 1 | 7 | ✅ |
| 24 | 2026-12-30 | shape-shift-medium-2026-12-30 | 4 | 60 | 24 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 25 | 2026-12-31 | shape-shift-medium-2026-12-31 | 5 | 10 | 6 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 26 | 2027-01-01 | shape-shift-medium-2027-01-01 | 5 | 60 | 6 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 27 | 2027-01-02 | shape-shift-medium-2027-01-02 | 5 | 24 | 24 | true | true | true | true | 2 | 1 | 6 | ✅ |
| 28 | 2027-01-03 | shape-shift-medium-2027-01-03 | 4 | 150 | 24 | true | true | true | true | 3 | 2 | 3 | ✅ |
| 29 | 2027-01-04 | shape-shift-medium-2027-01-04 | 5 | 4 | 120 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 30 | 2027-01-05 | shape-shift-medium-2027-01-05 | 5 | 60 | 24 | true | true | true | true | 2 | 1 | 2 | ✅ |
