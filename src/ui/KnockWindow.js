// The knock (docs/MANUAL_SECRETS_DESIGN.md E-2): a bar of plain steps over a box, slow, with no marks on it. The
// live step is white and runs on the frame clock. Confirm knocks. A bar nobody knocks in goes round again. The first
// bar that has a knock in it is the answer: when it ends the window closes, with `true` when the knocks fell on the
// wanted steps and on no others, and `false` for anything else. Cancel leaves with null, and so does autoAdvance.
// TIMING WIDE widens how far from a step a knock may land. TIMING AUTO is as wide, and knocks for nobody.
import { services } from '../engine/services.js';
import { DEPTH, COLORS, sfx } from './theme.js';
import { smallText } from './SmallType.js';
import Window from './Window.js';
import { KNOCK_STEP_MS, KNOCK_WINDOW, knockAt, knockMatches } from '../engine/Secrets.js';

const BOX = { x: 8, y: 104, w: 240, h: 60 };
const PIP = { y: 122, w: 8, h: 12, gap: 4 };
const COLOR = { off: 0x5c6068, live: 0xf8f8f8, hit: 0xf8d820 };
const AUTO_MS = 60;
const SETTLE_MS = 160;

export default class KnockWindow {
  /**
   * @param {import('../scenes/UIScene.js').default} ui
   * @param {{ steps?: number, want?: number[], stepMs?: number, sfx?: string }} opts
   */
  constructor(ui, { steps = 13, want = [], stepMs = KNOCK_STEP_MS, sfx: sound = 'door' } = {}) {
    this.ui = ui;
    this.steps = Math.max(2, Math.floor(Number(steps)) || 13);
    this.want = (Array.isArray(want) ? want : []).map(Number);
    this.stepMs = stepMs > 0 ? stepMs : KNOCK_STEP_MS;
    this.sound = sound;
    this.bars = new Map(); // bar -> the steps knocked in it (0: a knock between steps)
    this.pips = [];
    this.objs = [];
    this.state = 'idle';
    this._resolve = null;
    this._tick = null;
    this._timer = null;
  }

  get window() {
    const mode = (services.settings && services.settings.timing) || 'normal';
    return KNOCK_WINDOW[mode] ?? KNOCK_WINDOW.normal;
  }

  now() { return this.ui.time.now - this.origin; }

  show() {
    return new Promise((resolve) => {
      this._resolve = resolve;
      const ui = this.ui;
      const d = DEPTH.MENU + 5;
      this.win = new Window(ui, BOX.x, BOX.y, BOX.w, BOX.h, { depth: d, prefix: 'win' });
      this.win.open(true);
      const total = this.steps * PIP.w + (this.steps - 1) * PIP.gap;
      const x0 = Math.round(BOX.x + (BOX.w - total) / 2);
      for (let i = 0; i < this.steps; i++) this.pips.push(ui.add.rectangle(x0 + i * (PIP.w + PIP.gap), PIP.y, PIP.w, PIP.h, COLOR.off, 1).setOrigin(0, 0).setDepth(d + 2));
      this.objs.push(smallText(ui, BOX.x + 10, BOX.y + BOX.h - 16, 'Z KNOCK   X LEAVE IT', COLORS.gray).setDepth(d + 2));
      this.origin = ui.time.now;
      this.state = 'open';
      if (ui.autoAdvance) { this._timer = ui.time.delayedCall(AUTO_MS, () => this._close(null)); return; }
      this._tick = ui.time.addEvent({ delay: 16, loop: true, callback: () => this.update() });
    });
  }

  /** The first bar with a knock in it, or -1. */
  firstBar() {
    let b = -1;
    for (const k of this.bars.keys()) if (b < 0 || k < b) b = k;
    return b;
  }

  update() {
    if (this.state !== 'open') return;
    const t = this.now();
    const barMs = this.stepMs * this.steps;
    const bar = Math.floor(t / barMs);
    const live = Math.floor((t % barMs) / this.stepMs);
    const hit = this.bars.get(bar) || [];
    this.pips.forEach((p, i) => p.setFillStyle(hit.includes(i + 1) ? COLOR.hit : i === live ? COLOR.live : COLOR.off, 1));
    // The answer: the first bar that was knocked in, once nothing more can land in it.
    const first = this.firstBar();
    if (first >= 0 && t >= first * barMs + (this.steps - 0.5) * this.stepMs) this._answer(first);
  }

  _answer(bar) {
    if (this.state !== 'open') return;
    this.state = 'answered';
    const result = knockMatches(this.bars.get(bar), this.want);
    this.result = result;
    if (this._tick) { this._tick.remove(); this._tick = null; }
    for (const p of this.pips) p.setFillStyle(COLOR.off, 1);
    this._timer = this.ui.time.delayedCall(SETTLE_MS, () => this._close(result));
  }

  onAction(action) {
    if (this.state !== 'open') return;
    if (action === 'cancel') { sfx('cancel'); this._close(null); return; }
    if (action !== 'confirm') return;
    const at = knockAt(this.now(), { steps: this.steps, stepMs: this.stepMs, window: this.window });
    const list = this.bars.get(at.bar) || [];
    // The same step twice is one knock too many.
    list.push(list.includes(at.step) ? 0 : at.step);
    this.bars.set(at.bar, list);
    sfx(this.sound);
  }

  /** What a test reads: where the bar is, and what has been knocked in the bar that counts. */
  debugState() {
    const t = this.state === 'open' ? this.now() : 0;
    const barMs = this.stepMs * this.steps;
    const first = this.firstBar();
    return {
      type: 'knock', state: this.state, steps: this.steps, stepMs: this.stepMs, window: this.window,
      t, bar: Math.floor(t / barMs), step: Math.floor((t % barMs) / this.stepMs) + 1,
      knocks: first >= 0 ? [...this.bars.get(first)] : [], result: this.result ?? null,
    };
  }

  /** A scene change or a game over closes it at once, like every other modal (UIScene.closeAll). */
  forceClose() { this._close(null); }

  _close(result) {
    if (this.state === 'closed') return;
    this.state = 'closed';
    if (this._tick) this._tick.remove();
    if (this._timer) this._timer.remove();
    for (const p of this.pips) p.destroy();
    for (const o of this.objs) o.destroy();
    if (this.win) this.win.destroy();
    const r = this._resolve;
    this._resolve = null;
    if (r) r(result);
  }
}
