'use strict';

/**
 * Shape Echo - the human-style LAYERED logic solver.
 *
 * The solver never searches. It only applies deductions a player can actually see, it records
 * every one of them with its reason, and it reports WHICH layer each deduction came from, so the
 * difficulty ladder can be measured on reasoning rather than on tried-and-errored guessing.
 *
 *   LAYER "basic" - what a careful player does without hypothesising:
 *     - single : a cell is down to one candidate;
 *     - A      : corresponding-position (slot) all-different - a fixed value is removed from the
 *                other five cells of the slot, and a value that fits only one cell of the six is
 *                pinned there (hidden single; sound only for a SIX-cell group);
 *     - B      : same-petal all-different - the same two deductions over one arm;
 *     - C      : same-diameter all-different - the same two deductions over the spine cells of one
 *                diameter (a six-cell diameter is a full 1..6, so it carries the hidden single too);
 *     - E      : a SINGLE Echo relation's direct exclusion - exact arc consistency on that one
 *                relation: "with 3 here, this relation could never be completed, so 3 is out".
 *
 *   LAYER "advanced" - what a strong player does when the basics stall:
 *     - E(chain): an Echo exclusion whose relation shares a node with another relation, so the
 *                 value is knocked out by a CROSS-BRANCH chain rather than one relation alone;
 *     - probe  : candidate refutation with contradiction propagation ("assume P3S1=4; the basics
 *                 then force ... which empties P5S2 - impossible, so P3S1 != 4"). Each probe keeps
 *                 the full sub-chain that produced the contradiction, so the refutation is
 *                 explainable. This is a bounded hypothetical (failed-literal) technique, NOT
 *                 recursive backtracking: the hypothesis is only ever checked with the BASIC
 *                 propagator, and a puzzle that still stalls after probing is reported as
 *                 `needsGuessing` rather than being force-solved.
 *
 * `logicSolve(tier, givens, relations, { advanced: false })` reproduces the pure basic fixpoint -
 * that is how the generator proves a Hard/Hell puzzle actually needs the advanced layer, and
 * `useEcho: false` drops Rule E entirely (how it proves the Echo relations are load-bearing).
 */

const G = require('./geometry.js');
const L = require('./latin.js');
const Echo = require('./echo.js');

const BASIC = 'basic';
const ADVANCED = 'advanced';

function domainsFromGivens(tier, givens = {}) {
  const domains = {};
  for (const id of G.cellIds(tier)) {
    const v = givens[id];
    domains[id] = v == null ? new Set(L.VALUES) : new Set([v]);
  }
  return domains;
}

const isEmptyDomain = (domains) => Object.keys(domains).some((id) => domains[id].size === 0);

function cloneDomains(domains) {
  const out = {};
  for (const id of Object.keys(domains)) out[id] = new Set(domains[id]);
  return out;
}

/**
 * Build a propagation context. `singlesNoted` tracks the cells already announced as determined so a
 * cell is only ever reported once (givens are pre-marked, so a clue is never re-reported as a step).
 * `useC: false` drops Rule C (how the comparison run measures C's contribution).
 */
function makeContext(tier, givens, relations, useEcho, useC) {
  const domains = domainsFromGivens(tier, givens);
  const noted = new Set();
  for (const id of G.cellIds(tier)) if (domains[id].size === 1) noted.add(id);
  return {
    tier,
    domains,
    slotGroups: G.slotGroups(tier),
    petalGroups: Array.from({ length: G.PETALS }, (_, p) => G.petalCellIds(tier, p)),
    diameterGroups: useC ? G.diameterGroups(tier) : [],
    rels: useEcho ? relations : [],
    singlesNoted: noted,
  };
}

/* ------------------------------ shared helpers ------------------------------ */

/** The human name of a group rule, for the step's detail text. */
const GROUP_NAME = { A: 'slot', B: 'petal', C: 'diameter' };

/**
 * All-different over a group under one rule label. Returns true when it changed something.
 *
 * Only two deductions are allowed, and both respect what the rule really says:
 *   - naked: a pinned value is removed from the group's other cells (valid for any all-different);
 *   - hidden single: a value that fits only one cell of the group is pinned there - valid ONLY when
 *     the group must contain every value exactly once, i.e. exactly `L.VALUES.length` cells. A slot
 *     group always has six cells, so Rule A always qualifies; a petal only qualifies at Hell (six
 *     cells). At the smaller tiers Rule B is all-different (a value may be absent), so pinning would
 *     be unsound and is skipped.
 */
