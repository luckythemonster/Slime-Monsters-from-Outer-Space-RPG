// Interact hints (docs/DESIGN.md "Interact hints"): what on this map answers CONFIRM.
//   tell    every `object` with a script shows it until it has been looked at once (`flags.looked_<map>_<id>`,
//           saved). An object with a sprite breathes (BreathFilter.js): its rows ripple and a palette-cycling
//           halo leaks through its seams, faint across the room and full as the player walks up. Looking at it
//           exhales: one surge, then plain dead matter. An object with no sprite of its own (a sign or a
//           poster drawn in the tiles), or any object on a renderer without filters, twinkles pink on its
//           tile instead.
//   bubble  whatever the player is facing that CONFIRM would open (an object, a person, Bajonka) gets a small
//           speech bubble over it, looked at or not.
//   marker  an object the story is waiting on (`"marker": "<condition>"` on the entity) has a yellow `!` bubble standing
//           over it for as long as the condition holds, looked at or not.
//   price   in a room that is listening (Noise.js), what the faced thing or door costs, in lit pips over it.
// All of them hide whenever the player is not in control: a cutscene, a window, a fade, a battle.
import { TILE, DEPTH } from '../config.js';
import { services } from './services.js';
import { DELTA } from './Entities.js';
import { evaluate } from './Conditions.js';
import { Breath, canBreathe } from './BreathFilter.js';
import { PIP } from '../ui/ListMenu.js';

