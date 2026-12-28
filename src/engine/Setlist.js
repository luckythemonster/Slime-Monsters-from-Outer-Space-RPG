// The setlist (STORY_BIBLE.md "The whole game"): before a gig the player orders three or four songs on a paper plate,
// and each song changes the round it is played in. The songs and the gigs are in setlist.json. The save keeps the
// order by the gig's encounter: `vars.setlist.<encounter> = [song ids]`. A fight whose plate was never written
// plays plain, so a save from before the plates, or a fight started from a test, is as it was.

/** `vars.setlist` exists and is a record. Takes a GameState or a bare `vars`. */
export function ensureSetlistVars(state) {
  const vars = state.vars || state;
  if (!vars.setlist || typeof vars.setlist !== 'object' || Array.isArray(vars.setlist)) vars.setlist = {};
  return vars.setlist;
}

const defs = (data) => (data && data.setlist) || {};

/**
 * The plate for a gig: `{ gig, name, count, opener, songs: [{ id, title, short, tag }] }`, or null when the encounter is
 * not a gig. `songs` is what the band has, in the order the plate offers it.
 */
export function plateFor(data, gig) {
  const d = defs(data);
  const g = d.gigs && d.gigs[gig];
  if (!g) return null;
  const songs = g.songs.filter((id) => d.songs && d.songs[id]).map((id) => ({ id, title: d.songs[id].title, short: d.songs[id].short || d.songs[id].title.toUpperCase(), tag: d.songs[id].tag, does: d.songs[id].does || '' }));
  const count = Math.min(g.count || songs.length, songs.length);
  const opener = songs.some((s) => s.id === g.opener) ? g.opener : null;
  return { gig, name: g.name || '', count, opener, songs };
}

/** The order the plate has when nobody chooses: the opener, then the songs as offered. */
export function defaultOrder(plate) {
  const ids = plate.songs.map((s) => s.id);
  const order = plate.opener ? [plate.opener, ...ids.filter((id) => id !== plate.opener)] : ids;
  return order.slice(0, plate.count);
}

/** Whether an order can go on this plate: the right number of its songs, each once, the opener first. */
export function validOrder(plate, order) {
  if (!plate || !Array.isArray(order) || order.length !== plate.count) return false;
  if (new Set(order).size !== order.length) return false;
  if (!order.every((id) => plate.songs.some((s) => s.id === id))) return false;
  return !plate.opener || order[0] === plate.opener;
}

/** Write the plate. An order that does not fit is replaced by the default one. Returns what was written, or null. */
export function writeSetlist(state, data, gig, order) {
  const plate = plateFor(data, gig);
  if (!plate) return null;
  const out = validOrder(plate, order) ? order.slice() : defaultOrder(plate);
  ensureSetlistVars(state)[gig] = out;
  return out;
}

/** The songs a fight plays, in order, each `{ id, title, tag, line, effect }`. Empty when no plate was written. */
export function setlistOf(vars, data, gig) {
  const d = defs(data);
  const order = vars && vars.setlist && vars.setlist[gig];
  if (!Array.isArray(order) || !d.songs) return [];
  return order.filter((id) => d.songs[id]).map((id) => ({ id, title: d.songs[id].title, tag: d.songs[id].tag, line: d.songs[id].line, stage: d.songs[id].stage || null, effect: { ...(d.songs[id].effect || {}) } }));
}

/** The song a round is, counted from 1, or null after the last one. */
export function songOfRound(songs, round) {
  return (songs && songs[round - 1]) || null;
}
