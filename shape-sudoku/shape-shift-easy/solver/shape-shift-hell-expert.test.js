'use strict';

/**
 * Reproducible assertions for the Shape Shift - Hell Expert rule system (round 10 final).
 *
 * These tests freeze the mathematical conclusions the twenty-eight-cell butterfly depends on. Hell
 * Expert is NOT the twenty-four-cell Hell board with clues removed: the wing is fourteen cells, the
 * value domain is 1..14, the fold constant is 15, the wing is three CHAINED bands - a five-cell
 * upper band, a SIX-cell middle band and a five-cell lower band sharing their end cells (L5 / L10) -
 * and, on top of the intra-wing bands, the board carries two CROSS-WING veins that cross the body and
 * share their inner cells (L7 L8). Every count below is measured on THIS geometry.
 *
 * The full 14! left-wing space is 87178291200, so there is no exhaustive scan: the no-band space is
 * a closed form, and completeness of the rule space is checked by re-counting the cached 5670
 * solution list directly.
 *
 * Run with:  node --test shape-sudoku/shape-shift-easy/solver/shape-shift-hell-expert.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const S = require('./shape-shift-hell-expert.js');
const L = require('./logic-solver.js');

/* ----------------------------- geometry ----------------------------- */

test('canvas is the locked 9x7 logical grid and the value domain is 1..14', () => {
  assert.equal(S.MODEL_ID, 'shape-shift-hell-expert');
  assert.equal(S.DIFFICULTY, 'hell-expert');
  assert.deepEqual(S.CANVAS, { rows: 7, cols: 9 });
  assert.equal(S.FOLD_SUM, 15);
  assert.deepEqual(S.WING_VALUES, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
});

test('there are exactly 28 fillable cells: 14 left + 14 right, and 7 body decorations', () => {
  assert.equal(S.LEFT_IDS.length, 14);
  assert.equal(S.RIGHT_IDS.length, 14);
  assert.equal(S.CELL_IDS.length, 28);
  assert.equal(S.BODY_IDS.length, 7);
  assert.deepEqual(S.LEFT_IDS, ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'L8', 'L9', 'L10', 'L11', 'L12', 'L13', 'L14']);
  assert.deepEqual(S.RIGHT_IDS, ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'R10', 'R11', 'R12', 'R13', 'R14']);
});

test('the locked coordinates are exactly the twenty-eight-cell butterfly of the design input', () => {
  const at = (id) => {
    const cell = S.CELLS.find((c) => c.id === id);
    return [cell.row, cell.col];
  };
  assert.deepEqual(at('L1'), [1, 3]);
  assert.deepEqual(at('L2'), [1, 4]);
  assert.deepEqual(at('L5'), [3, 1]);
  assert.deepEqual(at('L6'), [3, 2]);
  assert.deepEqual(at('L7'), [4, 1]);
  assert.deepEqual(at('L8'), [4, 2]);
  assert.deepEqual(at('L9'), [5, 1]);
  assert.deepEqual(at('L10'), [5, 2]);
  assert.deepEqual(at('L14'), [7, 4]);
  assert.deepEqual(at('R1'), [1, 7]);
  assert.deepEqual(at('R9'), [5, 9]);
  assert.deepEqual(at('R14'), [7, 6]);
  for (let row = 1; row <= 7; row += 1) assert.deepEqual(at(`B${row}`), [row, 5]);
});

test('every right cell is the mirror of its left partner across the centre column', () => {
  for (const [l, r] of S.MIRROR_PAIRS) {
    const lc = S.CELLS.find((c) => c.id === l);
    const rc = S.CELLS.find((c) => c.id === r);
    assert.equal(rc.row, lc.row, `${l}<->${r} share a row`);
    assert.equal(rc.col, 10 - lc.col, `${l}<->${r} reflect across column 5.5`);
  }
});

test('the silhouette is butterfly-like: every row has two left and two right cells flanking the body', () => {
  for (let row = 1; row <= 7; row += 1) {
    const left = S.CELLS.filter((c) => c.wing === 'left' && c.row === row);
    const right = S.CELLS.filter((c) => c.wing === 'right' && c.row === row);
    const body = S.CELLS.filter((c) => c.wing === 'body' && c.row === row);
    assert.equal(left.length, 2, `row ${row} has two left-wing cells`);
    assert.equal(right.length, 2, `row ${row} has two right-wing cells`);
    assert.equal(body.length, 1, `row ${row} has one body cell`);
    assert.ok(Math.max(...left.map((c) => c.col)) < 5, `row ${row} left cells are left of centre`);
    assert.ok(Math.min(...right.map((c) => c.col)) > 5, `row ${row} right cells are right of centre`);
  }
  const widest = S.CELLS.filter((c) => c.role === 'cell').map((c) => Math.abs(c.col - 5));
  assert.equal(Math.max(...widest), 4);
});

