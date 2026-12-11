// keyboard.js — full 88-key piano (A0–C8, matches a Yamaha P-45).
//
// Key states (no "wrong" state — there are no errors):
//   .target   — a key the current drill asks for (muted slate)
//   .playing  — any key held down (brass glow)
//   .match    — held AND asked for (bright brass glow)
//
// The view can be zoomed and panned. Zoom/pan and label settings persist in
// localStorage. A minimap shows the whole keyboard with the visible window,
// and edge tabs point at held notes that are off-screen.
//
// Label modes:
//   helper  — beginner default: target keys show note name + role (R 3 5 7 /
//             scale degree), held keys show their name, every C is marked
//   notes   — every key named (zoom permitting)
//   c       — C markers only
//   off     — nothing

const Keyboard = (() => {
  const LOW = 21, HIGH = 108;                    // A0 .. C8
  const W = 100, H = 480;                        // white key in SVG units
  const BW = 58, BH = H * 0.62;                  // black key
  const KEY_ASPECT = H / W;
  const WHITE_PCS = new Set([0, 2, 4, 5, 7, 9, 11]);
  const BLACK_NUDGE = { 1: -10, 3: 10, 6: -12, 8: 0, 10: 12 };   // real-piano offsets
  const SHARP = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
  const FLAT  = ['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
  const ns = 'http://www.w3.org/2000/svg';

  const LS_VIEW = 'kbd.view.v2', LS_LABELS = 'kbd.labels.v2';
  const PRESETS = [
    { id: '2oct', label: '2 oct', lo: 48, hi: 84 },   // C3–C6, around middle C
    { id: '4oct', label: '4 oct', lo: 36, hi: 96 },   // C2–C7
    { id: 'full', label: '88',    lo: 21, hi: 108 },
  ];
  const LABEL_MODES = [
    { id: 'helper', label: 'Helper' },
    { id: 'notes',  label: 'All notes' },
    { id: 'c',      label: 'C only' },
    { id: 'off',    label: 'Off' },
  ];

  const pcOf = m => ((m % 12) + 12) % 12;
  const isWhite = m => WHITE_PCS.has(pcOf(m));
  const octOf = m => Math.floor(m / 12) - 1;

  // White-key index (0 = A0) for each midi; black keys get a fractional x.
  const whiteIdx = new Map();
  { let i = 0; for (let m = LOW; m <= HIGH; m++) if (isWhite(m)) whiteIdx.set(m, i++); }
  const TOTAL_WHITES = whiteIdx.size;              // 52
  function keyX(m) {                               // left edge in units
    if (isWhite(m)) return whiteIdx.get(m) * W;
    return (whiteIdx.get(m - 1) + 1) * W - BW / 2 + (BLACK_NUDGE[pcOf(m)] || 0);
  }
  function keyCenter(m) { return keyX(m) + (isWhite(m) ? W : BW) / 2; }

  function load(key, fallback) {
    try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch (e) { return fallback; }
  }
  function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) {} }

  function el(tag, attrs = {}, parent) {
    const e = document.createElementNS(ns, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function create({ container, low = 48, high = 84, onPress, onRelease, maxHeight = 220, showLegend = true }) {
    const host = typeof container === 'string' ? document.querySelector(container) : container;
    if (!host) return null;
    host.innerHTML = '';

    // ── State ───────────────────────────────────────────────────────────
    const saved = load(LS_VIEW, null);
    let view = saved && saved.span ? saved : spanFor(low, high);   // { center, span } in white units
    let labelMode = load(LS_LABELS, 'helper');
    let flat = true;
    let sounding = new Map();
    let matchSet = new Set();
    let targets = new Map();           // midi -> role label ('R', '3', '♭7', '1'…)
    let targetNames = new Map();       // midi -> spelled name ('F♯') when the page knows it
    let shown = { ...view };           // animated view actually drawn
    let anim = null;

    // ── DOM ─────────────────────────────────────────────────────────────
    const root = document.createElement('div');
    root.className = 'kbd';
    root.innerHTML = `
      <div class="kbd-bar">
        <div class="kbd-caption" aria-live="polite"></div>
        <div class="kbd-tools">
          <label class="kbd-select-wrap" title="What to write on the keys">
            <span class="kbd-tool-label">Labels</span>
            <select class="kbd-select" aria-label="Key labels">
              ${LABEL_MODES.map(o => `<option value="${o.id}">${o.label}</option>`).join('')}
            </select>
          </label>
          <div class="kbd-group" role="group" aria-label="Move and zoom">
            <button class="kbd-btn" data-act="left" aria-label="Move one octave left" title="Octave left">‹</button>
            <button class="kbd-btn" data-act="out" aria-label="Zoom out" title="Zoom out">−</button>
            ${PRESETS.map(p => `<button class="kbd-btn kbd-preset" data-preset="${p.id}" title="Show ${p.label === '88' ? 'all 88 keys' : p.label + 'aves'}">${p.label}</button>`).join('')}
            <button class="kbd-btn" data-act="in" aria-label="Zoom in" title="Zoom in">+</button>
            <button class="kbd-btn" data-act="right" aria-label="Move one octave right" title="Octave right">›</button>
            <button class="kbd-btn" data-act="middle" title="Centre on middle C">Mid C</button>
          </div>
        </div>
      </div>
      <div class="kbd-stage">
        <button class="kbd-edge kbd-edge-l" hidden aria-label="Notes held to the left — show them"></button>
        <button class="kbd-edge kbd-edge-r" hidden aria-label="Notes held to the right — show them"></button>
      </div>
      <div class="kbd-map" title="Drag to move along the keyboard"></div>
      ${showLegend ? `
      <div class="kbd-legend">
        <span><i class="sw sw-target"></i>Play this</span>
        <span><i class="sw sw-playing"></i>You're playing</span>
        <span><i class="sw sw-match"></i>Right note</span>
        <span class="kbd-legend-tip">Numbers = the note's job in the chord: R root · 3 third · 5 fifth · 7 seventh</span>
      </div>` : ''}
    `;
    host.appendChild(root);

    const caption = root.querySelector('.kbd-caption');
    const stage = root.querySelector('.kbd-stage');
    const edgeL = root.querySelector('.kbd-edge-l');
    const edgeR = root.querySelector('.kbd-edge-r');
    const select = root.querySelector('.kbd-select');
    select.value = labelMode;

    // ── Main SVG ────────────────────────────────────────────────────────
    const svg = el('svg', { class: 'piano-svg', preserveAspectRatio: 'xMinYMin meet', role: 'img', 'aria-label': 'Piano keyboard' });
    const defs = el('defs', {}, svg);
    defs.innerHTML = `
      <linearGradient id="kbW" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#e9e5dc"/><stop offset="0.92" stop-color="#dcd7cc"/><stop offset="1" stop-color="#bdb7aa"/>
      </linearGradient>
      <linearGradient id="kbB" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#26272b"/><stop offset="0.85" stop-color="#1a1b1e"/><stop offset="1" stop-color="#3a3b40"/>
      </linearGradient>`;
    const gWhite = el('g', {}, svg), gBlack = el('g', {}, svg), gMark = el('g', { class: 'kb-marks' }, svg);
    stage.insertBefore(svg, edgeR);

    const keys = new Map();   // midi -> { rect, label, marker, markerText }
    for (let m = LOW; m <= HIGH; m++) {
      const white = isWhite(m);
      const x = keyX(m);
      const rect = el('rect', {
        class: `${white ? 'kb-white' : 'kb-black'} pc-${pcOf(m)}`,
        x, y: 0, width: white ? W : BW, height: white ? H : BH, rx: white ? 6 : 4,
      }, white ? gWhite : gBlack);
      rect.dataset.midi = m;
      bindPointer(rect, m);
      const label = el('text', {
        class: `kb-label ${white ? 'on-white' : 'on-black'}${m === 60 ? ' mid-c' : ''}`,
        x: x + (white ? W : BW) / 2, y: white ? H - 26 : BH - 22, 'text-anchor': 'middle',
      }, gMark);
      const marker = el('g', { class: 'kb-marker', transform: `translate(${x + (white ? W : BW) / 2},${white ? H - 118 : BH - 92})` }, gMark);
      el('circle', { r: white ? 34 : 26 }, marker);
      const markerText = el('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central' }, marker);
      keys.set(m, { rect, label, marker, markerText, white });
    }

    // ── Minimap ─────────────────────────────────────────────────────────
    const mapHost = root.querySelector('.kbd-map');
    const map = el('svg', { viewBox: `0 0 ${TOTAL_WHITES * W} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    const mapKeys = new Map();
    for (let m = LOW; m <= HIGH; m++) {
      const white = isWhite(m);
      mapKeys.set(m, el('rect', { class: white ? 'mk-white' : 'mk-black', x: keyX(m), y: 0, width: white ? W : BW, height: white ? H : BH }, null));
    }
    for (const [m, r] of mapKeys) if (isWhite(m)) map.appendChild(r);
    for (const [m, r] of mapKeys) if (!isWhite(m)) map.appendChild(r);
    const mapWin = el('rect', { class: 'mk-window', y: 4, height: H - 8, rx: 30 }, map);
    mapHost.appendChild(map);

    // ── Pointer: keys ───────────────────────────────────────────────────
    function bindPointer(rect, midi) {
      let down = false;
      rect.addEventListener('pointerdown', e => {
        e.preventDefault(); down = true;
        rect.setPointerCapture(e.pointerId);
        onPress && onPress(midi);
      });
      const release = () => { if (down) { down = false; onRelease && onRelease(midi); } };
      rect.addEventListener('pointerup', release);
      rect.addEventListener('pointercancel', release);
      rect.addEventListener('pointerleave', release);
    }

    // ── Pointer: minimap drag ───────────────────────────────────────────
    let dragging = false;
    function mapTo(e) {
      const r = mapHost.getBoundingClientRect();
      const frac = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      setView({ center: frac * TOTAL_WHITES, span: view.span }, false);
    }
    mapHost.addEventListener('pointerdown', e => { dragging = true; mapHost.setPointerCapture(e.pointerId); mapTo(e); });
    mapHost.addEventListener('pointermove', e => { if (dragging) mapTo(e); });
    mapHost.addEventListener('pointerup', () => { dragging = false; persist(); });
    mapHost.addEventListener('pointercancel', () => { dragging = false; });

    // Shift+wheel or horizontal swipe pans, ctrl/pinch zooms
    stage.addEventListener('wheel', e => {
      if (e.ctrlKey) {
        e.preventDefault();
        setView({ center: view.center, span: view.span * (e.deltaY > 0 ? 1.12 : 1 / 1.12) }, false);
        persistSoon();
      } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
        e.preventDefault();
        const d = (e.shiftKey ? e.deltaY : e.deltaX) / 40;
        setView({ center: view.center + d, span: view.span }, false);
        persistSoon();
      }
    }, { passive: false });

    // ── Toolbar ─────────────────────────────────────────────────────────
    root.querySelector('.kbd-tools').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.preset) {
        const p = PRESETS.find(p => p.id === b.dataset.preset);
        const sp = spanFor(p.lo, p.hi);
        // Keep the view around where the player is unless going full-width
        setView(p.id === 'full' ? sp : { center: p.id === '2oct' && Math.abs(view.center - sp.center) > 14 ? sp.center : view.center, span: sp.span });
      }
      const a = b.dataset.act;
      if (a === 'left')   setView({ center: view.center - 7, span: view.span });
      if (a === 'right')  setView({ center: view.center + 7, span: view.span });
      if (a === 'in')     setView({ center: view.center, span: view.span / 1.3 });
      if (a === 'out')    setView({ center: view.center, span: view.span * 1.3 });
      if (a === 'middle') setView({ center: whiteIdx.get(60) + 0.5, span: view.span });
      persist();
    });
    select.addEventListener('change', () => { labelMode = select.value; save(LS_LABELS, labelMode); paintLabels(); });
    edgeL.addEventListener('click', () => revealHeld(-1));
    edgeR.addEventListener('click', () => revealHeld(1));

    // ── View maths ──────────────────────────────────────────────────────
    function spanFor(lo, hi) {
      const a = whiteIdx.get(isWhite(lo) ? lo : lo - 1), b = whiteIdx.get(isWhite(hi) ? hi : hi + 1);
      return { center: (a + b + 1) / 2, span: b - a + 1 };
    }
    function clampView(v) {
      const span = Math.min(TOTAL_WHITES, Math.max(7, v.span));
      const center = Math.min(TOTAL_WHITES - span / 2, Math.max(span / 2, v.center));
      return { center, span };
    }
    // The stage keeps real key proportions: height follows key width, capped
    // at maxHeight; when capped, more keys fill the remaining width.
    function layout(v) {
      const cw = stage.clientWidth || 800;
      const cap = typeof maxHeight === 'function' ? maxHeight() : maxHeight;
      let keyPx = cw / v.span;
      let h = keyPx * KEY_ASPECT;
      let span = v.span;
      if (h > cap) { h = cap; keyPx = h / KEY_ASPECT; span = Math.min(TOTAL_WHITES, cw / keyPx); keyPx = cw / span; h = Math.min(cap, keyPx * KEY_ASPECT); }
      const c = clampView({ center: v.center, span });
      return { h, keyPx, x0: (c.center - c.span / 2) * W, wUnits: c.span * W, span: c.span };
    }

    function setView(v, animate = true) {
      view = clampView(v);
      paintPresets();
      if (!animate) { shown = { ...view }; draw(); return; }
      const from = { ...shown }, to = { ...view }, t0 = performance.now();
      cancelAnimationFrame(anim);
      const step = now => {
        const t = Math.min(1, (now - t0) / 220), e = 1 - Math.pow(1 - t, 3);
        shown = { center: from.center + (to.center - from.center) * e, span: from.span + (to.span - from.span) * e };
        draw();
        if (t < 1) anim = requestAnimationFrame(step);
      };
      anim = requestAnimationFrame(step);
    }
    let persistT = null;
    function persist() { save(LS_VIEW, view); }
    function persistSoon() { clearTimeout(persistT); persistT = setTimeout(persist, 250); }

    let lastKeyPx = 0;
    function draw() {
      const L = layout(shown);
      svg.setAttribute('viewBox', `${L.x0} 0 ${L.wUnits} ${H}`);
      stage.style.height = `${Math.round(L.h)}px`;
      mapWin.setAttribute('x', L.x0 + 4);
      mapWin.setAttribute('width', Math.max(0, L.wUnits - 8));
      mapHost.classList.toggle('is-full', L.span >= TOTAL_WHITES - 0.5);
      if (Math.abs(L.keyPx - lastKeyPx) > 0.5) { lastKeyPx = L.keyPx; paintLabels(); }
      paintEdges(L);
    }
    function paintPresets() {
      root.querySelectorAll('.kbd-preset').forEach(b => {
        const p = PRESETS.find(p => p.id === b.dataset.preset);
        b.classList.toggle('active', Math.abs(spanFor(p.lo, p.hi).span - view.span) < 0.6);
      });
    }

    // ── Labels ──────────────────────────────────────────────────────────
    function noteName(m, withOct = true) {
      return (targetNames.get(m) || (flat ? FLAT : SHARP)[pcOf(m)]) + (withOct ? octOf(m) : '');
    }
    function paintLabels() {
      // Sizes are set in screen px then converted to SVG units, so text stays
      // readable at any zoom; labels that can't fit are hidden.
      const u = 1 / Math.max(lastKeyPx / W, 0.0001);      // units per px
      const fs = px => `${(px * u).toFixed(1)}px`;
      const roomy = lastKeyPx >= 26, tight = lastKeyPx >= 14;
      gMark.style.setProperty('--kb-fs', fs(Math.min(13, lastKeyPx * 0.42)));
      gMark.style.setProperty('--kb-fs-mark', fs(Math.min(14, lastKeyPx * 0.5)));

      for (const [m, k] of keys) {
        const held = sounding.has(m);
        const role = targets.get(m);
        const isC = pcOf(m) === 0;
        let text = '';
        if (labelMode === 'notes')  text = (roomy || (tight && k.white)) ? noteName(m, k.white || roomy) : (isC ? noteName(m) : '');
        if (labelMode === 'c')      text = isC && tight ? noteName(m) : '';
        if (labelMode === 'helper') {
          if (held || role != null) text = tight ? noteName(m, k.white || roomy) : '';
          else if (isC) text = tight ? noteName(m) : '';
        }
        k.label.textContent = text;
        k.label.classList.toggle('lit', held || role != null);

        const showMarker = role != null && labelMode !== 'off' && lastKeyPx >= 12;
        k.marker.classList.toggle('on', showMarker);
        k.marker.classList.toggle('hit', showMarker && held);
        k.markerText.textContent = showMarker && labelMode !== 'c' ? role : '';
      }
    }

    function paintEdges(L) {
      const lo = L.x0, hi = L.x0 + L.wUnits;
      let left = 0, right = 0;
      for (const m of sounding.keys()) {
        const c = keyCenter(m);
        if (c < lo) left++; else if (c > hi) right++;
      }
      edgeL.hidden = !left; edgeR.hidden = !right;
      edgeL.textContent = `‹ ${left}`; edgeR.textContent = `${right} ›`;
    }
    function revealHeld(dir) {
      const xs = [...sounding.keys()].map(keyCenter);
      if (!xs.length) return;
      const tgt = dir < 0 ? Math.min(...xs) : Math.max(...xs);
      setView({ center: tgt / W + (dir < 0 ? view.span / 2 - 1.5 : -view.span / 2 + 1.5), span: view.span });
      persist();
    }
    // Keep target notes on screen (beginner: never hunt for the prompt)
    function follow(midis) {
      if (!midis.length) return;
      const L = layout(view);
      const lo = Math.min(...midis.map(keyX)) / W, hi = Math.max(...midis.map(m => keyX(m) + W)) / W;
      const vLo = L.x0 / W, vHi = vLo + L.span;
      if (lo >= vLo + 0.3 && hi <= vHi - 0.3) return;
      const need = Math.max(view.span, hi - lo + 3);
      setView({ center: (lo + hi) / 2, span: need });
    }

    function paintKeys() {
      for (const [m, k] of keys) {
        const held = sounding.has(m), tgt = targets.has(m);
        k.rect.classList.toggle('playing', held);
        k.rect.classList.toggle('target', tgt && !held);
        k.rect.classList.toggle('match', matchSet.has(m) || (held && tgt));
        const mk = mapKeys.get(m);
        mk.classList.toggle('on', held);
        mk.classList.toggle('tgt', tgt);
      }
    }

    // ── Resize ──────────────────────────────────────────────────────────
    const ro = new ResizeObserver(() => draw());
    ro.observe(stage);
    paintPresets();
    requestAnimationFrame(draw);

    // ── API ─────────────────────────────────────────────────────────────
    return {
      // sounding: Map<midi, velocity>
      setPlaying(s) {
        sounding = s instanceof Map ? s : new Map([...s].map(m => [m, 1]));
        paintKeys(); paintLabels(); paintEdges(layout(shown));
      },
      // Notes that match the drill prompt (kept for existing pages)
      setMatch(set) { matchSet = set; paintKeys(); },
      // targets: Array<{ midi, role }> or Array<midi>. Pans to show them.
      setTargets(list = [], { follow: doFollow = true } = {}) {
        targets = new Map(list.map(t => typeof t === 'number' ? [t, ''] : [t.midi, t.role ?? '']));
        targetNames = new Map(list.filter(t => typeof t === 'object' && t.name).map(t => [t.midi, t.name]));
        paintKeys(); paintLabels();
        if (doFollow) follow([...targets.keys()]);
      },
      // A plain-language line above the keys, e.g. "Play Dm7 — D F A C"
      setCaption(html) { caption.innerHTML = html || ''; },
      // What the numbers on the markers mean, in the legend line
      setHint(text) { const t = root.querySelector('.kbd-legend-tip'); if (t) t.textContent = text; },
      setSpelling(useFlats) { flat = !!useFlats; paintLabels(); },
      focusRange(lo, hi) { setView(spanFor(lo, hi)); },
      clear() { sounding = new Map(); matchSet = new Set(); targets = new Map(); targetNames = new Map(); paintKeys(); paintLabels(); },
      destroy() { ro.disconnect(); cancelAnimationFrame(anim); },
      noteName,
    };
  }

  // Role label for an interval above a chord root (R 3 5 7 language)
  function chordRole(semis) {
    return ({ 0: 'R', 1: '♭9', 2: '9', 3: '♭3', 4: '3', 5: '11', 6: '♭5', 7: '5', 8: '♯5', 9: '6', 10: '♭7', 11: '7' })[((semis % 12) + 12) % 12];
  }
  // Keys that are written with flats
  const FLAT_KEYS = new Set([5, 10, 3, 8, 1, 6]);
  function keyUsesFlats(tonicPc, minor = false) {
    const major = minor ? (tonicPc + 3) % 12 : tonicPc;
    return FLAT_KEYS.has(major);
  }

  // Letter-correct spelling: root pitch class + how it's named, then each note
  // by semitones and letter steps (3rd = 2 letters up, 7th = 6…), so F major
  // shows B♭ and D major shows F♯ — never the wrong enharmonic.
  const LETTERS = 'CDEFGAB', NAT = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function rootName(pc, useFlats) { return (useFlats ? FLAT : SHARP)[((pc % 12) + 12) % 12]; }
  function spell(root, semis, letterSteps) {
    const L = LETTERS[(LETTERS.indexOf(root[0]) + letterSteps) % 7];
    const rootPc = (NAT[root[0]] + (root.includes('♯') ? 1 : 0) - (root.includes('♭') ? 1 : 0) + 12) % 12;
    let d = ((rootPc + semis - NAT[L]) % 12 + 12) % 12;
    if (d > 6) d -= 12;
    return L + (d > 0 ? '♯'.repeat(d) : '♭'.repeat(-d));
  }
  const ROLE_LETTERS = { 'R': 0, '♭9': 1, '9': 1, '♭3': 2, '3': 2, '11': 3, '♭5': 4, '5': 4, '♯5': 4, '6': 5, '♭7': 6, '7': 6 };
  // Build target entries for a voiced chord: [{ midi, role, name }]
  // If the requested spelling needs double flats/sharps or C♭/F♭/E♯/B♯, the
  // other spelling is used instead (D♭m7 becomes C♯m7: C♯ E G♯ B).
  const awkward = list => list.filter(t => /♭♭|♯♯|^(C♭|F♭|E♯|B♯)$/.test(t.name)).length;
  function chordTargets(midis, rootPc, useFlats) {
    const a = chordTargetsAs(midis, rootPc, useFlats);
    if (!awkward(a)) return a;
    const b = chordTargetsAs(midis, rootPc, !useFlats);
    return awkward(b) < awkward(a) ? b : a;
  }
  function chordTargetsAs(midis, rootPc, useFlats) {
    const root = rootName(rootPc, useFlats);
    return midis.map(m => {
      const semis = ((m - rootPc) % 12 + 12) % 12;
      const role = chordRole(semis);
      return { midi: m, role, name: spell(root, semis, ROLE_LETTERS[role]) };
    });
  }
  // Scale degrees 1..7 (8th note back to 1)
  function scaleTargets(midis, useFlats) {
    const root = rootName(midis[0], useFlats);
    return midis.map((m, i) => ({ midi: m, role: String((i % 7) + 1), name: spell(root, m - midis[0], i % 7) }));
  }

  // Caption HTML: "Play Dm7 — D F A C"
  function playCaption(name, targetsList, extra = '') {
    const notes = [...targetsList].sort((a, b) => a.midi - b.midi).map(t => t.name).join(' · ');
    return `Play <b>${name}</b> <span class="notes">${notes}</span>${extra ? ` <span class="step">${extra}</span>` : ''}`;
  }

  return { create, chordRole, keyUsesFlats, rootName, spell, chordTargets, scaleTargets, playCaption };
})();

if (typeof window !== 'undefined') window.Keyboard = Keyboard;
