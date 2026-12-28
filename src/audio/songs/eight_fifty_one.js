/**
 * eight_fifty_one: what the blank Options row plays at 8:51 in the evening (docs/MANUAL_SECRETS_DESIGN.md "8:51").
 * 85 BPM, 4/4, eighteen bars, 51 seconds, `loop: false`. One instrument and the room: a 25 % pulse picks four chords
 * four times and does not resolve, over a sine that is the room's own hum. No words. It plays once and stops.
 */
const A = 'E3 B3 E4 G4 = B3 E4 =';
const B = 'C3 G3 C4 E4 = G3 C4 =';
const C = 'G2 D3 G3 B3 = D3 G3 =';
const D = 'D3 A3 D4 F#4 = A3 D4 =';
const round = ['A', 'B', 'C', 'D'].map((p) => ({ guitar: p }));

export default {
  id: 'eight_fifty_one',
  title: '8:51',
  bpm: 85,
  beatsPerBar: 4,
  stepsPerBeat: 2,
  loop: false,
  volume: 0.8,
  channels: {
    guitar: {
      wave: 'pulse', duty: 0.25, volume: 0.26,
      env: { attack: 0.004, decay: 0.5, sustain: 0.35, release: 0.5 },
      vibrato: { rate: 4.5, depth: 6, delay: 0.3 },
      patterns: { A, B, C, D, E: 'E3 = = = B3 = = =', F: 'E3 = = = . . . .' },
    },
    room: {
      wave: 'sine', volume: 0.07,
      env: { attack: 1.2, decay: 0.5, sustain: 1, release: 1.2 },
      patterns: { R: 'E2 = = = = = = =', X: 'E2 = = = . . . .' },
    },
  },
  order: [
    ...Array.from({ length: 4 }, () => round).flat().map((b) => ({ ...b, room: 'R' })),
    { guitar: 'E', room: 'R' },
    { guitar: 'F', room: 'X' },
  ],
};
