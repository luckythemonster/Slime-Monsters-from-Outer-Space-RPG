// The word bank as a page (docs/chapters/CH07_DESIGN.md "The bank"): fine print on a black form. It opens two ways.
//   read    TERMS on the pause menu: every clause, and under them the one the cursor is on, in full, with what it is
//           worth and where it was read. Confirm or cancel puts it away.
//   shout   at a marked edge on the map: the same list along the foot of the screen, with each clause's length in tiles
//           and what it costs. Confirm says it and resolves with its id; cancel resolves with null.
import Window from './Window.js';
import { DEPTH, COLORS, textStyle, sfx, wrapWords } from './theme.js';
import { UI_KEY } from './atlas.js';
import { smallText, SMALL_W } from './SmallType.js';

const BOX = {
  read: { x: 8, y: 8, w: 240, h: 208, rowY: 30, rows: 10, infoY: 138 },
  shout: { x: 8, y: 132, w: 240, h: 84, rowY: 138, rows: 5, infoY: 192 },
};
const ROW_H = 10;
const TEXT_X = 26;
const RIGHT = 234;
const COLS = 28;
const INFO_COLS = 37;
const AUTO_MS = 60;

export default class TermsPage {
  /**
   * @param {import('../scenes/UIScene.js').default} ui
   * @param {{ mode: 'read'|'shout', rows: object[], breath?: number, max?: number, room?: number, at?: string|null, onHover?: (row: object|null) => void }} opts
   */
  constructor(ui, { mode, rows, breath = 0, max = 0, room = 0, at = null, onHover = null }) {
    this.ui = ui;
    this.mode = mode;
    this.rows = rows;
    this.breath = breath;
    this.max = max;
    this.room = room;
    this.onHover = onHover;
    this.i = Math.max(0, rows.findIndex((r) => r.id === at));
    this.top = 0;
    this.objs = [];
    this.state = 'idle';
    this._auto = null;
    this._resolve = null;
  }

  show() {
    return new Promise((resolve) => {
      this._resolve = resolve;
      const B = BOX[this.mode];
      this.win = new Window(this.ui, B.x, B.y, B.w, B.h, { depth: DEPTH.MENU + 10 });
      this.win.open(true);
      this._draw();
      sfx('page_turn');
      this.state = 'open';
      if (this.ui.autoAdvance) {
        this._auto = this.ui.time.delayedCall(AUTO_MS, () => {
          this._auto = null;
          if (this.state !== 'open') return;
          const r = this.rows.find((q) => !q.disabled);
          this._close(this.mode === 'shout' && r ? r.id : null);
        });
      }
    });
  }

  _put(o) { this.objs.push(o.setDepth(DEPTH.MENU + 12)); return o; }

  _small(x, y, text, color = COLORS.text) { return this._put(smallText(this.ui, x, y, text, color)); }

  _draw() {
    for (const o of this.objs) o.destroy();
    this.objs = [];
    const B = BOX[this.mode];
    const n = this.rows.length;
    this.top = Math.max(0, Math.min(Math.max(this.top, this.i - B.rows + 1), this.i));
    if (this.mode === 'read') {
      this._put(this.ui.add.text(B.x + 10, B.y + 8, 'TERMS', textStyle(COLORS.pink)));
      const pool = `BREATH ${this.breath}/${this.max}`;
      this._small(RIGHT - pool.length * SMALL_W, B.y + 9, pool, COLORS.blue);
    }
    this.rows.slice(this.top, this.top + B.rows).forEach((r, k) => {
      const y = B.rowY + k * ROW_H;
      const on = this.top + k === this.i;
      const ink = r.disabled ? COLORS.disabled : on ? COLORS.pink : COLORS.text;
      this._small(TEXT_X, y, r.text.length > COLS ? `${r.text.slice(0, COLS - 1).trimEnd()}…` : r.text, ink);
      const right = this.mode === 'shout' ? String(r.tiles) : `${r.breath} BR`;
      this._small(RIGHT - right.length * SMALL_W, y, right, ink);
      if (on) this._put(this.ui.add.image(B.x + 6, y, UI_KEY, 'cursor').setOrigin(0, 0));
    });
    if (this.top > 0) this._small(B.x + B.w - 11, B.rowY, '^');
    if (this.top + B.rows < n) this._small(B.x + B.w - 11, B.rowY + (B.rows - 1) * ROW_H, 'v');
    this._info(B);
    if (this.onHover) this.onHover(this.rows[this.i] || null);
  }

  _info(B) {
    const r = this.rows[this.i];
    if (!r) return;
    this._put(this.ui.add.rectangle(B.x + 8, B.infoY - 4, B.w - 16, 1, 0x6cb6ff, 1).setOrigin(0, 0));
    const lines = [];
    if (this.mode === 'read') {
      for (const t of wrapWords(r.text, INFO_COLS)) lines.push([t, COLORS.pink]);
      lines.push([`${r.words} WORDS   ${r.breath} BREATH   POW ${r.pow}   ${r.tiles} LONG`, COLORS.blue]);
      if (r.source) for (const t of wrapWords(r.source, INFO_COLS)) lines.push([t, COLORS.text]);
      if (r.note) for (const t of wrapWords(r.note, INFO_COLS)) lines.push([t, COLORS.beige]);
    } else {
      lines.push([`${r.tiles} LONG   COSTS ${r.breath}   BREATH ${this.breath}/${this.max}`, COLORS.blue]);
      lines.push([r.reason || (r.tiles >= this.room ? 'It reaches the other side.' : 'It is a pier. Walk out on it.'), COLORS.text]);
    }
    lines.forEach(([t, c], k) => this._small(B.x + 10, B.infoY + 1 + k * ROW_H, t, c));
  }

  onAction(action) {
    if (this.state !== 'open') return;
    const n = this.rows.length;
    if ((action === 'up' || action === 'down') && n > 1) {
      this.i = (this.i + (action === 'down' ? 1 : n - 1)) % n;
      sfx('cursor');
      this._draw();
      return;
    }
    if (action === 'cancel') { sfx('cancel'); this._close(null); return; }
    if (action !== 'confirm') return;
    if (this.mode === 'read') { sfx('cancel'); this._close(null); return; }
    const r = this.rows[this.i];
    if (!r || r.disabled) { sfx('cancel'); return; }
    sfx('confirm');
    this._close(r.id);
  }

  _close(value) {
    if (this.state === 'closed') return;
    this.state = 'closed';
    if (this._auto) { this._auto.remove(); this._auto = null; }
    for (const o of this.objs) o.destroy();
    this.objs = [];
    if (this.win) { this.win.destroy(); this.win = null; }
    if (this.onHover) this.onHover(null);
    const r = this._resolve;
    this._resolve = null;
    if (r) r(value);
  }

  forceClose() { this._close(null); }

  debugState() {
    return { type: 'terms', mode: this.mode, state: this.state, at: this.i, room: this.room, breath: this.breath, max: this.max, rows: this.rows.map((r) => ({ id: r.id, tiles: r.tiles, breath: r.breath, disabled: !!r.disabled })) };
  }
}
