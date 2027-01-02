/**
 * band_monsters_138: "Monsters (in thirteen)" (Chapter 4: THE FINGER, phase 2, the band's own song on the Main
 * Stage). Lucky's "Monsters" (band_monsters.js) the way Sticky counts it: 3 3 3 2 2 at 150 BPM to the quarter (300
 * eighths), A minor. The riff already leans 3 3 4 2 2 2, so thirteen takes a beat off the G and drops the last E.
 * In the chorus the chords change on 7, the third group, where the song has them halfway. Everything is held into
 * the next note, so no step is silent. Bar 0 is the hit after the count (`loopStart: 1`), then the verse and the chorus.
 */
const AM = ['A4', 'C5', 'E5'], ESUS = ['E4', 'A4', 'D5'], G = ['G4', 'B4', 'D5'], G7 = ['G4', 'D5', 'F5'];
/** One string of the chords, as patterns: the hit, the riff and the chorus. */
const strings = (n) => ({
  GI: `${AM[n]}! = = = = = = = = = = = | . . . . . . . . . . . . . .`,
  GR: `${AM[n]}! = = = = = | ${ESUS[n]}! = = = = = | ${G[n]}! = = = = = | ${AM[n]}! = = = | ${G[n]}! = = =`,
  GC: `${AM[n]}! = = = = = | ${AM[n]}! = = = = = | ${G7[n]}! = = = = = | ${G7[n]}! = = = | ${G7[n]}! = = =`,
});
const CHORD_ENV = { attack: 0.002, decay: 0.15, sustain: 0.6, release: 0.03 };

export default {
  id: 'band_monsters_138',
  title: 'Monsters (in thirteen)',
  bpm: 300,
  beatsPerBar: 13,
  stepsPerBeat: 2,
  accents: [1, 4, 7, 10, 12],
  loop: true,
  loopStart: 1,
  channels: {
    vox: {
      wave: 'pulse', duty: 0.5, volume: 0.18,
      env: { attack: 0.02, decay: 0.05, sustain: 0.85, release: 0.05 },
      vibrato: { rate: 5.5, depth: 16, delay: 0.12 },
      patterns: {
        V1: 'A4 = = = = = | = = = = = = | = = = = = = | = = = = | = = . .',
        V2: 'A4 = = = . . | A4 = = = . . | A4 = = = . . | A4 = = . | . . . .',
        V3: 'A4 = = = . . | A4 = = = . . | . . . . . . | A4 = = . | A4 = = .',
        C1: 'A4 = = = = . | A4 = = = = . | G4 = = = = = | = = = = | = = = .',
        C2: 'A4 = = = = . | A4 = = = = . | C5 = = = = = | = = = = | = = = .',
        C3: 'D5 = = = = . | D5 = = = = . | C5 = = = = = | = = = = | = = = .',
        C4: 'A4 = = = = . | A4 = = = = . | B4 = = = = . | B4 = = . | B4 = = .',
      },
    },
    lead: {
      wave: 'sawtooth', volume: 0.2,
      env: { attack: 0.002, decay: 0.12, sustain: 0.7, release: 0.04 },
      patterns: {
        LI: 'A5! = = = = = = = = = = = | . . . . . . . . . . . . . .',
        LR: 'A5! = = = = = | E5! = = = = = | G5! = = = = = | A5! = = = | G5! = = =',
        L1: 'A5! = = = = = = = = = = = | G5! = = = = = = = = = = = = =',
        L2: 'A5! = = = = = = = = = = = | C6! = = = = = = = = = = = = =',
        L3: 'D6! = = = = = = = = = = = | C6! = = = = = = = = = = = = =',
        L4: 'A5! = = = = = = = = = = = | B5! = = = = = = = = = = = = =',
      },
    },
    gtr: { wave: 'pulse', duty: 0.25, volume: 0.13, env: CHORD_ENV, patterns: strings(0) },
    gtr2: { wave: 'pulse', duty: 0.25, volume: 0.09, env: CHORD_ENV, patterns: strings(1) },
    gtr3: { wave: 'pulse', duty: 0.25, volume: 0.09, env: CHORD_ENV, patterns: strings(2) },
    tri: {
      wave: 'triangle', volume: 0.45,
      env: { attack: 0.002, decay: 0.05, sustain: 0.85, release: 0.03 },
      patterns: {
        XI: 'A2! = = = = = = = = = = = | . . . . . . . . . . . . . .',
        XR: 'A2! = = = = = | E2! = = = = = | G2! = = = = = | A2! = = = | G2! = = =',
        X1: 'A2! = A2 = A2 = | A2! = E3 = = = | G2! = D3 = = = | G2! = = = | F3! = = =',
        X2: 'A2! = = = = = | E3! = A2 = = = | C3! = G2 = = = | G2! = = = | D3! = = =',
        X3: 'D3! = A2 = = = | = = = = D3 = | C3! = = = = = | F3! = = = | D3! = = =',
        X4: 'A2! = C3 = = = | A2! = E3 = = = | B2! = G2 = = = | D3! = = = | F3! = = =',
      },
    },
    noise: {
      wave: 'noise', volume: 0.42,
      patterns: {
        DI: 'c . . . . . | . . . . . . | . . . . . . | s . s . | s s s s',
        DA: 'k . k . s . | k . k . s . | k . h . s . | k . s . | k k s .',
        DC: 'c . h . k . | s . h . k . | c . h . k . | s . h . | k . s .',
        DF: 'c . h . k . | s . h . k . | c . s . s . | s s s . | s s s s',
      },
    },
  },
  order: [
    { lead: 'LI', gtr: 'GI', gtr2: 'GI', gtr3: 'GI', tri: 'XI', noise: 'DI' },
    { vox: 'V1', lead: 'LR', gtr: 'GR', gtr2: 'GR', gtr3: 'GR', tri: 'XR', noise: 'DA' },
    { vox: 'V2', lead: 'LR', gtr: 'GR', gtr2: 'GR', gtr3: 'GR', tri: 'XR', noise: 'DA' },
    { vox: 'V3', lead: 'LR', gtr: 'GR', gtr2: 'GR', gtr3: 'GR', tri: 'XR', noise: 'DA' },
    { vox: 'V1', lead: 'LR', gtr: 'GR', gtr2: 'GR', gtr3: 'GR', tri: 'XR', noise: 'DA' },
    { vox: 'C1', lead: 'L1', gtr: 'GC', gtr2: 'GC', gtr3: 'GC', tri: 'X1', noise: 'DC' },
    { vox: 'C2', lead: 'L2', gtr: 'GC', gtr2: 'GC', gtr3: 'GC', tri: 'X2', noise: 'DC' },
    { vox: 'C3', lead: 'L3', gtr: 'GC', gtr2: 'GC', gtr3: 'GC', tri: 'X3', noise: 'DC' },
    { vox: 'C4', lead: 'L4', gtr: 'GC', gtr2: 'GC', gtr3: 'GC', tri: 'X4', noise: 'DF' },
  ],
};
