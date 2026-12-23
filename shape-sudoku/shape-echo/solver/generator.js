'use strict';

/**
 * Shape Echo - the puzzle generator.
 *
 * The pipeline is exactly the one the task asks for, and nothing is accepted until every stage
 * passes:
 *
 *   1. draw a complete, rule-valid answer key that already satisfies A/B/C AND the six overlapping
 *      crystal regions (Rule D). A Latin square cannot do this - D cuts across the slots and petals
 *      - so the key is drawn by `L.randomSolution`, which backtracks over the cells with every rule
 *      checked on the fly;
 *   2. dig cells out of the key, keeping the board unique under the full A/B/C/D rule set at every
 *      step, down to the lean end of the tier's clue band;
 *   3. gate the result:
 *        - UNIQUE          : exactly one board satisfies the clues under A/B/C/D;
 *        - D NECESSARY     : with Rule D dropped the clue set admits a second board - i.e. the six
 *                            regions are load-bearing, not a restatement of A/B/C;
 *        - LOGIC-SOLVABLE  : the recorded human-style solver finishes it with no guessing;
 *        - LAYER           : a Hard/Hell puzzle must STALL the basic layer (the player really needs
 *                            candidate refutation), and reach the tier's minimum refutation count;
 *        - CLUE BAND       : the finished clue count must land inside the tier's band.
 *
 * Search is bounded and deterministic for a seed, and falls back to a redraw, so it can never spin.
 */

const G = require('./geometry.js');
const L = require('./latin.js');
const S = require('./solver.js');
const LS = require('./logic-solver.js');
const { regionStats } = require('./metrics.js');
const { makeRng, hashSeed, shuffle } = require('./rng.js');
const { profileFor, difficultyInfo, difficultyId, hasSublevels, LEVEL_TARGETS } = require('./difficulty.js');

const MAX_ROUNDS = 900;

/* ------------------------------ digging ------------------------------ */

/**
 * Remove cells from the answer key in random order, restoring any removal that breaks uniqueness.
 * Stops once the clue count reaches `target` (the lean end of the tier band), so the finished
 * puzzle is as sparse as the band allows while staying unique under A/B/C/D.
 */
function digHoles(tier, solution, target, rng) {
  const ids = G.cellIds(tier);
  const givens = {};
  for (const id of ids) givens[id] = solution[id];
  let count = ids.length;
  for (const id of shuffle(ids, rng)) {
    if (count <= target) break;
    const saved = givens[id];
    delete givens[id];
    count -= 1;
    const solutions = S.countSolutions(tier, givens, { limit: 2 });
    if (solutions !== 1) { givens[id] = saved; count += 1; }
  }
  return givens;
}

/* ------------------------------ gate ------------------------------ */

/**
 * The player-visible work of a recorded solve, used to rank candidate reveal steps. Fewer recorded
 * deductions means an easier board, so the reveal always adds the cell that leaves the solve
 * smallest; advanced steps and refutations weigh a little extra so a derived Hard/Hell keeps its
 * technique instead of collapsing to singles.
 */
const levelScore = (logic) => logic.stepCount * 100 + logic.advancedStepCount * 2 + logic.probeCount * 5;

/**
 * The full gate, minus (optionally) the clue-count band. `enforceClueBand: false` is how a derived
 * sub-level is checked: it must be unique, D-necessary, logic-solvable and on the right layer, but
 * its clue count is set by the reveal target rather than the tier band. `minAdvanced` is honoured
 * whenever the profile carries it (only the lean Level-3 profile does; the reveal passes a copy with
 * it cleared).
 */
function assessPuzzle(tier, givens, profile, { enforceClueBand = true } = {}) {
  const report = S.puzzleReport(tier, givens);
  if (!report.unique) return { ok: false, reason: 'not-unique', report };
  if (!report.dNecessary) return { ok: false, reason: 'ruleD-redundant', report };

  const advanced = LS.logicSolve(tier, givens);
  if (!advanced.solved) return { ok: false, reason: 'needs-guessing', report, logic: advanced };
  if (!advanced.usedRuleD) return { ok: false, reason: 'ruleD-unused-in-logic', report, logic: advanced };

  // The layer split is what makes the ladder honest: the lower three tiers must be finished by the
  // BASIC layer alone (so Hard/Hell are genuinely harder, not just bigger), and Hard/Hell must STALL
  // that layer so the player really has to work the candidates.
  const basic = LS.logicSolve(tier, givens, { advanced: false });
  if (profile.layer === 'advanced') {
    if (basic.solved) return { ok: false, reason: 'basic-layer-suffices', report, logic: advanced, basic };
    if (profile.minAdvanced != null && advanced.advancedStepCount < profile.minAdvanced) {
      return { ok: false, reason: 'too-few-advanced-steps', report, logic: advanced, basic };
    }
  } else if (!basic.solved) {
    return { ok: false, reason: 'basic-layer-insufficient', report, logic: advanced, basic };
  }

  if (enforceClueBand) {
    const [lo, hi] = profile.clues;
    if (report.givenCount > hi) return { ok: false, reason: 'too-many-clues', report, logic: advanced };
    if (report.givenCount < lo) return { ok: false, reason: 'too-few-clues', report, logic: advanced };
  }
  return { ok: true, reason: null, report, logic: advanced, basic, score: levelScore(advanced) };
}

