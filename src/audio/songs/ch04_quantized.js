/**
 * ch04_quantized — "Calibrated" (Chapter 4: THE GREAT BIG THING, phase 1, Alibi on the Main Stage).
 * 120 BPM, 4/4, every voice hard on the grid. The bass is Greg: the root on every quarter, held to the next.
 * A minor, i VI VII i. Nothing swings, nothing pushes, nothing is late. That is the problem with it.
 */
export default {
  id: 'ch04_quantized',
  title: 'Calibrated',
  bpm: 120,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  channels: {
    lead: {
      wave: 'pulse', duty: 0.125, volume: 0.2,
      env: { attack: 0.002, decay: 0.06, sustain: 0.6, release: 0.03 },
      patterns: {
        L1: 'A4 . . . E5 . . . | A4 . . . E5 . . .',
        L2: 'F4 . . . C5 . . . | F4 . . . C5 . . .',
        L3: 'G4 . . . D5 . . . | G4 . . . B4 . . .',
        L4: 'A4 . . . A4 . . . | A4 . . . . . . .',
      },
    },
    arp: {
      wave: 'pulse', duty: 0.25, volume: 0.14,
      env: { attack: 0.002, decay: 0.04, sustain: 0.5, release: 0.02 },
      patterns: {
        P1: 'A3 . C4 . E4 . C4 . | A3 . C4 . E4 . C4 .',
        P2: 'F3 . A3 . C4 . A3 . | F3 . A3 . C4 . A3 .',
        P3: 'G3 . B3 . D4 . B3 . | G3 . B3 . D4 . B3 .',
      },
    },
    tri: {
      wave: 'triangle', volume: 0.55,
      env: { attack: 0.002, decay: 0.02, sustain: 0.9, release: 0.02 },
      patterns: {
        BA: 'A2 = = = A2 = = = | A2 = = = A2 = = =',
        BF: 'F2 = = = F2 = = = | F2 = = = F2 = = =',
        BG: 'G2 = = = G2 = = = | G2 = = = G2 = = =',
      },
    },
    noise: {
      wave: 'noise', volume: 0.35,
      patterns: {
        D1: 'k . h . s . h . | k . h . s . h .',
        D2: 'k . h . s . h . | k . k . s . s .',
      },
    },
  },
  order: [
    { lead: 'L1', arp: 'P1', tri: 'BA', noise: 'D1' },
    { lead: 'L2', arp: 'P2', tri: 'BF', noise: 'D1' },
    { lead: 'L3', arp: 'P3', tri: 'BG', noise: 'D1' },
    { lead: 'L4', arp: 'P1', tri: 'BA', noise: 'D2' },
    { lead: 'L1', arp: 'P1', tri: 'BA', noise: 'D1' },
    { lead: 'L2', arp: 'P2', tri: 'BF', noise: 'D1' },
    { lead: 'L3', arp: 'P3', tri: 'BG', noise: 'D1' },
    { lead: 'L4', arp: 'P1', tri: 'BA', noise: 'D2' },
  ],
};
