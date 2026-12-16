/**
 * ch03_sticky_case — Sticky on the side of a snare case (Chapter 3, CS3-23, the drill).
 * One bar of thirteen, looping: 3 3 3 2 2 at 150 BPM to the quarter (300 eighths). The case rattles on every
 * sixteenth and cracks on the five accents; a hollow thunk under each accent is the case's own body.
 */
export default {
  id: 'ch03_sticky_case',
  title: 'Snare Case (thirteen)',
  bpm: 300,
  beatsPerBar: 13,
  stepsPerBeat: 2,
  accents: [1, 4, 7, 10, 12],
  loop: true,
  channels: {
    case: {
      wave: 'noise', volume: 0.42,
      patterns: {
        A: 's! h h h h h | s! h h h h h | s! h h h h h | s! h h h | s! h h h',
      },
    },
    body: {
      wave: 'triangle', volume: 0.34,
      env: { attack: 0.002, decay: 0.08, sustain: 0.25, release: 0.06 },
      patterns: {
        A: 'C3 = = . . . | C3 = = . . . | C3 = = . . . | G2 = . . | G2 = . .',
      },
    },
  },
  order: [
    { case: 'A', body: 'A' },
  ],
};
