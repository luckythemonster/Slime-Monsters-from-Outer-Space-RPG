/**
 * ch02_barn — "We Are Crop Rotation" (Chapter 2: the barn before the set).
 * Diegetic: CROP ROTATION, the opening band. Three farmers who play a rake, a feed drum and a
 * tiller. 132 BPM, 4/4, 16 bars, loops. Charmingly bad, but rhythmic.
 * - The tiller is the bass and it has one note, E2: `idle` is the engine running under
 *   everything, `tiller` is the farmer revving it in time.
 * - The feed drum is the kit (`drum`) plus the clank of its rim: two thin pulses a tritone
 *   apart (`clank2` is `clank` transposed down six semitones), the oldest cowbell trick there is.
 * - The rake is a 12.5% pulse, 28 cents sharp, that scrapes between three notes, with a hiss
 *   of open hat on every stroke (`scrape`). It comes in a sixteenth late in R3.
 * Bars 9-12 are the breakdown (long revs, one scrape at a time). Bar 8 is the rake solo. Bar 16
 * is everyone at once, and the fill falls over.
 */
const BAR = (n) => `${n} = = = = = = = | = = = = = = = =`;
const CLANK = {
  C1: '. . G5 . . . G5 . | . . G5 . . G5 . .',
  C2: '. . G5 . . . G5 . | . . G5 G5 . . G5 .',
  C3: 'G5! . . . . . . . | G5! . . . . . . .',
  C4: 'G5 . G5 . G5 G5 . G5 | . . G5! . . . . .',
};
export default {
  id: 'ch02_barn',
  title: 'We Are Crop Rotation',
  bpm: 132,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  channels: {
    rake: {
      wave: 'pulse', duty: 0.125, volume: 0.17, detune: 28,
      env: { attack: 0.004, decay: 0.05, sustain: 0.6, release: 0.03 },
      slideTime: 0.09,
      patterns: {
        R1: 'E5 . D5~ . E5~ . . . | B4 . . B4 D5~ = . .',
        R2: 'E5 . D5~ . E5~ . . . | G5~ = = . E5~ . . .',
        R3: '. E5 . D5~ . E5~ . . | B4 . . . B4 D5~ . .',               // a sixteenth late
        R4: 'B4 E5~ B4~ E5~ B4~ E5~ B4~ E5~ | B4~ = = = . . . .',      // the solo
        R5: 'B4 = = E5~ = = . . | . . . . . . . .',
        R6: '. . . . . . . . | E5 = = B4~ = = . .',
      },
    },
    scrape: { // the tines on the floor: a hiss on each stroke, ticks between
      wave: 'noise', volume: 0.22,
      patterns: {
        S1: 'o . h . h . . . | o . . h o . . .',
        S2: 'o . h . h . . . | o . . . h . . .',
        S3: '. o . h . h . . | o . . . h o . .',
        S4: 'o h o h o h o h | o . . . . . . .',
        S5: 'o . . o . . . . | . . . . . . . .',
        S6: '. . . . . . . . | o . . o . . . .',
      },
    },
    tiller: {
      wave: 'sawtooth', volume: 0.3,
      env: { attack: 0.004, decay: 0.08, sustain: 0.5, release: 0.04 },
      vibrato: { rate: 19, depth: 45 },
      patterns: {
        T1: 'E2! = . E2 . . E2 . | E2! = . E2 . E2 . .',
        T2: 'E2! = . E2 . . E2 . | E2! = E2 . E2 . E2 .',
        T3: 'E2! = = = = = . . | E2! = = = = = . .',                 // long revs
        T4: 'E2! = . E2 . . E2 . | E2 E2 E2 E2 E2! = = =',           // revving up
      },
    },
    idle: {
      wave: 'sawtooth', volume: 0.06,
      env: { attack: 0.02, decay: 0.05, sustain: 1, release: 0.05 },
      vibrato: { rate: 19, depth: 45 },
      patterns: { I: BAR('E2') },
    },
    drum: {
      wave: 'noise', volume: 0.36,
      patterns: {
        D1: 'k . . k s . k . | k . k . s . . k',
        D2: 'k . . k s . k . | k k . k s . s .',
        D3: 'k . . . s . . . | k . k . s . . .',
        D4: 'k . s s . s s . | . s . . . . s .',   // the fill that falls over
        D5: 'k . . k s . k . | s . s . s s . .',
      },
    },
    clank: {
      wave: 'pulse', duty: 0.125, volume: 0.14,
      env: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.02 },
      patterns: CLANK,
    },
    clank2: {
      wave: 'pulse', duty: 0.125, volume: 0.1, transpose: -6, detune: 20,
      env: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.02 },
      patterns: CLANK,
    },
  },
  order: [
    { rake: 'R1', scrape: 'S1', tiller: 'T1', idle: 'I', drum: 'D1', clank: 'C1', clank2: 'C1' },
    { rake: 'R2', scrape: 'S2', tiller: 'T2', idle: 'I', drum: 'D2', clank: 'C2', clank2: 'C2' },
    { rake: 'R1', scrape: 'S1', tiller: 'T1', idle: 'I', drum: 'D1', clank: 'C1', clank2: 'C1' },
    { rake: 'R3', scrape: 'S3', tiller: 'T2', idle: 'I', drum: 'D5', clank: 'C2', clank2: 'C2' },   // the rake is late
    { rake: 'R2', scrape: 'S2', tiller: 'T1', idle: 'I', drum: 'D1', clank: 'C1', clank2: 'C1' },
    { rake: 'R1', scrape: 'S1', tiller: 'T2', idle: 'I', drum: 'D2', clank: 'C2', clank2: 'C2' },
    { rake: 'R3', scrape: 'S3', tiller: 'T1', idle: 'I', drum: 'D1', clank: 'C1', clank2: 'C1' },
    { rake: 'R4', scrape: 'S4', tiller: 'T4', idle: 'I', drum: 'D5', clank: 'C4', clank2: 'C4' },   // rake solo
    // breakdown
    { rake: 'R5', scrape: 'S5', tiller: 'T3', idle: 'I', drum: 'D3', clank: 'C3', clank2: 'C3' },
    { rake: 'R6', scrape: 'S6', tiller: 'T3', idle: 'I', drum: 'D3', clank: 'C3', clank2: 'C3' },
    { rake: 'R5', scrape: 'S5', tiller: 'T3', idle: 'I', drum: 'D3', clank: 'C3', clank2: 'C3' },
    { rake: 'R6', scrape: 'S6', tiller: 'T4', idle: 'I', drum: 'D2', clank: 'C2', clank2: 'C2' },
    // all in
    { rake: 'R1', scrape: 'S1', tiller: 'T1', idle: 'I', drum: 'D1', clank: 'C1', clank2: 'C1' },
    { rake: 'R2', scrape: 'S2', tiller: 'T2', idle: 'I', drum: 'D2', clank: 'C2', clank2: 'C2' },
    { rake: 'R3', scrape: 'S3', tiller: 'T1', idle: 'I', drum: 'D1', clank: 'C1', clank2: 'C1' },
    { rake: 'R4', scrape: 'S4', tiller: 'T2', idle: 'I', drum: 'D4', clank: 'C4', clank2: 'C4' },   // everyone at once
  ],
};
