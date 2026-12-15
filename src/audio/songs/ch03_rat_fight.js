/**
 * ch03_rat_fight — "Rat Fight (Warner and a tape deck)" (Chapter 3, CS3-07).
 * One guitar and a tape-deck drum loop through the PA. 190 BPM, 4/4, 16 bars, about twenty seconds.
 * - The tape is one bar of drums, the same bar every time, because it is a loop on a tape. Bar 1 is Warner
 *   pressing play: the tape alone, once (`loopStart: 1`).
 * - Wow and flutter: the tape's kick has a pitched thump under it (`thump`, a triangle) that drifts with a slow,
 *   wide vibrato, and the whole tape runs 18 cents flat.
 * - The guitar is two sawtooths a fifth apart (`gtr` and `gtr5`, the same patterns transposed up 7), eighth-note
 *   downstrokes in E, plus a 12.5% pulse an octave up for the fizz.
 * - `yell` is Warner at the mic: a wide pulse that slides into its notes and never quite lands on them.
 * - `pa` is the PA's hum, a low sine held under all of it from the moment the tape starts.
 * The script cuts the song on the last chord (`{"music": null, "cut": true}`); if it runs long it loops.
 */
const GTR = {
  A: 'E3 . E3 . E3 . E3 . | G3 . G3 . A3 . A3 .',
  B: 'E3 . E3 . E3 . E3 . | C4 . C4 . B3 . B3 .',
  C: 'A3 . A3 . A3 . A3 . | G3 . G3 . G3 . G3 .',
  D: 'E3 . E3 . E3 . E3 . | E3 = = = D3 = = =',
  E: 'E3 E3 E3 E3 E3 E3 E3 E3 | G3 G3 G3 G3 A3 A3 B3 B3',
};

export default {
  id: 'ch03_rat_fight',
  title: 'Rat Fight (Warner and a tape deck)',
  bpm: 190,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  loopStart: 1,
  channels: {
    pa: {
      wave: 'sine', volume: 0.07,
      env: { attack: 0.05, decay: 0.1, sustain: 1, release: 0.1 },
      patterns: { H: 'E2 = = = = = = = | = = = = = = = =' },
    },
    tape: {
      wave: 'noise', volume: 0.4,
      patterns: { T: 'k . h . s . h k | k . h . s . h .' },
    },
    thump: {
      wave: 'triangle', volume: 0.3, detune: -18,
      env: { attack: 0.002, decay: 0.07, sustain: 0, release: 0.03 },
      vibrato: { rate: 0.8, depth: 40 },
      patterns: { K: 'E2 . . . . . . E2 | E2 . . . . . . .' },
    },
    gtr: {
      wave: 'sawtooth', volume: 0.2,
      env: { attack: 0.002, decay: 0.04, sustain: 0.7, release: 0.03 },
      patterns: GTR,
    },
    gtr5: {
      wave: 'sawtooth', volume: 0.15, transpose: 7, detune: 6,
      env: { attack: 0.002, decay: 0.04, sustain: 0.7, release: 0.03 },
      patterns: GTR,
    },
    fizz: {
      wave: 'pulse', duty: 0.125, volume: 0.07, octave: 1, detune: -9,
      env: { attack: 0.002, decay: 0.03, sustain: 0.5, release: 0.02 },
      patterns: GTR,
    },
    yell: {
      wave: 'pulse', duty: 0.5, volume: 0.1, slideTime: 0.07,
      env: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.06 },
      vibrato: { rate: 7, depth: 55 },
      patterns: {
        Y1: 'B4 = = = B4~ = A4~ = | G4~ = = = . . . .',
        Y2: 'B4 = = = D5~ = = = | B4~ = = = . . . .',
        Y3: 'E5 = = = = = = = | D5~ = = = B4~ = = =',
        Y4: 'E5 = = = = = = = | = = = = . . . .',
      },
    },
  },
  order: [
    { pa: 'H', tape: 'T', thump: 'K' },
    { pa: 'H', tape: 'T', thump: 'K', gtr: 'A', gtr5: 'A', fizz: 'A' },
    { pa: 'H', tape: 'T', thump: 'K', gtr: 'A', gtr5: 'A', fizz: 'A' },
    { pa: 'H', tape: 'T', thump: 'K', gtr: 'B', gtr5: 'B', fizz: 'B' },
    { pa: 'H', tape: 'T', thump: 'K', gtr: 'B', gtr5: 'B', fizz: 'B' },
    { pa: 'H', tape: 'T', thump: 'K', gtr: 'A', gtr5: 'A', fizz: 'A', yell: 'Y1' },
    { pa: 'H', tape: 'T', thump: 'K', gtr: 'A', gtr5: 'A', fizz: 'A', yell: 'Y2' },
    { pa: 'H', tape: 'T', thump: 'K', gtr: 'B', gtr5: 'B', fizz: 'B', yell: 'Y1' },
    { pa: 'H', tape: 'T', thump: 'K', gtr: 'B', gtr5: 'B', fizz: 'B', yell: 'Y2' },
    { pa: 'H', tape: 'T', thump: 'K', gtr: 'C', gtr5: 'C', fizz: 'C', yell: 'Y3' },
    { pa: 'H', tape: 'T', thump: 'K', gtr: 'D', gtr5: 'D', fizz: 'D', yell: 'Y4' },
    { pa: 'H', tape: 'T', thump: 'K', gtr: 'C', gtr5: 'C', fizz: 'C', yell: 'Y3' },
    { pa: 'H', tape: 'T', thump: 'K', gtr: 'D', gtr5: 'D', fizz: 'D', yell: 'Y4' },
    { pa: 'H', tape: 'T', thump: 'K', gtr: 'C', gtr5: 'C', fizz: 'C', yell: 'Y3' },
    { pa: 'H', tape: 'T', thump: 'K', gtr: 'D', gtr5: 'D', fizz: 'D', yell: 'Y4' },
    { pa: 'H', tape: 'T', thump: 'K', gtr: 'E', gtr5: 'E', fizz: 'E' },
  ],
};
