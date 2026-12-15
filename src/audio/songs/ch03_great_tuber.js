/**
 * ch03_great_tuber — "Root Vegetable Waltz" (Chapter 3, the mid-boss).
 * Thirteen detuned voices over a waltz. 3/4, 108 BPM, eighth-note grid, 16 bars, loops. C minor.
 * - The waltz is `oom` (a triangle on the downbeat) and `pah` and `pah2` (two 25% pulses on beats two and three).
 * - The voices are thirteen potatoes humming one tune in unison, legato, and not quite agreeing on the pitch: each is
 *   detuned a little further from the last, with its own slow wobble. Seven hum at pitch (`v1`-`v7`), three an
 *   octave down (`v8`-`v10`), three an octave up (`v11`-`v13`).
 * - A voice thicker at each size: the battle script thins the song by the Tuber's size (`thin`), so the small
 *   Tuber is the seven, the medium one adds the low three, and the large one is all thirteen.
 */
const MELODY = {
  M1: 'G4 = = = = =', M2: 'Ab4 = G4 = = =', M3: 'F4 = = = = =', M4: 'Eb4 = F4 = = =',
  M5: 'D4 = = = = =', M6: 'F4 = Eb4 = D4 =', M7: 'Eb4 = = = = =', M8: 'C4 = = = = =',
  M9: 'C5 = = = = =', M10: 'Bb4 = Ab4 = = =', M11: 'Ab4 = = = G4 =', M12: 'F4 = = = = =',
  M13: 'G4 = = = = =', M14: 'B3 = D4 = F4 =', M15: 'Eb4 = = = D4 =', M16: 'C4 = = = = =',
};
// Bar by bar: the downbeat root and the two chord tones on beats two and three.
const HARMONY = [
  ['C3', 'Eb4', 'G4'], ['C3', 'Eb4', 'G4'], ['F2', 'Ab4', 'C5'], ['F2', 'Ab4', 'C5'],
  ['G2', 'B3', 'F4'], ['G2', 'B3', 'F4'], ['C3', 'Eb4', 'G4'], ['C3', 'Eb4', 'G4'],
  ['Ab2', 'C4', 'Eb4'], ['Ab2', 'C4', 'Eb4'], ['F2', 'Ab4', 'C5'], ['F2', 'Ab4', 'C5'],
  ['G2', 'B3', 'D4'], ['G2', 'B3', 'F4'], ['C3', 'Eb4', 'G4'], ['C3', 'Eb4', 'G4'],
];

// [detune in cents, octave, wave, vibrato rate]: thirteen potatoes, none of them in tune with the others.
const POTATOES = [
  [0, 0, 'triangle', 4.1], [-7, 0, 'pulse', 4.7], [8, 0, 'triangle', 3.6], [-15, 0, 'pulse', 5.2],
  [16, 0, 'triangle', 4.4], [-23, 0, 'pulse', 3.9], [25, 0, 'triangle', 5.5],
  [-11, -1, 'triangle', 3.3], [13, -1, 'pulse', 4.2], [-28, -1, 'triangle', 4.9],
  [19, 1, 'pulse', 5.8], [-19, 1, 'triangle', 3.7], [31, 1, 'pulse', 6.1],
];

const voices = {};
POTATOES.forEach(([detune, octave, wave, rate], i) => {
  voices[`v${i + 1}`] = {
    wave, duty: 0.5, volume: octave > 0 ? 0.03 : 0.045, detune, octave,
    env: { attack: 0.09, decay: 0.2, sustain: 0.8, release: 0.2 },
    vibrato: { rate, depth: 12 + (i % 4) * 5, delay: 0.1 },
    patterns: MELODY,
  };
});

const oom = {};
const pah = {};
const pah2 = {};
HARMONY.forEach(([root, a, b], i) => {
  oom[`O${i + 1}`] = `${root} = . . . .`;
  pah[`P${i + 1}`] = `. . ${a} . ${a} .`;
  pah2[`P${i + 1}`] = `. . ${b} . ${b} .`;
});

export default {
  id: 'ch03_great_tuber',
  title: 'Root Vegetable Waltz',
  bpm: 108,
  beatsPerBar: 3,
  stepsPerBeat: 2,
  loop: true,
  thin: ['v11', 'v12', 'v13', 'v8', 'v9', 'v10'],
  channels: {
    oom: { wave: 'triangle', volume: 0.42, env: { attack: 0.004, decay: 0.2, sustain: 0.4, release: 0.1 }, patterns: oom },
    pah: { wave: 'pulse', duty: 0.25, volume: 0.1, env: { attack: 0.003, decay: 0.08, sustain: 0.2, release: 0.05 }, patterns: pah },
    pah2: { wave: 'pulse', duty: 0.25, volume: 0.08, env: { attack: 0.003, decay: 0.08, sustain: 0.2, release: 0.05 }, patterns: pah2 },
    ...voices,
  },
  order: HARMONY.map((_, i) => {
    const bar = { oom: `O${i + 1}`, pah: `P${i + 1}`, pah2: `P${i + 1}` };
    for (const v of Object.keys(voices)) bar[v] = `M${i + 1}`;
    return bar;
  }),
};

