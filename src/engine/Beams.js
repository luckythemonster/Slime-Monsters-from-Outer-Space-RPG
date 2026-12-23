// The scan (docs/chapters/CH05_DESIGN.md "Lucky as a puddle", "The grid"): red lines that sweep a map's floor while
// Lucky is a puddle. The rules here are pure (no Phaser); `BeamField` below them draws and applies them.
//
//   "beams": {
//     "condition": "flags.ch05_puddle",
//     "lines": [{ "axis": "x", "from": 3, "to": 12, "span": [8, 13], "period": 4200, "phase": 0 }],
//     "start": { "x": 14, "y": 9 },          where a caught Lucky goes when they have not been in a gap yet
//     "say": "UNCLASSIFIED LIQUID.",
//     "counter": "ch05_scans"
//   }
//
// A line with `axis` "x" stands up and down and sweeps left and right between the tile columns `from` and `to`; "y"
// lies flat and sweeps between two rows. `span` is the tiles it reaches along its own length. A sweep there and back
// takes `period` ms. A gap (the map's `puddle.low` tiles) hides Lucky, and so does an open text box, which covers the
// floor under it (rows 10 to 13 of the screen).
import { TILE, DEPTH, HEIGHT, scaleMs } from '../config.js';

/** How close, in pixels, the middle of a line comes to the middle of the puddle before it has them. */
export const BEAM_REACH = 5;
/** The screen rows a text box covers, in pixels from the top. */
export const BOX_TOP = 160;

/** Where a line is, in pixels along its axis, `ms` into the sweep. There and back, at one speed. */
export function beamAt(line, ms) {
  const period = Math.max(1, line.period || 4000);
  const t = ((((ms + (line.phase || 0)) % period) + period) % period) / period;
  const k = t < 0.5 ? t * 2 : 2 - t * 2;
  const a = line.from * TILE + TILE / 2;
  const b = line.to * TILE + TILE / 2;
  return a + (b - a) * k;
}

/** True when a line at `ms` crosses the point (px, py), in map pixels. */
export function beamHits(line, ms, px, py) {
  const at = beamAt(line, ms);
  const [along, across] = line.axis === 'y' ? [px, py] : [py, px];
  const [lo, hi] = line.span || [0, 999];
  if (along < lo * TILE || along >= (hi + 1) * TILE) return false;
  return Math.abs(across - at) <= BEAM_REACH;
}

/** True when the tile is one of a list of `[x, y]` pairs. */
export const inTiles = (list, x, y) => (list || []).some((t) => t[0] === x && t[1] === y);

export class BeamField {
  /** @param {Phaser.Scene} scene ExploreScene @param {object} def the map's `beams` */
  constructor(scene, def) {
    this.scene = scene;
    this.def = def;
    this.ms = 0;
    this.held = 0;            // a catch is playing
    this.last = def.start ? { ...def.start } : null; // the last gap Lucky was in
    this.scans = 0;
    this.views = (def.lines || []).map((line) => {
      const [lo, hi] = line.span || [0, 0];
      const len = (hi - lo + 1) * TILE;
      const y = line.axis === 'y';
      const make = (w, color, alpha) => scene.add.rectangle(0, 0, y ? len : w, y ? w : len, color, alpha).setOrigin(y ? 0 : 0.5, y ? 0.5 : 0).setDepth(DEPTH.DECO + 0.6);
      return { line, glow: make(7, 0xd83030, 0.28), core: make(1, 0xff5a5a, 1), lo: lo * TILE };
    });
    this.place();
  }

  place() {
    for (const v of this.views) {
      const at = Math.round(beamAt(v.line, this.ms));
      for (const o of [v.glow, v.core]) { if (v.line.axis === 'y') o.setPosition(v.lo, at); else o.setPosition(at, v.lo); }
    }
  }

  /** True when an open text box is over this point. */
  underBox(py) {
    return this.scene.boxOpen() && py - this.scene.cameras.main.scrollY >= BOX_TOP && py - this.scene.cameras.main.scrollY < HEIGHT;
  }

  /** One frame. `playing`: the player has control. The lines always move; they only see while somebody can move. */
  update(delta, playing) {
    this.ms += Math.min(100, delta);
    this.place();
    const p = this.scene.player;
    if (!playing || !p || this.held) return;
    if (this.scene.inGap()) { if (!p.moving) this.last = { x: p.tileX, y: p.tileY }; return; }
    const py = p.y - 4; // the puddle is flat: its middle is four pixels off the floor of its tile
    if (this.underBox(py)) return;
    if (this.views.some((v) => beamHits(v.line, this.ms, p.x, py))) this.caught();
  }

  /** A line has them: it says what it thinks it saw, and Lucky is back under the last thing they were under. */
  async caught() {
    const scene = this.scene;
    this.held = 1;
    this.scans += 1;
    scene.lockInput(true);
    try {
      await scene.scanned(this.def, this.last);
      await new Promise((resolve) => scene.time.delayedCall(scaleMs(120), resolve));
    } finally {
      scene.lockInput(false);
      this.held = 0;
    }
  }

  destroy() { for (const v of this.views) { v.glow.destroy(); v.core.destroy(); } this.views = []; }

  debug() { return { ms: this.ms, scans: this.scans, last: this.last, at: this.views.map((v) => Math.round(beamAt(v.line, this.ms))) }; }
}

export default BeamField;
