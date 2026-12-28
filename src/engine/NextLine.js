// The NEXT line (docs/ARCHITECTURE.md section 4, map format): where to go, in plain words, at the foot of the field.
//
// A map may carry `"next": [{ "if": "<condition>", "hint": "<words>", "at": [x, y] }, ...]`. The first entry whose
// condition holds (an entry with no `if` always holds) is shown as one line, NEXT: <hint>, and a yellow arrow bobs
// over `at` when that tile is on the map. `"gap": "<id>"` is one more
// condition: some of that gap is still open. With no entry that holds, nothing shows. Like the interact hints it hides
// whenever the player is not in control. It is the game talking to the player, not anyone in the room, the same
// voice as the kitchen's strip (engine/Solo.js), which owns the foot of the screen while it is up.
import { TILE, DEPTH, WIDTH, HEIGHT } from '../config.js';
import { COLORS, FONT_SIZE, LINE_H, textStyle } from '../ui/theme.js';
import { evaluate } from './Conditions.js';
import { gapOpen } from './Clause.js';

/** Columns of the field font (8 px a letter) across the strip, after its margins. */
const COLS = 30;

/**
 * The entry a map shows for a state, or null.
 * @param {object|null} mapDef
 * @param {object} state
 * @returns {{hint: string, at?: [number, number]}|null}
 */
export function nextFor(mapDef, state) {
  const list = mapDef && Array.isArray(mapDef.next) ? mapDef.next : [];
  for (const e of list) {
    let ok = true;
    if (e.if !== undefined) { try { ok = !!evaluate(e.if, state); } catch { ok = false; } }
    if (ok && e.gap && !gapOpen(state, mapDef, e.gap)) ok = false;
    if (ok) return e.hint ? e : null; // `"hint": null` says nothing, on purpose
  }
  return null;
}

/** "NEXT: " and the hint, broken at a space into lines of COLS columns or fewer. */
export function nextLines(hint) {
  const words = `NEXT: ${hint}`.split(' ');
  const lines = [''];
  for (const w of words) {
    const cur = lines[lines.length - 1];
    if (cur && cur.length + 1 + w.length > COLS) lines.push(w);
    else lines[lines.length - 1] = cur ? `${cur} ${w}` : w;
  }
  return lines;
}

export class NextLine {
  constructor(scene) {
    this.scene = scene;
    this.back = null;
    this.text = null;
    this.arrow = null;
    this.shown = null;
    this.at = null;
  }

  /** One frame. `live` is false while the player is not in control. */
  update(time, live) {
    const scene = this.scene;
    const e = live ? nextFor(scene.mapDef, scene.state) : null;
    if (!e) { this.hide(); return; }
    if (!this.back) {
      this.back = scene.add.rectangle(0, 0, WIDTH, 12, 0x141018, 0.8).setOrigin(0, 0);
      this.text = scene.add.text(6, 0, '', textStyle(COLORS.yellow, { lineSpacing: LINE_H - FONT_SIZE - 2 }));
      for (const o of [this.back, this.text]) o.setScrollFactor(0).setDepth(DEPTH.OVER + 4);
    }
    if (this.shown !== e.hint) {
      const lines = nextLines(e.hint);
      const h = lines.length * 12 + 1;
      this.back.setPosition(0, HEIGHT - h).setSize(WIDTH, h);
      this.text.setPosition(6, HEIGHT - h + 2).setText(lines.join('\n'));
      this.shown = e.hint;
    }
    this.back.setVisible(true);
    this.text.setVisible(true);
    this.at = Array.isArray(e.at) ? e.at : null;
    if (this.at) {
      if (!this.arrow) {
        // Above the strip: a door at the foot of the screen is where the arrow is needed most.
        const g = scene.add.graphics().setDepth(DEPTH.OVER + 6);
        g.fillStyle(0x141018, 1); g.fillTriangle(-6, -9, 6, -9, 0, 0);
        g.fillStyle(0xf8d820, 1); g.fillTriangle(-5, -8, 5, -8, 0, -1);
        g.fillStyle(0xf8f8f8, 1); g.fillRect(-2, -7, 2, 2);
        this.arrow = g;
      }
      const bob = Math.floor(time / 260) % 2 * 2;
      this.arrow.setVisible(true).setPosition(e.at[0] * TILE + TILE / 2, e.at[1] * TILE - 1 - bob);
    } else if (this.arrow) this.arrow.setVisible(false);
  }

  hide() {
    if (this.back) this.back.setVisible(false);
    if (this.text) this.text.setVisible(false);
    if (this.arrow) this.arrow.setVisible(false);
  }

  /** What is on screen, for tests: the hint and the arrow's tile, or null. */
  probe() {
    if (!this.text || !this.text.visible) return null;
    return { hint: this.shown, at: this.at };
  }

  destroy() {
    for (const o of [this.back, this.text, this.arrow]) if (o) o.destroy();
    this.back = this.text = this.arrow = null;
    this.shown = null;
  }
}
