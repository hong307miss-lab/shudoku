'use strict';

/**
 * Reproducible assertions for the Shape Shift V3 extra rule families (E Balance / F Triad /
 * G Equal Gap) and the `wrapModel` wrapper that carries them.
 *
 * The wrapper is what makes the two new V3 levels real: `hard-ef` is the twenty-four-cell board plus
 * E and F, `hell-efg` is the twenty-eight-cell expert board plus E, F and G (Rule D inherited). These
 * tests freeze the mathematical claims the levels rest on:
 *   - the three relation functions hold exactly when the stated equation holds, and reject otherwise;
 *   - the wrapper inherits the base geometry verbatim and NEVER mutates the base model;
 *   - every wrapped solution is a base solution that also satisfies the new rules, so the extra rules
 *     genuinely shrink the search space;
 *   - each configured rule is strictly NON-REDUNDANT on the empty clue set (dropping it frees at
 *     least one more solution) - the "not a restatement of the fold rule" requirement;
 *   - the rule-preserving symmetry group is exactly reflection x value-complement (order 4), because a
 *     half-turn does not preserve an E/F/G relation, so canonical de-duplication stays exact.
 *
 * Run with:  node --test shape-sudoku/shape-shift-easy/solver/extra-rules.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const X = require('./extra-rules.js');
const hell = require('./shape-shift-hell.js');
const expert = require('./shape-shift-hell-expert.js');
const hardEf = require('./shape-shift-hard-ef.js');
const hellEfg = require('./shape-shift-hell-efg.js');

/* ------------------------------ rule functions ------------------------------ */

test('buildExtraRules emits E, F, G in that order only when configured', () => {
  assert.deepEqual(X.buildExtraRules({}).map((r) => r.id), []);
  assert.deepEqual(X.buildExtraRules({ bridges: [['L1', 'R1'], ['L2', 'R2']] }).map((r) => r.id), ['E']);
  assert.deepEqual(X.buildExtraRules({ triad: ['L1', 'L2', 'L3'] }).map((r) => r.id), ['F']);
  assert.deepEqual(X.buildExtraRules({ pairs: [['L1', 'R1'], ['L2', 'R2']] }).map((r) => r.id), ['G']);
  assert.deepEqual(
    X.buildExtraRules({ bridges: [['L1', 'R1'], ['L2', 'R2']], triad: ['L1', 'L2', 'L3'], pairs: [['L1', 'R1'], ['L2', 'R2']] }).map((r) => r.id),
    ['E', 'F', 'G']);
  assert.deepEqual(X.RULE_IDS, ['E', 'F', 'G']);
});

test('Rule E (Balance) holds iff a + b === c + d, and lists its four distinct cells', () => {
  const rule = X.balanceRule([['A', 'B'], ['C', 'D']]);
  assert.equal(rule.id, 'E');
  assert.equal(rule.kind, 'balance');
  assert.equal(rule.label, 'Balance');
  assert.deepEqual(rule.cells, ['A', 'B', 'C', 'D']);
  assert.equal(rule.holds({ A: 5, B: 3, C: 6, D: 2 }), true);
  assert.equal(rule.holds({ A: 5, B: 3, C: 6, D: 3 }), false);
  // A shared node collapses to one cell and still works.
  const shared = X.balanceRule([['A', 'B'], ['A', 'D']]);
  assert.deepEqual(shared.cells, ['A', 'B', 'D']);
  assert.equal(shared.holds({ A: 4, B: 1, D: 1 }), true);
});

test('Rule F (Triad) holds iff a + c === 2 x b, the centre being b', () => {
  const rule = X.triadRule(['A', 'B', 'C']);
  assert.equal(rule.id, 'F');
  assert.equal(rule.kind, 'triad');
  assert.equal(rule.label, 'Triad');
  assert.deepEqual(rule.cells, ['A', 'B', 'C']);
  assert.equal(rule.holds({ A: 2, B: 5, C: 8 }), true);
  assert.equal(rule.holds({ A: 2, B: 5, C: 9 }), false);
  assert.equal(rule.holds({ A: 4, B: 4, C: 4 }), true, 'a constant run is a valid arithmetic run');
});

test('Rule G (Equal Gap) holds iff the two absolute gaps match AND are non-zero', () => {
  const rule = X.gapRule([['A', 'B'], ['C', 'D']]);
  assert.equal(rule.id, 'G');
  assert.equal(rule.kind, 'gap');
  assert.equal(rule.label, 'Equal Gap');
  assert.deepEqual(rule.cells, ['A', 'B', 'C', 'D']);
  assert.equal(rule.holds({ A: 1, B: 4, C: 6, D: 9 }), true);
  assert.equal(rule.holds({ A: 4, B: 1, C: 9, D: 6 }), true, 'the gap is absolute, direction-free');
  assert.equal(rule.holds({ A: 1, B: 4, C: 5, D: 9 }), false, 'gaps 3 and 4 differ');
  assert.equal(rule.holds({ A: 3, B: 3, C: 7, D: 7 }), false, 'a zero gap is rejected even when both are zero');
  assert.equal(rule.holds({ A: 3, B: 3, C: 1, D: 4 }), false, 'one zero gap is rejected');
});

