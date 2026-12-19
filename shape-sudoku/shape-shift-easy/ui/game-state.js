'use strict';

/**
 * Shape Shift : playable game state.
 *
 * Pure logic, no DOM. It owns everything a player can do to a puzzle - select, enter, note, undo,
 * erase, restart, hint - plus autosave and the per-day completion history. The browser UI and the
 * node tests drive exactly this module.
 *
 * The rule set comes from the puzzle's own difficulty through `solver/model.js`, so the same code
 * runs the 12-cell Easy wing and the 16-cell Medium wing. Nothing here is hard-coded to a size:
 * the cell list, the value domain, the fold constant and the ribs are all read off the model. The
 * OPEN / FOLD view stays a presentation switch for either size: it never regenerates a puzzle,
 * never moves a clue and can never turn a wrong entry into a legal one.
 */

const DEFAULT_MODEL = require('../solver/shape-shift.js');
const L = require('../solver/logic-solver.js');
const { modelFor } = require('../solver/model.js');

const TOTAL_CELLS = DEFAULT_MODEL.CELL_IDS.length;

/** The model a game state plays under, from the difficulty it was created with. */
const modelOf = (state) => state.model || DEFAULT_MODEL;

/* ------------------------------ helpers ------------------------------ */

const filledOf = (values, model) => Object.fromEntries(model.CELL_IDS.filter((id) => values[id] != null).map((id) => [id, values[id]]));

const isGiven = (state, id) => state.givens[id] != null;

const inBounds = (value, model) => Number.isInteger(value) && model.WING_VALUES.includes(value);

function emptyNotes(model) {
  const notes = {};
  for (const id of model.CELL_IDS) notes[id] = [];
  return notes;
}

/* ------------------------------ lifecycle ------------------------------ */

/**
 * `puzzle` is `{ id, dateKey, difficulty, ruleVersion, givens, solution? }`. The solution is
 * optional: when absent the engine derives it from the givens, so a snapshot without answers still
 * plays exactly the same. The difficulty also selects the rule model, so a Medium puzzle is played
 * on the 16-cell geometry and an Easy puzzle on the 12-cell one.
 */
function createGame(puzzle) {
  const model = modelFor(puzzle.difficulty);
  const values = model.emptyBoard();
  for (const [id, v] of Object.entries(puzzle.givens)) values[id] = v;
  return {
    id: puzzle.id,
    dateKey: puzzle.dateKey,
    difficulty: puzzle.difficulty || 'easy',
    ruleVersion: puzzle.ruleVersion || null,
    model,
    givens: { ...puzzle.givens },
    values,
    notes: emptyNotes(model),
    selected: null,
    mode: 'value',
    foldView: 'open',
    history: [],
    hint: null,
    startedAt: Date.now(),
    elapsedMs: 0,
    completed: false,
    completedAt: null,
    lastAction: null,
  };
}

/** The unique rule-valid solution for this puzzle's givens, or null. */
function solutionOf(state) {
  const found = modelOf(state).solve(state.givens);
  return found.length === 1 ? found[0] : null;
}

/* ------------------------------ selection ------------------------------ */

function selectCell(state, id) {
  if (!modelOf(state).CELL_IDS.includes(id)) return state;
  state.selected = id;
  return state;
}

function setMode(state, mode) {
  state.mode = mode === 'notes' ? 'notes' : 'value';
  return state;
}

/* ------------------------------ editing ------------------------------ */

function pushHistory(state) {
  state.history.push({ values: { ...state.values }, notes: JSON.parse(JSON.stringify(state.notes)), selected: state.selected });
  if (state.history.length > 200) state.history.shift();
}

function recomputeCompletion(state) {
  const model = modelOf(state);
  const complete = model.CELL_IDS.every((id) => state.values[id] != null) && model.isValidSolution(state.values);
  state.completed = complete;
  if (complete && state.completedAt == null) state.completedAt = Date.now();
  if (!complete) state.completedAt = null;
  return complete;
}

/** Enter a value into the selected, editable cell (or toggle a note when in notes mode). */
function input(state, value) {
  const id = state.selected;
  if (!id || isGiven(state, id)) return state;
  if (state.mode === 'notes') return toggleNote(state, value);
  if (!inBounds(value, modelOf(state))) return state;
  pushHistory(state);
  state.values[id] = value;
  state.notes[id] = [];
  state.hint = null;
  state.lastAction = { type: 'value', id, value };
  recomputeCompletion(state);
  return state;
}

/** Toggle `value` in the selected cell's notes. Notes are ignored on filled cells. */
function toggleNote(state, value) {
  const id = state.selected;
  if (!id || isGiven(state, id) || !inBounds(value, modelOf(state))) return state;
  if (state.values[id] != null) return state;
  pushHistory(state);
  const list = state.notes[id] || (state.notes[id] = []);
  const at = list.indexOf(value);
  if (at >= 0) list.splice(at, 1);
  else list.push(value);
  list.sort((a, b) => a - b);
  state.hint = null;
  state.lastAction = { type: 'note', id, value };
  return state;
}

