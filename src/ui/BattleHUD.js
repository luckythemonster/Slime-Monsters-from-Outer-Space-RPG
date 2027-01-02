// Battle HUD (docs/DESIGN.md "Battle system", design_feel.md "Battle HUD"): SETLIST strip, PUNK
// meter, enemy-name / scan windows, the 2×3 command window, the party status window, cursor menus
// (riff / item / noise submenus with right-aligned costs and grayed reasons), the target hand, the
// message strip and the SET BREAK rewards window. Everything sits on whole pixels. Windows are the
// shared 9-slice `Window` from the ui atlas; menus are driven by `onAction(action)` which the
// BattleScene feeds from Input.justPressed each frame.
// Chapter 3 (docs/chapters/CH03_DESIGN.md "UI and presentation") adds the room's word under the PUNK meter and the
// paper slip that covers it during the set, an enemy's bar plate, gray targets that say why, the TALK list's potato
// mark, BAJONKA's legend on the edge of Lucky's command window and the deadline tag on the party window's.
import Phaser from 'phaser';
import Window from './Window.js';
import { COLORS, CHAR_W, FONT_SIZE, LINE_H, textStyle, sfx, plateName, wrapWords, secondTell, DEPTH as UI_DEPTH } from './theme.js';
import { UI_KEY } from './atlas.js';
import { services } from '../engine/services.js';
import { scaleMs, WIDTH } from '../config.js';
import { jammies } from '../engine/Practice.js';
import { smallText, hasSmallType, SMALL_W, SMALL_LINE_H } from './SmallType.js';
import CardPanel from './CardPanel.js';
import TermsPanel from './TermsPanel.js';
import { toonDamagePct } from '../engine/battle/formulas.js';
import { WORD_INK, letterInk } from '../engine/Noise.js';

/** The cancel key as the player sees it: X on the keys, B on a pad. */
export function cancelKeyLabel() { return services.input && services.input.lastDevice === 'pad' ? 'B' : 'X'; }

// DESIGN.md "Battle HUD pixel map". The RIFF/ITEM/NOISE submenu is x 8..200 (18 characters plus a
// right-aligned cost; a longer row is set in small type) and sits over the stage at y 24..84, so the audience and the hover hint in the message strip
// (y 144) both stay in view.
export const LAYOUT = {
  strip: { h: 25, alpha: 0.72 }, // the dark band behind the SETLIST, the lamp and the PUNK meter
  setlistY: 4,
  meter: { x: 152, y: 14, w: 96, h: 8, segments: 4, labelX: 152, labelY: 4 },
  enemyName: { x: 8, y: 14, w: 128, h: 20 },
  scan: { x: 8, y: 26, w: 168, h: 48 },
  message: { x: 8, y: 144, w: 240, h: 14 },
  command: { x: 8, y: 160, w: 112, h: 56, cols: 2, rowH: 16, pad: 8, colW: 54 }, // 8 px clear inside every edge
  // Three columns with air between them: a 7-letter name, HP now (three digits, over a bar of what is left
  // once any is gone) and AMP. Statuses are over the band's heads on the stage, not in here.
  status: { x: 120, y: 160, w: 128, h: 56, rowH: 12, nameX: 128, hpX: 217, ampX: 240, breathX: 189, bar: { dy: 8, w: 24, h: 2 } },
  submenu: { x: 8, y: 24, w: 192, h: 60, rows: 4 }, // over the stage, so the audience stays in view while you pick
  rewards: { x: 40, y: 52, w: 176, h: 120 },
  // The beat lamp (docs/chapters/CH02_DESIGN.md "UI and presentation"): four 6x6 pips under the SETLIST strip,
  // the first a cymbal; GROOVE pips under it in the Riot Solo. During a timed action it doubles at the centre.
  lamp: { x: 100, y: 18, pip: 6, gap: 3, grooveY: 27, bigY: 84 },
  // Sticky's lamp (docs/chapters/CH03_DESIGN.md "The 13-step grid"): thirteen 4 px pips in five groups, 3 3 3 2 2,
  // one pixel inside a group and three between groups. The first pip of each group is an accent, and taller.
  lamp13: { x: 91, y: 17, pip: 3, pipH: 6, accentH: 8, gap: 1, groupGap: 3, groups: [3, 3, 3, 2, 2] },
  // The lip of the stage, between the band and the audience: up to two bars (the Dome's SHIELD and DONENESS).
  // `at: 'top'` hangs a bar under the PUNK meter, for a fight whose enemy talks: its bubble needs the lip.
  stageBar: { y: 86, topY: 25, h: 7, left: { x: 8 }, right: { x: 132 }, w: 116, barW: 56 },
  // The room's word: ten 8 px letters under the PUNK meter, on a dark plate as on the map. The slip is the set's:
  // one strip of paper, one line.
  word: { x: 152, y: 24, pad: 2, h: 12 },
  slip: { x: 100, y: 23, w: 148, h: 11 },
  // An enemy's bar: the bar and its number, the label under them. The first plate is left of the lamp, under whatever
  // is written there; the second is across from it, under the PUNK meter, unless something of the room's hangs there.
  bar: { x: 8, y: 14, rightX: 166, rightY: 25, w: 82, h: 21, barW: 50, barH: 6, gap: 22 },
  // The note under the SETLIST (NEXT: SORBET): two rows, broken at the colon, when it would run into the lamp.
  note: { x: 8, y: 13, rowH: 8, cols: 13 },
  // Tabs that sit on the top edge of the two windows: BAJONKA's legend on Lucky's, the deadline on the party's.
  legend: { x: 16, y: 155, h: 10 },
  deadline: { right: 244, y: 155, h: 10 },
};
/** Pale green: a bar that TALK moves, and the whisper window (ui/DialogueBox.js). */
export const PALE_GREEN = 0xa8f0b8;

/**
 * Where the room's word is drawn in battle: its plate, or during the set the slip over it. Status icons over the
 * band's heads keep clear of it (scenes/BattleScene.js refreshIcons).
 * @param {{max: number, stage?: boolean}} noise the model's noise record
 */
export function wordPlate(noise) {
  if (noise && noise.stage) { const S = LAYOUT.slip; return { x: S.x, y: S.y, w: S.w + 1, h: S.h + 1 }; }
  const L = LAYOUT.word;
  return { x: L.x - L.pad - 1, y: L.y - L.pad, w: (noise ? noise.max : 10) * CHAR_W + 2 * L.pad + 2, h: L.h };
}
/** The note under the SETLIST as it is drawn: one row while it clears the lamp, else its label over its value. */
export function noteLines(text) {
  const t = String(text ?? '');
  const colon = t.indexOf(': ');
  if (t.length <= LAYOUT.note.cols || colon < 0) return [t.slice(0, 18)];
  return [t.slice(0, colon + 1), t.slice(colon + 2, colon + 20)];
}
// `stepOff`: an unlit step on the lamp in thirteen, gray so it shows on the dark strip.
const LAMP_COLORS = { off: 0x30303c, stepOff: 0x5c6068, on: 0xf8f8f8, crash: 0xf8d820, crashOff: 0x7c4c2c, groove: 0x39ff8a, accent: 0xe88830, landed: 0x39ff8a, missed: 0x6c2828 };
const STAGE_BAR_COLORS = { white: 0xf8f8f8, orange: 0xe88830, pink: 0xff5fd2, green: 0x39ff8a, yellow: 0xf8d820 };
const METER_FRAMES = ['meter_seg_pink', 'meter_seg_green', 'meter_seg_purple', 'meter_seg_black'];

/** The bar under a member's HP: pink with the number, under a quarter. */
const HP_BAR = { track: 0x38406c, fill: 0x39ff8a, low: 0xff5fd2 };

const DEPTH = { base: 400, text: 402, cursor: 403, strip: 404, message: 405, menu: 410, rewards: 420 };
const MOOD = { pink: '#ff5fd2', magenta: '#ff1aa0', purple: '#a050c0', beige: '#e8c890' };
/** The bonus reads in its segment's color; Punk 3's purple is lifted so it shows on the dark strip. */
const BONUS_COLORS = { 1: '#ff5fd2', 2: '#39ff8a', 3: '#d890f8', 4: '#d890f8' };
const LEVEL_COLORS = [0xff5fd2, 0x39ff8a, 0xa050c0, 0x141018];
const AUTO_MS = 60;
const PARTY_COLORS = { lucky: 0xff5fd2, phoenix: 0x8c8ca0, brian: 0x40c0ff, ryan: 0xb02828, diego: 0xd83030, warner: 0xf8d820 };

/** The three hands of the silent bar, each its own color, and its arrow: 9x9, one pixel a cell. */
const ARROW_COLORS = { left: 0xe88830, up: 0x5ca0f8, right: 0xff5fd2 };
const ARROW = ['....#....', '...##....', '..#######', '.########', '..#######', '...##....', '....#....'];
function arrow(scene, x, y, dir, color) {
  const g = scene.add.graphics();
  const cells = [];
  ARROW.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === '#') cells.push(dir === 'left' ? [c, r + 1] : dir === 'right' ? [8 - c, r + 1] : [r + 1, c]); }));
  g.fillStyle(0x141018, 1);
  for (const [c, r] of cells) g.fillRect(c - 1, r - 1, 3, 3);
  g.fillStyle(color, 1);
  for (const [c, r] of cells) g.fillRect(c, r, 1, 1);
  g.setPosition(Math.round(x), Math.round(y));
  return g;
}

/** Columns of 8 px text that fit a window of width `w` with the usual 8 px padding. */
const colsIn = (w) => Math.floor((w - 16) / CHAR_W);
const MSG_COLS = Math.floor((LAYOUT.message.w - 8) / CHAR_W); // 29
const MSG_MAX_LINES = 3;
const REWARD_ROWS = 9; // to a page of the SET BREAK window
const MULTILINE = { lineSpacing: LINE_H - FONT_SIZE - 2 };

/** The message strip never cuts a line: text wider than 29 columns wraps onto up to three rows. */
export function wrapMessage(text) { return wrapWords(String(text ?? ''), MSG_COLS, MSG_MAX_LINES); }

const hasFrame = (scene, frame) => scene.textures.exists(UI_KEY) && scene.textures.get(UI_KEY).has(frame);