/* ------------------------------ the wrapper ------------------------------ */

test('wrapModel returns a NEW model and never mutates the frozen base', () => {
  assert.equal(hell.EXTRA_RULES, undefined, 'the hell base carries no extra rules');
  assert.equal(typeof hell.extraRules, 'undefined', 'the hell base exposes no extraRules()');
  assert.equal(expert.EXTRA_RULES, undefined, 'the expert base carries no extra rules');
  assert.equal(hardEf.MODEL_ID, 'shape-shift-hard-ef');
  assert.equal(hardEf.DIFFICULTY, 'hard-ef');
  assert.equal(hellEfg.MODEL_ID, 'shape-shift-hell-efg');
  assert.equal(hellEfg.DIFFICULTY, 'hell-efg');
  assert.deepEqual(hardEf.extraRules().map((r) => r.id), ['E', 'F']);
  assert.deepEqual(hellEfg.extraRules().map((r) => r.id), ['E', 'F', 'G']);
});

test('the wrapped levels inherit their base geometry byte-for-byte', () => {
  for (const key of ['CANVAS', 'FOLD_SUM', 'WING_VALUES', 'CELL_IDS', 'LEFT_IDS', 'RIGHT_IDS', 'MIRROR_PAIRS', 'VEINS']) {
    assert.deepEqual(hardEf[key], hell[key], `hard-ef inherits ${key}`);
    assert.deepEqual(hellEfg[key], expert[key], `hell-efg inherits ${key}`);
  }
  assert.equal(hardEf.CELL_IDS.length, 24);
  assert.equal(hardEf.FOLD_SUM, 13);
  assert.equal(hellEfg.CELL_IDS.length, 28);
  assert.equal(hellEfg.FOLD_SUM, 15);
  // Hell-efg keeps the cross-wing veins (Rule D) the expert base declares.
  assert.equal(hellEfg.effectiveCrossVeins().length, 2);
  assert.equal(hardEf.effectiveCrossVeins, undefined, 'the 24-cell board has no cross veins');
});

test('an unconfigured family does not become a rule', () => {
  const onlyE = X.wrapModel(hell, { bridges: [['L1', 'R1'], ['L2', 'R2']] });
  assert.deepEqual(onlyE.extraRules().map((r) => r.id), ['E']);
  assert.equal(onlyE.ANCHORS, undefined, 'wrapModel itself adds no ANCHORS field');
});

/* --------------------------- the shrunk solution space --------------------------- */

test('every wrapped solution is a base solution that also satisfies every extra rule', () => {
  for (const model of [hardEf, hellEfg]) {
    const base = model === hardEf ? hell : expert;
    const baseKeys = new Set(base.solutionLefts().map((l) => base.serializeGivens(base.boardFromLeftWing(l))));
    for (const left of model.solutionLefts()) {
      const board = model.boardFromLeftWing(left);
      assert.ok(baseKeys.has(model.serializeGivens(board)), `${model.MODEL_ID}: a wrapped solution is a base solution`);
      for (const rule of model.extraRules()) assert.equal(rule.holds(board), true, `${model.MODEL_ID}: ${rule.id} holds`);
      assert.equal(model.isValidSolution(board), true, `${model.MODEL_ID}: isValidSolution agrees`);
    }
    assert.ok(model.solutionLefts().length < base.solutionLefts().length, `${model.MODEL_ID}: the extra rules shrink the space`);
  }
});

test('countSolutions({}) equals the wrapped solution-list length and solve({}) length', () => {
  assert.equal(hardEf.countSolutions({}), hardEf.solutionLefts().length);
  assert.equal(hardEf.solve({}).length, hardEf.solutionLefts().length);
  assert.equal(hellEfg.countSolutions({}), hellEfg.solutionLefts().length);
  assert.equal(hellEfg.solve({}).length, hellEfg.solutionLefts().length);
});

test('the recorded empty-clue-set counts are exactly the ones the evidence reports', () => {
  // hard-ef : 24-cell base 17424 -> 606 under E+F; dropping E gives 1342, dropping F gives 2274.
  assert.equal(hell.solutionLefts().length, 17424);
  assert.equal(hardEf.solutionLefts().length, 606);
  assert.equal(hardEf.countSolutionsExcept('E', {}), 1342);
  assert.equal(hardEf.countSolutionsExcept('F', {}), 2274);
  // hell-efg : 28-cell base 5670 -> 84 under E+F+G; dropping E gives 436, F 262, G 100.
  assert.equal(expert.solutionLefts().length, 5670);
  assert.equal(hellEfg.solutionLefts().length, 84);
  assert.equal(hellEfg.countSolutionsExcept('E', {}), 436);
  assert.equal(hellEfg.countSolutionsExcept('F', {}), 262);
  assert.equal(hellEfg.countSolutionsExcept('G', {}), 100);
});

