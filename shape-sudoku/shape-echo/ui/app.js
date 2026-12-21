'use strict';

/**
 * Shape Echo — the game screen (production).
 *
 * It is built to be *mounted*, not to own the document: the Universe lobby mounts it into a layer
 * over the live board exactly like Shape Shift, and the standalone page mounts it into its own
 * root. Everything it paints lives inside one `shape-echo-root` element and every DOM id it uses is
 * local to that element, so it can never collide with Classic or Shape Shift and needs no global
 * id.
 *
 * What it owns:
 *   - the tier switch (Beginner 12 / Easy 18 / Medium 24 / Hard 30 / Hell 36);
 *   - Daily vs Free Play, with their own progress, clock and best, kept strictly apart;
 *   - the 1-6 keypad, Notes, Erase, Undo, the layered Hint, Restart and the sound toggle;
 *   - the two viewing states — FLAKE (same layer / petal / diameter) and ECHO (one relation lit);
 *   - the save/restore of an unfinished board across a refresh;
 *   - the once-only completion performance (anim.js) and the result card.
 *
 * Rules A, B, C and Echo are NOT implemented here: game-state.js owns the maths and snowflake.js
 * owns the picture. This file only drives them.
 */
(function (global) {
  'use strict';

  const State = global.ShapeEchoState;
  const R = global.ShapeEchoRender;
  const Anim = global.ShapeEchoAnim;

  const TIERS = ['beginner', 'easy', 'medium', 'hard', 'hell'];
  const TIER_LABEL = { beginner: 'Beginner', easy: 'Easy', medium: 'Medium', hard: 'Hard', hell: 'Hell' };
  const TIER_NEXT = { beginner: 'Medium 是真正的常规难度，建议从这里开始常规练习。', easy: 'Medium 引入侧枝与更多 Echo，建议接着挑战。' };

  const API_BASE = '/api/shape-echo';

  /* ------------------------------ the read-only server ------------------------------ */

  function getJson(url) {
    return global.fetch(url, { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then((res) => res.json().then((body) => ({ ok: res.ok, status: res.status, body })));
  }

  const API = {
    meta: () => getJson(`${API_BASE}/meta`),
    daily: (tier, date) => getJson(`${API_BASE}/daily?tier=${encodeURIComponent(tier)}${date ? `&date=${encodeURIComponent(date)}` : ''}`),
    freeplay: (tier, index) => getJson(`${API_BASE}/freeplay?tier=${encodeURIComponent(tier)}&index=${index}`),
  };

  /* ------------------------------ persistence ------------------------------ *
   * Every key carries the rule-version ROOT the server reported, so a change to the rule set moves
   * new records to a fresh namespace and can never reinterpret an old save, best or streak. Daily
   * and Free Play write to different sub-keys, so a Free Play score can never enter a Daily record.
   * ------------------------------------------------------------------------------- */

  function makeStore(root) {
    const PREFIX = `kali:shape-echo:${root || 'v0'}`;
    const read = (key, fallback) => {
      try {
        const raw = global.localStorage.getItem(`${PREFIX}:${key}`);
        return raw == null ? fallback : JSON.parse(raw);
      } catch (err) { return fallback; }
    };
    const write = (key, value) => {
      try { global.localStorage.setItem(`${PREFIX}:${key}`, JSON.stringify(value)); } catch (err) { /* quota / private mode */ }
    };
    const remove = (key) => { try { global.localStorage.removeItem(`${PREFIX}:${key}`); } catch (err) { /* ignore */ } };

    return {
      settings: () => read('settings', {}),
      putSettings: (patch) => write('settings', { ...read('settings', {}), ...patch }),
      saveKey: (mode, tier, id) => `save:${mode}:${tier}:${id}`,
      loadSave: (mode, tier, id) => read(`save:${mode}:${tier}:${id}`, null),
      putSave: (mode, tier, id, payload) => write(`save:${mode}:${tier}:${id}`, payload),
      clearSave: (mode, tier, id) => remove(`save:${mode}:${tier}:${id}`),
      stats: (mode, tier) => read(`stats:${mode}:${tier}`, { solved: 0, best: null, bestMoves: null }),
      putStats: (mode, tier, value) => write(`stats:${mode}:${tier}`, value),
      recent: (tier) => read(`recent:${tier}`, []),
      pushRecent: (tier, id) => write(`recent:${tier}`, [id, ...read(`recent:${tier}`, []).filter((x) => x !== id)].slice(0, 8)),
      raw: { read, write, remove },
    };
  }

  /* ------------------------------ formatting ------------------------------ */

  const two = (n) => String(n).padStart(2, '0');
  const fmtClock = (ms) => {
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
  };

  /* ------------------------------ the mount ------------------------------ */

  function mount(mountEl, options) {
    const opts = options || {};
    const ui = {
      destroyed: false,
      meta: null,
      store: null,
      tier: TIERS.includes(opts.initialTier) ? opts.initialTier : 'beginner',
      mode: 'daily',
      viewMode: 'flake',
      activeEcho: null,
      model: null,
      layout: null,
      game: null,
      puzzle: null,
      hint: null,
      celebrated: false,
      anim: null,
      wrong: new Set(),
      freeCount: {},
      recentIds: {},
      elapsedMs: 0,
      startedAt: 0,
      running: false,
      muted: false,
      tick: null,
      el: null,
    };

    /* -------- DOM skeleton (one template, every id local to the mount) -------- */

    mountEl.classList.add('shape-echo-root');
    mountEl.innerHTML = '';

    const app = document.createElement('div');
    app.className = 'se-app';
    app.innerHTML = [
      '<header class="se-topbar">',
      '  <div class="se-brand"><span class="se-dot"></span>Shape&nbsp;Echo<small>六瓣雪花</small></div>',
      '  <nav class="se-tabs" data-el="tabs" aria-label="难度"></nav>',
      '  <div class="se-right">',
      '    <div class="se-modes" data-el="modes">',
      '      <button type="button" data-mode="daily" class="se-mode is-active">Daily</button>',
      '      <button type="button" data-mode="free" class="se-mode">Free Play</button>',
      '    </div>',
      '    <button type="button" class="se-iconbtn" data-el="sound" aria-pressed="false" title="声音开关">声音</button>',
      '    <button type="button" class="se-iconbtn se-back" data-el="back" aria-label="返回">返回</button>',
      '  </div>',
      '</header>',
      '<main class="se-stage">',
      '  <section class="se-board">',
      '    <svg class="se-flake" data-el="flake" role="img" aria-label="六瓣雪花棋盘"></svg>',
      '    <div class="se-banner" data-el="banner" hidden></div>',
      '    <div class="se-result" data-el="result" hidden></div>',
      '  </section>',
      '  <aside class="se-side">',
      '    <div class="se-metabar">',
      '      <span class="se-modelabel" data-el="modeLabel">Daily</span>',
      '      <span class="se-clock" data-el="clock">00:00</span>',
      '      <span class="se-best" data-el="best"></span>',
      '    </div>',
      '    <div class="se-viewswitch" data-el="viewswitch" role="tablist" aria-label="查看状态">',
      '      <button type="button" data-view="flake" class="se-vbtn is-active" role="tab">FLAKE</button>',
      '      <button type="button" data-view="echo" class="se-vbtn" role="tab">ECHO</button>',
      '    </div>',
      '    <div class="se-keypad" data-el="keypad" aria-label="输入数字"></div>',
      '    <div class="se-tools">',
      '      <button type="button" class="se-tool" data-el="notes" title="Notes（N）">Notes</button>',
      '      <button type="button" class="se-tool" data-el="erase" title="擦除（退格）">擦除</button>',
      '      <button type="button" class="se-tool" data-el="undo" title="撤销（Z）">撤销</button>',
      '      <button type="button" class="se-tool" data-el="hint" title="分层提示（H）">提示</button>',
      '      <button type="button" class="se-tool" data-el="restart" title="重来（R）">重来</button>',
      '    </div>',
      '    <button type="button" class="se-primary" data-el="check">检查</button>',
      '    <div class="se-status" data-el="status" role="status"></div>',
      '    <div class="se-hintbox" data-el="hintbox" hidden></div>',
      '    <div class="se-echo-panel">',
      '      <div class="se-echo-head">Echo 关系 <span class="se-hintsub" data-el="echosub"></span></div>',
      '      <div class="se-chips" data-el="chips"></div>',
      '      <div class="se-echo-caption" data-el="caption" hidden></div>',
      '    </div>',
      '    <details class="se-rules">',
      '      <summary>规则说明</summary>',
      '      <ul>',
      '        <li><b>规则 A · 同层（对应位置）不重复</b>：六瓣中同一个位置的六个格子，数字恰好是 1–6 各一次。</li>',
      '        <li><b>规则 B · 同瓣不重复</b>：同一瓣内所有格子数字互不相同。</li>',
      '        <li><b>规则 C · 直径不重复</b>：三条贯穿中心的主枝直径上，所有主干数字互不重复。',
      '          <span class="se-ex">例（Beginner 12 格）：上—下主轴为 <code>6·2·3·4</code>，右上—左下为 <code>2·4·5·3</code>，左上—右下为 <code>5·1·6·3</code>；',
      '          若某条直径出现两个相同的数字（如 <code>3·2·3·4</code>），即违反规则 C。侧枝格子不算在直径内。</span></li>',
      '        <li><b>Echo · 同向</b>：两条分枝的数字升降方向一致。<span class="se-ex">例：<code>2→5</code> 上升，<code>1→4</code> 也上升。</span></li>',
      '        <li><b>Echo · 反向</b>：两条分枝的升降方向相反。<span class="se-ex">例：<code>2→5</code> 上升，<code>6→3</code> 却下降。</span></li>',
      '      </ul>',
      '      <p class="se-muted">FLAKE：点格子高亮同层 / 同瓣 / 同直径的位置，并点亮所在直径的淡蓝轴线；ECHO：聚焦一条关系，显示两条分枝的 Same / Reverse 方向、端点与箭头，其余淡化。',
      '      直径轴线只在选中时高亮，不会与 Echo 箭头长期同时亮起。</p>',
      '    </details>',
      '  </aside>',
      '</main>',
    ].join('\n');
    mountEl.appendChild(app);

    const el = {};
    app.querySelectorAll('[data-el]').forEach((node) => { el[node.dataset.el] = node; });
    ui.el = { app, ...el };

    /* -------- helpers -------- */

    const setStatus = (text, cls) => {
      ui.el.status.textContent = text || '';
      ui.el.status.className = `se-status${cls ? ` ${cls}` : ''}`;
    };
    const hideBanner = () => { ui.el.banner.hidden = true; };

    const isProgressed = () => Boolean(ui.game) && !ui.celebrated
      && (ui.game.filledCount() > ui.game.givenCount() || ui.game.state.history.length > 0);

    /* -------- clock -------- */

    const stopClock = () => { ui.running = false; if (ui.tick) { global.clearInterval(ui.tick); ui.tick = null; } };
    const startClock = () => {
      stopClock();
      ui.startedAt = Date.now();
      ui.running = true;
      ui.tick = global.setInterval(() => {
        if (!ui.running) return;
        ui.el.clock.textContent = fmtClock(ui.elapsedMs + (Date.now() - ui.startedAt));
      }, 500);
      ui.el.clock.textContent = fmtClock(ui.elapsedMs);
    };
    const currentElapsed = () => ui.elapsedMs + (ui.running ? Date.now() - ui.startedAt : 0);

    /* -------- persistence of the live board -------- */

    function persist() {
      if (!ui.store || !ui.game || !ui.puzzle) return;
      const id = ui.puzzle.id;
      const payload = { ...ui.game.serialize(), elapsed: currentElapsed() };
      const empties = Object.keys(payload.values).length === 0 && Object.keys(payload.notes).length === 0;
      if (empties && payload.elapsed === 0) ui.store.clearSave(ui.mode, ui.tier, id);
      else ui.store.putSave(ui.mode, ui.tier, id, payload);
    }

    /* -------- rendering -------- */

    function markWrong() {
      if (ui.wrong.size === 0) return;
      for (const id of ui.wrong) {
        const ped = ui.el.flake.querySelector(`.se-cell[data-cell="${id}"] .se-pedestal`);
        if (ped) ped.classList.add('is-wrong');
      }
    }

    function syncButtons() {
      ui.el.notes.classList.toggle('is-on', ui.game.state.notesMode);
      ui.el.sound.classList.toggle('is-off', ui.muted);
      ui.el.sound.setAttribute('aria-pressed', String(ui.muted));
      const locked = ui.celebrated;
      ui.el.keypad.querySelectorAll('button').forEach((b) => { b.disabled = locked; });
    }

    function updateStatus() {
      const filled = ui.game.filledCount();
      const total = ui.game.model.cells.length;
      const parts = [`已填 ${filled}/${total} 格`];
      parts.push(`规则 A/B/C${ui.game.relations.length ? ' · Echo' : ''}`);
      if (ui.mode === 'free') parts.push('Free Play');
      setStatus(parts.join(' · '));
    }

    function draw() {
      if (ui.destroyed) return;
      ui.wrong = new Set();
      if (ui.game.isComplete()) {
        const res = ui.game.check();
        if (!res.ok) ui.wrong = new Set(res.wrong);
      }
      R.render(ui.el.flake, ui.layout, {
        game: ui.game,
        viewMode: ui.viewMode,
        activeEcho: ui.activeEcho,
        hint: ui.hint,
      });
      markWrong();
      syncButtons();
      updateStatus();
      maybeCelebrate();
    }

    /* -------- tabs / modes / views -------- */

    function buildTabs() {
      ui.el.tabs.innerHTML = '';
      for (const t of TIERS) {
        const count = ui.meta.geometry[t].totalCells;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `se-tab${t === ui.tier ? ' is-active' : ''}`;
        b.dataset.tier = t;
        b.textContent = `${TIER_LABEL[t]} · ${count}`;
        b.addEventListener('click', () => requestTier(t));
        ui.el.tabs.appendChild(b);
      }
    }

    function buildKeypad() {
      ui.el.keypad.innerHTML = '';
      for (let n = 1; n <= 6; n += 1) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'se-key';
        b.textContent = String(n);
        b.addEventListener('click', () => { ui.game.setValue(n); ui.hint = null; hideHintBox(); persist(); draw(); });
        ui.el.keypad.appendChild(b);
      }
    }

    function setView(mode) {
      if (ui.viewMode === mode) return;
      ui.viewMode = mode;
      if (mode === 'flake') ui.activeEcho = null;
      ui.el.viewswitch.querySelectorAll('.se-vbtn').forEach((b) => b.classList.toggle('is-active', b.dataset.view === mode));
      buildChips();
      updateCaption();
      draw();
    }

    function setMode(mode) {
      if (ui.mode === mode) return;
      if (isProgressed() && !global.confirm('当前棋盘还没完成，切换会放弃这局的进度。要继续吗？')) return;
      ui.mode = mode;
      ui.el.modes.querySelectorAll('.se-mode').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === mode));
      ui.el.modeLabel.textContent = mode === 'daily' ? 'Daily' : 'Free Play';
      loadCurrent();
    }

    function requestTier(t) {
      if (t === ui.tier) return;
      if (isProgressed() && !global.confirm(`切换到 ${TIER_LABEL[t]} 会放弃当前进度。要继续吗？`)) return;
      ui.tier = t;
      ui.el.tabs.querySelectorAll('.se-tab').forEach((b) => b.classList.toggle('is-active', b.dataset.tier === t));
      ui.store.putSettings({ tier: t });
      loadCurrent();
    }

    /* -------- Echo chips / caption -------- */

    function relationSample(rel) {
      const sol = ui.game.state.solution;
      if (!sol) return '';
      const ar = (branch) => R.branchArrows(branch, sol);
      return `${rel.a.map((id) => sol[id]).join('·')} [${ar(rel.a)}] vs ${rel.b.map((id) => sol[id]).join('·')} [${ar(rel.b)}]`;
    }

    function buildChips() {
      const chips = ui.el.chips;
      chips.innerHTML = '';
      const rels = ui.game.relations;
      if (rels.length === 0) {
        chips.innerHTML = '<span class="se-muted se-smb">本档没有 Echo（基础教学：只用 A / B / C）。</span>';
        return;
      }
      const all = document.createElement('button');
      all.type = 'button';
      all.className = `se-chip${ui.viewMode === 'echo' && ui.activeEcho === 'ALL' ? ' is-active' : ''}`;
      all.textContent = '总览';
      all.addEventListener('click', () => {
        ui.viewMode = 'echo';
        ui.activeEcho = ui.activeEcho === 'ALL' ? null : 'ALL';
        ui.el.viewswitch.querySelectorAll('.se-vbtn').forEach((b) => b.classList.toggle('is-active', b.dataset.view === 'echo'));
        buildChips(); updateCaption(); draw();
      });
      chips.appendChild(all);

      for (const rel of rels) {
        const b = document.createElement('button');
        b.type = 'button';
        const on = ui.viewMode === 'echo' && ui.activeEcho === rel.id;
        b.className = `se-chip se-${rel.kind}${on ? ' is-active' : ''}`;
        b.innerHTML = `${rel.id} <span class="se-dir">${rel.kind === 'same' ? 'Same' : 'Reverse'}</span>`;
        b.title = relationSample(rel);
        b.addEventListener('click', () => {
          ui.viewMode = 'echo';
          ui.activeEcho = ui.activeEcho === rel.id ? null : rel.id;
          ui.el.viewswitch.querySelectorAll('.se-vbtn').forEach((v) => v.classList.toggle('is-active', v.dataset.view === 'echo'));
          buildChips(); updateCaption(); draw();
        });
        chips.appendChild(b);
      }
    }

    function updateCaption() {
      const cap = ui.el.caption;
      if (ui.viewMode !== 'echo' || !ui.activeEcho) { cap.hidden = true; cap.textContent = ''; return; }
      if (ui.activeEcho === 'ALL') {
        cap.hidden = false;
        cap.innerHTML = '总览：所有 Echo 关系的细淡线。点单个标签聚焦其中一条，看清端点与方向。';
        return;
      }
      const rel = ui.game.relations.find((r) => r.id === ui.activeEcho);
      if (!rel) { cap.hidden = true; cap.textContent = ''; return; }
      const sol = ui.game.state.solution;
      const dir = rel.kind === 'same' ? 'Same · 同向' : 'Reverse · 反向';
      const expl = rel.kind === 'same' ? '两条分枝升降方向一致' : '两条分枝一升一降';
      cap.hidden = false;
      cap.innerHTML = `<b>${rel.id} · ${dir}</b> — ${expl}。<br>`
        + `<span class="se-cap-a">A ${rel.a.map((id) => sol[id]).join('→')}</span> ｜ `
        + `<span class="se-cap-b">B ${rel.b.map((id) => sol[id]).join('→')}</span>`;
    }

    /* -------- hints -------- */

    function hideHintBox() { ui.el.hintbox.hidden = true; ui.el.hintbox.innerHTML = ''; }

    function showHintBox(hint) {
      ui.el.hintbox.hidden = false;
      ui.el.hintbox.innerHTML = [
        `<div class="se-hint-title">${hint.title}<span class="se-hint-stage">第 ${hint.stage}/3 层</span></div>`,
        ...hint.lines.map((l) => `<p>${l}</p>`),
        `<div class="se-hint-more">再点一次「提示」看下一层。</div>`,
      ].join('');
    }

    function doHint() {
      if (ui.celebrated) return;
      const hint = ui.game.buildHint();
      if (!hint) { setStatus('没有可提示的空格了。'); return; }
      ui.hint = hint;
      if (ui.viewMode === 'echo') setView('flake');
      showHintBox(hint);
      draw();
    }

    /* -------- completion -------- */

    function celebrate(res) {
      if (ui.celebrated) return;
      ui.celebrated = true;
      ui.anim && ui.anim.stop();
      stopClock();
      hideHintBox();
      hideBanner();

      const seconds = Math.round(currentElapsed() / 1000);
      const moves = ui.game.state.history.length;
      const stats = ui.store.stats(ui.mode, ui.tier);
      const next = { solved: stats.solved + 1, best: stats.best == null ? seconds : Math.min(stats.best, seconds), bestMoves: stats.bestMoves == null ? moves : Math.min(stats.bestMoves, moves) };
      ui.store.putStats(ui.mode, ui.tier, next);
      if (ui.puzzle) ui.store.clearSave(ui.mode, ui.tier, ui.puzzle.id);

      const reduced = Anim.prefersReduced();
      ui.anim = Anim.run({
        svg: ui.el.flake,
        layout: ui.layout,
        tier: ui.tier,
        reduced,
        onDone: () => showResult(seconds, moves, next),
      });

      if (reduced) showResult(seconds, moves, next);
    }

    function showResult(seconds, moves, stats) {
      if (ui.destroyed) return;
      const box = ui.el.result;
      const advise = TIER_NEXT[ui.tier] ? `<p class="se-result-note">${TIER_NEXT[ui.tier]}</p>` : '';
      box.hidden = false;
      box.innerHTML = [
        '<div class="se-result-card">',
        `  <div class="se-result-title">完成 · ${TIER_LABEL[ui.tier]}</div>`,
        `  <div class="se-result-rows">`,
        `    <span>模式</span><b>${ui.mode === 'daily' ? 'Daily' : 'Free Play'}</b>`,
        `    <span>用时</span><b>${fmtClock(seconds * 1000)}</b>`,
        `    <span>落子</span><b>${moves}</b>`,
        `    <span>最佳</span><b>${fmtClock((stats.best || seconds) * 1000)}</b>`,
        `  </div>`,
        advise,
        '  <div class="se-result-actions">',
        `    <button type="button" class="se-primary" data-act="next">${ui.mode === 'free' ? 'Next Puzzle' : '再来一局 Free Play'}</button>`,
        '    <button type="button" class="se-tool" data-act="replay">重玩本局</button>',
        '    <button type="button" class="se-tool" data-act="close">关闭</button>',
        '  </div>',
        '</div>',
      ].join('\n');

      box.querySelector('[data-act="next"]').addEventListener('click', () => {
        if (ui.mode === 'daily') setMode('free'); else loadFreePuzzle();
      });
      box.querySelector('[data-act="replay"]').addEventListener('click', () => {
        box.hidden = true;
        newPuzzle(ui.puzzle);
      });
      box.querySelector('[data-act="close"]').addEventListener('click', () => { box.hidden = true; });
    }

    function maybeCelebrate() {
      if (ui.celebrated || ui.destroyed) return;
      if (!ui.game.isComplete()) return;
      const res = ui.game.check();
      if (res.ok) celebrate(res);
    }

    function checkNow() {
      const res = ui.game.check();
      if (res.ok) { setStatus('规则 A / B / C 与全部 Echo 都满足，唯一解正确。', 'se-ok'); return; }
      if (res.conflicts.length || res.echoViolations.length) {
        setStatus(`发现冲突：${res.conflicts.length} 格违反 A / B / C，${res.echoViolations.length} 格违反 Echo。`, 'se-bad');
      } else if (res.complete) {
        setStatus(`填满了，但有 ${res.wrong.length} 个数字不符合唯一解。`, 'se-bad');
      } else {
        setStatus(`已填 ${res.filled}/${res.total}，暂未发现冲突。`);
      }
    }

    /* -------- puzzle loading -------- */

    function newPuzzle(puzzle) {
      if (ui.anim) { ui.anim.stop(); ui.anim = null; }
      ui.celebrated = false;
      ui.puzzle = puzzle;
      ui.hint = null;
      ui.wrong = new Set();
      hideHintBox();
      hideBanner();
      ui.el.result.hidden = true;

      ui.model = State.createModel(ui.tier, ui.meta.geometry[ui.tier]);
      ui.layout = R.buildLayout(ui.meta, ui.tier);
      R.buildStatic(ui.el.flake, ui.meta, ui.layout);
      ui.game = State.createGame(ui.model, puzzle);

      const save = ui.store.loadSave(ui.mode, ui.tier, puzzle.id);
      ui.elapsedMs = 0;
      if (save) { ui.game.hydrate(save); ui.elapsedMs = Math.max(0, save.elapsed || 0); }
      startClock();

      ui.viewMode = 'flake';
      ui.activeEcho = null;
      ui.el.viewswitch.querySelectorAll('.se-vbtn').forEach((b) => b.classList.toggle('is-active', b.dataset.view === 'flake'));
      buildChips();
      updateCaption();
      refreshBest();
      draw();
    }

    function refreshBest() {
      const stats = ui.store.stats(ui.mode, ui.tier);
      ui.el.best.textContent = stats.best == null ? '' : `最佳 ${fmtClock(stats.best * 1000)}`;
    }

    function loadCurrent() {
      setStatus('正在载入题目…');
      if (ui.anim) { ui.anim.stop(); ui.anim = null; }
      ui.celebrated = false;
      stopClock();
      if (ui.mode === 'daily') loadDailyPuzzle(); else loadFreePuzzle();
    }

    function loadDailyPuzzle() {
      API.daily(ui.tier).then(({ ok, body }) => {
        if (ui.destroyed) return;
        if (!ok) {
          hideHintBox();
          ui.el.flake.innerHTML = '';
          setStatus(body && body.error ? `今日题目不可用：${body.error}` : '今日题目不可用。', 'se-bad');
          ui.game = null;
          return;
        }
        newPuzzle(body);
      }).catch(() => { if (!ui.destroyed) setStatus('网络错误：无法载入今日题目。', 'se-bad'); });
    }

    function loadFreePuzzle() {
      const tier = ui.tier;
      const ensureCount = ui.freeCount[tier]
        ? Promise.resolve(ui.freeCount[tier])
        : API.freeplay(tier, 0).then(({ ok, body }) => {
          if (!ok) throw new Error(body && body.error ? body.error : 'free play unavailable');
          ui.freeCount[tier] = body.count;
          return body.count;
        });

      ensureCount.then((count) => {
        if (ui.destroyed) return null;
        const recent = ui.store.recent(tier);
        const pick = () => Math.floor(Math.random() * count);
        const attempt = (n) => {
          if (n <= 0) return API.freeplay(tier, pick());
          return API.freeplay(tier, pick()).then((res) => (
            res.ok && !recent.includes(res.body.id) ? res : attempt(n - 1)
          ));
        };
        return attempt(12);
      }).then((res) => {
        if (ui.destroyed || !res) return;
        if (!res.ok) { setStatus(res.body && res.body.error ? res.body.error : '无法载入 Free Play 题目。', 'se-bad'); return; }
        ui.store.pushRecent(tier, res.body.id);
        newPuzzle(res.body);
      }).catch(() => { if (!ui.destroyed) setStatus('网络错误：无法载入 Free Play 题目。', 'se-bad'); });
    }

    /* -------- events -------- */

    // One delegated listener on the flake: cells are repainted on every draw, so a per-cell
    // listener would be lost. The decorative crystals carry no `se-cell` and never reach here.
    const onFlakeClick = (ev) => {
      const cell = ev.target.closest && ev.target.closest('.se-cell');
      if (!cell || !ui.game) return;
      const id = cell.dataset.cell;
      ui.game.select(id);
      if (ui.hint && ui.hint.cell !== id) { ui.hint = null; hideHintBox(); }
      draw();
    };
    ui.el.flake.addEventListener('click', onFlakeClick);

    const onKey = (ev) => {
      if (!ui.game || ui.destroyed) return;
      if (ev.key >= '1' && ev.key <= '6') { ui.game.setValue(Number(ev.key)); ui.hint = null; hideHintBox(); persist(); draw(); ev.preventDefault(); }
      else if (ev.key === 'Backspace' || ev.key === 'Delete') { ui.game.erase(); persist(); draw(); ev.preventDefault(); }
      else if (ev.key === 'n' || ev.key === 'N') { ui.game.toggleNotes(); draw(); }
      else if (ev.key === 'h' || ev.key === 'H') { doHint(); }
      else if (ev.key === 'r' || ev.key === 'R') { restart(); }
      else if ((ev.key === 'z' || ev.key === 'Z') && !ev.metaKey && !ev.ctrlKey) { ui.game.undo(); persist(); draw(); }
    };
    document.addEventListener('keydown', onKey);

    function restart() {
      ui.game.restart();
      ui.celebrated = false;
      ui.el.result.hidden = true;
      hideBanner();
      hideHintBox();
      ui.elapsedMs = 0;
      startClock();
      persist();
      draw();
    }

    ui.el.back.addEventListener('click', () => { if (typeof opts.onBack === 'function') opts.onBack(); else if (typeof opts.onUniverse === 'function') opts.onUniverse(); });
    ui.el.sound.addEventListener('click', () => {
      ui.muted = !ui.muted;
      Anim.Sound.setMuted(ui.muted);
      ui.store.putSettings({ muted: ui.muted });
      syncButtons();
    });
    ui.el.notes.addEventListener('click', () => { ui.game.toggleNotes(); draw(); });
    ui.el.erase.addEventListener('click', () => { ui.game.erase(); persist(); draw(); });
    ui.el.undo.addEventListener('click', () => { ui.game.undo(); persist(); draw(); });
    ui.el.hint.addEventListener('click', doHint);
    ui.el.restart.addEventListener('click', restart);
    // draw() rewrites the status line, so repaint first and report the check result afterwards —
    // otherwise the correct / wrong verdict would be wiped before the player could read it.
    ui.el.check.addEventListener('click', () => { draw(); checkNow(); });
    ui.el.modes.querySelectorAll('.se-mode').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
    ui.el.viewswitch.querySelectorAll('.se-vbtn').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));

    const onHide = () => persist();
    global.addEventListener('pagehide', onHide);

    /* -------- boot -------- */

    API.meta().then(({ ok, body }) => {
      if (ui.destroyed) return;
      if (!ok) { setStatus('无法读取 Shape Echo 元数据。', 'se-bad'); return; }
      ui.meta = body;
      ui.store = makeStore(body.ruleVersionRoot || 'v0');
      const settings = ui.store.settings();
      // An explicitly opened tier (the tile the player clicked in the Universe) wins; the saved
      // tier is only the fallback for the standalone page, which opens with no initial tier.
      if (!TIERS.includes(opts.initialTier) && TIERS.includes(settings.tier)) ui.tier = settings.tier;
      ui.muted = Boolean(settings.muted);
      Anim.Sound.setMuted(ui.muted);
      buildTabs();
      buildKeypad();
      ui.el.modeLabel.textContent = 'Daily';
      loadCurrent();
    }).catch(() => { if (!ui.destroyed) setStatus('网络错误：无法读取 Shape Echo 元数据。', 'se-bad'); });

    return {
      destroy() {
        ui.destroyed = true;
        stopClock();
        if (ui.anim) { ui.anim.stop(); ui.anim = null; }
        document.removeEventListener('keydown', onKey);
        global.removeEventListener('pagehide', onHide);
        mountEl.classList.remove('shape-echo-root');
        mountEl.innerHTML = '';
      },
      setTier(t) { requestTier(t); },
    };
  }

  /** The standalone page: mount into the page's own root and offer the same two step-out routes. */
  function boot() {
    const root = document.getElementById('shape-echo-root');
    if (!root) return null;
    return mount(root, {
      onBack: () => { global.location.hash = ''; },
      onUniverse: () => { global.location.href = './index.html'; },
    });
  }

  global.ShapeEchoUI = { mount, boot };
})(typeof window !== 'undefined' ? window : globalThis);
