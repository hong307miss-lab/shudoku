'use strict';

/**
 * Shape Shift - Hard (V3) : the twenty-four-cell butterfly with two NEW rule families.
 *
 * This is NOT the twenty-four-cell `hell` stream and must never be confused with it: it has the same
 * geometry (12-cell wing, fold sum 13, values 1..12, three chained five/four/five-cell ribs) but a
 * strictly stronger rule set - it adds Rule E (Balance) and Rule F (Triad) on top of A/B/C. Its
 * stream key (`hard-ef`), rule version and daily bank are all its own, so the older twenty-four-cell
 * stream (which V3 re-grades into "Medium") is never reinterpreted.
 *
 * Anchors (chosen from the twenty-four-cell board's effective positions and machine-verified - see
 * `reports/v3-difficulty-evidence.md`):
 *   Rule E  bridges = [['L4','R12'], ['L3','R6']]      -> v(L4) + v(R12) = v(L3) + v(R6)
 *   Rule F  triad   = ['R11','R6','R12']               -> v(R11) + v(R12) = 2 x v(R6)
 * Both are non-mirror (L4's mirror is R4, not R12) and neither is implied by the fold rule. They
 * share the cells R6 and R12, so a player must use the two together. On the empty clue set the
 * extended rule space holds 606 of the board's 17424 fold-valid left wings, and dropping E (1342)
 * or F (2274) both strictly enlarge it - each rule is non-redundant.
 *
 * The base `hell` module is not mutated; `wrapModel` returns a new object.
 */

const base = require('./shape-shift-hell.js');
const { wrapModel } = require('./extra-rules.js');

/**
 * The single-hard-constraint board geometry guarantees an even value domain; anchors were searched
 * for `withAll>=600`, per-rule necessity, coverage of both the upper and the lower band, and at
 * least one shared node. The pair below is the chosen winner.
 */
const HARD_EF_ANCHORS = {
  bridges: [['L4', 'R12'], ['L3', 'R6']],
  triad: ['R11', 'R6', 'R12'],
};

const hardEf = wrapModel(base, {
  difficulty: 'hard-ef',
  modelId: 'shape-shift-hard-ef',
  ...HARD_EF_ANCHORS,
});

hardEf.ANCHORS = HARD_EF_ANCHORS;

module.exports = hardEf;
