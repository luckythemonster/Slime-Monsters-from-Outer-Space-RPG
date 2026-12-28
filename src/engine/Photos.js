// The band photo (STORY_BIBLE.md "The whole game"): one at the end of each chapter. Who is in it is written in
// photos.json; what they had on is kept in the save (`vars.photos.ch<n>.wear`). A save from before the photos gets
// one for every chapter it has finished, with nothing on.
import { CHAPTERS } from './Chapters.js';

/** `vars.photos` exists and is a record. */
export function ensurePhotoVars(state) {
  if (!state.vars.photos || typeof state.vars.photos !== 'object' || Array.isArray(state.vars.photos)) state.vars.photos = {};
  return state.vars.photos;
}

const key = (n) => `ch${n}`;

/** The photo records, by chapter. */
export function photoDefs(data) {
  const out = {};
  for (const p of (data && data.photos && data.photos.photos) || []) out[p.chapter] = p;
  return out;
}

/** Every finished chapter has its photo. Returns the chapters that have one, in order. */
export function ensurePhotos(state, data) {
  const photos = ensurePhotoVars(state);
  const defs = photoDefs(data);
  for (const c of CHAPTERS) {
    if (state.flags[c.completeFlag] && defs[c.n] && !photos[key(c.n)]) photos[key(c.n)] = { wear: {} };
  }
  return takenChapters(photos, defs);
}

/** Chapters with a photo in this record, in order. */
export function takenChapters(photos, defs) {
  return Object.keys(defs).map(Number).filter((n) => photos && photos[key(n)]).sort((a, b) => a - b);
}

/** The shutter: this chapter's photo is taken, in what the band has on now. */
export function takePhoto(state, data, chapter) {
  const def = photoDefs(data)[chapter];
  if (!def) return null;
  const wear = {};
  for (const who of def.who) {
    const m = state.party.members.find((x) => x.id === who.id);
    if (!m || who.sheet) continue; // a sheet of its own (a puddle) wears nothing
    const on = {};
    for (const [slot, item] of Object.entries(m.equip || {})) if (item) on[slot] = item;
    if (Object.keys(on).length) wear[who.id] = on;
  }
  ensurePhotoVars(state)[key(chapter)] = { wear };
  return photoOf(state.vars.photos, data, chapter);
}

/**
 * One photo, ready to draw: `{ chapter, caption, by, wall, floor, dog, who: [{ id, sheet, frame, equip }] }`, or null
 * when the record has none for that chapter.
 */
export function photoOf(photos, data, chapter) {
  const def = photoDefs(data)[chapter];
  const rec = photos && photos[key(chapter)];
  if (!def || !rec) return null;
  const chars = (data.characters && data.characters.characters) || {};
  return {
    chapter,
    caption: def.caption || '',
    by: def.by || '',
    wall: def.wall || '#24386c',
    floor: def.floor || '#141018',
    dog: !!def.dog,
    flash: def.flash || null, // a white flash with this sound, where the others go dark for a shutter
    who: def.who.map((w) => ({
      id: w.id,
      sheet: w.sheet || (chars[w.id] && chars[w.id].sprite) || w.id,
      frame: w.frame || 0,
      equip: w.sheet ? {} : (rec.wear && rec.wear[w.id]) || {},
    })),
  };
}

/** The newest photo in a record, or null. */
export function latestPhoto(photos, data) {
  const taken = takenChapters(photos, photoDefs(data));
  return taken.length ? photoOf(photos, data, taken[taken.length - 1]) : null;
}

/**
 * The photo record of a raw save (GameState.peekSave): what it holds, plus a bare one for every chapter its flags
 * say is finished.
 */
export function peekPhotos(raw) {
  const photos = { ...((raw && raw.vars && raw.vars.photos) || {}) };
  for (const c of CHAPTERS) if (raw && raw.flags && raw.flags[c.completeFlag] && !photos[key(c.n)]) photos[key(c.n)] = { wear: {} };
  return photos;
}
