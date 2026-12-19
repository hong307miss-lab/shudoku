# Shape Shift – Round 10 Final : Hell Expert daily snapshot and free-play isolation

## 1. Shipped 400-day daily snapshot

File: `ui/daily-manifest-hell-expert.js`

| metric | value |
| --- | --- |
| difficulty | hell-expert |
| rule version | shape-shift-hell-expert-rules-v1 |
| window | 2026-12-01 → 2028-01-04 |
| entries / generated days | 400 / 400 |
| generation failures | 0 |
| distinct canonicals | 400 |
| duplicate canonicals | 0 |
| entries the BASIC solver could solve | 0 |
| re-verification problems | none |
| re-verification time | 6358 ms |

Every entry was re-checked on this run: id shape, date uniqueness, rule version, canonical
dedup, uniqueness, dual necessity and logic-solvability. The column that matters most is the
BASIC-solver count: it is 0, so no shipped Hell Expert day can be finished without the
cross-wing rule.

## 2. Free-play isolation

40 fresh Hell Expert puzzles drawn around the entire 400-day reserved calendar.

| metric | value |
| --- | --- |
| free-play puzzles produced | 40 / 40 |
| distinct produced | 40 |
| new versus every reserved daily puzzle | 40 |
| raw draws colliding with a reserved day (before dedup) | 0 |
| free-play puzzles requiring rule D | all |
| average / max attempts | 153.4 / 849 |
| average / max / total ms | 55.6 / 238 / 4385 |

Draws are bounded by the generator profile itself (a finite attempt budget per answer key, a
capped exhaustive sweep, and a finite set of answer keys), so a free-play request can never
spin on the Discord main thread. The reserved canonicals are handed to the generator as an
`avoid` set, so a free-play puzzle can never equal - or be a symmetry of - a daily puzzle.
