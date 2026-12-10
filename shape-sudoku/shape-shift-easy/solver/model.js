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
 *
 * Every layer above the solver (generator, daily, manifest, game state) asks for a model by
 * difficulty name through `modelFor`, and never requires a specific model file directly.
 */

const easy = require('./shape-shift.js');
const medium = require('./shape-shift-medium.js');

const MODELS = { easy, medium };

/** The model for a difficulty, falling back to Easy for an unknown or unshipped name. */
function modelFor(difficulty) {
  return MODELS[difficulty] || easy;
}

/** The difficulty names that resolve to a real model (Hard and Hell are still locked). */
const MODEL_DIFFICULTIES = Object.keys(MODELS);

module.exports = { MODELS, MODEL_DIFFICULTIES, modelFor, easy, medium };
