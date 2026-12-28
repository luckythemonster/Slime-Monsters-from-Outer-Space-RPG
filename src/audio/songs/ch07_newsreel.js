/**
 * ch07_newsreel: "Report Any Person" (the Vanguard newsreels, Chapter 7 on).
 * A brass band played by nobody, through one microphone. 126 BPM, 4/4, B flat major, 8 bars, loops.
 * - `cornet` has the tune, and it is very sure of itself.
 * - `horns` are the after-beats.
 * - `tuba` walks between the two notes it knows.
 * - `perc` is a snare and a bass drum in another room.
 */
export default {
  id: 'ch07_newsreel',
  title: 'Report Any Person',
  bpm: 126,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  volume: 0.75,
  channels: {
    cornet: {
      wave: 'pulse', duty: 0.125, volume: 0.17,
      env: { attack: 0.012, decay: 0.06, sustain: 0.6, release: 0.04 },
      vibrato: { rate: 6, depth: 12, delay: 0.12 },
      patterns: {
        C1: 'F5 = . F5 D5 . F5 . | A#5 = = . F5 = . .',
        C2: 'G5 = . G5 D#5 . G5 . | F5 = = = = = . .',
        C3: 'A#5 = . A#5 A5 . G5 . | F5 = . D5 F5 = . .',
        C4: 'D#5 = . D5 C5 . F5 . | A#4 = = = . . . .',
        C5: 'D5 . D5 . D#5 . E5 . | F5 = = . A#5 = . .',
      },
    },
    horns: {
      wave: 'pulse', duty: 0.25, volume: 0.08,
      env: { attack: 0.006, decay: 0.05, sustain: 0.3, release: 0.03 },
      patterns: {
        H1: '. . D4 . . . D4 . | . . D4 . . . D4 .',
        H2: '. . D#4 . . . D#4 . | . . C4 . . . C4 .',
      },
    },
    tuba: {
      wave: 'triangle', volume: 0.36,
      env: { attack: 0.01, decay: 0.1, sustain: 0.4, release: 0.05 },
      patterns: {
        T1: 'A#2 . . . F2 . . . | A#2 . . . F2 . . .',
        T2: 'D#3 . . . A#2 . . . | F2 . . . C3 . . .',
      },
    },
    perc: {
      wave: 'noise', volume: 0.12,
      patterns: { P1: 'k . s . k . s s | k . s . k s s s', P2: 'k . s . k . s . | k s s s s s s s' },
    },
  },
  order: [
    { cornet: 'C1', horns: 'H1', tuba: 'T1', perc: 'P1' },
    { cornet: 'C2', horns: 'H2', tuba: 'T2', perc: 'P1' },
    { cornet: 'C3', horns: 'H1', tuba: 'T1', perc: 'P1' },
    { cornet: 'C4', horns: 'H2', tuba: 'T2', perc: 'P2' },
    { cornet: 'C5', horns: 'H1', tuba: 'T1', perc: 'P1' },
    { cornet: 'C2', horns: 'H2', tuba: 'T2', perc: 'P1' },
    { cornet: 'C3', horns: 'H1', tuba: 'T1', perc: 'P1' },
    { cornet: 'C4', horns: 'H2', tuba: 'T2', perc: 'P2' },
  ],
};
