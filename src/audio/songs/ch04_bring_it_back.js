/**
 * ch04_bring_it_back — "Bring It Back, Baby" (Chapter 4: the opening round, THE POOPOOPEEPEE MAN).
 * A twelve-bar jump blues in Bb, swung. 132 BPM, 4/4, three steps a beat (`swing: true`): the second eighth of
 * each beat is the third step. Loops.
 * - `bass` is Earl: the root on every swung eighth, held through the beat (the live audio check fails on a silent step). The fight leans on it (`swingVoice`).
 * - `horn` is the tune, played like it has been played four thousand times.
 * - `comp` is the session guitar: two notes, on two and four, every time.
 * - `ride` is the session drummer: the ride, the snare on two and four, the chart.
 */
export default {
  id: 'ch04_bring_it_back',
  title: 'Bring It Back, Baby',
  bpm: 132,
  beatsPerBar: 4,
  stepsPerBeat: 3,
  swing: true,
  swingVoice: 'bass',
  loop: true,
  volume: 0.9,
  channels: {
    bass: {
      wave: 'triangle', volume: 0.5,
      env: { attack: 0.003, decay: 0.09, sustain: 0.35, release: 0.05 },
      patterns: {
        Bb: 'Bb2 = Bb2 | Bb2 = Bb2 | Bb2 = Bb2 | Bb2 = Bb2',
        Eb: 'Eb2 = Eb2 | Eb2 = Eb2 | Eb2 = Eb2 | Eb2 = Eb2',
        F: 'F2 = F2 | F2 = F2 | F2 = F2 | F2 = F2',
        BbT: 'Bb2 = Bb2 | Bb2 = Bb2 | Bb2 = D3 | Eb3 = E3',
        FT: 'F2 = F2 | F2 = F2 | F2 = F2 | F2 = A2',
      },
    },
    horn: {
      wave: 'pulse', duty: 0.25, volume: 0.16,
      env: { attack: 0.006, decay: 0.08, sustain: 0.5, release: 0.06 },
      patterns: {
        H1: 'D4 . F4 | G4 . F4 | D4 = = | . . Bb3',
        H2: 'D4 . F4 | G4 . Ab4 | G4 = F4 | . . .',
        H3: 'G4 . Bb4 | C5 . Bb4 | G4 = = | . . Eb4',
        H4: 'G4 . Bb4 | C5 . Db5 | C5 = Bb4 | . . .',
        H5: 'A4 . C5 | D5 . C5 | A4 = F4 | . . .',
        H6: 'G4 . Bb4 | G4 . Eb4 | D4 = Bb3 | . . .',
        H7: 'Bb3 . D4 | F4 . D4 | Bb4! = = | = . .',
        H8: 'F4 . F4 | . . F4 | A4 . C5 | Eb5 = =',
      },
    },
    comp: {
      wave: 'pulse', duty: 0.5, volume: 0.07,
      env: { attack: 0.002, decay: 0.05, sustain: 0.1, release: 0.03 },
      patterns: {
        CB: '. . . | D4 . . | . . . | Ab4 . .',
        CE: '. . . | Db4 . . | . . . | G4 . .',
        CF: '. . . | Eb4 . . | . . . | A4 . .',
      },
    },
    ride: {
      wave: 'noise', volume: 0.26,
      patterns: {
        R1: 'k . h | s . h | k . h | s . h',
        R2: 'k . h | s . h | k . k | s . s',
        R3: 'c . h | s . h | k . h | s . h',
      },
    },
  },
  order: [
    { bass: 'Bb', horn: 'H1', comp: 'CB', ride: 'R3' },
    { bass: 'Bb', horn: 'H2', comp: 'CB', ride: 'R1' },
    { bass: 'Bb', horn: 'H1', comp: 'CB', ride: 'R1' },
    { bass: 'BbT', horn: 'H7', comp: 'CB', ride: 'R2' },
    { bass: 'Eb', horn: 'H3', comp: 'CE', ride: 'R1' },
    { bass: 'Eb', horn: 'H4', comp: 'CE', ride: 'R1' },
    { bass: 'Bb', horn: 'H1', comp: 'CB', ride: 'R1' },
    { bass: 'Bb', horn: 'H2', comp: 'CB', ride: 'R2' },
    { bass: 'F', horn: 'H5', comp: 'CF', ride: 'R1' },
    { bass: 'Eb', horn: 'H6', comp: 'CE', ride: 'R1' },
    { bass: 'Bb', horn: 'H7', comp: 'CB', ride: 'R1' },
    { bass: 'FT', horn: 'H8', comp: 'CF', ride: 'R2' },
  ],
};
