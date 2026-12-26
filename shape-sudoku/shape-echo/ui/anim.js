'use strict';

/**
 * Shape Echo — the completion performance: a snowflake grows in crystal, plus its own chime.
 *
 * This is deliberately NOT the butterfly's flight. The butterfly lifts off and folds; the flake has
 * no wings and no fold. Instead the win is a CRYSTAL GROWING: the centre crystal lights, the six
 * arms frost outward as the crystal boles the board is already drawn on, the side twigs then feather
 * out petal by petal, the whole flake floats up with a gentle tilt and sheds fine light motes, and
 * only then does the result card appear. It is six-fold and it never spins flat, so it reads as an
 * ice crystal, not a wheel.
 *
 * Two ideas keep it honest:
 *   * the arms and twigs are the SAME dendritic crystal the board is drawn on (`layout.arms` /
 *     `layout.twigs`), so it grows the very fronds the player just solved under;
 *   * the growth is a per-path stroke sweep, not a fade — the light really travels outward.
 *
 * The sound is one family of pure sine "crystal" partials. The win is a short, high, glassy arpeggio
 * (E6-A6-C7-E7 with two soft overtones each); the play itself gets a softer complement built from the
 * same partials — a feather-light tick on select, a crisp two-note landing on place, a low breath on
 * erase and a muted "not quite" on a placement that clashes. All of it shares no waveform, no sweep
 * and no noise bed with the butterfly, so the two games are audibly different.
 *
 * `prefers-reduced-motion` skips the sweep, the float and the motes and shows the lit crystal at
 * once; muting is independent of that. The caller guarantees the sequence runs exactly once.
 */
