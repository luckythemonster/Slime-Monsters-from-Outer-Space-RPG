// Kurt's beat on the ground, and the pieces of town over the gaps (docs/chapters/CH08_DESIGN.md "PUT IT BACK").
//
//   "slowBeat": true                          a map on one chord every four seconds
//   "landmarks": [{ "id", "sheet", "x", "y", "w", "h", "keep"?, "condition"?, "script"?, "onDown"? }]
//
// A ring runs in from the edge of the screen and closes on the band as the chord lands. Facing a landmark, CONFIRM is
// held as his arm comes up and let go when it lands (engine/SlowBeat.js judges it). A landmark that has been brought
// down asks once whether it stays. The rules are in engine/Landmark.js; this draws them and runs the hold.
import { TILE, DEPTH, WIDTH, HEIGHT, PIXEL_FONT, scaleMs } from '../config.js';
import { audioCall } from '../engine/Audio.js';
import { services } from '../engine/services.js';
import { evaluate } from '../engine/Conditions.js';
import { leaderOf } from '../engine/Party.js';
import { nextFor } from '../engine/NextLine.js';
import { facedLandmark, landmarkState, landmarksOf, setLandmark } from '../engine/Landmark.js';
import { SLOW_BPM, SlowHold, armPose, chordOffset } from '../engine/SlowBeat.js';
import { BeatClock } from '../engine/battle/BeatClock.js';
import { ClickTrack } from '../engine/battle/ClickTrack.js';

/** On the ground, under everybody. The same shelf a clause lies on. */
const FLOOR = DEPTH.DECO + 0.5;
/** How far up a loose landmark hangs, and how long one swing of it takes. */
const HANG = 22;
const TURN_MS = 700;
const TURN = [1, 0, 1, 2];
/** The ring is on screen for this long before the chord. */
const RING_MS = 1300;
const INK = 0xc8ccd4;
/** After this many misses in a row Diego counts the next chord out loud. */
const COUNT_AFTER = 3;

const later = (scene, ms) => new Promise((resolve) => scene.time.delayedCall(ms, resolve));

export class SlowGround {
  /** @param {Phaser.Scene} scene ExploreScene @param {object} def the map's `slowBeat` */
  constructor(scene, def = {}) {
    this.scene = scene;
    this.def = def;
    const a = services.audio;
    this.clock = new BeatClock({
      bpm: SLOW_BPM, beatsPerBar: 4, now: () => scene.time.now,
      song: () => { try { const s = a && typeof a.beatInfo === 'function' ? a.beatInfo() : null; return s && s.barDur === 4 ? s : null; } catch { return null; } },
    });
    this.click = new ClickTrack();
    /** What is on the ground or over it, by landmark id: `{ l, img, shade, y, busy }`. */
    this.up = new Map();
    this.ring = scene.add.graphics().setScrollFactor(0).setDepth(FLOOR + 0.1);
    this.ring.isFx = true;
    this.objects = new Set();
    this.plate = null;
    this.hold = null;
    this.holding = null;
    this.bar = null;
    this.chords = 0;
    this.misses = 0;
    this.last = null;
    this.listening = false;
  }

  destroy() {
    this.gone = true;
    this.ring.destroy();
    for (const v of this.up.values()) { v.img.destroy(); v.shade.destroy(); }
    this.up.clear();
    for (const o of this.objects) o.destroy();
    this.objects.clear();
    this.showPlate(false);
    if (this.listening) audioCall('setMusicThin', 0);
    if (this.holding) this.settle('early');
  }

  keep(o) { this.objects.add(o); return o; }
  drop(o) { this.objects.delete(o); o.destroy(); }

  ok(l) { return !l.condition || evaluate(l.condition, this.scene.state); }

  /** Draw what should be there and take away what should not. */
  refresh() {
    const { scene } = this;
    for (const l of landmarksOf(scene.mapDef)) {
      const how = landmarkState(scene.state, l.id);
      const want = how !== 'gone' && (how === 'down' || this.ok(l));
      const v = this.up.get(l.id);
      if (v && v.busy) continue;
      if (!want) { if (v) { v.img.destroy(); v.shade.destroy(); this.up.delete(l.id); } continue; }
      const view = v || this.make(l);
      if (how === 'down') this.lay(view); else this.hang(view);
    }
  }

  make(l) {
    const { scene } = this;
    const cx = Math.round((l.x + l.w / 2) * TILE);
    const foot = (l.y + l.h) * TILE;
    const shade = scene.add.ellipse(cx, foot - Math.round(l.h * TILE / 2), l.w * TILE - 14, l.h * TILE - 26, 0x000000, 0.35).setDepth(FLOOR - 0.1);
    const img = scene.add.sprite(cx, foot, l.sheet, 1).setOrigin(0.5, 1);
    const view = { l, img, shade, cx, foot, busy: false, phase: (l.x * 7 + l.y * 3) % 4 };
    this.up.set(l.id, view);
    return view;
  }

