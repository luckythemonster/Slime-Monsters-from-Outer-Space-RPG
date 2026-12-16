/**
 * battle_138 — "Pit Riot (in thirteen)" (Chapter 3: an ordinary fight with Sticky on stage).
 * The battle theme re-barred in thirteen: 3 3 3 2 2, 150 BPM to the quarter (300 eighths), E minor, the same eight
 * chords as `battle` (E E G A E E C D). Each group of three gallops, the twos stamp, and the last two walk into the
 * next chord. The lead lands on the accents. `accents` lets the beat lamp follow the song in thirteen.
 */
export default {
  id: 'battle_138',
  title: 'Pit Riot (in thirteen)',
  bpm: 300,
  beatsPerBar: 13,
  stepsPerBeat: 2,
  accents: [1, 4, 7, 10, 12],
  loop: true,
  loopStart: 1,
  channels: {
    pulse1: {
      wave: 'pulse', duty: 0.5, volume: 0.36,
      env: { attack: 0.002, decay: 0.03, sustain: 0.85, release: 0.02 },
      patterns: {
        RI: 'E3! = = = = = = = = = = = | . . . . . . . . . . . . . .',
        RE: 'E3 . E3 E3 E3 . | E3 . E3 E3 E3 . | E3 . E3 E3 E3 . | E3 . E3 E3 | E3 . G3 .',
        RG: 'G3 . G3 G3 G3 . | G3 . G3 G3 G3 . | G3 . G3 G3 G3 . | G3 . G3 G3 | B3 . A3 .',
        RA: 'A3 . A3 A3 A3 . | A3 . A3 A3 A3 . | A3 . A3 A3 A3 . | A3 . A3 A3 | G3 . E3 .',
        RC: 'C4 . C4 C4 C4 . | C4 . C4 C4 C4 . | C4 . C4 C4 C4 . | C4 . C4 C4 | B3 . A3 .',
        RD: 'D4 . D4 D4 D4 . | D4 . D4 D4 D4 . | D4 . D4 D4 D4 . | D4 . D4 D4 | D4 . B3 .',
      },
    },
    pulse2: {
      wave: 'pulse', duty: 0.25, volume: 0.27,
      env: { attack: 0.002, decay: 0.05, sustain: 0.7, release: 0.03 },
      patterns: {
        LI: '. . . . . . | . . . . . . | B4 = = = = = | E5~ = = = | = = = .',
        L1: 'B4 = = = . . | B4 = = = . . | B4 = G4 = E4 = | = = = . | . . . .',
        L2: 'B4 = = = . . | B4 = = = . . | D5 = B4 = G4 = | = = = . | . . . .',
        L3: 'D5 = = = . . | D5 = = = . . | D5 = B4 = G4 = | = = = . | . . . .',
        L4: 'E5 = = = . . | E5 = = = . . | E5 = D5 = B4 = | = = = . | . . . .',
        L6: 'B4 = = = . . | B4 = = = . . | D5 = E5 = G5 = | = = = . | . . . .',
        L7: 'G5 = = = . . | G5 = = = . . | E5 = D5 = C5 = | = = = . | . . . .',
        L8: 'D5 = = = . . | F#5 = = = . . | A5~ = = = = = | B5~ = = = | = = = .',
      },
    },
    tri: {
      wave: 'triangle', volume: 0.6,
      env: { attack: 0.002, decay: 0.02, sustain: 0.9, release: 0.02 },
      patterns: {
        BI: 'E2! = = = = = = = = = = = | . . . . . . . . . . . . . .',
        BE: 'E2 = E2 = E3 = | E2 = E2 = E3 = | E2 = E2 = E3 = | E2 = E3 = | E2 = E2 =',
        BG: 'G2 = G2 = G3 = | G2 = G2 = G3 = | G2 = G2 = G3 = | G2 = G3 = | G2 = G2 =',
        BA: 'A2 = A2 = A3 = | A2 = A2 = A3 = | A2 = A2 = A3 = | A2 = A3 = | A2 = A2 =',
        BC: 'C3 = C3 = C2 = | C3 = C3 = C2 = | C3 = C3 = C2 = | C3 = C2 = | C3 = C3 =',
        BD: 'D3 = D3 = D2 = | D3 = D3 = D2 = | D3 = D3 = D2 = | D3 = D2 = | D3 = D3 =',
      },
    },
    noise: {
      wave: 'noise', volume: 0.4,
      patterns: {
        DI: 'c . . . . . | . . . . . . | . . . . . . | s . s . | s s s s',
        DC: 'c . h . h . | s . h . h . | k . h . k . | s . h . | s . h .',
        DA: 'k . h . h . | s . h . h . | k . h . k . | s . h . | s . h .',
        DB: 'k . h . h . | s . h . h . | k . h k k . | s . h . | s . o .',
        DF: 'k . h . h . | s . h . h . | k . s . s . | s s s . | s s s s',
      },
    },
  },
  order: [
    { pulse1: 'RI', pulse2: 'LI', tri: 'BI', noise: 'DI' },
    { pulse1: 'RE', pulse2: 'L1', tri: 'BE', noise: 'DC' },
    { pulse1: 'RE', pulse2: 'L2', tri: 'BE', noise: 'DA' },
    { pulse1: 'RG', pulse2: 'L3', tri: 'BG', noise: 'DB' },
    { pulse1: 'RA', pulse2: 'L4', tri: 'BA', noise: 'DF' },
    { pulse1: 'RE', pulse2: 'L1', tri: 'BE', noise: 'DA' },
    { pulse1: 'RE', pulse2: 'L6', tri: 'BE', noise: 'DB' },
    { pulse1: 'RC', pulse2: 'L7', tri: 'BC', noise: 'DA' },
    { pulse1: 'RD', pulse2: 'L8', tri: 'BD', noise: 'DF' },
  ],
};
