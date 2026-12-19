'use strict';

/**
 * Shape Shift - the "V3" extra rule families (E / F / G) and the model wrapper that carries them.
 *
 * Round 10 final shipped the twenty-eight-cell expert board with the cross-wing veins (Rule D) as
 * the top of the ladder. V3 re-grades the ladder and adds three NEW constraint families on top of
 * the structural rules A (wing permutation), B (fold) and C (intra-wing rib) - and, for Hell, D:
 *
 *   Rule E - Balance.      Two NON-mirror cross-wing bridges carry the same digit sum:
 *                          A + B = C + D. The four cells are chosen so the equation is not already
 *                          implied by the fold rule (verified: dropping E frees solutions).
 *   Rule F - Triad.        Three cells in a stated order form an arithmetic run centred on B:
 *                          A + C = 2 x B.
 *   Rule G - Equal Gap.    Two non-mirror digit pairs have the same NON-ZERO absolute gap:
 *                          |a - b| = |c - d| and |a - b| != 0.
 *
 * None of these is a restatement of the fold relation (Rule B) - they were searched and then
 * machine-verified (see `reports/v3-difficulty-evidence.md`): within a model's own rule-valid
 * solution space every one of the configured rules is strictly non-redundant (dropping it frees at
 * least one more solution) and the anchor set is closed under the rule-preserving symmetry group
 * (mirror x complement), so canonical de-duplication stays exact.
 *
 * `wrapModel` turns a frozen base model (solver/shape-shift-hell.js or shape-shift-hell-expert.js)
 * into a NEW model that shares its geometry byte-for-byte but adds the configured rules. The base
 * model is never mutated, so every existing stream, save, score and canonical signature is
 * untouched. The wrapped model exposes the same surface a model already had, plus:
 *   - `EXTRA_RULES`     the configured rule descriptors (id, kind, cells),
 *   - `extraRules()`    the same list,
 *   - `extraViolations(board)`  the cells of any rule whose four/three cells are all filled yet the
 *                               relation is broken - what the UI's Check Board highlights,
 *   - `extraNecessity(givens)`  per-rule non-redundancy counts.
 */

const RULE_IDS = ['E', 'F', 'G'];

/** Rule E - Balance: `bridges = [[a,b],[c,d]]`, holds iff a + b === c + d on a full board. */
function balanceRule(bridges) {
  const [[a, b], [c, d]] = bridges;
  const cells = [...new Set([a, b, c, d])];
  return {
    id: 'E',
    kind: 'balance',
    label: 'Balance',
    bridges,
    cells,
    holds: (board) => board[a] + board[b] === board[c] + board[d],
  };
}

/** Rule F - Triad: `triad = [a, b, c]` with b the centre, holds iff a + c === 2 x b. */
function triadRule(triad) {
  const [a, b, c] = triad;
  const cells = [...new Set([a, b, c])];
  return {
    id: 'F',
    kind: 'triad',
    label: 'Triad',
    triad,
    cells,
    holds: (board) => board[a] + board[c] === 2 * board[b],
  };
}

/** Rule G - Equal Gap: `pairs = [[a,b],[c,d]]`, holds iff |a-b| === |c-d| and non-zero. */
function gapRule(pairs) {
  const [[a, b], [c, d]] = pairs;
  const cells = [...new Set([a, b, c, d])];
  return {
    id: 'G',
    kind: 'gap',
    label: 'Equal Gap',
    pairs,
    cells,
    holds: (board) => {
      const g1 = Math.abs(board[a] - board[b]);
      const g2 = Math.abs(board[c] - board[d]);
      return g1 === g2 && g1 !== 0;
    },
  };
}

/** Build the ordered list of extra rules from a config `{ bridges, triad, pairs }`. */
function buildExtraRules(config = {}) {
  const rules = [];
  if (config.bridges) rules.push(balanceRule(config.bridges));
  if (config.triad) rules.push(triadRule(config.triad));
  if (config.pairs) rules.push(gapRule(config.pairs));
  return rules;
}

/* ------------------------------ the wrapper ------------------------------ */

const filledEntryFilter = (board) => Object.entries(board).filter(([, v]) => v !== null && v !== undefined);

/**
 * Turn `base` into a new model that additionally requires every configured extra rule.
 *
 * The geometry, the value domain, the fold constant, the ribs and the cross veins are inherited
 * verbatim; only the pieces that must know about the extra rules are redefined. In particular the
 * rule-preserving symmetry group is rebuilt from the reflection alone (the anchor sets are
 * mirror-closed; the wing half-turn is deliberately NOT used because it does not preserve an E/F/G
 * relation - reusing the twenty-four-cell order-4 group here would merge puzzles that are not
 * actually equivalent).
 */
