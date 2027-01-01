// Lucky as a puddle (docs/chapters/CH05_DESIGN.md "Lucky as a puddle"): a shape the leader takes on the map. A
// puddle is eight pixels tall, moves at three quarters of a walk, makes no sound, has no hands, leaves the band
// standing where it was, and fits through a gap.
//
//   "puddle": { "low": [[4, 6], [5, 6]] }     the map's gaps: tiles only a puddle can be on (under a door, a sofa)
//
// A gap may be a solid tile or lie under a solid entity. On a gap nothing sees Lucky: not the scan (engine/Beams.js),
// not an enemy. An entity with `"puddle": true` has a script a puddle can use; every other one needs hands.
//
// The shape is a flag, so it is in the save. Once Lucky owns the PUDDLE node it is a verb: confirm facing a gap asks
// and pours them in, and confirm on open floor stands them up again, whatever they face. Before that only a script turns it on and off.
//
// The rules are pure. `GapGlints` draws the twinkle on the gaps while the verb is Lucky's.
import { leaderOf } from './Party.js';
import { TILE, DEPTH } from '../config.js';

/** The flag that says the leader is a puddle. */
export const PUDDLE_FLAG = 'ch05_puddle';
/** Lucky's story node (practice.json): the puddle as a verb. */
export const PUDDLE_NODE = 'puddle';
/** The sheet a puddle walks in. */
export const PUDDLE_SHEET = 'lucky_puddle';

export const isPuddle = (state) => !!(state && state.flags && state.flags[PUDDLE_FLAG]);

/** True when the leader can pour themself: Lucky, with the node. */
export function canPour(state) {
  const m = leaderOf(state);
  return !!m && m.id === 'lucky' && (m.nodes || []).includes(PUDDLE_NODE);
}

/** The map's gaps, as `[x, y]` pairs. */
export const gapsOf = (mapDef) => (mapDef && mapDef.puddle && mapDef.puddle.low) || [];
export const isGap = (mapDef, x, y) => gapsOf(mapDef).some((t) => t[0] === x && t[1] === y);

const PERIOD_MS = 2200;
const STEPS = [['hint_glint_a', 110], ['hint_glint_b', 220], ['hint_glint_a', 330]];

export class GapGlints {
  constructor(scene) { this.scene = scene; this.imgs = []; this.map = null; }

  /** @param {boolean} active the player is in control and could pour from here */
  update(time, active) {
    const scene = this.scene;
    if (this.map !== scene.mapId) { this.destroy(); this.map = scene.mapId; }
    if (!active) { for (const i of this.imgs) i.setVisible(false); return; }
    const tex = scene.textures.exists('ui') ? scene.textures.get('ui') : null;
    if (!tex || !tex.has(STEPS[0][0])) return;
    if (!this.imgs.length) {
      this.imgs = gapsOf(scene.mapDef).map(([x, y]) => scene.add.image(x * TILE + 8, y * TILE + 12, 'ui', STEPS[0][0]).setDepth(DEPTH.OVER + 1).setVisible(false));
    }
    this.imgs.forEach((img, i) => {
      const t = (time + i * 370) % PERIOD_MS;
      const step = STEPS.find(([, until]) => t < until);
      img.setVisible(!!step);
      if (step) img.setFrame(step[0]);
    });
  }

  destroy() { for (const i of this.imgs) i.destroy(); this.imgs = []; this.map = null; }
}
