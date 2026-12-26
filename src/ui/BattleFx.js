// The battle's animations: what is seen between the name of a move and its number (docs/ARCHITECTURE.md section 8.7).
// A recipe is a list of steps from src/data/battlefx.json. Steps run one after another; `"with": true` lets the next
// one start at once. Everything is on whole pixels, everything a recipe puts up is gone when it ends, and the sprite is
// back on its mark. A recipe that does not finish in CAP_MS is cleared, so a fight never waits on a picture.
import { HEIGHT, PIXEL_FONT, WIDTH, scaleMs } from '../config.js';
import { recipeFor, followAlias, toonRecipe } from '../engine/battle/fx.js';

/** tools/palettes.md, by name. */
export const INK = {
  outline: 0x141018, white: 0xf8f8f8, light: 0xc8ccd4, gray: 0x9aa0a8, dark: 0x5c6068, shadow: 0x30303c, snow: 0xbcd0ec,
  pink: 0xff5fd2, pinkLight: 0xff9ae6, pinkDark: 0xb0308c, green: 0x39ff8a, greenDark: 0x1c8c48, cyan: 0x40e0f0, night: 0x1c0c2c,
  denim: 0x3c5c9c, brown: 0x7c4c2c, brick: 0xa84838, yellow: 0xf8d820, orange: 0xe88830, red: 0xd83030, cream: 0xf0dcb0,
};
/** The sheets whose frames a recipe may name by title (`"art": "note"`). */
export const FX_SHEETS = ['fx_marks', 'fx_items', 'fx_props', 'fx_quiet', 'fx_toon'];
const DEPTH = 195;      // over the fighters and the words behind them, under the damage numbers and the icons
const FLOOR = 158;      // the command windows start here: nothing of ours is drawn on them
const HEAD = 54;        // the room's word and the turn order hang above this: letters over a head stay under them
const CAP_MS = 3200;
const TOON_MS = 1600;     // what a Toon level may add to that
const WIDE = 64;          // wider than this is scenery: it wobbles, it does not fly
const KIT_W = 15;       // the drums are the left half of Sticky's sprite
const APRON = 92;       // feet, for a meeting on the stage: the front line, one step toward the audience
/** The middle of the audience and of the stage. */
const CROWD = { x: 128, y: 120 };
const STAGE = { x: 128, y: 62 };

const R = Math.round;
const lerp = (a, b, t) => a + (b - a) * t;
/** What `rubber` does to a body: [time, width, height], as parts of its own. Between them it slides; `hold` is where it stays. */
const RUBBER = {
  squash: [[0, 1, 1], [0.2, 1.4, 0.55], [0.5, 0.75, 1.35], [0.75, 1.15, 0.85], [1, 1, 1]],
  stretch: [[0, 1, 1], [0.3, 0.6, 1.6], [0.6, 1.3, 0.7], [0.8, 0.9, 1.1], [1, 1, 1]],
  jelly: [[0, 1, 1], [0.15, 1.25, 0.8], [0.3, 0.8, 1.2], [0.45, 1.2, 0.85], [0.6, 0.85, 1.15], [0.8, 1.1, 0.9], [1, 1, 1]],
  pancake: [[0, 1.6, 0.2], [0.6, 1.6, 0.2], [0.75, 0.7, 1.45], [0.88, 1.2, 0.8], [1, 1, 1]],
  accordion: [[0, 1.1, 0.35], [0.15, 1, 0.9], [0.3, 1.1, 0.4], [0.45, 1, 0.95], [0.6, 1.1, 0.5], [0.8, 0.95, 1.1], [1, 1, 1]],
  balloon: [[0, 1, 1], [0.2, 1.3, 1.2], [0.25, 1.2, 1.15], [0.45, 1.6, 1.4], [0.7, 1.7, 1.5], [0.8, 0.5, 0.6], [1, 1, 1]],
  giant: [[0, 1, 1], [0.12, 1.5, 1.5], [0.18, 1.3, 1.3], [0.3, 2, 2], [0.8, 2, 2], [0.9, 0.8, 0.8], [1, 1, 1]],
  tiny: [[0, 1, 1], [0.15, 0.3, 0.3], [0.7, 0.3, 0.3], [0.85, 1.25, 1.25], [1, 1, 1]],
  thin: [[0, 1, 1], [0.1, 0.12, 1.1], [0.65, 0.12, 1.1], [0.8, 1.3, 0.8], [1, 1, 1]],
};
const list = (v) => (Array.isArray(v) ? v : [v]);
const EASE = { in: (t) => t * t, out: (t) => 1 - (1 - t) * (1 - t), line: (t) => t };
/** The same scatter every time: a fight's dice are the model's, and the pictures do not touch them. */
const jig = (i, span) => ((i * 37 + 11) % (span * 2 + 1)) - span;

export default class BattleFx {
  /**
   * @param {Phaser.Scene} scene the battle: `actors` (uid -> view), `sfx`, `shakeFor`, `restPose`, `restTint`
   * @param {object} data battlefx.json
   * @param {object} manifest the generated sheets, for frame titles
   */
  constructor(scene, data, manifest) {
    this.scene = scene;
    this.data = data;
    this.live = new Set();
    this.frames = new Map();
    this.count = 0;   // recipes played, and how many of them ran into CAP_MS (tests/battlefx.mjs)
    this.cut = 0;
    this.turns = new Map();   // how far each list of silly things has got
    for (const s of FX_SHEETS) ((manifest && manifest[s] && manifest[s].names) || []).forEach((n, i) => { if (!this.frames.has(n)) this.frames.set(n, { sheet: s, frame: i }); });
  }

  /** Play what an `fx` event asks for. Resolves when the next thing may happen. */
  async play(ev) {
    const actor = this.scene.actors.get(ev.who) || null;
    const steps = recipeFor(this.data, ev, actor && actor.c);
    if (!steps || !steps.length) return;
    const view = (uid) => this.scene.actors.get(uid);
    const targets = (ev.targets || []).map(view).filter((v) => v && v.root && v.root.visible && !v.stacked);
    await this.recipe(this.silly(steps, ev, actor, targets), { ev, actor, partner: view(ev.partner) || null, targets });
  }

  /** The recipe as the Toon level has it (engine/battle/fx.js `toonRecipe`). */
  silly(steps, ev, actor, targets) {
    const across = !!(actor && targets.some((v) => v.c.side !== actor.c.side));
    return toonRecipe(this.data, ev, actor && actor.c, across, steps, (pool, key) => {
      const n = this.turns.get(key) || 0;
      this.turns.set(key, n + 1);
      return pool[n % pool.length];
    });
  }

  /** A small one that nothing waits for: a status landing, the spark of a hit, AMP going in. */
  spark(kind, id, view) {
    const steps = followAlias(this.data, (this.data[kind] || {})[id]);
    if (!steps || !view || !view.root || !view.root.visible) return;
    const c = { ev: { quiet: true }, actor: view, partner: null, targets: [view], objs: new Set(), moved: new Set(), posed: new Set() };
    this.run(steps, c).then(() => this.clear(c)).catch((err) => console.error('[fx] spark failed:', err && err.stack ? err.stack : err));
  }

