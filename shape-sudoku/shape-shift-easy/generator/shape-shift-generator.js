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
const { modelFor } = require('../solver/model.js');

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
// Medium is not Easy with a bigger number: round 6.1 gives it its own model
// (solver/shape-shift-medium.js) - an 8-cell wing, a value domain of 1..8 and four-cell ribs. On
// that board the gate is far pickier, so the clue band widens to 4-5, still about a quarter of the
// 16 cells, the same ratio Easy uses. The level's difficulty comes from the geometry the player
// reasons over - two more cells per wing, two more values, a four-cell rib and a fold sum of 9 -
// rather than from a step-count threshold, which play-testing showed is not what a player feels.
const MEDIUM_SIZES = [4, 5];
// A light floor that only trims the shallowest tail of the Medium gate: every gate-passing Medium
// puzzle already records well over this many deductions (see reports/math-validation), so it never
// does the heavy lifting - the model does.
const MEDIUM_MIN_STEPS = 24;
// Hard is the round-9 twenty-cell model (a 10-cell wing, a 1..10 domain, three chained four-cell
// ribs, a fold sum of 11). The clue band is 5-6 cells, about the same quarter of the board Easy and
// Medium use; a round-9 clue-band probe (48 sampled days) showed 4 clues are too lean here - fewer
// than half of sampled days can be pinned by four clues within the search budget, so the band starts
// at 5. Medium's floor is a light tail-trim; Hard's is deliberately even lighter still, because on
// this board the recorded deductions are already far higher (min ~56, median ~70 - see
// reports/round9-difficulty-evidence.md) and the task forbids using a step count to *make* the level
// hard.
const HARD_SIZES = [5, 6];
const HARD_MIN_STEPS = 30;
// Hell is the round-10 twenty-four-cell model (a 12-cell wing, a 1..12 domain, three chained
// five/four/five-cell ribs, a fold sum of 13). The clue band is 8-9 cells - still about a third of
// the board, the same ratio Easy uses - and the level's difficulty comes from the geometry the
// player reasons over (four more cells per wing than Hard, two more values, a longer rib, a larger
// fold sum), never from the step count. A round-10 clue-band probe on this model showed a 7-8 band
// is far slower to fill (the gate rejects most 7-clue subsets) while 8-9 fills in ~4ms, so the band
// starts at 8. Hell's step floor is a light tail-trim exactly like Hard's; the recorded deductions
// on this board are already higher than Hard's (min ~64, median ~90) and the task forbids using a
// step count to *make* the level hard.
const HELL_SIZES = [8, 9];
const HELL_MIN_STEPS = 40;
// Hell's Stage-1 budget is deeper again. The 24-cell gate is pickier than Hard's, so a single day
// that exhausts Stage 1 must not fall into a 24-cell exhaustive sweep (C(24,8)+C(24,9) is over two
// million subsets). The measured Stage-1 hit rate at 8-9 clues is effectively 100% within a few
// hundred draws, so 900 draws removes the tail entirely, and the sweep cap below (which does not
// apply to Easy/Medium/Hard) keeps the safety net bounded on the rare day that still misses.
const HELL_MAX_ATTEMPTS = 900;
const HELL_MAX_SWEEP = 60000;
// Hell Expert is the round-10-final twenty-eight-cell model (a 14-cell wing, a 1..14 domain, three
// chained five/six/five-cell ribs, a fold sum of 15) with two cross-wing veins that couple the two
// wings. It is deliberately NOT the 24-cell board with clues removed: on top of the usual gate, its
// gate requires that the BASIC solver (rules A/B/C) CANNOT finish the board - only the advanced
// solver, which also applies the cross-wing veins (rule D), can. Its clue band is 9-10, about a
// third of the board, the same ratio every other level uses; the difficulty comes from the rule you
// must reach for, never from the step count.
const HELL_EXPERT_SIZES = [9, 10];
const HELL_EXPERT_MIN_STEPS = 40;
// The 28-cell gate is the pickiest in the game, so one draw is given a deeper random search and, if
// that key is barren, a fresh answer key rather than an exhaustive sweep of the barren key's
// subsets. `maxSolutions` bounds how many keys one draw may try; the walk is finite either way.
const HELL_EXPERT_MAX_ATTEMPTS = 400;
const HELL_EXPERT_MAX_SOLUTIONS = 60;
const HELL_EXPERT_MAX_SWEEP = 20000;
// The gate answers only "exactly one?" and "at least two?", so its whole-list walks stop at the
// second hit instead of counting thousands of tuples per candidate.
const HELL_EXPERT_GATE_LIMIT = 2;
// Hard (V3) is the twenty-four-cell board with the Balance (E) and Triad (F) families added on top
// of A/B/C. Its clue band is 7-8 cells; the gate is stricter than any earlier level because the new
// rules must actually appear in the recorded solve (E and F both), so the band is a shade leaner
// than the geometry alone would suggest. Difficulty comes from the extra rule, never the step count.
const HARD_EF_SIZES = [7, 8];
const HARD_EF_MIN_STEPS = 40;
const HARD_EF_MAX_ATTEMPTS = 600;
const HARD_EF_MAX_SWEEP = 60000;
// Hell (V3) is the twenty-eight-cell expert board with Balance (E), Triad (F) and Equal Gap (G)
// added, on top of the inherited cross-wing veins (D). Its clue band is 10-11 cells. The gate is
// the strictest in the game: unique, fold-necessary, and the recorded solve must use D, E and F
// (three advanced families) while the BASIC solver (A/B/C) must fail outright.
const HELL_EFG_SIZES = [10, 11];
const HELL_EFG_MIN_STEPS = 45;
const HELL_EFG_MAX_ATTEMPTS = 400;
const HELL_EFG_MAX_SOLUTIONS = 60;
const HELL_EFG_MAX_SWEEP = 20000;
const HELL_EFG_GATE_LIMIT = 2;
// Hard's Stage-1 budget is deeper than Easy/Medium's 120. On a 20-cell board the gate is pickier, and
// the measured Stage-1 hit distribution (reports/round9-daily-feasibility) has a thin tail: about
// 1.75% of days need more than 120 random draws, and a single one that exhausts Stage 1 falls into
// the exhaustive Stage-2 sweep, which is expensive. 600 draws costs a few hundred ms in the worst
// case and removes the tail entirely, so the sweep stays a safety net instead of a routine path.
const HARD_MAX_ATTEMPTS = 600;
const DEFAULT_MAX_ATTEMPTS = 120;
// The one place a level's generation parameters live, so the daily challenge, the manifest builder
// and the round-2 API all ask for the same thing by name. `difficulty` selects the model (via
// solver/model.js) as well as the clue band and the difficulty floor; `minSteps: 0` means "any
// guess-free puzzle the gate allows".
const DIFFICULTY_PROFILES = {
  easy: { difficulty: 'easy', sizes: EASY_SIZES, minSteps: 0 },
  medium: { difficulty: 'medium', sizes: MEDIUM_SIZES, minSteps: MEDIUM_MIN_STEPS, maxAttempts: DEFAULT_MAX_ATTEMPTS },
  hard: { difficulty: 'hard', sizes: HARD_SIZES, minSteps: HARD_MIN_STEPS, maxAttempts: HARD_MAX_ATTEMPTS },
  hell: { difficulty: 'hell', sizes: HELL_SIZES, minSteps: HELL_MIN_STEPS, maxAttempts: HELL_MAX_ATTEMPTS, maxSweep: HELL_MAX_SWEEP },
  'hell-expert': { difficulty: 'hell-expert', sizes: HELL_EXPERT_SIZES, minSteps: HELL_EXPERT_MIN_STEPS, maxAttempts: HELL_EXPERT_MAX_ATTEMPTS, maxSolutions: HELL_EXPERT_MAX_SOLUTIONS, maxSweep: HELL_EXPERT_MAX_SWEEP, gateLimit: HELL_EXPERT_GATE_LIMIT, requireCross: true },
  'hard-ef': { difficulty: 'hard-ef', sizes: HARD_EF_SIZES, minSteps: HARD_EF_MIN_STEPS, maxAttempts: HARD_EF_MAX_ATTEMPTS, maxSweep: HARD_EF_MAX_SWEEP, gateLimit: HELL_EXPERT_GATE_LIMIT, requireAdvanced: true, requireRules: ['E', 'F'] },
  'hell-efg': { difficulty: 'hell-efg', sizes: HELL_EFG_SIZES, minSteps: HELL_EFG_MIN_STEPS, maxAttempts: HELL_EFG_MAX_ATTEMPTS, maxSolutions: HELL_EFG_MAX_SOLUTIONS, maxSweep: HELL_EFG_MAX_SWEEP, gateLimit: HELL_EFG_GATE_LIMIT, requireAdvanced: true, requireRules: ['D', 'E', 'F', 'G'] },
};

