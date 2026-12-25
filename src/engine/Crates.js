// Crate digging (docs/STORY_BIBLE.md "The whole game"): a bin of records in every town. The player flips through
// them, and one in each bin is worth having. What is in a bin is src/data/crates.json. A save keeps, for each bin,
// which records were flipped past and whether the keeper was taken:
//   vars.crates.<bin> = { seen: [record ids], kept: true }
// A kept record is gone from its bin.

/** A save from before the bins has none. */
export function ensureCrateVars(state) {
  if (!state.vars) state.vars = {};
  if (!state.vars.crates || typeof state.vars.crates !== 'object') state.vars.crates = {};
  return state.vars.crates;
}

const binOf = (data, id) => (data && data.crates && data.crates.bins && data.crates.bins[id]) || null;

/** The bin as the page draws it: `{ id, name, records: [{ id, title, by, note, cover, keeper }] }`, or null. */
export function crateView(state, data, id) {
  const bin = binOf(data, id);
  if (!bin) return null;
  const mine = ensureCrateVars(state)[id] || {};
  const records = bin.records.filter((r) => !(r.keeper && mine.kept)).map((r) => ({ id: r.id, title: r.title, by: r.by || '', note: r.note || '', cover: r.cover, keeper: !!r.keeper }));
  return { id, name: bin.name, records };
}

/** The records the player flipped past this time. */
export function sawRecords(state, data, id, ids) {
  const bin = binOf(data, id);
  if (!bin) return;
  const all = ensureCrateVars(state);
  const mine = all[id] || (all[id] = { seen: [] });
  if (!Array.isArray(mine.seen)) mine.seen = [];
  for (const rid of ids || []) if (bin.records.some((r) => r.id === rid) && !mine.seen.includes(rid)) mine.seen.push(rid);
}

/** The keeper comes out of the bin. Gives back what it is worth, `{ item, toast }`, or null if it is not there. */
export function keepRecord(state, data, id, recordId) {
  const bin = binOf(data, id);
  const rec = bin && bin.records.find((r) => r.id === recordId && r.keeper);
  if (!rec) return null;
  const all = ensureCrateVars(state);
  const mine = all[id] || (all[id] = { seen: [] });
  if (mine.kept) return null;
  mine.kept = true;
  return { ...(data.crates.tape || {}), ...(rec.gives || {}) };
}

/** How many records the player has flipped past, and how many keepers are out of their bins. */
export function crateCount(state) {
  const all = ensureCrateVars(state);
  let seen = 0; let kept = 0;
  for (const k of Object.keys(all)) { seen += (all[k].seen || []).length; if (all[k].kept) kept += 1; }
  return { seen, kept };
}
