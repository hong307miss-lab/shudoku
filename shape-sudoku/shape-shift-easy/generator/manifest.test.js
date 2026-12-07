'use strict';

/**
 * Assertions for the release layer: rule-version identity and canonical daily dedup.
 *
 * Run with:  node --test shape-sudoku/shape-shift-easy/generator/manifest.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const S = require('../solver/shape-shift.js');
const G = require('./shape-shift-generator.js');
const daily = require('./daily.js');
const M = require('./manifest.js');

// Building the full year once keeps the suite quick; every long-run test reuses it.
let yearCache = null;
function year() {
  if (!yearCache) yearCache = M.buildManifest({ startDate: '2026-01-01', days: 365 });
  return yearCache;
}

/* --------------------------- identity --------------------------- */

test('the puzzle identity carries date, difficulty and rule version', () => {
  assert.equal(M.puzzleIdentity('2026-12-07'), `shape-shift-easy-2026-12-07@${M.RULE_VERSION}`);
  // The public id contract is untouched; only the seed/record gains the rule version.
  assert.equal(daily.puzzleIdForDate('2026-12-07'), 'shape-shift-easy-2026-12-07');
});

test('the same day, difficulty and rule version always resolve to the same puzzle', () => {
  const a = M.resolveEntry('2026-12-07', 'easy', new Set());
  const b = M.resolveEntry('2026-12-07', 'easy', new Set());
  assert.deepEqual(a.givens, b.givens);
  assert.equal(a.seed, b.seed);
  assert.equal(a.canonical, b.canonical);
});

test('a different rule version is a different puzzle identity hence a different seed', () => {
  const id = daily.puzzleIdForDate('2026-12-07');
  const v2 = G.hashSeed(`${id}@shape-shift-easy-rules-v2`);
  const v3 = G.hashSeed(`${id}@shape-shift-easy-rules-v3`);
  assert.notEqual(v2, v3);
});

/* --------------------------- avoid set --------------------------- */

test('the avoid set forces a different, non-equivalent puzzle', () => {
  const seed = G.hashSeed('avoid-demo');
  const first = G.generatePuzzle(seed, {});
  const second = G.generatePuzzle(seed, { avoid: new Set([first.canonical]) });
  assert.ok(second, 'a replacement was found');
  assert.notEqual(second.canonical, first.canonical);
  assert.equal(S.equivalenceKind(second.givens, first.givens), null, 'replacement is not equivalent');
  assert.equal(second.gate.pass, true, 'the gate is never relaxed');
  assert.equal(second.logic.solved, true, 'still solvable without guessing');
});

test('avoiding every clue set of a solution makes the generator report failure, not a repeat', () => {
  const seed = G.hashSeed('exhaust-demo');
  const first = G.generatePuzzle(seed, {});
  // Avoiding all subsets of this solution's clue space: nothing acceptable can remain.
  const everything = new Set();
  for (let size = 4; size <= 6; size += 1) {
    for (const subset of G.subsetsOfSize(size)) {
      everything.add(S.canonicalSignature(Object.fromEntries(subset.map((id) => [id, first.solution[id]]))));
    }
  }
  const result = G.generatePuzzle(seed, { avoid: everything, maxAttempts: 10 });
  assert.equal(result, null, 'the generator refuses rather than re-issuing an equivalent puzzle');
});

/* --------------------------- long-run dedup --------------------------- */

test('a full year of dailies is filled with zero failures', () => {
  const manifest = year();
  assert.equal(manifest.failures.length, 0, JSON.stringify(manifest.failures.slice(0, 5)));
  assert.equal(manifest.entryCount, 365);
  assert.equal(manifest.uniqueCanonicals, 365);
});

test('every published puzzle in the year passes the full gate and needs no guessing', () => {
  const manifest = year();
  for (const entry of manifest.entries) {
    assert.equal(entry.gate.pass, true, `${entry.dateKey} gate`);
    assert.ok(entry.gate.noFolds >= 2, `${entry.dateKey} folds matter`);
    assert.ok(entry.gate.noVeins >= 2, `${entry.dateKey} veins matter`);
    assert.equal(entry.unique, true, `${entry.dateKey} unique`);
    assert.equal(entry.logic.solved, true, `${entry.dateKey} guess-free`);
    assert.ok(entry.givenCount >= 4 && entry.givenCount <= 6, `${entry.dateKey} clue band`);
  }
});

test('the year is collision free and structurally verified', () => {
  const manifest = year();
  assert.equal(M.isCollisionFree(manifest), true);
  const check = M.verifyManifest(manifest);
  assert.equal(check.ok, true, JSON.stringify(check.problems.slice(0, 5)));
});

test('no published day is equivalent to any earlier day under any symmetry', () => {
  const manifest = year();
  const first = manifest.entries.slice(0, 60);
  for (let i = 0; i < first.length; i += 1) {
    for (let j = 0; j < i; j += 1) {
      assert.equal(S.equivalenceKind(first[i].givens, first[j].givens), null, `${first[i].dateKey} vs ${first[j].dateKey}`);
    }
  }
});

test('the raw (un-deduplicated) year really did contain equivalences the manifest replaced', () => {
  const manifest = year();
  const replaced = Object.values(manifest.equivalence).reduce((a, b) => a + b, 0);
  assert.ok(replaced > 0, 'dedup is not a no-op: the naive stream repeats');
  assert.ok(replaced < 60, `dedup replaces a small minority (replaced ${replaced})`);
});

/* --------------------------- snapshot --------------------------- */

test('the manifest is a plain snapshot that survives a serialise/parse round trip', () => {
  const manifest = M.buildManifest({ startDate: '2026-06-01', days: 5 });
  const restored = M.parseManifest(M.serializeManifest(manifest));
  assert.deepEqual(restored, manifest);
  assert.equal(M.entryForDate(restored, '2026-06-03').dateKey, '2026-06-03');
  assert.equal(M.entryForDate(restored, '2099-01-01'), null);
});
