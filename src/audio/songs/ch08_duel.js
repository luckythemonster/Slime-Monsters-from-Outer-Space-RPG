/**
 * ch08_duel: "The Golem's Grief" (Chapter 8, Sludge Duel II). `chord` and `low` are Kurt's, one every four seconds. The
 * other four belong to the band, and the fight mutes each until that member has played their part right this round
 * (src/engine/battle/scripts/ch08.js): `drone` is Phoenix, `voice` is Diego, `answer` is Lucky. `wind` is Sticky's, the
 * other way round: it stops when he rests.
 */
const hold = (note, n) => [note, ...Array(n - 1).fill('=')];
const rest = (n) => Array(n).fill('.');
const bar = (...parts) => parts.flat().join(' ');

export default {
  id: 'ch08_duel',
  title: "The Golem's Grief",
  bpm: 60,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  channels: {
    chord: { wave: 'sawtooth', volume: 0.17, env: { attack: 0.006, decay: 1.6, sustain: 0.4, release: 0.4 }, patterns: { A: bar(hold('D2!', 15), rest(1)), B: bar(hold('A#1!', 15), rest(1)), C: bar(hold('C2!', 15), rest(1)) } },
    low: { wave: 'triangle', volume: 0.42, env: { attack: 0.006, decay: 1.4, sustain: 0.7, release: 0.5 }, patterns: { A: bar(hold('D2!', 16)), B: bar(hold('A#1!', 16)), C: bar(hold('C2!', 16)) } },
    drone: { wave: 'pulse', duty: 0.5, volume: 0.07, env: { attack: 0.5, decay: 0.5, sustain: 0.9, release: 0.6 }, vibrato: { rate: 0.6, depth: 8, delay: 0.5 }, patterns: { D: bar(hold('A3', 16)) } },
    voice: { wave: 'triangle', volume: 0.17, env: { attack: 0.06, decay: 0.4, sustain: 0.7, release: 0.3 }, vibrato: { rate: 4.5, depth: 14, delay: 0.3 }, patterns: { P: bar(rest(4), hold('F4', 3), 'G4', hold('A4', 6), rest(2)), Q: bar(rest(4), hold('D4', 3), 'E4', hold('F4', 6), rest(2)), R: bar(rest(4), hold('G4', 3), 'F4', hold('E4', 6), rest(2)) } },
    answer: { wave: 'pulse', duty: 0.25, volume: 0.1, env: { attack: 0.006, decay: 1, sustain: 0.3, release: 0.4 }, patterns: { A: bar(hold('D3!', 8), hold('F3', 8)), B: bar(hold('F3!', 8), hold('D3', 8)), C: bar(hold('E3!', 8), hold('G3', 8)) } },
    wind: { wave: 'noise', volume: 0.05, env: { attack: 1.2, decay: 0.8, sustain: 0.6, release: 1.2 }, patterns: { W: bar(hold('C5', 10), rest(6)), V: bar(rest(4), hold('A4', 11), rest(1)) } },
  },
  order: [
    { chord: 'A', low: 'A', drone: 'D', voice: 'P', answer: 'A', wind: 'W' },
    { chord: 'A', low: 'A', drone: 'D', voice: 'Q', answer: 'A', wind: 'V' },
    { chord: 'B', low: 'B', drone: 'D', voice: 'Q', answer: 'B', wind: 'W' },
    { chord: 'C', low: 'C', drone: 'D', voice: 'R', answer: 'C', wind: 'V' },
  ],
};
