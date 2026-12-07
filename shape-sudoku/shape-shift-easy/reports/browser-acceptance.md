# Shape Shift – Easy : browser acceptance

- Engine: `webkit`
- Viewports: 1440×900, 1226×560, 1000×520, 390×844, 360×800
- Result: **167/167 checks passed**
- Screenshots: `screenshots/shape-shift-easy-ui/`

## layout/desktop-1440x900 — 13/13

| check | result | detail |
| --- | --- | --- |
| no horizontal overflow | ✅ | doc=1440 body=1440 window=1440 |
| content reachable (fits or scrolls) | ✅ | fits=true scrolledTo=0 scrollHeight=900 clientHeight=900 |
| hittable #openBtn | ✅ | ok |
| hittable #foldBtn | ✅ | ok |
| hittable #notesBtn | ✅ | ok |
| hittable #eraseBtn | ✅ | ok |
| hittable #undoBtn | ✅ | ok |
| hittable #hintBtn | ✅ | ok |
| hittable #restartBtn | ✅ | ok |
| hittable #rulesBtn | ✅ | ok |
| hittable #numpad button[data-digit="1"] | ✅ | ok |
| hittable #numpad button[data-digit="6"] | ✅ | ok |
| hittable #padErase | ✅ | ok |

## viewport/1440x900 — 5/5

| check | result | detail |
| --- | --- | --- |
| no page errors | ✅ |  |
| no page errors | ✅ |  |
| no page errors | ✅ |  |
| no page errors | ✅ |  |
| no page errors | ✅ |  |

## layout/discord-1226x560 — 13/13

| check | result | detail |
| --- | --- | --- |
| no horizontal overflow | ✅ | doc=1226 body=1226 window=1226 |
| content reachable (fits or scrolls) | ✅ | fits=true scrolledTo=0 scrollHeight=560 clientHeight=560 |
| hittable #openBtn | ✅ | ok |
| hittable #foldBtn | ✅ | ok |
| hittable #notesBtn | ✅ | ok |
| hittable #eraseBtn | ✅ | ok |
| hittable #undoBtn | ✅ | ok |
| hittable #hintBtn | ✅ | ok |
| hittable #restartBtn | ✅ | ok |
| hittable #rulesBtn | ✅ | ok |
| hittable #numpad button[data-digit="1"] | ✅ | ok |
| hittable #numpad button[data-digit="6"] | ✅ | ok |
| hittable #padErase | ✅ | ok |

## viewport/1226x560 — 2/2

| check | result | detail |
| --- | --- | --- |
| no page errors | ✅ |  |
| no page errors | ✅ |  |

## fold/discord-1226x560 — 18/18

| check | result | detail |
| --- | --- | --- |
| left wing folds toward the body | ✅ | shift=62.2 cell=44.1 |
| right wing folds toward the body | ✅ | shift=62.2 cell=44.1 |
| fold brings L1 and R1 closer | ✅ | open gap=200.5 fold gap=76.0 |
| fold keeps the cells readable (no full overlap) | ✅ | L1 right=454.0 R1 left=492.0 |
| fold strip appears with six mirror pairs | ✅ | hidden=false display=block pairs=6 |
| every folded pair states its sum | ✅ | = ? \| = ? \| = ? \| = ? \| = 7 ✓ \| = ? |
| the pair readout sits below the butterfly, never over its body | ✅ | stripTop=408.0 boardBottom=398.0 |
| fold view flag set | ✅ | fold |
| switching view keeps every entry | ✅ |  |
| switching view keeps every clue | ✅ |  |
| switching view keeps the puzzle id | ✅ | shape-shift-easy-2026-12-08 |
| clicking folded L1 selects L1 | ✅ | L1 |
| clicking folded R1 selects R1 | ✅ | R1 |
| clicking opened L1 selects L1 | ✅ | L1 |
| open position differs from folded position | ✅ | open=372.8 fold=435.0 |
| fold strip is hidden while open | ✅ | hidden=true display=none |
| a wrong entry stays wrong through the view switch | ✅ | conflicts=3/3 |
| view switch never completes a wrong board | ✅ |  |

## layout/mini-1000x520 — 13/13

