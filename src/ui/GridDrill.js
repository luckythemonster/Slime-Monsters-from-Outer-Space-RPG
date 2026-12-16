// The drill (docs/chapters/CH03_DESIGN.md CS3-23, E3-22): Sticky's lamp over a dialogue box, with nothing at stake.
// Thirteen pips in five groups (3 3 3 2 2), the first of each group taller. The live step is white and runs on the
// playing song's clock (`ch03_sticky_case`, one bar looping), or on the frame clock in thirteen when there is no song.
// A confirm near an accent lights that pip; nothing is scored and nothing is failed. Once a full bar has played,
// the next confirm puts the lamp away. Under autoAdvance it does not wait.
import { services } from '../engine/services.js';
import { BeatClock, GRID_ACCENT_STEPS, TIMING_WINDOWS } from '../engine/battle/BeatClock.js';
import { DEPTH, COLORS, textStyle, sfx, wrapWords } from './theme.js';
import Window from './Window.js';

const BOX = { x: 8, y: 104, w: 240, h: 60 };
const PIPS = { y: 118, pip: 6, h: 12, accentH: 16, gap: 2, groupGap: 6, groups: [3, 3, 3, 2, 2] };
const COLOR = { off: 0x5c6068, accentOff: 0x7c4c2c, live: 0xf8f8f8, liveAccent: 0xf8d820, lit: 0x39ff8a };
const AUTO_MS = 60;

export default class GridDrill {
  constructor(ui) {
    this.ui = ui;
    this.objs = [];
    this.pips = [];
    this.lit = new Set();
    this.state = 'idle';
    this._resolve = null;
    this._timer = null;
  }

  show({ text = '' } = {}) {
    return new Promise((resolve) => {
      this._resolve = resolve;
      const ui = this.ui;
      const a = services.audio;
      this.clock = new BeatClock({
        bpm: 300, beatsPerBar: 13, accents: GRID_ACCENT_STEPS, now: () => ui.time.now,
        song: () => { try { const s = a && typeof a.beatInfo === 'function' ? a.beatInfo() : null; return s && s.beatsPerBar === 13 ? s : null; } catch { return null; } },
      });
      this.win = new Window(ui, BOX.x, BOX.y, BOX.w, BOX.h, { depth: DEPTH.MENU + 5, prefix: 'win' });
      this.win.open(true);
      const lines = wrapWords(text, 28, 2);
      lines.forEach((l, i) => this.objs.push(ui.add.text(BOX.x + 8, BOX.y + 30 + i * 12, l, textStyle(COLORS.tip)).setDepth(DEPTH.MENU + 7)));
      this.buildPips();
      this.start = null;
      this.state = 'open';
      if (ui.autoAdvance) { this._timer = ui.time.delayedCall(AUTO_MS, () => this._close()); return; }
      this._tick = ui.time.addEvent({ delay: 16, loop: true, callback: () => this.update() });
    });
  }

  buildPips() {
    const ui = this.ui;
    let total = 0;
    PIPS.groups.forEach((g, gi) => { total += g * PIPS.pip + (g - 1) * PIPS.gap + (gi ? PIPS.groupGap : 0); });
    let x = Math.round(BOX.x + (BOX.w - total) / 2);
    let i = 0;
    PIPS.groups.forEach((g, gi) => {
      if (gi) x += PIPS.groupGap;
      for (let k = 0; k < g; k++, i++) {
        if (k) x += PIPS.gap;
        const accent = k === 0;
        const h = accent ? PIPS.accentH : PIPS.h;
        const r = ui.add.rectangle(x, PIPS.y + PIPS.accentH - h, PIPS.pip, h, accent ? COLOR.accentOff : COLOR.off, 1).setOrigin(0, 0).setDepth(DEPTH.MENU + 7);
        this.pips.push({ r, accent, accentIndex: accent ? gi : -1 });
        x += PIPS.pip;
      }
    });
  }

  update() {
    if (this.state !== 'open') return;
    const info = this.clock.read();
    if (this.start === null) this.start = info.bar * info.barMs + info.inBar;
    this.info = info;
    this.pips.forEach((p, i) => {
      const live = i === info.beat;
      const lit = p.accent && this.lit.has(`${info.bar}:${p.accentIndex}`);
      p.r.setFillStyle(lit ? COLOR.lit : live ? (p.accent ? COLOR.liveAccent : COLOR.live) : (p.accent ? COLOR.accentOff : COLOR.off), 1);
    });
  }

  onAction(action) {
    if (this.state !== 'open' || action !== 'confirm') return;
    const info = this.info || this.clock.read();
    const now = info.bar * info.barMs + info.inBar;
    // A full bar has played: this confirm moves on.
    if (this.start !== null && now - this.start >= info.barMs) { sfx('confirm'); this._close(); return; }
    const acc = this.clock.gridAccents(info);
    const w = TIMING_WINDOWS.wide;
    acc.at.forEach((at, i) => { if (Math.abs(info.inBar - at) <= w) { this.lit.add(`${info.bar}:${i}`); sfx('drum_hit', { volume: 0.4 }); } });
  }

  /** What a test reads: the lamp is up, how many accents are lit, and whether a full bar has played. */
  debugState() {
    const info = this.info;
    const full = !!(info && this.start !== null && info.bar * info.barMs + info.inBar - this.start >= info.barMs);
    return { type: 'drill', state: this.state, lit: this.lit.size, full };
  }

  /** A scene change or a game over closes it at once, like every other modal (UIScene.closeAll). */
  forceClose() { this._close(); }

  _close() {
    if (this.state === 'closed') return;
    this.state = 'closed';
    if (this._tick) this._tick.remove();
    if (this._timer) this._timer.remove();
    for (const p of this.pips) p.r.destroy();
    for (const o of this.objs) o.destroy();
    if (this.win) this.win.destroy();
    const r = this._resolve;
    this._resolve = null;
    if (r) r();
  }
}
