/**
 * ch07_field: "What Is Left" (Chapter 7: the debris field and the drift).
 * A pulse and a lot of space, and no guitar in it: the place where one goes is empty bars. 84 BPM, 4/4, A minor,
 * 8 bars, loops.
 * - `pulse` is a heart, or a turn signal.
 * - `deep` is the size of the room.
 * - `glint` is something turning over in the light, now and then.
 * - `perc` is a hammer on a road sign, a long way off, and it is not in four.
 */
export default {
  id: 'ch07_field',
  title: 'What Is Left',
  bpm: 84,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  volume: 0.85,
  thin: ['glint'],
  channels: {
    pulse: {
      wave: 'triangle', volume: 0.36,
      env: { attack: 0.006, decay: 0.16, sustain: 0.15, release: 0.12 },
      patterns: {
        A: 'A2 . . A2 . . . . | A2 . . A2 . . . .',
        F: 'F2 . . F2 . . . . | F2 . . F2 . . E2 .',
        D: 'D3 . . D3 . . . . | C3 . . C3 . . B2 .',
      },
    },
    deep: {
      wave: 'sine', volume: 0.13,
      env: { attack: 0.9, decay: 0.6, sustain: 0.8, release: 1.2 },
      patterns: { P1: 'E3 = = = = = = = | = = = = = = = =', P2: 'C3 = = = = = = = | = = = = = = = =', P3: 'F3 = = = = = = = | E3 = = = = = = =', R: '. . . . . . . . | . . . . . . . .' },
    },
    glint: {
      wave: 'pulse', duty: 0.125, volume: 0.07,
      env: { attack: 0.003, decay: 0.3, sustain: 0.1, release: 0.5 },
      patterns: {
        G1: '. . . . E6 . . . | . . . . . . B5 .',
        G2: '. . . . . . . . | C6 . . . . . . .',
        G0: '. . . . . . . . | . . . . . . . .',
      },
    },
    perc: {
      wave: 'noise', volume: 0.08,
      patterns: {
        T1: '. . . . . . h . | . . . h . . . .',
        T2: '. . h . . . . . | . . . . . h . .',
      },
    },
  },
  order: [
    { pulse: 'A', deep: 'P1', glint: 'G0', perc: 'T1' },
    { pulse: 'A', deep: 'R', glint: 'G1', perc: 'T2' },
    { pulse: 'F', deep: 'P2', glint: 'G0', perc: 'T1' },
    { pulse: 'F', deep: 'R', glint: 'G2', perc: 'T2' },
    { pulse: 'A', deep: 'P1', glint: 'G1', perc: 'T1' },
    { pulse: 'A', deep: 'R', glint: 'G0', perc: 'T2' },
    { pulse: 'D', deep: 'P3', glint: 'G2', perc: 'T1' },
    { pulse: 'A', deep: 'R', glint: 'G0', perc: 'T2' },
  ],
};
