/**
 * ch03_keynote — "Q4 Ambient" (Chapter 3, the gala and the hall, CS3-26 on).
 * Corporate ambient at 110 BPM, 4/4: Cadd9 | Am | Fmaj7 | G6, twice. A slow sine pad, a marimba (a short triangle)
 * on eighths, a held sub, and a clap that is golf: two polite claps at the end of every other bar.
 */
export default {
  id: 'ch03_keynote',
  title: 'Q4 Ambient',
  bpm: 110,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  channels: {
    pad1: {
      wave: 'sine', volume: 0.1,
      env: { attack: 0.5, decay: 0.3, sustain: 0.8, release: 0.6 },
      patterns: {
        PC: 'E4 = = = = = = = | = = = = = = = .',
        PAm: 'C4 = = = = = = = | = = = = = = = .',
        PF: 'A3 = = = = = = = | = = = = = = = .',
        PG: 'B3 = = = = = = = | = = = = = = = .',
      },
    },
    pad2: {
      wave: 'sine', volume: 0.09,
      env: { attack: 0.5, decay: 0.3, sustain: 0.8, release: 0.6 },
      patterns: {
        PC: 'G4 = = = = = = = | = = = = = = = .',
        PAm: 'E4 = = = = = = = | = = = = = = = .',
        PF: 'C4 = = = = = = = | = = = = = = = .',
        PG: 'D4 = = = = = = = | = = = = = = = .',
      },
    },
    pad3: {
      wave: 'sine', volume: 0.07,
      env: { attack: 0.5, decay: 0.3, sustain: 0.8, release: 0.6 },
      patterns: {
        PC: 'D5 = = = = = = = | = = = = = = = .',
        PAm: 'B4 = = = = = = = | = = = = = = = .',
        PF: 'G4 = = = = = = = | = = = = = = = .',
        PG: 'A4 = = = = = = = | = = = = = = = .',
      },
    },
    marimba: {
      wave: 'triangle', volume: 0.26,
      env: { attack: 0.002, decay: 0.12, sustain: 0, release: 0.06 },
      patterns: {
        MC: 'C5 . G5 . E5 . G5 . | D5 . G5 . E5 . C5 .',
        MAm: 'A4 . E5 . C5 . E5 . | B4 . E5 . C5 . A4 .',
        MF: 'F4 . C5 . A4 . C5 . | G4 . C5 . A4 . F4 .',
        MG: 'G4 . D5 . B4 . D5 . | A4 . D5 . B4 . G4 .',
      },
    },
    sub: {
      wave: 'sine', volume: 0.22,
      env: { attack: 0.05, decay: 0.2, sustain: 0.8, release: 0.2 },
      patterns: {
        BC: 'C2 = = = = = = = | C2 = = = = = = .',
        BAm: 'A1 = = = = = = = | A1 = = = = = = .',
        BF: 'F1 = = = = = = = | F1 = = = = = = .',
        BG: 'G1 = = = = = = = | G1 = = = = = = .',
      },
    },
    golf: {
      wave: 'noise', volume: 0.08,
      patterns: {
        Q: '. . . . . . . . | . . . . . . . .',
        G: '. . . . . . . . | . . . . s . . s',
      },
    },
  },
  order: [
    { pad1: 'PC', pad2: 'PC', pad3: 'PC', marimba: 'MC', sub: 'BC', golf: 'Q' },
    { pad1: 'PAm', pad2: 'PAm', pad3: 'PAm', marimba: 'MAm', sub: 'BAm', golf: 'G' },
    { pad1: 'PF', pad2: 'PF', pad3: 'PF', marimba: 'MF', sub: 'BF', golf: 'Q' },
    { pad1: 'PG', pad2: 'PG', pad3: 'PG', marimba: 'MG', sub: 'BG', golf: 'G' },
    { pad1: 'PC', pad2: 'PC', pad3: 'PC', marimba: 'MC', sub: 'BC', golf: 'Q' },
    { pad1: 'PAm', pad2: 'PAm', pad3: 'PAm', marimba: 'MAm', sub: 'BAm', golf: 'G' },
    { pad1: 'PF', pad2: 'PF', pad3: 'PF', marimba: 'MF', sub: 'BF', golf: 'Q' },
    { pad1: 'PG', pad2: 'PG', pad3: 'PG', marimba: 'MG', sub: 'BG', golf: 'G' },
  ],
};