const UI_KEY = 'ui';
const GLINT_PERIOD_MS = 2200;
/** One twinkle: small, big, small, 110 ms each; dark for the rest of the period. */
const GLINT_STEPS = [['hint_glint_a', 110], ['hint_glint_b', 220], ['hint_glint_a', 330]];
const BUBBLE_FRAME = 'hint_talk';
const MARKER_FRAME = 'hint_marker';
const BOB_MS = 400;
/** Breath intensity: a floor you can spot across the room, full bloom one tile away. */
const BREATH_AMBIENT = 0.15;
const BREATH_FAR_TILES = 6;
const BREATH_NEAR_TILES = 1;
const BREATH_EASE = 0.12;
/** The exhale: up to full in 120 ms, then out to nothing over 600 ms. */
const EXHALE_UP_MS = 120;
const EXHALE_DOWN_MS = 600;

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
    /** @type {Map<string, {entity: any, ctrl: Breath, exhaleAt?: number, from?: number}>} */
    this.breaths = new Map();
    this.breathOk = canBreathe(scene);
    /** @type {Map<string, Phaser.GameObjects.Image>} */
    this.markers = new Map();
    this.bubble = null;
    this.target = null;
    this.pips = [];
    this.price = 0;
  }

  get ready() {
    const tex = this.scene.textures.exists(UI_KEY) ? this.scene.textures.get(UI_KEY) : null;
    return !!tex && tex.has(BUBBLE_FRAME) && tex.has(MARKER_FRAME) && GLINT_STEPS.every(([f]) => tex.has(f));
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

  /** What using the faced thing costs in letters, and where to write it: `{ n, x, y }`, or null. */
  priceOf(e) {
    const scene = this.scene;
    const p = scene.player;
    if (!p || p.moving || typeof scene.noiseRec !== 'function' || !scene.noiseRec()) return null;
    if (e && e.def.loud) return { n: e.def.loud, x: Math.round(e.x), y: Math.round(e.y - this.heightOf(e) - 14) };
    const [dx, dy] = DELTA[p.facing];
    const tx = p.tileX + dx, ty = p.tileY + dy;
    const z = scene.zones.find((o) => o.type === 'exit' && o.loud && tx >= o.x && tx < o.x + (o.w || 1) && ty >= o.y && ty < o.y + (o.h || 1));
    return z ? { n: z.loud, x: tx * TILE + TILE / 2, y: ty * TILE - 2 } : null;
  }

  drawPrice(at) {
    const n = at ? at.n : 0;
    if (n !== this.pips.length) {
      for (const r of this.pips) r.destroy();
      this.pips = Array.from({ length: n }, () => this.scene.add.rectangle(0, 0, PIP.w, PIP.h, PIP.color, 1).setOrigin(0, 0).setStrokeStyle(1, 0x141018).setDepth(DEPTH.OVER + 2));
    }
    this.price = n;
    this.pips.forEach((r, i) => r.setPosition(at.x - Math.floor((n * PIP.pitch - 2) / 2) + i * PIP.pitch, at.y));
  }

  /** True when this object's tell is the breath rather than the twinkle. */
  breathes(e) { return this.breathOk && !!e.sheet && typeof e.enableFilters === 'function'; }

  /** Record that the player looked at an entity: its tell stops for good. A breathing one exhales first. */
  markLooked(e) {
    if (!e || e.type !== 'object') return;
    services.state.flags[lookedFlag(this.scene.mapId, e.id)] = true;
    this.dropGlint(e.id);
    const b = this.breaths.get(e.id);
    if (b && b.exhaleAt === undefined) { b.exhaleAt = this.now || 0; b.from = b.ctrl.intensity; }
  }

  dropBreath(id) {
    const b = this.breaths.get(id);
    if (!b) return;
    const f = b.entity.filters;
    if (f && f.internal && b.entity.active) f.internal.remove(b.ctrl);
    this.breaths.delete(id);
  }

  /** Whole-tile distance from the player, the larger of the two axes. */
  tilesFromPlayer(e) {
    const p = this.scene.player;
    if (!p) return Infinity;
    return Math.max(Math.abs(Math.round(e.x / TILE) - p.tileX), Math.abs(Math.round(e.y / TILE) - p.tileY));
  }

  /** @param {number} time  @param {boolean} active */
  updateBreaths(time, active) {
    const scene = this.scene;
    for (const [id, b] of this.breaths) {
      if (scene.entities.get(id) !== b.entity) { this.dropBreath(id); continue; }
      b.ctrl.time = time;
      if (b.exhaleAt !== undefined) {
        // The exhale plays out even under the window it opened.
        const t = time - b.exhaleAt;
        if (t >= EXHALE_UP_MS + EXHALE_DOWN_MS) { this.dropBreath(id); continue; }
        b.ctrl.intensity = t < EXHALE_UP_MS
          ? b.from + (1 - b.from) * (t / EXHALE_UP_MS)
          : 1 - (t - EXHALE_UP_MS) / EXHALE_DOWN_MS;
        b.ctrl.setActive(true);
        continue;
      }
      if (!this.wantsGlint(b.entity)) { this.dropBreath(id); continue; }
      const d = this.tilesFromPlayer(b.entity);
      const k = Math.min(1, Math.max(0, (BREATH_FAR_TILES - d) / (BREATH_FAR_TILES - BREATH_NEAR_TILES)));
      const target = BREATH_AMBIENT + (1 - BREATH_AMBIENT) * k * k;
      b.ctrl.intensity += (target - b.ctrl.intensity) * BREATH_EASE;
      b.ctrl.setActive(active);
    }
    for (const e of scene.entities.values()) {
      if (!this.wantsGlint(e) || !this.breathes(e) || this.breaths.has(e.id)) continue;
      if (!e.filters) e.enableFilters();
      const ctrl = e.filters.internal.add(new Breath(scene.cameras.main));
      ctrl.intensity = BREATH_AMBIENT;
      ctrl.time = time;
      ctrl.setActive(active);
      this.breaths.set(e.id, { entity: e, ctrl });
    }
  }

  dropGlint(id) {
    const g = this.glints.get(id);
    if (g) { g.img.destroy(); this.glints.delete(id); }
  }

  /** The `!` over every object whose `marker` condition holds. The faced one gives way to the talk bubble. */
  updateMarkers(time, active) {
    const scene = this.scene;
    const wants = (e) => !!e && !!e.def.marker && evaluate(e.def.marker, services.state);
    for (const [id, img] of this.markers) if (!wants(scene.entities.get(id))) { img.destroy(); this.markers.delete(id); }
    for (const e of scene.entities.values()) {
      if (!wants(e)) continue;
      let img = this.markers.get(e.id);
      if (!img) { img = scene.add.image(0, 0, UI_KEY, MARKER_FRAME).setOrigin(0.5, 1).setDepth(DEPTH.OVER + 1); this.markers.set(e.id, img); }
      const bob = Math.floor(time / BOB_MS) % 2;
      img.setVisible(active && this.target !== e).setPosition(Math.round(e.x), Math.round(e.y - this.heightOf(e) - 1 - bob));
    }
  }

  /** @param {number} time scene clock, ms  @param {boolean} active the player is in control */
  update(time, active) {
    this.now = time;
    if (this.breathOk) this.updateBreaths(time, active);
    if (!this.ready) return;
    const scene = this.scene;
    // Glints: one image per object that still wants one; gone with its entity.
    for (const [id, g] of this.glints) {
      if (scene.entities.get(id) !== g.entity || !this.wantsGlint(g.entity) || this.breathes(g.entity)) this.dropGlint(id);
    }
    for (const e of scene.entities.values()) {
      if (!this.wantsGlint(e) || this.breathes(e)) continue;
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
    this.updateMarkers(time, active);
    this.drawPrice(active ? this.priceOf(this.target) : null);
    if (!this.target) { if (this.bubble) this.bubble.setVisible(false); return; }
    if (!this.bubble) this.bubble = scene.add.image(0, 0, UI_KEY, BUBBLE_FRAME).setOrigin(0.5, 1).setDepth(DEPTH.OVER + 2);
    const e = this.target;
    const bob = Math.floor(time / BOB_MS) % 2; // one whole pixel, twice a second
    this.bubble.setVisible(true).setPosition(Math.round(e.x), Math.round(e.y - this.heightOf(e) - 1 - bob));
  }

  /** What the tests read: the bubble's target, every object that still twinkles, and every one that breathes. */
  debugState() {
    return {
      price: this.price,
      talk: this.target && this.bubble && this.bubble.visible ? this.target.id : null,
      glints: [...this.glints.keys()].sort(),
      markers: [...this.markers.entries()].filter(([, img]) => img.visible).map(([id]) => id).sort(),
      breathing: [...this.breaths.entries()].filter(([, b]) => b.exhaleAt === undefined).map(([id]) => id).sort(),
      breath: Object.fromEntries([...this.breaths.entries()].map(([id, b]) => [id, Math.round(b.ctrl.intensity * 100) / 100])),
    };
  }

  destroy() {
    for (const id of [...this.glints.keys()]) this.dropGlint(id);
    for (const id of [...this.breaths.keys()]) this.dropBreath(id);
    for (const img of this.markers.values()) img.destroy();
    this.markers.clear();
    if (this.bubble) { this.bubble.destroy(); this.bubble = null; }
    for (const r of this.pips) r.destroy();
    this.pips = [];
    this.target = null;
  }
}
