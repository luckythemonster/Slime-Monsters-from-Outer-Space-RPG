// Cursor-driven list menu: a Window with items laid out in 1..N columns, the atlas `cursor` hand
// pointing at the selection, disabled items drawn gray and skipped by the cursor, and an optional
// hint window below. Resolves the chosen index, or cancelIndex / -1 on cancel when cancelable.
//
// The pause menu and the debug menu are built from it with a few more options (docs/ARCHITECTURE.md section 12.2):
// `memory` (the cursor comes back to the row it left), `rows` (a list longer than its window scrolls), `keep` (a list
// stays on screen under the one it opened), `pin` (the first rows stay put while the rest scroll), `title`, `hintBox`, `note`, `sides`,
// `onMove` and `bare` (only the cursor is drawn: the rows are already on screen, in a pane).
//
// A list always fits on the screen. One that is too tall for it, with its hint, shows as many rows as there is room for
// and scrolls, with nothing asked for (`_fit`).
import Window from './Window.js';
import { CHAR_W, LINE_H, FONT_SIZE, COLORS, DEPTH, SCREEN_W, SCREEN_H, SIDE, textStyle, sfx, wrapWords } from './theme.js';
import { UI_KEY } from './atlas.js';
import { smallText, smallPitch, SMALL_LINE_H } from './SmallType.js';

const PAD = 8;
const CURSOR_W = 10; // 8 px hand + 2 px gap
const COL_GAP = 8;
const TEXT_DY = 2; // glyph tops sit 2 px below each 12 px row's top
const HINT_H = 24;
const HINT_MAX_ROWS = 3; // 84 characters at full width: the longest item description is 62
const AUTO_MS = 60;
const TITLE_H = 14;
const EDGE = 4; // the closest a list that had to be made to fit comes to the top or the bottom of the screen

/** The price pips: 3x6 px each, 5 px apart, 8 px clear of the longest label. */
export const PIP = { w: 3, h: 6, pitch: 5, gap: 8, color: 0x39ff8a };

