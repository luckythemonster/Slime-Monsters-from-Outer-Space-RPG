// A clipboard with pages on it (docs/chapters/CH07_DESIGN.md "READ" and CS7-15). What is on them comes from
// engine/Agreement.js. Two ways to hold it:
//   the band agreement: the whole screen. Left and right turn a page, up and down turn ten, confirm goes to the last one,
//     cancel puts it down.
//   a document (`doc`): the bottom of the screen, with the room above it. Right or confirm turns the page, left goes back
//     one, and it is put down after the last. There is no way out of it but through.
// `stopAt` ends the reading the first time that page is turned to and leaves it drawn, under whatever is said about it,
// until drop().
import { DEPTH, sfx, textStyle } from './theme.js';
import { smallText, smallPitch, SMALL_LINE_H } from './SmallType.js';
import { wrapStruck } from '../engine/Agreement.js';

const FULL = { x: 16, y: 6, w: 224, h: 212 };
const HALF = { x: 16, y: 112, w: 224, h: 108 };
const D = DEPTH.FADE - 20;
const BOARD = 0x7a5230;
const BLACK = 0x141018;
const PAPER = 0xf4ecd8;
const CLIP = 0x9aa0a8;
const INK = '#141018';
const FAINT = '#786858';
const RED = '#a02838';
const AUTO_MS = 60;
const TEN = 10;
const TURN_MS = 90;

export default class AgreementPage {
  /**
   * @param {import('../scenes/UIScene.js').default} ui
   * @param {object[]} pages engine/Agreement.js
   * @param {{ doc?: string, at?: number, stopAt?: number, onPage?: (no: number) => void }} [opts]
   */
  constructor(ui, pages, opts = {}) {
    this.ui = ui;
    this.pages = pages;
    this.doc = opts.doc || null;
    this.stopAt = opts.stopAt ?? -1;
    this.onPage = opts.onPage || null;
    this.i = Math.max(0, Math.min(pages.length - 1, opts.at || 0));
    this.box = this.doc ? HALF : FULL;
    this.objs = [];
    this.frame = [];
    this.state = 'idle';
    this.seen = new Set();
  }

  show() {
    return new Promise((resolve) => {
      this._resolve = resolve;
      if (!this.pages.length) { this.state = 'closed'; resolve({ at: -1 }); return; }
      const b = this.box;
      const g = this.ui.add.graphics().setDepth(D);
      g.fillStyle(BLACK, 1); g.fillRect(b.x - 7, b.y - 3, b.w + 14, b.h + 6);
      g.fillStyle(BOARD, 1); g.fillRect(b.x - 6, b.y - 2, b.w + 12, b.h + 4);
      g.fillStyle(BLACK, 1); g.fillRect(b.x - 1, b.y + 3, b.w + 2, b.h - 4);
      g.fillStyle(PAPER, 1); g.fillRect(b.x, b.y + 4, b.w, b.h - 6);
      const mid = b.x + b.w / 2;
      g.fillStyle(BLACK, 1); g.fillRect(mid - 25, b.y - 4, 50, 11);
      g.fillStyle(CLIP, 1); g.fillRect(mid - 24, b.y - 3, 48, 9);
      g.fillStyle(0xf8f8f8, 1); g.fillRect(mid - 24, b.y - 3, 48, 1);
      this.frame.push(g);
      this.state = 'open';
      this._draw();
      sfx('page_turn');
      if (this.ui.autoAdvance) this._auto = this.ui.time.delayedCall(AUTO_MS, () => { this._auto = null; if (this.state === 'open') { this.i = this.doc ? this.pages.length - 1 : this.i; this._finish(false); } });
    });
  }

  _small(x, y, text, color = INK) {
    const t = smallText(this.ui, x, y, text, color).setDepth(D + 2);
    this.objs.push(t);
    return t;
  }

  _rule(x, y, w, color = BLACK) {
    this.objs.push(this.ui.add.rectangle(x, y, w, 1, color, 1).setOrigin(0, 0).setDepth(D + 3));
  }

