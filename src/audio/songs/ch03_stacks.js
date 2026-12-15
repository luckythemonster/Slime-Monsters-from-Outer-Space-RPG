/**
 * ch03_stacks — "Quiet Please" (Chapter 3: the stacks and the Library of Things).
 * The library tune on tiptoe: plucked bass and rests. 96 BPM, 4/4, 8 bars, loops.
 * - `pluck` is the bass, a short triangle on the beat, and it never leaves.
 * - `lead` is the tune from ch03_library, one staccato note per beat, with rests where the long notes were.
 * - `counter` sneaks between the beats on a 12.5% pulse.
 * - `steps` is a closed hat on the off-beats: someone walking on the balls of their feet.
 * - `room` is the building's hum from ch03_library, a sine on E3, so the stacks are never quite silent.
 * The room thins it (`thin`): a voice goes for every three letters lit, the lead first, then the counter, then
 * the steps, so a loud player hears the room go quiet around them until only the bass and the hum are left.
 */
export default {
  id: 'ch03_stacks',
  title: 'Quiet Please',
  bpm: 96,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  volume: 0.9,
  thin: ['lead', 'counter', 'steps'],
  channels: {
    room: {
      wave: 'sine', volume: 0.06,
      env: { attack: 0.4, decay: 0.1, sustain: 1, release: 0.4 },
      patterns: { R: 'E3 = = = = = = = | = = = = = = = =' },
    },
    pluck: {
      wave: 'triangle', volume: 0.46,
      env: { attack: 0.003, decay: 0.09, sustain: 0.1, release: 0.05 },
      patterns: {
        C: 'C3 . . . G2 . . . | C3 . . . . . G2 .',
        A: 'A2 . . . E3 . . . | A2 . . . . . E2 .',
        F: 'F2 . . . C3 . . . | F2 . . . . . A2 .',
        G: 'G2 . . . D3 . . . | G2 . . . B2 . D3 .',
      },
    },
    lead: {
      wave: 'pulse', duty: 0.25, volume: 0.14,
      env: { attack: 0.002, decay: 0.06, sustain: 0.2, release: 0.04 },
      patterns: {
        L1: 'E5 . . . G5 . . . | A5 . . . . . . .',
        L2: 'G5 . . . E5 . D5 . | C5 . . . . . . .',
        L3: 'E5 . . . G5 . . . | C6 . . . B5 . A5 .',
        L4: 'G5 . . . . . . . | . . . . . . . .',
      },
    },
    counter: {
      wave: 'pulse', duty: 0.125, volume: 0.09,
      env: { attack: 0.002, decay: 0.05, sustain: 0.1, release: 0.03 },
      patterns: {
        K1: '. . G4 . . . E4 . | . . G4 . . . C5 .',
        K2: '. . E4 . . . C4 . | . . E4 . . . A4 .',
        K3: '. . A4 . . . F4 . | . . A4 . . . C5 .',
        K4: '. . B4 . . . G4 . | . . D5 . . . B4 .',
      },
    },
    steps: {
      wave: 'noise', volume: 0.12,
      patterns: {
        S: '. . h . . . h . | . . h . . . h .',
        S2: '. . h . . . h . | . . h . h . h .',
      },
    },
  },
  order: [
    { room: 'R', pluck: 'C', lead: 'L1', counter: 'K1', steps: 'S' },
    { room: 'R', pluck: 'A', lead: 'L2', counter: 'K2', steps: 'S' },
    { room: 'R', pluck: 'F', lead: 'L3', counter: 'K3', steps: 'S' },
    { room: 'R', pluck: 'G', lead: 'L4', counter: 'K4', steps: 'S2' },
    { room: 'R', pluck: 'C', counter: 'K1', steps: 'S' },
    { room: 'R', pluck: 'A', counter: 'K2', steps: 'S' },
    { room: 'R', pluck: 'F', lead: 'L3', counter: 'K3', steps: 'S' },
    { room: 'R', pluck: 'G', lead: 'L4', counter: 'K4', steps: 'S2' },
  ],
};