function gate(tier, givens, profile) {
  return assessPuzzle(tier, givens, profile, { enforceClueBand: true });
}

/* ------------------------------ sub-level reveal ------------------------------ */

/**
 * Grow a lean base into an easier sub-level by revealing extra KNOWN cells out of the SAME answer
 * key - never by deleting clues. Clues are only ever added, the answer key never changes, so a
 * derived Level 2 / Level 1 shares its solution with the Level 3 base (which is why the Daily board
 * locks the chosen sub-level for the day).
 *
 * Each added clue is chosen to keep the real reasoning as small as possible (the candidate that
 * minimises `levelScore`), so the extra givens mean FEWER deductions the player must make - the
 * business of the easier rung. An addition is only allowed when it keeps the board unique,
 * D-necessary, logic-solvable and on the profile's layer, so no clue is ever revealed at the cost of
 * honesty. A step is ALSO refused when it would raise the recorded deduction count: the ladder ranks
 * by reasoning, and a heuristic solve is not monotone in the clue count, so an extra clue that made
 * the recorded solve longer would publish a gentler rung that is measurably harder work. When the
 * base cannot reach `targetClues` under those rules, the reveal reports `cannot-reach-target` and the
 * caller draws a fresh base.
 */
const REVEAL_DOMAIN_CAP = 3;
const REVEAL_CANDIDATE_CAP = 5;

/**
 * The cells worth revealing next: the empties the BASIC layer has narrowed most. A cell the player
 * can already get down to one or two candidates is where candidate elimination is really happening,
 * and revealing it is what eases the reasoning; a cell the basics still leave wide open tells the
 * player little. So the reveal only weighs the few most-constrained empties (ties by cell id, so the
 * choice is deterministic). This is the honest reading of "choose the extra clue from candidate
 * elimination and the region crossing", and it is also what keeps the derivation affordable.
 * `domains == null` (no basic context yet) falls back to every empty cell.
 */
function revealCandidates(tier, givens, domains) {
  const empties = G.cellIds(tier).filter((id) => givens[id] == null);
  if (!domains) return empties;
  const sized = empties.filter((id) => domains[id]);
  sized.sort((a, b) => (domains[a].size - domains[b].size) || (a < b ? -1 : 1));
  const tight = sized.filter((id) => domains[id].size <= REVEAL_DOMAIN_CAP);
  return (tight.length ? tight : sized).slice(0, REVEAL_CANDIDATE_CAP);
}

function revealGivens(tier, base, solution, targetClues, profile) {
  const ids = G.cellIds(tier);
  const givens = { ...base };
  const clueCount = () => ids.reduce((n, id) => n + (givens[id] != null ? 1 : 0), 0);
  const options = { enforceClueBand: false };

  let outcome = assessPuzzle(tier, givens, profile, options);
  if (!outcome.ok) return { ok: false, reason: `base-${outcome.reason}`, givens, outcome };

  while (clueCount() < targetClues) {
    const candidates = revealCandidates(tier, givens, outcome.basic && outcome.basic.domains);
    let best = null;
    for (const id of candidates) {
      const result = assessPuzzle(tier, { ...givens, [id]: solution[id] }, profile, options);
      if (!result.ok) continue;
      // Never trade a clue for MORE recorded work: the easier rung must stay the easier solve.
      if (result.logic.stepCount > outcome.logic.stepCount) continue;
      if (!best || result.score < best.result.score) best = { id, result };
    }
    if (!best) {
      // The tight set offered nothing that keeps the gate; fall back to every empty cell once.
      for (const id of revealCandidates(tier, givens, null)) {
        if (best) break;
        const result = assessPuzzle(tier, { ...givens, [id]: solution[id] }, profile, options);
        if (result.ok && result.logic.stepCount <= outcome.logic.stepCount) best = { id, result };
      }
    }
    if (!best) return { ok: false, reason: 'cannot-reach-target', givens, outcome, reached: clueCount() };
    givens[best.id] = solution[best.id];
    outcome = best.result;
  }
  return { ok: true, givens, outcome };
}

/* ------------------------------ top level ------------------------------ */

