/** ch09_house: "The Power Is Off" (Chapter 9, her house). One bass, in the next room. It stops when you get near a door. */
export default {
  id: 'ch09_house',
  title: 'The Power Is Off',
  bpm: 84,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  channels: {
    bass: { wave: 'triangle', volume: 0.42, env: { attack: 0.006, decay: 0.5, sustain: 0.4, release: 0.3 }, patterns: { A: 'E2 = = = = = G2 = A2 = = = = = = =', B: 'E2 = = = = = B2 = A2 = = = G2 = = =', C: 'C2 = = = = = E2 = D2 = = = = = = =', D: 'E2 = = = = = = = = = = = = = . .' } },
    air: { wave: 'sine', volume: 0.05, env: { attack: 0.8, decay: 0.4, sustain: 0.8, release: 0.6 }, patterns: { A: 'B3 = = = = = = = = = = = = = = =', B: 'D4 = = = = = = = = = = = = = = =' } },
  },
  order: [{ bass: 'A', air: 'A' }, { bass: 'B', air: 'B' }, { bass: 'C', air: 'A' }, { bass: 'D', air: 'B' }],
};
