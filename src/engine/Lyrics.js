// The lyric sheet (STORY_BIBLE.md "The whole game"): once a chapter, at a quiet moment, Lucky writes one line and
// the player picks it from three. The lines are in lyrics.json, word for word as Lucky wrote them. The save keeps
// which one was picked: `vars.lyrics.ch<n>` is the line's place in its chapter's list, counted from 0.
//   a line marked `held` is written down and not offered yet
//   a line marked `bleep` is never printed: the page shows a black bar, and a tone plays when it is written

/** `vars.lyrics` exists and is a record. */
export function ensureLyricVars(state) {
  if (!state.vars.lyrics || typeof state.vars.lyrics !== 'object' || Array.isArray(state.vars.lyrics)) state.vars.lyrics = {};
  return state.vars.lyrics;
}

const key = (n) => `ch${n}`;

/** The chapters that have lines, by number. */
export function lyricDefs(data) {
  const out = {};
  for (const c of (data && data.lyrics && data.lyrics.chapters) || []) out[c.chapter] = c;
  return out;
}

/** What a chapter offers: `[{ index, text, bleep }]`, in order, without the lines that are held. */
export function lyricChoices(data, chapter) {
  const def = lyricDefs(data)[chapter];
  if (!def) return [];
  return def.lines.map((l, index) => ({ index, text: l.text, bleep: !!l.bleep, held: !!l.held })).filter((l) => !l.held).map(({ held, ...l }) => l);
}

/** The line this save has for a chapter: `{ index, text, bleep }`, or null. */
export function lyricOf(state, data, chapter) {
  const def = lyricDefs(data)[chapter];
  const i = state.vars.lyrics ? state.vars.lyrics[key(chapter)] : undefined;
  const line = def && Number.isInteger(i) ? def.lines[i] : null;
  return line ? { index: i, text: line.text, bleep: !!line.bleep } : null;
}

/** Lucky writes it down. `index` is the line's place in the chapter's list. Returns the line, or null. */
export function writeLyric(state, data, chapter, index) {
  if (!lyricChoices(data, chapter).some((l) => l.index === index)) return null;
  ensureLyricVars(state)[key(chapter)] = index;
  return lyricOf(state, data, chapter);
}

/**
 * The LYRICS page: `{ any, title, rows: [{ chapter, text, bleep }] }`. One row for every chapter that has lines, up
 * to the last one written. A chapter that went by without a line is a row with no text.
 */
export function lyricsPage(state, data) {
  ensureLyricVars(state);
  const chapters = Object.keys(lyricDefs(data)).map(Number).sort((a, b) => a - b);
  const written = chapters.filter((n) => lyricOf(state, data, n));
  const last = written.length ? written[written.length - 1] : 0;
  const rows = chapters.filter((n) => n <= last).map((n) => {
    const l = lyricOf(state, data, n);
    return { chapter: n, text: l ? l.text : '', bleep: !!(l && l.bleep) };
  });
  return { any: written.length > 0, title: (data && data.lyrics && data.lyrics.title) || 'LYRICS', rows };
}