  hang(v) { v.img.setDepth(DEPTH.OVER - 1).setVisible(true); v.shade.setVisible(true); }
  lay(v) { v.img.setDepth(FLOOR).setPosition(v.cx, v.foot).setFrame(1).setAngle(0).setAlpha(1).setVisible(true); v.shade.setVisible(false); }

  /** The landmark the band is standing in front of, still turning, or null. */
  faced() {
    const { scene } = this;
    const p = scene.player;
    return p ? facedLandmark(scene.state, scene.mapDef, p.tileX, p.tileY, p.facing, (l) => this.ok(l) && !(this.up.get(l.id) || {}).busy) : null;
  }

  /** One frame. `live`: the player has control. The beat never stops for anything. */
  update(live) {
    const { scene } = this;
    const t = this.clock.read();
    if (this.bar !== null && t.bar !== this.bar) this.chord();
    this.bar = t.bar;
    this.drawRing(t);
    const now = scene.time.now;
    for (const v of this.up.values()) {
      if (v.busy || landmarkState(scene.state, v.l.id) === 'down') continue;
      const k = Math.floor(now / TURN_MS + v.phase) % TURN.length;
      v.img.setFrame(TURN[k]);
      v.img.setPosition(v.cx, v.foot - HANG - Math.round(3 * Math.sin(now / 900 + v.phase)));
    }
    const near = this.holding || (live && !scene.player.moving && this.faced());
    this.showPlate(!!near, t);
    if (!this.holding) return;
    if (services.settings && services.settings.click && this.click.feed(chordOffset(t.inBar, t.barMs))) audioCall('sfx', 'count_click', { loud: true });
    const r = this.hold.tick() || (services.input && !services.input.isDown('confirm') ? this.hold.release() : null);
    if (r) this.settle(r);
  }

