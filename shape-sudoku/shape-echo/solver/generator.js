'use strict';

/**
 * Shape Echo - the puzzle generator.
 *
 * The pipeline is exactly the one the task asks for, and nothing is accepted until every stage
 * passes:
 *
 *   1. draw a complete, rule-valid answer key (a random 6x6 Latin square that ALSO satisfies Rule C,
 *      cut to the tier's width);
 *   2. configure a valid set of Echo relations the answer key actually satisfies, honouring the
 *      tier's plan (how many, which directions, shared nodes, chains);
 *   3. dig cells out of the key, keeping the board unique under A/B/C + Echo at every step;
 *   4. PRUNE redundant Echo relations - a relation is dropped whenever the puzzle is still unique
 *      without it, so no arrow that adds nothing to the reasoning is ever shown to the player;
 *   5. gate the result:
 *        - PLAN            : the pruned relations still satisfy the tier plan (count, directions,
 *                            shared nodes, chain, cross-petal chain, chain length, petal span);
 *        - UNIQUE          : exactly one board satisfies clues + Echo;
 *        - ECHO NECESSARY  : with the Echo relations dropped, at least a second board satisfies
 *                            the clues - i.e. the Echo is load-bearing, not a restatement of A/B/C;
 *        - LOGIC-SOLVABLE  : the recorded human-style solver finishes it with no guessing;
 *        - LAYER           : a Hard/Hell puzzle must STALL the basic layer (the player really needs
 *                            candidate refutation), and reach the tier's minimum refutation count.
 *
 * Search is bounded and deterministic for a seed, and falls back to a redraw, so it can never spin.
 */

const G = require('./geometry.js');
const L = require('./latin.js');
const Echo = require('./echo.js');
const S = require('./solver.js');
const LS = require('./logic-solver.js');
const { relationStats } = require('./metrics.js');
const { makeRng, hashSeed, shuffle } = require('./rng.js');
const { profileFor } = require('./difficulty.js');

const MAX_ROUNDS = 900;

/* ------------------------------ relations ------------------------------ */

const sharesCells = (a, b) => [...a.a, ...a.b].some((id) => b.a.includes(id) || b.b.includes(id));

/**
 * Choose the Echo relations for `board` that honour `plan` (or null when the key cannot carry
 * enough of them). Relations are drawn from the geometric candidate list and are only kept when the
 * answer key really satisfies the chosen direction, so the finished puzzle always has the key as a
 * solution. Ties prefer candidates that share cells, which is what builds the shared-node / chained
 * Echoes the higher tiers require.
 *
 * The selection deliberately over-picks (`plan.select`, and `plan.selectReverse` reverse relations)
 * because the prune stage will drop the ones that turn out redundant.
 */
function selectRelations(tier, board, plan, rng) {
  if (!plan || plan.max === 0) return [];
  const candidates = Echo.candidateRelations(tier);
  const samePool = [];
  const reversePool = [];
  for (const c of candidates) {
    const asSame = { id: '·', kind: 'same', a: c.a, b: c.b, meta: c };
    const asReverse = { id: '·', kind: 'reverse', a: c.a, b: c.b, meta: c };
    if (plan.kinds.includes('same') && Echo.relationHolds(asSame, board) === true) samePool.push(c);
    if (plan.kinds.includes('reverse') && Echo.relationHolds(asReverse, board) === true) reversePool.push(c);
  }
  const target = plan.select != null ? plan.select : plan.max;

  let wantSame = 0;
  let wantReverse = 0;
  if (plan.kinds.length === 1) {
    if (plan.kinds[0] === 'same') wantSame = target; else wantReverse = target;
  } else if (plan.requireBothKinds) {
    wantReverse = plan.selectReverse != null ? plan.selectReverse : Math.max(1, Math.floor(target / 2));
    if (wantReverse >= target) wantReverse = target - 1;
    wantSame = target - wantReverse;
  } else {
    wantSame = target;
  }
  if (samePool.length < wantSame || reversePool.length < wantReverse) return null;

  const pool = [
    ...shuffle(samePool, rng).map((c) => ({ c, kind: 'same' })),
    ...shuffle(reversePool, rng).map((c) => ({ c, kind: 'reverse' })),
  ];
  const picked = [];
  let sLeft = wantSame;
  let rLeft = wantReverse;
  const wanted = wantSame + wantReverse;
  while (picked.length < wanted) {
    let best = null;
    for (const item of pool) {
      if (item.kind === 'same' && sLeft <= 0) continue;
      if (item.kind === 'reverse' && rLeft <= 0) continue;
      if (picked.some((p) => p.c.key === item.c.key)) continue;
      const shared = picked.some((p) => sharesCells(p.c, item.c));
      const score = (shared ? 4 : 0) + rng();
      if (!best || score > best.score) best = { item, score };
    }
    if (!best) break;
    picked.push(best.item);
    if (best.item.kind === 'same') sLeft -= 1; else rLeft -= 1;
  }
  if (picked.length !== wanted) return null;
  if (plan.requireBothKinds && !(picked.some((p) => p.kind === 'same') && picked.some((p) => p.kind === 'reverse'))) return null;

  return picked.map((p, index) => Echo.makeRelation({
    id: `E${index + 1}`,
    kind: p.kind,
    a: p.c.a,
    b: p.c.b,
    meta: p.c,
  }));
}