/** The generation parameters for a level, falling back to Easy for an unknown name. */
function profileFor(difficulty) {
  return DIFFICULTY_PROFILES[difficulty] || DIFFICULTY_PROFILES.easy;
}

/* ---------------------------- generation ---------------------------- */

/** Step 1: a complete, rule-valid solution (the answer key), drawn from the model's own solution space. */
function generateSolution(rng, model = S) {
  const lefts = model.solutionLefts();
  const left = lefts[Math.floor(rng() * lefts.length)] || lefts[0];
  return model.boardFromLeftWing(left);
}

/**
 * The no-guessing / level-shape checks, in isolation: (1) the recorded logic solver must finish the
 * board with no guessing, (2) on a cross-wing level the BASIC solver (A/B/C only) must NOT be able
 * to, so the puzzle genuinely needs a cross-wing (rule D) deduction, and (3) the deduction count
 * must reach the level's floor. Returns the logic record and a rejection reason (null when it
 * passes). `minSteps` is a soft, level-only filter - it never relaxes uniqueness or no-guessing.
 */
function logicGate(givens, minSteps, model, options) {
  const logic = L.logicSolve(givens, model);
  if (!logic.solved) return { logic, reason: 'needs-guessing' };
  // A level may demand that the BASIC rule set (A/B/C, no cross veins, no extra families) cannot
  // finish the board, so the puzzle genuinely needs an advanced deduction. `requireAdvanced` is the
  // V3 spelling (drops D and E/F/G); `requireCross` is the older D-only spelling.
  if (options.requireAdvanced) {
    const basic = L.logicSolve(givens, model, { advanced: false });
    if (basic.solved) return { logic, reason: 'advanced-not-needed' };
  } else if (options.requireCross && L.hasCrossVeins(model)) {
    const basic = L.logicSolve(givens, model, { useCrossVeins: false });
    if (basic.solved) return { logic, reason: 'cross-not-needed' };
  }
  // A level may also demand specific rule families actually appear in the recorded solve - the
  // strongest possible statement that the new rule is load-bearing (a player has to reach for it).
  if (options.requireRules && options.requireRules.length > 0) {
    const used = {
      A: logic.usedRuleA, B: logic.usedRuleB, C: logic.usedRuleC,
      D: logic.usedRuleD, E: logic.usedRuleE, F: logic.usedRuleF, G: logic.usedRuleG,
    };
    if (options.requireRules.some((rule) => !used[rule])) return { logic, reason: 'rule-not-used' };
  }
  if (logic.stepCount < minSteps) return { logic, reason: 'too-shallow' };
  return { logic, reason: null };
}

