/**
 * ch02_broke_orbit — "A Sack of Potatoes" (Chapter 2: orbit after the gig, broke again).
 * Quiet, wide, unresolved. 72 BPM, 4/4, 16 bars (53 s), loops. This is the screamed line of
 * `four_dollars` a perfect fourth lower (E minor becomes B minor: its roots E E F G | E E C D
 * are B B C D | B B G A here) and much sparser: every bar of the original is two bars, the
 * repeated notes are gone, nothing is accented and there is no kit.
 * The triangle holds each root for two bars, a sine holds the fifth above it (no thirds, so no
 * chord ever says major or minor), and pulse1 states the line with a long tail. In the second
 * half `shine` doubles the line an octave up, nine cents sharp. The last bar hangs on F#5 over A.
 * `ticks` is the van's engine cooling.
 */
const BAR = (n) => `${n} = = = = = = = | = = = = = = = =`;
const LEAD = {
  // four_dollars S1-S4, a fourth down
  L1: 'F#4 = = = = = . . | F#4 = = = A4 = = =',
  L2: 'B4 = = = = = = = | . . . . F#4 = = .',
  L3: 'B4 = = = = = . . | D5 = = = B4 = = =',
  L4: 'A4 = = = F#4 = = = | = = = = . . . .',
  L5: 'C5 = = = = = . . | E5 = = = C5 = = =',
  L6: 'G4 = = = = = = = | = = = = . . . .',
  L7: 'D5 = = = = = . . | F#5 = = = D5 = = =',
  L8: 'A4 = = = = = = = | F#4 = = = A4 = = =',
  // S5-S8, a fourth down
  L9:  'B4 = = = = = . . | . . . . D5 = = =',
  L10: 'E5 = = = D5 = = = | B4 = = = = = = =',
  L11: 'F#4 = = = = = = = | A4 = = = B4 = = =',
  L12: 'D5 = = = = = = = | = = = = . . . .',
  L13: 'G4 = = = = = . . | B4 = = = D5 = = =',
  L14: 'E5 = = = D5 = = = | B4 = = = = = = =',
  L15: 'A4 = = = = = . . | C#5 = = = E5 = = =',
  L16: 'F#5 = = = = = = = | = = = = = = = =',
};
export default {
  id: 'ch02_broke_orbit',
  title: 'A Sack of Potatoes',
  bpm: 72,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  channels: {
    pulse1: {
      wave: 'pulse', duty: 0.25, volume: 0.17,
      env: { attack: 0.04, decay: 0.3, sustain: 0.6, release: 0.4 },
      vibrato: { rate: 4.5, depth: 14, delay: 0.4 },
      patterns: LEAD,
    },
    shine: {
      wave: 'pulse', duty: 0.125, volume: 0.05, octave: 1, detune: 9,
      env: { attack: 0.1, decay: 0.3, sustain: 0.5, release: 0.5 },
      patterns: LEAD,
    },
    tri: {
      wave: 'triangle', volume: 0.38,
      env: { attack: 0.08, decay: 0.6, sustain: 0.6, release: 0.5 },
      patterns: { B: BAR('B2'), C: BAR('C3'), D: BAR('D3'), G: BAR('G2'), A: BAR('A2'), H: '= = = = = = = = | = = = = = = = =' },
    },
    pad: { // the fifth above the root
      wave: 'sine', volume: 0.14,
      env: { attack: 0.6, decay: 1, sustain: 0.7, release: 0.8 },
      patterns: { B: BAR('F#3'), C: BAR('G3'), D: BAR('A3'), G: BAR('D3'), A: BAR('E3'), H: '= = = = = = = = | = = = = = = = =' },
    },
    ticks: {
      wave: 'noise', volume: 0.1,
      patterns: {
        T1: 'h . . . . . . . | . . . h . . . .',
        T2: '. . . . . . h . | . . . . . . . .',
      },
    },
  },
  order: [
    { pulse1: 'L1', tri: 'B', pad: 'B', ticks: 'T1' },                  // B
    { pulse1: 'L2', tri: 'H', pad: 'H', ticks: 'T2' },
    { pulse1: 'L3', tri: 'B', pad: 'B', ticks: 'T1' },                  // B
    { pulse1: 'L4', tri: 'H', pad: 'H', ticks: 'T2' },
    { pulse1: 'L5', tri: 'C', pad: 'C', ticks: 'T1' },                  // C
    { pulse1: 'L6', tri: 'H', pad: 'H', ticks: 'T2' },
    { pulse1: 'L7', tri: 'D', pad: 'D', ticks: 'T1' },                  // D
    { pulse1: 'L8', tri: 'H', pad: 'H', ticks: 'T2' },
    { pulse1: 'L9', shine: 'L9', tri: 'B', pad: 'B', ticks: 'T1' },     // B
    { pulse1: 'L10', shine: 'L10', tri: 'H', pad: 'H', ticks: 'T2' },
    { pulse1: 'L11', shine: 'L11', tri: 'B', pad: 'B', ticks: 'T1' },   // B
    { pulse1: 'L12', shine: 'L12', tri: 'H', pad: 'H', ticks: 'T2' },
    { pulse1: 'L13', shine: 'L13', tri: 'G', pad: 'G', ticks: 'T1' },   // G
    { pulse1: 'L14', shine: 'L14', tri: 'H', pad: 'H', ticks: 'T2' },
    { pulse1: 'L15', shine: 'L15', tri: 'A', pad: 'A', ticks: 'T1' },   // A
    { pulse1: 'L16', shine: 'L16', tri: 'H', pad: 'H', ticks: 'T2' },
  ],
};
