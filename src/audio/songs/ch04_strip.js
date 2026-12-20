/**
 * ch04_strip — "Limited Time" (Chapter 4: the Strip and the festival grounds).
 * A bazaar in a hurry. 152 BPM, 4/4, E Phrygian dominant, 8 bars, loops.
 * - `bass` walks the stalls and never stops moving.
 * - `lead` is the tune, a reed in a hurry.
 * - `hawk` is somebody shouting a price over it.
 * - `perc` is hand drums and a tambourine.
 * Indoors it gives up a voice (`thin`): the hawker first, then the lead.
 */
export default {
  id: 'ch04_strip',
  title: 'Limited Time',
  bpm: 152,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  volume: 0.85,
  thin: ['hawk', 'lead'],
  channels: {
    bass: {
      wave: 'triangle', volume: 0.42,
      env: { attack: 0.003, decay: 0.08, sustain: 0.3, release: 0.05 },
      patterns: {
        E: 'E2 . E2 E3 . E2 . E2 | F2 . E2 . E3 . D3 .',
        F: 'F2 . F2 F3 . F2 . F2 | G#2 . F2 . F3 . E3 .',
        A: 'A2 . A2 A3 . A2 . A2 | B2 . A2 . G#2 . F2 .',
        D: 'D3 . D3 D2 . D3 . D3 | C3 . D3 . F2 . G#2 .',
      },
    },
    lead: {
      wave: 'pulse', duty: 0.25, volume: 0.15,
      env: { attack: 0.004, decay: 0.07, sustain: 0.45, release: 0.05 },
      patterns: {
        L1: 'E4 . G#4 A4 . B4 . C5 | B4 = A4 . G#4 . F4 .',
        L2: 'E4 . G#4 A4 . B4 . D5 | C5 = B4 . A4 . G#4 .',
        L3: 'F4 . A4 C5 . D5 . E5 | F5 = E5 . D5 . C5 .',
        L4: 'B4 . A4 G#4 . F4 . E4 | = = = . . . . .',
        L5: 'A4 . C5 E5 . D5 . C5 | B4 = A4 . G#4 . F4 .',
        L6: 'D5 . C5 B4 . A4 . G#4 | F4 = E4 . D4 . E4 .',
      },
    },
    hawk: {
      wave: 'pulse', duty: 0.125, volume: 0.07,
      env: { attack: 0.002, decay: 0.05, sustain: 0.2, release: 0.04 },
      patterns: {
        H1: '. . . . . . B5 . | . . . . B5 . G#5 .',
        H2: '. . E6 . . . . . | . . D6 . . . . .',
        H0: '. . . . . . . . | . . . . . . . .',
      },
    },
    perc: {
      wave: 'noise', volume: 0.22,
      patterns: {
        P1: 'k . h h s . h k | . k h h s . h h',
        P2: 'k . h h s . h k | . k h . s s o .',
      },
    },
  },
  order: [
    { bass: 'E', lead: 'L1', hawk: 'H0', perc: 'P1' },
    { bass: 'E', lead: 'L2', hawk: 'H1', perc: 'P1' },
    { bass: 'F', lead: 'L3', hawk: 'H0', perc: 'P1' },
    { bass: 'E', lead: 'L4', hawk: 'H2', perc: 'P2' },
    { bass: 'A', lead: 'L5', hawk: 'H0', perc: 'P1' },
    { bass: 'A', lead: 'L5', hawk: 'H1', perc: 'P1' },
    { bass: 'D', lead: 'L6', hawk: 'H0', perc: 'P1' },
    { bass: 'E', lead: 'L4', hawk: 'H2', perc: 'P2' },
  ],
};
