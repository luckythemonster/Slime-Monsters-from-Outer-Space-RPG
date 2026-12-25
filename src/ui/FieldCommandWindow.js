// The battle command window in the field (docs/chapters/CH04_DESIGN.md E4-13, CS4-19): one member's six commands,
// drawn in the middle of the screen with no fight under it. The cursor goes to the named command, that command
// grays over 600 ms, and the reason line prints under the window, the way a locked command says why in a fight.
// It takes no input: it holds, then closes. Under autoAdvance it does not hold.
// Chapter 5 gives it back (CH05_DESIGN.md CS5-15, E5-13). `unlock`: the command starts gray with its reason printed, the
// reason is struck through, and the command comes back to white over the same 600 ms. `wait`: then the window stays until
// the player presses that command. The cursor moves and nothing else answers.
import { COMMANDS } from '../engine/battle/BattleModel.js';
import { UI_KEY } from './atlas.js';
import { DEPTH, SCREEN_W, COLORS, textStyle, sfx } from './theme.js';
import Window from './Window.js';

const BOX = { w: 112, h: 56, y: 76, rowH: 16, colW: 54, pad: 8 };
/** The battle window's order: two columns, STRUM RIFF NOISE down the left, ITEM TUNE BAIL down the right. */
const ORDER = [0, 3, 1, 4, 2, 5];
const GRAY_MS = 600;
const HOLD_MS = 1800;

function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}

export default class FieldCommandWindow {
  constructor(ui) {
    this.ui = ui;
    this.objs = [];
    this.win = null;
    this.locked = null;
    this.reason = null;
  }

  show({ lock = 'riff', reason = '', unlock = false, wait = false } = {}) {
    return new Promise((resolve) => {
      const ui = this.ui;
      const x = Math.round((SCREEN_W - BOX.w) / 2);
      const depth = DEPTH.WINDOW + 20;
      this.win = new Window(ui, x, BOX.y, BOX.w, BOX.h, { depth });
      if (typeof this.win.open === 'function') this.win.open();
      let lockedText = null;
      let lockedPos = null;
      this.cells = [];
      ORDER.forEach((ci, i) => {
        const id = COMMANDS[ci];
        const col = i % 2, row = Math.floor(i / 2);
        const tx = x + BOX.pad + 10 + col * BOX.colW, ty = BOX.y + BOX.pad + row * BOX.rowH;
        const t = ui.add.text(tx, ty, id.toUpperCase(), textStyle(COLORS.text)).setDepth(depth + 2);
        this.objs.push(t);
        this.cells.push({ id, x: tx - 10, y: ty });
        if (id === lock) { lockedText = t; lockedPos = { x: tx - 10, y: ty }; }
      });
      if (lockedPos) {
        const cur = ui.textures.exists(UI_KEY) && ui.textures.get(UI_KEY).has('cursor')
          ? ui.add.image(lockedPos.x, lockedPos.y, UI_KEY, 'cursor').setOrigin(0, 0)
          : ui.add.text(lockedPos.x, lockedPos.y, '>', textStyle(COLORS.text));
        cur.setDepth(depth + 3);
        this.cursor = cur;
        this.sel = this.cells.findIndex((c) => c.id === lock);
        this.objs.push(cur);
        sfx('cursor');
      }
      this.locked = lock;
      this.want = lock;
      const finish = () => {
        for (const o of this.objs) o.destroy();
        this.objs = [];
        if (this.win) { this.win.destroy(); this.win = null; }
        this.waiting = null;
        resolve();
      };
      if (unlock) { this.unlock({ lockedText, reason, wait, depth, finish }); return; }
      const printReason = () => {
        if (lockedText) lockedText.setColor(COLORS.disabled);
        this.reason = reason;
        if (reason) {
          const r = ui.add.text(SCREEN_W / 2, BOX.y + BOX.h + 4, reason, textStyle(COLORS.tip)).setOrigin(0.5, 0).setDepth(depth + 2);
          this.objs.push(r);
        }
        ui.time.delayedCall(ui.autoAdvance ? 60 : HOLD_MS, finish);
      };
      if (ui.autoAdvance || !lockedText) { printReason(); return; }
      ui.tweens.addCounter({
        from: 0, to: 1, duration: GRAY_MS,
        onUpdate: (tw) => lockedText.setColor(mix(COLORS.text, COLORS.disabled, tw.getValue())),
        onComplete: printReason,
      });
    });
  }

  /** The reason is struck through, the command comes back, and the window waits for it to be pressed. */
  unlock({ lockedText, reason, wait, depth, finish }) {
    const ui = this.ui;
    this.reason = reason;
    if (lockedText) lockedText.setColor(COLORS.disabled);
    const line = ui.add.text(SCREEN_W / 2, BOX.y + BOX.h + 4, reason, textStyle(COLORS.tip)).setOrigin(0.5, 0).setDepth(depth + 2);
    const strike = ui.add.rectangle(Math.round(SCREEN_W / 2 - line.width / 2) - 2, BOX.y + BOX.h + 7, 0, 2, 0xff5fd2, 1).setOrigin(0, 0).setDepth(depth + 3);
    this.objs.push(line, strike);
    const open = () => {
      if (lockedText) lockedText.setColor(COLORS.text);
      this.locked = null;
      if (!wait) { ui.time.delayedCall(ui.autoAdvance ? 60 : HOLD_MS, finish); return; }
      if (ui.autoAdvance) { ui.time.delayedCall(60, finish); return; }
      this.waiting = finish;
    };
    if (ui.autoAdvance) { strike.width = line.width + 4; open(); return; }
    ui.time.delayedCall(GRAY_MS, () => ui.tweens.addCounter({
      from: 0, to: 1, duration: 300,
      onUpdate: (tw) => { strike.width = Math.round((line.width + 4) * tw.getValue()); },
      onComplete: () => ui.tweens.addCounter({
        from: 0, to: 1, duration: GRAY_MS,
        onUpdate: (tw) => { if (lockedText) lockedText.setColor(mix(COLORS.disabled, COLORS.text, tw.getValue())); },
        onComplete: open,
      }),
    }));
  }

  /** It takes no input, except while it waits for its command. */
  onAction(action) {
    if (!this.waiting || !this.cursor) return;
    const n = this.cells.length;
    if (action === 'left' || action === 'right') this.sel = this.sel % 2 ? this.sel - 1 : this.sel + 1;
    else if (action === 'up' || action === 'down') this.sel = (this.sel + (action === 'down' ? 2 : n - 2)) % n;
    else if (action === 'confirm') {
      if (this.cells[this.sel].id !== this.want) return;
      const f = this.waiting;
      this.waiting = null;
      f();
      return;
    } else return;
    this.cursor.setPosition(this.cells[this.sel].x, this.cells[this.sel].y);
  }

  debugState() { return { type: 'commandWindow', locked: this.locked, reason: this.reason, waiting: !!this.waiting, at: this.cells && this.sel >= 0 && this.cells[this.sel] ? this.cells[this.sel].id : null, want: this.want }; }
}
