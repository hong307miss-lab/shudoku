'use strict';

/**
 * Shape Shift : a human-style logic solver that records its reasoning.
 *
 * Instead of searching, this solver only applies the deductions a player can see, and it records
 * every one of them:
 *   - Rule A  (wing permutation): a value fixed in a wing is removed from the rest of that wing.
 *   - Rule B  (fold): a cell can only keep v if its mirror can take FOLD_SUM - v.
 *   - Rule C  (rib monotonicity): a cell can only keep a value that some strictly monotonic
 *     completion of the rib still allows.
 *   - Rule D  (cross-wing vein monotonicity, Hell expert only): the same reachability argument, but
 *     on a vein that crosses the body, so it couples the two wings. It only exists on models that
 *     declare cross veins; the reference BASIC solver omits it on purpose.
 *
 * If propagation reaches a full assignment, the puzzle is solvable by pure logic (no guessing).
 * If it stalls, the puzzle needs trial and error and is reported as such.
 *
 * The rule set comes from the model passed in (`solver/model.js`), so one solver drives both
 * difficulties. Round 6.1 generalised rule C from the Easy three-cell rib to a rib of any length:
 * the feasible values are found by a forward/backward monotonic reachability pass instead of a
 * hard-coded triple, while the recorded step format is unchanged.
 */

const DEFAULT_MODEL = require('./shape-shift.js');

const VALUES = DEFAULT_MODEL.WING_VALUES;

function domainsFromGivens(givens, model = DEFAULT_MODEL) {
  const domains = {};
  for (const id of model.CELL_IDS) {
    const value = givens[id];
    domains[id] = value === null || value === undefined ? new Set(model.WING_VALUES) : new Set([value]);
  }
  return domains;
}

function removeFrom(domain, values, cell, rule, detail, steps) {
  let changed = false;
  const removed = [];
  for (const value of values) {
    if (domain.has(value)) { domain.delete(value); removed.push(value); changed = true; }
  }
  if (changed) steps.push({ rule, cell, detail, removed });
  return changed;
}

/** Rule A: a fixed value in a wing forbids the same value elsewhere in that wing. */
function propagateRuleA(domains, steps, model) {
  let changed = false;
  for (const wing of [model.LEFT_IDS, model.RIGHT_IDS]) {
    const fixed = wing.filter((id) => domains[id].size === 1).map((id) => [id, [...domains[id]][0]]);
    for (const [fixedId, value] of fixed) {
      for (const other of wing) {
        if (other === fixedId || domains[other].size === 1) continue;
        if (removeFrom(domains[other], [value], other, 'A', `${fixedId}=${value} already used in the wing`, steps)) changed = true;
      }
    }
  }
  return changed;
}

/** Rule B: the mirror pair sums to FOLD_SUM, so a candidate survives only if its complement does too. */
function propagateRuleB(domains, steps, model) {
  let changed = false;
  for (const [left, right] of model.MIRROR_PAIRS) {
    const badLeft = [...domains[left]].filter((v) => !domains[right].has(model.FOLD_SUM - v));
    if (removeFrom(domains[left], badLeft, left, 'B', `${right} cannot hold ${model.FOLD_SUM}-v`, steps)) changed = true;
    const badRight = [...domains[right]].filter((v) => !domains[left].has(model.FOLD_SUM - v));
    if (removeFrom(domains[right], badRight, right, 'B', `${left} cannot hold ${model.FOLD_SUM}-v`, steps)) changed = true;
  }
  return changed;
}

/**
 * Values of a cell that can sit in a strictly monotonic rib in a given direction (v before w iff
 * `ok(v, w)`). A forward pass keeps the values reachable from the rib's start; a backward pass keeps
 * the values from which the rib can still be finished; a value survives only if both agree.
 */
