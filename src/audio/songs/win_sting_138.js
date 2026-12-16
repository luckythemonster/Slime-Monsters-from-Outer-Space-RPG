/**
 * win_sting_138 — the win sting, once, the first time Sticky is on stage for one (Chapter 3).
 * It starts in four (the IV and V stabs of `win_sting`), falls down the stairs in thirteen (3 3 3 2 2, one step
 * down a group), and lands on the I. 390 eighths a minute, so a bar of thirteen is two seconds; `loop: false`.
 */
export default {
  id: 'win_sting_138',
  title: 'Win Sting (in thirteen)',
  bpm: 390,
  beatsPerBar: 13,
  stepsPerBeat: 2,
  accents: [1, 4, 7, 10, 12],
  loop: false,
  channels: {
    top: {
      wave: 'pulse', duty: 0.5, volume: 0.3,
      env: { attack: 0.002, decay: 0.05, sustain: 0.8, release: 0.12 },
      vibrato: { rate: 6, depth: 12, delay: 0.3 },
      patterns: {
        S: 'A5 = = . . . | B5 = = . . . | E6 . D6 . C#6 . | B5 . A5 . | G#5 . E5 .',
        L: 'E6 = = = = = = = = = = = = = = = . . . . . . . . . .',
      },
    },
    mid: {
      wave: 'pulse', duty: 0.25, volume: 0.24,
      env: { attack: 0.002, decay: 0.05, sustain: 0.8, release: 0.12 },
      patterns: {
        S: 'F#5 = = . . . | G#5 = = . . . | C#6 . B5 . A5 . | G#5 . F#5 . | E5 . C#5 .',
        L: 'C#6 = = = = = = = = = = = = = = = . . . . . . . . . .',
      },
    },
    low: {
      wave: 'pulse', duty: 0.25, volume: 0.22,
      env: { attack: 0.002, decay: 0.05, sustain: 0.8, release: 0.12 },
      patterns: {
        S: 'D5 = = = . . | E5 = = = . . | A5 . G#5 . F#5 . | E5 . D5 . | C#5 . B4 .',
        L: 'A5 = = = = = = = = = = = = = = = . . . . . . . . . .',
      },
    },
    tri: {
      wave: 'triangle', volume: 0.5,
      env: { attack: 0.002, decay: 0.05, sustain: 0.85, release: 0.12 },
      patterns: {
        S: 'D3 = = = = = | E3 = = = = = | A3 = = = F#3 = | E3 = D3 = | C#3 = B2 =',
        L: 'A2 = = = = = = = = = = = = = = = . . . . . . . . . .',
      },
    },
    noise: {
      wave: 'noise', volume: 0.36,
      patterns: {
        S: 'k . . . . . | k . . . . . | s . s . s . | s . s . | s . s s',
        L: 'c . . . . . | . . . . . . | . . . . . . | . . . . | . . . .',
      },
    },
  },
  order: [
    { top: 'S', mid: 'S', low: 'S', tri: 'S', noise: 'S' },
    { top: 'L', mid: 'L', low: 'L', tri: 'L', noise: 'L' },
  ],
};
