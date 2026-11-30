// ParkingScene (docs/chapters/CH02_DESIGN.md "Parking"): parallel parking a van in zero gravity. Launched by
// {"scene": "parking"} through ExploreScene.runSpecialScene('Parking', data); calls
// onDone({ set: { 'flags.parked', 'flags.bajonkaParked', 'vars.parkTries' } }) and stops itself.
//
//   layout     two grain haulers the size of city blocks, one above and one below a gap 40 px tall; the outlined
//              space is the gap; a third hull closes the far end. The van (32x16) starts left of the gap, pointing right.
//   thrust     each TAP of a direction adds 1 px/frame on that axis, to a cap of 3. Nothing slows the van but the
//              opposite tap. Holding cancel fires the retro: both velocities halve once a second.
//   parked     the van fully inside the outlined space with both velocities at zero for 500 ms.
//   bumps      touching a hull: BONK, the van bounces back at 1 px/frame, the try count goes up. After three:
//              "Let Bajonka park it? [Yes] / [No]". [No] resets the count and asks again after three more.
//   never      a timer, damage or a fail state.
//   ?fast=1    the scene parks itself in 2 seconds. `__slime.parking = 'clean' | 'bumps' | 'bajonka'` resolves it at once,
//              and `'play'` leaves it to the player even under ?fast=1 (a test that bumps on purpose).
import Phaser from 'phaser';
import { services } from '../engine/services.js';
import { audioCall } from '../engine/Audio.js';
import { WIDTH, HEIGHT, PIXEL_FONT, PARAMS } from '../config.js';

const VAN = { w: 32, h: 16 };
const SPACE = { x: 120, y: 92, w: 56, h: 40 };
/** Solid hulls: the hauler above, the hauler below, and the one across the far end of the space. */
const HULLS = [
  { x: 88, y: 12, w: 168, h: 80 },
  { x: 88, y: 132, w: 168, h: 80 },
  { x: 176, y: 92, w: 80, h: 40 },
];
const START = { x: 28, y: 104 };
const CAP = 3;
const PARK_HOLD_MS = 500;
const ASK_AFTER = 3;

export default class ParkingScene extends Phaser.Scene {
  constructor() { super({ key: 'Parking' }); }

  init(data) {
    this.onDone = data && data.onDone;
    this.finished = false;
    this.x = START.x; this.y = START.y;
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
  }

  create() {
    this.cameras.main.setBackgroundColor('#0c0814');
    this.cameras.main.roundPixels = true;
    this.buildBackdrop();
    this.buildHulls();
    this.spaceG = this.add.graphics().setDepth(5);
    this.drawSpace(false);
    const key = this.textures.exists('obj_van_small') ? 'obj_van_small' : null;
    if (key) {
      this.van = this.add.sprite(0, 0, key, 0).setOrigin(0, 0).setDepth(10);
      if (this.anims.exists('obj_van_small_idle')) this.van.play('obj_van_small_idle');
    } else {
      this.van = this.add.rectangle(0, 0, VAN.w, VAN.h, 0x39ff8a, 1).setOrigin(0, 0).setDepth(10).setStrokeStyle(1, 0x141018);
    }
    this.flame = this.add.rectangle(0, 0, 4, 4, 0xe88830, 1).setOrigin(0.5, 0.5).setDepth(9).setVisible(false);
    const hint = { fontFamily: PIXEL_FONT, fontSize: '8px', color: '#e8c890', resolution: 1 };
    this.add.text(8, 6, 'TAP: THRUST', hint).setDepth(20);
    this.add.text(8, 210, 'HOLD X: RETRO', hint).setDepth(20);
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

  buildBackdrop() {
    let seed = 41;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < 60; i++) {
      this.add.rectangle(Math.floor(rnd() * WIDTH), Math.floor(rnd() * HEIGHT), 1, 1, [0xf8f8f8, 0x40e0f0, 0xff9ae6][i % 3], 1).setOrigin(0, 0).setDepth(0);
    }
  }

  buildHulls() {
    const art = this.textures.exists('obj_hauler');
    for (const h of HULLS) {
      if (art) this.add.tileSprite(h.x, h.y, h.w, h.h, 'obj_hauler', 0).setOrigin(0, 0).setDepth(2);
      else this.add.rectangle(h.x, h.y, h.w, h.h, 0x7c4c2c, 1).setOrigin(0, 0).setDepth(2);
      this.add.rectangle(h.x, h.y, h.w, h.h, 0x000000, 0).setOrigin(0, 0).setDepth(3).setStrokeStyle(1, 0x141018);
    }
  }

  drawSpace(inside) {
    const g = this.spaceG;
    g.clear();
    g.lineStyle(1, inside ? 0x39ff8a : 0xf8d820, 1);
    // A dashed outline: 4 px on, 4 px off.
    for (let x = SPACE.x; x < SPACE.x + SPACE.w; x += 8) { g.lineBetween(x, SPACE.y + 1, Math.min(x + 4, SPACE.x + SPACE.w), SPACE.y + 1); g.lineBetween(x, SPACE.y + SPACE.h - 1, Math.min(x + 4, SPACE.x + SPACE.w), SPACE.y + SPACE.h - 1); }
    for (let y = SPACE.y; y < SPACE.y + SPACE.h; y += 8) g.lineBetween(SPACE.x + 1, y, SPACE.x + 1, Math.min(y + 4, SPACE.y + SPACE.h));
  }

