'use strict';

/**
 * Shape Echo - the daily challenge release layer.
 *
 * One BASE puzzle per (tier, Tokyo calendar day). This module is what a release ships and what the
 * minimal read-only endpoint serves, so it fixes the three things a stable daily needs:
 *
 *   1. IDENTITY. A puzzle's identity is date + tier + RULE VERSION, so bumping the rules can never
 *      silently re-issue the same day against a different rule set. The public id
 *      (`shape-echo-<tier>-YYYY-MM-DD`) is stable; the rule version only feeds the seed and the
 *      record, so shipping a fixed manifest keeps tomorrow's puzzle byte-for-byte the same even if
 *      the generator changes later.
 *   2. DEDUP. No two days of a tier may be equivalent. `canonicalSignature` (see canonical.js) is
 *      the dihedral invariant of the clue set, so a puzzle that is merely a rotation or a mirror of
 *      one already issued is turned away and a fresh one is drawn. The gate (unique +
 *      region-necessary + logic-solvable + reasoning layer) is never relaxed to make room.
 *   3. DETERMINISM. The puzzle for a date is a pure function of the identity, so "resume the same
 *      day's progress" and "never a second puzzle on refresh" fall out of the maths, not storage.
 *
 * ---------------------------------------------------------------------------------------------
 * SUB-LEVELS (the difficulty split)
 * ---------------------------------------------------------------------------------------------
 * Medium, Hard and Hell each open into three sub-levels (see solver/difficulty.js). A day still has
 * exactly ONE base puzzle - the lean Level-3 board - and Level 2 / Level 1 are that SAME board with
 * extra KNOWN cells revealed out of its answer key (never a random deletion). So:
 *
 *   * every rung of a day shares one answer key, which is why the Daily board locks the chosen
 *     sub-level for the day (an easier rung would otherwise show the answer to the harder one);
 *   * the base keeps its original identity, so a shipped Level-3 day is byte-for-byte the puzzle the
 *     six-region bank already released (the task's "reuse the existing bank");
 *   * the derived rungs carry their own rule version, so their records live in a key that can never
 *     collide with a shipped day.
 *
 * A built series is a plain, serialisable, frozen snapshot: the thing to commit and serve so every
 * player sees the same puzzle on the same day.
 *
 * `DEFAULT_START_DATE` is a RELEASE CONFIGURATION, not a hardcoded past day: the shipping date is
 * chosen when the season is cut, and a stale start is never baked into the code.
 */

const G = require('./geometry.js');
const Gen = require('./generator.js');
const Diff = require('./difficulty.js');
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
 *
 * The `-regions-*` tags are the release of the six-overlapping-crystal-region rule set (A/B/C/D, or
 * A/C/D on the 7-cell Hard shape). They are deliberately independent of the retired `-rules-v1`
 * (A/B/C + Same/Reverse Echo) tags: the old bank is NOT a valid bank for the new rules, so every day
 * is re-derived on a fresh stream.
 */
const RULE_VERSIONS = {
  beginner: 'shape-echo-beginner-regions-v1',
  easy: 'shape-echo-easy-regions-v1',
  medium: 'shape-echo-medium-regions-v1',
  // Hard was RE-LAID as the approved 42-cell V3 flake (7 cells per petal, three spine cells, and -
  // because a 7-cell petal cannot hold 1..6 without a repeat - rules A/C/D with NO Rule B). That is a
  // different rule set from the shipped 30-cell v1 bank, so Hard carries its OWN, independent version
  // (v2) and its fresh saves can never be confused with - or reinterpret - the old 30-cell records.
  hard: 'shape-echo-hard-regions-v2',
  // Hell is now the ORIGINAL 30-cell shape (5 cells per petal, A/B/C/D), the puzzle set that used to
  // ship as Hard. It keeps that geometry and those rules unchanged, so its version tag is v1 of the
  // hell-30 release; the retired 36-cell `hell-regions-v2` is gone.
  hell: 'shape-echo-hell-regions-v1',
};

/**
 * The rule version of a DIFFICULTY id (`medium-2`), a bare tier (`medium`, `beginner`) or a bare
 * tier name. The lean base (Level 3, and every single-rung tier) keeps its tier's `-regions-v1`
 * tag, so a shipped Level-3 day is unchanged; the derived Level 2 / Level 1 are NEW rungs, so they
 * carry their own tag and can never be confused with a shipped day.
 */