function finish(tier, seed, solution, givens, result, meta) {
  const stats = regionStats(tier);
  return {
    tier,
    seed,
    givens,
    solution,
    givenCount: result.report.givenCount,
    unique: result.report.unique,
    dNecessary: result.report.dNecessary,
    solutionsWithD: result.report.solutionsWithD,
    solutionsWithoutD: result.report.solutionsWithoutD,
    logic: {
      solved: result.logic.solved,
      layer: result.logic.maxLayer,
      stepCount: result.logic.stepCount,
      regionStepCount: result.logic.regionStepCount,
      probeCount: result.logic.probeCount,
      advancedStepCount: result.logic.advancedStepCount,
      usedRuleA: result.logic.usedRuleA,
      usedRuleB: result.logic.usedRuleB,
      usedRuleC: result.logic.usedRuleC,
      usedRuleD: result.logic.usedRuleD,
      usedAdvanced: result.logic.usedAdvanced,
    },
    regionStats: stats,
    attempts: meta.attempts,
    rejections: meta.rejections,
    rejectionReasons: meta.rejectionReasons,
  };
}

/**
 * Generate one puzzle for a tier from a seed. `options.profile` overrides the tier profile (used by
 * the sample runs); `options.avoid` is a set of serialized signatures already published, so the same
 * puzzle is never issued twice.
 */
function generatePuzzle(tier, seed, options = {}) {
  const numericSeed = typeof seed === 'number' ? seed : hashSeed(String(seed));
  const rng = makeRng(numericSeed);
  const profile = options.profile || profileFor(tier);
  const avoid = options.avoid instanceof Set ? options.avoid : new Set(options.avoid || []);
  const rejectionReasons = {};
  let attempts = 0;
  let rejections = 0;
  const reject = (reason) => {
    rejections += 1;
    rejectionReasons[reason] = (rejectionReasons[reason] || 0) + 1;
  };

  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const solution = L.randomSolution(tier, rng);
    if (!solution) { reject('no-key'); continue; }

    const givens = digHoles(tier, solution, profile.clues[0], rng);
    attempts += 1;

    const outcome = gate(tier, givens, profile);
    if (!outcome.ok) { reject(outcome.reason); continue; }
    const sig = serializePuzzle({ tier, givens });
    if (avoid.has(sig)) { reject('duplicate'); continue; }
    return finish(tier, numericSeed, solution, givens, outcome, { attempts, rejections, rejectionReasons });
  }
  return null;
}

/**
 * Generate one puzzle for a DIFFICULTY id (`medium-2`, `hard-1`, or a bare tier name). Level 3 (and
 * every single-rung tier) is exactly the lean base puzzle. Level 2 / Level 1 are grown out of a lean
 * base by `revealGivens` from the SAME answer key; a base that cannot reach the target is rejected
 * (`cannot-reach-target`) and a fresh one is drawn, so the ladder never fudges a clue set.
 *
 * `options.base` ({ solution, givens }) derives the sub-level from an already-chosen base instead of
 * drawing one; the Daily board uses that so a day's three sub-levels share one answer key. With no
 * base, the whole tier's levels are drawn together and the requested one is returned.
 * `options.avoid` dedups on the finished clue set, exactly like `generatePuzzle`.
 */
function generateDifficulty(id, seed, options = {}) {
  const info = difficultyInfo(id);
  if (!info) return null;

  if (info.targetClues == null) {
    const puzzle = generatePuzzle(info.tier, seed, options);
    if (!puzzle) return null;
    return { ...puzzle, difficultyId: info.id, level: info.level, targetClues: null, revealedClues: 0 };
  }

  if (options.base) {
    const drawn = deriveLevel(info.tier, options.base.solution, options.base.givens, info);
    if (!drawn) return null;
    const { tier } = info;
    return {
      ...finish(tier, typeof seed === 'number' ? seed : hashSeed(String(seed)), options.base.solution, drawn.givens, drawn.outcome, { attempts: 1, rejections: 0, rejectionReasons: {} }),
      difficultyId: info.id,
      level: info.level,
      targetClues: info.targetClues,
      revealedClues: drawn.outcome.report.givenCount - Object.keys(options.base.givens).filter((k) => options.base.givens[k] != null).length,
    };
  }

  const drawn = generateTierLevels(info.tier, seed, options);
  if (!drawn) return null;
  return drawn.difficulties[info.level];
}

/** Derive one sub-level from an already-drawn base; null when the base cannot reach the target. */
function deriveLevel(tier, solution, baseGivens, info) {
  const derivedProfile = { ...profileFor(tier), minAdvanced: null };
  const revealed = revealGivens(tier, baseGivens, solution, info.targetClues, derivedProfile);
  if (!revealed.ok) return null;
  return { givens: revealed.givens, outcome: revealed.outcome };
}

