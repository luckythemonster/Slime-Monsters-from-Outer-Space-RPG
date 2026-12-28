/**
 * ch09_hold: "Your Call Is Important" (Chapter 9, the Tower). Kurt's walk with everything taken out of it: the same four
 * roots at the same speed, on a chime, with a brush under them. Nobody is playing it.
 */
const hold = (note, n) => [note, ...Array(n - 1).fill('=')];
const rest = (n) => Array(n).fill('.');
const bar = (...parts) => parts.flat().join(' ');
const pad = (n) => bar(hold(n, 14), rest(2));
const chime = (a, b, c) => bar(hold(a, 4), rest(2), hold(b, 2), rest(2), hold(c, 4), rest(2));

export const HOLD = {
  chime: { wave: 'sine', volume: 0.2, env: { attack: 0.01, decay: 0.5, sustain: 0.3, release: 0.4 }, vibrato: { rate: 4, depth: 6, delay: 0.2 }, patterns: { D: chime('D5', 'A5', 'F#5'), G: chime('G5', 'B5', 'D5'), C: chime('E5', 'G5', 'C5') } },
  pad_a: { wave: 'triangle', volume: 0.13, env: { attack: 0.12, decay: 0.4, sustain: 0.7, release: 0.4 }, patterns: { D: pad('F#4'), G: pad('G4'), C: pad('G4') } },
  pad_b: { wave: 'triangle', volume: 0.13, env: { attack: 0.12, decay: 0.4, sustain: 0.7, release: 0.4 }, patterns: { D: pad('A3'), G: pad('B3'), C: pad('C4') } },
};

export default {
  id: 'ch09_hold',
  title: 'Your Call Is Important',
  bpm: 92,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  channels: {
    ...HOLD,
    root: { wave: 'sine', volume: 0.3, env: { attack: 0.02, decay: 0.4, sustain: 0.6, release: 0.3 }, patterns: { D: bar(hold('D3', 6), rest(2), hold('A2', 8)), G: bar(hold('G2', 6), rest(2), hold('D3', 8)), C: bar(hold('C3', 6), rest(2), hold('G2', 8)) } },
    brush: { wave: 'noise', volume: 0.05, env: { attack: 0.004, decay: 0.05, sustain: 0.05, release: 0.03 }, patterns: { A: 'h . . . h . h . h . . . h . h .' } },
  },
  order: [
    { chime: 'D', pad_a: 'D', pad_b: 'D', root: 'D', brush: 'A' }, { chime: 'G', pad_a: 'G', pad_b: 'G', root: 'G', brush: 'A' },
    { chime: 'C', pad_a: 'C', pad_b: 'C', root: 'C', brush: 'A' }, { pad_a: 'G', pad_b: 'G', root: 'G', brush: 'A' },
  ],
};
