// The duel's own presses, and the ground under the band (docs/chapters/CH08_DESIGN.md "ch08_duel").
//
//   slowPress(scene, enemy) -> 'on' | 'early' | 'late'   hold as his arm comes up, let go when it lands
//   restBar(scene)          -> boolean                   one gray bar of thirteen. True if the player pressed anything
//   new DuelGround(scene)                                the planet filling in along the lip of the stage, and its cracks
//
// `tick(scene)` runs whichever press is open, once a frame, from BattleScene.update.
import { WIDTH, scaleMs } from '../config.js';
import { audioCall } from '../engine/Audio.js';
import { services } from '../engine/services.js';
import { SLOW_MS, SlowHold, armPose, chordOffset } from '../engine/SlowBeat.js';
import { textStyle } from './theme.js';

/** Over the strips, under a menu, and beside him: he sits on the right of the audience. */
const DEPTH_PRESS = 408;
const BAR_Y = 104;
const PRESS_X = 60;
const STEPS = 13;
/** The press that chose REST cannot spoil it. */
const REST_DEAF_MS = 400;
/** A press with a clock of its own starts this far into the bar: nobody waits four seconds to be told to. */
const OWN_HEAD_MS = 1400;
/** This many chords go by with nothing held, and the turn is late. */
const PATIENCE = 3;

const forced = (k) => (typeof window !== 'undefined' && window.__slime ? window.__slime[k] : null);
const hands = () => !!(services.ui && services.ui.autoAdvance);
const timing = () => (services.settings && services.settings.timing) || 'normal';

/** Close whatever press is open (the scene is going away). */
export function dropPress(scene) {
  const p = scene.slowPart;
  if (!p) return;
  scene.slowPart = null;
  for (const o of p.objs) o.destroy();
  p.resolve(p.kind === 'rest' ? false : 'late');
}

function finish(scene, value) {
  const p = scene.slowPart;
  scene.slowPart = null;
  for (const o of p.objs) o.destroy();
  scene.hud.clearMessage();
  p.resolve(value);
}

/** The chord, with no song to keep it: a bar of four seconds from now. */
function ownClock(scene) {
  const t0 = scene.time.now - OWN_HEAD_MS;
  return { read: () => { const at = scene.time.now - t0; return { bar: Math.floor(at / SLOW_MS), inBar: at % SLOW_MS, barMs: SLOW_MS }; } };
}

/**
 * @param {object} [o] `own`: the song is not his (Lucky's SLOW BEAT in any other fight), so the press brings the beat with it
 * @returns {Promise<'on'|'early'|'late'>}
 */
export function slowPress(scene, enemy, { own = false } = {}) {
  const f = forced('beat');
  if (f === 'on' || f === 'off') return Promise.resolve(f === 'on' ? 'on' : 'early');
  if (hands()) return Promise.resolve('on');
  const clock = own ? ownClock(scene) : scene.songClock;
  scene.hud.showMessage(own ? 'Hold when it says so. Let go on NOW.' : 'Hold as his arm comes up. Let go when it lands.', { tip: true });
  services.input?.consume?.();
  const back = scene.add.rectangle(PRESS_X, BAR_Y, 64, 13, 0x10101c, 0.92).setStrokeStyle(1, 0x5c6068).setDepth(DEPTH_PRESS);
  const word = scene.add.text(PRESS_X, BAR_Y - 4, 'WAIT', textStyle('#9aa0a8')).setOrigin(0.5, 0).setDepth(DEPTH_PRESS + 1);
  scene.clickTrack.reset();
  return new Promise((resolve) => {
    scene.slowPart = { kind: 'slow', resolve, objs: [back, word], word, view: enemy && !own ? scene.actors.get(enemy.uid) : null, clock, hold: new SlowHold({ mode: timing(), clock }), until: clock.read().bar + PATIENCE };
  });
}

/** @returns {Promise<boolean>} true when the player pressed something */
export function restBar(scene) {
  const f = forced('rest');
  if (f === 'press' || f === 'rest') return Promise.resolve(f === 'press');
  if (timing() === 'auto' || hands()) return Promise.resolve(false);
  const barMs = scene.songClock.read().barMs;
  scene.hud.showMessage('Press nothing.', { tip: true });
  services.input?.consume?.();
  const w = STEPS * 11 + 7;
  const x0 = 6;
  const back = scene.add.rectangle(x0, BAR_Y - 10, w, 27, 0x10101c, 0.92).setOrigin(0, 0).setStrokeStyle(1, 0x5c6068).setDepth(DEPTH_PRESS);
  const word = scene.add.text(x0 + Math.round(w / 2), BAR_Y - 7, 'REST', textStyle('#9aa0a8')).setOrigin(0.5, 0).setDepth(DEPTH_PRESS + 1);
  const cells = Array.from({ length: STEPS }, (_, i) => scene.add.rectangle(x0 + 5 + i * 11, BAR_Y + 5, 8, 8, 0x2c2c38, 1).setOrigin(0, 0).setDepth(DEPTH_PRESS + 1));
  return new Promise((resolve) => {
    scene.slowPart = { kind: 'rest', resolve, objs: [back, word, ...cells], cells, start: scene.time.now, ms: barMs, step: -1 };
  });
}

