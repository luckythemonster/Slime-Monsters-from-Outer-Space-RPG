/**
 * ch04_lot — "Lot C" (Chapter 4: the parking lot before the set).
 * A generator and somebody else's band through one speaker. 140 BPM, 4/4, 8 bars, loops.
 * - `gen` is the generator: a low sawtooth hum that never stops, with hiss on top (`hiss`).
 * - `band` and `bandb` are the other band, thin and far: a pulse riff and a bass with the bottom cut off.
 * - `kit` is their drummer, mostly snare, through the same speaker.
 */
export default {
  id: 'ch04_lot',
  title: 'Lot C',
  bpm: 140,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  volume: 0.8,
  channels: {
    gen: {
      wave: 'sawtooth', volume: 0.06,
      env: { attack: 0.2, decay: 0.1, sustain: 1, release: 0.2 },
      patterns: {
        G: 'A1 = = = = = = = | = = = = = = = =',
      },
    },
    hiss: {
      wave: 'noise', volume: 0.03,
      patterns: {
        H: 'o o o o o o o o | o o o o o o o o',
      },
    },
    band: {
      wave: 'pulse', duty: 0.125, volume: 0.09,
      env: { attack: 0.002, decay: 0.05, sustain: 0.5, release: 0.03 },
      patterns: {
        R1: 'E4 . E4 . G4 . E4 . | A4 . A4 . G4 . E4 .',
        R2: 'D4 . D4 . F#4 . D4 . | E4 . E4 . . . . .',
      },
    },
    bandb: {
      wave: 'pulse', duty: 0.5, volume: 0.06,
      env: { attack: 0.002, decay: 0.05, sustain: 0.7, release: 0.03 },
      patterns: {
        B1: 'E3 . E3 . E3 . E3 . | A3 . A3 . A3 . A3 .',
        B2: 'D3 . D3 . D3 . D3 . | E3 . E3 . E3 . E3 .',
      },
    },
    kit: {
      wave: 'noise', volume: 0.14,
      patterns: {
        K: '. . . . s . . . | . . . . s . . s',
      },
    },
  },
  order: [
    { gen: 'G', hiss: 'H', band: 'R1', bandb: 'B1', kit: 'K' },
    { gen: 'G', hiss: 'H', band: 'R2', bandb: 'B2', kit: 'K' },
    { gen: 'G', hiss: 'H', band: 'R1', bandb: 'B1', kit: 'K' },
    { gen: 'G', hiss: 'H', band: 'R2', bandb: 'B2', kit: 'K' },
    { gen: 'G', hiss: 'H', band: 'R1', bandb: 'B1', kit: 'K' },
    { gen: 'G', hiss: 'H', band: 'R2', bandb: 'B2', kit: 'K' },
    { gen: 'G', hiss: 'H', band: 'R1', bandb: 'B1', kit: 'K' },
    { gen: 'G', hiss: 'H', band: 'R2', bandb: 'B2', kit: 'K' },
  ],
};