export default class ListMenu {
  /**
   * @param {import('../scenes/UIScene.js').default} ui
   * @param {(string|{label:string,disabled?:boolean,hint?:string}|{text:string})[]} items
   *   an item may also carry `value` (drawn flush right, `valueColor`), `id` (what `memory` remembers it by) and
   *   `group` (left and right jump from group to group in a list that scrolls)
   * @param {{x?:number,y?:number,width?:number,columns?:number,cancelable?:boolean,cancelIndex?:number,selected?:number,anchor?:'center'|'bottom-right',
   *   height?:number,rows?:number,pin?:number,title?:string,tag?:string,memory?:{id?:any,index?:number,top?:number},keep?:string,instant?:boolean,
   *   hintBox?:{x:number,y:number,w:number,h:number},note?:string,sides?:boolean,onMove?:(index:number)=>void,depth?:number,bare?:boolean}} [opts]
   */
  constructor(ui, items, opts = {}) {
    this.ui = ui;
    this.items = (items || []).map((it) =>
      typeof it === 'string' || typeof it === 'number'
        ? { label: String(it), disabled: false, hint: null }
        : { label: String(it?.label ?? it?.text ?? ''), disabled: !!it?.disabled, hint: it?.hint ? String(it.hint) : null, loud: Math.max(0, it?.loud | 0),
          // `gray`: drawn like a disabled row, but the cursor stops on it. `onStop` runs when it does.
          // `struck`: its hint has a line through it.
          gray: !!it?.gray, struck: !!it?.struck, value: it?.value === undefined || it?.value === null ? '' : String(it.value), valueColor: it?.valueColor || null, id: it?.id, group: it?.group ?? null, onStop: typeof it?.onStop === 'function' ? it.onStop : null },
    );
    if (this.items.length === 0) this.items.push({ label: '', disabled: false, hint: null });
    this.cols = Math.max(1, (opts.columns | 0) || 1);
    this.rows = Math.ceil(this.items.length / this.cols);
    this.cancelable = opts.cancelable !== false;
    this.cancelIndex = Number.isInteger(opts.cancelIndex) ? opts.cancelIndex : -1;
    this.depth = opts.depth ?? DEPTH.MENU;
    this.title = opts.title || '';
    this.tag = opts.tag || '';
    this.memory = opts.memory || null;
    this.keep = opts.keep || null;
    this.instant = !!opts.instant;
    this.note = opts.note || '';
    this.sides = !!opts.sides;
    this.bare = !!opts.bare;
    this.onMove = typeof opts.onMove === 'function' ? opts.onMove : null;
    // Rows on screen at once. Without `rows` the window is as tall as the list.
    this.visible = Math.max(1, Math.min(this.rows, (opts.rows | 0) || this.rows));
    this.top = 0;
    const maxLen = Math.max(1, ...this.items.map((i) => i.label.length + (i.value ? i.value.length + 1 : 0)));
    // What an option costs in letters (`loud`), drawn as lit pips in a column of their own.
    this.maxLen = maxLen;
    this.maxLoud = Math.max(0, ...this.items.map((i) => i.loud || 0));
    this.cellW = CURSOR_W + maxLen * CHAR_W + (this.maxLoud ? PIP.gap + this.maxLoud * PIP.pitch - 1 : 0);
    this.w = Math.max(16, Math.round(opts.width ?? PAD * 2 + this.cols * this.cellW + (this.cols - 1) * COL_GAP));
    this.headH = this.title ? TITLE_H : 0;
    this.rowH = Number.isFinite(opts.rowH) ? opts.rowH : LINE_H; // a list with one row too many can sit a pixel tighter
    this.hasHints = this.items.some((i) => i.hint);
    this.hintBox = opts.hintBox || null;
    const fitted = opts.height === undefined && this._fit(opts);
    this.scrolls = this.visible < this.rows;
    this.pin = this.scrolls && this.cols === 1 ? Math.max(0, Math.min(this.visible - 1, opts.pin | 0)) : 0;
    // Room for the marks beside the rows. A list that only scrolls because it had to is made wider for them instead.
    this.gutter = this.scrolls ? 10 : 0;
    if (fitted && opts.width === undefined) { this.gutter = 0; this.w = Math.min(SCREEN_W - 16, this.w + 10); }
    this.h = Math.round(opts.height ?? this._tall(this.visible));
    if (Number.isFinite(opts.x)) this.x = Math.round(opts.x);
    else if (opts.anchor === 'bottom-right') this.x = SCREEN_W - 8 - this.w;
    else this.x = Math.round((SCREEN_W - this.w) / 2);
    this.x = Math.max(8, Math.min(this.x, SCREEN_W - 8 - this.w)); // keep the window inside the 8 px screen margin
    if (Number.isFinite(opts.y)) this.y = Math.round(opts.y);
    else if (opts.anchor === 'bottom-right') this.y = SCREEN_H - 8 - this.h;
    else this.y = Math.round((SCREEN_H - this.h) / 2);
    if (fitted) this.y = Math.max(EDGE, Math.min(this.y, SCREEN_H - EDGE - this.h));
    this.selected = this._firstEnabled(this._startAt(opts.selected));
    if (this.memory && Number.isInteger(this.memory.top)) this.top = this.memory.top;
    this._scroll();
    this.state = 'idle';
    this.win = null;
    this.hintWin = null;
    this.hintText = null;
    this.cursor = null;
    this.labels = [];
    this.values = [];
    this.pips = [];
    this.chrome = [];
    this._resolve = null;
    this._auto = null;
  }

  /** How tall the window is with `n` rows in it. */
  _tall(n) { return PAD * 2 + this.headH + n * this.rowH - 2; }

  /** The hint window: at least as wide as the list, grown to the longest hint, three rows at the most. */
  _hintSize() {
    const maxHint = Math.max(...this.items.map((i) => (i.hint || '').length));
    const w = Math.min(SCREEN_W - 16, Math.max(this.w, maxHint * CHAR_W + PAD * 2));
    const cols = Math.max(1, Math.floor((w - PAD * 2) / CHAR_W));
    const rows = Math.min(HINT_MAX_ROWS, Math.max(1, ...this.items.map((i) => wrapWords(i.hint || '', cols).length)));
    return { w, h: HINT_H + (rows - 1) * LINE_H, cols, rows };
  }

