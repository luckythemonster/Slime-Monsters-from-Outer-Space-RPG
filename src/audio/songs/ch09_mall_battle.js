/**
 * ch09_mall_battle: "Customer Service" (Chapter 9, the fights in the mall). The store's tune, in the band's hands. Sticky is
 * on stage, so it is in thirteen (3+3+3+2+2), and the store's three notes do not fit in it.
 */
export default {
  id: 'ch09_mall_battle',
  title: 'Customer Service',
  bpm: 420,
  beatsPerBar: 13,
  stepsPerBeat: 1,
  accents: [1, 4, 7, 10, 12],
  loop: true,
  channels: {
    gtr: { wave: 'sawtooth', volume: 0.13, env: { attack: 0.002, decay: 0.06, sustain: 0.55, release: 0.03 }, patterns: { G: 'G3! . G3 G3 . G3 B3! . B3 D4 . C4 .', C: 'C4! . C4 C4 . C4 E4! . E4 D4 . B3 .', D: 'D4! . D4 D4 . D4 A3! . A3 C4 . D4 .' } },
    bass: { wave: 'triangle', volume: 0.4, env: { attack: 0.004, decay: 0.1, sustain: 0.55, release: 0.04 }, patterns: { G: 'G2! = . G2 = . G2 = . D2 = F2 =', C: 'C2! = . C2 = . C2 = . G2 = B1 =', D: 'D2! = . D2 = . D2 = . A2 = F#2 =' } },
    store: { wave: 'pulse', duty: 0.125, volume: 0.09, env: { attack: 0.003, decay: 0.1, sustain: 0.4, release: 0.06 }, patterns: { P: 'G5 = B5 D6 = B5 C6 = B5 A5 = . .', Q: 'C6 = E6 G6 = E6 D6 = C6 B5 = . .', x: '. . . . . . . . . . . . .' } },
    lead: { wave: 'pulse', duty: 0.5, volume: 0.1, env: { attack: 0.004, decay: 0.1, sustain: 0.6, release: 0.05 }, vibrato: { rate: 6, depth: 14, delay: 0.1 }, patterns: { L: 'D5 = = G5 = = F5 = D5 C5 = B4 =', M: 'E5 = = G5 = = A5 = G5 E5 = D5 =', x: '. . . . . . . . . . . . .' } },
    drums: { wave: 'noise', volume: 0.24, env: { attack: 0.001, decay: 0.06, sustain: 0.05, release: 0.04 }, patterns: { A: 'k! . h s! . h k . h s! . k h', F: 'k! . s s! . s k . s s! s s s' } },
  },
  order: [
    { gtr: 'G', bass: 'G', store: 'P', lead: 'x', drums: 'A' }, { gtr: 'G', bass: 'G', store: 'x', lead: 'L', drums: 'A' },
    { gtr: 'C', bass: 'C', store: 'Q', lead: 'x', drums: 'A' }, { gtr: 'G', bass: 'G', store: 'x', lead: 'L', drums: 'F' },
    { gtr: 'D', bass: 'D', store: 'x', lead: 'M', drums: 'A' }, { gtr: 'C', bass: 'C', store: 'Q', lead: 'M', drums: 'A' },
    { gtr: 'G', bass: 'G', store: 'P', lead: 'L', drums: 'A' }, { gtr: 'D', bass: 'D', store: 'x', lead: 'x', drums: 'F' },
  ],
};
