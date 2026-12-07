'use strict';

/**
 * Reproducible assertions for the Shape Shift - Easy rule system.
 *
 * These tests freeze the mathematical conclusions the variant depends on, so a later edit to the
 * geometry or to a rule cannot silently break solvability, uniqueness or the butterfly silhouette.
 *
 * Run with:  node --test shape-sudoku/shape-shift-easy/solver/shape-shift.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const S = require('./shape-shift.js');

/* ----------------------------- geometry ----------------------------- */

test('canvas is the locked 9x5 logical grid', () => {
  assert.deepEqual(S.CANVAS, { rows: 5, cols: 9 });
});

test('there are exactly 12 fillable cells: 6 left + 6 right, and 4 body decorations', () => {
  assert.equal(S.LEFT_IDS.length, 6);
  assert.equal(S.RIGHT_IDS.length, 6);
  assert.equal(S.CELL_IDS.length, 12);
  assert.equal(S.BODY_IDS.length, 4);
  assert.deepEqual(S.LEFT_IDS, ['L1', 'L2', 'L3', 'L4', 'L5', 'L6']);
  assert.deepEqual(S.RIGHT_IDS, ['R1', 'R2', 'R3', 'R4', 'R5', 'R6']);
});

test('the locked coordinates are exactly the ones in the design input', () => {
  const at = (id) => {
    const cell = S.CELLS.find((c) => c.id === id);
    return [cell.row, cell.col];
  };
  assert.deepEqual(at('L1'), [1, 3]);
  assert.deepEqual(at('L2'), [2, 2]);
  assert.deepEqual(at('L3'), [2, 3]);
  assert.deepEqual(at('L4'), [3, 1]);
  assert.deepEqual(at('L5'), [3, 2]);
  assert.deepEqual(at('L6'), [4, 2]);
  assert.deepEqual(at('R1'), [1, 7]);
  assert.deepEqual(at('R2'), [2, 8]);
  assert.deepEqual(at('R3'), [2, 7]);
  assert.deepEqual(at('R4'), [3, 9]);
  assert.deepEqual(at('R5'), [3, 8]);
  assert.deepEqual(at('R6'), [4, 8]);
  assert.deepEqual(at('B1'), [1, 5]);
  assert.deepEqual(at('B2'), [2, 5]);
  assert.deepEqual(at('B3'), [3, 5]);
  assert.deepEqual(at('B4'), [4, 5]);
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
  for (let row = 1; row <= 4; row += 1) {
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

test('Rule B folds the right wing as R_i = 7 - L_i', () => {
  const board = S.boardFromLeftWing([1, 2, 3, 4, 5, 6]);
  assert.equal(board.R1, 6);
  assert.equal(board.R2, 5);
  assert.equal(board.R3, 4);
  assert.equal(board.R4, 3);
  assert.equal(board.R5, 2);
  assert.equal(board.R6, 1);
  for (const [l, r] of S.MIRROR_PAIRS) assert.equal(board[l] + board[r], 7);
});

test('Rule A rejects a wing that repeats or omits a value', () => {
  const good = S.boardFromLeftWing([1, 2, 3, 4, 5, 6]);
  assert.equal(S.ruleA(good), true);
  const repeated = { ...good, L1: 2 };
  assert.equal(S.ruleA(repeated), false);
});

test('strict monotonicity is direction-neutral and rejects equal neighbours', () => {
  assert.equal(S.strictlyMonotonic([1, 2, 3]), true);
  assert.equal(S.strictlyMonotonic([3, 2, 1]), true);
  assert.equal(S.strictlyMonotonic([1, 3, 2]), false);
  assert.equal(S.strictlyMonotonic([2, 2, 3]), false);
  assert.equal(S.strictlyMonotonic([5, 5]), false);
  assert.equal(S.strictlyMonotonic([4, null]), false);
});

/* ----------------------------- solution space ----------------------------- */

test('Rule A + B alone admit 720 solutions (every left-wing permutation)', () => {
  let count = 0;
  const values = [1, 2, 3, 4, 5, 6];
  const permute = (pool, acc) => {
    if (pool.length === 0) {
      const board = S.boardFromLeftWing(acc);
      if (S.ruleA(board) && S.ruleB(board)) count += 1;
      return;
    }
    for (let i = 0; i < pool.length; i += 1) {
      permute(pool.slice(0, i).concat(pool.slice(i + 1)), acc.concat(pool[i]));
    }
  };
  permute(values, []);
  assert.equal(count, 720);
});

test('adding Rule C leaves exactly 72 solutions', () => {
  assert.equal(S.solutionLefts().length, 72);
  assert.equal(S.allSolutions().length, 72);
});

test('every one of the 72 solutions satisfies A, B and C', () => {
  for (const board of S.allSolutions()) {
    assert.equal(S.isValidSolution(board), true, `board ${JSON.stringify(board)} is valid`);
  }
});

test('a complete board that breaks a vein is rejected', () => {
  // Left wing [3,1,2,4,5,6] keeps A and B but vein V-LA reads L1=3, L3=2, L5=5, which is not
  // monotonic, so rule C must refuse it and it must therefore not be among the solutions.
  const bad = S.boardFromLeftWing([3, 1, 2, 4, 5, 6]);
  assert.equal(S.ruleA(bad), true);
  assert.equal(S.ruleB(bad), true);
  assert.equal(S.ruleCAll(bad), false);
  assert.equal(S.isValidSolution(bad), false);
  const matches = S.allSolutions().filter((b) => b.L1 === 3 && b.L3 === 2 && b.L5 === 5);
  assert.equal(matches.length, 0);
});

/* ----------------------------- uniqueness ----------------------------- */

test('each of the 72 solutions is uniquely pinned by a small clue set', () => {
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
  const bySize = { 1: subsets(1), 2: subsets(2), 3: subsets(3) };

  let maxNeeded = 0;
  for (const left of S.solutionLefts()) {
    const board = S.boardFromLeftWing(left);
    let needed = null;
    for (const size of [1, 2, 3]) {
      const hit = bySize[size].find((subset) => {
        const givens = Object.fromEntries(subset.map((id) => [id, board[id]]));
        return S.countSolutions(givens) === 1;
      });
      if (hit) { needed = size; break; }
    }
    assert.ok(needed !== null, `solution ${left.join('')} is pinned by at most 3 clues`);
    maxNeeded = Math.max(maxNeeded, needed);
  }
  assert.ok(maxNeeded <= 3, `no solution needs more than 3 clues (max seen ${maxNeeded})`);
});

test('without Rule C four clues are never enough, but five can be', () => {
  // Build the A+B-only solution space here so the claim does not depend on Rule C at all.
  const aOnly = [];
  const permute = (pool, acc) => {
    if (pool.length === 0) { aOnly.push(S.boardFromLeftWing(acc)); return; }
    for (let i = 0; i < pool.length; i += 1) permute(pool.slice(0, i).concat(pool.slice(i + 1)), acc.concat(pool[i]));
  };
  permute([1, 2, 3, 4, 5, 6], []);
  const countAOnly = (givens) =>
    aOnly.filter((b) => Object.entries(givens).every(([id, v]) => b[id] === v)).length;

  const board = S.boardFromLeftWing([1, 2, 3, 4, 5, 6]);
  const ids = Object.keys(board);
  const subsets = (size) => {
    const out = [];
    const walk = (start, chosen) => {
      if (chosen.length === size) { out.push(chosen.slice()); return; }
      for (let i = start; i < ids.length; i += 1) walk(i + 1, chosen.concat(ids[i]));
    };
    walk(0, []);
    return out;
  };
  const givensOf = (subset) => Object.fromEntries(subset.map((id) => [id, board[id]]));

  const uniqueAtFour = subsets(4).filter((s) => countAOnly(givensOf(s)) === 1).length;
  const uniqueAtFive = subsets(5).filter((s) => countAOnly(givensOf(s)) === 1).length;
  assert.equal(uniqueAtFour, 0, 'no 4-clue set isolates one A+B solution');
  assert.ok(uniqueAtFive > 0, 'some 5-clue set does');
});

/* --------------------- legality and puzzle validation --------------------- */

test('isLegalClues rejects out-of-range values and unknown cells', () => {
  assert.equal(S.isLegalClues({ L1: 7 }), false);
  assert.equal(S.isLegalClues({ Z9: 1 }), false);
  assert.equal(S.isLegalClues({ L1: 1, L2: 1 }), false); // duplicate inside one wing
  assert.equal(S.isLegalClues({ L1: 1, R1: 5 }), false); // mirror pair that is not 7
  assert.equal(S.isLegalClues({ L1: 1, R1: 6 }), true);
});

test('validatePuzzle reports legality, solution count and uniqueness', () => {
  const board = S.boardFromLeftWing([1, 2, 3, 4, 5, 6]);
  const unique = S.validatePuzzle({ L1: board.L1, L2: board.L2, L4: board.L4 });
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
  const board = S.boardFromLeftWing([1, 2, 3, 4, 5, 6]);
  const solved = S.solve({ L1: board.L1, L2: board.L2, L4: board.L4 });
  assert.equal(solved.length, 1);
  assert.deepEqual(solved[0], board);
});

/* ------------------- decorative vs effective veins ------------------- */

test('2-cell veins are decorative: they forbid nothing that Rule A does not already forbid', () => {
  assert.deepEqual(S.decorativeVeins().map((v) => v.id).sort(), ['V-LB', 'V-RB']);
  for (const vein of S.decorativeVeins()) assert.equal(vein.cells.length, 2);
  // Any wing permutation makes the two values differ, and two distinct values are always strictly
  // monotonic, so ruleC on a 2-cell vein is a tautology.
  for (const perm of S.allLeftPermutations()) {
    const board = S.boardFromLeftWing(perm);
    for (const vein of S.decorativeVeins()) assert.equal(S.ruleC(board, vein), true);
  }
});

test('only the 3-cell veins are effective, and they are exactly the 72-solution constraint', () => {
  assert.deepEqual(S.effectiveVeins().map((v) => v.id).sort(), ['V-LA', 'V-LC', 'V-RA', 'V-RC']);
  for (const vein of S.effectiveVeins()) assert.equal(vein.cells.length, 3);
});

/* --------------------------- rule-subset spaces --------------------------- */

test('the three rule-subset spaces have the sizes dual necessity depends on', () => {
  assert.equal(S.countSolutions({}), 72, 'A+B+C = 72');
  assert.equal(S.countSolutionsNoVeins({}), 720, 'A+B = 720 (veins dropped)');
  assert.equal(S.countSolutionsNoFolds({}), 5184, 'A+C = 72 x 72 (fold dropped)');
});

test('no-folds counts factorise and stay consistent with a brute-force check', () => {
  const givens = { L1: 1, L2: 2, L4: 4, R1: 6 };
  // Brute force: enumerate the A+C space directly and compare with the factorised formula.
  let brute = 0;
  const veinPerms = S.solutionLefts();
  for (const left of veinPerms) {
    for (const right of veinPerms) {
      const board = S.boardFromLeftRight(left, right);
      if (Object.entries(givens).every(([id, v]) => board[id] === v)) brute += 1;
    }
  }
  assert.equal(S.countSolutionsNoFolds(givens), brute);
});

/* --------------------------- dual-necessity gate --------------------------- */

test('the dual-necessity gate passes only when both rule families are actually needed', () => {
  const passing = { L1: 1, L2: 2, L4: 4 }; // measured earlier: fold -> 72, veins -> 6
  const gate = S.dualNecessity(passing);
  assert.equal(gate.full, 1);
  assert.ok(gate.noFolds >= 2, 'fold must matter');
  assert.ok(gate.noVeins >= 2, 'veins must matter');
  assert.equal(gate.pass, true);
});

test('a clue set that A+B alone already pins fails the gate (veins not actually needed)', () => {
  const board = S.boardFromLeftWing([1, 2, 3, 4, 5, 6]);
  // Reveal eight cells: Rule A + Rule B alone then leave a single solution, so the gate must fail.
  const ids = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'R1', 'R2'];
  const givens = Object.fromEntries(ids.map((id) => [id, board[id]]));
  const gate = S.dualNecessity(givens);
  assert.equal(gate.noVeins, 1, 'A+B alone is already unique');
  assert.equal(gate.pass, false, 'gate rejects it');
});

test('a clue set that leaves several full-rule solutions fails the gate on uniqueness', () => {
  const gate = S.dualNecessity({ L1: 1 });
  assert.ok(gate.full > 1);
  assert.equal(gate.pass, false);
});

/* ------------------- rule-preserving symmetries & canonical form ------------------- */

test('the geometric symmetry group is enumerated as exactly four cell permutations', () => {
  const ids = S.geometricSymmetries().map((g) => g.id).sort();
  assert.deepEqual(ids, ['identity', 'mirror', 'mirror+swap46', 'swap46']);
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

test('the full rule-preserving symmetry group has order eight and preserves legality', () => {
  const transforms = S.symmetryTransforms();
  assert.equal(transforms.length, 8);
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

test('equivalenceKind names mirror, complement and the vein reversal, and rejects strangers', () => {
  const givens = { L1: 1, L2: 2, L4: 4 };
  const byId = Object.fromEntries(S.symmetryTransforms().map((t) => [t.id, S.applySymmetry(givens, t)]));
  assert.equal(S.equivalenceKind(givens, byId['mirror+identity']), 'mirror+identity');
  assert.equal(S.equivalenceKind(givens, byId['complement']), 'complement');
  assert.equal(S.equivalenceKind(givens, byId['swap46+identity']), 'swap46+identity');
  assert.equal(S.equivalenceKind(givens, byId['identity']), 'identity');
  assert.equal(S.equivalenceKind({ L1: 1, L2: 2, L4: 4 }, { L1: 1, L2: 2, L4: 5 }), null);
});

test('a mirror image is not counted as a new puzzle: equal canonical signatures collapse it', () => {
  const givens = { L2: 4, L5: 1, R3: 6 };
  const mirrored = S.applySymmetry(givens, S.symmetryTransforms().find((t) => t.id === 'mirror+identity'));
  assert.notEqual(S.serializeGivens(givens), S.serializeGivens(mirrored), 'the two clue sets differ as text');
  assert.equal(S.canonicalSignature(givens), S.canonicalSignature(mirrored), 'yet they are one puzzle');
});
