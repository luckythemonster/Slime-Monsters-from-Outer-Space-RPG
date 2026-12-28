/**
 * ch08_dirge: "Pulling" (Chapter 8, the core and everything on it). One chord every four seconds, and wind. The bar is
 * the beat the player holds and lets go on (src/engine/SlowBeat.js), so it is 60 BPM in four and nothing else keeps time.
 * [Listen] thins it to the chord alone.
 */
const hold = (note, n) => [note, ...Array(n - 1).fill('=')];
const rest = (n) => Array(n).fill('.');
const bar = (...parts) => parts.flat().join(' ');

export default {
  id: 'ch08_dirge',
  title: 'Pulling',
  bpm: 60,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  thin: ['wind', 'sad', 'high'],
  channels: {
    root: { wave: 'sawtooth', volume: 0.17, env: { attack: 0.008, decay: 1.4, sustain: 0.35, release: 0.5 }, patterns: { A: bar(hold('D2!', 14), rest(2)), C: bar(hold('C2!', 14), rest(2)), B: bar(hold('A#1!', 14), rest(2)) } },
    sub: { wave: 'triangle', volume: 0.42, env: { attack: 0.008, decay: 1.2, sustain: 0.6, release: 0.6 }, patterns: { A: bar(hold('D2!', 15), rest(1)), C: bar(hold('C2!', 15), rest(1)), B: bar(hold('A#1!', 15), rest(1)) } },
    fifth: { wave: 'pulse', duty: 0.5, volume: 0.1, env: { attack: 0.012, decay: 1.6, sustain: 0.3, release: 0.5 }, patterns: { A: bar(hold('A2!', 13), rest(3)), C: bar(hold('G2!', 13), rest(3)), B: bar(hold('F2!', 13), rest(3)) } },
    sad: { wave: 'triangle', volume: 0.12, env: { attack: 0.8, decay: 0.8, sustain: 0.7, release: 0.8 }, patterns: { F: bar(rest(6), hold('F3', 8), rest(2)), E: bar(rest(6), hold('E3', 8), rest(2)), D: bar(rest(6), hold('D3', 8), rest(2)) } },
    high: { wave: 'sine', volume: 0.05, env: { attack: 1.2, decay: 1, sustain: 0.8, release: 1 }, patterns: { P: bar(rest(4), hold('A4', 12)), Q: bar(hold('G4', 12), rest(4)) } },
    wind: { wave: 'noise', volume: 0.05, env: { attack: 1.4, decay: 0.8, sustain: 0.6, release: 1.4 }, patterns: { W: bar(hold('C5', 9), rest(7)), V: bar(rest(5), hold('A4', 10), rest(1)) } },
  },
  order: [
    { root: 'A', sub: 'A', fifth: 'A', wind: 'W' },
    { root: 'A', sub: 'A', fifth: 'A', sad: 'F', wind: 'V' },
    { root: 'C', sub: 'C', fifth: 'C', sad: 'E', wind: 'W', high: 'P' },
    { root: 'A', sub: 'A', fifth: 'A', high: 'Q', wind: 'V' },
    { root: 'A', sub: 'A', fifth: 'A', sad: 'F', wind: 'W' },
    { root: 'B', sub: 'B', fifth: 'B', sad: 'D', wind: 'V' },
    { root: 'C', sub: 'C', fifth: 'C', sad: 'E', wind: 'W', high: 'P' },
    { root: 'A', sub: 'A', fifth: 'A', high: 'Q' },
  ],
};
