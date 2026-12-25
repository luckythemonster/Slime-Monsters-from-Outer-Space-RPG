// The Options page (docs/chapters/CH02_DESIGN.md "Options"): TIMING, DIFFICULTY, MUSIC, SFX, TEXT SPEED, CLICK TRACK
// and SECOND TELL, on the title
// menu and
// in the pause menu. Values live in localStorage under smfos.settings (engine/Settings.js), outside the save.
// Confirm or right steps a row to its next value, left steps it back, and the cursor stays on it. The page has one blank row at the bottom. It does nothing.

import { NOTARIZE_ROW, notarizeOpen } from '../engine/Paperwork.js';
import { SIDE } from './theme.js';

const TIMING_LABEL = { normal: 'NORMAL', wide: 'WIDE', auto: 'AUTO' };
const TIMING_HINT = {
  normal: 'Timed riffs: confirm on the crash.',
  wide: 'Timed riffs: a wider window.',
  auto: 'Timed riffs land on their own.',
};
const DIFFICULTY_LABEL = { easy: 'EASY', normal: 'NORMAL', hard: 'HARD' };
const DIFFICULTY_HINT = {
  easy: 'Enemies: less HP, softer hits.',
  normal: 'The fights as they were made.',
  hard: 'Enemies: more HP, harder hits.',
};
const TEXT_LABEL = { slow: 'SLOW', normal: 'NORMAL', fast: 'FAST' };

/**
 * The rows as the menu draws them. Exported for tests. `state`: while Chapter 5's grievance is on the clipboard there
 * is one more row under TEXT, gray, and the cursor stops on it (engine/Paperwork.js).
 */
export function optionRows(settings, state = null) {
  const v = settings.values;
  return [
    { key: 'timing', label: `TIMING     ${TIMING_LABEL[v.timing]}`, hint: TIMING_HINT[v.timing] },
    { key: 'difficulty', label: `DIFFICULTY ${DIFFICULTY_LABEL[v.difficulty]}`, hint: DIFFICULTY_HINT[v.difficulty] },
    { key: 'music', label: `MUSIC      ${v.music}`, hint: 'Music volume, 0 to 10.' },
    { key: 'sfx', label: `SFX        ${v.sfx}`, hint: 'Sound effects volume, 0 to 10.' },
    { key: 'text', label: `TEXT       ${TEXT_LABEL[v.text]}`, hint: 'How fast the words arrive.' },
    { key: 'click', label: `CLICK      ${v.click ? 'ON' : 'OFF'}`, hint: 'A click on every timed press.' },
    { key: 'tell', label: `TELL       ${v.tell ? 'ON' : 'OFF'}`, hint: 'A mark with every color cue.' },
    ...(notarizeOpen(state) ? [{ key: null, gray: true, ...NOTARIZE_ROW, flag: 'flags.ch05_sawNotarize' }] : []),
    { key: null, label: ' ', hint: ' ' },
    { key: 'back', label: 'BACK', hint: 'These are kept on this machine.' },
  ];
}

/**
 * Run the page until BACK or cancel.
 * @param {object} ui the UI service
 * @param {import('../engine/Settings.js').Settings} settings
 * @param {() => boolean} [closed] true when the scene that opened the page has gone away
 * @param {object|null} [state] the save being played (null on the title)
 * @param {object} [opts] more ui.menu options (the pause menu's place on screen and its cursor memory)
 */
export async function runOptions(ui, settings, closed = () => false, state = null, opts = {}) {
  if (!settings) return;
  const memory = {};
  for (;;) {
    const rows = optionRows(settings, state);
    const idx = await ui.menu(rows.map((r) => ({ label: r.label, hint: r.hint, gray: r.gray, onStop: r.flag ? () => state.set(r.flag, true) : null })), { x: 48, y: 52, width: 160, cancelable: true, sides: true, memory, keep: 'options', instant: true, ...opts });
    if (closed()) return;
    const side = idx === SIDE.LEFT ? -1 : idx === SIDE.RIGHT ? 1 : 0;
    const row = side ? rows[(opts.memory || memory).index] : rows[idx];
    if (!row || (row.key === 'back' && !side)) { ui.releaseKept('options'); return; }
    if (row.key && row.key !== 'back') settings.cycle(row.key, side || 1);
    // Under autoAdvance (tests) a menu answers itself: one pass, then out, or it would loop for ever.
    if (ui.autoAdvance) { ui.releaseKept('options'); return; }
  }
}
