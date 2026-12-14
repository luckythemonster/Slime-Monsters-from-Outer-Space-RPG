// ParkingScene (docs/chapters/CH02_DESIGN.md "Parking"): parallel parking something that hovers. Launched by
// {"scene": "parking"} through ExploreScene.runSpecialScene('Parking', data); calls onDone({ set: { ... } }) with the
// variant's own flags and stops itself.
//
//   variants   "van" (the default): zero gravity, two grain haulers the size of city blocks, one above and one below a
//              gap 40 px tall, a third hull across the far end. The van (32x16) starts left of the gap, pointing right.
//              Hands back flags.parked, flags.bajonkaParked, vars.parkTries.
//              "combine" (VALET, docs/chapters/CH02_BRIEF.md): the south field. A combine (64x32) and a gap 72 px wide between
//              two silos, the field's edge behind it. It comes in from above. Hands back flags.ch02_valetDone,
//              flags.bajonkaValet, vars.valetTries.
//   thrust     each TAP of a direction adds 1 px a step on that axis, to a cap of 3. Nothing slows it but the
//              opposite tap. Holding cancel fires the retro: both velocities halve once a second.
//   clock      the drift runs on a fixed 60 Hz step, so it is the same speed on every display.
//   parked     the vehicle fully inside the outlined space with both velocities at zero for 500 ms.
//   bumps      touching a hull: BONK, it bounces back at 1 px a step, the try count goes up. After three:
//              "Let Bajonka park it? [Yes] / [No]". [No] resets the count and asks again after three more.
//   never      a timer, damage or a fail state.
//   ?fast=1    the scene parks itself in 2 seconds. `__slime.parking = 'clean' | 'bumps' | 'bajonka'` resolves it at once,
//              and `'play'` leaves it to the player even under ?fast=1 (a test that bumps on purpose).
import Phaser from 'phaser';
import { services } from '../engine/services.js';
import { audioCall } from '../engine/Audio.js';
import { buildMap } from '../engine/MapLoader.js';
import { WIDTH, HEIGHT, PIXEL_FONT, PARAMS } from '../config.js';

const CAP = 3;
const PARK_HOLD_MS = 500;
const ASK_AFTER = 3;
const STEP_MS = 1000 / 60;

/**
 * One entry per thing that gets parked. `hulls` are solid; `space` is the outlined gap; `approach` is where the
 * self-parking slide lines up before it goes in (an offset from the parked spot); `out` names what the scene hands back.
 */
const VARIANTS = {
  van: {
    vehicle: { w: 32, h: 16, key: 'obj_van_small' },
    space: { x: 120, y: 92, w: 56, h: 40 },
    open: 'left',
    hulls: [
      { x: 88, y: 12, w: 168, h: 80, art: 'obj_hauler' },
      { x: 88, y: 132, w: 168, h: 80, art: 'obj_hauler' },
      { x: 176, y: 92, w: 80, h: 40, art: 'obj_hauler' },
    ],
    start: { x: 28, y: 104 },
    approach: { x: -40, y: 0 },
    backdrop: 'stars',
    out: { done: 'flags.parked', bajonka: 'flags.bajonkaParked', tries: 'vars.parkTries' },
  },
  combine: {
    vehicle: { w: 64, h: 32, key: 'obj_combine' },
    space: { x: 92, y: 128, w: 72, h: 48 },
    open: 'top',
    hulls: [
      { x: 44, y: 128, w: 48, h: 48, art: 'obj_silo', whole: true },
      { x: 164, y: 128, w: 48, h: 48, art: 'obj_silo', whole: true },
      { x: 0, y: 176, w: 256, h: 48 },
    ],
    start: { x: 8, y: 40 },
    approach: { x: 0, y: -72 },
    backdrop: 'field',
    out: { done: 'flags.ch02_valetDone', bajonka: 'flags.bajonkaValet', tries: 'vars.valetTries' },
  },
};