  /**
   * Take rows out of the window until it and its hint are both on the screen: the hint under the list or over it,
   * whichever leaves more rows. True when it had to.
   */
  _fit(opts) {
    const hint = this.hasHints && !this.hintBox ? this._hintSize().h : 0;
    const y = Number.isFinite(opts.y) ? Math.round(opts.y) : null;
    const corner = opts.anchor === 'bottom-right';
    const h = this._tall(this.visible);
    const at = y ?? (corner ? SCREEN_H - 8 - h : Math.round((SCREEN_H - h) / 2));
    if (at >= 0 && at + h <= SCREEN_H && (at + h + hint <= SCREEN_H || at - hint >= 0)) return false;
    const rowsIn = (px) => Math.floor((px - this._tall(0)) / this.rowH);
    let room;
    if (y === null) room = rowsIn(corner ? SCREEN_H - 8 - EDGE - hint : SCREEN_H - 2 * (EDGE + hint));
    else room = Math.max(rowsIn(SCREEN_H - EDGE - y - hint), y - hint >= 0 ? rowsIn(SCREEN_H - EDGE - y) : 0);
    this.visible = Math.max(1, Math.min(this.visible, room));
    return true;
  }

  /** The row the cursor starts on: the one `memory` left it on (by id, else the same place in the list), else `selected`. */
  _startAt(selected) {
    const m = this.memory;
    if (m && m.id !== undefined) {
      const i = this.items.findIndex((it) => it.id === m.id);
      if (i >= 0) return i;
    }
    if (m && Number.isInteger(m.index)) return Math.max(0, Math.min(this.items.length - 1, m.index));
    return Number.isInteger(selected) ? selected : 0;
  }

  _remember() {
    if (!this.memory) return;
    this.memory.id = this.items[this.selected].id;
    this.memory.index = this.selected;
    this.memory.top = this.top;
  }

  /** Bring the cursor's row into the window. A row above or below it stays in sight. True when the window moved. */
  _scroll() {
    const before = this.top;
    const r = Math.floor(this.selected / this.cols);
    const edge = this.visible - this.pin > 2 ? 1 : 0;
    if (r - edge < this.top + this.pin) this.top = r - edge - this.pin;
    if (r + edge > this.top + this.visible - 1) this.top = r + edge - this.visible + 1;
    this.top = Math.max(0, Math.min(this.rows - this.visible, this.top));
    return this.top !== before;
  }

  _firstEnabled(start, gray = true) {
    const n = this.items.length;
    start = ((start % n) + n) % n;
    for (let k = 0; k < n; k++) {
      const i = (start + k) % n;
      if (!this.items[i].disabled && (gray || !this.items[i].gray)) return i;
    }
    return start; // everything disabled: leave the cursor where it is
  }

  show() {
    return new Promise((resolve) => {
      this._resolve = resolve;
      this.state = 'opening';
      this._open();
    });
  }

  async _open() {
    const ui = this.ui;
    this.win = new Window(ui, this.x, this.y, this.w, this.h, { depth: this.depth });
    await this.win.open(ui.textInstant || this.instant);
    if (this.state !== 'opening') return;
    if (this.bare) this.win.setVisible(false);
    // The list this one replaces (the same page, opened again) goes away now, not a frame before.
    if (this.keep) ui.releaseKept(this.keep);
    const colW = this.cols > 1 ? Math.floor((this.w - PAD * 2 - (this.cols - 1) * COL_GAP) / this.cols) : this.w - PAD * 2;
    this.colW = colW;
    this._drawChrome();
    this._drawRows();
    this.cursor = ui.add.image(0, 0, UI_KEY, 'cursor').setOrigin(0, 0).setDepth(this.depth + 3);
    if (this.hintBox) {
      const b = this.hintBox;
      this.hint = { ...b, cols: Math.floor((b.w - PAD * 2) / CHAR_W), rows: Math.max(1, Math.floor((b.h - PAD * 2 + 4) / LINE_H)) };
    } else if (this.hasHints) {
      // Under the list, or over it when there is no room under it, inside the 8 px screen margin.
      const { w: hw, h: hh, cols, rows } = this._hintSize();
      const hx = Math.max(8, Math.min(this.x, SCREEN_W - 8 - hw));
      let hy = this.y + this.h;
      if (hy + hh > SCREEN_H) hy = this.y - hh;
      this.hint = { x: hx, y: hy, w: hw, h: hh, cols, rows };
    }
    if (this.hint) {
      this.hintWin = new Window(ui, this.hint.x, this.hint.y, this.hint.w, this.hint.h, { depth: this.depth });
      await this.hintWin.open(true);
      this.hintText = ui.add.text(this.hint.x + PAD, this.hint.y + PAD, '', textStyle(COLORS.text, { lineSpacing: LINE_H - FONT_SIZE - 2 })).setDepth(this.depth + 2);
    }
    this._placeCursor();
    this.state = 'open';
    if (ui.autoAdvance) {
      this._auto = ui.time.delayedCall(AUTO_MS, () => {
        this._auto = null;
        if (this.state === 'open') this._choose(this._firstEnabled(ui.chooseIndex | 0, false));
      });
    }
  }

