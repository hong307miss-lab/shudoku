'use strict';

/**
 * Shape Echo — the game state (pure logic: no DOM, no SVG).
 *
 * It owns the selected cell, the typed values, the notes, the undo history, and it answers the
 * questions the screen asks: "which cells clash under A / B / C?", "which Echo steps are broken?",
 * "is the flake finished and legal?", "what is the next layered hint?" and "what does a save look
 * like?".
 *
 * The model is derived from the tier geometry the server hands over, so every cell id, slot group,
 * petal group AND diameter group matches the maths exactly. Diameters come from the geometry's real
 * spine node ids (never from a visual straight line), which is what Rule C is defined on.
 *
 * Persistence and the clock live in app.js; this file only produces and consumes a plain snapshot.
 */
(function (global) {
  'use strict';

  const VALUES = [1, 2, 3, 4, 5, 6];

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
    const petalGroups = [];
    for (let p = 0; p < 6; p += 1) petalGroups.push(slots.map((s) => `P${p}S${s}`));

    // Rule C groups, straight from the geometry's spine ids.
    const diameters = (spec.diameters || []).map((d) => ({ index: d.index, petals: d.petals, cells: d.cells.slice() }));
    const diamOf = {};
    for (const d of diameters) for (const id of d.cells) diamOf[id] = d.cells;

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
      tier, cells, slots, slotGroups, petalGroups, nodeOfSlot,
      branchPaths: spec.branchPaths || {},
      perPetal: slots.length,
      diameters, diamOf, slotOf, petalOf, kindOf,
    };
  }

  function createGame(model, puzzle) {
    const { cells, slotGroups, petalGroups, diameters } = model;
    const given = {};
    for (const id of cells) given[id] = puzzle.givens && puzzle.givens[id] != null ? puzzle.givens[id] : null;

    const state = {
      model,
      solution: puzzle.solution || null,
      relations: puzzle.relations || [],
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
    const samePetal = (id) => petalGroups[model.petalOf[id]].filter((x) => x !== id);
    const sameDiam = (id) => (model.diamOf[id] || []).filter((x) => x !== id);

    /** Cells that clash: same value twice in a slot (A), a petal (B) or a diameter (C). */
    function conflicts() {
      const bad = new Set();
      const groups = [...slotGroups, ...petalGroups, ...diameters.map((d) => d.cells)];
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

    const stepSign = (x, y) => (x == null || y == null ? null : Math.sign(y - x));

    /** Cells implicated by an already-determined Echo step that does not hold. */
    function echoViolations() {
      const bad = new Set();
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

    /** The candidate set of a blank cell under A + B + C (+ single-relation Echo exclusion). */
    function candidates(id) {
      if (state.values[id] != null) return new Set();
      const out = new Set(VALUES);
      for (const peer of sameSlot(id)) { const v = state.values[peer]; if (v != null) out.delete(v); }
      for (const peer of samePetal(id)) { const v = state.values[peer]; if (v != null) out.delete(v); }
      for (const peer of sameDiam(id)) { const v = state.values[peer]; if (v != null) out.delete(v); }
      // Echo: a value that would immediately break a relation whose other side is fully known.
      for (const rel of state.relations) {
        const inA = rel.a.indexOf(id);
        const inB = rel.b.indexOf(id);
        if (inA < 0 && inB < 0) continue;
        for (const cand of [...out]) {
          const probe = { ...state.values, [id]: cand };
          if (!relationConsistent(rel, probe)) out.delete(cand);
        }
      }
      return out;
    }

    function relationConsistent(rel, board) {
      for (let i = 1; i < rel.a.length; i += 1) {
        const sa = stepSign(board[rel.a[i - 1]], board[rel.a[i]]);
        const sb = stepSign(board[rel.b[i - 1]], board[rel.b[i]]);
        if (sa == null || sb == null) continue;
        if (rel.kind === 'same' ? sa !== sb : sa !== -sb) return false;
      }
      return true;
    }

    const filledCount = () => cells.filter((id) => state.values[id] != null).length;
    const isComplete = () => filledCount() === cells.length;

    function relationsHold() {
      for (const rel of state.relations) {
        for (let i = 1; i < rel.a.length; i += 1) {
          const sa = Math.sign(state.values[rel.a[i]] - state.values[rel.a[i - 1]]);
          const sb = Math.sign(state.values[rel.b[i]] - state.values[rel.b[i - 1]]);
          if (rel.kind === 'same' ? sa !== sb : sa !== -sb) return false;
        }
      }
      return true;
    }

    const rulesSatisfied = () => conflicts().size === 0 && relationsHold();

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
      const echoes = echoViolations();
      const complete = isComplete();
      const wrong = new Set();
      if (state.solution) {
        for (const id of cells) {
          if (state.values[id] != null && state.values[id] !== state.solution[id]) wrong.add(id);
        }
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
      if (!state.solution) return check();
      pushHistory();
      for (const id of cells) { state.values[id] = state.solution[id]; state.notes[id].clear(); }
      state.selection = null;
      touch();
      return check();
    }

    /* --------------------------- hints --------------------------- */

    /**
     * Layered hint. Stage 1 points at the family to look at, stage 2 explains the elimination with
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
      const families = {
        slot: slotGroups[parsed.slot].slice(),
        petal: petalGroups[parsed.petal].slice(),
        diam: (model.diamOf[id] || []).slice(),
      };
      const rel = state.relations.find((r) => r.a.includes(id) || r.b.includes(id)) || null;
      const known = state.solution ? state.solution[id] : null;

      if (stage === 1) {
        return {
          cell: id, stage, families,
          title: `先看 ${id}`,
          lines: [
            `这一格的数字同时受三个家族约束：同层（slot S${parsed.slot}）、同瓣（petal P${parsed.petal}）、同直径（第 ${(model.diamOf[id] ? diameters.find((d) => d.cells.includes(id)).index + 1 : 1)} 条主轴直径）。`,
            rel ? `它还落在 Echo 关系 ${rel.id}（${rel.kind === 'same' ? '同向' : '反向'}）上，两条分枝的升降方向必须一致或相反。` : '它不在 Echo 关系上，只用 A / B / C 就能推进。',
            '先分别数一数这三个家族里已经出现的数字。',
          ],
        };
      }

      if (stage === 2) {
        const slotUsed = usedIn(families.slot);
        const petalUsed = usedIn(families.petal);
        const diamUsed = usedIn(families.diam);
        return {
          cell: id, stage, families,
          title: `${id} 的排除依据`,
          lines: [
            `同层 S${parsed.slot} 已有：${slotUsed.length ? slotUsed.join('、') : '暂无'} → 这些数字不能再出现。`,
            `同瓣 P${parsed.petal} 已有：${petalUsed.length ? petalUsed.join('、') : '暂无'} → 同瓣数字互不重复。`,
            `同直径 已有：${diamUsed.length ? diamUsed.join('、') : '暂无'} → 一条直径上的主干数字互不重复。`,
            rel ? `再看 Echo ${rel.id}：${rel.kind === 'same' ? '两条分枝的升降方向必须一致' : '两条分枝的升降方向必须相反'}。` : '',
          ].filter(Boolean),
        };
      }

      const wrong = known != null ? cand.filter((c) => c !== known) : [];
      return {
        cell: id, stage, families,
        title: `${id} 的候选`,
        lines: [
          `综合 A / B / C 与 Echo，这一格只可能落在：{ ${cand.join(', ')} }。`,
          wrong.length ? `其中 ${wrong.slice(0, Math.max(1, wrong.length - 1)).join('、')} 都可以排除，剩下的就是答案。` : '这里只剩一个候选，直接填它即可。',
          '把答案填上后，再检查是否出现新的单一候选。',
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
      sameDiam,
      candidates,
      conflicts,
      echoViolations,
      filledCount,
      isComplete,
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
