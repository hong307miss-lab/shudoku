'use strict';

/**
 * Shape Shift - Easy : immutable daily manifest (release layer).
 *
 * `daily.js` is the round-2 contract: one deterministic puzzle per calendar day. This module is
 * the layer a release actually ships. It adds the two things a stable daily challenge needs:
 *
 *   1. IDENTITY. A puzzle's identity is date + difficulty + rule version, so bumping the rules can
 *      never silently re-issue the same day against a different rule set. The public id
 *      (`shape-shift-easy-YYYY-MM-DD`) is untouched; the rule version only feeds the seed and the
 *      manifest record.
 *   2. DEDUP. Consecutive days must not be equivalent puzzles. `generatePuzzle`'s `avoid` set holds
 *      the canonical signature of every puzzle already issued in this cycle, so a candidate that is
 *      merely a mirror, a digit relabelling, a vein reversal or any combination of those is turned
 *      away and a fresh one is drawn instead. The gate (unique + dual necessity + no guessing) is
 *      never relaxed to make room.
 *
 * If a day cannot be filled without breaking uniqueness or dual necessity, it is reported as a
 * failure. Silently repeating an equivalent puzzle is not an option.
 *
 * A built manifest is a plain, serialisable, frozen snapshot: the thing to sign and serve so every
 * player sees the same puzzle on the same day.
 */

const G = require('./shape-shift-generator.js');
const S = require('../solver/shape-shift.js');
const daily = require('./daily.js');
const { modelFor } = require('../solver/model.js');

/**
 * Bump when the geometry, the rules or the gate of a level change. Part of that level's identity.
 *
 * Round 6.1 gives each level its OWN rule version: Medium moved from the shared 12-cell Easy rules
 * to a 16-cell wing, so its version is bumped from the shared v3 to its own `-medium-rules-v1`. The
 * version rides in the seed, so the new Medium last runs on a different stream than the old one,
 * and it rides in every save key, so a pre-6.1 twelve-cell Medium save can never be restored onto
 * the sixteen-cell board. Easy is untouched: its dates and puzzles are byte-for-byte the same.
 *
 * Round 9.1 ships the Hard level: a 20-cell butterfly, fold sum 11, values 1..10. It gets its own
 * `-hard-rules-v1` version for the same reason - its daily stream and its save keys are disjoint
 * from Easy and Medium, so no Hard save can ever restore onto another level's board.
 *
 * Round 10 ships the Hell level: a 24-cell butterfly, fold sum 13, values 1..12. It gets its own
 * `-hell-rules-v1` version, so its daily stream and its save keys are disjoint from every other
 * level as well.
 */
const RULE_VERSIONS = {
  easy: 'shape-shift-easy-rules-v3',
  medium: 'shape-shift-medium-rules-v1',
  hard: 'shape-shift-hard-rules-v1',
  hell: 'shape-shift-hell-rules-v1',
  'hell-expert': 'shape-shift-hell-expert-rules-v1',
  // V3: the two new levels get their own versions, so their daily streams and save keys are disjoint
  // from every earlier level - an old 24-cell save can never restore onto the new 24-cell Hard board,
  // and an old 28-cell expert save can never restore onto the new 28-cell Hell board.
  'hard-ef': 'shape-shift-hard-ef-rules-v1',
  'hell-efg': 'shape-shift-hell-efg-rules-v1',
};

/** The Easy rule version, kept as the default export for the shared release-layer contract. */
const RULE_VERSION = RULE_VERSIONS.easy;

/** A level's rule version, falling back to Easy for an unknown name. */
function ruleVersionFor(difficulty) {
  return RULE_VERSIONS[difficulty] || RULE_VERSIONS.easy;
}

/** How many salted retries a single day may use before it is reported as unfillable. */
const MAX_SALTS = 64;

/** The puzzle identity for a day: date + difficulty + rule version. */
function puzzleIdentity(dateKey, difficulty = 'easy') {
  return `${daily.puzzleIdForDate(dateKey, difficulty)}@${ruleVersionFor(difficulty)}`;
}

/**
 * Resolve one day to a fresh puzzle, skipping anything already issued in this cycle.
 * Returns null when the day cannot be filled without an equivalent repeat.
 */