/** A cursor-driven menu: grid (cols) or scrolling list; items { label, right?, disabled?, reason?, divider? }. */
class CursorMenu {
  constructor(hud, { x, y, w, h, items, cols = 1, rows = null, selected = 0, cancelable = true, win = null, depth = DEPTH.menu, onHover = null, onCancel = null, rowH = LINE_H, colW = null, textDy = 2 }) {
    this.hud = hud;
    this.scene = hud.scene;
    this.x = x; this.y = y; this.w = w; this.h = h;
    this.items = items;
    this.cols = cols;
    this.rows = rows || Math.ceil(items.length / cols);
    this.rowH = rowH;
    this.fixedColW = colW;
    this.textDy = textDy;
    this.pad = 8;
    this.cancelable = cancelable;
    this.depth = depth;
    this.onHover = onHover;
    /** Cancel on a menu that cannot be cancelled (the command window): Lucky's opens MANAGEMENT. */
    this.onCancel = onCancel;
    this.ownWindow = !win;
    this.win = win || new Window(this.scene, x, y, w, h, { depth });
    this.labels = [];
    this.rights = [];
    this.marks = [];
    this.offset = 0;
    this.selected = this.firstEnabled(selected);
    this.state = 'idle';
    this.resolve = null;
    this.auto = null;
  }

  firstEnabled(start) {
    const n = this.items.length;
    if (!n) return 0;
    start = ((start % n) + n) % n;
    for (let k = 0; k < n; k++) { const i = (start + k) % n; if (!this.items[i].disabled && !this.items[i].divider) return i; }
    return start;
  }

  async open() {
    this.state = 'opening';
    if (this.ownWindow) await this.win.open(!!services.ui?.textInstant);
    else if (!this.win.visible) await this.win.open(true);
    if (this.state !== 'opening') return -1;
    this.cursor = this.scene.add.image(0, 0, UI_KEY, hasFrame(this.scene, 'cursor') ? 'cursor' : undefined).setOrigin(0, 0).setDepth(this.depth + 3);
    this.render();
    this.state = 'open';
    services.input?.consume?.();
    if (services.ui?.autoAdvance) this.scheduleAuto();
    return new Promise((resolve) => { this.resolve = resolve; });
  }

  /** Under autoAdvance (tests, the attract loop) the menu picks for itself: `chooseIndex`, or the first open entry. */
  scheduleAuto() {
    this.auto = this.scene.time.delayedCall(AUTO_MS, () => { this.auto = null; if (this.state === 'open') this.choose(this.firstEnabled((services.ui.chooseIndex | 0) || (this.items[0].tempt ? 2 : 0))); });
  }

  colW() { return this.fixedColW || Math.floor((this.w - this.pad * 2) / this.cols); }

  render() {
    for (const l of this.labels) l.destroy();
    for (const r of this.rights) r.destroy();
    for (const k of this.marks) k.destroy();
    this.labels = []; this.rights = []; this.marks = [];
    const cw = this.colW();
    const visibleRows = this.rows;
    if (this.cols === 1) {
      const row = this.selected;
      if (row < this.offset) this.offset = row;
      if (row >= this.offset + visibleRows) this.offset = row - visibleRows + 1;
    }
    this.items.forEach((it, i) => {
      const c = i % this.cols;
      const r = Math.floor(i / this.cols) - this.offset;
      if (r < 0 || r >= visibleRows || it.blank) return;
      const lx = this.x + this.pad + c * cw + 10;
      const ly = this.y + this.pad + r * this.rowH + this.textDy;
      const color = it.divider || it.disabled ? COLORS.disabled : it.glow ? COLORS.yellow : COLORS.text;
      // A divider with a name is a heading (-SYNC----); one with an empty name is a plain rule.
      const label = it.divider ? `-${String(it.label ?? 'SYNC').padEnd(cw / CHAR_W - 3, '-')}` : it.label;
      // A label too long for its column of the grid (LINT ROLL, SPATULA) is set in small type, a word a line.
      const room = Math.min((this.items[i + 1] || {}).blank ? cw * 2 - 10 : cw - 10, this.x + this.w - 4 - lx);
      if (this.cols > 1 && String(label).length * CHAR_W > room && hasSmallType(this.scene)) {
        const words = String(label).split(' ');
        words.forEach((w, k) => this.labels.push(smallText(this.scene, lx, ly + (words.length > 1 ? k * 8 - 3 : 0), w, color).setDepth(this.depth + 2)));
      } else if (this.cols === 1 && !it.divider && (String(label).length + String(it.right ?? '').length + 1) * CHAR_W > cw - 10 && hasSmallType(this.scene)) {
        // A list row that would run into its own cost goes in small type too.
        this.labels.push(smallText(this.scene, lx, ly, String(label), color).setDepth(this.depth + 2));
      } else this.labels.push(this.scene.add.text(lx, ly, label, textStyle(color)).setDepth(this.depth + 2));
      // The small potato: the handle that fits, once the player has earned the hint (TALK's mercy).
      if (it.mark && !it.divider) this.marks.push(...potatoMark(this.scene, lx + String(label).length * CHAR_W + 4, ly, this.depth + 2));
      if (it.right !== undefined && it.right !== null && !it.divider) {
        const rt = this.scene.add.text(this.x + this.pad + (c + 1) * cw, ly, String(it.right), textStyle(color)).setOrigin(1, 0).setDepth(this.depth + 2);
        this.rights.push(rt);
      }
    });
    this.placeCursor();
  }

  placeCursor() {
    if (!this.cursor) return;
    const i = this.selected;
    const c = i % this.cols;
    const r = Math.floor(i / this.cols) - this.offset;
    this.cursor.setPosition(this.x + this.pad + c * this.colW(), this.y + this.pad + r * this.rowH + this.textDy);
    if (this.onHover) this.onHover(this.items[i], i);
  }

  move(dr, dc) {
    const n = this.items.length;
    if (n < 2) return;
    let c = this.selected % this.cols;
    let r = Math.floor(this.selected / this.cols);
    const rows = Math.ceil(n / this.cols);
    let idx = this.selected;
    for (let k = 0; k < rows * this.cols; k++) {
      if (dr) r = (r + dr + rows) % rows; else c = (c + dc + this.cols) % this.cols;
      idx = r * this.cols + c;
      if (idx < n && !this.items[idx].divider) break;
      idx = -1;
    }
    if (idx >= 0 && idx !== this.selected) {
      this.selected = idx;
      sfx('cursor');
      if (this.cols === 1) this.render(); else this.placeCursor();
    }
  }

  onAction(action) {
    if (this.state !== 'open') return;
    switch (action) {
      case 'up': this.move(-1, 0); break;
      case 'down': this.move(1, 0); break;
      case 'left': if (this.cols > 1) this.move(0, -1); break;
      case 'right': if (this.cols > 1) this.move(0, 1); break;
      case 'confirm': {
        const it = this.items[this.selected];
        if (!it || it.disabled || it.divider) { sfx('cancel'); if (it && it.reason && this.hud) this.hud.showMessage(it.reason); }
        else { sfx('confirm'); this.choose(this.selected); }
        break;
      }
      case 'cancel':
        if (this.cancelable) { sfx('cancel'); this.choose(-1); }
        else if (this.onCancel) this.onCancel(this);
        break;
      default: break;
    }
  }

  async choose(index) {
    if (this.state !== 'open') return;
    this.state = 'closing';
    this.clear();
    if (this.ownWindow) { await this.win.close(!!services.ui?.textInstant); this.win.destroy(); }
    this.finish(index);
  }

  clear() {
    if (this.auto) { this.auto.remove(); this.auto = null; }
    for (const l of this.labels) l.destroy();
    for (const r of this.rights) r.destroy();
    for (const k of this.marks) k.destroy();
    this.labels = []; this.rights = []; this.marks = [];
    if (this.cursor) { this.cursor.destroy(); this.cursor = null; }
  }

  forceClose() {
    if (this.state === 'closed') return;
    this.state = 'closing';
    this.clear();
    if (this.ownWindow && this.win) this.win.destroy();
    this.finish(-1);
  }

  finish(v) {
    this.state = 'closed';
    const r = this.resolve; this.resolve = null;
    if (this.hud.activeMenu === this) this.hud.activeMenu = null;
    if (r) r(v);
  }
}

/**
 * Target picker: the hand cursor 4 px left of a combatant sprite, level with its middle. A target may be `gray`
 * (the line that says why it cannot be chosen): the cursor still lands on it, so the player can read the reason,
 * and confirm does nothing there. `tag` is a word the name plate adds (BAJONKA's STACK or SERVE).
 */
class TargetPicker {
  constructor(hud, targets, { onHover = null } = {}) {
    this.hud = hud;
    this.scene = hud.scene;
    this.targets = targets; // [{ uid, x, y, w, h, name, side, gray?, tag? }]
    this.i = 0;
    this.onHover = onHover;
    this.state = 'idle';
    this.resolve = null;
  }

  open() {
    this.cursor = this.scene.add.image(0, 0, UI_KEY, hasFrame(this.scene, 'cursor') ? 'cursor' : undefined).setOrigin(0, 0).setDepth(DEPTH.cursor + 10);
    this.place();
    this.state = 'open';
    services.input?.consume?.();
    if (services.ui?.autoAdvance) this.scheduleAuto();
    return new Promise((resolve) => { this.resolve = resolve; });
  }

  /** Under autoAdvance: the target under the cursor, or the next one that is not gray. All gray is a cancel. */
  scheduleAuto() {
    this.auto = this.scene.time.delayedCall(AUTO_MS, () => {
      this.auto = null;
      if (this.state !== 'open') return;
      const n = this.targets.length;
      const start = Math.min(this.i, n - 1);
      for (let k = 0; k < n; k++) { const t = this.targets[(start + k) % n]; if (!t.gray) { this.choose(t.uid); return; } }
      this.choose(null);
    });
  }

  place() {
    const t = this.targets[this.i];
    if (!t || !this.cursor) return;
    this.cursor.setPosition(Math.max(0, Math.round(t.x - t.w / 2 - 4 - 8)), Math.round(t.y - 4)); // level with the middle of the sprite, clear of the stage lip
    if (this.onHover) this.onHover(t);
  }

