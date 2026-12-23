// The lean (docs/chapters/CH06_DESIGN.md "The lean"): somebody is tuning, and it changes which way is down. The rules
// here are pure (no Phaser); `LeanField` below them runs them on a map.
//
//   "lean": { "condition": "flags.ch06_leanTaught", "start": "right", "period": 12000, "warn": 2000 }
//
// `start` is the downhill side when the band walks in: left, right, up or down. Every `period` ms the low note turns
// it round; `warn` ms before that, dust falls. An entity with `"loose": true` slides downhill until something stops it,
// and `"onSlide": "script"` runs when it has crossed the floor. The clock holds while a window, a menu or a script is
// open. Walking downhill is half again as fast, uphill two thirds. Nobody slides who did not ask to.
import { TILE, DEPTH, HEIGHT, WIDTH, PIXEL_FONT, scaleMs, stepMs } from '../config.js';
import { audioCall } from './Audio.js';

export const LEAN_PERIOD = 12000;
export const LEAN_WARN = 2000;
/** How much faster a step is downhill, and uphill. */
export const WALK_DOWN = 1.5;
export const WALK_UP = 2 / 3;

const OPPOSITE = { left: 'right', right: 'left', up: 'down', down: 'up' };
const STEP = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

/** The other way. */
export const flipped = (dir) => OPPOSITE[dir] || 'right';

/** The length in ms of a step `dir` taken at a named speed, on a floor that leans `down`. */
export function leanStepMs(speed, dir, down) {
  const ms = stepMs(speed);
  if (dir === down) return Math.round(ms / WALK_DOWN);
  if (dir === flipped(down)) return Math.round(ms / WALK_UP);
  return ms;
}

/** The clock. `tick` returns 'warn' once a turn, then 'flip', then null until the next one. */
export function makeClock({ start = 'right', period = LEAN_PERIOD, warn = LEAN_WARN } = {}) {
  return { down: start, start, period, warn: Math.min(warn, period), ms: 0, warned: false };
}
export function tickClock(c, delta) {
  c.ms += Math.min(100, Math.max(0, delta));
  if (c.ms >= c.period) { c.ms = 0; c.warned = false; c.down = flipped(c.down); return 'flip'; }
  if (!c.warned && c.ms >= c.period - c.warn) { c.warned = true; return 'warn'; }
  return null;
}

/**
 * Where everything ends up when the floor leans `down`. `things`: `{ id, x, y, w, h }`, bottom-anchored like an
 * entity's footprint (`h` rows upward). `people`: `{ id, x, y }` who can be pushed out of the way.
 * `blocked(x, y)` is the map and everything that is not going anywhere. A thing goes until something stops it. A
 * person in its path goes ahead of it, and when they can go no further the thing stops against them.
 * @returns {{ things: Map<string, {x: number, y: number, n: number}>, people: Map<string, {x: number, y: number, n: number}> }}
 */
export function slideAll(things, people, down, blocked) {
  const [dx, dy] = STEP[down];
  const at = things.map((t) => ({ w: 1, h: 1, ...t, n: 0 }));
  const who = people.map((p) => ({ ...p, n: 0 }));
  // Downhill first, so the one behind stops against the one in front.
  at.sort((a, b) => (b.x * dx + b.y * dy) - (a.x * dx + a.y * dy));
  const cells = (t, ox = 0, oy = 0) => {
    const out = [];
    for (let i = 0; i < t.w; i++) for (let j = 0; j < t.h; j++) out.push([t.x + i + ox, t.y - j + oy]);
    return out;
  };
  const holds = (t, x, y) => cells(t).some(([a, b]) => a === x && b === y);
  const pushed = (p, depth = 0) => {
    const nx = p.x + dx, ny = p.y + dy;
    if (depth > 8 || blocked(nx, ny) || at.some((t) => holds(t, nx, ny))) return false;
    const other = who.find((q) => q !== p && q.x === nx && q.y === ny);
    if (other && !pushed(other, depth + 1)) return false;
    p.x = nx; p.y = ny; p.n += 1;
    return true;
  };
  for (const t of at) {
    for (let guard = 0; guard < 64; guard++) {
      const next = cells(t, dx, dy).filter(([x, y]) => !holds(t, x, y));
      if (next.some(([x, y]) => blocked(x, y) || at.some((o) => o !== t && holds(o, x, y)))) break;
      const inWay = who.filter((p) => next.some(([x, y]) => p.x === x && p.y === y));
      if (!inWay.every((p) => pushed(p))) break;
      t.x += dx; t.y += dy; t.n += 1;
    }
  }
  const pack = (list) => new Map(list.map((o) => [o.id, { x: o.x, y: o.y, n: o.n }]));
  return { things: pack(at), people: pack(who) };
}