  /** The title line, its rule, and the marks that say there is more above and below. */
  _drawChrome() {
    const ui = this.ui;
    const add = (o) => { this.chrome.push(o); return o; };
    const right = this.x + this.w - PAD;
    if (this.title) {
      add(ui.add.text(this.x + PAD, this.y + PAD, this.title, textStyle(COLORS.pink)).setDepth(this.depth + 2));
      add(ui.add.rectangle(this.x + PAD, this.y + PAD + 10, this.w - PAD * 2, 1, 0x5c6068, 1).setOrigin(0, 0).setDepth(this.depth + 2));
      this.tagText = add(smallText(ui, right, this.y + PAD, '', COLORS.tip).setDepth(this.depth + 2));
    }
    if (this.scrolls) {
      const mark = (y, flip) => add(ui.add.image(this.gutter ? right - 6 : right - 4, y, UI_KEY, 'arrow_more').setOrigin(0, 0).setFlipY(flip).setDepth(this.depth + 3));
      this.upMark = mark(this._rowY(this.pin) + TEXT_DY, true);
      this.downMark = mark(this._rowY(this.visible - 1) + TEXT_DY, false);
    }
  }

  _rowY(r) { return this.y + PAD + this.headH + r * this.rowH; }

  /** Draw the rows in the window. Only these exist: a list of two hundred is as cheap as a list of ten. */
  _drawRows() {
    const ui = this.ui;
    for (const o of [...this.labels, ...this.values, ...this.pips]) o.destroy();
    this.labels = []; this.values = []; this.pips = [];
    const { gutter } = this;
    const last = Math.min(this.items.length, (this.top + this.visible) * this.cols);
    // `top` counts from the row under the pinned ones: those are drawn first, where they always are.
    const from = (this.top + this.pin) * this.cols;
    for (let k = from - this.pin; k < last; k++) {
      const pinned = k < from;
      const i = pinned ? k - from + this.pin : k;
      const it = this.items[i];
      const lx = this.x + PAD + (i % this.cols) * (this.colW + COL_GAP) + CURSOR_W;
      const ly = this._rowY(pinned ? i : Math.floor(i / this.cols) - this.top) + TEXT_DY;
      const off = it.disabled || it.gray;
      it.cut = false;
      let label = it.label;
      // Only a list with values or a gutter for its marks cuts a name: every other caller sizes its own rows.
      if (!pinned && (it.value || gutter)) {
        const room = Math.floor((this.colW - CURSOR_W - gutter) / CHAR_W) - (it.value ? it.value.length + 1 : 0);
        if (label.length > room) { label = `${label.slice(0, Math.max(1, room - 1)).trimEnd()}…`; it.cut = true; }
      }
      this.labels.push(ui.add.text(lx, ly, label, textStyle(off ? COLORS.disabled : COLORS.text)).setDepth(this.depth + 2));
      if (it.value) {
        const vx = lx - CURSOR_W + this.colW - gutter - it.value.length * CHAR_W;
        this.values.push(ui.add.text(vx, ly, it.value, textStyle(off ? COLORS.disabled : it.valueColor || COLORS.tip)).setDepth(this.depth + 2));
      }
      for (let n = 0; n < (it.loud || 0); n++) {
        this.pips.push(ui.add.rectangle(lx + this.maxLen * CHAR_W + PIP.gap + n * PIP.pitch, ly + 1, PIP.w, PIP.h, PIP.color, 1).setOrigin(0, 0).setDepth(this.depth + 2));
      }
    }
    if (this.bare) for (const o of [...this.labels, ...this.values, ...this.pips]) o.setVisible(false);
    if (this.upMark) this.upMark.setVisible(this.top > 0);
    if (this.downMark) this.downMark.setVisible(this.top + this.visible < this.rows);
  }

