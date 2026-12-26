// Title card with a background and a moving sprite (docs/chapters/CH02_DESIGN.md CS2-05): a starfield, a nebula
// band, the van crossing left to right with its thrusters flickering, and two blocks of text in the flyer face.
// Modal, like Caption: it holds for `ms`, and confirm ends it once `skipAfter` has passed.
import { DEPTH, SCREEN_W, SCREEN_H, COLORS, textStyle } from './theme.js';
import { PIXEL_FONT } from '../config.js';

/** The strip a line said to the card goes in. */
const ASIDE = { y: 184, h: 32 };
const NEBULA = [0x1c0c2c, 0x3a1050, 0x6a2a8a, 0xb0308c];

export default class Card {
  constructor(ui) {
    this.ui = ui;
    this.state = 'idle';
    this.objects = [];
    this._resolve = null;
    this._timer = null;
    this._tick = null;
    this.canSkip = false;
  }

  /**
   * `aside` is a line somebody says to the card while it is up ({"who": "Lucky", "text": "Pick one.", "at": 1400}):
   * it shows in a strip at the bottom and nothing answers it. The card still leaves when it is done (CS3-02).
   * @param {{lines?: string[], sub?: string, pattern?: 'space'|'linoleum', sprite?: string, ms?: number, skipAfter?: number,
   *          tilt?: number, aside?: {who?: string, text: string, at?: number}}} opts
   * `tilt` hangs the title crooked, in degrees: letters stay upright and step down the slope a pixel at a time (CS6-02).
   */
  show({ lines = [], sub = '', pattern = 'space', sprite = null, ms = 3600, skipAfter = 1200, tilt = 0, aside = null } = {}) {
    return new Promise((resolve) => {
      this._resolve = resolve;
      this.state = 'open';
      this.build({ lines, sub, pattern, sprite, tilt, aside: !!(aside && aside.text) });
      const ui = this.ui;
      const hold = ui.textInstant ? Math.min(ms, 120) : ms;
      this._timer = ui.time.delayedCall(hold, () => this._close());
      ui.time.delayedCall(ui.textInstant ? 0 : skipAfter, () => { this.canSkip = true; });
      if (aside && aside.text) this._asideTimer = ui.time.delayedCall(ui.textInstant ? 0 : (aside.at ?? 1400), () => this.showAside(aside));
    });
  }

  /** The aside strip: the speaker's name in pink over one line of dialogue type. */
  showAside({ who = '', text }) {
    if (this.state !== 'open') return;
    const ui = this.ui;
    const d = (DEPTH.CAPTION ?? DEPTH.DIALOGUE) + 4;
    this.objects.push(ui.add.rectangle(8, ASIDE.y, SCREEN_W - 16, ASIDE.h, 0x141018, 0.92).setOrigin(0, 0).setDepth(d).setStrokeStyle(1, 0xf8f8f8, 1));
    if (who) this.objects.push(ui.add.text(16, ASIDE.y + 4, who, { fontFamily: PIXEL_FONT, fontSize: '8px', color: '#ff5fd2', resolution: 1 }).setOrigin(0, 0).setDepth(d + 1));
    this.objects.push(ui.add.text(16, ASIDE.y + 16, text, textStyle(COLORS.text)).setOrigin(0, 0).setDepth(d + 1));
    this.aside = { who, text };
  }

