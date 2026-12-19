'use strict';

/**
 * Reproducible assertions for the Shape Shift - Hell rule system (round 10).
 *
 * These tests freeze the mathematical conclusions the twenty-four-cell butterfly depends on. They
 * exist because Hell is NOT the Hard 10-cell rule set on a bigger grid: the wing is twelve cells,
 * the value domain is 1..12, the fold constant is 13, and the wing is three CHAINED bands - a
 * five-cell upper band, a four-cell middle band and a five-cell lower band - that share their end
 * cells (L5 / L8). Every count below is measured on THIS geometry, not carried over from Hard.
 *
 * The full 12! left-wing space is 479001600, so unlike the Hard tests there is no exhaustive scan
 * here: the no-vein space is a closed form, and completeness of the rule space is checked by
 * re-counting the cached 17424-solution list directly rather than by enumerating 12!.
 *
 * Run with:  node --test shape-sudoku/shape-shift-easy/solver/shape-shift-hell.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const S = require('./shape-shift-hell.js');

/* ----------------------------- geometry ----------------------------- */

test('canvas is the locked 9x6 logical grid and the value domain is 1..12', () => {
  assert.equal(S.MODEL_ID, 'shape-shift-hell');
  assert.equal(S.DIFFICULTY, 'hell');
  assert.deepEqual(S.CANVAS, { rows: 6, cols: 9 });
  assert.equal(S.FOLD_SUM, 13);
  assert.deepEqual(S.WING_VALUES, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
});

test('there are exactly 24 fillable cells: 12 left + 12 right, and 6 body decorations', () => {
  assert.equal(S.LEFT_IDS.length, 12);
  assert.equal(S.RIGHT_IDS.length, 12);
  assert.equal(S.CELL_IDS.length, 24);
  assert.equal(S.BODY_IDS.length, 6);
  assert.deepEqual(S.LEFT_IDS, ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'L8', 'L9', 'L10', 'L11', 'L12']);
  assert.deepEqual(S.RIGHT_IDS, ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'R10', 'R11', 'R12']);
});

test('the locked coordinates are exactly the twenty-four-cell butterfly of the design input', () => {
  const at = (id) => {
    const cell = S.CELLS.find((c) => c.id === id);
    return [cell.row, cell.col];
  };
  assert.deepEqual(at('L1'), [1, 3]);
  assert.deepEqual(at('L2'), [1, 4]);
  assert.deepEqual(at('L3'), [2, 2]);
  assert.deepEqual(at('L4'), [2, 3]);
  assert.deepEqual(at('L5'), [3, 1]);
  assert.deepEqual(at('L6'), [3, 2]);
  assert.deepEqual(at('L7'), [4, 1]);
  assert.deepEqual(at('L8'), [4, 2]);
  assert.deepEqual(at('L9'), [5, 2]);
  assert.deepEqual(at('L10'), [5, 3]);
  assert.deepEqual(at('L11'), [6, 3]);
  assert.deepEqual(at('L12'), [6, 4]);
  assert.deepEqual(at('R1'), [1, 7]);
  assert.deepEqual(at('R5'), [3, 9]);
  assert.deepEqual(at('R12'), [6, 6]);
  for (let row = 1; row <= 6; row += 1) assert.deepEqual(at(`B${row}`), [row, 5]);
});

test('every right cell is the mirror of its left partner across the centre column', () => {
  for (const [l, r] of S.MIRROR_PAIRS) {
    const lc = S.CELLS.find((c) => c.id === l);
    const rc = S.CELLS.find((c) => c.id === r);
    assert.equal(rc.row, lc.row, `${l}<->${r} share a row`);
    assert.equal(rc.col, 10 - lc.col, `${l}<->${r} reflect across column 5.5`);
  }
});