  _drawTag() {
    if (!this.tagText) return;
    const it = this.items[this.selected];
    const tag = [this.tag || it.group || '', this.scrolls ? `${this.selected + 1}/${this.items.length}` : ''].filter(Boolean).join('  ');
    this.tagText.setText(tag);
    this.tagText.setPosition(this.x + this.w - PAD - tag.length * smallPitch(this.ui), this.y + PAD);
  }

  _placeCursor() {
    if (!this.cursor) return;
    if (this._scroll()) this._drawRows();
    this._remember();
    this._drawTag();
    const i = this.selected;
    const c = i % this.cols;
    const r = Math.floor(i / this.cols);
    this.cursor.setPosition(this.x + PAD + c * (this.colW + COL_GAP), this._rowY(r - this.top) + TEXT_DY);
    if (this.items[i].onStop) this.items[i].onStop();
    if (this.onMove) this.onMove(i);
    if (this.hintText) {
      // `note` is what just happened ("Lucky: +30 HP"). It holds the hint window until the cursor moves.
      const hint = this.note || `${this.items[i].cut ? `${this.items[i].label}. ` : ''}${this.items[i].hint || ''}`;
      this.hintText.setColor(this.note ? COLORS.green : COLORS.text);
      this._setHint(hint);
      this._strikeHint(this.items[i].struck && !this.note ? hint : '');
      // A row with nothing to add has no box: an empty one reads as a question that did not load.
      if (!this.hintBox && this.hintWin) this.hintWin.setVisible(!!hint);
    }
  }

  /** The words in the hint window. A hint with more rows than the window has is set in small type, so no word is lost. */
  _setHint(hint) {
    const { cols, rows, x, y, w, h } = this.hint;
    this.hintSmall?.destroy();
    this.hintSmall = null;
    const lines = wrapWords(hint, cols);
    const fits = lines.length <= rows;
    this.hintText.setText(lines.join('\n')).setVisible(fits);
    if (fits) return;
    const small = wrapWords(hint, Math.floor((w - PAD * 2) / smallPitch(this.ui)), Math.floor((h - PAD) / SMALL_LINE_H));
    const top = y + Math.floor((h - small.length * SMALL_LINE_H) / 2) + 1;
    this.hintSmall = smallText(this.ui, x + PAD, top, small.join('\n'), this.note ? COLORS.green : COLORS.text).setDepth(this.depth + 2);
  }

  /** Move along rows (dr) or columns (dc), wrapping and skipping disabled items. */
  _move(dr, dc) {
    const n = this.items.length;
    if (n < 2) return;
    let c = this.selected % this.cols;
    let r = Math.floor(this.selected / this.cols);
    let idx = this.selected;
    for (let k = 0; k < this.rows * this.cols; k++) {
      if (dr) {
        r = (r + dr + this.rows) % this.rows;
      } else {
        c = (c + dc + this.cols) % this.cols;
      }
      idx = r * this.cols + c;
      if (idx < n && !this.items[idx].disabled) break;
      idx = -1;
    }
    if (idx >= 0) this._goto(idx);
  }

  _goto(idx) {
    if (idx === this.selected) return;
    this.selected = idx;
    this.note = '';
    sfx('cursor');
    this._placeCursor();
  }

  /** Left and right in a long list: to the next group when the rows have groups, else a window at a time. */
  _jump(dir) {
    const n = this.items.length;
    const grouped = this.items.some((it) => it.group);
    let to;
    if (grouped) {
      const starts = this.items.map((_, i) => i).filter((i) => i === 0 || this.items[i].group !== this.items[i - 1].group);
      const cur = starts.filter((i) => i <= this.selected).length - 1;
      // Left goes to the top of this group first, then to the one before it.
      to = dir < 0 && this.selected !== starts[cur] ? starts[cur] : starts[(cur + dir + starts.length) % starts.length];
    } else to = Math.max(0, Math.min(n - 1, this.selected + dir * this.visible));
    to = this._firstEnabled(to);
    if (to === this.selected) return;
    // A group opens at the top of the window.
    if (grouped) { this.top = Math.min(to, this.rows - this.visible); this._drawRows(); }
    this._goto(to);
  }

