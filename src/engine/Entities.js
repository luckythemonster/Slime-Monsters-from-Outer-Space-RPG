// Entity: grid-aware overworld sprite (player, NPC, map enemy, object, save point, follower).
// Movement is grid-locked 4-direction stepping with a linear tween per tile (ARCHITECTURE §12.3).
//
// Large objects (DESIGN.md E15): any manifest sheet size works. The sprite's feet sit on the bottom
// of its tile row and it is centred on `w` tiles (`"w": 2` for a 32 px wide sheet); its solid
// footprint is `w`×1 tiles unless `"footprint": [w, h]` (h rows counted upward from the feet row).
// Scripted `move`s are "ghost" moves (no collision) so CRASH can slide through dumpsters.
// Scripted `drop`s fall onto the entity's own tile from above the screen (Lucky's crash landing).
import Phaser from 'phaser';
import { TILE, DEPTH, DIRS, PIXEL_FONT, stepMs, scaleMs } from '../config.js';

/** Tile deltas per direction. */
export const DELTA = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
/** Path letters (scripts/patrols) → direction. */
export const PATH_DIR = { U: 'up', D: 'down', L: 'left', R: 'right' };

const PLACEHOLDER_W = 16;
const PLACEHOLDER_H = 24;

/** Emote glyph → `ui` atlas frame (DESIGN.md "Emotes"). */
export const EMOTE_FRAMES = {
  '!': ['emote_excl', 'emote_bang'], '?': ['emote_quest', 'emote_question'], '…': ['emote_dots'], '...': ['emote_dots'],
  '♪': ['emote_note'], '♥': ['emote_heart'], 'zzz': ['emote_zzz'], 'z': ['emote_zzz'],
};
/** The boing: bubble offsets per frame relative to its rest position (4 px above the head). */
const EMOTE_BOING = [-2, -5, -4];

/** Deterministic pastel from a string (placeholder sprites). */
function hashColor(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  const r = 96 + ((h >>> 0) % 128), g = 96 + ((h >>> 8) % 128), b = 96 + ((h >>> 16) % 128);
  return (r << 16) | (g << 8) | b;
}

/**
 * Make sure a texture exists for a sheet name; generates a flat placeholder (and warns once)
 * when the manifest has no such sheet so content can be wired before art lands.
 * @param {Phaser.Scene} scene
 * @param {string} sheet
 * @param {{w?: number, h?: number}} [size] placeholder size in px (defaults to 16×24)
 */
export function ensureSheet(scene, sheet, size = {}) {
  if (scene.textures.exists(sheet)) return sheet;
  const pw = Math.max(8, size.w || PLACEHOLDER_W);
  const ph = Math.max(8, size.h || PLACEHOLDER_H);
  const key = `__ph_${sheet}_${pw}x${ph}`;
  if (!scene.textures.exists(key)) {
    console.warn(`[entities] sprite sheet "${sheet}" not in manifest; using placeholder`);
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(hashColor(sheet), 1);
    g.fillRect(2, 4, pw - 4, ph - 4);
    g.fillStyle(0x141018, 1);
    g.fillRect(5, 10, 2, 2);
    g.fillRect(9, 10, 2, 2);
    g.generateTexture(key, pw, ph);
    g.destroy();
  }
  return key;
}

