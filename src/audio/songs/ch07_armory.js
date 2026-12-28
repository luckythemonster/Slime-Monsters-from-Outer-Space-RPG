/**
 * ch07_armory: "Inventory" (Chapter 7, the armory and the vault). The field's pulse with Sticky's hammer missing, and a
 * strip light where it was. 84 BPM, 4/4, A minor, 6 bars, loops.
 */
export default {
  id: 'ch07_armory',
  title: 'Inventory',
  bpm: 84,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  volume: 0.85,
  thin: ['light'],
  channels: {
    pulse: {
      wave: 'triangle', volume: 0.34,
      env: { attack: 0.006, decay: 0.16, sustain: 0.15, release: 0.12 },
      patterns: { A: 'A2 . . A2 . . . . | A2 . . A2 . . . .', B: 'A#2 . . A#2 . . . . | A2 . . A2 . . . .', E: 'E2 . . E2 . . . . | F2 . . F2 . . E2 .' },
    },
    deep: {
      wave: 'sine', volume: 0.12,
      env: { attack: 0.9, decay: 0.6, sustain: 0.8, release: 1.2 },
      patterns: { P1: 'E3 = = = = = = = | = = = = = = = =', P2: 'F3 = = = = = = = | E3 = = = = = = =', R: '. . . . . . . . | . . . . . . . .' },
    },
    light: {
      wave: 'pulse', duty: 0.125, volume: 0.045,
      env: { attack: 0.002, decay: 0.05, sustain: 0.4, release: 0.03 },
      patterns: { L1: '. . . . A#5 . A#5 A#5 | . . . . . . . .', L2: '. . . . . . . . | . A#5 A#5 . . . . .', L0: '. . . . . . . . | . . . . . . . .' },
    },
  },
  order: [
    { pulse: 'A', deep: 'P1', light: 'L0' },
    { pulse: 'A', deep: 'R', light: 'L1' },
    { pulse: 'B', deep: 'P2', light: 'L0' },
    { pulse: 'A', deep: 'R', light: 'L0' },
    { pulse: 'E', deep: 'P2', light: 'L2' },
    { pulse: 'A', deep: 'P1', light: 'L0' },
  ],
};
