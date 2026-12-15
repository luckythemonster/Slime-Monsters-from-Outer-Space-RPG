// The PRACTICE page (docs/chapters/CH02_DESIGN.md "Chops and PRACTICE"): one member at a time, a column per
// branch, a row per tier. A guitar pick is a node: green when owned, white when it can be bought, a padlock when
// it cannot. The top row picks the member with left and right. The window under the grid says what the cursor is on.
//
// The panel is one modal. It resolves when the player backs out, or confirms on a node that is open: the caller
// asks the question (there is no respec), spends the jammy, and opens the panel again where it was.
import Window from './Window.js';
import { CHAR_W, LINE_H, FONT_SIZE, COLORS, DEPTH, SCREEN_W, textStyle, sfx, wrapWords } from './theme.js';
import { UI_KEY } from './atlas.js';
import { grid, jammies } from '../engine/Practice.js';

const X = 8;
const Y = 8;
const W = SCREEN_W - 16;
const H = 124;
const HELP_Y = Y + H + 2;
const HELP_H = 80;
const HELP_COLS = Math.floor((W - 16) / CHAR_W);
const TIER_X = X + 8;          // the tier numbers
const COL_X = X + 32;          // the first branch column
const COL_W = 72;
const HEAD_Y = Y + 36;
const ROW_Y = Y + 52;
const ROW_H = 14;
const SLOT_DX = 24;            // two picks side by side in a cell
const AUTO_MS = 60;
const ICON = { owned: 'node_owned', open: 'node_open', locked: 'node_locked' };

export default class PracticePanel {
  /**
   * @param {import('../scenes/UIScene.js').default} ui
   * @param {object} o
   * @param {object} o.practice practice.json
   * @param {{id: string, chops?: number, nodes?: string[]}[]} o.members the members who have a tree
   * @param {(id: string) => string} o.nameOf
   * @param {number} o.chapter
   * @param {Record<string, any>} [o.flags] the story flags (a branch the story opens reads one)
   * @param {{member?: number, row?: number, col?: number, slot?: number}} [o.sel] where the cursor starts
   */
  constructor(ui, { practice, members, nameOf, chapter, flags = null, sel = {} }) {
    this.ui = ui;
    this.practice = practice;
    this.members = members;
    this.nameOf = nameOf;
    this.chapter = chapter;
    this.flags = flags;
    this.member = Math.max(0, Math.min(members.length - 1, sel.member | 0));
    // row -1 is the member row; rows 0..4 are the tiers.
    this.row = Number.isInteger(sel.row) ? sel.row : -1;
    this.col = sel.col | 0;
    this.slot = sel.slot | 0;
    this.state = 'idle';
    this.objects = [];
    this.gridObjects = [];
    this._resolve = null;
    this._auto = null;
    this.depth = DEPTH.MENU;
  }

  show() {
    return new Promise((resolve) => {
      this._resolve = resolve;
      const ui = this.ui;
      const add = (o) => { this.objects.push(o); return o; };
      this.win = add(new Window(ui, X, Y, W, H, { depth: this.depth }));
      this.win.open(true);
      this.helpWin = add(new Window(ui, X, HELP_Y, W, HELP_H, { depth: this.depth }));
      this.helpWin.open(true);
      add(ui.add.text(X + 8, Y + 8, 'PRACTICE', textStyle(COLORS.pink)).setDepth(this.depth + 2));
      this.chopsText = add(ui.add.text(X + W - 8, Y + 8, '', textStyle(COLORS.yellow)).setOrigin(1, 0).setDepth(this.depth + 2));
      this.nameText = add(ui.add.text(SCREEN_W / 2, Y + 22, '', textStyle(COLORS.text)).setOrigin(0.5, 0).setDepth(this.depth + 2));
      this.helpName = add(ui.add.text(X + 8, HELP_Y + 8, '', textStyle(COLORS.text)).setDepth(this.depth + 2));
      this.helpCost = add(ui.add.text(X + W - 8, HELP_Y + 8, '', textStyle(COLORS.yellow)).setOrigin(1, 0).setDepth(this.depth + 2));
      this.helpText = add(ui.add.text(X + 8, HELP_Y + 8 + LINE_H, '', textStyle(COLORS.text, { lineSpacing: LINE_H - FONT_SIZE - 2 })).setDepth(this.depth + 2));
      this.cursor = ui.textures.exists(UI_KEY) && ui.textures.get(UI_KEY).has('cursor')
        ? add(ui.add.image(0, 0, UI_KEY, 'cursor').setOrigin(0, 0).setDepth(this.depth + 3))
        : add(ui.add.rectangle(0, 0, 6, 6, 0xff5fd2, 1).setOrigin(0, 0).setDepth(this.depth + 3));
      this.build();
      this.state = 'open';
      // Under autoAdvance (tests) a page answers itself: it closes, or it would sit there for ever.
      if (ui.autoAdvance) this._auto = ui.time.delayedCall(AUTO_MS, () => { this._auto = null; if (this.state === 'open') this._done({ type: 'cancel' }); });
    });
  }