export class Entity extends Phaser.GameObjects.Sprite {
  /**
   * @param {Phaser.Scene & {isBlocked: Function, manifest: object}} scene ExploreScene
   * @param {object} def map entity definition (ARCHITECTURE §4) — `id`, `type`, `sprite`, `x`, `y`, …
   */
  constructor(scene, def) {
    const w = Math.max(1, def.w | 0 || 1);
    // A party member's sprite wears what they have equipped (engine/Gear.js); everyone else gets the sheet as drawn.
    const dressed = def.sprite && typeof scene.dressSheet === 'function' ? scene.dressSheet(def.sprite, def) : def.sprite;
    const sheet = def.sprite ? ensureSheet(scene, dressed, { w: w * TILE, h: def.h ? def.h * TILE : undefined }) : '__blank';
    super(scene, 0, 0, sheet, 0);
    this.id = def.id;
    this.type = def.type || 'npc';
    this.def = def;
    /** The sheet scripts and maps name (`lucky`, `lucky_rage`). */
    this.sheet = def.sprite || null;
    /** The texture drawn and the prefix of its animation keys: `sheet`, or `sheet` with gear layers on it. */
    this.texSheet = dressed || null;
    this.tileX = def.x;
    this.tileY = def.y;
    this.facing = DIRS.includes(def.facing) ? def.facing : 'down';
    this.moving = false;
    this.targetX = def.x;
    this.targetY = def.y;
    this.idlePending = false;
    /** The scripted walk in progress, if any (walkPath); a waited-on playAnim holds for it. */
    this.pathDone = null;
    this.emoteObj = null;
    this.emoteTimer = null;
    this.emoteDone = null;
    /** Tiles wide the sprite is centred on (E15). */
    this.w = w;
    /** Solid footprint [w, h] in tiles, bottom-anchored. */
    this.footprint = Array.isArray(def.footprint) && def.footprint.length === 2 ? [Math.max(1, def.footprint[0] | 0), Math.max(1, def.footprint[1] | 0)] : [w, 1];
    /** Ghosts never collide (followers, objects pushed by scripts). */
    this.ghost = !!def.ghost || this.type === 'follower';
    /** Blocks movement of others (objects may opt out with solid:false; followers never block). */
    this.solid = this.type === 'follower' ? false : def.solid !== undefined ? !!def.solid : this.type !== 'object' || !!def.sprite;
    /** A mark on the floor (scorch, a fallen door): drawn on the floor under every character, never y-sorted. */
    this.floor = !!def.floor;
    this.homeX = def.x;
    this.homeY = def.y;
    this.setOrigin(0.5, 1);
    if (!def.sprite) this.setVisible(false);
    this.configure(def, true);
    this.setTile(def.x, def.y);
    scene.add.existing(this);
  }

  /** Apply behavior/facing/position/sprite tweaks (also used by {"setEntity"}). */
  configure(arg, initial = false) {
    if (arg.behavior !== undefined) {
      this.behavior = arg.behavior || 'idle';
      this.patrolIndex = 0;
      this.nextThink = 0;
    } else if (initial) {
      this.behavior = this.type === 'object' || this.type === 'follower' ? 'static' : 'idle';
      this.patrolIndex = 0;
      this.nextThink = 0;
    }
    this.radius = arg.radius !== undefined ? arg.radius : (this.radius ?? 2);
    this.sight = arg.sight !== undefined ? arg.sight : (this.sight ?? 5);
    this.patrolPath = arg.path !== undefined ? String(arg.path) : (this.patrolPath ?? '');
    if (arg.solid !== undefined) this.solid = !!arg.solid;
    // `pose`: an animation of the sheet played instead of the idle (Phoenix as a puddle on the sofa, CS4-18).
    if (arg.pose !== undefined) { this.pose = arg.pose || null; if (!initial) this.playIdle(); }
    if (arg.ghost !== undefined) this.ghost = !!arg.ghost;
    if (arg.visible !== undefined) this.setVisible(!!arg.visible);
    // `lift`: draw this many whole pixels above the tile (a farmer crowd-surfing over the pit).
    if (arg.lift !== undefined) this.lift = Math.max(0, arg.lift | 0);
    if (!initial) {
      if (arg.w !== undefined) this.w = Math.max(1, arg.w | 0);
      if (Array.isArray(arg.footprint) && arg.footprint.length === 2) this.footprint = [Math.max(1, arg.footprint[0] | 0), Math.max(1, arg.footprint[1] | 0)];
      if (arg.sprite !== undefined) this.setSheet(arg.sprite);
      if (arg.x !== undefined && arg.y !== undefined) this.setTile(arg.x, arg.y);
      if (arg.facing !== undefined) this.face(arg.facing);
    } else {
      this.playIdle();
    }
  }

  get feetY() { return this.y; }

  /** Y-sorted depth strictly between DECO and OVER (the player wins ties). */
  updateDepth() {
    if (this.floor) { this.setDepth(DEPTH.DECO + 0.4); this._placeEmote(); return; }
    this.setDepth(DEPTH.ENTITY + (this.y + (this.lift || 0) + (this.lift ? 1 : 0)) / 1024 + (this.type === 'player' ? 0.0005 : 0) + (this.type === 'player' && this.scene.keepPlayer ? DEPTH.OVERLAY : 0));
    this._placeEmote();
  }

