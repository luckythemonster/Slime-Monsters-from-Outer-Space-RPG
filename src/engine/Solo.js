// Solo mode (docs/chapters/CH04_DESIGN.md "Solo: Bajonka"): one character on the map, moved by the player, with
// moves of her own, a list of objectives in order, and somebody in the room who looks up now and then.
//
// This is the one place the game shows Bajonka act, by Lucky's word. The mode is general; the exception is not:
// `tests/data.test.mjs` lets exactly one map carry `solo`.
//
// A map opts in with `"solo": { ... }` and a script turns it on by setting `flags.solo_<map id>` before it sends
// the player there. While it is on, the player entity is drawn from `sheet`, the band does not follow, and the
// menu key is closed. Shape:
//
//   "solo": {
//     "sheet": "bajonka_ops",
//     "sheets": [{ "if": "flags.ch04_stash", "sheet": "bajonka_ops_band" }],   // first that holds wins, else `sheet`
//     "start": { "x": 12, "y": 1, "facing": "down", "level": "high" },
//     "stepMs": 120,                                   // a trot: one and a half times the band's walk
//     "high": [[11, 1], [12, 1]],                      // the second walkable strip (the tops of the cabinets)
//     "low": [[9, 5]],                                 // tiles only a ROLL can enter (under the table)
//     "links": [{ "low": [12, 3], "high": [12, 1], "dir": "up" }],  // CLIMB from `low` facing `dir`; DROP back
//     "vaults": [[10, 4]],                             // tiles she can go over (the counter, the sofa's back)
//     "paused": "Management does not pause.",
//     "idle": { "ms": 40000 },                         // FORM, once, slowly, by herself
//     "pull": { "id": "pete", "script": "ch04_not_like_this" },  // FORM beside this entity stops a pixel short
//     "objectives": [
//       { "id": "descend", "done": "ch04_down", "reach": [12, 3] },
//       { "id": "board", "done": "ch04_stash", "face": [13, 3], "anim": "nose_nudge", "script": "ch04_obj_board" },
//       { "id": "mine", "done": "ch04_mineOut", "face": [13, 3], "anim": "paws_extract", "carry": "mine", "script": "..." },
//       { "id": "mine_set", "done": "ch04_mineSet", "face": [10, 3], "needs": "mine", "anim": "set_down", "script": "..." },
//       { "id": "splice", "done": "ch04_spliced", "on": [[11, 4]], "presses": 3, "anim": "splice", "carry": "toy" },
//       { "id": "toy", "done": "ch04_toySet", "on": [[10, 4], [11, 4], [12, 4]], "needs": "toy", "var": "ch04_toyTile" },
//       { "id": "wait", "done": "ch04_armed2", "reach": [9, 5], "script": "ch04_friendly_fire" } ],
//     "watchers": [{ "id": "shannon", "every": [9000, 14000], "tell": 1000, "hold": 2000, "emote": "?",
//                    "cone": { "dir": "right", "range": 9 }, "look": "look_right", "seenVar": "ch04_seen", "first": "ch04_seen_first" }],
//     "throws": { "from": "shannon", "off": "pete", "every": [20000, 26000], "land": [[5, 8], [6, 9]],
//                 "bag": [3, 7], "var": "ch04_treats", "sprite": "obj_treat", "look": "ch04_look_treat" }
//   }
//
// An objective is met by standing where it says (`on`), facing the tile it names (`face`) and pressing confirm
// `presses` times, or just by arriving (`reach`). Meeting it sets `flags[done]`, then runs `script`. `carry` puts
// something in her teeth; while she has it ROLL, VAULT and CLIMB are closed. `needs` is what she has to be carrying.
// `var` records which of the `on` tiles she used. `hint` is the objective in plain words, for the line at the foot
// of the screen that also names the keys. A watcher's `warn` is a tip shown the first time it looks up.
import { TILE, DEPTH, WIDTH, HEIGHT, scaleMs } from '../config.js';
import { COLORS, textStyle } from '../ui/theme.js';
import { audioCall } from './Audio.js';
import { evaluate } from './Conditions.js';
import { DELTA, ensureSheet } from './Entities.js';
import { services } from './services.js';

const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };
const same = (a, x, y) => Array.isArray(a) && a[0] === x && a[1] === y;
const has = (list, x, y) => (list || []).some((t) => same(t, x, y));
const between = (rng, lo, hi) => Math.round(lo + rng() * (hi - lo));

