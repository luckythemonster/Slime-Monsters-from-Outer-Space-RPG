// The longbox (STORY_BIBLE.md "The whole game"): each finished chapter adds a comic cover to a longbox in the menu.
// Nothing is kept in the save for it. An issue is in the box when its chapter's `completeFlag` is set, so a save
// from before the longbox has every cover it earned. The issues are in longbox.json; the covers are the sheet
// `longbox`, a frame by name.
import { chapter } from './Chapters.js';

/** Whether this save has finished the chapter an issue belongs to. */
function held(state, issue) {
  const c = chapter(issue.chapter);
  return !!(c && state.flags && state.flags[c.completeFlag]);
}

/**
 * The LONGBOX page: `{ any, title, total, issues: [{ issue, chapter, cover, title }] }`. `issues` are the ones in the
 * box, in order. `total` is how many the game has drawn so far.
 */
export function longboxPage(state, data) {
  const def = (data && data.longbox) || {};
  const all = (def.issues || []).slice().sort((a, b) => a.issue - b.issue);
  const issues = all.filter((i) => held(state, i)).map((i) => ({ issue: i.issue, chapter: i.chapter, cover: i.cover, title: i.title }));
  return { any: issues.length > 0, title: def.title || 'THE LONGBOX', total: all.length, issues };
}