function directionFeasible(domains, cells, ok) {
  const n = cells.length;
  const forward = new Array(n);
  forward[0] = new Set(domains[cells[0]]);
  for (let i = 1; i < n; i += 1) {
    const reachable = new Set();
    for (const v of domains[cells[i]]) {
      for (const u of forward[i - 1]) { if (ok(u, v)) { reachable.add(v); break; } }
    }
    forward[i] = reachable;
  }
  const backward = new Array(n);
  backward[n - 1] = new Set(domains[cells[n - 1]]);
  for (let i = n - 2; i >= 0; i -= 1) {
    const reachable = new Set();
    for (const v of domains[cells[i]]) {
      for (const w of backward[i + 1]) { if (ok(v, w)) { reachable.add(v); break; } }
    }
    backward[i] = reachable;
  }
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const survive = new Set();
    for (const v of forward[i]) if (backward[i].has(v)) survive.add(v);
    out.push(survive);
  }
  return out;
}

/** Per-cell feasible values for one rib under rule C: usable by an increasing or a decreasing run. */
function ribFeasible(domains, cells) {
  const increasing = directionFeasible(domains, cells, (u, v) => u < v);
  const decreasing = directionFeasible(domains, cells, (u, v) => u > v);
  return cells.map((cell, i) => new Set([...increasing[i], ...decreasing[i]]));
}

/** Rule C: keep only values that some strictly monotonic completion of an effective rib allows. */
function propagateRuleC(domains, steps, model) {
  let changed = false;
  for (const vein of model.effectiveVeins()) {
    const feasible = ribFeasible(domains, vein.cells);
    for (let i = 0; i < vein.cells.length; i += 1) {
      const cell = vein.cells[i];
      const doomed = [...domains[cell]].filter((v) => !feasible[i].has(v));
      if (removeFrom(domains[cell], doomed, cell, 'C', `${vein.id} has no monotonic completion with this value`, steps)) changed = true;
    }
  }
  return changed;
}

/** Does the model declare cross-wing veins (the Hell expert board's Rule-D constraint)? */
function hasCrossVeins(model = DEFAULT_MODEL) {
  return typeof model.effectiveCrossVeins === 'function' && model.effectiveCrossVeins().length > 0;
}

/** Does the model declare extra families (V3's Balance / Triad / Equal Gap)? */
function hasExtraRules(model = DEFAULT_MODEL) {
  return typeof model.extraRules === 'function' && model.extraRules().length > 0;
}

/**
 * Is `value` on `cell` supported by the rule? A value survives only when the rule's other cells can
 * take SOME combination of their domain values that satisfies the relation with the value in place.
 * This is plain arc consistency for the rule, which is exactly the deduction a player makes when
 * three of the four bridge cells (or two of the three triad cells) are known.
 */
function extraSupported(rule, cell, value, domains) {
  const others = rule.cells.filter((id) => id !== cell);
  const assign = { [cell]: value };
  const search = (i) => {
    if (i === others.length) return rule.holds(assign);
    for (const w of domains[others[i]]) {
      assign[others[i]] = w;
      if (search(i + 1)) return true;
    }
    return false;
  };
  return search(0);
}

/**
 * Rule E / F / G: keep only values for which the extra relation still has a completion. On a model
 * with no extra rules this is a no-op, so every pre-V3 level's propagation is byte-for-byte intact.
 */
function propagateExtra(domains, steps, model) {
  let changed = false;
  for (const rule of model.extraRules()) {
    for (const cell of rule.cells) {
      const doomed = [...domains[cell]].filter((v) => !extraSupported(rule, cell, v, domains));
      if (removeFrom(domains[cell], doomed, cell, rule.id, `${rule.id} has no valid completion with this value`, steps)) {
        changed = true;
      }
    }
  }
  return changed;
}

/**
 * Rule D: a cross-wing vein is one monotonic path, so a value survives on one of its cells only when
 * some strictly monotonic completion of the whole path (the left cells, then the mirrored right
 * cells) still allows it. This is the family the Hell expert board requires and no other level has.
 * The reference BASIC solver (`options.useCrossVeins: false`) omits it on purpose - that is how the
 * difficulty evidence shows a Hell board cannot be finished by the Easy / Medium / Hard rules alone.
 */