/** ms a loose thing takes to cross one tile, and the most a whole slide takes. */
const SLIDE_TILE = 55;
const SLIDE_MAX = 620;

export class LeanField {
  /** @param {Phaser.Scene} scene ExploreScene @param {object} def the map's `lean` */
  constructor(scene, def) {
    this.scene = scene;
    this.def = def;
    this.clock = makeClock(def);
    this.busy = false;
    this.flips = 0;
    this.objects = new Set();
    this.settled = new Set();
    this.adopt();
    this.stand();
  }

  get down() { return this.clock.down; }

  /** The pixel everybody on their feet leans by. */
  get px() { return this.down === 'left' ? -1 : this.down === 'right' ? 1 : 0; }

  loose() { return [...this.scene.entities.values()].filter((e) => e.def && e.def.loose && e.active); }

  /** A loose thing that arrives after the floor has turned starts against the wall everything else is against. */
  adopt() {
    const fresh = this.loose().filter((e) => !this.settled.has(e));
    for (const e of fresh) this.settled.add(e);
    if (!fresh.length || this.down === this.clock.start) return;
    const to = this.plan(this.down).things;
    for (const e of fresh) { const p = to.get(e.id); if (p) e.setTile(p.x, p.y); }
  }

  /** Everyone on their feet stands one pixel into the slope. */
  stand() {
    for (const e of [...this.scene.entities.values(), ...this.scene.followers]) {
      if (e.moving || !e.active || (e.type !== 'player' && e.type !== 'npc' && e.type !== 'follower')) continue;
      e.setTile(e.tileX, e.tileY);
    }
  }

  plan(down) {
    const scene = this.scene;
    const loose = this.loose();
    const people = [scene.player, ...[...scene.entities.values()].filter((e) => e.type === 'npc' && e.solid && !e.def.loose && !e.def.stays && e.w === 1)].filter(Boolean);
    const moving = new Set([...loose, ...people]);
    const blocked = (x, y) => {
      if (scene.mapBlocked(x, y)) return true;
      for (const e of scene.entities.values()) if (!moving.has(e) && e.solid && e.occupies(x, y)) return true;
      // Nobody is pushed out of a door.
      return scene.zones.some((z) => z.type === 'exit' && x >= z.x && x < z.x + (z.w || 1) && y >= z.y && y < z.y + (z.h || 1));
    };
    return slideAll(
      loose.map((e) => ({ id: e.id, x: e.tileX, y: e.tileY, w: e.footprint[0], h: e.footprint[1] })),
      people.map((e) => ({ id: e.id, x: e.tileX, y: e.tileY })), down, blocked,
    );
  }

  /** One frame. `playing`: the player has control. The clock holds for anything else. */
  update(delta, playing) {
    const off = typeof window !== 'undefined' && window.__slime && window.__slime.lean === 'off';
    if (!playing || this.busy || off) return;
    const ev = tickClock(this.clock, delta);
    if (ev === 'warn') this.warn();
    else if (ev === 'flip') {
      // A foot in the air comes down first.
      if (this.scene.player && this.scene.player.moving) { this.clock.down = flipped(this.clock.down); this.clock.warned = true; this.clock.ms = this.clock.period; return; }
      this.turn();
    }
  }

  keep(o) { this.objects.add(o); return o; }
  drop(o) { this.objects.delete(o); o.destroy(); }

  /** Two seconds before: dust off the ceiling, and the note starts under the music. */
  warn() {
    const scene = this.scene;
    audioCall('sfx', 'lean_low');
    for (let i = 0; i < 14; i++) {
      const o = this.keep(scene.add.rectangle(8 + ((i * 67) % (WIDTH - 16)), -4 - (i % 5) * 9, i % 3 ? 1 : 2, i % 3 ? 1 : 2, i % 2 ? 0xc8ccd4 : 0x8c8ca0, 1).setOrigin(0, 0).setScrollFactor(0).setDepth(DEPTH.OVER + 2));
      scene.tweens.add({ targets: o, y: 60 + ((i * 41) % (HEIGHT - 80)), alpha: 0, duration: 1100 + (i % 4) * 220, onUpdate: () => { o.y = Math.round(o.y); }, onComplete: () => this.drop(o) });
    }
  }