/** The flag a script sets to hand a map to its solo character. */
export const soloFlag = (mapId) => `solo_${mapId}`;

/** True when this map is in solo right now. */
export function soloActive(def, state) {
  return !!(def && def.solo && state && state.flags && state.flags[soloFlag(def.id)]);
}

export class Solo {
  /**
   * @param {Phaser.Scene} scene ExploreScene
   * @param {object} def the map's `solo` record
   */
  constructor(scene, def) {
    this.scene = scene;
    this.def = def;
    this.level = (def.start && def.start.level) || 'low';
    this.carry = null;
    this.busy = false;        // a move is playing
    this.rolling = false;     // in a ROLL: a glance does not see her
    this.sitting = false;     // a glance has her: she is a dog on the floor until it passes
    this.presses = 0;         // confirms into the current objective
    this.form = 0;            // where FORM is: 0..2
    this.lastInput = scene.time.now;
    this.idled = false;
    this.pulled = false;
    this.arrow = null;
    this.strip = null;        // the line at the foot of the screen: the next step in plain words, and the keys
    this.warned = false;      // the first glance comes with a line that says what the yellow is
    this.carried = null;
    this.tints = [];
    this.treat = null;
    this.rnd = Math.random;
    const now = scene.time.now;
    this.watchers = (def.watchers || []).map((w) => ({ def: w, state: 'idle', at: now + between(this.rnd, w.every[0], w.every[1]), saw: false }));
    this.nextThrow = def.throws ? now + between(this.rnd, def.throws.every[0], def.throws.every[1]) : Infinity;
    this.log = [];            // what happened, for the tests: 'roll', 'vault', 'climb', 'drop', 'form', 'click', 'seen', 'obj:<id>'
  }

  get player() { return this.scene.player; }
  get state() { return services.state; }

  // ---- the sheet ---------------------------------------------------------------------------------------------

  /** The sheet she is drawn from right now: the first of `sheets` whose condition holds, else `sheet`. */
  sheet() {
    for (const s of this.def.sheets || []) if (s && s.sheet && (s.if === undefined || evaluate(s.if, this.state))) return s.sheet;
    return this.def.sheet;
  }

  refreshSheet() {
    const want = this.sheet();
    if (this.player && want && this.player.sheet !== want && !this.sitting) this.player.setSheet(want);
  }

  /** An animation of hers by its short name (`roll`), on whichever sheet she is wearing. Null when it is not drawn. */
  animKey(name) {
    const p = this.player;
    if (!p) return null;
    // A move drawn toward or away from the screen (`set_down_up`) wins when she faces that way. The plain name
    // is the side view, which flips with her.
    const facing = p.facing === 'down' || p.facing === 'up' ? [`${name}_${p.facing}`, name] : [name];
    for (const base of [p.texSheet || p.sheet, this.def.sheet]) {
      for (const n of facing) {
        const key = `${base}_${n}`;
        if (this.scene.anims.exists(key)) return key;
      }
    }
    return null;
  }

  /** Play one of her animations if the sheet has it. Resolves when it ends, or after `ms` when it is not drawn. */
  async play(name, ms = 200) {
    const key = this.animKey(name);
    if (!key) { await this.wait(ms); return; }
    await Promise.race([this.player.playAnim(key, { wait: true }), this.wait(Math.max(ms, 1500))]);
  }

  wait(ms) {
    return new Promise((resolve) => this.scene.time.delayedCall(scaleMs(ms), resolve));
  }

  // ---- where she can go --------------------------------------------------------------------------------------

  isHigh(x, y) { return has(this.def.high, x, y); }
  isLow(x, y) { return has(this.def.low, x, y); }

  /** Collision for the solo character: the map's own, with a second strip up high and tiles only a ROLL reaches. */
  blocked(tx, ty) {
    const scene = this.scene;
    if (this.level === 'high') return !this.isHigh(tx, ty);
    if (this.isHigh(tx, ty)) return true;
    for (const e of scene.entities.values()) if (e !== this.player && e.solid && e.occupies(tx, ty)) return true;
    if (this.isLow(tx, ty)) return !(this.rolling || this.isLow(this.player.tileX, this.player.tileY));
    return scene.mapBlocked(tx, ty);
  }

  ahead(n = 1) {
    const [dx, dy] = DELTA[this.player.facing];
    return [this.player.tileX + dx * n, this.player.tileY + dy * n];
  }