  /** Pixel position of the feet for a tile (centred on `w` tiles). */
  pixelFor(tx, ty) {
    // On a floor that leans, anyone on their feet stands one pixel into the slope (engine/Lean.js).
    const lean = this.scene && this.scene.lean && (this.type === 'player' || this.type === 'npc' || this.type === 'follower') ? this.scene.lean.px : 0;
    return { x: tx * TILE + (this.w * TILE) / 2 + lean, y: ty * TILE + TILE - (this.lift || 0) };
  }

  /** Instant placement on a tile. */
  setTile(tx, ty) {
    this.tileX = tx; this.tileY = ty;
    this.targetX = tx; this.targetY = ty;
    const p = this.pixelFor(tx, ty);
    this.x = p.x;
    this.y = p.y;
    this.updateDepth();
  }

  /** True when the footprint anchored at (ax, ay) covers (tx, ty). */
  covers(ax, ay, tx, ty) {
    const [fw, fh] = this.footprint;
    return tx >= ax && tx < ax + fw && ty <= ay && ty > ay - fh;
  }

  /** The tiles this entity occupies or is stepping into. */
  occupies(tx, ty) {
    return this.covers(this.tileX, this.tileY, tx, ty) || (this.moving && this.covers(this.targetX, this.targetY, tx, ty));
  }

  // ---- animation ---------------------------------------------------------------------------------

  /** Animation key + flip for a dir, honouring manifest flipX and the walk_right = flipped walk_left rule. */
  animFor(kind, dir) {
    if (!this.sheet) return null;
    const anims = this.scene.anims;
    const manifest = this.scene.manifest && this.scene.manifest[this.sheet];
    const declared = (manifest && manifest.anims) || [];
    const flipOf = (name) => { const a = declared.find((d) => d.key === name || d.key === `${this.sheet}_${name}`); return !!(a && a.flipX); };
    const tex = this.texSheet || this.sheet;
    const direct = `${tex}_${kind}_${dir}`;
    if (anims.exists(direct)) return { key: direct, flip: flipOf(`${kind}_${dir}`) };
    const mirror = dir === 'right' ? 'left' : dir === 'left' ? 'right' : null;
    if (mirror && anims.exists(`${tex}_${kind}_${mirror}`)) return { key: `${tex}_${kind}_${mirror}`, flip: !flipOf(`${kind}_${mirror}`) };
    return null;
  }

  playWalk(dir) {
    const a = this.animFor('walk', dir);
    if (!a) return;
    this.setFlipX(a.flip);
    this.play(a.key, true);
  }

  playIdle() {
    this.idlePending = false;
    if (this.pose) {
      const tex = this.texSheet || this.sheet;
      const key = [`${tex}_${this.pose}`, this.pose].find((k) => this.scene.anims.exists(k));
      if (key) { this.play(key, true); return; }
    }
    const idle = this.animFor('idle', this.facing);
    if (idle) { this.setFlipX(idle.flip); this.play(idle.key, true); return; }
    const walk = this.animFor('walk', this.facing);
    if (walk) {
      this.setFlipX(walk.flip);
      this.anims.stop();
      const anim = this.scene.anims.get(walk.key);
      if (anim && anim.frames[0]) this.setFrame(anim.frames[0].frame.name);
      return;
    }
    // Objects: a directionless `<sheet>_idle` loop when the sheet declares one.
    const tex = this.texSheet || this.sheet;
    if (tex && this.scene.anims.exists(`${tex}_idle`)) this.play(`${tex}_idle`, true);
  }

  preUpdate(time, delta) {
    super.preUpdate(time, delta);
    if (this.idlePending && !this.moving) this.playIdle();
    if (this.gearStale) this.refreshGear();
    if (this.def.drift && !this.moving) this.driftBy(delta);
  }

  /** `"drift": 3`: something in space, going by at that many px a second and coming round again. Whole pixels. */
  driftBy(delta) {
    const built = this.scene.built;
    if (!built) return;
    const wide = built.width * TILE + this.width * 2;
    this.drifted = (this.drifted || 0) + (this.def.drift * Math.min(100, delta)) / 1000;
    const x = this.pixelFor(this.tileX, this.tileY).x + this.drifted + this.width;
    this.x = Math.round(((x % wide) + wide) % wide - this.width);
  }

  // ---- facing / sheet --------------------------------------------------------------------------

