/**
 * ch04_main_stage — "House Music" (Chapter 4: the Main Stage before the final).
 * A house PA playing nothing in particular between bands. 96 BPM, 4/4, 8 bars, loops. A soft two-chord pad, a
 * kick that never commits, and a little lead that sounds like it is from a playlist nobody chose.
 */
export default {
  id: 'ch04_main_stage',
  title: 'House Music',
  bpm: 96,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  volume: 0.8,
  channels: {
    pad: {
      wave: 'triangle', volume: 0.14,
      env: { attack: 0.3, decay: 0.2, sustain: 0.8, release: 0.4 },
      patterns: {
        P1: 'D4 = = = = = = = | = = = = = = = =',
        P2: 'C4 = = = = = = = | = = = = = = = =',
      },
    },
    pad2: {
      wave: 'sine', volume: 0.1,
      env: { attack: 0.4, decay: 0.2, sustain: 0.8, release: 0.5 },
      patterns: {
        Q1: 'F#4 = = = = = = = | = = = = = = = =',
        Q2: 'E4 = = = = = = = | = = = = = = = =',
      },
    },
    lead: {
      wave: 'pulse', duty: 0.25, volume: 0.08,
      env: { attack: 0.01, decay: 0.12, sustain: 0.3, release: 0.1 },
      patterns: {
        L0: '. . . . . . . . | . . . . . . . .',
        L1: '. . A4 . . . F#4 . | . . E4 . . . . .',
        L2: '. . G4 . . . E4 . | . . D4 . . . . .',
      },
    },
    tri: {
      wave: 'triangle', volume: 0.35,
      env: { attack: 0.01, decay: 0.05, sustain: 0.8, release: 0.1 },
      patterns: {
        B1: 'D2 = = = = = = . | D2 = = = = = = .',
        B2: 'C2 = = = = = = . | C2 = = = = = = .',
      },
    },
    noise: {
      wave: 'noise', volume: 0.18,
      patterns: {
        D1: 'k . . . h . . . | k . . . h . . .',
      },
    },
  },
  order: [
    { pad: 'P1', pad2: 'Q1', lead: 'L0', tri: 'B1', noise: 'D1' },
    { pad: 'P2', pad2: 'Q2', lead: 'L0', tri: 'B2', noise: 'D1' },
    { pad: 'P1', pad2: 'Q1', lead: 'L1', tri: 'B1', noise: 'D1' },
    { pad: 'P2', pad2: 'Q2', lead: 'L2', tri: 'B2', noise: 'D1' },
    { pad: 'P1', pad2: 'Q1', lead: 'L0', tri: 'B1', noise: 'D1' },
    { pad: 'P2', pad2: 'Q2', lead: 'L0', tri: 'B2', noise: 'D1' },
    { pad: 'P1', pad2: 'Q1', lead: 'L1', tri: 'B1', noise: 'D1' },
    { pad: 'P2', pad2: 'Q2', lead: 'L2', tri: 'B2', noise: 'D1' },
  ],
};