  /**
   * Play one with nothing happening in the fight (the debug menu's ANIMATIONS, tests/battlefx.mjs). `who` is the
   * member or the enemy it belongs to; somebody else on that side stands in when they are not here.
   * @param {{kind: string, id: string, who?: string, partner?: string, target?: string, i?: number, toon?: number}} p
   */
  async preview(p) {
    const all = [...this.scene.actors.values()].filter((v) => v.root.visible && !v.stacked && v.c.present !== false);
    const party = all.filter((v) => v.c.side === 'party');
    const foes = all.filter((v) => v.c.side === 'enemy');
    const mine = p.foe ? foes : party;
    const view = mine.find((v) => v.c.id === p.who) || mine[0];
    if (!view) return;
    const other = p.partner ? party.find((v) => v.c.id === p.partner && v !== view) || party.find((v) => v !== view) || null : null;
    const [us, them] = p.foe ? [foes, party] : [party, foes];
    const t = { self: [view], enemy: them.slice(0, 1), allEnemies: them, all: them, ally: [us.find((v) => v !== view) || view], fallen: [us.find((v) => v !== view) || view], party: us, allies: us }[p.target] || them.slice(0, 1);
    const steps = recipeFor(this.data, p, { id: p.who || view.c.id, side: p.foe ? 'enemy' : 'party' });
    if (steps && steps.length) await this.recipe(this.silly(steps, p, view, t), { ev: { toon: p.toon }, actor: view, partner: other, targets: t, preview: true });
  }

  async recipe(steps, c) {
    this.count += 1;
    c.objs = new Set();
    c.moved = new Set();
    c.posed = new Set();
    let cap;
    const late = new Promise((resolve) => { cap = this.scene.time.delayedCall(scaleMs(CAP_MS + (c.ev.toon ? TOON_MS : 0)), () => { this.cut += 1; resolve(); }); });
    try { await Promise.race([this.run(steps, c), late]); } finally {
      cap.remove(false);
      this.clear(c);
    }
  }

  /** Run a list of steps. The ones marked `with` are waited for at the end. */
  async run(steps, c) {
    const beside = [];
    for (const s of steps) {
      if (c.over) return;
      const fn = this[`do_${s.do}`];
      if (!fn) { console.warn(`[fx] unknown step ${s.do}`); continue; }
      const p = Promise.resolve(fn.call(this, s, c));
      if (s.with) beside.push(p); else await p;
    }
    await Promise.all(beside);
  }

  /** Take down whatever a recipe left up and put every sprite it moved back. */
  clear(c) {
    c.over = true;
    for (const o of c.objs) { this.live.delete(o); if (o.active) o.destroy(); }
    c.objs.clear();
    for (const v of c.moved) this.home(v, c);
    c.moved.clear();
  }

  /** The last recipe to let go of a sprite puts it back the way the first one found it. */
  home(v, c) {
    const h = v.fxHome;
    if (!h || (h.holds -= 1) > 0) return;
    v.fxHome = null;
    if (v.root.active) v.root.setDepth(h.depth);
    for (const i of v.icons || []) if (i.active) i.setVisible(true);
    const s = v.sprite;
    if (!s || !s.active) return;
    // A sheet swapped in halfway (a mood, a revival) is already as it should be.
    if (s === h.sprite) s.setPosition(h.x, h.y).setAngle(h.angle).setAlpha(h.alpha).setFlipX(h.flip).setScale(h.sx, h.sy).setVisible(true);
    this.scene.restTint(v);
    if (!c.posed.has(v)) return;
    if (v.c.ko && this.scene.anims.exists(`${v.sheet.key}_ko`)) s.play(`${v.sheet.key}_ko`);
    else this.scene.restPose(v);
  }

  destroy() {
    for (const o of this.live) if (o.active) o.destroy();
    this.live.clear();
  }

  // ---- helpers ---------------------------------------------------------------------------------------------------

  keep(o, c) { o.setDepth(DEPTH); c.objs.add(o); this.live.add(o); return o; }
  drop(o, c) { c.objs.delete(o); this.live.delete(o); if (o.active) o.destroy(); }
  ink(name) { return INK[name] ?? INK.white; }

  /** Remember a sprite that is about to be moved, so it goes home whatever happens. `ox, oy`: how far `go` has walked it. */
  touch(v, c) {
    if (c.moved.has(v)) return v.sprite;
    c.moved.add(v);
    const s = v.sprite;
    if (!v.fxHome) v.fxHome = { sprite: s, x: s.x, y: s.y, angle: s.angle, alpha: s.alpha, flip: s.flipX, sx: s.scaleX, sy: s.scaleY, depth: v.root.depth, ox: 0, oy: 0, holds: 0 };
    v.fxHome.holds += 1;
    return s;
  }

  /** Call `fn(t)` every frame for `ms`, t from 0 to 1. */
  over(ms, fn, ease = 'line', delay = 0) {
    const e = EASE[ease] || EASE.line;
    fn(0);
    return new Promise((resolve) => this.scene.tweens.addCounter({
      from: 0, to: 1, duration: Math.max(1, scaleMs(ms)), delay: scaleMs(delay),
      onUpdate: (tw) => fn(e(tw.getValue())), onComplete: () => { fn(1); resolve(); },
    }));
  }

  /** The same recipe with somebody else in it. It ends when the recipe ends. */
  beside(c, who) { return Object.assign(Object.create(c), who); }

  wait(ms) { return new Promise((resolve) => this.scene.time.delayedCall(Math.max(1, scaleMs(ms)), resolve)); }

  /** The middle of a fighter, kept between the top of the screen and the windows. */
  mid(v) {
    const p = this.feet(v);
    return { x: R(p.x), y: R(Math.max(v.c.side === 'enemy' && !v.fxHome ? 100 : 20, Math.min(146, p.y - v.h / 2))), h: v.h, w: v.w, v };
  }

  /** Where a fighter's feet are right now, with what `go` has walked. */
  feet(v) { const h = v.fxHome; return { x: v.root.x + (h ? h.ox : 0), y: v.root.y + (h ? h.oy : 0) }; }

  /** Where a step happens. Always a list. */
  at(where, c) {
    const sc = this.scene;
    const side = (s) => [...sc.actors.values()].filter((v) => v.c.side === s && v.c.present !== false && !v.stacked && v.root.visible && (s === 'enemy' || !v.c.ko)).map((v) => this.mid(v));
    switch (where) {
      case 'actor': return c.actor ? [this.mid(c.actor)] : [];
      case 'partner': return c.partner ? [this.mid(c.partner)] : [];
      // The two of them: the pair, or whoever acts and whoever it is for.
      case 'pair': return [...new Set([c.actor, c.partner || c.targets[0]])].filter(Boolean).map((v) => this.mid(v));
      case 'between': {
        const two = this.at('pair', c);
        return two.length ? [{ x: R(two.reduce((n, p) => n + p.x, 0) / two.length), y: R(two.reduce((n, p) => n + p.y, 0) / two.length), w: 32, h: 32 }] : [];
      }
      case 'kin': return c.actor ? side(c.actor.c.side).filter((p) => p.v.c.id === c.actor.c.id) : [];
      case 'party': return side('party');
      case 'foes': return side('enemy');
      case 'crowd': return [{ ...CROWD, w: 200, h: 48 }];
      case 'stage': return [{ ...STAGE, w: 200, h: 48 }];
      default: return c.targets.length ? c.targets.map((v) => this.mid(v)) : (c.actor ? [this.mid(c.actor)] : []);
    }
  }

  views(where, c) { return this.at(where, c).map((p) => p.v).filter((v) => v && v.sprite); }