  // ---- objectives --------------------------------------------------------------------------------------------

  /** The first objective whose flag is not set yet, or null when they are all done. */
  current() {
    return (this.def.objectives || []).find((o) => !this.state.flags[o.done]) || null;
  }

  /** Where the arrow goes for an objective: the tile it names. */
  markOf(o) {
    if (!o) return null;
    if (o.reach) return o.reach;
    if (o.face) return o.face;
    if (o.on && o.on.length) return o.on[Math.floor(o.on.length / 2)];
    return null;
  }

  /** True when she is where objective `o` wants her. */
  inPlace(o) {
    const p = this.player;
    if (!o || !p) return false;
    if (o.needs && this.carry !== o.needs) return false;
    if (o.reach) return same(o.reach, p.tileX, p.tileY);
    if (o.on) return has(o.on, p.tileX, p.tileY);
    if (o.face) { const [ax, ay] = this.ahead(); return same(o.face, ax, ay); }
    return false;
  }

  /** A later objective at this spot answers with a dull click and nothing else. */
  laterHere() {
    const cur = this.current();
    let past = false;
    for (const o of this.def.objectives || []) {
      if (o === cur) { past = true; continue; }
      if (past && !o.reach && this.inPlace({ ...o, needs: null })) return o;
    }
    return null;
  }

  async complete(o) {
    const p = this.player;
    this.presses = 0;
    this.state.set(`flags.${o.done}`, true);
    if (o.var && o.on) this.state.set(`vars.${o.var}`, Math.max(0, o.on.findIndex((t) => same(t, p.tileX, p.tileY))));
    if (o.needs) this.carry = null;
    if (o.carry !== undefined) this.carry = o.carry;
    this.log.push(`obj:${o.id}`);
    this.refreshSheet();
    if (o.script && this.scene.scripts(o.script)) await this.scene.runner.run(o.script);
    if (this.scene.solo !== this) return; // the script ended the sequence
    this.refreshSheet();
    this.placeArrow();
    p.idlePending = true;
  }

  /** Confirm on the current objective: one press of however many it takes. */
  async press(o) {
    this.busy = true;
    try {
      this.presses += 1;
      const n = o.presses || 1;
      if (o.anim) {
        // A move with several presses holds one frame a press (the splice: strip, strip, twist).
        const key = this.animKey(n > 1 ? `${o.anim}_${this.presses}` : o.anim) || this.animKey(o.anim);
        if (key) await Promise.race([this.player.playAnim(key, { wait: true }), this.wait(900)]);
        else await this.wait(160);
      }
      if (o.sfx) audioCall('sfx', o.sfx[Math.min(this.presses, o.sfx.length) - 1] || o.sfx[0]);
      if (this.presses >= n) await this.complete(o);
    } finally { this.busy = false; }
  }

  // ---- moves -------------------------------------------------------------------------------------------------

  click() {
    this.log.push('click');
    audioCall('sfx', 'deny', { volume: 0.5 });
  }

  /** ROLL: two tiles the way she faces, or one if that is all there is, or until she is under something. Not seen by a glance. */
  async roll() {
    if (this.carry || this.level === 'high') { this.click(); return false; }
    const p = this.player;
    const dir = p.facing;
    this.busy = true; this.rolling = true;
    let moved = 0;
    try {
      for (let i = 0; i < 2; i++) {
        const [ax, ay] = this.ahead();
        if (this.blocked(ax, ay)) break;
        const ok = await p.step(dir, 120, { ghost: true, anim: this.animKey('roll') });
        if (!ok) break;
        moved += 1;
        // A roll that goes under something stays under it: a `low` tile is where she stops, from any side.
        if (this.isLow(p.tileX, p.tileY)) break;
      }
    } finally { this.rolling = false; this.busy = false; }
    if (!moved) { this.click(); return false; }
    this.log.push('roll');
    p.idlePending = true;
    return true;
  }

  /** VAULT: over the one tile ahead (a counter, the back of the sofa) onto the free tile behind it. */
  async vault() {
    const p = this.player;
    const [ax, ay] = this.ahead(1); const [bx, by] = this.ahead(2);
    if (this.level !== 'low' || !has(this.def.vaults, ax, ay)) return false;
    if (this.carry || this.blocked(bx, by)) { this.click(); return true; }
    this.busy = true; this.rolling = false;
    try {
      const key = this.animKey('vault');
      await p.step(p.facing, 150, { ghost: true, anim: key, hop: 6 });
      await p.step(p.facing, 150, { ghost: true, anim: key, hop: 6 });
    } finally { this.busy = false; }
    this.log.push('vault');
    p.idlePending = true;
    return true;
  }

