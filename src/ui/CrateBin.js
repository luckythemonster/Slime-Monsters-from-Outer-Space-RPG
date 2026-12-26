// Crate digging (docs/STORY_BIBLE.md "The whole game"): the bin, one record at a time. Left and right flip. The
// cover is on the left at full size, 64 pixels, the title and who made it beside it, and a line about it underneath. One
// record in a bin is worth having, and the page says so: confirm takes it. On any other record confirm flips on.
// Cancel leaves the bin. Resolves with `{ take: record id or null, seen: [record ids] }`. What is in the bin comes
// from engine/Crates.js.
import { services } from '../engine/services.js';
import { DEPTH, textStyle, sfx, wrapWords } from './theme.js';
import { smallText, smallPitch, SMALL_LINE_H } from './SmallType.js';

export const COVER_SHEET = 'records';
const BOX = { x: 8, y: 20, w: 240, h: 184 };
const COVER = { x: BOX.x + 10, y: BOX.y + 26, size: 64, scale: 1 };
const TEXT_X = COVER.x + COVER.size * COVER.scale + 10;
const RIGHT = BOX.x + BOX.w - 8;
const NOTE_Y = COVER.y + COVER.size * COVER.scale + 12;
const FOOT_Y = BOX.y + BOX.h - 16;
const FILL = 0x142050;
const EDGE = 0xf8f8f8;
const BLACK = 0x141018;
const GRAY = '#9aa0a8';
const GOLD = '#f8d820';
const AUTO_MS = 60;

export default class CrateBin {
  /**
   * @param {import('../scenes/UIScene.js').default} ui
   * @param {{ id: string, name: string, records: Array<{ id: string, title: string, by: string, note: string, cover: string, keeper: boolean }> }} bin
   */
  constructor(ui, bin) {
    this.ui = ui;
    this.bin = bin;
    this.cursor = 0;
    this.seen = [];
    this.objs = [];
    this.frame = [];
    this.state = 'idle';
    this._resolve = null;
    this._auto = null;
  }

  show() {
    return new Promise((resolve) => {
      this._resolve = resolve;
      if (!this.bin || !this.bin.records.length) { this.state = 'closed'; resolve({ take: null, seen: [] }); return; }
      const d = DEPTH.MENU + 10;
      const g = this.ui.add.graphics().setDepth(d);
      g.fillStyle(BLACK, 1); g.fillRect(BOX.x - 2, BOX.y - 2, BOX.w + 4, BOX.h + 4);
      g.fillStyle(EDGE, 1); g.fillRect(BOX.x - 1, BOX.y - 1, BOX.w + 2, BOX.h + 2);
      g.fillStyle(FILL, 1); g.fillRect(BOX.x, BOX.y, BOX.w, BOX.h);
      this.frame.push(g);
      this._draw();
      sfx('page_turn');
      this.state = 'open';
      if (this.ui.autoAdvance) this._auto = this.ui.time.delayedCall(AUTO_MS, () => { this._auto = null; if (this.state === 'open') this._close(null); });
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
    const entry = services.data && services.data.manifest && services.data.manifest[COVER_SHEET];
    const i = entry && Array.isArray(entry.names) ? entry.names.indexOf(name) : -1;
    return i < 0 ? 0 : i;
  }

  _draw() {
    this._clear();
    const ui = this.ui;
    const rec = this.bin.records[this.cursor];
    if (!this.seen.includes(rec.id)) this.seen.push(rec.id);
    const pitch = smallPitch(ui);
    this.objs.push(ui.add.text(BOX.x + 10, BOX.y + 8, this.bin.name, textStyle()).setDepth(DEPTH.MENU + 12));
    const place = `${this.cursor + 1}/${this.bin.records.length}`;
    this._small(RIGHT - place.length * pitch, BOX.y + 10, place, GRAY);
    const size = COVER.size * COVER.scale;
    this.objs.push(ui.add.rectangle(COVER.x + 3, COVER.y + 3, size, size, BLACK, 1).setOrigin(0, 0).setDepth(DEPTH.MENU + 11));
    if (ui.textures.exists(COVER_SHEET)) {
      this.objs.push(ui.add.sprite(COVER.x, COVER.y, COVER_SHEET, this._coverFrame(rec.cover)).setOrigin(0, 0).setScale(COVER.scale).setDepth(DEPTH.MENU + 12));
    }
    const cols = Math.floor((RIGHT - TEXT_X) / pitch);
    let y = COVER.y;
    for (const line of wrapWords(rec.title, cols, 5)) { this._small(TEXT_X, y, line); y += SMALL_LINE_H; }
    if (rec.by) { y += 2; this._small(TEXT_X, y, rec.by, GRAY); }
    const wide = Math.floor((RIGHT - (BOX.x + 10)) / pitch);
    wrapWords(rec.note, wide, 3).forEach((line, k) => this._small(BOX.x + 10, NOTE_Y + k * SMALL_LINE_H, line));
    if (rec.keeper) this._small(BOX.x + 10, FOOT_Y, 'WORTH HAVING. TAKE IT.', GOLD);
    else if (this.bin.records.length > 1) this._small(BOX.x + 10, FOOT_Y, '< FLIP >', GRAY);
  }

  onAction(action) {
    if (this.state !== 'open') return;
    const n = this.bin.records.length;
    if (action === 'cancel') { sfx('cancel'); this._close(null); return; }
    if (action === 'confirm' && this.bin.records[this.cursor].keeper) { sfx('confirm'); this._close(this.bin.records[this.cursor].id); return; }
    if (action === 'right' || action === 'left' || action === 'confirm') {
      if (n < 2) return;
      this.cursor = (this.cursor + (action === 'left' ? n - 1 : 1)) % n;
      sfx('page_turn');
      this._draw();
    }
  }

  _close(take) {
    if (this.state === 'closed') return;
    this.state = 'closed';
    if (this._auto) { this._auto.remove(); this._auto = null; }
    this._clear();
    for (const o of this.frame) o.destroy();
    this.frame = [];
    const r = this._resolve;
    this._resolve = null;
    if (r) r({ take: take || null, seen: this.seen.slice() });
  }

  forceClose() { this._close(null); }

  debugState() {
    const rec = this.bin.records[this.cursor] || {};
    return {
      type: 'crate',
      state: this.state,
      bin: this.bin.id,
      name: this.bin.name,
      cursor: this.cursor,
      count: this.bin.records.length,
      record: rec.id,
      title: rec.title,
      cover: rec.cover,
      keeper: !!rec.keeper,
      records: this.bin.records.map((r) => r.id),
      seen: this.seen.slice(),
    };
  }
}
