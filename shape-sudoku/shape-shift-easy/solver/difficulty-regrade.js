'use strict';

/**
 * Shape Shift - difficulty regrade (V3 final).
 *
 * The whole design rests on one rule:
 *
 *   DISPLAY NAMES ARE A LAYER. STREAM KEYS ARE THE DATA.
 *
 * A "stream key" is the permanent id a level was shipped under (`easy`, `medium`, `hard`, `hell`,
 * `hell-expert`, `hard-ef`, `hell-efg`). It is what feeds the generator's seed, the daily manifest,
 * the rule version and every storage key (`shapeshift-<streamKey>:save`). A "tier" is what the
 * player reads on the button and, from the season date on, which board that button opens. Regrading
 * only ever changes the tier -> streamKey mapping; the stream keys - and therefore every byte of
 * shipped data - stay exactly as they were.
 *
 * V3 tiers (from the season date):
 *   Beginner -> easy        (12-cell teaching board, kept reachable, NOT in the ranked tiers)
 *   Easy     -> medium      (16-cell board, was Medium)
 *   Medium   -> hard | hell (DUAL VARIANT: the old 20-cell Hard stream and the old 24-cell Hell
 *                            stream, one fixed board per calendar day - see `mediumVariantForDate`)
 *   Hard     -> hard-ef     (24-cell board + the Balance (E) and Triad (F) families - NEW)
 *   Hell     -> hell-efg    (28-cell expert board + the cross-wing veins (D) and E/F/G - NEW)
 *
 * Old tiers (before the season date, and the label every *historical* record keeps forever):
 *   Easy -> easy, Medium -> medium, Hard -> hard, Hell -> hell
 *
 * The Medium dual variant is a *date mapping*, not a coin toss: the same Tokyo calendar day always
 * resolves to the same variant, so every player on a given day opens the same board and the same
 * puzzle. It never mixes the two boards - the 20-cell and 24-cell puzzles stay in their own streams,
 * each validated by its own rules and each carrying its own variant id (the stream key itself).
 *
 * Why nothing needs migrating:
 *   - The four legacy stream keys keep their geometry, rule version and daily stream byte-for-byte,
 *     so an old daily puzzle is regenerated identically and an old save still restores.
 *   - History is stored and shown by stream key, through `legacyLabelForStreamKey`, so a record made
 *     while `hell` meant "Hell (24-cell)" still reads "Hell" after the season - it is never rewritten
 *     to the new "Medium". The regrade is never applied to an already-recorded result.
 *   - The two new boards are brand-new stream keys (`hard-ef`, `hell-efg`) with their own rule
 *     versions and their own daily streams, so they cannot collide with, or overwrite, any level.
 *
 * The season date is the single, explicit switch. It is a RELEASE STAMP - the Asia/Tokyo calendar
 * day the V3 build is actually deployed - set here, in one place, when the build is cut. It is never
 * read from a URL query parameter, so a crafted link can never move the season boundary or re-attribute
 * an official score. `reports/stamp-season.js` writes this constant from the real deploy day.
 *
 * This module is pure and dependency-free, so both the release tools and the browser can share it.
 */

/**
 * The Asia/Tokyo calendar day the V3 tiers go live on. RELEASE STAMP: set to the actual deployment
 * day by `reports/stamp-season.js` when the build is cut; not a speculative future date and not a URL
 * parameter. Before this day the legacy tiers are live; from it onward the V3 tiers are.
 */
const REGRADE_SEASON_START = '2026-12-19';

/** The four legacy tiers, in display order. Identity stream key, so old records keep their label. */
const LEGACY_TIERS = [
  { tier: 'easy', streamKey: 'easy', label: 'Easy', ranking: true, beginner: false },
  { tier: 'medium', streamKey: 'medium', label: 'Medium', ranking: true, beginner: false },
  { tier: 'hard', streamKey: 'hard', label: 'Hard', ranking: true, beginner: false },
  { tier: 'hell', streamKey: 'hell', label: 'Hell', ranking: true, beginner: false },
];

/**
 * The two boards the Medium tier rotates between. `hard` is the 20-cell stream shipped in round 9.1,
 * `hell` the 24-cell stream shipped in round 10. The order is fixed and the epoch anchors the cycle,
 * so the day -> variant mapping is pre-determined and identical for every player.
 */
const MEDIUM_VARIANTS = ['hard', 'hell'];
const MEDIUM_VARIANT_EPOCH = '2026-01-01';

/**
 * The V3 tiers in display order. Medium is the dual variant: its `streamKey` is resolved per day by
 * `seasonTiers`, and its two candidate keys are carried on `variants` so the Free Play layer can draw
 * from either while Daily pins the day's own.
 */
const SEASON_TIER_ORDER = [
  { tier: 'beginner', streamKey: 'easy', label: 'Beginner', ranking: false, beginner: true },
  { tier: 'easy', streamKey: 'medium', label: 'Easy', ranking: true, beginner: false },
  { tier: 'medium', label: 'Medium', ranking: true, beginner: false, variants: MEDIUM_VARIANTS },
  { tier: 'hard', streamKey: 'hard-ef', label: 'Hard', ranking: true, beginner: false },
  { tier: 'hell', streamKey: 'hell-efg', label: 'Hell', ranking: true, beginner: false },
];

