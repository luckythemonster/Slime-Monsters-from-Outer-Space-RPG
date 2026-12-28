// Chapters: the one place that says where each chapter ends and where the next one begins
// (docs/ROADMAP.md, Foundations). Pure module (no Phaser).
//
// A chapter ends by setting its `completeFlag`, saving, and running `{"nextChapter": true}`, which starts Explore on
// the next chapter's `entry` script. CONTINUE on that save goes through the same door: the title screen asks
// nextChapterEntry() too, so nobody is dropped back where the chapter ended. The entry script owns the hand-off: the card,
// the first map, `state.chapter`. From Chapter 2 on, data ids carry the chapter prefix (ch02_, ch03_, ...);
// Chapter 1's data keeps ep0_.

/** @type {{n: number, title: string, completeFlag: string, entry: string|null, stub?: boolean, ends?: string}[]} `stub`: not finished yet. The entry is a card and TO BE CONTINUED, or, when `ends` names a script, the chapter plays as far as that script and TO BE CONTINUED is there */
export const CHAPTERS = [
  { n: 1, title: 'Coagulation', completeFlag: 'ch1Complete', entry: null },
  { n: 2, title: 'Gig in the Potato Belt', completeFlag: 'ch2Complete', entry: 'ch02_start' },
  { n: 3, title: 'The Merch Table Incident', completeFlag: 'ch3Complete', entry: 'ch03_start' },
  { n: 4, title: 'Battle of the Bands', completeFlag: 'ch4Complete', entry: 'ch04_start' },
  { n: 5, title: 'The Acoustic Embargo', completeFlag: 'ch5Complete', entry: 'ch05_start' },
  { n: 6, title: 'Planets Collide', completeFlag: 'ch6Complete', entry: 'ch06_start' },
  { n: 7, title: 'The Luthier of Debris', completeFlag: 'ch7Complete', entry: 'ch07_start' },
  { n: 8, title: 'The Golem\'s Grief', completeFlag: 'ch8Complete', entry: 'ch08_start' },
  { n: 9, title: 'Planet California', completeFlag: 'ch9Complete', entry: 'ch09_start' },
  { n: 10, title: 'Because They Suck', completeFlag: 'ch10Complete', entry: 'ch10_start', stub: true },
];

/** The chapter record for a number, or undefined. */
export function chapter(n) { return CHAPTERS.find((c) => c.n === n); }

/**
 * The chapter a save is about to walk into, if there is any of it to play, or null: in the middle of a chapter, or at the end of the last one.
 * @param {{chapter: number, flags?: Record<string, any>}} save
 */
export function chapterAhead(save) {
  const cur = chapter(save.chapter || 1);
  if (!cur || !save.flags || !save.flags[cur.completeFlag]) return null;
  const next = chapter(cur.n + 1);
  return next && next.entry && (!next.stub || next.ends) ? next : null;
}

/**
 * The entry script to run when a save is continued, or null to resume where the save stands.
 * It is the next chapter's entry when the save's own chapter is complete and the next chapter is in the table.
 * A save made inside a scene that cannot be left (the INTERMISSION, `vars.resumeAt`) goes on from the script it names.
 * @param {{chapter: number, vars?: Record<string, any>, flags: Record<string, any>}} state
 * @returns {string|null}
 */
export function nextChapterEntry(state) {
  if (state.vars && typeof state.vars.resumeAt === 'string' && state.vars.resumeAt) return state.vars.resumeAt;
  const cur = chapter(state.chapter || 1);
  if (!cur || !state.flags || !state.flags[cur.completeFlag]) return null;
  const next = chapter(cur.n + 1);
  return next && next.entry ? next.entry : null;
}