/* ------------------------------- rules ------------------------------- */

test('Rule B folds the right wing as R_i = 15 - L_i', () => {
  const board = S.boardFromLeftWing([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  assert.equal(board.R1, 14);
  assert.equal(board.R2, 13);
  assert.equal(board.R14, 1);
  for (const [l, r] of S.MIRROR_PAIRS) assert.equal(board[l] + board[r], 15);
});

test('Rule A rejects a wing that repeats or omits a value', () => {
  const good = S.boardFromLeftWing([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  assert.equal(S.ruleA(good), true);
  assert.equal(S.ruleA({ ...good, L1: 2 }), false);
});

test('strict monotonicity is direction-neutral and rejects equal neighbours', () => {
  assert.equal(S.strictlyMonotonic([1, 2, 3, 4]), true);
  assert.equal(S.strictlyMonotonic([4, 3, 2, 1]), true);
  assert.equal(S.strictlyMonotonic([1, 3, 2, 4]), false);
  assert.equal(S.strictlyMonotonic([2, 2, 3, 4]), false);
  assert.equal(S.strictlyMonotonic([4, null]), false);
});

test('the three bands per wing are 5 / 6 / 5 and chained through the shared cells L5 / L10', () => {
  const veins = S.VEINS;
  assert.equal(veins.length, 6);
  assert.deepEqual(veins.map((v) => v.id).sort(), ['V-LL', 'V-LM', 'V-LU', 'V-RL', 'V-RM', 'V-RU']);
  assert.deepEqual(veins.filter((v) => v.wing === 'left').map((v) => v.cells), [
    ['L1', 'L2', 'L3', 'L4', 'L5'],
    ['L5', 'L6', 'L7', 'L8', 'L9', 'L10'],
    ['L10', 'L11', 'L12', 'L13', 'L14'],
  ]);
  assert.deepEqual(veins.filter((v) => v.wing === 'right').map((v) => v.cells), [
    ['R1', 'R2', 'R3', 'R4', 'R5'],
    ['R5', 'R6', 'R7', 'R8', 'R9', 'R10'],
    ['R10', 'R11', 'R12', 'R13', 'R14'],
  ]);
});

test('the two cross-wing veins cross the body and share their inner cells L7 L8 / R7 R8', () => {
  assert.equal(S.CROSS_VEINS.length, 2);
  const byId = Object.fromEntries(S.CROSS_VEINS.map((v) => [v.id, v]));
  assert.deepEqual(byId['X-U'].left, ['L6', 'L7', 'L8']);
  assert.deepEqual(byId['X-U'].right, ['R6', 'R7', 'R8']);
  assert.deepEqual(byId['X-L'].left, ['L7', 'L8', 'L9']);
  assert.deepEqual(byId['X-L'].right, ['R7', 'R8', 'R9']);
  // The ordered path runs out along the left wing and back along the right; the right cells are
  // written in reverse so the path is contiguous across the body.
  assert.deepEqual(byId['X-U'].cells, ['L6', 'L7', 'L8', 'R8', 'R7', 'R6']);
  assert.deepEqual(byId['X-L'].cells, ['L7', 'L8', 'L9', 'R9', 'R8', 'R7']);
  // Every cross vein is effective (at least three cells), so it is a real constraint.
  assert.equal(S.effectiveCrossVeins().length, 2);
  assert.deepEqual(S.decorativeCrossVeins(), []);
});

test('every band is at least five cells, so there are no decorative veins and all six constrain', () => {
  for (const vein of S.VEINS) assert.ok(vein.cells.length >= 5, `${vein.id} is an effective band`);
  assert.equal(S.effectiveVeins().length, 6);
  assert.deepEqual(S.decorativeVeins(), []);
});

/* ----------------------------- solution space ----------------------------- */

test('adding Rule C to the chained bands leaves exactly 149864 band-monotone left wings', () => {
  assert.equal(S.bandLefts().length, 149864);
});

test('adding the cross veins leaves exactly 5670 solutions (one board per left wing)', () => {
  assert.equal(S.solutionLefts().length, 5670);
  assert.equal(S.allSolutions().length, 5670);
});

test('every one of the 5670 solutions satisfies A, B, C and D', () => {
  for (const board of S.allSolutions()) {
    assert.equal(S.isValidSolution(board), true, 'board is valid');
  }
});

test('every enumerated left wing is a permutation of 1..14 with monotone bands AND both cross veins', () => {
  for (const left of S.solutionLefts()) {
    assert.equal(new Set(left).size, 14, 'left wing repeats a value');
    for (const rib of [[0, 1, 2, 3, 4], [4, 5, 6, 7, 8, 9], [9, 10, 11, 12, 13]]) {
      assert.equal(S.strictlyMonotonic(rib.map((i) => left[i])), true, `band ${rib.join(',')} is monotone`);
    }
    const board = S.boardFromLeftWing(left);
    assert.equal(S.ruleDAll(board), true, 'both cross veins are monotone');
  }
});

test('a complete board that keeps the bands but breaks a cross vein is rejected', () => {
  // Search for a band-monotone left wing that fails a cross vein, then confirm the full validator
  // rejects it even though A, B and C all hold on the rebuilt board.
  const broken = S.bandLefts().find((left) => {
    const board = S.boardFromLeftWing(left);
    return S.ruleA(board) && S.ruleB(board) && S.ruleCAll(board) && !S.ruleDAll(board);
  });
  assert.ok(broken, 'the band space is strictly larger than the solution space');
  const board = S.boardFromLeftWing(broken);
  assert.equal(S.ruleA(board), true);
  assert.equal(S.ruleB(board), true);
  assert.equal(S.ruleCAll(board), true);
  assert.equal(S.ruleDAll(board), false);
  assert.equal(S.isValidSolution(board), false);
});

/* --------- rule-subset spaces + independent cross-check (bounded) --------- */

test('the rule-subset spaces have the sizes dual necessity depends on', () => {
  assert.equal(S.countSolutions({}), 5670, 'A+B+C+D = 5670');
  assert.equal(S.countSolutionsNoCross({}), 149864, 'A+B+C = 149864 (cross veins dropped)');
  assert.equal(S.countSolutionsNoVeins({}), 87178291200, 'A+B = 14! (all veins dropped)');
  // The no-fold space is (left wings) x (right wings) coupled by the cross veins, so it does not
  // factorise; the counter is asked only "at least two?", and stops at 2.
  assert.ok(S.countSolutionsNoFolds({}) >= 2, 'A+C+D alone admits many boards (fold unnecessary)');
});

test('the tuple-constraint counter agrees with a direct re-count of the solution list', () => {
  const cases = [
    {},
    { L1: 1 },
    { L1: 1, L3: 3, L5: 5 },
    { L1: 1, L3: 3, L5: 5, L7: 7, L9: 9, L11: 11, L13: 13 },
    { L1: 1, L6: 6, R2: 13 },
    { L2: 3, L5: 7, L8: 4 },
  ];
  for (const givens of cases) {
    assert.equal(S.countSolutions(givens), S.solve(givens).length,
      `fast count matches the board re-count for ${JSON.stringify(givens)}`);
  }
  assert.equal(S.solve({}).length, 5670, 'the empty clue set admits every solution');
});

test('the closed-form no-vein count factorises as free!', () => {
  assert.equal(S.countSolutionsNoVeins({ L1: 1 }), 6227020800, 'one clue leaves 13! arrangements');
  assert.equal(S.countSolutionsNoVeins({ L1: 1, R1: 14 }), 6227020800, 'a consistent mirror clue pins the same position once');
  assert.equal(S.countSolutionsNoVeins({ L1: 1, L6: 6, R2: 13 }), 39916800, 'three clues leave 11! arrangements');
});

/* ----------------------------- uniqueness ----------------------------- */

test('on this board a handful of clues is nowhere near unique', () => {
  assert.equal(S.countSolutions({ L1: 1 }), S.solve({ L1: 1 }).length);
  assert.ok(S.countSolutions({ L1: 1 }) > 1);
});

/* --------------------- legality and puzzle validation --------------------- */

test('isLegalClues rejects out-of-range values and unknown cells', () => {
  assert.equal(S.isLegalClues({ L1: 15 }), false);
  assert.equal(S.isLegalClues({ Z9: 1 }), false);
  assert.equal(S.isLegalClues({ L1: 1, L2: 1 }), false); // duplicate inside one wing
  assert.equal(S.isLegalClues({ L1: 1, R1: 7 }), false); // mirror pair that is not 15
  assert.equal(S.isLegalClues({ L1: 1, R1: 14 }), true);
});

/* --------------------------- dual-necessity gate --------------------------- */

test('the dual-necessity gate rejects the empty clue set without walking the rule-subset spaces', () => {
  const gate = S.dualNecessity({}, { limit: 2 });
  assert.equal(gate.full, 2, 'the full count stops at the second solution');
  assert.equal(gate.unique, false);
  assert.equal(gate.pass, false);
  // `full` cannot be one here, so the dear rule-subset counts are not entered at all.
  assert.equal(gate.noFolds, null);
  assert.equal(gate.noCross, null);
});

test('a generated Hell Expert puzzle passes the full gate and needs Rule D', () => {
  const G = require('../generator/shape-shift-generator.js');
  const puzzle = G.generatePuzzle(3, { difficulty: 'hell-expert' });
  assert.ok(puzzle, 'a puzzle is produced');
  assert.equal(puzzle.unique, true);
  assert.equal(puzzle.gate.pass, true);
  assert.ok(puzzle.gate.foldsNecessary, 'the fold rule is necessary');
  assert.ok(puzzle.gate.veinsNecessary, 'the vein rule is necessary');
  assert.ok(puzzle.gate.crossNecessary, 'the cross-wing veins are necessary');
  assert.equal(puzzle.logic.solved, true, 'solvable by pure logic');
  assert.equal(puzzle.logic.usedRuleD, true, 'the advanced solver needs Rule D');
  // The BASIC solver (A/B/C only) cannot finish it - that is the expert discriminator.
  const basic = L.logicSolve(puzzle.givens, S, { useCrossVeins: false });
  assert.equal(basic.solved, false, 'A/B/C alone cannot solve a Hell expert board');
  assert.ok(!basic.usedRuleD, 'the basic run never records a Rule-D step');
});

/* ------------------- rule-preserving symmetries & canonical form ------------------- */

test('the geometric symmetry group is exactly identity and mirror (the half-turn is not a symmetry)', () => {
  const ids = S.geometricSymmetries().map((g) => g.id).sort();
  assert.deepEqual(ids, ['identity', 'mirror']);
});

test('every enumerated geometric symmetry maps the whole solution set onto itself', () => {
  const solutionKeys = new Set(S.allSolutions().map((b) => S.serializeGivens(b)));
  for (const g of S.geometricSymmetries()) {
    for (const key of solutionKeys) {
      const board = Object.fromEntries(key.split(',').map((p) => p.split('=').map((x, i) => (i ? Number(x) : x))));
      const moved = {};
      for (const id of S.CELL_IDS) moved[g.imageOf[id]] = board[id];
      assert.ok(solutionKeys.has(S.serializeGivens(moved)), `${g.id} preserves ${key}`);
    }
  }
});

test('the full rule-preserving symmetry group has order 4 and preserves legality', () => {
  const transforms = S.symmetryTransforms();
  assert.equal(transforms.length, 4);
  const givens = { L1: 1, L3: 3, L5: 5, L7: 7, L9: 9, L11: 11, L13: 13 };
  assert.equal(S.isLegalClues(givens), true);
  for (const t of transforms) {
    const moved = S.applySymmetry(givens, t);
    assert.equal(S.isLegalClues(moved), true, `${t.id} keeps clues legal`);
    assert.equal(S.serializeGivens(moved).split(',').length, 7, `${t.id} keeps the clue count`);
  }
});

test('the complement relabelling is the fold sum minus the value', () => {
  const complement = S.VALUE_RELABELINGS.find((r) => r.id === 'complement');
  assert.ok(complement, 'the complement relabelling exists');
  for (const v of S.WING_VALUES) assert.equal(complement.value(v), 15 - v);
});

test('a mirror image is not counted as a new puzzle: equal canonical signatures collapse it', () => {
  const givens = { L2: 4, L5: 1, R3: 6 };
  const mirrored = S.applySymmetry(givens, S.symmetryTransforms().find((t) => t.id === 'mirror+identity'));
  assert.notEqual(S.serializeGivens(givens), S.serializeGivens(mirrored), 'the two clue sets differ as text');
  assert.equal(S.canonicalSignature(givens), S.canonicalSignature(mirrored), 'yet they are one puzzle');
  assert.equal(S.equivalenceKind(givens, mirrored), 'mirror+identity');
});
