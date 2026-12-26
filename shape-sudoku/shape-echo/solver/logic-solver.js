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
 *     - D      : crystal-region all-different - the same two deductions over one of the six
 *                overlapping regions. A region is ALWAYS six cells, so it always carries the hidden
 *                single, and a shared cell is bound by every region that contains it.
 *
 *   LAYER "advanced" - what a strong player does when the basics stall:
 *     - probe  : candidate refutation with contradiction propagation ("assume P3S1=4; the basics
 *                then force ... which empties P5S2 - impossible, so P3S1 != 4"). Each probe keeps
 *                the full sub-chain that produced the contradiction, so the refutation is
 *                explainable. This is a bounded hypothetical (failed-literal) technique, NOT
 *                recursive backtracking: the hypothesis is only ever checked with the BASIC
 *                propagator, and a puzzle that still stalls after probing is reported as
 *                `needsGuessing` rather than being force-solved.
 *
 * `logicSolve(tier, givens, { advanced: false })` reproduces the pure basic fixpoint - that is how
 * the generator proves a Hard/Hell puzzle actually needs the advanced layer, and `useD: false`
 * drops Rule D entirely (how it proves the regions are load-bearing).
 */

const G = require('./geometry.js');
const L = require('./latin.js');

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
 * `useC: false` drops Rule C and `useD: false` drops Rule D (how the comparison runs measure their
 * contribution).
 */
function makeContext(tier, givens, useD, useC) {
  const domains = domainsFromGivens(tier, givens);
  const noted = new Set();
  for (const id of G.cellIds(tier)) if (domains[id].size === 1) noted.add(id);
  const slotGroups = G.slotGroups(tier);
  // Rule B (petal all-different) is dropped on a tier that has none (the 7-cell Hard shape - see
  // geometry.hasRuleB): an empty `petalGroups` removes it from every pass, the labelled view and the
  // advanced techniques at once, so no Hard deduction can ever lean on an unsatisfiable rule.
  const petalGroups = G.hasRuleB(tier)
    ? Array.from({ length: G.PETALS }, (_, p) => G.petalCellIds(tier, p))
    : [];
  const diameterGroups = useC ? G.diameterGroups(tier) : [];
  const regionGroups = useD ? G.regionGroups(tier) : [];
  // The "named" view of every all-different group, used by the advanced techniques (subsets and
  // locked candidates need to know which rule a group belongs to, and the group's cell set).
  const labelled = [
    ...slotGroups.map((ids) => ({ label: 'A', name: 'slot', ids })),
    ...petalGroups.map((ids) => ({ label: 'B', name: 'petal', ids })),
    ...diameterGroups.map((ids) => ({ label: 'C', name: 'diameter', ids })),
    ...regionGroups.map((ids) => ({ label: 'D', name: 'region', ids })),
  ];
  for (const g of labelled) g.set = new Set(g.ids);
  return {
    tier,
    domains,
    slotGroups,
    petalGroups,
    diameterGroups,
    regionGroups,
    allGroups: labelled,
    // A group with exactly VALUES.length cells MUST hold 1..6 once each; only those groups may be
    // the source of the deductions that assume "this value is somewhere in the group".
    fullGroups: labelled.filter((g) => g.ids.length === L.VALUES.length),
    singlesNoted: noted,
  };
}

/* ------------------------------ shared helpers ------------------------------ */

/** The human name of a group rule, for the step's detail text. */
const GROUP_NAME = { A: 'slot', B: 'petal', C: 'diameter', D: 'region' };

/**
 * All-different over a group under one rule label. Returns true when it changed something.
 *
 * Only two deductions are allowed, and both respect what the rule really says:
 *   - naked: a pinned value is removed from the group's other cells (valid for any all-different);
 *   - hidden single: a value that fits only one cell of the group is pinned there - valid ONLY when
 *     the group must contain every value exactly once, i.e. exactly `L.VALUES.length` cells. A slot
 *     group always has six cells, so Rule A always qualifies; a region group always has six cells
 *     too, so Rule D always qualifies; a petal only qualifies on a full-1..6 petal (six cells). On a
 *     tier with no Rule B (the 7-cell Hard shape) the petal group is never built at all, so Rule B
 *     is not even considered.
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

/* ------------------------------ advanced techniques ------------------------------ */

/** All k-sized subsets of `arr` - the technique search space is tiny (groups hold at most 6). */
function combos(arr, k) {
  const out = [];
  const walk = (start, picked) => {
    if (picked.length === k) { out.push(picked.slice()); return; }
    for (let i = start; i < arr.length; i += 1) { picked.push(arr[i]); walk(i + 1, picked); picked.pop(); }
  };
  walk(0, []);
  return out;
}

/**
 * Naked subset (pair/triple/quad): if `k` cells of a group between them allow only `k` different
 * values, those values are used up there, so every OTHER cell of the group loses them. Sound for
 * ANY all-different group - it only uses pigeonhole, never "the group must hold every value".
 */
function groupNakedSubsets(group, label, domains, steps) {
  let changed = false;
  const name = GROUP_NAME[label] || 'group';
  const maxK = Math.min(4, group.length - 1);
  for (let k = 2; k <= maxK; k += 1) {
    for (const cells of combos(group, k)) {
      const union = new Set();
      for (const id of cells) for (const v of domains[id]) union.add(v);
      if (union.size !== k) continue;
      const values = [...union].sort((a, b) => a - b);
      for (const other of group) {
        if (cells.includes(other)) continue;
        for (const v of values) {
          if (!domains[other].has(v)) continue;
          domains[other].delete(v);
          steps.push({
            layer: ADVANCED,
            rule: 'naked-subset',
            cell: other,
            removed: [v],
            detail: `${cells.join('/')} are the only cells of their ${name} that can hold ${values.join(',')}, so ${v} leaves`,
          });
          changed = true;
        }
      }
    }
  }
  return changed;
}

/**
 * Hidden subset (pair/triple/quad): if `k` values of a group fit in only `k` of its cells, those
 * cells hold nothing else. Sound ONLY when the group is a full 1..6 (six cells): it needs "each of
 * those values really has to be placed inside the group", which a short group (where a value may be
 * absent) does not guarantee.
 */
function groupHiddenSubsets(group, label, domains, steps) {
  if (group.length !== L.VALUES.length) return false;
  let changed = false;
  const name = GROUP_NAME[label] || 'group';
  const maxK = Math.min(4, L.VALUES.length - 2);
  for (let k = 2; k <= maxK; k += 1) {
    for (const values of combos(L.VALUES, k)) {
      const holders = group.filter((id) => values.some((v) => domains[id].has(v)));
      if (holders.length !== k) continue;
      for (const id of holders) {
        for (const v of [...domains[id]]) {
          if (values.includes(v)) continue;
          domains[id].delete(v);
          steps.push({
            layer: ADVANCED,
            rule: 'hidden-subset',
            cell: id,
            removed: [v],
            detail: `${values.join(',')} fit only in ${holders.join('/')} of their ${name}, so ${v} leaves`,
          });
          changed = true;
        }
      }
    }
  }
  return changed;
}

/**
 * Locked candidates (pointing): a full group must contain every value, so if all the places a value
 * can go inside it also lie in another group, that value occupies one of the shared cells and can
 * leave the rest of the other group. This is the deduction that makes the OVERLAPPING regions pay
 * off - a region and a petal/slot that cut across each other hand each other eliminations.
 */
function lockedCandidates(ctx, domains, steps) {
  let changed = false;
  for (const source of ctx.fullGroups) {
    for (const v of L.VALUES) {
      const spots = source.ids.filter((id) => domains[id].has(v));
      if (spots.length === 0 || spots.length === source.ids.length) continue;
      for (const target of ctx.allGroups) {
        if (target.label === source.label && target.ids === source.ids) continue;
        if (!spots.every((id) => target.set.has(id))) continue;
        for (const id of target.ids) {
          if (source.set.has(id) || !domains[id].has(v)) continue;
          domains[id].delete(v);
          steps.push({
            layer: ADVANCED,
            rule: 'locked-candidate',
            cell: id,
            removed: [v],
            detail: `${v} must sit in ${spots.join('/')} of one ${source.name}, so it leaves the rest of the ${target.name}`,
          });
          changed = true;
        }
      }
    }
  }
  return changed;
}

/** Total number of candidates left - the stability probe for the advanced fixpoint. */
function domainMass(domains) {
  let total = 0;
  for (const id of Object.keys(domains)) total += domains[id].size;
  return total;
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

/** One basic fixpoint pass: singles noted, A, B, C, D; repeated until stable. */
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
    for (const group of ctx.regionGroups) if (propagateGroup(group, 'D', ctx.domains, steps)) changed = true;
    if (isEmptyDomain(ctx.domains)) return true;
    passes += 1;
    if (passes > 2000) break;
  }
  return isEmptyDomain(ctx.domains);
}

