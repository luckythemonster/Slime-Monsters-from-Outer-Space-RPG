// The TABS page (docs/STORY_BIBLE.md "Sidequests", docs/chapters/CH03_DESIGN.md "UI and presentation"): what is
// clipped to the Band Agreement. Two sheets of paper under one clip. TABS: every tab the band tore off a flyer,
// with the job's name, where it came from and what the flyer said. A settled job is struck through in red.
// CREDITS: the LINER NOTES thread, one entry a chapter in order, with a blank rule where one was not found.
// LEDGER: every dollar the band made and where it went, with what it comes to at the top.
// Left and right turn the sheet. Up and down move down a sheet that is longer than the paper. Confirm or cancel
// puts the clipboard away. What is on the sheets comes from engine/Tabs.js.
import Phaser from 'phaser';
import { DEPTH, SCREEN_W, COLORS, textStyle, sfx, wrapWords } from './theme.js';
import { UI_KEY } from './atlas.js';
import { smallText, smallPitch, SMALL_LINE_H } from './SmallType.js';
import { dollars } from '../engine/Tabs.js';

export const PAPER = { x: 8, y: 8, w: 240, h: 208 };
const INK = COLORS.caption;
const FAINT = '#7c4c2c';
const RED = 0xd83030;
const RED_INK = '#d83030';
const TITLES = { tabs: 'TABS', credits: 'CREDITS', ledger: 'LEDGER', section13: 'SECTION 13' };
const PINK = '#ff5fd2';
const CREAM = 0xf0dcb0;
const RULE = 0xc89060;
const LEFT = PAPER.x + 12;
const RIGHT = PAPER.x + PAPER.w - 12;
const BODY_TOP = PAPER.y + 34;
const BODY_BOTTOM = PAPER.y + PAPER.h - 14;
const AUTO_MS = 60;

