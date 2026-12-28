// A short set (docs/chapters/CH09_DESIGN.md CS9-04 and CS9-05): a few presses on the beat with no fight round them. Four
// lamps count to each one, and the cue lands on the fourth: the backs of eight heads go down, or the lights flash.
// A press is judged in the battle's own timing windows (BeatClock.js), and a miss costs nothing. TIMING AUTO and
// autoAdvance land every one. It cannot be left and it cannot be failed. It resolves with how many were on.
import { services } from '../engine/services.js';
import { TIMING_WINDOWS } from '../engine/battle/BeatClock.js';
import { DEPTH, COLORS, sfx, textStyle } from './theme.js';
import { smallText } from './SmallType.js';
import Window from './Window.js';

const BOX = { x: 8, y: 104, w: 240, h: 112 };
const LAMP = { w: 14, h: 8, gap: 10 };
const COLOR = { off: 0x5c6068, lit: 0xf8f8f8, cue: 0xf8d820, on: 0x39ff8a, miss: 0xd83030 };
const COUNT = 4;
const DIP_MS = 170;
const SETTLE_MS = 500;
const AUTO_BEAT = 40;

/**
 * Where a press at `t` ms lands: `{ i, late }` for the nearest cue still open, or null when no cue is near.
 * @param {number} t @param {number[]} cues @param {Set<number>} taken @param {number} windowMs
 */
export function pressAt(t, cues, taken, windowMs) {
  let best = null;
  cues.forEach((at, i) => {
    const late = t - at;
    if (!taken.has(i) && Math.abs(late) <= windowMs && (!best || Math.abs(late) < Math.abs(best.late))) best = { i, late };
  });
  return best;
}

/** When each cue lands, in ms: the fourth beat of each count of four, after one empty beat. */
export const cueTimes = (count, beatMs) => Array.from({ length: count }, (_, i) => beatMs * (COUNT * (i + 1)));

export default class ShortSet {
  /**
   * @param {import('../scenes/UIScene.js').default} ui
   * @param {{ presses?: number, beatMs?: number, cue?: 'heads'|'flash', line?: string, clock?: [string, string], sfx?: string }} opts
   */
  constructor(ui, { presses = 3, beatMs = 520, cue = 'heads', line = '', clock = null, sfx: sound = 'cymbal' } = {}) {
    this.ui = ui;
    this.beatMs = ui.autoAdvance ? AUTO_BEAT : Math.max(120, Number(beatMs) || 520);
    this.cues = cueTimes(Math.max(1, Math.floor(presses)), this.beatMs);
    this.cue = cue;
    this.line = line;
    this.clock = Array.isArray(clock) && clock.length === 2 ? clock : null;
    this.sound = sound;
    this.taken = new Map(); // cue -> true when it was on, false when it went by
    this.beat = -1;
    this.state = 'idle';
    this.objs = [];
    this._resolve = null;
  }

  get mode() { return (services.settings && services.settings.timing) || 'normal'; }
  get auto() { return this.ui.autoAdvance || this.mode === 'auto'; }
  /** The window, never so wide that two cues share it. */
  get window() { return Math.min(TIMING_WINDOWS[this.auto ? 'wide' : this.mode] ?? TIMING_WINDOWS.normal, this.beatMs); }
  get hits() { return [...this.taken.values()].filter(Boolean).length; }
  now() { return this.ui.time.now - this.origin; }

