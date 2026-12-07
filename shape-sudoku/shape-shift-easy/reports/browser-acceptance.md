# Shape Shift – Easy : browser acceptance

- Engine: `webkit`
- Viewports: 1440×900, 1226×560, 1000×520, 390×844, 360×800
- Result: **130/130 checks passed**
- Screenshots: `screenshots/shape-shift-easy-ui/`

## layout/desktop-1440x900 — 13/13

| check | result | detail |
| --- | --- | --- |
| no horizontal overflow | ✅ | doc=1440 body=1440 window=1440 |
| content reachable (fits or scrolls) | ✅ | fits=false scrolledTo=200 scrollHeight=1100 clientHeight=900 |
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

## viewport/1440x900 — 3/3

| check | result | detail |
| --- | --- | --- |
| no page errors | ✅ |  |
| no page errors | ✅ |  |
| no page errors | ✅ |  |

## layout/discord-1226x560 — 13/13

| check | result | detail |
| --- | --- | --- |
| no horizontal overflow | ✅ | doc=1226 body=1226 window=1226 |
| content reachable (fits or scrolls) | ✅ | fits=false scrolledTo=313 scrollHeight=873 clientHeight=560 |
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

## fold/discord-1226x560 — 14/14

| check | result | detail |
| --- | --- | --- |
| left wing folds toward the body | ✅ | shift=25.3 cell=48.4 |
| right wing folds toward the body | ✅ | shift=25.3 cell=48.4 |
| fold brings L1 and R1 closer | ✅ | open gap=220.2 fold gap=169.6 |
| fold keeps the cells readable (no full overlap) | ✅ | L1 right=412.4 R1 left=533.6 |
| fold view flag set | ✅ | fold |
| switching view keeps every entry | ✅ |  |
| switching view keeps every clue | ✅ |  |
| switching view keeps the puzzle id | ✅ | shape-shift-easy-2026-12-07 |
| clicking folded L1 selects L1 | ✅ | L1 |
| clicking folded R1 selects R1 | ✅ | R1 |
| clicking opened L1 selects L1 | ✅ | L1 |
| open position differs from folded position | ✅ | open=362.9 fold=388.2 |
| a wrong entry stays wrong through the view switch | ✅ | conflicts=3/3 |
| view switch never completes a wrong board | ✅ |  |

## layout/mini-1000x520 — 13/13

| check | result | detail |
| --- | --- | --- |
| no horizontal overflow | ✅ | doc=1000 body=1000 window=1000 |
| content reachable (fits or scrolls) | ✅ | fits=false scrolledTo=353 scrollHeight=873 clientHeight=520 |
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
| content reachable (fits or scrolls) | ✅ | fits=false scrolledTo=570 scrollHeight=1414 clientHeight=844 |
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
| content reachable (fits or scrolls) | ✅ | fits=false scrolledTo=597 scrollHeight=1397 clientHeight=800 |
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

## fold/desktop-1440x900 — 14/14

| check | result | detail |
| --- | --- | --- |
| left wing folds toward the body | ✅ | shift=39.7 cell=75.9 |
| right wing folds toward the body | ✅ | shift=39.7 cell=75.9 |
| fold brings L1 and R1 closer | ✅ | open gap=345.2 fold gap=265.8 |
| fold keeps the cells readable (no full overlap) | ✅ | L1 right=457.1 R1 left=646.9 |
| fold view flag set | ✅ | fold |
| switching view keeps every entry | ✅ |  |
| switching view keeps every clue | ✅ |  |
| switching view keeps the puzzle id | ✅ | shape-shift-easy-2026-12-07 |
| clicking folded L1 selects L1 | ✅ | L1 |
| clicking folded R1 selects R1 | ✅ | R1 |
| clicking opened L1 selects L1 | ✅ | L1 |
| open position differs from folded position | ✅ | open=379.4 fold=419.1 |
| a wrong entry stays wrong through the view switch | ✅ | conflicts=3/3 |
| view switch never completes a wrong board | ✅ |  |

## interaction — 12/12

| check | result | detail |
| --- | --- | --- |
| given cell rejects input | ✅ | L3 stays 4 |
| entry then undo restores the cell | ✅ | L1: 5 -> null |
| notes toggle and appear | ✅ | notes add / remove |
| erase clears value and notes | ✅ | cleared |
| restart returns to the clues and drops history | ✅ | clues only |
| number pad button enters a digit | ✅ | entered 4 |
| hint only ever offers a correct digit | ✅ | hints matched the solution |
| reload restores the saved position | ✅ | L1=5 survived |
| correct completion is detected | ✅ | recorded 2026-12-07\|easy |
| a wrong full board is not reported complete | ✅ | filled=12 conflicts=5 |
| history is per date and is not overwritten | ✅ | 2026-12-07\|easy, 2026-12-08\|easy |
| same date always loads the same puzzle | ✅ | shape-shift-easy-2026-12-07, and 2026-12-09 -> shape-shift-easy-2026-12-09 |

## fold/phone-390x844 — 14/14

| check | result | detail |
| --- | --- | --- |
| left wing folds toward the body | ✅ | shift=14.7 cell=28.2 |
| right wing folds toward the body | ✅ | shift=14.7 cell=28.2 |
| fold brings L1 and R1 closer | ✅ | open gap=128.1 fold gap=98.7 |
| fold keeps the cells readable (no full overlap) | ✅ | L1 right=159.8 R1 left=230.2 |
| fold view flag set | ✅ | fold |
| switching view keeps every entry | ✅ |  |
| switching view keeps every clue | ✅ |  |
| switching view keeps the puzzle id | ✅ | shape-shift-easy-2026-12-07 |
| clicking folded L1 selects L1 | ✅ | L1 |
| clicking folded R1 selects R1 | ✅ | R1 |
| clicking opened L1 selects L1 | ✅ | L1 |
| open position differs from folded position | ✅ | open=130.9 fold=145.7 |
| a wrong entry stays wrong through the view switch | ✅ | conflicts=3/3 |
| view switch never completes a wrong board | ✅ |  |

## reduced-motion — 2/2

| check | result | detail |
| --- | --- | --- |
| fold still applies without animation | ✅ | open=362.9 fold=388.2 |
| transitions are suppressed | ✅ | transition-duration=0.000001s |

