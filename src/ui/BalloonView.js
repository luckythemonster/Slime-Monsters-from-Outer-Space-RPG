// Dad's balloons on the HUD (docs/chapters/CH09_DESIGN.md "A balloon"), and the color he takes out of Lucky.
//
//   const view = new BalloonView(scene);
//   await view.press(balloon) -> 'on' | 'off'     the box grows over a status row; confirm on the breath slaps it
//   view.land(uid, text) / view.peel(uid)         what is left sitting on somebody's HP and AMP, and taking it off
//   view.beige(uid, n, max)                       the magenta drains out of the sprite, from the feet up
//   view.tick() once a frame                      view.drop() when the scene goes
//
// It hides numbers. It never sits on the command window while the player is choosing, and it locks nothing.
import { WIDTH, scaleMs } from '../config.js';
import { services } from '../engine/services.js';
import { Balloon, spoken, tail } from '../engine/battle/Balloon.js';
import { SMALL_W, smallText } from './SmallType.js';
import { secondTell, textStyle } from './theme.js';

const MULTILINE = { lineSpacing: 4 };
const DEPTH = 415; // over the windows, the strip and their text
const COLS = 23;
const LINE = 12;
const FULL_W = COLS * 8 + 12;
const RIGHT = 248;
const ROW_W = 58;
const BOX = { fill: 0xe8c890, edge: 0x8c6c40, ink: '#3c2c18' };
const PAPER = { fill: 0xe8e4d4, edge: 0x5c6068, ink: '#24242c' };
const BREATH = 0xf8d820;
const TIP = 'When the edge flashes, press Z to slap it.';
/** What each of Lucky's colors turns into. The line, the eyes and whatever they are wearing stay as they are. */
const TO_BEIGE = {
  ff5fd2: 'e8c890', ff66c8: 'd8b478', ff1aa0: 'c89c60', b0308c: 'a07c50', '8a0a5a': '6c5030', ff9ae6: 'f8e8c8',
};

const forced = () => (typeof window !== 'undefined' && window.__slime ? window.__slime.slap : null);
const timing = () => (services.settings && services.settings.timing) || 'normal';

function wrap(text, cols) {
  const lines = [''];
  for (const w of String(text).split(' ')) {
    const cur = lines[lines.length - 1];
    if (cur && cur.length + 1 + w.length > cols) lines.push(w);
    else lines[lines.length - 1] = cur ? `${cur} ${w}` : w;
  }
  return lines;
}

export class BalloonView {
  constructor(scene) {
    this.scene = scene;
    this.open = null;
    this.rows = new Map();
    this.drained = null;
    this.learned = false;
    this.earlySaid = false;
  }

  /** The top of a member's row in the status window. */
  rowY(uid) {
    const i = this.scene.model.party().findIndex((c) => c.uid === uid);
    return this.scene.hud.statusRows[Math.max(0, i)].y - 2;
  }

  /** @returns {Promise<'on'|'off'>} */
  press(b) {
    const s = this.scene;
    const f = forced();
    const hands = !!(services.ui && services.ui.autoAdvance);
    const mode = timing();
    const look = b.paper ? PAPER : BOX;
    const lines = wrap(b.text, COLS);
    const g = s.add.graphics().setDepth(DEPTH);
    const text = s.add.text(0, 0, '', textStyle(look.ink, MULTILINE)).setDepth(DEPTH + 1);
    const tell = s.add.text(0, 0, '!', textStyle('#d83030')).setDepth(DEPTH + 1).setVisible(false);
    const answer = f === 'hit' || f === 'miss' ? f : hands || mode === 'auto' ? 'hit' : null;
    if (!this.learned) s.hud.showMessage(TIP, { tip: true });
    services.input?.consume?.();
    s.clickTrack.reset();
    return new Promise((resolve) => {
      this.open = { b, look, lines, g, text, tell, answer, resolve, bottom: this.rowY(b.who) + LINE, judge: new Balloon({ mode, grow: b.grow }), start: s.time.now, seen: '', inhaled: false };
      this.tick();
    });
  }