| check | result | detail |
| --- | --- | --- |
| no horizontal overflow | ✅ | doc=1000 body=1000 window=1000 |
| content reachable (fits or scrolls) | ✅ | fits=true scrolledTo=0 scrollHeight=520 clientHeight=520 |
| hittable #openBtn | ✅ | ok |
| hittable #foldBtn | ✅ | ok |
| hittable #notesBtn | ✅ | ok |
| hittable #eraseBtn | ✅ | ok |
| hittable #undoBtn | ✅ | ok |
| hittable #hintBtn | ✅ | ok |
| hittable #restartBtn | ✅ | ok |
| hittable #rulesBtn | ✅ | ok |
| hittable #numpad button[data-digit="1"] | ✅ | ok |
| hittable #numpad button[data-digit="6"] | ✅ | ok |
| hittable #padErase | ✅ | ok |

## viewport/1000x520 — 1/1

| check | result | detail |
| --- | --- | --- |
| no page errors | ✅ |  |

## layout/phone-390x844 — 13/13

| check | result | detail |
| --- | --- | --- |
| no horizontal overflow | ✅ | doc=390 body=390 window=390 |
| content reachable (fits or scrolls) | ✅ | fits=false scrolledTo=42 scrollHeight=886 clientHeight=844 |
| hittable #openBtn | ✅ | ok |
| hittable #foldBtn | ✅ | ok |
| hittable #notesBtn | ✅ | ok |
| hittable #eraseBtn | ✅ | ok |
| hittable #undoBtn | ✅ | ok |
| hittable #hintBtn | ✅ | ok |
| hittable #restartBtn | ✅ | ok |
| hittable #rulesBtn | ✅ | ok |
| hittable #numpad button[data-digit="1"] | ✅ | ok |
| hittable #numpad button[data-digit="6"] | ✅ | ok |
| hittable #padErase | ✅ | ok |

## viewport/390x844 — 2/2

| check | result | detail |
| --- | --- | --- |
| no page errors | ✅ |  |
| no page errors | ✅ |  |

## layout/phone-360x800 — 13/13

| check | result | detail |
| --- | --- | --- |
| no horizontal overflow | ✅ | doc=360 body=360 window=360 |
| content reachable (fits or scrolls) | ✅ | fits=false scrolledTo=69 scrollHeight=869 clientHeight=800 |
| hittable #openBtn | ✅ | ok |
| hittable #foldBtn | ✅ | ok |
| hittable #notesBtn | ✅ | ok |
| hittable #eraseBtn | ✅ | ok |
| hittable #undoBtn | ✅ | ok |
| hittable #hintBtn | ✅ | ok |
| hittable #restartBtn | ✅ | ok |
| hittable #rulesBtn | ✅ | ok |
| hittable #numpad button[data-digit="1"] | ✅ | ok |
| hittable #numpad button[data-digit="6"] | ✅ | ok |
| hittable #padErase | ✅ | ok |

## viewport/360x800 — 1/1

| check | result | detail |
| --- | --- | --- |
| no page errors | ✅ |  |

## fold/desktop-1440x900 — 18/18

| check | result | detail |
| --- | --- | --- |
| left wing folds toward the body | ✅ | shift=91.6 cell=71.9 |
| right wing folds toward the body | ✅ | shift=91.6 cell=71.9 |
| fold brings L1 and R1 closer | ✅ | open gap=327.0 fold gap=143.9 |
| fold keeps the cells readable (no full overlap) | ✅ | L1 right=516.0 R1 left=588.0 |
| fold strip appears with six mirror pairs | ✅ | hidden=false display=block pairs=6 |
| every folded pair states its sum | ✅ | = ? \| = ? \| = ? \| = ? \| = 7 ✓ \| = ? |
| the pair readout sits below the butterfly, never over its body | ✅ | stripTop=673.8 boardBottom=663.8 |
| fold view flag set | ✅ | fold |
| switching view keeps every entry | ✅ |  |
| switching view keeps every clue | ✅ |  |
| switching view keeps the puzzle id | ✅ | shape-shift-easy-2026-12-08 |
| clicking folded L1 selects L1 | ✅ | L1 |
| clicking folded R1 selects R1 | ✅ | R1 |
| clicking opened L1 selects L1 | ✅ | L1 |
| open position differs from folded position | ✅ | open=388.5 fold=480.1 |
| fold strip is hidden while open | ✅ | hidden=true display=none |
| a wrong entry stays wrong through the view switch | ✅ | conflicts=3/3 |
| view switch never completes a wrong board | ✅ |  |

## interaction — 13/13

