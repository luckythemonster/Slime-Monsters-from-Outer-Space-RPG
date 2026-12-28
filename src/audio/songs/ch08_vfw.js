/**
 * ch08_vfw: Post 13 with nobody playing. A furnace, which knocks, and a television in the corner doing the tune the news
 * comes in on. It never gets to the news.
 */
const hold = (note, n) => [note, ...Array(n - 1).fill('=')];
const rest = (n) => Array(n).fill('.');
const bar = (...parts) => parts.flat().join(' ');

export default {
  id: 'ch08_vfw',
  title: 'He Fixed the Furnace',
  bpm: 70,
  beatsPerBar: 4,
  stepsPerBeat: 4,
  loop: true,
  channels: {
    furnace: { wave: 'triangle', volume: 0.2, env: { attack: 0.8, decay: 0.8, sustain: 0.8, release: 0.8 }, patterns: { A: bar(hold('G1', 14), rest(2)), B: bar(hold('F#1', 14), rest(2)) } },
    knock: { wave: 'noise', volume: 0.05, env: { attack: 0.001, decay: 0.05, sustain: 0.02, release: 0.03 }, patterns: { A: 'k . . . . . . . . . . k . k . .', B: '. . . . . . k . . . . . . . . .' } },
    news: { wave: 'pulse', duty: 0.125, volume: 0.045, env: { attack: 0.003, decay: 0.08, sustain: 0.3, release: 0.05 }, patterns: { N: 'G4 . G4 G4 D5 . . . C5 . B4 . A4 . . .', M: 'G4 . G4 G4 D5 . . . E5 . D5 . B4 . . .', x: bar(rest(16)) } },
    hum: { wave: 'sine', volume: 0.03, env: { attack: 0.4, decay: 0.4, sustain: 0.8, release: 0.4 }, patterns: { H: bar(hold('B3', 15), rest(1)), I: bar(hold('D4', 15), rest(1)) } },
  },
  order: [
    { furnace: 'A', knock: 'A', news: 'N', hum: 'H' },
    { furnace: 'A', knock: 'B', news: 'M', hum: 'I' },
    { furnace: 'B', knock: 'A', news: 'x', hum: 'H' },
    { furnace: 'A', knock: 'B', news: 'x', hum: 'I' },
  ],
};
