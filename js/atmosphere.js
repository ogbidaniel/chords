// atmosphere.js — the room's light. A canvas behind the whole app that turns
// playing into colour.
//
// Colour model
//   • Every pitch class has a hue, laid out around the circle of fifths, so
//     notes that sound close look close.
//   • The detected chord sets a temperature that every hue leans toward:
//       major → warm gold/amber   minor → cool blue/teal
//       dominant → hot orange/magenta   half-dim/dim → violet
//   • Held notes blend additively ('lighter'), so a chord is a mix of its notes.
//
// Layers (back to front)
//   wash      — a dark mood tint that slowly follows the chord temperature
//   glows     — one soft light per sounding note, placed where the key sits on
//               the 88, higher notes drawn higher
//   ribbons   — curves joining notes played in quick succession (runs, lines)
//   sparks    — particles thrown up by each attack; velocity = count & speed
//   blooms    — rings that open when the harmony changes; richer chords open
//               more of them
//   embers    — a few slow motes so a silent room still breathes
//
// Intensity follows the player: louder, faster and wider playing feeds more
// sparks, longer trails and brighter blooms. A quiet practice loop stays calm;
// a full run up the keyboard lights the room.

const Atmosphere = (() => {
  const COF = [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5];
  const PC_HUE = Array.from({ length: 12 }, (_, pc) => COF.indexOf(pc) * 30);
  const MOODS = {
    major:    { hue: 38,  sat: 82, name: 'warm' },
    dominant: { hue: 14,  sat: 88, name: 'hot' },
    minor:    { hue: 212, sat: 70, name: 'cool' },
    halfdim:  { hue: 262, sat: 46, name: 'dusky' },
    dim:      { hue: 280, sat: 36, name: 'shadowed' },
    sus:      { hue: 168, sat: 60, name: 'open' },
    none:     { hue: 36,  sat: 30, name: 'still' },
  };
  const reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Two layers: `glow` is redrawn from scratch every frame (lights that must
  // not pile up); `trail` fades slowly so sparks and ribbons leave streaks.
  let canvas, ctx, tcanvas, tctx, W = 0, H = 0, dpr = 1, rafId = null, last = 0;
  const notes = new Map();      // midi -> glow { x, y, vel, a, target, born }
  const sparks = [];
  const blooms = [];
  const trail = [];             // recent note-ons for ribbons
  const embers = [];
  const listeners = new Set();
  let mood = { ...MOODS.none, chord: '' };
  let moodHue = MOODS.none.hue, moodSat = MOODS.none.sat, warmth = 0;
  let intensity = 0;            // 0..1, follows the player
  let lastChordKey = '';

  // ── helpers ──────────────────────────────────────────────────────────
  const lerpHue = (a, b, t) => { let d = ((b - a + 540) % 360) - 180; return (a + d * t + 360) % 360; };
  function noteHue(midi) { return lerpHue(PC_HUE[midi % 12], moodHue, 0.72); }
  function hsla(h, s, l, a) { return `hsla(${h.toFixed(1)},${s.toFixed(0)}%,${l.toFixed(0)}%,${a.toFixed(3)})`; }
  function xOf(midi) { return ((midi - 21) / 87) * W * 0.9 + W * 0.05; }
  function yOf(midi) { return H * (0.82 - ((midi - 21) / 87) * 0.52); }

  function classify(det) {
    if (!det) return 'none';
    const t = det.type;
    if (t === 'maj7' || t === 'maj' || t === 'aug') return 'major';
    if (t === '7') return 'dominant';
    if (t === 'm7' || t === 'm') return 'minor';
    if (t === 'm7b5') return 'halfdim';
    if (t === 'dim7' || t === 'dim') return 'dim';
    return 'none';
  }
  function isSus(pcs) {
    // root + 4th + 5th with no 3rd anywhere
    for (const r of pcs) {
      if (pcs.has((r + 5) % 12) && pcs.has((r + 7) % 12) && !pcs.has((r + 3) % 12) && !pcs.has((r + 4) % 12)) return true;
    }
    return false;
  }

  // ── sizing ───────────────────────────────────────────────────────────
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth; H = window.innerHeight;
    for (const [c, x] of [[canvas, ctx], [tcanvas, tctx]]) {
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      c.style.width = W + 'px'; c.style.height = H + 'px';
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    for (const [m, g] of notes) { g.x = xOf(m); g.y = yOf(m); }
    if (!embers.length) for (let i = 0; i < 26; i++) embers.push(newEmber(true));
  }
  function newEmber(anywhere) {
    return { x: Math.random() * W, y: anywhere ? Math.random() * H : H + 10, vy: -(0.08 + Math.random() * 0.22), r: 0.6 + Math.random() * 1.6, a: 0.05 + Math.random() * 0.12, ph: Math.random() * 6.28 };
  }

  // ── frame ────────────────────────────────────────────────────────────
  function frame(now) {
    const dt = Math.min(50, now - (last || now)) / 16.67; last = now;

    // Intensity: decays, fed by note-ons
    intensity *= Math.pow(0.985, dt);
    moodHue = lerpHue(moodHue, MOODS[mood.kind || 'none'].hue, 0.08 * dt);
    moodSat += (MOODS[mood.kind || 'none'].sat - moodSat) * 0.08 * dt;
    warmth += ((notes.size ? 1 : 0) - warmth) * 0.02 * dt;

    // Glow layer: repaint from scratch
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = hsla(moodHue, moodSat * 0.3, 4 + warmth * 2, 1);
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';

    // Trail layer: fade toward transparent. Faster play = longer trails.
    tctx.globalCompositeOperation = 'destination-out';
    tctx.fillStyle = `rgba(0,0,0,${(0.14 - intensity * 0.08).toFixed(3)})`;
    tctx.fillRect(0, 0, W, H);
    tctx.globalCompositeOperation = 'lighter';

    // Mood wash: two broad lights that drift, tinted by the chord
    const t = now / 1000;
    const washA = 0.035 + warmth * 0.06 + intensity * 0.06;
    drawGlow(W * (0.3 + Math.sin(t * 0.07) * 0.12), H * (0.42 + Math.cos(t * 0.05) * 0.1), Math.max(W, H) * 0.7, moodHue, moodSat * 0.8, 42, washA);
    drawGlow(W * (0.72 + Math.cos(t * 0.06) * 0.1), H * (0.62 + Math.sin(t * 0.08) * 0.08), Math.max(W, H) * 0.55, lerpHue(moodHue, moodHue + 40, 1), moodSat * 0.7, 40, washA * 0.8);

    // Embers
    for (const e of embers) {
      e.y += e.vy * dt * (1 + intensity * 2); e.x += Math.sin(t * 0.6 + e.ph) * 0.15 * dt;
      if (e.y < -10) Object.assign(e, newEmber(false));
      ctx.fillStyle = hsla(moodHue, moodSat, 62, e.a * (0.5 + warmth * 0.5));
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, 6.283); ctx.fill();
    }

    // Note glows — share the light so big chords don't wash out to white
    const share = 1 / Math.sqrt(Math.max(1, notes.size));
    for (const [m, g] of notes) {
      g.a += (g.target - g.a) * (g.target > g.a ? 0.25 : 0.035) * dt;
      if (g.target === 0 && g.a < 0.01) { notes.delete(m); continue; }
      const breathe = 1 + Math.sin(t * 2 + m) * 0.05;
      const r = (90 + g.vel * 1.6) * breathe * (m < 48 ? 1.8 : 1);
      const a = g.a * share;
      drawGlow(g.x, g.y, r * 2.4, noteHue(m), moodSat, 42, a * 0.11);
      drawGlow(g.x, g.y, r, noteHue(m), moodSat, 52, a * 0.24);
      drawGlow(g.x, g.y, r * 0.16, noteHue(m), moodSat * 0.6, 80, a * 0.4);
      if (m < 48) drawGlow(g.x, H * 1.02, W * 0.45, noteHue(m), moodSat, 36, a * 0.07);   // bass swell
    }

    // Ribbons between successive notes
    if (!reduceMotion) {
      for (let i = trail.length - 1; i > 0; i--) {
        const a = trail[i], b = trail[i - 1];
        const age = (now - a.t) / 1000;
        if (age > 1.6) continue;
        if (a.t - b.t > 450) continue;
        const al = (1 - age / 1.6) * 0.35 * (0.4 + a.vel / 127);
        const mx = (a.x + b.x) / 2, my = Math.min(a.y, b.y) - 40 - Math.abs(a.x - b.x) * 0.15;
        tctx.strokeStyle = hsla(lerpHue(noteHue(a.m), noteHue(b.m), 0.5), moodSat, 60, al * 0.5);
        tctx.lineWidth = 1 + a.vel / 60;
        tctx.beginPath(); tctx.moveTo(b.x, b.y); tctx.quadraticCurveTo(mx, my, a.x, a.y); tctx.stroke();
      }
      while (trail.length && now - trail[0].t > 2000) trail.shift();
    }

    // Sparks
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.life -= dt / 60;
      if (p.life <= 0) { sparks.splice(i, 1); continue; }
      p.vx += Math.sin(p.y * 0.012 + t + p.ph) * 0.02 * dt;      // gentle curl
      p.vy -= 0.006 * dt;                                         // lift
      p.vx *= 0.992; p.vy *= 0.992;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const al = Math.min(1, p.life / p.max) * p.a;
      tctx.fillStyle = hsla(p.h, moodSat, 64, al * 0.8);
      tctx.beginPath(); tctx.arc(p.x, p.y, p.r * (0.6 + p.life / p.max * 0.6), 0, 6.283); tctx.fill();
    }

    // Blooms
    for (let i = blooms.length - 1; i >= 0; i--) {
      const b = blooms[i];
      b.r += b.speed * dt; b.a *= Math.pow(0.965, dt);
      if (b.a < 0.01) { blooms.splice(i, 1); continue; }
      ctx.strokeStyle = hsla(b.h, moodSat, 62, b.a * 0.6);
      ctx.lineWidth = b.w;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.283); ctx.stroke();
      drawGlow(b.x, b.y, b.r * 0.9, b.h, moodSat, 45, b.a * 0.06);
    }

    ctx.globalCompositeOperation = 'source-over';
    tctx.globalCompositeOperation = 'source-over';
    rafId = requestAnimationFrame(frame);
  }

  function drawGlow(x, y, r, h, s, l, a) {
    if (a < 0.003 || r < 1) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, hsla(h, s, l, a));
    g.addColorStop(0.35, hsla(h, s, l, a * 0.45));
    g.addColorStop(1, hsla(h, s, l, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // ── MIDI ─────────────────────────────────────────────────────────────
  function onNoteOn(midi, vel) {
    const v = vel || 80;
    intensity = Math.min(1, intensity + 0.035 + v / 1800);
    const g = notes.get(midi) || { x: xOf(midi), y: yOf(midi) };
    g.vel = v; g.a = Math.max(g.a || 0, 0.4 + v / 300); g.target = 0.55 + v / 400;
    notes.set(midi, g);
    trail.push({ m: midi, x: g.x, y: g.y, vel: v, t: performance.now() });
    if (reduceMotion) return;
    const n = Math.round(4 + v / 9 + intensity * 14);
    const h = lerpHue(PC_HUE[midi % 12], MOODS[mood.kind || 'none'].hue, 0.72);
    for (let i = 0; i < n && sparks.length < 900; i++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * (1.2 + intensity);
      const sp = (0.6 + Math.random() * 2.2) * (0.5 + v / 127);
      const life = 1.2 + Math.random() * 2.2;
      sparks.push({ x: g.x + (Math.random() - 0.5) * 20, y: g.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        r: 0.8 + Math.random() * 2.2 * (v / 100), a: 0.35 + v / 300, h: (h + (Math.random() - 0.5) * 24 + 360) % 360,
        life, max: life, ph: Math.random() * 6.28 });
    }
  }

  function onChange(sounding) {
    for (const [m, g] of notes) if (!sounding.has(m)) g.target = 0;
    for (const [m, v] of sounding) {
      if (!notes.has(m)) notes.set(m, { x: xOf(m), y: yOf(m), vel: v, a: 0, target: 0.5 });
      else notes.get(m).target = 0.55 + (notes.get(m).vel || 80) / 400;
    }
    // Mood from harmony
    const pcs = new Set([...sounding.keys()].map(m => m % 12));
    let kind = 'none', chord = '';
    if (sounding.size >= 2) {
      const det = Theory.detectChord(sounding);
      kind = isSus(pcs) && (!det || classify(det) === 'none') ? 'sus' : classify(det);
      chord = det ? Theory.chordName(det) : '';
    }
    if (sounding.size === 0) { mood = { ...MOODS[mood.kind || 'none'], kind: mood.kind, chord: '' }; emit(); return; }
    mood = { ...MOODS[kind], kind, chord };
    // Harmony changed → bloom
    const key = chord || [...pcs].sort().join('.');
    if (sounding.size >= 3 && key !== lastChordKey && !reduceMotion) {
      const xs = [...sounding.keys()].map(xOf), ys = [...sounding.keys()].map(yOf);
      const cx = xs.reduce((a, b) => a + b, 0) / xs.length, cy = ys.reduce((a, b) => a + b, 0) / ys.length;
      const rich = Math.min(5, pcs.size - 1);
      for (let i = 0; i < rich; i++) {
        blooms.push({ x: cx, y: cy, r: 20 + i * 26, speed: 2.2 + i * 0.6 + intensity * 2, a: 0.32 - i * 0.04, w: 2 - i * 0.25,
          h: (MOODS[kind].hue + i * 18) % 360 });
      }
      intensity = Math.min(1, intensity + 0.05 * rich);
    }
    lastChordKey = key;
    emit();
  }

  function emit() { listeners.forEach(fn => { try { fn(getMood()); } catch (e) {} }); }
  function getMood() {
    const md = MOODS[mood.kind || 'none'];
    return { kind: mood.kind || 'none', name: mood.name, chord: mood.chord, color: hsla(md.hue, md.sat, 66, 1), hue: md.hue, intensity };
  }

  // A burst for milestones and loops — warm gold, from a point on screen
  function celebrate(x = W / 2, y = H / 2, big = false) {
    if (reduceMotion) return;
    const n = big ? 160 : 50;
    for (let i = 0; i < n && sparks.length < 1100; i++) {
      const ang = Math.random() * 6.283, sp = 1 + Math.random() * (big ? 6 : 3.5), life = 1 + Math.random() * 2;
      sparks.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 1, r: 1 + Math.random() * 2.4, a: 0.7,
        h: 30 + Math.random() * 30, life, max: life, ph: Math.random() * 6.28 });
    }
    for (let i = 0; i < (big ? 4 : 2); i++) blooms.push({ x, y, r: 10 + i * 30, speed: 3 + i, a: 0.4, w: 2, h: 40 });
  }

  // ── lifecycle ────────────────────────────────────────────────────────
  function start() {
    const mk = () => {
      const c = document.createElement('canvas');
      c.setAttribute('aria-hidden', 'true');
      c.className = 'atmosphere-canvas';
      c.style.cssText = 'position:fixed;top:0;left:0;pointer-events:none;z-index:0;display:block;';
      return c;
    };
    canvas = mk(); tcanvas = mk();
    document.body.insertBefore(tcanvas, document.body.firstChild);
    document.body.insertBefore(canvas, document.body.firstChild);
    ctx = canvas.getContext('2d', { alpha: false });
    tctx = tcanvas.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
    MIDI.on('noteOn', onNoteOn);
    MIDI.on('change', onChange);
    rafId = requestAnimationFrame(frame);
  }
  function stop() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    window.removeEventListener('resize', resize);
    for (const c of [canvas, tcanvas]) if (c && c.parentNode) c.parentNode.removeChild(c);
  }

  return { start, stop, celebrate, getMood, onMood: fn => listeners.add(fn) };
})();

if (typeof window !== 'undefined') window.Atmosphere = Atmosphere;
