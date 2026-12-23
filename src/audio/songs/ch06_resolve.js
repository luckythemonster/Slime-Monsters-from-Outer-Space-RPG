/**
 * ch06_resolve — "Resolve" (the end of Chapter 6). Two low notes, and then the first bar of the title song at
 * half its speed, on a synthesizer that came with the couch. It plays once. A major, 95 BPM, 4/4, four bars.
 */
export default {
  id: 'ch06_resolve',
  title: 'Resolve',
  bpm: 95,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: false,
  channels: {
    low: {
      wave: 'triangle', volume: 0.5,
      env: { attack: 0.02, decay: 0.4, sustain: 0.8, release: 0.6 },
      patterns: { L1: 'A2 = = = = = = = | = = = = = = . .', L2: 'E2 = = = = = = = | = = = = = = . .', L3: 'A2 = = = = = = = | = = = = = = = =', L4: '= = = = = = = = | = = = = = = . .' },
    },
    synth: {
      wave: 'pulse', duty: 0.125, volume: 0.2,
      env: { attack: 0.01, decay: 0.3, sustain: 0.6, release: 0.3 },
      vibrato: { rate: 5, depth: 8, delay: 0.3 },
      patterns: { M1: 'E5 = . E5 = . C#5 = | A4 = . C#5 = E5 = =', M2: '= = = = = = = = | = = = = . . . .' },
    },
    pad: {
      wave: 'sine', volume: 0.12,
      env: { attack: 0.6, decay: 0.5, sustain: 0.8, release: 1 },
      patterns: { P1: 'C#4 = = = = = = = | = = = = = = = =', P2: '= = = = = = = = | = = = = . . . .' },
    },
  },
  order: [
    { low: 'L1' }, { low: 'L2' },
    { low: 'L3', synth: 'M1', pad: 'P1' }, { low: 'L4', synth: 'M2', pad: 'P2' },
  ],
};
