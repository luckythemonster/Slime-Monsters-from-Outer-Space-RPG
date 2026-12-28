// The roll call (docs/chapters/CH09_DESIGN.md CS9-14 and CS9-15): the command window on the map, being taken away. Every
// press tries the row under the cursor and the row goes gray. After three presses the others go by themselves. It
// stays up while people talk about it. Later it comes back and the rows light from the bottom, and there is no RUN.
import { UI_KEY } from './atlas.js';
import { COLORS, DEPTH, SCREEN_W, sfx, textStyle } from './theme.js';
import Window from './Window.js';

export const ROWS = ['RIFF', 'STRUM', 'ITEM', 'NOISE', 'BAJONKA', 'RUN'];
const BOX = { w: 104, y: 16, rowH: 14, pad: 8 };
/** The strip along the bottom: the tip, then what Lucky says as the rows go. */
const STRIP = { x: 8, y: 184, h: 32 };
const TRIES = 3;
/** The rows a press can reach. The last two go in their own time. */
const REACH = 4;
const GO_MS = 520;
const LIGHT_MS = 170;

export default class RollCall {
  constructor(ui) {
    this.ui = ui;
    this.rows = [];
    this.gray = new Set();
    this.sel = 0;
    this.tries = 0;
    this.said = [];
    this.objs = [];
    this.waiting = null;
  }

  build(ids, gray) {
    this.clear();
    const ui = this.ui;
    const h = BOX.pad * 2 + ids.length * BOX.rowH - 4;
    const x = Math.round((SCREEN_W - BOX.w) / 2);
    const d = DEPTH.WINDOW - 5; // under the dialogue box: they talk with it still up
    this.win = new Window(ui, x, BOX.y, BOX.w, h, { depth: d });
    this.win.open(true);
    this.gray = new Set(gray ? ids : []);
    this.rows = ids.map((id, i) => ({ id, y: BOX.y + BOX.pad + i * BOX.rowH, text: ui.add.text(x + BOX.pad + 12, BOX.y + BOX.pad + i * BOX.rowH, id, textStyle(gray ? COLORS.disabled : COLORS.text)).setDepth(d + 2) }));
    this.cursor = ui.textures.exists(UI_KEY) && ui.textures.get(UI_KEY).has('cursor') ? ui.add.image(0, 0, UI_KEY, 'cursor').setOrigin(0, 0) : ui.add.text(0, 0, '>', textStyle(COLORS.text));
    this.cursor.setDepth(d + 3).setPosition(x + BOX.pad, this.rows[0].y).setVisible(!gray);
    this.strip = new Window(ui, STRIP.x, STRIP.y, SCREEN_W - STRIP.x * 2, STRIP.h, { depth: d });
    if (gray) this.strip.setVisible(false); else this.strip.open(true);
    this.note = ui.add.text(STRIP.x + 12, STRIP.y + 10, '', textStyle(COLORS.tip)).setDepth(d + 2);
    this.objs = [...this.rows.map((r) => r.text), this.cursor, this.note];
  }

  wait(ms) { return new Promise((r) => { this.ui.time.delayedCall(this.ui.autoAdvance ? 20 : ms, r); }); }

  /** The window opens and waits for three presses, then NOISE goes, then BAJONKA. RUN is left for `take()`. */
  async open({ tip = '', line = '' } = {}) {
    this.build(ROWS, false);
    this.words = String(line).split(' ').filter(Boolean);
    this.note.setText(tip);
    if (this.ui.autoAdvance) { for (const id of ROWS.slice(0, TRIES)) this.dim(id); } else await new Promise((resolve) => { this.waiting = resolve; });
    await this.wait(GO_MS);
    this.cursor.setVisible(false);
    for (const { id } of this.rows.slice(0, -1)) if (!this.gray.has(id)) { this.dim(id); await this.wait(GO_MS); }
    this.strip.setVisible(false);
    this.note.setVisible(false);
  }

  dim(id) {
    this.gray.add(id);
    this.rows.find((r) => r.id === id)?.text.setColor(COLORS.disabled);
    sfx('latch');
    // Lucky says the ones they had. One word as each goes.
    const w = this.words && this.words.find((s) => s.replace(/\W/g, '') === id);
    if (w) { this.said.push(w); this.note.setColor(COLORS.text).setText(`Lucky: ${this.said.join(' ')}`); }
  }

  async take(id) { this.dim(id); await this.wait(GO_MS); }

  /** It comes back gray, and lights from the bottom. */
  async relight() {
    this.build(ROWS.filter((r) => r !== 'RUN'), true);
    await this.wait(GO_MS);
    for (const r of [...this.rows].reverse()) { this.gray.delete(r.id); r.text.setColor(COLORS.text); sfx('cursor'); await this.wait(LIGHT_MS); }
    await this.wait(900);
    this.clear();
  }

  onAction(action) {
    if (!this.waiting) return;
    const live = this.rows.slice(0, REACH).map((r, i) => i).filter((i) => !this.gray.has(this.rows[i].id));
    if (action === 'up' || action === 'down') {
      const at = live.indexOf(this.sel);
      this.sel = live[(at + (action === 'down' ? 1 : live.length - 1)) % live.length];
      sfx('cursor');
    } else if (action === 'confirm') {
      this.dim(this.rows[this.sel].id);
      if (++this.tries >= TRIES) { const f = this.waiting; this.waiting = null; f(); return; }
      this.sel = live.find((i) => i > this.sel) ?? live.find((i) => i !== this.sel);
    } else return;
    this.cursor.setY(this.rows[this.sel].y);
  }

  forceClose() { const f = this.waiting; this.waiting = null; if (f) f(); }

  debugState() { return { type: 'rollcall', rows: this.rows.map((r) => r.id), gray: [...this.gray], at: this.rows[this.sel] ? this.rows[this.sel].id : null, waiting: !!this.waiting, said: this.said.join(' ') }; }

  clear() {
    for (const o of this.objs) o.destroy();
    this.objs = [];
    this.rows = [];
    for (const k of ['win', 'strip']) if (this[k]) { this[k].destroy(); this[k] = null; }
  }
}