  get who() { return this.members[this.member]; }

  /** The cell under the cursor, or null on the member row. */
  cell() {
    if (this.row < 0 || !this.grid) return null;
    const cells = ((this.grid.rows[this.row] || {}).cells || [])[this.col] || [];
    return cells[Math.min(this.slot, cells.length - 1)] || null;
  }

  /** Draw the grid for the member in view. */
  build() {
    for (const o of this.gridObjects) o.destroy();
    this.gridObjects = [];
    const ui = this.ui;
    const add = (o) => { this.gridObjects.push(o); return o; };
    const m = this.who;
    this.grid = grid(this.practice, m, this.chapter, this.flags);
    this.chopsText.setText(`JAMMIES ${m.chops || 0}`);
    this.nameText.setText(this.members.length > 1 ? `< ${this.nameOf(m.id).toUpperCase()} >` : this.nameOf(m.id).toUpperCase());
    this.grid.branches.forEach((b, c) => {
      add(ui.add.text(COL_X + c * COL_W, HEAD_Y, b.name, textStyle(b.closed ? COLORS.disabled : COLORS.tip)).setDepth(this.depth + 2));
    });
    const hasIcons = ui.textures.exists(UI_KEY);
    this.grid.rows.forEach((row, r) => {
      const y = ROW_Y + r * ROW_H;
      add(ui.add.text(TIER_X, y, String(row.tier), textStyle(this.chapter >= row.opens ? COLORS.text : COLORS.disabled)).setDepth(this.depth + 2));
      row.cells.forEach((cells, c) => {
        cells.forEach((cell, s) => {
          const x = COL_X + 10 + c * COL_W + s * SLOT_DX;
          const frame = ICON[cell.state] || ICON.locked;
          if (hasIcons && ui.textures.get(UI_KEY).has(frame)) {
            const img = add(ui.add.image(x, y, UI_KEY, frame).setOrigin(0, 0).setDepth(this.depth + 2));
            // An open node the member cannot pay for yet is drawn dim.
            if (cell.state === 'open' && cell.affordable === false) img.setAlpha(0.5);
          } else {
            add(ui.add.rectangle(x, y, 8, 8, cell.state === 'owned' ? 0x39ff8a : cell.state === 'open' ? 0xf8f8f8 : 0x5c6068, 1).setOrigin(0, 0).setDepth(this.depth + 2));
          }
        });
      });
    });
    this.clamp();
    this.place();
  }

  /** Keep the cursor on a cell that exists. */
  clamp() {
    const rows = this.grid.rows.length;
    const cols = this.grid.branches.length;
    this.row = Math.max(-1, Math.min(rows - 1, this.row));
    this.col = Math.max(0, Math.min(cols - 1, this.col));
    if (this.row >= 0) {
      const cells = this.grid.rows[this.row].cells[this.col] || [];
      this.slot = Math.max(0, Math.min(cells.length - 1, this.slot));
    }
  }

