/**
 * ch09_four_headliners: "All Four of Me" (Chapter 9, the third basement). Four bass parts, one a string: E holds the floor,
 * A is one note everybody can sing, D counts, G comes in on the wrong beat. The battle mutes three of them for QUIET.
 * It is in thirteen, because Sticky is playing.
 */
export default {
  id: 'ch09_four_headliners',
  title: 'All Four of Me',
  bpm: 440,
  beatsPerBar: 13,
  stepsPerBeat: 1,
  accents: [1, 4, 7, 10, 12],
  loop: true,
  channels: {
    bass_e: { wave: 'triangle', volume: 0.42, env: { attack: 0.004, decay: 0.2, sustain: 0.6, release: 0.08 }, patterns: { E: 'E2! = = E2 = = E2 = = G2 = E2 =', G: 'G2! = = G2 = = G2 = = A2 = G2 =', C: 'C2! = = C2 = = C2 = = D2 = B1 =' } },
    bass_a: { wave: 'pulse', duty: 0.5, volume: 0.09, env: { attack: 0.004, decay: 0.12, sustain: 0.5, release: 0.05 }, patterns: { E: 'A3 . . A3 . . A3 . . A3 . A3 .', x: '. . . . . . . . . . . . .' } },
    bass_d: { wave: 'triangle', volume: 0.24, env: { attack: 0.002, decay: 0.06, sustain: 0.4, release: 0.03 }, patterns: { E: 'D3 D3 . D3 D3 . D3 D3 . D3 . D3 .', G: 'D3 E3 . D3 E3 . D3 E3 . G3 . E3 .' } },
    bass_g: { wave: 'sawtooth', volume: 0.12, env: { attack: 0.002, decay: 0.2, sustain: 0.5, release: 0.06 }, vibrato: { rate: 7, depth: 30, delay: 0.05 }, patterns: { x: '. . . . . . . . . . . . .', S: '. G4! = = = F#4 = = . G4! = = =', T: '. B4! = = = A4 = = . G4! = = =' } },
    lead: { wave: 'pulse', duty: 0.25, volume: 0.09, env: { attack: 0.003, decay: 0.08, sustain: 0.6, release: 0.04 }, patterns: { P: 'E5 = G5 = . E5 D5 = . B4 = D5 =', Q: 'G5 = A5 = . G5 E5 = . D5 = E5 =', x: '. . . . . . . . . . . . .' } },
    drums: { wave: 'noise', volume: 0.24, env: { attack: 0.001, decay: 0.06, sustain: 0.05, release: 0.04 }, patterns: { A: 'k! . h s! . h k . h s! . k .', F: 'k! s . s! s . k s . s! s s s' } },
  },
  order: [
    { bass_e: 'E', bass_a: 'x', bass_d: 'E', bass_g: 'x', lead: 'x', drums: 'A' }, { bass_e: 'E', bass_a: 'E', bass_d: 'E', bass_g: 'S', lead: 'x', drums: 'A' },
    { bass_e: 'G', bass_a: 'E', bass_d: 'G', bass_g: 'x', lead: 'P', drums: 'A' }, { bass_e: 'E', bass_a: 'E', bass_d: 'E', bass_g: 'S', lead: 'Q', drums: 'F' },
    { bass_e: 'C', bass_a: 'E', bass_d: 'G', bass_g: 'T', lead: 'P', drums: 'A' }, { bass_e: 'G', bass_a: 'E', bass_d: 'E', bass_g: 'S', lead: 'Q', drums: 'A' },
    { bass_e: 'C', bass_a: 'E', bass_d: 'G', bass_g: 'T', lead: 'x', drums: 'A' }, { bass_e: 'E', bass_a: 'E', bass_d: 'E', bass_g: 'S', lead: 'x', drums: 'F' },
  ],
};
