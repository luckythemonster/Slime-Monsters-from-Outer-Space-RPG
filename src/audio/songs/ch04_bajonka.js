/**
 * ch04_bajonka — "Management" (Chapter 4: PRINCESS BAJONKA VS. PETE).
 * Pizzicato and a snare with the snares off. 108 BPM, 4/4, D minor, 8 bars, loops.
 * - `pizz` is the plucked bass, on its toes.
 * - `creep` answers it, two notes at a time.
 * - `speaker` is Shannon's speaker on the other side of the room: something soft and acoustic, original, never
 *   named. It is in this song so the two never drift.
 * - `snare` is a tom and a snare with the snares off.
 * It stops dead at the boot: the script cuts it.
 */
export default {
  id: 'ch04_bajonka',
  title: 'Management',
  bpm: 108,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  volume: 0.9,
  channels: {
    pizz: {
      wave: 'triangle', volume: 0.5,
      env: { attack: 0.002, decay: 0.08, sustain: 0.08, release: 0.04 },
      patterns: {
        D1: 'D3 . . A2 . . D3 . | F3 . . E3 . . C#3 .',
        D2: 'D3 . . A2 . . D3 . | F3 . . G3 . . A3 .',
        G1: 'G2 . . D3 . . G2 . | Bb2 . . A2 . . F#2 .',
        A1: 'A2 . . E3 . . A2 . | C#3 . . . A2 . . .',
      },
    },
    creep: {
      wave: 'pulse', duty: 0.125, volume: 0.1,
      env: { attack: 0.002, decay: 0.05, sustain: 0.1, release: 0.03 },
      patterns: {
        C0: '. . . . . . . . | . . . . . . . .',
        C1: '. . . . . . A4 . | . . D5 . . . . .',
        C2: '. . . . . . A4 . | . . F5 . E5 . D5 .',
        C3: '. . . . . . Bb4 . | . . D5 . . . . .',
        C4: '. . . . C#5 . . . | E5 . . . . . . .',
      },
    },
    speaker: {
      wave: 'sine', volume: 0.07,
      env: { attack: 0.02, decay: 0.2, sustain: 0.5, release: 0.2 },
      patterns: {
        S1: 'F4 = = = A4 = = = | C5 = = = A4 = = =',
        S2: 'F4 = = = A4 = = = | D5 = = = C5 = = =',
        S3: 'G4 = = = Bb4 = = = | D5 = = = Bb4 = = =',
        S4: 'E4 = = = A4 = = = | C#5 = = = = = = =',
      },
    },
    snare: {
      wave: 'noise', volume: 0.14,
      patterns: {
        N1: 'k . . . . . k . | . . s . . . . .',
        N2: 'k . . . . . k . | . . s . . s s .',
      },
    },
  },
  order: [
    { pizz: 'D1', creep: 'C0', speaker: 'S1', snare: 'N1' },
    { pizz: 'D2', creep: 'C1', speaker: 'S2', snare: 'N1' },
    { pizz: 'D1', creep: 'C0', speaker: 'S1', snare: 'N1' },
    { pizz: 'D2', creep: 'C2', speaker: 'S2', snare: 'N2' },
    { pizz: 'G1', creep: 'C3', speaker: 'S3', snare: 'N1' },
    { pizz: 'D1', creep: 'C1', speaker: 'S1', snare: 'N1' },
    { pizz: 'A1', creep: 'C4', speaker: 'S4', snare: 'N1' },
    { pizz: 'D2', creep: 'C0', speaker: 'S2', snare: 'N2' },
  ],
};