  onAction(action) {
    if (this.state !== 'open') return;
    const n = this.targets.length;
    if (action === 'up' || action === 'left') { this.i = (this.i - 1 + n) % n; sfx('cursor'); this.place(); }
    else if (action === 'down' || action === 'right') { this.i = (this.i + 1) % n; sfx('cursor'); this.place(); }
    else if (action === 'confirm') {
      const t = this.targets[this.i];
      if (t.gray) { sfx('cancel'); this.hud.showMessage(t.gray); }
      else { sfx('confirm'); this.choose(t.uid); }
    } else if (action === 'cancel') { sfx('cancel'); this.choose(null); }
  }

  choose(v) {
    if (this.state !== 'open') return;
    this.state = 'closed';
    if (this.auto) { this.auto.remove(); this.auto = null; }
    if (this.cursor) { this.cursor.destroy(); this.cursor = null; }
    if (this.hud.activeMenu === this) this.hud.activeMenu = null;
    const r = this.resolve; this.resolve = null;
    if (r) r(v);
  }

  forceClose() { this.choose(null); }
}

/** A one-shot "press confirm" window (rewards / scan). */
class Prompt {
  constructor(hud) { this.hud = hud; this.state = 'open'; this.resolve = null; }
  open() {
    services.input?.consume?.();
    if (services.ui?.autoAdvance) this.scheduleAuto(scaleMs(400));
    return new Promise((resolve) => { this.resolve = resolve; });
  }
  scheduleAuto(ms = AUTO_MS) { this.auto = this.hud.scene.time.delayedCall(ms, () => { this.auto = null; this.done(); }); }
  onAction(a) { if (a === 'confirm' || a === 'cancel') { sfx('confirm'); this.done(); } }
  done() { if (this.state !== 'open') return; this.state = 'closed'; if (this.auto) { this.auto.remove(); this.auto = null; } if (this.hud.activeMenu === this) this.hud.activeMenu = null; const r = this.resolve; this.resolve = null; if (r) r(); }
  forceClose() { this.done(); }
}

/**
 * The small potato (TALK's mercy mark): `icon_potato` from the ui atlas when it has one, else seven pixels of one.
 * Returns the objects to destroy with the row.
 */
export function potatoMark(scene, x, y, depth) {
  if (hasFrame(scene, 'icon_potato')) return [scene.add.image(x, y, UI_KEY, 'icon_potato').setOrigin(0, 0).setDepth(depth)];
  return [
    scene.add.rectangle(x + 1, y + 2, 6, 4, 0x7c4c2c, 1).setOrigin(0, 0).setDepth(depth),
    scene.add.rectangle(x + 2, y + 1, 4, 6, 0xc89060, 1).setOrigin(0, 0).setDepth(depth),
    scene.add.rectangle(x + 3, y + 3, 1, 1, 0x48281c, 1).setOrigin(0, 0).setDepth(depth),
  ];
}

export default class BattleHUD {
  /**
   * @param {Phaser.Scene} scene BattleScene
   * @param {import('../engine/battle/BattleModel.js').BattleModel} model
   */
  constructor(scene, model) {
    this.scene = scene;
    this.model = model;
    this.activeMenu = null;
    this.tear = 0;
    this.tearFrame = 0;
    this.windows = [];
    this.setlistCells = [];
    this.statusRows = [];
    this.activeUid = null;
    this.beige = false;
    /** The room's word: its letters, and the set's slip over them. */
    this.word = null;
    /** Enemy bar plates by uid. */
    this.barPlates = new Map();
    /** BAJONKA's legend and the deadline tag: `{ back, text, ... }` or null. */
    this.legend = null;
    this.deadlineTag = null;
    this.build();
  }

  build() {
    const s = this.scene;
    const L = LAYOUT;
    this.commandWin = new Window(s, L.command.x, L.command.y, L.command.w, L.command.h, { depth: DEPTH.base });
    this.statusWin = new Window(s, L.status.x, L.status.y, L.status.w, L.status.h, { depth: DEPTH.base });
    this.windows.push(this.commandWin, this.statusWin);
    // PUNK meter: 24 tiles of 4×8 from the ui atlas (meter_seg_* / meter_off) when present, else Graphics.
    this.topBand = s.add.rectangle(0, 0, WIDTH, L.strip.h, 0x10101c, L.strip.alpha).setOrigin(0, 0).setDepth(DEPTH.base);
    this.meterG = s.add.graphics().setDepth(DEPTH.strip);
    this.meterTiles = [];
    if (hasFrame(s, 'meter_off') && METER_FRAMES.every((f) => hasFrame(s, f))) {
      for (let i = 0; i < L.meter.w / 4; i++) this.meterTiles.push(s.add.image(L.meter.x + i * 4, L.meter.y, UI_KEY, 'meter_off').setOrigin(0, 0).setDepth(DEPTH.strip));
    }
    this.meterLabel = s.add.text(L.meter.labelX, L.meter.labelY, 'PUNK 0', textStyle(COLORS.text)).setDepth(DEPTH.strip);
    // What the level is worth right now: the percent on every hit, over the right end of the bar.
    this.meterBonus = s.add.text(L.meter.x + L.meter.w, L.meter.labelY, '', textStyle(COLORS.text)).setOrigin(1, 0).setDepth(DEPTH.strip);
    // message strip
    this.msgBack = s.add.rectangle(L.message.x, L.message.y, L.message.w, L.message.h, 0x10101c, 0.9).setOrigin(0, 0).setDepth(DEPTH.message).setVisible(false);
    this.msgText = s.add.text(L.message.x + 4, L.message.y + 3, '', textStyle(COLORS.text, MULTILINE)).setDepth(DEPTH.message + 1).setVisible(false);
    // status rows: NAME x128, HP right-aligned at x217 over its bar (only when hurt), AMP at x240
    for (let i = 0; i < 4; i++) {
      const S = L.status;
      const y = S.y + 6 + i * S.rowH;
      const bar = (color) => s.add.rectangle(S.hpX - S.bar.w, y + S.bar.dy, S.bar.w, S.bar.h, color, 1).setOrigin(0, 0).setDepth(DEPTH.text).setVisible(false);
      this.statusRows.push({
        y,
        name: s.add.text(S.nameX, y, '', textStyle(COLORS.text)).setDepth(DEPTH.text).setVisible(false),
        hp: s.add.text(S.hpX, y, '', textStyle(COLORS.text)).setOrigin(1, 0).setDepth(DEPTH.text).setVisible(false),
        amp: s.add.text(S.ampX, y, '', textStyle(COLORS.blue)).setOrigin(1, 0).setDepth(DEPTH.text).setVisible(false),
        breath: smallText(s, S.breathX, y, '', COLORS.pink).setDepth(DEPTH.text).setVisible(false), // TERMS: beside the name, only for whoever shouts
        track: bar(HP_BAR.track),
        fill: bar(HP_BAR.fill),
      });
    }
    this.buildLamp();
    this.buildWord();
    this.setMeter(this.model.meter, this.model.toonLevel);
    this.setVisible(false);
  }

  // ---- the room's word (the SHHH meter) ---------------------------------------------------------------

  /** Ten letters under the PUNK meter, on a map that has a word. During the set a paper slip covers them. */
  buildWord() {
    const z = this.model.noise;
    if (!z) return;
    const s = this.scene;
    const L = LAYOUT.word;
    const plate = wordPlate(z);
    const back = s.add.rectangle(plate.x, plate.y, plate.w, plate.h, 0x10101c, 0.9).setOrigin(0, 0).setDepth(DEPTH.strip).setStrokeStyle(1, 0x5c6068);
    const letters = [...String(z.word)].slice(0, z.max).map((ch, i) => s.add.text(L.x + i * CHAR_W, L.y, ch, textStyle(WORD_INK.dark)).setDepth(DEPTH.strip));
    this.word = { back, letters, lit: -1, slip: null };
    if (z.stage) {
      const S = LAYOUT.slip;
      this.word.slip = [
        s.add.rectangle(S.x + 1, S.y + 1, S.w, S.h, 0x141018, 1).setOrigin(0, 0).setDepth(DEPTH.strip + 1),
        s.add.rectangle(S.x, S.y, S.w, S.h, 0xf0dcb0, 1).setOrigin(0, 0).setDepth(DEPTH.strip + 2),
        s.add.text(S.x + 2, S.y + 2, 'SCHEDULED PROGRAM.', textStyle(COLORS.caption)).setDepth(DEPTH.strip + 3),
      ];
    }
    this.setWord(z.letters);
  }

  /** Light the first `n` letters: white, and the last one red. */
  setWord(n) {
    const w = this.word;
    if (!w) return;
    w.lit = Math.max(0, Math.min(w.letters.length, n | 0));
    const colors = this.model.noise ? this.model.noise.colors : null;
    w.letters.forEach((t, i) => t.setColor(letterInk(i, w.lit, w.letters.length, colors)));
  }

  /** The slip comes off (the end of the set): it drops off the bottom of the screen, a row at a time. */
  tearSlip() {
    const w = this.word;
    if (!w || !w.slip) return Promise.resolve();
    const slip = w.slip;
    w.slip = null;
    return new Promise((resolve) => {
      this.scene.tweens.add({
        targets: slip, y: '+=240', x: '+=12', duration: scaleMs(420), ease: 'Quad.easeIn',
        onUpdate: () => { for (const o of slip) { o.x = Math.round(o.x); o.y = Math.round(o.y); } },
        onComplete: () => { for (const o of slip) o.destroy(); resolve(); },
      });
    });
  }

  // ---- an enemy's bar ---------------------------------------------------------------------------------