  /** CLIMB up a link from the floor, or DROP down one from the top. */
  async climbOrDrop() {
    const p = this.player;
    for (const l of this.def.links || []) {
      if (this.level === 'low' && same(l.low, p.tileX, p.tileY) && p.facing === l.dir) {
        if (this.carry) { this.click(); return true; }
        this.busy = true;
        try {
          await this.play('climb', 260);
          this.level = 'high';
          p.setTile(l.high[0], l.high[1]);
          p.face(OPPOSITE[l.dir]);
        } finally { this.busy = false; }
        this.log.push('climb');
        return true;
      }
      if (this.level === 'high' && same(l.high, p.tileX, p.tileY) && p.facing === OPPOSITE[l.dir]) {
        this.busy = true;
        try {
          this.level = 'low';
          p.setTile(l.low[0], l.low[1]);
          await this.play('drop', 320); // the three-point landing: head down, then up
        } finally { this.busy = false; }
        this.log.push('drop');
        return true;
      }
    }
    return false;
  }

  /** FORM: a strike, a second strike and a spinning back kick, on three presses. It does nothing. */
  async doForm(slow = false) {
    const p = this.player;
    this.busy = true;
    try {
      this.form = (this.form % 3) + 1;
      const pull = this.def.pull;
      const near = pull ? this.scene.entities.get(pull.id) : null;
      const beside = near && Math.abs(near.tileX - p.tileX) + Math.abs(near.tileY - p.tileY) === 1;
      // Only the last kick turns to him. Facing him, a confirm would look at him instead of striking.
      if (beside && this.form === 3) p.faceToward(near);
      const name = beside && this.form === 3 ? 'form_pull' : `form_${this.form}`;
      const key = this.animKey(name) || this.animKey(`form_${this.form}`);
      audioCall('sfx', 'whoosh', { volume: 0.35 });
      // The press is the kick: a treat in the air goes back now, not when the drawing of the kick ends.
      this.kickTreat();
      if (key) await Promise.race([p.playAnim(key, { wait: true }), this.wait(900)]); else await this.wait(slow ? 400 : 140);
      if (slow) await this.wait(300);
      this.log.push(beside && this.form === 3 ? 'pull' : 'form');
      if (beside && this.form === 3 && !this.pulled && pull.script && this.scene.scripts(pull.script)) {
        this.pulled = true;
        await this.scene.runner.run(pull.script);
      }
    } finally { this.busy = false; }
    p.idlePending = true;
  }

  /** Confirm: whatever she faces, in this order. */
  async confirm() {
    const o = this.current();
    if (o && !o.reach && this.inPlace(o)) return this.press(o);
    if (this.laterHere()) { this.click(); return undefined; }
    if (await this.vault()) return undefined;
    if (await this.climbOrDrop()) return undefined;
    if (this.scene.interact({ only: 'script' })) return undefined;
    return this.doForm();
  }

  // ---- once a frame ------------------------------------------------------------------------------------------

  /** Called by ExploreScene.update in place of its own input handling. `locked` is true while a script has the room. */
  update(time, locked) {
    const p = this.player;
    const input = services.input;
    if (!p) return;
    this.placeArrow();
    this.placeCarry();
    this.placeStrip(locked);
    if (locked) { this.lastInput = time; this.clearTints(); return; }
    this.tickWatchers(time);
    this.tickThrows(time);
    if (this.busy || this.sitting) return;
    if (input.justPressed('menu')) {
      this.lastInput = time;
      if (this.def.paused) this.scene.runner.run([{ say: this.def.paused, who: 'narrator' }], { scriptId: 'solo_paused' });
      return;
    }
    if (p.moving) {
      for (const d of ['up', 'down', 'left', 'right']) if (input.justPressed(d)) this.scene.queuedDir = d;
      return;
    }
    // A move can end on a tile an objective only asks her to reach (the DROP, the ROLL under the table).
    if (input.justPressed('confirm')) { this.lastInput = time; this.idled = false; this.confirm().then(() => this.arrived()); return; }
    if (input.justPressed('cancel')) { this.lastInput = time; this.idled = false; this.roll().then(() => this.arrived()); return; }
    const dir = this.scene.queuedDir || input.heldDirection();
    this.scene.queuedDir = null;
    if (dir) {
      this.lastInput = time; this.idled = false;
      p.step(dir, this.def.stepMs || 120, { ghost: false }).then((ok) => { if (ok) this.arrived(); });
      return;
    }
    // A player who puts the pad down: after a while she runs FORM once, slowly, by herself.
    const idle = this.def.idle;
    if (idle && !this.idled && time - this.lastInput > idle.ms) { this.idled = true; this.log.push('idle'); this.doForm(true); }
  }

