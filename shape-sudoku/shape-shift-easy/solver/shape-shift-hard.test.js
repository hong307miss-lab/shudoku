'use strict';

/**
 * Reproducible assertions for the Shape Shift - Hard rule system (round 9).
 *
 * These tests freeze the mathematical conclusions the twenty-cell butterfly depends on. They exist
 * because Hard is NOT the Medium 8-cell rule set on a bigger grid: the wing is ten cells, the value
 * domain is 1..10, the fold constant is 11, and the wing is three CHAINED four-cell bands that share
 * their end cells (L4 / L7). Every count below is measured on this geometry, not carried over from
 * Medium - the Medium spaces (280 / 8! / 280^2) are different numbers on a different board.
 *
 * Run with:  node --test shape-sudoku/shape-shift-easy/solver/shape-shift-hard.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const S = require('./shape-shift-hard.js');

/* ----------------------------- geometry ----------------------------- */

test('canvas is the locked 9x5 logical grid and the value domain is 1..10', () => {
  assert.deepEqual(S.CANVAS, { rows: 5, cols: 9 });
  assert.equal(S.FOLD_SUM, 11);
  assert.deepEqual(S.WING_VALUES, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('there are exactly 20 fillable cells: 10 left + 10 right, and 5 body decorations', () => {
  assert.equal(S.LEFT_IDS.length, 10);
  assert.equal(S.RIGHT_IDS.length, 10);
  assert.equal(S.CELL_IDS.length, 20);
  assert.equal(S.BODY_IDS.length, 5);
  assert.deepEqual(S.LEFT_IDS, ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'L8', 'L9', 'L10']);
  assert.deepEqual(S.RIGHT_IDS, ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'R10']);
});

test('the locked coordinates are exactly the twenty-cell butterfly of the design input', () => {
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
  assert.deepEqual(at('L7'), [4, 2]);
  assert.deepEqual(at('L8'), [4, 3]);
  assert.deepEqual(at('L9'), [5, 3]);
  assert.deepEqual(at('L10'), [5, 4]);
  assert.deepEqual(at('R1'), [1, 7]);
  assert.deepEqual(at('R2'), [1, 6]);
  assert.deepEqual(at('R3'), [2, 8]);
  assert.deepEqual(at('R4'), [2, 7]);
  assert.deepEqual(at('R5'), [3, 9]);
  assert.deepEqual(at('R6'), [3, 8]);
  assert.deepEqual(at('R7'), [4, 8]);
  assert.deepEqual(at('R8'), [4, 7]);
  assert.deepEqual(at('R9'), [5, 7]);
  assert.deepEqual(at('R10'), [5, 6]);
  for (let row = 1; row <= 5; row += 1) assert.deepEqual(at(`B${row}`), [row, 5]);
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
  for (let row = 1; row <= 5; row += 1) {
    const left = S.CELLS.filter((c) => c.wing === 'left' && c.row === row);
    const right = S.CELLS.filter((c) => c.wing === 'right' && c.row === row);
    const body = S.CELLS.filter((c) => c.wing === 'body' && c.row === row);
    assert.equal(left.length, 2, `row ${row} has two left-wing cells`);
    assert.equal(right.length, 2, `row ${row} has two right-wing cells`);
    assert.equal(body.length, 1, `row ${row} has one body cell`);
    assert.ok(Math.min(...left.map((c) => c.col)) < 5, `row ${row} left cells are left of centre`);
    assert.ok(Math.max(...right.map((c) => c.col)) > 5, `row ${row} right cells are right of centre`);
  }
  // The wings reach one column further out than the 16-cell board, so the silhouette is wider.
  const widest = S.CELLS.filter((c) => c.role === 'cell').map((c) => Math.abs(c.col - 5));
  assert.equal(Math.max(...widest), 4);
});

/* ------------------------------- rules ------------------------------- */

test('Rule B folds the right wing as R_i = 11 - L_i', () => {
  const board = S.boardFromLeftWing([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(board.R1, 10);
  assert.equal(board.R2, 9);
  assert.equal(board.R3, 8);
  assert.equal(board.R10, 1);
  for (const [l, r] of S.MIRROR_PAIRS) assert.equal(board[l] + board[r], 11);
});

test('Rule A rejects a wing that repeats or omits a value', () => {
  const good = S.boardFromLeftWing([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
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

test('the three bands per wing are four-cell and chained through the shared cells L4 / L7', () => {
  const veins = S.VEINS;
  assert.equal(veins.length, 6);
  assert.deepEqual(veins.map((v) => v.id).sort(), ['V-LA', 'V-LB', 'V-LC', 'V-RA', 'V-RB', 'V-RC']);
  assert.deepEqual(veins.filter((v) => v.wing === 'left').map((v) => v.cells), [
    ['L1', 'L2', 'L3', 'L4'],
    ['L4', 'L5', 'L6', 'L7'],
    ['L7', 'L8', 'L9', 'L10'],
  ]);
  assert.deepEqual(veins.filter((v) => v.wing === 'right').map((v) => v.cells), [
    ['R1', 'R2', 'R3', 'R4'],
    ['R4', 'R5', 'R6', 'R7'],
    ['R7', 'R8', 'R9', 'R10'],
  ]);
});

test('every band is four cells, so there are no decorative veins and all six constrain', () => {
  for (const vein of S.VEINS) assert.equal(vein.cells.length, 4);
  assert.equal(S.effectiveVeins().length, 6);
  assert.deepEqual(S.decorativeVeins(), []);
});

/* ----------------------------- solution space ----------------------------- */

test('adding Rule C to the chained bands leaves exactly 2940 solutions', () => {
  assert.equal(S.solutionLefts().length, 2940);
  assert.equal(S.allSolutions().length, 2940);
});

test('every one of the 2940 solutions satisfies A, B and C', () => {
  for (const board of S.allSolutions()) {
    assert.equal(S.isValidSolution(board), true, `board ${JSON.stringify(board)} is valid`);
  }
});

test('a complete board that breaks a band is rejected', () => {
  // Left wing [3,1,2,4,...] keeps A and B but band V-LA reads 3,1,2,4, which is not monotonic.
  const bad = S.boardFromLeftWing([3, 1, 2, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(S.ruleA(bad), true);
  assert.equal(S.ruleB(bad), true);
  assert.equal(S.ruleCAll(bad), false);
  assert.equal(S.isValidSolution(bad), false);
  assert.equal(S.allSolutions().filter((b) => b.L1 === 3 && b.L2 === 1 && b.L3 === 2 && b.L4 === 4).length, 0);
});

/* --------- rule-subset spaces + brute-force cross-checks (single pass) --------- */

test('the three rule-subset spaces have the sizes dual necessity depends on', () => {
  assert.equal(S.countSolutions({}), 2940, 'A+B+C = 2940');
  assert.equal(S.countSolutionsNoVeins({}), 3628800, 'A+B = 10! (bands dropped)');
  assert.equal(S.countSolutionsNoFolds({}), 8643600, 'A+C = 2940 x 2940 (fold dropped)');
});

test('the fast DFS enumeration equals a brute-force scan of all 10! permutations', () => {
  const windows = S.VEINS.filter((v) => v.wing === 'left').map((v) => v.cells.map((id) => S.LEFT_IDS.indexOf(id)));
  const monotone = (perm) => windows.every((w) => {
    let up = true;
    let down = true;
    for (let i = 1; i < w.length; i += 1) {
      if (perm[w[i]] <= perm[w[i - 1]]) up = false;
      if (perm[w[i]] >= perm[w[i - 1]]) down = false;
    }
    return up || down;
  });

  // One pass over the whole 10! space: collect the monotone left wings (the rule-valid solutions)
  // and, at the same time, brute-count the no-vein (A+B only) matches for a few clue sets.
  const veinCases = [{ L1: 1 }, { L1: 1, R1: 10 }, { L2: 3, L5: 7 }, { L1: 1, L3: 3, L5: 5, L7: 7, L9: 9 }, { R4: 8 }];
  const veinCounts = veinCases.map(() => 0);
  const bruteSolutions = [];
  let total = 0;

  for (const left of S.allLeftPermutations()) {
    total += 1;
    if (monotone(left)) bruteSolutions.push(left.join(''));
    for (let c = 0; c < veinCases.length; c += 1) {
      let ok = true;
      for (const id in veinCases[c]) {
        const index = Number(id.slice(1)) - 1;
        const value = id[0] === 'L' ? left[index] : S.FOLD_SUM - left[index];
        if (value !== veinCases[c][id]) { ok = false; break; }
      }
      if (ok) veinCounts[c] += 1;
    }
  }

  assert.equal(total, 3628800, 'the scan really visited 10! permutations');
  assert.equal(bruteSolutions.length, 2940, 'brute force finds 2940 monotone left wings');
  const fast = new Set(S.solutionLefts().map((p) => p.join('')));
  const brute = new Set(bruteSolutions);
  assert.equal(brute.size, 2940);
  for (const key of brute) assert.ok(fast.has(key), `DFS enumeration contains ${key}`);
  assert.equal(new Set([...fast, ...brute]).size, 2940, 'the two enumerations are the same set');

  for (let c = 0; c < veinCases.length; c += 1) {
    assert.equal(veinCounts[c], S.countSolutionsNoVeins(veinCases[c]),
      `closed-form no-vein count matches brute force for ${JSON.stringify(veinCases[c])}`);
  }
});

test('the factorised no-fold count agrees with brute force over the A+C space', () => {
  const perms = S.solutionLefts();
  const bruteNoFolds = (givens) => {
    const leftCons = Object.entries(givens).filter(([id]) => id[0] === 'L').map(([id, v]) => [Number(id.slice(1)) - 1, v]);
    const rightCons = Object.entries(givens).filter(([id]) => id[0] === 'R').map(([id, v]) => [Number(id.slice(1)) - 1, v]);
    let n = 0;
    for (const left of perms) {
      if (!leftCons.every(([i, v]) => left[i] === v)) continue;
      for (const right of perms) {
        if (rightCons.every(([i, v]) => right[i] === v)) n += 1;
      }
    }
    return n;
  };
  for (const givens of [{ L1: 1 }, { L1: 1, R1: 10 }, { L1: 1, L2: 2, R1: 10 }, { L3: 5, L7: 3 }]) {
    assert.equal(S.countSolutionsNoFolds(givens), bruteNoFolds(givens),
      `factorised no-fold count matches brute force for ${JSON.stringify(givens)}`);
  }
});

/* ----------------------------- uniqueness ----------------------------- */

test('on this board three clues are nowhere near unique', () => {
  const board = S.boardFromLeftWing([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const givens = { L1: board.L1, L2: board.L2, L4: board.L4 };
  assert.ok(S.countSolutions(givens) > 1, 'three clues do not pin a Hard board');
});

/* --------------------- legality and puzzle validation --------------------- */

test('isLegalClues rejects out-of-range values and unknown cells', () => {
  assert.equal(S.isLegalClues({ L1: 11 }), false);
  assert.equal(S.isLegalClues({ Z9: 1 }), false);
  assert.equal(S.isLegalClues({ L1: 1, L2: 1 }), false); // duplicate inside one wing
  assert.equal(S.isLegalClues({ L1: 1, R1: 7 }), false); // mirror pair that is not 11
  assert.equal(S.isLegalClues({ L1: 1, R1: 10 }), true);
});

test('validatePuzzle reports legality, solution count and uniqueness', () => {
  const unique = S.validatePuzzle({ L1: 1, L3: 3, L5: 5, L7: 7, L9: 9 });
  assert.equal(unique.legal, true);
  assert.equal(unique.solutions, 1);
  assert.equal(unique.unique, true);

  const wide = S.validatePuzzle({ L1: 1 });
  assert.equal(wide.legal, true);
  assert.ok(wide.solutions > 1);
  assert.equal(wide.unique, false);

  const illegal = S.validatePuzzle({ L1: 1, R1: 1 });
  assert.equal(illegal.legal, false);
  assert.equal(illegal.unique, false);
});

test('solve returns the single rule-valid completion consistent with a pinned clue set', () => {
  const board = S.boardFromLeftWing([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const solved = S.solve({ L1: 1, L3: 3, L5: 5, L7: 7, L9: 9 });
  assert.equal(solved.length, 1);
  assert.deepEqual(solved[0], board);
});

/* --------------------------- dual-necessity gate --------------------------- */

test('the dual-necessity gate passes only when both rule families are actually needed', () => {
  // Measured on this geometry: full 1, fold dropped -> 2940, bands dropped -> 120 = 5!.
  const gate = S.dualNecessity({ L1: 1, L3: 3, L5: 5, L7: 7, L9: 9 });
  assert.equal(gate.full, 1);
  assert.equal(gate.noFolds, 2940);
  assert.equal(gate.noVeins, 120);
  assert.equal(gate.pass, true);
});

test('a clue set that A+B alone already pins fails the gate (bands not actually needed)', () => {
  const board = S.boardFromLeftWing([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const givens = Object.fromEntries(S.LEFT_IDS.map((id) => [id, board[id]]));
  const gate = S.dualNecessity(givens);
  assert.equal(gate.full, 1);
  assert.equal(gate.noVeins, 1, 'A+B alone is already unique');
  assert.equal(gate.pass, false, 'gate rejects it');
});

test('a clue set that leaves several full-rule solutions fails the gate on uniqueness', () => {
  const gate = S.dualNecessity({ L1: 1 });
  assert.equal(gate.full, 546);
  assert.equal(gate.pass, false);
});

test('the empty clue set is far from unique and so cannot pass', () => {
  const gate = S.dualNecessity({});
  assert.equal(gate.full, 2940);
  assert.equal(gate.noFolds, 8643600);
  assert.equal(gate.noVeins, 3628800);
  assert.equal(gate.foldsNecessary, true);
  assert.equal(gate.veinsNecessary, true);
  assert.equal(gate.pass, false);
});

/* ------------------- rule-preserving symmetries & canonical form ------------------- */

test('the geometric symmetry group is exactly four cell permutations', () => {
  const ids = S.geometricSymmetries().map((g) => g.id).sort();
  assert.deepEqual(ids, ['identity', 'mirror', 'mirror+swapAC', 'swapAC']);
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
  const givens = { L1: 1, L3: 3, L5: 5, L7: 7, L9: 9 };
  assert.equal(S.isLegalClues(givens), true);
  for (const t of transforms) {
    const moved = S.applySymmetry(givens, t);
    assert.equal(S.isLegalClues(moved), true, `${t.id} keeps clues legal`);
    assert.equal(S.serializeGivens(moved).split(',').length, 5, `${t.id} keeps the clue count`);
  }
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