  /** One picture: an fx frame by title, a word, a whole sheet (`sheet:frame`), a few letters, or a square of color. */
  make(s, c, i = 0) {
    const add = this.scene.add;
    const art = s.art !== undefined ? list(s.art)[i % list(s.art).length] : null;
    let o = null;
    if (art) {
      const f = this.frames.get(art);
      const [sheet, frame] = String(art).split(':');
      if (f && this.scene.textures.exists(f.sheet)) o = add.image(0, 0, f.sheet, f.frame);
      else if (this.scene.textures.exists(sheet)) o = add.image(0, 0, sheet, Number(frame) || 0);
    } else if (s.text !== undefined) {
      const str = list(s.text)[i % list(s.text).length];
      o = add.text(0, 0, str, { fontFamily: PIXEL_FONT, fontSize: `${s.px || 8}px`, color: `#${this.ink(list(s.color || 'white')[i % list(s.color || 'white').length]).toString(16).padStart(6, '0')}`, resolution: 1 });
      o.setShadow(1, 1, '#141018', 0, false, true);
    }
    if (!o) { const n = s.size || 2; o = add.rectangle(0, 0, n, n, this.ink(list(s.color || 'white')[i % list(s.color || 'white').length]), 1); }
    o.setOrigin(0.5, 0.5);
    if (s.scale) o.setScale(s.scale);
    return this.keep(o, c);
  }

  // ---- steps: time, sound, the body --------------------------------------------------------------------------------

  /** A recipe under `shared`, in place. */
  do_run(s, c) { return this.run(followAlias(this.data, `shared.${s.fx}`) || [], c); }
  do_wait(s) { return this.wait(s.ms || 100); }
  do_sfx(s, c) { if (!c.ev.quiet) this.scene.sfx(s.name, s.or || null, { volume: s.volume ?? 0.6 }); }
  do_shake(s) { this.scene.shakeFor(s.px || 2, scaleMs(s.ms || 160)); }

  /** Hold one of the sheet's own animations to the end of the recipe. */
  do_pose(s, c) {
    for (const v of this.views(s.who || 'actor', c)) {
      const k = `${v.sheet.key}_${s.key}`;
      if (this.scene.anims.exists(k)) { v.sprite.play(k); c.posed.add(v); this.touch(v, c); }
    }
  }

  /** The body moves on its mark: hop, shake, spin, sink, lift, lean, back, flat, blink. */
  do_body(s, c) {
    const n = s.n || 1, px = s.px || 6;
    return Promise.all(this.views(s.who || 'actor', c).map((v, i) => {
      const spr = this.touch(v, c);
      const h = v.fxHome, flip = spr.flipX, dir = v.c.side === 'party' ? -1 : 1;
      const put = (x, y) => spr.setPosition(h.ox + x, h.oy + y);
      const f = {
        hop: (t) => put(0, -R(Math.abs(Math.sin(t * Math.PI * n)) * px)),
        shake: (t) => put(t >= 1 ? 0 : (Math.floor(t * n * 4) % 2 ? px : -px), 0),
        spin: (t) => spr.setFlipX(t < 1 && Math.floor(t * n * 2) % 2 === 1 ? !flip : flip),
        sink: (t) => put(0, R(px * (s.hold ? t : Math.sin(t * Math.PI)))),
        lift: (t) => put(0, -R(px * (s.hold ? t : Math.sin(t * Math.PI)))),
        lean: (t) => put(R(dir * px * Math.sin(t * Math.PI)), 0),
        back: (t) => put(R(-dir * px * Math.sin(t * Math.PI)), 0),
        dash: (t) => put(R((s.dir || dir) * px * t), 0),
        flat: (t) => { const down = s.hold || (t > 0.1 && t < 0.9); spr.setAngle(down ? 90 * dir : 0); put(down ? -8 * dir : 0, down ? -12 : 0); },
        blink: (t) => spr.setVisible(t >= 1 || Math.floor(t * n * 2) % 2 === 1),
      }[s.move];
      return f ? this.over(s.ms || 200, (t) => spr.active && !c.over && f(t), 'line', i * (s.gap || 0)).then(() => {
        // The band has left the stage: nobody walks them back on while the picture fades.
        if (s.stay && !c.preview) { c.moved.delete(v); v.fxHome = null; }
      }) : null;
    }));
  }

  /** Leave the mark, hit each target, come back. `then` is played at every hit. */
  async do_lunge(s, c) {
    const v = c.actor;
    if (!v || !v.sprite) return;
    const spr = this.touch(v, c);
    if (s.key === 'stomp') this.leaveKit(v, c);
    v.root.setDepth(118);
    const goals = this.at(s.at || 'target', c).slice(0, s.max || 4);
    const { ox, oy } = v.fxHome;
    let x = ox, y = oy;
    const go = (tx, ty, ms, arc, ease) => { const x0 = x, y0 = y; x = tx; y = ty; return this.over(ms, (t) => spr.active && !c.over && spr.setPosition(R(lerp(x0, tx, t)), R(lerp(y0, ty, t) - Math.sin(t * Math.PI) * arc)), ease); };
    if (s.wind) await go(ox + (v.c.side === 'party' ? 4 : -4), oy - 2, s.wind, 0, 'out');
    for (const g of goals) {
      const side = s.side ?? (v.c.side === 'party' ? 1 : -1);
      const tx = R(g.x + side * (g.w / 4 + 8) - v.root.x), ty = R(Math.min(g.y + v.h / 2, 150) - v.root.y);
      if (s.key && this.scene.anims.exists(`${v.sheet.key}_${s.key}`)) { spr.play(`${v.sheet.key}_${s.key}`); c.posed.add(v); }
      await go(tx, ty, s.ms || 160, s.arc ?? 12, 'in');
      await this.run(s.then || [], this.beside(c, { targets: g.v ? [g.v] : c.targets }));
      if (s.hold) await this.wait(s.hold);
    }
    await go(ox, oy, s.back || 140, s.arc ?? 12, 'out');
  }