/**
 * Draw one lean base for a tier and derive EVERY sub-level from its single answer key, so the three
 * rungs of a tier share one key (which is what the Daily board relies on). Returns null when the
 * (bounded, deterministic) search cannot fill all rungs. The base clue set is the dedup signature.
 */
function generateTierLevels(tier, seed, options = {}) {
  const profile = profileFor(tier);
  const numericSeed = typeof seed === 'number' ? seed : hashSeed(String(seed));
  const rng = makeRng(numericSeed);
  const avoid = options.avoid instanceof Set ? options.avoid : new Set(options.avoid || []);
  const targets = LEVEL_TARGETS[tier] || {};
  const levels = hasSublevels(tier) ? [3, 2, 1] : [null];
  const rejectionReasons = {};
  let attempts = 0;
  let rejections = 0;
  const reject = (reason) => {
    rejections += 1;
    rejectionReasons[reason] = (rejectionReasons[reason] || 0) + 1;
  };

  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const solution = L.randomSolution(tier, rng);
    if (!solution) { reject('no-key'); continue; }

    const baseGivens = digHoles(tier, solution, profile.clues[0], rng);
    attempts += 1;

    const baseOutcome = gate(tier, baseGivens, profile);
    if (!baseOutcome.ok) { reject(baseOutcome.reason); continue; }

    const built = { 3: { givens: baseGivens, outcome: baseOutcome, targetClues: null } };
    let ok = true;
    // The rungs NEST: Level 2 is grown out of the Level-3 base, and Level 1 out of Level 2, so the
    // clue sets only ever grow (Level 3 subset of Level 2 subset of Level 1) and an easier rung can
    // never drop a clue a harder one kept.
    let from = baseGivens;
    let fromCount = baseOutcome.report.givenCount;
    for (const level of [2, 1]) {
      if (!hasSublevels(tier)) break;
      const target = targets[level];
      const revealed = target == null ? null : revealGivens(tier, from, solution, target, { ...profile, minAdvanced: null });
      if (!revealed || !revealed.ok) { reject(`level-${level}-${revealed ? revealed.reason : 'no-target'}`); ok = false; break; }
      // The clue count may only ever go UP towards the gentler rung. A lean base that already sits at
      // or above the next target (so the reveal adds nothing) would collapse the ladder, so such a
      // base is rejected here rather than published with a broken gradient.
      const count = revealed.outcome.report.givenCount;
      if (count <= fromCount) { reject(`level-${level}-no-growth`); ok = false; break; }
      built[level] = { givens: revealed.givens, outcome: revealed.outcome, targetClues: target };
      from = revealed.givens;
      fromCount = count;
    }
    if (!ok) continue;

    const sig = serializePuzzle({ tier, givens: baseGivens });
    if (avoid.has(sig)) { reject('duplicate'); continue; }

    const meta = { attempts, rejections, rejectionReasons };
    const difficulties = {};
    for (const level of levels) {
      const info = difficultyInfo(difficultyId(tier, level));
      const levelGivens = level == null ? baseGivens : built[level].givens;
      const levelOutcome = level == null ? baseOutcome : built[level].outcome;
      difficulties[level] = {
        ...finish(tier, numericSeed, solution, levelGivens, levelOutcome, meta),
        difficultyId: info ? info.id : tier,
        level: info ? info.level : null,
        targetClues: level == null ? null : built[level].targetClues,
        revealedClues: levelOutcome.report.givenCount - baseOutcome.report.givenCount,
      };
    }
    return { tier, seed: numericSeed, solution, baseGivens, baseGivens_count: baseOutcome.report.givenCount, difficulties, attempts, rejections, rejectionReasons };
  }
  return null;
}

/** Serialize a puzzle to a stable string for dedup: tier + sorted clues. */
function serializePuzzle(puzzle) {
  const clues = G.cellIds(puzzle.tier)
    .filter((id) => puzzle.givens[id] != null)
    .map((id) => `${id}=${puzzle.givens[id]}`)
    .sort()
    .join(',');
  return `${puzzle.tier}|${clues}`;
}

/** Generate `count` distinct puzzles of a tier. */
function generateSet(tier, count, baseSeed = 1) {
  const out = [];
  const avoid = new Set();
  let seed = baseSeed;
  let guard = 0;
  while (out.length < count && guard < count * 120) {
    const puzzle = generatePuzzle(tier, seed, { avoid });
    seed += 1;
    guard += 1;
    if (!puzzle) continue;
    avoid.add(serializePuzzle(puzzle));
    out.push(puzzle);
  }
  return out;
}

module.exports = {
  MAX_ROUNDS,
  digHoles,
  assessPuzzle,
  gate,
  revealGivens,
  generatePuzzle,
  generateDifficulty,
  generateTierLevels,
  generateSet,
  serializePuzzle,
};