  place() {
    this.van.setPosition(Math.round(this.x), Math.round(this.y));
  }

  inSpace() {
    return this.x >= SPACE.x && this.x + VAN.w <= SPACE.x + SPACE.w && this.y >= SPACE.y && this.y + VAN.h <= SPACE.y + SPACE.h;
  }

  hitsHull(x, y) {
    return HULLS.some((h) => x < h.x + h.w && x + VAN.w > h.x && y < h.y + h.h && y + VAN.h > h.y);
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

    let nx = this.x + this.vx;
    let ny = this.y + this.vy;
    // The edge of the screen is only a wall: it turns the van around and does not count as a bump.
    if (nx < 0 || nx + VAN.w > WIDTH) { this.vx = -Math.sign(this.vx); nx = Math.max(0, Math.min(WIDTH - VAN.w, nx)); }
    if (ny < 0 || ny + VAN.h > HEIGHT) { this.vy = -Math.sign(this.vy); ny = Math.max(0, Math.min(HEIGHT - VAN.h, ny)); }
    if (this.invuln > 0) this.invuln -= delta;
    if (this.hitsHull(nx, ny)) {
      // Bounce back the way it came at 1 px per frame.
      this.vx = -Math.sign(this.vx);
      this.vy = -Math.sign(this.vy);
      if (this.invuln <= 0) this.bump();
    } else {
      this.x = nx; this.y = ny;
    }
    this.place();
    const inside = this.inSpace();
    if (inside !== this.wasInside) { this.wasInside = inside; this.drawSpace(inside); }
    if (inside && this.vx === 0 && this.vy === 0) {
      this.stillMs += delta;
      if (this.stillMs >= PARK_HOLD_MS) this.finish();
    } else this.stillMs = 0;
  }

  /** A little flame on the side opposite the thrust. */
  puff([bx, by]) {
    const dx = this.vx - bx, dy = this.vy - by;
    this.flame.setPosition(Math.round(this.x + VAN.w / 2 - dx * 18), Math.round(this.y + VAN.h / 2 - dy * 10)).setVisible(true);
    this.time.delayedCall(80, () => { if (this.flame.active) this.flame.setVisible(false); });
  }

  bump() {
    this.bumps += 1;
    this.sinceAsk += 1;
    this.invuln = 400;
    audioCall('sfx', 'bonk_hull');
    this.cameras.main.shake(120, 0.004);
    const key = this.textures.exists('word_bonk') ? 'word_bonk' : null;
    const wx = Math.round(this.x + VAN.w / 2), wy = Math.round(this.y - 4);
    const word = key ? this.add.image(wx, wy, key, 0).setDepth(30)
      : this.add.text(wx, wy, 'BONK', { fontFamily: PIXEL_FONT, fontSize: '8px', color: '#f8d820', resolution: 1 }).setOrigin(0.5).setDepth(30);
    this.tweens.add({ targets: word, y: wy - 10, alpha: 0, duration: 500, delay: 200, onComplete: () => word.destroy() });
    if (this.sinceAsk >= ASK_AFTER) this.ask();
  }

  /** After three bumps: the skip, with Lucky's line about it the first time (docs/GAGS_FOURTH_WALL.md). */
  async ask() {
    this.asking = true;
    this.vx = 0; this.vy = 0;
    const ui = services.ui;
    if (!this.asked) {
      this.asked = true;
      await ui.say({ who: 'lucky', text: 'Parking gets a skip button?' });
    }
    if (this.finished) return;
    const i = await ui.choice(['Let Bajonka park it', 'No'], { cancelIndex: 1 });
    if (this.finished) return;
    services.input.consume();
    if (i === 0) {
      this.bajonka = true;
      audioCall('sfx', 'sneeze');
      this.autoPark(700);
    } else {
      this.sinceAsk = 0;
      this.asking = false;
    }
  }

  /** Slide the van into the middle of the space and finish: Bajonka's one paw on the wheel, or ?fast=1. */
  autoPark(ms) {
    this.auto = true;
    const tx = SPACE.x + Math.floor((SPACE.w - VAN.w) / 2), ty = SPACE.y + Math.floor((SPACE.h - VAN.h) / 2);
    const pos = { x: this.x, y: this.y };
    this.tweens.chain({
      targets: pos,
      tweens: [{ x: tx - 40, y: ty, duration: ms * 0.5, ease: 'Sine.easeInOut' }, { x: tx, y: ty, duration: ms * 0.5, ease: 'Sine.easeOut' }],
      onUpdate: () => { this.x = Math.round(pos.x); this.y = Math.round(pos.y); this.place(); },
      onComplete: () => { this.x = tx; this.y = ty; this.place(); this.drawSpace(true); this.finish(); },
    });
  }

  async finish() {
    if (this.finished) return;
    this.finished = true;
    audioCall('sfx', 'validate');
    const set = { 'flags.parked': true, 'flags.bajonkaParked': !!this.bajonka, 'vars.parkTries': this.bumps };
    await new Promise((resolve) => this.time.delayedCall(PARAMS.fast ? 60 : 500, resolve));
    await services.ui.fade('out', PARAMS.fast ? 60 : 250);
    const cb = this.onDone;
    this.scene.stop();
    if (cb) cb({ set });
    services.ui.fade('in', PARAMS.fast ? 60 : 250);
  }
}
