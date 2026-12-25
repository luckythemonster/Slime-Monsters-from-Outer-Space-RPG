// The lyric sheet (docs/STORY_BIBLE.md "The whole game"): a page out of a spiral notebook, ruled in blue, with a red
// margin. It opens two ways.
//   write  once a chapter, at a quiet moment: three lines Lucky could write. Up and down move the pen. Confirm
//          writes the line under it. It cannot be put away without one. Resolves with the line's place in its list.
//   read   from the pause menu: every line so far, the chapter's number in the margin. A chapter that went by
//          without one is an empty rule. Up and down move down the page. Confirm or cancel puts it away.
// A line that is bleeped is never printed: a black bar goes where the words would. What is on the page comes from
// engine/Lyrics.js.
import Phaser from 'phaser';
import { DEPTH, textStyle, sfx, wrapWords } from './theme.js';
import { UI_KEY } from './atlas.js';
import { smallText, smallPitch, SMALL_LINE_H } from './SmallType.js';

export const PAPER = { x: 8, y: 8, w: 240, h: 208 };
const INK = '#141018';
const FAINT = '#5878a8';
const BLACK = 0x141018;
const WHITE = 0xf0f0e8;
const RULE = 0xa8c0e0;
const MARGIN = 0xd86060;
const MARGIN_X = PAPER.x + 15;
const LEFT = PAPER.x + 18;
const RIGHT = PAPER.x + PAPER.w - 4;
const BODY_TOP = PAPER.y + 34;
const BODY_BOTTOM = PAPER.y + PAPER.h - 10;
const GAP = SMALL_LINE_H; // an empty rule between two lines of the song
const AUTO_MS = 60;
const BAR_CHARS = 14; // the black bar over a bleeped line

/** How many small letters fit across the page. */
export const lyricCols = (scene) => Math.floor((RIGHT - LEFT) / smallPitch(scene));

export default class LyricSheet {
  /**
   * @param {import('../scenes/UIScene.js').default} ui
   * @param {{ mode: 'write'|'read', title?: string, chapter?: number, lines?: Array<{ index: number, text: string, bleep?: boolean }>, rows?: Array<{ chapter: number, text: string, bleep?: boolean }> }} opts
   */
  constructor(ui, { mode, title = 'LYRICS', chapter = 0, lines = [], rows = [] }) {
    this.ui = ui;
    this.mode = mode;
    this.title = title;
    this.chapter = chapter;
    this.lines = lines;
    this.rows = rows;
    this.cursor = 0;
    this.top = 0;
    this.objs = [];
    this.frame = [];
    this.state = 'idle';
    this.more = false;
    this.picked = -1;
    this._resolve = null;
    this._auto = null;
  }

  show() {
    return new Promise((resolve) => {
      this._resolve = resolve;
      if (this.mode === 'write' && !this.lines.length) { this.state = 'closed'; resolve(-1); return; }
      this._drawFrame();
      this._draw();
      sfx('page_turn');
      this.state = 'open';
      if (this.ui.autoAdvance) {
        this._auto = this.ui.time.delayedCall(AUTO_MS, () => { this._auto = null; if (this.state === 'open') { if (this.mode === 'write') this._write(); else this._close(); } });
      }
    });
  }

  /** The page: white paper, blue rules, a red margin, and the holes the spiral went through. */
  _drawFrame() {
    const d = DEPTH.MENU + 10;
    const g = this.ui.add.graphics().setDepth(d);
    g.fillStyle(BLACK, 1); g.fillRect(PAPER.x + 3, PAPER.y + 3, PAPER.w, PAPER.h);
    g.fillStyle(BLACK, 1); g.fillRect(PAPER.x - 1, PAPER.y - 1, PAPER.w + 2, PAPER.h + 2);
    g.fillStyle(WHITE, 1); g.fillRect(PAPER.x, PAPER.y, PAPER.w, PAPER.h);
    g.fillStyle(RULE, 1);
    for (let y = BODY_TOP - 6; y < PAPER.y + PAPER.h - 4; y += SMALL_LINE_H) g.fillRect(PAPER.x, y, PAPER.w, 1);
    g.fillStyle(MARGIN, 1); g.fillRect(MARGIN_X, PAPER.y, 1, PAPER.h);
    g.fillStyle(BLACK, 1);
    for (let x = PAPER.x + 8; x < PAPER.x + PAPER.w - 4; x += 12) g.fillRect(x, PAPER.y + 3, 4, 4);
    this.frame.push(g);
  }

  _clear() {
    for (const o of this.objs) o.destroy();
    this.objs = [];
  }

  _text(x, y, text, color = INK) {
    const t = this.ui.add.text(x, y, text, textStyle(color)).setDepth(DEPTH.MENU + 12);
    this.objs.push(t);
    return t;
  }

