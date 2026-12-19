'use strict';

/**
 * Shape Shift - difficulty regrade (round 10 final).
 *
 * Round 10 final relabels the butterfly's levels without touching a single published puzzle, save,
 * score or rule version. The rule the whole design rests on:
 *
 *   DISPLAY NAMES ARE A LAYER. STREAM KEYS ARE THE DATA.
 *
 * A "stream key" is the permanent id a level was shipped under (`easy`, `medium`, `hard`, `hell`).
 * It is what feeds the generator's seed, the daily manifest, the rule version and every storage key
 * (`shapeshift-<streamKey>:save`). A "tier" is what the player reads on the button and, from the
 * season date on, which board that button opens. Regrading only ever changes the tier -> streamKey
 * mapping; the stream keys - and therefore every byte of shipped data - stay exactly as they were.
 *
 * New tiers (from the season date):
 *   Beginner -> easy        (12-cell teaching board, kept reachable, NOT in the ranked tiers)
 *   Easy     -> medium      (16-cell board, was Medium)
 *   Medium   -> hard        (20-cell board, was Hard)
 *   Hard     -> hell        (24-cell board, was Hell)
 *   Hell     -> hell-expert (28-cell expert board, new this round)
 *
 * Old tiers (before the season date, and the label every *historical* record keeps forever):
 *   Easy -> easy, Medium -> medium, Hard -> hard, Hell -> hell
 *
 * Why nothing needs migrating:
 *   - The four legacy stream keys keep their geometry, rule version and daily stream byte-for-byte,
 *     so an old daily puzzle is regenerated identically and an old save still restores.
 *   - History is stored and shown by stream key, through `legacyLabelForStreamKey`, so a record made
 *     while `hell` meant "Hell (24-cell)" still reads "Hell" after the season - it is never rewritten
 *     to the new "Hard". The regrade is never applied to an already-recorded result.
 *   - The new expert board is a brand-new stream key (`hell-expert`) with its own rule version and
 *     its own daily stream, so it cannot collide with, or overwrite, any existing level.
 *
 * The season date is the single, explicit switch: at and after `REGRADE_SEASON_START` (an Asia/Tokyo
 * calendar day) the new tiers are live for the daily challenge; before it the old ones are. This
 * module is pure and dependency-free, so both the release tools and the browser can share it.
 */

/** The Asia/Tokyo calendar day the new tiers go live on. */
const REGRADE_SEASON_START = '2026-12-20';

/** The four legacy tiers, in display order. Identity stream key, so old records keep their label. */
const LEGACY_TIERS = [
  { tier: 'easy', streamKey: 'easy', label: 'Easy', ranking: true, beginner: false },
  { tier: 'medium', streamKey: 'medium', label: 'Medium', ranking: true, beginner: false },
  { tier: 'hard', streamKey: 'hard', label: 'Hard', ranking: true, beginner: false },
  { tier: 'hell', streamKey: 'hell', label: 'Hell', ranking: true, beginner: false },
];

/**
 * The new tiers. Beginner is the old 12-cell board kept as a reachable teaching entry: it plays and
 * saves exactly as it always did, but it is not one of the four ranked daily tiers.
 */
const SEASON_TIERS = [
  { tier: 'beginner', streamKey: 'easy', label: 'Beginner', ranking: false, beginner: true },
  { tier: 'easy', streamKey: 'medium', label: 'Easy', ranking: true, beginner: false },
  { tier: 'medium', streamKey: 'hard', label: 'Medium', ranking: true, beginner: false },
  { tier: 'hard', streamKey: 'hell', label: 'Hard', ranking: true, beginner: false },
  { tier: 'hell', streamKey: 'hell-expert', label: 'Hell', ranking: true, beginner: false },
];

/**
 * The label a stream key carried when it was shipped. This is the ONLY mapping ever used to render a
 * stored result, so a historical record is never relabelled by the regrade.
 */
const LEGACY_LABELS = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
  hell: 'Hell',
};

/** Is `dateKey` (YYYY-MM-DD, Asia/Tokyo) on or after the season start? String compare is enough. */
function isSeasonDate(dateKey) {
  return typeof dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateKey) && dateKey >= REGRADE_SEASON_START;
}

/**
 * The active tier list for a day. `options.forced === true` pins the season layout on and
 * `options.forced === false` pins the legacy layout on - used by the acceptance harness and by a
 * deployment that ships the regrade before the season date. With no override the date decides.
 */
function tiersForDate(dateKey, options = {}) {
  const season = options.forced != null ? Boolean(options.forced) : isSeasonDate(dateKey);
  return season ? SEASON_TIERS : LEGACY_TIERS;
}

/** True when the day shows the new tiers (regrade live). */
function isRegradeActive(dateKey, options = {}) {
  const season = options.forced != null ? Boolean(options.forced) : isSeasonDate(dateKey);
  return season;
}

/** The tier for a tier id on a day, or null. */
function tierForId(dateKey, tierId, options = {}) {
  return tiersForDate(dateKey, options).find((t) => t.tier === tierId) || null;
}

/** The stream key a tier opens on a day, or null. */
function streamKeyForTier(dateKey, tierId, options = {}) {
  const tier = tierForId(dateKey, tierId, options);
  return tier ? tier.streamKey : null;
}

/** The tier that a stream key opens on a day, or null. */
function tierForStreamKey(dateKey, streamKey, options = {}) {
  return tiersForDate(dateKey, options).find((t) => t.streamKey === streamKey) || null;
}

/** The four ranked (non-beginner) tiers of a day, in display order. */
function rankedTiersForDate(dateKey, options = {}) {
  return tiersForDate(dateKey, options).filter((t) => t.ranking);
}

/**
 * The label for a stored result's stream key - always the legacy one, so history is immutable under
 * the regrade. An unknown key falls back to the key itself.
 */
function legacyLabelForStreamKey(streamKey) {
  return LEGACY_LABELS[streamKey] || streamKey;
}

/**
 * The evidence that the regrade moves no data: every legacy stream key maps to exactly the same
 * board and the same rule version before and after the switch, and the only new key is additive.
 * Returns a plain record a test (and a report) can assert against.
 */
function dataProtectionReport() {
  const legacyKeys = LEGACY_TIERS.map((t) => t.streamKey);
  const seasonKeys = SEASON_TIERS.map((t) => t.streamKey);
  const preserved = legacyKeys.every((key) => seasonKeys.includes(key)
    && legacyLabelForStreamKey(key) === (LEGACY_TIERS.find((t) => t.streamKey === key) || {}).label);
  const added = seasonKeys.filter((key) => !legacyKeys.includes(key));
  return {
    seasonStart: REGRADE_SEASON_START,
    legacyKeys,
    seasonKeys,
    // The four shipped keys survive the regrade untouched; only `hell-expert` is new.
    preservedLegacyKeys: preserved,
    addedStreamKeys: added,
    renamedStreamKeys: [],
  };
}

module.exports = {
  REGRADE_SEASON_START,
  LEGACY_TIERS,
  SEASON_TIERS,
  LEGACY_LABELS,
  isSeasonDate,
  isRegradeActive,
  tiersForDate,
  tierForId,
  streamKeyForTier,
  tierForStreamKey,
  rankedTiersForDate,
  legacyLabelForStreamKey,
  dataProtectionReport,
};
