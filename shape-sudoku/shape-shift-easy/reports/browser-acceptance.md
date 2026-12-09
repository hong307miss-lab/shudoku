# Shape Shift – Easy : browser acceptance

- Engine: `webkit`
- Viewports: 1440×900, 1226×560, 1000×520, 390×844, 360×800
- Result: **256/256 checks passed**
- Screenshots: `screenshots/shape-shift-easy-ui/`

## layout/desktop-1440x900 — 17/17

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
| difficulty option easy hittable | ✅ | ok |
| difficulty option medium hittable | ✅ | ok |
| difficulty option hard hittable | ✅ | ok |
| difficulty option hell hittable | ✅ | ok |

## viewport/1440x900 — 6/6

| check | result | detail |
| --- | --- | --- |
| no page errors | ✅ |  |
| no page errors | ✅ |  |
| no page errors | ✅ |  |
| no page errors | ✅ |  |
| no page errors | ✅ |  |
| no page errors | ✅ |  |

## layout/discord-1226x560 — 17/17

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
| difficulty option easy hittable | ✅ | ok |
| difficulty option medium hittable | ✅ | ok |
| difficulty option hard hittable | ✅ | ok |
| difficulty option hell hittable | ✅ | ok |

## viewport/1226x560 — 2/2

| check | result | detail |
| --- | --- | --- |
| no page errors | ✅ |  |
| no page errors | ✅ |  |

## fold/discord-1226x560 — 38/38

| check | result | detail |
| --- | --- | --- |
| left wing folds toward the body | ✅ | shift=45.5 cell=44.1 |
| right wing folds toward the body | ✅ | shift=45.5 cell=44.1 |
| fold brings L1 and R1 closer | ✅ | open gap=200.5 fold gap=109.5 |
| fold keeps the cells readable (no full overlap) | ✅ | L1 right=430.3 R1 left=515.7 |
| fold workspace appears with six mirror pairs | ✅ | hidden=false display=block pairs=6 |
| every folded pair states its sum | ✅ | = ? \| = ? \| = ? \| = ? \| = ? \| = ? |
| every pair holds exactly two editable slots | ✅ | [["L1","R1"],["L2","R2"],["L3","R3"],["L4","R4"],["L5","R5"],["L6","R6"]] |
| the twelve slots cover every cell exactly once | ✅ | L1,R1,L2,R2,L3,R3,L4,R4,L5,R5,L6,R6 |
| each pair links a left cell to its mirror | ✅ | [["L1","R1"],["L2","R2"],["L3","R3"],["L4","R4"],["L5","R5"],["L6","R6"]] |
| the pair workspace sits below the butterfly, never over its body | ✅ | stripTop=419.4 boardBottom=409.4 |
| the first fold explains the pairing | ✅ | The butterfly folds along its body, so the two wings meet: left and right at the same spot |
| dismissing the explanation remembers the choice | ✅ | {"hidden":true,"stored":"1"} |
| the explanation does not return on later folds | ✅ | hidden=true |
| the explanation can be recalled on demand | ✅ | hidden=false |
| clicking a folded slot selects that cell | ✅ | L1 |
| the board marks the same cell as selected | ✅ | ["L1"] |
| the board marks the mirror partner | ✅ | ["R1"] |
| the folded slot shows as active | ✅ | fold-slot active |
| a digit entered on a folded slot fills the cell | ✅ | value=5 |
| the folded slot shows the entered digit | ✅ | Left5 |
| undo works from the folded workspace | ✅ | value=null |
| notes can be made from a folded slot | ✅ | [3] |
| the folded slot mirrors the note | ✅ | Left3 |
| erase works from the folded workspace | ✅ | notes=0 |
| a clue slot cannot be overwritten | ✅ | value=3 clue=3 |
| fold view flag set | ✅ | fold |
| switching view keeps every entry | ✅ |  |
| switching view keeps every clue | ✅ |  |
| switching view keeps the puzzle id | ✅ | shape-shift-easy-2026-12-09 |
| clicking folded L1 selects L1 | ✅ | L1 |
| clicking folded R1 selects R1 | ✅ | R1 |
| clicking opened L1 selects L1 | ✅ | L1 |
| open position differs from folded position | ✅ | open=372.8 fold=418.2 |
| fold strip is hidden while open | ✅ | hidden=true display=none |
| the broken pair reads as bad while folded | ✅ | bad,ok,ok,ok,ok,ok |
| the intact pairs read as good while folded | ✅ | bad,ok,ok,ok,ok,ok |
| a wrong entry stays wrong through the view switch | ✅ | conflicts=3/3 |
| view switch never completes a wrong board | ✅ |  |

