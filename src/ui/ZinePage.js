// The ZINE page (docs/STORY_BIBLE.md "The whole game"): Δ TRANSMISSION, a scene zine out of Duluth, and the
// game's bestiary. One issue to a sheet, photocopied: the masthead in a black bar, then the show reviews, then a
// review of every act the band has shared a bill with, then the letters page. Left and right turn to another
// issue. Up and down move down the page. Confirm or cancel puts it away. What is printed comes from engine/Zine.js.
import Phaser from 'phaser';
import { DEPTH, textStyle, sfx, wrapWords } from './theme.js';
import { UI_KEY } from './atlas.js';
import { smallText, smallPitch, SMALL_LINE_H } from './SmallType.js';

export const PAGE = { x: 8, y: 6, w: 240, h: 212 };
const INK = '#141018';
const FAINT = '#585058';
const BLACK = 0x141018;
const NEWSPRINT = 0xd8d4c8;
const LEFT = PAGE.x + 10;
const RIGHT = PAGE.x + PAGE.w - 10;
const BODY_TOP = PAGE.y + 36;
const BODY_BOTTOM = PAGE.y + PAGE.h - 12;
const AUTO_MS = 60;
const GRADE_MARK = { great: '***', fine: '**', rough: '*' };

export default class ZinePage {
  /**
   * @param {import('../scenes/UIScene.js').default} ui
   * @param {ReturnType<import('../engine/Zine.js').zinePage>} page
   */
  constructor(ui, page) {
    this.ui = ui;
    this.page = page || { masthead: '', from: '', issues: [] };
    this.sheet = Math.max(0, this.page.issues.length - 1); // it opens on the newest issue
    this.top = 0;
    this.objs = [];
    this.frame = [];
    this.state = 'idle';
    this.more = false;
    this._resolve = null;
    this._auto = null;
  }

  show() {
    return new Promise((resolve) => {
      this._resolve = resolve;
      this._drawFrame();
      this._drawSheet();
      sfx('page_turn');
      this.state = 'open';
      if (this.ui.autoAdvance) this._auto = this.ui.time.delayedCall(AUTO_MS, () => { this._auto = null; if (this.state === 'open') this._close(); });
    });
  }