  _small(x, y, text, color = INK) {
    const t = smallText(this.ui, x, y, text, color).setDepth(DEPTH.MENU + 12);
    this.objs.push(t);
    return t;
  }

  _rect(x, y, w, h, color) {
    const r = this.ui.add.rectangle(x, y, w, h, color, 1).setOrigin(0, 0).setDepth(DEPTH.MENU + 13);
    this.objs.push(r);
    return r;
  }

  /** One line of the song, wrapped: `{ lines, bleep, h }`. A bleeped line is one row high. */
  _wrap(text, bleep) {
    const lines = bleep ? [''] : wrapWords(text, lyricCols(this.ui));
    return { lines, bleep: !!bleep, h: Math.max(1, lines.length) * SMALL_LINE_H + GAP };
  }

  _blocks() {
    if (this.mode === 'write') return this.lines.map((l) => ({ ...this._wrap(l.text, l.bleep), index: l.index }));
    return this.rows.map((r) => ({ ...this._wrap(r.text, r.bleep), chapter: r.chapter, empty: !r.text }));
  }

  _draw() {
    this._clear();
    this._text(LEFT, PAPER.y + 12, this.title);
    if (this.mode === 'write') {
      const tag = `CH ${this.chapter}`;
      this._small(RIGHT - tag.length * smallPitch(this.ui) - 2, PAPER.y + 15, tag, FAINT);
    }
    const blocks = this._blocks();
    this.top = Math.max(0, Math.min(this.top, blocks.length - 1));
    let y = BODY_TOP - 4; // the letters sit on the rule
    let shown = 0;
    for (let i = this.top; i < blocks.length; i++) {
      const b = blocks[i];
      if (y + b.h > BODY_BOTTOM && shown > 0) break;
      this._drawBlock(b, y, i);
      y += b.h;
      shown += 1;
    }
    this.shown = shown;
    this.count = blocks.length;
    this.more = this.mode === 'read' && this.top + shown < blocks.length;
    if (this.more) {
      const a = this.ui.add.image(RIGHT - 8, PAPER.y + PAPER.h - 12, UI_KEY, 'arrow_more').setOrigin(0, 0).setDepth(DEPTH.MENU + 13);
      a.setTint(BLACK).setTintMode(Phaser.TintModes.FILL);
      this.objs.push(a);
    }
  }

  _drawBlock(b, y, i) {
    if (this.mode === 'write') {
      if (i === this.cursor) this._small(PAPER.x + 5, y, '>', INK);
    } else {
      const n = String(b.chapter);
      this._small(PAPER.x + (n.length < 2 ? 6 : 2), y, n, FAINT);
      if (b.empty) return; // the rule is all there is
    }
    if (b.bleep) { this._rect(LEFT, y, BAR_CHARS * smallPitch(this.ui), 7, BLACK); return; }
    b.lines.forEach((line, k) => this._small(LEFT, y + k * SMALL_LINE_H, line));
  }

  onAction(action) {
    if (this.state !== 'open') return;
    if (this.mode === 'write') {
      if (action === 'confirm') { this._write(); return; }
      if (action === 'up' || action === 'down') {
        const n = this.lines.length;
        this.cursor = (this.cursor + (action === 'down' ? 1 : n - 1)) % n;
        sfx('cursor');
        this._draw();
      }
      return; // cancel does nothing: a line gets written
    }
    if (action === 'confirm' || action === 'cancel') { sfx('cancel'); this._close(); return; }
    if (action === 'down' && this.more) { this.top += 1; sfx('cursor'); this._draw(); }
    if (action === 'up' && this.top > 0) { this.top -= 1; sfx('cursor'); this._draw(); }
  }

  /** The pen comes down on the line under it. */
  _write() {
    const line = this.lines[this.cursor];
    this.picked = line.index;
    sfx(line.bleep ? 'bleep' : 'scribble');
    this._close(line.index);
  }

  _close(value) {
    if (this.state === 'closed') return;
    this.state = 'closed';
    if (this._auto) { this._auto.remove(); this._auto = null; }
    this._clear();
    for (const o of this.frame) o.destroy();
    this.frame = [];
    const r = this._resolve;
    this._resolve = null;
    if (r) r(this.mode === 'write' ? (value ?? -1) : undefined); // put away by force, nothing is written
  }

  forceClose() { this._close(); }

  debugState() {
    return {
      type: 'lyrics',
      mode: this.mode,
      state: this.state,
      chapter: this.chapter,
      cursor: this.cursor,
      top: this.top,
      more: this.more,
      lines: this.lines.map((l) => ({ index: l.index, text: l.bleep ? '' : l.text, bleep: !!l.bleep })),
      rows: this.rows.map((r) => ({ chapter: r.chapter, text: r.bleep ? '' : r.text, bleep: !!r.bleep })),
    };
  }
}