/**
 * The advanced fixpoint: the basic layer, then the candidate techniques that a careful player
 * reaches for when singles stall - naked subsets, hidden subsets and locked candidates - repeated
 * until the board stops giving anything away. Returns true when it has hit a contradiction.
 */
function advancedFixpoint(tier, ctx, steps) {
  let passes = 0;
  while (true) {
    const before = domainMass(ctx.domains);
    if (basicFixpoint(tier, ctx, steps)) return true;
    for (const group of ctx.slotGroups) groupNakedSubsets(group, 'A', ctx.domains, steps);
    if (isEmptyDomain(ctx.domains)) return true;
    for (const group of ctx.petalGroups) groupNakedSubsets(group, 'B', ctx.domains, steps);
    if (isEmptyDomain(ctx.domains)) return true;
    for (const group of ctx.diameterGroups) groupNakedSubsets(group, 'C', ctx.domains, steps);
    if (isEmptyDomain(ctx.domains)) return true;
    for (const group of ctx.regionGroups) groupNakedSubsets(group, 'D', ctx.domains, steps);
    if (isEmptyDomain(ctx.domains)) return true;
    for (const group of ctx.fullGroups) groupHiddenSubsets(group.ids, group.label, ctx.domains, steps);
    if (isEmptyDomain(ctx.domains)) return true;
    lockedCandidates(ctx, ctx.domains, steps);
    if (isEmptyDomain(ctx.domains)) return true;
    passes += 1;
    if (domainMass(ctx.domains) === before || passes > 400) return false;
  }
}