  /** The page: gray copier paper, a staple, and the masthead bar. */
  _drawFrame() {
    const d = DEPTH.MENU + 10;
    const g = this.ui.add.graphics().setDepth(d);
    g.fillStyle(BLACK, 1); g.fillRect(PAGE.x + 3, PAGE.y + 3, PAGE.w, PAGE.h);
    g.fillStyle(0xa8a498, 1); g.fillRect(PAGE.x + 2, PAGE.y + 2, PAGE.w, PAGE.h);
    g.fillStyle(BLACK, 1); g.fillRect(PAGE.x - 1, PAGE.y - 1, PAGE.w + 2, PAGE.h + 2);
    g.fillStyle(NEWSPRINT, 1); g.fillRect(PAGE.x, PAGE.y, PAGE.w, PAGE.h);
    g.fillStyle(BLACK, 1); g.fillRect(PAGE.x + 4, PAGE.y + 4, PAGE.w - 8, 16);
    // Two staples down the fold.
    g.fillStyle(0x787880, 1); g.fillRect(PAGE.x + 1, PAGE.y + 60, 2, 8); g.fillRect(PAGE.x + 1, PAGE.y + 150, 2, 8);
    this.frame.push(g);
    // The capital delta is drawn, not typed: the 8 px face has one, and it reads as an arch.
    const title = String(this.page.masthead || '');
    const delta = title.startsWith('Δ');
    if (delta) {
      g.fillStyle(0xf8f8f8, 1);
      for (let r = 0; r < 6; r++) { g.fillRect(LEFT + 3 - Math.ceil(r / 2), PAGE.y + 8 + r, 1, 1); g.fillRect(LEFT + 3 + Math.ceil(r / 2), PAGE.y + 8 + r, 1, 1); }
      g.fillRect(LEFT, PAGE.y + 14, 7, 1);
    }
    this.frame.push(this.ui.add.text(LEFT + (delta ? 8 : 0), PAGE.y + 8, delta ? title.slice(1) : title, textStyle('#f8f8f8')).setDepth(d + 2));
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

  /** The blocks of the open issue, each with its height, in order. */
  _blocks() {
    const issue = this.page.issues[this.sheet];
    if (!issue) return [];
    const cols = Math.floor((RIGHT - LEFT) / smallPitch(this.ui));
    const out = [];
    const piece = (head, mark, text, tail) => {
      const lines = wrapWords(text, cols);
      out.push({ kind: 'piece', head, mark, lines, tail, h: SMALL_LINE_H * (1 + lines.length + (tail ? 1 : 0)) + 5 });
    };
    if (issue.shows.length) out.push({ kind: 'section', text: 'LIVE', h: 14 });
    for (const s of issue.shows) piece(s.name, GRADE_MARK[s.grade] || '', s.text);
    if (issue.reviews.length) out.push({ kind: 'section', text: 'REVIEWS', h: 14 });
    for (const r of issue.reviews) piece(r.name, '', r.text);
    // A leaf that is gone (Issue 8). What is left of it is by the staples, and the page behind it is black.
    if (issue.torn) out.push({ kind: 'torn', h: 30 });
    if (issue.letters.length) out.push({ kind: 'section', text: 'LETTERS', h: 14 });
    for (const l of issue.letters) piece('', '', l.text, l.from);
    if (!out.length) out.push({ kind: 'none', h: SMALL_LINE_H });
    return out;
  }

  _drawSheet() {
    this._clear();
    const issue = this.page.issues[this.sheet];
    const pitch = smallPitch(this.ui);
    const no = issue ? `No. ${issue.n}` : '';
    this._small(RIGHT - no.length * pitch, PAGE.y + 9, no, '#f8f8f8');
    this._small(LEFT, PAGE.y + 23, this.page.from, FAINT);
    if (this.page.issues.length > 1) {
      const turn = `${this.sheet > 0 ? '< ' : '  '}${this.sheet + 1}/${this.page.issues.length}${this.sheet < this.page.issues.length - 1 ? ' >' : '  '}`;
      this._small(RIGHT - turn.length * pitch, PAGE.y + 23, turn, FAINT);
    }
    this._rect(LEFT, PAGE.y + 33, RIGHT - LEFT, 1, BLACK);
    const blocks = this._blocks();
    this.top = Math.max(0, Math.min(this.top, blocks.length - 1));
    let y = BODY_TOP;
    let shown = 0;
    for (let i = this.top; i < blocks.length; i++) {
      const b = blocks[i];
      if (y + b.h > BODY_BOTTOM && shown > 0) break;
      this._drawBlock(b, y);
      y += b.h;
      shown += 1;
    }
    this.shown = shown;
    this.count = blocks.length;
    this.more = this.top + shown < blocks.length;
    if (this.more) {
      const a = this.ui.add.image(RIGHT - 8, PAGE.y + PAGE.h - 11, UI_KEY, 'arrow_more').setOrigin(0, 0).setDepth(DEPTH.MENU + 13);
      a.setTint(BLACK).setTintMode(Phaser.TintModes.FILL);
      this.objs.push(a);
    }
    if (this.top > 0) this._small(RIGHT - 66, PAGE.y + 24, '^', FAINT);
  }

  _drawBlock(b, y) {
    const pitch = smallPitch(this.ui);
    if (b.kind === 'none') { this._small(LEFT, y, 'Nothing to review yet.', FAINT); return; }
    if (b.kind === 'torn') {
      this._rect(PAGE.x, y, PAGE.w, 24, BLACK);
      const edge = [9, 12, 10, 14, 11, 8, 12, 15, 11, 9, 13, 10];
      edge.forEach((w, i) => this._rect(PAGE.x, y + i * 2, w, 2, 0xf0f0e8));
      return;
    }
    if (b.kind === 'section') {
      // A section head: white type in a black box, the way a copier likes it.
      this._rect(LEFT, y, b.text.length * pitch + 6, SMALL_LINE_H + 1, BLACK);
      this._small(LEFT + 3, y + 1, b.text, '#f8f8f8').setDepth(DEPTH.MENU + 14);
      return;
    }
    let row = y;
    if (b.head || b.mark) {
      this._small(LEFT, row, b.head, INK);
      if (b.head) this._rect(LEFT, row + SMALL_LINE_H - 2, b.head.length * pitch, 1, BLACK);
      if (b.mark) this._small(RIGHT - b.mark.length * pitch, row, b.mark, INK);
      row += SMALL_LINE_H;
    }
    b.lines.forEach((line, i) => this._small(LEFT, row + i * SMALL_LINE_H, line, FAINT));
    if (b.tail) this._small(RIGHT - b.tail.length * pitch, row + b.lines.length * SMALL_LINE_H, b.tail, INK);
  }

  onAction(action) {
    if (this.state !== 'open') return;
    if (action === 'confirm' || action === 'cancel') { sfx('cancel'); this._close(); return; }
    const n = this.page.issues.length;
    if ((action === 'left' && this.sheet > 0) || (action === 'right' && this.sheet < n - 1)) {
      this.sheet += action === 'right' ? 1 : -1;
      this.top = 0;
      sfx('page_turn');
      this._drawSheet();
      return;
    }
    if (action === 'down' && this.more) { this.top += 1; sfx('cursor'); this._drawSheet(); }
    if (action === 'up' && this.top > 0) { this.top -= 1; sfx('cursor'); this._drawSheet(); }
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
    const issue = this.page.issues[this.sheet];
    return {
      type: 'zine',
      state: this.state,
      masthead: this.page.masthead,
      issue: issue ? issue.n : null,
      issues: this.page.issues.map((i) => i.n),
      top: this.top,
      more: this.more,
      shows: issue ? issue.shows.map((s) => ({ name: s.name, grade: s.grade })) : [],
      reviews: issue ? issue.reviews.map((r) => r.id) : [],
      letters: issue ? issue.letters.length : 0,
      torn: !!(issue && issue.torn),
    };
  }
}