/** The south field behind the combine: crop rows, mud, the field's edge. Drawn from the Belt's own tiles. */
const FIELD = {
  id: 'parking_field',
  tileset: 'belt',
  legend: { '.': 'mud', ',': 'mud_b', 'r': 'mud_rut', 'p': 'puddle', 'T': 'trench_wall_top', 'c': 'crop_a', 'C': 'crop_b', 'e': 'crop_eye' },
  layers: {
    ground: [
      'cCcCcCcCcCcCcCcC',
      '.,..r...,..,..r.',
      ',...r.,....,..r,',
      '..,.r....,....r.',
      '.,..r..,....,.r.',
      '....r.,...,...r,',
      ',.,.r.....p...r.',
      '..,.r..,......r.',
      '....r....,..,.r.',
      '.,..r.,.......r,',
      '..,.r....,..,.r.',
      'TTTTTTTTTTTTTTTT',
      'cCcCeCcCcCcCcCeC',
      'CcCcCcCcCcCcCcCc',
    ],
  },
};

export default class ParkingScene extends Phaser.Scene {
  constructor() { super({ key: 'Parking' }); }

  init(data) {
    this.onDone = data && data.onDone;
    this.v = VARIANTS[data && data.variant] || VARIANTS.van;
    this.finished = false;
    this.x = this.v.start.x; this.y = this.v.start.y;
    this.vx = 0; this.vy = 0;
    this.bumps = 0;       // every bump this visit (what vars.parkTries records)
    this.sinceAsk = 0;    // bumps since Bajonka was last offered
    this.stillMs = 0;
    this.retroMs = 0;
    this.asking = false;
    this.bajonka = false;
    this.asked = false;
    this.invuln = 0;
    this.auto = false;
    this.wasInside = false;
    this.wasLined = false;
    this.stepAcc = 0;
  }

  create() {
    this.cameras.main.setBackgroundColor('#0c0814');
    this.cameras.main.roundPixels = true;
    this.buildBackdrop();
    this.buildHulls();
    this.spaceG = this.add.graphics().setDepth(5);
    this.drawSpace(false);
    const { w, h, key: want } = this.v.vehicle;
    const key = this.textures.exists(want) ? want : null;
    if (key) {
      this.van = this.add.sprite(0, 0, key, 0).setOrigin(0, 0).setDepth(10);
      if (this.anims.exists(`${key}_idle`)) this.van.play(`${key}_idle`);
    } else {
      this.van = this.add.rectangle(0, 0, w, h, 0x39ff8a, 1).setOrigin(0, 0).setDepth(10).setStrokeStyle(1, 0x141018);
    }
    this.flame = this.add.rectangle(0, 0, 4, 4, 0xe88830, 1).setOrigin(0.5, 0.5).setDepth(9).setVisible(false);
    this.hint(8, 6, 'TAP: THRUST');
    this.hint(8, 210, 'HOLD X: RETRO');
    this.place();
    audioCall('playMusic', 'ch02_parking', { fade: 0.3 });
    services.ui.fade('in', 200);
    services.input.consume();

    const forced = typeof window !== 'undefined' && window.__slime ? window.__slime.parking : null;
    if (forced === 'clean' || forced === 'bumps' || forced === 'bajonka') {
      this.bumps = forced === 'clean' ? 0 : (forced === 'bumps' ? 2 : ASK_AFTER);
      this.bajonka = forced === 'bajonka';
      this.time.delayedCall(60, () => this.finish());
    } else if (PARAMS.fast && forced !== 'play') {
      this.autoPark(2000);
    }
  }

  /** A how-to line. Over the field it gets a plate behind it; over space it does not need one. */
  hint(x, y, text) {
    const t = this.add.text(x, y, text, { fontFamily: PIXEL_FONT, fontSize: '8px', color: '#e8c890', resolution: 1 }).setDepth(21);
    if (this.v.backdrop === 'field') this.add.rectangle(x - 3, y - 3, Math.ceil(t.width) + 6, 13, 0x141018, 1).setOrigin(0, 0).setDepth(20);
    return t;
  }

