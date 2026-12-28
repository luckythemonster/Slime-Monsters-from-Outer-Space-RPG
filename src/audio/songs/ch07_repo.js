/**
 * ch07_repo: "Former Planet" (Chapter 7, the Repo-Mech). A march with a hole in it. The hole is where the guitar goes:
 * `guitar` and `lead` are the first two in `thin`, so the fight opens without them and the first swing fills it in.
 * 132 BPM, 4/4, E minor, 8 bars, loops.
 */
export default {
  id: 'ch07_repo',
  title: 'Former Planet',
  bpm: 132,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  thin: ['lead', 'guitar'],
  channels: {
    bass: {
      wave: 'triangle', volume: 0.4,
      env: { attack: 0.004, decay: 0.1, sustain: 0.5, release: 0.05 },
      patterns: {
        E: 'E2 . . . E2 . . E2 | B1 . . . B1 . . .',
        C: 'C2 . . . C2 . . C2 | G1 . . . G1 . . .',
        A: 'A1 . . . A1 . . A1 | B1 . . . B1 . D2 .',
        S: 'E2 . . . . . . . | . . . . . . . .',
      },
    },
    brass: {
      wave: 'pulse', duty: 0.5, volume: 0.1,
      env: { attack: 0.02, decay: 0.12, sustain: 0.6, release: 0.08 },
      patterns: {
        E: 'E3 = . E3 G3 = = . | F#3 = . E3 D3 = . .',
        C: 'C3 = . C3 E3 = = . | D3 = . C3 B2 = . .',
        A: 'A2 = . A2 C3 = = . | B2 = = = D#3 = = .',
        S: '. . . . . . . . | . . . . . . . .',
      },
    },
    guitar: {
      wave: 'sawtooth', volume: 0.17,
      env: { attack: 0.003, decay: 0.1, sustain: 0.7, release: 0.04 },
      patterns: {
        E: 'E3 E3 . E3 E3 . E3 E3 | G3 = . G3 A3 = B3 .',
        C: 'C3 C3 . C3 C3 . C3 C3 | D3 = . D3 E3 = G3 .',
        A: 'A2 A2 . A2 A2 . A2 A2 | B2 = B2 = D#3 = F#3 =',
        S: 'E3! = = = = = = = | = = = = D3 = B2 =',
      },
    },
    lead: {
      wave: 'pulse', duty: 0.25, volume: 0.1,
      env: { attack: 0.006, decay: 0.15, sustain: 0.6, release: 0.1 },
      vibrato: { rate: 6, depth: 14, delay: 0.12 },
      patterns: {
        L1: 'B4 = = . G4 . A4 . | B4 = . D5 = = . .',
        L2: 'E5 = = . D5 . B4 . | A4 = . G4 = = . .',
        L3: 'A4 = C5 = E5 = = . | D#5 = = = F#5 = = .',
        S: 'E5! = = = = = = = | = = = = . . . .',
      },
    },
    drum: {
      wave: 'noise', volume: 0.3,
      patterns: { M: 'k . . . s . s s | k . k . s . . .', F: 'k . s s s . s s | k . s . s s s s', S: 'k! . . . . . . . | . . . . s s s s' },
    },
  },
  order: [
    { bass: 'E', brass: 'E', guitar: 'E', lead: 'L1', drum: 'M' },
    { bass: 'C', brass: 'C', guitar: 'C', lead: 'L2', drum: 'M' },
    { bass: 'E', brass: 'E', guitar: 'E', lead: 'L1', drum: 'M' },
    { bass: 'A', brass: 'A', guitar: 'A', lead: 'L3', drum: 'F' },
    { bass: 'E', brass: 'E', guitar: 'E', lead: 'L2', drum: 'M' },
    { bass: 'C', brass: 'C', guitar: 'C', lead: 'L1', drum: 'M' },
    { bass: 'A', brass: 'A', guitar: 'A', lead: 'L3', drum: 'F' },
    { bass: 'S', brass: 'S', guitar: 'S', lead: 'S', drum: 'S' },
  ],
};