/**
 * Advanced layer: candidate refutation with contradiction propagation. For every undetermined cell
 * and every remaining candidate, assume the value, run the ADVANCED propagator, and if it
 * contradicts, drop the candidate and keep the whole contradiction chain as the explanation. The
 * trial runs the advanced fixpoint (not just the basics) so a refutation is found whenever the
 * candidate techniques can see the dead end - this is what makes the layer strictly stronger than
 * the basic-propagation-only version.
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
        regionGroups: ctx.regionGroups,
        allGroups: ctx.allGroups,
        fullGroups: ctx.fullGroups,
        singlesNoted: new Set(ctx.singlesNoted),
      };
      let contradict = isEmptyDomain(trial);
      if (!contradict) contradict = advancedFixpoint(tier, trialCtx, chain);
      if (contradict) {
        ctx.domains[id].delete(v);
        steps.push({
          layer: ADVANCED,
          rule: 'probe',
          cell: id,
          removed: [v],
          detail: `assume ${id}=${v} - the rules then force a contradiction, so ${v} cannot be here`,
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
  const regionSteps = steps.filter((s) => s.rule === 'D');
  const probeSteps = steps.filter((s) => s.rule === 'probe');
  const advancedSteps = steps.filter((s) => s.layer === ADVANCED);
  return {
    solved: !contradictory && unsolved.length === 0,
    contradictory,
    needsGuessing: !contradictory && unsolved.length > 0,
    steps,
    stepCount: steps.length,
    usedRuleA: steps.some((s) => s.rule === 'A'),
    usedRuleB: steps.some((s) => s.rule === 'B'),
    usedRuleC: steps.some((s) => s.rule === 'C'),
    usedRuleD: regionSteps.length > 0,
    regionStepCount: regionSteps.length,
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
 * Solve by reasoning alone. `options.useD: false` drops Rule D; `options.useC: false` drops Rule C;
 * `options.advanced: false` stops at the basic layer. Returns the recorded steps, whether the board
 * is fully solved, which layers and rules were used, and the final domains.
 */
function logicSolve(tier, givens = {}, options = {}) {
  const useD = options.useD !== false;
  const useC = options.useC !== false;
  const advanced = options.advanced !== false;
  const probeLimit = options.probeLimit != null ? options.probeLimit : 160;
  const ctx = makeContext(tier, givens, useD, useC);
  const steps = [];

  if (isEmptyDomain(ctx.domains)) return finish(tier, ctx, steps, true);

  if (!advanced) {
    basicFixpoint(tier, ctx, steps);
    return finish(tier, ctx, steps, isEmptyDomain(ctx.domains));
  }

  if (advancedFixpoint(tier, ctx, steps)) return finish(tier, ctx, steps, true);

  let rounds = 0;
  while (rounds < 40) {
    if (!probePass(tier, ctx, steps, probeLimit)) break;
    if (advancedFixpoint(tier, ctx, steps)) return finish(tier, ctx, steps, true);
    rounds += 1;
  }
  return finish(tier, ctx, steps, false);
}

/** The trace-friendly view of a solve: the ordered, reasoned steps. */
function solveWithTrace(tier, givens = {}, options = {}) {
  const result = logicSolve(tier, givens, options);
  return { ...result, trace: result.steps };
}

/** Which rule families and layers the recorded solve actually needed. */
function requiredRuleFamilies(tier, givens = {}, options = {}) {
  const result = logicSolve(tier, givens, options);
  const families = [];
  if (result.usedRuleA) families.push('A');
  if (result.usedRuleB) families.push('B');
  if (result.usedRuleC) families.push('C');
  if (result.usedRuleD) families.push('D');
  if (result.usedAdvanced) families.push('probe');
  return { ...result, families };
}

module.exports = {
  BASIC,
  ADVANCED,
  domainsFromGivens,
  propagateGroup,
  logicSolve,
  solveWithTrace,
  requiredRuleFamilies,
};
