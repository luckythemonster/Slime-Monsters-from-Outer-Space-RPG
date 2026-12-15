/**
 * ch03_dock — "Overdue" (Chapter 3: the Library dock, and the title card).
 * A neon hum and a slow two-chord figure. 84 BPM, 4/4, 8 bars, loops.
 * - `hum` is the sign over the doors: a sawtooth on A2 with a fast, shallow wobble, and it flickers out
 *   for a sixteenth now and then (`H2`).
 * - The figure is Am9 to Fmaj7, one bar each, arpeggiated in eighths on a 25% pulse.
 * - The lead comes in the second time round: four long notes and a sigh, the way you look up at a sign.
 */
const HELD = (n) => `${n} = = = = = = = | = = = = = = = =`;

export default {
  id: 'ch03_dock',
  title: 'Overdue',
  bpm: 84,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  channels: {
    hum: {
      wave: 'sawtooth', volume: 0.05,
      env: { attack: 0.05, decay: 0.05, sustain: 1, release: 0.02 },
      vibrato: { rate: 30, depth: 9 },
      patterns: {
        H1: HELD('A2'),
        H2: 'A2 = = = = = = = | = = . A2 = = = =', // the flicker
      },
    },
    figure: {
      wave: 'pulse', duty: 0.25, volume: 0.16,
      env: { attack: 0.004, decay: 0.18, sustain: 0.35, release: 0.12 },
      patterns: {
        AM: 'A3 . E4 . G4 . B4 . | C5 . B4 . G4 . E4 .',
        FM: 'F3 . C4 . E4 . A4 . | C5 . A4 . E4 . C4 .',
        AM2: 'A3 . E4 . G4 . B4 . | C5 . B4 . G4 . D5 .',
        FM2: 'F3 . C4 . E4 . A4 . | E5 . C5 . A4 . G4 .',
      },
    },
    bass: {
      wave: 'triangle', volume: 0.42,
      env: { attack: 0.01, decay: 0.3, sustain: 0.7, release: 0.2 },
      patterns: {
        A: 'A2 = = = = = = = | = = = . E2 = = .',
        F: 'F2 = = = = = = = | = = = . C3 = = .',
      },
    },
    lead: {
      wave: 'pulse', duty: 0.5, volume: 0.12,
      env: { attack: 0.03, decay: 0.2, sustain: 0.7, release: 0.25 },
      vibrato: { rate: 5, depth: 18, delay: 0.25 },
      patterns: {
        L1: 'E5 = = = = = = = | D5 = = = C5 = = =',
        L2: 'C5 = = = = = = = | . . . . A4 = B4 =',
        L3: 'E5 = = = = = = = | G5 = = = E5 = = =',
        L4: 'D5 = = = = = = = | C5 = = = . . . .',
      },
    },
    tick: {
      wave: 'noise', volume: 0.1,
      patterns: {
        T: '. . h . . . h . | . . h . . . h .',
        T2: '. . h . . . h . | . . h . . o . .',
      },
    },
  },
  order: [
    { hum: 'H1', figure: 'AM', bass: 'A', tick: 'T' },
    { hum: 'H1', figure: 'FM', bass: 'F', tick: 'T' },
    { hum: 'H2', figure: 'AM2', bass: 'A', tick: 'T' },
    { hum: 'H1', figure: 'FM2', bass: 'F', tick: 'T2' },
    { hum: 'H1', figure: 'AM', bass: 'A', tick: 'T', lead: 'L1' },
    { hum: 'H1', figure: 'FM', bass: 'F', tick: 'T', lead: 'L2' },
    { hum: 'H2', figure: 'AM2', bass: 'A', tick: 'T', lead: 'L3' },
    { hum: 'H1', figure: 'FM2', bass: 'F', tick: 'T2', lead: 'L4' },
  ],
};
