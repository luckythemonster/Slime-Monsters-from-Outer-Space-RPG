// The longbox (docs/STORY_BIBLE.md "The whole game"): the comic covers the band has, one at a time, at twice their
// size. Left and right flip, and so does confirm. Cancel puts the box away. It opens on the newest issue. What is in
// the box comes from engine/Longbox.js.
import { services } from '../engine/services.js';
import { DEPTH, textStyle, sfx, wrapWords } from './theme.js';
import { smallText, smallPitch, SMALL_LINE_H } from './SmallType.js';

export const LONGBOX_SHEET = 'longbox';
const BOX = { x: 8, y: 8, w: 240, h: 208 };
const COVER = { x: BOX.x + 8, y: BOX.y + 8, w: 64, h: 96, scale: 2 };
const TEXT_X = COVER.x + COVER.w * COVER.scale + 10;
const RIGHT = BOX.x + BOX.w - 8;
const FOOT_Y = BOX.y + BOX.h - 16;
const FILL = 0x142050;
const EDGE = 0xf8f8f8;
const BLACK = 0x141018;
const GRAY = '#9aa0a8';
const GOLD = '#f8d820';
const AUTO_MS = 60;

export default class LongboxPage {
  /**
   * @param {import('../scenes/UIScene.js').default} ui
   * @param {{ title: string, total: number, issues: Array<{ issue: number, chapter: number, cover: string, title: string }> }} page
   */
  constructor(ui, page) {
    this.ui = ui;
    this.page = page;
    this.cursor = Math.max(0, page.issues.length - 1);
    this.objs = [];
    this.frame = [];
    this.state = 'idle';
    this._resolve = null;
    this._auto = null;
  }

  show() {
    return new Promise((resolve) => {
      this._resolve = resolve;
      if (!this.page.issues.length) { this.state = 'closed'; resolve(); return; }
      const g = this.ui.add.graphics().setDepth(DEPTH.MENU + 10);
      g.fillStyle(BLACK, 1); g.fillRect(BOX.x - 2, BOX.y - 2, BOX.w + 4, BOX.h + 4);
      g.fillStyle(EDGE, 1); g.fillRect(BOX.x - 1, BOX.y - 1, BOX.w + 2, BOX.h + 2);
      g.fillStyle(FILL, 1); g.fillRect(BOX.x, BOX.y, BOX.w, BOX.h);
      this.frame.push(g);
      this._draw();
      sfx('page_turn');
      this.state = 'open';
      if (this.ui.autoAdvance) this._auto = this.ui.time.delayedCall(AUTO_MS, () => { this._auto = null; if (this.state === 'open') this._close(); });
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

  /** The frame of a cover on the sheet, by its name. An unknown cover is the first one. */
  _coverFrame(name) {
    const entry = services.data && services.data.manifest && services.data.manifest[LONGBOX_SHEET];
    const i = entry && Array.isArray(entry.names) ? entry.names.indexOf(name) : -1;
    return i < 0 ? 0 : i;
  }

  _draw() {
    this._clear();
    const ui = this.ui;
    const is = this.page.issues[this.cursor];
    const pitch = smallPitch(ui);
    const w = COVER.w * COVER.scale;
    const h = COVER.h * COVER.scale;
    this.objs.push(ui.add.rectangle(COVER.x + 3, COVER.y + 3, w, h, BLACK, 1).setOrigin(0, 0).setDepth(DEPTH.MENU + 11));
    if (ui.textures.exists(LONGBOX_SHEET)) {
      this.objs.push(ui.add.sprite(COVER.x, COVER.y, LONGBOX_SHEET, this._coverFrame(is.cover)).setOrigin(0, 0).setScale(COVER.scale).setDepth(DEPTH.MENU + 12));
    }
    const cols = Math.floor((RIGHT - TEXT_X) / pitch);
    let y = COVER.y + 2;
    for (const line of wrapWords(this.page.title, cols, 2)) { this._small(TEXT_X, y, line, GOLD); y += SMALL_LINE_H; }
    y += 8;
    this.objs.push(ui.add.text(TEXT_X, y, `No. ${is.issue}`, textStyle()).setDepth(DEPTH.MENU + 12));
    y += 16;
    for (const line of wrapWords(is.title, cols, 4)) { this._small(TEXT_X, y, line); y += SMALL_LINE_H; }
    this._small(TEXT_X, FOOT_Y - SMALL_LINE_H - 2, `${this.cursor + 1} OF ${this.page.issues.length}`, GRAY);
    if (this.page.issues.length > 1) this._small(TEXT_X, FOOT_Y, '< FLIP >', GRAY);
  }

  onAction(action) {
    if (this.state !== 'open') return;
    const n = this.page.issues.length;
    if (action === 'cancel') { sfx('cancel'); this._close(); return; }
    if (action === 'right' || action === 'left' || action === 'confirm') {
      if (n < 2) return;
      this.cursor = (this.cursor + (action === 'left' ? n - 1 : 1)) % n;
      sfx('page_turn');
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
    if (r) r();
  }

  forceClose() { this._close(); }

  debugState() {
    const is = this.page.issues[this.cursor] || {};
    return {
      type: 'longbox',
      state: this.state,
      cursor: this.cursor,
      count: this.page.issues.length,
      issue: is.issue,
      title: is.title,
      cover: is.cover,
      issues: this.page.issues.map((i) => i.issue),
    };
  }
}
