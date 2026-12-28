// TERMS & CONDITIONS (docs/chapters/CH07_DESIGN.md): the word bank. A clause is a phrase of Vanguard fine print the band
// has read somewhere, and its words are every other number: what it costs in Breath, how hard it hits, how long a
// bridge it makes. The clauses are in terms.json; the save keeps the ids in the order they were read (`vars.terms`).
//
// The system is on from the first drone (`flags.ch07_termsOn`), or in a fight that says `"terms": true`.
// Pure module (no Phaser).

/** The flag that says Lucky shouts. */
export const TERMS_FLAG = 'ch07_termsOn';
/** The flag NOTWITHSTANDING sets: a line holds three clauses. */
export const NOTWITHSTANDING_FLAG = 'ch07_notwithstanding';
/** Breath: the pool with no VOICE nodes, what a node adds to it, and what comes back at the start of Lucky's turn. */
export const BREATH = { base: 10, perNode: 1, regen: 3 };
/** What each VOICE node adds to ATK, for anything on Breath, while Lucky has no instrument. */
export const VOICE_ATK = 2;
/** On the map a point of Breath comes back in this long, standing still. */
export const BREATH_REST_MS = 1000;
const POW_BASE = 50;
const POW_WORD = 12;
const LETTERS_PER_TILE = 4;

export const wordsOf = (text) => String(text).trim().split(/\s+/).filter(Boolean).length;
export const breathOf = (text) => Math.ceil(wordsOf(text) / 2);
export const powFor = (words) => POW_BASE + POW_WORD * words;
export const tilesOf = (text) => Math.ceil(String(text).length / LETTERS_PER_TILE);

const defs = (data) => ((data && data.terms) || {}).clauses || {};

/** One clause with its numbers worked out, or null: `{ id, text, source, note, kicker, words, breath, pow, tiles, pastDue }`. */
export function clauseOf(data, id) {
  const c = defs(data)[id];
  if (!c) return null;
  const words = wordsOf(c.text);
  return { id, text: c.text, source: c.source || '', note: c.note || '', kicker: c.kicker || null, words, breath: breathOf(c.text), pow: powFor(words), tiles: tilesOf(c.text), pastDue: !!c.pastDue };
}

/** The bank: every clause the save holds, in the order it was read. */
export function bankOf(vars, data) {
  const ids = vars && Array.isArray(vars.terms) ? vars.terms : [];
  return ids.map((id) => clauseOf(data, id)).filter(Boolean);
}

/** Where a clause was read, with whatever has been printed under it since (`addendum`: the invoice's LATE FEE). */
export function sourceOf(data, id, flags) {
  const c = defs(data)[id];
  if (!c) return '';
  const more = c.addendum && flags && flags[c.addendum.flag] ? `. ${c.addendum.text}` : '';
  return `${c.source || ''}${more}`;
}

/** Put a clause in the bank. False when it is unknown or already there. The array is a new one: a save may share it. */
export function learnClause(vars, data, id) {
  if (!defs(data)[id]) return false;
  const have = Array.isArray(vars.terms) ? vars.terms : [];
  if (have.includes(id)) return false;
  vars.terms = [...have, id];
  return true;
}

/** The clauses the save's own citations hold and the bank does not, in the order of the file. */
export function pastDue(state, data) {
  const have = (state.vars && state.vars.terms) || [];
  return Object.entries(defs(data)).filter(([id, c]) => {
    if (!c.pastDue || have.includes(id)) return false;
    return c.pastDue.flag ? !!(state.flags && state.flags[c.pastDue.flag]) : state.inventory.has(c.pastDue.item);
  }).map(([id]) => id);
}

export const termsOn = (flags) => !!(flags && flags[TERMS_FLAG]);
/** How many clauses one line holds. */
export const lineMax = (flags) => (flags && flags[NOTWITHSTANDING_FLAG] ? 3 : 2);

/** VOICE nodes that are always on, and so have no riff to say which branch they are. */
const VOICE_PASSIVES = ['boilerplate'];
/** The VOICE nodes among a member's nodes. `riffs` is riffs.json: a riff on the voice branch names its node. */
export function voiceNodes(nodes, riffs) {
  return (nodes || []).filter((n) => VOICE_PASSIVES.includes(n) || Object.values(riffs || {}).some((r) => r.node === n && r.branch === 'voice')).length;
}
export const maxBreath = (nodes, riffs) => BREATH.base + BREATH.perNode * voiceNodes(nodes, riffs);

/** The words of a line, the way they are shouted: AND between clauses, NOTWITHSTANDING before the third. */
export function lineText(clauses) {
  return clauses.map((c, i) => (i === 0 ? '' : i === 1 ? ' AND ' : ' NOTWITHSTANDING ') + c.text).join('');
}

/**
 * What a line of clauses comes to: `{ clauses, words, breath, pow, text }`. `stamped` ids still cost Breath and count
 * for nothing. The joining words are free.
 */
export function lineOf(clauses, stamped = []) {
  const live = clauses.filter((c) => !stamped.includes(c.id));
  const words = live.reduce((n, c) => n + c.words, 0);
  return { clauses, live, words, breath: clauses.reduce((n, c) => n + c.breath, 0), pow: words ? powFor(words) : 0, text: lineText(clauses) };
}

/**
 * A clause set in two rows, `cols` letters wide at the most: broken between the words where the rows come out nearest
 * the same length.
 */
export function twoRows(text) {
  const words = String(text).split(' ');
  let best = [String(text), ''];
  for (let i = 1; i < words.length; i++) {
    const rows = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    if (Math.max(rows[0].length, rows[1].length) < Math.max(best[0].length, best[1].length)) best = rows;
  }
  return best;
}
