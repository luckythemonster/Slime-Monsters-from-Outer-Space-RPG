// The JUKEBOX page (docs/MANUAL_SECRETS_DESIGN.md "The price gun"): a sound test. It lists the songs this machine
// has heard, by title, in the order they were first heard, with one credit line under each. Confirm plays the song
// under the cursor. Cancel puts the page away. A song nobody has heard is not on it, so the list spoils nothing.
// The rows come from engine/Secrets.js jukeboxRows().
import { services } from '../engine/services.js';
import { DEPTH, COLORS, textStyle, sfx } from './theme.js';
import { smallText, smallPitch } from './SmallType.js';

const BOX = { x: 8, y: 8, w: 240, h: 208 };
const LIST = { x: BOX.x + 20, y: BOX.y + 28, rowH: 22, rows: 7 };
const TITLE_COLS = 26;
const FILL = 0x142050;
const EDGE = 0xf8f8f8;
const BLACK = 0x141018;
const GRAY = '#9aa0a8';
const GOLD = '#f8d820';
const AUTO_MS = 60;

export default class Jukebox {
  /**
   * @param {import('../scenes/UIScene.js').default} ui
   * @param {Array<{ id: string, title: string, credit: string }>} rows
   */
  constructor(ui, rows = []) {
    this.ui = ui;
    this.rows = rows;
    this.cursor = 0;
    this.top = 0;
    this.playing = null;
    this.objs = [];
    this.frame = [];
    this.state = 'idle';
    this._resolve = null;
    this._auto = null;
  }

  show() {
    return new Promise((resolve) => {
      this._resolve = resolve;
      const d = DEPTH.MENU + 10;
      const g = this.ui.add.graphics().setDepth(d);
      g.fillStyle(BLACK, 1); g.fillRect(BOX.x - 2, BOX.y - 2, BOX.w + 4, BOX.h + 4);
      g.fillStyle(EDGE, 1); g.fillRect(BOX.x - 1, BOX.y - 1, BOX.w + 2, BOX.h + 2);
      g.fillStyle(FILL, 1); g.fillRect(BOX.x, BOX.y, BOX.w, BOX.h);
      this.frame.push(g);
      this.frame.push(this.ui.add.text(BOX.x + 10, BOX.y + 8, 'JUKEBOX', textStyle()).setDepth(d + 2));
      const count = `${this.rows.length} HEARD`;
      this.frame.push(smallText(this.ui, BOX.x + BOX.w - 8 - count.length * smallPitch(this.ui), BOX.y + 10, count, GRAY).setDepth(d + 2));
      this._draw();
      sfx('page_turn');
      this.state = 'open';
      if (this.ui.autoAdvance) this._auto = this.ui.time.delayedCall(AUTO_MS, () => { this._auto = null; this._close(); });
    });
  }

  _clear() {
    for (const o of this.objs) o.destroy();
    this.objs = [];
  }

  _draw() {
    this._clear();
    const d = DEPTH.MENU + 12;
    const add = (o) => { this.objs.push(o.setDepth(d)); return o; };
    if (!this.rows.length) add(smallText(this.ui, LIST.x, LIST.y, 'NOTHING YET.', GRAY));
    for (let i = this.top; i < Math.min(this.rows.length, this.top + LIST.rows); i++) {
      const r = this.rows[i];
      const y = LIST.y + (i - this.top) * LIST.rowH;
      const on = i === this.cursor;
      if (on) add(this.ui.add.text(LIST.x - 10, y, '>', textStyle(GOLD)));
      // A title too long for the big type goes in the small type, whole (the longest is thirty-five characters).
      const ink = r.id === this.playing ? GOLD : COLORS.text;
      if (r.title.length > TITLE_COLS) add(smallText(this.ui, LIST.x, y + 2, r.title.toUpperCase(), ink));
      else add(this.ui.add.text(LIST.x, y, r.title.toUpperCase(), textStyle(ink)));
      add(smallText(this.ui, LIST.x, y + 10, r.credit, GRAY));
    }
    if (this.top > 0) add(smallText(this.ui, BOX.x + BOX.w - 16, LIST.y - 8, '^', GRAY));
    if (this.top + LIST.rows < this.rows.length) add(smallText(this.ui, BOX.x + BOX.w - 16, LIST.y + LIST.rows * LIST.rowH - 6, 'v', GRAY));
    add(smallText(this.ui, BOX.x + 10, BOX.y + BOX.h - 14, 'Z PLAY IT   X PUT IT AWAY', GRAY));
  }

  onAction(action) {
    if (this.state !== 'open') return;
    const n = this.rows.length;
    if ((action === 'up' || action === 'down') && n) {
      this.cursor = (this.cursor + (action === 'up' ? n - 1 : 1)) % n;
      if (this.cursor < this.top) this.top = this.cursor;
      if (this.cursor >= this.top + LIST.rows) this.top = this.cursor - LIST.rows + 1;
      sfx('cursor');
      this._draw();
    } else if (action === 'confirm' && n) {
      const r = this.rows[this.cursor];
      this.playing = r.id;
      const a = services.audio;
      if (a && typeof a.playMusic === 'function') { try { a.playMusic(r.id, { fade: 0.2, restart: true }); } catch (err) { console.warn('[jukebox] could not play', r.id, err); } }
      this._draw();
    } else if (action === 'cancel') {
      sfx('cancel');
      this._close();
    }
  }

  forceClose() { this._close(); }

  _close() {
    if (this.state === 'closed') return;
    this.state = 'closed';
    if (this._auto) { this._auto.remove(); this._auto = null; }
    this._clear();
    for (const o of this.frame) o.destroy();
    this.frame = [];
    const r = this._resolve;
    this._resolve = null;
    if (r) r();
  }

  debugState() {
    return { type: 'jukebox', state: this.state, cursor: this.cursor, top: this.top, playing: this.playing, rows: this.rows.map((r) => ({ id: r.id, title: r.title, credit: r.credit })) };
  }
}
