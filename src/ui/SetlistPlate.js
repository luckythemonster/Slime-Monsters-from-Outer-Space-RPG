// The setlist (docs/STORY_BIBLE.md "The whole game"): a paper plate and a Sharpie. The songs the band has are down
// the left. Under them is the song under the pen: what Lucky calls it, and what it does to its round. Confirm writes the song under the pen on the plate, next in line.
// A song already on the plate writes the next one that is not. Cancel takes the last one off. An opener is on the
// plate from the start and stays. When the plate is full, confirm plays it. It cannot be put away empty. Resolves
// with the order, a list of song ids. What goes on it comes from engine/Setlist.js.
import { DEPTH, textStyle, sfx, wrapWords } from './theme.js';
import { smallText, smallPitch, SMALL_LINE_H } from './SmallType.js';

const BOX = { x: 8, y: 8, w: 240, h: 208 };
const LIST = { x: BOX.x + 10, y: BOX.y + 30 };
const ROW_GAP = 3;
const TITLE_COLS = 20; // a title that is longer goes on two lines, clear of the plate
const NOTE = { x: BOX.x + 10, y: BOX.y + 156, cols: 36 }; // the song under the pen
const PLATE = { cx: BOX.x + 190, cy: BOX.y + 88, r: 46 };
const FILL = 0x142050;
const EDGE = 0xf8f8f8;
const BLACK = 0x141018;
const PAPER = 0xf0f0e8;
const RIM = 0xc8ccd4;
const INK = '#141018';
const GRAY = '#9aa0a8';
const GOLD = '#f8d820';
const AUTO_MS = 60;

export default class SetlistPlate {
  /**
   * @param {import('../scenes/UIScene.js').default} ui
   * @param {{ gig: string, name: string, count: number, opener: string|null, songs: Array<{ id: string, title: string, short: string, tag: string, does: string }> }} plate
   */
  constructor(ui, plate) {
    this.ui = ui;
    this.plate = plate;
    this.order = plate.opener ? [plate.opener] : [];
    this.cursor = Math.max(0, plate.songs.findIndex((s) => !this.order.includes(s.id)));
    this.objs = [];
    this.frame = [];
    this.state = 'idle';
    this._resolve = null;
    this._auto = null;
  }

  get full() { return this.order.length >= this.plate.count; }

  show() {
    return new Promise((resolve) => {
      this._resolve = resolve;
      if (!this.plate.songs.length) { this.state = 'closed'; resolve([]); return; }
      const d = DEPTH.MENU + 10;
      const g = this.ui.add.graphics().setDepth(d);
      g.fillStyle(BLACK, 1); g.fillRect(BOX.x - 2, BOX.y - 2, BOX.w + 4, BOX.h + 4);
      g.fillStyle(EDGE, 1); g.fillRect(BOX.x - 1, BOX.y - 1, BOX.w + 2, BOX.h + 2);
      g.fillStyle(FILL, 1); g.fillRect(BOX.x, BOX.y, BOX.w, BOX.h);
      g.fillStyle(BLACK, 1); g.fillCircle(PLATE.cx + 2, PLATE.cy + 3, PLATE.r);
      g.fillStyle(RIM, 1); g.fillCircle(PLATE.cx, PLATE.cy, PLATE.r);
      g.fillStyle(PAPER, 1); g.fillCircle(PLATE.cx, PLATE.cy, PLATE.r - 3);
      g.lineStyle(1, RIM, 1); g.strokeCircle(PLATE.cx, PLATE.cy, PLATE.r - 9);
      this.frame.push(g);
      this.frame.push(this.ui.add.text(BOX.x + 10, BOX.y + 8, 'SETLIST', textStyle()).setDepth(d + 2));
      const pitch = smallPitch(this.ui);
      this.frame.push(smallText(this.ui, BOX.x + BOX.w - 8 - this.plate.name.length * pitch, BOX.y + 10, this.plate.name, GRAY).setDepth(d + 2));
      this._draw();
      sfx('page_turn');
      this.state = 'open';
      if (this.ui.autoAdvance) this._auto = this.ui.time.delayedCall(AUTO_MS, () => { this._auto = null; if (this.state === 'open') { this._fill(); this._close(); } });
    });
  }

  _clear() {
    for (const o of this.objs) o.destroy();
    this.objs = [];
  }