  buildBackdrop() {
    if (this.v.backdrop === 'field') {
      const manifest = services.data && services.data.manifest;
      if (manifest && manifest[FIELD.tileset] && this.textures.exists(FIELD.tileset)) { buildMap(this, FIELD, manifest); return; }
      this.cameras.main.setBackgroundColor('#48281c');
      return;
    }
    let seed = 41;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < 60; i++) {
      this.add.rectangle(Math.floor(rnd() * WIDTH), Math.floor(rnd() * HEIGHT), 1, 1, [0xf8f8f8, 0x40e0f0, 0xff9ae6][i % 3], 1).setOrigin(0, 0).setDepth(0);
    }
  }

  buildHulls() {
    for (const h of this.v.hulls) {
      if (!h.art) continue; // drawn by the backdrop (the field's edge)
      const art = this.textures.exists(h.art);
      if (art && h.whole) { this.add.image(h.x, h.y, h.art, 0).setOrigin(0, 0).setDepth(2); continue; } // the art is its own outline
      if (art) this.add.tileSprite(h.x, h.y, h.w, h.h, h.art, 0).setOrigin(0, 0).setDepth(2);
      else this.add.rectangle(h.x, h.y, h.w, h.h, 0x7c4c2c, 1).setOrigin(0, 0).setDepth(2);
      this.add.rectangle(h.x, h.y, h.w, h.h, 0x000000, 0).setOrigin(0, 0).setDepth(3).setStrokeStyle(1, 0x141018);
    }
  }

  /**
   * The outlined space: yellow dashes, 4 px on and 4 px off, on every side the hulls leave open. The side it is
   * entered by turns green as soon as the vehicle is lined up with the gap, and the rest when it is all the way in.
   */
  drawSpace(inside, lined = inside) {
    const g = this.spaceG;
    const SPACE = this.v.space;
    g.clear();
    const dashH = (y) => { for (let x = SPACE.x; x < SPACE.x + SPACE.w; x += 8) g.lineBetween(x, y, Math.min(x + 4, SPACE.x + SPACE.w), y); };
    const dashV = (x) => { for (let y = SPACE.y; y < SPACE.y + SPACE.h; y += 8) g.lineBetween(x, y, x, Math.min(y + 4, SPACE.y + SPACE.h)); };
    const top = this.v.open === 'top';
    g.lineStyle(1, inside ? 0x39ff8a : 0xf8d820, 1);
    if (top) { dashV(SPACE.x + 1); dashV(SPACE.x + SPACE.w); } else { dashH(SPACE.y + 1); dashH(SPACE.y + SPACE.h - 1); }
    g.lineStyle(1, inside || lined ? 0x39ff8a : 0xf8d820, 1);
    if (top) dashH(SPACE.y + 1); else dashV(SPACE.x + 1);
  }

  /** Lined up with the gap on the axis it is not entered along: sliding straight in from here touches nothing. */
  linedUp() {
    const SPACE = this.v.space, VAN = this.v.vehicle;
    return this.v.open === 'top'
      ? this.x >= SPACE.x && this.x + VAN.w <= SPACE.x + SPACE.w
      : this.y >= SPACE.y && this.y + VAN.h <= SPACE.y + SPACE.h;
  }

  place() {
    this.van.setPosition(Math.round(this.x), Math.round(this.y));
  }

  inSpace() {
    const SPACE = this.v.space, VAN = this.v.vehicle;
    return this.x >= SPACE.x && this.x + VAN.w <= SPACE.x + SPACE.w && this.y >= SPACE.y && this.y + VAN.h <= SPACE.y + SPACE.h;
  }

  hitsHull(x, y) {
    const VAN = this.v.vehicle;
    return this.v.hulls.some((h) => x < h.x + h.w && x + VAN.w > h.x && y < h.y + h.h && y + VAN.h > h.y);
  }

  update(time, delta) {
    if (this.finished || this.asking || this.auto) return;
    const input = services.input;
    // Thrust is per tap, never per frame held.
    const before = [this.vx, this.vy];
    if (input.justPressed('left')) this.vx = Math.max(-CAP, this.vx - 1);
    if (input.justPressed('right')) this.vx = Math.min(CAP, this.vx + 1);
    if (input.justPressed('up')) this.vy = Math.max(-CAP, this.vy - 1);
    if (input.justPressed('down')) this.vy = Math.min(CAP, this.vy + 1);
    if (before[0] !== this.vx || before[1] !== this.vy) { audioCall('sfx', 'thruster', { volume: 0.4 }); this.puff(before); }
    // The retro: halve both, once a second, while cancel is held.
    if (input.isDown('cancel')) {
      this.retroMs += delta;
      if (this.retroMs >= 1000) {
        this.retroMs = 0;
        this.vx = Math.trunc(this.vx / 2);
        this.vy = Math.trunc(this.vy / 2);
        audioCall('sfx', 'cancel');
      }
    } else this.retroMs = 0;

    if (this.invuln > 0) this.invuln -= delta;
    // The drift itself runs on a fixed 60 Hz step: 1 px a step is the same speed on a 60 Hz panel and a 144 Hz one.
    // A frame that is a 60 Hz frame give or take the timer's jitter counts as exactly one step, so it never judders.
    this.stepAcc = Math.min(this.stepAcc + (Math.abs(delta - STEP_MS) < 2 ? STEP_MS : delta), STEP_MS * 5);
    while (this.stepAcc >= STEP_MS && !this.asking) { this.stepAcc -= STEP_MS; this.step(); }
    this.place();
    const inside = this.inSpace();
    const lined = this.linedUp();
    if (inside !== this.wasInside || lined !== this.wasLined) { this.wasInside = inside; this.wasLined = lined; this.drawSpace(inside, lined); }
    if (inside && this.vx === 0 && this.vy === 0) {
      this.stillMs += delta;
      if (this.stillMs >= PARK_HOLD_MS) this.finish();
    } else this.stillMs = 0;
  }

  /** One 60 Hz step of drift: the screen edge turns it around, a hull bounces it and counts. */
  step() {
    const VAN = this.v.vehicle;
    let nx = this.x + this.vx;
    let ny = this.y + this.vy;
    // The edge of the screen is only a wall: it turns the vehicle around and does not count as a bump.
    if (nx < 0 || nx + VAN.w > WIDTH) { this.vx = -Math.sign(this.vx); nx = Math.max(0, Math.min(WIDTH - VAN.w, nx)); }
    if (ny < 0 || ny + VAN.h > HEIGHT) { this.vy = -Math.sign(this.vy); ny = Math.max(0, Math.min(HEIGHT - VAN.h, ny)); }
    if (this.hitsHull(nx, ny)) {
      // Bounce back the way it came at 1 px a step.
      this.vx = -Math.sign(this.vx);
      this.vy = -Math.sign(this.vy);
      if (this.invuln <= 0) this.bump();
    } else {
      this.x = nx; this.y = ny;
    }
  }

  /** A little flame on the side opposite the thrust. */
  puff([bx, by]) {
    const dx = this.vx - bx, dy = this.vy - by;
    const VAN = this.v.vehicle;
    this.flame.setPosition(Math.round(this.x + VAN.w / 2 - dx * (VAN.w / 2 + 2)), Math.round(this.y + VAN.h / 2 - dy * (VAN.h / 2 + 2))).setVisible(true);
    this.time.delayedCall(80, () => { if (this.flame.active) this.flame.setVisible(false); });
  }

  bump() {
    this.bumps += 1;
    this.sinceAsk += 1;
    this.invuln = 400;
    audioCall('sfx', 'bonk_hull');
    this.cameras.main.shake(120, 0.004);
    const key = this.textures.exists('word_bonk') ? 'word_bonk' : null;
    const wx = Math.round(this.x + this.v.vehicle.w / 2), wy = Math.round(this.y - 4);
    const word = key ? this.add.image(wx, wy, key, 0).setDepth(30)
      : this.add.text(wx, wy, 'BONK', { fontFamily: PIXEL_FONT, fontSize: '8px', color: '#f8d820', resolution: 1 }).setOrigin(0.5).setDepth(30);
    this.tweens.add({ targets: word, y: wy - 10, alpha: 0, duration: 500, delay: 200, onComplete: () => word.destroy() });
    if (this.sinceAsk >= ASK_AFTER) this.ask();
  }

  /** After three bumps: the skip, with Lucky's line about it the first time (docs/chapters/CH02_BRIEF.md). */
  async ask() {
    this.asking = true;
    this.vx = 0; this.vy = 0;
    const ui = services.ui;
    // Lucky says it the first time the skip is ever offered, and not again at the next thing the band parks.
    const st = services.state;
    const said = !!(st && st.flags && (st.flags.parkSkipSeen || (st.flags.parked && (st.vars.parkTries || 0) >= ASK_AFTER)));
    if (!this.asked && !said) {
      if (st) st.set('flags.parkSkipSeen', true);
      await ui.say({ who: 'lucky', text: 'Parking gets a skip button?' });
    }
    this.asked = true;
    if (this.finished) return;
    const i = await ui.choice(['Let Bajonka park it', 'No'], { cancelIndex: 1 });
    if (this.finished) return;
    services.input.consume();
    if (i === 0) {
      this.bajonka = true;
      this.bajonkaPark();
    } else {
      this.sinceAsk = 0;
      this.asking = false;
    }
  }

  /**
   * Bajonka parks it, and nobody sees her do it (docs/STORY_BIBLE.md, voice rules): the lights go out,
   * a sneeze in the dark, and the lights come up on the vehicle dead centre in the space.
   */
  async bajonkaPark() {
    this.auto = true;
    await services.ui.fade('out', PARAMS.fast ? 60 : 250);
    if (this.finished) return;
    audioCall('sfx', 'sneeze');
    const SPACE = this.v.space, VAN = this.v.vehicle;
    this.x = SPACE.x + Math.floor((SPACE.w - VAN.w) / 2);
    this.y = SPACE.y + Math.floor((SPACE.h - VAN.h) / 2);
    this.place();
    this.flame.setVisible(false);
    this.drawSpace(true);
    await new Promise((resolve) => this.time.delayedCall(PARAMS.fast ? 60 : 500, resolve));
    await services.ui.fade('in', PARAMS.fast ? 60 : 250);
    this.finish();
  }

  /** Slide it into the middle of the space and finish, or ?fast=1. */
  autoPark(ms) {
    this.auto = true;
    const SPACE = this.v.space, VAN = this.v.vehicle, ap = this.v.approach;
    const tx = SPACE.x + Math.floor((SPACE.w - VAN.w) / 2), ty = SPACE.y + Math.floor((SPACE.h - VAN.h) / 2);
    const pos = { x: this.x, y: this.y };
    this.tweens.chain({
      targets: pos,
      tweens: [{ x: tx + ap.x, y: ty + ap.y, duration: ms * 0.5, ease: 'Sine.easeInOut' }, { x: tx, y: ty, duration: ms * 0.5, ease: 'Sine.easeOut' }],
      onUpdate: () => { this.x = Math.round(pos.x); this.y = Math.round(pos.y); this.place(); },
      onComplete: () => { this.x = tx; this.y = ty; this.place(); this.drawSpace(true); this.finish(); },
    });
  }

  async finish() {
    if (this.finished) return;
    this.finished = true;
    audioCall('sfx', 'validate');
    const out = this.v.out;
    const set = { [out.done]: true, [out.bajonka]: !!this.bajonka, [out.tries]: this.bumps };
    await new Promise((resolve) => this.time.delayedCall(PARAMS.fast ? 60 : 500, resolve));
    await services.ui.fade('out', PARAMS.fast ? 60 : 250);
    const cb = this.onDone;
    this.scene.stop();
    if (cb) cb({ set });
    services.ui.fade('in', PARAMS.fast ? 60 : 250);
  }
}
