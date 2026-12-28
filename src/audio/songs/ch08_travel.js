/**
 * ch08_travel: the Disc 2 travel music (Chapter 8 on). It is Kurt's chord, walking now, with Phoenix's four notes on top
 * and the key somebody is still holding down. `road` is the slot this chapter fills. A later chapter adds a channel of its
 * own beside it, and lists it in `thin` to bring it in with `audio.setMusicThin`.
 */
import { FOUR_NOTES } from './four_notes_stem.js';

const hold = (note, n) => [note, ...Array(n - 1).fill('=')];
const rest = (n) => Array(n).fill('.');
const bar = (...parts) => parts.flat().join(' ');
const walk = (n) => bar(hold(`${n}!`, 6), rest(2), hold(n, 2), rest(2), hold(n, 3), rest(1));

export default {
  id: 'ch08_travel',
  title: 'Shotgun',
  bpm: 92,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  thin: ['road'],
  channels: {
    four: { ...FOUR_NOTES, volume: 0.17 },
    chord: { wave: 'sawtooth', volume: 0.11, env: { attack: 0.006, decay: 1.2, sustain: 0.4, release: 0.3 }, patterns: { D: walk('D2'), G: walk('G1'), C: walk('C2') } },
    fifth: { wave: 'pulse', duty: 0.5, volume: 0.06, env: { attack: 0.01, decay: 1, sustain: 0.35, release: 0.3 }, patterns: { D: walk('A2'), G: walk('D2'), C: walk('G2') } },
    low: { wave: 'triangle', volume: 0.34, env: { attack: 0.006, decay: 0.8, sustain: 0.6, release: 0.2 }, patterns: { D: bar(hold('D2!', 6), rest(2), hold('D2', 4), hold('A1', 4)), G: bar(hold('G1!', 6), rest(2), hold('G1', 4), hold('B1', 4)), C: bar(hold('C2!', 6), rest(2), hold('C2', 4), hold('E2', 4)) } },
    drone: { wave: 'sine', volume: 0.05, env: { attack: 0.6, decay: 0.5, sustain: 0.9, release: 0.6 }, vibrato: { rate: 0.6, depth: 8, delay: 0.5 }, patterns: { D: bar(hold('D4', 16)) } },
    road: { wave: 'noise', volume: 0.1, env: { attack: 0.001, decay: 0.06, sustain: 0.05, release: 0.04 }, patterns: { A: 'k! . . . h . . . s . . . h . . h', B: 'k! . . . h . . . s . . . h . s .' } },
  },
  order: [
    { four: 'N1', chord: 'D', fifth: 'D', low: 'D', drone: 'D', road: 'A' },
    { four: 'N2', chord: 'G', fifth: 'G', low: 'G', drone: 'D', road: 'A' },
    { four: 'N1', chord: 'C', fifth: 'C', low: 'C', drone: 'D', road: 'A' },
    { four: 'N2', chord: 'G', fifth: 'G', low: 'G', drone: 'D', road: 'B' },
  ],
};
