/**
 * ch08_vfw_set: the band at Post 13, and somebody has mixed it. Four parts, each with its own room: the vocal is on top,
 * the bass is under the guitar and not behind it, and the drums are as loud as drums.
 */
export default {
  id: 'ch08_vfw_set',
  title: 'Everybody in the Monitors',
  bpm: 168,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  channels: {
    vox: { wave: 'pulse', duty: 0.5, volume: 0.22, env: { attack: 0.004, decay: 0.06, sustain: 0.75, release: 0.05 }, vibrato: { rate: 5.5, depth: 14, delay: 0.14 }, patterns: {
      A: 'E5 = . E5 . D5 . E5 = = . . B4 . . .', B: 'G5 = . G5 . F#5 . E5 = = . . D5 . B4 .',
      C: 'A5 = = = . . G5 = = = . . E5 = . .', D: 'F#5 = = = = = . . D5 . D5 . E5 = = .', x: '. . . . . . . . . . . . . . . .' } },
    gtr: { wave: 'sawtooth', volume: 0.12, env: { attack: 0.002, decay: 0.05, sustain: 0.6, release: 0.03 }, patterns: {
      E: 'E3! . E3 . E3 . E3 . G3! . G3 . F#3 . D3 .', C: 'C3! . C3 . C3 . C3 . D3! . D3 . D3 . D3 .',
      A: 'A3! . A3 . A3 . A3 . G3! . G3 . G3 . G3 .', S: 'B3! . . B3 . . B3 . . B3 . . D4! . D4 .' } },
    bass: { wave: 'triangle', volume: 0.4, env: { attack: 0.004, decay: 0.12, sustain: 0.6, release: 0.05 }, patterns: {
      E: 'E2! . E2 . B2 . E2 . G2! . G2 . F#2 . D2 .', C: 'C2! . C2 . G2 . C2 . D2! . D2 . A2 . D2 .',
      A: 'A2! . A2 . E2 . A2 . G2! . G2 . D2 . G2 .', S: 'B2! . . B2 . . B2 . . B2 . . D2! . D2 .' } },
    drums: { wave: 'noise', volume: 0.24, env: { attack: 0.001, decay: 0.07, sustain: 0.05, release: 0.05 }, patterns: {
      A: 'k! . h . s! . h . k . k . s! . h .', F: 'k! . h . s! . h . s . s s s! . s s', S: 'k! . . s . . k . . s . . k! . s .' } },
  },
  order: [
    { vox: 'x', gtr: 'E', bass: 'E', drums: 'A' }, { vox: 'x', gtr: 'E', bass: 'E', drums: 'F' },
    { vox: 'A', gtr: 'E', bass: 'E', drums: 'A' }, { vox: 'B', gtr: 'C', bass: 'C', drums: 'A' },
    { vox: 'A', gtr: 'E', bass: 'E', drums: 'A' }, { vox: 'B', gtr: 'C', bass: 'C', drums: 'F' },
    { vox: 'C', gtr: 'A', bass: 'A', drums: 'A' }, { vox: 'D', gtr: 'C', bass: 'C', drums: 'A' },
    { vox: 'C', gtr: 'A', bass: 'A', drums: 'A' }, { vox: 'x', gtr: 'S', bass: 'S', drums: 'S' },
  ],
};
