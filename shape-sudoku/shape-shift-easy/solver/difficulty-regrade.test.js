'use strict';

/**
 * Reproducible assertions for the V3 difficulty regrade.
 *
 * The regrade is a naming layer, so the tests are about three things only:
 *   1. the tier -> stream key mapping, on the season boundary and pinned both ways;
 *   2. the Medium DUAL VARIANT: a pre-determined, date-stable 20-cell / 24-cell pick that is the same
 *      for every player on a day and never mixes the two boards;
 *   3. data protection - the four shipped stream keys keep their board, rule version, daily stream
 *      and historical label, and the only new keys are additive.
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
const SEASON_STREAM_KEYS = ['easy', 'medium', 'hard', 'hell', 'hard-ef', 'hell-efg'];

test('the season boundary is the stamped release day 2026-12-19', () => {
  assert.equal(R.REGRADE_SEASON_START, '2026-12-19');
  assert.equal(R.isSeasonDate('2026-12-18'), false);
  assert.equal(R.isSeasonDate('2026-12-19'), true);
  assert.equal(R.isSeasonDate('2027-01-01'), true);
  assert.equal(R.isSeasonDate('not-a-date'), false);
});

test('before the season date the four legacy tiers are live and unchanged', () => {
  const tiers = R.tiersForDate('2026-12-18');
  assert.deepEqual(tiers.map((t) => t.tier), ['easy', 'medium', 'hard', 'hell']);
  // Identity mapping: the tier id and the stream key are the same, so nothing is reinterpreted.
  for (const tier of tiers) assert.equal(tier.tier, tier.streamKey);
  assert.equal(R.isRegradeActive('2026-12-18'), false);
});

test('from the season date on, the new tiers map display names to the stable stream keys', () => {
  const tiers = R.tiersForDate('2026-12-19');
  assert.deepEqual(tiers.map((t) => t.tier), ['beginner', 'easy', 'medium', 'hard', 'hell']);
  assert.equal(R.isRegradeActive('2026-12-19'), true);

  assert.equal(R.streamKeyForTier('2026-12-19', 'beginner'), 'easy');
  assert.equal(R.streamKeyForTier('2026-12-19', 'easy'), 'medium');
  assert.equal(R.streamKeyForTier('2026-12-19', 'hard'), 'hard-ef');
  assert.equal(R.streamKeyForTier('2026-12-19', 'hell'), 'hell-efg');
});

test('the Medium tier is a dual variant chosen by a pre-determined, date-stable mapping', () => {
  // The Medium tier carries both candidate stream keys and resolves to exactly one per day.
  const mediumTier = R.tierForId('2026-12-19', 'medium');
  assert.deepEqual(mediumTier.variants, R.MEDIUM_VARIANTS);
  assert.ok(R.MEDIUM_VARIANTS.includes(mediumTier.streamKey));

  // The same day always resolves to the same variant (every player sees the same board).
  assert.equal(R.mediumVariantForDate('2026-12-19'), R.mediumVariantForDate('2026-12-19'));
  // Consecutive days alternate, so both boards are exercised inside one cycle.
  const a = R.mediumVariantForDate('2026-12-19');
  const b = R.mediumVariantForDate('2026-12-20');
  assert.notEqual(a, b);
  assert.equal(a, 'hard');
  assert.equal(b, 'hell');
  // And the resolved stream key matches the variant, never a merged board.
  assert.equal(R.streamKeyForTier('2026-12-19', 'medium'), 'hard');
  assert.equal(R.streamKeyForTier('2026-12-20', 'medium'), 'hell');
  // The two variants are physically different boards.
  assert.equal(modelFor('hard').CELL_IDS.length, 20);
  assert.equal(modelFor('hell').CELL_IDS.length, 24);
});

test('Beginner is reachable but is not a ranked daily tier', () => {
  const beginner = R.tierForId('2026-12-19', 'beginner');
  assert.equal(beginner.streamKey, 'easy');
  assert.equal(beginner.beginner, true);
  assert.equal(beginner.ranking, false);

  const ranked = R.rankedTiersForDate('2026-12-19');
  assert.deepEqual(ranked.map((t) => t.streamKey), ['medium', R.mediumVariantForDate('2026-12-19'), 'hard-ef', 'hell-efg']);
  assert.equal(ranked.some((t) => t.beginner), false);
  assert.equal(ranked.length, 4);
});

test('the season layout can be pinned on or off regardless of the date', () => {
  assert.equal(R.isRegradeActive('2026-12-18', { forced: true }), true);
  assert.equal(R.isRegradeActive('2030-01-01', { forced: false }), false);
  assert.deepEqual(R.tiersForDate('2026-12-18', { forced: true }).map((t) => t.streamKey),
    ['easy', 'medium', R.mediumVariantForDate('2026-12-18'), 'hard-ef', 'hell-efg']);
  assert.deepEqual(R.tiersForDate('2030-01-01', { forced: false }).map((t) => t.streamKey), LEGACY_KEYS);
});

/* ------------------------------- data protection ------------------------------ */

