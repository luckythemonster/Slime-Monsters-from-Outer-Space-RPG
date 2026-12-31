// SaveSlots: one menu row per save page, shared by the clipboard (EventRunner `save`) and the title's CONTINUE.
import { services } from './services.js';
import { wrapWords } from '../ui/theme.js';
import { SAVE_SLOTS } from '../config.js';
import { latestPhoto } from './Photos.js';

/** Slot hint window: 240 px wide, 28 columns, at most two rows (ListMenu wraps hints). */
const HINT_COLS = 28;

const clock = (ms) => { const mins = Math.floor((ms || 0) / 60000); return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`; };

/** The title's extra row for a game that was quit during the INTERMISSION (GameState.hold), or null. */
export function heldRow(state) {
  const held = state.peekHeld();
  return held ? { label: `INTERMISSION ${clock(held.playtimeMs)}${held.level ? ` LV${held.level}` : ''}`, hint: 'It was still on.' } : null;
}

/**
 * @param {import('./GameState.js').default} state
 * @param {{ disableEmpty?: boolean }} [opts] disableEmpty grays the unsigned pages (nothing to load there)
 * @returns {{ label: string, hint: string, disabled?: boolean, photo?: object|null }[]} SAVE_SLOTS rows, page 1 first
 */
export function slotRows(state, { disableEmpty = false } = {}) {
  const data = services.data || {};
  const chars = (data.characters && data.characters.characters) || {};
  const rows = [];
  for (let slot = 1; slot <= SAVE_SLOTS; slot++) {
    const peek = state.peekSave(slot);
    if (!peek) { rows.push({ label: `PAGE ${slot}  - unsigned -`, hint: 'Nobody has initialed this page.', disabled: disableEmpty || undefined }); continue; }
    const time = clock(peek.playtimeMs);
    const lv = peek.level;
    const map = (data.maps && data.maps[peek.map] && data.maps[peek.map].name) || peek.map || '?';
    const names = (peek.party || []).map((id) => (chars[id] ? chars[id].name : id)).join(' ');
    // From the end of Chapter 6 a page is on DISC 2 (docs/chapters/CH06_DESIGN.md E6-9): the same six columns, and the
    // page's number moves down to the hint.
    const at = peek.disc2 ? `PAGE ${slot}: ${map}` : map;
    // A page that finished its chapter says where it goes, not the room it ended in.
    const next = peek.ahead ? `${peek.disc2 ? `PAGE ${slot}: ` : ''}Next, Chapter ${peek.ahead.n}: ${peek.ahead.title}` : null;
    const full = `${at} - ${names}`;
    rows.push({
      label: `${peek.disc2 ? 'DISC 2' : `PAGE ${slot}`}  CH${peek.chapter || 1} ${time}${lv ? ` LV${lv}` : ''}`,
      hint: next || (wrapWords(full, HINT_COLS).length <= 2 ? full : at), // longer than the two hint rows: the map name alone
      photo: latestPhoto(peek.photos, data), // the page's newest band photo (ui.slotPhoto), or null
    });
  }
  return rows;
}

/** The first page nobody has initialed, or 0 when all of them hold a save. */
export function firstUnsigned(state) {
  for (let slot = 1; slot <= SAVE_SLOTS; slot++) if (!state.hasSave(slot)) return slot;
  return 0;
}