/** Clear the selected editable cell's value and notes. */
function erase(state) {
  const id = state.selected;
  if (!id || isGiven(state, id)) return state;
  pushHistory(state);
  state.values[id] = null;
  state.notes[id] = [];
  state.hint = null;
  state.lastAction = { type: 'erase', id };
  recomputeCompletion(state);
  return state;
}

/** Undo the last value / note / erase. Selection is restored too, so the change is visible. */
function undo(state) {
  const snapshot = state.history.pop();
  if (!snapshot) return state;
  state.values = snapshot.values;
  state.notes = snapshot.notes;
  state.selected = snapshot.selected;
  state.hint = null;
  state.lastAction = { type: 'undo' };
  recomputeCompletion(state);
  return state;
}

/** Back to the starting position: clues only, no notes, no history, timer reset. */
function restart(state) {
  const model = modelOf(state);
  const values = model.emptyBoard();
  for (const [id, v] of Object.entries(state.givens)) values[id] = v;
  state.values = values;
  state.notes = emptyNotes(model);
  state.history = [];
  state.hint = null;
  state.completed = false;
  state.completedAt = null;
  state.startedAt = Date.now();
  state.elapsedMs = 0;
  state.lastAction = { type: 'restart' };
  return state;
}

/* ------------------------------ analysis ------------------------------ */

/**
 * Cells currently breaking a rule given the entries so far. This is the one place the UI reads
 * "which cells are wrong", so it must cover *every* rule family the model can enforce - otherwise a
 * board can be filled completely, violate the one missing family (the cross-wing veins of the
 * twenty-eight-cell board, or the added E/F/G lines), and then show no conflict at all: the player
 * sees a full board, no completion and no reason. Keeping conflicts() a superset of the model's own
 * `isValidSolution` makes "full but incomplete" imply "some cell is flagged", which is what the
 * completion feedback relies on.
 *
 * Checks: a repeated digit in a wing (Rule A), a broken fold pair (Rule B), a non-monotonic rib
 * (Rule C), a non-monotonic cross-wing vein (Rule D, models that define them) and any extra rule
 * family a model declares as `extraViolations` (E/F/G).
 */
function conflicts(state) {
  const model = modelOf(state);
  const bad = new Set();
  for (const wing of [model.LEFT_IDS, model.RIGHT_IDS]) {
    const seen = new Map();
    for (const id of wing) {
      const v = state.values[id];
      if (v == null) continue;
      if (seen.has(v)) { bad.add(id); bad.add(seen.get(v)); } else seen.set(v, id);
    }
  }
  for (const [l, r] of model.MIRROR_PAIRS) {
    const a = state.values[l];
    const b = state.values[r];
    if (a != null && b != null && a + b !== model.FOLD_SUM) { bad.add(l); bad.add(r); }
  }
  for (const vein of model.effectiveVeins()) {
    const vals = vein.cells.map((id) => state.values[id]);
    if (vals.some((v) => v == null)) continue;
    if (!model.strictlyMonotonic(vals)) for (const id of vein.cells) bad.add(id);
  }
  if (typeof model.effectiveCrossVeins === 'function') {
    for (const vein of model.effectiveCrossVeins()) {
      const vals = vein.cells.map((id) => state.values[id]);
      if (vals.some((v) => v == null)) continue;
      if (!model.strictlyMonotonic(vals)) for (const id of vein.cells) bad.add(id);
    }
  }
  if (typeof model.extraViolations === 'function') {
    for (const id of model.extraViolations(state.values)) bad.add(id);
  }
  return bad;
}

/** `{ filled, total, conflicts, complete }` for the progress read-out. */
function progress(state) {
  const model = modelOf(state);
  const filled = model.CELL_IDS.filter((id) => state.values[id] != null).length;
  return { filled, total: model.CELL_IDS.length, conflicts: conflicts(state).size, complete: state.completed };
}

/**
 * A safe hint, always derived from the engine rather than from stored answers.
 *
 * If the current entries still leave exactly one full-rule solution, the value is certain (no
 * wrong number can be shown). A cell that constraint propagation fixes to a single candidate is
 * preferred and carries the rule that pinned it; otherwise the earliest empty cell is offered with
 * the value the unique solution forces. Returns null when entries are contradictory or ambiguous,
 * so the UI shows "no hint" instead of guessing.
 */
function hint(state) {
  const model = modelOf(state);
  // A contradictory board has no well-defined "next" value, so never invent one for it. conflicts()
  // covers the wing permutation, the fold sum and the ribs, so this keeps the promise in the
  // comment above. Lean clue sets make this reachable: two clashing entries in one wing can still
  // leave a cell with a single propagated candidate, which is not a safe hint.
  if (conflicts(state).size > 0) return null;
  const givens = filledOf(state.values, model);
  const slots = model.CELL_IDS.filter((id) => state.values[id] == null);
  if (slots.length === 0) return null;

  const logic = L.logicSolve(givens, model);
  const byCell = new Map(logic.steps.map((step) => [step.cell, step]));
  for (const id of slots) {
    const domain = logic.domains[id];
    if (domain && domain.size === 1) {
      const only = [...domain][0];
      const step = byCell.get(id);
      return { cell: id, value: only, rule: step ? step.rule : 'A', detail: step ? step.detail : 'the remaining candidates force this value', source: 'logic' };
    }
  }

  const found = model.solve(givens);
  if (found.length !== 1) return null;
  const cell = slots[0];
  return { cell, value: found[0][cell], rule: 'unique', detail: 'a single solution remains, so this cell is forced', source: 'unique-solution' };
}