  build({ lines, sub, pattern, sprite, tilt = 0, aside = false }) {
    const ui = this.ui;
    const d = DEPTH.CAPTION ?? DEPTH.DIALOGUE;
    const add = (o) => { this.objects.push(o); return o; };
    add(ui.add.rectangle(0, 0, SCREEN_W, SCREEN_H, 0x0c0814, 1).setOrigin(0, 0).setDepth(d));
    if (pattern === 'space') {
      // A nebula band (dithered rows) and a fixed starfield: the same card every time.
      for (let i = 0; i < 28; i++) {
        const y = 112 + Math.round(Math.sin(i * 0.7) * 5) + (i % 4) * 5;
        add(ui.add.rectangle(i * 10 - 6, y, 22, 3 + (i % 3) * 2, NEBULA[i % NEBULA.length], 0.8).setOrigin(0, 0).setDepth(d + 1));
      }
      let seed = 7;
      const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
      this.stars = [];
      for (let i = 0; i < 70; i++) {
        const big = i % 9 === 0;
        const star = add(ui.add.rectangle(Math.floor(rnd() * SCREEN_W), Math.floor(rnd() * SCREEN_H), big ? 2 : 1, big ? 2 : 1, [0xf8f8f8, 0x40e0f0, 0xff9ae6][i % 3], 1).setOrigin(0, 0).setDepth(d + 1));
        this.stars.push({ star, speed: big ? 2 : 1 });
      }
    }
    if (pattern === 'linoleum') {
      // A kitchen floor, seen from above (docs/chapters/CH04_DESIGN.md CS4-03): cream and green checks, scuffed.
      const T = 16;
      for (let y = 0; y < SCREEN_H; y += T) {
        for (let x = 0; x < SCREEN_W; x += T) {
          const dark = ((x / T) + (y / T)) % 2 === 0;
          add(ui.add.rectangle(x, y, T, T, dark ? 0x2c5a4a : 0xd8d0a8, 1).setOrigin(0, 0).setDepth(d + 1));
        }
      }
      let seed = 11;
      const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
      for (let i = 0; i < 24; i++) add(ui.add.rectangle(Math.floor(rnd() * SCREEN_W), Math.floor(rnd() * SCREEN_H), 3 + Math.floor(rnd() * 6), 1, 0x141018, 0.35).setOrigin(0, 0).setDepth(d + 1));
      // A band behind the type so the pink reads on the checks.
      add(ui.add.rectangle(0, 44, SCREEN_W, 14 * Math.max(1, lines.length) + 12, 0x141018, 0.88).setOrigin(0, 0).setDepth(d + 2));
      if (sub) add(ui.add.rectangle(0, 144, SCREEN_W, 28, 0x141018, 0.88).setOrigin(0, 0).setDepth(d + 2));
    }
    const style = (color, size = 8) => ({ fontFamily: PIXEL_FONT, fontSize: `${size}px`, color, resolution: 1, align: 'center' });
    const slope = Math.tan((tilt * Math.PI) / 180);
    lines.forEach((line, i) => {
      if (slope) {
        [...line].forEach((ch, c) => {
          const x = SCREEN_W / 2 - line.length * 4 + c * 8;
          const t = add(ui.add.text(x, 52 + i * 14 + Math.round((x + 4 - SCREEN_W / 2) * slope), ch, style('#ff5fd2')).setOrigin(0, 0).setDepth(d + 3));
          t.setShadow(1, 1, '#141018', 0, false, true);
        });
        return;
      }
      const t = add(ui.add.text(SCREEN_W / 2, 52 + i * 14, line, style('#ff5fd2')).setOrigin(0.5, 0).setDepth(d + 3));
      t.setShadow(1, 1, '#141018', 0, false, true);
    });
    if (sub) {
      const t = add(ui.add.text(SCREEN_W / 2, 150, sub, { ...textStyle(COLORS.text), align: 'center', lineSpacing: 4 }).setOrigin(0.5, 0).setDepth(d + 3));
      t.setShadow(1, 1, '#141018', 0, false, true);
      if (aside) t.y = Math.min(t.y, ASIDE.y - 6 - Math.ceil(t.height)); // clear of the strip that is coming
    }
    if (sprite && ui.textures.exists(sprite)) {
      this.ship = add(ui.add.sprite(-32, 122, sprite, 0).setOrigin(0.5, 0.5).setDepth(d + 2));
      const anim = `${sprite}_idle`;
      if (ui.anims.exists(anim)) this.ship.play(anim);
    } else if (sprite) {
      this.ship = add(ui.add.rectangle(-32, 122, 28, 12, 0x39ff8a, 1).setOrigin(0.5, 0.5).setDepth(d + 2));
    }
    let t = 0;
    this._tick = ui.time.addEvent({
      delay: 16, loop: true,
      callback: () => {
        t += 1;
        if (this.stars && t % 2 === 0) for (const s of this.stars) { s.star.x -= s.speed; if (s.star.x < -2) s.star.x = SCREEN_W; }
        if (this.ship) { this.ship.x += 1; this.ship.y = 122 + Math.round(Math.sin(t / 14) * 2); if (this.ship.x > SCREEN_W + 40) this.ship.x = -40; }
      },
    });
  }

  onAction(action) {
    if (action === 'confirm' && this.canSkip && this.state === 'open') this._close();
  }

  _close() {
    if (this.state !== 'open') return;
    this.state = 'closed';
    this._destroy();
    const r = this._resolve;
    this._resolve = null;
    if (r) r();
  }

  _destroy() {
    if (this._timer) { this._timer.remove(); this._timer = null; }
    if (this._tick) { this._tick.remove(); this._tick = null; }
    if (this._asideTimer) { this._asideTimer.remove(); this._asideTimer = null; }
    for (const o of this.objects) o.destroy();
    this.objects = [];
    this.stars = null;
    this.ship = null;
  }

  forceClose() {
    if (this.state === 'closed') return;
    this._close();
  }

  debugState() {
    return { type: 'card', state: this.state, canSkip: !!this.canSkip, aside: this.aside ? this.aside.text : null };
  }
}