  /** A step ended: an objective that only asks her to be somewhere is met. */
  arrived() {
    const o = this.current();
    if (this.scene.solo === this && o && o.reach && this.inPlace(o) && !this.busy) this.press(o);
  }

  // ---- the arrow ---------------------------------------------------------------------------------------------

  placeArrow() {
    const t = this.markOf(this.current());
    if (!t) { if (this.arrow) this.arrow.setVisible(false); return; }
    const scene = this.scene;
    if (!this.arrow) {
      const g = scene.add.graphics().setDepth(DEPTH.OVER + 2);
      g.fillStyle(0x141018, 1); g.fillTriangle(-6, -9, 6, -9, 0, 0);
      g.fillStyle(0xf8d820, 1); g.fillTriangle(-5, -8, 5, -8, 0, -1);
      g.fillStyle(0xf8f8f8, 1); g.fillRect(-2, -7, 2, 2);
      this.arrow = g;
    }
    const bob = Math.floor(scene.time.now / 260) % 2 * 2;
    this.arrow.setVisible(true).setPosition(t[0] * TILE + TILE / 2, t[1] * TILE - 1 - bob);
  }

  /**
   * The line at the foot of the screen: the current objective's `hint` in plain words, and the keys under it. It is
   * the game talking to the player, not anyone in the room. It goes while a line of dialogue or a move is up.
   */
  placeStrip(hidden) {
    const scene = this.scene;
    const o = this.current();
    if (!this.strip) {
      const back = scene.add.rectangle(0, HEIGHT - 22, WIDTH, 22, 0x141018, 0.8).setOrigin(0, 0);
      const next = scene.add.text(6, HEIGHT - 21, '', textStyle(COLORS.yellow));
      const keys = scene.add.text(6, HEIGHT - 11, '', textStyle(COLORS.gray));
      for (const o2 of [back, next, keys]) o2.setScrollFactor(0).setDepth(DEPTH.OVER + 5);
      this.strip = { back, next, keys, text: null };
    }
    const show = !hidden && !!o;
    for (const o2 of [this.strip.back, this.strip.next, this.strip.keys]) o2.setVisible(show);
    if (!show) return;
    const pad = services.input && services.input.lastDevice === 'pad';
    const text = `NEXT: ${o.hint || o.id}`;
    const keys = this.carry ? `${pad ? 'A' : 'Z'} set it down` : `${pad ? 'A' : 'Z'} act   ${pad ? 'B' : 'X'} roll`;
    if (this.strip.text !== text + keys) { this.strip.next.setText(text); this.strip.keys.setText(keys); this.strip.text = text + keys; }
  }

  // ---- what is in her teeth ---------------------------------------------------------------------------------

  /** The thing she carries, drawn at her mouth: a frame of `def.carrySheet` named for it. Behind her head facing up. */
  placeCarry() {
    const p = this.player;
    const sheet = this.def.carrySheet;
    const key = sheet && this.carry ? `${sheet}_${this.carry}` : null;
    if (!p || !key || !this.scene.anims.exists(key) || this.sitting) { if (this.carried) this.carried.setVisible(false); return; }
    if (!this.carried) this.carried = this.scene.add.sprite(0, 0, ensureSheet(this.scene, sheet), 0).setOrigin(0.5, 0.5);
    const at = { down: [0, -5, 1], up: [0, -9, -1], left: [-7, -8, 1], right: [7, -8, 1] }[p.facing] || [0, -5, 1];
    if (!this.carried.anims.isPlaying || this.carried.anims.getName() !== key) this.carried.play(key, true);
    this.carried.setVisible(true).setFlipX(p.facing === 'right').setPosition(Math.round(p.x + at[0]), Math.round(p.y + at[1])).setDepth(p.depth + at[2] * 0.01);
  }

  // ---- watchers ----------------------------------------------------------------------------------------------

