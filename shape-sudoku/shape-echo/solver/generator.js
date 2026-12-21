'use strict';

/**
 * Shape Echo - the puzzle generator.
 *
 * The pipeline is exactly the one the task asks for, and nothing is accepted until every stage
 * passes:
 *
 *   1. draw a complete, rule-valid answer key (a random 6x6 Latin square, cut to the tier's width);
 *   2. configure a valid set of Echo relations that the answer key actually satisfies, honouring
 *      the tier's plan (how many, which directions, shared nodes, chains);
 *   3. dig cells out of the key, keeping the board unique under A/B + Echo at every step;
 *   4. gate the result:
 *        - UNIQUE          : exactly one board satisfies clues + Echo;
 *        - ECHO NECESSARY  : with the Echo relations dropped, at least a second board satisfies
 *                            the clues - i.e. the Echo is load-bearing, not a restatement of A/B;
 *        - LOGIC-SOLVABLE  : the recorded human-style solver finishes it with no guessing;
 *        - ECHO USED       : that solve really reaches for Rule E (on a tier that has Echo).
 *
 * Search is bounded and deterministic for a seed, and falls back to a redraw, so it can never spin.
 */

const G = require('./geometry.js');
const L = require('./latin.js');
const Echo = require('./echo.js');
const S = require('./solver.js');
const LS = require('./logic-solver.js');
const { makeRng, hashSeed, shuffle } = require('./rng.js');
const { profileFor } = require('./difficulty.js');

const MAX_ROUNDS = 400;

/* ------------------------------ relations ------------------------------ */

const unionCells = (relations) => {
  const set = new Set();
  for (const rel of relations) for (const id of [...rel.a, ...rel.b]) set.add(id);
  return set;
};

const sharesCells = (a, b) => [...a.a, ...a.b].some((id) => b.a.includes(id) || b.b.includes(id));

/**
 * Choose the Echo relations for `board` that honour `plan` (or null when the key cannot carry
 * enough of them). Relations are drawn from the geometric candidate list and are only kept when the
 * answer key really satisfies the chosen direction, so the finished puzzle always has the key as a
 * solution. Ties prefer candidates that share cells, which is what builds the shared-node / chained
 * Echoes the higher tiers require.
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
  const target = plan.min + Math.floor(rng() * (plan.max - plan.min + 1));

  let wantSame = 0;
  let wantReverse = 0;
  if (plan.kinds.length === 1) {
    if (plan.kinds[0] === 'same') wantSame = target; else wantReverse = target;
  } else if (plan.requireBothKinds) {
    wantReverse = Math.max(plan.minReverse || 1, 1);
    wantSame = target - wantReverse;
    if (wantSame < 1) { wantSame = 1; wantReverse = Math.max(1, target - 1); }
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
  while (picked.length < target) {
    let best = null;
    for (const item of pool) {
      if (item.kind === 'same' && sLeft <= 0) continue;
      if (item.kind === 'reverse' && rLeft <= 0) continue;
      if (picked.some((p) => p.c.key === item.c.key)) continue;
      const shared = picked.some((p) => sharesCells(p.c, item.c));
      const score = (shared ? 4 : 0) + rng();
      if (!best || score > best.score) best = { item, score, shared };
    }
    if (!best) break;
    picked.push(best.item);
    if (best.item.kind === 'same') sLeft -= 1; else rLeft -= 1;
  }
  if (picked.length !== target) return null;
  if (plan.requireBothKinds && !(picked.some((p) => p.kind === 'same') && picked.some((p) => p.kind === 'reverse'))) return null;

  const relations = picked.map((p, index) => Echo.makeRelation({
    id: `E${index + 1}`,
    kind: p.kind,
    a: p.c.a,
    b: p.c.b,
    meta: p.c,
  }));

  if (plan.requireShared) {
    const shared = relations.some((rel, i) => relations.some((other, j) => j > i && sharesCells(rel, other)));
    if (!shared) return null;
  }
  if (plan.requireChain) {
    const cells = relations.map((rel) => new Set([...rel.a, ...rel.b]));
    const chained = cells.some((a, i) => cells.some((b, j) => j !== i && [...a].some((id) => b.has(id))));
    if (!chained) return null;
  }
  return relations;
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
  const logic = LS.logicSolve(tier, givens, relations);
  if (!logic.solved) return { ok: false, reason: 'needs-guessing', report, logic };
  if (relations.length > 0 && !logic.usedRuleE) return { ok: false, reason: 'echo-unused-in-logic', report, logic };
  const [lo, hi] = profile.clues;
  if (report.givenCount > hi) return { ok: false, reason: 'too-many-clues', report, logic };
  if (report.givenCount < lo) return { ok: false, reason: 'too-few-clues', report, logic };
  return { ok: true, reason: null, report, logic };
}

/* ------------------------------ top level ------------------------------ */

function finish(tier, seed, solution, givens, relations, result, meta) {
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
      stepCount: result.logic.stepCount,
      echoStepCount: result.logic.echoStepCount,
      usedRuleA: result.logic.usedRuleA,
      usedRuleB: result.logic.usedRuleB,
      usedRuleE: result.logic.usedRuleE,
    },
    echoCount: relations.length,
    echoKinds: relations.map((rel) => rel.kind),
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

  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const square = L.randomLatinSquare(rng, G.PETALS);
    if (!square) continue;
    const solution = L.boardFromSquare(tier, square);
    const relations = selectRelations(tier, solution, plan, rng);
    if (!relations) { rejections += 1; rejectionReasons['no-relations'] = (rejectionReasons['no-relations'] || 0) + 1; continue; }

    const givens = digHoles(tier, solution, relations, profile.clues[0], rng);
    attempts += 1;
    const outcome = gate(tier, givens, relations, profile);
    if (!outcome.ok) {
      rejections += 1;
      rejectionReasons[outcome.reason] = (rejectionReasons[outcome.reason] || 0) + 1;
      continue;
    }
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
  while (out.length < count && guard < count * 60) {
    const puzzle = generatePuzzle(tier, seed, { avoid });
    seed += 1;
    guard += 1;
    if (!puzzle) continue;
    const sig = serializePuzzle(puzzle);
    if (avoid.has(sig)) continue;
    avoid.add(sig);
    out.push(puzzle);
  }
  return out;
}

module.exports = {
  MAX_ROUNDS,
  selectRelations,
  digHoles,
  gate,
  generatePuzzle,
  generateSet,
  serializePuzzle,
};