/**
 * Evaluate one candidate clue subset against the full gate, under one model.
 *
 * The gate walks whole solution lists to answer "exactly one?" / "at least two?". Levels whose
 * model supports it pass a small `gateLimit` so those walks stop at the second hit; the default
 * (no option) keeps every existing level counting exactly as it did.
 *
 * On the cross-wing (Hell expert) level the order is deliberately inverted: the cheap logic gates
 * run FIRST, so the dear rule-subset walks inside `dualNecessity` (the no-fold walk couples both
 * wings) only run on the few candidates that already pass them. The accepted set is identical -
 * only the order of the checks, hence the rejection reason a loser is filed under, changes.
 */
function evaluateClues(givens, minSteps = 0, model = S, options = {}) {
  const gateOf = () => (options.gateLimit != null
    ? model.dualNecessity(givens, { limit: options.gateLimit })
    : model.dualNecessity(givens));

  if (options.requireCross || options.requireAdvanced) {
    const { logic, reason } = logicGate(givens, minSteps, model, options);
    if (reason) return { ok: false, gate: null, logic, reason };
    const gate = gateOf();
    if (!gate.pass) return { ok: false, gate, logic, reason: 'gate' };
    return { ok: true, gate, logic, reason: null };
  }

  const gate = gateOf();
  if (!gate.pass) return { ok: false, gate, logic: null, reason: 'gate' };
  const { logic, reason } = logicGate(givens, minSteps, model, options);
  if (reason) return { ok: false, gate, logic, reason };
  return { ok: true, gate, logic, reason: null };
}