  _small(x, y, text, color = '#f8f8f8') {
    const t = smallText(this.ui, x, y, text, color).setDepth(DEPTH.MENU + 12);
    this.objs.push(t);
    return t;
  }

  /** The songs not yet on the plate go on it, in the order offered. */
  _fill() {
    for (const s of this.plate.songs) if (!this.full && !this.order.includes(s.id)) this.order.push(s.id);
  }

  _draw() {
    this._clear();
    const pitch = smallPitch(this.ui);
    let y = LIST.y;
    this.plate.songs.forEach((s, i) => {
      const at = this.order.indexOf(s.id);
      if (i === this.cursor && !this.full) this._small(LIST.x - 2, y, '>', GOLD);
      for (const line of wrapWords(s.title.toUpperCase(), TITLE_COLS, 2)) { this._small(LIST.x + pitch, y, line, at >= 0 ? GRAY : '#f8f8f8'); y += SMALL_LINE_H; }
      if (at >= 0) this._small(LIST.x + pitch + (TITLE_COLS + 1) * pitch, y - SMALL_LINE_H, `${at + 1}`, GRAY);
      y += ROW_GAP;
    });
    const on = this.plate.songs[this.cursor];
    if (on && !this.full) {
      let ny = NOTE.y;
      for (const line of wrapWords(on.tag, NOTE.cols, 2)) { this._small(NOTE.x, ny, line, GOLD); ny += SMALL_LINE_H; }
      if (on.does) this._small(NOTE.x, ny + 2, on.does, GRAY);
    }
    // The plate: the gig's songs in Sharpie, numbered, the way a band writes them.
    const step = SMALL_LINE_H + 3;
    const top = PLATE.cy - Math.floor((this.plate.count * step) / 2) + 1;
    for (let n = 0; n < this.plate.count; n++) {
      const id = this.order[n];
      const s = id && this.plate.songs.find((x) => x.id === id);
      this._small(PLATE.cx - 34, top + n * step, `${n + 1}. ${s ? s.short : ''}`, INK);
    }
    const foot = this.full ? 'Z PLAY IT   X TAKE ONE OFF' : `Z WRITE IT   ${this.order.length} OF ${this.plate.count}`;
    this._small(BOX.x + 10, BOX.y + BOX.h - 14, foot, this.full ? GOLD : GRAY);
  }

  onAction(action) {
    if (this.state !== 'open') return;
    const n = this.plate.songs.length;
    if (action === 'up' || action === 'down') {
      if (this.full) return;
      this.cursor = (this.cursor + (action === 'up' ? n - 1 : 1)) % n;
      sfx('cursor');
      this._draw();
    } else if (action === 'confirm') {
      if (this.full) { sfx('confirm'); this._close(); return; }
      const under = this.plate.songs[this.cursor];
      const pick = under && !this.order.includes(under.id) ? under : this.plate.songs.find((s) => !this.order.includes(s.id));
      if (!pick) return;
      this.order.push(pick.id);
      const next = this.plate.songs.findIndex((s) => !this.order.includes(s.id));
      if (next >= 0) this.cursor = next;
      sfx('confirm');
      this._draw();
    } else if (action === 'cancel') {
      const floor = this.plate.opener ? 1 : 0;
      if (this.order.length <= floor) { sfx('cancel'); return; }
      const off = this.order.pop();
      this.cursor = Math.max(0, this.plate.songs.findIndex((s) => s.id === off));
      sfx('cancel');
      this._draw();
    }
  }

  _close() {
    if (this.state === 'closed') return;
    this.state = 'closed';
    if (this._auto) { this._auto.remove(); this._auto = null; }
    this._clear();
    for (const o of this.frame) o.destroy();
    this.frame = [];
    const r = this._resolve;
    this._resolve = null;
    if (r) r(this.order.slice());
  }

  /** Put away from outside: the plate goes on with whatever it would have had. */
  forceClose() { this._fill(); this._close(); }

  debugState() {
    return {
      type: 'setlist',
      state: this.state,
      gig: this.plate.gig,
      name: this.plate.name,
      count: this.plate.count,
      opener: this.plate.opener,
      cursor: this.cursor,
      on: (this.plate.songs[this.cursor] || {}).id,
      songs: this.plate.songs.map((s) => s.id),
      note: this.full ? null : (this.plate.songs[this.cursor] || {}).tag || null,
      order: this.order.slice(),
      full: this.full,
    };
  }
}