  /**
   * A plate for every enemy on the floor that carries a bar (PRIDE, INSECURITY): the bar and its number, and its
   * label under them. A bar that TALK moves is pale green. Rebuilt when who is on the floor changes.
   */
  refreshBars() {
    const s = this.scene;
    const L = LAYOUT.bar;
    const want = this.model.enemies().filter((c) => c.bar && this.model.isAlive(c) && !c.barDone);
    for (const [uid, p] of this.barPlates) if (!want.some((c) => c.uid === uid)) { for (const o of p.objs) o.destroy(); this.barPlates.delete(uid); }
    const slots = this.barSlots();
    want.forEach((c, i) => {
      const { x, y } = slots(i);
      let p = this.barPlates.get(c.uid);
      if (p && p.x !== x) { for (const o of p.objs) o.x += x - p.x; p.x = x; }
      if (!p) {
        // GRAVITY is the color of a boss's bar whoever talks to it: nothing moves it.
        const talks = c.talk && !(c.traits && c.traits.unmoved);
        const color = c.traits && c.traits.unmoved ? 0xd83030 : talks ? PALE_GREEN : 0xf8f8f8;
        const back = s.add.rectangle(x, y, L.w, L.h, 0x10101c, 0.9).setOrigin(0, 0).setDepth(DEPTH.strip);
        const frame = s.add.rectangle(x + 3, y + 3, L.barW, L.barH, 0x141018, 1).setOrigin(0, 0).setDepth(DEPTH.strip + 1).setStrokeStyle(1, 0xf8f8f8);
        const fill = s.add.rectangle(x + 4, y + 4, 0, L.barH - 2, color, 1).setOrigin(0, 0).setDepth(DEPTH.strip + 2);
        const num = s.add.text(x + L.w - 3, y + 2, '', textStyle(COLORS.text)).setOrigin(1, 0).setDepth(DEPTH.strip + 2);
        const label = s.add.text(x + 1, y + 11, String(c.bar.id).slice(0, 10), textStyle(talks ? '#a8f0b8' : COLORS.text)).setDepth(DEPTH.strip + 2);
        p = { objs: [back, frame, fill, num, label], fill, num, x, y: -1 };
        this.barPlates.set(c.uid, p);
      }
      if (p.y !== y) { const dy = y - (p.y < 0 ? y : p.y); for (const o of p.objs) o.y += dy; p.y = y; }
      const b = c.bar;
      p.fill.width = Math.max(0, Math.min(L.barW - 2, Math.round(((L.barW - 2) * b.value) / Math.max(1, b.max))));
      p.num.setText(String(b.value));
      for (const o of p.objs) o.setVisible(this.visible !== false);
    });
  }

  /** Rows of small type the note under the SETLIST takes: none, one, or two when it is broken at its colon. */
  noteRows() { return this.setlistNote ? this.setlistNote.rows : 0; }

  /**
   * Where the plates go: `(i) => { x, y }`. Nothing is printed over anything: the left column starts under the note
   * and is given up to an announced list of moves, and the right one is only used while it is empty.
   */
  barSlots() {
    const L = LAYOUT.bar;
    const top = (this.stageBarObjs || {}).right;
    const right = !this.model.noise && !this.strikeObjs && !(top && top.atTop);
    const listed = (this.scheduleObjs || []).length > 0;
    const leftY = L.y + this.noteRows() * LAYOUT.note.rowH;
    const cols = right ? [{ x: L.x, y: leftY }, { x: L.rightX, y: L.rightY }] : [{ x: L.x, y: leftY }];
    if (listed && right) cols.shift();
    else if (listed) cols[0].y = Math.max(leftY, this.scheduleBottom + 1);
    return (i) => { const c = cols[i % cols.length]; return { x: c.x, y: c.y + Math.floor(i / cols.length) * L.gap }; };
  }

  /** The bar moved: redraw it and blink its number (yellow going up, green going down). */
  flashBar(uid, delta) {
    this.refreshBars();
    const p = this.barPlates.get(uid);
    if (!p) return;
    p.num.setColor(delta > 0 ? COLORS.yellow : COLORS.green);
    this.scene.time.delayedCall(scaleMs(400), () => { if (p.num.active) p.num.setColor(COLORS.text); });
  }

  // ---- tabs on the top edge of the windows ------------------------------------------------------------

  /**
   * BAJONKA's legend on the top edge of Lucky's command window: the cancel key and her name on a black tab. White
   * when she can be called, gray when a page is due or the fight locks her. `null` takes it off (it is on nobody
   * else's window). `{ slide: true }` slides it on from the left: the first time it is live.
   * @param {{disabled?: boolean}|null} entry the `legend` entry of `model.commands()`
   */
  setLegend(entry, { slide = false } = {}) {
    const L = LAYOUT.legend;
    if (!entry) {
      if (this.legend) { this.legend.back.destroy(); this.legend.text.destroy(); this.legend = null; }
      return Promise.resolve();
    }
    const label = `${cancelKeyLabel()}: BAJONKA`;
    const color = entry.disabled ? COLORS.disabled : COLORS.text;
    if (!this.legend) {
      const w = label.length * CHAR_W + 6;
      const back = this.scene.add.rectangle(L.x, L.y, w, L.h, 0x101018, 1).setOrigin(0, 0).setDepth(DEPTH.message + 2).setStrokeStyle(1, 0xf8f8f8);
      const text = this.scene.add.text(L.x + 3, L.y + 1, label, textStyle(color)).setDepth(DEPTH.message + 3);
      this.legend = { back, text, w };
    }
    const lg = this.legend;
    lg.text.setText(label).setColor(color);
    lg.back.setStrokeStyle(1, entry.disabled ? 0x8c8ca0 : 0xf8f8f8);
    lg.back.setVisible(this.visible !== false); lg.text.setVisible(this.visible !== false);
    if (!slide) { lg.back.x = L.x; lg.text.x = L.x + 3; return Promise.resolve(); }
    lg.back.x = -lg.w; lg.text.x = -lg.w + 3;
    sfx('cursor');
    return new Promise((resolve) => {
      this.scene.tweens.add({
        targets: lg.back, x: L.x, duration: scaleMs(260), ease: 'Quad.easeOut',
        onUpdate: () => { lg.back.x = Math.round(lg.back.x); lg.text.x = lg.back.x + 3; },
        onComplete: () => { lg.back.x = L.x; lg.text.x = L.x + 3; resolve(); },
      });
    });
  }

  /**
   * The deadline tag on the top edge of the party window (EVICTION: 19:59), or nothing. Red and ticking under two
   * minutes; at 0:00 it blinks.
   * @param {string|null} text @param {{urgent?: boolean, hidden?: boolean}} [o]
   */
  setDeadline(text, { urgent = false, hidden = false } = {}) {
    const L = LAYOUT.deadline;
    if (!text) {
      if (this.deadlineTag) { this.deadlineTag.back.destroy(); this.deadlineTag.text.destroy(); this.deadlineTag = null; }
      return;
    }
    let tag = this.deadlineTag;
    if (!tag || tag.len !== text.length) {
      if (tag) { tag.back.destroy(); tag.text.destroy(); }
      const w = text.length * CHAR_W + 6;
      const back = this.scene.add.rectangle(L.right - w, L.y, w, L.h, 0x101018, 1).setOrigin(0, 0).setDepth(DEPTH.message + 2).setStrokeStyle(1, 0xd83030);
      const t = this.scene.add.text(L.right - w + 3, L.y + 1, text, textStyle(COLORS.red)).setDepth(DEPTH.message + 3);
      tag = this.deadlineTag = { back, text: t, len: text.length };
    }
    if (tag.text.text !== text) tag.text.setText(text);
    tag.text.setColor(urgent ? COLORS.red : COLORS.text);
    const show = this.visible !== false && !hidden;
    tag.back.setVisible(this.visible !== false); tag.text.setVisible(show);
  }

  // ---- the beat lamp ----------------------------------------------------------------------------

  buildLamp() {
    const s = this.scene;
    const L = LAYOUT.lamp;
    this.lamp = { pips: [], groove: [], grooveMax: 0, big: false, shown: false, beat: -1, band: null, label: null, steps: 4, marks: null };
    for (let i = 0; i < 4; i++) {
      // Atlas frames when the ui sheet has them, flat pips otherwise.
      const frames = i === 0 ? ['icon_crash_off', 'icon_crash_on'] : ['icon_beat_off', 'icon_beat_on'];
      const art = frames.every((f) => hasFrame(s, f));
      const obj = art ? s.add.image(0, 0, UI_KEY, frames[0]).setOrigin(0, 0) : s.add.rectangle(0, 0, L.pip, L.pip, LAMP_COLORS.off, 1).setOrigin(0, 0);
      obj.setDepth(DEPTH.strip).setVisible(false);
      this.lamp.pips.push({ obj, art, frames });
    }
    this.lamp.band = s.add.rectangle(0, L.bigY - 6, WIDTH, 34, 0x10101c, 0.85).setOrigin(0, 0).setDepth(DEPTH.message + 2).setVisible(false);
    this.lamp.label = s.add.text(WIDTH / 2, L.bigY + 16, 'CRASH', textStyle(COLORS.yellow)).setOrigin(0.5, 0).setDepth(DEPTH.message + 4).setVisible(false);
    this.layoutLamp();
  }

  /** Rebuild the pips for a bar of `steps`: four (the crash and three) or Sticky's thirteen. */
  buildPips(steps) {
    const s = this.scene;
    const lamp = this.lamp;
    if (lamp.steps === steps) return;
    for (const p of lamp.pips) p.obj.destroy();
    lamp.pips = [];
    lamp.steps = steps;
    lamp.beat = -1;
    lamp.marks = null;
    if (steps !== 13) { this.buildLampPips4(); this.layoutLamp(); return; }
    const L13 = LAYOUT.lamp13;
    const accents = new Set(); let at = 0;
    for (const g of L13.groups) { accents.add(at); at += g; }
    for (let i = 0; i < 13; i++) {
      const accent = accents.has(i);
      const frames = accent ? ['icon_accent_off', 'icon_accent_on'] : ['icon_step_off', 'icon_step_on'];
      const art = frames.every((f) => hasFrame(s, f));
      const h = accent ? L13.accentH : L13.pipH;
      const obj = art ? s.add.image(0, 0, UI_KEY, frames[0]).setOrigin(0, 0) : s.add.rectangle(0, 0, L13.pip, h, accent ? LAMP_COLORS.crashOff : LAMP_COLORS.stepOff, 1).setOrigin(0, 0);
      obj.setDepth(DEPTH.strip).setVisible(lamp.shown);
      lamp.pips.push({ obj, art, frames, accent, h });
    }
    this.layoutLamp();
  }

  buildLampPips4() {
    const s = this.scene;
    const L = LAYOUT.lamp;
    for (let i = 0; i < 4; i++) {
      const frames = i === 0 ? ['icon_crash_off', 'icon_crash_on'] : ['icon_beat_off', 'icon_beat_on'];
      const art = frames.every((f) => hasFrame(s, f));
      const obj = art ? s.add.image(0, 0, UI_KEY, frames[0]).setOrigin(0, 0) : s.add.rectangle(0, 0, L.pip, L.pip, LAMP_COLORS.off, 1).setOrigin(0, 0);
      obj.setDepth(DEPTH.strip).setVisible(this.lamp.shown);
      this.lamp.pips.push({ obj, art, frames });
    }
  }

