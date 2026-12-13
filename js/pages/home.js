// pages/home.js — the welcome room. Live chord + mood readout, where you are
// on the path, streak, and a tip. The background does the showing off.

const PageHome = (() => {
  let root = null, subscribed = false;

  const TIPS = [
    'Slow and even beats fast and messy. Your hands learn what you repeat.',
    'Say the note names out loud while you play. It wires the names to your fingers.',
    'Ten minutes every day beats an hour once a week.',
    'Stuck on a chord? Build it by counting half steps: major is 4 then 3, minor is 3 then 4.',
    'Keep shared notes held when you change chords. Less movement, smoother sound.',
    'Play the same loop softly, then loudly. Watch the room change with you.',
    'When a key feels easy, it\'s ready for tomorrow. Move on before it gets boring.',
    'Inversions are the same chord in a different order. Cmaj7 is Cmaj7, whichever note is on the bottom.',
  ];

  function greeting() {
    const h = new Date().getHours();
    return h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 22 ? 'Good evening' : 'Late night';
  }

  function render(params, main) {
    const cur = Journey.current();
    const phase = Journey.PHASES.find(p => p.id === cur.phase);
    const st = Journey.stats();
    const f = Journey.fraction(cur.id);
    const tip = TIPS[Math.floor(Date.now() / 86400000) % TIPS.length];
    const todayGot = Journey.todayFor(cur.id), cap = Journey.dailyCap(cur.id);

    main.innerHTML = `
      <div class="home-room">
        <section class="home-hero">
          <p class="cell-eyebrow mono">${greeting()}, Ogbi</p>
          <h1 class="home-title display">The room is <span id="home-mood-word">listening</span>.</h1>
          <div class="home-live" aria-live="polite">
            <span class="home-chord display" id="home-chord">Play anything</span>
            <span class="home-mood mono" id="home-mood">major chords glow warm · minor chords glow cool</span>
          </div>
        </section>

        <section class="home-cards">
          <a class="home-card home-continue" href="#/path/${cur.id}">
            <p class="cell-eyebrow mono">Phase ${phase.id} · ${phase.title}</p>
            <h2 class="home-card-title display">${cur.title}</h2>
            <div class="path-bar"><span style="width:${Math.round(f * 100)}%"></span></div>
            <p class="home-card-meta mono">${Journey.keysDone(cur.id)}/12 keys · today ${Math.min(todayGot, cap)}/${cap} loops</p>
            <span class="home-cta">${f > 0 ? 'Continue' : 'Start'} →</span>
          </a>

          <div class="home-card home-streak">
            <p class="cell-eyebrow mono">Streak</p>
            <div class="home-big display">${st.streak}<span>${st.streak === 1 ? 'day' : 'days'}</span></div>
            <p class="home-card-meta mono">${st.daysPracticed} days practised · ${st.chords} chords played</p>
          </div>

          <a class="home-card home-journey" href="#/path">
            <p class="cell-eyebrow mono">Your path · ${st.milestonesDone}/${st.milestonesTotal} milestones</p>
            <ol class="home-phases">
              ${Journey.PHASES.map(p => `
                <li class="${p.id === cur.phase ? 'now' : ''}">
                  <span class="mono">${p.id}</span>
                  <span class="hp-title">${p.title}</span>
                  <span class="hp-bar"><i style="width:${Math.round(Journey.phaseFraction(p.id) * 100)}%"></i></span>
                </li>`).join('')}
            </ol>
          </a>
        </section>

        <section class="home-links">
          <a class="home-link" href="#/play"><b class="display">Free play</b><span>Play anything, see it named</span></a>
          <a class="home-link" href="#/path"><b class="display">Your path</b><span>PianoPig's journey, step by step</span></a>
          <a class="home-link" href="#/practice"><b class="display">Practice library</b><span>Scales, chord types, songs</span></a>
        </section>

        <p class="home-tip"><span class="mono">Tip</span> ${tip}</p>
      </div>`;
    root = main.querySelector('.home-room');
    if (!subscribed) { Atmosphere.onMood(onMood); subscribed = true; }
    onMood(Atmosphere.getMood());
  }

  function onMood(md) {
    if (!root || !root.isConnected) return;
    const chordEl = root.querySelector('#home-chord');
    const moodEl = root.querySelector('#home-mood');
    const word = root.querySelector('#home-mood-word');
    const playing = MIDI.getSounding().size > 0;
    if (playing && md.chord) {
      chordEl.textContent = md.chord;
      moodEl.textContent = `${md.name} · ${({ major: 'major', minor: 'minor', dominant: 'dominant', halfdim: 'half-diminished', dim: 'diminished', sus: 'suspended', none: '' })[md.kind]}`;
      word.textContent = md.name;
    } else if (playing) {
      chordEl.textContent = '…';
      word.textContent = 'awake';
    } else {
      chordEl.textContent = 'Play anything';
      moodEl.textContent = 'major chords glow warm · minor chords glow cool';
      word.textContent = 'listening';
    }
    root.style.setProperty('--mood', md.color);
    chordEl.classList.toggle('lit', playing);
  }

  return { render };
})();

if (typeof window !== 'undefined') window.PageHome = PageHome;
