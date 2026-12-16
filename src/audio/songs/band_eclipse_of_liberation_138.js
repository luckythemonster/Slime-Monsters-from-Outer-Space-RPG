/**
 * band_eclipse_of_liberation_138 — "Eclipse of Liberation (in thirteen)" (Chapter 3, the Dome).
 * The band's song re-barred for a drummer who cannot play in four: 3 3 3 2 2 at 150 BPM to the quarter (300
 * eighths), F# minor. The riff is straight eighth downstrokes with the fifth on top, an accent on each group; the
 * bass holds each note into the next, so the room never goes quiet between strokes. The vocal line keeps the demo's
 * shapes (F#, C#, D, E; B for the turn) and lands on the accents. Bar 0 is the hit after Lucky's "1, 2, 3, 4!"
 * (`loopStart: 1`).
 */
export default {
  id: 'band_eclipse_of_liberation_138',
  title: 'Eclipse of Liberation (in thirteen)',
  bpm: 300,
  beatsPerBar: 13,
  stepsPerBeat: 2,
  accents: [1, 4, 7, 10, 12],
  loop: true,
  loopStart: 1,
  channels: {
    vox: {
      wave: 'pulse', duty: 0.5, volume: 0.3,
      env: { attack: 0.003, decay: 0.05, sustain: 0.8, release: 0.04 },
      vibrato: { rate: 5.5, depth: 16, delay: 0.12 },
      patterns: {
        VI: '. . . . . . | . . . . . . | . . . . . . | . . . . | . . . .',
        V1: 'F#4 = . F#4 = . | C#5 = = = . . | F#4 = . F#4 = . | F#4 = . . | C#5 = = .',
        V2: 'F#4 = . C#5 = . | C#5 = = = . . | F#4 = . F#4 = . | F#4 = . . | C#5 = = .',
        V3: 'D5 = = = . . | D5 = . A4 = . | F#4 = = = . . | A4 = . . | D5 = = .',
        V4: 'E5 = = = . . | D5 = . B4 = . | G#4 = = = . . | B4 = . . | E5 = = .',
        V5: 'F#5 = = = = = | = = = = . . | F#5 = . E5 = . | C#5 = . . | A4 = = .',
        V6: 'F#4 = . A4 = . | C#5 = = = . . | E5 = . C#5 = . | A4 = . . | F#4 = = .',
        V7: 'D#5 = = = . . | D#5 = . B4 = . | F#4 = = = . . | B4 = . . | D#5 = = .',
        V8: 'E5 = = = . . | E5 = . G#4 = . | B4 = = = . . | C#5~ = = = | = = = .',
      },
    },
    gtr: {
      wave: 'pulse', duty: 0.25, volume: 0.26,
      env: { attack: 0.002, decay: 0.04, sustain: 0.75, release: 0.03 },
      patterns: {
        GI: 'F#3! = = = = = = = = = = = | . . . . . . . . . . . . . .',
        GFs: 'F#3! . F#3 . F#3 . | F#3! . F#3 . F#3 . | F#3! . F#3 . F#3 . | F#3! . F#3 . | F#3! . F#3 .',
        GD: 'D3! . D3 . D3 . | D3! . D3 . D3 . | D3! . D3 . D3 . | D3! . D3 . | D3! . D3 .',
        GE: 'E3! . E3 . E3 . | E3! . E3 . E3 . | E3! . E3 . E3 . | E3! . E3 . | E3! . E3 .',
        GB: 'B2! . B2 . B2 . | B2! . B2 . B2 . | B2! . B2 . B2 . | B2! . B2 . | B2! . B2 .',
      },
    },
    gtr5: {
      wave: 'pulse', duty: 0.125, volume: 0.14, transpose: 7,
      env: { attack: 0.002, decay: 0.04, sustain: 0.75, release: 0.03 },
      patterns: {
        GI: 'F#3! = = = = = = = = = = = | . . . . . . . . . . . . . .',
        GFs: 'F#3! . F#3 . F#3 . | F#3! . F#3 . F#3 . | F#3! . F#3 . F#3 . | F#3! . F#3 . | F#3! . F#3 .',
        GD: 'D3! . D3 . D3 . | D3! . D3 . D3 . | D3! . D3 . D3 . | D3! . D3 . | D3! . D3 .',
        GE: 'E3! . E3 . E3 . | E3! . E3 . E3 . | E3! . E3 . E3 . | E3! . E3 . | E3! . E3 .',
        GB: 'B2! . B2 . B2 . | B2! . B2 . B2 . | B2! . B2 . B2 . | B2! . B2 . | B2! . B2 .',
      },
    },
    tri: {
      wave: 'triangle', volume: 0.6,
      env: { attack: 0.002, decay: 0.02, sustain: 0.9, release: 0.02 },
      patterns: {
        XI: 'F#2! = = = = = = = = = = = | . . . . . . . . . . . . . .',
        XFs: 'F#2 = F#2 = F#3 = | F#2 = F#2 = F#3 = | F#2 = F#2 = F#3 = | F#2 = F#3 = | F#2 = F#2 =',
        XD: 'D2 = D2 = D3 = | D2 = D2 = D3 = | D2 = D2 = D3 = | D2 = D3 = | D2 = D2 =',
        XE: 'E2 = E2 = E3 = | E2 = E2 = E3 = | E2 = E2 = E3 = | E2 = E3 = | E2 = E2 =',
        XB: 'B1 = B1 = B2 = | B1 = B1 = B2 = | B1 = B1 = B2 = | B1 = B2 = | B1 = B1 =',
      },
    },
    noise: {
      wave: 'noise', volume: 0.4,
      patterns: {
        DI: 'c . . . . . | . . . . . . | . . . . . . | s . s . | s s s s',
        DC: 'c . h . h . | s . h . h . | k . h . k . | s . h . | s . h .',
        DA: 'k . h . h . | s . h . h . | k . h . k . | s . h . | s . h .',
        DF: 'k . h . h . | s . h . h . | k . s . s . | s s s . | s s s s',
      },
    },
  },
  order: [
    { vox: 'VI', gtr: 'GI', gtr5: 'GI', tri: 'XI', noise: 'DI' },
    { vox: 'V1', gtr: 'GFs', gtr5: 'GFs', tri: 'XFs', noise: 'DC' },
    { vox: 'V2', gtr: 'GFs', gtr5: 'GFs', tri: 'XFs', noise: 'DA' },
    { vox: 'V3', gtr: 'GD', gtr5: 'GD', tri: 'XD', noise: 'DA' },
    { vox: 'V4', gtr: 'GE', gtr5: 'GE', tri: 'XE', noise: 'DF' },
    { vox: 'V5', gtr: 'GFs', gtr5: 'GFs', tri: 'XFs', noise: 'DA' },
    { vox: 'V6', gtr: 'GFs', gtr5: 'GFs', tri: 'XFs', noise: 'DA' },
    { vox: 'V7', gtr: 'GB', gtr5: 'GB', tri: 'XB', noise: 'DA' },
    { vox: 'V8', gtr: 'GE', gtr5: 'GE', tri: 'XE', noise: 'DF' },
  ],
};
