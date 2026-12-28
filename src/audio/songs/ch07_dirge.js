/**
 * ch07_dirge: "Still Out There" (Chapter 7, CS7-16). Chapter 6's chord, slower and farther away: 11 beats a minute, no
 * attack left on it, and nobody's radio. D, A and D, and the F that is the sad part.
 */
const hold = (note, n) => [note, ...Array(n - 1).fill('=')];
const rest = (n) => Array(n).fill('.');
const bar = (...parts) => parts.flat().join(' ');

export default {
  id: 'ch07_dirge',
  title: 'Still Out There',
  bpm: 11,
  beatsPerBar: 4,
  stepsPerBeat: 16,
  loop: true,
  channels: {
    sub: { wave: 'triangle', volume: 0.3, env: { attack: 1.2, decay: 2, sustain: 0.8, release: 1.5 }, patterns: { A: bar(hold('D2', 64)) } },
    root: { wave: 'sine', volume: 0.12, env: { attack: 1.6, decay: 3, sustain: 0.6, release: 1.5 }, vibrato: { rate: 0.4, depth: 10, delay: 1 }, patterns: { A: bar(hold('D3', 64)) } },
    fifth: { wave: 'sine', volume: 0.09, env: { attack: 2, decay: 4, sustain: 0.5, release: 1.5 }, patterns: { A: bar(hold('A3', 64)) } },
    sad: { wave: 'sine', volume: 0.08, env: { attack: 3, decay: 2, sustain: 0.8, release: 2 }, patterns: { A: bar(rest(16), hold('F4', 40), rest(8)) } },
  },
  order: [{ sub: 'A', root: 'A', fifth: 'A' }, { sub: 'A', root: 'A', fifth: 'A', sad: 'A' }],
};
