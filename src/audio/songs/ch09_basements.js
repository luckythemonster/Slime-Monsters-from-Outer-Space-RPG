/**
 * ch09_basements: "Shoes Off" (Chapter 9, the bottom of the boulevard). Somebody else's set, through a wall: all of the low
 * end and none of the words.
 */
export default {
  id: 'ch09_basements',
  title: 'Shoes Off',
  bpm: 176,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  channels: {
    wall: { wave: 'sine', volume: 0.5, env: { attack: 0.012, decay: 0.12, sustain: 0.6, release: 0.06 }, patterns: { A: 'A1! = A1 = A1 = C2 = A1! = A1 = G1 = E1 =', F: 'F1! = F1 = F1 = A1 = F1! = F1 = E1 = C2 =', G: 'G1! = G1 = G1 = B1 = G1! = G1 = A1 = B1 =' } },
    muffle: { wave: 'triangle', volume: 0.16, env: { attack: 0.02, decay: 0.1, sustain: 0.5, release: 0.08 }, patterns: { A: 'E3 = = = A3 = = = G3 = = = E3 = = =', F: 'C3 = = = F3 = = = E3 = = = C3 = = =', G: 'D3 = = = G3 = = = B3 = = = D3 = = =' } },
    thump: { wave: 'noise', volume: 0.12, env: { attack: 0.004, decay: 0.06, sustain: 0.03, release: 0.05 }, patterns: { K: 'k! . . . k . . . k . k . k . . .' } },
  },
  order: [{ wall: 'A', muffle: 'A', thump: 'K' }, { wall: 'A', muffle: 'A', thump: 'K' }, { wall: 'F', muffle: 'F', thump: 'K' }, { wall: 'G', muffle: 'G', thump: 'K' }],
};
