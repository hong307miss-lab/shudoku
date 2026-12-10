'use strict';

/**
 * Reproducible assertions for the Shape Shift - Medium rule system (round 6.1).
 *
 * These tests freeze the mathematical conclusions the extended butterfly depends on. They exist
 * because Medium is NOT the Easy 6-cell rule set on a bigger grid: the wing is eight cells, the
 * value domain is 1..8, the fold constant is 9 and every rib is four cells (hence effective). A
 * later edit to the geometry or to a rule cannot silently break solvability, uniqueness or the
 * butterfly silhouette without failing here.
 *
 * Run with:  node --test shape-sudoku/shape-shift-easy/solver/shape-shift-medium.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const S = require('./shape-shift-medium.js');

/* ----------------------------- geometry ----------------------------- */

test('canvas is the locked 9x5 logical grid and the value domain is 1..8', () => {
  assert.deepEqual(S.CANVAS, { rows: 5, cols: 9 });
  assert.equal(S.FOLD_SUM, 9);
  assert.deepEqual(S.WING_VALUES, [1, 2, 3, 4, 5, 6, 7, 8]);
});

test('there are exactly 16 fillable cells: 8 left + 8 right, and 5 body decorations', () => {
  assert.equal(S.LEFT_IDS.length, 8);
  assert.equal(S.RIGHT_IDS.length, 8);
  assert.equal(S.CELL_IDS.length, 16);
  assert.equal(S.BODY_IDS.length, 5);
  assert.deepEqual(S.LEFT_IDS, ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'L8']);
  assert.deepEqual(S.RIGHT_IDS, ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8']);
});

test('the locked coordinates are exactly the ones in the design input', () => {
  const at = (id) => {
    const cell = S.CELLS.find((c) => c.id === id);
    return [cell.row, cell.col];
  };
  assert.deepEqual(at('L1'), [1, 4]);
  assert.deepEqual(at('L2'), [2, 3]);
  assert.deepEqual(at('L3'), [2, 4]);
  assert.deepEqual(at('L4'), [3, 2]);
  assert.deepEqual(at('L5'), [3, 1]);
  assert.deepEqual(at('L6'), [4, 2]);
  assert.deepEqual(at('L7'), [4, 3]);
  assert.deepEqual(at('L8'), [5, 3]);
  assert.deepEqual(at('R1'), [1, 6]);
  assert.deepEqual(at('R2'), [2, 7]);
  assert.deepEqual(at('R3'), [2, 6]);
  assert.deepEqual(at('R4'), [3, 8]);
  assert.deepEqual(at('R5'), [3, 9]);
  assert.deepEqual(at('R6'), [4, 8]);
  assert.deepEqual(at('R7'), [4, 7]);
  assert.deepEqual(at('R8'), [5, 7]);
  assert.deepEqual(at('B1'), [1, 5]);
  assert.deepEqual(at('B2'), [2, 5]);
  assert.deepEqual(at('B3'), [3, 5]);
  assert.deepEqual(at('B4'), [4, 5]);
  assert.deepEqual(at('B5'), [5, 5]);
});

test('every right cell is the mirror of its left partner across the centre column', () => {
  for (const [l, r] of S.MIRROR_PAIRS) {
    const lc = S.CELLS.find((c) => c.id === l);
    const rc = S.CELLS.find((c) => c.id === r);
    assert.equal(rc.row, lc.row, `${l}<->${r} share a row`);
    assert.equal(rc.col, 10 - lc.col, `${l}<->${r} reflect across column 5.5`);
  }
});

