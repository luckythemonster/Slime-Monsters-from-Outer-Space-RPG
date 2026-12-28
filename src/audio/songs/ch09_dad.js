/**
 * ch09_dad: "Quarterly Performance Review" (Chapter 9, the boss). An air conditioner in four. `lead`, `drums`, `bass` and
 * `guitar` are the band, and the fight mutes and unmutes them (the 'music' event in engine/battle/scripts/ch09.js): a slap puts
 * one back, and a balloon that lands takes one out. `hum`, `vent` and `clock` are the room, and nothing takes them.
 */
const hold = (note, n) => [note, ...Array(n - 1).fill('=')];
const bar = (...parts) => parts.flat().join(' ');
const chug = (n) => `${n}! . ${n} ${n} . ${n} ${n} . ${n}! . ${n} ${n} . ${n} ${n} .`;

export default {
  id: 'ch09_dad',
  title: 'Quarterly Performance Review',
  bpm: 132,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  channels: {
    hum: { wave: 'sine', volume: 0.14, env: { attack: 0.3, decay: 0.3, sustain: 0.9, release: 0.3 }, patterns: { A: bar(hold('E3', 16)), B: bar(hold('E3', 12), hold('Eb3', 4)) } },
    vent: { wave: 'noise', volume: 0.04, env: { attack: 0.02, decay: 0.08, sustain: 0.1, release: 0.05 }, patterns: { A: 'o . . . o . . . o . . . o . . .' } },
    clock: { wave: 'pulse', duty: 0.125, volume: 0.05, env: { attack: 0.001, decay: 0.03, sustain: 0, release: 0.01 }, patterns: { A: 'E6 . . . B5 . . . B5 . . . B5 . . .' } },
    guitar: { wave: 'sawtooth', volume: 0.14, env: { attack: 0.002, decay: 0.09, sustain: 0.5, release: 0.03 }, patterns: { E: chug('E3'), G: chug('G3'), F: chug('F3'), D: chug('D3') } },
    bass: { wave: 'triangle', volume: 0.42, env: { attack: 0.003, decay: 0.12, sustain: 0.7, release: 0.05 }, patterns: { E: 'E2! = E2 . E2 . G2 = E2! = E2 . D2 = B1 .', G: 'G2! = G2 . G2 . A2 = G2! = G2 . E2 = D2 .', F: 'F2! = F2 . F2 . G2 = F2! = F2 . C2 = E2 .', D: 'D2! = D2 . D2 . F2 = D2! = D2 . B1 = D2 .' } },
    drums: { wave: 'noise', volume: 0.26, env: { attack: 0.001, decay: 0.06, sustain: 0.05, release: 0.04 }, patterns: { A: 'k! . h . s! . h k . k h . s! . h .', F: 'k! . h . s! . h k s! . s . s! s s s' } },
    lead: { wave: 'pulse', duty: 0.25, volume: 0.1, env: { attack: 0.003, decay: 0.1, sustain: 0.6, release: 0.05 }, vibrato: { rate: 6, depth: 16, delay: 0.1 }, patterns: { P: 'B4! = = E5 = = D5 = B4 = = G4 = = A4 =', Q: 'B4! = = D5 = = G5 = F#5 = = E5 = = D5 =', R: 'C5! = = F5 = = E5 = C5 = = A4 = = B4 =', S: 'D5! = = = B4 = = = A4 = B4 = D5 = E5 =' } },
  },
  order: [
    { hum: 'A', vent: 'A', clock: 'A', guitar: 'E', bass: 'E', drums: 'A', lead: 'P' }, { hum: 'A', vent: 'A', clock: 'A', guitar: 'G', bass: 'G', drums: 'A', lead: 'Q' },
    { hum: 'A', vent: 'A', clock: 'A', guitar: 'F', bass: 'F', drums: 'A', lead: 'R' }, { hum: 'B', vent: 'A', clock: 'A', guitar: 'D', bass: 'D', drums: 'F', lead: 'S' },
  ],
};
