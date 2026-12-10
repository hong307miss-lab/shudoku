# Shape Shift – medium : daily challenge sample verification

- Time zone: `Asia/Tokyo`
- Difficulty: `medium`
- ID template: `shape-shift-medium-YYYY-MM-DD`
- Rule version: `shape-shift-easy-rules-v3`
- Difficulty floor (min recorded deductions): 30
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
| total rejected candidates | 260 |
| max attempts in one day | 26 |
| average attempts per day | 9.67 |
| days that needed the deterministic fallback | 0 |
| generation time (total / avg / max) | 886 ms / 14.9 ms / 59 ms |
| average logic steps | 31.6 |
| givens range | 3–4 |

## Duplication

| metric | value |
| --- | --- |
| distinct payloads | 29 / 30 |
| duplicate payload days | 1 |
| distinct up to mirror symmetry (round-2 metric) | 28 / 30 |
| mirror-equivalent days (round-2 metric) | 2 |
| distinct up to the FULL symmetry group | 28 / 30 |
| days equivalent to an earlier day (full group) | 2 |

Equivalence kinds (a day equivalent to an earlier day, by transform):

- `mirror+complement`: 1
- `identity`: 1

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
| 1 | 2026-12-07 | shape-shift-medium-2026-12-07 | 3 | 16 | 6 | true | true | true | true | 11 | 10 | 59 | ✅ |
| 2 | 2026-12-08 | shape-shift-medium-2026-12-08 | 4 | 8 | 6 | true | true | true | true | 4 | 3 | 6 | ✅ |
| 3 | 2026-12-09 | shape-shift-medium-2026-12-09 | 3 | 20 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 4 | 2026-12-10 | shape-shift-medium-2026-12-10 | 4 | 8 | 6 | true | true | true | true | 8 | 7 | 9 | ✅ |
| 5 | 2026-12-11 | shape-shift-medium-2026-12-11 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 6 | 2026-12-12 | shape-shift-medium-2026-12-12 | 3 | 20 | 6 | true | true | true | true | 3 | 2 | 6 | ✅ |
| 7 | 2026-12-13 | shape-shift-medium-2026-12-13 | 3 | 48 | 6 | true | true | true | true | 19 | 18 | 30 | ✅ |
| 8 | 2026-12-14 | shape-shift-medium-2026-12-14 | 3 | 36 | 6 | true | true | true | true | 7 | 6 | 12 | ✅ |
| 9 | 2026-12-15 | shape-shift-medium-2026-12-15 | 3 | 40 | 6 | true | true | true | true | 7 | 6 | 16 | ✅ |
| 10 | 2026-12-16 | shape-shift-medium-2026-12-16 | 3 | 24 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 11 | 2026-12-17 | shape-shift-medium-2026-12-17 | 3 | 60 | 6 | true | true | true | true | 19 | 18 | 30 | ✅ |
| 12 | 2026-12-18 | shape-shift-medium-2026-12-18 | 3 | 48 | 6 | true | true | true | true | 11 | 10 | 17 | ✅ |
| 13 | 2026-12-19 | shape-shift-medium-2026-12-19 | 4 | 12 | 6 | true | true | true | true | 6 | 5 | 9 | ✅ |
| 14 | 2026-12-20 | shape-shift-medium-2026-12-20 | 4 | 4 | 6 | true | true | true | true | 26 | 25 | 35 | ✅ |
| 15 | 2026-12-21 | shape-shift-medium-2026-12-21 | 4 | 4 | 6 | true | true | true | true | 4 | 3 | 5 | ✅ |
| 16 | 2026-12-22 | shape-shift-medium-2026-12-22 | 4 | 20 | 6 | true | true | true | true | 8 | 7 | 11 | ✅ |
| 17 | 2026-12-23 | shape-shift-medium-2026-12-23 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 18 | 2026-12-24 | shape-shift-medium-2026-12-24 | 3 | 80 | 6 | true | true | true | true | 3 | 2 | 4 | ✅ |
| 19 | 2026-12-25 | shape-shift-medium-2026-12-25 | 3 | 24 | 6 | true | true | true | true | 11 | 10 | 14 | ✅ |
| 20 | 2026-12-26 | shape-shift-medium-2026-12-26 | 3 | 48 | 6 | true | true | true | true | 13 | 12 | 15 | ✅ |
| 21 | 2026-12-27 | shape-shift-medium-2026-12-27 | 3 | 32 | 6 | true | true | true | true | 13 | 12 | 17 | ✅ |
| 22 | 2026-12-28 | shape-shift-medium-2026-12-28 | 3 | 16 | 6 | true | true | true | true | 23 | 22 | 33 | ✅ |
| 23 | 2026-12-29 | shape-shift-medium-2026-12-29 | 4 | 4 | 6 | true | true | true | true | 22 | 21 | 29 | ✅ |
| 24 | 2026-12-30 | shape-shift-medium-2026-12-30 | 3 | 20 | 6 | true | true | true | true | 5 | 4 | 5 | ✅ |
| 25 | 2026-12-31 | shape-shift-medium-2026-12-31 | 4 | 4 | 6 | true | true | true | true | 10 | 9 | 13 | ✅ |
| 26 | 2027-01-01 | shape-shift-medium-2027-01-01 | 4 | 18 | 6 | true | true | true | true | 20 | 19 | 27 | ✅ |
| 27 | 2027-01-02 | shape-shift-medium-2027-01-02 | 3 | 48 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 28 | 2027-01-03 | shape-shift-medium-2027-01-03 | 4 | 8 | 6 | true | true | true | true | 6 | 5 | 7 | ✅ |
| 29 | 2027-01-04 | shape-shift-medium-2027-01-04 | 3 | 64 | 6 | true | true | true | true | 5 | 4 | 6 | ✅ |
| 30 | 2027-01-05 | shape-shift-medium-2027-01-05 | 3 | 48 | 6 | true | true | true | true | 19 | 18 | 22 | ✅ |
