/**
 * ch03_yachts — "Bossa for a Boat Show" (Chapter 3, the approach, CS3-21).
 * Lounge: the bossa preset on an expensive keyboard. 100 BPM, 4/4, eight bars, C major: Fmaj7 | Em7 A7 | Dm7 | G7 |
 * Cmaj7 | Am7 | Dm7 G7 | Cmaj7. Three sine voices comp the chords on the bossa rhythm, the bass walks root and
 * fifth, a soft pulse plays the tune with a slow vibrato, and the preset's drums are a quiet brush and a rim click.
 */
export default {
  id: 'ch03_yachts',
  title: 'Bossa for a Boat Show',
  bpm: 100,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  channels: {
    ep1: {
      wave: 'sine', volume: 0.16,
      env: { attack: 0.004, decay: 0.25, sustain: 0.35, release: 0.2 },
      patterns: {
        P1: 'A3 = . A3 = . A3 = | . . A3 = . A3 = .',
        P2: 'G3 = . G3 = . G3 = | . . G3 = . G3 = .',
        P3: 'F3 = . F3 = . F3 = | . . F3 = . F3 = .',
        P4: 'F3 = . F3 = . F3 = | . . F3 = . F3 = .',
        P5: 'E3 = . E3 = . E3 = | . . E3 = . E3 = .',
        P6: 'E3 = . E3 = . E3 = | . . E3 = . E3 = .',
        P7: 'F3 = . F3 = . F3 = | . . F3 = . F3 = .',
        P8: 'E3 = . E3 = . E3 = | . . E3 = . E3 = .',
      },
    },
    ep2: {
      wave: 'sine', volume: 0.14,
      env: { attack: 0.004, decay: 0.25, sustain: 0.35, release: 0.2 },
      patterns: {
        P1: 'C4 = . C4 = . C4 = | . . C4 = . C4 = .',
        P2: 'B3 = . B3 = . B3 = | . . C#4 = . C#4 = .',
        P3: 'A3 = . A3 = . A3 = | . . A3 = . A3 = .',
        P4: 'B3 = . B3 = . B3 = | . . B3 = . B3 = .',
        P5: 'G3 = . G3 = . G3 = | . . G3 = . G3 = .',
        P6: 'G3 = . G3 = . G3 = | . . G3 = . G3 = .',
        P7: 'A3 = . A3 = . A3 = | . . B3 = . B3 = .',
        P8: 'G3 = . G3 = . G3 = | . . G3 = . G3 = .',
      },
    },
    ep3: {
      wave: 'sine', volume: 0.13,
      env: { attack: 0.004, decay: 0.25, sustain: 0.35, release: 0.2 },
      patterns: {
        P1: 'E4 = . E4 = . E4 = | . . E4 = . E4 = .',
        P2: 'D4 = . D4 = . D4 = | . . E4 = . E4 = .',
        P3: 'C4 = . C4 = . C4 = | . . C4 = . C4 = .',
        P4: 'D4 = . D4 = . D4 = | . . D4 = . D4 = .',
        P5: 'B3 = . B3 = . B3 = | . . B3 = . B3 = .',
        P6: 'C4 = . C4 = . C4 = | . . C4 = . C4 = .',
        P7: 'C4 = . C4 = . C4 = | . . D4 = . D4 = .',
        P8: 'B3 = . B3 = . B3 = | . . B3 = . B3 = .',
      },
    },
    bass: {
      wave: 'triangle', volume: 0.45,
      env: { attack: 0.004, decay: 0.2, sustain: 0.5, release: 0.08 },
      patterns: {
        B1: 'F2 = = = = = C3 = | F2 = = = = = C3 =',
        B2: 'E2 = = = = = B2 = | A2 = = = = = E2 =',
        B3: 'D2 = = = = = A2 = | D2 = = = = = A2 =',
        B4: 'G2 = = = = = D2 = | G2 = = = = = D2 =',
        B5: 'C2 = = = = = G2 = | C2 = = = = = G2 =',
        B6: 'A2 = = = = = E2 = | A2 = = = = = E2 =',
        B7: 'D2 = = = = = A2 = | G2 = = = = = D2 =',
        B8: 'C2 = = = = = G2 = | C2 = = = = = G2 =',
      },
    },
    tune: {
      wave: 'pulse', duty: 0.5, volume: 0.13,
      env: { attack: 0.03, decay: 0.2, sustain: 0.7, release: 0.15 },
      vibrato: { rate: 4.5, depth: 14, delay: 0.2 },
      patterns: {
        M1: 'E5 = = = = = D5 = | C5 = = = A4 = = .',
        M2: 'B4 = = = G4 = = . | A4 = = = C#5 = = .',
        M3: 'D5 = = = = = C5 = | A4 = = = F4 = = .',
        M4: 'G4 = = = A4 = B4 = | D5 = = = = = = .',
        M5: 'E5 = = = = = G5 = | E5 = = = D5 = = .',
        M6: 'C5 = = = = = B4 = | A4 = = = G4 = = .',
        M7: 'F4 = = = A4 = = . | B4 = = = D5 = = .',
        M8: 'C5 = = = = = = = | = = = = . . . .',
      },
    },
    brush: {
      wave: 'noise', volume: 0.12,
      patterns: {
        K: 'k . h . h k h . | k . h . h . h h',
      },
    },
    rim: {
      wave: 'noise', volume: 0.07,
      patterns: {
        R: 's . . s . . s . | . . s . . s . .',
      },
    },
  },
  order: [
    { ep1: 'P1', ep2: 'P1', ep3: 'P1', bass: 'B1', tune: 'M1', brush: 'K', rim: 'R' },
    { ep1: 'P2', ep2: 'P2', ep3: 'P2', bass: 'B2', tune: 'M2', brush: 'K', rim: 'R' },
    { ep1: 'P3', ep2: 'P3', ep3: 'P3', bass: 'B3', tune: 'M3', brush: 'K', rim: 'R' },
    { ep1: 'P4', ep2: 'P4', ep3: 'P4', bass: 'B4', tune: 'M4', brush: 'K', rim: 'R' },
    { ep1: 'P5', ep2: 'P5', ep3: 'P5', bass: 'B5', tune: 'M5', brush: 'K', rim: 'R' },
    { ep1: 'P6', ep2: 'P6', ep3: 'P6', bass: 'B6', tune: 'M6', brush: 'K', rim: 'R' },
    { ep1: 'P7', ep2: 'P7', ep3: 'P7', bass: 'B7', tune: 'M7', brush: 'K', rim: 'R' },
    { ep1: 'P8', ep2: 'P8', ep3: 'P8', bass: 'B8', tune: 'M8', brush: 'K', rim: 'R' },
  ],
};