function wrapModel(base, config = {}) {
  const rules = buildExtraRules(config);
  const boardOfLeft = base.boardFromLeftWing;
  const holdsAll = (board) => rules.every((r) => r.holds(board));
  const holdsAllOnLeft = (left) => holdsAll(boardOfLeft(left));
  const holdsExceptOnLeft = (skipId) => (left) => rules.every((r) => r.id === skipId || r.holds(boardOfLeft(left)));

  let wrappedSolutionLefts = null;
  /** Every base left wing that also satisfies every extra rule (the wrapped rule-space). */
  function solutionLefts() {
    if (wrappedSolutionLefts) return wrappedSolutionLefts;
    wrappedSolutionLefts = base.solutionLefts().filter(holdsAllOnLeft);
    return wrappedSolutionLefts;
  }

  /** Cells of any extra rule whose cells are all filled yet whose relation is broken. */
  function extraViolations(board) {
    const bad = new Set();
    for (const rule of rules) {
      if (rule.cells.some((c) => board[c] === null || board[c] === undefined)) continue;
      if (!rule.holds(board)) for (const c of rule.cells) bad.add(c);
    }
    return bad;
  }

  const baseRuleDAll = typeof base.ruleDAll === 'function' ? base.ruleDAll : () => true;

  /** A complete board is valid when the base rules AND every extra rule hold. */
  function isValidSolution(board) {
    return base.isValidSolution(board) && holdsAll(board);
  }

  /** Number of wrapped solutions agreeing with the clues, capped at `limit`. */
  function countSolutions(givens, limit = Infinity) {
    const constraints = filledEntryFilter(givens).map(([id, v]) => {
      const index = Number(id.slice(1)) - 1;
      return id[0] === 'L' ? [index, v] : [index, base.FOLD_SUM - v];
    });
    let count = 0;
    for (const left of solutionLefts()) {
      let ok = true;
      for (let c = 0; c < constraints.length; c += 1) {
        if (left[constraints[c][0]] !== constraints[c][1]) { ok = false; break; }
      }
      if (ok) { count += 1; if (count >= limit) return count; }
    }
    return count;
  }

  /**
   * Wrapped solutions that survive when ONE extra rule is dropped (the non-redundancy counter):
   * every OTHER extra rule still holds. On the empty clue set this is the "drop rule X" count the
   * difficulty evidence reports.
   */
  function countSolutionsExcept(ruleId, givens, limit = Infinity) {
    const cellConstraints = filledEntryFilter(givens).map(([id, v]) => {
      const index = Number(id.slice(1)) - 1;
      return id[0] === 'L' ? [index, v] : [index, base.FOLD_SUM - v];
    });
    const keep = holdsExceptOnLeft(ruleId);
    let count = 0;
    for (const left of base.solutionLefts()) {
      if (!keep(left)) continue;
      let ok = true;
      for (let c = 0; c < cellConstraints.length; c += 1) {
        if (left[cellConstraints[c][0]] !== cellConstraints[c][1]) { ok = false; break; }
      }
      if (ok) { count += 1; if (count >= limit) return count; }
    }
    return count;
  }

  /**
   * Wrapped solutions when the FOLD rule (B) is dropped - the two wings become independent but must
   * each be a monotone wing and together satisfy Rule D (if any) and every extra rule. Bounded: the
   * search stops at `limit` (the gate only ever asks "at least two?").
   */
  function countSolutionsNoFolds(givens, limit = 2) {
    const leftClues = [];
    const rightClues = [];
    for (const [id, v] of filledEntryFilter(givens)) {
      (id[0] === 'L' ? leftClues : rightClues).push([Number(id.slice(1)) - 1, v]);
    }
    const match = (perm, clues) => clues.every(([i, v]) => perm[i] === v);
    const leftOpts = base.solutionLefts().filter((perm) => match(perm, leftClues));
    const rightOpts = base.solutionLefts().filter((perm) => match(perm, rightClues));
    let count = 0;
    for (const left of leftOpts) {
      for (const right of rightOpts) {
        const board = base.boardFromLeftRight(left, right);
        if (baseRuleDAll(board) && holdsAll(board)) {
          count += 1;
          if (count >= limit) return count;
        }
      }
    }
    return count;
  }

  /**
   * The publishability gate for a wrapped level. `full === 1` (unique under every rule) is the
   * gate; the fold rule must also be load-bearing (dropping B frees a solution). The other
   * load-bearing evidence - that the new rules are actually needed to SOLVE the board - is proven
   * by the recorded logic solver (the generator requires the advanced families to appear, and the
   * BASIC solver to fail), which is a stronger statement than a counterfactual count.
   */
  function dualNecessity(givens, options = {}) {
    const limit = options.limit != null ? options.limit : Infinity;
    const full = countSolutions(givens, limit);
    if (full !== 1) {
      return {
        full, noFolds: null, noVeins: null, unique: false,
        foldsNecessary: false, veinsNecessary: null, pass: false,
      };
    }
    const noFolds = countSolutionsNoFolds(givens, 2);
    return {
      full,
      noFolds,
      noVeins: null,
      unique: true,
      foldsNecessary: noFolds >= 2,
      veinsNecessary: null,
      pass: noFolds >= 2,
    };
  }

  /** Per-rule non-redundancy on a clue set: how many wrapped solutions survive dropping that rule. */
  function extraNecessity(givens) {
    const full = countSolutions(givens, Infinity);
    const out = { full };
    for (const rule of rules) {
      const without = countSolutionsExcept(rule.id, givens, Infinity);
      out[rule.id] = without;
      out[`${rule.id}Necessary`] = without > full;
    }
    return out;
  }

  const solve = (givens) => base.solutionLefts()
    .filter(holdsAllOnLeft)
    .map(boardOfLeft)
    .filter((b) => Object.entries(givens).every(([id, v]) => v == null || b[id] === v));

  function validatePuzzle(givens) {
    const legal = base.isLegalClues(givens);
    const solutions = legal ? countSolutions(givens) : 0;
    return {
      legal,
      solutions,
      unique: legal && solutions === 1,
      givenCount: Object.values(givens).filter((v) => v !== null && v !== undefined).length,
    };
  }

  /* --- symmetry: rebuild from the reflection alone so canonical dedup stays exact --- */

  const serialize = base.serializeGivens;
  const mirrorMap = Object.fromEntries(base.CELL_IDS.map((id) => [id, (id[0] === 'L' ? 'R' : 'L') + id.slice(1)]));
  const identityMap = Object.fromEntries(base.CELL_IDS.map((id) => [id, id]));
  const GEOMETRIC_GENERATORS = [
    { id: 'identity', map: identityMap },
    { id: 'mirror', map: mirrorMap },
  ];

  let cachedGeometric = null;
  function geometricSymmetries() {
    if (cachedGeometric) return cachedGeometric;
    const solutionKeys = new Set(solutionLefts().map((left) => serialize(boardOfLeft(left))));
    const found = [];
    for (const gen of GEOMETRIC_GENERATORS) {
      const preserves = [...solutionKeys].every((key) => {
        const board = {};
        for (const pair of key.split(',')) { const [id, v] = pair.split('='); board[id] = Number(v); }
        const moved = {};
        for (const id of base.CELL_IDS) moved[gen.map[id]] = board[id];
        return solutionKeys.has(serialize(moved));
      });
      if (!preserves) throw new Error(`Shape Shift wrapped model: generator "${gen.id}" is not a symmetry of the extended rule set`);
      found.push({ id: gen.id, imageOf: gen.map });
    }
    cachedGeometric = found;
    return found;
  }

  let cachedTransforms = null;
  function symmetryTransforms() {
    if (cachedTransforms) return cachedTransforms;
    const list = [];
    for (const g of geometricSymmetries()) {
      for (const rel of base.VALUE_RELABELINGS) {
        list.push({
          id: g.id === 'identity' ? rel.id : `${g.id}+${rel.id}`,
          cell: (id) => g.imageOf[id],
          value: rel.value,
        });
      }
    }
    cachedTransforms = list;
    return list;
  }

  function applySymmetry(givens, transform) {
    const out = {};
    for (const [id, v] of filledEntryFilter(givens)) out[transform.cell(id)] = transform.value(v);
    return out;
  }

  function symmetryForms(givens) {
    return symmetryTransforms().map((transform) => ({ transform: transform.id, givens: applySymmetry(givens, transform) }));
  }

  function canonicalSignature(givens) {
    let best = null;
    for (const { givens: form } of symmetryForms(givens)) {
      const serialized = serialize(form);
      if (best === null || serialized < best) best = serialized;
    }
    return best;
  }

  function equivalenceKind(a, b) {
    const target = serialize(b);
    if (serialize(a) === target) return 'identity';
    for (const transform of symmetryTransforms()) {
      if (transform.id === 'identity') continue;
      if (serialize(applySymmetry(a, transform)) === target) return transform.id;
    }
    return null;
  }

  function puzzleSymmetryGroup() {
    return geometricSymmetries().map((g) => ({ geometric: g.id, value: 'identity' }))
      .concat(geometricSymmetries().map((g) => ({ geometric: g.id, value: 'complement' })));
  }

  const wrapped = Object.assign({}, base, {
    MODEL_ID: config.modelId || `${base.MODEL_ID}+extra`,
    DIFFICULTY: config.difficulty || base.DIFFICULTY,
    EXTRA_RULES: rules,
    extraRules: () => rules,
    extraViolations,
    isValidSolution,
    solutionLefts,
    countSolutions,
    countSolutionsExcept,
    countSolutionsNoFolds,
    dualNecessity,
    extraNecessity,
    solve,
    validatePuzzle,
    symmetryTransforms,
    applySymmetry,
    symmetryForms,
    canonicalSignature,
    equivalenceKind,
    geometricSymmetries,
    puzzleSymmetryGroup,
  });

  return wrapped;
}

module.exports = {
  RULE_IDS,
  balanceRule,
  triadRule,
  gapRule,
  buildExtraRules,
  wrapModel,
};
