/**
 * ch03_library — "Public Archives" (Chapter 3: the hall before the show).
 * Room tone, a clock, page turns for percussion. Very quiet. 72 BPM, 4/4, 8 bars, loops.
 * - `room` is the building: a sine on E3, never louder than a fridge.
 * - `clock` ticks on every beat, tick and tock a third apart, on a 12.5% pulse so thin it is almost a click.
 * - `pages` is an open hat turned down to nothing, once every bar or two, never on the beat you expect.
 * - The library tune (`tune`, a triangle) plays once and then the room has the last four bars to itself.
 *   ch03_stacks is this tune on tiptoe.
 */
const HELD = (n) => `${n} = = = = = = = | = = = = = = = =`;

export default {
  id: 'ch03_library',
  title: 'Public Archives',
  bpm: 72,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  volume: 0.75,
  channels: {
    room: {
      wave: 'sine', volume: 0.07,
      env: { attack: 0.4, decay: 0.1, sustain: 1, release: 0.4 },
      patterns: { R: HELD('E3') },
    },
    clock: {
      wave: 'pulse', duty: 0.125, volume: 0.05,
      env: { attack: 0.001, decay: 0.015, sustain: 0, release: 0.01 },
      patterns: { C: 'C7 . . . A6 . . . | C7 . . . A6 . . .' },
    },
    pages: {
      wave: 'noise', volume: 0.08,
      patterns: {
        P1: '. . . . . . . . | . . . o . . . .',
        P2: '. . . . . . . . | . . . . . . . .',
        P3: '. . . . . . o . | . . . . . . . .',
      },
    },
    tune: {
      wave: 'triangle', volume: 0.3,
      env: { attack: 0.02, decay: 0.25, sustain: 0.6, release: 0.3 },
      patterns: {
        T1: 'E4 = = = G4 = = = | A4 = = = = = = .',
        T2: 'G4 = = = E4 = D4 = | C4 = = = = = = .',
        T3: 'E4 = = = G4 = = = | C5 = = = B4 = A4 =',
        T4: 'G4 = = = = = = = | . . . . . . . .',
      },
    },
    bass: {
      wave: 'sine', volume: 0.22,
      env: { attack: 0.03, decay: 0.3, sustain: 0.6, release: 0.3 },
      patterns: {
        C: 'C3 = = = = = = = | G2 = = = = = = .',
        A: 'A2 = = = = = = = | E2 = = = = = = .',
        F: 'F2 = = = = = = = | A2 = = = = = = .',
        G: 'G2 = = = = = = = | = = = = = = = .',
      },
    },
  },
  order: [
    { room: 'R', clock: 'C', pages: 'P2', tune: 'T1', bass: 'C' },
    { room: 'R', clock: 'C', pages: 'P1', tune: 'T2', bass: 'A' },
    { room: 'R', clock: 'C', pages: 'P2', tune: 'T3', bass: 'F' },
    { room: 'R', clock: 'C', pages: 'P3', tune: 'T4', bass: 'G' },
    { room: 'R', clock: 'C', pages: 'P2', bass: 'C' },
    { room: 'R', clock: 'C', pages: 'P1' },
    { room: 'R', clock: 'C', pages: 'P2', bass: 'F' },
    { room: 'R', clock: 'C', pages: 'P3' },
  ],
};
