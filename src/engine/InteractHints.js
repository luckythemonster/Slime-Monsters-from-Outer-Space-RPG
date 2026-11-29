// Interact hints (docs/DESIGN.md "Interact hints"): what on this map answers CONFIRM.
//   glint   every `object` with a script twinkles pink every couple of seconds until it has been looked at once
//           (`flags.looked_<map>_<id>`, saved). Objects with no sprite of their own (a sign or a poster drawn
//           in the tiles) twinkle on their tile: those are the ones nobody would guess.
//   bubble  whatever the player is facing that CONFIRM would open (an object, a person, Bajonka) gets a small
//           speech bubble over it, looked at or not.
// Both hide whenever the player is not in control: a cutscene, a window, a fade, a battle.
import { TILE, DEPTH } from '../config.js';
import { services } from './services.js';
import { DELTA } from './Entities.js';

const UI_KEY = 'ui';
const GLINT_PERIOD_MS = 2200;
/** One twinkle: small, big, small, 110 ms each; dark for the rest of the period. */
const GLINT_STEPS = [['hint_glint_a', 110], ['hint_glint_b', 220], ['hint_glint_a', 330]];
const BUBBLE_FRAME = 'hint_talk';
const BOB_MS = 400;

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The flag that records an object has been looked at. */
export function lookedFlag(mapId, entityId) { return `looked_${mapId}_${entityId}`; }

/** True for an entity CONFIRM opens: it has a script or is a save point, and is not a fight or a bandmate. */
export function isInteractable(e) {
  return !!e && e.type !== 'player' && e.type !== 'follower' && e.type !== 'enemy' && (!!e.def.script || e.type === 'save');
}

export default class InteractHints {
  /** @param {Phaser.Scene & {entities: Map<string, any>, player: any, mapId: string}} scene ExploreScene */
  constructor(scene) {
    this.scene = scene;
    /** @type {Map<string, {entity: any, img: Phaser.GameObjects.Image}>} */
    this.glints = new Map();
    this.bubble = null;
    this.target = null;
  }

  get ready() {
    const tex = this.scene.textures.exists(UI_KEY) ? this.scene.textures.get(UI_KEY) : null;
    return !!tex && tex.has(BUBBLE_FRAME) && GLINT_STEPS.every(([f]) => tex.has(f));
  }

  /** Height in px of what the entity shows: its sprite, or one tile for an object drawn in the map. */
  heightOf(e) { return e.sheet ? Math.max(TILE, e.height) : TILE; }

  /** An object still twinkles when it has a script, is on the map and has not been looked at. */
  wantsGlint(e) {
    return e.type === 'object' && !!e.def.script && !services.state.flags[lookedFlag(this.scene.mapId, e.id)];
  }

  /** The entity CONFIRM would open from where the player stands, or null. */
  facing() {
    const p = this.scene.player;
    if (!p || p.moving) return null;
    const [dx, dy] = DELTA[p.facing];
    const tx = p.tileX + dx, ty = p.tileY + dy;
    for (const e of this.scene.entities.values()) {
      if (e === p || e.type === 'follower' || !e.occupies(tx, ty)) continue;
      return isInteractable(e) ? e : null; // the first entity on the tile is the one interact() answers
    }
    return null;
  }

  /** Record that the player looked at an entity: its glint stops for good. */
  markLooked(e) {
    if (!e || e.type !== 'object') return;
    services.state.flags[lookedFlag(this.scene.mapId, e.id)] = true;
    this.dropGlint(e.id);
  }

  dropGlint(id) {
    const g = this.glints.get(id);
    if (g) { g.img.destroy(); this.glints.delete(id); }
  }

  /** @param {number} time scene clock, ms  @param {boolean} active the player is in control */
  update(time, active) {
    if (!this.ready) return;
    const scene = this.scene;
    // Glints: one image per object that still wants one; gone with its entity.
    for (const [id, g] of this.glints) {
      if (scene.entities.get(id) !== g.entity || !this.wantsGlint(g.entity)) this.dropGlint(id);
    }
    for (const e of scene.entities.values()) {
      if (!this.wantsGlint(e)) continue;
      let g = this.glints.get(e.id);
      if (!g) {
        g = { entity: e, img: scene.add.image(0, 0, UI_KEY, GLINT_STEPS[0][0]).setOrigin(0.5, 0.5).setDepth(DEPTH.OVER + 1).setVisible(false) };
        this.glints.set(e.id, g);
      }
      const t = (time + (hash(e.id) % GLINT_PERIOD_MS)) % GLINT_PERIOD_MS;
      const step = GLINT_STEPS.find(([, until]) => t < until);
      g.lit = !!step;
      g.img.setVisible(active && !!step);
      if (step) g.img.setFrame(step[0]).setPosition(Math.round(e.x), Math.round(e.y - this.heightOf(e) / 2));
    }
    // Bubble: over whatever CONFIRM would open.
    this.target = active ? this.facing() : null;
    if (!this.target) { if (this.bubble) this.bubble.setVisible(false); return; }
    if (!this.bubble) this.bubble = scene.add.image(0, 0, UI_KEY, BUBBLE_FRAME).setOrigin(0.5, 1).setDepth(DEPTH.OVER + 2);
    const e = this.target;
    const bob = Math.floor(time / BOB_MS) % 2; // one whole pixel, twice a second
    this.bubble.setVisible(true).setPosition(Math.round(e.x), Math.round(e.y - this.heightOf(e) - 1 - bob));
  }

  /** What the tests read: the bubble's target and every object that still twinkles. */
  debugState() {
    return { talk: this.target && this.bubble && this.bubble.visible ? this.target.id : null, glints: [...this.glints.keys()].sort() };
  }

  destroy() {
    for (const id of [...this.glints.keys()]) this.dropGlint(id);
    if (this.bubble) { this.bubble.destroy(); this.bubble = null; }
    this.target = null;
  }
}
