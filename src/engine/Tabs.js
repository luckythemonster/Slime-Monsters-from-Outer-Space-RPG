// The TABS page (docs/STORY_BIBLE.md "Sidequests": "The tabs clip to the Band Agreement"). Pure: no Phaser.
// A sidequest is a flyer with tabs, and tearing one takes the job. This module reads src/data/tabs.json against
// a save and answers what is clipped to the clipboard: the tabs held, which of them are settled, and the
// LINER NOTES credits, one line a chapter in order with a blank where one was not found.
//
// tabs.json:
//   { "chapters": 12,
//     "tabs":    [{ "id", "chapter", "name", "from", "line", "held": "<condition>", "done": "<condition>"?, "item"? }],
//     "credits": [{ "chapter", "item", "text" }] }
// A tab is held when its `held` condition is true, or when its `item` is in the bag. A credit is held when its
// key item is in the bag.
import { evaluate } from './Conditions.js';

const truthy = (cond, state) => {
  if (cond === undefined || cond === null || cond === '') return false;
  try { return !!evaluate(cond, state); } catch { return false; }
};

const has = (state, item) => !!(item && state && state.inventory && typeof state.inventory.count === 'function' && state.inventory.count(item) > 0);

/**
 * What the page shows for this save.
 * @returns {{ tabs: {id: string, chapter: number, name: string, from: string, line: string, done: boolean}[],
 *             credits: {chapter: number, text: string|null}[], found: number, any: boolean }}
 */
export function tabsPage(state, data) {
  const def = data || {};
  const tabs = (def.tabs || [])
    .filter((t) => truthy(t.held, state) || has(state, t.item))
    .map((t) => ({ id: t.id, chapter: t.chapter || 0, name: String(t.name || t.id), from: String(t.from || ''), line: String(t.line || ''), done: truthy(t.done, state) }))
    .sort((a, b) => a.chapter - b.chapter);
  const total = Math.max(0, def.chapters | 0);
  const credits = [];
  let found = 0;
  for (let ch = 1; ch <= total; ch++) {
    const c = (def.credits || []).find((x) => x.chapter === ch && has(state, x.item));
    if (c) found += 1;
    credits.push({ chapter: ch, text: c ? String(c.text) : null });
  }
  return { tabs, credits, found, any: tabs.length > 0 || found > 0 };
}

/** True when the pause menu lists the page: a tab or a credit is held. */
export function hasTabsPage(state, data) {
  return tabsPage(state, data).any;
}