  /**
   * Walk (or with `arc` jump, with `spin` tumble) somewhere and stay there: the steps after this happen where they
   * stand now. `to`: `between` (the pair meet on the front of the stage), `center`, `home`, or a place, `gap` px short
   * of it on the side they come from. Several who go to one place stand `gap` px apart, in the order of their marks.
   * They turn to whoever they came for; `face`: `front` (as drawn) or `out` (backs to each other).
   */
  do_go(s, c) {
    const front = s.to === 'between' || s.to === 'center';
    const goal = front ? { x: s.to === 'center' ? STAGE.x : Math.max(40, Math.min(WIDTH - 40, (this.at('between', c)[0] || STAGE).x)) } : s.to === 'home' ? null : this.at(s.to || 'target', c)[0];
    if (!front && s.to !== 'home' && !goal) return null;
    // Nobody walks to themselves, and whoever sits at a kit stays at it.
    const who = this.views(s.who || 'actor', c).filter((v) => (!goal || goal.v !== v) && (s.who !== 'party' || !this.seated(v))).sort((a, b) => a.root.x - b.root.x);
    const gap = s.gap ?? 22, y1 = goal && goal.v ? Math.min(150, this.feet(goal.v).y) : APRON;
    return Promise.all(who.map((v, i) => {
      if (!goal && !v.fxHome) return null;
      const spr = this.touch(v, c), h = v.fxHome, a = this.feet(v), x0 = h.ox, y0 = h.oy;
      const side = !goal ? 0 : who.length > 1 || front ? i - (who.length - 1) / 2 : (Math.sign(a.x - goal.x) || 1);
      const tx = goal ? R(goal.x + side * gap + (s.dx || 0) - v.root.x) : 0, ty = goal ? R(y1 + (s.dy || 0) - v.root.y) : 0;
      const right = !h.flip;   // everybody is drawn looking left
      const look = (dx) => { if (dx && spr.active && v.c.side === 'party') spr.setFlipX(dx > 0 ? right : h.flip); };
      for (const icon of v.icons || []) if (icon.active) icon.setVisible(false);
      v.root.setDepth(goal ? 118 + (s.over || 0) : h.depth);
      if (goal) this.leaveKit(v, c);
      const key = s.key || (goal && this.scene.anims.exists(`${v.sheet.key}_stomp`) ? 'stomp' : null);
      if (key && this.scene.anims.exists(`${v.sheet.key}_${key}`)) { spr.play(`${v.sheet.key}_${key}`); c.posed.add(v); }
      look(tx - x0);
      const ms = s.ms || 240, steps = Math.max(1, R(ms / 110));
      return this.over(ms, (t) => {
        if (!spr.active || c.over) return;
        h.ox = R(lerp(x0, tx, t));
        h.oy = R(lerp(y0, ty, t) - (s.arc ? Math.sin(t * Math.PI) * s.arc : Math.abs(Math.sin(t * Math.PI * steps)) * 2));
        const turn = s.spin && t < 1 ? Math.floor(t * s.spin * 4) * 90 : 0, rad = turn * Math.PI / 180, half = v.h / 2;
        spr.setAngle(turn).setPosition(R(h.ox - Math.sin(rad) * half), R(h.oy - half + Math.cos(rad) * half));
      }, s.ease || 'line', i * (s.stagger || 0)).then(() => {
        if (!spr.active || c.over) return;
        const at = goal ? goal.x - (v.root.x + tx) : 0;
        if (!goal || s.face === 'front') spr.setFlipX(h.flip); else look(s.face === 'out' ? -at : at);
      });
    }));
  }

  /** At a kit and staying there: Ryan and Warner. Sticky gets up. */
  seated(v) { return !!(v.c.auto || (v.c.traits && v.c.traits.drummer)) && !this.scene.anims.exists(`${v.sheet.key}_stomp`); }

  /** Sticky on his feet is drawn without the drums: they stay on the riser until the recipe is over. */
  leaveKit(v, c) {
    if (v.c.side !== 'party' || c.kit || !this.scene.anims.exists(`${v.sheet.key}_stomp`)) return;
    c.kit = this.keep(this.scene.add.image(v.root.x, v.root.y, v.sheet.key, 0).setOrigin(0.5, 1).setCrop(0, 0, KIT_W, v.h), c).setDepth(v.fxHome.depth);
  }

  /** The pair go round each other, or (with `at`) somebody goes round somebody else. */
  do_circle(s, c) {
    const who = this.views(s.who || 'pair', c), hub = s.at ? this.at(s.at, c)[0] : null;
    if (!who.length || (hub && who.includes(hub.v))) return null;
    const from = who.map((v) => { this.touch(v, c); return this.feet(v); });
    const o = hub && hub.v ? this.feet(hub.v) : { x: from.reduce((n, p) => n + p.x, 0) / from.length, y: from.reduce((n, p) => n + p.y, 0) / from.length };
    return this.over(s.ms || 480, (t) => who.forEach((v, i) => {
      const h = v.fxHome, spr = v.sprite;
      if (!h || !spr.active || c.over) return;
      const rx = Math.abs(from[i].x - o.x), a = (from[i].x < o.x ? Math.PI : 0) + t * Math.PI * 2 * (s.turns || 1);
      h.ox = R(o.x + Math.cos(a) * rx - v.root.x);
      h.oy = R(lerp(from[i].y, o.y, Math.min(1, t * 8, (1 - t) * 8)) + Math.sin(a) * (s.ry || 6) - v.root.y);
      spr.setPosition(h.ox, h.oy);
      if (v.c.side === 'party') spr.setFlipX(Math.cos(a) < 0 ? !h.flip : h.flip);
      v.root.setDepth(Math.sin(a) < 0 ? 109 : 119);
    }));
  }

  /** Hand in hand: a line through everybody, in the order they stand, that follows them. */
  do_link(s, c) {
    const who = this.views(s.who || 'pair', c), cols = list(s.color || 'white'), w = s.w || 2;
    return this.draw(s.ms || 360, c, (g, t) => {
      const ps = who.map((v) => ({ ...this.feet(v), h: v.h })).sort((a, b) => a.x - b.x);
      for (const [grow, col] of [[1, 'outline'], [0, cols[Math.floor(t * 8) % cols.length]]]) {
        g.fillStyle(this.ink(col), 1);
        for (let i = 1; i < ps.length; i++) {
          const a = ps[i - 1], b = ps[i], n = Math.max(1, R(Math.abs(b.x - a.x) / 2));
          for (let k = 0; k <= n; k++) { const q = k / n; this.dot(g, lerp(a.x, b.x, q) - grow, lerp(a.y - a.h * 0.35, b.y - b.h * 0.35, q) + Math.sin(q * Math.PI) * (s.sag ?? 3) - grow, w + grow * 2); }
        }
      }
    });
  }

  /** The fighter is drawn as something else for a while (a puddle on the floor). */
  async do_guise(s, c) {
    const v = this.views(s.who || 'actor', c)[0];
    if (!v || !this.scene.textures.exists(s.sheet)) return;
    const spr = this.touch(v, c);
    const o = this.keep(this.scene.add.image(this.feet(v).x + (s.dx || 0), this.feet(v).y + (s.dy || 0), s.sheet, 0).setOrigin(0.5, 1), c);
    spr.setVisible(false);
    const fr = s.frames || [0];
    await this.over(s.ms || 400, (t) => { if (o.active) o.setFrame(fr[Math.min(fr.length - 1, Math.floor(t * fr.length))]); });
    this.drop(o, c);
    if (spr.active) spr.setVisible(true);
  }

  /** The sprite flashes a color, `n` times. */
  do_tint(s, c) {
    const n = s.n || 1;
    return Promise.all(this.views(s.who || 'target', c).map((v) => {
      const spr = this.touch(v, c);
      return this.over(s.ms || 160, (t) => {
        if (!spr.active || c.over) return;
        if (t < 1 && Math.floor(t * n * 2) % 2 === 0) spr.setTint(this.ink(s.color)); else this.scene.restTint(v);
      });
    }));
  }

  // ---- steps: a cartoon (the TOON levels) ---------------------------------------------------------------------------

  /** Bend a sprite to `w` by `h` parts of itself, to the whole pixel. Scenery gives a little and no more. */
  bend(v, w, h) {
    const s = v.sprite, q = v.w > WIDE ? 0.2 : 1, base = v.fxHome;
    const cut = (n, part) => Math.max(1, R(n * (1 + (part - 1) * q))) / n;
    s.setScale(base.sx * cut(s.width, w), base.sy * cut(s.height, h));
  }

  /** The body is rubber: `shape` is one of RUBBER. It always comes back to its own size. */
  do_rubber(s, c) {
    const keys = RUBBER[s.shape] || RUBBER.squash;
    return Promise.all(this.views(s.who || 'target', c).slice(0, s.max || 9).map((v, i) => {
      const spr = this.touch(v, c);
      return this.wait(1 + i * (s.gap ?? 40)).then(() => this.over(s.ms || 320, (t) => {
        if (!spr.active || c.over) return;
        const k = Math.max(1, keys.findIndex((f) => f[0] >= t)), a = keys[k - 1], b = keys[k], q = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
        this.bend(v, lerp(a[1], b[1], q), lerp(a[2], b[2], q));
      }));
    }));
  }

