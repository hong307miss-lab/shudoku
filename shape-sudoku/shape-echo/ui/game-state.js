'use strict';

/**
 * Shape Echo — the game state (pure logic: no DOM, no SVG).
 *
 * It owns the selected cell, the typed values, the notes, the undo history, and it answers the
 * questions the screen asks: "which cells clash under A / B / C / D?", "is the flake finished and
 * legal?", "what is the next layered hint?" and "what does a save look like?".
 *
 * The model is derived from the tier geometry the server hands over, so every cell id, slot group,
 * petal group, diameter group AND crystal region matches the maths exactly. Diameters come from the
 * geometry's real spine node ids (never from a visual straight line), and the six regions come from
 * the geometry's stable cell ids (never from screen coordinates) — which is what Rules C and D are
 * defined on.
 *
 * Only A / B / C / D are implemented here. The retired Same / Reverse Echo relations play no part:
 * there is no relation list, no direction check and no Echo term anywhere in this file.
 *
 * Persistence and the clock live in app.js; this file only produces and consumes a plain snapshot.
 */
(function (global) {
  'use strict';

  const VALUES = [1, 2, 3, 4, 5, 6];

  const tr = (key, vars) => {
    const i18n = global.ShapeEchoI18n;
    return i18n ? i18n.t(key, vars) : key;
  };

  function parseCell(id) {
    const m = /^P(\d)S(\d)$/.exec(id);
    return m ? { petal: Number(m[1]), slot: Number(m[2]) } : null;
  }

  /** Build the cell model of a tier from its geometry spec (meta.geometry[tier]). */
  function createModel(tier, spec) {
    const slots = spec.layout.map((n) => n.slot).slice().sort((a, b) => a - b);
    const cells = [];
    for (let p = 0; p < 6; p += 1) for (const s of slots) cells.push(`P${p}S${s}`);

    const slotGroups = slots.map((s) => Array.from({ length: 6 }, (_, p) => `P${p}S${s}`));
    // Rule B (same petal, no repeat) only exists when a petal can hold 1..6 without a repeat. On the
    // 7-cell Hard shape it cannot, so `petalGroups` stays EMPTY there: Rule B is dropped from the
    // conflict check, the candidate filter and the hint at once, and no petal highlight is drawn.
    const ruleB = spec.ruleB != null ? Boolean(spec.ruleB) : slots.length <= VALUES.length;
    const petalGroups = [];
    if (ruleB) for (let p = 0; p < 6; p += 1) petalGroups.push(slots.map((s) => `P${p}S${s}`));

    // Rule C groups, straight from the geometry's spine ids.
    const diameters = (spec.diameters || []).map((d) => ({ index: d.index, petals: d.petals, cells: d.cells.slice() }));
    const diamOf = {};
    for (const d of diameters) for (const id of d.cells) diamOf[id] = d.cells;

    // Rule D groups: the six crystal regions, on stable cell ids from the geometry.
    const regions = (spec.regions || []).map((r) => ({ index: r.index, id: r.id, labelKey: r.labelKey, cells: r.cells.slice() }));
    const regionOf = {};
    for (const id of cells) regionOf[id] = [];
    for (const r of regions) for (const id of r.cells) { if (!regionOf[id]) regionOf[id] = []; if (!regionOf[id].includes(r.index)) regionOf[id].push(r.index); }
    for (const id of Object.keys(regionOf)) regionOf[id].sort((a, b) => a - b);
    const regionCells = {};
    for (const r of regions) regionCells[r.index] = r.cells.slice();

    const slotOf = {};
    const petalOf = {};
    const kindOf = {};
    const nodeOfSlot = {};
    for (const n of spec.layout) nodeOfSlot[n.slot] = n;
    for (const id of cells) {
      const q = parseCell(id);
      slotOf[id] = q.slot;
      petalOf[id] = q.petal;
      kindOf[id] = nodeOfSlot[q.slot] ? nodeOfSlot[q.slot].kind : 'spine';
    }

    return {
      tier, cells, slots, slotGroups, petalGroups, nodeOfSlot, ruleB,
      branchPaths: spec.branchPaths || {},
      perPetal: slots.length,
      diameters, diamOf, regions, regionOf, regionCells,
      slotOf, petalOf, kindOf,
    };
  }

  function createGame(model, puzzle) {
    const { cells, slotGroups, petalGroups, diameters, regions } = model;
    const given = {};
    for (const id of cells) given[id] = puzzle.givens && puzzle.givens[id] != null ? puzzle.givens[id] : null;

    const state = {
      model,
      solution: puzzle.solution || null,
      values: {},
      notes: {},
      selection: null,
      notesMode: false,
      history: [],
      hintStage: 0,
      hintCell: null,
      checkState: null,
    };
    for (const id of cells) { state.values[id] = given[id]; state.notes[id] = new Set(); }

    const isGiven = (id) => given[id] != null;

    /* --------------------------- derived views --------------------------- */

    const sameSlot = (id) => slotGroups[model.slotOf[id]].filter((x) => x !== id);
    const samePetal = (id) => (petalGroups[model.petalOf[id]] || []).filter((x) => x !== id);
    const sameDiam = (id) => (model.diamOf[id] || []).filter((x) => x !== id);
    /** Every OTHER cell that shares a region with `id` (a cell in two regions shares with both). */
    const sameRegion = (id) => {
      const out = new Set();
      for (const r of model.regionOf[id] || []) for (const x of model.regionCells[r]) if (x !== id) out.add(x);
      return [...out];
    };
    /** The region indices a cell belongs to (empty when the cell lies outside every region). */
    const regionsOf = (id) => (model.regionOf[id] || []).slice();
    const regionCells = (index) => (model.regionCells[index] || []).slice();

    /** Cells that clash: same value twice in a slot (A), a petal (B), a diameter (C) or a region (D). */
    function conflicts() {
      const bad = new Set();
      const groups = [
        ...slotGroups,
        ...petalGroups,
        ...diameters.map((d) => d.cells),
        ...regions.map((r) => r.cells),
      ];
      for (const group of groups) {
        const seen = new Map();
        for (const id of group) {
          const v = state.values[id];
          if (v == null) continue;
          if (seen.has(v)) { bad.add(id); bad.add(seen.get(v)); } else seen.set(v, id);
        }
      }
      return bad;
    }

    /** The candidate set of a blank cell under A + B + C + D (values used by any peer are out). */
    function candidates(id) {
      if (state.values[id] != null) return new Set();
      const out = new Set(VALUES);
      for (const peer of sameSlot(id)) { const v = state.values[peer]; if (v != null) out.delete(v); }
      for (const peer of samePetal(id)) { const v = state.values[peer]; if (v != null) out.delete(v); }
      for (const peer of sameDiam(id)) { const v = state.values[peer]; if (v != null) out.delete(v); }
      for (const peer of sameRegion(id)) { const v = state.values[peer]; if (v != null) out.delete(v); }
      return out;
    }

    const filledCount = () => cells.filter((id) => state.values[id] != null).length;
    const isComplete = () => filledCount() === cells.length;

    /**
     * The most copies of ONE value the board can ever hold. Rule A puts every value exactly once in
     * each layer (slot), so a value can appear at most ONCE PER LAYER — Beginner 2 … Hell 6. This is
     * a hard ceiling the fill aid reads, never a statement about whether the placed copies are right.
     */
    const valueLimit = () => model.slots.length;

    /** Copies of `v` placed as REAL digits, givens included. Notes deliberately never count. */
    function valueCount(v) {
      let n = 0;
      for (const id of cells) if (state.values[id] === v) n += 1;
      return n;
    }

    const rulesSatisfied = () => conflicts().size === 0;

    /* --------------------------- edits --------------------------- */

    function snapshot() {
      return {
        values: { ...state.values },
        notes: Object.fromEntries(cells.map((id) => [id, new Set(state.notes[id])])),
        selection: state.selection,
      };
    }

    function pushHistory() {
      state.history.push(snapshot());
      if (state.history.length > 400) state.history.shift();
    }

    function touch() { state.checkState = null; state.hintStage = 0; state.hintCell = null; }

    function select(id) {
      if (!cells.includes(id)) return;
      if (state.selection !== id) { state.hintStage = 0; state.hintCell = null; }
      state.selection = id;
    }

    function setValue(v) {
      const id = state.selection;
      if (!id || isGiven(id)) return;
      pushHistory();
      if (state.notesMode) {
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

    const toggleNotes = () => { state.notesMode = !state.notesMode; };

    function check() {
      const clash = conflicts();
      const complete = isComplete();
      const wrong = new Set();
      if (state.solution) {
        for (const id of cells) {
          if (state.values[id] != null && state.values[id] !== state.solution[id]) wrong.add(id);
        }
      }
      const ok = complete && clash.size === 0 && wrong.size === 0;
      state.checkState = {
        ok,
        complete,
        conflicts: [...clash],
        wrong: [...wrong],
        filled: filledCount(),
        total: cells.length,
      };
      return state.checkState;
    }

    function reveal() {
      if (!state.solution) return check();
      pushHistory();
      for (const id of cells) { state.values[id] = state.solution[id]; state.notes[id].clear(); }
      state.selection = null;
      touch();
      return check();
    }

    /* --------------------------- hints --------------------------- */

    /**
     * Layered hint. Stage 1 points at the families to look at, stage 2 explains the elimination with
     * concrete numbers, stage 3 narrows to a candidate list. It never states a cell's final value:
     * the player still has to place it.
     */
    function pickHintCell() {
      if (state.selection && state.values[state.selection] == null && !isGiven(state.selection)) return state.selection;
      let best = null;
      let bestSize = 99;
      for (const id of cells) {
        if (state.values[id] != null || isGiven(id)) continue;
        const n = candidates(id).size;
        if (n > 0 && n < bestSize) { bestSize = n; best = id; }
        if (n === 1) break;
      }
      return best || cells.find((id) => state.values[id] == null && !isGiven(id)) || null;
    }

    function usedIn(group) {
      const used = [];
      for (const id of group) if (state.values[id] != null) used.push(`${id}=${state.values[id]}`);
      return used;
    }

    const regionLabel = (index) => tr('region.n', { n: index + 1 });

    function buildHint() {
      const id = pickHintCell();
      if (!id) return null;
      // The hint owns the selection: setting it here (rather than via select(), which clears the
      // hint cycle whenever the selection moves) keeps the three stages advancing on every tap.
      state.selection = id;
      if (state.hintCell !== id) { state.hintCell = id; state.hintStage = 0; }
      state.hintStage = (state.hintStage % 3) + 1;
      const stage = state.hintStage;
      const cand = [...candidates(id)].sort((a, b) => a - b);
      const parsed = parseCell(id);
      const myRegions = regionsOf(id);
      const families = {
        slot: slotGroups[parsed.slot].slice(),
        petal: (petalGroups[parsed.petal] || []).slice(),
        diam: (model.diamOf[id] || []).slice(),
        regions: myRegions.map((r) => regionCells(r)),
      };
      const diamIndex = model.diamOf[id] ? diameters.find((d) => d.cells.includes(id)).index + 1 : 1;
      const regionNames = myRegions.map(regionLabel).join('、');
      const known = state.solution ? state.solution[id] : null;
      // On a tier with no Rule B (7-cell Hard) the hint must never name a petal family: it uses the
      // B-free wording and drops the petal line from stage 2.
      const withB = model.ruleB;

      if (stage === 1) {
        return {
          cell: id, stage, families,
          title: tr('hint.title1', { cell: id }),
          lines: [
            withB
              ? tr('hint.stage1.line1', { slot: parsed.slot, petal: parsed.petal, diam: diamIndex })
              : tr('hint.stage1.line1.nob', { slot: parsed.slot, diam: diamIndex }),
            myRegions.length
              ? tr('hint.stage1.regions', { regions: regionNames })
              : tr(withB ? 'hint.stage1.noregion' : 'hint.stage1.noregion.nob'),
            tr('hint.stage1.hint'),
          ],
        };
      }

      if (stage === 2) {
        const none = tr('hint.stage2.none');
        const slotUsed = usedIn(families.slot);
        const petalUsed = usedIn(families.petal);
        const diamUsed = usedIn(families.diam);
        const lines = [
          tr('hint.stage2.slot', { slot: parsed.slot, used: slotUsed.length ? slotUsed.join('、') : none }),
        ];
        if (withB) lines.push(tr('hint.stage2.petal', { petal: parsed.petal, used: petalUsed.length ? petalUsed.join('、') : none }));
        lines.push(tr('hint.stage2.diam', { used: diamUsed.length ? diamUsed.join('、') : none }));
        for (const r of myRegions) {
          const used = usedIn(regionCells(r));
          lines.push(tr('hint.stage2.region', { region: regionLabel(r), used: used.length ? used.join('、') : none }));
        }
        return { cell: id, stage, families, title: tr('hint.title2', { cell: id }), lines };
      }

      const wrong = known != null ? cand.filter((c) => c !== known) : [];
      return {
        cell: id, stage, families,
        title: tr('hint.title3', { cell: id }),
        lines: [
          tr('hint.stage3.cand', { cand: cand.join(', ') }),
          wrong.length
            ? tr('hint.stage3.prune', { wrong: wrong.slice(0, Math.max(1, wrong.length - 1)).join('、') })
            : tr('hint.stage3.one'),
          tr('hint.stage3.hint'),
        ],
      };
    }

    /* --------------------------- save / restore --------------------------- */

    function serialize() {
      const values = {};
      const notes = {};
      for (const id of cells) {
        if (!isGiven(id) && state.values[id] != null) values[id] = state.values[id];
        if (state.notes[id].size > 0) notes[id] = [...state.notes[id]];
      }
      return { values, notes };
    }

    function hydrate(save) {
      if (!save) return;
      for (const id of cells) {
        if (isGiven(id)) continue;
        state.values[id] = save.values && save.values[id] != null ? save.values[id] : null;
        state.notes[id] = new Set(save.notes && save.notes[id] ? save.notes[id] : []);
      }
      touch();
    }

    return {
      get state() { return state; },
      model,
      isGiven,
      select,
      setValue,
      erase,
      undo,
      restart,
      toggleNotes,
      sameSlot,
      samePetal,
      sameDiam,
      sameRegion,
      regionsOf,
      regionCells,
      candidates,
      conflicts,
      filledCount,
      isComplete,
      valueLimit,
      valueCount,
      rulesSatisfied,
      check,
      reveal,
      buildHint,
      serialize,
      hydrate,
      givenCount: () => cells.filter(isGiven).length,
    };
  }

  global.ShapeEchoState = { createModel, createGame, parseCell, VALUES };
})(typeof window !== 'undefined' ? window : globalThis);
