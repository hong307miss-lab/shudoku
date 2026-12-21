'use strict';

/**
 * Shape Echo - the difficulty ladder, in one place.
 *
 * A profile names, for one tier:
 *   - `clues`  the clue-count band the puzzle must land in;
 *   - `layer`  the reasoning layer the puzzle must actually REQUIRE: `basic` is solvable with the
 *              all-different groups A (slot) / B (petal) / C (diameter) / D (region) and their
 *              naked + hidden-single deductions; `advanced` must stall the basic layer and be
 *              finished by the candidate techniques - subsets, locked candidates and candidate
 *              refutation (see solver/logic-solver.js);
 *   - `minAdvanced` (optional) how many advanced-layer deductions the puzzle must need at least;
 *   - `label`  a short human name for the reports.
 *
 * Every tier carries the identical RULE SET (A/B/C/D) - the ladder is a progression of REASONING and
 * of SHAPE, never of hidden rules:
 *   - beginner : the flake is cut into TWO bands of three petals each - six cells, 1..6 once. A
 *                gentle first taste of a region, solvable with the basics.
 *   - easy     : THREE bands of two petals each. Still basic, a little more to hold in mind.
 *   - medium   : the real six-region shape - each arm borrows the two twigs its neighbours lean in
 *                with, so the regions OVERLAP and a shared cell obeys two regions at once. Basic.
 *   - hard     : the same six overlapping regions on the bigger 30-cell arm. The overlap makes the
 *                bare all-different deductions stall, so the player must work candidates with
 *                subsets and locked candidates (and refute the stubborn ones).
 *   - hell     : six overlapping regions on the 36-cell arm; the chains are longer and the advanced
 *                layer has to make many more candidate deductions.
 */

const TIER_ORDER = require('./geometry.js').TIER_ORDER;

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
    clues: [6, 10],
    layer: 'advanced',
    minAdvanced: 12,
  },
  hell: {
    tier: 'hell',
    label: 'Hell',
    clues: [7, 11],
    layer: 'advanced',
    minAdvanced: 30,
  },
};

function profileFor(tier) {
  return PROFILES[tier] || PROFILES.beginner;
}

module.exports = { TIER_ORDER, PROFILES, profileFor };