  place() {
    const cell = this.cell();
    if (!cell) {
      const half = Math.ceil((this.nameText.text.length * CHAR_W) / 2);
      this.cursor.setPosition(SCREEN_W / 2 - half - 12, Y + 22);
      const m = this.who;
      const n = (m.nodes || []).length;
      this.helpName.setText(this.nameOf(m.id));
      this.helpCost.setText('');
      this.setHelp(`${n} learned. ${jammies(m.chops || 0)} to spend.${this.members.length > 1 ? ' Left and right change the member.' : ''} A node bought stays bought.`);
      return;
    }
    this.cursor.setPosition(COL_X + this.col * COL_W + this.slot * SLOT_DX, ROW_Y + this.row * ROW_H);
    this.helpName.setText(cell.name);
    const tier = this.grid.rows[this.row];
    let cost = '';
    if (cell.kind === 'node') cost = cell.state === 'owned' ? 'LEARNED' : jammies(tier.cost).toUpperCase();
    this.helpCost.setText(cost);
    const tail = cell.kind === 'node' && cell.state !== 'owned' && !(cell.state === 'open' && cell.affordable) ? ` ${cell.reason}` : '';
    this.setHelp(`${cell.help}${tail}`);
  }

  setHelp(text) {
    this.helpText.setText(wrapWords(text, HELP_COLS, 5).join('\n'));
  }

  move(dr, dc) {
    const before = `${this.member}:${this.row}:${this.col}:${this.slot}`;
    if (dr) {
      this.row += dr;
      const rows = this.grid.rows.length;
      if (this.row < -1) this.row = rows - 1;
      if (this.row > rows - 1) this.row = -1;
    } else if (this.row < 0) {
      // the member row
      if (this.members.length > 1) {
        this.member = (this.member + dc + this.members.length) % this.members.length;
        this.build();
        sfx('cursor');
        return;
      }
    } else {
      // across the picks of the row: slot, then the next branch
      const cells = this.grid.rows[this.row].cells;
      let c = this.col; let s = this.slot + dc;
      if (s < 0) { c = (c - 1 + cells.length) % cells.length; s = (cells[c] || []).length - 1; }
      else if (s >= (cells[c] || []).length) { c = (c + 1) % cells.length; s = 0; }
      this.col = c; this.slot = s;
    }
    this.clamp();
    if (`${this.member}:${this.row}:${this.col}:${this.slot}` !== before) sfx('cursor');
    this.place();
  }

  onAction(action) {
    if (this.state !== 'open') return;
    switch (action) {
      case 'up': this.move(-1, 0); break;
      case 'down': this.move(1, 0); break;
      case 'left': this.move(0, -1); break;
      case 'right': this.move(0, 1); break;
      case 'confirm': {
        const cell = this.cell();
        if (cell && cell.kind === 'node' && cell.state === 'open' && cell.affordable) {
          sfx('confirm');
          this._done({ type: 'node', member: this.who.id, node: cell.id, sel: this.sel() });
        } else if (!cell && this.members.length > 1) {
          this.move(0, 1);
        } else sfx('cancel');
        break;
      }
      case 'cancel': sfx('cancel'); this._done({ type: 'cancel', sel: this.sel() }); break;
      default: break;
    }
  }

  sel() { return { member: this.member, row: this.row, col: this.col, slot: this.slot }; }

  _done(result) {
    if (this.state !== 'open') return;
    this.state = 'closed';
    if (this._auto) { this._auto.remove(false); this._auto = null; }
    for (const o of [...this.gridObjects, ...this.objects]) o.destroy();
    this.gridObjects = []; this.objects = [];
    const r = this._resolve; this._resolve = null;
    if (r) r(result);
  }

  /** Close without an answer (the scene went away). */
  forceClose() { this._done({ type: 'cancel' }); }

  debugState() {
    const cell = this.cell();
    return {
      type: 'practice', state: this.state, member: this.who ? this.who.id : null, chops: this.who ? (this.who.chops || 0) : 0,
      row: this.row, col: this.col, slot: this.slot,
      cell: cell ? { kind: cell.kind, id: cell.id || null, name: cell.name, state: cell.state, affordable: cell.affordable !== false } : null,
      branches: this.grid ? this.grid.branches.map((b) => b.name) : [],
      rows: this.grid ? this.grid.rows.map((r) => r.cells.map((cells) => cells.map((c) => ({ owned: 'x', open: 'o', locked: 'l' }[c.state] || '?')).join('')).join(' ')) : [],
      help: this.helpText ? this.helpText.text : '',
    };
  }
}