/** The mirror fold pairs with their current values and whether each already sums to FOLD_SUM. */
function foldPairs(state) {
  const model = modelOf(state);
  return model.MIRROR_PAIRS.map(([left, right]) => {
    const a = state.values[left];
    const b = state.values[right];
    return { left, right, a, b, sum: a != null && b != null ? a + b : null, satisfied: a != null && b != null && a + b === model.FOLD_SUM };
  });
}

/** The fold partner of the selected cell, for the highlight. */
function partnerOf(state) {
  return state.selected ? modelOf(state).mirrorOf(state.selected) : null;
}

/* ------------------------------ view ------------------------------ */

/** OPEN <-> FOLD is presentation only. It cannot touch clues, entries or the rule set. */
function toggleFoldView(state) {
  state.foldView = state.foldView === 'fold' ? 'open' : 'fold';
  return state;
}

function setFoldView(state, view) {
  state.foldView = view === 'fold' ? 'fold' : 'open';
  return state;
}

/* ------------------------------ save / restore ------------------------------ */

function toSave(state) {
  return {
    id: state.id,
    dateKey: state.dateKey,
    difficulty: state.difficulty,
    ruleVersion: state.ruleVersion,
    values: { ...state.values },
    notes: JSON.parse(JSON.stringify(state.notes)),
    foldView: state.foldView,
    mode: state.mode,
    elapsedMs: state.elapsedMs,
    completed: state.completed,
    completedAt: state.completedAt,
  };
}

/**
 * Restore a saved position onto a freshly created game. Saves are keyed by puzzle identity, so a
 * save from another day's puzzle is ignored rather than partially applied. A 12-cell Medium save
 * from before round 6.1 carries the old rule version, so it can never be restored onto the 16-cell
 * board: the identity check rejects it. Only cells the model knows about are read.
 */
function applySave(state, saved) {
  if (!saved || saved.id !== state.id || saved.ruleVersion !== state.ruleVersion) return state;
  const model = modelOf(state);
  for (const id of model.CELL_IDS) {
    const v = saved.values ? saved.values[id] : null;
    if (v == null) state.values[id] = isGiven(state, id) ? state.values[id] : null;
    else state.values[id] = v;
  }
  const notes = emptyNotes(model);
  if (saved.notes) for (const id of model.CELL_IDS) if (Array.isArray(saved.notes[id])) notes[id] = saved.notes[id].slice();
  state.notes = notes;
  state.foldView = saved.foldView === 'fold' ? 'fold' : 'open';
  state.mode = saved.mode === 'notes' ? 'notes' : 'value';
  state.elapsedMs = Number(saved.elapsedMs) || 0;
  state.completed = Boolean(saved.completed);
  state.completedAt = state.completed ? saved.completedAt || Date.now() : null;
  return state;
}

/**
 * Save key: difficulty + puzzle identity + rule version. The difficulty keeps Easy and Medium
 * progress in separate slots, and the rule version keeps a re-deploy from resuming a stale board
 * (a pre-6.1 twelve-cell Medium save has a different version and is therefore ignored).
 */
const storageKey = (state) => `shapeshift-${state.difficulty || 'easy'}:save:${state.id}@${state.ruleVersion || 'v0'}`;

/* ------------------------------ history / daily ------------------------------ */

const historyKey = (dateKey, difficulty) => `${dateKey}|${difficulty}`;

/** Record a finished day. Keyed by date + difficulty, so tomorrow never overwrites today. */
function recordCompletion(history, { dateKey, difficulty = 'easy', ruleVersion, elapsedMs, completedAt }) {
  const key = historyKey(dateKey, difficulty);
  const prev = history[key];
  if (prev && prev.elapsedMs <= elapsedMs) return { ...history };
  return { ...history, [key]: { dateKey, difficulty, ruleVersion, elapsedMs, completedAt: completedAt || Date.now(), completed: true } };
}

const completionFor = (history, dateKey, difficulty = 'easy') => history[historyKey(dateKey, difficulty)] || null;

/** Today's calendar day in a given zone (Asia/Tokyo is the authoritative challenge calendar). */
function todayKey(timeZone = 'Asia/Tokyo', now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = (t) => parts.find((p) => p.type === t).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

module.exports = {
  TOTAL_CELLS,
  createGame,
  solutionOf,
  isGiven,
  selectCell,
  setMode,
  input,
  toggleNote,
  erase,
  undo,
  restart,
  conflicts,
  progress,
  hint,
  foldPairs,
  partnerOf,
  toggleFoldView,
  setFoldView,
  toSave,
  applySave,
  storageKey,
  recordCompletion,
  completionFor,
  todayKey,
};
