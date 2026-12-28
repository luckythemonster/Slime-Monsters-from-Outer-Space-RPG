// The dial (docs/MANUAL_SECRETS_DESIGN.md E-1): a row of wheels under a label. Left and right pick a wheel, up and
// down turn it, confirm enters what the wheels read, cancel leaves and enters nothing. Nothing on it says what it
// wants. Resolves with the string the wheels spell (spaces at either end dropped), or null when it is left alone.
// Under autoAdvance it is left alone.
import { DEPTH, COLORS, SCREEN_W, CHAR_W, textStyle, sfx } from './theme.js';
import { smallText, SMALL_W } from './SmallType.js';
import Window from './Window.js';
import { DIAL_SETS, DIAL_MAX_WHEELS, dialValue } from '../engine/Secrets.js';

const CELL = 12; // a wheel: one 8 px glyph and the gap to the next
const PAD = 12;
const BOX_H = 68;
const BOX_Y = 76;
const GOLD = '#f8d820';
const FOOT = 'Z ENTER   X LEAVE IT';
const AUTO_MS = 60;

export default class Dial {
  /**
   * @param {import('../scenes/UIScene.js').default} ui
   * @param {{ label?: string, wheels?: number, set?: 'digits'|'letters'|'alnum' }} opts
   */
  constructor(ui, { label = '', wheels = 4, set = 'digits' } = {}) {
    this.ui = ui;
    this.label = String(label || '');
    this.set = DIAL_SETS[set] ? set : 'digits';
    this.chars = DIAL_SETS[this.set];
    this.n = Math.max(1, Math.min(DIAL_MAX_WHEELS, Math.floor(Number(wheels)) || 1));
    this.at = Array.from({ length: this.n }, () => 0);
    this.cursor = 0;
    this.objs = [];
    this.glyphs = [];
    this.state = 'idle';
    this._resolve = null;
    this._auto = null;
  }

  get value() { return dialValue(this.set, this.at); }

  show() {
    return new Promise((resolve) => {
      this._resolve = resolve;
      const ui = this.ui;
      const d = DEPTH.MENU + 10;
      const inner = Math.max(this.label.length * CHAR_W, this.n * CELL - (CELL - CHAR_W), FOOT.length * SMALL_W);
      const w = inner + PAD * 2;
      const x = Math.round((SCREEN_W - w) / 2);
      this.win = new Window(ui, x, BOX_Y, w, BOX_H, { depth: d, prefix: 'win' });
      this.win.open(true);
      if (this.label) this.objs.push(ui.add.text(x + PAD, BOX_Y + 8, this.label, textStyle(COLORS.tip)).setDepth(d + 2));
      const wx = Math.round(x + (w - (this.n * CELL - (CELL - CHAR_W))) / 2);
      this.wheelX = wx;
      this.wheelY = BOX_Y + 32;
      for (let i = 0; i < this.n; i++) this.glyphs.push(ui.add.text(wx + i * CELL, this.wheelY, ' ', textStyle()).setDepth(d + 2));
      // Two small arrows over and under the wheel in hand, three pixel rows each.
      this.arrows = [-1, 1].map((dir) => [1, 3, 5].map((len, row) => ({ dir, len, row, r: ui.add.rectangle(0, 0, len, 1, 0xf8d820, 1).setOrigin(0, 0).setDepth(d + 2) })));
      for (const a of this.arrows.flat()) this.objs.push(a.r);
      this.objs.push(smallText(ui, x + PAD, BOX_Y + BOX_H - 14, FOOT, COLORS.gray).setDepth(d + 2));
      this._draw();
      this.state = 'open';
      if (ui.autoAdvance) this._auto = ui.time.delayedCall(AUTO_MS, () => { this._auto = null; this._close(null); });
    });
  }

  _draw() {
    this.glyphs.forEach((g, i) => {
      const ch = this.chars[this.at[i]];
      // A wheel on its blank shows where it is.
      g.setText(ch === ' ' ? '_' : ch);
      g.setColor(i === this.cursor ? GOLD : ch === ' ' ? COLORS.disabled : COLORS.text);
    });
    const cx = this.wheelX + this.cursor * CELL + 1;
    for (const a of this.arrows.flat()) {
      const y = a.dir < 0 ? this.wheelY - 6 + a.row : this.wheelY + 12 - a.row;
      a.r.setPosition(cx + (5 - a.len) / 2, y);
    }
  }

  onAction(action) {
    if (this.state !== 'open') return;
    if (action === 'left' || action === 'right') {
      this.cursor = (this.cursor + (action === 'left' ? this.n - 1 : 1)) % this.n;
      sfx('cursor');
      this._draw();
    } else if (action === 'up' || action === 'down') {
      const m = this.chars.length;
      this.at[this.cursor] = (this.at[this.cursor] + (action === 'up' ? 1 : m - 1)) % m;
      sfx('cursor');
      this._draw();
    } else if (action === 'confirm') {
      sfx('confirm');
      this._close(this.value);
    } else if (action === 'cancel') {
      sfx('cancel');
      this._close(null);
    }
  }

  /** A scene change or a game over closes it at once, with nothing entered. */
  forceClose() { this._close(null); }

  _close(result) {
    if (this.state === 'closed') return;
    this.state = 'closed';
    if (this._auto) { this._auto.remove(); this._auto = null; }
    for (const g of this.glyphs) g.destroy();
    for (const o of this.objs) o.destroy();
    this.glyphs = [];
    this.objs = [];
    if (this.win) this.win.destroy();
    const r = this._resolve;
    this._resolve = null;
    if (r) r(result);
  }

  debugState() {
    return { type: 'dial', state: this.state, label: this.label, set: this.set, wheels: this.n, cursor: this.cursor, value: this.value, raw: this.at.map((i) => this.chars[i]).join('') };
  }
}
