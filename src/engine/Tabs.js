// The TABS page (docs/STORY_BIBLE.md "Sidequests": "The tabs clip to the Band Agreement"). Pure: no Phaser.
// A sidequest is a flyer with tabs, and tearing one takes the job. This module reads src/data/tabs.json against
// a save and answers what is clipped to the clipboard: the tabs held, which of them are settled, and the
// LINER NOTES credits, one line a chapter in order with a blank where one was not found. The LEDGER is the third
// sheet (engine/Stats.js): every dollar the band made and where it went, oldest first. It is on the clipboard from
// the day there is a clipboard, which is the day the agreement is dropped on the snare (the `band_agreement` item,
// or `vars.contractPages` in a save that has lost it). SECTION 13 is a fourth sheet, held with its key item.
//
// tabs.json:
//   { "chapters": 12,
//     "tabs":    [{ "id", "chapter", "name", "from", "line", "held": "<condition>", "done": "<condition>"?, "item"? }],
//     "credits": [{ "chapter", "item", "text" }] }
// A tab is held when its `held` condition is true, or when its `item` is in the bag. A credit is held when its
// key item is in the bag. A tab's `line` may count something (`{var:…}`, engine/TextVars.js).
import { evaluate } from './Conditions.js';
import { ledgerTotals } from './Stats.js';
import { expandVars } from './TextVars.js';

const truthy = (cond, state) => {
  if (cond === undefined || cond === null || cond === '') return false;
  try { return !!evaluate(cond, state); } catch { return false; }
};

const has = (state, item) => !!(item && state && state.inventory && typeof state.inventory.count === 'function' && state.inventory.count(item) > 0);

/**
 * What the page shows for this save.
 * @returns {{ tabs: {id: string, chapter: number, name: string, from: string, line: string, done: boolean}[],
 *             credits: {chapter: number, text: string|null}[], found: number,
 *             ledger: {held: boolean, lines: {t: string, a: number}[], gross: number, spent: number, net: number},
 *             any: boolean }}
 */
export function tabsPage(state, data) {
  const def = data || {};
  const tabs = (def.tabs || [])
    .filter((t) => truthy(t.held, state) || has(state, t.item))
    .map((t) => ({ id: t.id, chapter: t.chapter || 0, name: String(t.name || t.id), from: String(t.from || ''), line: expandVars(String(t.line || ''), state), done: truthy(t.done, state) }))
    .sort((a, b) => a.chapter - b.chapter);
  const total = Math.max(0, def.chapters | 0);
  const credits = [];
  let found = 0;
  for (let ch = 1; ch <= total; ch++) {
    const c = (def.credits || []).find((x) => x.chapter === ch && has(state, x.item));
    if (c) found += 1;
    credits.push({ chapter: ch, text: c ? String(c.text) : null });
  }
  const ledger = ledgerPage(state);
  const section13 = section13Page(state, def);
  return { tabs, credits, found, ledger, section13, any: tabs.length > 0 || found > 0 || ledger.held || section13.held };
}

/**
 * The handbook's missing section (docs/MANUAL_SECRETS_DESIGN.md "Section 13"): a sheet of the handbook's own print,
 * on the clipboard after the LEDGER while its key item is in the bag. `pink` is the place of the pink letter in `head`.
 */
export function section13Page(state, data) {
  const def = (data && data.section13) || null;
  if (!def) return { held: false, title: '', head: '', pink: -1, paragraphs: [] };
  return { held: has(state, def.item), title: String(def.title || ''), head: String(def.head || ''), pink: Number.isInteger(def.pink) ? def.pink : -1, paragraphs: (def.paragraphs || []).map(String) };
}

/** The LEDGER sheet for this save. It is held once the band has the agreement and a dollar has moved. */
export function ledgerPage(state) {
  const vars = (state && state.vars) || {};
  const lines = (Array.isArray(vars.ledger) ? vars.ledger : []).map((l) => ({ t: String(l.t), a: Number(l.a) || 0, ...(l.by ? { by: String(l.by) } : {}) }));
  const totals = vars.stats ? ledgerTotals(state) : { gross: 0, spent: 0, net: (state && state.money) || 0 };
  const agreed = has(state, 'band_agreement') || (Number(vars.contractPages) || 0) > 0;
  return { held: agreed && lines.length > 0, lines, ...totals };
}

/** A ledger amount as it is written: `+$65`, `-$6`. */
export function dollars(a, signed = false) {
  const n = Math.round(Number(a) || 0);
  return `${n < 0 ? '-' : signed ? '+' : ''}$${Math.abs(n)}`;
}

/** True when the pause menu lists the page: a tab or a credit is held, or the ledger has a line. */
export function hasTabsPage(state, data) {
  return tabsPage(state, data).any;
}