  /** @param {string} dir */
  face(dir) {
    if (!DIRS.includes(dir)) return;
    this.facing = dir;
    if (!this.moving) this.playIdle();
    if (this.scene && typeof this.scene.onEntityFace === 'function') this.scene.onEntityFace(this);
  }

  /** Face another entity (dominant axis). */
  faceToward(other) {
    const dx = other.tileX - this.tileX, dy = other.tileY - this.tileY;
    if (Math.abs(dx) > Math.abs(dy)) this.face(dx > 0 ? 'right' : 'left');
    else if (dy !== 0) this.face(dy > 0 ? 'down' : 'up');
  }

  /** Swap sprite sheet (keeps facing and tile; the feet stay put whatever the new frame size). */
  setSheet(sheet) {
    this.sheet = sheet;
    this.texSheet = this.dress(sheet);
    this.setTexture(ensureSheet(this.scene, this.texSheet, { w: this.w * TILE }), 0);
    this.setOrigin(0.5, 1);
    this.setVisible(true);
    this.setTile(this.tileX, this.tileY);
    this.playIdle();
  }

  /** The new sheet comes up over the old one from the feet, a band at a time (Lucky's color coming back, CS6-10). */
  async wipeSheet(sheet, { steps = 5, ms = 900 } = {}) {
    const scene = this.scene;
    const key = ensureSheet(scene, this.dress(sheet), { w: this.w * TILE });
    const over = scene.add.sprite(this.x, this.y, key, this.frame ? this.frame.name : 0).setOrigin(0.5, 1).setFlipX(this.flipX).setDepth(this.depth + 0.0002);
    const h = over.height;
    for (let i = 1; i <= steps; i++) {
      const top = Math.round(h - (h * i) / steps);
      over.setCrop(0, top, over.width, h - top);
      await this.pause(scaleMs(ms / steps));
      if (!this.scene || !this.active) return;
    }
    over.destroy();
    this.setSheet(sheet);
  }

  /** `sheet` with this entity's gear layers on it, when it stands for a party member (engine/Gear.js). */
  dress(sheet) {
    return sheet && this.scene && typeof this.scene.dressSheet === 'function' ? this.scene.dressSheet(sheet, this) : sheet;
  }

  /**
   * The party's gear changed: redraw this entity in what its member has on now. The animation that was
   * playing carries on, on the same frame, in the new look.
   */
  refreshGear() {
    if (!this.sheet || !this.active) return;
    const next = this.dress(this.sheet);
    const prev = this.texSheet || this.sheet;
    if (next === prev) return;
    const cur = this.anims && this.anims.currentAnim;
    const playing = !!cur && this.anims.isPlaying;
    // A one-shot animation (a melt, a stomp) finishes in the look it started in; preUpdate comes back for it.
    if (playing && cur.repeat !== -1) { this.gearStale = true; return; }
    this.gearStale = false;
    const suffix = cur && cur.key.startsWith(`${prev}_`) ? cur.key.slice(prev.length + 1) : null;
    const frame = this.frame ? this.frame.name : 0;
    const progress = playing ? this.anims.getProgress() : 0;
    this.texSheet = next;
    this.anims.stop();
    this.setTexture(ensureSheet(this.scene, next, { w: this.w * TILE }), frame);
    this.setOrigin(0.5, 1);
    if (playing && suffix && this.scene.anims.exists(`${next}_${suffix}`)) {
      this.play(`${next}_${suffix}`, false);
      if (cur.repeat === -1) this.anims.setProgress(progress);
    }
  }

  /**
   * The animation key to play for a key a script named. `lucky_melt` on a Lucky in sunglasses plays the
   * same animation from the sheet with the sunglasses on it.
   */
  dressedAnim(key) {
    for (const base of [this.sheet, this.scene.gearRootOf ? this.scene.gearRootOf(this.sheet) : null]) {
      if (!base || !key.startsWith(`${base}_`)) continue;
      const tex = base === this.sheet ? (this.texSheet || base) : this.dress(base);
      const mapped = `${tex}_${key.slice(base.length + 1)}`;
      if (tex !== base && this.scene.anims.exists(mapped)) return mapped;
    }
    return key;
  }