/**
 * All size-k subsets of the model's fillable cells, as arrays of ids, in a deterministic order.
 *
 * This is a lazy generator rather than a materialised array: on the 24-cell Hell board a single
 * size is hundreds of thousands of subsets, and the exhaustive sweep only ever needs to walk them
 * one at a time. Both callers (`generatePuzzle` and the manifest test) consume it with `for...of`,
 * so nothing depends on it being an array.
 */
function* subsetsOfSize(size, model = S) {
  if (size < 0 || size > model.CELL_IDS.length) return;
  const chosen = [];
  function* walk(start) {
    if (chosen.length === size) { yield chosen.slice(); return; }
    for (let i = start; i < model.CELL_IDS.length; i += 1) {
      chosen.push(model.CELL_IDS[i]);
      yield* walk(i + 1);
      chosen.pop();
    }
  }
  yield* walk(0);
}

const pickClues = (solution, subset) => Object.fromEntries(subset.map((id) => [id, solution[id]]));

/**
 * Steps 2-5 with the bounded search. Returns a full result record, or null only if even the
 * deterministic fallback could not satisfy the gate (which the round-2 study shows cannot happen
 * for the Easy band, but is handled so the caller never spins).
 *
 * The model is chosen from `options.difficulty` (via solver/model.js); `options.model` may pass a
 * model module directly (used by tests). `options.avoid` is a collection of canonical signatures
 * already published. A candidate whose canonical form is in that set is rejected as a duplicate,
 * exactly like a gate failure: the search simply moves on. Dedup never relaxes uniqueness or dual
 * necessity, and when the pool is exhausted the function returns null rather than re-issuing an
 * equivalent puzzle.
 */
