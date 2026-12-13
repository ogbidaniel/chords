# Notes for Claude

This is a personal jazz piano practice app for Ogbi (Daniel Ogbuigwe). The
project is unusual in a few ways — important context for any future session.

## Pedagogical foundation

The app is built around **PianoPig's 6-step practice plan**:

1. Practice maj7, dom7, and m7 in every key
2. Play through jazz standards using those chords
3. Practice inversions of all 3 chord types in every key
4. Play standards using inverted chords
5. Use combinations of inversions to minimize hand movement
6. Repeat over more standards until easy

PianoPig's core insight is that **inversions don't change chord identity**.
Cmaj7 is Cmaj7 whether played root position or inverted. The app's chord
detection embodies this: pitch-class based, voicing-invariant.

## What is and isn't here

**There are no errors anywhere in this app.** The user explicitly rejected any
"strict mode" where a wrong note flashes red or gates progression. The
philosophy is:

- The notation **is** the prompt
- The user plays freely against it
- Notes that match the expected notation light up brass
- Notes that don't match still play, just don't get a special color
- No gating: nothing is ever locked behind getting something right

**Exception the user asked for (Dec 2026): Your path.** Path drills follow
along — playing the shown chord moves to the next one, and finished loops
COUNT toward milestones. Still no wrong state: other notes just don't count.
Every phase and milestone stays open; the path only recommends an order.

If you find yourself adding a "wrong" state, an error indicator, or anything
that judges the user's playing — stop. That's not what this app is.

## Audio

The app makes **no sound** beyond an optional metronome. The user plays through
Ableton (or any DAW). Don't add synth output, don't suggest it; this has been
explicitly deferred multiple times.

## Architecture

- Vanilla JavaScript, no framework, no bundler. Each module attaches to `window`.
- Modules are loaded in dependency order via `<script>` tags in `index.html`.
- VexFlow is loaded from CDN for real engraved notation. Hand-rolled SVG
  music notation was tried and rejected — too crude.
- All persistence in localStorage.

## Modules (in load order)

- `theory.js` — chord detection (voicing-invariant), Roman numeral parser,
  progression realizer, key signatures, scale data.
- `midi.js` — passive Web MIDI; tracks held notes with velocity; supports
  sustain pedal. Used for atmospheric energy.
- `energy.js` — drives `--energy` CSS variable from played velocities;
  decays exponentially; sets quality classes on `<body>`.
- `journey.js` — PianoPig's chord journey: 6 phases → milestones (a chord
  loop × 12 keys × N reps). Matching (pitch classes + lowest note for
  inversions, rootless, optional 5th), progress in localStorage
  (`journey.v1`), daily cap of 4 keys per milestone so each spans ~3 days,
  streak and stats.
- `keyboard.js` — full 88-key SVG piano (A0–C8, the P-45's range), zoomable
  (2 oct / 4 oct / 88, ± zoom, octave pan, minimap). States: `.target` (slate —
  what the drill asks for), `.playing` (brass glow), `.match` (bright brass).
  Beginner "Helper" labels: target keys show note name + role (R 3 5 7 or
  scale degree), held keys show their name, every C is marked. Letter-correct
  spelling helpers (`chordTargets`, `scaleTargets`). No "wrong" state.
- `notation.js` — VexFlow integration. Renders scales, chord stacks, and
  progressions. Tags noteheads with `data-midi` for highlighting.
- `metronome.js` — Web Audio brush metronome. The only sound the app makes.
- `router.js` — hash router with `:param` patterns.
- `practice-history.js` — tracks recently visited drill routes.
- `components/circle-of-fifths.js` — clickable circle widget; persistent
  highlight + transient pulse.
- `components/drill-shell.js` — shared chrome for all drill pages.

## The light engine (`atmosphere.js`)

Two full-screen canvases behind the UI. Glow layer (redrawn every frame):
mood wash + one light per sounding note at its spot on the 88 (higher notes
higher; bass adds a low swell). Trail layer (slow fade): sparks thrown up by
each attack and ribbons joining notes played in quick succession. Chord
changes open bloom rings (more for richer chords). Hues follow the circle of
fifths, leaning toward the chord's temperature: major warm gold, minor cool
blue, dominant hot orange, half-dim/dim violet, sus teal. Intensity follows
speed, velocity and range, so skilled playing makes richer light. The
keyboard itself stays calm (brass/slate). `Atmosphere.celebrate()` bursts on
loops/milestones; `getMood()` / `onMood()` feed the home page.

## Pages

Pages live in `js/pages/`. Each page is an IIFE returning `{ render }`.
The drill pages all use `DrillShell` for consistent chrome.

## Routes

```
/                                          Home (welcome, live mood, path status)
/path                                      Your path (phases + milestones)
/path/:id                                  Milestone drill
/play                                      Free play
/practice                                  Landing
/practice/scales                           Scales hub
/practice/scales/:mode/:key                Scale drill
/practice/chord-types                      Chord types hub
/practice/chord-types/:type                Chord type drill
/practice/progressions                     Progressions hub
/practice/progressions/:cat                Progression category
/practice/progressions/:cat/:id            Progression drill
/book                                      Book placeholder
/inspiration                               YouTube grid
```

## Atmospheric drift

The background drift is driven by MIDI velocity. The `Energy` module reads
velocities globally and writes `--energy` (0..1) to `<body>`. Drift opacity
scales with energy. Quality-mapped colors come from chord detection
(major=amber, dominant=orange, minor=blue/violet, half-dim=greyish-blue).

In silence, energy decays to zero and the canvas settles to almost-black
(see "The light engine" above for the current renderer).

## Aesthetic

"A private practice room at night." Graphite canvas (`#0f1012`), one accent
(brass `#c7a462`) and one helper colour (slate `#7a8fab`, for "play this").
Notation sits on a dark slate surface with ivory ink. Pitch-class rainbow
retired; the background drift uses muted brass/slate/sage tones.
Cormorant Garamond display. Inter Tight body. JetBrains Mono UI.

The user is a beginner: the keyboard always shows what to play, names the
notes, and says each note's job. Keep prompts in plain words.

## Deferred (don't add unless asked)

- Audio synth / grand piano samples
- Per-chord stats tracking with practice counts
- Cloudflare KV cross-device sync
- Photograph extraction for Weissman book pages (handled separately)
- Voice-leading mode (PianoPig step 5)
- Always-on circle of fifths visualization on non-drill pages