function resolveEntry(dateKey, difficulty, avoid) {
  const id = daily.puzzleIdForDate(dateKey, difficulty);
  const ruleVersion = ruleVersionFor(difficulty);
  const identity = `${id}@${ruleVersion}`;
  // The level's own generation parameters ride with every salt, so a Medium day is filled from the
  // Medium profile and no Easy-only default can leak into it.
  const profile = G.profileFor(difficulty);
  for (let salt = 0; salt <= MAX_SALTS; salt += 1) {
    const seed = G.hashSeed(salt === 0 ? identity : `${identity}#${salt}`);
    const puzzle = G.generatePuzzle(seed, { avoid, ...profile });
    if (puzzle) {
      return {
        id,
        identity,
        dateKey,
        difficulty,
        ruleVersion,
        seed,
        salt,
        givens: puzzle.givens,
        givenCount: puzzle.givenCount,
        canonical: puzzle.canonical,
        unique: puzzle.unique,
        legal: puzzle.legal,
        solutions: puzzle.solutions,
        gate: puzzle.gate,
        logic: puzzle.logic,
      };
    }
  }
  return null;
}

/**
 * Build the immutable daily list for `days` consecutive dates from `startDate`.
 * Each entry is a fresh, gate-passing, canonically-unique puzzle.
 */
function buildManifest({ startDate, days, difficulty = 'easy' } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(startDate))) throw new Error(`Invalid startDate: ${startDate}`);
  if (!Number.isInteger(days) || days < 1) throw new Error(`Invalid days: ${days}`);

  const model = modelFor(difficulty);
  const ruleVersion = ruleVersionFor(difficulty);
  const seen = new Set();
  const entries = [];
  const failures = [];
  // Diagnostic only: for each day, how would the raw (un-deduplicated) puzzle have related to the
  // puzzles already issued? Every non-zero bucket is a day the strict dedup had to replace.
  const equivalence = {};

  let dateKey = startDate;
  for (let i = 0; i < days; i += 1) {
    const entry = resolveEntry(dateKey, difficulty, seen);
    if (!entry) {
      failures.push({ dateKey, reason: 'pool-exhausted' });
    } else {
      const plain = G.generatePuzzle(G.hashSeed(entry.identity), { ...G.profileFor(difficulty) });
      if (plain) {
        const kind = equivalenceAgainst(plain.givens, entries.map((e) => e.givens), model);
        if (kind !== null) equivalence[kind] = (equivalence[kind] || 0) + 1;
      }
      seen.add(entry.canonical);
      entries.push(entry);
    }
    dateKey = daily.nextDateKey(dateKey);
  }

  return {
    ruleVersion,
    difficulty,
    startDate,
    days,
    entryCount: entries.length,
    uniqueCanonicals: seen.size,
    failures,
    equivalence,
    entries,
  };
}

/** The transform that maps `givens` onto some earlier puzzle, or null if it is genuinely new. */
function equivalenceAgainst(givens, earlierList, model = S) {
  for (const earlier of earlierList) {
    const kind = model.equivalenceKind(givens, earlier);
    if (kind !== null) return kind;
  }
  return null;
}

/** True when no two entries in the manifest share a canonical signature. */
function isCollisionFree(manifest) {
  const seen = new Set();
  for (const entry of manifest.entries) {
    if (seen.has(entry.canonical)) return false;
    seen.add(entry.canonical);
  }
  return true;
}

/** Structural verification used by the reports and the tests. */
function verifyManifest(manifest) {
  const model = modelFor(manifest.difficulty);
  const problems = [];
  if (!isCollisionFree(manifest)) problems.push('duplicate canonical signature');
  const dateKeys = new Set();
  for (const entry of manifest.entries) {
    if (dateKeys.has(entry.dateKey)) problems.push(`duplicate date ${entry.dateKey}`);
    dateKeys.add(entry.dateKey);
    if (entry.gate.pass !== true) problems.push(`${entry.dateKey} failed the gate`);
    if (entry.unique !== true) problems.push(`${entry.dateKey} not unique`);
    if (entry.logic.solved !== true) problems.push(`${entry.dateKey} needs guessing`);
    if (entry.canonical !== model.canonicalSignature(entry.givens)) problems.push(`${entry.dateKey} canonical mismatch`);
  }
  return { ok: problems.length === 0, problems };
}

/** Look up a day's entry, or null. */
function entryForDate(manifest, dateKey) {
  return manifest.entries.find((entry) => entry.dateKey === dateKey) || null;
}

function serializeManifest(manifest) {
  return JSON.stringify(manifest, null, 2);
}

function parseManifest(text) {
  return JSON.parse(text);
}

module.exports = {
  RULE_VERSION,
  RULE_VERSIONS,
  ruleVersionFor,
  MAX_SALTS,
  puzzleIdentity,
  resolveEntry,
  buildManifest,
  equivalenceAgainst,
  isCollisionFree,
  verifyManifest,
  entryForDate,
  serializeManifest,
  parseManifest,
};