## layout/mini-1000x520 — 17/17

| check | result | detail |
| --- | --- | --- |
| no horizontal overflow | ✅ | doc=1000 body=1000 window=1000 |
| content reachable (fits or scrolls) | ✅ | fits=false scrolledTo=26 scrollHeight=546 clientHeight=520 |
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
| difficulty option easy hittable | ✅ | ok |
| difficulty option medium hittable | ✅ | ok |
| difficulty option hard hittable | ✅ | ok |
| difficulty option hell hittable | ✅ | ok |

## viewport/1000x520 — 1/1

| check | result | detail |
| --- | --- | --- |
| no page errors | ✅ |  |

## layout/phone-390x844 — 17/17

| check | result | detail |
| --- | --- | --- |
| no horizontal overflow | ✅ | doc=390 body=390 window=390 |
| content reachable (fits or scrolls) | ✅ | fits=false scrolledTo=134 scrollHeight=978 clientHeight=844 |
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
| difficulty option easy hittable | ✅ | ok |
| difficulty option medium hittable | ✅ | ok |
| difficulty option hard hittable | ✅ | ok |
| difficulty option hell hittable | ✅ | ok |

## viewport/390x844 — 2/2

| check | result | detail |
| --- | --- | --- |
| no page errors | ✅ |  |
| no page errors | ✅ |  |

## layout/phone-360x800 — 17/17

| check | result | detail |
| --- | --- | --- |
| no horizontal overflow | ✅ | doc=360 body=360 window=360 |
| content reachable (fits or scrolls) | ✅ | fits=false scrolledTo=161 scrollHeight=961 clientHeight=800 |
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
| difficulty option easy hittable | ✅ | ok |
| difficulty option medium hittable | ✅ | ok |
| difficulty option hard hittable | ✅ | ok |
| difficulty option hell hittable | ✅ | ok |

## viewport/360x800 — 1/1

| check | result | detail |
| --- | --- | --- |
| no page errors | ✅ |  |

## fold/desktop-1440x900 — 38/38

