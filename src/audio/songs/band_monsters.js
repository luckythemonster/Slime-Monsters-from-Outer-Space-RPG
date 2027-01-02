/**
 * band_monsters: "Monsters", Lucky's own arrangement, made in BeepBox (music/beepbox/monsters.json).
 * The patterns and the order come from tools/beepbox_to_song.py and are the file's notes. Only the voices are ours.
 * 190 BPM, A minor. A BeepBox bar of eight beats is two bars here, so the crash still falls every four (the beat clock).
 * pulse1 = the vocal; gtr = the lead guitar; pulse2, gtr2, gtr3 = the chords, low to high; tri = the bass;
 * noise = kick and snare; hats = the count, the open hats and the crashes.
 * Bars 0-1 count it in, 2-17 are the riff, 18-19 the break, 20-27 the verse, 28-43 the chorus twice. It loops to the verse.
 * Main riff: A E G A G E, held 6 6 8 4 4 4 sixteenths.
 */
export default {
  id: 'band_monsters',
  title: 'Monsters',
  bpm: 190,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  loopStart: 20,
  channels: {
    pulse1: {
      wave: 'pulse', duty: 0.5, volume: 0.18,
      env: { attack: 0.02, decay: 0.05, sustain: 0.85, release: 0.05 },
      vibrato: { rate: 5.5, depth: 16, delay: 0.12 },
      patterns: {
        P1: 'A4 = = = = = = = | = = = = = = = =',
        P2: '= = = = = = = = | = = = = = = = =',
        P3: 'A4 = = = . . . . | A4 = = = . . . .',
        P4: 'A4 = = = A4 = = = | . . . . A4 = = =',
        P5: '. . . . A4 = = = | A4 = = = . . . .',
        P6: 'A4 = = = A4 = = = | A4 = = = A4 = = =',
        P7: 'G4 = = = = = = = | = = = = = = = =',
        P8: 'C5 = = = = = = = | = = = = = = = =',
        P9: 'D5 = = = = = = = | D5 = = = = = = =',
        P10: 'B4 = = = B4 = = = | B4 = = = = = = =',
      },
    },
    gtr: {
      wave: 'sawtooth', volume: 0.22,
      env: { attack: 0.002, decay: 0.12, sustain: 0.7, release: 0.04 },
      patterns: {
        G1: 'A5 = = = = = E5 = | = = = = G5 = = =',
        G2: '= = = = A5 = = = | G5 = = = E5 = = =',
        G3: 'A5 = = = = = G5 = | = = = = A5 = = =',
        G4: '= = G5 = = = = = | A5 = = = B5 = = =',
        G5: 'A5 = = = = = = = | = = = = = = = =',
        G6: '= = = = = = = = | = = = = = = = =',
        G7: 'G5 = = = = = = = | = = = = = = = =',
        G8: 'C6 = = = = = = = | = = = = = = = =',
        G9: 'D6 = = = = = = = | = = = = = = = =',
        G10: 'B5 = = = = = = = | = = = = = = = =',
      },
    },
    pulse2: {
      wave: 'pulse', duty: 0.25, volume: 0.14,
      env: { attack: 0.002, decay: 0.15, sustain: 0.6, release: 0.04 },
      patterns: {
        P1: 'A4 = = = = = E4 = | = = = = G4 = = =',
        P2: '= = = = A4 = = = | G4 = = = E4 = = =',
        P3: 'A4 = = = = = = = | A4 = = = = = = =',
        P4: 'G4 = = = = = = = | G4 = = = = = = =',
      },
    },
    gtr2: {
      wave: 'pulse', duty: 0.25, volume: 0.1,
      env: { attack: 0.002, decay: 0.15, sustain: 0.6, release: 0.04 },
      patterns: {
        G1: 'C5 = = = = = A4 = | = = = = B4 = = =',
        G2: '= = = = C5 = = = | D5 = = = A4 = = =',
        G3: 'C5 = = = = = = = | C5 = = = = = = =',
        G4: 'D5 = = = = = = = | D5 = = = = = = =',
      },
    },
    gtr3: {
      wave: 'pulse', duty: 0.25, volume: 0.1,
      env: { attack: 0.002, decay: 0.15, sustain: 0.6, release: 0.04 },
      patterns: {
        G1: 'E5 = = = = = D5 = | = = = = D5 = = =',
        G2: '= = = = E5 = = = | F5 = = = B4 = = =',
        G3: 'E5 = = = = = = = | E5 = = = = = = =',
        G4: 'F5 = = = = = = = | F5 = = = = = = =',
      },
    },
    tri: {
      wave: 'triangle', volume: 0.45,
      env: { attack: 0.002, decay: 0.05, sustain: 0.85, release: 0.03 },
      patterns: {
        T1: 'A2 = = = = = E2 = | = = = = G2 = = =',
        T2: '= = = = A2 = = = | G2 = = = E2 = = =',
        T3: 'A2 = A2 = A2 = A2 = | E3 = = = E3 = = =',
        T4: 'G2 = = = D3 = = = | G2 = = = F3 = = =',
        T5: 'A2 = = = = = = = | E3 = = = A2 = = =',
        T6: 'C3 = = = G2 = = = | G2 = = = D3 = = =',
        T7: 'D3 = = = A2 = = = | = = = = D3 = = =',
        T8: 'C3 = = = = = = = | F3 = = = D3 = = =',
        T9: 'A2 = = = C3 = = = | A2 = = = E3 = = =',
        T10: 'B2 = = = G2 = = = | D3 = = = F3 = = =',
      },
    },
    noise: {
      wave: 'noise', volume: 0.52,
      patterns: {
        N1: '. . . . . . . . | s . s . s s s s',
        N2: 'k . k . s . . . | k . k . s . . .',
        N3: 'k . . . s . s . | k k . . s . . .',
        N4: 'k . . . . . . . | s . . . k . . .',
        N5: '. . . . k . . . | s . . . k . . .',
      },
    },
    hats: {
      wave: 'noise', volume: 0.3,
      patterns: {
        H1: 'o . . . . . . . | o . . . . . . .',
        H2: 'o . . . o . . . | o . . . o . . .',
        H3: 'c . . . . . . . | . . . . c . . .',
        H4: '. . . . o . o . | c . . . . . . .',
      },
    },
  },
  order: [
    { hats: 'H1' }, // 0
    { noise: 'N1', hats: 'H2' }, // 1
    { gtr: 'G1', pulse2: 'P1', gtr2: 'G1', gtr3: 'G1', tri: 'T1', noise: 'N2' }, // 2
    { gtr: 'G2', pulse2: 'P2', gtr2: 'G2', gtr3: 'G2', tri: 'T2', noise: 'N3' }, // 3
    { gtr: 'G1', pulse2: 'P1', gtr2: 'G1', gtr3: 'G1', tri: 'T1', noise: 'N2' }, // 4
    { gtr: 'G2', pulse2: 'P2', gtr2: 'G2', gtr3: 'G2', tri: 'T2', noise: 'N3' }, // 5
    { gtr: 'G1', pulse2: 'P1', gtr2: 'G1', gtr3: 'G1', tri: 'T1', noise: 'N2' }, // 6
    { gtr: 'G2', pulse2: 'P2', gtr2: 'G2', gtr3: 'G2', tri: 'T2', noise: 'N3' }, // 7
    { gtr: 'G1', pulse2: 'P1', gtr2: 'G1', gtr3: 'G1', tri: 'T1', noise: 'N2' }, // 8
    { gtr: 'G2', pulse2: 'P2', gtr2: 'G2', gtr3: 'G2', tri: 'T2', noise: 'N3' }, // 9
    { gtr: 'G3', pulse2: 'P1', gtr2: 'G1', gtr3: 'G1', tri: 'T1', noise: 'N2' }, // 10
    { gtr: 'G4', pulse2: 'P2', gtr2: 'G2', gtr3: 'G2', tri: 'T2', noise: 'N3' }, // 11
    { gtr: 'G1', pulse2: 'P1', gtr2: 'G1', gtr3: 'G1', tri: 'T1', noise: 'N2' }, // 12
    { gtr: 'G2', pulse2: 'P2', gtr2: 'G2', gtr3: 'G2', tri: 'T2', noise: 'N3' }, // 13
    { gtr: 'G3', pulse2: 'P1', gtr2: 'G1', gtr3: 'G1', tri: 'T1', noise: 'N2' }, // 14
    { gtr: 'G4', pulse2: 'P2', gtr2: 'G2', gtr3: 'G2', tri: 'T2', noise: 'N3' }, // 15
    { gtr: 'G1', pulse2: 'P1', gtr2: 'G1', gtr3: 'G1', tri: 'T1', noise: 'N2' }, // 16
    { gtr: 'G2', pulse2: 'P2', gtr2: 'G2', gtr3: 'G2', tri: 'T2', noise: 'N3' }, // 17
    { gtr: 'G5', hats: 'H1' }, // 18
    { gtr: 'G6', noise: 'N1', hats: 'H2' }, // 19
    { pulse1: 'P1', gtr: 'G1', pulse2: 'P1', gtr2: 'G1', gtr3: 'G1', tri: 'T1', noise: 'N2' }, // 20
    { pulse1: 'P2', gtr: 'G2', pulse2: 'P2', gtr2: 'G2', gtr3: 'G2', tri: 'T2', noise: 'N3' }, // 21
    { pulse1: 'P3', gtr: 'G1', pulse2: 'P1', gtr2: 'G1', gtr3: 'G1', tri: 'T1', noise: 'N2' }, // 22
    { pulse1: 'P3', gtr: 'G2', pulse2: 'P2', gtr2: 'G2', gtr3: 'G2', tri: 'T2', noise: 'N3' }, // 23
    { pulse1: 'P4', gtr: 'G1', pulse2: 'P1', gtr2: 'G1', gtr3: 'G1', tri: 'T1', noise: 'N2' }, // 24
    { pulse1: 'P5', gtr: 'G2', pulse2: 'P2', gtr2: 'G2', gtr3: 'G2', tri: 'T2', noise: 'N3' }, // 25
    { pulse1: 'P1', gtr: 'G1', pulse2: 'P1', gtr2: 'G1', gtr3: 'G1', tri: 'T1', noise: 'N2' }, // 26
    { pulse1: 'P2', gtr: 'G2', pulse2: 'P2', gtr2: 'G2', gtr3: 'G2', tri: 'T2', noise: 'N3' }, // 27
    { pulse1: 'P6', gtr: 'G5', pulse2: 'P3', gtr2: 'G3', gtr3: 'G3', tri: 'T3', noise: 'N4', hats: 'H3' }, // 28
    { pulse1: 'P7', gtr: 'G7', pulse2: 'P4', gtr2: 'G4', gtr3: 'G4', tri: 'T4', noise: 'N5', hats: 'H4' }, // 29
    { pulse1: 'P6', gtr: 'G5', pulse2: 'P3', gtr2: 'G3', gtr3: 'G3', tri: 'T5', noise: 'N4', hats: 'H3' }, // 30
    { pulse1: 'P8', gtr: 'G8', pulse2: 'P4', gtr2: 'G4', gtr3: 'G4', tri: 'T6', noise: 'N5', hats: 'H4' }, // 31
    { pulse1: 'P9', gtr: 'G9', pulse2: 'P3', gtr2: 'G3', gtr3: 'G3', tri: 'T7', noise: 'N4', hats: 'H3' }, // 32
    { pulse1: 'P8', gtr: 'G8', pulse2: 'P4', gtr2: 'G4', gtr3: 'G4', tri: 'T8', noise: 'N5', hats: 'H4' }, // 33
    { pulse1: 'P6', gtr: 'G5', pulse2: 'P3', gtr2: 'G3', gtr3: 'G3', tri: 'T9', noise: 'N4', hats: 'H3' }, // 34
    { pulse1: 'P10', gtr: 'G10', pulse2: 'P4', gtr2: 'G4', gtr3: 'G4', tri: 'T10', noise: 'N5', hats: 'H4' }, // 35
    { pulse1: 'P6', gtr: 'G5', pulse2: 'P3', gtr2: 'G3', gtr3: 'G3', tri: 'T3', noise: 'N4', hats: 'H3' }, // 36
    { pulse1: 'P7', gtr: 'G7', pulse2: 'P4', gtr2: 'G4', gtr3: 'G4', tri: 'T4', noise: 'N5', hats: 'H4' }, // 37
    { pulse1: 'P6', gtr: 'G5', pulse2: 'P3', gtr2: 'G3', gtr3: 'G3', tri: 'T5', noise: 'N4', hats: 'H3' }, // 38
    { pulse1: 'P8', gtr: 'G8', pulse2: 'P4', gtr2: 'G4', gtr3: 'G4', tri: 'T6', noise: 'N5', hats: 'H4' }, // 39
    { pulse1: 'P9', gtr: 'G9', pulse2: 'P3', gtr2: 'G3', gtr3: 'G3', tri: 'T7', noise: 'N4', hats: 'H3' }, // 40
    { pulse1: 'P8', gtr: 'G8', pulse2: 'P4', gtr2: 'G4', gtr3: 'G4', tri: 'T8', noise: 'N5', hats: 'H4' }, // 41
    { pulse1: 'P6', gtr: 'G5', pulse2: 'P3', gtr2: 'G3', gtr3: 'G3', tri: 'T9', noise: 'N4', hats: 'H3' }, // 42
    { pulse1: 'P10', gtr: 'G10', pulse2: 'P4', gtr2: 'G4', gtr3: 'G4', tri: 'T10', noise: 'N5', hats: 'H4' }, // 43
  ],
};