  clearTints() {
    for (const t of this.tints) t.destroy();
    this.tints = [];
  }

  tickWatchers(time) {
    const p = this.player;
    for (const w of this.watchers) {
      const d = w.def;
      const who = this.scene.entities.get(d.id);
      if (w.state === 'idle' && time >= w.at) {
        w.state = 'tell'; w.at = time + scaleMs(d.tell || 1000);
        if (who) who.showEmote(d.emote || '?', d.tell || 1000);
        // The first time, the game says what is about to happen: the yellow is where she looks.
        if (!this.warned && d.warn && services.ui && services.ui.toast) { this.warned = true; services.ui.toast(d.warn, 2600, { tip: true }); }
        // She turns her head to the room first, so the yellow that follows comes from her eyes.
        const look = who && d.look && this.scene.anims.exists(`${who.sheet}_${d.look}`) ? `${who.sheet}_${d.look}` : null;
        if (look) who.playAnim(look, { wait: false });
      } else if (w.state === 'tell' && time >= w.at) {
        w.state = 'hold'; w.at = time + scaleMs(d.hold || 2000); w.saw = false;
        w.cone = this.coneOf(d, who);
        for (const [x, y] of w.cone) this.tints.push(this.scene.add.rectangle(x * TILE, y * TILE, TILE, TILE, 0xf8d820, 0.22).setOrigin(0, 0).setDepth(DEPTH.DECO + 0.5));
      } else if (w.state === 'hold') {
        if (!w.saw && !this.rolling && this.level === 'low' && !p.moving && has(w.cone, p.tileX, p.tileY)) { w.saw = true; this.seen(w); }
        if (time >= w.at) {
          w.state = 'idle'; w.at = time + between(this.rnd, d.every[0], d.every[1]);
          this.clearTints();
          w.cone = null;
          if (who && d.look) who.playIdle();
          if (this.sitting) this.stand();
        }
      }
    }
  }

  /**
   * The tiles a glance covers. A list of tiles is used as written. `{ dir, range }` is a wedge from the watcher's
   * tile the way she looks: every tile up to `range` ahead and no further to the side than it is ahead, that she
   * has a clear line to. Walls, counters and the furniture of the map block the line; the tiles under the table
   * (the solo map's `low` strip) are out of sight.
   */
  coneOf(d, who) {
    const c = d.cone;
    if (Array.isArray(c)) return c;
    if (!c || !who) return [];
    const [fx, fy] = DELTA[c.dir] || DELTA.right;
    const ox = who.tileX; const oy = who.tileY;
    const range = c.range || 8;
    const out = [];
    for (let a = 1; a <= range; a++) {
      for (let b = -a; b <= a; b++) {
        const x = ox + fx * a + (fx === 0 ? b : 0);
        const y = oy + fy * a + (fy === 0 ? b : 0);
        if (this.isLow(x, y) || this.scene.mapBlocked(x, y)) continue;
        if (this.clearLine(ox, oy, x, y)) out.push([x, y]);
      }
    }
    return out;
  }