/* ------------------------------ non-redundancy ------------------------------ */

test('extraNecessity proves each configured rule is strictly non-redundant on the empty board', () => {
  const hard = hardEf.extraNecessity({});
  assert.equal(hard.full, 606);
  assert.equal(hard.ENecessary, true, 'E frees solutions when dropped');
  assert.equal(hard.FNecessary, true, 'F frees solutions when dropped');
  assert.equal(hard.E, 1342);
  assert.equal(hard.F, 2274);

  const hellReport = hellEfg.extraNecessity({});
  assert.equal(hellReport.full, 84);
  assert.equal(hellReport.ENecessary, true);
  assert.equal(hellReport.FNecessary, true);
  assert.equal(hellReport.GNecessary, true);
  assert.equal(hellReport.E, 436);
  assert.equal(hellReport.F, 262);
  assert.equal(hellReport.G, 100);
});

/* --------------------------- violations & validation --------------------------- */

test('extraViolations flags the cells of a broken rule on an otherwise base-valid board', () => {
  // Find a base solution whose left wing breaks Rule E, then confirm the wrapper both flags it and
  // rejects the board while the base still calls it valid.
  const eRule = hardEf.extraRules().find((r) => r.id === 'E');
  const broken = hell.solutionLefts().find((left) => !eRule.holds(hell.boardFromLeftWing(left)));
  assert.ok(broken, 'the base solution space is strictly larger than the E-constrained one');
  const board = hell.boardFromLeftWing(broken);
  assert.equal(hell.isValidSolution(board), true, 'the base board is valid under A/B/C');
  assert.equal(hardEf.isValidSolution(board), false, 'the wrapper rejects it because E is broken');
  const flagged = hardEf.extraViolations(board);
  for (const c of eRule.cells) assert.ok(flagged.has(c), `cell ${c} of the broken rule is flagged`);
  assert.ok(flagged.size >= eRule.cells.length, 'at least the four bridge cells are flagged');
});

test('extraViolations stays silent when a rule is only partially filled', () => {
  const board = {};
  for (const id of hardEf.CELL_IDS) board[id] = null;
  // Partially fill one bridge so the rule cannot yet be judged.
  board[hardEf.extraRules()[0].cells[0]] = 1;
  assert.equal(hardEf.extraViolations(board).size, 0);
});

test('validatePuzzle on the wrapped model refuses an illegal clue and reports the empty board', () => {
  const empty = hellEfg.validatePuzzle({});
  assert.equal(empty.legal, true);
  assert.equal(empty.unique, false);
  assert.equal(empty.solutions, hellEfg.solutionLefts().length);
  // An out-of-domain clue is refused outright.
  assert.equal(hellEfg.validatePuzzle({ L1: 99 }).legal, false);
});

/* ------------------------------ symmetry ------------------------------ */

test('the geometric symmetry group is exactly identity + mirror (no half-turn)', () => {
  for (const model of [hardEf, hellEfg]) {
    const ids = model.geometricSymmetries().map((g) => g.id).sort();
    assert.deepEqual(ids, ['identity', 'mirror'], `${model.MODEL_ID}`);
  }
});

test('the full rule-preserving group has order 4 and collapses a mirror image to one signature', () => {
  const transforms = hellEfg.symmetryTransforms();
  assert.equal(transforms.length, 4);
  const givens = { L3: 3, R12: 12, L9: 9, R8: 8 };
  const mirrored = hellEfg.applySymmetry(givens, transforms.find((t) => t.id === 'mirror+identity'));
  assert.notEqual(hellEfg.serializeGivens(givens), hellEfg.serializeGivens(mirrored), 'the two clue sets differ as text');
  assert.equal(hellEfg.canonicalSignature(givens), hellEfg.canonicalSignature(mirrored), 'yet they are one puzzle');
  assert.equal(hellEfg.equivalenceKind(givens, mirrored), 'mirror+identity');
});

/* ------------------- the chosen anchors: spread + shared nodes ------------------- */

test('each wrapped level keeps at least one cell shared between two of its rules', () => {
  const hardRules = hardEf.extraRules();
  const eCells = new Set(hardRules.find((r) => r.id === 'E').cells);
  const fCells = hardRules.find((r) => r.id === 'F').cells;
  assert.ok(fCells.some((c) => eCells.has(c)), 'hard-ef: E and F share a node (R6 / R12)');

  const hellRules = hellEfg.extraRules();
  const cellsOf = (id) => new Set(hellRules.find((r) => r.id === id).cells);
  const hE = cellsOf('E');
  const hF = cellsOf('F');
  const hG = cellsOf('G');
  assert.ok([...hF].some((c) => hE.has(c)), 'hell-efg: E and F share a node (L9)');
  assert.ok([...hG].some((c) => hF.has(c)), 'hell-efg: F and G share a node (R2)');
  assert.ok([...hG].some((c) => hE.has(c)), 'hell-efg: E and G share a node (L9)');
});
