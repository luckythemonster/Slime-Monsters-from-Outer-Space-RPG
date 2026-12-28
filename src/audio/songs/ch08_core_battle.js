/**
 * ch08_core_battle: "Phase One" (Chapter 8, the ordinary fights near Kurt). Sticky is on stage, so it is in thirteen
 * (3+3+3+2+2), and it is slow anyway: the chord is struck every other bar and the kick is all there is between.
 */
const hold = (note, n) => [note, ...Array(n - 1).fill('=')];
const rest = (n) => Array(n).fill('.');
const bar = (...parts) => parts.flat().join(' ');

export default {
  id: 'ch08_core_battle',
  title: 'Phase One',
  bpm: 300,
  beatsPerBar: 13,
  stepsPerBeat: 1,
  accents: [1, 4, 7, 10, 12],
  loop: true,
  channels: {
    root: { wave: 'sawtooth', volume: 0.16, env: { attack: 0.006, decay: 1, sustain: 0.35, release: 0.3 }, patterns: { A: bar(hold('D2!', 13)), a: bar(hold('D2', 11), rest(2)), F: bar(hold('F2!', 13)), f: bar(hold('F2', 9), 'E2', '=', 'C2', '=') } },
    sub: { wave: 'triangle', volume: 0.4, env: { attack: 0.006, decay: 0.3, sustain: 0.4, release: 0.1 }, patterns: { K: 'D2! . . D2 . . D2 . . D2 . C2 .', L: 'F2! . . F2 . . F2 . . E2 . C2 .' } },
    fifth: { wave: 'pulse', duty: 0.5, volume: 0.08, env: { attack: 0.01, decay: 1.2, sustain: 0.3, release: 0.3 }, patterns: { A: bar(hold('A2!', 13)), F: bar(hold('C3!', 13)), x: bar(rest(13)) } },
    lead: { wave: 'pulse', duty: 0.25, volume: 0.09, env: { attack: 0.01, decay: 0.2, sustain: 0.5, release: 0.12 }, vibrato: { rate: 5, depth: 12, delay: 0.2 }, patterns: { P: 'D4 = = F4 = = G4 = = A4 = G4 =', Q: 'F4 = = = = = D4 = = = = . .', R: 'A4 = = C5 = = A4 = = G4 = F4 =', x: bar(rest(13)) } },
    drums: { wave: 'noise', volume: 0.22, env: { attack: 0.001, decay: 0.07, sustain: 0.05, release: 0.05 }, patterns: { B: 'C3! . . C6 . . C4! . . C6 . C6 .' } },
  },
  order: [
    { root: 'A', sub: 'K', fifth: 'A', drums: 'B' }, { root: 'a', sub: 'K', fifth: 'x', drums: 'B' },
    { root: 'A', sub: 'K', fifth: 'A', drums: 'B', lead: 'P' }, { root: 'a', sub: 'K', fifth: 'x', drums: 'B', lead: 'Q' },
    { root: 'F', sub: 'L', fifth: 'F', drums: 'B', lead: 'R' }, { root: 'f', sub: 'L', fifth: 'x', drums: 'B', lead: 'x' },
  ],
};