test('the data-protection report shows the four shipped keys survive and only two are new', () => {
  const report = R.dataProtectionReport();
  assert.equal(report.preservedLegacyKeys, true);
  assert.deepEqual(report.addedStreamKeys, ['hard-ef', 'hell-efg']);
  assert.deepEqual(report.renamedStreamKeys, []);
  assert.deepEqual(report.legacyKeys, LEGACY_KEYS);
  assert.deepEqual(report.seasonKeys, SEASON_STREAM_KEYS);
  assert.deepEqual(report.mediumVariants, ['hard', 'hell']);
});

test('a historical record keeps the label its stream key was shipped under forever', () => {
  // The label a stored result of stream key `hell` renders is "Hell", before and after the season.
  assert.equal(R.legacyLabelForStreamKey('hell'), 'Hell');
  assert.equal(R.legacyLabelForStreamKey('hard'), 'Hard');
  assert.equal(R.legacyLabelForStreamKey('medium'), 'Medium');
  assert.equal(R.legacyLabelForStreamKey('easy'), 'Easy');
  // The round-10 expert board was shown as "Hell"; its stored result keeps reading "Hell".
  assert.equal(R.legacyLabelForStreamKey('hell-expert'), 'Hell');
  // An unknown key falls back to the key itself.
  assert.equal(R.legacyLabelForStreamKey('made-up-key'), 'made-up-key');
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
  assert.equal(daily.puzzleIdForDate('2026-12-18', 'hell'), 'shape-shift-hell-2026-12-18');
  assert.equal(daily.puzzleIdForDate('2026-12-25', 'hell'), 'shape-shift-hell-2026-12-25');
});

test('the two new V3 stream keys are real, separate models with their own identity', () => {
  const hardEf = modelFor('hard-ef');
  assert.equal(hardEf.CELL_IDS.length, 24);
  assert.equal(hardEf.MODEL_ID, 'shape-shift-hard-ef');
  assert.equal(ruleVersionFor('hard-ef'), 'shape-shift-hard-ef-rules-v1');
  assert.equal(daily.puzzleIdForDate('2026-12-25', 'hard-ef'), 'shape-shift-hard-ef-2026-12-25');

  const hellEfg = modelFor('hell-efg');
  assert.equal(hellEfg.CELL_IDS.length, 28);
  assert.equal(hellEfg.MODEL_ID, 'shape-shift-hell-efg');
  assert.equal(ruleVersionFor('hell-efg'), 'shape-shift-hell-efg-rules-v1');
  assert.equal(daily.puzzleIdForDate('2026-12-25', 'hell-efg'), 'shape-shift-hell-efg-2026-12-25');

  // The new 24-cell Hard is never the old 24-cell Hell under a new name, and vice versa.
  assert.notEqual(hardEf, modelFor('hell'));
  assert.notEqual(hellEfg, modelFor('hell-expert'));
});

test('every tier the UI can render resolves to a registered model', () => {
  for (const date of ['2026-12-18', '2026-12-19', '2026-12-20']) {
    for (const tier of R.tiersForDate(date)) {
      const model = modelFor(tier.streamKey);
      assert.ok(model && model.CELL_IDS.length > 0, `${date} ${tier.tier} -> ${tier.streamKey}`);
    }
  }
});
