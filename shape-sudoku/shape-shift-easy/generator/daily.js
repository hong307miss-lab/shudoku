'use strict';

/**
 * Shape Shift - Easy : daily challenge.
 *
 * Product rules implemented here:
 *   - one puzzle per difficulty per day,
 *   - the same calendar day always maps to the same puzzle id and the same puzzle,
 *   - a refresh can never surface a second puzzle,
 *   - the id is `shape-shift-<difficulty>-YYYY-MM-DD` on the Asia/Tokyo calendar day,
 *   - Easy, Medium, Hard and Hell are all generated; no level is interface-only any more.
 *
 * The puzzle for a date is a pure function of the date, so "resume the same day's progress" and
 * "never get a second puzzle on refresh" fall out of determinism rather than of stored state.
 */

const { hashSeed, generatePuzzle, profileFor } = require('./shape-shift-generator.js');

const TIME_ZONE = 'Asia/Tokyo';
const IMPLEMENTED_DIFFICULTIES = ['easy', 'medium', 'hard', 'hell', 'hell-expert', 'hard-ef', 'hell-efg'];
const PLANNED_DIFFICULTIES = [];

/** Calendar day in a specific IANA time zone, as YYYY-MM-DD. */
function dateKeyInTimeZone(date, timeZone = TIME_ZONE) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** `shape-shift-easy-YYYY-MM-DD`. Throws for a difficulty that is not implemented yet. */
function puzzleIdForDate(date, difficulty = 'easy') {
  const key = typeof date === 'string' ? date : dateKeyInTimeZone(date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) throw new Error(`Invalid date key: ${key}`);
  if (!IMPLEMENTED_DIFFICULTIES.includes(difficulty)) {
    const planned = PLANNED_DIFFICULTIES.includes(difficulty);
    throw new Error(
      planned
        ? `Difficulty "${difficulty}" is planned but not implemented yet (interface only).`
        : `Unknown difficulty: ${difficulty}`,
    );
  }
  return `shape-shift-${difficulty}-${key}`;
}

/**
 * The daily puzzle for a date. Deterministic: the same date key always yields the same puzzle.
 * `difficulty` is part of both the id and the seed, so Medium's puzzle is its own board and adding
 * it never changes today's Easy puzzle. The level's generation parameters (clue band + difficulty
 * floor) come from its profile; an explicit `sizes` / `minSteps` / `maxAttempts` still overrides.
 */
function dailyPuzzle(date, options = {}) {
  const difficulty = options.difficulty || 'easy';
  const key = typeof date === 'string' ? date : dateKeyInTimeZone(date);
  const id = puzzleIdForDate(key, difficulty);
  const seed = hashSeed(id);
  const startedAt = Date.now();
  const puzzle = generatePuzzle(seed, { ...profileFor(difficulty), ...options });
  const elapsedMs = Date.now() - startedAt;
  if (!puzzle) {
    return { id, dateKey: key, difficulty, ok: false, reason: 'no-unique-puzzle', puzzle: null, elapsedMs };
  }
  return {
    id,
    dateKey: key,
    difficulty,
    ok: true,
    seed,
    elapsedMs,
    // `connection` is the puzzle payload a client would cache for the day. Its presence plus the
    // determinism of `seed` is what guarantees a refresh cannot produce a second puzzle.
    puzzle: {
      givens: puzzle.givens,
      givenCount: puzzle.givenCount,
      unique: puzzle.unique,
      legal: puzzle.legal,
      solutions: puzzle.solutions,
      gate: puzzle.gate,
      logic: puzzle.logic,
      attempts: puzzle.attempts,
      rejections: puzzle.rejections,
      rejectionReasons: puzzle.rejectionReasons,
      usedFallback: puzzle.usedFallback,
    },
  };
}

/** The next calendar day in Asia/Tokyo, as YYYY-MM-DD. Used to prove "tomorrow is a new puzzle". */
function nextDateKey(dateKey, timeZone = TIME_ZONE) {
  const [y, m, d] = dateKey.split('-').map(Number);
  // Noon UTC avoids any DST edge; Asia/Tokyo has no DST but this keeps the helper generic.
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

module.exports = {
  TIME_ZONE,
  IMPLEMENTED_DIFFICULTIES,
  PLANNED_DIFFICULTIES,
  dateKeyInTimeZone,
  puzzleIdForDate,
  dailyPuzzle,
  nextDateKey,
  addDays,
};
