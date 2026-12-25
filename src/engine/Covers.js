// Covers (docs/PROGRESSION.md "Covers"): somebody else's move, played badly on purpose. The band learns one from a
// boss or a rival it beats and holds one at a time.
//
//   riffs.json   "siren": { ..., "who": "lucky", "cover": { "from": "ch02_riot_solo", "chapter": 2 } }
//   vars.covers  the ids the band has learned, in the order it learned them
//   vars.cover   the one in the COVER slot, or null. It shows on RIFF for the member its `who` names.
//
// A save from before covers learns the cover of every chapter it has finished (`flags.ch2Complete`), the first time
// `ensureCovers` sees it with the riffs to hand.

/** The save's two fields, whatever it held before. */
export function ensureCoverVars(state) {
  const v = state.vars;
  v.covers = Array.isArray(v.covers) ? [...v.covers] : [];
  if (typeof v.cover !== 'string') v.cover = null;
  return v;
}

/** Every cover there is, in chapter order. */
export function allCovers(riffs) {
  return Object.keys(riffs || {}).filter((id) => riffs[id].cover).sort((a, b) => riffs[a].cover.chapter - riffs[b].cover.chapter);
}

/** Catch an old save up, and drop anything the slot or the list holds that is not a cover. */
export function ensureCovers(state, riffs) {
  const v = ensureCoverVars(state);
  const all = allCovers(riffs);
  v.covers = v.covers.filter((id) => all.includes(id));
  for (const id of all) if (state.flags[`ch${riffs[id].cover.chapter}Complete`] && !v.covers.includes(id)) v.covers.push(id);
  if (v.cover && !v.covers.includes(v.cover)) v.cover = null;
  if (!v.cover && v.covers.length) v.cover = v.covers[v.covers.length - 1];
  return v;
}

/** The cover a won fight teaches, learned now, or null. An empty slot takes it. */
export function learnCover(state, riffs, encounterId) {
  const v = ensureCoverVars(state);
  const id = allCovers(riffs).find((c) => riffs[c].cover.from === encounterId);
  if (!id || v.covers.includes(id)) return null;
  v.covers.push(id);
  if (!v.cover) v.cover = id;
  return id;
}

/** Put a learned cover in the slot. */
export function setCover(state, id) {
  const v = ensureCoverVars(state);
  if (!v.covers.includes(id)) return false;
  v.cover = id;
  return true;
}

/** The slot's riff id when this member is the one who plays it, or null. */
export function coverFor(vars, riffs, memberId) {
  const id = vars && vars.cover;
  return id && riffs && riffs[id] && riffs[id].cover && riffs[id].who === memberId ? id : null;
}