  tick() {
    this.follow();
    const o = this.open;
    if (!o) return;
    const s = this.scene;
    const quick = s.time.timeScale > 1 || (services.ui && services.ui.autoAdvance) ? 4 : 1;
    const ms = (s.time.now - o.start) * quick;
    const { phase, share } = o.judge.read(ms);
    this.draw(o, share, phase === 'breath' && Math.floor(ms / 70) % 2 === 0);
    o.tell.setVisible(phase === 'breath' && secondTell());
    if (phase === 'grow') {
      const t = spoken(o.b.text, share);
      if (t.length !== o.seen.length && t.length % 3 === 0) s.sfx('caption_tick', null, { volume: 0.35, pitch: 0.7 });
      o.seen = t;
    } else if (!o.inhaled) { o.inhaled = true; s.sfx('gasp', 'whoosh', { volume: 0.6 }); }
    if (services.settings && services.settings.click) s.click(ms - o.judge.grow);
    if (o.answer) {
      if (phase === 'breath' && o.answer === 'hit') this.close('on');
      else if (phase === 'done') this.close('off');
      return;
    }
    const input = services.input;
    if (input && input.justPressed('confirm')) {
      const r = o.judge.press(ms);
      if (r === 'slap') { this.close('on'); return; }
      if (r === 'early') this.swing(false);
      if (r === 'early' && !this.earlySaid) { this.earlySaid = true; s.hud.showMessage("He hasn't got to the point yet."); }
    }
    if (phase === 'done') this.close('off');
  }

  /** The box: it opens on the row it is for, and goes up and to the left from there as he talks. */
  draw(o, share, lit) {
    const w = Math.round(ROW_W + (FULL_W - ROW_W) * Math.min(1, share * 1.4));
    const tall = o.lines.length * LINE + 6;
    const h = Math.round(LINE + (tall - LINE) * Math.min(1, share * 1.4));
    const x = RIGHT - w, y = o.bottom - h;
    o.g.clear();
    o.g.fillStyle(lit ? BREATH : o.look.edge, 1).fillRect(x - 1, y - 1, w + 2, h + 2);
    o.g.fillStyle(o.look.fill, 1).fillRect(x + 1, y + 1, w - 2, h - 2);
    if (lit) o.g.lineStyle(1, 0xf8f8f8, 1).strokeRect(x - 2, y - 2, w + 4, h + 4);
    // The text is wrapped once, for the whole sentence, so a word never jumps rows while he says it.
    let left = spoken(o.b.text, share).length;
    const cols = Math.floor((w - 10) / 8);
    const out = [];
    for (const l of o.lines) { if (left <= 0) break; out.push(l.slice(0, Math.min(left, cols))); left -= l.length + 1; }
    o.text.setPosition(x + 5, y + 4).setText(out.slice(0, Math.max(1, Math.floor((h - 2) / LINE))).join('\n'));
    o.tell.setPosition(x + w - 11, y + h - 11);
  }

  close(result) {
    const o = this.open;
    if (!o) return;
    this.open = null;
    if (result === 'on') { this.learned = true; this.swing(true); this.tear(o); } else for (const x of [o.g, o.text]) x.destroy();
    o.tell.destroy();
    this.scene.hud.clearMessage();
    o.resolve(result);
  }

  /** Lucky's arm, in from the left. It goes through the box or it takes it along. */
  swing(hit) {
    const s = this.scene;
    const y = (this.open ? this.open.bottom : 196) - 22;
    const arm = s.add.container(-130, y).setDepth(DEPTH + 3);
    for (const [x, dy, w, h, color] of [[0, 3, 110, 8, 0x141018], [108, 0, 20, 14, 0x141018], [0, 4, 110, 6, 0xff5fd2], [109, 1, 18, 12, 0xff5fd2], [109, 1, 18, 2, 0xff9ae6]]) arm.add(s.add.rectangle(x, dy, w, h, color, 1).setOrigin(0, 0));
    s.sfx(hit ? 'squelch' : 'whoosh', 'slime_pop');
    if (hit) s.shakeFor(1, scaleMs(120));
    s.tweens.add({ targets: arm, x: hit ? 70 : 100, duration: scaleMs(90), yoyo: true, hold: hit ? 60 : 200, onUpdate: () => { arm.x = Math.round(arm.x); }, onComplete: () => arm.destroy() });
  }

  /** The box comes off, and the rest of the sentence with it. */
  tear(o) {
    this.scene.tweens.add({ targets: [o.g, o.text], x: `+=${WIDTH}`, y: '-=40', duration: scaleMs(260), ease: 'Quad.easeIn', onComplete: () => { o.g.destroy(); o.text.destroy(); } });
  }

