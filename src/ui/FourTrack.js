// The four-track from the title menu: pick a tape, work on it, and the two things the page cannot ask by itself (a
// title on the dial, a yes before a tape is wiped). A tape is written to the machine after every change, so nothing has
// to be saved. It lives outside the game's pages, like the settings do.
import { audioCall } from '../engine/Audio.js';
import { TAPES, blankTape, cleanTitle, readTapes, sounds, tapeId, tapeSong, writeTapes, VOICES } from '../engine/FourTrack.js';

const TITLE_WHEELS = 12;
const heard = (tape, sticky) => VOICES.some((v) => sounds(tape, v.id, sticky));

/** The JUKEBOX rows for the tapes that have something on them, with their songs registered so that they can play. */
export function tapeRows(storage, audio, sticky = false) {
  const rows = [];
  readTapes(storage).forEach((tape, i) => {
    if (!tape || !heard(tape, sticky) || !audio || typeof audio.updateSong !== 'function') return;
    audio.updateSong(tapeSong(tape, i + 1, sticky));
    rows.push({ id: tapeId(i + 1), title: tape.title, credit: 'WRITTEN BY: YOU' });
  });
  return rows;
}

/**
 * @param {object} ui the UI service
 * @param {{ storage: Storage|null, sticky?: boolean, closed?: () => boolean }} opts `sticky`: he is on the drums
 */
export async function runFourTrack(ui, { storage, sticky = false, closed = () => false }) {
  const tapes = readTapes(storage);
  let at = 0;
  while (!closed()) {
    const rows = tapes.map((t, i) => ({ label: `${i + 1} ${t ? t.title : '- blank tape -'}`, hint: t ? `${t.bpm} BPM.` : 'Nothing on it yet.' }));
    const pick = await ui.menu(rows, { x: 40, y: 112, width: 176, cancelable: true, selected: at });
    if (closed() || pick < 0 || pick >= TAPES) return;
    at = pick;
    audioCall('stopMusic', { fade: 0.2 });
    await workOn(ui, { storage, tapes, at, sticky, closed });
    audioCall('stopMusic', { fade: 0.2 });
  }
}

async function workOn(ui, { storage, tapes, at, sticky, closed }) {
  const n = at + 1;
  const memory = {};
  let tape = tapes[at] || blankTape(n, sticky);
  // A tape that was opened and left alone stays blank.
  const save = () => { tapes[at] = tape; return writeTapes(storage, tapes); };
  while (!closed()) {
    const res = await ui.fourTrack({ tape, n, sticky, memory, onEdit: save });
    if (closed() || !res) return;
    if (res.type === 'title') {
      const title = cleanTitle(await ui.dial({ label: 'TITLE', wheels: TITLE_WHEELS, set: 'letters' }));
      if (title) { tape.title = title; save(); }
    } else if (res.type === 'wipe') {
      const yes = await ui.choice(['Wipe the tape', 'Keep it'], { cancelIndex: 1 });
      if (yes !== 0) continue;
      audioCall('stopMusic', { fade: 0 });
      tape = blankTape(n, sticky);
      tapes[at] = null;
      writeTapes(storage, tapes);
      for (const k of Object.keys(memory)) delete memory[k];
    } else return;
  }
}
