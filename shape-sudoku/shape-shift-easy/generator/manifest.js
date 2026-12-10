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

/** Bump when the geometry, the rules or the gate change. Part of the puzzle identity. */
const RULE_VERSION = 'shape-shift-easy-rules-v3';

/** How many salted retries a single day may use before it is reported as unfillable. */
const MAX_SALTS = 64;

/** The puzzle identity for a day: date + difficulty + rule version. */
function puzzleIdentity(dateKey, difficulty = 'easy') {
  return `${daily.puzzleIdForDate(dateKey, difficulty)}@${RULE_VERSION}`;
}

/**
 * Resolve one day to a fresh puzzle, skipping anything already issued in this cycle.
 * Returns null when the day cannot be filled without an equivalent repeat.
 */
function resolveEntry(dateKey, difficulty, avoid) {
  const id = daily.puzzleIdForDate(dateKey, difficulty);
  const identity = `${id}@${RULE_VERSION}`;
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
        ruleVersion: RULE_VERSION,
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
      const plain = G.generatePuzzle(G.hashSeed(`${entry.id}@${RULE_VERSION}`), { ...G.profileFor(difficulty) });
      if (plain) {
        const kind = equivalenceAgainst(plain.givens, entries.map((e) => e.givens));
        if (kind !== null) equivalence[kind] = (equivalence[kind] || 0) + 1;
      }
      seen.add(entry.canonical);
      entries.push(entry);
    }
    dateKey = daily.nextDateKey(dateKey);
  }

  return {
    ruleVersion: RULE_VERSION,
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
function equivalenceAgainst(givens, earlierList) {
  for (const earlier of earlierList) {
    const kind = S.equivalenceKind(givens, earlier);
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
  const problems = [];
  if (!isCollisionFree(manifest)) problems.push('duplicate canonical signature');
  const dateKeys = new Set();
  for (const entry of manifest.entries) {
    if (dateKeys.has(entry.dateKey)) problems.push(`duplicate date ${entry.dateKey}`);
    dateKeys.add(entry.dateKey);
    if (entry.gate.pass !== true) problems.push(`${entry.dateKey} failed the gate`);
    if (entry.unique !== true) problems.push(`${entry.dateKey} not unique`);
    if (entry.logic.solved !== true) problems.push(`${entry.dateKey} needs guessing`);
    if (entry.canonical !== S.canonicalSignature(entry.givens)) problems.push(`${entry.dateKey} canonical mismatch`);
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