function generatePuzzle(seed, options = {}) {
  const numericSeed = typeof seed === 'number' ? seed : hashSeed(String(seed));
  const rng = makeRng(numericSeed);
  const difficulty = options.difficulty || (options.model && options.model.DIFFICULTY) || 'easy';
  const model = options.model || modelFor(difficulty);
  const profile = profileFor(difficulty);
  const sizes = options.sizes || profile.sizes;
  const minSteps = options.minSteps != null ? options.minSteps : profile.minSteps;
  const maxAttempts = options.maxAttempts || profile.maxAttempts || DEFAULT_MAX_ATTEMPTS;
  // Stage 2 is a finite sweep, so it is bounded on its own. On the largest board that bound is
  // large enough to be impractical (over two million subsets), so a level may cap it. Easy, Medium
  // and Hard leave `maxSweep` undefined and keep their exact previous behaviour.
  const maxSweep = options.maxSweep != null ? options.maxSweep : profile.maxSweep;
  const avoid = options.avoid instanceof Set ? options.avoid : new Set(options.avoid || []);
  // How many fresh answer keys one draw may try before it gives up. 1 (the default, and every
  // level but Hell expert) means the shipped behaviour: draw one solution, run the random search,
  // then the exhaustive sweep. Hell expert raises it because its gate is so selective that a few
  // solutions admit almost no qualifying clue subset at all; redrawing the answer key is far
  // cheaper than sweeping that key's subsets, and the sweep is only walked after the last key.
  const maxSolutions = options.maxSolutions || profile.maxSolutions || 1;
  const gateLimit = options.gateLimit != null ? options.gateLimit : profile.gateLimit;

  let attempts = 0;
  let rejections = 0;
  const rejectionReasons = { gate: 0, 'needs-guessing': 0, 'too-shallow': 0, 'cross-not-needed': 0, 'advanced-not-needed': 0, 'rule-not-used': 0, duplicate: 0 };
  const requireCross = options.requireCross != null ? options.requireCross : profile.requireCross;
  const requireAdvanced = options.requireAdvanced != null ? options.requireAdvanced : profile.requireAdvanced;
  const requireRules = options.requireRules || profile.requireRules;

  const consider = (givens) => {
    const result = evaluateClues(givens, minSteps, model, { requireCross, requireAdvanced, requireRules, gateLimit });
    if (!result.ok) return { status: 'reject', reason: result.reason };
    if (avoid.has(model.canonicalSignature(givens))) return { status: 'reject', reason: 'duplicate' };
    return { status: 'accept', result };
  };

  const acceptance = { seed: numericSeed, attempts, rejections, rejectionReasons, usedFallback: false };

  for (let round = 0; round < maxSolutions; round += 1) {
    const solution = generateSolution(rng, model);

    // Stage 1: bounded random search, deterministic for the seed.
    for (let i = 0; i < maxAttempts; i += 1) {
      attempts += 1;
      const size = sizes[i % sizes.length];
      const order = shuffle(model.CELL_IDS, rng).slice(0, size);
      const givens = pickClues(solution, order);
      const outcome = consider(givens);
      if (outcome.status === 'accept') {
        return finish(model, solution, givens, outcome.result, { ...acceptance, attempts, rejections, rejectionReasons });
      }
      rejections += 1;
      rejectionReasons[outcome.reason] += 1;
    }

    // Stage 2: the deterministic exhaustive sweep over this key's clue sizes. Finite, so it always
    // terminates; `maxSweep` (unset for Easy/Medium/Hard) caps how far it walks. On a level that
    // redraws keys it is walked only once, after the last key, so a barren key never pays for it.
    if (round === maxSolutions - 1) {
      let swept = 0;
      for (const size of sizes) {
        for (const subset of subsetsOfSize(size, model)) {
          if (maxSweep != null && swept >= maxSweep) return null;
          swept += 1;
          attempts += 1;
          const givens = pickClues(solution, subset);
          const outcome = consider(givens);
          if (outcome.status === 'accept') {
            return finish(model, solution, givens, outcome.result, { ...acceptance, attempts, rejections, rejectionReasons, usedFallback: true });
          }
          rejections += 1;
          rejectionReasons[outcome.reason] += 1;
        }
      }
    }
  }

  return null;
}

function finish(model, solution, givens, result, meta) {
  return {
    givens,
    solution,
    givenCount: model.validatePuzzle(givens).givenCount,
    unique: result.gate.unique,
    legal: model.isLegalClues(givens),
    solutions: result.gate.full,
    gate: result.gate,
    logic: {
      solved: result.logic.solved,
      stepCount: result.logic.stepCount,
      usedRuleA: result.logic.usedRuleA,
      usedRuleB: result.logic.usedRuleB,
      usedRuleC: result.logic.usedRuleC,
      usedRuleD: result.logic.usedRuleD,
      usedRuleE: result.logic.usedRuleE,
      usedRuleF: result.logic.usedRuleF,
      usedRuleG: result.logic.usedRuleG,
    },
    seed: meta.seed,
    canonical: model.canonicalSignature(givens),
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
  HARD_SIZES,
  HARD_MIN_STEPS,
  HARD_MAX_ATTEMPTS,
  HELL_SIZES,
  HELL_MIN_STEPS,
  HELL_MAX_ATTEMPTS,
  HELL_MAX_SWEEP,
  HELL_EXPERT_SIZES,
  HELL_EXPERT_MIN_STEPS,
  HELL_EXPERT_MAX_ATTEMPTS,
  HELL_EXPERT_MAX_SOLUTIONS,
  HELL_EXPERT_MAX_SWEEP,
  HELL_EXPERT_GATE_LIMIT,
  HARD_EF_SIZES,
  HARD_EF_MIN_STEPS,
  HELL_EFG_SIZES,
  HELL_EFG_MIN_STEPS,
  DIFFICULTY_PROFILES,
  DEFAULT_MAX_ATTEMPTS,
  profileFor,
  modelFor,
  makeRng,
  hashSeed,
  shuffle,
  generateSolution,
  evaluateClues,
  subsetsOfSize,
  generatePuzzle,
};
