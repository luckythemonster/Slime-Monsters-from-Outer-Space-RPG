/**
 * ch02_parking — "Park to Validate" (Chapter 2: the zero-gravity parallel-parking minigame).
 * A waltz that is trying to stay calm. 88 BPM, 3/4 (12 steps a bar), F major, 16 bars, loops.
 * Oom on the triangle, pah-pah on two 25% pulses (a dyad per hit), and a melody that floats
 * into its notes on long slides. Bars 1-8 keep it together: F F Gm C7 | F Dm Gm C7.
 * Bars 9-16 do not, quite: Bb, then the bass creeps up under the same hands (Bdim, F/C), D7,
 * Gm, a borrowed Bbm, and two bars of C7 where the melody climbs and tumbles back down.
 * `sensor` is the van's proximity beep on C6: once a bar, then twice, then every beat, then
 * all of bar 16. The hats are a clock, and it speeds up too. The loop puts it all back.
 * `pad` is the zero gravity: a sine an octave over the bass, held through every bar, so the
 * rests between phrases are never empty.
 */
const OOM = (n) => `${n} = = . . . . . . . . .`;
const PAH = (n) => `. . . . ${n} = . . ${n} = . .`;
const BAR = (n) => `${n} = = = = = = = = = = =`;
export default {
  id: 'ch02_parking',
  title: 'Park to Validate',
  bpm: 88,
  beatsPerBar: 3,
  stepsPerBeat: 4,
  loop: true,
  channels: {
    pulse1: {
      wave: 'pulse', duty: 0.5, volume: 0.2,
      env: { attack: 0.03, decay: 0.15, sustain: 0.75, release: 0.12 },
      vibrato: { rate: 5, depth: 14, delay: 0.25 },
      slideTime: 0.14,
      patterns: {
        W1:  'A4 = = = = = = = C5 = = =',
        W2:  'F5~ = = = = = = = = = = =',
        W3:  'D5 = = = = = = = Bb4 = = =',
        W4:  'C5 = = = = = = = = = . .',
        W6:  'F5~ = = = = = = = A5 = = =',
        W7:  'G5 = = = = = F5 = D5 = = =',
        W8:  'E5 = = = = = = = = = . .',
        W9:  'D5 = = = = = = = F5 = = =',
        W10: 'Ab5~ = = = = = = = F5 = D5 =',
        W11: 'C5 = = = = = = = A5~ = = =',
        W12: 'F#5 = = = = = Eb5 = D5 = C5 =',
        W13: 'Bb4 = = = = = = = D5 = = =',
        W14: 'Db5~ = = = = = = = F5 = = =',
        W15: 'E5 = = = G5 = = = Bb5 = = =',
        W16: 'C6 = . Bb5 . G5 . E5 . C5 = =',   // the tumble
      },
    },
    pah: {
      wave: 'pulse', duty: 0.25, volume: 0.12,
      env: { attack: 0.004, decay: 0.12, sustain: 0.3, release: 0.06 },
      patterns: { C5: PAH('C5'), D5: PAH('D5'), Bb4: PAH('Bb4'), Db5: PAH('Db5') },
    },
    pah2: {
      wave: 'pulse', duty: 0.25, volume: 0.1,
      env: { attack: 0.004, decay: 0.12, sustain: 0.3, release: 0.06 },
      patterns: { A4: PAH('A4'), Bb4: PAH('Bb4'), E4: PAH('E4'), Ab4: PAH('Ab4'), Fs4: PAH('F#4') },
    },
    tri: {
      wave: 'triangle', volume: 0.45,
      env: { attack: 0.006, decay: 0.15, sustain: 0.7, release: 0.1 },
      patterns: {
        F2: OOM('F2'), G2: OOM('G2'), Bb2: OOM('Bb2'), B2: OOM('B2'), C3: OOM('C3'), D3: OOM('D3'),
        Walk: 'C3 = = . E3 = = . G3 = = .',
      },
    },
    pad: {
      wave: 'sine', volume: 0.08,
      env: { attack: 0.15, decay: 0.2, sustain: 0.9, release: 0.25 },
      patterns: { F3: BAR('F3'), G3: BAR('G3'), Bb3: BAR('Bb3'), B3: BAR('B3'), C4: BAR('C4'), D4: BAR('D4') },
    },
    sensor: {
      wave: 'pulse', duty: 0.125, volume: 0.07,
      env: { attack: 0.002, decay: 0.03, sustain: 0.6, release: 0.02 },
      patterns: {
        SA: '. . . . . . . . C6 . . .',
        SB: '. . . . C6 . . . C6 . . .',
        SC: 'C6 . . . C6 . . . C6 . . .',
        SD: 'C6 . C6 . C6 . C6 . C6 C6 C6 C6',
      },
    },
    noise: {
      wave: 'noise', volume: 0.16,
      patterns: {
        HA: 'h . . . h . . . h . . .',
        HB: 'h . h . h . h . h . h .',
        HC: 'h . h . h h h h o . . .',
      },
    },
  },
  order: [
    // calm
    { pulse1: 'W1', pah: 'C5', pah2: 'A4', tri: 'F2', pad: 'F3', sensor: 'SA', noise: 'HA' },      // F
    { pulse1: 'W2', pah: 'C5', pah2: 'A4', tri: 'C3', pad: 'F3', sensor: 'SA', noise: 'HA' },      // F
    { pulse1: 'W3', pah: 'D5', pah2: 'Bb4', tri: 'G2', pad: 'G3', sensor: 'SA', noise: 'HA' },     // Gm
    { pulse1: 'W4', pah: 'Bb4', pah2: 'E4', tri: 'C3', pad: 'C4', sensor: 'SA', noise: 'HA' },     // C7
    { pulse1: 'W1', pah: 'C5', pah2: 'A4', tri: 'F2', pad: 'F3', sensor: 'SA', noise: 'HA' },      // F
    { pulse1: 'W6', pah: 'D5', pah2: 'A4', tri: 'D3', pad: 'D4', sensor: 'SA', noise: 'HA' },      // Dm
    { pulse1: 'W7', pah: 'D5', pah2: 'Bb4', tri: 'G2', pad: 'G3', sensor: 'SA', noise: 'HA' },     // Gm
    { pulse1: 'W8', pah: 'Bb4', pah2: 'E4', tri: 'C3', pad: 'C4', sensor: 'SA', noise: 'HA' },     // C7
    // less calm
    { pulse1: 'W9', pah: 'D5', pah2: 'Bb4', tri: 'Bb2', pad: 'Bb3', sensor: 'SB', noise: 'HB' },   // Bb
    { pulse1: 'W10', pah: 'D5', pah2: 'Ab4', tri: 'B2', pad: 'B3', sensor: 'SB', noise: 'HB' },    // Bdim
    { pulse1: 'W11', pah: 'C5', pah2: 'A4', tri: 'C3', pad: 'C4', sensor: 'SB', noise: 'HB' },     // F/C
    { pulse1: 'W12', pah: 'C5', pah2: 'Fs4', tri: 'D3', pad: 'D4', sensor: 'SB', noise: 'HB' },    // D7
    { pulse1: 'W13', pah: 'D5', pah2: 'Bb4', tri: 'G2', pad: 'G3', sensor: 'SB', noise: 'HB' },    // Gm
    { pulse1: 'W14', pah: 'Db5', pah2: 'Bb4', tri: 'Bb2', pad: 'Bb3', sensor: 'SB', noise: 'HB' }, // Bbm
    { pulse1: 'W15', pah: 'Bb4', pah2: 'E4', tri: 'C3', pad: 'C4', sensor: 'SC', noise: 'HB' },    // C7
    { pulse1: 'W16', pah: 'Bb4', pah2: 'E4', tri: 'Walk', pad: 'C4', sensor: 'SD', noise: 'HC' },  // C7
  ],
};
