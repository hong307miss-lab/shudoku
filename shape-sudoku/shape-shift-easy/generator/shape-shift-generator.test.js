'use strict';

/**
 * Reproducible assertions for the round-2 generator and the daily challenge contract.
 *
 * Run with:  node --test shape-sudoku/shape-shift-easy/generator/shape-shift-generator.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const S = require('../solver/shape-shift.js');
const L = require('../solver/logic-solver.js');
const G = require('./shape-shift-generator.js');
const daily = require('./daily.js');

/* ------------------------------- rng ------------------------------- */

test('the PRNG is deterministic for a given seed', () => {
  const a = G.makeRng(12345);
  const b = G.makeRng(12345);
  const seqA = [a(), a(), a()];
  const seqB = [b(), b(), b()];
  assert.deepEqual(seqA, seqB);
  const c = G.makeRng(12346);
  assert.notDeepEqual(seqA, [c(), c(), c()]);
});

test('hashSeed is stable and unsigned 32-bit', () => {
  assert.equal(G.hashSeed('shape-shift-easy-2026-12-07'), G.hashSeed('shape-shift-easy-2026-12-07'));
  assert.ok(G.hashSeed('x') >= 0 && G.hashSeed('x') <= 0xffffffff);
});

/* ---------------------------- generator ---------------------------- */

test('generateSolution always returns a rule-valid complete board', () => {
  const rng = G.makeRng(7);
  for (let i = 0; i < 50; i += 1) {
    assert.equal(S.isValidSolution(G.generateSolution(rng)), true);
  }
});

test('every generated puzzle passes the full gate and is solvable without guessing', () => {
  for (let seed = 0; seed < 300; seed += 1) {
    const puzzle = G.generatePuzzle(seed);
    assert.ok(puzzle, `seed ${seed} produced a puzzle`);
    assert.equal(puzzle.legal, true, `seed ${seed} legal`);
    assert.equal(puzzle.unique, true, `seed ${seed} unique`);
    assert.equal(puzzle.gate.pass, true, `seed ${seed} gate`);
    assert.ok(puzzle.gate.noFolds >= 2, `seed ${seed} fold necessity`);
    assert.ok(puzzle.gate.noVeins >= 2, `seed ${seed} vein necessity`);
    assert.equal(puzzle.logic.solved, true, `seed ${seed} no guessing`);
  }
});

test('every generated puzzle actually uses both rule families when a human solves it', () => {
  for (let seed = 0; seed < 300; seed += 1) {
    const puzzle = G.generatePuzzle(seed);
    assert.equal(puzzle.logic.usedRuleB, true, `seed ${seed} uses fold`);
    assert.equal(puzzle.logic.usedRuleC, true, `seed ${seed} uses veins`);
  }
});

test('generated clues agree with the generated solution and land in the Easy band', () => {
  for (let seed = 0; seed < 300; seed += 1) {
    const { givens, solution } = G.generatePuzzle(seed);
    for (const [id, v] of Object.entries(givens)) assert.equal(solution[id], v);
    const count = Object.keys(givens).length;
    assert.ok(G.EASY_SIZES.includes(count), `seed ${seed} clue count ${count} in the Easy band [${G.EASY_SIZES.join(',')}]`);
  }
});

test('the search is bounded and only rarely needs the deterministic fallback', () => {
  let maxAttempts = 0;
  let fallbackCount = 0;
  for (let seed = 0; seed < 300; seed += 1) {
    const puzzle = G.generatePuzzle(seed);
    maxAttempts = Math.max(maxAttempts, puzzle.attempts);
    if (puzzle.usedFallback) fallbackCount += 1;
    assert.ok(puzzle.attempts <= 1 + G.DEFAULT_MAX_ATTEMPTS + 3 * 1000, 'attempts stay finite');
  }
  assert.ok(maxAttempts < G.DEFAULT_MAX_ATTEMPTS, `random stage found puzzles within ${G.DEFAULT_MAX_ATTEMPTS} attempts (max seen ${maxAttempts})`);
  assert.equal(fallbackCount, 0, 'fallback was not needed for any Easy seed');
});

test('rejections were real: the gate turns away a large share of candidate clue sets', () => {
  let totalRejections = 0;
  for (let seed = 0; seed < 300; seed += 1) totalRejections += G.generatePuzzle(seed).rejections;
  assert.ok(totalRejections > 0, 'some candidates were rejected');
});

