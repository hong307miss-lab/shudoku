'use strict';

/**
 * Shape Echo - the human-style logic solver.
 *
 * Instead of searching, this solver only applies the deductions a player can actually see, and it
 * records every one of them:
 *
 *   - Rule A (slot all-different): a value fixed in a slot group is removed from the rest of that
 *     group, and a value that only one cell of a group can still take is pinned to it.
 *   - Rule B (petal all-different): exactly the same, over a petal.
 *   - Rule E (Echo): for a relation, a value survives on a cell only when SOME completion of the
 *     relation with that value in place is still possible (exact arc consistency - see
 *     solver/echo.js). This is the deduction "with 3 here, the two branches could never rise
 *     together, so the branch cannot hold 3".
 *
 * Run to a fixpoint: if every cell ends up with a single candidate the puzzle is solvable by pure
 * reasoning (no guessing); if it stalls, the puzzle needs trial and error and is reported as such.
 * `options.useEcho: false` drops Rule E, which is how the generator proves the Echo relations are
 * load-bearing rather than a restatement of A/B.
 */

const G = require('./geometry.js');
const L = require('./latin.js');
const Echo = require('./echo.js');

function domainsFromGivens(tier, givens = {}) {
  const domains = {};
  for (const id of G.cellIds(tier)) {
    const v = givens[id];
    domains[id] = v == null ? new Set(L.VALUES) : new Set([v]);
  }
  return domains;
}

const isEmptyDomain = (domains) => Object.keys(domains).some((id) => domains[id].size === 0);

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
  for (const id of group) {
    if (domains[id].size !== 1) continue;
    const value = [...domains[id]][0];
    for (const other of group) {
      if (other === id || domains[other].size === 1) continue;
      if (domains[other].has(value)) {
        domains[other].delete(value);
        steps.push({ rule: label, cell: other, detail: `${id}=${value} is already used in its ${label === 'A' ? 'slot' : 'petal'}`, removed: [value] });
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
        steps.push({ rule: label, cell: id, detail: `${value} fits this cell only in its ${label === 'A' ? 'slot' : 'petal'}`, removed });
        changed = true;
      }
    }
  }
  return changed;
}

/** Rule E: exact arc consistency for each Echo relation, on both branches. */
function propagateEcho(relations, domains, steps) {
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
        steps.push({ rule: 'E', cell: id, detail: `echo ${rel.id} (${rel.kind}) has no completion with this value`, removed: doomed });
        changed = true;
      }
    }
  }
  return changed;
}

/**
 * Solve by reasoning alone. Returns the recorded steps, whether the board is fully solved, whether
 * any echo deduction was used, and the final domains.
 */
function logicSolve(tier, givens = {}, relations = [], options = {}) {
  const useEcho = options.useEcho !== false;
  const domains = domainsFromGivens(tier, givens);
  const steps = [];
  const slotGroups = G.slotGroups(tier);
  const petalGroups = Array.from({ length: G.PETALS }, (_, p) => G.petalCellIds(tier, p));
  const rels = useEcho ? relations : [];

  if (isEmptyDomain(domains)) return finish(tier, domains, steps, true);

  let changed = true;
  let passes = 0;
  while (changed) {
    changed = false;
    for (const group of slotGroups) if (propagateGroup(group, 'A', domains, steps)) changed = true;
    if (isEmptyDomain(domains)) return finish(tier, domains, steps, true);
    for (const group of petalGroups) if (propagateGroup(group, 'B', domains, steps)) changed = true;
    if (isEmptyDomain(domains)) return finish(tier, domains, steps, true);
    if (rels.length > 0 && propagateEcho(rels, domains, steps)) changed = true;
    if (isEmptyDomain(domains)) return finish(tier, domains, steps, true);
    passes += 1;
    if (passes > 2000) break;
  }
  return finish(tier, domains, steps, false);
}

function finish(tier, domains, steps, contradictory) {
  const ids = G.cellIds(tier);
  const unsolved = ids.filter((id) => domains[id].size !== 1);
  const board = {};
  for (const id of ids) board[id] = domains[id].size === 1 ? [...domains[id]][0] : null;
  return {
    solved: !contradictory && unsolved.length === 0,
    contradictory,
    needsGuessing: !contradictory && unsolved.length > 0,
    steps,
    stepCount: steps.length,
    usedRuleA: steps.some((s) => s.rule === 'A'),
    usedRuleB: steps.some((s) => s.rule === 'B'),
    usedRuleE: steps.some((s) => s.rule === 'E'),
    echoStepCount: steps.filter((s) => s.rule === 'E').length,
    unsolvedCells: unsolved,
    domains,
    board,
  };
}

/** Which rule families the recorded solve actually needed. */
function requiredRuleFamilies(tier, givens, relations = []) {
  const result = logicSolve(tier, givens, relations);
  const families = [];
  if (result.usedRuleA) families.push('A');
  if (result.usedRuleB) families.push('B');
  if (result.usedRuleE) families.push('E');
  return { ...result, families };
}

module.exports = { domainsFromGivens, logicSolve, requiredRuleFamilies, propagateEcho };