  _side(dir) {
    if (this.cols > 1) this._move(0, dir);
    else if (this.sides) { sfx('cursor'); this._choose(dir < 0 ? SIDE.LEFT : SIDE.RIGHT); }
    else if (this.scrolls) this._jump(dir);
  }

  onAction(action) {
    if (this.state !== 'open') return;
    switch (action) {
      case 'up': this._move(-1, 0); break;
      case 'down': this._move(1, 0); break;
      case 'left': this._side(-1); break;
      case 'right': this._side(1); break;
      case 'confirm':
        if (this.items[this.selected].disabled || this.items[this.selected].gray) {
          sfx('cancel');
        } else {
          sfx('confirm');
          this._choose(this.selected);
        }
        break;
      case 'cancel':
        if (this.cancelable) {
          sfx('cancel');
          this._choose(this.cancelIndex);
        }
        break;
      default: break;
    }
  }

  async _choose(index) {
    if (this.state !== 'open') return;
    this.state = 'closing';
    this.result = index;
    // A kept list stays where it is, its cursor dimmed, until the page is opened again or let go.
    if (this.keep && index !== this.cancelIndex) {
      if (this._auto) { this._auto.remove(); this._auto = null; }
      if (this.cursor) this.cursor.setAlpha(0.5);
      this.ui.keepWidget(this.keep, this);
      this._finish(index);
      return;
    }
    this._destroyContents();
    if (this.win) {
      await this.win.close(this.ui.textInstant || this.instant);
      this.win.destroy();
      this.win = null;
    }
    this._finish(index);
  }

  _destroyContents() {
    if (this._auto) {
      this._auto.remove();
      this._auto = null;
    }
    for (const l of this.labels) l.destroy();
    for (const o of [...this.values, ...this.pips, ...this.chrome]) o.destroy();
    this.labels = [];
    this.values = [];
    this.pips = [];
    this.chrome = [];
    this.tagText = this.upMark = this.downMark = null;
    this.cursor?.destroy();
    this.cursor = null;
    this.hintStrike?.destroy();
    this.hintStrike = null;
    this.hintSmall?.destroy();
    this.hintSmall = null;
    this.hintText?.destroy();
    this.hintText = null;
    this.hintWin?.destroy();
    this.hintWin = null;
  }

  /** A line through the hint: somebody has crossed it out. One row is all it is ever used on. */
  _strikeHint(text) {
    this.hintStrike?.destroy();
    this.hintStrike = text ? this.ui.add.rectangle(this.hint.x + PAD - 2, this.hint.y + PAD + 3, text.length * CHAR_W + 3, 1, 0xf05050, 1).setOrigin(0, 0).setDepth(this.depth + 3) : null;
  }

  /** Change the value of one row where it stands: a kept list whose numbers move under the list it opened. */
  setValue(id, value) {
    const it = this.items.find((x) => x.id === id);
    if (!it || !this.win) return;
    it.value = String(value);
    this._drawRows();
  }

  /** Take a kept list off the screen. */
  release() {
    this._destroyContents();
    this.win?.destroy();
    this.win = null;
  }

  forceClose() {
    if (this.state === 'closed') return;
    this.state = 'closing';
    this._destroyContents();
    this.win?.destroy();
    this.win = null;
    this._finish(this.cancelable ? this.cancelIndex : -1);
  }

  _finish(value) {
    this.state = 'closed';
    const r = this._resolve;
    this._resolve = null;
    if (r) r(value);
  }

  debugState() {
    return { type: 'menu', state: this.state, selected: this.selected, items: this.items.length, labels: this.items.map((i) => (i.value ? `${i.label} ${i.value}` : i.label)), title: this.title, note: this.note, top: this.top, visible: this.visible, loud: this.items.map((i) => i.loud || 0), x: this.x, y: this.y, w: this.w, h: this.h };
  }
}