function propagateGroup(group, label, domains, steps) {
  let changed = false;
  const name = GROUP_NAME[label] || 'group';
  for (const id of group) {
    if (domains[id].size !== 1) continue;
    const value = [...domains[id]][0];
    for (const other of group) {
      if (other === id || domains[other].size === 1) continue;
      if (domains[other].has(value)) {
        domains[other].delete(value);
        steps.push({
          layer: BASIC,
          rule: label,
          cell: other,
          detail: `${id}=${value} is already used in its ${name}`,
          removed: [value],
        });
        changed = true;
      }
    }
  }
  if (group.length === L.VALUES.length) {
    for (const value of L.VALUES) {
      const holders = group.filter((id) => domains[id].has(value));
      if (holders.length === 1 && domains[holders[0]].size > 1) {
        const id = holders[0];
        const removed = [...domains[id]].filter((v) => v !== value);
        domains[id] = new Set([value]);
        steps.push({
          layer: BASIC,
          rule: label,
          cell: id,
          detail: `${value} fits this cell only in its ${name}`,
          removed,
        });
        changed = true;
      }
    }
  }
  return changed;
}

/** Relation -> the other relations that share at least one cell (the cross-branch links). */
function echoLinks(relations) {
  const links = new Map();
  for (const rel of relations) {
    const cells = new Set([...rel.a, ...rel.b]);
    const neighbours = [];
    for (const other of relations) {
      if (other === rel) continue;
      if ([...other.a, ...other.b].some((id) => cells.has(id))) neighbours.push(other.id);
    }
    links.set(rel.id, neighbours);
  }
  return links;
}

/**
 * Rule E: exact arc consistency for each Echo relation, on both branches. A value that has no
 * completion of the relation is removed from that cell. When the relation shares a node with
 * another relation the step is tagged with the linked relation ids, which is the trace evidence of
 * a cross-branch (chained) Echo deduction.
 */
function propagateEcho(relations, domains, steps) {
  if (relations.length === 0) return false;
  const links = echoLinks(relations);
  let changed = false;
  for (const rel of relations) {
    const feasible = Echo.relationFeasible(rel, domains);
    for (let i = 0; i < rel.a.length; i += 1) {
      const targets = [
        { id: rel.a[i], set: feasible.a[i] },
        { id: rel.b[i], set: feasible.b[i] },
      ];
      for (const { id, set } of targets) {
        const doomed = [...domains[id]].filter((v) => !set.has(v));
        if (doomed.length === 0) continue;
        for (const v of doomed) domains[id].delete(v);
        const via = links.get(rel.id) || [];
        steps.push({
          layer: BASIC,
          rule: 'E',
          cell: id,
          detail: `echo ${rel.id} (${rel.kind}) has no completion with this value`,
          removed: doomed,
          via,
        });
        changed = true;
      }
    }
  }
  return changed;
}

/** Announce newly-determined cells once, so the trace reads as a human would narrate it. */
function noteSingles(tier, ctx, steps) {
  for (const id of G.cellIds(tier)) {
    if (ctx.domains[id].size !== 1) continue;
    if (ctx.singlesNoted.has(id)) continue;
    ctx.singlesNoted.add(id);
    steps.push({
      layer: BASIC,
      rule: 'single',
      cell: id,
      detail: `${id} is down to a single candidate ${[...ctx.domains[id]][0]}`,
      removed: [],
    });
  }
}

/** One basic fixpoint pass: singles noted, A, B, C, then rule E; repeated until stable. */
function basicFixpoint(tier, ctx, steps) {
  let changed = true;
  let passes = 0;
  while (changed) {
    changed = false;
    noteSingles(tier, ctx, steps);
    if (isEmptyDomain(ctx.domains)) return true;
    for (const group of ctx.slotGroups) if (propagateGroup(group, 'A', ctx.domains, steps)) changed = true;
    if (isEmptyDomain(ctx.domains)) return true;
    for (const group of ctx.petalGroups) if (propagateGroup(group, 'B', ctx.domains, steps)) changed = true;
    if (isEmptyDomain(ctx.domains)) return true;
    for (const group of ctx.diameterGroups) if (propagateGroup(group, 'C', ctx.domains, steps)) changed = true;
    if (isEmptyDomain(ctx.domains)) return true;
    if (ctx.rels.length > 0 && propagateEcho(ctx.rels, ctx.domains, steps)) changed = true;
    if (isEmptyDomain(ctx.domains)) return true;
    passes += 1;
    if (passes > 2000) break;
  }
  return isEmptyDomain(ctx.domains);
}

/**
 * Advanced layer: candidate refutation with contradiction propagation. For every undetermined cell
 * and every remaining candidate, assume the value, run the BASIC propagator, and if it contradicts,
 * drop the candidate and keep the whole contradiction chain as the explanation.
 */
