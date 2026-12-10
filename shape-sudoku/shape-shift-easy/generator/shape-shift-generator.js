'use strict';

/**
 * Shape Shift - Easy : puzzle generator (round 2).
 *
 * Round 1 only asked "is the puzzle unique?". That was not enough: a unique puzzle could be unique
 * under a single rule family, which means it never shows what makes Shape Shift different. The
 * generator now walks the required pipeline and applies a hard gate:
 *
 *   1. generate a complete solution,
 *   2. carve a clue subset out of it,
 *   3. verify uniqueness under the full rule set,
 *   4. verify the DUAL-NECESSITY gate: dropping the fold rule (B) or the vein rule (C) must free at
 *      least a second solution, otherwise the puzzle does not actually need that rule,
 *   5. verify the puzzle is solvable by pure logic (no guessing) with the recorded logic solver.
 *
 * A puzzle is returned only when 3, 4 and 5 all hold. Everything is a pure function of a 32-bit
 * seed, which is what the daily challenge needs. The search is bounded and falls back to a
 * deterministic sweep, so it can never loop forever.
 */

const S = require('../solver/shape-shift.js');
const L = require('../solver/logic-solver.js');

/* ------------------------------- rng ------------------------------- */

/** mulberry32: small, fast, fully deterministic 32-bit PRNG. */
function makeRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a over a string, mapped to a 32-bit unsigned seed. */
function hashSeed(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function shuffle(list, rng) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/* ---------------------------- defaults ---------------------------- */

// Clue-count band for Easy. Round-5 play-testing found 4-6 clues too easy: a 12-cell board whose
// wing cells all pair to 7 has only six independent values, so four clues already pin most of it.
// Easy now prefers the leanest puzzles the gate allows - 3 clues wherever the pure-logic gate still
// passes, with 4 as the fallback. Uniqueness, dual necessity and no-guessing are unchanged.
const EASY_SIZES = [3, 4];
// Medium keeps Easy's clue band but asks for more *work*: the recorded logic solver must need at
// least this many deductions to finish. Calibration over 60 consecutive days (reports/ run) showed
// Easy sits at ~27 steps on average (min 18) while 30-step Medium sits at ~31.5 (min 30, max 34),
// so the two levels separate cleanly on a number the player can feel - more of the board must be
// reasoned out rather than read off - without touching uniqueness, dual necessity or no-guessing.
const MEDIUM_SIZES = [3, 4];
const MEDIUM_MIN_STEPS = 30;
const DEFAULT_MAX_ATTEMPTS = 120;
// The one place a level's generation parameters live, so the daily challenge, the manifest builder
// and the round-2 API all ask for the same thing by name. `minSteps: 0` means "any guess-free
// puzzle the gate allows", which is exactly Easy today.
const DIFFICULTY_PROFILES = {
  easy: { sizes: EASY_SIZES, minSteps: 0 },
  medium: { sizes: MEDIUM_SIZES, minSteps: MEDIUM_MIN_STEPS },
};

/** The generation parameters for a level, falling back to Easy for an unknown name. */
function profileFor(difficulty) {
  return DIFFICULTY_PROFILES[difficulty] || DIFFICULTY_PROFILES.easy;
}

/* ---------------------------- generation ---------------------------- */

/** Step 1: a complete, rule-valid solution (the answer key). */
function generateSolution(rng) {
  const lefts = S.solutionLefts();
  const left = lefts[Math.floor(rng() * lefts.length)] || lefts[0];
  return S.boardFromLeftWing(left);
}

/**
 * Evaluate one candidate clue subset against the full gate.
 *
 * `minSteps` adds a *difficulty floor* on top of the correctness gate: when the recorded logic
 * solver needs fewer deductions than asked for, the candidate is rejected as `too-shallow`. That is
 * a soft, level-only filter - it never relaxes uniqueness (3), dual necessity (4) or no-guessing
 * (5); it only declines a puzzle that is correct but too quick for the level being generated.
 */
function evaluateClues(givens, minSteps = 0) {
  const gate = S.dualNecessity(givens);
  if (!gate.pass) return { ok: false, gate, logic: null, reason: 'gate' };
  const logic = L.logicSolve(givens);
  if (!logic.solved) return { ok: false, gate, logic, reason: 'needs-guessing' };
  if (logic.stepCount < minSteps) return { ok: false, gate, logic, reason: 'too-shallow' };
  return { ok: true, gate, logic, reason: null };
}

/** All size-k subsets of the 12 cells, as arrays of ids. Deterministic order. */
function subsetsOfSize(size) {
  const out = [];
  const walk = (start, chosen) => {
    if (chosen.length === size) { out.push(chosen.slice()); return; }
    for (let i = start; i < S.CELL_IDS.length; i += 1) walk(i + 1, chosen.concat(S.CELL_IDS[i]));
  };
  walk(0, []);
  return out;
}

const pickClues = (solution, subset) => Object.fromEntries(subset.map((id) => [id, solution[id]]));

/**
 * Steps 2-5 with the bounded search. Returns a full result record, or null only if even the
 * deterministic fallback could not satisfy the gate (which the round-2 study shows cannot happen
 * for the Easy band, but is handled so the caller never spins).
 *
 * `options.avoid` is a collection of canonical signatures already published. A candidate whose
 * canonical form is in that set is rejected as a duplicate, exactly like a gate failure: the
 * search simply moves on. Dedup never relaxes uniqueness or dual necessity, and when the pool is
 * exhausted the function returns null rather than re-issuing an equivalent puzzle.
 */
function generatePuzzle(seed, options = {}) {
  const numericSeed = typeof seed === 'number' ? seed : hashSeed(String(seed));
  const rng = makeRng(numericSeed);
  const sizes = options.sizes || EASY_SIZES;
  const minSteps = options.minSteps || 0;
  const maxAttempts = options.maxAttempts || DEFAULT_MAX_ATTEMPTS;
  const avoid = options.avoid instanceof Set ? options.avoid : new Set(options.avoid || []);
  const solution = generateSolution(rng);

  let attempts = 0;
  let rejections = 0;
  const rejectionReasons = { gate: 0, 'needs-guessing': 0, 'too-shallow': 0, duplicate: 0 };

  const consider = (givens) => {
    const result = evaluateClues(givens, minSteps);
    if (!result.ok) return { status: 'reject', reason: result.reason };
    if (avoid.has(S.canonicalSignature(givens))) return { status: 'reject', reason: 'duplicate' };
    return { status: 'accept', result };
  };

  // Stage 1: bounded random search, deterministic for the seed.
  for (let i = 0; i < maxAttempts; i += 1) {
    attempts += 1;
    const size = sizes[i % sizes.length];
    const order = shuffle(S.CELL_IDS, rng).slice(0, size);
    const givens = pickClues(solution, order);
    const outcome = consider(givens);
    if (outcome.status === 'accept') {
      return finish(solution, givens, outcome.result, { seed: numericSeed, attempts, rejections, rejectionReasons, usedFallback: false });
    }
    rejections += 1;
    rejectionReasons[outcome.reason] += 1;
  }

  // Stage 2: deterministic exhaustive sweep over the Easy sizes. Finite, so this always terminates.
  for (const size of sizes) {
    for (const subset of subsetsOfSize(size)) {
      attempts += 1;
      const givens = pickClues(solution, subset);
      const outcome = consider(givens);
      if (outcome.status === 'accept') {
        return finish(solution, givens, outcome.result, { seed: numericSeed, attempts, rejections, rejectionReasons, usedFallback: true });
      }
      rejections += 1;
      rejectionReasons[outcome.reason] += 1;
    }
  }

  return null;
}

function finish(solution, givens, result, meta) {
  return {
    givens,
    solution,
    givenCount: S.validatePuzzle(givens).givenCount,
    unique: result.gate.unique,
    legal: S.isLegalClues(givens),
    solutions: result.gate.full,
    gate: result.gate,
    logic: {
      solved: result.logic.solved,
      stepCount: result.logic.stepCount,
      usedRuleA: result.logic.usedRuleA,
      usedRuleB: result.logic.usedRuleB,
      usedRuleC: result.logic.usedRuleC,
    },
    seed: meta.seed,
    canonical: S.canonicalSignature(givens),
    attempts: meta.attempts,
    rejections: meta.rejections,
    rejectionReasons: meta.rejectionReasons,
    usedFallback: meta.usedFallback,
  };
}

module.exports = {
  EASY_SIZES,
  MEDIUM_SIZES,
  MEDIUM_MIN_STEPS,
  DIFFICULTY_PROFILES,
  DEFAULT_MAX_ATTEMPTS,
  profileFor,
  makeRng,
  hashSeed,
  shuffle,
  generateSolution,
  evaluateClues,
  subsetsOfSize,
  generatePuzzle,
};
