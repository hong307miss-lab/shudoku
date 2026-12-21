'use strict';

/**
 * Shape Echo - the difficulty ladder, in one place.
 *
 * A profile names, for one tier:
 *   - `echo`      how many Echo relations the puzzle carries, which directions are allowed, and
 *                 whether they must share cells (the "shared node" reasoning Hard is built on) or
 *                 form a dependency chain (Hell's "continuous Echo chain");
 *   - `clues`     the clue-count band the puzzle must land in;
 *   - `label`     a short human name for the reports.
 *
 * The ladder is a deliberate progression of REASONING, not of size alone:
 *   - beginner : A/B only - the player learns "same slot never repeats" and "one petal, all
 *                different". No Echo.
 *   - easy     : the same arm, plus one or two simple SAME-direction Echoes.
 *   - medium   : real branches appear, and several SAME-direction Echoes that share nodes.
 *   - hard     : SAME and REVERSE Echoes together, still sharing nodes.
 *   - hell     : two branch layers, and same/reverse Echoes chained across petals.
 */

const TIER_ORDER = require('./geometry.js').TIER_ORDER;

const PROFILES = {
  beginner: {
    tier: 'beginner',
    label: 'Beginner',
    echo: { min: 0, max: 0, kinds: [] },
    clues: [9, 12],
  },
  easy: {
    tier: 'easy',
    label: 'Easy',
    echo: { min: 1, max: 2, kinds: ['same'] },
    clues: [6, 10],
  },
  medium: {
    tier: 'medium',
    label: 'Medium',
    echo: { min: 3, max: 4, kinds: ['same'], requireShared: true },
    clues: [6, 10],
  },
  hard: {
    tier: 'hard',
    label: 'Hard',
    echo: { min: 4, max: 5, kinds: ['same', 'reverse'], requireBothKinds: true, requireShared: true },
    clues: [6, 9],
  },
  hell: {
    tier: 'hell',
    label: 'Hell',
    echo: { min: 5, max: 6, kinds: ['same', 'reverse'], requireBothKinds: true, minReverse: 2, requireShared: true, requireChain: true },
    clues: [6, 9],
  },
};

function profileFor(tier) {
  return PROFILES[tier] || PROFILES.beginner;
}

module.exports = { TIER_ORDER, PROFILES, profileFor };