  /** WOMMM, small, going by at the edge of the screen on the side that is about to be the bottom. */
  womm() {
    const scene = this.scene;
    const left = this.down === 'left';
    const t = this.keep(scene.add.text(left ? 6 : WIDTH - 6, 150, 'WOMMM', { fontFamily: PIXEL_FONT, fontSize: '8px', color: '#c8ccd4', resolution: 1 }).setOrigin(left ? 0 : 1, 0).setScrollFactor(0).setDepth(DEPTH.OVER + 3));
    t.setShadow(1, 1, '#141018', 0, false, true);
    scene.tweens.add({ targets: t, y: 60, alpha: 0, duration: 900, onUpdate: () => { t.y = Math.round(t.y); }, onComplete: () => this.drop(t) });
  }

  /** A script asks for one now (`{"lean": "turn"}`): the warning, then the turn. */
  async note() {
    this.warn();
    await new Promise((resolve) => this.scene.time.delayedCall(scaleMs(this.clock.warn), resolve));
    this.clock.down = flipped(this.clock.down);
    this.clock.ms = 0;
    this.clock.warned = false;
    await this.turn({ scripts: false });
  }

  /** Something has come loose on a floor that is already leaning. */
  settle() { return this.turn({ note: false }); }

  /** The floor has turned: everything loose goes. `note` false: it has not turned, and what is loose goes anyway. */
  async turn({ scripts = true, note = true } = {}) {
    const scene = this.scene;
    this.busy = true;
    if (note) { this.flips += 1; this.womm(); }
    scene.lockInput(true);
    const ran = [];
    try {
      const to = this.plan(this.down);
      const jobs = [];
      for (const [id, p] of to.things) {
        const e = scene.entities.get(id);
        if (!e || !p.n) continue;
        jobs.push(this.slide(e, p));
        if (e.def.onSlide) ran.push(e.def.onSlide);
      }
      if (jobs.length) audioCall('sfx', 'lean_slide');
      for (const [id, p] of to.people) {
        const e = scene.entities.get(id);
        if (!e || !p.n) continue;
        this.bonk(e);
        jobs.push(this.slide(e, p));
      }
      await Promise.all(jobs);
      if (!this.gone) this.stand();
    } finally {
      scene.lockInput(false);
      this.busy = false;
    }
    if (this.gone) return;
    const p = scene.player;
    if (p) scene.state.setPosition(scene.mapId, p.tileX, p.tileY, p.facing);
    if (scripts) for (const id of ran) if (!this.gone && scene.scripts(id)) await scene.runner.run(id);
  }

  bonk(e) {
    const scene = this.scene;
    audioCall('sfx', 'bonk_hull', { volume: 0.6 });
    const t = this.keep(scene.add.text(Math.round(e.x), Math.round(e.headY) - 6, 'BONK', { fontFamily: PIXEL_FONT, fontSize: '8px', color: '#f8f8f8', resolution: 1 }).setOrigin(0.5, 1).setDepth(DEPTH.OVER + 4));
    t.setShadow(1, 1, '#141018', 0, false, true);
    scene.time.delayedCall(700, () => { if (t.active) this.drop(t); });
  }

  slide(e, p) {
    const px = e.pixelFor(p.x, p.y);
    // Both ends are taken while it crosses, so nothing steps into it.
    e.targetX = p.x; e.targetY = p.y; e.moving = true;
    return new Promise((resolve) => this.scene.tweens.add({
      targets: e, x: px.x, y: px.y, duration: Math.min(SLIDE_MAX, p.n * SLIDE_TILE + 90), ease: 'Quad.easeIn',
      onUpdate: () => { e.x = Math.round(e.x); e.y = Math.round(e.y); e.updateDepth(); },
      onComplete: () => { e.moving = false; e.setTile(p.x, p.y); resolve(); },
      onStop: () => { e.moving = false; resolve(); },
    }));
  }

  destroy() {
    this.gone = true;
    for (const o of this.objects) o.destroy();
    this.objects.clear();
  }

  debug() { return { down: this.down, ms: Math.round(this.clock.ms), flips: this.flips, busy: this.busy }; }
}

export default LeanField;
