'use strict';

/**
 * Shape Echo - the daily challenge release layer.
 *
 * One puzzle per (tier, Tokyo calendar day). This module is what a release ships and what the
 * minimal read-only endpoint serves, so it fixes the three things a stable daily needs:
 *
 *   1. IDENTITY. A puzzle's identity is date + tier + RULE VERSION, so bumping the rules can never
 *      silently re-issue the same day against a different rule set. The public id
 *      (`shape-echo-<tier>-YYYY-MM-DD`) is stable; the rule version only feeds the seed and the
 *      record, so shipping a fixed manifest keeps tomorrow's puzzle byte-for-byte the same even if
 *      the generator changes later.
 *   2. DEDUP. No two days of a tier may be equivalent. `canonicalSignature` (see canonical.js) is
 *      the dihedral + Echo-direction invariant, so a puzzle that is merely a rotation, a mirror or
 *      a branch-swapped Echo of one already issued is turned away and a fresh one is drawn. The
 *      gate (unique + Echo-necessary + logic-solvable) is never relaxed to make room.
 *   3. DETERMINISM. The puzzle for a date is a pure function of the identity, so "resume the same
 *      day's progress" and "never a second puzzle on refresh" fall out of the maths, not storage.
 *
 * A built series is a plain, serialisable, frozen snapshot: the thing to commit and serve so every
 * player sees the same puzzle on the same day.
 *
 * `DEFAULT_START_DATE` is a RELEASE CONFIGURATION, not a hardcoded past day: the shipping date is
 * chosen when the season is cut, and a stale start is never baked into the code.
 */

const G = require('./geometry.js');
const Gen = require('./generator.js');
const { hashSeed } = require('./rng.js');
const { canonicalSignature } = require('./canonical.js');
const { puzzleMetrics } = require('./metrics.js');

const TIME_ZONE = 'Asia/Tokyo';
const TIERS = G.TIER_ORDER;

/** The release configuration: the season's first challenge day. Overridden by the build script. */
const DEFAULT_START_DATE = '2027-01-01';
const DEFAULT_DAYS = 400;

/**
 * Each tier carries its OWN rule version. It rides in the seed (so a rules change starts last on a
 * different stream) and in every record, so it can never silently re-map a shipped day.
 */
const RULE_VERSIONS = {
  beginner: 'shape-echo-beginner-rules-v1',
  easy: 'shape-echo-easy-rules-v1',
  medium: 'shape-echo-medium-rules-v1',
  hard: 'shape-echo-hard-rules-v1',
  hell: 'shape-echo-hell-rules-v1',
};

const ruleVersionFor = (tier) => RULE_VERSIONS[tier] || 'shape-echo-rules-v1';

/** How many salted retries one day may use before it is reported as unfillable. */
const MAX_SALTS = 64;

/* ------------------------------ calendar ------------------------------ */

/** Calendar day in an IANA time zone, as YYYY-MM-DD. */
function dateKeyInTimeZone(date, timeZone = TIME_ZONE) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** The next calendar day. Noon UTC avoids any DST edge; Tokyo has none but the helper stays generic. */
function nextDateKey(dateKey, timeZone = TIME_ZONE) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const base = new Date(Date.UTC(y, m - 1, d, 12));
  base.setUTCDate(base.getUTCDate() + 1);
  return dateKeyInTimeZone(base, timeZone);
}

function addDays(dateKey, days, timeZone = TIME_ZONE) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const base = new Date(Date.UTC(y, m - 1, d, 12));
  base.setUTCDate(base.getUTCDate() + days);
  return dateKeyInTimeZone(base, timeZone);
}

/** `shape-echo-<tier>-YYYY-MM-DD`. */
function puzzleIdForDate(dateKey, tier) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey))) throw new Error(`Invalid date key: ${dateKey}`);
  if (!G.tierExists(tier)) throw new Error(`Unknown tier: ${tier}`);
  return `shape-echo-${tier}-${dateKey}`;
}

/** The full identity of a day: date + tier + rule version. */
const puzzleIdentity = (dateKey, tier) => `${puzzleIdForDate(dateKey, tier)}@${ruleVersionFor(tier)}`;

/* ------------------------------ one day ------------------------------ */

/**
 * Resolve one day to a fresh, gate-passing puzzle whose canonical is not in `avoid`. Returns null
 * when the day cannot be filled without an equivalent repeat (reported, never silently repeated).
 */
function resolveEntry(dateKey, tier, avoid) {
  const identity = puzzleIdentity(dateKey, tier);
  for (let salt = 0; salt <= MAX_SALTS; salt += 1) {
    const seed = hashSeed(salt === 0 ? identity : `${identity}#${salt}`);
    const puzzle = Gen.generatePuzzle(tier, seed);
    if (!puzzle) continue;
    const canonical = canonicalSignature(tier, { givens: puzzle.givens, relations: puzzle.relations });
    if (avoid.has(canonical)) continue;
    return {
      id: puzzleIdForDate(dateKey, tier),
      dateKey,
      tier,
      ruleVersion: ruleVersionFor(tier),
      seed,
      salt,
      canonical,
      givens: puzzle.givens,
      relations: puzzle.relations,
      givenCount: puzzle.givenCount,
      unique: puzzle.unique,
      echoNecessary: puzzle.echoNecessary,
      logic: puzzle.logic,
    };
  }
  return null;
}

