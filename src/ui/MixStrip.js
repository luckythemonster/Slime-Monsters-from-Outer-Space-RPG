// The mix strip (docs/chapters/CH08_DESIGN.md "ch08_vfw_set"): what somebody at the back of the room is doing with the
// faders. One row in the strip of the screen that is under the battle windows: four channels and one hand. It listens to
// the model's `mix` event and says nothing else. Nobody in the game explains it.
import { UI_KEY } from './atlas.js';
import { smallText, SMALL_W } from './SmallType.js';
import { sfx } from './theme.js';

/** The strip fills the eight pixels below the windows. Each channel is a name, a track and a knob. */
export const MIX_LAYOUT = { x: 8, y: 216, w: 240, h: 8, pitch: 60, track: 20, knob: 3 };
/** The names on the tape, in the order they are on the board. */
const CHANNELS = [['lucky', 'VOX'], ['phoenix', 'BASS'], ['diego', 'GTR'], ['sticky', 'DRUMS']];
const AT = { up: 1, rest: 0.55, down: 0.1 };

export default class MixStrip {
  /**
   * @param {Phaser.Scene} scene the battle
   * @param {number} depth
   * @param {(ms: number) => number} scaleMs the battle's text and effect speed
   */
  constructor(scene, depth, scaleMs = (ms) => ms) {
    const L = MIX_LAYOUT;
    this.scene = scene;
    this.scaleMs = scaleMs;
    this.at = {};
    this.back = scene.add.rectangle(L.x, L.y, L.w, L.h, 0x141018, 1).setOrigin(0, 0).setDepth(depth);
    this.rows = CHANNELS.map(([id, name], i) => {
      const x = L.x + 4 + i * L.pitch;
      const label = smallText(scene, x, L.y, name, '#d8d4c8').setDepth(depth + 1);
      const tx = x + name.length * SMALL_W + 2;
      const track = scene.add.rectangle(tx, L.y + 4, L.track, 1, 0x585058, 1).setOrigin(0, 0).setDepth(depth + 1);
      const knob = scene.add.rectangle(tx, L.y + 1, L.knob, 6, 0xf8f8f8, 1).setOrigin(0, 0).setDepth(depth + 2);
      this.at[id] = 'rest';
      const row = { id, tx, label, track, knob };
      knob.x = this.knobX(row, 'rest');
      return row;
    });
    this.hand = scene.add.image(0, 0, UI_KEY, 'cursor').setOrigin(0, 0).setDepth(depth + 3).setVisible(false);
  }

  knobX(row, at) { return row.tx + Math.round((MIX_LAYOUT.track - MIX_LAYOUT.knob) * AT[at]); }

  /** Move the faders. The hand goes to the one that came up, and stays on it. */
  set({ up = null, down = null } = {}) {
    for (const row of this.rows) {
      const at = row.id === up ? 'up' : row.id === down ? 'down' : 'rest';
      if (this.at[row.id] === at) continue;
      this.at[row.id] = at;
      row.knob.setFillStyle(at === 'up' ? 0x39ff8a : at === 'down' ? 0xe88830 : 0xf8f8f8, 1);
      this.scene.tweens.killTweensOf(row.knob);
      this.scene.tweens.add({ targets: row.knob, x: this.knobX(row, at), duration: this.scaleMs(240), ease: 'Linear', onUpdate: () => { row.knob.x = Math.round(row.knob.x); } });
    }
    const row = this.rows.find((r) => r.id === up);
    this.hand.setVisible(!!row);
    if (row) { this.hand.setPosition(this.knobX(row, 'up') - 9, MIX_LAYOUT.y); sfx('cursor'); }
  }

  objects() { return [this.back, this.hand, ...this.rows.flatMap((r) => [r.label, r.track, r.knob])]; }

  destroy() {
    for (const r of this.rows) this.scene.tweens.killTweensOf(r.knob);
    for (const o of this.objects()) o.destroy();
  }
}
