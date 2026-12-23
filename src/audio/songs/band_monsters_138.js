/**
 * band_monsters_138 — "Monsters (in thirteen)" (Chapter 4: THE FINGER, phase 2, the band's own song on the Main
 * Stage). "Monsters" re-barred in thirteen the way Sticky counts it: 3 3 3 2 2 at 150 BPM to the quarter (300
 * eighths), G major. The riff is the demo's G and C downstrokes with the fifth on top, an accent on each group
 * (1, 4, 7, 10, 12). The bass holds each note into the next, so no step is silent. The vocal keeps the demo's
 * A-to-G shapes and lands on the accents. Bar 0 is the hit after the count (`loopStart: 1`).
 */
export default {
  id: 'band_monsters_138',
  title: 'Monsters (in thirteen)',
  bpm: 300,
  beatsPerBar: 13,
  stepsPerBeat: 2,
  accents: [1, 4, 7, 10, 12],
  loop: true,
  loopStart: 1,
  channels: {
    vox: {
      wave: 'pulse', duty: 0.5, volume: 0.26,
      env: { attack: 0.003, decay: 0.05, sustain: 0.8, release: 0.04 },
      vibrato: { rate: 5.5, depth: 16, delay: 0.12 },
      patterns: {
        VI: '. . . . . . | . . . . . . | . . . . . . | . . . . | . . . .',
        V1: 'A4 = . A4 = . | G4 = = = . . | A4 = . A4 = . | G4 = . . | D5 = = .',
        V2: 'A4 = . B4 = . | G4 = = = . . | E4 = . G4 = . | G4 = . . | A4 = = .',
        V3: 'C5 = = = . . | C5 = . G4 = . | C5 = = = . . | G5 = . . | G5 = = .',
        V4: 'A4 = . A4 = . | A4 = . E5 = . | G4 = = = . . | G4 = . . | G4 = = .',
      },
    },
    gtr: {
      wave: 'pulse', duty: 0.25, volume: 0.225,
      env: { attack: 0.002, decay: 0.04, sustain: 0.75, release: 0.03 },
      patterns: {
        GI: 'G3! = = = = = = = = = = = | . . . . . . . . . . . . . .',
        GG: 'G3! . G3 . G3 . | G3! . G3 . G3 . | G3! . G3 . D4 . | G3! . G3 . | G3! . G3 .',
        GC: 'C4! . C4 . C4 . | C4! . C4 . C4 . | C4! . C4 . G4 . | C4! . C4 . | C4! . C4 .',
        GD: 'D4! . D4 . D4 . | D4! . D4 . D4 . | D4! . D4 . A4 . | D4! . D4 . | D4! . D4 .',
      },
    },
    gtr5: {
      wave: 'pulse', duty: 0.125, volume: 0.14, transpose: 7,
      env: { attack: 0.002, decay: 0.04, sustain: 0.75, release: 0.03 },
      patterns: {
        GI: 'G3! = = = = = = = = = = = | . . . . . . . . . . . . . .',
        GG: 'G3! . G3 . G3 . | G3! . G3 . G3 . | G3! . G3 . G3 . | G3! . G3 . | G3! . G3 .',
        GC: 'C4! . C4 . C4 . | C4! . C4 . C4 . | C4! . C4 . C4 . | C4! . C4 . | C4! . C4 .',
        GD: 'D4! . D4 . D4 . | D4! . D4 . D4 . | D4! . D4 . D4 . | D4! . D4 . | D4! . D4 .',
      },
    },
    tri: {
      wave: 'triangle', volume: 0.5,
      env: { attack: 0.002, decay: 0.02, sustain: 0.9, release: 0.02 },
      patterns: {
        XI: 'G2! = = = = = = = = = = = | . . . . . . . . . . . . . .',
        XG: 'G2 = G2 = G3 = | G2 = G2 = G3 = | G2 = G2 = G3 = | G2 = G3 = | G2 = G2 =',
        XC: 'C2 = C2 = C3 = | C2 = C2 = C3 = | C2 = C2 = C3 = | C2 = C3 = | C2 = C2 =',
        XD: 'D2 = D2 = D3 = | D2 = D2 = D3 = | D2 = D2 = D3 = | D2 = D3 = | D2 = D2 =',
      },
    },
    noise: {
      wave: 'noise', volume: 0.32,
      patterns: {
        DI: 'c . . . . . | . . . . . . | . . . . . . | s . s . | s s s s',
        DA: 'k . h . h . | s . h . h . | k . h . k . | s . h . | s . h .',
        DF: 'k . h . h . | s . h . h . | k . s . s . | s s s . | s s s s',
      },
    },
  },
  order: [
    { vox: 'VI', gtr: 'GI', gtr5: 'GI', tri: 'XI', noise: 'DI' },
    { vox: 'V1', gtr: 'GG', gtr5: 'GG', tri: 'XG', noise: 'DA' },
    { vox: 'V2', gtr: 'GG', gtr5: 'GG', tri: 'XG', noise: 'DA' },
    { vox: 'V3', gtr: 'GC', gtr5: 'GC', tri: 'XC', noise: 'DA' },
    { vox: 'V4', gtr: 'GD', gtr5: 'GD', tri: 'XD', noise: 'DF' },
    { vox: 'V1', gtr: 'GG', gtr5: 'GG', tri: 'XG', noise: 'DA' },
    { vox: 'V2', gtr: 'GG', gtr5: 'GG', tri: 'XG', noise: 'DA' },
    { vox: 'V3', gtr: 'GC', gtr5: 'GC', tri: 'XC', noise: 'DA' },
    { vox: 'V4', gtr: 'GD', gtr5: 'GD', tri: 'XD', noise: 'DF' },
  ],
};