  /** Thrown in the air, turning over, and down again flat. `px` past the top of the screen is gone for a while. */
  do_toss(s, c) {
    return Promise.all(this.views(s.who || 'target', c).slice(0, s.max || 9).map((v, i) => {
      // Scenery is bolted to the floor. A duck lands on it instead.
      if (v.w > WIDE) return this.do_crush({ art: 'duck', scale: 2, sfx: 'squeak', warn: 80, hold: 180 }, this.beside(c, { targets: [v] }));
      const spr = this.touch(v, c), h = v.fxHome, high = s.px || 40, half = v.h / 2;
      return this.wait(1 + i * (s.gap ?? 60)).then(() => this.over(s.ms || 480, (t) => {
        if (!spr.active || c.over) return;
        const turn = t >= 1 ? 0 : Math.floor(t * (s.spin ?? 2) * 4) * 90, rad = turn * Math.PI / 180;
        // It turns about its middle, not its feet.
        spr.setAngle(turn).setPosition(R(h.ox - Math.sin(rad) * half * (i % 2 ? -1 : 1)), R(h.oy - half + Math.cos(rad) * half - Math.sin(t * Math.PI) * high));
      })).then(() => {
        if (c.over || !spr.active) return null;
        this.scene.shakeFor(2, scaleMs(100));
        this.sprayAt({ color: ['light', 'gray'], n: 6, speed: 30, ms: 220, gravity: 40 }, { x: this.feet(v).x, y: Math.min(FLOOR - 4, this.feet(v).y) }, c);
        return s.land === false ? null : this.do_rubber({ who: 'target', shape: 'pancake', ms: s.flat || 260 }, this.beside(c, { targets: [v] }));
      });
    }));
  }

  /** The shadow comes first. Then the thing it belongs to lands on them, and they are flat until it is gone. */
  do_crush(s, c) {
    const goals = this.at(s.at, c).slice(0, s.max || 4);
    return Promise.all(goals.map(async (b, i) => {
      await this.wait(1 + i * (s.gap ?? 90));
      if (c.over) return;
      const foot = Math.min(FLOOR - 2, b.v ? R(this.feet(b.v).y) : b.y + 16);
      const g = this.keep(this.scene.add.graphics(), c);
      await this.over(s.warn ?? 140, (t) => { if (!g.active) return; g.clear().fillStyle(this.ink('outline'), 0.5); const w = R(4 + t * 16); g.fillRect(b.x - w, foot - 2, w * 2, 3); g.fillRect(b.x - w + 3, foot - 3, w * 2 - 6, 5); });
      if (c.over) return;
      const o = this.make({ ...s, scale: goals.length > 1 ? 1 : s.scale || 1 }, c, i);
      const y1 = foot - R(o.displayHeight / 2) + 2;
      await this.over(s.ms || 170, (t) => o.active && o.setPosition(b.x, R(lerp(-o.displayHeight / 2, y1, t))), 'in');
      this.drop(g, c);
      if (c.over) return;
      this.scene.shakeFor(s.px || 3, scaleMs(160));
      if (s.sfx) this.do_sfx({ name: s.sfx, volume: s.volume }, c);
      if (b.v && b.v.sprite) { this.touch(b.v, c); this.bend(b.v, 1.6, 0.2); }
      const then = Promise.all([this.sprayAt({ color: ['light', 'gray'], n: 8, speed: 50, ms: 260, gravity: 30 }, { x: b.x, y: foot - 4 }, c), this.run(s.then || [], this.beside(c, { targets: b.v ? [b.v] : c.targets }))]);
      await this.wait(s.hold ?? 160);
      // It has somewhere else to be.
      const away = this.over(140, (t) => o.active && o.setPosition(b.x, R(lerp(y1, -o.displayHeight, t))), 'in').then(() => this.drop(o, c));
      if (b.v) await this.do_rubber({ shape: 'pancake', ms: s.flat || 300 }, this.beside(c, { targets: [b.v] }));
      await Promise.all([away, then]);
    }));
  }

  /** Something that has no business here goes through the room, over whoever is in the way. `then` is played on each. */
  async do_cross(s, c) {
    const goals = this.at(s.at, c).slice(0, s.max || 4);
    if (!goals.length) return;
    const y = R(Math.min(FLOOR - 18, goals.reduce((n, b) => n + b.y + b.h / 2, 0) / goals.length - 14) + (s.dy || 0));
    const o = this.make(s, c), half = R(o.displayWidth / 2), dir = s.dir || -1, x0 = dir < 0 ? WIDTH + half : -half, x1 = dir < 0 ? -half : WIDTH + half;
    if (s.flip) o.setFlipX(true);
    const met = new Set(), hits = [];
    await this.over(s.ms || 620, (t) => {
      if (!o.active) return;
      const x = R(lerp(x0, x1, t));
      o.setPosition(x, y - (s.bob ? R(Math.abs(Math.sin(t * Math.PI * s.bob)) * 6) : 0));
      if (s.spin) o.setAngle((Math.floor(t * s.spin * 4) * 90 * dir) % 360);
      for (const b of goals) if (!met.has(b) && (x - b.x) * dir >= 0) { met.add(b); if (!c.over) hits.push(this.run(s.then || [], this.beside(c, { targets: b.v ? [b.v] : c.targets }))); }
    });
    this.drop(o, c);
    await Promise.all(hits);
  }

  // ---- steps: things ---------------------------------------------------------------------------------------------

  /** Things fly from one place to another: `n` for each target, `gap` ms apart, on an arc. */
  do_throw(s, c) {
    const from = this.at(s.from || 'actor', c);
    const to = this.at(s.to || 'target', c);
    if (!from.length || !to.length) return null;
    const n = s.n || 1, ms = s.ms || 260, spread = s.spread ?? (n > 1 ? 6 : 0);
    const all = [];
    let k = 0;
    to.forEach((b) => {
      for (let i = 0; i < n; i++, k++) {
        const a = from[k % from.length];
        const id = k;
        const sky = s.sky ? { x: b.x + jig(id, 20) + (s.sky === 'side' ? -40 : 0), y: 0 } : a;
        const x1 = b.x + (spread ? jig(id, spread) : 0), y1 = b.y + (spread ? jig(id + 3, spread) : 0);
        let o = null;
        let tick = 0;
        all.push(this.wait((s.gap ?? 60) * id).then(() => {
          if (c.over) return null;
          o = this.make(s, c, id);
          return this.over(ms, (t) => {
            if (!o.active) return;
            o.setPosition(R(lerp(sky.x, x1, t)), R(lerp(sky.y, y1, t) - Math.sin(t * Math.PI) * (s.arc || 0) + (s.wave ? Math.sin(t * Math.PI * 4 + id) * s.wave : 0)));
            if (s.spin) o.setAngle(Math.floor(t * s.spin * 4) * 90);
            else if (s.point) o.setAngle(R(Math.atan2(y1 - sky.y, x1 - sky.x) * 180 / Math.PI / 45) * 45);
            if (s.trail && (tick += 1) % 2 === 0 && t < 0.95) this.mote(o.x, o.y, s.trail, c);
          }, s.ease || 'line').then(() => { this.drop(o, c); if (s.pop) this.puffAt(x1, y1, s.pop, s.popN || 6, c); });
        }));
      }
    });
    return Promise.all(all);
  }

