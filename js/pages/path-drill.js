// pages/path-drill.js — play one milestone's loop through the 12 keys.
//
// The keyboard shows the chord to play; playing it moves to the next chord.
// A finished loop counts toward the key. Nothing is marked wrong: notes that
// don't form the chord just don't count yet.

const PagePathDrill = (() => {
  let m = null, keyPc = 0, step = 0, keyboard = null, root = null;
  let lastMatch = '';          // the held set that last counted; must change before counting again
  let listening = false;

  const useFlats = () => Keyboard.keyUsesFlats(keyPc);
  const keyName = pc => Keyboard.rootName(pc, Keyboard.keyUsesFlats(pc));

  function render(params, main) {
    m = Journey.byId(params.id);
    if (!m) { Router.go('/path'); return; }
    const phase = Journey.PHASES.find(p => p.id === m.phase);
    keyPc = Journey.nextKey(m.id);
    step = 0; lastMatch = '';
    PracticeHistory.record(`/path/${m.id}`, m.title);

    main.innerHTML = `
      <div class="pd-room">
        <header class="pd-head">
          <a class="hub-back mono" href="#/path">← Your path</a>
          <div class="pd-head-row">
            <div>
              <p class="cell-eyebrow mono">Phase ${phase.id} · ${phase.title}</p>
              <h1 class="hub-title display">${m.title}</h1>
            </div>
            <div class="pd-today mono" id="pd-today"></div>
          </div>
          <p class="pd-how">${m.how}</p>
        </header>

        <div class="pd-keys" id="pd-keys" role="group" aria-label="Choose a key"></div>

        <section class="pd-stage" id="pd-stage">
          <div class="pd-steps" id="pd-steps"></div>
          <div class="pd-chord display" id="pd-chord"></div>
          <div class="pd-sub" id="pd-sub"></div>
          <div class="pd-loops" id="pd-loops"></div>
          <div class="pd-note" id="pd-note" aria-live="polite"></div>
        </section>

        <div class="drill-keyboard-slot" id="pd-keyboard"></div>
      </div>`;
    root = main.querySelector('.pd-room');

    keyboard = Keyboard.create({
      container: '#pd-keyboard', low: 48, high: 84, maxHeight: 230,
      onPress: mm => MIDI.virtualNoteOn(mm, 96),
      onRelease: mm => MIDI.virtualNoteOff(mm),
    });

    if (!listening) { MIDI.on('change', onChange); listening = true; }
    paintAll();
    onChange(MIDI.getSounding());
  }

  function chord(i = step) { return Journey.chordFor(m.steps[i], keyPc); }

  function paintAll() { paintKeys(); paintToday(); paintStep(); }

  function paintKeys() {
    const bar = root.querySelector('#pd-keys');
    bar.innerHTML = Journey.KEY_ORDER.map(pc => {
      const n = Journey.keyLoops(m.id, pc);
      const done = n >= m.reps;
      const pips = Array.from({ length: m.reps }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
      return `<button class="pd-key ${pc === keyPc ? 'active' : ''} ${done ? 'done' : ''}" data-pc="${pc}" aria-pressed="${pc === keyPc}">
        <span class="pd-key-name">${keyName(pc)}</span><span class="pd-pips">${pips}</span></button>`;
    }).join('');
    bar.querySelectorAll('.pd-key').forEach(b => b.addEventListener('click', () => {
      keyPc = +b.dataset.pc; step = 0; lastMatch = '';
      paintKeys(); paintStep(); note('');
    }));
  }

  function paintToday() {
    const el = root.querySelector('#pd-today');
    const got = Journey.todayFor(m.id), cap = Journey.dailyCap(m.id);
    const done = Journey.isDone(m.id);
    el.innerHTML = done
      ? `<span class="pill pill-done">Milestone complete</span>`
      : `<span class="pill">Today ${Math.min(got, cap)} / ${cap} loops</span>`;
  }

  function paintStep() {
    const ch = chord();
    const tg = targetsFor(ch);
    const name = Journey.chordName(ch, useFlats());
    root.querySelector('#pd-steps').innerHTML = m.steps.length > 1 ? m.steps.map((s, i) => {
      const c = Journey.chordFor(s, keyPc);
      return `<span class="pd-step ${i === step ? 'now' : i < step ? 'past' : ''}">${Journey.chordName(c, useFlats())}</span>`;
    }).join('<span class="pd-arrow">→</span>') : '';
    root.querySelector('#pd-chord').textContent = name;
    const bottom = ch.inv != null ? tg.slice().sort((a, b) => a.midi - b.midi)[0] : null;
    root.querySelector('#pd-sub').innerHTML = [
      ch.inv != null ? `${Journey.INV_NAMES[ch.inv]} · <b>${bottom.name}</b> on the bottom` : '',
      ch.rootless ? 'no root — 3, 5, 7, 9' : '',
    ].filter(Boolean).join(' · ') || '&nbsp;';
    const n = Journey.keyLoops(m.id, keyPc);
    root.querySelector('#pd-loops').textContent = n >= m.reps
      ? `${keyName(keyPc)} is done — play it for fun, or pick another key`
      : `Loop ${n + 1} of ${m.reps} in ${keyName(keyPc)}`;

    keyboard.setTargets(tg);
    keyboard.setCaption(Keyboard.playCaption(name, tg, ch.inv != null ? 'lowest note matters' : 'any order, any octave'));
    keyboard.setHint(ch.inv != null
      ? 'Numbers = each note\'s job. For inversions, the lowest note you hold decides which one it is.'
      : 'Numbers = each note\'s job: R root · 3 third · 5 fifth · 7 seventh · 9 ninth');
  }

  function targetsFor(ch) {
    const tg = Keyboard.chordTargets(Journey.voicing(ch), ch.rootPc, useFlats());
    if (ch.type === '7sus4') tg.forEach(t => { if (t.role === '11') t.role = '4'; });
    return tg;
  }

  function note(html) { const el = root && root.querySelector('#pd-note'); if (el) el.innerHTML = html; }

  function onChange(sounding) {
    if (!root || !root.isConnected) return;
    keyboard.setPlaying(sounding);
    const held = [...sounding.keys()].sort((a, b) => a - b).join(',');
    if (held !== lastMatch && sounding.size === 0) lastMatch = '';
    if (!sounding.size || held === lastMatch) return;
    if (!Journey.matches(sounding, chord())) return;

    lastMatch = held;
    step += 1;
    if (step < m.steps.length) { Journey.countChord(); paintStep(); return; }

    // Loop finished
    step = 0;
    const res = Journey.creditLoop(m.id, keyPc);
    const r = root.querySelector('#pd-chord').getBoundingClientRect();
    Atmosphere.celebrate(r.left + r.width / 2, r.top + r.height / 2, res.keyDone || res.msDone);

    if (res.msDone) {
      const next = Journey.current();
      note(`<b>Milestone complete.</b> ${m.title} in all 12 keys. ${next && next.id !== m.id
        ? `<a href="#/path/${next.id}">Next: ${next.title} →</a>` : ''}`);
    } else if (!res.counted && Journey.capReached(m.id)) {
      note(`Today's ${Journey.KEYS_PER_DAY} keys are banked. Keep playing for fun — new keys count tomorrow.`);
    } else if (res.keyDone) {
      const nk = Journey.nextKey(m.id, keyPc);
      note(res.capNow
        ? `<b>${keyName(keyPc)} done.</b> That's today's ${Journey.KEYS_PER_DAY} keys — come back tomorrow for ${keyName(nk)}.`
        : `<b>${keyName(keyPc)} done.</b> On to ${keyName(nk)}.`);
      if (!res.capNow) { keyPc = nk; lastMatch = held; }
    } else if (res.counted) {
      note(`Nice — loop counted.`);
    }
    paintAll();
  }

  return { render };
})();

if (typeof window !== 'undefined') window.PagePathDrill = PagePathDrill;