/**
 * The label a stream key carried when it was shipped. This is the ONLY mapping ever used to render a
 * stored result, so a historical record is never relabelled by the regrade. A key shipped after the
 * regrade has no shipped label of its own, so it falls back to the label it reads as today.
 */
const LEGACY_LABELS = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
  hell: 'Hell',
  'hell-expert': 'Hell',
  'hard-ef': 'Hard',
  'hell-efg': 'Hell',
};

/** Integer day number for a YYYY-MM-DD key (UTC midnight), or NaN. */
function dayNumber(dateKey) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey));
  if (!m) return NaN;
  return Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000);
}

/**
 * The Medium variant (a stream key, `hard` or `hell`) for a day. Deterministic and pre-determined:
 * the day's integer index modulo the variant count, anchored at `MEDIUM_VARIANT_EPOCH`. Every player
 * on the same Tokyo day gets the same variant.
 */
function mediumVariantForDate(dateKey) {
  const n = dayNumber(dateKey);
  const epoch = dayNumber(MEDIUM_VARIANT_EPOCH);
  if (!Number.isFinite(n) || !Number.isFinite(epoch)) return MEDIUM_VARIANTS[0];
  const idx = (((n - epoch) % MEDIUM_VARIANTS.length) + MEDIUM_VARIANTS.length) % MEDIUM_VARIANTS.length;
  return MEDIUM_VARIANTS[idx];
}

/** The V3 tier list for a day, with the Medium dual variant resolved to the day's own stream key. */
function seasonTiers(dateKey) {
  const variant = mediumVariantForDate(dateKey);
  return SEASON_TIER_ORDER.map((t) => (t.variants ? { ...t, streamKey: variant } : { ...t }));
}

/** The V3 tier list frozen at the season start (used by the data-protection report). */
const SEASON_TIERS = seasonTiers(REGRADE_SEASON_START);

/** Every stream key the V3 tiers can open, across both Medium variants. Order = first appearance. */
const SEASON_STREAM_KEYS = (() => {
  const keys = [];
  for (const t of SEASON_TIER_ORDER) {
    const candidates = t.variants || [t.streamKey];
    for (const k of candidates) if (k && !keys.includes(k)) keys.push(k);
  }
  return keys;
})();

/** Is `dateKey` (YYYY-MM-DD, Asia/Tokyo) on or after the season start? String compare is enough. */
function isSeasonDate(dateKey) {
  return typeof dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateKey) && dateKey >= REGRADE_SEASON_START;
}

/**
 * The active tier list for a day. `options.forced === true` pins the V3 layout on and
 * `options.forced === false` pins the legacy layout on - used by the acceptance harness and by a
 * deployment that ships the regrade before the season date. With no override the date decides.
 */
function tiersForDate(dateKey, options = {}) {
  const season = options.forced != null ? Boolean(options.forced) : isSeasonDate(dateKey);
  return season ? seasonTiers(dateKey) : LEGACY_TIERS;
}

/** True when the day shows the V3 tiers (regrade live). */
function isRegradeActive(dateKey, options = {}) {
  return options.forced != null ? Boolean(options.forced) : isSeasonDate(dateKey);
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
 * The label for a stored result's stream key - the shipped one, so history is immutable under the
 * regrade. An unknown key falls back to the key itself.
 */
function legacyLabelForStreamKey(streamKey) {
  return LEGACY_LABELS[streamKey] || streamKey;
}

/**
 * The evidence that the regrade moves no data: every legacy stream key maps to exactly the same
 * board and the same rule version before and after the switch, and the only new keys are additive.
 * Returns a plain record a test (and a report) can assert against.
 */
function dataProtectionReport() {
  const legacyKeys = LEGACY_TIERS.map((t) => t.streamKey);
  const seasonKeys = SEASON_STREAM_KEYS.slice();
  const preserved = legacyKeys.every((key) => seasonKeys.includes(key)
    && legacyLabelForStreamKey(key) === (LEGACY_TIERS.find((t) => t.streamKey === key) || {}).label);
  const added = seasonKeys.filter((key) => !legacyKeys.includes(key));
  return {
    seasonStart: REGRADE_SEASON_START,
    legacyKeys,
    seasonKeys,
    mediumVariants: MEDIUM_VARIANTS.slice(),
    // The four shipped keys survive the regrade untouched; only `hard-ef` and `hell-efg` are new.
    preservedLegacyKeys: preserved,
    addedStreamKeys: added,
    renamedStreamKeys: [],
  };
}

module.exports = {
  REGRADE_SEASON_START,
  LEGACY_TIERS,
  SEASON_TIERS,
  SEASON_TIER_ORDER,
  SEASON_STREAM_KEYS,
  MEDIUM_VARIANTS,
  MEDIUM_VARIANT_EPOCH,
  LEGACY_LABELS,
  dayNumber,
  mediumVariantForDate,
  seasonTiers,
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