  /** The chord lands: everything over a gap goes a pixel toward him, and the word goes by at the top of the screen. */
  chord() {
    const { scene } = this;
    this.chords += 1;
    if (!services.audio || !this.clock.usingSong) audioCall('sfx', 'kurt_chord_far', { volume: this.def.near ? 0.6 : 0.35 });
    if (services.ui && services.ui.isBusy && services.ui.isBusy()) return;
    const w = this.keep(scene.add.text(WIDTH / 2, 6, 'D O O O O M', { fontFamily: PIXEL_FONT, fontSize: '8px', color: '#9aa0a8', resolution: 1 }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(DEPTH.OVER + 1).setAlpha(0.8));
    w.isFx = true;
    w.setShadow(1, 1, '#141018', 0, false, true);
    scene.tweens.add({ targets: w, alpha: 0, duration: 1100, onComplete: () => this.drop(w) });
  }

  /** The ring: from the edge of the screen to the band's feet, closing on the chord. */
  drawRing(t) {
    const g = this.ring;
    g.clear();
    const p = this.scene.player;
    if (!p || !p.active) return;
    const left = t.barMs - t.inBar;
    const cam = this.scene.cameras.main;
    const x = Math.round(p.x - cam.scrollX);
    const y = Math.round(p.y - cam.scrollY) - 3;
    if (left < RING_MS) {
      const k = left / RING_MS;
      const w = Math.round(14 + k * WIDTH * 0.9);
      g.lineStyle(1, INK, 0.25 + 0.5 * (1 - k));
      g.strokeEllipse(x, y, w, Math.round(w * 0.55), 40);
    } else if (t.inBar < 260) {
      g.lineStyle(2, 0xf8f8f8, 0.7 * (1 - t.inBar / 260));
      g.strokeEllipse(x, y, 16, 9, 20);
    }
  }

  /** Kurt's arm, small, going up and down with the chord, and which half of the press this is. */
  showPlate(on, t = null) {
    const { scene } = this;
    if (!on) { if (this.plate) { for (const o of this.plate.all) o.destroy(); this.plate = null; } return; }
    if (!this.plate) {
      const x = WIDTH - 46; const y = 20;
      const back = scene.add.rectangle(x, y, 42, 48, 0x10101c, 0.9).setOrigin(0, 0).setStrokeStyle(1, 0x5c6068);
      const arm = scene.add.sprite(x + 5, y + 3, 'obj_kurt_arm', 0).setOrigin(0, 0);
      const word = scene.add.text(x + 21, y + 37, '', { fontFamily: PIXEL_FONT, fontSize: '8px', color: '#f8d820', resolution: 1 }).setOrigin(0.5, 0);
      const all = [back, arm, word];
      all.forEach((o, i) => { o.setScrollFactor(0).setDepth(DEPTH.OVER + 42 + i); o.isFx = true; });
      this.plate = { all, arm, word };
    }
    const pose = armPose(t.inBar, t.barMs);
    this.plate.arm.setFrame(pose);
    const off = chordOffset(t.inBar, t.barMs);
    const word = Math.abs(off) < 200 ? 'NOW' : pose > 0 || this.holding ? 'HOLD' : 'WAIT';
    if (this.plate.word.text !== word) this.plate.word.setText(word).setColor(word === 'NOW' ? '#39ff8a' : word === 'HOLD' ? '#f8d820' : '#9aa0a8');
  }

  // ---- the hold ----------------------------------------------------------------------------------------

  /** CONFIRM in front of a landmark. True when this answered. */
  take() {
    const l = this.faced();
    if (!l) return false;
    this.bring(l);
    return true;
  }

  async bring(l) {
    const { scene } = this;
    scene.lockInput(true);
    try {
      const saw = `ch08_saw_${l.id}`;
      if (l.script && !scene.state.flags[saw]) {
        scene.state.set(`flags.${saw}`, true);
        await scene.runner.run(l.script);
        return; // the press that read the line is not the one that holds
      }
      const r = await this.press(l);
      this.last = r;
      if (this.gone) return;
      if (r === 'on') { this.misses = 0; await this.down(l); return; }
      this.misses += 1;
      await this.miss(l, r);
    } finally { scene.lockInput(false); }
  }

  /** 'on', 'early' or 'late'. `__slime.beat` forces 'on' or 'off' (early), and autoAdvance lands it. */
  press(l) {
    const forced = typeof window !== 'undefined' && window.__slime ? window.__slime.beat : null;
    if (forced === 'on' || forced === 'off') return Promise.resolve(forced === 'on' ? 'on' : 'early');
    if (services.ui && services.ui.autoAdvance) return Promise.resolve('on');
    this.hold = new SlowHold({ mode: (services.settings && services.settings.timing) || 'normal', clock: this.clock });
    this.hold.press();
    this.click.reset();
    this.holding = l;
    if (this.misses >= COUNT_AFTER) this.count();
    return new Promise((resolve) => { this.resolve = resolve; });
  }

  settle(r) {
    const f = this.resolve;
    this.resolve = null; this.holding = null; this.hold = null;
    if (f) f(r);
  }

  /** Diego counts one chord out loud: "And..." as the arm goes up, "now." as it lands. */
  count() {
    const t = this.clock.read();
    const left = Math.max(0, -this.hold.offset());
    const say = (text, at) => this.scene.time.delayedCall(at, () => { if (!this.gone) this.float(text, 900); });
    say('And...', Math.max(0, left - Math.min(1200, t.barMs / 3)));
    say('now.', left);
  }

  float(text, ms) {
    const { scene } = this;
    const p = scene.player;
    if (!p || !p.active) return;
    const o = this.keep(scene.add.text(p.x, p.y - 34, text, { fontFamily: PIXEL_FONT, fontSize: '8px', color: '#f8f8f8', backgroundColor: '#10101c', padding: { x: 3, y: 2 }, resolution: 1 }).setOrigin(0.5, 0).setDepth(DEPTH.OVER + 3));
    scene.time.delayedCall(ms, () => this.drop(o));
  }

  tween(v, props, ms, ease = 'Linear') {
    return new Promise((resolve) => this.scene.tweens.add({
      targets: v.img, ...props, duration: scaleMs(ms), ease,
      onUpdate: () => { v.img.x = Math.round(v.img.x); v.img.y = Math.round(v.img.y); }, onComplete: resolve, onStop: resolve,
    }));
  }

  dust(v) {
    const { scene } = this;
    const w = v.l.w * TILE;
    for (let i = 0; i < 12; i++) {
      const side = i % 2 ? 1 : -1;
      const o = this.keep(scene.add.rectangle(v.cx + side * (w / 2 - (i % 3) * 4), v.foot - ((i * 11) % (v.l.h * TILE)), 2, 2, 0xc89060, 1).setDepth(DEPTH.OVER - 1));
      scene.tweens.add({ targets: o, x: o.x + side * (8 + (i % 4) * 4), alpha: 0, duration: scaleMs(420), onComplete: () => this.drop(o) });
    }
  }

  async down(l) {
    const { scene } = this;
    const v = this.up.get(l.id);
    if (!v) return;
    v.busy = true;
    v.img.setFrame(1);
    await this.tween(v, { y: v.foot }, 180, 'Quad.easeIn');
    if (this.gone) return;
    audioCall('sfx', 'landmark_thud');
    scene.shake(scaleMs(260), 0.02, 2);
    this.lay(v);
    this.dust(v);
    await later(scene, scaleMs(420));
    if (this.gone) return;
    const stay = l.keep || (await services.ui.choice(['[Set it down]', '[Let it go]'], { cancelIndex: 0 })) !== 1;
    if (stay) {
      setLandmark(scene.state, l.id, 'down');
    } else {
      setLandmark(scene.state, l.id, 'gone');
      this.hang(v);
      v.shade.setVisible(false);
      audioCall('sfx', 'landmark_lift');
      await this.tween(v, { y: v.foot - 120, x: v.cx + 10, alpha: 0 }, 1500, 'Quad.easeIn');
    }
    v.busy = false;
    if (this.gone) return;
    scene.refreshConditions();
    const id = stay ? l.onDown : l.onGone;
    if (id) await scene.runner.run(id);
  }

  async miss(l, r) {
    const { scene } = this;
    const v = this.up.get(l.id);
    if (!v) return;
    v.busy = true;
    if (r === 'late') {
      // It lands crooked, slides, and lifts off.
      v.img.setFrame(2);
      await this.tween(v, { y: v.foot - 4 }, 160, 'Quad.easeIn');
      if (this.gone) return;
      audioCall('sfx', 'landmark_scrape');
      await this.tween(v, { x: v.cx + 7 }, 260, 'Quad.easeOut');
    } else {
      audioCall('sfx', 'landmark_lift', { volume: 0.5 });
      await this.tween(v, { y: v.foot - HANG + 9 }, 120);
    }
    if (this.gone) return;
    await this.tween(v, { x: v.cx, y: v.foot - HANG }, 380, 'Quad.easeOut');
    v.busy = false;
    if (this.gone || scene.state.flags.ch08_notYet || r !== 'early') return;
    scene.state.set('flags.ch08_notYet', true);
    await scene.runner.run([{ say: "He's not there yet, man.", who: 'diego' }], { scriptId: 'ch08_not_yet' });
  }

  // ---- [Listen] ----------------------------------------------------------------------------------------

  /** Diego in front, on open ground: everything drops but the chord, and the dust runs the way to go. */
  listen() {
    const { scene } = this;
    const lead = leaderOf(scene.state);
    if (!lead || lead.id !== 'diego' || this.listening) return false;
    this.listening = true;
    scene.lockInput(true);
    audioCall('setMusicThin', 9);
    const p = scene.player;
    const next = nextFor(scene.mapDef, scene.state);
    const at = next && Array.isArray(next.at) ? next.at : null;
    const dx = at ? at[0] - p.tileX : 0;
    const dy = at ? at[1] - p.tileY : -1;
    const n = Math.hypot(dx, dy) || 1;
    this.heard = { dx: dx / n, dy: dy / n };
    for (let i = 0; i < 18; i++) {
      const lane = ((i % 5) - 2) * 3;
      const o = this.keep(scene.add.rectangle(p.x - (dy / n) * lane, p.y - 4 + (dx / n) * lane, 2, 2, i % 3 ? 0xc89060 : 0xf0dcb0, 1).setDepth(DEPTH.OVER - 1).setAlpha(0));
      scene.tweens.add({ targets: o, alpha: { from: 1, to: 0 }, x: Math.round(o.x + (dx / n) * 78), y: Math.round(o.y + (dy / n) * 78), delay: scaleMs(i * 45), duration: scaleMs(620), onComplete: () => this.drop(o) });
    }
    later(scene, scaleMs(1500)).then(() => {
      audioCall('setMusicThin', 0);
      this.listening = false;
      scene.lockInput(false);
    });
    return true;
  }

  /** Something a long way up, going north. */
  async pass({ sprite, ms = 7000, x = 0.7 }) {
    const { scene } = this;
    const o = this.keep(scene.add.image(Math.round(WIDTH * x), HEIGHT + 30, sprite).setScrollFactor(0).setDepth(DEPTH.OVER + 1));
    o.isFx = true;
    await new Promise((resolve) => scene.tweens.add({ targets: o, y: -30, x: Math.round(WIDTH * x) - 24, duration: scaleMs(ms), onUpdate: () => { o.x = Math.round(o.x); o.y = Math.round(o.y); }, onComplete: resolve, onStop: resolve }));
    if (!this.gone) this.drop(o);
  }

  debugState() {
    return { bar: this.bar, chords: this.chords, holding: this.holding ? this.holding.id : null, last: this.last, misses: this.misses, listening: this.listening, heard: this.heard || null, faced: (this.faced() || {}).id || null, plate: !!this.plate, inBar: this.clock.read().inBar, up: [...this.up.values()].map((v) => ({ id: v.l.id, x: v.img.x, y: v.img.y, foot: v.foot, busy: v.busy })) };
  }
}
