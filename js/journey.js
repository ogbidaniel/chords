// journey.js — PianoPig's learning path as phases → milestones, plus progress.
//
// Path (from PianoPig's "chord journey"):
//   1 Foundations      major triads → minor triads → both together
//   2 Inversions       triad inversions, then voice-led I–IV–V–I
//   3 Seventh chords   maj7, m7, dom7, then ii–V–I
//   4 7th inversions   all inversions, then voice-led ii–V–I
//   5 Extensions       9ths, rootless voicings, sus chords
//   6 Integration      melody on top + voicings across the keyboard (preview)
//
// A milestone = a short chord loop played in all 12 keys, a few clean loops
// per key. Credit per milestone is capped per day (about 4 keys' worth), so
// each milestone spreads over ~3 days. That spacing is the point: by the time
// a phase is done, it has been practised on enough separate days to stick.
//
// Nothing is locked and nothing is ever marked wrong. Matching only COUNTS
// clean loops; playing anything else simply doesn't count.

const Journey = (() => {
  // Keys in practice order: around the circle in 4ths (as on the print pack)
  const KEY_ORDER = [0, 5, 10, 3, 8, 1, 6, 11, 4, 9, 2, 7];
  const KEYS_PER_DAY = 4;

  // Chord shapes: intervals above the root. `optional` notes may be left out.
  const SHAPES = {
    maj:    { label: '',      iv: [0, 4, 7],          quality: 'major' },
    m:      { label: 'm',     iv: [0, 3, 7],          quality: 'minor' },
    maj7:   { label: 'maj7',  iv: [0, 4, 7, 11],      quality: 'major' },
    m7:     { label: 'm7',    iv: [0, 3, 7, 10],      quality: 'minor' },
    '7':    { label: '7',     iv: [0, 4, 7, 10],      quality: 'dominant' },
    maj9:   { label: 'maj9',  iv: [0, 4, 7, 11, 14],  quality: 'major',    optional: [7] },
    m9:     { label: 'm9',    iv: [0, 3, 7, 10, 14],  quality: 'minor',    optional: [7] },
    '9':    { label: '9',     iv: [0, 4, 7, 10, 14],  quality: 'dominant', optional: [7] },
    '7sus4':{ label: '7sus4', iv: [0, 5, 7, 10],      quality: 'sus' },
  };
  const INV_NAMES = ['root position', '1st inversion', '2nd inversion', '3rd inversion'];

  // s(degree above the key's tonic, shape, inversion|null, extra)
  const s = (d, t, inv = null, extra = {}) => ({ d, t, inv, ...extra });

  const PHASES = [
    {
      id: 1, title: 'Foundations', video: '0:19',
      goal: 'Find any major or minor triad in all 12 keys without looking it up.',
      milestones: [
        { id: 'maj-triads', title: 'Major triads', reps: 3, steps: [s(0, 'maj')],
          how: 'Root, then up 4 half steps, then up 3 more. Any order, any octave.' },
        { id: 'min-triads', title: 'Minor triads', reps: 3, steps: [s(0, 'm')],
          how: 'Same as major, but the middle note drops a half step: up 3, then up 4.' },
        { id: 'maj-min-mix', title: 'Major + minor together', reps: 2,
          steps: [s(0, 'maj'), s(9, 'm'), s(5, 'maj'), s(7, 'maj')],
          how: 'I – vi – IV – V. The pop loop: three major chords and one minor.' },
      ],
    },
    {
      id: 2, title: 'Inversions', video: '1:04',
      goal: 'Play every triad three ways and move between chords without jumping.',
      milestones: [
        { id: 'maj-inv', title: 'Major triad inversions', reps: 2,
          steps: [s(0, 'maj', 0), s(0, 'maj', 1), s(0, 'maj', 2)],
          how: 'Same three notes; only the lowest note changes. Root, then 3rd, then 5th on the bottom.' },
        { id: 'min-inv', title: 'Minor triad inversions', reps: 2,
          steps: [s(0, 'm', 0), s(0, 'm', 1), s(0, 'm', 2)],
          how: 'Root, then ♭3, then 5th on the bottom.' },
        { id: 'triad-lead', title: 'Voice-led I – IV – V – I', reps: 2,
          steps: [s(0, 'maj', 0), s(5, 'maj', 2), s(7, 'maj', 1), s(0, 'maj', 0)],
          how: 'Keep shared notes held, move the rest to the nearest note. Your hand barely moves.' },
      ],
    },
    {
      id: 3, title: 'Seventh chords', video: '1:39',
      goal: 'Play maj7, m7 and dom7 in every key and hear the difference.',
      milestones: [
        { id: 'maj7', title: 'Major 7th', reps: 3, steps: [s(0, 'maj7')],
          how: 'A major triad plus the note a half step below the root (the 7).' },
        { id: 'm7', title: 'Minor 7th', reps: 3, steps: [s(0, 'm7')],
          how: 'A minor triad plus the note a whole step below the root (♭7).' },
        { id: 'dom7', title: 'Dominant 7th', reps: 3, steps: [s(0, '7')],
          how: 'A major triad plus ♭7. Tense — it wants to resolve.' },
        { id: 'ii-v-i', title: 'ii – V – I', reps: 2, steps: [s(2, 'm7'), s(7, '7'), s(0, 'maj7')],
          how: 'The jazz cadence: minor 7 on the 2nd note, dominant 7 on the 5th, home on major 7.' },
      ],
    },
    {
      id: 4, title: '7th inversions', video: '2:10',
      goal: 'Voice-lead a ii–V–I in any key with almost no hand movement.',
      milestones: [
        { id: 'maj7-inv', title: 'Major 7th inversions', reps: 1,
          steps: [s(0, 'maj7', 0), s(0, 'maj7', 1), s(0, 'maj7', 2), s(0, 'maj7', 3)],
          how: 'Four notes, four inversions. Lowest note: R → 3 → 5 → 7.' },
        { id: 'm7-inv', title: 'Minor 7th inversions', reps: 1,
          steps: [s(0, 'm7', 0), s(0, 'm7', 1), s(0, 'm7', 2), s(0, 'm7', 3)],
          how: 'Lowest note: R → ♭3 → 5 → ♭7.' },
        { id: 'dom7-inv', title: 'Dominant 7th inversions', reps: 1,
          steps: [s(0, '7', 0), s(0, '7', 1), s(0, '7', 2), s(0, '7', 3)],
          how: 'Lowest note: R → 3 → 5 → ♭7.' },
        { id: 'ii-v-i-lead', title: 'Voice-led ii – V – I', reps: 2,
          steps: [s(2, 'm7', 0), s(7, '7', 3), s(0, 'maj7', 1)],
          how: 'ii in root position, V with ♭7 on the bottom, I with the 3rd on the bottom. Each note moves a step at most.' },
      ],
    },
    {
      id: 5, title: 'Extensions', video: '2:40', later: true,
      goal: 'Add colour: 9ths, rootless voicings and sus chords.',
      milestones: [
        { id: 'ninths', title: '9th chords in ii – V – I', reps: 2,
          steps: [s(2, 'm9'), s(7, '9'), s(0, 'maj9')],
          how: 'Add the 9 (a whole step above the root, an octave up). The 5th is optional.' },
        { id: 'rootless', title: 'Rootless voicings', reps: 2,
          steps: [s(2, 'm9', null, { rootless: true }), s(7, '9', null, { rootless: true }), s(0, 'maj9', null, { rootless: true })],
          how: 'Leave the root out — the bass player has it. 3, 5, 7, 9 only.' },
        { id: 'sus', title: 'Sus chords', reps: 2,
          steps: [s(7, '7sus4'), s(7, '7'), s(0, 'maj7')],
          how: 'Swap the 3rd for the 4th (sus), then let it fall to the 3rd and resolve home.' },
      ],
      previews: ['11ths and altered extensions'],
    },
    {
      id: 6, title: 'Integration', video: '3:27', later: true, preview: true,
      goal: 'Put a melody on top of your chords and voice them across the keyboard.',
      milestones: [],
      previews: ['Melody notes woven into progressions', 'Voicings across the whole keyboard'],
    },
  ];

  const MILESTONES = PHASES.flatMap(p => p.milestones.map(m => ({ ...m, phase: p.id })));
  const byId = id => MILESTONES.find(m => m.id === id);

  // ── Chords for a step in a key ──────────────────────────────────────────
  function chordFor(step, keyPc) {
    const sh = SHAPES[step.t];
    const rootPc = (keyPc + step.d) % 12;
    const pcs = sh.iv.map(i => (rootPc + i) % 12);
    return { rootPc, shape: sh, type: step.t, inv: step.inv, rootless: !!step.rootless, pcs };
  }
  // A playable voicing around middle C, lowest note kept in G3–F♯4
  function voicing(ch) {
    let iv = ch.shape.iv.slice();
    if (ch.rootless) iv = iv.filter(i => i !== 0);
    let notes = iv.map(i => ch.rootPc + 48 + i);
    if (ch.inv) for (let k = 0; k < ch.inv; k++) notes.push(notes.shift() + 12);
    notes.sort((a, b) => a - b);
    while (notes[0] < 55) notes = notes.map(n => n + 12);
    while (notes[0] > 66) notes = notes.map(n => n - 12);
    return notes;
  }

  // Does what's held count as this chord? (never "wrong", only yes/not yet)
  function matches(sounding, ch) {
    const midis = [...sounding.keys()];
    if (midis.length < 2) return false;
    const held = new Set(midis.map(m => m % 12));
    const allowed = new Set(ch.pcs);
    const optional = new Set((ch.shape.optional || []).map(i => (ch.rootPc + i) % 12));
    if (ch.rootless) { allowed.delete(ch.rootPc); if (held.has(ch.rootPc)) return false; }
    for (const pc of held) if (!allowed.has(pc)) return false;
    for (const pc of allowed) if (!held.has(pc) && !optional.has(pc)) return false;
    if (ch.inv != null) {
      const lowPc = Math.min(...midis) % 12;
      const want = (ch.rootPc + ch.shape.iv[ch.inv]) % 12;
      if (lowPc !== want) return false;
    }
    return true;
  }

  function chordName(ch, useFlats) {
    return Keyboard.rootName(ch.rootPc, useFlats) + ch.shape.label;
  }

  // ── Progress store ──────────────────────────────────────────────────────
  const LS = 'journey.v1';
  function today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function load() {
    try { return JSON.parse(localStorage.getItem(LS)) || fresh(); } catch (e) { return fresh(); }
  }
  function fresh() { return { v: 1, ms: {}, days: {}, chords: 0 }; }
  let state = load();
  function save() { try { localStorage.setItem(LS, JSON.stringify(state)); } catch (e) {} }
  const listeners = new Set();
  function emit() { listeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } }); }

  function msState(id) {
    return state.ms[id] || (state.ms[id] = { keys: {}, done: false });
  }
  function keyLoops(id, pc) { return (state.ms[id] && state.ms[id].keys[pc]) || 0; }
  function keysDone(id) {
    const m = byId(id);
    return KEY_ORDER.filter(pc => keyLoops(id, pc) >= m.reps).length;
  }
  function fraction(id) {
    const m = byId(id);
    const total = 12 * m.reps;
    const got = KEY_ORDER.reduce((a, pc) => a + Math.min(m.reps, keyLoops(id, pc)), 0);
    return got / total;
  }
  function isDone(id) { return keysDone(id) === 12; }
  function todayFor(id) { const d = state.days[today()]; return (d && d.ms && d.ms[id]) || 0; }
  function dailyCap(id) { return KEYS_PER_DAY * byId(id).reps; }
  function capReached(id) { return todayFor(id) >= dailyCap(id); }

  // Credit one clean loop. Returns what happened, for the drill to celebrate.
  function creditLoop(id, pc) {
    const m = byId(id);
    state.chords += m.steps.length;
    const d = state.days[today()] || (state.days[today()] = { loops: 0, ms: {} });
    if (capReached(id) || keyLoops(id, pc) >= m.reps) { save(); emit(); return { counted: false }; }
    const ms = msState(id);
    ms.keys[pc] = keyLoops(id, pc) + 1;
    d.loops += 1;
    d.ms[id] = (d.ms[id] || 0) + 1;
    const keyDone = ms.keys[pc] >= m.reps;
    let msDone = false;
    if (!ms.done && isDone(id)) { ms.done = true; ms.completedAt = today(); msDone = true; }
    save(); emit();
    return { counted: true, keyDone, msDone, capNow: capReached(id) };
  }
  function countChord() { state.chords += 1; save(); }

  // Next key to work on for a milestone (first unfinished, circle order)
  function nextKey(id, after = null) {
    const m = byId(id);
    const start = after == null ? 0 : KEY_ORDER.indexOf(after) + 1;
    for (let i = 0; i < 12; i++) {
      const pc = KEY_ORDER[(start + i) % 12];
      if (keyLoops(id, pc) < m.reps) return pc;
    }
    return after ?? KEY_ORDER[0];
  }

  // Recommended next milestone: first not done, in path order
  function current() {
    return MILESTONES.find(m => !isDone(m.id)) || MILESTONES[MILESTONES.length - 1];
  }
  function phaseFraction(pid) {
    const ms = PHASES.find(p => p.id === pid).milestones;
    if (!ms.length) return 0;
    return ms.reduce((a, m) => a + fraction(m.id), 0) / ms.length;
  }
  function overall() {
    return MILESTONES.reduce((a, m) => a + fraction(m.id), 0) / MILESTONES.length;
  }

  function streak() {
    let n = 0;
    const d = new Date();
    const key = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    if (!state.days[key(d)]) d.setDate(d.getDate() - 1);     // today not played yet: streak still alive
    while (state.days[key(d)] && state.days[key(d)].loops > 0) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  function stats() {
    const t = state.days[today()];
    return {
      streak: streak(),
      daysPracticed: Object.values(state.days).filter(d => d.loops > 0).length,
      loopsToday: t ? t.loops : 0,
      chords: state.chords,
      milestonesDone: MILESTONES.filter(m => isDone(m.id)).length,
      milestonesTotal: MILESTONES.length,
    };
  }
  function reset() { state = fresh(); save(); emit(); }

  return {
    KEY_ORDER, PHASES, MILESTONES, SHAPES, INV_NAMES, KEYS_PER_DAY,
    byId, chordFor, voicing, matches, chordName,
    keyLoops, keysDone, fraction, isDone, todayFor, dailyCap, capReached,
    creditLoop, countChord, nextKey, current, phaseFraction, overall, stats, reset,
    onChange: fn => listeners.add(fn),
  };
})();

if (typeof window !== 'undefined') window.Journey = Journey;