  /** One pixel square left behind, gone in a moment. */
  mote(x, y, color, c) {
    const m = this.keep(this.scene.add.rectangle(x, y, 2, 2, this.ink(color), 1), c);
    this.scene.time.delayedCall(scaleMs(130), () => this.drop(m, c));
  }

  /** A quick spray at a point, not waited for. */
  puffAt(x, y, color, n, c) { this.sprayAt({ color, n, speed: 22, ms: 220, gravity: 0 }, { x, y }, c); }

  /** Something heavy comes down on each target and stays a moment. */
  async do_drop(s, c) {
    await Promise.all(this.at(s.at, c).map(async (b, i) => {
      await this.wait(i * (s.gap ?? 70));
      if (c.over) return;
      const o = this.make(s, c, i);
      const y1 = R(b.y + (s.dy ?? 0));
      await this.over(s.ms || 220, (t) => o.active && o.setPosition(b.x + (s.dx || 0), R(lerp(-16, y1, t))), 'in');
      if (s.px !== 0) this.scene.shakeFor(s.px || 2, scaleMs(120));
      if (s.squash && b.v) this.do_body({ move: 'sink', px: 4, ms: 140 }, this.beside(c, { actor: b.v }));
      if (s.dust !== 0) this.sprayAt({ color: s.dust || ['light', 'gray'], n: 6, speed: 26, ms: 240, gravity: 40 }, { x: b.x, y: y1 + 6 }, c);
      await this.wait(s.hold ?? 120);
      this.drop(o, c);
    }));
  }

  /** Something is held up, put down or shown: it pops in, waits, and goes. */
  async do_prop(s, c) {
    await Promise.all(this.at(s.at || 'actor', c).map(async (b, i) => {
      await this.wait(i * (s.gap || 0));
      if (c.over) return;
      const o = this.make(s, c, i);
      const y = R(b.y + (s.dy || 0));
      const x = this.clearOf(o, R(b.x + (s.dx || 0)), y);
      const off = { left: [-20, 0], right: [20, 0], top: [0, -14], below: [0, 12] }[s.enter] || [0, 3];
      o.setPosition(x + off[0], y + off[1]);
      await this.over(s.inMs || 80, (t) => o.active && o.setPosition(R(x + off[0] * (1 - t)), R(y + off[1] * (1 - t))), 'out');
      await this.over(s.ms || 260, (t) => {
        if (!o.active) return;
        if (s.wag) o.setPosition(x + (Math.floor(t * s.wag * 2) % 2 ? 2 : -2), y);
        if (s.turn) o.setAngle(Math.floor(t * s.turn * 4) * 90);
        if (s.tap) o.setPosition(x, y + (Math.floor(t * s.tap * 2) % 2 ? 3 : 0));
        if (s.flash) o.setVisible(t >= 1 || Math.floor(t * s.flash * 2) % 2 === 0);
      });
      this.drop(o, c);
    }));
  }

  /**
   * Words come up over several heads at once and are wider than the band stands apart. A word that would print over
   * one that is still up moves over until it does not; anything that is not a word goes where it was asked to.
   */
  clearOf(o, x, y) {
    const wordy = (v) => String(v.texture ? v.texture.key : '').startsWith('word_') || v.type === 'Text';
    if (!wordy(o)) return x;
    this.wordsUp = (this.wordsUp || []).filter((w) => w.o.active);
    for (const w of this.wordsUp) {
      const gap = (o.displayWidth + w.o.displayWidth) / 2 + 2 - Math.abs(x - w.x);
      if (gap > 0 && Math.abs(y - w.y) < (o.displayHeight + w.o.displayHeight) / 2) x += Math.ceil(gap) * (x < w.x ? -1 : 1);
    }
    this.wordsUp.push({ o, x, y });
    return x;
  }

  /** Things go round somebody's head. */
  do_orbit(s, c) {
    const n = s.n || 3, rx = s.rx || 16;
    return Promise.all(this.at(s.at, c).map((b) => {
      const os = Array.from({ length: n }, (_, i) => this.make(s, c, i));
      return this.over(s.ms || 480, (t) => os.forEach((o, i) => {
        const a = (i / n + t * (s.turns || 1)) * Math.PI * 2;
        if (o.active) o.setPosition(R(b.x + Math.cos(a) * rx), R(Math.max(HEAD, b.y + (s.dy ?? -b.h / 2)) + Math.sin(a) * (s.ry || 5)));
      })).then(() => os.forEach((o) => this.drop(o, c)));
    }));
  }

  /** Things float up off somebody and go out. `down` lets them fall instead. */
  do_rise(s, c) {
    const n = s.n || 4, high = s.height || 24;
    return Promise.all(this.at(s.at, c).flatMap((b, bi) => Array.from({ length: n }, (_, i) => {
      const x = b.x + jig(i + bi, s.spread ?? 14);
      const y0 = s.down ? b.y - b.h / 2 - 8 : b.y + (s.dy ?? 8);
      return this.wait(i * (s.gap ?? 50)).then(() => {
        if (c.over) return null;
        const o = this.make(s, c, i + bi);
        return this.over(s.ms || 380, (t) => {
          if (!o.active) return;
          o.setPosition(R(x + (s.sway ? Math.sin(t * Math.PI * 2 + i) * s.sway : 0)), R(y0 + (s.down ? 1 : -1) * high * t));
          o.setAlpha(t > 0.75 ? 0.5 : 1);
        }, 'out').then(() => this.drop(o, c));
      });
    })));
  }

  /** Things fly out of a point. */
  do_burst(s, c) { return Promise.all(this.at(s.at, c).map((b, i) => this.wait(i * (s.gap || 0)).then(() => (c.over ? null : this.sprayAt(s, { x: b.x + (s.dx || 0), y: b.y + (s.dy || 0) }, c))))); }

  sprayAt(s, p, c) {
    const n = s.n || 8, sec = (s.ms || 300) / 1000, sp = s.speed || 60, g = s.gravity ?? 60;
    const os = Array.from({ length: n }, (_, i) => this.make(s, c, i));
    return this.over(s.ms || 300, (t) => os.forEach((o, i) => {
      if (!o.active) return;
      const a = (i / n) * Math.PI * 2 + (s.twist || 0.3), v = sp * (0.7 + ((i * 7) % 5) * 0.12), k = t * sec;
      o.setPosition(R(p.x + Math.cos(a) * v * k), R(p.y + Math.sin(a) * v * k * 0.8 + 0.5 * g * 8 * k * k));
      if (t > 0.7 && s.art === undefined) o.setAlpha(0.5);
    }), 'line').then(() => os.forEach((o) => this.drop(o, c)));
  }

  /** The reverse: things are pulled into a point. */
  do_gather(s, c) {
    const n = s.n || 8, r = s.r || 28;
    return Promise.all(this.at(s.at || 'actor', c).map((b) => {
      const os = Array.from({ length: n }, (_, i) => this.make(s, c, i));
      return this.over(s.ms || 300, (t) => os.forEach((o, i) => {
        const a = (i / n) * Math.PI * 2 + t, q = r * (1 - t) * (0.8 + (i % 3) * 0.2);
        if (o.active) o.setPosition(R(b.x + Math.cos(a) * q), R(b.y + Math.sin(a) * q));
      }), 'in').then(() => os.forEach((o) => this.drop(o, c)));
    }));
  }

  // ---- steps: sound you can see ------------------------------------------------------------------------------------

