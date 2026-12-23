/**
 * win_sting_open, win_sting_last — the win sting cut in two (Chapter 5, the slap).
 * The first half is the D and the E of `win_sting`; the second is the A and the crash. BattleScene leaves a gap between
 * them, wider than the song's own, for somebody to reach into (docs/chapters/CH05_DESIGN.md "The slap").
 */
import win_sting from './win_sting.js';

const REST = '. . . . . . . . . . . . . . . .';
const HALVES = {
  open: { top: 'A5 . . . B5 . . .', mid: 'F#5 . . . G#5 . . .', low: 'D5 . . . E5 . . .', tri: 'D3 . . . E3 . . .', noise: 'k . . . k . . .' },
  last: { top: 'E6 = = = = = = =', mid: 'C#6 = = = = = = =', low: 'A5 = = = = = = =', tri: 'A2 = = = = = = =', noise: 'c . . . . . . .' },
};

function half(id, title, notes) {
  const channels = {};
  const row = {};
  for (const [name, ch] of Object.entries(win_sting.channels)) {
    const tail = notes === HALVES.last && name !== 'noise' ? '= = = = = = = =' : REST.slice(0, 15);
    channels[name] = { ...ch, patterns: { S: `${notes[name]} ${tail}` } };
    row[name] = 'S';
  }
  return { ...win_sting, id, title, channels, order: [row] };
}

export const win_sting_open = half('win_sting_open', 'Win Sting (two chords)', HALVES.open);
export const win_sting_last = half('win_sting_last', 'Win Sting (the last chord)', HALVES.last);