function ruleVersionFor(id) {
  const parsed = Diff.parseDifficulty(id);
  if (!parsed) return RULE_VERSIONS[id] || 'shape-echo-regions-v1';
  const { tier, level, id: did } = parsed;
  if (level == null || level === 3) return RULE_VERSIONS[tier] || 'shape-echo-regions-v1';
  return `shape-echo-${did}-regions-v1`;
}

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

function assertDateKey(dateKey) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey))) throw new Error(`Invalid date key: ${dateKey}`);
}

/** `shape-echo-<tier>-YYYY-MM-DD` - the BASE puzzle id of a tier (unchanged from the shipped bank). */
function basePuzzleId(dateKey, tier) {
  assertDateKey(dateKey);
  if (!G.tierExists(tier)) throw new Error(`Unknown tier: ${tier}`);
  return `shape-echo-${tier}-${dateKey}`;
}

/**
 * The public id of ONE rung of a day. The lean Level 3 (and every single-rung tier) keeps the base
 * id; a derived rung names its sub-level (`shape-echo-medium-2-YYYY-MM-DD`).
 */
function puzzleIdForDate(dateKey, idOrTier) {
  const parsed = Diff.parseDifficulty(idOrTier);
  if (!parsed) throw new Error(`Unknown difficulty: ${idOrTier}`);
  if (parsed.level != null && parsed.level !== 3) {
    assertDateKey(dateKey);
    return `shape-echo-${parsed.id}-${dateKey}`;
  }
  return basePuzzleId(dateKey, parsed.tier);
}

/** The full identity of a day's LEAN BASE: date + tier + the tier's rule version. */
const puzzleIdentity = (dateKey, tier) => `${basePuzzleId(dateKey, tier)}@${ruleVersionFor(tier)}`;

/* ------------------------------ one day ------------------------------ */

/** The sub-level numbers of a tier, hardest (3) first, then null for a single-rung tier. */
const levelsOf = (tier) => (Diff.hasSublevels(tier) ? [3, 2, 1] : [null]);

/** The cells a derived rung adds on top of the lean base. */
function revealedIds(tier, baseGivens, levelGivens) {
  return G.cellIds(tier).filter((id) => baseGivens[id] == null && levelGivens[id] != null);
}

/**
 * A board's identity AS AN ANSWER: the value at every cell. Two puzzles with different clues still
 * collapse to one key when they resolve to the same completed board, which is exactly the collision a
 * stable daily must avoid - the three rungs of a day are three separate challenges and may never share
 * an answer (see the SUB-LEVELS note above).
 */
const solutionKey = (solution) => Object.keys(solution).sort().map((id) => `${id}:${solution[id]}`).join(',');

/**
 * Assemble one day: the lean base plus every sub-level, all sharing `drawn.solution`. `givens` on a
 * rung is kept for in-memory verification; the frozen bank keeps only the base clue set and each
 * rung's `revealed` ids (a rung is the base plus those known cells out of the shared answer).
 */
function buildDailyRecord(dateKey, tier, seed, salt, canonical, drawn) {
  const levels = {};
  for (const level of levelsOf(tier)) {
    const lv = drawn.difficulties[level];
    if (!lv) continue;
    const difficultyId = level == null ? tier : Diff.difficultyId(tier, level);
    levels[level == null ? '3' : String(level)] = {
      difficultyId,
      level: level == null ? null : level,
      id: puzzleIdForDate(dateKey, difficultyId),
      ruleVersion: ruleVersionFor(difficultyId),
      givens: lv.givens,
      revealed: level == null || level === 3 ? [] : revealedIds(tier, drawn.baseGivens, lv.givens),
      givenCount: lv.givenCount,
      unique: lv.unique,
      dNecessary: lv.dNecessary,
      logic: lv.logic,
    };
  }
  const base = levels['3'];
  return {
    id: basePuzzleId(dateKey, tier),
    dateKey,
    tier,
    ruleVersion: ruleVersionFor(tier),
    seed,
    salt,
    canonical,
    givens: drawn.baseGivens,
    givenCount: base.givenCount,
    unique: base.unique,
    dNecessary: base.dNecessary,
    logic: base.logic,
    solution: drawn.solution,
    levels,
  };
}

/**
 * Resolve ONE day of a tier to a fresh, gate-passing base puzzle whose canonical is not in `avoid`,
 * plus every derived sub-level from the SAME answer key. Returns null when the day cannot be filled
 * without an equivalent repeat (reported, never silently repeated). `avoidSolutions` additionally
 * rejects any base whose ANSWER is already spoken for, so a caller that must keep several days'
 * answers apart (the three rungs of one day, or the lead-in bases a season head draws on) can insist
 * on it here instead of re-rolling afterwards.
 */