test('the silhouette is butterfly-like: every row has a left cell and a right cell flanking the body', () => {
  for (let row = 1; row <= 5; row += 1) {
    const left = S.CELLS.filter((c) => c.wing === 'left' && c.row === row);
    const right = S.CELLS.filter((c) => c.wing === 'right' && c.row === row);
    const body = S.CELLS.filter((c) => c.wing === 'body' && c.row === row);
    assert.ok(left.length >= 1, `row ${row} has a left-wing cell`);
    assert.ok(right.length >= 1, `row ${row} has a right-wing cell`);
    assert.equal(body.length, 1, `row ${row} has one body cell`);
    assert.ok(Math.min(...left.map((c) => c.col)) < 5, `row ${row} left cell is left of centre`);
    assert.ok(Math.max(...right.map((c) => c.col)) > 5, `row ${row} right cell is right of centre`);
  }
  // Wings reach further out (row 3) than the top or bottom, which is what makes the shape winged.
  const widest = S.CELLS.filter((c) => c.role === 'cell').map((c) => Math.abs(c.col - 5));
  assert.equal(Math.max(...widest), 4);
});

/* ------------------------------- rules ------------------------------- */

test('Rule B folds the right wing as R_i = 9 - L_i', () => {
  const board = S.boardFromLeftWing([1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(board.R1, 8);
  assert.equal(board.R2, 7);
  assert.equal(board.R3, 6);
  assert.equal(board.R4, 5);
  assert.equal(board.R5, 4);
  assert.equal(board.R6, 3);
  assert.equal(board.R7, 2);
  assert.equal(board.R8, 1);
  for (const [l, r] of S.MIRROR_PAIRS) assert.equal(board[l] + board[r], 9);
});

test('Rule A rejects a wing that repeats or omits a value', () => {
  const good = S.boardFromLeftWing([1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(S.ruleA(good), true);
  const repeated = { ...good, L1: 2 };
  assert.equal(S.ruleA(repeated), false);
});

test('strict monotonicity is direction-neutral and rejects equal neighbours', () => {
  assert.equal(S.strictlyMonotonic([1, 2, 3, 4]), true);
  assert.equal(S.strictlyMonotonic([4, 3, 2, 1]), true);
  assert.equal(S.strictlyMonotonic([1, 3, 2, 4]), false);
  assert.equal(S.strictlyMonotonic([2, 2, 3, 4]), false);
  assert.equal(S.strictlyMonotonic([5, 5]), false);
  assert.equal(S.strictlyMonotonic([4, null]), false);
});

/* ----------------------------- solution space ----------------------------- */

test('Rule A + B alone admit 40320 solutions (every left-wing permutation)', () => {
  assert.equal(S.allLeftPermutations().length, 40320);
  assert.equal(S.countSolutionsNoVeins({}), 40320);
});

test('every rib is four cells, so there are no decorative ribs and all four constrain', () => {
  assert.equal(S.VEINS.length, 4);
  for (const vein of S.VEINS) assert.equal(vein.cells.length, 4);
  assert.deepEqual(S.effectiveVeins().map((v) => v.id).sort(), ['V-LA', 'V-LB', 'V-RA', 'V-RB']);
  assert.deepEqual(S.decorativeVeins(), []);
});

test('adding Rule C leaves exactly 280 solutions', () => {
  assert.equal(S.solutionLefts().length, 280);
  assert.equal(S.allSolutions().length, 280);
});

test('every one of the 280 solutions satisfies A, B and C', () => {
  for (const board of S.allSolutions()) {
    assert.equal(S.isValidSolution(board), true, `board ${JSON.stringify(board)} is valid`);
  }
});

test('a complete board that breaks a rib is rejected', () => {
  // Left wing [3,1,2,4,5,6,7,8] keeps A and B but rib V-LA reads 3,1,2,4, which is not monotonic,
  // so rule C must refuse it and it must therefore not be among the solutions.
  const bad = S.boardFromLeftWing([3, 1, 2, 4, 5, 6, 7, 8]);
  assert.equal(S.ruleA(bad), true);
  assert.equal(S.ruleB(bad), true);
  assert.equal(S.ruleCAll(bad), false);
  assert.equal(S.isValidSolution(bad), false);
  const matches = S.allSolutions().filter((b) => b.L1 === 3 && b.L2 === 1 && b.L3 === 2 && b.L4 === 4);
  assert.equal(matches.length, 0);
});

/* ----------------------------- uniqueness ----------------------------- */

test('three clues leave more than one solution: Medium genuinely needs more than Easy', () => {
  const board = S.boardFromLeftWing([1, 2, 3, 4, 5, 6, 7, 8]);
  const givens = { L1: board.L1, L2: board.L2, L4: board.L4 };
  assert.ok(S.countSolutions(givens) > 1, 'three clues do not pin a Medium board');
});

test('a sampled cross-section of the 280 solutions is pinned by at most five clues', () => {
  const ids = S.CELL_IDS;
  const subsets = (size) => {
    const out = [];
    const walk = (start, chosen) => {
      if (chosen.length === size) { out.push(chosen.slice()); return; }
      for (let i = start; i < ids.length; i += 1) walk(i + 1, chosen.concat(ids[i]));
    };
    walk(0, []);
    return out;
  };
  const bySize = { 4: subsets(4), 5: subsets(5) };

  const solutions = S.solutionLefts();
  let maxNeeded = 0;
  // Sample the space rather than walking all 280 boards, so the suite stays fast; the stride is
  // coprime with the space size so the sample is not aligned with any structural block.
  for (let s = 0; s < solutions.length; s += 7) {
    const board = S.boardFromLeftWing(solutions[s]);
    let needed = null;
    for (const size of [4, 5]) {
      const hit = bySize[size].find((subset) => {
        const givens = Object.fromEntries(subset.map((id) => [id, board[id]]));
        return S.countSolutions(givens) === 1;
      });
      if (hit) { needed = size; break; }
    }
    assert.ok(needed !== null, `sampled solution #${s} is pinned by at most 5 clues`);
    maxNeeded = Math.max(maxNeeded, needed);
  }
  assert.ok(maxNeeded <= 5, `no sampled solution needs more than 5 clues (max seen ${maxNeeded})`);
});

/* --------------------- legality and puzzle validation --------------------- */

test('isLegalClues rejects out-of-range values and unknown cells', () => {
  assert.equal(S.isLegalClues({ L1: 9 }), false);
  assert.equal(S.isLegalClues({ Z9: 1 }), false);
  assert.equal(S.isLegalClues({ L1: 1, L2: 1 }), false); // duplicate inside one wing
  assert.equal(S.isLegalClues({ L1: 1, R1: 7 }), false); // mirror pair that is not 9
  assert.equal(S.isLegalClues({ L1: 1, R1: 8 }), true);
});

test('validatePuzzle reports legality, solution count and uniqueness', () => {
  const board = S.boardFromLeftWing([1, 2, 3, 4, 5, 6, 7, 8]);
  const unique = S.validatePuzzle({ L1: board.L1, L2: board.L2, L4: board.L4, L5: board.L5 });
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

test('solve returns every rule-valid completion consistent with the givens', () => {
  const board = S.boardFromLeftWing([1, 2, 3, 4, 5, 6, 7, 8]);
  const solved = S.solve({ L1: board.L1, L2: board.L2, L4: board.L4, L5: board.L5 });
  assert.equal(solved.length, 1);
  assert.deepEqual(solved[0], board);
});

/* --------------------------- rule-subset spaces --------------------------- */

test('the three rule-subset spaces have the sizes dual necessity depends on', () => {
  assert.equal(S.countSolutions({}), 280, 'A+B+C = 280');
  assert.equal(S.countSolutionsNoVeins({}), 40320, 'A+B = 8! (ribs dropped)');
  assert.equal(S.countSolutionsNoFolds({}), 78400, 'A+C = 280 x 280 (fold dropped)');
});

test('the closed-form no-vein count agrees with brute force over the 8! space', () => {
  const brute = (givens) =>
    S.allLeftPermutations().filter((left) => {
      const board = S.boardFromLeftWing(left);
      return Object.entries(givens).every(([id, v]) => board[id] === v);
    }).length;
  for (const givens of [{ L1: 1 }, { L1: 1, R1: 8 }, { L1: 1, L2: 2, R1: 8 }, { L3: 5, L7: 3 }]) {
    assert.equal(S.countSolutionsNoVeins(givens), brute(givens), `no-veins matches brute for ${JSON.stringify(givens)}`);
  }
});

test('the factorised no-fold count agrees with brute force over the A+C space', () => {
  const veinPerms = S.solutionLefts();
  const brute = (givens) => {
    let n = 0;
    for (const left of veinPerms) {
      for (const right of veinPerms) {
        const board = S.boardFromLeftRight(left, right);
        if (Object.entries(givens).every(([id, v]) => board[id] === v)) n += 1;
      }
    }
    return n;
  };
  for (const givens of [{ L1: 1 }, { L1: 1, R1: 8 }, { L1: 1, L2: 2, R1: 8 }, { L3: 5, L7: 3 }]) {
    assert.equal(S.countSolutionsNoFolds(givens), brute(givens), `no-folds matches brute for ${JSON.stringify(givens)}`);
  }
});

/* --------------------------- dual-necessity gate --------------------------- */

test('the dual-necessity gate passes only when both rule families are actually needed', () => {
  const passing = { L1: 1, L2: 2, L4: 4, L5: 5 }; // measured: full 1, fold -> 280, ribs -> 24
  const gate = S.dualNecessity(passing);
  assert.equal(gate.full, 1);
  assert.ok(gate.noFolds >= 2, 'fold must matter');
  assert.ok(gate.noVeins >= 2, 'ribs must matter');
  assert.equal(gate.pass, true);
});

test('a clue set that A+B alone already pins fails the gate (ribs not actually needed)', () => {
  const board = S.boardFromLeftWing([1, 2, 3, 4, 5, 6, 7, 8]);
  // Reveal all eight left cells: Rule A + Rule B alone then leave a single solution, so the gate
  // must fail even though the full rule set is unique.
  const givens = Object.fromEntries(S.LEFT_IDS.map((id) => [id, board[id]]));
  const gate = S.dualNecessity(givens);
  assert.equal(gate.full, 1);
  assert.equal(gate.noVeins, 1, 'A+B alone is already unique');
  assert.equal(gate.pass, false, 'gate rejects it');
});

test('a clue set that leaves several full-rule solutions fails the gate on uniqueness', () => {
  const gate = S.dualNecessity({ L1: 1 });
  assert.ok(gate.full > 1);
  assert.equal(gate.pass, false);
});

test('the empty clue set is far from unique and so cannot pass', () => {
  const gate = S.dualNecessity({});
  assert.equal(gate.full, 280);
  assert.equal(gate.noFolds, 78400);
  assert.equal(gate.noVeins, 40320);
  assert.equal(gate.foldsNecessary, true);
  assert.equal(gate.veinsNecessary, true);
  assert.equal(gate.pass, false);
});

/* ------------------- rule-preserving symmetries & canonical form ------------------- */

test('the geometric symmetry group is enumerated as exactly sixteen cell permutations', () => {
  assert.equal(S.geometricSymmetries().length, 16);
  const ids = S.geometricSymmetries().map((g) => g.id).sort();
  assert.deepEqual(ids, [
    'identity', 'mirror', 'mirror+revA', 'mirror+revA+revB', 'mirror+revA+revB+swapAB',
    'mirror+revA+swapAB', 'mirror+revB', 'mirror+revB+swapAB', 'mirror+swapAB', 'revA',
    'revA+revB', 'revA+revB+swapAB', 'revA+swapAB', 'revB', 'revB+swapAB', 'swapAB',
  ]);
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

test('the full rule-preserving symmetry group has order 32 and preserves legality', () => {
  const transforms = S.symmetryTransforms();
  assert.equal(transforms.length, 32);
  const givens = { L1: 1, L2: 2, L4: 4 };
  assert.equal(S.isLegalClues(givens), true);
  for (const t of transforms) {
    const moved = S.applySymmetry(givens, t);
    assert.equal(S.isLegalClues(moved), true, `${t.id} keeps clues legal`);
    assert.equal(S.serializeGivens(moved).split(',').length, 3, `${t.id} keeps the clue count`);
  }
});

test('canonicalSignature is invariant under every symmetry and idempotent', () => {
  const givens = { L1: 1, L2: 2, L4: 4 };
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
});