| check | result | detail |
| --- | --- | --- |
| given cell rejects input | ✅ | L5 stays 5 |
| entry then undo restores the cell | ✅ | L1: 3 -> null |
| notes toggle and appear | ✅ | notes add / remove |
| erase clears value and notes | ✅ | cleared |
| restart returns to the clues and drops history | ✅ | clues only |
| number pad button enters a digit | ✅ | entered 4 |
| hint only ever offers a correct digit | ✅ | hints matched the solution |
| reload restores the saved position | ✅ | L1=3 survived |
| correct completion is detected | ✅ | recorded 2026-12-08\|easy |
| folded pairs all read 7 once solved | ✅ | all six pairs = 7 |
| a wrong full board is not reported complete | ✅ | filled=12 conflicts=3 |
| history is per date and is not overwritten | ✅ | 2026-12-08\|easy |
| same date always loads the same puzzle | ✅ | shape-shift-easy-2026-12-08, and 2026-12-09 -> shape-shift-easy-2026-12-09 |

## fold/phone-390x844 — 18/18

| check | result | detail |
| --- | --- | --- |
| left wing folds toward the body | ✅ | shift=34.0 cell=26.7 |
| right wing folds toward the body | ✅ | shift=34.0 cell=26.7 |
| fold brings L1 and R1 closer | ✅ | open gap=121.4 fold gap=53.4 |
| fold keeps the cells readable (no full overlap) | ✅ | L1 right=181.6 R1 left=208.4 |
| fold strip appears with six mirror pairs | ✅ | hidden=false display=block pairs=6 |
| every folded pair states its sum | ✅ | = ? \| = ? \| = ? \| = ? \| = 7 ✓ \| = ? |
| the pair readout sits below the butterfly, never over its body | ✅ | stripTop=460.5 boardBottom=450.5 |
| fold view flag set | ✅ | fold |
| switching view keeps every entry | ✅ |  |
| switching view keeps every clue | ✅ |  |
| switching view keeps the puzzle id | ✅ | shape-shift-easy-2026-12-08 |
| clicking folded L1 selects L1 | ✅ | L1 |
| clicking folded R1 selects R1 | ✅ | R1 |
| clicking opened L1 selects L1 | ✅ | L1 |
| open position differs from folded position | ✅ | open=134.3 fold=168.3 |
| fold strip is hidden while open | ✅ | hidden=true display=none |
| a wrong entry stays wrong through the view switch | ✅ | conflicts=3/3 |
| view switch never completes a wrong board | ✅ |  |

## player — 8/8

| check | result | detail |
| --- | --- | --- |
| heading is Shape Shift / Butterfly / Easy | ✅ | Shape Shift Butterfly · Easy |
| normal play shows today on the Asia/Tokyo calendar | ✅ | shown=2026-12-08 tokyo=2026-12-08 |
| no test-date badge in normal play | ✅ | true |
| debug bar stays hidden in normal play | ✅ | hidden=true class="" |
| cell ids are hidden in normal play | ✅ | count=12 visible=0 |
| rules dialog starts closed | ✅ | true |
| no internal identifiers or rule jargon on screen | ✅ | clean |
| rules open from the header and stay jargon-free | ✅ | rules readable |

## geometry — 5/5

| check | result | detail |
| --- | --- | --- |
| all 12 number cells sit inside their wing silhouette | ✅ | all inside |
| no number cell covers the butterfly body | ✅ | clear of the body |
| folding really moves the wing cells | ✅ | moved |
| folded cells never overlap each other | ✅ | no overlap |
| folded cells never sit on the body | ✅ | clear |

## debug-mode — 4/4

| check | result | detail |
| --- | --- | --- |
| debug bar appears only with ?debug=1 | ✅ | class=true bar=true |
| debug info carries the puzzle id and rule version | ✅ | shape-shift-easy-2026-12-08 · rule shape-shift-easy-rules-v2 · 5 clues |
| cell ids are visible in debug mode | ✅ | 12 |
| reveal fills the unique solution and completes the game | ✅ | revealed |

## test-mode — 5/5

| check | result | detail |
| --- | --- | --- |
| ?date= shows the requested day | ✅ | 2026-12-07 |
| ?date= flags itself as a test date | ✅ | true |
| ?date= does not switch on debug | ✅ | true |
| ?date= resolves the published puzzle id | ✅ | shape-shift-easy-2026-12-07 |
| ?date= uses the immutable published givens | ✅ | matches the manifest snapshot |

## reduced-motion — 2/2

| check | result | detail |
| --- | --- | --- |
| fold still applies without animation | ✅ | open=372.8 fold=435.0 |
| transitions are suppressed | ✅ | transition-duration=0.000001s |