(function (global) {
  'use strict';

  const SVGNS = 'http://www.w3.org/2000/svg';

  const el = (name, attrs, text) => {
    const node = document.createElementNS(SVGNS, name);
    if (attrs) for (const k of Object.keys(attrs)) node.setAttribute(k, attrs[k]);
    if (text != null) node.textContent = text;
    return node;
  };

  const pathOf = (points, close) => points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(4)} ${p.y.toFixed(4)}`)
    .join(' ') + (close ? ' Z' : '');

  const polyPoints = (r, n, phase) => {
    const out = [];
    for (let k = 0; k < n; k += 1) {
      const a = (Math.PI * 2 * k) / n + (phase || 0);
      out.push(`${(r * Math.cos(a)).toFixed(4)},${(r * Math.sin(a)).toFixed(4)}`);
    }
    return out.join(' ');
  };

  const prefersReduced = () => Boolean(
    global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  /* ------------------------------------------------------------------ *
   * The crystal chime.
   * ------------------------------------------------------------------ */

  const Sound = (function () {
    let ctx = null;
    let muted = false;

    const ensure = () => {
      if (ctx) return ctx;
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      return ctx;
    };

    const setMuted = (value) => { muted = Boolean(value); };
    const isMuted = () => muted;

    /** A bright four-note glass arpeggio with two glassy overtones per note. */
    function chime() {
      const ac = ensure();
      if (!ac || muted) return;
      if (ac.state === 'suspended') ac.resume();

      const now = ac.currentTime + 0.01;
      const master = ac.createGain();
      master.gain.setValueAtTime(0.0001, now);
      master.gain.exponentialRampToValueAtTime(0.2, now + 0.02);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 1.7);
      master.connect(ac.destination);

      // E6, A6, C7, E7 — a rising, clean "ice" chord.
      const notes = [1318.51, 1760.0, 2093.0, 2637.02];
      const partials = [[1, 0.62, 1.5], [2.01, 0.2, 0.95], [3.01, 0.08, 0.6]];

      notes.forEach((freq, i) => {
        const t = now + i * 0.06;
        partials.forEach(([mult, gain, dur]) => {
          const osc = ac.createOscillator();
          const g = ac.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq * mult, t);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
          g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
          osc.connect(g);
          g.connect(master);
          osc.start(t);
          osc.stop(t + dur + 0.05);
        });
      });
    }

    /**
     * A generic one-shot: a short list of soft sine notes (each with optional glassy overtones)
     * summed through one master. Every interaction cue routes through here, so the whole complement
     * shares the chime's clean, glassy character and the exact same mute gate.
     */
    function emit(notes) {
      const ac = ensure();
      if (!ac || muted) return;
      if (ac.state === 'suspended') ac.resume();
      const now = ac.currentTime + 0.008;
      const master = ac.createGain();
      master.gain.setValueAtTime(0.9, now);
      master.connect(ac.destination);
      for (const note of notes) {
        const at = now + (note.at || 0);
        for (const [mult, pGain, pDur] of (note.partials || [[1, 1, 1]])) {
          const osc = ac.createOscillator();
          const g = ac.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(note.freq * mult, at);
          const peak = Math.max(0.0001, (note.gain || 0.06) * pGain);
          const dur = (note.dur || 0.12) * pDur;
          g.gain.setValueAtTime(0.0001, at);
          g.gain.exponentialRampToValueAtTime(peak, at + 0.006);
          g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
          osc.connect(g);
          g.connect(master);
          osc.start(at);
          osc.stop(at + dur + 0.05);
        }
      }
    }

    /** A feather-light crystal tick: picking a cell. Barely there, it only confirms the tap. */
    const tick = () => emit([{ freq: 2093.0, gain: 0.03, dur: 0.05 }]);

    /** A crisp two-note crystal landing: a digit placed. Brighter and a touch louder than a tick. */
    const place = () => emit([
      { freq: 1568.0, gain: 0.07, dur: 0.15, partials: [[1, 1, 1], [2.01, 0.26, 0.6]] },
      { freq: 2349.3, gain: 0.05, dur: 0.12, at: 0.03 },
    ]);

    /** A soft, low breath as a digit (or candidate) is wiped away — the reverse of a landing. */
    const erase = () => emit([{ freq: 740.0, gain: 0.05, dur: 0.12, partials: [[1, 1, 1], [1.99, 0.2, 0.5]] }]);

    /** A muted, hollow "not quite" when a placement clashes. Quiet and low, never harsh or alarming. */
    const deny = () => emit([
      { freq: 185.0, gain: 0.05, dur: 0.2, partials: [[1, 1, 1], [2, 0.18, 0.5]] },
      { freq: 174.6, gain: 0.045, dur: 0.2 },
    ]);

    return {
      chime, tick, place, erase, deny,
      setMuted,
      isMuted,
      resume: () => ctx && ctx.state === 'suspended' && ctx.resume(),
    };
  })();

  /* ------------------------------------------------------------------ *
   * The growth performance.
   * ------------------------------------------------------------------ */

  /** The front-most layer for the light motes: lives ABOVE the digits and never takes a click. */
  function frontLayer(svg) {
    let g = svg.querySelector('.se-crystals-front');
    if (!g) {
      g = el('g', { class: 'se-crystals-front' });
      svg.appendChild(g);
    }
    return g;
  }

  /**
   * Play the win sequence. Returns a handle whose `stop()` cancels every pending timer and removes
   * every node the sequence added, so a tier switch or a restart leaves nothing behind.
   */
  function run(options) {
    const svg = options.svg;
    const layout = options.layout;
    const reduced = options.reduced != null ? options.reduced : prefersReduced();
    const onDone = options.onDone;

    const timers = [];
    const nodes = [];
    let stopped = false;

    const after = (ms, fn) => {
      timers.push(global.setTimeout(() => { if (!stopped) fn(); }, ms));
    };

    const finish = () => { if (!stopped && onDone) onDone(); };

    if (!svg || !layout) { finish(); return { stop() { stopped = true; timers.forEach(global.clearTimeout); } }; }

    const back = svg.querySelector('.se-crystals') || svg;
    const front = frontLayer(svg);

    const lift = el('g', { class: 'se-anim-lift' });
    const rot = el('g', { class: 'se-anim-rot' });
    lift.appendChild(rot);
    back.appendChild(lift);
    nodes.push(lift);

    // The centre crystal: a glow disc and a faceted core (a hexagon with a rotated inner facet),
    // scaling up from nothing. No spokes — the centre lights as a crystal, never as a wheel hub.
    const centre = el('g', { class: 'se-anim-centre' });
    centre.appendChild(el('circle', { class: 'se-anim-glow', cx: 0, cy: 0, r: 3.2 }));
    centre.appendChild(el('polygon', { class: 'se-anim-core', points: polyPoints(0.62, 6, -Math.PI / 2) }));
    centre.appendChild(el('polygon', { class: 'se-anim-facet', points: polyPoints(0.34, 6, -Math.PI / 2 + Math.PI / 6) }));
    rot.appendChild(centre);

    // The six real arms and every real twig as their own paths, masked on creation so nothing is
    // visible until its sweep runs (a path with no dash offset shows in full at once otherwise).
    const prep = (path) => {
      const len = path.getTotalLength();
      path.style.strokeDasharray = `${len}`;
      path.style.strokeDashoffset = reduced ? '0' : `${len}`;
    };
    const sweep = (path, delay, dur) => {
      if (reduced) return;
      after(delay, () => {
        path.style.transition = `stroke-dashoffset ${dur}ms cubic-bezier(.25,.7,.35,1)`;
        path.style.strokeDashoffset = '0';
      });
    };

    const armPaths = [];
    for (const arm of layout.arms || []) {
      const p = el('path', { class: 'se-anim-arm', d: pathOf(arm) });
      rot.appendChild(p);
      prep(p);
      armPaths.push(p);
    }
    const twigPaths = [];
    for (const twig of layout.twigs || []) {
      const p = el('path', { class: 'se-anim-twig', d: pathOf(twig) });
      rot.appendChild(p);
      prep(p);
      twigPaths.push(p);
    }

    Sound.chime();
    after(reduced ? 0 : 320, () => {
      armPaths.forEach((p, i) => sweep(p, reduced ? 0 : i * 70, 440));
    });
    after(reduced ? 0 : 900, () => {
      // Side twigs grow petal by petal, so the six fronds feather outward one after another instead
      // of the whole rim flashing at once.
      const perPetal = Math.max(1, Math.ceil(twigPaths.length / 6));
      twigPaths.forEach((p, i) => {
        const petal = Math.floor(i / perPetal);
        const within = i % perPetal;
        sweep(p, reduced ? 0 : petal * 42 + within * 14, 300);
      });
    });

    if (!reduced) {
      after(240, () => centre.classList.add('is-lit'));
      // Once the arms and twigs have frosted outward the whole flake FLOATS and tilts a few degrees;
      // it never spins flat, so the six-fold crystal stays a crystal.
      after(1650, () => lift.classList.add('is-float'));

      // Light motes: a bounded burst from the rim, each with its own direction and timing.
      after(1200, () => {
        const box = document.createElementNS(SVGNS, 'g');
        box.setAttribute('class', 'se-anim-motes');
        const count = 26;
        for (let i = 0; i < count; i += 1) {
          const a = (Math.PI * 2 * i) / count + Math.random() * 0.3;
          const r0 = 1.1 + Math.random() * 1.9;
          const dist = 0.5 + Math.random() * 1.0;
          const mote = el('circle', {
            class: 'se-anim-mote',
            cx: (Math.cos(a) * r0).toFixed(4),
            cy: (Math.sin(a) * r0).toFixed(4),
            r: (0.028 + Math.random() * 0.03).toFixed(4),
          });
          mote.style.setProperty('--dx', `${(Math.cos(a) * dist).toFixed(3)}`);
          mote.style.setProperty('--dy', `${(Math.sin(a) * dist).toFixed(3)}`);
          mote.style.animationDelay = `${(Math.random() * 320).toFixed(0)}ms`;
          mote.style.animationDuration = `${(900 + Math.random() * 700).toFixed(0)}ms`;
          box.appendChild(mote);
        }
        front.appendChild(box);
        nodes.push(box);
      });
    } else {
      centre.classList.add('is-lit');
    }

    after(reduced ? 120 : 3400, finish);

    return {
      stop() {
        stopped = true;
        timers.forEach(global.clearTimeout);
        nodes.forEach((n) => { if (n.parentNode) n.parentNode.removeChild(n); });
      },
    };
  }

  global.ShapeEchoAnim = { run, Sound, prefersReduced, frontLayer };
})(typeof window !== 'undefined' ? window : globalThis);
