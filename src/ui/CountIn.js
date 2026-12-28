// The count (docs/chapters/CH09_DESIGN.md CS9-16, "COUNT IN"): one, two, three, and a press on the four. Each number lands on
// the beat as an object, bigger than the last. On the roof it is the only thing on the screen; in a fight it is Lucky
// counting somebody else in. The press is judged in the battle's own timing windows (BeatClock.js).
//
//   const c = new CountIn(scene, { beatMs: 480, line, tip, loose });
//   await c.show() -> 'on' | 'early' | 'late'
//
// `loose` is the count that cannot be missed: anything after three will do, and it waits for it.
// `scene` is any scene with `add`, `time` and `tweens`: UIScene on the map (it feeds onAction), BattleScene in a fight (tick()).
import { services } from '../engine/services.js';
import { TIMING_WINDOWS } from '../engine/battle/BeatClock.js';
import { WIDTH } from '../config.js';
import { COLORS, DEPTH, secondTell, sfx, textStyle } from './theme.js';

export const NUMBERS = ['one', 'two', 'three', 'four'];
const FOUR = NUMBERS.length - 1;
const SPOTS = [[48, 84], [112, 78], [184, 84], [128, 118]];
const HOLD_MS = 420;
const AUTO_BEAT = 40;

/**
 * Where a press lands, `ms` after ONE. Null is a press that is not one yet: nothing has been counted.
 * @param {number} ms @param {number} beatMs @param {string} mode @param {boolean} [loose]
 * @returns {'on'|'early'|'late'|null}
 */
export function judgeCount(ms, beatMs, mode, loose = false) {
  if (ms < 0) return null;
  const four = beatMs * FOUR;
  if (loose) return ms >= four - beatMs ? 'on' : null;
  const windowMs = Math.min(TIMING_WINDOWS[mode] ?? TIMING_WINDOWS.normal, beatMs);
  if (ms < four - windowMs) return 'early';
  return ms <= four + windowMs ? 'on' : 'late';
}

export default class CountIn {
  constructor(scene, { beatMs = 480, line = '', tip = '', loose = false, y = 0, depth = DEPTH.MENU + 5 } = {}) {
    this.scene = scene;
    this.hands = !!(services.ui && services.ui.autoAdvance);
    this.beatMs = this.hands ? AUTO_BEAT : Math.max(120, Number(beatMs) || 480);
    this.words = String(line).split(' ').filter(Boolean);
    this.tip = tip;
    this.loose = loose;
    this.y = y;
    this.depth = depth;
    this.objs = [];
    this.at = -1;
    this.state = 'idle';
  }

  get mode() { return (services.settings && services.settings.timing) || 'normal'; }
  get forced() {
    const f = typeof window !== 'undefined' && window.__slime ? window.__slime.count : null;
    return ['on', 'early', 'late'].includes(f) ? f : this.hands || this.mode === 'auto' ? 'on' : null;
  }
  now() { return this.scene.time.now - this.origin; }

  show() {
    return new Promise((resolve) => {
      this._resolve = resolve;
      const s = this.scene;
      // A dark strip under each line, so it reads over whatever the sky is doing.
      const strip = (y) => this.objs.push(s.add.rectangle(0, y + this.y, WIDTH, 16, 0x141018, 0.8).setOrigin(0, 0).setDepth(this.depth + 1));
      if (this.tip) strip(20);
      if (this.words.length) strip(182);
      if (this.tip) this.objs.push(s.add.text(WIDTH / 2, 24 + this.y, this.tip, textStyle(COLORS.tip)).setOrigin(0.5, 0).setDepth(this.depth + 2));
      if (this.words.length) {
        this.said = s.add.text(WIDTH / 2, 186 + this.y, '', textStyle(COLORS.text)).setOrigin(0.5, 0).setDepth(this.depth + 2);
        this.objs.push(this.said);
      }
      this.origin = s.time.now + this.beatMs * 2;
      this.state = 'open';
      this._tick = s.time.addEvent({ delay: 8, loop: true, callback: () => this.update() });
    });
  }

  update() {
    if (this.state !== 'open') return;
    const ms = this.now();
    while (this.at < FOUR && ms >= (this.at + 1) * this.beatMs) this.land(this.at + 1);
    const f = this.forced;
    const four = this.beatMs * FOUR;
    if (f === 'early' && !this.loose && ms >= this.beatMs * 1.5) this.close('early');
    else if (f === 'on' && ms >= four) this.close('on');
    else if (!this.loose && ms > four + Math.min(TIMING_WINDOWS[this.mode] ?? 0, this.beatMs)) this.close('late');
  }

  /** A number lands: an object with a shadow, bigger than the last one. */
  land(i) {
    this.at = i;
    const s = this.scene;
    const key = `obj_count_${NUMBERS[i]}`;
    const [x, y] = SPOTS[i];
    if (s.textures.exists(key)) {
      const o = s.add.sprite(x, y + this.y, key, 0).setDepth(this.depth + 1 + i);
      this.objs.push(o);
      o.setScale(2);
      s.time.delayedCall(Math.min(60, this.beatMs / 4), () => { if (o.active) o.setScale(1); });
      if (i === FOUR && secondTell()) this.objs.push(s.add.rectangle(x, y + this.y, o.width + 12, o.height + 10).setStrokeStyle(2, 0xf8f8f8, 1).setDepth(this.depth + 1));
    }
    if (this.said) this.said.setText(this.words.slice(0, i + 1).join(' '));
    sfx(i === FOUR ? 'thud' : 'stick_click', { volume: 0.8 });
    if (services.settings && services.settings.click) sfx('count_click', { loud: true });
  }

  onAction(action) {
    if (this.state !== 'open' || action !== 'confirm' || this.forced) return;
    const r = judgeCount(this.now(), this.beatMs, this.mode, this.loose);
    if (r) this.close(r);
  }

  /** What a test reads: the time since ONE, when the four lands, and how wide it is. */
  debugState() {
    return { type: 'count', state: this.state, t: this.state === 'open' ? this.now() : 0, four: this.beatMs * FOUR, window: Math.min(TIMING_WINDOWS[this.mode] ?? TIMING_WINDOWS.normal, this.beatMs), loose: this.loose, tip: this.tip, at: this.at };
  }

  forceClose() { this.close('on', true); }

  close(result, now = false) {
    if (this.state === 'closed' || this.state === 'done') return;
    this.state = 'done';
    this._tick?.remove();
    if (result === 'on') while (this.at < FOUR) this.land(this.at + 1);
    else sfx('miss', { volume: 0.5 });
    const end = () => {
      if (this.state === 'closed') return;
      this.state = 'closed';
      for (const o of this.objs) o.destroy();
      this.objs = [];
      this._resolve?.(result);
    };
    if (now || this.hands) end();
    else this.scene.time.delayedCall(HOLD_MS, end);
  }
}