/** Give a pruned relation set clean, sequential ids (E1, E2, ...) for the player and the reports. */
const renumber = (relations) => relations.map((rel, i) => ({ ...rel, id: `E${i + 1}` }));

/**
 * Drop every Echo relation that adds nothing: if the puzzle is still unique WITHOUT relation `r`,
 * then `r` is redundant (its arrow only clutters the picture) and is removed. Repeated until a
 * fixpoint, so a relation that only becomes redundant after another is dropped is caught too.
 *
 * Redundancy is judged on the CLUE SET, so it can only run after the holes are dug.
 */
function pruneRedundantRelations(tier, givens, relations) {
  let kept = relations.slice();
  const removed = [];
  let changed = true;
  while (changed && kept.length > 0) {
    changed = false;
    for (let i = 0; i < kept.length; i += 1) {
      const trial = kept.filter((_, j) => j !== i);
      const solutions = S.countSolutions(tier, givens, trial, { useEcho: true, limit: 2 });
      if (solutions === 1) {
        removed.push(kept[i]);
        kept = trial;
        changed = true;
        break;
      }
    }
  }
  return { relations: kept, removed };
}

/** Does the (already pruned) relation set still honour the tier plan? */
function planSatisfied(plan, relations) {
  if (!plan) return relations.length === 0;
  const stats = relationStats(relations);
  if (stats.relationCount < plan.min || stats.relationCount > plan.max) return false;
  if (plan.kinds.length === 1 && stats.relationCount > 0) {
    if (plan.kinds[0] === 'same' && stats.sameCount === 0) return false;
    if (plan.kinds[0] === 'reverse' && stats.reverseCount === 0) return false;
  }
  if (plan.requireBothKinds && !(stats.sameCount > 0 && stats.reverseCount > 0)) return false;
  if (plan.minReverse != null && stats.reverseCount < plan.minReverse) return false;
  if (plan.requireShared && !(stats.maxComponent >= 2 || stats.intraShared >= 1)) return false;
  if (plan.requireChain && stats.maxComponent < 2) return false;
  if (plan.requireCrossPetal && !stats.crossPetalChain) return false;
  // Structural floors: the longest shared-node chain and the petal span that chain reaches. These
  // are what make Hell's relation graph genuinely deeper than Hard's, rather than merely wider.
  if (plan.minComponent != null && stats.maxComponent < plan.minComponent) return false;
  if (plan.minPetalSpan != null && stats.chainPetalSpan < plan.minPetalSpan) return false;
  return true;
}

/* ------------------------------ digging ------------------------------ */

/**
 * Remove cells from the answer key in random order, restoring any removal that breaks uniqueness.
 * Stops once the clue count reaches `target` (the lean end of the tier band), so the finished
 * puzzle is as sparse as the band allows while staying unique under A/B + Echo.
 */
function digHoles(tier, solution, relations, target, rng) {
  const ids = G.cellIds(tier);
  const givens = {};
  for (const id of ids) givens[id] = solution[id];
  let count = ids.length;
  for (const id of shuffle(ids, rng)) {
    if (count <= target) break;
    const saved = givens[id];
    delete givens[id];
    count -= 1;
    const solutions = S.countSolutions(tier, givens, relations, { useEcho: true, limit: 2 });
    if (solutions !== 1) { givens[id] = saved; count += 1; }
  }
  return givens;
}

/* ------------------------------ gate ------------------------------ */

