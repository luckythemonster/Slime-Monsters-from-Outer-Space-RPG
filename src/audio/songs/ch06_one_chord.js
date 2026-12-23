/**
 * ch06_one_chord — "D" (Chapter 6, the Sludge Duel). One chord at 13 beats a minute. A bar is eighteen and a half
 * seconds, which is longer than a turn. D, A and D, struck once a bar; an F comes in under the second bar, and that is
 * the sad part. Over the top of it, quietly, somebody else's yacht has the radio on. `yacht` is first in `thin`, so the
 * fight can send it home and leave the rest.
 */
const hold = (note, n) => [note, ...Array(n - 1).fill('=')];
const rest = (n) => Array(n).fill('.');
const bar = (...parts) => parts.flat().join(' ');
const whole = (note) => bar(hold(note, 64));

export default {
  id: 'ch06_one_chord',
  title: 'D',
  bpm: 13,
  beatsPerBar: 4,
  stepsPerBeat: 16,
  loop: true,
  thin: ['yacht', 'feedback'],
  channels: {
    root: {
      wave: 'sawtooth', volume: 0.2,
      env: { attack: 0.01, decay: 3, sustain: 0.62, release: 0.4 },
      vibrato: { rate: 0.5, depth: 8, delay: 1 },
      patterns: { A: whole('D2!') },
    },
    sub: {
      wave: 'triangle', volume: 0.4,
      env: { attack: 0.01, decay: 2, sustain: 0.8, release: 0.4 },
      patterns: { A: whole('D2!') },
    },
    fifth: {
      wave: 'pulse', duty: 0.5, volume: 0.13,
      env: { attack: 0.02, decay: 4, sustain: 0.55, release: 0.4 },
      vibrato: { rate: 0.7, depth: 10, delay: 1 },
      patterns: { A: whole('A2!') },
    },
    octave: {
      wave: 'pulse', duty: 0.25, volume: 0.12,
      env: { attack: 0.03, decay: 5, sustain: 0.5, release: 0.4 },
      patterns: { A: whole('D3!') },
    },
    sad: {
      wave: 'triangle', volume: 0.16,
      env: { attack: 2.5, decay: 2, sustain: 0.8, release: 1.5 },
      patterns: { A: bar(rest(16), hold('F3', 40), rest(8)) },
    },
    feedback: {
      wave: 'sine', volume: 0.05,
      env: { attack: 4, decay: 1, sustain: 0.9, release: 2 },
      vibrato: { rate: 5, depth: 16, delay: 2 },
      patterns: { A: bar(rest(28), hold('A5', 30), rest(6)), B: bar(rest(20), hold('D6', 36), rest(8)) },
    },
    yacht: {
      wave: 'sine', volume: 0.07,
      env: { attack: 0.004, decay: 0.2, sustain: 0.3, release: 0.15 },
      patterns: {
        A: bar(['A4', '=', 'D5', '.', 'C5', '.', 'A4', '.', 'F4', '=', '=', '.', 'G4', '.', 'A4', '.'], ['D5', '=', '=', '.', 'C5', '.', 'A4', '.', 'G4', '=', '=', '=', '.', '.', '.', '.'],
          ['A4', '=', 'C5', '.', 'D5', '.', 'F5', '.', 'E5', '=', '=', '.', 'D5', '.', 'C5', '.'], ['A4', '=', '=', '=', '=', '=', '.', '.', 'F4', '.', 'G4', '.', 'A4', '=', '=', '.']),
      },
    },
    hit: {
      wave: 'noise', volume: 0.3,
      patterns: { A: bar(['c!', 'k!'], rest(46), ['k'], rest(15)) },
    },
  },
  order: [
    { root: 'A', sub: 'A', fifth: 'A', octave: 'A', feedback: 'A', yacht: 'A', hit: 'A' },
    { root: 'A', sub: 'A', fifth: 'A', octave: 'A', sad: 'A', feedback: 'B', yacht: 'A', hit: 'A' },
  ],
};