export default class TabsPage {
  /**
   * @param {import('../scenes/UIScene.js').default} ui
   * @param {ReturnType<import('../engine/Tabs.js').tabsPage>} page
   */
  constructor(ui, page) {
    this.ui = ui;
    this.page = page || { tabs: [], credits: [], found: 0 };
    this.sheets = ['tabs'];
    if (this.page.found > 0) this.sheets.push('credits');
    if (this.page.ledger && this.page.ledger.held) this.sheets.push('ledger');
    // The handbook's missing section, in the handbook's own print (engine/Tabs.js section13Page).
    if (this.page.section13 && this.page.section13.held) this.sheets.push('section13');
    this.sheet = 0;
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

  /** The paper and the clip. They stay while the sheets turn. */
  _drawFrame() {
    const ui = this.ui;
    const d = DEPTH.MENU + 10;
    const g = ui.add.graphics().setDepth(d);
    // The sheet underneath shows as a second edge, down and to the right.
    g.fillStyle(0x141018, 1); g.fillRect(PAPER.x + 3, PAPER.y + 3, PAPER.w, PAPER.h);
    g.fillStyle(RULE, 1); g.fillRect(PAPER.x + 2, PAPER.y + 2, PAPER.w, PAPER.h);
    g.fillStyle(0x141018, 1); g.fillRect(PAPER.x - 1, PAPER.y - 1, PAPER.w + 2, PAPER.h + 2);
    g.fillStyle(CREAM, 1); g.fillRect(PAPER.x, PAPER.y, PAPER.w, PAPER.h);
    g.fillStyle(RULE, 1); g.fillRect(LEFT, PAPER.y + 27, RIGHT - LEFT, 1);
    // The clip: a steel bar with a spring arm, over the top edge.
    const cx = Math.round(SCREEN_W / 2);
    g.fillStyle(0x141018, 1); g.fillRect(cx - 31, PAPER.y - 6, 62, 12);
    g.fillStyle(0xc8ccd4, 1); g.fillRect(cx - 30, PAPER.y - 5, 60, 10);
    g.fillStyle(0x5c6068, 1); g.fillRect(cx - 30, PAPER.y + 2, 60, 3);
    g.fillStyle(0xf8f8f8, 1); g.fillRect(cx - 28, PAPER.y - 4, 56, 1);
    g.fillStyle(0x141018, 1); g.fillRect(cx - 9, PAPER.y - 8, 18, 3);
    g.fillStyle(0x5c6068, 1); g.fillRect(cx - 8, PAPER.y - 7, 16, 1);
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

  /** The blocks of the open sheet, each with its height, in order. */
  _blocks() {
    const cols = Math.floor((RIGHT - LEFT - 6) / smallPitch(this.ui));
    if (this.sheets[this.sheet] === 'credits') {
      const ccols = Math.floor((RIGHT - LEFT - 20) / smallPitch(this.ui));
      return this.page.credits.map((c) => {
        const lines = c.text ? wrapWords(c.text, ccols, 2) : [];
        return { kind: 'credit', chapter: c.chapter, lines, h: Math.max(1, lines.length) * SMALL_LINE_H + 4 };
      });
    }
    if (this.sheets[this.sheet] === 'ledger') {
      const l = this.page.ledger;
      return [
        { kind: 'total', label: 'GROSS', amount: dollars(l.gross), h: SMALL_LINE_H },
        { kind: 'total', label: 'GONE', amount: dollars(l.spent), h: SMALL_LINE_H },
        { kind: 'total', label: 'NET', amount: dollars(l.net), rule: true, h: SMALL_LINE_H + 6 },
        ...l.lines.map((line) => ({ kind: 'line', label: line.t, amount: dollars(line.a, true), gone: line.a < 0, by: line.by || null, h: SMALL_LINE_H })),
      ];
    }
    if (this.sheets[this.sheet] === 'section13') {
      const s = this.page.section13;
      const pcols = Math.floor((RIGHT - LEFT) / smallPitch(this.ui));
      return [
        { kind: 'head', text: s.head, pink: s.pink, h: 18 },
        ...s.paragraphs.flatMap((para) => (para ? wrapWords(para, pcols).map((line) => ({ kind: 'print', text: line, h: SMALL_LINE_H })) : [{ kind: 'print', text: '', h: 6 }])),
      ];
    }
    if (!this.page.tabs.length) return [{ kind: 'none', h: SMALL_LINE_H }];
    return this.page.tabs.map((t) => {
      const lines = wrapWords(t.line, cols, 2);
      return { kind: 'tab', tab: t, lines, from: wrapWords(t.from, cols, 1)[0], h: 12 + SMALL_LINE_H * (1 + lines.length) + 6 };
    });
  }

  /** Whose column it is. */
  _paw(x, y) {
    this._rect(x + 2, y + 3, 5, 4, INK);
    for (const [dx, dy] of [[0, 1], [2, 0], [5, 0], [7, 1]]) this._rect(x + dx, y + dy, 2, 2, INK);
  }

  _drawSheet() {
    this._clear();
    const kind = this.sheets[this.sheet];
    this._text(LEFT, PAPER.y + 14, TITLES[kind]);
    if (this.sheets.length > 1) {
      // The sheet before and the sheet after, by name. The sheets go around. With two, one name is enough.
      const n = this.sheets.length;
      const prev = `< ${TITLES[this.sheets[(this.sheet + n - 1) % n]]}`;
      const next = `${TITLES[this.sheets[(this.sheet + 1) % n]]} >`;
      const turn = n === 2 ? (this.sheet === 0 ? next : prev) : `${prev}  ${next}`;
      const pitch = smallPitch(this.ui);
      this._small(RIGHT - turn.length * pitch, PAPER.y + 15, turn, FAINT);
    }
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
      const a = this.ui.add.image(RIGHT - 8, PAPER.y + PAPER.h - 12, UI_KEY, 'arrow_more').setOrigin(0, 0).setDepth(DEPTH.MENU + 13);
      a.setTint(0x141018).setTintMode(Phaser.TintModes.FILL);
      this.objs.push(a);
    }
    if (this.top > 0) this._small(RIGHT - 6, BODY_TOP - 5, '^', FAINT);
  }

  _drawBlock(b, y) {
    if (b.kind === 'none') { this._small(LEFT, y, 'No tabs.', FAINT); return; }
    if (b.kind === 'print') { if (b.text) this._small(LEFT, y, b.text); return; }
    if (b.kind === 'head') {
      // One letter of the heading is pink. Nothing says why.
      [...b.text].forEach((ch, i) => this._text(LEFT + i * 8, y, ch, i === b.pink ? PINK : INK));
      return;
    }
    if (b.kind === 'total' || b.kind === 'line') {
      const pitch = smallPitch(this.ui);
      const cols = Math.floor((RIGHT - LEFT) / pitch) - b.amount.length - 1;
      this._small(LEFT, y, b.label.slice(0, cols), b.kind === 'total' ? INK : FAINT);
      this._small(RIGHT - b.amount.length * pitch, y, b.amount, b.gone ? RED_INK : INK);
      if (b.by) this._paw(RIGHT - b.amount.length * pitch - 13, y + 1);
      if (b.rule) this._rect(LEFT, y + SMALL_LINE_H + 1, RIGHT - LEFT, 1, RULE);
      return;
    }
    if (b.kind === 'credit') {
      const n = String(b.chapter);
      this._small(LEFT + (n.length < 2 ? 6 : 0), y, n, FAINT);
      if (!b.lines.length) { this._rect(LEFT + 20, y + 7, RIGHT - LEFT - 20, 1, RULE); return; }
      b.lines.forEach((line, i) => this._small(LEFT + 20, y + i * SMALL_LINE_H, line));
      return;
    }
    const t = b.tab;
    const name = this._text(LEFT, y, t.name, t.done ? FAINT : INK);
    this._small(LEFT + 6, y + 12, b.from, FAINT);
    b.lines.forEach((line, i) => this._small(LEFT + 6, y + 12 + SMALL_LINE_H * (i + 1), line, t.done ? FAINT : INK));
    // A settled job: the tab is struck through in red.
    if (t.done) this._rect(LEFT - 2, y + 3, Math.round(name.width) + 4, 2, RED);
  }

  onAction(action) {
    if (this.state !== 'open') return;
    if (action === 'confirm' || action === 'cancel') { sfx('cancel'); this._close(); return; }
    if ((action === 'left' || action === 'right') && this.sheets.length > 1) {
      this.sheet = (this.sheet + (action === 'right' ? 1 : this.sheets.length - 1)) % this.sheets.length;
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
    return {
      type: 'tabs',
      state: this.state,
      sheet: this.sheets[this.sheet],
      sheets: this.sheets.slice(),
      top: this.top,
      more: this.more,
      tabs: this.page.tabs.map((t) => ({ id: t.id, name: t.name, done: t.done })),
      credits: this.page.credits.map((c) => c.text),
      ledger: this.page.ledger ? { lines: this.page.ledger.lines.length, gross: this.page.ledger.gross, net: this.page.ledger.net } : null,
      section13: this.page.section13 && this.page.section13.held ? { head: this.page.section13.head, pink: this.page.section13.pink, lines: this.page.section13.paragraphs.filter(Boolean).length } : null,
    };
  }
}
