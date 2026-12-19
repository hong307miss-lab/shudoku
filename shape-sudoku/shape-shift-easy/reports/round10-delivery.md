# Round 10 Final — Shape Shift : difficulty regrade + a real Hell Expert mode

Branch `feature/shape-shift-regrade`, worktree
`/Users/mkh/Documents/trae_projects/discord-game1/shudu-regrade`, based on the production
baseline `2f3398b` (= `origin/main`). **Local only — nothing was pushed or deployed.** Every
number below is produced by a program in this worktree, not asserted by hand.

The round does two things at once and keeps them strictly separated:

- **Relabel the levels** (Beginner | Easy | Medium | Hard | Hell) as a *display layer*.
- **Add a genuinely new expert board** as the new Hell.

The separation is the whole safety story: a *stream key* (`easy`, `medium`, `hard`, `hell`,
`hell-expert`) is the permanent id every published puzzle, save, score and rule version is keyed
by; a *tier* (`beginner`, `easy`, `medium`, `hard`, `hell`) is only what the player reads and
which stream key a button opens. Regrading is `tier → streamKey` and nothing else.

---

## 1. Difficulty mapping & historical-data protection

The mapping is owned by one pure, dependency-free module,
`solver/difficulty-regrade.js`, and driven by a single explicit date
(`REGRADE_SEASON_START = '2026-12-20'`, an Asia/Tokyo calendar day).

| tier (season) | stream key | board | rule version | ranked |
| --- | --- | --- | --- | --- |
| Beginner | `easy` | 12-cell | `shape-shift-easy-rules-v3` | no (reachable teaching entry) |
| Easy | `medium` | 16-cell | `shape-shift-medium-rules-v1` | yes |
| Medium | `hard` | 20-cell | `shape-shift-hard-rules-v1` | yes |
| Hard | `hell` | 24-cell | `shape-shift-hell-rules-v1` | yes |
| Hell | `hell-expert` | 28-cell | `shape-shift-hell-expert-rules-v1` | yes |

Before the season date the four shipped tiers (`easy`→Easy, `medium`→Medium, `hard`→Hard,
`hell`→Hell) are shown unchanged, so the release can ship ahead of the switch with zero effect on
players.

**Why no migration is needed** — the report the app itself returns,
`Regrade.dataProtectionReport()`:

```json
{ "seasonStart": "2026-12-20",
  "legacyKeys": ["easy","medium","hard","hell"],
  "seasonKeys": ["easy","medium","hard","hell","hell-expert"],
  "preservedLegacyKeys": true,
  "addedStreamKeys": ["hell-expert"],
  "renamedStreamKeys": [] }
```

- The four shipped keys keep their geometry, rule version, daily stream and every storage key
  (`shapeshift-<key>:save`, `…:history`, `…:freeplay:*`) **byte-for-byte**. An old save still
  restores; an old daily puzzle regenerates identically.
- The new board is a **new** key (`hell-expert`) with its own rule version and its own daily
  stream, so it can never collide with or overwrite an existing level.
- A stored result is always labelled by `legacyLabelForStreamKey`, so a record made while `hell`
  meant "Hell (24-cell)" still reads **Hell** after the season — history is never rewritten.
- `renamedStreamKeys` is empty: the regrade does not rename or move a single record.

Evidence:
- `solver/difficulty-regrade.test.js` — 10/10 (season boundary, legacy vs season mapping,
  Beginner reachable-but-unranked, `{forced}` pinning both ways, the data-protection report,
  frozen historical labels, and that each tier resolves to a registered model).
- Browser suite `regrade` — for each shipped key, the puzzle the **legacy** tier opens and the
  puzzle the **season** tier addressing the same key opens are the same id, rule version and
  givens (screenshot-level proof, not a claim).

## 2. The new Hell Expert model (28 cells)

`solver/shape-shift-hell-expert.js`.

| property | value |
| --- | --- |
| canvas | 7 rows × 9 cols |
| fillable cells | **28** (L1..L14 / R1..R14) |
| value domain | **1..14** (a permutation of 1..14 per wing, Rule A) |
| fold rule | `R_i = 15 − L_i`, each fold pair sums to **15** (Rule B) |
| wing bands | 3 chained 5/6/5-cell ribs per wing, sharing L5/L10 (Rule C) |
| cross-wing veins | **2** (Rule D) — `X-U` (L6L7L8 ⇄ R6R7R8) and `X-L` (L7L8L9 ⇄ R7R8R9) |

It is **not** the old 24-cell board with lines removed. It adds a seventh row, a 14-value domain
and — the decisive change — two **cross-wing veins** whose monotonicity (Rule D) crosses the body
and links both wings together. The 24-cell model has no cross-wing constraint at all.

Search spaces (the two cross veins are what removes the difference):

| space | 20-cell `hard` | 24-cell `hell` | 28-cell `hell-expert` |
| --- | --- | --- | --- |
| A+C band space | — | — | 149 864 |
| A+B+C+D solution space | 2 940 | 17 424 | 5 670 |
| A+B+C (cross veins dropped) | — | — | 149 864 |
| full symmetry group | order 8 | order 8 | order 4 (geometry order 2 × value 2) |

The gap between `149 864` (band-valid) and `5 670` (fully valid) — about 96% — is exactly the work
the cross-wing veins do.

## 3. Expert-level difficulty: verification & representative reasoning

Runner `reports/run-round10-hell-expert-evidence.js`; results in
`reports/round10-hell-expert-difficulty.{md,json}`. Twelve representative days over the 400-day
window are measured with the *same* instrument (`solver/logic-solver.js`), split by rule family,
re-solved with Rule D withheld, and each deduction linked to the step whose narrowing its rule
consulted.

