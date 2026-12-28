/**
 * ch09_boulevard: "Now Playing in Every Store" (Chapter 9, the boulevard and the concourse). The same four bars from every
 * doorway. Each doorway started its copy a quarter of a beat after the one before it, and nobody has noticed.
 */
const LINE = [
  'G4 = B4 . D5 = B4 . C5 = B4 . A4 = . .', 'G4 = B4 . D5 = E5 . D5 = = = . . B4 .',
  'C5 = E5 . G5 = E5 . D5 = C5 . B4 = . .', 'A4 = B4 . C5 = D5 . G4 = = = = = . .',
].map((b) => b.split(' '));
/** The four bars, `n` steps late: what falls off the end comes in at the front. */
const late = (n) => {
  const all = LINE.flat();
  const out = [...all.slice(all.length - n), ...all.slice(0, all.length - n)];
  if (n && out[0] === '=') for (let i = 0; out[i] === '='; i++) out[i] = '.';
  return [0, 1, 2, 3].map((k) => out.slice(k * 16, k * 16 + 16).join(' '));
};
const four = (n) => { const [a, b, c, d] = late(n); return { A: a, B: b, C: c, D: d }; };
const store = (duty, volume) => ({ wave: 'pulse', duty, volume, env: { attack: 0.004, decay: 0.1, sustain: 0.45, release: 0.08 } });
const bars = ['A', 'B', 'C', 'D'];

export default {
  id: 'ch09_boulevard',
  title: 'Now Playing in Every Store',
  bpm: 112,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  channels: {
    store1: { ...store(0.5, 0.11), patterns: four(0) },
    store2: { ...store(0.25, 0.06), patterns: four(1) },
    store3: { ...store(0.125, 0.045), patterns: four(2) },
    pad: { wave: 'triangle', volume: 0.3, env: { attack: 0.01, decay: 0.2, sustain: 0.6, release: 0.1 }, patterns: { A: 'G2 = = = D3 = = = G2 = = = D3 = = =', B: 'G2 = = = B2 = = = D3 = = = D2 = = =', C: 'C3 = = = G2 = = = C3 = = = G2 = = =', D: 'D3 = = = A2 = = = G2 = = = G2 = D2 =' } },
    drums: { wave: 'noise', volume: 0.1, env: { attack: 0.001, decay: 0.05, sustain: 0.04, release: 0.04 }, patterns: { A: 'k . h . s . h . k . h . s . h h' } },
  },
  order: bars.map((b) => ({ store1: b, store2: b, store3: b, pad: b, drums: 'A' })),
};