  /** True when nothing solid in the map stands between two tiles (the tiles themselves are not tested). */
  clearLine(x0, y0, x1, y1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2;
    for (let i = 1; i < n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n); const y = Math.round(y0 + ((y1 - y0) * i) / n);
      if ((x === x0 && y === y0) || (x === x1 && y === y1)) continue;
      if (this.scene.mapBlocked(x, y)) return false;
    }
    return true;
  }

  /** A glance landed on her: she is sitting. The objective under way starts over. */
  seen(w) {
    const d = w.def;
    this.sitting = true;
    this.presses = 0;
    this.form = 0;
    this.log.push('seen');
    const n = (Number(this.state.vars[d.seenVar]) || 0) + 1;
    if (d.seenVar) this.state.set(`vars.${d.seenVar}`, n);
    const key = this.animKey('sit_plain');
    if (key) this.player.playAnim(key, { wait: false });
    if (n === 1 && d.first && this.scene.scripts(d.first)) this.scene.runner.run(d.first);
  }

  stand() {
    this.sitting = false;
    if (this.player) { this.refreshSheet(); this.player.idlePending = true; }
  }

  // ---- thrown things (the treats) ----------------------------------------------------------------------------

  tickThrows(time) {
    const th = this.def.throws;
    if (!th || time < this.nextThrow || this.treat || this.watchers.some((w) => w.state !== 'idle')) return;
    this.nextThrow = time + between(this.rnd, th.every[0], th.every[1]);
    const scene = this.scene;
    const from = scene.entities.get(th.from); const off = scene.entities.get(th.off);
    if (!from || !off) return;
    const land = th.land[Math.floor(this.rnd() * th.land.length) % th.land.length];
    const obj = scene.textures.exists(th.sprite) ? scene.add.image(from.x, from.y - 12, th.sprite, 0) : scene.add.rectangle(from.x, from.y - 12, 3, 3, 0xc89060, 1);
    obj.setDepth(DEPTH.OVER + 1);
    const treat = { obj, land, air: false, done: false };
    this.treat = treat;
    this.log.push('throw');
    const arc = (x, y, ms, h, then) => {
      const x0 = obj.x, y0 = obj.y;
      scene.tweens.addCounter({ from: 0, to: 1, duration: scaleMs(ms), onUpdate: (tw) => { const t = tw.getValue(); obj.setPosition(Math.round(x0 + (x - x0) * t), Math.round(y0 + (y - y0) * t - Math.sin(t * Math.PI) * h)); }, onComplete: then });
    };
    arc(off.x, off.y - 16, 420, 14, () => {
      if (treat.done) return;
      audioCall('sfx', 'cursor', { volume: 0.3 });
      treat.air = true;
      arc(land[0] * TILE + TILE / 2, land[1] * TILE + TILE - 3, 900, 22, () => {
        if (treat.done) return;
        treat.air = false; treat.done = true;
        obj.destroy();
        this.treat = null;
        // A treat that lands stays where it landed: something to look at.
        const id = `treat_${land[0]}_${land[1]}`;
        if (!scene.entities.get(id)) scene.spawnEntity({ id, type: 'object', sprite: th.sprite, x: land[0], y: land[1], solid: false, script: th.look || null });
      });
    });
  }

  /** A FORM kick while a treat is in the air within two tiles sends it back to the bag. */
  kickTreat() {
    const t = this.treat; const th = this.def.throws; const p = this.player;
    if (!t || !t.air || t.done || !th) return false;
    if (Math.abs(t.land[0] - p.tileX) + Math.abs(t.land[1] - p.tileY) > 2) return false;
    t.done = true;
    const scene = this.scene;
    for (const tw of scene.tweens.getTweens()) if (tw.targets && tw.targets.includes(t.obj)) tw.stop();
    const x0 = t.obj.x, y0 = t.obj.y;
    const x1 = th.bag[0] * TILE + TILE / 2, y1 = th.bag[1] * TILE + 4;
    audioCall('sfx', 'hit', { volume: 0.5 });
    if (th.var) this.state.set(`vars.${th.var}`, (Number(this.state.vars[th.var]) || 0) + 1);
    this.log.push('treat');
    scene.tweens.addCounter({ from: 0, to: 1, duration: scaleMs(380), onUpdate: (tw) => { const k = tw.getValue(); t.obj.setPosition(Math.round(x0 + (x1 - x0) * k), Math.round(y0 + (y1 - y0) * k - Math.sin(k * Math.PI) * 18)); }, onComplete: () => { t.obj.destroy(); if (this.treat === t) this.treat = null; } });
    return true;
  }

  // ---- lifecycle ---------------------------------------------------------------------------------------------

  destroy() {
    this.clearTints();
    if (this.arrow) { this.arrow.destroy(); this.arrow = null; }
    if (this.strip) { this.strip.back.destroy(); this.strip.next.destroy(); this.strip.keys.destroy(); this.strip = null; }
    if (this.carried) { this.carried.destroy(); this.carried = null; }
    if (this.treat && this.treat.obj && this.treat.obj.active) this.treat.obj.destroy();
    this.treat = null;
  }

  /** What the tests read. */
  debug() {
    const o = this.current();
    return {
      level: this.level, carry: this.carry, busy: this.busy, rolling: this.rolling, sitting: this.sitting, presses: this.presses,
      objective: o ? o.id : null, mark: this.markOf(o), sheet: this.player ? this.player.sheet : null,
      watchers: this.watchers.map((w) => ({ id: w.def.id, state: w.state })), tints: this.tints.length, treat: this.treat ? (this.treat.air ? 'air' : 'thrown') : null,
      arrow: this.arrow && this.arrow.visible ? { x: this.arrow.x, y: this.arrow.y } : null, log: [...this.log],
    };
  }
}

export default Solo;
