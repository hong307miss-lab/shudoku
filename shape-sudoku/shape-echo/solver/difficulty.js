'use strict';

/**
 * Shape Echo - the difficulty ladder, in one place.
 *
 * A tier names a BOARD (its shape and size): beginner 12, easy 18, medium 24, hard 42, hell 30.
 * A DIFFICULTY names a playable rung of the ladder: a board plus, for the three real tiers, a
 * sub-level. The five main difficulties shown on the board are still Beginner / Easy / Medium /
 * Hard / Hell; Medium, Hard and Hell each open into three sub-levels:
 *
 *   Level 1  gentlest  - the MOST givens, revealed on top of the Level-3 answer;
 *   Level 2  middle    - an intermediate number of givens;
 *   Level 3  hardest   - the lean base puzzle (fewest givens), the one the generator digs.
 *
 * The sub-levels are NOT independent puzzles: Level 2 and Level 1 are Level 3 with extra known
 * cells revealed out of the same answer key (see solver/generator.js `deriveLevels`). That is why
 * the clue count may only ever go UP from Level 3 to Level 1, and why the Daily board locks the
 * chosen sub-level for the day: an easier sub-level shares the Level-3 answer.
 *
 * The RULE SET is the same across the ladder except on the 7-cell Hard board, whose petals cannot
 * hold 1..6 without a repeat: Hard plays A/C/D (no Rule B, see geometry.hasRuleB), and every other
 * tier plays A/B/C/D. The ladder is a progression of REASONING and of SHAPE, never of hidden rules.
 *
 * A base profile names, for one tier:
 *   - `clues`  the clue-count band the lean base (Level 3) must land in;
 *   - `layer`  the reasoning layer the puzzle must actually REQUIRE: `basic` is solvable with the
 *              all-different groups A (slot) / B (petal) / C (diameter) / D (region) and their
 *              naked + hidden-single deductions; `advanced` must stall the basic layer and be
 *              finished by the candidate techniques - subsets, locked candidates and candidate
 *              refutation (see solver/logic-solver.js);
 *   - `minAdvanced` (optional) how many advanced-layer deductions the lean base must need at least;
 *   - `label`  a short human name for the reports.
 */

const G = require('./geometry.js');

const TIER_ORDER = G.TIER_ORDER;

const PROFILES = {
  beginner: {
    tier: 'beginner',
    label: 'Beginner',
    clues: [8, 12],
    layer: 'basic',
  },
  easy: {
    tier: 'easy',
    label: 'Easy',
    clues: [7, 11],
    layer: 'basic',
  },
  medium: {
    tier: 'medium',
    label: 'Medium',
    clues: [6, 10],
    layer: 'basic',
  },
  hard: {
    tier: 'hard',
    label: 'Hard',
    clues: [12, 16],
    layer: 'basic',
  },
  hell: {
    tier: 'hell',
    label: 'Hell',
    clues: [6, 10],
    layer: 'advanced',
    minAdvanced: 12,
  },
};

/**
 * How many sub-levels a tier opens into. The two teaching boards are a single rung; the three real
 * boards each split into three.
 */
const SUBLEVELS = { beginner: 1, easy: 1, medium: 3, hard: 3, hell: 3 };

/**
 * For a sub-levelled tier, the TARGET GIVEN COUNT of Level 2 and Level 1. Level 3 is the lean base
 * (its own `clues` band), so it has no target here. The derived puzzle reveals extra known cells
 * until it reaches the target; a base that cannot reach it is rejected and a fresh base is drawn.
 *
 * The numbers are calibrated per board and confirmed by the recorded logic-solve data (see
 * reports/run-levels-validation.js). The gaps grow with the board because a wider board can hide
 * more before the tier stops being honest. Medium 6/10/14. Hard (the 42-cell v3 board) is taken from
 * its verified sample set at 12/17/22. Hell (the 30-cell board) keeps the old Hard calibration,
 * 6/8/11, so its difficulty is exactly what it was.
 */
const LEVEL_TARGETS = {
  medium: { 3: null, 2: 10, 1: 14 },
  hard: { 3: null, 2: 17, 1: 22 },
  hell: { 3: null, 2: 8, 1: 11 },
};

/** Does this tier open into sub-levels? */
const hasSublevels = (tier) => (SUBLEVELS[tier] || 1) > 1;

/** The sub-level numbers of a tier, gentlest last (the order the picker shows them in). */
function levelsFor(tier) {
  const n = SUBLEVELS[tier] || 1;
  return Array.from({ length: n }, (_, i) => i + 1);
}

/** `medium-2` for a sub-levelled tier, or the plain tier name for a single-rung one. */
function difficultyId(tier, level) {
  if (!hasSublevels(tier) || level == null) return tier;
  return `${tier}-${level}`;
}

/** Split a difficulty id into its tier and sub-level (level is null on a single-rung tier). */
function parseDifficulty(id) {
  const m = /^(beginner|easy|medium|hard|hell)(?:-([123]))?$/.exec(String(id || ''));
  if (!m) return null;
  const tier = m[1];
  const level = hasSublevels(tier) ? Number(m[2] || 3) : null;
  if (hasSublevels(tier) && !(level >= 1 && level <= SUBLEVELS[tier])) return null;
  return { tier, level, id: difficultyId(tier, level) };
}

/** The difficulty ids of one tier, gentlest first (so the picker orders 1 -> 2 -> 3). */
function difficultyIdsForTier(tier) {
  return levelsFor(tier).map((l) => difficultyId(tier, l));
}

/** Every difficulty id, grouped by tier in board order and gentlest first inside a tier. */
const DIFFICULTY_ORDER = TIER_ORDER.flatMap((tier) => difficultyIdsForTier(tier));

/** The label of a rung: the plain tier name, or `Medium · Level 2`. */
function difficultyLabel(tier, level) {
  const base = (PROFILES[tier] && PROFILES[tier].label) || tier;
  if (!hasSublevels(tier) || level == null) return base;
  return `${base} · Level ${level}`;
}

/**
 * The full description of a difficulty id: its board (`tier`), its sub-level, its layer, and - for
 * the derived rungs - the given-count target the extra known cells have to reach.
 */
function difficultyInfo(id) {
  const parsed = parseDifficulty(id);
  if (!parsed) return null;
  const profile = PROFILES[parsed.tier];
  const targets = LEVEL_TARGETS[parsed.tier] || {};
  return {
    id: parsed.id,
    tier: parsed.tier,
    level: parsed.level,
    label: difficultyLabel(parsed.tier, parsed.level),
    shortLabel: profile ? profile.label : parsed.tier,
    layer: profile ? profile.layer : 'basic',
    minAdvanced: profile && parsed.level === 3 ? profile.minAdvanced : null,
    // Level 3 is the lean base; 2 and 1 are grown to these given counts. Null means "the lean base".
    targetClues: parsed.level === 3 ? null : (targets[parsed.level] != null ? targets[parsed.level] : null),
    clues: profile ? profile.clues : null,
  };
}

/** The base profile of a tier (used by the lean-base generator). */
function profileFor(tier) {
  return PROFILES[tier] || PROFILES.beginner;
}

module.exports = {
  TIER_ORDER,
  PROFILES,
  profileFor,
  SUBLEVELS,
  LEVEL_TARGETS,
  hasSublevels,
  levelsFor,
  difficultyId,
  parseDifficulty,
  difficultyIdsForTier,
  DIFFICULTY_ORDER,
  difficultyLabel,
  difficultyInfo,
};