  /**
   * Play an arbitrary animation key. Resolves on completion when `wait` (looping anims resolve immediately).
   * @returns {Promise<void>}
   */
  playAnim(key, { wait = true } = {}) {
    if (!this.scene.anims.exists(key)) { console.warn(`[entities] unknown animation "${key}"`); return Promise.resolve(); }
    // An animation the script waits on, asked for mid-walk, starts when the walk ends. A step that finished
    // after it began would swap it for the idle pose, and the wait would never end (CRASH in the alley).
    if (wait && this.pathDone) return this.pathDone.then(() => (this.scene && this.active ? this.playAnim(key, { wait }) : undefined));
    key = this.dressedAnim(key);
    // A finished step defers its idle to the next preUpdate; an explicit animation must not be clobbered by it.
    this.idlePending = false;
    this.play(key, false);
    const anim = this.scene.anims.get(key);
    if (!wait || !anim || anim.repeat === -1) return Promise.resolve();
    return new Promise((resolve) => {
      // The wait ends when the animation does, and also when something else cuts it short: another animation, a
      // stop, a new sheet, the entity leaving the map. A wait that only listens for the end is a frozen scene.
      const done = () => {
        this.off(`animationcomplete-${key}`, done);
        this.off('animationstop', done);
        this.off('animationstart', cut);
        this.off('destroy', gone);
        resolve();
      };
      const cut = (next) => { if (next !== anim) done(); };
      const gone = (e, fromScene) => { if (!fromScene) done(); }; // the whole scene going takes its scripts with it
      this.on(`animationcomplete-${key}`, done);
      this.on('animationstop', done);
      this.on('animationstart', cut);
      this.on('destroy', gone);
    });
  }

  /** Top of the sprite in world pixels (for emotes). */
  get headY() { return this.y - this.displayHeight; }

  _placeEmote() {
    if (!this.emoteObj) return;
    const rest = Math.round(this.headY) - 4;
    this.emoteObj.setPosition(Math.round(this.x), rest + (this.emoteDy || 0));
  }

  /**
   * Emote bubble 4 px above the head (DESIGN.md "Emotes"): the `ui` atlas `emote_*` frame when it
   * exists, else the glyph as text. Pops with the 3-frame boing (y−2, y−5, y−4; no scaling).
   */
  showEmote(type = '!', ms = 700) {
    this.hideEmote();
    const scene = this.scene;
    const names = EMOTE_FRAMES[type] || EMOTE_FRAMES[String(type).toLowerCase()] || [];
    const uiTex = scene.textures.exists('ui') ? scene.textures.get('ui') : null;
    const frame = uiTex ? names.find((n) => uiTex.has(n)) : null;
    if (frame) {
      this.emoteObj = scene.add.image(0, 0, 'ui', frame).setOrigin(0.5, 1).setDepth(DEPTH.OVER + 1);
    } else {
      this.emoteObj = scene.add.text(0, 0, String(type), { fontFamily: PIXEL_FONT, fontSize: '8px', color: '#ffffff', resolution: 1 })
        .setOrigin(0.5, 1).setDepth(DEPTH.OVER + 1);
    }
    let i = 0;
    this.emoteDy = EMOTE_BOING[0];
    this._placeEmote();
    const boing = scene.time.addEvent({
      delay: 16, repeat: EMOTE_BOING.length - 1,
      callback: () => { i = Math.min(i + 1, EMOTE_BOING.length - 1); this.emoteDy = EMOTE_BOING[i]; this._placeEmote(); },
    });
    return new Promise((resolve) => {
      this.emoteDone = () => { boing.remove(); resolve(); };
      this.emoteTimer = scene.time.delayedCall(scaleMs(ms), () => this.hideEmote());
    });
  }

  /** The bubble goes, and whoever waited on it goes on: at the end of its time, or cut short by another one. */
  hideEmote() {
    if (this.emoteTimer) { this.emoteTimer.remove(); this.emoteTimer = null; }
    if (this.emoteObj) { this.emoteObj.destroy(); this.emoteObj = null; }
    const done = this.emoteDone;
    this.emoteDone = null;
    if (done) done();
  }

  // ---- movement ----------------------------------------------------------------------------------

