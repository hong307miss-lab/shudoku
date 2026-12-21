'use strict';

/**
 * Shape Echo - the difficulty ladder, in one place.
 *
 * A profile names, for one tier:
 *   - `echo`   the Echo plan: how many relations the puzzle carries, which directions are allowed,
 *              how many of each to SELECT before pruning, and which structural signals must survive
 *              pruning (shared nodes, a chain, a cross-petal chain, a minimum of reverse relations);
 *   - `clues`  the clue-count band the puzzle must land in;
 *   - `layer`  the reasoning layer the puzzle must actually REQUIRE: `basic` is solvable with Rule
 *              A/B plus single-relation Echo exclusion; `advanced` must stall the basic layer and be
 *              finished by candidate refutation (see solver/logic-solver.js);
 *   - `minProbes` (optional) how many refutations the advanced layer must need at least;
 *   - `label`  a short human name for the reports.
 *
 * The ladder is a progression of REASONING, not of size alone:
 *   - beginner : A/B only - learn "corresponding positions never repeat" and "one petal, all
 *                different". No Echo.
 *   - easy     : one or two simple SAME-direction Echoes, still solvable with the basics.
 *   - medium   : several SAME-direction Echoes that share nodes, so the guesses have to be
 *                combined across relations.
 *   - hard     : SAME and REVERSE Echoes together, sharing nodes - the basic layer stalls and the
 *                player must refute candidates (cross-branch reasoning) to get through.
 *   - hell     : many relations chained across petals, both directions, the deepest chains.
 */

const TIER_ORDER = require('./geometry.js').TIER_ORDER;

const PROFILES = {
  beginner: {
    tier: 'beginner',
    label: 'Beginner',
    echo: { min: 0, max: 0, kinds: [] },
    clues: [9, 12],
    layer: 'basic',
  },
  easy: {
    tier: 'easy',
    label: 'Easy',
    echo: { min: 1, max: 2, kinds: ['same'], select: 2 },
    clues: [6, 10],
    layer: 'basic',
  },
  medium: {
    tier: 'medium',
    label: 'Medium',
    echo: { min: 2, max: 4, kinds: ['same'], select: 4, requireShared: true },
    clues: [6, 10],
    layer: 'basic',
  },
  hard: {
    tier: 'hard',
    label: 'Hard',
    echo: {
      min: 2, max: 5, kinds: ['same', 'reverse'], select: 5, selectReverse: 2,
      requireBothKinds: true, minReverse: 1, requireShared: true,
    },
    clues: [6, 9],
    layer: 'advanced',
  },
  hell: {
    tier: 'hell',
    label: 'Hell',
    // Hell is separated from Hard by the SHAPE of its reasoning, never by piling on clues or by
    // hiding a rule: it must carry more Echo relations, they must be chained across MORE petals
    // (a longer shared-node component), and the advanced layer must refute more candidates. The
    // six-cell petal gives Hell far more equal-length branch pairs than Hard's three, so the plan
    // asks the generator to use them.
    echo: {
      min: 6, max: 11, kinds: ['same', 'reverse'], select: 12, selectReverse: 5,
      requireBothKinds: true, minReverse: 2, requireShared: true,
      requireChain: true, requireCrossPetal: true, minComponent: 5, minPetalSpan: 5,
    },
    clues: [6, 9],
    layer: 'advanced',
    minProbes: 25,
  },
};

function profileFor(tier) {
  return PROFILES[tier] || PROFILES.beginner;
}

module.exports = { TIER_ORDER, PROFILES, profileFor };
