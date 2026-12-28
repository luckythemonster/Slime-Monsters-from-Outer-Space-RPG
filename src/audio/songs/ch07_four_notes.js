/**
 * ch07_four_notes: "That's a Song, Man" (Chapter 7, CS7-11). Phoenix's four notes on a synth that came with the couch. It
 * starts dry. `under` is Diego, on one note. `hammer` is Sticky, in thirteen: a hit every thirteen steps, and four bars
 * later it has come round to the one, somehow. The scene brings them in with `setMusicThin` (2, 1, 0). 72 BPM, 4 bars.
 */
import { FOUR_NOTES } from './four_notes_stem.js';

export default {
  id: 'ch07_four_notes',
  title: "That's a Song, Man",
  bpm: 72,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  thin: ['hammer', 'under'],
  channels: {
    four: { ...FOUR_NOTES, volume: 0.26 },
    under: {
      wave: 'sawtooth', volume: 0.09,
      env: { attack: 0.5, decay: 1, sustain: 0.7, release: 0.8 },
      vibrato: { rate: 4, depth: 10, delay: 0.8 },
      patterns: { D: 'A2 = = = = = = = | = = = = = = = =', H: '= = = = = = = = | = = = = = = = =' },
    },
    hammer: { wave: 'noise', volume: 0.12, patterns: {
      T1: 'h! . . . . . . . | . . . . . h! . .', // 0, 13
      T2: '. . . . . . . . | . . h! . . . . .', // 26
      T3: '. . . . . . . h! | . . . . . . . .', // 39
      T4: '. . . . h! . . . | . . . . . . . .', // 52
    } },
  },
  order: [
    { four: 'N1', under: 'D', hammer: 'T1' },
    { four: 'N2', under: 'H', hammer: 'T2' },
    { four: 'N1', under: 'H', hammer: 'T3' },
    { four: 'N2', under: 'H', hammer: 'T4' },
  ],
};