function probePass(tier, ctx, steps, limit) {
  let changed = false;
  let probes = 0;
  for (const id of G.cellIds(tier)) {
    if (ctx.domains[id].size <= 1) continue;
    for (const v of [...ctx.domains[id]].sort((a, b) => a - b)) {
      if (!ctx.domains[id].has(v)) continue;
      if (probes >= limit) return changed;
      probes += 1;
      const trial = cloneDomains(ctx.domains);
      trial[id] = new Set([v]);
      const chain = [];
      const trialCtx = {
        tier: ctx.tier,
        domains: trial,
        slotGroups: ctx.slotGroups,
        petalGroups: ctx.petalGroups,
        diameterGroups: ctx.diameterGroups,
        rels: ctx.rels,
        singlesNoted: new Set(ctx.singlesNoted),
      };
      let contradict = isEmptyDomain(trial);
      if (!contradict) contradict = basicFixpoint(tier, trialCtx, chain);
      if (contradict) {
        ctx.domains[id].delete(v);
        steps.push({
          layer: ADVANCED,
          rule: 'probe',
          cell: id,
          removed: [v],
          detail: `assume ${id}=${v} - the basics then force a contradiction, so ${v} cannot be here`,
          chain: chain.slice(0, 60),
        });
        changed = true;
        if (ctx.domains[id].size <= 1) break;
      }
    }
    if (ctx.domains[id].size === 0) return changed;
  }
  return changed;
}

/* ------------------------------ top level ------------------------------ */

function finish(tier, ctx, steps, contradictory) {
  const ids = G.cellIds(tier);
  const unsolved = ids.filter((id) => ctx.domains[id].size !== 1);
  const board = {};
  for (const id of ids) board[id] = ctx.domains[id].size === 1 ? [...ctx.domains[id]][0] : null;
  const echoSteps = steps.filter((s) => s.rule === 'E');
  const probeSteps = steps.filter((s) => s.rule === 'probe');
  const advancedSteps = steps.filter((s) => s.layer === ADVANCED);
  const chainedEcho = echoSteps.filter((s) => s.via && s.via.length > 0);
  return {
    solved: !contradictory && unsolved.length === 0,
    contradictory,
    needsGuessing: !contradictory && unsolved.length > 0,
    steps,
    stepCount: steps.length,
    usedRuleA: steps.some((s) => s.rule === 'A'),
    usedRuleB: steps.some((s) => s.rule === 'B'),
    usedRuleC: steps.some((s) => s.rule === 'C'),
    usedRuleE: echoSteps.length > 0,
    echoStepCount: echoSteps.length,
    chainedEchoStepCount: chainedEcho.length,
    usedChainedEcho: chainedEcho.length > 0,
    probeCount: probeSteps.length,
    advancedStepCount: advancedSteps.length,
    usedAdvanced: advancedSteps.length > 0,
    maxLayer: advancedSteps.length > 0 ? ADVANCED : BASIC,
    unsolvedCells: unsolved,
    domains: ctx.domains,
    board,
  };
}

/**
 * Solve by reasoning alone. `options.useEcho: false` drops Rule E; `options.useC: false` drops Rule
 * C; `options.advanced: false` stops at the basic layer. Returns the recorded steps, whether the
 * board is fully solved, which layers and rules were used, and the final domains.
 */
function logicSolve(tier, givens = {}, relations = [], options = {}) {
  const useEcho = options.useEcho !== false;
  const useC = options.useC !== false;
  const advanced = options.advanced !== false;
  const probeLimit = options.probeLimit != null ? options.probeLimit : 600;
  const ctx = makeContext(tier, givens, relations, useEcho, useC);
  const steps = [];

  if (isEmptyDomain(ctx.domains)) return finish(tier, ctx, steps, true);

  basicFixpoint(tier, ctx, steps);
  if (isEmptyDomain(ctx.domains)) return finish(tier, ctx, steps, true);

  if (advanced) {
    let rounds = 0;
    while (rounds < 300) {
      if (!probePass(tier, ctx, steps, probeLimit)) break;
      basicFixpoint(tier, ctx, steps);
      if (isEmptyDomain(ctx.domains)) return finish(tier, ctx, steps, true);
      rounds += 1;
    }
  }
  return finish(tier, ctx, steps, false);
}

/** The trace-friendly view of a solve: the ordered, reasoned steps. */
function solveWithTrace(tier, givens = {}, relations = [], options = {}) {
  const result = logicSolve(tier, givens, relations, options);
  return { ...result, trace: result.steps };
}

/** Which rule families and layers the recorded solve actually needed. */
function requiredRuleFamilies(tier, givens, relations = []) {
  const result = logicSolve(tier, givens, relations);
  const families = [];
  if (result.usedRuleA) families.push('A');
  if (result.usedRuleB) families.push('B');
  if (result.usedRuleC) families.push('C');
  if (result.usedRuleE) families.push('E');
  if (result.usedAdvanced) families.push('probe');
  return { ...result, families };
}

module.exports = {
  BASIC,
  ADVANCED,
  domainsFromGivens,
  logicSolve,
  solveWithTrace,
  requiredRuleFamilies,
  propagateEcho,
};