| check | result | detail |
| --- | --- | --- |
| left wing folds toward the body | ✅ | shift=45.8 cell=71.9 |
| right wing folds toward the body | ✅ | shift=45.8 cell=71.9 |
| fold brings L1 and R1 closer | ✅ | open gap=327.0 fold gap=235.5 |
| fold keeps the cells readable (no full overlap) | ✅ | L1 right=460.2 R1 left=643.8 |
| fold workspace appears with six mirror pairs | ✅ | hidden=false display=block pairs=6 |
| every folded pair states its sum | ✅ | = ? \| = ? \| = ? \| = ? \| = ? \| = ? |
| every pair holds exactly two editable slots | ✅ | [["L1","R1"],["L2","R2"],["L3","R3"],["L4","R4"],["L5","R5"],["L6","R6"]] |
| the twelve slots cover every cell exactly once | ✅ | L1,R1,L2,R2,L3,R3,L4,R4,L5,R5,L6,R6 |
| each pair links a left cell to its mirror | ✅ | [["L1","R1"],["L2","R2"],["L3","R3"],["L4","R4"],["L5","R5"],["L6","R6"]] |
| the pair workspace sits below the butterfly, never over its body | ✅ | stripTop=722.8 boardBottom=712.8 |
| the first fold explains the pairing | ✅ | The butterfly folds along its body, so the two wings meet: left and right at the same spot |
| dismissing the explanation remembers the choice | ✅ | {"hidden":true,"stored":"1"} |
| the explanation does not return on later folds | ✅ | hidden=true |
| the explanation can be recalled on demand | ✅ | hidden=false |
| clicking a folded slot selects that cell | ✅ | L1 |
| the board marks the same cell as selected | ✅ | ["L1"] |
| the board marks the mirror partner | ✅ | ["R1"] |
| the folded slot shows as active | ✅ | fold-slot active |
| a digit entered on a folded slot fills the cell | ✅ | value=5 |
| the folded slot shows the entered digit | ✅ | Left5 |
| undo works from the folded workspace | ✅ | value=null |
| notes can be made from a folded slot | ✅ | [3] |
| the folded slot mirrors the note | ✅ | Left3 |
| erase works from the folded workspace | ✅ | notes=0 |
| a clue slot cannot be overwritten | ✅ | value=3 clue=3 |
| fold view flag set | ✅ | fold |
| switching view keeps every entry | ✅ |  |
| switching view keeps every clue | ✅ |  |
| switching view keeps the puzzle id | ✅ | shape-shift-easy-2026-12-09 |
| clicking folded L1 selects L1 | ✅ | L1 |
| clicking folded R1 selects R1 | ✅ | R1 |
| clicking opened L1 selects L1 | ✅ | L1 |
| open position differs from folded position | ✅ | open=388.5 fold=434.3 |
| fold strip is hidden while open | ✅ | hidden=true display=none |
| the broken pair reads as bad while folded | ✅ | bad,ok,ok,ok,ok,ok |
| the intact pairs read as good while folded | ✅ | bad,ok,ok,ok,ok,ok |
| a wrong entry stays wrong through the view switch | ✅ | conflicts=3/3 |
| view switch never completes a wrong board | ✅ |  |

## interaction — 13/13

| check | result | detail |
| --- | --- | --- |
| given cell rejects input | ✅ | L2 stays 3 |
| entry then undo restores the cell | ✅ | L1: 1 -> null |
| notes toggle and appear | ✅ | notes add / remove |
| erase clears value and notes | ✅ | cleared |
| restart returns to the clues and drops history | ✅ | clues only |
| number pad button enters a digit | ✅ | entered 4 |
| hint only ever offers a correct digit | ✅ | hints matched the solution |
| reload restores the saved position | ✅ | L1=1 survived |
| correct completion is detected | ✅ | recorded 2026-12-09\|easy |
| folded pairs all read 7 once solved | ✅ | all six pairs = 7 |
| a wrong full board is not reported complete | ✅ | filled=12 conflicts=3 |
| history is per date and is not overwritten | ✅ | 2026-12-09\|easy, 2026-12-08\|easy |
| same date always loads the same puzzle | ✅ | shape-shift-easy-2026-12-09, and 2026-12-08 -> shape-shift-easy-2026-12-08 |

## fold/phone-390x844 — 38/38