function resolveDaily(dateKey, tier, avoid, avoidSolutions = null) {
  if (!G.tierExists(tier)) throw new Error(`Unknown tier: ${tier}`);
  const identity = puzzleIdentity(dateKey, tier);
  for (let salt = 0; salt <= MAX_SALTS; salt += 1) {
    const seed = hashSeed(salt === 0 ? identity : `${identity}#${salt}`);
    const drawn = Gen.generateTierLevels(tier, seed);
    if (!drawn) continue;
    const canonical = canonicalSignature(tier, { givens: drawn.baseGivens });
    if (avoid && avoid.has(canonical)) continue;
    if (avoidSolutions && avoidSolutions.has(solutionKey(drawn.solution))) continue;
    return buildDailyRecord(dateKey, tier, seed, salt, canonical, drawn);
  }
  return null;
}

/** The lean base of a day (Level 3), deduplicated. `solution` is dropped: the bank never stores it. */
function resolveEntry(dateKey, tier, avoid, avoidSolutions = null) {
  const record = resolveDaily(dateKey, tier, avoid, avoidSolutions);
  if (!record) return null;
  const { solution, ...entry } = record;
  return entry;
}

/** Build `days` consecutive days of one tier from `startDate`, deduplicated to a fixpoint. */
function buildDailySeries({ startDate = DEFAULT_START_DATE, days = DEFAULT_DAYS, tier = 'beginner', avoid = null, avoidSolutions = null, progress = null } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(startDate))) throw new Error(`Invalid startDate: ${startDate}`);
  if (!Number.isInteger(days) || days < 1) throw new Error(`Invalid days: ${days}`);

  const seen = new Set(avoid ? [...avoid] : []);
  const entries = [];
  const failures = [];

  // Resume: `progress.resume` holds the already-resolved entries of an earlier, interrupted run of
  // the SAME (startDate, days, tier) window. Its canonicals seed `seen` again so dedup is identical,
  // and the day cursor fast-forwards past the prefix - a crash never forces a full recompute.
  let startIndex = 0;
  if (progress && Array.isArray(progress.resume) && progress.resume.length > 0) {
    for (const entry of progress.resume) {
      entries.push(entry);
      seen.add(entry.canonical);
    }
    startIndex = entries.length;
  }

  let dateKey = startDate;
  for (let i = 0; i < startIndex; i += 1) dateKey = nextDateKey(dateKey);

  for (let i = startIndex; i < days; i += 1) {
    const record = resolveDaily(dateKey, tier, seen, avoidSolutions);
    if (!record) {
      failures.push({ dateKey, reason: 'pool-exhausted' });
    } else {
      seen.add(record.canonical);
      // Keep the series' OWN answers apart too when the caller asked for it, so two days of a short
      // lead-in run can never resolve to the same board.
      if (avoidSolutions) avoidSolutions.add(solutionKey(record.solution));
      const { solution, ...entry } = record;
      entries.push(entry);
    }
    // Checkpoint every 25 days (and on the final day) so an interrupted season resumes from here.
    if (progress && typeof progress.save === 'function' && (i % 25 === 24 || i === days - 1)) {
      progress.save(entries, i + 1);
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

/** Every day is fresh, gate-passing, canonical-stable and its sub-level ladder is honest. */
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
    // A tier whose clue set already pins one board under A/B/C alone would not need Rule D at all,
    // so the regions must be load-bearing on every published day.
    if (entry.dNecessary !== true) problems.push(`${entry.dateKey} rule D not necessary`);
    if (!entry.logic || entry.logic.solved !== true) problems.push(`${entry.dateKey} needs guessing`);
    if (entry.logic && entry.logic.usedRuleD !== true) problems.push(`${entry.dateKey} rule D unused in logic`);
    if (entry.ruleVersion !== ruleVersionFor(entry.tier)) problems.push(`${entry.dateKey} rule version mismatch`);
    const expected = canonicalSignature(entry.tier, { givens: entry.givens });
    if (entry.canonical !== expected) problems.push(`${entry.dateKey} canonical mismatch`);
    verifyLevels(entry, problems);
    if (deep) {
      const metrics = puzzleMetrics(entry.tier, entry);
      if (!metrics.unique) problems.push(`${entry.dateKey} deep: not unique`);
      if (!metrics.dNecessary) problems.push(`${entry.dateKey} deep: rule D not necessary`);
    }
  }
  return { ok: problems.length === 0, problems };
}