  layoutLamp() {
    if (this.lamp.steps === 13) { this.layoutLamp13(); return; }
    for (const q of this.lamp.quarterObjs || []) q.setVisible(false);
    const L = LAYOUT.lamp;
    const big = this.lamp.big;
    const scale = big ? 2 : 1;
    const step = (L.pip + L.gap) * scale;
    const x0 = big ? Math.round((WIDTH - (4 * L.pip * scale + 3 * L.gap * scale)) / 2) : L.x;
    const y = big ? L.bigY : L.y;
    this.lamp.pips.forEach((p, i) => { p.obj.setPosition(x0 + i * step, y).setScale(scale).setDepth(big ? DEPTH.message + 4 : DEPTH.strip); });
    this.lamp.band.setVisible(big && this.lamp.shown);
    this.lamp.label.setVisible(big && this.lamp.shown);
  }

  layoutLamp13() {
    const L = LAYOUT.lamp13;
    const big = this.lamp.big;
    const scale = big ? 2 : 1;
    let total = 0;
    L.groups.forEach((g, gi) => { total += g * L.pip + (g - 1) * L.gap + (gi ? L.groupGap : 0); });
    const x0 = big ? Math.round((WIDTH - total * scale) / 2) : L.x;
    const yBase = (big ? LAYOUT.lamp.bigY : L.y) + L.accentH * scale;
    let x = x0, i = 0;
    L.groups.forEach((g, gi) => {
      if (gi) x += L.groupGap * scale;
      for (let k = 0; k < g; k++, i++) {
        const p = this.lamp.pips[i];
        if (k) x += L.gap * scale;
        p.obj.setPosition(x, yBase - p.h * scale).setScale(scale).setDepth(big ? DEPTH.message + 4 : DEPTH.strip);
        x += L.pip * scale;
      }
    });
    this.lamp.band.setVisible(big && this.lamp.shown);
    this.lamp.label.setVisible(big && this.lamp.shown);
    // Alibi's four, under the thirteen: where a quarter note falls in the same bar (CH04_DESIGN.md "Off the grid").
    if (this.lamp.quarters) {
      if (!this.lamp.quarterObjs) this.lamp.quarterObjs = [0, 1, 2, 3].map(() => this.scene.add.rectangle(0, 0, 2, 2, 0x5ca0f8, 1).setOrigin(0, 0));
      this.lamp.quarterObjs.forEach((q, k) => {
        q.setPosition(x0 + Math.round((total * scale * k) / 4), yBase + scale).setSize(L.pip * scale - (big ? 2 : 1), 2 * scale);
        q.setDepth(big ? DEPTH.message + 4 : DEPTH.strip).setVisible(this.lamp.shown && this.visible !== false);
      });
    } else for (const q of this.lamp.quarterObjs || []) q.setVisible(false);
  }

  /** Show or hide Alibi's four marks under the lamp in thirteen (phase 1 and THE FINGER). */
  setQuarterMarks(on) {
    this.lamp.quarters = !!on;
    if (this.lamp.steps === 13) this.layoutLamp13();
  }

  /**
   * The grid bar's own marks over the lamp: each accent the player landed stays green, each one missed goes dark
   * red, until the bar is over (`null` clears them).
   */
  markAccent(i, landed) {
    const lamp = this.lamp;
    if (lamp.steps !== 13) return;
    if (i === null) { lamp.marks = null; lamp.beat = -1; return; }
    lamp.marks = lamp.marks || {};
    lamp.marks[i] = !!landed;
    lamp.beat = -1;
  }

  /**
   * The silent bar's prompts under the big lamp, one arrow under each accent: gray until it is answered, green when it
   * was stopped, dark red when it got out. `null` takes them down.
   */
  setHushPrompts(prompts) {
    for (const o of this.hushObjs || []) o.destroy();
    this.hushObjs = [];
    if (!prompts || this.lamp.steps !== 13) return;
    const pips = this.lamp.pips.filter((p) => p.accent);
    const next = prompts.find((p) => p.done === null);
    for (const p of prompts) {
      const at = pips[p.accent];
      if (!at) continue;
      const color = p.done === null ? (p === next ? 0xf8f8f8 : ARROW_COLORS[p.dir]) : (p.done ? LAMP_COLORS.landed : LAMP_COLORS.missed);
      this.hushObjs.push(arrow(this.scene, at.obj.x - 1, LAYOUT.lamp.bigY + 18, p.dir, color).setDepth(DEPTH.message + 5));
    }
  }

  /** The label under the big lamp: CRASH for a timed action, the count for a grid bar. */
  setLampLabel(text) {
    if (this.lamp.label) this.lamp.label.setText(text);
  }

  /** Double the lamp at the centre of the screen for a timed action (and put it back). */
  setLampBig(on) {
    this.lamp.big = !!on;
    this.layoutLamp();
  }

  /**
   * Light the lamp from the beat clock's reading (`{ beat, beatsPerBar }`), or hide it (`null`: no drummer on stage).
   * The live pip is white; the crash pip is gold for its beat.
   */
  setLamp(info) {
    const lamp = this.lamp;
    const show = !!info && this.visible !== false;
    if (lamp.shown !== show) {
      lamp.shown = show;
      for (const p of lamp.pips) p.obj.setVisible(show);
      for (const g of lamp.groove) g.setVisible(show);
      this.layoutLamp();
    }
    if (!show) return;
    // Sticky is on stage: thirteen pips, the live step white, the accents orange, a landed tap green.
    const steps = info.beatsPerBar === 13 ? 13 : 4;
    if (lamp.steps !== steps) this.buildPips(steps);
    if (steps === 13) {
      if (info.beat === lamp.beat) return;
      lamp.beat = info.beat;
      const accentIdx = [];
      lamp.pips.forEach((p, i) => { if (p.accent) accentIdx.push(i); });
      lamp.pips.forEach((p, i) => {
        const live = i === info.beat;
        const a = accentIdx.indexOf(i);
        const mark = lamp.marks && a >= 0 && lamp.marks[a] !== undefined ? lamp.marks[a] : null;
        if (p.art && mark === null) p.obj.setFrame(p.frames[live ? 1 : 0]);
        else if (p.art) p.obj.setFrame(p.frames[1]).setTint(mark ? LAMP_COLORS.landed : LAMP_COLORS.missed);
        else p.obj.setFillStyle(mark !== null ? (mark ? LAMP_COLORS.landed : LAMP_COLORS.missed) : (live ? (p.accent ? LAMP_COLORS.crash : LAMP_COLORS.on) : (p.accent ? LAMP_COLORS.accent : LAMP_COLORS.stepOff)), 1);
        if (p.art && mark === null && p.obj.clearTint) p.obj.clearTint();
      });
      return;
    }
    // A bar of three (or five) lights its beats across the same four pips: the crash is always the first.
    const beat = Math.min(3, Math.floor((info.beat * 4) / Math.max(1, info.beatsPerBar)));
    if (beat === lamp.beat) return;
    lamp.beat = beat;
    lamp.pips.forEach((p, i) => {
      const live = i === beat;
      if (p.art) p.obj.setFrame(p.frames[live ? 1 : 0]);
      else p.obj.setFillStyle(i === 0 ? (live ? LAMP_COLORS.crash : LAMP_COLORS.crashOff) : (live ? LAMP_COLORS.on : LAMP_COLORS.off), 1);
    });
  }

  // ---- the stage bars (docs/chapters/CH03_DESIGN.md "Bars") ----------------------------------------------------

  /**
   * One of the two bars on the lip of the stage: `side` 'left' | 'right', `bar` `{ label, value, max, color, at }`, or
   * null to take it down. A label, a bar, a number, in small type.
   */
  setStageBar(side, bar) {
    const s = this.scene;
    const L = LAYOUT.stageBar;
    this.stageBarObjs = this.stageBarObjs || {};
    let o = this.stageBarObjs[side];
    if (!bar) { if (o) { for (const x of o.objs) x.destroy(); delete this.stageBarObjs[side]; } return; }
    const x = (L[side] || L.left).x;
    const y = bar.at === 'top' ? L.topY : L.y;
    if (!o) {
      const barW = Math.min(L.barW, L.w - 28 - Math.min(10, String(bar.label || '').length) * 6); // a long name gets air before its bar
      const back = s.add.rectangle(x, y, L.w, L.h, 0x10101c, 1).setOrigin(0, 0).setDepth(DEPTH.strip); // opaque: the dome stands behind the lip
      const label = smallText(s, x + 2, y, '', '#f8f8f8').setDepth(DEPTH.strip + 2);
      const frame = s.add.rectangle(x + L.w - barW - 22, y + 1, barW, L.h - 2, 0x141018, 1).setOrigin(0, 0).setDepth(DEPTH.strip + 1).setStrokeStyle(1, 0x5c6068);
      const fill = s.add.rectangle(x + L.w - barW - 21, y + 2, 0, L.h - 4, 0xf8f8f8, 1).setOrigin(0, 0).setDepth(DEPTH.strip + 2);
      const num = smallText(s, x + L.w - 20, y, '', '#f8f8f8').setDepth(DEPTH.strip + 2);
      o = this.stageBarObjs[side] = { objs: [back, label, frame, fill, num], label, fill, num, barW, atTop: bar.at === 'top' };
    }
    const max = Math.max(1, bar.max ?? 100);
    o.label.setText(String(bar.label || '').slice(0, 10));
    o.fill.width = Math.max(0, Math.min(o.barW - 2, Math.round(((o.barW - 2) * (bar.value || 0)) / max)));
    o.fill.setFillStyle(STAGE_BAR_COLORS[bar.color] ?? (typeof bar.color === 'number' ? bar.color : 0xf8f8f8), 1);
    o.num.setText(String(Math.round(bar.value || 0)));
    for (const x2 of o.objs) x2.setVisible(this.visible !== false);
    if (o.atTop) this.refreshBars();
  }

  /** GROOVE pips under the lamp (the Riot Solo): `value` of `max` lit. */
  setGroove(value, max = 3) {
    const s = this.scene;
    const L = LAYOUT.lamp;
    const lamp = this.lamp;
    while (lamp.groove.length < max) {
      const i = lamp.groove.length;
      lamp.groove.push(s.add.rectangle(L.x + 2 + i * 8, L.grooveY, 5, 3, LAMP_COLORS.off, 1).setOrigin(0, 0).setDepth(DEPTH.strip).setVisible(lamp.shown));
    }
    lamp.grooveValue = value;
    lamp.groove.forEach((g, i) => g.setFillStyle(i < value ? LAMP_COLORS.groove : LAMP_COLORS.off, 1));
  }

