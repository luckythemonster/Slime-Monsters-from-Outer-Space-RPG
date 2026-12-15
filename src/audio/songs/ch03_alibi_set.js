/**
 * ch03_alibi_set — "Steven Alibi (live)" (Chapter 3, scenes 12 and 13).
 * Drum machines and one osmium note. 120 BPM exactly, 4/4, 8 bars, loops.
 * No swing, no accents, no change in velocity, no fill. Every bar of the kit is the same bar. Nothing is wrong
 * with it, and that is the whole problem.
 * - `kick`, `clap` and `hats` are three machines, each on its own channel, each with one pattern.
 * - `seq` is a 25% pulse sequence that never varies its gate: four bars of the same shape on four roots.
 * - `bass` doubles the roots in eighths on a 50% pulse.
 * - `osmium` is one note, a sine on E3, struck once at the top of the loop and held for all eight bars.
 */
const SAME = (n) => `= = = = = = = = | = = = = = = = =`.replace(/^=/, n);

export default {
  id: 'ch03_alibi_set',
  title: 'Steven Alibi (live)',
  bpm: 120,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  channels: {
    kick: { wave: 'noise', volume: 0.4, patterns: { K: 'k . . . k . . . | k . . . k . . .' } },
    clap: { wave: 'noise', volume: 0.22, patterns: { C: '. . . . s . . . | . . . . s . . .' } },
    hats: { wave: 'noise', volume: 0.12, patterns: { H: 'h . h . h . h . | h . h . h . h .' } },
    seq: {
      wave: 'pulse', duty: 0.25, volume: 0.1,
      env: { attack: 0.002, decay: 0.05, sustain: 0.3, release: 0.02 },
      patterns: {
        A: 'A4 . E5 . A5 . E5 . | A4 . E5 . A5 . E5 .',
        F: 'F4 . C5 . F5 . C5 . | F4 . C5 . F5 . C5 .',
        C: 'C5 . G5 . C6 . G5 . | C5 . G5 . C6 . G5 .',
        G: 'G4 . D5 . G5 . D5 . | G4 . D5 . G5 . D5 .',
      },
    },
    bass: {
      wave: 'pulse', duty: 0.5, volume: 0.16,
      env: { attack: 0.002, decay: 0.05, sustain: 0.6, release: 0.02 },
      patterns: {
        A: 'A2 . A2 . A2 . A2 . | A2 . A2 . A2 . A2 .',
        F: 'F2 . F2 . F2 . F2 . | F2 . F2 . F2 . F2 .',
        C: 'C3 . C3 . C3 . C3 . | C3 . C3 . C3 . C3 .',
        G: 'G2 . G2 . G2 . G2 . | G2 . G2 . G2 . G2 .',
      },
    },
    osmium: {
      wave: 'sine', volume: 0.2,
      env: { attack: 0.005, decay: 0.5, sustain: 0.55, release: 0.6 },
      patterns: { STRIKE: SAME('E3'), HOLD: SAME('=') },
    },
  },
  order: [
    { kick: 'K', clap: 'C', hats: 'H', seq: 'A', bass: 'A', osmium: 'STRIKE' },
    { kick: 'K', clap: 'C', hats: 'H', seq: 'F', bass: 'F', osmium: 'HOLD' },
    { kick: 'K', clap: 'C', hats: 'H', seq: 'C', bass: 'C', osmium: 'HOLD' },
    { kick: 'K', clap: 'C', hats: 'H', seq: 'G', bass: 'G', osmium: 'HOLD' },
    { kick: 'K', clap: 'C', hats: 'H', seq: 'A', bass: 'A', osmium: 'HOLD' },
    { kick: 'K', clap: 'C', hats: 'H', seq: 'F', bass: 'F', osmium: 'HOLD' },
    { kick: 'K', clap: 'C', hats: 'H', seq: 'C', bass: 'C', osmium: 'HOLD' },
    { kick: 'K', clap: 'C', hats: 'H', seq: 'G', bass: 'G', osmium: 'HOLD' },
  ],
};