function gate(tier, givens, relations, profile) {
  const report = S.puzzleReport(tier, givens, relations);
  if (!report.unique) return { ok: false, reason: 'not-unique', report };
  if (relations.length > 0 && !report.echoNecessary) return { ok: false, reason: 'echo-redundant', report };

  const advanced = LS.logicSolve(tier, givens, relations);
  if (!advanced.solved) return { ok: false, reason: 'needs-guessing', report, logic: advanced };
  if (relations.length > 0 && !advanced.usedRuleE) return { ok: false, reason: 'echo-unused-in-logic', report, logic: advanced };

  // The layer split is what makes the ladder honest: the lower three tiers must be finished by the
  // BASIC layer alone (so Hard/Hell are genuinely harder, not just bigger), and Hard/Hell must STALL
  // that layer so the player really has to refute candidates.
  const basic = LS.logicSolve(tier, givens, relations, { advanced: false });
  if (profile.layer === 'advanced') {
    if (basic.solved) return { ok: false, reason: 'basic-layer-suffices', report, logic: advanced, basic };
    if (profile.minProbes != null && advanced.probeCount < profile.minProbes) {
      return { ok: false, reason: 'too-few-refutations', report, logic: advanced, basic };
    }
  } else if (!basic.solved) {
    return { ok: false, reason: 'basic-layer-insufficient', report, logic: advanced, basic };
  }

  const [lo, hi] = profile.clues;
  if (report.givenCount > hi) return { ok: false, reason: 'too-many-clues', report, logic: advanced };
  if (report.givenCount < lo) return { ok: false, reason: 'too-few-clues', report, logic: advanced };
  return { ok: true, reason: null, report, logic: advanced };
}

/* ------------------------------ top level ------------------------------ */

function finish(tier, seed, solution, givens, relations, result, meta) {
  const stats = relationStats(relations);
  return {
    tier,
    seed,
    relations,
    givens,
    solution,
    givenCount: result.report.givenCount,
    unique: result.report.unique,
    echoNecessary: result.report.echoNecessary,
    solutionsWithoutEcho: result.report.solutionsWithoutEcho,
    logic: {
      solved: result.logic.solved,
      layer: result.logic.maxLayer,
      stepCount: result.logic.stepCount,
      echoStepCount: result.logic.echoStepCount,
      probeCount: result.logic.probeCount,
      usedRuleA: result.logic.usedRuleA,
      usedRuleB: result.logic.usedRuleB,
      usedRuleE: result.logic.usedRuleE,
      usedAdvanced: result.logic.usedAdvanced,
    },
    echoCount: relations.length,
    echoKinds: relations.map((rel) => rel.kind),
    relationStats: stats,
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
  const plan = profile.echo;
  const avoid = options.avoid instanceof Set ? options.avoid : new Set(options.avoid || []);
  const rejectionReasons = {};
  let attempts = 0;
  let rejections = 0;
  const reject = (reason) => {
    rejections += 1;
    rejectionReasons[reason] = (rejectionReasons[reason] || 0) + 1;
  };

  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const square = L.randomLatinSquare(rng, G.PETALS, L.tierRuleConstraint(tier));
    if (!square) continue;
    const solution = L.boardFromSquare(tier, square);
    if (!L.ruleC(solution, tier)) { reject('key-ruleC'); continue; }
    const selected = selectRelations(tier, solution, plan, rng);
    if (!selected) { reject('no-relations'); continue; }

    const givens = digHoles(tier, solution, selected, profile.clues[0], rng);
    attempts += 1;

    const pruned = pruneRedundantRelations(tier, givens, selected);
    const relations = renumber(pruned.relations);
    if (!planSatisfied(plan, relations)) { reject('plan-not-satisfied-after-prune'); continue; }

    const outcome = gate(tier, givens, relations, profile);
    if (!outcome.ok) { reject(outcome.reason); continue; }
    const sig = serializePuzzle({ tier, givens, relations });
    if (avoid.has(sig)) { reject('duplicate'); continue; }
    return finish(tier, numericSeed, solution, givens, relations, outcome, { attempts, rejections, rejectionReasons });
  }
  return null;
}

/** Serialize a puzzle to a stable string for dedup: tier + sorted clues + echo relations. */
function serializePuzzle(puzzle) {
  const clues = G.cellIds(puzzle.tier)
    .filter((id) => puzzle.givens[id] != null)
    .map((id) => `${id}=${puzzle.givens[id]}`)
    .sort()
    .join(',');
  const echoes = puzzle.relations
    .map((rel) => `${rel.kind}:${rel.a.join('>')}|${rel.b.join('>')}`)
    .sort()
    .join(';');
  return `${puzzle.tier}|${clues}|${echoes}`;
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
  selectRelations,
  pruneRedundantRelations,
  planSatisfied,
  digHoles,
  gate,
  generatePuzzle,
  generateSet,
  serializePuzzle,
};
