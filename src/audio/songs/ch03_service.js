/**
 * ch03_service — the service corridor (Chapter 3, CS3-24 on). The yachts' bossa through a wall: the same eight bars,
 * an octave down on soft triangles with the tune gone, the bass a thump, no drums but the rim. Under it, held, a
 * floor unit's hum: two sines a few cents apart, so it beats slowly.
 */
export default {
  id: 'ch03_service',
  title: 'Bossa, Through a Wall',
  bpm: 100,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  channels: {
    wall1: {
      wave: 'triangle', volume: 0.12, octave: -1,
      env: { attack: 0.02, decay: 0.3, sustain: 0.3, release: 0.25 },
      patterns: {
        P1: 'A3 = . A3 = . A3 = | . . A3 = . A3 = .',
        P2: 'G3 = . G3 = . G3 = | . . G3 = . G3 = .',
        P3: 'F3 = . F3 = . F3 = | . . F3 = . F3 = .',
        P4: 'F3 = . F3 = . F3 = | . . F3 = . F3 = .',
        P5: 'E3 = . E3 = . E3 = | . . E3 = . E3 = .',
        P6: 'E3 = . E3 = . E3 = | . . E3 = . E3 = .',
        P7: 'F3 = . F3 = . F3 = | . . F3 = . F3 = .',
        P8: 'E3 = . E3 = . E3 = | . . E3 = . E3 = .',
      },
    },
    wall2: {
      wave: 'triangle', volume: 0.1, octave: -1,
      env: { attack: 0.02, decay: 0.3, sustain: 0.3, release: 0.25 },
      patterns: {
        P1: 'C4 = . C4 = . C4 = | . . C4 = . C4 = .',
        P2: 'B3 = . B3 = . B3 = | . . C#4 = . C#4 = .',
        P3: 'A3 = . A3 = . A3 = | . . A3 = . A3 = .',
        P4: 'B3 = . B3 = . B3 = | . . B3 = . B3 = .',
        P5: 'G3 = . G3 = . G3 = | . . G3 = . G3 = .',
        P6: 'G3 = . G3 = . G3 = | . . G3 = . G3 = .',
        P7: 'A3 = . A3 = . A3 = | . . B3 = . B3 = .',
        P8: 'G3 = . G3 = . G3 = | . . G3 = . G3 = .',
      },
    },
    bass: {
      wave: 'triangle', volume: 0.3, octave: -1,
      env: { attack: 0.01, decay: 0.15, sustain: 0.2, release: 0.1 },
      patterns: {
        B1: 'F2 = = = = = C3 = | F2 = = = = = C3 =',
        B2: 'E2 = = = = = B2 = | A2 = = = = = E2 =',
        B3: 'D2 = = = = = A2 = | D2 = = = = = A2 =',
        B4: 'G2 = = = = = D2 = | G2 = = = = = D2 =',
        B5: 'C2 = = = = = G2 = | C2 = = = = = G2 =',
        B6: 'A2 = = = = = E2 = | A2 = = = = = E2 =',
        B7: 'D2 = = = = = A2 = | G2 = = = = = D2 =',
        B8: 'C2 = = = = = G2 = | C2 = = = = = G2 =',
      },
    },
    rim: {
      wave: 'noise', volume: 0.04,
      patterns: {
        R: 's . . s . . s . | . . s . . s . .',
      },
    },
    hum: {
      wave: 'sine', volume: 0.1,
      env: { attack: 0.3, decay: 0.1, sustain: 1, release: 0.3 },
      patterns: {
        H: 'A1 = = = = = = = | = = = = = = = =',
      },
    },
    hum2: {
      wave: 'sine', volume: 0.07, detune: 9,
      env: { attack: 0.3, decay: 0.1, sustain: 1, release: 0.3 },
      patterns: {
        H: 'A1 = = = = = = = | = = = = = = = =',
      },
    },
  },
  order: [
    { wall1: 'P1', wall2: 'P1', bass: 'B1', rim: 'R', hum: 'H', hum2: 'H' },
    { wall1: 'P2', wall2: 'P2', bass: 'B2', rim: 'R', hum: 'H', hum2: 'H' },
    { wall1: 'P3', wall2: 'P3', bass: 'B3', rim: 'R', hum: 'H', hum2: 'H' },
    { wall1: 'P4', wall2: 'P4', bass: 'B4', rim: 'R', hum: 'H', hum2: 'H' },
    { wall1: 'P5', wall2: 'P5', bass: 'B5', rim: 'R', hum: 'H', hum2: 'H' },
    { wall1: 'P6', wall2: 'P6', bass: 'B6', rim: 'R', hum: 'H', hum2: 'H' },
    { wall1: 'P7', wall2: 'P7', bass: 'B7', rim: 'R', hum: 'H', hum2: 'H' },
    { wall1: 'P8', wall2: 'P8', bass: 'B8', rim: 'R', hum: 'H', hum2: 'H' },
  ],
};