/** Build `days` consecutive days of one tier from `startDate`, deduplicated to a fixpoint. */
function buildDailySeries({ startDate = DEFAULT_START_DATE, days = DEFAULT_DAYS, tier = 'beginner', avoid = null } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(startDate))) throw new Error(`Invalid startDate: ${startDate}`);
  if (!Number.isInteger(days) || days < 1) throw new Error(`Invalid days: ${days}`);

  const seen = new Set(avoid ? [...avoid] : []);
  const entries = [];
  const failures = [];

  let dateKey = startDate;
  for (let i = 0; i < days; i += 1) {
    const entry = resolveEntry(dateKey, tier, seen);
    if (!entry) {
      failures.push({ dateKey, reason: 'pool-exhausted' });
    } else {
      seen.add(entry.canonical);
      entries.push(entry);
    }
    dateKey = nextDateKey(dateKey);
  }

  return {
    tier,
    ruleVersion: ruleVersionFor(tier),
    startDate,
    days,
    entryCount: entries.length,
    uniqueCanonicals: seen.size,
    failures,
    entries,
  };
}

/** Look up a day's entry, or null. */
const entryForDate = (series, dateKey) => series.entries.find((entry) => entry.dateKey === dateKey) || null;

/* ------------------------------ verification ------------------------------ */

/** Every day is fresh, gate-passing and canonical-stable. */
function verifySeries(series, { deep = false } = {}) {
  const problems = [];
  if (series.entryCount !== series.days) problems.push(`only ${series.entryCount}/${series.days} days filled`);
  if (series.failures.length > 0) problems.push(`${series.failures.length} unfilled days`);

  const seen = new Set();
  const dateKeys = new Set();
  for (const entry of series.entries) {
    if (dateKeys.has(entry.dateKey)) problems.push(`duplicate date ${entry.dateKey}`);
    dateKeys.add(entry.dateKey);
    if (seen.has(entry.canonical)) problems.push(`duplicate canonical at ${entry.dateKey}`);
    seen.add(entry.canonical);
    if (entry.unique !== true) problems.push(`${entry.dateKey} not unique`);
    // A tier with no Echo relations (the Beginner teaching board) cannot have a load-bearing Echo,
    // so the check only applies where the puzzle actually carries relations.
    if (entry.relations.length > 0 && entry.echoNecessary !== true) problems.push(`${entry.dateKey} echo not necessary`);
    if (!entry.logic || entry.logic.solved !== true) problems.push(`${entry.dateKey} needs guessing`);
    if (entry.ruleVersion !== ruleVersionFor(entry.tier)) problems.push(`${entry.dateKey} rule version mismatch`);
    const expected = canonicalSignature(entry.tier, { givens: entry.givens, relations: entry.relations });
    if (entry.canonical !== expected) problems.push(`${entry.dateKey} canonical mismatch`);
    if (deep) {
      const metrics = puzzleMetrics(entry.tier, entry);
      if (!metrics.unique) problems.push(`${entry.dateKey} deep: not unique`);
      if (entry.relations.length > 0 && !metrics.echoNecessary) problems.push(`${entry.dateKey} deep: echo not necessary`);
    }
  }
  return { ok: problems.length === 0, problems };
}

/* ------------------------------ free play ------------------------------ */

/**
 * A bounded pool of distinct, gate-passing Free Play candidates for a tier, excluding anything in
 * `exclude` (the reserved daily canonicals and their equivalents). Deterministic for `baseSeed`.
 */
function buildFreePlayPool({ tier, count = 60, baseSeed = 1, exclude = null, maxGuardFactor = 120 } = {}) {
  if (!G.tierExists(tier)) throw new Error(`Unknown tier: ${tier}`);
  const seen = new Set(exclude ? [...exclude] : []);
  const entries = [];
  let seed = baseSeed;
  let guard = 0;
  const guardLimit = count * maxGuardFactor;
  while (entries.length < count && guard < guardLimit) {
    const puzzle = Gen.generatePuzzle(tier, seed);
    const usedSeed = seed;
    seed += 1;
    guard += 1;
    if (!puzzle) continue;
    const canonical = canonicalSignature(tier, { givens: puzzle.givens, relations: puzzle.relations });
    if (seen.has(canonical)) continue;
    seen.add(canonical);
    entries.push({
      id: `shape-echo-free-${tier}-${entries.length + 1}`,
      tier,
      seed: usedSeed,
      canonical,
      givens: puzzle.givens,
      relations: puzzle.relations,
      givenCount: puzzle.givenCount,
      unique: puzzle.unique,
      echoNecessary: puzzle.echoNecessary,
      logic: puzzle.logic,
    });
  }
  return { tier, ruleVersion: ruleVersionFor(tier), count: entries.length, baseSeed, entries };
}

module.exports = {
  TIME_ZONE,
  TIERS,
  DEFAULT_START_DATE,
  DEFAULT_DAYS,
  RULE_VERSIONS,
  ruleVersionFor,
  MAX_SALTS,
  dateKeyInTimeZone,
  nextDateKey,
  addDays,
  puzzleIdForDate,
  puzzleIdentity,
  resolveEntry,
  buildDailySeries,
  entryForDate,
  verifySeries,
  buildFreePlayPool,
};
