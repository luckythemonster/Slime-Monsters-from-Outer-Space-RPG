// The clipboards as pages (docs/chapters/CH07_DESIGN.md "READ"). Pure module (no Phaser). The words are in
// src/data/agreement.json; which pages there are comes from the save.
//
// The band agreement: the three originals, a page for every save ("INITIALED. NOT READ."), a page for every time BAJONKA
// was called, with who was removed, and then what is clipped to the back of it, which has no number: the LEDGER and the
// RIDER. `vars.contractPages` counts the numbered ones.
//
// A page is `{ kind, head, lines: [string], mark?, no?, of? }`. Words between ~~ are struck through.
import { dollars, ledgerPage } from './Tabs.js';

/** After CS7-15 every clipboard Bajonka holds has READ on it. */
export const READ_FLAG = 'ch07_readIt';
export const canRead = (state) => !!state.flags[READ_FLAG];
/** The first time the player turns to the rider, Lucky answers it (`ch07_rider`). */
export const ANSWERED_FLAG = 'ch07_firstNo';
/** How many of the ledger's lines fit on its page: the newest ones. */
export const LEDGER_LINES = 10;

const fill = (text, vars) => String(text).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

/** How many pages the agreement has by the save: the page count it was last given, or what it has to be by now. */
export function pageCount(state) {
  const v = state.vars;
  return Math.max(Number(v.contractPages) || 0, 3 + (Number(v.saveCount) || 0) + (Number(v.bajonkaPages) || 0));
}

/** The band agreement for this save. */
export function agreementPages(state, data) {
  const doc = data.agreement;
  const total = pageCount(state);
  const pages = doc.originals.map((p) => ({ kind: 'original', head: p.head, lines: [...p.lines] }));
  const log = String(state.vars.bajonkaLog || '').split(',').filter(Boolean);
  const removals = Math.min(Number(state.vars.bajonkaPages) || 0, Math.max(0, total - pages.length));
  const saves = total - pages.length - removals;
  for (let i = 0; i < saves; i++) pages.push({ kind: 'initialed', head: 'INITIAL HERE', lines: [doc.initialed[i === 0 ? 0 : 1 + ((i - 1) % (doc.initialed.length - 1))]], mark: doc.initialedMark });
  for (let i = 0; i < removals; i++) {
    const [id, star] = [String(log[i] || '').replace('*', ''), String(log[i] || '').endsWith('*')];
    const name = ((data.enemies || {})[id] || { name: 'GUEST' }).name.toUpperCase();
    pages.push({ kind: 'removal', head: doc.removed.head, lines: [fill(star ? doc.removed.served : doc.removed.stacked, { name })], mark: doc.removed.mark });
  }
  pages.forEach((p, i) => { p.no = i + 1; p.of = total; });
  const ledger = ledgerPage(state);
  pages.push({
    kind: 'ledger', head: doc.ledger.head,
    rows: ledger.lines.slice(-LEDGER_LINES).map((l) => [l.t, dollars(l.a, true)]),
    lines: ledger.lines.length ? [] : [doc.ledger.none],
    mark: fill(doc.ledger.net, { net: dollars(ledger.net) }),
  });
  pages.push({ kind: 'rider', head: doc.rider.head, lines: [...doc.rider.lines, ...(state.flags[ANSWERED_FLAG] ? [doc.rider.amended] : [])] });
  return pages;
}

/** A document from agreement.json by its key (`committee`, `amended`), or a stretch of it, counted from 1. */
export function documentPages(data, id, from = 1, to = Infinity) {
  const all = (data.agreement || {})[id] || [];
  return all.map((p, i) => ({ kind: id, head: p.head, lines: [...p.lines], mark: p.mark, no: i + 1, of: all.length })).slice(from - 1, to);
}

/** A line cut where the strikes begin and end: `[{ text, struck }]`. */
export function strikes(line) {
  return String(line).split('~~').map((text, i) => ({ text, struck: i % 2 === 1 })).filter((s) => s.text);
}

/** Wrap a line that may have strikes in it: rows of `{ text, struck: [[from, to]] }`, columns counted without the marks. */
export function wrapStruck(line, cols) {
  const words = [];
  for (const part of strikes(line)) for (const w of part.text.split(' ').filter(Boolean)) words.push({ w, struck: part.struck });
  const rows = [];
  let row = null;
  for (const { w, struck } of words) {
    if (!row || row.text.length + 1 + w.length > cols) { row = { text: '', struck: [] }; rows.push(row); }
    const at = row.text ? row.text.length + 1 : 0;
    row.text = row.text ? `${row.text} ${w}` : w;
    if (!struck) continue;
    const last = row.struck[row.struck.length - 1];
    if (last && last[1] === at - 1) last[1] = at + w.length; else row.struck.push([at, at + w.length]);
  }
  return rows;
}