/**
 * The sub-level ladder of one day: the rungs nest (Level 3 subset of Level 2 subset of Level 1), the
 * clue count rises as the board gets easier, and every rung stays unique, D-necessary, logic-solvable
 * on the tier's layer and needs fewer deductions than the harder rung above it.
 */
function verifyLevels(entry, problems) {
  const keys = Object.keys(entry.levels || {});
  if (keys.length <= 1) return;
  const tier = entry.tier;
  const layer = Diff.profileFor(tier).layer;
  for (const key of ['3', '2', '1']) {
    const lv = entry.levels[key];
    if (!lv) { problems.push(`${entry.dateKey} L${key} missing`); continue; }
    if (lv.unique !== true) problems.push(`${entry.dateKey} L${key} not unique`);
    if (lv.dNecessary !== true) problems.push(`${entry.dateKey} L${key} rule D not necessary`);
    if (!lv.logic || lv.logic.solved !== true) problems.push(`${entry.dateKey} L${key} needs guessing`);
    if (lv.logic && lv.logic.usedRuleD !== true) problems.push(`${entry.dateKey} L${key} rule D unused in logic`);
    if (lv.ruleVersion !== ruleVersionFor(lv.difficultyId)) problems.push(`${entry.dateKey} L${key} rule version mismatch`);
    if (layer === 'advanced' && lv.logic && lv.logic.layer !== 'advanced') {
      problems.push(`${entry.dateKey} L${key} lost the advanced layer`);
    }
  }
  const c = (k) => entry.levels[k].givenCount;
  if (!(c('1') > c('2') && c('2') > c('3'))) {
    problems.push(`${entry.dateKey} clue gradient broken: ${c('3')}/${c('2')}/${c('1')}`);
  }
  const steps = (k) => (entry.levels[k].logic ? entry.levels[k].logic.stepCount : 0);
  if (!(steps('1') <= steps('2') && steps('2') <= steps('3'))) {
    problems.push(`${entry.dateKey} work gradient broken: ${steps('3')}/${steps('2')}/${steps('1')}`);
  }
}

/* ------------------------------ free play ------------------------------ */

/**
 * A bounded pool of distinct, gate-passing Free Play candidates for a tier, excluding anything in
 * `exclude` (the reserved daily canonicals and their equivalents). Each candidate carries every
 * sub-level derived from its own answer key, so Free Play can hand the player any rung directly.
 * Deterministic for `baseSeed`.
 */
function buildFreePlayPool({ tier, count = 60, baseSeed = 1, exclude = null, maxGuardFactor = 120 } = {}) {
  if (!G.tierExists(tier)) throw new Error(`Unknown tier: ${tier}`);
  const seen = new Set(exclude ? [...exclude] : []);
  const entries = [];
  let seed = baseSeed;
  let guard = 0;
  const guardLimit = count * maxGuardFactor;
  while (entries.length < count && guard < guardLimit) {
    const drawn = Gen.generateTierLevels(tier, seed);
    const usedSeed = seed;
    seed += 1;
    guard += 1;
    if (!drawn) continue;
    const canonical = canonicalSignature(tier, { givens: drawn.baseGivens });
    if (seen.has(canonical)) continue;
    seen.add(canonical);
    const id = `shape-echo-free-${tier}-${entries.length + 1}`;
    const levels = {};
    for (const level of levelsOf(tier)) {
      const lv = drawn.difficulties[level];
      if (!lv) continue;
      const difficultyId = level == null ? tier : Diff.difficultyId(tier, level);
      levels[level == null ? '3' : String(level)] = {
        difficultyId,
        level: level == null ? null : level,
        id: level == null || level === 3 ? id : `shape-echo-free-${difficultyId}-${entries.length + 1}`,
        ruleVersion: ruleVersionFor(difficultyId),
        givens: lv.givens,
        revealed: level == null || level === 3 ? [] : revealedIds(tier, drawn.baseGivens, lv.givens),
        givenCount: lv.givenCount,
        unique: lv.unique,
        dNecessary: lv.dNecessary,
        logic: lv.logic,
      };
    }
    const base = levels['3'];
    entries.push({
      id,
      tier,
      seed: usedSeed,
      canonical,
      givens: drawn.baseGivens,
      givenCount: base.givenCount,
      unique: base.unique,
      dNecessary: base.dNecessary,
      logic: base.logic,
      levels,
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
  basePuzzleId,
  puzzleIdForDate,
  puzzleIdentity,
  revealedIds,
  solutionKey,
  resolveDaily,
  resolveEntry,
  buildDailySeries,
  entryForDate,
  verifySeries,
  buildFreePlayPool,
};
