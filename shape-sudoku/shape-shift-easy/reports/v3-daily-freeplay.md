# Shape Shift – V3 : daily snapshot, Medium dual variant and free-play isolation

## 1. Shipped 400-day daily snapshots

| metric | Hard `hard-ef` | Hell `hell-efg` |
| --- | --- | --- |
| file | `ui/daily-manifest-hard-ef.js` | `ui/daily-manifest-hell-efg.js` |
| rule version | shape-shift-hard-ef-rules-v1 | shape-shift-hell-efg-rules-v1 |
| window | 2026-12-19 → 2028-01-22 | 2026-12-19 → 2028-01-22 |
| entries / generated days | 400 / 400 | 400 / 400 |
| generation failures | 0 | 0 |
| distinct canonicals | 400 | 400 |
| distinct dates | 400 | 400 |
| entries the BASIC solver could solve | 0 | 0 |
| re-verification problems | none | none |

Every entry was re-checked on this run: id shape, date uniqueness, rule version, canonical dedup,
uniqueness, dual necessity and logic-solvability. The decisive column is the BASIC-solver count:
it is 0, so no shipped Hard or Hell day can be finished without an advanced rule.

## 2. Medium dual variant (§1)

Variants in rotation order: hard → hell, anchored at 2026-01-01.

| metric | value |
| --- | --- |
| days checked | 24 |
| variant split | hard 12, hell 12 |
| day → variant mapping deterministic | yes |
| every day's id carries its own variant | yes |
| every variant's daily puzzle is unique + solvable | yes |
| every variant's daily puzzle is finished by the BASIC solver | yes |

The Medium tier is a date mapping: the same Tokyo calendar day always resolves to the same
20-cell or 24-cell board, so every player on a day opens the same puzzle. Both variants are
Medium-difficulty boards - each is finished by the BASIC rule set.

## 3. Free-play isolation

| metric | Hard `hard-ef` | Hell `hell-efg` |
| --- | --- | --- |
| free-play puzzles produced | 40 / 40 | 40 / 40 |
| reserved daily puzzles avoided | 400 | 400 |
| distinct produced | 40 | 40 |
| new versus every reserved daily puzzle | 40 | 40 |
| raw draws colliding with a reserved day (before dedup) | 0 | 0 |
| free-play puzzles requiring an advanced rule | all | all |
| average / max attempts | 5.2 / 20 | 51.1 / 341 |
| average / max / total ms | 3.9 / 8 / 316 | 21.8 / 135 / 1720 |

Draws are bounded by the generator profile itself (a finite attempt budget per answer key, a
capped exhaustive sweep, and a finite set of answer keys), so a free-play request can never spin
on the Discord main thread. The reserved canonicals are handed to the generator as an `avoid`
set, so a free-play puzzle can never equal - or be a symmetry of - a daily puzzle.
