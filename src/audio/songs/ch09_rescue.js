/**
 * ch09_rescue: "Nobody Is Driving" (Chapter 9, the roof). An engine that misses, and misses less, and by the fifth bar it has
 * found the beat and the rest of the band comes in on it. The first four bars are played once.
 */
export default {
  id: 'ch09_rescue',
  title: 'Nobody Is Driving',
  bpm: 138,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  loopStart: 4,
  channels: {
    engine: {
      wave: 'sawtooth', volume: 0.16, env: { attack: 0.004, decay: 0.09, sustain: 0.4, release: 0.05 },
      patterns: { A: 'D2! . D2 . . . . D2 . . . . D2! . . .', B: 'D2! . . D2 . D2 . . . . D2! . D2 . . .', C: 'D2! . D2 . . . D2 . D2! . D2 . . D2 . .', D: 'D2! . D2 . D2 . D2 . D2! . D2 . D2 . D2 .', G: 'G1! . G1 . G1 . G1 . G1! . G1 . G1 . G1 .', K: 'C2! . C2 . C2 . C2 . C2! . C2 . C2 . C2 .' },
    },
    idle: { wave: 'triangle', volume: 0.3, env: { attack: 0.02, decay: 0.3, sustain: 0.7, release: 0.2 }, patterns: { D: 'D2 = = = = = = = = = = = = = = =', G: 'G1 = = = = = = = = = = = = = = =', K: 'C2 = = = = = = = = = = = = = = =' } },
    chord: { wave: 'pulse', duty: 0.5, volume: 0.1, env: { attack: 0.004, decay: 0.3, sustain: 0.5, release: 0.1 }, patterns: { D: 'D4! = = = . . D4 = = . D4 = = = . .', G: 'D4! = = = . . B3 = = . D4 = = = . .', K: 'E4! = = = . . C4 = = . E4 = = = . .' } },
    drums: { wave: 'noise', volume: 0.24, env: { attack: 0.001, decay: 0.06, sustain: 0.05, release: 0.04 }, patterns: { A: 'k! . h . s! . h . k . h k s! . h .', F: 's . . . s . . . s . s . s s s s' } },
  },
  order: [
    { engine: 'A', idle: 'D' }, { engine: 'B', idle: 'D' }, { engine: 'C', idle: 'D' }, { engine: 'D', idle: 'D', drums: 'F' },
    { engine: 'D', idle: 'D', chord: 'D', drums: 'A' }, { engine: 'G', idle: 'G', chord: 'G', drums: 'A' }, { engine: 'K', idle: 'K', chord: 'K', drums: 'A' }, { engine: 'G', idle: 'G', chord: 'G', drums: 'A' },
  ],
};