  /**
   * Take one tile step. Resolves true when the step finished, false when blocked (the entity still
   * turns to face `dir`) or when the entity is gone.
   * @param {string} dir up|down|left|right
   * @param {'walk'|'run'} [speed]
   * @param {{ghost?: boolean}} [opts] ghost steps ignore collision
   * @returns {Promise<boolean>}
   */
  step(dir, speed = 'walk', { ghost = this.ghost, anim = null, hop = 0 } = {}) {
    if (!this.scene || !this.active || this.moving) return Promise.resolve(false);
    const [dx, dy] = DELTA[dir] || [0, 0];
    const tx = this.tileX + dx, ty = this.tileY + dy;
    if (!ghost && this.scene.isBlocked(tx, ty, this)) {
      this.face(dir);
      if (typeof this.scene.onEntityBump === 'function') this.scene.onEntityBump(this, tx, ty);
      return Promise.resolve(false);
    }
    const fromX = this.tileX, fromY = this.tileY;
    this.facing = dir;
    this.moving = true;
    this.idlePending = false;
    this.targetX = tx; this.targetY = ty;
    // `anim`: a move of its own in place of the walk (a roll, a vault). `hop`: the step rises that many pixels.
    if (anim && this.scene.anims.exists(anim)) this.play(anim, true); else this.playWalk(dir);
    if (typeof this.scene.onEntityStepStart === 'function') this.scene.onEntityStepStart(this, fromX, fromY, speed);
    const p = this.pixelFor(tx, ty);
    const y0 = this.y;
    return new Promise((resolve) => {
      this.scene.tweens.add({
        targets: this,
        x: p.x,
        y: p.y,
        // A number is the step's length in ms (the solo trot); a name is one of the band's gaits.
        duration: typeof speed === 'number' ? scaleMs(speed) : stepMs(speed),
        ease: 'Linear',
        onUpdate: (tw) => {
          if (hop) { const t = tw.progress; this.y = Math.round(y0 + (p.y - y0) * t - Math.sin(t * Math.PI) * hop); }
          this.updateDepth();
        },
        onComplete: () => {
          this.moving = false;
          this.setTile(tx, ty);
          this.idlePending = true;
          if (this.scene && typeof this.scene.onEntityStep === 'function') this.scene.onEntityStep(this);
          resolve(true);
        },
        onStop: () => { this.moving = false; resolve(false); },
      });
    });
  }

  /**
   * Walk a path string of U/D/L/R ('.' pauses one step). Blocked steps retry up to 3 times.
   * @param {string} path
   * @param {{speed?: 'walk'|'run', ghost?: boolean}} [opts]
   */
  walkPath(path, opts) {
    const done = this.walkSteps(path, opts).finally(() => { if (this.pathDone === done) this.pathDone = null; });
    this.pathDone = done; // what a waited-on playAnim holds for
    return done;
  }

  async walkSteps(path, { speed = 'walk', ghost = this.ghost } = {}) {
    for (const ch of String(path)) {
      if (!this.scene || !this.active) return;
      if (ch === '.') { await this.pause(stepMs(speed)); continue; }
      const dir = PATH_DIR[ch.toUpperCase()];
      if (!dir) continue;
      let ok = false;
      for (let tries = 0; tries < 3 && !ok; tries++) {
        ok = await this.step(dir, speed, { ghost });
        if (!ok) await this.pause(120);
      }
    }
  }

  /** One step toward a tile (dominant axis first), ghosting; used by followers catching up. */
  stepToward(tx, ty, speed = 'walk') {
    const dx = tx - this.tileX, dy = ty - this.tileY;
    if (dx === 0 && dy === 0) return Promise.resolve(false);
    const dir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    return this.step(dir, speed, { ghost: true });
  }

  pause(ms) {
    return new Promise((resolve) => { if (this.scene) this.scene.time.delayedCall(ms, resolve); else resolve(); });
  }