test('the silhouette is butterfly-like: every row has a left and a right cell flanking the body', () => {
  for (let row = 1; row <= 6; row += 1) {
    const left = S.CELLS.filter((c) => c.wing === 'left' && c.row === row);
    const right = S.CELLS.filter((c) => c.wing === 'right' && c.row === row);
    const body = S.CELLS.filter((c) => c.wing === 'body' && c.row === row);
    assert.equal(left.length, 2, `row ${row} has two left-wing cells`);
    assert.equal(right.length, 2, `row ${row} has two right-wing cells`);
    assert.equal(body.length, 1, `row ${row} has one body cell`);
    assert.ok(Math.min(...left.map((c) => c.col)) < 5, `row ${row} left cells are left of centre`);
    assert.ok(Math.max(...right.map((c) => c.col)) > 5, `row ${row} right cells are right of centre`);
  }
  // The wings reach the same outermost column as the Hard board, but over six rows instead of five.
  const widest = S.CELLS.filter((c) => c.role === 'cell').map((c) => Math.abs(c.col - 5));
  assert.equal(Math.max(...widest), 4);
});

/* ------------------------------- rules ------------------------------- */

test('Rule B folds the right wing as R_i = 13 - L_i', () => {
  const board = S.boardFromLeftWing([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.equal(board.R1, 12);
  assert.equal(board.R2, 11);
  assert.equal(board.R12, 1);
  for (const [l, r] of S.MIRROR_PAIRS) assert.equal(board[l] + board[r], 13);
});

test('Rule A rejects a wing that repeats or omits a value', () => {
  const good = S.boardFromLeftWing([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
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

test('the three bands per wing are 5 / 4 / 5 and chained through the shared cells L5 / L8', () => {
  const veins = S.VEINS;
  assert.equal(veins.length, 6);
  assert.deepEqual(veins.map((v) => v.id).sort(), ['V-LL', 'V-LM', 'V-LU', 'V-RL', 'V-RM', 'V-RU']);
  assert.deepEqual(veins.filter((v) => v.wing === 'left').map((v) => v.cells), [
    ['L1', 'L2', 'L3', 'L4', 'L5'],
    ['L5', 'L6', 'L7', 'L8'],
    ['L8', 'L9', 'L10', 'L11', 'L12'],
  ]);
  assert.deepEqual(veins.filter((v) => v.wing === 'right').map((v) => v.cells), [
    ['R1', 'R2', 'R3', 'R4', 'R5'],
    ['R5', 'R6', 'R7', 'R8'],
    ['R8', 'R9', 'R10', 'R11', 'R12'],
  ]);
});

test('every band is at least four cells, so there are no decorative veins and all six constrain', () => {
  for (const vein of S.VEINS) assert.ok(vein.cells.length >= 4, `${vein.id} is an effective band`);
  assert.equal(S.effectiveVeins().length, 6);
  assert.deepEqual(S.decorativeVeins(), []);
});

/* ----------------------------- solution space ----------------------------- */

test('adding Rule C to the chained bands leaves exactly 17424 solutions', () => {
  assert.equal(S.solutionLefts().length, 17424);
  assert.equal(S.allSolutions().length, 17424);
});

test('every one of the 17424 solutions satisfies A, B and C', () => {
  for (const board of S.allSolutions()) {
    assert.equal(S.isValidSolution(board), true, `board ${JSON.stringify(board)} is valid`);
  }
});

test('every enumerated left wing is a permutation of 1..12 with monotone ribs', () => {
  // The DFS enumerates by pruning on rib direction, so every emitted tuple must be a full
  // permutation whose three bands are each monotone. This checks the enumeration from the outside
  // without touching the 12! space.
  for (const left of S.solutionLefts()) {
    assert.equal(new Set(left).size, 12, 'left wing repeats a value');
    for (const rib of [[0, 1, 2, 3, 4], [4, 5, 6, 7], [7, 8, 9, 10, 11]]) {
      assert.equal(S.strictlyMonotonic(rib.map((i) => left[i])), true, `band ${rib.join(',')} is monotone`);
    }
  }
});

test('a complete board that breaks a band is rejected', () => {
  // Left wing [3,1,2,4,...] keeps A and B but band V-LU reads 3,1,2,4,5, which is not monotonic.
  const bad = S.boardFromLeftWing([3, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.equal(S.ruleA(bad), true);
  assert.equal(S.ruleB(bad), true);
  assert.equal(S.ruleCAll(bad), false);
  assert.equal(S.isValidSolution(bad), false);
  assert.equal(S.allSolutions().filter((b) => b.L1 === 3 && b.L2 === 1 && b.L3 === 2).length, 0);
});

/* --------- rule-subset spaces + independent cross-check (bounded) --------- */

test('the three rule-subset spaces have the sizes dual necessity depends on', () => {
  assert.equal(S.countSolutions({}), 17424, 'A+B+C = 17424');
  assert.equal(S.countSolutionsNoVeins({}), 479001600, 'A+B = 12! (bands dropped)');
  assert.equal(S.countSolutionsNoFolds({}), 303595776, 'A+C = 17424 x 17424 (fold dropped)');
});

test('the tuple-constraint counter agrees with a direct re-count of the solution list', () => {
  // `countSolutions` compares compact index/value tuples; `solve` rebuilds full boards and filters.
  // The two must agree on a spread of clue sets, which is how the fast path is pinned to the DFS
  // enumeration rather than trusted on its own.
  const cases = [
    {},
    { L1: 1 },
    { L1: 1, L3: 3, L5: 5 },
    { L1: 1, L3: 3, L5: 5, L7: 7, L9: 9, L11: 11 },
    { L1: 1, L6: 6, R2: 11 },
    { L2: 3, L5: 7, L8: 4 },
  ];
  for (const givens of cases) {
    assert.equal(S.countSolutions(givens), S.solve(givens).length,
      `fast count matches the board re-count for ${JSON.stringify(givens)}`);
  }
  assert.equal(S.solve({}).length, 17424, 'the empty clue set admits every solution');
});

test('the closed-form no-vein count factorises as free!', () => {
  // A+B only: every clue pins at most one left position, so the count is (12 - fixed)!.
  assert.equal(S.countSolutionsNoVeins({ L1: 1 }), 39916800, 'one clue leaves 11! = 39916800 arrangements');
  assert.equal(S.countSolutionsNoVeins({ L1: 1, R1: 12 }), 39916800, 'a consistent mirror clue pins the same position once');
  assert.equal(S.countSolutionsNoVeins({ L1: 1, L6: 6, R2: 11 }), 362880, 'three clues leave 9! = 362880 arrangements');
});

test('the factorised no-fold count is (left completions) x (right completions)', () => {
  assert.equal(S.countSolutionsNoFolds({}), 17424 * 17424, 'both wings free');
  assert.equal(S.countSolutionsNoFolds({ L1: 1 }), 3432 * 17424, 'one left clue narrows the left wing only');
  assert.equal(S.countSolutionsNoFolds({ L1: 1, R1: 12 }), 3432 * 3432, 'each wing is pinned to its own monotone runs');
});

/* ----------------------------- uniqueness ----------------------------- */

test('on this board a handful of clues is nowhere near unique', () => {
  assert.equal(S.countSolutions({ L1: 1 }), 3432);
});

/* --------------------- legality and puzzle validation --------------------- */

test('isLegalClues rejects out-of-range values and unknown cells', () => {
  assert.equal(S.isLegalClues({ L1: 13 }), false);
  assert.equal(S.isLegalClues({ Z9: 1 }), false);
  assert.equal(S.isLegalClues({ L1: 1, L2: 1 }), false); // duplicate inside one wing
  assert.equal(S.isLegalClues({ L1: 1, R1: 7 }), false); // mirror pair that is not 13
  assert.equal(S.isLegalClues({ L1: 1, R1: 12 }), true);
});

test('validatePuzzle reports legality, solution count and uniqueness', () => {
  const unique = S.validatePuzzle({ L1: 1, L3: 3, L5: 5, L7: 7, L9: 9, L11: 11 });
  assert.equal(unique.legal, true);
  assert.equal(unique.solutions, 1);
  assert.equal(unique.unique, true);
  assert.equal(unique.givenCount, 6);

  const wide = S.validatePuzzle({ L1: 1 });
  assert.equal(wide.legal, true);
  assert.ok(wide.solutions > 1);
  assert.equal(wide.unique, false);

  const illegal = S.validatePuzzle({ L1: 1, R1: 1 });
  assert.equal(illegal.legal, false);
  assert.equal(illegal.unique, false);
});

test('solve returns the single rule-valid completion consistent with a pinned clue set', () => {
  const board = S.boardFromLeftWing([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  const solved = S.solve({ L1: 1, L3: 3, L5: 5, L7: 7, L9: 9, L11: 11 });
  assert.equal(solved.length, 1);
  assert.deepEqual(solved[0], board);
});

/* --------------------------- dual-necessity gate --------------------------- */

test('the dual-necessity gate passes only when both rule families are actually needed', () => {
  // Measured on this geometry: full 1, fold dropped -> 17424, bands dropped -> 720 = 6!.
  const gate = S.dualNecessity({ L1: 1, L3: 3, L5: 5, L7: 7, L9: 9, L11: 11 });
  assert.equal(gate.full, 1);
  assert.equal(gate.noFolds, 17424);
  assert.equal(gate.noVeins, 720);
  assert.equal(gate.unique, true);
  assert.equal(gate.foldsNecessary, true);
  assert.equal(gate.veinsNecessary, true);
  assert.equal(gate.pass, true);
});

test('a clue set that A+B alone already pins fails the gate (bands not actually needed)', () => {
  const board = S.boardFromLeftWing([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  const givens = Object.fromEntries(S.LEFT_IDS.map((id) => [id, board[id]]));
  const gate = S.dualNecessity(givens);
  assert.equal(gate.full, 1);
  assert.equal(gate.noVeins, 1, 'A+B alone is already unique');
  assert.equal(gate.pass, false, 'gate rejects it');
});

test('a clue set that leaves several full-rule solutions fails the gate on uniqueness', () => {
  const gate = S.dualNecessity({ L1: 1 });
  assert.equal(gate.full, 3432);
  assert.equal(gate.pass, false);
});

test('the empty clue set is far from unique and so cannot pass', () => {
  const gate = S.dualNecessity({});
  assert.equal(gate.full, 17424);
  assert.equal(gate.noFolds, 303595776);
  assert.equal(gate.noVeins, 479001600);
  assert.equal(gate.foldsNecessary, true);
  assert.equal(gate.veinsNecessary, true);
  assert.equal(gate.pass, false);
});

/* ------------------- rule-preserving symmetries & canonical form ------------------- */

test('the geometric symmetry group is exactly four cell permutations', () => {
  const ids = S.geometricSymmetries().map((g) => g.id).sort();
  assert.deepEqual(ids, ['identity', 'mirror', 'mirror+swapUL', 'swapUL']);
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

test('the full rule-preserving symmetry group has order 8 and preserves legality', () => {
  const transforms = S.symmetryTransforms();
  assert.equal(transforms.length, 8);
  const givens = { L1: 1, L3: 3, L5: 5, L7: 7, L9: 9, L11: 11 };
  assert.equal(S.isLegalClues(givens), true);
  for (const t of transforms) {
    const moved = S.applySymmetry(givens, t);
    assert.equal(S.isLegalClues(moved), true, `${t.id} keeps clues legal`);
    assert.equal(S.serializeGivens(moved).split(',').length, 6, `${t.id} keeps the clue count`);
  }
});

test('the complement relabelling is the fold sum minus the value', () => {
  const complement = S.VALUE_RELABELINGS.find((r) => r.id === 'complement');
  assert.ok(complement, 'the complement relabelling exists');
  for (const v of S.WING_VALUES) assert.equal(complement.value(v), 13 - v);
});

test('canonicalSignature is invariant under every symmetry and idempotent', () => {
  const givens = { L1: 1, L3: 3, L5: 5 };
  const canon = S.canonicalSignature(givens);
  for (const t of S.symmetryTransforms()) {
    assert.equal(S.canonicalSignature(S.applySymmetry(givens, t)), canon, `${t.id} has the same canonical form`);
  }
  const rebuilt = Object.fromEntries(canon.split(',').map((p) => p.split('=').map((x, i) => (i ? Number(x) : x))));
  assert.equal(S.canonicalSignature(rebuilt), canon, 'canonical form is a fixed point');
});

test('a mirror image is not counted as a new puzzle: equal canonical signatures collapse it', () => {
  const givens = { L2: 4, L5: 1, R3: 6 };
  const mirrored = S.applySymmetry(givens, S.symmetryTransforms().find((t) => t.id === 'mirror+identity'));
  assert.notEqual(S.serializeGivens(givens), S.serializeGivens(mirrored), 'the two clue sets differ as text');
  assert.equal(S.canonicalSignature(givens), S.canonicalSignature(mirrored), 'yet they are one puzzle');
  assert.equal(S.equivalenceKind(givens, mirrored), 'mirror+identity');
});
