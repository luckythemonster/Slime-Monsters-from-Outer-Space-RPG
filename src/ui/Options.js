// The Options page (docs/chapters/CH02_DESIGN.md "Options"): TIMING, DIFFICULTY, MUSIC, SFX, TEXT SPEED, on the title
// menu and
// in the pause menu. Values live in localStorage under smfos.settings (engine/Settings.js), outside the save.
// Confirm on a row steps it to its next value. The page has one blank row at the bottom. It does nothing.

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

/** The rows as the menu draws them. Exported for tests. */
export function optionRows(settings) {
  const v = settings.values;
  return [
    { key: 'timing', label: `TIMING     ${TIMING_LABEL[v.timing]}`, hint: TIMING_HINT[v.timing] },
    { key: 'difficulty', label: `DIFFICULTY ${DIFFICULTY_LABEL[v.difficulty]}`, hint: DIFFICULTY_HINT[v.difficulty] },
    { key: 'music', label: `MUSIC      ${v.music}`, hint: 'Music volume, 0 to 10.' },
    { key: 'sfx', label: `SFX        ${v.sfx}`, hint: 'Sound effects volume, 0 to 10.' },
    { key: 'text', label: `TEXT       ${TEXT_LABEL[v.text]}`, hint: 'How fast the words arrive.' },
    { key: null, label: ' ', hint: ' ' },
    { key: 'back', label: 'BACK', hint: 'These are kept on this machine.' },
  ];
}

/**
 * Run the page until BACK or cancel.
 * @param {object} ui the UI service
 * @param {import('../engine/Settings.js').Settings} settings
 * @param {() => boolean} [closed] true when the scene that opened the page has gone away
 */
export async function runOptions(ui, settings, closed = () => false) {
  if (!settings) return;
  let selected = 0;
  for (;;) {
    const rows = optionRows(settings);
    const idx = await ui.menu(rows.map((r) => ({ label: r.label, hint: r.hint })), { x: 48, y: 52, width: 160, cancelable: true, selected });
    if (closed() || idx < 0) return;
    selected = idx;
    const key = rows[idx].key;
    if (key === 'back') return;
    if (key) settings.cycle(key);
    // Under autoAdvance (tests) a menu answers itself: one pass, then out, or it would loop for ever.
    if (ui.autoAdvance) return;
  }
}
