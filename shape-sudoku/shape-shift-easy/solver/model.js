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
 *
 * Every layer above the solver (generator, daily, manifest, game state) asks for a model by
 * difficulty name through `modelFor`, and never requires a specific model file directly.
 *
 * Round 9 registers the Hard model here so the maths can be researched and tested. Registering it
 * does NOT ship it: the playable gate lives one layer up, in the shape-shift generator's difficulty
 * profiles, in `generator/daily.js` and in the UI's own `IMPLEMENTED_DIFFICULTIES`. Hard still
 * resolves to "Coming Soon" everywhere a player can see.
 */

const easy = require('./shape-shift.js');
const medium = require('./shape-shift-medium.js');
const hard = require('./shape-shift-hard.js');

const MODELS = { easy, medium, hard };

/** The model for a difficulty, falling back to Easy for an unknown or unshipped name. */
function modelFor(difficulty) {
  return MODELS[difficulty] || easy;
}

/** The difficulty names that resolve to a real model (Hell is still locked; Hard is research-only). */
const MODEL_DIFFICULTIES = Object.keys(MODELS);

module.exports = { MODELS, MODEL_DIFFICULTIES, modelFor, easy, medium, hard };