/** Once a frame. */
export function tick(scene) {
  const p = scene.slowPart;
  if (!p) return;
  const input = services.input;
  if (p.kind === 'rest') {
    const at = scene.time.now - p.start;
    if (at > REST_DEAF_MS && input && input.justPressed('confirm')) { finish(scene, true); return; }
    const step = Math.min(STEPS - 1, Math.floor((at / p.ms) * STEPS));
    if (step !== p.step) { p.step = step; p.cells.forEach((c, i) => c.setFillStyle(i <= step ? 0x9aa0a8 : 0x2c2c38, 1)); }
    if (at >= p.ms) finish(scene, false);
    return;
  }
  const t = p.clock.read();
  if (p.view && p.view.sprite && p.view.sheet) {
    const key = `${p.view.sheet.key}_${['rest', 'rise', 'up'][armPose(t.inBar, t.barMs)]}`;
    if (p.pose !== key && scene.anims.exists(key)) { p.pose = key; p.view.sprite.play(key); }
  }
  const off = chordOffset(t.inBar, t.barMs);
  const say = Math.abs(off) < 200 ? 'NOW' : armPose(t.inBar, t.barMs) > 0 || p.hold.held ? 'HOLD' : 'WAIT';
  if (p.word.text !== say) p.word.setText(say).setColor(say === 'NOW' ? '#39ff8a' : say === 'HOLD' ? '#f8d820' : '#9aa0a8');
  if (services.settings && services.settings.click && scene.clickTrack.feed(off)) audioCall('sfx', 'count_click', { loud: true });
  if (!p.hold.held) {
    if (input && input.justPressed('confirm')) p.hold.press();
    else if (t.bar >= p.until) finish(scene, 'late');
    return;
  }
  const r = p.hold.tick() || (input && !input.isDown('confirm') ? p.hold.release() : null);
  if (r) finish(scene, r);
}

const SOD = 0x3c8c3c; const SOD_LIT = 0x5cc85c; const DIRT = 0x7c4c2c; const VOID = 0x08080f;
/** Where the stage splits, and how much of it goes each time. */
const BREAKS = [[196, 24], [40, 28], [116, 22]];

/** The lip of the stage, as ground: it fills in from the middle as the band gets it right, and breaks when he is hit. */
export class DuelGround {
  constructor(scene, y, depth) {
    this.scene = scene;
    this.y = y;
    this.g = scene.add.graphics().setDepth(depth);
    this.shown = 0;
    this.cracks = 0;
    this.draw();
  }

  set({ planet = 0, cracks = 0 }) {
    if (cracks > this.cracks) this.fall(BREAKS[cracks - 1]);
    this.cracks = cracks;
    this.scene.tweens.addCounter({ from: this.shown, to: planet, duration: scaleMs(400), onUpdate: (tw) => { this.shown = tw.getValue(); this.draw(); } });
  }

  /** The piece that broke off, going down. */
  fall([x, w]) {
    const r = this.scene.add.rectangle(x, this.y, w, 6, DIRT, 1).setOrigin(0, 0).setDepth(this.g.depth + 1);
    this.scene.tweens.add({ targets: r, y: this.y + 60, angle: 12, alpha: 0, duration: scaleMs(700), ease: 'Quad.easeIn', onComplete: () => r.destroy() });
  }

  draw() {
    const { g, y } = this;
    if (!g.active) return;
    g.clear();
    const half = Math.round((WIDTH / 2) * Math.min(1, this.shown / 100));
    if (half > 0) {
      g.fillStyle(DIRT, 1); g.fillRect(WIDTH / 2 - half, y, half * 2, 6);
      g.fillStyle(SOD, 1); g.fillRect(WIDTH / 2 - half, y, half * 2, 2);
      g.fillStyle(SOD_LIT, 1); for (let x = WIDTH / 2 - half + 2; x < WIDTH / 2 + half; x += 5) g.fillRect(x, y - 1, 1, 1);
    }
    for (let i = 0; i < this.cracks && i < BREAKS.length; i++) {
      const [x, w] = BREAKS[i];
      g.fillStyle(VOID, 1);
      g.fillRect(x, y, w, 7);
      g.fillRect(x - 2, y, 2, 3); g.fillRect(x + w, y, 3, 2);
    }
  }
}
