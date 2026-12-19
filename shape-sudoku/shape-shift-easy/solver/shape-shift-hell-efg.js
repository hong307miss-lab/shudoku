'use strict';

/**
 * Shape Shift - Hell (V3) : the twenty-eight-cell butterfly with all four advanced rule families.
 *
 * This is the V3 top level: the twenty-eight-cell expert geometry (14-cell wing, fold sum 15,
 * values 1..14, three chained five/six/five-cell ribs) plus the cross-wing veins (Rule D, inherited
 * from the expert base) plus THREE new families E, F and G. It is a NEW stream (`hell-efg`) with its
 * own rule version and daily bank, so the older expert stream (Rule D only) is never overwritten.
 *
 * Anchors (chosen from the board's effective positions and machine-verified - see
 * `reports/v3-difficulty-evidence.md`):
 *   Rule E  bridges = [['L3','R12'], ['L9','R8']]      -> v(L3) + v(R12) = v(L9) + v(R8)
 *   Rule F  triad   = ['R2','L9','L10']                -> v(R2) + v(L10) = 2 x v(L9)
 *   Rule G  pairs   = [['L9','R1'], ['R9','R2']]       -> |v(L9)-v(R1)| = |v(R9)-v(R2)| != 0
 * All three are non-mirror and none is implied by the fold rule. They share cells (L9 between E/F/G,
 * R2 between F/G) so the chain is continuous, and the eight named cells spread from L3/R12 down to
 * R1/R2 - not all heaped in the centre. On the empty clue set the extended rule space holds 84 of
 * the board's 5670 fold-valid left wings; dropping E (436), F (262) or G (100) all strictly enlarge
 * it - every rule is non-redundant. Rule D is inherited and stays load-bearing (the base's own
 * cross-vein necessity).
 *
 * The base `hell-expert` module is not mutated; `wrapModel` returns a new object.
 */

const base = require('./shape-shift-hell-expert.js');
const { wrapModel } = require('./extra-rules.js');

const HELL_EFG_ANCHORS = {
  bridges: [['L3', 'R12'], ['L9', 'R8']],
  triad: ['R2', 'L9', 'L10'],
  pairs: [['L9', 'R1'], ['R9', 'R2']],
};

const hellEfg = wrapModel(base, {
  difficulty: 'hell-efg',
  modelId: 'shape-shift-hell-efg',
  ...HELL_EFG_ANCHORS,
});

hellEfg.ANCHORS = HELL_EFG_ANCHORS;

module.exports = hellEfg;