  /**
   * Fall onto the current tile from `from` px above it (the `drop` script command: Lucky's crash
   * landing). The sprite draws over the whole map while airborne and accelerates like a dropped
   * thing (Quad.easeIn); with `shadow` a pixel shadow grows on the landing tile. Whole pixels only.
   * Resolves on impact with the entity back on its tile.
   * @param {{from?: number, ms?: number, shadow?: boolean}} [opts]
   * @returns {Promise<void>}
   */
  drop({ from = 176, ms = 600, shadow = true } = {}) {
    const scene = this.scene;
    if (!scene || !this.active) return Promise.resolve();
    const land = this.pixelFor(this.tileX, this.tileY);
    const height = Math.max(0, Math.round(from));
    const g = shadow ? scene.add.graphics().setDepth(DEPTH.DECO + 0.5) : null;
    const drawShadow = (p) => {
      if (!g) return;
      const half = 2 + Math.round(5 * p); // 2 px → 7 px half-width as the faller closes in
      g.clear();
      g.fillStyle(0x141018, 0.2 + 0.4 * p);
      g.fillRect(land.x - half + 2, land.y - 4, half * 2 - 4, 1);
      g.fillRect(land.x - half, land.y - 3, half * 2, 2);
      g.fillRect(land.x - half + 2, land.y - 1, half * 2 - 4, 1);
    };
    this.setVisible(true);
    this.x = land.x;
    this.y = land.y - height;
    this.setDepth(DEPTH.OVER - 1);
    drawShadow(0);
    return new Promise((resolve) => {
      const fall = { p: 0 };
      let landed = false;
      const finish = () => {
        if (landed) return;
        landed = true;
        if (g) g.destroy();
        if (this.active) this.setTile(this.tileX, this.tileY);
        resolve();
      };
      scene.tweens.add({
        targets: fall,
        p: 1,
        duration: scaleMs(ms),
        ease: 'Quad.easeIn',
        onUpdate: () => { this.y = Math.round(land.y - height * (1 - fall.p)); drawShadow(fall.p); },
        onComplete: finish,
        onStop: finish,
      });
    });
  }

  // ---- behaviors ---------------------------------------------------------------------------------

  /** Called by ExploreScene each frame when AI is not frozen. */
  updateBehavior(time) {
    if (this.moving || this.type === 'object' || this.type === 'follower') return;
    switch (this.behavior) {
      case 'wander': return this.thinkWander(time);
      case 'patrol': return this.thinkPatrol(time);
      case 'chase': return this.thinkChase(time);
      case 'pace': return this.thinkPace(time);
      // 'heel' thinks when the leader steps, not on a timer (ExploreScene.heel).
      default: return undefined;
    }
  }

  thinkWander(time) {
    if (time < this.nextThink) return;
    this.nextThink = time + 700 + Math.random() * 1200;
    const dir = DIRS[Math.floor(Math.random() * 4)];
    const [dx, dy] = DELTA[dir];
    if (Math.abs(this.tileX + dx - this.homeX) > this.radius || Math.abs(this.tileY + dy - this.homeY) > this.radius) return;
    this.step(dir, 'walk', { ghost: false });
  }

  thinkPatrol(time) {
    if (time < this.nextThink || !this.patrolPath) return;
    const ch = this.patrolPath[this.patrolIndex % this.patrolPath.length];
    this.patrolIndex++;
    if (ch === '.') { this.nextThink = time + 300; return; }
    const dir = PATH_DIR[ch.toUpperCase()];
    if (!dir) return;
    this.step(dir, 'walk', { ghost: false }).then((ok) => { if (!ok) { this.patrolIndex--; this.nextThink = this.scene ? this.scene.time.now + 400 : 0; } });
  }

  /** East and west, as far as it can, and back: a salvage drone in a gap. Whatever stops it turns it round. */
  thinkPace(time) {
    if (time < this.nextThink) return;
    if (this.paceDir !== 'left' && this.paceDir !== 'right') this.paceDir = this.facing === 'left' ? 'left' : 'right';
    this.step(this.paceDir, 'slow', { ghost: false }).then((ok) => {
      if (ok) return;
      this.paceDir = this.paceDir === 'left' ? 'right' : 'left';
      this.nextThink = this.scene ? this.scene.time.now + 500 : 0;
    });
  }

  thinkChase(time) {
    const player = this.scene.player;
    if (!player || time < this.nextThink) return;
    const dx = player.tileX - this.tileX, dy = player.tileY - this.tileY;
    const dist = Math.abs(dx) + Math.abs(dy);
    if (dist > this.sight) return;
    if (dist === 1) { this.faceToward(player); this.scene.onEnemyTouch(this); return; }
    this.nextThink = time + 60;
    const first = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    const second = Math.abs(dx) >= Math.abs(dy) ? (dy > 0 ? 'down' : dy < 0 ? 'up' : null) : (dx > 0 ? 'right' : dx < 0 ? 'left' : null);
    this.step(first, 'walk', { ghost: false }).then((ok) => { if (!ok && second) this.step(second, 'walk', { ghost: false }); });
  }

  destroy(fromScene) {
    if (fromScene) this.emoteDone = null; // the whole scene going takes its scripts with it
    this.hideEmote();
    super.destroy(fromScene);
  }
}