function propagateRuleD(domains, steps, model) {
  let changed = false;
  for (const vein of model.effectiveCrossVeins()) {
    const feasible = ribFeasible(domains, vein.cells);
    for (let i = 0; i < vein.cells.length; i += 1) {
      const cell = vein.cells[i];
      const doomed = [...domains[cell]].filter((v) => !feasible[i].has(v));
      if (removeFrom(domains[cell], doomed, cell, 'D', `${vein.id} has no monotonic completion with this value`, steps)) changed = true;
    }
  }
  return changed;
}

/**
 * Run the deduction rules to a fixpoint.
 * Returns the recorded steps, whether the board is fully solved, and which rule families were used.
 *
 * `options.advanced: false` forces the BASIC rule set (A/B/C) on any model, dropping the cross veins
 * (Rule D) and every extra family (E/F/G) even when the model declares them. That is what the
 * difficulty evidence uses to prove a board genuinely needs an advanced deduction.
 * (`options.useCrossVeins: false` is the older, D-only spelling and is still honoured.)
 */
function logicSolve(givens, model = DEFAULT_MODEL, options = {}) {
  const domains = domainsFromGivens(givens, model);
  const steps = [];
  const advanced = options.advanced !== false;
  // Rule D only exists on models that declare cross-wing veins (the Hell expert board). Existing
  // levels are untouched: `hasCrossVeins` is false for them, so their propagation is identical.
  const useCross = advanced && hasCrossVeins(model) && options.useCrossVeins !== false;
  // Rule E/F/G only exist on the V3 wrapped models; on every earlier level this is a no-op.
  const useExtra = advanced && hasExtraRules(model) && options.useExtra !== false;
  let guard = 0;

  let changed = true;
  while (changed) {
    changed = false;
    if (propagateRuleA(domains, steps, model)) changed = true;
    if (propagateRuleB(domains, steps, model)) changed = true;
    if (propagateRuleC(domains, steps, model)) changed = true;
    if (useCross && propagateRuleD(domains, steps, model)) changed = true;
    if (useExtra && propagateExtra(domains, steps, model)) changed = true;
    guard += 1;
    if (guard > 1000) throw new Error('propagation did not settle');
  }

  const unsolved = model.CELL_IDS.filter((id) => domains[id].size !== 1);
  const solved = unsolved.length === 0;
  const board = {};
  for (const id of model.CELL_IDS) board[id] = domains[id].size === 1 ? [...domains[id]][0] : null;

  return {
    solved,
    needsGuessing: !solved,
    steps,
    stepCount: steps.length,
    // Round 9: the number of whole-board propagation passes (rule A -> B -> C) the fixpoint took.
    // An additive diagnostic only - it changes no recording and no other field's value; the round-9
    // difficulty evidence uses it as a proxy for how many times the three constraints interleave.
    passes: guard,
    usedRuleA: steps.some((s) => s.rule === 'A'),
    usedRuleB: steps.some((s) => s.rule === 'B'),
    usedRuleC: steps.some((s) => s.rule === 'C'),
    usedRuleD: steps.some((s) => s.rule === 'D'),
    usedRuleE: steps.some((s) => s.rule === 'E'),
    usedRuleF: steps.some((s) => s.rule === 'F'),
    usedRuleG: steps.some((s) => s.rule === 'G'),
    unsolvedCells: unsolved,
    domains,
    board,
  };
}

/** The distinct rule families a human must apply to finish the puzzle. */
function requiredRuleFamilies(givens, model = DEFAULT_MODEL) {
  const result = logicSolve(givens, model);
  const families = [];
  if (result.usedRuleA) families.push('A');
  if (result.usedRuleB) families.push('B');
  if (result.usedRuleC) families.push('C');
  if (result.usedRuleD) families.push('D');
  if (result.usedRuleE) families.push('E');
  if (result.usedRuleF) families.push('F');
  if (result.usedRuleG) families.push('G');
  return { ...result, families };
}

module.exports = { VALUES, domainsFromGivens, hasCrossVeins, hasExtraRules, logicSolve, requiredRuleFamilies };
