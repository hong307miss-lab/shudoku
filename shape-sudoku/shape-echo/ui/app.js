'use strict';

/**
 * Shape Echo - the prototype screen.
 *
 * Wires the pure game state to the SVG renderer and the controls: difficulty tabs, the
 * full-flake / dug-puzzle switch, the 1-6 keypad, erase / notes / undo / restart, the rule check,
 * the Echo relation chips and the success feedback.
 *
 * Everything a future production build will hang off is stubbed behind `window.ShapeEchoHooks`
 * (Daily Challenge, Free Play, score, sound, the completion animation) - this round only fires the
 * events, it does not implement the effects.
 */
(function () {
  const pack = window.SHAPE_ECHO_PACK;
  const State = window.ShapeEchoState;
  const R = window.ShapeEchoRender;

  const TIER_LABEL = {
    beginner: 'Beginner',
    easy: 'Easy',
    medium: 'Medium',
    hard: 'Hard',
    hell: 'Hell',
  };

  /* Reserved hooks - the production build plugs into these; the prototype only fires them. */
  window.ShapeEchoHooks = window.ShapeEchoHooks || {
    onSelect() {},
    onCheck() {},
    onComplete() {},
    onTierChange() {},
    onEchoFocus() {},
  };

  const svg = document.getElementById('flake');
  const tabsEl = document.getElementById('tabs');
  const modesEl = document.getElementById('modes');
  const keypadEl = document.getElementById('keypad');
  const chipsEl = document.getElementById('echo-chips');
  const captionEl = document.getElementById('echo-caption');
  const statusEl = document.getElementById('status');
  const bannerEl = document.getElementById('banner');
  const notesBtn = document.getElementById('btn-notes');

  let tier = pack.tiers[0];
  let mode = 'puzzle';
  let model = null;
  let layout = null;
  let game = null;
  let activeEcho = null;
  let celebrated = false;

  /* ------------------------------ building ------------------------------ */

  function buildTabs() {
    tabsEl.innerHTML = '';
    for (const t of pack.tiers) {
      const count = pack.geometry[t].totalCells;
      const b = document.createElement('button');
      b.className = 'tab' + (t === tier ? ' active' : '');
      b.dataset.tier = t;
      b.textContent = `${TIER_LABEL[t]} · ${count}`;
      b.addEventListener('click', () => selectTier(t));
      tabsEl.appendChild(b);
    }
  }

  function buildKeypad() {
    keypadEl.innerHTML = '';
    for (let n = 1; n <= 6; n += 1) {
      const b = document.createElement('button');
      b.className = 'key';
      b.textContent = String(n);
      b.addEventListener('click', () => { game.setValue(n); draw(); });
      keypadEl.appendChild(b);
    }
  }

  /** Sample numbers of a relation, read off the printed answer, for the chip. */
  function relationSample(rel) {
    const sol = pack.puzzles[tier].solution;
    const a = rel.a.map((id) => sol[id]).join('→');
    const b = rel.b.map((id) => sol[id]).join('→');
    return `${a} vs ${b}`;
  }

  function buildChips() {
    chipsEl.innerHTML = '';
    const rels = game.relations;
    if (rels.length === 0) {
      chipsEl.innerHTML = '<span class="muted" style="font-size:12px;color:rgba(207,233,255,.5)">本档没有 Echo（A/B 基础教学）</span>';
      return;
    }
    const all = document.createElement('button');
    all.className = 'chip' + (activeEcho === 'ALL' ? ' active' : '');
    all.textContent = '总览';
    all.title = '淡线显示全部关系；点击单独标签可聚焦查看';
    all.addEventListener('click', () => { activeEcho = activeEcho === 'ALL' ? null : 'ALL'; window.ShapeEchoHooks.onEchoFocus(activeEcho); syncEchoUI(); });
    chipsEl.appendChild(all);

    for (const rel of rels) {
      const b = document.createElement('button');
      b.className = `chip ${rel.kind}` + (activeEcho === rel.id ? ' active' : '');
      const dir = rel.kind === 'same' ? '同向' : '反向';
      b.innerHTML = `${rel.id} <span class="dir">${dir}</span> <span class="sample">${relationSample(rel)}</span>`;
      b.addEventListener('click', () => {
        activeEcho = activeEcho === rel.id ? null : rel.id;
        window.ShapeEchoHooks.onEchoFocus(activeEcho);
        syncEchoUI();
      });
      chipsEl.appendChild(b);
    }
  }

  /** The one-line explanation of the currently focused Echo relation. */
  function updateEchoCaption() {
    if (!captionEl) return;
    if (activeEcho === 'ALL') {
      captionEl.hidden = false;
      captionEl.innerHTML = '总览：所有 Echo 关系（细淡线）。点单个标签可聚焦其中一条，看清端点与方向。';
      return;
    }
    const rel = activeEcho ? game.relations.find((r) => r.id === activeEcho) : null;
    if (!rel) { captionEl.hidden = true; captionEl.textContent = ''; return; }
    const sol = pack.puzzles[tier].solution;
    const ar = (branch) => R.branchArrows(branch, sol);
    const kind = rel.kind === 'same' ? 'Same · 同向' : 'Reverse · 反向';
    const expl = rel.kind === 'same' ? '两条分枝升降方向一致' : '两条分枝一个上升、一个下降';
    captionEl.hidden = false;
    captionEl.innerHTML = `<b>${rel.id} · ${kind}</b> — ${expl}。<br>`
      + `<span class="cap-a">分枝A ${rel.a.map((id) => sol[id]).join('→')} [${ar(rel.a)}]</span> ｜ `
      + `<span class="cap-b">分枝B ${rel.b.map((id) => sol[id]).join('→')} [${ar(rel.b)}]</span>`;
  }

  /** Rebuild the chips, refresh the caption and repaint - used whenever the focus changes. */
  function syncEchoUI() {
    buildChips();
    updateEchoCaption();
    draw();
  }

  /* ------------------------------ transitions ------------------------------ */

  function selectTier(t) {
    if (t === tier) return;
    tier = t;
    model = State.createModel(tier, pack.geometry[tier]);
    layout = R.buildLayout(pack, tier);
    R.buildStatic(svg, pack, layout);
    for (const b of tabsEl.children) b.classList.toggle('active', b.dataset.tier === tier);
    newGame();
    window.ShapeEchoHooks.onTierChange(tier, mode);
  }

  function selectMode(m) {
    if (m === mode) return;
    mode = m;
    for (const b of modesEl.children) b.classList.toggle('active', b.dataset.mode === mode);
    newGame();
  }

  function newGame() {
    const p = pack.puzzles[tier];
    const base = { solution: p.solution, relations: p.relations };
    const spec = mode === 'solution'
      ? { ...base, givens: p.solution }
      : { ...base, givens: p.givens };
    game = State.createGame(model, spec);
    // Never draw every relation by default - the flake starts clean, and the player focuses one
    // relation at a time from its chip (or asks for the faint overview).
    activeEcho = null;
    celebrated = false;
    hideBanner();
    buildChips();
    updateEchoCaption();
    updateKeypadEnabled();
    draw();
  }

  /* ------------------------------ rendering ------------------------------ */

  function updateKeypadEnabled() {
    const locked = mode === 'solution';
    for (const b of keypadEl.children) b.disabled = locked;
  }

  function setStatus(text, cls) {
    statusEl.textContent = text;
    statusEl.className = 'status' + (cls ? ` ${cls}` : '');
  }

  function showBanner(text, bad) {
    bannerEl.textContent = text;
    bannerEl.className = 'banner' + (bad ? ' bad' : '');
    bannerEl.hidden = false;
  }

  function hideBanner() { bannerEl.hidden = true; }

  function draw() {
    R.render(svg, pack, layout, { game, activeEcho });
    notesBtn.classList.toggle('on', game.state.notesMode);
    if (mode === 'solution') {
      setStatus(`完整雪花 · ${model.cells.length} 格 · ${game.relations.length} 组 Echo`);
    } else {
      const filled = game.filledCount();
      setStatus(`已填 ${filled}/${model.cells.length} 格 · 规则 A/B${game.relations.length ? '+Echo' : ''}`);
    }
    maybeCelebrate();
  }

  /** Fire the reserved completion event once, when the flake is finished and legal. */
  function maybeCelebrate() {
    if (mode !== 'puzzle' || celebrated) return;
    if (game.isComplete() && game.rulesSatisfied()) {
      celebrated = true;
      const info = { tier, cells: model.cells.length, echoes: game.relations.length, moves: game.state.history.length };
      showBanner('完成！规则 A、B 与 Echo 全部满足 ✨');
      window.ShapeEchoHooks.onComplete(info);
    }
  }

  /* ------------------------------ interactions ------------------------------ */

  svg.addEventListener('click', (ev) => {
    const cell = ev.target.closest('.cell');
    if (!cell) return;
    const id = cell.dataset.cell;
    game.select(id);
    window.ShapeEchoHooks.onSelect(id);
    draw();
  });

  document.getElementById('btn-erase').addEventListener('click', () => { game.erase(); draw(); });
  document.getElementById('btn-undo').addEventListener('click', () => { game.undo(); draw(); });
  document.getElementById('btn-restart').addEventListener('click', () => { game.restart(); celebrated = false; hideBanner(); draw(); });
  notesBtn.addEventListener('click', () => { game.toggleNotes(); draw(); });

  document.getElementById('btn-check').addEventListener('click', () => {
    const res = game.check();
    window.ShapeEchoHooks.onCheck(res);
    if (mode === 'solution') { setStatus('完整雪花展示中，切到「挖空谜题」开始填写。'); return; }
    if (res.ok) {
      setStatus('规则检查通过：唯一解与全部约束满足。', 'ok');
      maybeCelebrate();
    } else if (res.conflicts.length || res.echoViolations.length) {
      setStatus(`发现冲突：${res.conflicts.length} 格破坏 A/B，${res.echoViolations.length} 格破坏 Echo。`, 'bad');
    } else if (res.complete) {
      setStatus(`填满了，但有 ${res.wrong.length} 个数字不符合唯一解。`, 'bad');
    } else {
      setStatus(`已填 ${res.filled}/${res.total}，暂无冲突，继续。`);
    }
    draw();
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key >= '1' && ev.key <= '6') { game.setValue(Number(ev.key)); draw(); }
    else if (ev.key === 'Backspace' || ev.key === 'Delete') { game.erase(); draw(); }
    else if (ev.key === 'n' || ev.key === 'N') { game.toggleNotes(); draw(); }
  });

  for (const b of modesEl.children) b.addEventListener('click', () => selectMode(b.dataset.mode));

  /* ------------------------------ boot ------------------------------ */

  buildTabs();
  buildKeypad();
  model = State.createModel(tier, pack.geometry[tier]);
  layout = R.buildLayout(pack, tier);
  R.buildStatic(svg, pack, layout);
  newGame();

  // Expose for the screenshot harness and any future embedding.
  window.ShapeEcho = {
    get tier() { return tier; },
    get mode() { return mode; },
    selectTier,
    selectMode,
    focusEcho(id) { activeEcho = id; draw(); },
    refresh: draw,
    getGame: () => game,
  };
})();