test('the same seed always reproduces the same puzzle', () => {
  const a = G.generatePuzzle(20261207);
  const b = G.generatePuzzle(20261207);
  assert.deepEqual(a.givens, b.givens);
  assert.deepEqual(a.solution, b.solution);
  assert.equal(a.attempts, b.attempts);
});

/* ------------------------------ daily ------------------------------ */

test('puzzle id follows the shape-shift-easy-YYYY-MM-DD contract', () => {
  assert.equal(daily.puzzleIdForDate('2026-12-07'), 'shape-shift-easy-2026-12-07');
  assert.equal(daily.puzzleIdForDate(new Date('2026-12-07T03:00:00+09:00')), 'shape-shift-easy-2026-12-07');
});

test('the date key is computed on the Asia/Tokyo calendar, not UTC', () => {
  const instant = new Date('2026-12-06T16:00:00Z');
  assert.equal(daily.dateKeyInTimeZone(instant), '2026-12-07');
  assert.equal(daily.dateKeyInTimeZone(instant, 'UTC'), '2026-12-06');
});

test('the same day returns the same puzzle and the same id (no second puzzle on refresh)', () => {
  const first = daily.dailyPuzzle('2026-12-07');
  const second = daily.dailyPuzzle('2026-12-07');
  assert.equal(first.id, second.id);
  assert.equal(first.seed, second.seed);
  assert.deepEqual(first.puzzle.givens, second.puzzle.givens);
  assert.equal(first.puzzle.gate.pass, true);
});

test('the next day yields a new id, a new seed and a new puzzle', () => {
  const today = daily.dailyPuzzle('2026-12-07');
  const tomorrow = daily.dailyPuzzle(daily.nextDateKey('2026-12-07'));
  assert.equal(tomorrow.id, 'shape-shift-easy-2026-12-08');
  assert.notEqual(today.id, tomorrow.id);
  assert.notEqual(today.seed, tomorrow.seed);
  assert.notDeepEqual(today.puzzle.givens, tomorrow.puzzle.givens);
});

test('every day in a run is ok, gated, unique and guess-free', () => {
  let key = '2026-01-01';
  for (let i = 0; i < 45; i += 1) {
    const day = daily.dailyPuzzle(key);
    assert.equal(day.ok, true, `${key} generated`);
    assert.equal(day.puzzle.legal, true, `${key} legal`);
    assert.equal(day.puzzle.unique, true, `${key} unique`);
    assert.equal(day.puzzle.gate.pass, true, `${key} gate`);
    assert.equal(day.puzzle.logic.solved, true, `${key} no guessing`);
    assert.equal(day.id, `shape-shift-easy-${key}`);
    key = daily.nextDateKey(key);
  }
});

test('Medium generates its own gated, guess-free board that asks for real work', () => {
  const day = daily.dailyPuzzle('2026-12-07', { difficulty: 'medium' });
  assert.equal(day.ok, true);
  assert.equal(day.id, 'shape-shift-medium-2026-12-07');
  assert.equal(day.puzzle.legal, true);
  assert.equal(day.puzzle.unique, true);
  assert.equal(day.puzzle.gate.pass, true);
  assert.equal(day.puzzle.gate.noFolds >= 2, true, 'fold rule necessary');
  assert.equal(day.puzzle.gate.noVeins >= 2, true, 'vein rule necessary');
  assert.equal(day.puzzle.logic.solved, true);
  assert.ok(G.MEDIUM_SIZES.includes(day.puzzle.givenCount), `givens ${day.puzzle.givenCount} in the Medium band`);
  assert.ok(day.puzzle.logic.stepCount >= G.MEDIUM_MIN_STEPS,
    `Medium needs at least ${G.MEDIUM_MIN_STEPS} deductions, got ${day.puzzle.logic.stepCount}`);
});

test('Medium and Easy are different boards from the same day', () => {
  const easy = daily.dailyPuzzle('2026-12-07', { difficulty: 'easy' });
  const medium = daily.dailyPuzzle('2026-12-07', { difficulty: 'medium' });
  assert.notEqual(easy.id, medium.id);
  assert.notDeepEqual(easy.puzzle.givens, medium.puzzle.givens);
});