  show() {
    return new Promise((resolve) => {
      this._resolve = resolve;
      const ui = this.ui;
      const d = DEPTH.MENU + 5;
      this.win = new Window(ui, BOX.x, BOX.y, BOX.w, BOX.h, { depth: d, prefix: 'win' });
      this.win.open(true);
      const add = (o) => { this.objs.push(o); return o; };
      add(ui.add.text(BOX.x + BOX.w / 2, BOX.y + 12, this.line, textStyle(COLORS.text)).setOrigin(0.5, 0).setDepth(d + 2));
      const total = COUNT * LAMP.w + (COUNT - 1) * LAMP.gap;
      const x0 = BOX.x + (BOX.w - total) / 2;
      this.lamps = Array.from({ length: COUNT }, (_, i) => add(ui.add.rectangle(x0 + i * (LAMP.w + LAMP.gap), BOX.y + 30, LAMP.w, LAMP.h, COLOR.off, 1).setOrigin(0, 0).setDepth(d + 2)));
      this.flash = add(ui.add.rectangle(BOX.x + 8, BOX.y + 44, BOX.w - 16, 44, this.cue === 'flash' ? 0x30303c : 0x141018, 1).setOrigin(0, 0).setDepth(d + 1));
      this.heads = [];
      if (ui.textures.exists('obj_crowd_heads')) {
        for (let i = 0; i < 4; i++) this.heads.push(add(ui.add.sprite(BOX.x + 24 + i * 48, BOX.y + 88, 'obj_crowd_heads', 0).setOrigin(0, 1).setDepth(d + 3)));
      }
      this.score = this.cues.map((_, i) => add(ui.add.rectangle(BOX.x + BOX.w / 2 - this.cues.length * 8 + i * 16 + 4, BOX.y + 96, 8, 8, COLOR.off, 1).setOrigin(0, 0).setDepth(d + 2)));
      if (this.clock) this.clockText = add(smallText(ui, BOX.x + BOX.w - 42, BOX.y + 96, this.clock[0], COLORS.gray).setDepth(d + 2));
      this.origin = ui.time.now + this.beatMs;
      this.state = 'open';
      this._tick = ui.time.addEvent({ delay: 8, loop: true, callback: () => this.update() });
    });
  }

  update() {
    if (this.state !== 'open') return;
    const t = this.now();
    if (t < 0) return;
    const beat = Math.floor(t / this.beatMs);
    if (beat !== this.beat) {
      this.beat = beat;
      const at = (beat + COUNT - 1) % COUNT; // beats 1, 2, 3, then the cue
      if (beat > 0 && beat <= this.cues.length * COUNT) {
        this.lamps.forEach((l, i) => l.setFillStyle(i <= at ? (i === COUNT - 1 ? COLOR.cue : COLOR.lit) : COLOR.off, 1));
        sfx(at === COUNT - 1 ? 'thud' : 'stick_click', { volume: 0.5 });
      }
    }
    const near = this.cues.findIndex((at) => t >= at && t < at + DIP_MS);
    for (const h of this.heads) h.setFrame(near >= 0 ? 1 : 0);
    if (this.cue === 'flash') this.flash.setFillStyle(near >= 0 ? 0xf8f8f8 : 0x30303c, 1);
    if (this.clockText && beat >= this.cues.length * COUNT) this.clockText.setText(this.clock[1]);
    this.cues.forEach((at, i) => {
      if (this.taken.has(i)) return;
      if (this.auto && t >= at) this.land(i);
      else if (t > at + this.window) { this.taken.set(i, false); this.score[i].setFillStyle(COLOR.miss, 1); }
    });
    if (t > this.cues[this.cues.length - 1] + this.window + (this.ui.autoAdvance ? AUTO_BEAT : SETTLE_MS)) this._close(this.hits);
  }

  land(i) {
    this.taken.set(i, true);
    this.score[i].setFillStyle(COLOR.on, 1);
    sfx(this.sound);
  }

  onAction(action) {
    if (this.state !== 'open' || action !== 'confirm' || this.auto) return;
    const hit = pressAt(this.now(), this.cues, this.taken, this.window);
    if (hit) this.land(hit.i);
    else sfx('miss', { volume: 0.4 });
  }

  /** What a test reads: the time, when the cues land, and which were hit. */
  debugState() {
    return { type: 'shortset', state: this.state, cue: this.cue, line: this.line, t: this.state === 'open' ? this.now() : 0, cues: this.cues, window: this.window, taken: [...this.taken.keys()], hits: this.hits };
  }

  forceClose() { this._close(this.hits); }

  _close(result) {
    if (this.state === 'closed') return;
    this.state = 'closed';
    if (this._tick) this._tick.remove();
    for (const o of this.objs) o.destroy();
    if (this.win) this.win.destroy();
    const r = this._resolve;
    this._resolve = null;
    if (r) r(result);
  }
}
