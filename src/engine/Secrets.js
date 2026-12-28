// The manual's secrets (docs/MANUAL_SECRETS_DESIGN.md): the rules, with no Phaser and no DOM, so the Node tests can
// read them. The windows are ui/Dial.js, ui/KnockWindow.js and ui/Jukebox.js; the scripts are in src/data/scripts/.

// ---- the dial (E-1) ---------------------------------------------------------------------------------------------

/** What a wheel can read, in the order it turns. A wheel starts on the first. */
export const DIAL_SETS = {
  digits: '0123456789',
  letters: ' ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  alnum: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-',
};
export const DIAL_MAX_WHEELS = 13;

/** The string a row of wheel positions spells, with the spaces at either end dropped. */
export function dialValue(set, at) {
  const chars = DIAL_SETS[set] || DIAL_SETS.digits;
  return at.map((i) => chars[i]).join('').trim();
}

// ---- the knock (E-2) --------------------------------------------------------------------------------------------

/** One step, in ms. Slow: a bar of thirteen is a little under five seconds. */
export const KNOCK_STEP_MS = 360;
/** One step of a knock that comes back, in ms. Whoever it is knocks faster. */
export const KNOCK_BACK_STEP_MS = 180;
/** How far from a step a knock may land, as a share of a step, by the TIMING setting. AUTO knocks for nobody. */
export const KNOCK_WINDOW = { normal: 0.3, wide: 0.5, auto: 0.5 };

/**
 * Where a knock at `t` ms falls: `{ bar, step }` with `step` 1-based, or `step: 0` when it is between steps.
 * A knock a little ahead of a bar's first step belongs to that bar.
 */
export function knockAt(t, { steps = 13, stepMs = KNOCK_STEP_MS, window = KNOCK_WINDOW.normal } = {}) {
  const k = Math.round(t / stepMs);
  const off = Math.abs(t - k * stepMs);
  if (k < 0 || off > window * stepMs) return { bar: Math.max(0, Math.floor(t / (stepMs * steps))), step: 0 };
  return { bar: Math.floor(k / steps), step: (k % steps) + 1 };
}

/** True when a bar's knocks are the wanted steps, each once, and nothing else. */
export function knockMatches(knocks, want) {
  if (!Array.isArray(knocks) || !Array.isArray(want) || !want.length || knocks.length !== want.length || knocks.includes(0)) return false;
  const a = [...knocks].sort((x, y) => x - y);
  const b = [...want].sort((x, y) => x - y);
  return a.every((s, i) => s === b[i]);
}

// ---- the save run (E-3) -----------------------------------------------------------------------------------------

/** Saves in a row, on one page, at one save point, without a step, before the page is on the floor. */
export const SECTION_13_SAVES = 13;
export const SECTION_13_SCRIPT = 'secret_section13';

/**
 * Count one initialed save. The run is `{ slot, map, at, n }`: a different page, map or tile starts it again at one.
 * A step the player takes clears it (ExploreScene). Returns the count.
 * @param {{vars: object}} state
 * @param {{slot: number, map: string, at: string}} where `at`: the tile the band saved from, "x,y"
 */
export function countSave(state, { slot, map, at }) {
  const run = state.vars.saveRun;
  const same = run && run.slot === slot && run.map === map && run.at === at;
  const next = { slot, map, at, n: same ? (Number(run.n) || 0) + 1 : 1 };
  state.vars.saveRun = next;
  return next.n;
}

/** A step was taken: the run is over. */
export function breakSaveRun(state) {
  if (state && state.vars && state.vars.saveRun) state.vars.saveRun = null;
}

// ---- the clock (E-4) --------------------------------------------------------------------------------------------

/** The minute the blank row in Options is waiting for. */
export const EIGHT_FIFTY_ONE = { h: 20, m: 51 };
export const EIGHT_FIFTY_ONE_SONG = 'eight_fifty_one';

/** "20:51" -> { h: 20, m: 51 }, or null. */
export function parseClock(text) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(text || ''));
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2]);
  return h >= 0 && h < 24 && min >= 0 && min < 60 ? { h, m: min } : null;
}

export const isEightFiftyOne = (c) => !!c && c.h === EIGHT_FIFTY_ONE.h && c.m === EIGHT_FIFTY_ONE.m;

// ---- the price gun and the JUKEBOX (E-5, E-6) -------------------------------------------------------------------

/** The booklet's barcode. Thirteen digits. */
export const ITEM_NO = '0312882112138';
export const ITEM_NO_LABEL = 'ITEM NO.';
/** How long cancel is held on the title menu before the dial opens, in ms. */
export const PRICE_GUN_HOLD_MS = 3000;

export const BASS_BAND = 'BASS: PHOENIX';
export const BASS_OTHER = 'BASS: DALE NIXON';

/**
 * The JUKEBOX list: the songs this machine has heard, in the order they were first heard, one row to a title. An
 * arrangement with a title of its own ("Monsters (in thirteen)") is a row of its own. A song with no title, or an
 * id that is not a song, is not listed.
 * @param {string[]} heard song ids, oldest first
 * @param {Record<string, {id: string, title?: string}>|Map<string, object>} songs the registry
 */
export function jukeboxRows(heard, songs) {
  const get = (id) => (songs instanceof Map ? songs.get(id) : (songs || {})[id]);
  const rows = [];
  const seen = new Set();
  for (const id of heard || []) {
    const s = get(id);
    const title = s && s.title ? String(s.title) : '';
    if (!title || seen.has(title)) continue;
    seen.add(title);
    rows.push({ id, title, credit: /^band_/.test(id) ? BASS_BAND : BASS_OTHER });
  }
  return rows;
}