  setVisible(v) {
    this.visible = !!v;
    this.topBand.setVisible(v);
    for (const w of this.windows) w.setVisible(v);
    this.meterG.setVisible(v); this.meterLabel.setVisible(v); this.meterBonus.setVisible(v);
    for (const t of this.meterTiles) t.setVisible(v);
    for (const r of this.statusRows) { r.name.setVisible(v && r.name.text !== ''); r.hp.setVisible(v && r.hp.text !== ''); r.amp.setVisible(v && r.amp.text !== ''); r.breath.setVisible(v && r.breath.text !== ''); r.track.setVisible(v && !!r.hasBar); r.fill.setVisible(v && !!r.hasBar); }
    if (this.heavyTag) this.heavyTag.setVisible(v);
    for (const c of this.setlistCells) { c.rect.setVisible(v); c.letter.setVisible(v); c.cross.setVisible(v && c.consumed); }
    if (this.setlistNote) { this.setlistNote.text.setVisible(v); this.setlistNote.strike.setVisible(v && !!(this.model.setlistNote && this.model.setlistNote.struck)); }
    for (const o of this.scheduleObjs || []) o.setVisible(v);
    for (const o of this.strikeObjs || []) { o.box.setVisible(v); o.mark.setVisible(v && o.box.fillColor !== 0x10101c); }
    for (const q of (this.lamp && this.lamp.quarterObjs) || []) q.setVisible(v && this.lamp.quarters && this.lamp.shown && this.lamp.steps === 13);
    if (this.word) { this.word.back.setVisible(v); for (const t of this.word.letters) t.setVisible(v); for (const o of this.word.slip || []) o.setVisible(v); }
    for (const p of this.barPlates.values()) for (const o of p.objs) o.setVisible(v);
    for (const sb of Object.values(this.stageBarObjs || {})) for (const o of sb.objs) o.setVisible(v);
    if (this.legend) { this.legend.back.setVisible(v); this.legend.text.setVisible(v); }
    if (this.deadlineTag) { this.deadlineTag.back.setVisible(v); this.deadlineTag.text.setVisible(v); }
  }

  /** Windows slide up from y 224 to their rows over 6 frames; everything else appears. */
  slideIn() {
    this.setVisible(true);
    this.refresh();
    const wins = [this.commandWin, this.statusWin];
    for (const w of wins) { w.open(true); w.y = 224; }
    return new Promise((resolve) => {
      this.scene.tweens.add({
        targets: wins, y: LAYOUT.command.y, duration: scaleMs(100), ease: 'Linear',
        onUpdate: () => { for (const w of wins) w.y = Math.round(w.y); },
        onComplete: () => { for (const w of wins) w.moveTo(w.x, LAYOUT.command.y); this.refresh(); resolve(); },
      });
    });
  }

  // ---- per-frame --------------------------------------------------------------------------------

  update() {
    // autoAdvance may be switched on while a menu is already open (tests): schedule its auto-pick now.
    const mnu = this.activeMenu;
    if (mnu && mnu.state === 'open' && !mnu.auto && services.ui?.autoAdvance) mnu.scheduleAuto();
    if (this.tear <= 0) { if (this.tearApplied) this.applyTear(0, 0); return; }
    if (this.tear === 1) { if (!this.tearApplied) this.applyTear(3, 0); return; }
    this.tearFrame += 1;
    if (this.tearFrame % 2 === 0) {
      const dx = Phaser.Math.Between(-2, 2), dy = Phaser.Math.Between(-2, 2);
      this.applyTear(dx, dy);
    }
  }

  applyTear(dx, dy) {
    this.tearApplied = dx !== 0 || dy !== 0;
    for (const w of this.windows) { if (!w.active) continue; w.setPosition(w.baseX ?? (w.baseX = w.x), (w.baseY ?? w.y) + dy); w.x = w.baseX + dx; }
  }

  /** 0 none; 1 the HUD sits 3 px off; 2 frames jitter ±2 px; 3 (Punk 4) jitter + torn purple frames. */
  setTear(level) {
    this.tear = Math.max(this.tear, level | 0);
    if (this.tear >= 3) for (const w of this.windows) this.tintWindow(w, 0xa050c0);
  }

  tintWindow(win, color) {
    if (!win || !win.p) return;
    for (const piece of Object.values(win.p)) if (piece && piece.setTint) piece.setTint(color);
  }

  setMoodColor(name) { this.mood = MOOD[name] || MOOD.pink; }

  // ---- strip / meter / status ----------------------------------------------------------------

  /** @param {{uid: string, consumed: boolean}[]} order @param {string|null} current */
  setSetlist(order, current = null) {
    for (const c of this.setlistCells) { c.rect.destroy(); c.letter.destroy(); c.cross.destroy(); }
    this.setlistCells = [];
    let x = 8;
    for (const entry of order) {
      const c = this.model.find(entry.uid);
      if (!c) continue;
      const color = c.side === 'party' ? (PARTY_COLORS[c.id] || 0xffffff) : 0x3a3a4a;
      const rect = this.scene.add.rectangle(x, LAYOUT.setlistY, 8, 8, color, 1).setOrigin(0, 0).setDepth(DEPTH.strip);
      if (entry.uid === current) rect.setStrokeStyle(1, 0xffe066);
      const letter = this.scene.add.text(x, LAYOUT.setlistY, (c.name[0] || '?').toUpperCase(), textStyle(c.side === 'party' ? COLORS.black : COLORS.text)).setDepth(DEPTH.strip + 1);
      const cross = this.scene.add.text(x, LAYOUT.setlistY, 'x', textStyle(COLORS.red)).setDepth(DEPTH.strip + 2).setVisible(!!entry.consumed);
      if (this.model.heavy) letter.setFlipY(true);
      this.setlistCells.push({ rect, letter, cross, consumed: !!entry.consumed, uid: entry.uid });
      x += 10;
    }
    // Slowest first: the list is upside down, and says so.
    if (this.heavyTag) { this.heavyTag.destroy(); this.heavyTag = null; }
    if (this.model.heavy) this.heavyTag = smallText(this.scene, x + 3, LAYOUT.setlistY + 1, 'HEAVY', '#f8d820').setDepth(DEPTH.strip + 1);
    this.setSetlistNote(this.model.setlistNote);
  }

  /**
   * A line under the SETLIST, in small type: what is coming that is not a turn (the Dome's next course). `struck`
   * draws a red line through it (BAJONKA served Laserstein: that course is not coming).
   */
  setSetlistNote(note) {
    const s = this.scene;
    if (!note || !note.text) {
      if (this.setlistNote) { this.setlistNote.text.destroy(); this.setlistNote.strike.destroy(); this.setlistNote = null; this.drawSchedule(); this.refreshBars(); }
      return;
    }
    const L = LAYOUT.note;
    const lines = noteLines(note.text);
    if (!this.setlistNote || this.setlistNote.rows !== lines.length) {
      if (this.setlistNote) { for (const o of [this.setlistNote.text, this.setlistNote.strike]) o.destroy(); }
      const text = hasSmallType(s) ? smallText(s, L.x, L.y, '', '#f8f8f8') : s.add.text(L.x, L.y, '', textStyle(COLORS.text));
      text.setDepth(DEPTH.strip + 1);
      if (text.setLineSpacing) text.setLineSpacing(L.rowH - SMALL_LINE_H);
      const strike = s.add.rectangle(L.x, L.y + 3 + (lines.length - 1) * L.rowH, 1, 1, 0xe03040, 1).setOrigin(0, 0).setDepth(DEPTH.strip + 2);
      this.setlistNote = { text, strike, rows: lines.length };
      // What hangs under the note moves with it.
      this.drawSchedule();
      this.refreshBars();
    }
    const n = this.setlistNote;
    n.text.setText(lines.join('\n'));
    if (note.struck) n.text.setTint?.(0x9aa0a8); else n.text.clearTint?.();
    n.strike.width = Math.max(1, lines[lines.length - 1].length * SMALL_W);
    n.text.setVisible(this.visible !== false);
    n.strike.setVisible(this.visible !== false && !!note.struck);
  }

  /**
   * What an enemy has announced, in small type under the SETLIST (CH04_DESIGN.md "Quantized, four ahead"): its name
   * and its next moves in order. A struck step is gray with a red line through it; a cut (THE LYRIC) and a reach
   * (BZZZZT) are red. One enemy's line at a time; an empty list takes it down.
   */
  setSchedule(who, moves) {
    this.schedules = this.schedules || new Map();
    const of = this.model.find(who);
    // One whose bar is the clock has no list: the chord is written behind the band, a letter at a time (Chapter 6).
    const listed = !(of && of.traits && of.traits.unmoved);
    if (listed && moves && moves.length) this.schedules.set(who, moves); else this.schedules.delete(who);
    this.drawSchedule();
    this.refreshBars();
  }

  /** The announced list, under the note when there is one. `scheduleBottom` is the first free row below it. */
  drawSchedule() {
    const s = this.scene;
    for (const o of this.scheduleObjs || []) o.destroy();
    this.scheduleObjs = [];
    const first = [...(this.schedules || new Map()).entries()].find(([uid]) => { const c = this.model.find(uid); return c && this.model.isAlive(c); });
    if (!first) return;
    const [uid, list] = first;
    const c = this.model.find(uid);
    // The name on the row under the setlist, and the moves under it, one a row, in order (CH04_DESIGN.md "Quantized,
    // four ahead"). The column stays left of the lamp.
    const y0 = LAYOUT.note.y + this.noteRows() * LAYOUT.note.rowH;
    this.scheduleBottom = y0 + (list.length + 1) * 8;
    const put = (x, y, text, color) => {
      const t = hasSmallType(s) ? smallText(s, x, y, text, color) : s.add.text(x, y, text, textStyle(COLORS.text));
      t.setDepth(DEPTH.strip + 1).setVisible(this.visible !== false);
      this.scheduleObjs.push(t);
      return t;
    };
    put(8, y0, `${String(c.name).split(' ')[0].toUpperCase()}:`, '#c8ccd4');
    const room = Math.floor((LAYOUT.lamp13.x - 14) / SMALL_W);
    list.forEach((m, i) => {
      const move = m.skill ? this.model.moveFor(c, m.skill) : null;
      const label = String((move && move.short) || m.name || '...').toUpperCase().slice(0, room);
      const y = y0 + (i + 1) * 8;
      put(14, y, label, m.red || m.reach ? '#e03040' : (m.struck ? '#9aa0a8' : '#f8f8f8'));
      if (m.struck) {
        const r = s.add.rectangle(14, y + 3, label.length * SMALL_W, 1, 0xe03040, 1).setOrigin(0, 0).setDepth(DEPTH.strip + 2).setVisible(this.visible !== false);
        this.scheduleObjs.push(r);
      }
    });
  }

