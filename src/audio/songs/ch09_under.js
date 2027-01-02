/**
 * ch09_under: "The Lid" (Chapter 9, the lower level). The boulevard's tune, heard through a floor: the same first four notes
 * with the major third taken down, over a bass that got here first. A pot, a pipe and somebody's radio keep the time.
 */
const env = (attack, decay, sustain, release) => ({ attack, decay, sustain, release });

export default {
  id: 'ch09_under',
  title: 'The Lid',
  bpm: 92,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  channels: {
    bass: {
      wave: 'triangle', volume: 0.42, env: env(0.006, 0.18, 0.65, 0.12),
      patterns: {
        A: 'G2 = = = = G2 . A#2 = = D2 = = F2 = .', B: 'C2 = = = = C2 . D#2 = = G2 = = F2 D2 .',
        C: 'D#2 = = = = D#2 . G2 = = A#2 = = G2 = .', D: 'D2 = = = = D2 . F#2 = = A2 = = C3 A2 F#2',
      },
    },
    skank: {
      wave: 'pulse', duty: 0.25, volume: 0.07, env: env(0.002, 0.07, 0.15, 0.05),
      patterns: {
        A: '. . G4 . . . G4 . . . G4 . . . G4 A#4', B: '. . D#4 . . . D#4 . . . D#4 . . . D#4 G4',
        C: '. . G4 . . . G4 . . . G4 . . . A#4 G4', D: '. . F#4 . . . F#4 . . . F#4 . . . A4 C5',
      },
    },
    skank2: {
      wave: 'pulse', duty: 0.25, volume: 0.05, env: env(0.002, 0.07, 0.15, 0.05),
      patterns: {
        A: '. . D4 . . . D4 . . . D4 . . . D4 .', B: '. . C4 . . . C4 . . . C4 . . . C4 .',
        C: '. . A#3 . . . A#3 . . . A#3 . . . D4 .', D: '. . A3 . . . A3 . . . A3 . . . D4 .',
      },
    },
    // Somebody's radio, a floor up: it has the boulevard's tune, and it is not sure of it.
    radio: {
      wave: 'pulse', duty: 0.125, volume: 0.085, env: env(0.012, 0.2, 0.5, 0.22),
      patterns: {
        R: '. . . . . . . . . . . . . . . .',
        A: 'G4 = A#4 . D5 = A#4 . C5 = A#4 . G4 = . .', B: 'G4 = A#4 . D5 = D#5 . D5 = = = . . A#4 .',
        C: 'D#5 = D5 . A#4 = G4 . A#4 = C5 . D5 = = .', D: 'A4 = C5 . D5 = C5 . A4 = = = F#4 = = .',
        E: 'G5 = = . F5 . D5 = = . A#4 . C5 = = .', F: 'D#5 = = . D5 . C5 = = . G4 . A#4 = = .',
        G: 'D5 = = = . . A#4 . G4 = = = . . F4 .', H: 'F#4 = = A4 = = C5 = = D5 = = F#5 = = .',
      },
    },
    pots: {
      wave: 'noise', volume: 0.1, env: env(0.001, 0.06, 0.05, 0.05),
      patterns: { A: 'k . . h . . h . s . . h . h . .', B: 'k . . h . . h . s . h h . h h .' },
    },
  },
  order: [
    ...['A', 'B', 'C', 'D'].map((b) => ({ bass: b, skank: b, skank2: b, radio: 'R', pots: b === 'D' ? 'B' : 'A' })),
    ...['A', 'B', 'C', 'D'].map((b) => ({ bass: b, skank: b, skank2: b, radio: b, pots: b === 'D' ? 'B' : 'A' })),
    ...['A', 'B', 'C', 'D'].map((b, i) => ({ bass: b, skank: b, skank2: b, radio: 'EFGH'[i], pots: b === 'D' ? 'B' : 'A' })),
    ...['A', 'B', 'C', 'D'].map((b) => ({ bass: b, skank: b, skank2: b, radio: b, pots: b === 'D' ? 'B' : 'A' })),
  ],
};
