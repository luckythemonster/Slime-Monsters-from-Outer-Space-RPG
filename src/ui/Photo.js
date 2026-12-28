// The band photo (STORY_BIBLE.md "The whole game", engine/Photos.js): a white-bordered print, the band standing in
// a row on a floor line, the dog at the right end, and a caption in Sharpie on the strip under the picture.
//   drawPhoto(scene, x, y, photo, { scale, depth })  the print, top-left at (x, y); returns a container
//   PhotoCard                                        the chapter's end: black, a shutter, the print, and it is gone
import { services } from '../engine/services.js';
import { dressedSheet } from '../engine/Gear.js';
import { DEPTH, SCREEN_W, SCREEN_H, sfx } from './theme.js';
import { smallText, hasSmallType, SMALL_W } from './SmallType.js';

const BORDER = 3;
const STRIP = 11; // the white under the picture, where the caption goes
const PIC_H = 34;
const FLOOR_H = 6;
const SLOT = 17; // one band member: a 16 px sprite and a pixel of air
const SIDE = 4;
const DOG = 'bajonka';

const FADE_MS = 150;
const DARK_MS = 350; // black before the shutter
const INSTANT_HOLD_MS = 100;

const hex = (s) => parseInt(String(s).replace('#', ''), 16);

/** Width and height of a print at scale 1. */
export function photoSize(photo) {
  const n = photo.who.length + (photo.dog ? 1 : 0);
  return { w: BORDER * 2 + SIDE * 2 + n * SLOT - 1, h: BORDER + PIC_H + STRIP };
}

/**
 * @param {Phaser.Scene} scene
 * @param {number} x left
 * @param {number} y top
 * @param {object} photo engine/Photos.js `photoOf`
 * @param {{ scale?: number, depth?: number }} [opts]
 * @returns {Phaser.GameObjects.Container}
 */
export function drawPhoto(scene, x, y, photo, { scale = 1, depth = DEPTH.WINDOW } = {}) {
  const { w, h } = photoSize(photo);
  const manifest = (services.data && services.data.manifest) || {};
  const box = scene.add.container(x, y).setDepth(depth).setScale(scale);
  const picW = w - BORDER * 2;
  box.add(scene.add.rectangle(0, 0, w, h, 0xf8f8f8, 1).setOrigin(0, 0));
  box.add(scene.add.rectangle(BORDER, BORDER, picW, PIC_H, hex(photo.wall), 1).setOrigin(0, 0));
  box.add(scene.add.rectangle(BORDER, BORDER + PIC_H - FLOOR_H, picW, FLOOR_H, hex(photo.floor), 1).setOrigin(0, 0));
  const feet = BORDER + PIC_H - 2;
  let cx = BORDER + SIDE + 8;
  const stand = (sheet, frame, equip) => {
    if (scene.textures.exists(sheet)) {
      const key = dressedSheet(scene, manifest, sheet, equip || {});
      box.add(scene.add.sprite(cx, feet, key, frame).setOrigin(0.5, 1));
    }
    cx += SLOT;
  };
  for (const who of photo.who) stand(who.sheet, who.frame, who.equip);
  if (photo.dog) stand(DOG, 0, {});
  if (photo.caption && hasSmallType(scene)) {
    const cap = smallText(scene, 0, 0, photo.caption, '#141018');
    cap.setPosition(Math.round((w - photo.caption.length * SMALL_W) / 2), BORDER + PIC_H + 2);
    box.add(cap);
  }
  box.photo = photo;
  return box;
}

/**
 * The chapter's end. Somebody else takes it, a different stranger each time, and is never seen: the screen goes black,
 * a shutter clicks, and the photo is there, with who took it in small type under the print.
 */
export class PhotoCard {
  constructor(ui) {
    this.ui = ui;
    this.state = 'idle';
    this.parts = [];
    this.timers = [];
    this._resolve = null;
  }

  /** @param {object} photo @param {number} ms how long the print stays up */
  show(photo, ms = 2200) {
    return new Promise((resolve) => {
      this._resolve = resolve;
      this.state = 'open';
      this.photo = photo;
      const ui = this.ui;
      const instant = ui.textInstant;
      const rect = ui.add.rectangle(0, 0, SCREEN_W, SCREEN_H, 0x000000, 1).setOrigin(0, 0).setDepth(DEPTH.CAPTION);
      this.parts.push(rect);
      const later = (delay, fn) => { this.timers.push(ui.time.delayedCall(delay, fn)); };
      const click = () => {
        if (this.state !== 'open') return;
        sfx(photo.flash || 'shutter');
        const { w, h } = photoSize(photo);
        const scale = w * 2 <= SCREEN_W - 16 ? 2 : 1;
        const print = drawPhoto(ui, Math.round((SCREEN_W - w * scale) / 2), Math.round((SCREEN_H - h * scale) / 2), photo, { scale, depth: DEPTH.CAPTION + 1 });
        this.parts.push(print);
        if (photo.by && hasSmallType(ui)) {
          const credit = `PHOTO: ${photo.by}`;
          const line = smallText(ui, 0, 0, credit, '#9aa0a8');
          line.setPosition(Math.round((SCREEN_W - credit.length * SMALL_W) / 2), Math.round((SCREEN_H + h * scale) / 2) + 6).setDepth(DEPTH.CAPTION + 1);
          this.parts.push(line);
        }
        this.shown = true;
        if (!instant) ui.flash(photo.flash ? 420 : 120);
        later(instant ? INSTANT_HOLD_MS : Math.max(0, ms | 0), () => this._close(instant ? 0 : FADE_MS));
      };
      if (instant) { click(); return; }
      rect.setAlpha(0);
      ui.tweens.add({ targets: rect, alpha: 1, duration: FADE_MS });
      later(photo.flash ? 0 : FADE_MS + DARK_MS, click); // a badge camera does not wait for anybody
    });
  }

  _close(fade) {
    if (this.state !== 'open') return;
    this.state = 'closing';
    if (fade > 0) this.ui.tweens.add({ targets: this.parts, alpha: 0, duration: fade, onComplete: () => this._finish() });
    else this._finish();
  }

  onAction() { /* nobody hurries a photo */ }

  forceClose() {
    if (this.state === 'closed') return;
    this.state = 'closing';
    this._finish();
  }

  _finish() {
    if (this.state === 'closed') return;
    this.state = 'closed';
    for (const t of this.timers) t.remove(false);
    this.timers = [];
    for (const p of this.parts) { this.ui.tweens.killTweensOf(p); p.destroy(); }
    this.parts = [];
    const r = this._resolve;
    this._resolve = null;
    if (r) r();
  }
}
