'use strict';

/**
 * Reproducible assertions for the round-10-final difficulty regrade.
 *
 * The regrade is a naming layer, so the tests are about two things only:
 *   1. the tier -> stream key mapping, on the season boundary and pinned both ways;
 *   2. data protection - the four shipped stream keys keep their board, their rule version, their
 *      daily stream and their historical label, and the only new key is additive.
 *
 * Run with:  node --test shape-sudoku/shape-shift-easy/solver/difficulty-regrade.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const R = require('./difficulty-regrade.js');
const { modelFor } = require('./model.js');
const { ruleVersionFor } = require('../generator/manifest.js');
const daily = require('../generator/daily.js');

const LEGACY_KEYS = ['easy', 'medium', 'hard', 'hell'];
const RANKED_STREAM_KEYS = ['medium', 'hard', 'hell', 'hell-expert'];

test('the season boundary is the Tokyo day 2026-12-20', () => {
  assert.equal(R.REGRADE_SEASON_START, '2026-12-20');
  assert.equal(R.isSeasonDate('2026-12-19'), false);
  assert.equal(R.isSeasonDate('2026-12-20'), true);
  assert.equal(R.isSeasonDate('2027-01-01'), true);
  assert.equal(R.isSeasonDate('not-a-date'), false);
});

test('before the season date the four legacy tiers are live and unchanged', () => {
  const tiers = R.tiersForDate('2026-12-19');
  assert.deepEqual(tiers.map((t) => t.tier), ['easy', 'medium', 'hard', 'hell']);
  // Identity mapping: the tier id and the stream key are the same, so nothing is reinterpreted.
  for (const tier of tiers) assert.equal(tier.tier, tier.streamKey);
  assert.equal(R.isRegradeActive('2026-12-19'), false);
});

test('from the season date on, the new tiers map display names to the stable stream keys', () => {
  const tiers = R.tiersForDate('2026-12-20');
  assert.deepEqual(tiers.map((t) => t.tier), ['beginner', 'easy', 'medium', 'hard', 'hell']);
  assert.deepEqual(tiers.map((t) => t.streamKey), ['easy', 'medium', 'hard', 'hell', 'hell-expert']);
  assert.equal(R.isRegradeActive('2026-12-20'), true);

  assert.equal(R.streamKeyForTier('2026-12-20', 'easy'), 'medium');
  assert.equal(R.streamKeyForTier('2026-12-20', 'medium'), 'hard');
  assert.equal(R.streamKeyForTier('2026-12-20', 'hard'), 'hell');
  assert.equal(R.streamKeyForTier('2026-12-20', 'hell'), 'hell-expert');
});

test('Beginner is reachable but is not a ranked daily tier', () => {
  const beginner = R.tierForId('2026-12-20', 'beginner');
  assert.equal(beginner.streamKey, 'easy');
  assert.equal(beginner.beginner, true);
  assert.equal(beginner.ranking, false);

  const ranked = R.rankedTiersForDate('2026-12-20');
  assert.deepEqual(ranked.map((t) => t.streamKey), RANKED_STREAM_KEYS);
  assert.equal(ranked.some((t) => t.beginner), false);
  assert.equal(ranked.length, 4);
});

test('the season layout can be pinned on or off regardless of the date', () => {
  assert.equal(R.isRegradeActive('2026-12-19', { forced: true }), true);
  assert.equal(R.isRegradeActive('2030-01-01', { forced: false }), false);
  assert.deepEqual(R.tiersForDate('2026-12-19', { forced: true }).map((t) => t.streamKey), ['easy', 'medium', 'hard', 'hell', 'hell-expert']);
  assert.deepEqual(R.tiersForDate('2030-01-01', { forced: false }).map((t) => t.streamKey), LEGACY_KEYS);
});

/* ------------------------------- data protection ------------------------------ */

test('the data-protection report shows the four shipped keys survive and only one is new', () => {
  const report = R.dataProtectionReport();
  assert.equal(report.preservedLegacyKeys, true);
  assert.deepEqual(report.addedStreamKeys, ['hell-expert']);
  assert.deepEqual(report.renamedStreamKeys, []);
  assert.deepEqual(report.legacyKeys, LEGACY_KEYS);
  assert.deepEqual(report.seasonKeys, ['easy', 'medium', 'hard', 'hell', 'hell-expert']);
});

test('a historical record keeps the label its stream key was shipped under forever', () => {
  // The label a stored result of stream key `hell` renders is "Hell", before and after the season.
  assert.equal(R.legacyLabelForStreamKey('hell'), 'Hell');
  assert.equal(R.legacyLabelForStreamKey('hard'), 'Hard');
  assert.equal(R.legacyLabelForStreamKey('medium'), 'Medium');
  assert.equal(R.legacyLabelForStreamKey('easy'), 'Easy');
  // A key shipped after the regrade is new, so reading a stored result back gives the key itself.
  assert.equal(R.legacyLabelForStreamKey('hell-expert'), 'hell-expert');
});

test('every legacy stream key keeps its board, rule version and daily id across the season', () => {
  const expectedBoard = { easy: 12, medium: 16, hard: 20, hell: 24 };
  for (const key of LEGACY_KEYS) {
    // Geometry is chosen by stream key, never by tier, so it cannot move under the regrade.
    assert.equal(modelFor(key).CELL_IDS.length, expectedBoard[key], key);
    // The rule version is keyed by stream key, so a save / daily seed can never be reinterpreted.
    assert.equal(ruleVersionFor(key), `shape-shift-${key}-rules-${key === 'easy' ? 'v3' : 'v1'}`, key);
  }
  // The public daily id for a date is a pure function of the stream key, not of the tier.
  assert.equal(daily.puzzleIdForDate('2026-12-19', 'hell'), 'shape-shift-hell-2026-12-19');
  assert.equal(daily.puzzleIdForDate('2026-12-25', 'hell'), 'shape-shift-hell-2026-12-25');
});

test('the new expert stream key is a real, separate model with its own identity', () => {
  const expert = modelFor('hell-expert');
  assert.equal(expert.CELL_IDS.length, 28);
  assert.equal(expert.MODEL_ID, 'shape-shift-hell-expert');
  assert.equal(ruleVersionFor('hell-expert'), 'shape-shift-hell-expert-rules-v1');
  assert.equal(daily.puzzleIdForDate('2026-12-25', 'hell-expert'), 'shape-shift-hell-expert-2026-12-25');
  // It is never the old Hell model under a new name.
  assert.notEqual(expert, modelFor('hell'));
});

test('every tier the UI can render resolves to a registered model', () => {
  for (const date of ['2026-12-19', '2026-12-20']) {
    for (const tier of R.tiersForDate(date)) {
      const model = modelFor(tier.streamKey);
      assert.ok(model && model.CELL_IDS.length > 0, `${date} ${tier.tier} -> ${tier.streamKey}`);
    }
  }
});
