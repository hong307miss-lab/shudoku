# Shape Shift – Easy : daily challenge sample verification

- Time zone: `Asia/Tokyo`
- ID template: `shape-shift-easy-YYYY-MM-DD`
- Rule version: `shape-shift-easy-rules-v2`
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
| total rejected candidates | 25 |
| max attempts in one day | 6 |
| average attempts per day | 1.83 |
| days that needed the deterministic fallback | 0 |
| generation time (total / avg / max) | 356 ms / 6.27 ms / 62 ms |
| average logic steps | 26.2 |
| givens range | 4–6 |

## Duplication

| metric | value |
| --- | --- |
| distinct payloads | 30 / 30 |
| duplicate payload days | 0 |
| distinct up to mirror symmetry (round-2 metric) | 30 / 30 |
| mirror-equivalent days (round-2 metric) | 0 |
| distinct up to the FULL symmetry group | 29 / 30 |
| days equivalent to an earlier day (full group) | 1 |

Equivalence kinds (a day equivalent to an earlier day, by transform):

- `mirror+identity`: 1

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
| 1 | 2026-12-07 | shape-shift-easy-2026-12-07 | 4 | 12 | 6 | true | true | true | true | 1 | 0 | 62 | ✅ |
| 2 | 2026-12-08 | shape-shift-easy-2026-12-08 | 4 | 24 | 2 | true | true | true | true | 4 | 3 | 18 | ✅ |
| 3 | 2026-12-09 | shape-shift-easy-2026-12-09 | 5 | 6 | 2 | true | true | true | true | 2 | 1 | 9 | ✅ |
| 4 | 2026-12-10 | shape-shift-easy-2026-12-10 | 6 | 8 | 2 | true | true | true | true | 6 | 5 | 13 | ✅ |
| 5 | 2026-12-11 | shape-shift-easy-2026-12-11 | 6 | 12 | 2 | true | true | true | true | 3 | 2 | 5 | ✅ |
| 6 | 2026-12-12 | shape-shift-easy-2026-12-12 | 4 | 12 | 2 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 7 | 2026-12-13 | shape-shift-easy-2026-12-13 | 5 | 20 | 2 | true | true | true | true | 2 | 1 | 5 | ✅ |
| 8 | 2026-12-14 | shape-shift-easy-2026-12-14 | 5 | 8 | 2 | true | true | true | true | 5 | 4 | 10 | ✅ |
| 9 | 2026-12-15 | shape-shift-easy-2026-12-15 | 4 | 18 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 10 | 2026-12-16 | shape-shift-easy-2026-12-16 | 5 | 12 | 2 | true | true | true | true | 2 | 1 | 6 | ✅ |
| 11 | 2026-12-17 | shape-shift-easy-2026-12-17 | 4 | 40 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 12 | 2026-12-18 | shape-shift-easy-2026-12-18 | 5 | 20 | 2 | true | true | true | true | 2 | 1 | 4 | ✅ |
| 13 | 2026-12-19 | shape-shift-easy-2026-12-19 | 4 | 16 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 14 | 2026-12-20 | shape-shift-easy-2026-12-20 | 4 | 40 | 2 | true | true | true | true | 1 | 0 | 4 | ✅ |
| 15 | 2026-12-21 | shape-shift-easy-2026-12-21 | 4 | 60 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 16 | 2026-12-22 | shape-shift-easy-2026-12-22 | 4 | 40 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 17 | 2026-12-23 | shape-shift-easy-2026-12-23 | 4 | 20 | 6 | true | true | true | true | 1 | 0 | 1 | ✅ |
| 18 | 2026-12-24 | shape-shift-easy-2026-12-24 | 4 | 8 | 6 | true | true | true | true | 1 | 0 | 3 | ✅ |
| 19 | 2026-12-25 | shape-shift-easy-2026-12-25 | 5 | 36 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 20 | 2026-12-26 | shape-shift-easy-2026-12-26 | 4 | 80 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 21 | 2026-12-27 | shape-shift-easy-2026-12-27 | 4 | 16 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 22 | 2026-12-28 | shape-shift-easy-2026-12-28 | 4 | 32 | 6 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 23 | 2026-12-29 | shape-shift-easy-2026-12-29 | 6 | 4 | 2 | true | true | true | true | 3 | 2 | 5 | ✅ |
| 24 | 2026-12-30 | shape-shift-easy-2026-12-30 | 5 | 16 | 2 | true | true | true | true | 2 | 1 | 3 | ✅ |
| 25 | 2026-12-31 | shape-shift-easy-2026-12-31 | 4 | 36 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 26 | 2027-01-01 | shape-shift-easy-2027-01-01 | 4 | 36 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 27 | 2027-01-02 | shape-shift-easy-2027-01-02 | 4 | 32 | 2 | true | true | true | true | 1 | 0 | 2 | ✅ |
| 28 | 2027-01-03 | shape-shift-easy-2027-01-03 | 6 | 2 | 2 | true | true | true | true | 3 | 2 | 5 | ✅ |
| 29 | 2027-01-04 | shape-shift-easy-2027-01-04 | 5 | 20 | 2 | true | true | true | true | 2 | 1 | 5 | ✅ |
| 30 | 2027-01-05 | shape-shift-easy-2027-01-05 | 4 | 12 | 6 | true | true | true | true | 1 | 0 | 4 | ✅ |