  /**
   * The X lamps on the judges' table (CH04_DESIGN.md "Strikes"): three small lamps over the right of the stage,
   * `n` of them lit red. Zero with none ever lit draws nothing.
   */
  setStrikes(n) {
    const s = this.scene;
    if (!this.strikeObjs) {
      if (!n) return;
      this.strikeObjs = [];
      for (let i = 0; i < 3; i++) {
        const x = WIDTH - 44 + i * 13, y = 24; // just under the PUNK meter, above the band
        const box = s.add.rectangle(x, y, 11, 11, 0x10101c, 1).setOrigin(0, 0).setStrokeStyle(1, 0xc8ccd4).setDepth(DEPTH.strip + 3); // over the stage's own graphics
        const mark = s.add.text(x + 2, y + 1, 'X', textStyle(COLORS.red)).setDepth(DEPTH.strip + 4);
        this.strikeObjs.push({ box, mark });
      }
      this.refreshBars();
    }
    this.strikeObjs.forEach((o, i) => { const lit = i < n; o.mark.setVisible(lit && this.visible !== false); o.box.setFillStyle(lit ? 0x4c1018 : 0x10101c, 1); });
  }

  setMeter(value, level, { beige = this.beige } = {}) {
    const L = LAYOUT.meter;
    if (this.meterTiles.length) {
      // 24 tiles; a full segment is 6 tiles (24 px); 100 lights every tile, 99 leaves the last dark.
      const lit = Math.floor((Math.max(0, Math.min(100, value)) / 100) * this.meterTiles.length);
      this.meterTiles.forEach((t, i) => t.setFrame(i < lit ? METER_FRAMES[Math.min(3, Math.floor(i / 6))] : 'meter_off'));
    } else {
      const g = this.meterG;
      g.clear();
      const segW = L.w / L.segments;
      for (let i = 0; i < L.segments; i++) {
        const x = L.x + i * segW;
        g.fillStyle(0x10101c, 1); g.fillRect(x, L.y, segW - 2, L.h);
        g.lineStyle(1, 0xf4f4f4, 1); g.strokeRect(x + 0.5, L.y + 0.5, segW - 3, L.h - 1);
        const segMin = i * 25;
        const frac = Math.max(0, Math.min(1, (value - segMin) / 25));
        const fw = Math.round((segW - 4) * frac);
        if (fw > 0) { g.fillStyle(LEVEL_COLORS[i], 1); g.fillRect(x + 1, L.y + 1, fw, L.h - 2); }
      }
    }
    this.beige = beige;
    this.meterLabel.setText(`PUNK ${level}`).setColor(beige ? MOOD.beige : COLORS.text);
    const pct = toonDamagePct(level);
    this.meterBonus.setText(pct ? `+${pct}%` : '').setColor(beige ? MOOD.beige : (BONUS_COLORS[level] || COLORS.text));
  }

  setActive(uid) { this.activeUid = uid; this.refreshStatus(); }

  refresh() {
    this.setMeter(this.model.meter, this.model.toonLevel, { beige: this.model.toonBeige() });
    this.setSetlist(this.model.getTurnOrder(), this.model.current ? this.model.current.uid : null);
    this.refreshStatus();
    this.refreshBars();
  }

  refreshStatus() {
    const members = this.model.party().slice(0, 4);
    this.statusRows.forEach((row, i) => {
      const c = this.oneLine ? null : members[i];
      row.hasBar = !!c && !c.ko && !this.model.hush && c.hp < c.maxHp; // nobody has HP in the silent bar: the word is the HP
      row.track.setVisible(row.hasBar); row.fill.setVisible(row.hasBar);
      if (!c) { row.name.setVisible(false); row.hp.setVisible(false); row.amp.setVisible(false); row.breath.setText('').setVisible(false); return; }
      // The name says whose turn it is, the number says how they are: a member can be both.
      const low = !c.ko && c.hp * 4 < c.maxHp;
      const ink = (color) => (c.ko ? COLORS.disabled : color);
      // SECOND TELL: a member whose HP is pink because it is under a quarter has a bang on the name too.
      const name = c.name.toUpperCase();
      row.name.setText(low && secondTell() ? `${name.slice(0, 6)}!` : name.slice(0, 7)).setColor(ink(c.uid === this.activeUid ? COLORS.yellow : COLORS.text)).setVisible(true);
      row.hp.setText(this.model.hush ? '--' : String(c.hp)).setColor(ink(low ? COLORS.pink : COLORS.text)).setVisible(true);
      row.amp.setText(c.auto ? 'AU' : String(c.amp)).setColor(ink(COLORS.blue)).setVisible(true);
      const breath = this.model.hasTerms(c) && !c.ko ? String(c.breath) : '';
      row.breath.setText(breath).setX(LAYOUT.status.breathX - breath.length * SMALL_W).setVisible(breath !== '');
      const w = LAYOUT.status.bar.w;
      row.fill.setFillStyle(low ? HP_BAR.low : HP_BAR.fill, 1).width = c.hp > 0 ? Math.max(1, Math.min(w, Math.floor((w * c.hp) / Math.max(1, c.maxHp)))) : 0;
    });
  }

  /** The EQUIP row, over a fight: the slot's name, the dash, and the thing that takes its place. Then RIFF, in pink. */
  async equipRow(ev) {
    const s = this.scene;
    const L = LAYOUT.command;
    const win = new Window(s, 24, 92, 208, 40, { depth: DEPTH.menu + 10 });
    const slot = s.add.text(34, 100, `${String(ev.slot).toUpperCase()}:`, textStyle(COLORS.disabled)).setDepth(DEPTH.menu + 11);
    const what = s.add.text(34, 114, '\u2014', textStyle(COLORS.disabled)).setDepth(DEPTH.menu + 11);
    await s.wait(700);
    s.sfx('equip', 'confirm');
    what.setText(String(ev.name).toUpperCase()).setColor(COLORS.yellow);
    await s.wait(500);
    const back = s.add.rectangle(L.x + 6, L.y + 6, L.w - 12, L.h - 12, 0x101018, 1).setOrigin(0, 0).setDepth(DEPTH.menu + 10);
    const word = 'RIFF';
    const letters = [...word].map((ch, i) => s.add.text(L.x + 16 + i * 8, L.y + 20, ch, textStyle(COLORS.disabled)).setDepth(DEPTH.menu + 11));
    for (const o of letters) { await s.wait(180); o.setColor(COLORS.pink); s.sfx('letter_on', 'cursor'); }
    await s.wait(700);
    for (const o of [slot, what, back, ...letters]) o.destroy();
    win.destroy();
  }

  /** The end of the Sludge Duel: one window the width of the screen, one line in it, and nobody's HP. */
  showOneLine() {
    this.oneLine = true;
    this.statusWin.setVisible(false);
    this.commandWin.setSize(LAYOUT.status.x + LAYOUT.status.w - LAYOUT.command.x, LAYOUT.command.h);
    this.refreshStatus();
  }

  // ---- message strip / enemy name / scan ------------------------------------------------------

  /** `{ tip: true }` prints the line in onboarding beige (how-to lines: "Confirm on the crash."). */
  showMessage(text, { tip = false } = {}) {
    if (!this.msgText.scene) return undefined; // the fight was torn down (a load, a game over) as a window opened
    if (!text) return this.clearMessage();
    this.msgText.setColor(tip ? MOOD.beige : COLORS.text);
    // The strip's bottom edge stays at y 158; extra rows grow upward, away from the command window. While a tab
    // sits on the windows' top edge (BAJONKA's legend, the deadline) the strip stops where the tab starts.
    const L = LAYOUT.message;
    const lines = wrapMessage(text);
    const h = L.h + (lines.length - 1) * LINE_H;
    const bottom = this.legend || this.deadlineTag ? Math.min(L.y + L.h, LAYOUT.legend.y) : L.y + L.h;
    const y = bottom - h;
    this.msgBack.setPosition(L.x, y).setSize(L.w, h).setVisible(true);
    this.msgText.setPosition(L.x + 4, y + 3).setText(lines.join('\n')).setVisible(true);
    return undefined;
  }

  clearMessage() { this.msgText.setVisible(false); this.msgBack.setVisible(false); }

  /**
   * The name plate over the cursor's target. `tag` adds a second row: what BAJONKA would do to it (STACK, SERVE),
   * or the bar an enemy carries (PRIDE 80).
   */
  showEnemyName(name, { tag = null, tagColor = COLORS.yellow } = {}) {
    const L = LAYOUT.enemyName;
    if (!this.nameText) {
      this.nameText = this.scene.add.text(L.x + 8, L.y + 6, '', textStyle(COLORS.text)).setDepth(DEPTH.menu + 2);
      this.nameTag = this.scene.add.text(L.x + 8, L.y + 6 + LINE_H, '', textStyle(COLORS.yellow)).setDepth(DEPTH.menu + 2);
    }
    // The window is as wide as the name needs (never narrower than the pixel map's 128), and stops short of the meter.
    const cols = colsIn(LAYOUT.meter.x - 8 - L.x); // 15
    const label = plateName(name, cols);
    const second = tag ? String(tag).slice(0, cols) : '';
    const w = Math.max(L.w, Math.max(label.length, second.length) * CHAR_W + 16);
    const h = L.h + (second ? LINE_H : 0);
    if (this.nameWin && (this.nameWinW !== w || this.nameWinH !== h)) { this.nameWin.destroy(); this.nameWin = null; }
    if (!this.nameWin) { this.nameWin = new Window(this.scene, L.x, L.y, w, h, { depth: DEPTH.menu }); this.nameWinW = w; this.nameWinH = h; }
    this.nameWin.open(true);
    this.nameText.setText(label).setVisible(true);
    this.nameTag.setText(second).setColor(tagColor).setVisible(!!second);
  }

