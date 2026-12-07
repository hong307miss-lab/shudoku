'use strict';

/**
 * Shape Shift - Easy : a human-style logic solver that records its reasoning.
 *
 * Instead of searching, this solver only applies the deductions a player can see, and it records
 * every one of them:
 *   - Rule A  (wing permutation): a value fixed in a wing is removed from the rest of that wing.
 *   - Rule B  (fold): a cell can only keep v if its mirror can take 7 - v.
 *   - Rule C  (vein monotonicity): a cell can only keep a value that some strictly monotonic
 *     completion of the vein still allows.
 *
 * If propagation reaches a full assignment, the puzzle is solvable by pure logic (no guessing).
 * If it stalls, the puzzle needs trial and error and is reported as such.
 *
 * The recorded steps are what "Easy" is judged on: which rule fired, which candidates it removed,
 * and whether the puzzle ever needed the veins or the fold at all.
 */

const S = require('./shape-shift.js');

const VALUES = S.WING_VALUES;

function domainsFromGivens(givens) {
  const domains = {};
  for (const id of S.CELL_IDS) {
    const value = givens[id];
    domains[id] = value === null || value === undefined ? new Set(VALUES) : new Set([value]);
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
function propagateRuleA(domains, steps) {
  let changed = false;
  for (const wing of [S.LEFT_IDS, S.RIGHT_IDS]) {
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

/** Rule B: the mirror pair sums to 7, so a candidate survives only if its complement does too. */
function propagateRuleB(domains, steps) {
  let changed = false;
  for (const [left, right] of S.MIRROR_PAIRS) {
    const badLeft = [...domains[left]].filter((v) => !domains[right].has(S.FOLD_SUM - v));
    if (removeFrom(domains[left], badLeft, left, 'B', `${right} cannot hold ${S.FOLD_SUM}-v`, steps)) changed = true;
    const badRight = [...domains[right]].filter((v) => !domains[left].has(S.FOLD_SUM - v));
    if (removeFrom(domains[right], badRight, right, 'B', `${left} cannot hold ${S.FOLD_SUM}-v`, steps)) changed = true;
  }
  return changed;
}

/** Rule C: keep only values that some strictly monotonic completion of an effective vein allows. */
function propagateRuleC(domains, steps) {
  let changed = false;
  for (const vein of S.effectiveVeins()) {
    const [a, b, c] = vein.cells;
    const feasible = { [a]: new Set(), [b]: new Set(), [c]: new Set() };
    for (const va of domains[a]) {
      for (const vb of domains[b]) {
        for (const vc of domains[c]) {
          const increasing = va < vb && vb < vc;
          const decreasing = va > vb && vb > vc;
          if (increasing || decreasing) {
            feasible[a].add(va); feasible[b].add(vb); feasible[c].add(vc);
          }
        }
      }
    }
    for (const cell of [a, b, c]) {
      const doomed = [...domains[cell]].filter((v) => !feasible[cell].has(v));
      if (removeFrom(domains[cell], doomed, cell, 'C', `${vein.id} has no monotonic completion with this value`, steps)) changed = true;
    }
  }
  return changed;
}

/**
 * Run the deduction rules to a fixpoint.
 * Returns the recorded steps, whether the board is fully solved, and which rule families were used.
 */
function logicSolve(givens) {
  const domains = domainsFromGivens(givens);
  const steps = [];
  let guard = 0;

  let changed = true;
  while (changed) {
    changed = false;
    if (propagateRuleA(domains, steps)) changed = true;
    if (propagateRuleB(domains, steps)) changed = true;
    if (propagateRuleC(domains, steps)) changed = true;
    guard += 1;
    if (guard > 1000) throw new Error('propagation did not settle');
  }

  const unsolved = S.CELL_IDS.filter((id) => domains[id].size !== 1);
  const solved = unsolved.length === 0;
  const board = {};
  for (const id of S.CELL_IDS) board[id] = domains[id].size === 1 ? [...domains[id]][0] : null;

  return {
    solved,
    needsGuessing: !solved,
    steps,
    stepCount: steps.length,
    usedRuleA: steps.some((s) => s.rule === 'A'),
    usedRuleB: steps.some((s) => s.rule === 'B'),
    usedRuleC: steps.some((s) => s.rule === 'C'),
    unsolvedCells: unsolved,
    domains,
    board,
  };
}

/** The distinct rule families a human must apply to finish the puzzle. */
function requiredRuleFamilies(givens) {
  const result = logicSolve(givens);
  const families = [];
  if (result.usedRuleA) families.push('A');
  if (result.usedRuleB) families.push('B');
  if (result.usedRuleC) families.push('C');
  return { ...result, families };
}

module.exports = { VALUES, domainsFromGivens, logicSolve, requiredRuleFamilies };
