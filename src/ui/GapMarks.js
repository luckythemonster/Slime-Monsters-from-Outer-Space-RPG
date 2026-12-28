// The marks on a gap Lucky can shout across (docs/chapters/CH07_DESIGN.md "On the map"). Two pink chevrons sit in the
// first open tile at each end of what is still open, and point the way a clause would go. When Lucky stands at one and
// faces it, SHOUT is over their head: the confirm key is the shout.
import { DEPTH, TILE } from '../config.js';
import { gapEnds } from '../engine/Clause.js';
import { SMALL_W, hasSmallType, smallText } from './SmallType.js';

const PINK = 0xff5cc8;
const INK = 0x141018;
const BEAT_MS = 420;

export class GapMarks {
  constructor(scene) { this.scene = scene; this.g = null; this.tag = null; }

  /** @param {boolean} active the player is in control and could shout @param {boolean} here a shout from here would land */
  update(time, active, here) {
    const { scene } = this;
    if (!active) { this.hide(); return; }
    const ends = gapEnds(scene.state, scene.mapDef);
    if (!this.g) this.g = scene.add.graphics().setDepth(DEPTH.DECO + 0.6);
    this.g.clear().setVisible(true);
    const beat = Math.floor(time / BEAT_MS) % 3;
    for (const { x, y, dir } of ends) {
      const cx = x * TILE + TILE / 2;
      const cy = y * TILE + TILE / 2;
      for (let i = 0; i < 2; i++) {
        const at = cx + dir * (i * 6 - 4);
        this.chevron(at, cy, dir, INK, 1, 1);
        this.chevron(at, cy, dir, PINK, beat === i ? 1 : 0.45, 0);
      }
    }
    if (!here || !hasSmallType(scene)) { if (this.tag) this.tag.setVisible(false); return; }
    if (!this.tag) this.tag = smallText(scene, 0, 0, 'SHOUT', '#ff5cc8').setDepth(DEPTH.OVER + 5);
    const p = scene.player;
    this.tag.setVisible(true).setPosition(Math.round(p.x - (5 * SMALL_W) / 2), Math.round(p.y - 34));
  }

  chevron(x, y, dir, color, alpha, drop) {
    this.g.fillStyle(color, alpha);
    for (let i = 0; i < 4; i++) {
      const px = x + dir * (i - 2);
      this.g.fillRect(px, y - 4 + i + drop, 2, 1);
      this.g.fillRect(px, y + 3 - i + drop, 2, 1);
    }
  }

  hide() { if (this.g) this.g.setVisible(false); if (this.tag) this.tag.setVisible(false); }

  destroy() { for (const o of [this.g, this.tag]) if (o) o.destroy(); this.g = null; this.tag = null; }
}
