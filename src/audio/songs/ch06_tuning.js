/**
 * ch06_tuning — Kurt Breezestein, turning a peg (Chapter 6, indoors). The lowest note of `ch06_one_chord` and nothing
 * else of it: a D that is not quite a D, finding its way there and losing it again. 13 BPM, 4/4, two bars, 37 seconds.
 */
const hold = (note, n) => [note, ...Array(n - 1).fill('=')];
const bar = (...parts) => parts.flat().join(' ');

export default {
  id: 'ch06_tuning',
  title: 'Peg',
  bpm: 13,
  beatsPerBar: 4,
  stepsPerBeat: 16,
  loop: true,
  volume: 0.7,
  channels: {
    low: {
      wave: 'sawtooth', volume: 0.2,
      env: { attack: 0.8, decay: 1.2, sustain: 0.7, release: 1.2 },
      vibrato: { rate: 0.4, depth: 14, delay: 0.5 },
      patterns: { A: bar(hold('C#2', 24), hold('D2~', 40)), B: bar(hold('D2', 44), hold('C#2~', 20)) },
    },
    sub: {
      wave: 'triangle', volume: 0.42,
      env: { attack: 0.5, decay: 1, sustain: 0.8, release: 1 },
      patterns: { A: bar(hold('C#2', 24), hold('D2~', 40)), B: bar(hold('D2', 44), hold('C#2~', 20)) },
    },
  },
  order: [{ low: 'A', sub: 'A' }, { low: 'B', sub: 'B' }],
};
