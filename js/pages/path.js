// pages/path.js — PianoPig's chord journey as phases and milestones.

const PagePath = (() => {
  const pct = f => Math.round(f * 100);

  function ring(f, size = 46) {
    const r = size / 2 - 4, c = 2 * Math.PI * r;
    return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-track"/>
      ${f > 0 ? '' : '<!--'}<circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-fill" stroke-dasharray="${(c * f).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>${f > 0 ? '' : '-->'}
    </svg>`;
  }

  function keyDots(m) {
    return `<span class="key-dots" aria-label="${Journey.keysDone(m.id)} of 12 keys done">${Journey.KEY_ORDER.map(pc => {
      const n = Journey.keyLoops(m.id, pc);
      const cls = n >= m.reps ? 'full' : n > 0 ? 'part' : '';
      return `<i class="${cls}" title="${Keyboard.rootName(pc, Keyboard.keyUsesFlats(pc))}"></i>`;
    }).join('')}</span>`;
  }

  function render(params, main) {
    const cur = Journey.current();
    const st = Journey.stats();
    const overall = Journey.overall();

    main.innerHTML = `
      <div class="hub-room path-room">
        <header class="hub-header">
          <p class="cell-eyebrow mono">PianoPig's chord journey</p>
          <h1 class="hub-title display">Your path</h1>
          <p class="hub-lede">Six phases, beginner to advanced. Each milestone is a short loop played in all 12 keys.
            Only ${Journey.KEYS_PER_DAY} new keys count per day, so every milestone takes about 3 days. That spacing is what makes it stick.</p>
          <div class="path-summary">
            <div class="path-bar" role="img" aria-label="${pct(overall)}% of the path complete"><span style="width:${pct(overall)}%"></span></div>
            <div class="path-stats mono">
              <span><b>${pct(overall)}%</b> of the path</span>
              <span><b>${st.milestonesDone}</b>/${st.milestonesTotal} milestones</span>
              <span><b>${st.streak}</b> day streak</span>
              <span><b>${st.daysPracticed}</b> days practised</span>
            </div>
          </div>
        </header>

        <ol class="phase-list">
          ${Journey.PHASES.map(p => phaseCard(p, cur)).join('')}
        </ol>

        <div class="path-foot">
          <button class="ghost-btn mono" id="path-reset">Reset progress</button>
        </div>
      </div>`;

    const reset = main.querySelector('#path-reset');
    let armed = false;
    reset.addEventListener('click', () => {
      if (!armed) { armed = true; reset.textContent = 'Tap again to erase all progress'; reset.classList.add('armed'); return; }
      Journey.reset(); render(params, main);
    });
  }

  function phaseCard(p, cur) {
    const f = Journey.phaseFraction(p.id);
    const isCur = cur.phase === p.id;
    const done = p.milestones.length && p.milestones.every(m => Journey.isDone(m.id));
    const status = done ? 'Complete' : isCur ? 'You are here' : p.later ? 'Later' : f > 0 ? 'In progress' : 'Up next';
    return `
      <li class="phase ${isCur ? 'is-current' : ''} ${done ? 'is-done' : ''} ${p.later ? 'is-later' : ''}">
        <div class="phase-head">
          <div class="phase-num">${ring(f)}<span class="display">${p.id}</span></div>
          <div class="phase-titles">
            <p class="cell-eyebrow mono">Phase ${p.id} · ${status}</p>
            <h2 class="phase-title display">${p.title}</h2>
            <p class="phase-goal">By the end: ${p.goal}</p>
          </div>
        </div>
        ${p.milestones.length ? `<ul class="ms-list">${p.milestones.map(m => msRow(m, cur)).join('')}</ul>` : ''}
        ${p.previews ? `<ul class="ms-previews">${p.previews.map(t => `<li>${t} <span class="mono">coming later</span></li>`).join('')}</ul>` : ''}
        ${p.preview ? `<a class="ms-preview-link" href="#/practice/progressions">Try progressions in the practice library →</a>` : ''}
      </li>`;
  }

  function msRow(m, cur) {
    const f = Journey.fraction(m.id);
    const done = Journey.isDone(m.id);
    const isCur = cur.id === m.id;
    const capped = Journey.capReached(m.id) && !done;
    const verb = done ? 'Review' : f > 0 ? 'Continue' : 'Start';
    return `
      <li class="ms ${isCur ? 'is-current' : ''} ${done ? 'is-done' : ''}">
        <a class="ms-link" href="#/path/${m.id}">
          <span class="ms-title">${m.title}</span>
          ${keyDots(m)}
          <span class="ms-meta mono">${capped ? 'done for today' : `${pct(f)}%`}</span>
          <span class="ms-go mono">${verb} →</span>
        </a>
      </li>`;
  }

  return { render, ring };
})();

if (typeof window !== 'undefined') window.PagePath = PagePath;
