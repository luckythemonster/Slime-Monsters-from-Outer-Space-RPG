/**
 * ch02_belt — "Yellow Smog" (Chapter 2: the descent, the trench, the ramp).
 * Slow and humid, 96 BPM, 4/4, G minor. 24 bars (60 s), loops: A (Gm Gm Eb F | Gm Gm Cm D),
 * B (Eb Eb Bb F | Eb Eb Cm D), then A again with the kit's backbeat and a new second half.
 * A machine hum runs under all of it: a sawtooth on the root that throbs twice a bar and a
 * triangle a fifth up, detuned against each other so they beat like a harvester two rows over.
 * The minor figure (pulse1) enters on beat 2 and sags into its notes with slow slides. pulse2 is
 * the glowing crops: two-note drips with their own echo in A, a plucked arpeggio in B.
 */
const HUM = (n) => `${n} = = = = = = = | ${n} = = = = = = =`;
const HOLD = (n) => `${n} = = = = = = = | = = = = = = = =`;
export default {
  id: 'ch02_belt',
  title: 'Yellow Smog',
  bpm: 96,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  channels: {
    pulse1: {
      wave: 'pulse', duty: 0.25, volume: 0.2,
      env: { attack: 0.03, decay: 0.15, sustain: 0.7, release: 0.15 },
      vibrato: { rate: 4.5, depth: 16, delay: 0.3 },
      slideTime: 0.12,
      patterns: {
        // A: the figure
        M1: '. . . . G4 = = = | Bb4 = = = = = A4~ =',
        M2: 'G4 = = = = = = = | D4~ = = = = = = =',
        M3: '. . . . G4 = = = | Bb4 = = = = = C5 =',
        M4: 'A4~ = = = = = = = | F4 = = = = = . .',
        M5: '. . . . D5 = = = | C5 = = = Bb4 = A4 =',
        M6: 'Bb4 = = = = = G4~ = | = = = = = = . .',
        M7: '. . . . Eb5 = = = | D5 = = = C5 = = =',
        M8: 'D5 = = = = = = = | F#4 = = = A4 = = =',
        // B: higher, longer
        N1: 'G5 = = = = = = = | = = = = F5 = Eb5 =',
        N2: 'Bb4~ = = = = = = = | . . . . Eb5 = F5 =',
        N3: 'D5 = = = = = = = | = = = = F5 = = =',
        N4: 'C5~ = = = = = = = | A4 = = = = = . .',
        N5: 'G5 = = = = = = = | = = = = Bb5 = G5 =',
        N6: 'F5 = = = Eb5 = = = | = = = = D5 = Eb5 =',
        N7: 'C5 = = = = = = = | Eb5 = = = G5 = = =',
        N8: 'F#5~ = = = = = = = | = = = = D5 = = =',
        // A again: a new second half
        V5: '. . . . D5 = = = | G5 = = = = = F5~ =',
        V6: 'D5 = = = = = Bb4~ = | = = = = = = . .',
        V7: '. . . . C5 = = = | Eb5 = = = D5 = C5 =',
        V8: 'A4 = = = = = = = | = = = = = = . .',
      },
    },
    pulse2: {
      wave: 'pulse', duty: 0.125, volume: 0.1,
      env: { attack: 0.002, decay: 0.12, sustain: 0.2, release: 0.1 },
      patterns: {
        // drips: a note and its echo
        PA:  'D6! . . D6 . . . . | . . . . . . . .',
        PB:  '. . . . . . . . | . . Bb5! . . Bb5 . .',
        PC:  'Eb6! . . Eb6 . . . . | . . . . . . . .',
        PD:  '. . . . . . C6! . | . C6 . . A5! . . A5',
        PF:  '. . . . . . . . | . . A5! . . A5 . F#5',
        PAB: 'D6! . . D6 . . . . | . . Bb5! . . Bb5 . .',
        PCD: 'Eb6! . . Eb6 . . . . | . . G5! . . G5 . .',
        // B: arpeggios
        AEb: 'Eb4 . G4 . Bb4 . G4 . | Eb4 . G4 . Bb4 . Eb5 .',
        ABb: 'D4 . F4 . Bb4 . F4 . | D4 . F4 . Bb4 . D5 .',
        AF:  'C4 . F4 . A4 . F4 . | C4 . F4 . A4 . C5 .',
        ACm: 'C4 . Eb4 . G4 . Eb4 . | C4 . Eb4 . G4 . C5 .',
        AD:  'D4 . F#4 . A4 . F#4 . | D4 . F#4 . C5 . A4 .',
      },
    },
    tri: {
      wave: 'triangle', volume: 0.42,
      env: { attack: 0.01, decay: 0.15, sustain: 0.8, release: 0.1 },
      patterns: {
        BGm: 'G2 = = = = = . . | G2 = = . D3 = = .',
        BEb: 'Eb3 = = = = = . . | Eb3 = = . Bb2 = = .',
        BF:  'F2 = = = = = . . | F2 = = . C3 = = .',
        BCm: 'C3 = = = = = . . | C3 = = . G2 = = .',
        BBb: 'Bb2 = = = = = . . | Bb2 = = . F3 = = .',
        BD:  'D3 = = = = = . . | D3 = = . A2 = = .',
        BD2: 'D3 = = = = = . . | D3 = = . F#2 = A2 =',
      },
    },
    hum: { // the machine: a sawtooth on the root, swelling twice a bar
      wave: 'sawtooth', volume: 0.075, detune: -7,
      env: { attack: 0.12, decay: 0.3, sustain: 0.7, release: 0.3 },
      patterns: { G: HUM('G2'), F: HUM('F2'), A: HUM('A2') },
    },
    hum2: { // a fifth up and nine cents sharp, so the two beat against each other
      wave: 'triangle', volume: 0.11, detune: 9,
      env: { attack: 0.2, decay: 0.3, sustain: 0.8, release: 0.3 },
      patterns: { D: HOLD('D3'), Eb: HOLD('Eb3'), C: HOLD('C3') },
    },
    noise: {
      wave: 'noise', volume: 0.2,
      patterns: {
        NA:  'k . . . . . h . | . . h . . . h .',
        NA2: 'k . . . . . h . | . . h . . k h o',
        NB:  'k . . . . . h . | s . . h . . h .',
        NB2: 'k . . . . . h . | s . . h . k h o',
      },
    },
  },
  order: [
    // A
    { pulse1: 'M1', pulse2: 'PA', tri: 'BGm', hum: 'G', hum2: 'D', noise: 'NA' },    // Gm
    { pulse1: 'M2', pulse2: 'PB', tri: 'BGm', hum: 'G', hum2: 'D', noise: 'NA' },    // Gm
    { pulse1: 'M3', pulse2: 'PC', tri: 'BEb', hum: 'G', hum2: 'Eb', noise: 'NA' },   // Eb
    { pulse1: 'M4', pulse2: 'PD', tri: 'BF', hum: 'F', hum2: 'C', noise: 'NA' },     // F
    { pulse1: 'M5', pulse2: 'PA', tri: 'BGm', hum: 'G', hum2: 'D', noise: 'NA' },    // Gm
    { pulse1: 'M6', pulse2: 'PB', tri: 'BGm', hum: 'G', hum2: 'D', noise: 'NA' },    // Gm
    { pulse1: 'M7', pulse2: 'PC', tri: 'BCm', hum: 'G', hum2: 'Eb', noise: 'NA' },   // Cm
    { pulse1: 'M8', pulse2: 'PF', tri: 'BD', hum: 'A', hum2: 'D', noise: 'NA2' },    // D
    // B
    { pulse1: 'N1', pulse2: 'AEb', tri: 'BEb', hum: 'G', hum2: 'Eb', noise: 'NB' },  // Eb
    { pulse1: 'N2', pulse2: 'AEb', tri: 'BEb', hum: 'G', hum2: 'Eb', noise: 'NB' },  // Eb
    { pulse1: 'N3', pulse2: 'ABb', tri: 'BBb', hum: 'F', hum2: 'D', noise: 'NB' },   // Bb
    { pulse1: 'N4', pulse2: 'AF', tri: 'BF', hum: 'F', hum2: 'C', noise: 'NB2' },    // F
    { pulse1: 'N5', pulse2: 'AEb', tri: 'BEb', hum: 'G', hum2: 'Eb', noise: 'NB' },  // Eb
    { pulse1: 'N6', pulse2: 'AEb', tri: 'BEb', hum: 'G', hum2: 'Eb', noise: 'NB' },  // Eb
    { pulse1: 'N7', pulse2: 'ACm', tri: 'BCm', hum: 'G', hum2: 'Eb', noise: 'NB' },  // Cm
    { pulse1: 'N8', pulse2: 'AD', tri: 'BD2', hum: 'A', hum2: 'D', noise: 'NB2' },   // D
    // A again, with the backbeat
    { pulse1: 'M1', pulse2: 'PAB', tri: 'BGm', hum: 'G', hum2: 'D', noise: 'NB' },   // Gm
    { pulse1: 'M2', pulse2: 'PB', tri: 'BGm', hum: 'G', hum2: 'D', noise: 'NB' },    // Gm
    { pulse1: 'M3', pulse2: 'PCD', tri: 'BEb', hum: 'G', hum2: 'Eb', noise: 'NB' },  // Eb
    { pulse1: 'M4', pulse2: 'PD', tri: 'BF', hum: 'F', hum2: 'C', noise: 'NB2' },    // F
    { pulse1: 'V5', pulse2: 'PAB', tri: 'BGm', hum: 'G', hum2: 'D', noise: 'NB' },   // Gm
    { pulse1: 'V6', pulse2: 'PB', tri: 'BGm', hum: 'G', hum2: 'D', noise: 'NB' },    // Gm
    { pulse1: 'V7', pulse2: 'PCD', tri: 'BCm', hum: 'G', hum2: 'Eb', noise: 'NB' },  // Cm
    { pulse1: 'V8', pulse2: 'PF', tri: 'BD2', hum: 'A', hum2: 'D', noise: 'NA2' },   // D
  ],
};