test('Hard generates its own gated, guess-free twenty-cell butterfly', () => {
  const day = daily.dailyPuzzle('2026-12-07', { difficulty: 'hard' });
  assert.equal(day.ok, true);
  assert.equal(day.id, 'shape-shift-hard-2026-12-07');
  assert.equal(day.puzzle.legal, true);
  assert.equal(day.puzzle.unique, true);
  assert.equal(day.puzzle.gate.pass, true);
  assert.equal(day.puzzle.gate.noFolds >= 2, true, 'fold rule necessary');
  assert.equal(day.puzzle.gate.noVeins >= 2, true, 'vein rule necessary');
  assert.equal(day.puzzle.logic.solved, true);
  assert.ok(G.HARD_SIZES.includes(day.puzzle.givenCount), `givens ${day.puzzle.givenCount} in the Hard band`);
  assert.ok(day.puzzle.logic.stepCount >= G.HARD_MIN_STEPS,
    `Hard needs at least ${G.HARD_MIN_STEPS} deductions, got ${day.puzzle.logic.stepCount}`);
});

test('Hard, Medium and Easy are different boards from the same day', () => {
  const easy = daily.dailyPuzzle('2026-12-07', { difficulty: 'easy' });
  const medium = daily.dailyPuzzle('2026-12-07', { difficulty: 'medium' });
  const hard = daily.dailyPuzzle('2026-12-07', { difficulty: 'hard' });
  assert.notEqual(hard.id, easy.id);
  assert.notEqual(hard.id, medium.id);
  assert.notDeepEqual(hard.puzzle.givens, medium.puzzle.givens);
  assert.notDeepEqual(hard.puzzle.givens, easy.puzzle.givens);
});

test('Hell generates its own gated, guess-free twenty-four-cell butterfly', () => {
  const day = daily.dailyPuzzle('2026-12-07', { difficulty: 'hell' });
  assert.equal(day.ok, true);
  assert.equal(day.id, 'shape-shift-hell-2026-12-07');
  assert.equal(day.puzzle.legal, true);
  assert.equal(day.puzzle.unique, true);
  assert.equal(day.puzzle.gate.pass, true);
  assert.equal(day.puzzle.gate.noFolds >= 2, true, 'fold rule necessary');
  assert.equal(day.puzzle.gate.noVeins >= 2, true, 'vein rule necessary');
  assert.equal(day.puzzle.logic.solved, true);
  assert.ok(G.HELL_SIZES.includes(day.puzzle.givenCount), `givens ${day.puzzle.givenCount} in the Hell band`);
  assert.ok(day.puzzle.logic.stepCount >= G.HELL_MIN_STEPS,
    `Hell needs at least ${G.HELL_MIN_STEPS} deductions, got ${day.puzzle.logic.stepCount}`);
});

test('Hell, Hard, Medium and Easy are different boards from the same day', () => {
  const easy = daily.dailyPuzzle('2026-12-07', { difficulty: 'easy' });
  const medium = daily.dailyPuzzle('2026-12-07', { difficulty: 'medium' });
  const hard = daily.dailyPuzzle('2026-12-07', { difficulty: 'hard' });
  const hell = daily.dailyPuzzle('2026-12-07', { difficulty: 'hell' });
  assert.notEqual(hell.id, easy.id);
  assert.notEqual(hell.id, medium.id);
  assert.notEqual(hell.id, hard.id);
  assert.notDeepEqual(hell.puzzle.givens, hard.puzzle.givens);
  assert.notDeepEqual(hell.puzzle.givens, medium.puzzle.givens);
  assert.notDeepEqual(hell.puzzle.givens, easy.puzzle.givens);
});

test('every implemented difficulty resolves a puzzle id, and unknown names refuse', () => {
  for (const difficulty of daily.IMPLEMENTED_DIFFICULTIES) {
    assert.equal(typeof daily.puzzleIdForDate('2026-12-07', difficulty), 'string');
  }
  assert.throws(() => daily.puzzleIdForDate('2026-12-07', 'impossible'), /Unknown difficulty/);
});

/* --------------------------- logic solver --------------------------- */

test('the logic solver cannot finish a puzzle that genuinely needs a guess', () => {
  // No givens at all: nothing to propagate from, so it must not claim to be solved.
  const result = L.logicSolve({});
  assert.equal(result.solved, false);
  assert.equal(result.needsGuessing, true);
});