  /** `paint(g, t)` on a graphics object of its own for `ms`. */
  async draw(ms, c, paint, delay = 0) {
    if (delay) await this.wait(delay);
    if (c.over) return;
    const g = this.keep(this.scene.add.graphics(), c);
    await this.over(ms, (t) => { if (g.active) { g.clear(); if (t < 1) paint(g, t); } });
    this.drop(g, c);
  }

  /** One square of a drawing. Nothing is drawn over the windows. */
  dot(g, x, y, n = 1) { const yy = R(y); if (yy < FLOOR - n && yy >= 0) g.fillRect(R(x), yy, n, n); }

  /** A round lump with an outline and a shine: the end of an arm that has no hand. */
  blob(g, x, y, r, col, shine) {
    if (y + r >= FLOOR) return;
    for (const [q, ink] of [[r + 1, 'outline'], [r, col]]) {
      g.fillStyle(this.ink(ink), 1);
      for (let i = -q; i <= q; i++) { const h = R(Math.sqrt(q * q - i * i)); g.fillRect(R(x) - h, R(y) + i, h * 2 + 1, 1); }
    }
    if (shine) { g.fillStyle(this.ink(shine), 1); g.fillRect(R(x) - R(r / 2), R(y) - R(r / 2), 2, 2); }
  }

  /**
   * Waves cross from the player to each target. `shape`: `arc` (a chord), `zig` (feedback), `low` (a fat slow wave),
   * `flat` (a plain line). They widen on the way.
   */
  do_waves(s, c) {
    const a = this.at(s.from || 'actor', c)[0];
    if (!a) return null;
    const cols = list(s.color || 'white'), n = s.n || 3, shape = s.shape || 'arc', w = s.w || (shape === 'low' ? 3 : 2);
    return Promise.all(this.at(s.at, c).flatMap((b) => {
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
      return Array.from({ length: n }, (_, i) => this.draw(s.ms || 260, c, (g, t) => {
        const half = lerp(s.r0 || 4, s.r1 || 16, t), px = lerp(a.x, b.x, t), py = lerp(a.y, b.y, t);
        const step = w * 0.4;
        for (const [off, col] of [[-w, 'outline'], [0, cols[i % cols.length]]]) {
          g.fillStyle(this.ink(col), 1);
          for (let q = -half; q <= half; q += step) {
            let d = 0;
            if (shape === 'arc') d = -(q * q) / (half * 1.6);
            else if (shape === 'zig') d = Math.abs((((q + half) * 1.5) % 12) - 6) * 1.2 - 3;
            else if (shape === 'low') d = Math.sin(q / 4 + t * 10) * 3;
            this.dot(g, px + ux * (d + off) - uy * q, py + uy * (d + off) + ux * q, w);
          }
        }
      }, i * (s.gap ?? 70)));
    }));
  }

  /** A line from the player to each target. `jag` makes it lightning, redrawn every other frame. */
  do_beam(s, c) {
    const a = this.at(s.from || 'actor', c)[0];
    if (!a) return null;
    const w = s.w || 2, jag = s.jag || 0;
    return Promise.all(this.at(s.at, c).map((b, bi) => this.draw(s.ms || 220, c, (g, t) => {
      const f = Math.floor(t * 8), reach = s.grow === false ? 1 : Math.min(1, t * 3), n = Math.max(8, R(Math.hypot(b.x - a.x, b.y - a.y) / (jag ? 1 : 2)));
      if (s.blink && f % 2) return;
      for (const [grow, col] of [[1, s.edge || 'outline'], [0, list(s.color || 'yellow')[f % list(s.color || 'yellow').length]]]) {
        g.fillStyle(this.ink(col), 1);
        for (let i = 0; i <= n * reach; i++) {
          const q = i / n, node = Math.floor(q * 8), r = q * 8 - node;
          const kink = jag && q < 1 ? lerp(node ? jig(node * 5 + f * 3 + bi, jag) : 0, node < 7 ? jig(node * 5 + 5 + f * 3 + bi, jag) : 0, r) : 0;
          this.dot(g, lerp(a.x, b.x, q) + kink - grow, lerp(a.y, b.y, q) - grow, w + grow * 2);
        }
      }
    }, bi * (s.gap || 0))));
  }

  /** A pixel circle opens (or, with r1 under r0, closes) round each target. */
  do_ring(s, c) {
    const n = s.n || 1, w = s.w || 2, cols = list(s.color || 'white'), r0 = s.r0 ?? 4, r1 = s.r1 ?? 24;
    return Promise.all(this.at(s.at, c).flatMap((b) => Array.from({ length: n }, (_, i) => this.draw(s.ms || 260, c, (g, t) => {
      const r = lerp(r0, r1, t), steps = Math.max(8, R(r * 8 / w));
      g.fillStyle(this.ink(cols[i % cols.length]), 1);
      for (let k = 0; k < steps; k++) {
        if (s.dash && Math.floor((k / steps) * 12) % 2) continue;
        const q = (k / steps) * Math.PI * 2;
        this.dot(g, b.x + Math.cos(q) * r, b.y + (s.dy || 0) + Math.sin(q) * r * (s.flat ? 0.35 : 1), w);
      }
    }, i * (s.gap ?? 80)))));
  }

  /** A cut across each target, `n` of them, crossing. */
  do_slash(s, c) {
    const n = s.n || 1, len = s.len || 28, cols = list(s.color || 'white');
    return Promise.all(this.at(s.at, c).flatMap((b) => Array.from({ length: n }, (_, i) => this.draw(s.ms || 160, c, (g, t) => {
      const dir = (i % 2 ? -1 : 1) * (s.dir || 1), head = Math.min(1, t * 1.8), tail = Math.max(0, t * 1.8 - 0.8);
      for (let k = R(tail * len); k <= head * len; k++) {
        const q = k / len - 0.5, fat = 1 + R((0.5 - Math.abs(q)) * 5), bow = Math.cos(q * Math.PI) * 5;
        const x = b.x + dir * (q * len) + dir * bow, y = b.y + (s.level ? jig(i, 6) : q * len) - bow;
        g.fillStyle(this.ink('outline'), 1); this.dot(g, x + 1, y + 1, fat);
        g.fillStyle(this.ink(cols[i % cols.length]), 1); this.dot(g, x, y, fat);
      }
    }, i * (s.gap ?? 80)))));
  }

  /** An arm (a cable, a hose, a hook) stretches out to each target and snaps back. `art` is what is on the end of it. */
  do_arm(s, c) {
    const a = this.at(s.from || 'actor', c)[0];
    if (!a) return null;
    const w = s.w || 4, col = s.color || 'pink';
    return Promise.all(this.at(s.at, c).map((b, bi) => {
      const tip = s.art ? this.make(s, c, bi).setVisible(false) : null;
      let hit = false;
      return this.draw(s.ms || 360, c, (g, t) => {
        const out = t < 0.4 ? EASE.in(t / 0.4) : t < 0.6 ? 1 : 1 - EASE.out((t - 0.6) / 0.4);
        const n = R(Math.hypot(b.x - a.x, b.y - a.y) / 2);
        const pt = (q) => ({ x: lerp(a.x, b.x, q) + Math.sin(q * Math.PI) * (s.bow ?? 14), y: lerp(a.y, b.y, q) });
        for (const [grow, ink] of [[1, 'outline'], [0, col]]) {
          g.fillStyle(this.ink(ink), 1);
          for (let i = 0; i <= n * out; i++) { const p = pt(i / n); this.dot(g, p.x - w / 2 - grow, p.y - w / 2 - grow, w + grow * 2); }
        }
        if (s.shine) { g.fillStyle(this.ink(s.shine), 1); for (let i = 0; i <= n * out; i += 2) { const p = pt(i / n); this.dot(g, p.x - w / 2, p.y - w / 2, 1); } }
        const e = pt(out);
        if (tip && tip.active) tip.setVisible(true).setPosition(R(e.x), R(e.y));
        else if (!tip) this.blob(g, e.x, e.y, R(w / 2) + 3, col, s.shine);
        if (!hit && t >= 0.4) { hit = true; if (s.then) this.run(s.then, this.beside(c, { targets: b.v ? [b.v] : c.targets })); }
      }, bi * (s.gap || 60)).then(() => { if (tip) this.drop(tip, c); });
    }));
  }