| check | result | detail |
| --- | --- | --- |
| left wing folds toward the body | ✅ | shift=17.0 cell=26.7 |
| right wing folds toward the body | ✅ | shift=17.0 cell=26.7 |
| fold brings L1 and R1 closer | ✅ | open gap=121.4 fold gap=87.4 |
| fold keeps the cells readable (no full overlap) | ✅ | L1 right=160.9 R1 left=229.1 |
| fold workspace appears with six mirror pairs | ✅ | hidden=false display=block pairs=6 |
| every folded pair states its sum | ✅ | = ? \| = ? \| = ? \| = ? \| = ? \| = ? |
| every pair holds exactly two editable slots | ✅ | [["L1","R1"],["L2","R2"],["L3","R3"],["L4","R4"],["L5","R5"],["L6","R6"]] |
| the twelve slots cover every cell exactly once | ✅ | L1,R1,L2,R2,L3,R3,L4,R4,L5,R5,L6,R6 |
| each pair links a left cell to its mirror | ✅ | [["L1","R1"],["L2","R2"],["L3","R3"],["L4","R4"],["L5","R5"],["L6","R6"]] |
| the pair workspace sits below the butterfly, never over its body | ✅ | stripTop=552.5 boardBottom=542.5 |
| the first fold explains the pairing | ✅ | The butterfly folds along its body, so the two wings meet: left and right at the same spot |
| dismissing the explanation remembers the choice | ✅ | {"hidden":true,"stored":"1"} |
| the explanation does not return on later folds | ✅ | hidden=true |
| the explanation can be recalled on demand | ✅ | hidden=false |
| clicking a folded slot selects that cell | ✅ | L1 |
| the board marks the same cell as selected | ✅ | ["L1"] |
| the board marks the mirror partner | ✅ | ["R1"] |
| the folded slot shows as active | ✅ | fold-slot active |
| a digit entered on a folded slot fills the cell | ✅ | value=5 |
| the folded slot shows the entered digit | ✅ | Left5 |
| undo works from the folded workspace | ✅ | value=null |
| notes can be made from a folded slot | ✅ | [3] |
| the folded slot mirrors the note | ✅ | Left3 |
| erase works from the folded workspace | ✅ | notes=0 |
| a clue slot cannot be overwritten | ✅ | value=3 clue=3 |
| fold view flag set | ✅ | fold |
| switching view keeps every entry | ✅ |  |
| switching view keeps every clue | ✅ |  |
| switching view keeps the puzzle id | ✅ | shape-shift-easy-2026-12-09 |
| clicking folded L1 selects L1 | ✅ | L1 |
| clicking folded R1 selects R1 | ✅ | R1 |
| clicking opened L1 selects L1 | ✅ | L1 |
| open position differs from folded position | ✅ | open=134.3 fold=151.3 |
| fold strip is hidden while open | ✅ | hidden=true display=none |
| the broken pair reads as bad while folded | ✅ | bad,ok,ok,ok,ok,ok |
| the intact pairs read as good while folded | ✅ | bad,ok,ok,ok,ok,ok |
| a wrong entry stays wrong through the view switch | ✅ | conflicts=3/3 |
| view switch never completes a wrong board | ✅ |  |

## player — 8/8

| check | result | detail |
| --- | --- | --- |
| heading is Shape Shift / Butterfly / Easy | ✅ | Shape Shift Butterfly · Easy |
| normal play shows today on the Asia/Tokyo calendar | ✅ | shown=2026-12-09 tokyo=2026-12-09 |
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

## difficulty — 7/7

| check | result | detail |
| --- | --- | --- |
| the bar offers Easy, Medium, Hard and Hell in that order | ✅ | ["easy","medium","hard","hell"] |
| Easy is the selected level of the four | ✅ | active=[true,false,false,false] pressed=["true","false","false","false"] |
| the three future levels are disabled, not hidden | ✅ | disabled=[false,true,true,true] aria=[null,"true","true","true"] |
| only Easy is presented as available; the rest read as coming soon | ✅ | ["Easy","Medium Soon","Hard Soon","Hell Soon"] |
| clicking a future level changes nothing at all | ✅ | medium / hard / hell are inert |
| the direct switch entry point refuses an unplayable level too | ✅ | setDifficulty is gated on playable |
| Easy keeps its own namespace and the play controls still work | ✅ | shapeshift-easy:save |

## debug-mode — 4/4

| check | result | detail |
| --- | --- | --- |
| debug bar appears only with ?debug=1 | ✅ | class=true bar=true |
| debug info carries the puzzle id and rule version | ✅ | shape-shift-easy-2026-12-09 · rule shape-shift-easy-rules-v3 · 4 clues |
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

## reduced-motion — 3/3

| check | result | detail |
| --- | --- | --- |
| fold still applies without animation | ✅ | open=372.8 fold=418.2 |
| transitions are suppressed | ✅ | transition-duration=0.000001s |
| the pair workspace does not animate | ✅ | animation-duration=0.000001s |

