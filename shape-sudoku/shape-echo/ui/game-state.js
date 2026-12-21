'use strict';

/**
 * Shape Echo - the game state.
 *
 * Pure logic, no DOM, no SVG. It owns which cell is selected, what the player typed, the notes, the
 * undo history, and it answers the two questions the screen needs: "which cells clash?" and "is the
 * flake finished and correct?". The renderer is a separate file that simply draws this state.
 *
 * The model is derived from the tier geometry so every cell id, slot group and petal group matches
 * the maths exactly (a slot group is the six rotationally-corresponding cells; a petal group is the
 * cells of one arm).
 */
(function (global) {
  'use strict';

  const PETALS = 6;

  function parseCell(id) {
    const m = /^P(\d)S(\d)$/.exec(id);
    return m ? { petal: Number(m[1]), slot: Number(m[2]) } : null;
  }

  /** Build the cell model of a tier from its geometry spec (pack.geometry[tier]). */
  function createModel(tier, spec) {
    const slots = spec.layout.map((n) => n.slot).slice().sort((a, b) => a - b);
    const cells = [];
    for (let p = 0; p < PETALS; p += 1) for (const s of slots) cells.push(`P${p}S${s}`);
    const slotGroups = slots.map((s) => Array.from({ length: PETALS }, (_, p) => `P${p}S${s}`));
    const petalGroups = [];
    for (let p = 0; p < PETALS; p += 1) petalGroups.push(slots.map((s) => `P${p}S${s}`));
    const slotOf = {};
    const petalOf = {};
    for (const id of cells) { const q = parseCell(id); slotOf[id] = q.slot; petalOf[id] = q.petal; }
    return { tier, cells, slots, slotGroups, petalGroups, slotOf, petalOf, perPetal: slots.length };
  }

  function createGame(model, puzzle) {
    const { cells, slotGroups, petalGroups } = model;
    const given = {};
    for (const id of cells) given[id] = puzzle.givens[id] != null ? puzzle.givens[id] : null;

    const state = {
      model,
      solution: puzzle.solution,
      relations: puzzle.relations || [],
      values: {},
      notes: {},
      selection: null,
      notesMode: false,
      history: [],
      checkState: null, // set by check(): { conflicts, wrong }
    };
    for (const id of cells) { state.values[id] = given[id]; state.notes[id] = new Set(); }

    const isGiven = (id) => given[id] != null;

    /* --------------------------- derived views --------------------------- */

    const sameSlot = (id) => slotGroups[model.slotOf[id]].filter((x) => x !== id);
    const samePetal = (id) => model.petalGroups[model.petalOf[id]].filter((x) => x !== id);

    /** Cells whose number clashes with another in the same slot group or the same petal. */
    function conflicts() {
      const bad = new Set();
      for (const group of [...slotGroups, ...petalGroups]) {
        const seen = new Map();
        for (const id of group) {
          const v = state.values[id];
          if (v == null) continue;
          if (seen.has(v)) { bad.add(id); bad.add(seen.get(v)); } else seen.set(v, id);
        }
      }
      return bad;
    }

    /** Does the current partial board break any Echo relation that is already determined? */
    function echoViolations() {
      const bad = new Set();
      const stepSign = (x, y) => (x == null || y == null ? null : Math.sign(y - x));
      for (const rel of state.relations) {
        for (let i = 1; i < rel.a.length; i += 1) {
          const sa = stepSign(state.values[rel.a[i - 1]], state.values[rel.a[i]]);
          const sb = stepSign(state.values[rel.b[i - 1]], state.values[rel.b[i]]);
          if (sa == null || sb == null) continue;
          const ok = rel.kind === 'same' ? sa === sb : sa === -sb;
          if (!ok) {
            bad.add(rel.a[i - 1]); bad.add(rel.a[i]); bad.add(rel.b[i - 1]); bad.add(rel.b[i]);
          }
        }
      }
      return bad;
    }

    const filledCount = () => cells.filter((id) => state.values[id] != null).length;
    const isComplete = () => filledCount() === cells.length;

    /** Rules A+B+Echo all satisfied on a full board. */
    function rulesSatisfied() {
      return conflicts().size === 0 && relationsHold();
    }

    function relationsHold() {
      const stepSign = (x, y) => Math.sign(y - x);
      for (const rel of state.relations) {
        for (let i = 1; i < rel.a.length; i += 1) {
          const sa = stepSign(state.values[rel.a[i - 1]], state.values[rel.a[i]]);
          const sb = stepSign(state.values[rel.b[i - 1]], state.values[rel.b[i]]);
          if (rel.kind === 'same' ? sa !== sb : sa !== -sb) return false;
        }
      }
      return true;
    }

    /* --------------------------- edits --------------------------- */

    function pushHistory() {
      state.history.push({
        values: { ...state.values },
        notes: Object.fromEntries(cells.map((id) => [id, new Set(state.notes[id])])),
        selection: state.selection,
      });
      if (state.history.length > 200) state.history.shift();
    }

    function touch() { state.checkState = null; }

    function select(id) {
      if (!cells.includes(id)) return;
      state.selection = id;
    }

    function setValue(v) {
      const id = state.selection;
      if (!id || isGiven(id)) return;
      pushHistory();
      if (state.notesMode) {
        // In notes mode, tapping 1-6 toggles that candidate; it never writes a value.
        if (state.notes[id].has(v)) state.notes[id].delete(v); else state.notes[id].add(v);
      } else {
        state.values[id] = state.values[id] === v ? null : v;
        if (state.values[id] != null) state.notes[id].clear();
      }
      touch();
    }

    function erase() {
      const id = state.selection;
      if (!id || isGiven(id)) return;
      pushHistory();
      state.values[id] = null;
      state.notes[id].clear();
      touch();
    }

    function undo() {
      const prev = state.history.pop();
      if (!prev) return;
      state.values = prev.values;
      state.notes = prev.notes;
      state.selection = prev.selection;
      touch();
    }

    function restart() {
      pushHistory();
      for (const id of cells) { state.values[id] = given[id]; state.notes[id].clear(); }
      state.selection = null;
      touch();
    }

    function toggleNotes() { state.notesMode = !state.notesMode; }

    /**
     * Check the player's board. `reveal` is only used by the "fill example" helper: it copies the
     * solution in, which is how the "complete example" view is produced.
     */
    function check() {
      const clash = conflicts();
      const echoes = echoViolations();
      const complete = isComplete();
      const wrong = new Set();
      for (const id of cells) {
        if (!complete && state.values[id] == null) continue;
        if (state.values[id] != null && state.values[id] !== state.solution[id]) wrong.add(id);
      }
      const ok = complete && clash.size === 0 && echoes.size === 0 && wrong.size === 0;
      state.checkState = {
        ok,
        complete,
        conflicts: [...clash],
        echoViolations: [...echoes],
        wrong: [...wrong],
        filled: filledCount(),
        total: cells.length,
      };
      return state.checkState;
    }

    function reveal() {
      pushHistory();
      for (const id of cells) {
        state.values[id] = state.solution[id];
        state.notes[id].clear();
      }
      state.selection = null;
      touch();
      return check();
    }

    function clearAll() {
      pushHistory();
      for (const id of cells) { state.values[id] = isGiven(id) ? given[id] : null; state.notes[id].clear(); }
      touch();
    }

    return {
      get state() { return state; },
      model,
      relations: state.relations,
      isGiven,
      select,
      setValue,
      erase,
      undo,
      restart,
      toggleNotes,
      sameSlot,
      samePetal,
      conflicts,
      echoViolations,
      filledCount,
      isComplete,
      rulesSatisfied,
      check,
      reveal,
      clearAll,
    };
  }

  global.ShapeEchoState = { createModel, createGame, parseCell };
})(window);