  /** A spectrum: bars jump up from the floor under each target. */
  do_bars(s, c) {
    const cols = list(s.color || ['green', 'yellow', 'red']), n = s.n || 7, high = s.height || 28;
    return Promise.all(this.at(s.at, c).map((b, bi) => this.draw(s.ms || 340, c, (g, t) => {
      const f = Math.floor(t * 10), base = Math.min(FLOOR - 2, b.y + b.h / 2), wide = Math.min(b.w, 200);
      const pitch = Math.max(5, Math.floor(wide / n));
      for (let i = 0; i < n; i++) {
        const h = Math.max(2, R(Math.sin(t * Math.PI) * high * (0.45 + ((i * 5 + f * 3 + bi) % 7) / 11)));
        for (let y = 0; y < h; y += 3) { g.fillStyle(this.ink(cols[Math.min(cols.length - 1, Math.floor((y / high) * cols.length))]), 1); g.fillRect(R(b.x - (n * pitch) / 2 + i * pitch), R(base - y - 2), pitch - 2, 2); }
      }
    })));
  }

  /** Snow on a dead channel, over each target. */
  do_static(s, c) {
    const cols = list(s.color || ['white', 'gray', 'outline']), n = s.n || 40;
    return Promise.all(this.at(s.at, c).map((b, bi) => this.draw(s.ms || 260, c, (g, t) => {
      const f = Math.floor(t * 9);
      for (let i = 0; i < n; i++) {
        const k = i * 13 + f * 29 + bi * 7;
        g.fillStyle(this.ink(cols[k % cols.length]), 1);
        this.dot(g, b.x - b.w / 2 + ((k * 31) % Math.max(1, b.w)), b.y - b.h / 2 + ((k * 17) % Math.max(1, b.h)), s.size || 2);
      }
    })));
  }

  /** Bands go round somebody one under another (tape, a cable, a booth's gate). */
  do_wrap(s, c) {
    const n = s.n || 4, h = s.w || 3;
    return Promise.all(this.at(s.at, c).map((b) => this.draw(s.ms || 420, c, (g, t) => {
      const wide = Math.min(b.w, 40), tall = Math.min(b.h, 40);
      for (let i = 0; i < n; i++) {
        const q = Math.max(0, Math.min(1, t * 1.6 * n - i)), y = R(b.y - tall / 2 + 4 + (i + 0.5) * ((tall - 6) / n));
        if (!q) continue;
        const l = R(wide * q), x = i % 2 ? b.x + wide / 2 - l : b.x - wide / 2;
        g.fillStyle(this.ink('outline'), 1); g.fillRect(R(x), y - 1, l, h + 2);
        g.fillStyle(this.ink(list(s.color || 'light')[i % list(s.color || 'light').length]), 1); g.fillRect(R(x), y, l, h);
      }
    })));
  }

  /** A shaft of light on each target, from the top of the screen to their feet. */
  do_column(s, c) {
    const wide = s.w || 28;
    return Promise.all(this.at(s.at, c).map((b, i) => this.draw(s.ms || 320, c, (g, t) => {
      const w = Math.max(2, R(wide * Math.sin(Math.min(1, t * 1.4) * Math.PI * 0.72)) & ~1), foot = Math.min(FLOOR - 1, b.y + b.h / 2);
      g.fillStyle(this.ink(s.color || 'yellow'), 0.35); g.fillRect(R(b.x - w / 2), 0, w, R(foot));
      g.fillStyle(this.ink(s.core || 'white'), 0.5); g.fillRect(R(b.x - w / 4), 0, w >> 1, R(foot));
    }, i * (s.gap || 0))));
  }

  /** A bar of light (or dust, or steam) crosses one side of the room. `of`: `stage` or `crowd`. */
  do_sweep(s, c) {
    const onStage = (s.of || (c.actor && c.actor.c.side === 'party' ? 'crowd' : 'stage')) === 'stage';
    const y0 = onStage ? 28 : 90, y1 = onStage ? 84 : FLOOR - 2, w = s.w || 4;
    return Promise.all(Array.from({ length: s.n || 1 }, (_, i) => this.draw(s.ms || 340, c, (g, t) => {
      const rev = (i + (s.dir === -1 ? 1 : 0)) % 2;
      const x = lerp(-w, WIDTH + w, rev ? 1 - t : t);
      if (s.level) { const y = lerp(y0, y1, t); g.fillStyle(this.ink(s.color), 0.4); g.fillRect(0, R(y) - 2, WIDTH, w + 4); g.fillStyle(this.ink(s.core || s.color), 1); g.fillRect(0, R(y), WIDTH, w); return; }
      if (w > 8) { // steam, mist, dust: a soft front, never a solid slab over the band
        for (let k = 0; k < 4; k++) { g.fillStyle(this.ink(s.color), 0.16); g.fillRect(R(x) - k * 4, y0, w + k * 8, y1 - y0); }
        return;
      }
      g.fillStyle(this.ink(s.color), 0.35); g.fillRect(R(x) - 3, y0, w + 6, y1 - y0);
      g.fillStyle(this.ink(s.core || s.color), 0.9); g.fillRect(R(x), y0, w, y1 - y0);
    }, i * (s.gap ?? 90))));
  }

  /** The room changes color for a moment, above the windows. Never more than half, and never a strobe. */
  do_screen(s, c) {
    const r = this.keep(this.scene.add.rectangle(-8, -8, WIDTH + 16, Math.min(HEIGHT, FLOOR) + 8, this.ink(s.color), 1).setOrigin(0, 0), c);
    r.setDepth(DEPTH - 1);
    const top = Math.min(0.5, s.alpha ?? 0.3);
    return this.over(s.ms || 260, (t) => r.active && r.setAlpha(top * (s.hold ? Math.min(1, 4 * (1 - t), 4 * t + 0.25) : 1 - t))).then(() => this.drop(r, c));
  }

  /** A few letters lift off somebody. */
  do_text(s, c) {
    return Promise.all(this.at(s.at || 'target', c).map((b, i) => {
      const o = this.make(s, c, i);
      const y = Math.max(HEAD, b.y + (s.dy ?? -10)), x = Math.max(o.width / 2 + 2, Math.min(WIDTH - o.width / 2 - 2, b.x + (s.dx || 0)));
      return this.over(s.ms || 420, (t) => { if (o.active) o.setPosition(R(x), R(y - (s.rise ?? 10) * Math.min(1, t * 2))).setAlpha(t > 0.8 ? 0.5 : 1); }, 'line', i * (s.gap || 0)).then(() => this.drop(o, c));
    }));
  }
}
