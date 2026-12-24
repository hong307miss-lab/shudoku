# Shape Echo - Hell V2 mathematical validation

Rule version: `shape-echo-hell-regions-v2`  ·  generated 2026-12-24T17:15:31.565Z

## Geometry

- cells: 36 (6/petal)
- spine cells: 18 (slots 0,1,2)  ·  branch cells: 18
- min hex separation: 0.78 (closest P4S0 - P4S3)  ·  extent 3.05
- diameters: 6 / 6 / 6 cells  ·  regions: 6 / 6 / 6 / 6 / 6 / 6 cells
- region composition: 6 shared cells, 6 uncovered cells

## Terminal board (A/B/C/D)

- complete true · A true · B true · C true · D true
- every diameter is a full 1..6: true  ·  every region is a full 1..6: true
  - D1 [P0S2 P0S1 P0S0 P3S0 P3S1 P3S2] = 1,2,3,4,5,6
  - D2 [P1S2 P1S1 P1S0 P4S0 P4S1 P4S2] = 1,2,3,4,5,6
  - D3 [P2S2 P2S1 P2S0 P5S0 P5S1 P5S2] = 1,2,3,4,5,6
  - R1 [P0S1 P0S2 P0S3 P0S4 P0S5 P1S3] = 1,2,3,4,5,6
  - R2 [P1S1 P1S2 P1S3 P1S4 P1S5 P2S3] = 1,2,3,4,5,6
  - R3 [P2S1 P2S2 P2S3 P2S4 P2S5 P3S3] = 1,2,3,4,5,6
  - R4 [P3S1 P3S2 P3S3 P3S4 P3S5 P4S3] = 1,2,3,4,5,6
  - R5 [P4S1 P4S2 P4S3 P4S4 P4S5 P5S3] = 1,2,3,4,5,6
  - R6 [P5S1 P5S2 P5S3 P5S4 P5S5 P0S3] = 1,2,3,4,5,6

## Sample ladder (seed 20261225)

| rung | clues | unique | D-necessary | logic | layer | steps | D-steps | probes |
| --- | ---: | --- | --- | --- | --- | ---: | ---: | ---: |
| hell-3 | 7 | true | true | true | advanced | 163 | 14 | 17 |
| hell-2 | 13 | true | true | true | advanced | 129 | 13 | 17 |
| hell-1 | 18 | true | true | true | advanced | 102 | 4 | 17 |

## Old (shipped V1) geometry for comparison

- spine slots 0,1 · diameters 4 / 4 / 4 cells · min separation 0.76
