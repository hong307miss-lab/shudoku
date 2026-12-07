'use strict';

/**
 * Reproducible assertions for the recorded logic solver.
 *
 * Run with:  node --test shape-sudoku/shape-shift-easy/solver/logic-solver.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const S = require('./shape-shift.js');
const L = require('./logic-solver.js');

test('domains start as 1..6 and shrink to the given value', () => {
  const domains = L.domainsFromGivens({ L1: 3 });
  assert.deepEqual([...domains.L1], [3]);
  assert.deepEqual([...domains.L2].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6]);
});

test('the worked example is solved by pure logic and uses all three rule families', () => {
  const result = L.logicSolve({ L1: 1, L2: 2, L4: 4 });
  assert.equal(result.solved, true);
  assert.equal(result.needsGuessing, false);
  assert.equal(result.usedRuleA, true);
  assert.equal(result.usedRuleB, true);
  assert.equal(result.usedRuleC, true);
  assert.deepEqual(result.unsolvedCells, []);
});

test('the solved board equals the unique full-rule solution', () => {
  const givens = { L1: 1, L2: 2, L4: 4 };
  const solved = L.logicSolve(givens).board;
  const expected = S.solve(givens)[0];
  assert.deepEqual(solved, expected);
});

test('every step names its rule and the candidates it removed', () => {
  const result = L.logicSolve({ L1: 1, L2: 2, L4: 4 });
  assert.ok(result.steps.length > 0);
  for (const step of result.steps) {
    assert.ok(['A', 'B', 'C'].includes(step.rule), `rule ${step.rule}`);
    assert.ok(S.CELL_IDS.includes(step.cell), `cell ${step.cell}`);
    assert.ok(Array.isArray(step.removed) && step.removed.length > 0);
    assert.equal(typeof step.detail, 'string');
  }
  // The vein and fold steps are individually visible, which is what the difficulty read-out needs.
  assert.ok(result.steps.some((s) => s.rule === 'B' && /7-v/.test(s.detail)));
  assert.ok(result.steps.some((s) => s.rule === 'C' && /monotonic/.test(s.detail)));
});

test('requiredRuleFamilies lists exactly the families a human has to apply', () => {
  const { families } = L.requiredRuleFamilies({ L1: 1, L2: 2, L4: 4 });
  assert.deepEqual(families, ['A', 'B', 'C']);
});

test('a puzzle with nothing to propagate is reported as needing a guess', () => {
  const result = L.logicSolve({});
  assert.equal(result.solved, false);
  assert.equal(result.needsGuessing, true);
  assert.equal(result.unsolvedCells.length, 12);
});

test('the logic solver never claims a board that violates the rules', () => {
  // L1 and L2 both fixed to 1 is illegal; propagation by Rule A must empty L2 and stay unsolved.
  const result = L.logicSolve({ L1: 1, L2: 1 });
  assert.equal(result.solved, false);
});