  _draw() {
    for (const o of this.objs) o.destroy();
    this.objs = [];
    const p = this.pages[this.i];
    const b = this.box;
    const left = b.x + 10;
    const right = b.x + b.w - 10;
    const pitch = smallPitch(this.ui);
    const cols = Math.floor((right - left) / pitch);
    this.objs.push(this.ui.add.text(left, b.y + 13, p.head, textStyle(INK)).setDepth(D + 2));
    this._rule(left, b.y + 24, right - left);
    let y = b.y + 30;
    for (const line of p.lines) {
      for (const row of wrapStruck(line, cols)) {
        this._small(left, y, row.text);
        for (const [from, to] of row.struck) this._rule(left + from * pitch - 1, y + 4, (to - from) * pitch + 1, 0xa02838);
        y += SMALL_LINE_H;
      }
      y += 5;
    }
    for (const [label, sum] of p.rows || []) {
      this._small(left, y, String(label).slice(0, cols - sum.length - 1));
      this._small(right - sum.length * pitch, y, sum, sum.startsWith('-') ? RED : INK);
      y += SMALL_LINE_H;
    }
    const foot = b.y + b.h - 14;
    if (p.mark) this._small(left, this.doc ? foot : Math.min(foot - 14, y + 8), p.mark, RED);
    const no = p.no ? `PAGE ${p.no} OF ${p.of}` : 'ATTACHED';
    this._small(right - no.length * pitch, foot, no, FAINT);
    if (!this.doc) this._small(left, foot, '< TURN >  LAST: Z', FAINT);
    if (!this.seen.has(this.i)) { this.seen.add(this.i); if (this.onPage) this.onPage(p.no || 0); }
  }

  /** Change what the pages say while one is held (Bajonka has added a line). */
  redraw(pages) { this.pages = pages; if (this.state !== 'closed') this._draw(); }

  _turn(to) {
    const at = Math.max(0, Math.min(this.pages.length - 1, to));
    if (at === this.i) return;
    this.i = at;
    sfx('page_turn');
    this._draw();
    this.readyAt = this.ui.time.now + TURN_MS;
    if (at === this.stopAt) this._finish(true);
  }

  onAction(action) {
    if (this.state !== 'open') return;
    if (this.readyAt && this.ui.time.now < this.readyAt) return;
    const last = this.i === this.pages.length - 1;
    if (this.doc) {
      if (action === 'left') this._turn(this.i - 1);
      else if ((action === 'right' || action === 'confirm') && !last) this._turn(this.i + 1);
      else if (action === 'confirm') this._finish(false);
      return;
    }
    if (action === 'cancel') { sfx('cancel'); this._finish(false); return; }
    if (action === 'left' || action === 'right') this._turn(this.i + (action === 'left' ? -1 : 1));
    else if (action === 'up' || action === 'down') this._turn(this.i + (action === 'up' ? -TEN : TEN));
    else if (action === 'confirm') this._turn(this.pages.length - 1);
  }

  /** Reading is over. `held` leaves the page where it is until drop(). */
  _finish(held) {
    if (this.state !== 'open') return;
    this.state = held ? 'held' : 'closed';
    if (this._auto) { this._auto.remove(); this._auto = null; }
    if (!held) this.drop();
    const r = this._resolve;
    this._resolve = null;
    if (r) r({ at: this.i, held });
  }

  drop() {
    this.state = 'closed';
    for (const o of [...this.objs, ...this.frame]) o.destroy();
    this.objs = [];
    this.frame = [];
  }

  forceClose() { if (this.state === 'open') this._finish(false); else this.drop(); }

  debugState() {
    const p = this.pages[this.i] || { lines: [] };
    return { type: 'agreement', state: this.state, doc: this.doc, at: this.i, count: this.pages.length, kind: p.kind, head: p.head, lines: p.lines, mark: p.mark || null, no: p.no || null, last: this.i === this.pages.length - 1 };
  }
}