Hard gates — every shipped day (all 400) passes: unique solution, fold rule necessary, vein rule
necessary, logic-solvable, bounded generation, strict canonical dedup, no random guessing.

The decisive comparison:

| metric | 24-cell `hell` | 28-cell `hell-expert` |
| --- | --- | --- |
| **BASIC solver (A/B/C only) finishes it** | 100% | **0%** |
| full solver (A/B/C/D) finishes it | 100% | 100% |
| days that need the cross-wing rule D | 0/12 | **12/12** |
| longest dependency chain (avg / max) | 6.4 / 8 | **11.5 / 16** |
| longest consecutive cross-wing run (avg / max) | 15.4 / 16 | 18.7 / **19** |
| consecutive cross-**vein** run (avg) | 0 | **4.2** |
| cells left unpinned by the BASIC solver | 0 | **7.8** |

Distribution overlap (share of expert days at or below the 24-cell median): stepCount 0%,
alternations 0%, chainDepth 0%, longestCrossWingRun 0%. **Majority of Hell days cannot be solved
with the Easy / Medium / Hard toolkit** — and none of them can be solved without Rule D.

Representative hardest node (case board, 10 clues, 146 deductions): the longest inference chain is
16 steps and ends at `Wing rule on R4`; read back through the cells the previous step narrowed:

> B:R10 → C:R6 → C:R7 → C:R8 → D:L6 → D:L7 → D:L8 → D:R8 → D:R7 → D:L7 → D:L8 → D:L9 → D:R9 →
> D:R8 → D:R7 → A:R4

That node is only reachable after the wing/fold/band deductions below it have narrowed the shared
cross cells — a cross-wing deduction an Easy / Medium / Hard board cannot express.

## 4. Daily challenge — 400 days

`ui/daily-manifest-hell-expert.js` (generated by `reports/build-manifest-snapshot.js`):

| metric | value |
| --- | --- |
| window | 2026-12-01 → 2028-01-04 (Tokyo fixed) |
| entries / generated | 400 / 400 |
| generation failures | 0 |
| distinct canonicals | 400 (duplicates 0) |
| days the BASIC solver could solve | 0 |
| re-verification | 400/400 re-checked, no problems |

Every entry was re-verified for id shape, date uniqueness, rule version, canonical dedup, unique
solution, dual necessity and logic-solvability. No answer or future puzzle is leaked by the UI
(the snapshot is keyed by date only).

## 5. Free Play — isolation & performance

`reports/round10-hell-expert-daily-freeplay.{md,json}`:

| metric | value |
| --- | --- |
| fresh puzzles produced (around the whole 400-day calendar) | 40 / 40 |
| distinct | 40 |
| raw draws colliding with a reserved day | **0** |
| average / max generation | 55.6 ms / 238 ms |

Draws are bounded by the generator profile (finite attempt budget, capped sweep, finite answer
keys) and the UI draws through a bounded 8-salt loop against an `avoid` set built from the reserved
daily canonicals plus the player's recent draws — the Discord main thread never blocks on a solve.

## 6. Playable Hell UI

Reuses the shipped Shape Shift UI and state machine (`ui/app.js`, `ui/index.html`, `ui/styles.css`,
bundled engine `ui/engine.js`, 12 modules). The four ranked tiers read **Easy | Medium | Hard |
Hell** (season page also exposes **Beginner** as a reachable, unranked teaching entry).

- Hell opens the 28-cell board with the full **1..14** number pad; every multi-digit key is a
  single value.
- Keyboard, Notes, Undo, Erase and Hint all work on the 1..14 domain; Hint is layered.
- Four-tier switching never carries an entry across boards; Daily ⇄ Free Play never touches the
  other mode's progress.
- Discord 1226×560 and phone (390×844, 360×800) both render without clipping.

Screenshots (`screenshots/shape-shift-easy-ui/`):
`hell-expert-discord-1226x560.png`, `hell-expert-phone-390x844.png`,
`hell-expert-phone-360x800.png`, `hell-expert-28cell-board.png`,
`hell-expert-discord-1226x560-fold.png` (+ desktop/laptop/mini variants).

Sound and the butterfly completion effect are unchanged; only the geometry the new board needs was
adapted (a seventh-row wing silhouette and a taller board frame). No extra visual work.

## 7. Tests

- Browser acceptance (`ui/browser-acceptance.cjs`, WebKit, six viewports): **1211 / 1211 passed**,
  0 failed — includes the new `geometry/hell-expert`, `layout-hell-expert` (all six viewports),
  `fold-hell-expert` and `regrade` suites, and all pre-existing Easy / Medium / Hard / Hell,
  Classic / Co-op / Versus / VIP regressions.
- Node test suite (Shape Shift core, regrade, game-state, generator, manifest, and the two root
  app suites): **281 / 281 passed**, 0 failed.
- Automated runs are muted (zero-gain audio sink), so no cues reach the machine.

## 8. Local commit

`f41219d6bca6bd9a8545714d3c07821ebe0f54ba` — *feat(shape): regrade the Shape Shift tiers and ship
the round 10 Hell expert level* (branch `feature/shape-shift-regrade`, based on production
`2f3398b`). **Not pushed, not deployed.**

## 9. Local play URL

Season page (Beginner | Easy | Medium | Hard | Hell; Hell = the new 28-cell board):

```
http://127.0.0.1:8137/index.html?regrade=season
```

Legacy page (the four shipped tiers, as before the switch):

```
http://127.0.0.1:8137/index.html?regrade=legacy
```

## 10. Ready for final human acceptance?

Yes. All seven hard gates hold for all 400 shipped Hell days; the expert level is provably deeper
than the old 24-cell Hard under one measuring stick; the regrade moves no data; and the ship is
local with no push and no deploy.