  land(uid, text) {
    this.peel(uid, true);
    const s = this.scene;
    const y = this.rowY(uid);
    // TIMING on WIDE or AUTO: the numbers show through it.
    const alpha = timing() === 'normal' ? 1 : 0.45;
    const g = s.add.graphics().setDepth(DEPTH - 2).setAlpha(alpha);
    g.fillStyle(BOX.edge, 1).fillRect(RIGHT - ROW_W, y, ROW_W, LINE);
    g.fillStyle(BOX.fill, 1).fillRect(RIGHT - ROW_W + 1, y + 1, ROW_W - 2, LINE - 2);
    const t = smallText(s, RIGHT - ROW_W + 3, y + 2, tail(text, Math.floor((ROW_W - 5) / SMALL_W)), BOX.ink).setDepth(DEPTH - 1).setAlpha(alpha === 1 ? 1 : 0.6);
    this.rows.set(uid, [g, t]);
    s.sfx('thud_word', 'hit', { volume: 0.7 });
  }

  peel(uid, quiet = false) {
    const objs = this.rows.get(uid);
    if (!objs) return;
    this.rows.delete(uid);
    if (quiet) { for (const o of objs) o.destroy(); return; }
    this.scene.sfx('tear', 'whoosh', { volume: 0.5 });
    this.scene.tweens.add({ targets: objs, y: '+=40', alpha: 0, duration: scaleMs(260), ease: 'Quad.easeIn', onComplete: () => { for (const o of objs) o.destroy(); } });
  }

  /** `n` of `max` steps: that much of the sprite is beige, from the feet up. */
  beige(uid, n, max) {
    if (this.drained) { this.drained.over?.destroy(); this.drained = null; }
    if (n > 0) this.drained = { uid, share: n / max, over: null, key: null };
    this.follow();
  }

  /** The beige half stands exactly where the sprite does, on the same frame, whatever they are doing or wearing. */
  follow() {
    const d = this.drained;
    if (!d) return;
    const v = this.scene.actors.get(d.uid);
    const spr = v && v.sprite;
    if (!spr || !spr.active || v.sheet.kind === 'placeholder') return;
    if (!d.over || !d.over.active || d.key !== spr.texture.key) {
      d.over?.destroy();
      d.key = spr.texture.key;
      d.over = this.scene.add.sprite(0, 0, beigeTexture(this.scene, d.key), spr.frame.name).setOrigin(0.5, 1);
      v.root.addAt(d.over, v.root.getIndex(spr) + 1);
    }
    const h = spr.frame.height;
    const cut = Math.round(h * (1 - d.share));
    d.over.setFrame(spr.frame.name).setPosition(spr.x, spr.y).setAngle(spr.angle).setScale(spr.scaleX, spr.scaleY).setFlipX(spr.flipX).setAlpha(spr.alpha).setVisible(spr.visible);
    d.over.setCrop(0, cut, spr.frame.width, h - cut);
  }

  drop() {
    if (this.open) { const o = this.open; this.open = null; o.resolve('off'); }
    this.rows.clear();
    this.drained = null;
  }
}

/** The same sheet with the pink taken out, made once for each thing Lucky can be wearing. */
function beigeTexture(scene, key) {
  const out = `${key}~beige`;
  if (scene.textures.exists(out)) return out;
  const from = scene.textures.get(key);
  const src = from.getSourceImage();
  const tex = scene.textures.createCanvas(out, src.width, src.height);
  if (!tex) return key;
  tex.draw(0, 0, src, false);
  const ctx = tex.getContext();
  const img = ctx.getImageData(0, 0, src.width, src.height);
  for (let i = 0; i < img.data.length; i += 4) {
    const to = img.data[i + 3] && TO_BEIGE[((img.data[i] << 16) | (img.data[i + 1] << 8) | img.data[i + 2]).toString(16).padStart(6, '0')];
    if (to) for (let k = 0; k < 3; k++) img.data[i + k] = parseInt(to.slice(k * 2, k * 2 + 2), 16);
  }
  ctx.putImageData(img, 0, 0);
  tex.refresh();
  for (const name of from.getFrameNames()) { const f = from.get(name); tex.add(Number(name), 0, f.cutX, f.cutY, f.cutWidth, f.cutHeight); }
  return out;
}

export default BalloonView;