  hideEnemyName() { if (this.nameWin) { this.nameWin.close(true); this.nameText.setVisible(false); this.nameTag.setVisible(false); } }

  /** Scan window (My Brain Thinks): HP, weak, resist; waits for confirm. */
  async showScan(info) {
    const L = LAYOUT.scan;
    const cols = colsIn(L.w); // 19
    const weak = `WEAK ${(info.weak || []).join(',') || '-'}`;
    const res = `RES ${(info.resist || []).join(',') || '-'}`;
    // WEAK and RES share a row when they fit; otherwise each gets its own, and the window grows to hold them.
    const lines = [
      ...wrapWords(`${info.name}`, cols),
      `HP ${info.hp}/${info.maxHp}`,
      ...(`${weak} ${res}`.length <= cols ? [`${weak} ${res}`] : [...wrapWords(weak.replace(/,/g, ', '), cols), ...wrapWords(res.replace(/,/g, ', '), cols)]),
    ];
    const win = new Window(this.scene, L.x, L.y, L.w, Math.max(L.h, 12 + lines.length * LINE_H), { depth: DEPTH.menu });
    await win.open(true);
    const texts = lines.map((t, i) => this.scene.add.text(L.x + 8, L.y + 8 + i * LINE_H, t, textStyle(COLORS.text)).setDepth(DEPTH.menu + 2));
    const p = new Prompt(this);
    this.activeMenu = p;
    await p.open();
    for (const t of texts) t.destroy();
    win.destroy();
  }

  // ---- menus -------------------------------------------------------------------------------------

  /**
   * Command window: 2×3 grid STRUM/RIFF/NOISE | ITEM/TUNE/BAIL. `selected` is an index into `commands`
   * (the order the model lists them), mapped onto the grid so the cursor comes back on the command
   * the player used last. Resolves the command id or null.
   */
  async commandMenu(commands, selected = 0) {
    const L = LAYOUT.command;
    // Two or three commands (the silent bar's HUSH and LISTEN) are one column, each with what it does.
    const short = commands.length < 6;
    // The part a fight wants from them has the first line to itself, over the usual six (the duel, Chapter 8).
    const part = !short && commands[0].id === 'part';
    const order = short ? commands.map((_, i) => i) : part ? [0, -1, 1, 4, 2, 5, 3, 6] : [0, 3, 1, 4, 2, 5];
    const items = order.map((i) => (i < 0 ? { divider: true, blank: true } : { ...commands[i] }));
    // A seventh command is a legend on the window's edge, on the cancel key (Lucky's BAJONKA). Cancel does nothing
    // on anyone else's window. While she cannot be called it prints the reason.
    const legend = commands.find((c) => c.legend) || null;
    let viaCancel = null;
    const menu = new CursorMenu(this, {
      x: L.x, y: L.y, w: this.oneLine ? this.commandWin.fullW : L.w, h: L.h, items, cols: short ? 1 : 2, rows: part ? 4 : 3, selected: Math.max(0, order.indexOf(selected)), cancelable: false, win: this.commandWin,
      rowH: part ? 11 : L.rowH, colW: short ? null : L.colW, textDy: part ? -1 : 1, // rows y 169 / 185 / 201, cursor columns x 16 / 70
      onHover: (it) => { if (it.disabled && it.reason) this.showMessage(it.reason); else if (it.desc) this.showMessage(it.desc); else this.clearMessage(); },
      onCancel: legend ? (m) => {
        if (legend.disabled) { sfx('cancel'); if (legend.reason) this.showMessage(legend.reason); return; }
        sfx('confirm'); viaCancel = legend.id; m.choose(-1);
      } : null,
    });
    this.activeMenu = menu;
    const idx = await menu.open();
    this.clearMessage();
    if (viaCancel) return viaCancel;
    return idx < 0 ? null : items[idx].id;
  }

  /** Scrolling submenu (riffs + SYNC divider, items, noise words). Resolves the entry or null. */
  async listMenu(entries, { selected = 0 } = {}) {
    const L = LAYOUT.submenu;
    const items = entries.map((e) => (e.divider ? { divider: true, label: e.label } : { ...e, right: e.right ?? (e.cost !== undefined ? e.cost : (e.qty !== undefined ? `x${e.qty}` : null)) }));
    // The submenu sits over the stage (y 24..84) and the message strip above the command windows grows upward from
    // y 158 by at most two rows, so a long description never reaches the list.
    const menu = new CursorMenu(this, {
      x: L.x, y: L.y, w: L.w, h: L.h, items, cols: 1, rows: L.rows, selected, cancelable: true,
      onHover: (it) => { if (it.disabled && it.reason) this.showMessage(it.reason); else if (it.desc) this.showMessage(it.desc); else this.clearMessage(); },
    });
    this.activeMenu = menu;
    const idx = await menu.open();
    this.clearMessage();
    return idx < 0 ? null : entries[idx];
  }

  /** The hand (ui/CardPanel.js). Resolves `{ cards }`, `{ circle }`, `{ finisher: true }` or null when it is torn down. */
  async cardMenu() {
    const panel = new CardPanel(this, this.model, DEPTH.menu);
    this.activeMenu = panel;
    return panel.open();
  }

  /**
   * The word bank (ui/TermsPanel.js). Resolves `{ clauses }`, `{ entry }` (a riff row under them) or null. `opts` as the
   * panel takes them.
   */
  async termsMenu(opts) {
    const panel = new TermsPanel(this, this.model, { depth: DEPTH.menu, ...opts });
    this.activeMenu = panel;
    return panel.open();
  }

  /** Target picker over sprites; resolves a uid or null. */
  async targetMenu(targets) {
    if (!targets.length) return null;
    const picker = new TargetPicker(this, targets, {
      onHover: (t) => {
        // A gray target says why in the strip. The plate's second row: what BAJONKA would do, else the bar it carries.
        if (t.side === 'enemy') this.showEnemyName(t.name, { tag: t.gray ? null : (t.tag || t.bar || null), tagColor: t.tag ? COLORS.yellow : '#a8f0b8' });
        if (t.gray) this.showMessage(t.gray); else this.clearMessage();
      },
    });
    this.activeMenu = picker;
    const uid = await picker.open();
    this.hideEnemyName();
    this.clearMessage();
    return uid;
  }

  /**
   * "SET BREAK": XP, $, drops, level-ups with new riffs. Waits for confirm. Nine rows to a page: a whole band that
   * levels needs more than one. A mark in the corner says there is another, and confirm turns to it.
   */
  async rewards(summary, model) {
    const L = LAYOUT.rewards;
    const lines = [{ t: 'SET BREAK', c: COLORS.yellow }, { t: `XP +${summary.xp}   $ +${summary.money}`, c: COLORS.text }];
    const items = model.data.items || {};
    const equip = model.data.equipment || {};
    const cols = colsIn(L.w); // 20
    const push = (t, c) => { for (const row of wrapWords(t, cols)) lines.push({ t: row, c }); };
    // An encounter's own line under the money ("Nobody here carries cash.").
    if (model.encounter && model.encounter.rewardLine) push(model.encounter.rewardLine, COLORS.text);
    if (summary.scrap) push(`SCRAP +${summary.scrap}`, COLORS.tip);
    for (const d of summary.drops) push(`Got ${(items[d] || equip[d] || { name: d }).name}`, COLORS.green);
    if (summary.cover) push(`Learned a cover: ${((model.data.riffs || {})[summary.cover] || { name: summary.cover }).name.toUpperCase()}`, COLORS.yellow);
    for (const up of summary.levelups) {
      // A member on the bench levels too (Sticky with the amp): the name comes from the record.
      push(`${(model.find(up.who) || (model.data.characters || {})[up.who] || { name: up.who }).name} LV ${up.to}!`, COLORS.pink);
      if (up.chops > 0) lines.push({ t: ` +${jammies(up.chops)}`, c: COLORS.tip });
      for (const r of up.riffs) for (const row of wrapWords(`+${r}`, cols - 1)) lines.push({ t: ` ${row}`, c: COLORS.text });
    }
    // Cut to what there is to say, and centred where the full window would be.
    const h = Math.min(L.h, 14 + Math.min(REWARD_ROWS, lines.length) * LINE_H);
    const y = L.y + Math.floor((L.h - h) / 2);
    const win = new Window(this.scene, L.x, y, L.w, h, { depth: DEPTH.rewards });
    await win.open(!!services.ui?.textInstant);
    for (let at = 0; at < lines.length; at += REWARD_ROWS) {
      const objs = lines.slice(at, at + REWARD_ROWS).map((l, i) => this.scene.add.text(L.x + 8, y + 8 + i * LINE_H, l.t, textStyle(l.c)).setDepth(DEPTH.rewards + 2));
      if (at + REWARD_ROWS < lines.length && hasFrame(this.scene, 'arrow_more')) objs.push(this.scene.add.image(L.x + L.w - 14, y + 10, UI_KEY, 'arrow_more').setOrigin(0, 0).setDepth(DEPTH.rewards + 2));
      const p = new Prompt(this);
      this.activeMenu = p;
      await p.open();
      for (const o of objs) o.destroy();
      if (this.gone) return; // the scene went away under it
    }
    await win.close(!!services.ui?.textInstant);
    win.destroy();
  }

  /** Feed a logical action to the open menu (called by the scene from Input.justPressed). */
  onAction(action) {
    if (this.activeMenu && typeof this.activeMenu.onAction === 'function') this.activeMenu.onAction(action);
  }

  hasMenu() { return !!this.activeMenu; }

  closeMenus() {
    if (this.activeMenu) { this.activeMenu.forceClose(); this.activeMenu = null; }
    this.hideEnemyName();
    this.clearMessage();
  }

  destroy() {
    this.gone = true;
    this.closeMenus();
    for (const c of this.setlistCells) { c.rect.destroy(); c.letter.destroy(); c.cross.destroy(); }
    this.setlistCells = [];
    if (this.setlistNote) { this.setlistNote.text.destroy(); this.setlistNote.strike.destroy(); this.setlistNote = null; }
    for (const o of this.scheduleObjs || []) o.destroy();
    this.scheduleObjs = []; this.schedules = null;
    for (const o of this.strikeObjs || []) { o.box.destroy(); o.mark.destroy(); }
    this.strikeObjs = null;
    this.barPlates.clear();
    this.word = null; this.legend = null; this.deadlineTag = null;
  }
}
