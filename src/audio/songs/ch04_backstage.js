/**
 * ch04_backstage — "Hospitality" (Chapter 4: the staging area and the Side Stage before the round).
 * Air conditioning with a chord in it. 60 BPM, 4/4, 8 bars, loops.
 * - `air` is the unit: a low sine that never stops.
 * - `c1` and `c2` are the chord in it, moving one note at a time.
 * - `ping` is something metal settling.
 */
export default {
  id: 'ch04_backstage',
  title: 'Hospitality',
  bpm: 60,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  volume: 0.8,
  channels: {
    air: {
      wave: 'sine', volume: 0.12,
      env: { attack: 0.5, decay: 0.1, sustain: 1, release: 0.5 },
      patterns: {
        A: 'C3 = = = = = = = | = = = = = = = =',
      },
    },
    c1: {
      wave: 'triangle', volume: 0.1,
      env: { attack: 0.6, decay: 0.2, sustain: 0.8, release: 0.6 },
      patterns: {
        X1: 'G3 = = = = = = = | = = = = = = = =',
        X2: 'A3 = = = = = = = | = = = = = = = =',
        X3: 'F3 = = = = = = = | = = = = = = = =',
      },
    },
    c2: {
      wave: 'sine', volume: 0.08,
      env: { attack: 0.8, decay: 0.2, sustain: 0.8, release: 0.8 },
      patterns: {
        Y1: 'E4 = = = = = = = | = = = = = = = =',
        Y2: 'E4 = = = = = = = | = = = = = = = =',
        Y3: 'D4 = = = = = = = | = = = = = = = =',
        Y0: '. . . . . . . . | . . . . . . . .',
      },
    },
    ping: {
      wave: 'pulse', duty: 0.125, volume: 0.04,
      env: { attack: 0.002, decay: 0.3, sustain: 0.05, release: 0.3 },
      patterns: {
        Q0: '. . . . . . . . | . . . . . . . .',
        Q1: '. . . . . . . . | . . B5 . . . . .',
        Q2: '. . . . G5 . . . | . . . . . . . .',
      },
    },
  },
  order: [
    { air: 'A', c1: 'X1', c2: 'Y1', ping: 'Q0' },
    { air: 'A', c1: 'X1', c2: 'Y1', ping: 'Q1' },
    { air: 'A', c1: 'X2', c2: 'Y2', ping: 'Q0' },
    { air: 'A', c1: 'X2', c2: 'Y0', ping: 'Q0' },
    { air: 'A', c1: 'X3', c2: 'Y3', ping: 'Q2' },
    { air: 'A', c1: 'X3', c2: 'Y3', ping: 'Q0' },
    { air: 'A', c1: 'X1', c2: 'Y1', ping: 'Q0' },
    { air: 'A', c1: 'X1', c2: 'Y0', ping: 'Q1' },
  ],
};
