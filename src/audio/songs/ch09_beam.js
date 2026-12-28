/**
 * ch09_beam: "Retention" (Chapter 9, the roof). The beam is one note and it is holding. A second one a half step over it comes
 * and goes. Nothing in it moves, and neither can Lucky.
 */
const hold = (note, n) => [note, ...Array(n - 1).fill('=')];
const rest = (n) => Array(n).fill('.');
const bar = (...parts) => parts.flat().join(' ');

export default {
  id: 'ch09_beam',
  title: 'Retention',
  bpm: 76,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  channels: {
    beam: { wave: 'sine', volume: 0.2, env: { attack: 0.4, decay: 0.3, sustain: 0.9, release: 0.5 }, vibrato: { rate: 7, depth: 10, delay: 0.1 }, patterns: { A: bar(hold('A4', 16)) } },
    over: { wave: 'sine', volume: 0.1, env: { attack: 0.5, decay: 0.4, sustain: 0.8, release: 0.8 }, patterns: { A: bar(rest(4), hold('Bb4', 10), rest(2)), B: bar(rest(4), hold('E5', 10), rest(2)) } },
    floor: { wave: 'sawtooth', volume: 0.1, env: { attack: 0.02, decay: 0.9, sustain: 0.3, release: 0.4 }, patterns: { A: bar(hold('A1!', 14), rest(2)), B: bar(hold('F1!', 14), rest(2)) } },
    pulse: { wave: 'triangle', volume: 0.3, env: { attack: 0.005, decay: 0.14, sustain: 0.1, release: 0.05 }, patterns: { A: 'A2! . . A2 . . . . A2! . . A2 . . . .', B: 'F2! . . F2 . . . . F2! . . F2 . . E2 .' } },
  },
  order: [{ beam: 'A', over: 'A', floor: 'A', pulse: 'A' }, { beam: 'A', floor: 'A', pulse: 'A' }, { beam: 'A', over: 'B', floor: 'B', pulse: 'B' }, { beam: 'A', floor: 'B', pulse: 'B' }],
};
