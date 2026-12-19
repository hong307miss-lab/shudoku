'use strict';

/**
 * Shape Shift : the model registry.
 *
 * A "model" is one difficulty's frozen rule set - its canvas, its wing geometry, its value domain,
 * its fold constant and its ribs. Round 6.1 splits the levels into two models rather than
 * parameterising a single one, so a change to the Medium 8-cell wing can never perturb the Easy
 * 6-cell contract that `solver/shape-shift.test.js` freezes:
 *
 *   - easy   -> solver/shape-shift.js          (6-cell wing, fold sum 7, values 1..6, 12 cells)
 *   - medium -> solver/shape-shift-medium.js   (8-cell wing, fold sum 9, values 1..8, 16 cells)
 *   - hard   -> solver/shape-shift-hard.js     (10-cell wing, fold sum 11, values 1..10, 20 cells)
 *   - hell   -> solver/shape-shift-hell.js     (12-cell wing, fold sum 13, values 1..12, 24 cells)
 *
 * Every layer above the solver (generator, daily, manifest, game state) asks for a model by
 * difficulty name through `modelFor`, and never requires a specific model file directly.
 *
 * Round 9 registered the Hard model here so the maths could be researched and tested. Round 9.1
 * ships that model: Hard is now a playable third level, so the gate that used to say "Coming Soon"
 * (the shape-shift generator's difficulty profiles, `generator/daily.js`, `generator/manifest.js`
 * and the UI's own difficulty `playable` flags) now lets it through.
 *
 * Round 10 registers the Hell model (24-cell butterfly, fold sum 13, values 1..12) and ships it the
 * same way: the fourth playable level, with its own rule version and its own daily stream. There is
 * no locked level left after this, so the registry is complete.
 */

const easy = require('./shape-shift.js');
const medium = require('./shape-shift-medium.js');
const hard = require('./shape-shift-hard.js');
const hell = require('./shape-shift-hell.js');
const hellExpert = require('./shape-shift-hell-expert.js');
const hardEf = require('./shape-shift-hard-ef.js');
const hellEfg = require('./shape-shift-hell-efg.js');

// Round 10 final: the twenty-eight-cell Hell expert board joins as a NEW, additive model under the
// stable stream key `hell-expert`. The four existing entries keep their keys, geometries, rule
// versions and daily streams byte-for-byte - the regrade is a naming layer on top (solver/
// difficulty-regrade.js), so no published puzzle, save or score is ever reinterpreted.
//
// V3 adds two MORE additive entries, again under new stream keys and with new rule versions:
//   - `hard-ef`  the twenty-four-cell board plus the Balance (E) and Triad (F) families,
//   - `hell-efg` the twenty-eight-cell expert board plus Balance (E), Triad (F) and Equal Gap (G)
//                (its cross-wing veins, Rule D, are inherited from the expert base).
// The five earlier entries are untouched, so no pre-V3 puzzle, save, score or canonical signature
// changes. See solver/extra-rules.js for the new families and solver/shape-shift-{hard-ef,hell-efg}.js
// for the chosen, machine-verified anchors.
const MODELS = {
  easy,
  medium,
  hard,
  hell,
  'hell-expert': hellExpert,
  'hard-ef': hardEf,
  'hell-efg': hellEfg,
};

/** The model for a difficulty, falling back to Easy for an unknown or unshipped name. */
function modelFor(difficulty) {
  return MODELS[difficulty] || easy;
}

/** The difficulty names that resolve to a real model. All four levels are now shipped. */
const MODEL_DIFFICULTIES = Object.keys(MODELS);

module.exports = { MODELS, MODEL_DIFFICULTIES, modelFor, easy, medium, hard, hell, hellExpert, hardEf, hellEfg };
