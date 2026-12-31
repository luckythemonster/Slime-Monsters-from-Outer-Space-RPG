// EventRunner: interprets event scripts (ARCHITECTURE §5 + DESIGN.md E6–E16). No Phaser import —
// it drives the Explore scene, the UI service and the audio service purely through their public
// interfaces, so tests/data.test.mjs can import `COMMANDS` in Node.
import { ensureCovers, setCover } from './Covers.js';
import { ensurePhotos, takePhoto } from './Photos.js';
import { clauseOf, learnClause, pastDue } from './Terms.js';
import { ensureLyricVars, lyricChoices, lyricOf, writeLyric } from './Lyrics.js';
import { ANSWERED_FLAG, agreementPages, canRead, documentPages } from './Agreement.js';
import { crateView, sawRecords, keepRecord } from './Crates.js';
import { plateFor, writeSetlist } from './Setlist.js';
import { services } from './services.js';
import { evaluate, evaluateWith, contextFor, tokenize } from './Conditions.js';
import { expandVars } from './TextVars.js';
import { runShop } from './Shop.js';
import { firstUnsigned, slotRows } from './SaveSlots.js';
import * as Deadline from './Deadline.js';
import { addPart, canWeld, partName, plug, weldFree } from './Weld.js';
import { benchFlag, fieldStatusVar, fieldSheetVar } from './battle/setup.js';
import { wornBeforeVar } from './Party.js';
import { EMPTIED, applyCollision, isEmptied } from './Collision.js';
import { nextChapterEntry } from './Chapters.js';
import { leaderOf } from './Party.js';
import { boughtIn, branchesOf, jammies, refundBranch } from './Practice.js';
import { SECTION_13_SAVES, SECTION_13_SCRIPT, KNOCK_BACK_STEP_MS, countSave } from './Secrets.js';
import { readMs, wrapWords } from '../ui/theme.js';
import { PARAMS, SAVE_SLOTS, scaleMs } from '../config.js';

/** Every command key the runner understands (data tests validate scripts against this). */
export const COMMANDS = new Set([
  'say', 'choice', 'if', 'set', 'inc', 'give', 'take', 'party', 'move', 'face', 'teleport',
  'spawn', 'despawn', 'sprite', 'anim', 'emote', 'camera', 'wait', 'caption', 'music', 'sfx',
  'battle', 'scene', 'save', 'checkpoint', 'hold', 'shop', 'run', 'label', 'goto', 'end', 'setEntity', 'gameover',
  'insert', 'title', 'card', 'moneyTick', 'word', 'toast', 'practice', 'drop', 'blackout',
  'deadline', 'noise', 'fieldStatus', 'pickup', 'drill', 'refresh', 'commandWindow', 'lean',
  'photo', 'lyric', 'nextChapter', 'crate', 'setlist', 'term', 'newsreel', 'clause', 'weld',
  'read', 'edge', 'songThin', 'dial', 'knock', 'leader', 'passing', 'shortset', 'count', 'rollcall',
]);

/** What the menus say about a benched member unless the script gives a `note` (`{"party": {"bench": id}}`). */
export const BENCH_NOTE = 'With the amp.';
/** The var a benched member's note is kept under. */
export const benchNoteVar = (id) => `benchNote_${id}`;

/** What one line on Bajonka's invoice costs, in dollars. */
const INVOICE = 5;
/** How many times Lucky counts before anything will do (`count`). */
const COUNTS = 3;

const END = Symbol('end');

/** Default clipboard prompt (DESIGN.md "Controls & save"). */
export const SAVE_PROMPT = 'INITIAL HERE?';
/** Clipboard menu geometry: a 240 px window at x 8 holds 8 px pad + 10 px cursor gutter + 26 x 8 px columns (= 234 <= 240). */
export const PROMPT_COLS = 26;
/** Rows on the clipboard at once, the prompt's own included. The rest scroll under the prompt. */
const CLIPBOARD_ROWS = 6;

/** Pick the command key out of a command object. */
export function commandKey(cmd) {
  for (const k of Object.keys(cmd)) if (COMMANDS.has(k)) return k;
  return null;
}

/** Identifier roots the condition evaluator knows (ARCHITECTURE §5.3). */
const EXPR_ROOTS = new Set(['flags', 'vars', 'money', 'chapter', 'map', 'party', 'inventory', 'level', 'true', 'false', 'null']);

/**
 * E7 rule: a `set`/`inc` string value is evaluated as a condition-expression when it tokenizes AND
 * either references a known state path (`flags.x`, `vars.x`, `money`, `party.size`,
 * `inventory.count('x')`, `level('x')`, `true/false/null`) or is pure arithmetic/comparison with
 * no stray words ("3 + 4", "'a' == 'b'"). Every other string stays a plain string
 * ("DRUMMER WANTED - MUST PLAY FAST" is text; "3 + vars.saveCount" is 3 + saveCount).
 * An expression that fails to evaluate keeps the literal string and logs a warning.
 * @param {string} src
 * @returns {boolean}
 */
export function isExpression(src) {
  if (typeof src !== 'string' || src.trim() === '') return false;
  let tokens;
  try { tokens = tokenize(src); } catch { return false; }
  if (!tokens.length) return false;
  const hasOp = tokens.some((t) => t.type === 'op' && t.value !== '.');
  const isRoot = (i) => tokens[i].type === 'id' && EXPR_ROOTS.has(tokens[i].value) && (i === 0 || !(tokens[i - 1].type === 'op' && tokens[i - 1].value === '.'));
  const hasRoot = tokens.some((_, i) => isRoot(i));
  // Identifiers that are neither a known root nor a path segment after "." mean prose, not math.
  const strayId = tokens.some((t, i) => t.type === 'id' && !isRoot(i) && !(i > 0 && tokens[i - 1].type === 'op' && tokens[i - 1].value === '.'));
  return hasRoot || (hasOp && !strayId);
}

/** Resolve a `set` value: expressions evaluate, everything else passes through. */
export function resolveValue(value, state) {
  if (!isExpression(value)) return value;
  try {
    return evaluateWithState(value, state);
  } catch (err) {
    console.warn(`[script] set: "${value}" looked like an expression but failed (${err.message}); kept as text`);
    return value;
  }
}

/** Evaluate an expression to its raw (non-boolean) value (`evaluate` would coerce to boolean). */
function evaluateWithState(expr, state) {
  return evaluateWith(expr, contextFor(state));
}

/**
 * The path string for `{"move": {"to": {"x", "y", "first": "x"|"y"}}}`: one leg along each axis, `first`
 * (default x) before the other, from wherever the entity stands now.
 */
export function pathTo(e, { x = e.tileX, y = e.tileY, first = 'x' } = {}) {
  const dx = x - e.tileX, dy = y - e.tileY;
  const h = (dx > 0 ? 'R' : 'L').repeat(Math.abs(dx));
  const v = (dy > 0 ? 'D' : 'U').repeat(Math.abs(dy));
  return first === 'y' ? v + h : h + v;
}

export class EventRunner {
  /**
   * @param {object} opts
   * @param {Record<string, object[]>} opts.scripts id → command array
   * @param {import('./GameState.js').GameState} opts.state
   * @param {object} opts.explore ExploreScene (ARCHITECTURE §12.3 interface)
   * @param {object} opts.characters characters.json
   * @param {object} [opts.speakers] merged speaker registry (characters + src/data/npcs/*.json)
   * @param {object} [opts.shops] shops.json
   */
  constructor({ scripts, state, explore, characters, speakers, shops }) {
    this.scripts = scripts;
    this.state = state;
    this.explore = explore;
    this.characters = (characters && characters.characters) || {};
    this.speakers = speakers || this.characters;
    this.shops = shops || (services.data && services.data.shops) || {};
    this.depth = 0;
    this.destroyed = false;
    this.at = null;
    /** Where the last dialogue box sat (placeFor). */
    this.place = 'bottom';
  }

  get ui() { return services.ui; }
  get audio() { return services.audio; }
  get running() { return this.depth > 0; }

  /** Stop interpreting (scene shutdown). Pending awaits resolve into no-ops. */
  destroy() { this.destroyed = true; }

  /** Speaker entry (characters.json or src/data/npcs/*.json) for a `who`. */
  speaker(who) {
    if (!who) return null;
    return this.speakers[who] || this.characters[who] || null;
  }

  /**
   * Run a script by id. Locks Explore input for the outermost script and re-evaluates entity
   * conditions when it finishes. Resolves when the script is done (errors are logged, not thrown).
   * @param {string|object[]} id
   * @param {object} [ctx] e.g. { entity } for interactions
   */
  async run(id, ctx = {}) {
    const cmds = Array.isArray(id) ? id : this.scripts[id];
    if (!cmds) throw new Error(`EventRunner: unknown script "${id}"`);
    if (Array.isArray(id)) id = ctx.scriptId || '(inline)';
    this.depth++;
    if (this.depth === 1) this.explore.lockInput(true);
    try {
      await this.execScript(cmds, { ...ctx, scriptId: id });
    } catch (err) {
      console.error(`[script ${id}]`, err);
    } finally {
      this.depth--;
      if (this.depth === 0 && !this.destroyed) {
        this.explore.lockInput(false);
        this.explore.refreshConditions();
        if (typeof this.explore.refreshFollowers === 'function') this.explore.refreshFollowers();
        this.explore.events.emit('scriptend', id);
      }
    }
  }

  /**
   * Execute a command list. Returns END if an {"end"} was hit (propagates out of if/choice), or
   * `{ goto }` when a nested block jumps to a label that belongs to an enclosing list.
   */
  async exec(cmds, ctx) {
    const labels = new Map();
    cmds.forEach((c, i) => { if (c.label !== undefined) labels.set(c.label, i); });
    let guard = 0;
    for (let i = 0; i < cmds.length; i++) {
      if (this.destroyed) return END;
      const cmd = cmds[i];
      const key = commandKey(cmd);
      if (!key) throw new Error(`unknown command ${JSON.stringify(cmd)}`);
      this.at = { script: ctx.scriptId, i, cmd }; // the command it is on: what a stuck scene is waiting for
      let result = key === 'goto' ? { goto: cmd.goto } : await this[`cmd_${key}`](cmd[key], cmd, ctx);
      if (result === END) return END;
      if (result && result.goto !== undefined) {
        if (!labels.has(result.goto)) return result; // label lives in an enclosing list
        if (++guard > 10000) throw new Error('goto: infinite loop');
        i = labels.get(result.goto);
      }
    }
    return undefined;
  }

  /** Run a whole script body (top level): an escaping goto is an error, END is swallowed. */
  async execScript(cmds, ctx) {
    const result = await this.exec(cmds, ctx);
    if (result && result.goto !== undefined) throw new Error(`goto: unknown label "${result.goto}"`);
  }

  // ---- helpers ---------------------------------------------------------------------------------

  /** Resolve a `who` to a live entity ('player' allowed; anybody in the band answers to their member id, in front or behind). */
  entity(who) {
    const id = who === 'player' ? 'player' : who;
    let e = this.explore.entities.get(id);
    if (!e && typeof this.explore.follower === 'function') e = this.explore.follower(id);
    if (!e && id === (leaderOf(this.state) || {}).id) e = this.explore.entities.get('player');
    if (!e) throw new Error(`no entity "${who}" on this map`);
    return e;
  }

  delay(ms) {
    return new Promise((resolve) => this.explore.time.delayedCall(scaleMs(ms), resolve));
  }

  itemName(id) {
    const def = this.state.inventory.def(id);
    return def ? def.name : id;
  }

  text(s) { return expandVars(s, this.state); }

  /** A toast stays up long enough to be read (readMs). */
  async toast(text, opts) {
    const line = this.text(text);
    if (this.ui && typeof this.ui.toast === 'function') await this.ui.toast(line, readMs(line), opts);
  }

  sfx(name, opts) {
    const a = this.audio;
    if (a && typeof a.sfx === 'function') { try { a.sfx(name, opts); } catch (err) { console.warn('[script] sfx failed', err); } }
  }

  // ---- commands --------------------------------------------------------------------------------

  /**
   * {"say": "text", "who": "dad", "portrait": "...", "collapse": true, "shake": true, "window": "ff"}
   * `who` resolves through the speaker registry (characters.json + src/data/npcs/*.json): name tag,
   * default portrait, `window` ("ff" = the FF blue gradient, "caption" = Ryan's square box, "whisper" = the
   * potatoes' jagged green balloon) and `blip` (text_blip pitch). `"small": true` sets the line in small type
   * (a whisper always is; a speaker whose record says `small` always whispers, like PAGE). `"at": "<entity>"` hangs a whisper over that entity's head, wherever the camera is.
   * `{var:…}` is expanded here so wrapping sees the final text.
   */
  async cmd_say(text, cmd) {
    // `"live": true`: a box that types, holds and closes by itself, and takes no key (UIScene.live).
    const opts = this.sayOpts(text, cmd);
    this.state.noteLine(opts.who, opts.text); // Phoenix's count: a line counts when it is shown
    if (cmd.live) await this.ui.live(opts);
    else await this.ui.say(opts);
  }

  /** What the UI needs to show a line. */
  sayOpts(text, cmd) {
    const who = cmd.who || 'narrator';
    const def = this.speaker(who);
    return {
      text: this.text(text),
      who,
      name: cmd.name || (def ? def.name : undefined),
      portrait: cmd.portrait || (def ? def.portrait : undefined),
      window: cmd.window || (def ? def.window : undefined),
      blip: cmd.blip || (def ? def.blip : undefined),
      collapse: !!cmd.collapse,
      shake: !!cmd.shake,
      small: !!(cmd.small ?? (def ? def.small : false)),
      at: cmd.at ? this.anchorOf(cmd.at) : undefined,
      place: cmd.live ? 'bottom' : cmd.box || this.placeFor(who),
    };
  }

  /**
   * Which end of the screen the dialogue box goes to: the lower one, unless it would hide whoever is talking (or the
   * player, or the band) and the upper one would hide less. It stays where it is until the other end is clearly better,
   * so a conversation does not jump about. A map listening to the room keeps its letters at the top, so the box
   * stays low there. `"box": "top"` or `"bottom"` on a say decides by hand.
   */
  placeFor(who) {
    const ex = this.explore;
    const cam = ex && ex.cameras && ex.cameras.main;
    if (!cam || !ex.entities || (ex.noiseRec && ex.noiseRec())) return (this.place = 'bottom');
    if (!this.castInView(who, cam).length) return (this.place = 'bottom'); // nobody on screen to keep clear of
    const top = this.boxCost(who, cam, 8, 84);
    const bottom = this.boxCost(who, cam, 140, 216);
    const now = this.place || 'bottom';
    const [here, there] = now === 'top' ? [top, bottom] : [bottom, top];
    if (there + 1 <= here) this.place = now === 'top' ? 'bottom' : 'top';
    else this.place = now;
    return this.place;
  }

  /** The speaker (3), the player (2) and the band (1) that the camera can see: `[{ foot, h, weight }]` in screen rows. */
  castInView(who, cam) {
    const ex = this.explore;
    const seen = new Map();
    const add = (e, weight) => { if (e && e.visible !== false && e.alpha !== 0) seen.set(e, Math.max(seen.get(e) || 0, weight)); };
    const talks = (e) => !!e && (e.id === who || e.memberId === who || e.sheet === who || String(e.sheet).startsWith(`${who}_`));
    add(ex.entities.get('player'), 2);
    for (const f of ex.followers || []) add(f, 1);
    for (const e of ex.entities.values()) if (talks(e)) add(e, 3);
    const cast = [];
    for (const [e, weight] of seen) {
      const h = e.displayHeight || 16;
      const foot = e.y - cam.scrollY;
      const x = e.x - cam.scrollX;
      if (x >= 0 && x <= cam.width && foot > 0 && foot - h < cam.height) cast.push({ foot, h, weight });
    }
    return cast;
  }

  /** How much of the cast a box between two screen rows hides: the speaker counts 3, the player 2, a bandmate 1. */
  boxCost(who, cam, y0, y1) {
    return this.castInView(who, cam).reduce((sum, { foot, h, weight }) => sum + (weight * Math.max(0, Math.min(foot, y1) - Math.max(foot - h, y0))) / h, 0);
  }

  /** The top-centre of an entity's sprite in screen pixels (`{ x, y, h }`), or undefined when it is not on the map. */
  anchorOf(who) {
    const ex = this.explore;
    let e = ex.entities.get(who === 'player' ? 'player' : who);
    if (!e && typeof ex.follower === 'function') e = ex.follower(who);
    const cam = ex.cameras && ex.cameras.main;
    if (!e || !cam) return undefined;
    const h = e.displayHeight || 16;
    return { x: Math.round(e.x - cam.scrollX), y: Math.round(e.y - h - cam.scrollY), h };
  }

  /**
   * {"choice": [{"text", "then", "disabled": true, "hint": "...", "if": "<condition>"}]}. A `disabled` option is drawn
   * gray and cannot be chosen; its `hint` shows under the menu ([Read it], on the clipboard). A `gray`
   * one cannot be chosen either, but the cursor stops on it, so its hint is read. An option whose `if` is false is left out. `"loud": n` is what the option costs in letters while the room is listening (engine/Noise.js):
   * the price is drawn beside it, and the letters light before its `then` runs.
   */
  async cmd_choice(all, cmd, ctx) {
    const options = all.filter((o) => o.if === undefined || evaluate(o.if, this.state));
    const listening = typeof this.explore.noiseRec === 'function' && !!this.explore.noiseRec();
    const rich = options.some((o) => o.disabled || o.gray || o.hint || (listening && o.loud));
    const rows = options.map((o) => (rich ? { label: this.text(o.text), disabled: !!o.disabled, gray: !!o.gray, hint: o.hint ? this.text(o.hint) : undefined, loud: listening ? o.loud : undefined } : this.text(o.text)));
    const idx = await this.ui.choice(rows, { cancelIndex: cmd.cancelIndex ?? -1 });
    const opt = options[idx];
    if (opt && opt.loud && listening) await this.explore.loudAct(opt.loud);
    if (opt && opt.then) return this.exec(opt.then, ctx);
    return undefined;
  }

  async cmd_if(cond, cmd, ctx) {
    const branch = evaluate(cond, this.state) ? cmd.then : cmd.else;
    if (branch) return this.exec(branch, ctx);
    return undefined;
  }

  /** {"set": {"vars.contractPages": "3 + vars.saveCount"}} — strings that look like expressions evaluate (E7). */
  cmd_set(assignments) {
    for (const [path, value] of Object.entries(assignments)) this.state.set(path, resolveValue(value, this.state));
  }

  cmd_inc(assignments) {
    for (const [path, by] of Object.entries(assignments)) this.state.inc(path, Number(resolveValue(by, this.state)) || 1);
  }

  /** {"give": {"item"|"money", "qty", "toast", "tip"}}: `tip` is a help line shown after the toast, in beige. */
  async cmd_give(arg) {
    // Forced WEAR: `equip: ["lucky", "phoenix", "diego"]` puts one on each of them (the turtlenecks, CS3-22). What
    // each was wearing goes in the bag, and is remembered so a `take ... from` can put it back on.
    if (arg.item && Array.isArray(arg.equip)) {
      const eq = this.state.party.equipment[arg.item];
      for (const id of arg.equip) {
        if (!eq || !this.state.party.has(id)) continue;
        const prev = this.state.party.equip(id, arg.item);
        this.state.vars[wornBeforeVar(id, eq.slot)] = prev || '';
        if (prev) this.state.inventory.add(prev, 1);
      }
      if (arg.toast !== false) await this.toast(arg.toast || `${this.itemName(arg.item)} on.`);
      if (arg.tip) await this.toast(arg.tip, { tip: true });
      return;
    }
    if (arg.item) {
      const qty = arg.qty || 1;
      // `equip: "<member>"` puts the piece straight on (what it replaces goes in the bag); otherwise the bag.
      const wearer = arg.equip && this.state.party.has(arg.equip) && this.state.party.equipment[arg.item] ? arg.equip : null;
      if (wearer) {
        const prev = this.state.party.equip(wearer, arg.item);
        if (prev) this.state.inventory.add(prev, 1);
        if (qty > 1) this.state.inventory.add(arg.item, qty - 1);
      } else this.state.inventory.add(arg.item, qty);
      await this.toast(arg.toast || `Got ${this.itemName(arg.item)}${qty > 1 ? ` x${qty}` : ''}!`);
      if (arg.tip) await this.toast(arg.tip, { tip: true });
    }
    if (arg.money) {
      this.state.addMoney(arg.money, arg.label || 'FOUND'); // `label`: the line it goes under on the ledger
      await this.toast(arg.toast || `Got $${arg.money}!`);
    }
    // {"give": {"scrap": 4, "part": "diode"}}: SCRAP and pedal parts (engine/Weld.js). Neither is ever bought.
    if (arg.scrap || arg.part) {
      const got = [];
      if (arg.scrap) { this.state.scrap = (this.state.scrap || 0) + arg.scrap; got.push(`${arg.scrap} SCRAP`); }
      for (const [id, n] of Object.entries(typeof arg.part === 'string' ? { [arg.part]: 1 } : arg.part || {})) {
        addPart(this.state, id, n);
        got.push(`${partName(services.data, id)}${n > 1 ? ` x${n}` : ''}`);
      }
      if (arg.toast !== false) await this.toast(arg.toast || `Got ${got.join(', ')}.`);
    }
    // {"give": {"chops": 1, "who": ["lucky", "phoenix", "diego"]}}: skill points (docs/PROGRESSION.md), to members in the band.
    // The count may be an expression: Sticky joins with one for every level from 9 ("level('lucky') - 8").
    if (arg.chops) {
      const n = Math.max(0, Math.round(Number(resolveValue(arg.chops, this.state))) || 0);
      for (const id of [].concat(arg.who || [])) { const m = this.state.party.get(id); if (m) m.chops = (m.chops || 0) + n; }
      if (n > 0 && arg.toast !== false) await this.toast(arg.toast || `JAMMY +${n}.`);
    }
    // {"give": {"node": "puddle", "who": "lucky"}}: a story node, learned without a chop and without a toast.
    if (arg.node) for (const id of [].concat(arg.who || [])) {
      const m = this.state.party.get(id);
      if (m && !(m.nodes = m.nodes || []).includes(arg.node)) m.nodes.push(arg.node);
    }
    // {"give": {"word": "squelch"}}: a NOISE word collected from a set piece (GameState.words).
    if (arg.word && !this.state.words.includes(arg.word)) {
      this.state.words.push(arg.word);
      await this.toast(arg.toast || `New NOISE word: ${String(arg.word).toUpperCase()}.`);
      if (arg.tip) await this.toast(arg.tip, { tip: true });
    }
  }

  async cmd_take(arg) {
    // {"take": {"collision": true}}: what Planet Minnesota kept (engine/Collision.js). Once, in the dark, and nothing says so.
    if (arg.collision) { applyCollision(this.state); return; }
    // `from: "lucky"`: off the member (the turtleneck at the curtain). What they wore before goes back on, out of the bag.
    if (arg.item && arg.from) {
      const party = this.state.party;
      const eq = party.equipment[arg.item];
      const m = party.get(arg.from);
      if (eq && m && m.equip[eq.slot] === arg.item) {
        const key = wornBeforeVar(arg.from, eq.slot);
        const before = this.state.vars[key];
        m.equip[eq.slot] = null;
        if (before && this.state.inventory.count(before) > 0) { this.state.inventory.remove(before, 1); party.equip(arg.from, before); }
        delete this.state.vars[key];
      }
      return;
    }
    if (arg.item) this.state.inventory.remove(arg.item, arg.qty || 1);
    if (arg.money) this.state.addMoney(-arg.money, arg.label || 'PAID');
    if (arg.scrap) this.state.scrap = Math.max(0, (this.state.scrap || 0) - arg.scrap); // the deposit at the glass (CH09), and nothing else
  }

  /**
   * {"party": {"add": "diego", "levelFrom": "lucky", "toast": "..."}}: `levelFrom` joins at that member's level and XP.
   * {"party": {"bench": "sticky", "note": "With the amp."}} benches a member: in the band, earning XP, listed in the
   * menus with the note, not on stage and not in the line. {"party": {"field": "sticky"}} puts them back.
   */
  async cmd_party(arg) {
    if (arg.bench) {
      this.state.set(`flags.${benchFlag(arg.bench)}`, true);
      this.state.vars[benchNoteVar(arg.bench)] = this.text(arg.note || BENCH_NOTE);
    }
    if (arg.field) {
      this.state.set(`flags.${benchFlag(arg.field)}`, false);
      delete this.state.vars[benchNoteVar(arg.field)];
    }
    if (arg.add) {
      const was = this.state.party.has(arg.add);
      const m = this.state.party.add(arg.add);
      const def = this.characters[arg.add];
      if (!was) {
        const src = arg.levelFrom ? this.state.party.get(arg.levelFrom) : null;
        if (src && m) {
          m.level = src.level; m.xp = src.xp;
          const st = this.state.party.stats(m.id);
          m.hp = st.maxHp; m.amp = st.maxAmp;
        }
        await this.toast(arg.toast || `${def ? def.name : arg.add} joined the band!`);
        if (def && def.onJoin && this.scripts[def.onJoin]) await this.run(def.onJoin);
      }
    }
    if (arg.remove) this.state.party.remove(arg.remove);
    // `heal: true` is a full rest; a fraction (`heal: 0.2`) gives each member that share of their max HP and AMP back.
    if (typeof arg.heal === 'number' && arg.heal < 1) {
      for (const m of this.state.party.members) {
        if (m.hp <= 0) continue;
        const st = this.state.party.stats(m.id);
        this.state.party.heal(m.id, { hp: Math.round(st.maxHp * arg.heal), amp: Math.round(st.maxAmp * arg.heal) });
      }
    } else if (arg.heal) this.state.party.healAll();
    if (typeof this.explore.refreshFollowers === 'function') this.explore.refreshFollowers();
  }

  /**
   * {"move": {"who": "phoenix", "path": "LLUU", "wait": true, "speed": "walk|run", "collide": false}}
   * `"to": {"x", "y", "first": "y"}` instead of `path` walks to a tile from wherever the entity stands (pathTo).
   * Scripted moves ignore collision by default (choreography must be deterministic); `collide: true`
   * opts back in. Large objects (E15) slide the same way.
   */
  async cmd_move(arg) {
    const e = this.entity(arg.who || 'player');
    // `"band": true` on the player: the followers trail the walk as they do when the player steps by hand.
    const band = !!arg.band && e === this.explore.player;
    if (band) e.trailBand = true;
    const p = e.walkPath(arg.to ? pathTo(e, arg.to) : arg.path, { speed: arg.speed || 'walk', ghost: arg.collide !== true });
    if (band) p.finally(() => { e.trailBand = false; });
    if (arg.wait !== false) await p;
  }

  /**
   * {"drop": {"who": "player", "sheet": "lucky_fall", "anim": "lucky_fall_glide_shades", "from": 176, "ms": 600, "shadow": true}}
   * Fall onto the entity's own tile from `from` px above, optionally swapping sheet/animation for the fall.
   */
  async cmd_drop(arg) {
    const e = this.entity(arg.who || 'player');
    if (arg.sheet) e.setSheet(arg.sheet);
    if (arg.anim) e.playAnim(arg.anim, { wait: false });
    const p = e.drop({ from: arg.from, ms: arg.ms, shadow: arg.shadow !== false });
    if (arg.wait !== false) await p;
  }

  /**
   * {"face": {"who", "dir"}} / {"toward": id} / {"away": id}. `"who": "$self"` is the entity whose script this is
   * (a save point's own save); with no such entity the command goes by.
   */
  cmd_face(arg, cmd, ctx) {
    if (arg.who === '$self' && !(ctx && ctx.entity)) return;
    const e = arg.who === '$self' ? ctx.entity : this.entity(arg.who || 'player');
    if (arg.toward) e.faceToward(this.entity(arg.toward));
    else if (arg.away) {
      // Turn the back on someone: face toward them, then the opposite way.
      e.faceToward(this.entity(arg.away));
      e.face({ up: 'down', down: 'up', left: 'right', right: 'left' }[e.facing] || e.facing);
    } else if (arg.dir) e.face(arg.dir);
  }

  /** {"teleport": {"map", "x", "y", "facing", "fade": false}} */
  async cmd_teleport(arg) {
    await this.explore.changeMap(arg.map, arg.x, arg.y, arg.facing, { fade: arg.fade !== false });
  }

  /** {"spawn": {"id", "sprite", "x", "y", "facing", "type": "npc|object", "w", "footprint", "solid"}} */
  cmd_spawn(def, cmd, ctx) {
    // `"beside": "$self"` (or an entity id): on a free tile next to that entity, not the one the player is on. A
    // script that runs at any save point cannot name a tile (`secret_section13`).
    if (def.beside !== undefined) {
      const { beside, ...rest } = def;
      const anchor = beside === '$self' ? ((ctx && ctx.entity) || this.entity('player')) : this.entity(beside);
      const spot = this.freeBeside(anchor);
      if (!spot) return;
      this.explore.spawnEntity({ type: 'npc', behavior: 'idle', ...rest, x: spot.x, y: spot.y });
      return;
    }
    this.explore.spawnEntity({ type: 'npc', behavior: 'idle', ...def });
  }

  /** A free tile next to an entity: beside it first (right, then left), then below, then above. Null when it is boxed in. */
  freeBeside(e) {
    const p = this.explore.player;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = e.tileX + dx, y = e.tileY + dy;
      if (p && p.tileX === x && p.tileY === y) continue;
      if ((this.explore.followers || []).some((f) => f.tileX === x && f.tileY === y)) continue;
      if (typeof this.explore.isBlocked === 'function' && this.explore.isBlocked(x, y, null)) continue;
      return { x, y };
    }
    return null;
  }

  cmd_despawn(id) { this.explore.despawnEntity(id); }

  /**
   * {"lean": "turn"}: the low note now, mid-scene. Dust, two seconds, and the floor turns round (engine/Lean.js).
   * {"lean": "settle"}: something has just come loose, and it goes to the bottom of the floor as it is.
   */
  async cmd_lean(arg) {
    const lean = this.explore.lean;
    if (arg === 'turn' && lean) await lean.note();
    if (arg === 'settle' && lean) await lean.settle();
  }

  /** {"refresh": true}: re-evaluate the map's entity conditions now, mid-script (behind a fade, as a rule). */
  cmd_refresh() { this.explore.refreshConditions(); }

  /** {"sprite": {"who", "sheet", "wipe": 5, "ms": 900}}: `wipe` brings the new sheet up from the feet, in that many steps. */
  async cmd_sprite(arg) {
    const e = this.entity(arg.who);
    if (arg.wipe) await e.wipeSheet(arg.sheet || arg.sprite, { steps: arg.wipe, ms: arg.ms });
    else e.setSheet(arg.sheet || arg.sprite);
  }

  async cmd_anim(arg) {
    // A short name (`gear_up`) is an animation of whatever sheet the entity is drawn from right now. Solo's player
    // changes sheets mid-scene (the headband), so her scripts name the move, not the sheet.
    const e = this.entity(arg.who);
    let key = arg.key;
    if (!this.explore.anims.exists(key)) {
      const own = [e.texSheet, e.sheet].filter(Boolean).map((sh) => `${sh}_${arg.key}`).find((k) => this.explore.anims.exists(k));
      if (own) key = own;
    }
    const p = e.playAnim(key, { wait: arg.wait !== false });
    if (arg.wait !== false) await p;
  }

  async cmd_emote(arg) {
    await this.entity(arg.who || 'player').showEmote(arg.type || '!', arg.ms);
  }

  async cmd_camera(arg) { await this.explore.camera(arg); }

  async cmd_wait(ms) { await this.delay(Number(ms) || 0); }

  /**
   * {"blackout": {"ms": 300, "hold": 400, "refresh": true}, "then": [ … ]}: the lights go out, the `then`
   * block runs on a black screen (dialogue boxes still show), the screen holds, and the lights come up on
   * the result. How Bajonka acts in a room: nobody sees her do it (docs/STORY_BIBLE.md, voice rules).
   * `refresh` re-evaluates the map's entity conditions in the dark, so a save point that moved appears
   * there before the lights come up rather than after the script ends.
   */
  async cmd_blackout(arg, cmd, ctx) {
    const opts = arg && typeof arg === 'object' ? arg : {};
    const ms = opts.ms ?? 300;
    await this.explore.camera({ fade: 'out', ms });
    let result;
    try {
      result = await this.exec(Array.isArray(cmd.then) ? cmd.then : [], ctx);
    } finally {
      if (!this.destroyed) {
        if (opts.refresh) this.explore.refreshConditions();
        await this.delay(opts.hold ?? 400);
        await this.explore.camera({ fade: 'in', ms });
      }
    }
    return result;
  }

  /**
   * {"photo": 3}: the band photo at the end of Chapter 3 (engine/Photos.js). The screen goes black, a shutter
   * clicks, the print is up for `ms` (2200), and the picture that was there comes back. It is kept in the save.
   */
  async cmd_photo(arg, cmd) {
    const n = Number(arg && typeof arg === 'object' ? arg.chapter : arg);
    const data = services.data || {};
    ensurePhotos(this.state, data);
    const photo = takePhoto(this.state, data, n);
    if (!photo || typeof this.ui.photo !== 'function') return;
    await this.ui.photo(photo, cmd.ms || (PARAMS.fast ? 100 : 2200)); // a script's own `ms` holds under ?fast=1 too
  }

  /**
   * {"lyric": 2}: the chapter's quiet moment. The notebook opens on the chapter's three lines and Lucky writes one
   * (engine/Lyrics.js). Nobody says anything about it. A chapter that already has its line, or has no lines yet,
   * goes by.
   */
  async cmd_lyric(arg) {
    const n = Number(arg && typeof arg === 'object' ? arg.chapter : arg);
    const data = services.data || {};
    ensureLyricVars(this.state);
    const lines = lyricChoices(data, n);
    if (!lines.length || lyricOf(this.state, data, n) || typeof this.ui.lyricWrite !== 'function') return;
    const index = await this.ui.lyricWrite(n, lines, (data.lyrics && data.lyrics.title) || 'LYRICS');
    if (index >= 0) writeLyric(this.state, data, n, index);
  }

  /**
   * {"crate": "ch1"}: a record bin (engine/Crates.js, ui/CrateBin.js). The player flips through it. Taking the one
   * record worth having gives what it is worth and takes it out of the bin.
   */
  async cmd_crate(arg) {
    const id = String(arg && typeof arg === 'object' ? arg.bin : arg);
    const data = services.data || {};
    const bin = crateView(this.state, data, id);
    if (!bin || !bin.records.length || typeof this.ui.crate !== 'function') return;
    const out = await this.ui.crate(bin);
    if (!out) return;
    sawRecords(this.state, data, id, out.seen);
    const got = out.take ? keepRecord(this.state, data, id, out.take) : null;
    if (got && got.item) await this.exec([{ give: { item: got.item, toast: got.toast } }], {});
  }

  /**
   * {"term": "void_where"}: Lucky has read a clause, and it is in the bank (engine/Terms.js). {"term": "pastDue"} is
   * every clause the band's own citations hold, at once. A clause that is already there goes by. `"toast": false`
   * says nothing, for a scene that has just said it out loud.
   */
  async cmd_term(arg) {
    const data = services.data || {};
    const id = String(arg && typeof arg === 'object' ? arg.id : arg);
    const got = (id === 'pastDue' ? pastDue(this.state, data) : [id]).filter((c) => learnClause(this.state.vars, data, c));
    const line = arg && typeof arg === 'object' ? arg.toast : undefined;
    if (!got.length || line === false) return;
    if (id === 'pastDue') { await this.toast(line || `PAST DUE. ${got.length === 1 ? 'One clause' : `${got.length} clauses`} from things that were already yours.`); return; }
    const c = clauseOf(data, id);
    await this.toast(line || `TERMS: ${c.text}`);
  }

  /**
   * {"weld": true} opens the forge page (ui/WeldPage.js). {"weld": {"guided": ["transistor", "transistor", "pot"], "to":
   * "phoenix"}} is the first pedal: those parts and no others, the last press on Sticky's hammer, and it goes on that
   * member's board. `flags.ch07_cleanJoint` is whether the press was on the beat.
   */
  async cmd_weld(arg) {
    if (typeof this.ui.weld !== 'function') return;
    const opts = arg && typeof arg === 'object' ? arg : {};
    // On the house: whatever that member is holding goes up a mark, with nothing taken for it.
    if (opts.mark) {
      const piece = weldFree(this.state, this.state.party.equipment, opts.mark);
      if (piece) await this.toast(`${this.state.party.equipment[piece].name}. Mark ${'I'.repeat(this.state.party.equipment[piece].weld.mark)}.`);
      return;
    }
    const made = await this.ui.weld({ guided: opts.guided || null });
    if (!made) return;
    this.state.set('flags.ch07_cleanJoint', made.clean);
    this.state.vars.circuits = { ...(this.state.vars.circuits || {}), [made.circuit]: true };
    if (opts.to) plug(this.state, opts.to, 0, made.id);
  }

  /**
   * {"clause": {"id": "void_where", "x": 24, "y": 15, "hit": "drone_a"}}: a clause said on the open map, not into a gap.
   * It leaves the player's mouth a letter at a time, swings round into `hit` if there is one, and lands with its
   * middle on the tile. The map's `"lying"` list keeps it there (ExploreScene.refreshWords).
   */
  async cmd_clause(arg) { await this.explore.showClause(arg); }

  /** {"leader": "diego"}: that member walks in front from here on. {"leader": null} puts the first one back. */
  cmd_leader(id) { this.explore.setLeader(typeof id === 'string' ? id : null); }

  /** {"passing": {"sprite": "obj_garage", "ms": 7000}}: something goes by, a long way up, going north. Nobody can touch it. */
  async cmd_passing(arg) { if (this.explore.slow) await this.explore.slow.pass(arg); }

  /**
   * The newsreel (ui/Newsreel.js): the game's own maps in gray, with grain on them and cards between.
   *   {"newsreel": "start"}                                       the film runs; the map it is on goes gray
   *   {"newsreel": {"card": "THEY RODE FREE!", "ms": 1400}}       a card, up until the next card or shot
   *   {"newsreel": {"shot": "rail_car", "at": [12, 7], "to": [18, 7], "ms": 2200}}   footage: a shipped map, nobody
   *                                                               plays in it, the camera going from `at` to `to`;
   *                                                               `without` takes entities out of the picture, `with`
   *                                                               puts some in (spawn records)
   *   {"newsreel": "burn"}                                        the film burns through: white, then black, and it is over
   * Footage loads a map without entering it: no hooks, no song, and nothing on it is marked as visited.
   */
  async cmd_newsreel(arg) {
    if (arg === 'start') { this.explore.reel(true); this.ui.newsreel?.(true); return; }
    if (arg === 'burn') {
      if (typeof this.ui.fade === 'function') await this.ui.fade('out', scaleMs(500), 0xffffff);
      this.ui.newsreel?.(false);
      await this.explore.camera({ fade: 'out', ms: 10 });
      this.explore.reel(false);
      if (typeof this.ui.fade === 'function') await this.ui.fade('in', scaleMs(700));
      return;
    }
    const film = this.ui.newsreel?.(true);
    if (arg.card !== undefined) {
      if (film) film.card(this.text(arg.card));
      await this.delay(arg.ms ?? 1400);
      return;
    }
    if (arg.shot) {
      const done = this.explore.footage(arg);
      if (film) film.card(null);
      await done;
    }
  }

  /**
   * A clipboard is read (engine/Agreement.js, src/data/agreement.json).
   *   {"read": "agreement"}                       the band agreement, the way READ on the save prompt opens it
   *   {"read": {"doc": "committee", "from": 1, "to": 4, "stage": {"2": "<script>"}}}   pages of a document, in the bottom half
   *                                               of the screen. `stage` runs a script the first time a page is turned to: what
   *                                               the room does behind it (nobody can speak over a page)
   *   {"read": "hide"} / {"read": "show"}         the page that is being talked about leaves the picture, and comes back
   *                                               saying what the save says now
   */
  async cmd_read(arg, cmd, ctx) {
    const { ui } = this;
    if (typeof ui.agreement !== 'function') return;
    if (arg === 'hide') { ui.agreementShow(false); return; }
    if (arg === 'show') { ui.agreementRedraw(agreementPages(this.state, services.data)); return; }
    if (arg === 'agreement') { await this.readAgreement(ctx); return; }
    const pages = documentPages(services.data, arg.doc, arg.from, arg.to);
    let behind = Promise.resolve();
    const onPage = (no) => {
      const id = (arg.stage || {})[no];
      if (id) behind = behind.then(() => this.execScript(this.scripts[id], { ...ctx, scriptId: id }));
    };
    await ui.agreement(pages, { doc: arg.doc, onPage });
    await behind;
  }

  /** The band agreement. The first time the last page is turned to, Lucky has something to say about it (`ch07_rider`). */
  async readAgreement(ctx) {
    const { state, ui } = this;
    let at = 0;
    for (;;) {
      const pages = agreementPages(state, services.data);
      const out = await ui.agreement(pages, { at, stopAt: state.flags[ANSWERED_FLAG] ? -1 : pages.length - 1 });
      if (!out || !out.held) return;
      await this.execScript(this.scripts.ch07_rider, { ...ctx, scriptId: 'ch07_rider' });
      ui.agreementDrop();
      if (!state.flags[ANSWERED_FLAG]) return;
      at = pages.length - 1;
    }
  }

  /** {"edge": "#e8c890"}: a thin line of color around the screen. {"edge": null} lets it fade. */
  cmd_edge(color) { if (typeof this.ui.edge === 'function') this.ui.edge(color); }

  /** {"songThin": 2}: the playing song gives up that many of its voices (its `thin` list); 0 is all of them. */
  cmd_songThin(n) { if (this.audio && typeof this.audio.setMusicThin === 'function') this.audio.setMusicThin(Number(n) || 0); }

  /** {"setlist": "ch02_monsters"}: the paper plate before a gig. The order goes in `vars.setlist.<encounter>` (engine/Setlist.js). */
  async cmd_setlist(arg) {
    const gig = String(arg && typeof arg === 'object' ? arg.gig : arg);
    const data = services.data || {};
    const plate = plateFor(data, gig);
    if (!plate) return;
    const order = typeof this.ui.setlist === 'function' ? await this.ui.setlist(plate) : null;
    writeSetlist(this.state, data, gig, order);
  }

  /**
   * {"dial": {"label": "FORM NUMBER", "wheels": 4, "set": "alnum", "to": "vars.dial"}}: a row of wheels (ui/Dial.js).
   * `set` is `digits`, `letters` (A to Z and a blank) or `alnum` (digits, letters and a dash). What the wheels spell
   * goes in `to`, and null when the player leaves it alone. Nothing on the dial says what it wants.
   */
  async cmd_dial(arg) {
    const opts = arg && typeof arg === 'object' ? arg : {};
    const to = opts.to || 'vars.dial';
    const out = typeof this.ui.dial === 'function' ? await this.ui.dial({ label: opts.label ? this.text(opts.label) : '', wheels: opts.wheels, set: opts.set }) : null;
    this.state.set(to, out === undefined ? null : out);
  }

  /**
   * {"knock": {"steps": 13, "want": [1, 4, 7, 10, 12], "to": "vars.knock"}}: a bar of plain steps, knocked with
   * confirm (ui/KnockWindow.js). `to` gets true when one bar's knocks fell on `want` and nowhere else, false for any
   * other knocking, and null when nobody knocked.
   */
  async cmd_knock(arg) {
    const opts = arg && typeof arg === 'object' ? arg : {};
    // {"knock": {"steps": 13, "play": [1, 4, 7, 10, 12]}}: nobody is asked. The steps are knocked back, at twice the pace.
    if (Array.isArray(opts.play)) {
      let prev = 1;
      for (const step of [...opts.play].map(Number).sort((a, b) => a - b)) {
        await this.delay((step - prev) * KNOCK_BACK_STEP_MS);
        prev = step;
        this.sfx(opts.sfx || 'door');
      }
      await this.delay(KNOCK_BACK_STEP_MS * 2);
      return;
    }
    const to = opts.to || 'vars.knock';
    const out = typeof this.ui.knock === 'function' ? await this.ui.knock({ steps: opts.steps, want: opts.want, sfx: opts.sfx }) : null;
    this.state.set(to, out === undefined ? null : out);
  }

  /**
   * {"shortset": {"presses": 3, "beatMs": 520, "cue": "heads", "line": "Press Z when the heads dip.", "to": "vars.x"}}:
   * a few presses on the beat with no fight round them (ui/ShortSet.js). `to` gets how many were on. It cannot be failed.
   */
  async cmd_shortset(arg) {
    const opts = arg && typeof arg === 'object' ? arg : {};
    const n = typeof this.ui.shortSet === 'function' ? await this.ui.shortSet({ ...opts, line: this.text(opts.line || '') }) : 0;
    if (opts.to) this.state.set(opts.to, n);
  }

  /**
   * {"count": {"beatMs": 480, "tip": "Press Z on FOUR.", "line": "One, two, three, four!", "miss": [ … ], "to": "vars.x"}}:
   * Lucky counts, and the player has the four (ui/CountIn.js). A miss runs `miss`, the tip says which way it went, and
   * Lucky counts again. On the third count anything after three will do. `to` gets how many counts it took.
   */
  async cmd_count(arg, cmd, ctx) {
    const o = arg && typeof arg === 'object' ? arg : {};
    const tip = this.text(o.tip || '');
    let said = tip;
    let n = 0;
    while (typeof this.ui.countIn === 'function') {
      n += 1;
      const r = await this.ui.countIn({ beatMs: o.beatMs, line: this.text(o.line || ''), tip: said, loose: n >= COUNTS });
      if (r === 'on') break;
      said = `${r === 'early' ? 'Too early.' : 'Too late.'} ${tip}`;
      if (Array.isArray(o.miss)) await this.exec(o.miss, ctx);
    }
    if (o.to) this.state.set(o.to, n);
  }

  /**
   * {"rollcall": {"tip": "Press Z to try one.", "line": "RIFF. STRUM. ITEM."}}: the command window on the map (ui/RollCall.js).
   * Three presses take three rows and the others follow, all but the last. {"rollcall": {"take": "RUN"}} takes that one.
   * {"rollcall": "close"} puts it away, and {"rollcall": "relight"} brings back what is left, from the bottom.
   */
  async cmd_rollcall(arg) {
    if (typeof this.ui.rollCall !== 'function') return;
    if (typeof arg === 'string') await this.ui.rollCall(arg);
    else if (arg.take) await this.ui.rollCall('take', arg.take);
    else await this.ui.rollCall('open', { tip: this.text(arg.tip || ''), line: arg.line || '' });
  }

  /** {"caption": "ONE MONTH LATER", "ms": 1800, "style": "tape"|"flyer"} (E8) */
  async cmd_caption(text, cmd) {
    await this.ui.caption(this.text(text), PARAMS.fast ? 100 : (cmd.ms || 1500), { style: cmd.style || 'plain' });
  }

  /**
   * {"insert": {"sprite": "obj_flyer", "frame": 0, "text": "GIG TONIGHT…"}} (E9): a centred 128×72
   * window showing the sprite; with `text` a narrator line opens under it and confirm closes both,
   * without `text` (or the string form {"insert": "obj_flyer"}) confirm closes the window alone.
   */
  /**
   * {"drill": {"text": "Sticky counts THREE, THREE, THREE, TWO, TWO. ..."}}: Sticky's lamp over a box (CS3-23). Taps
   * light the accents and score nothing; a confirm after a full bar moves on. Skipped under ?fast=1 and autoAdvance.
   */
  async cmd_drill(arg) {
    const opts = typeof arg === 'string' ? { text: arg } : { ...(arg || {}) };
    if (opts.text !== undefined) opts.text = this.text(opts.text);
    // Skipped under ?fast=1 and auto-advance, unless a test asks for it (`__slime.drill = 'play'`; it closes itself then).
    const forced = typeof window !== 'undefined' && window.__slime ? window.__slime.drill : null;
    if (typeof this.ui.drill !== 'function') return;
    if (forced !== 'play' && (PARAMS.fast || (this.ui && this.ui.autoAdvance))) return;
    await this.ui.drill(opts);
  }

  async cmd_insert(arg) {
    const opts = typeof arg === 'string' ? { sprite: arg } : { ...arg };
    if (opts.text !== undefined) opts.text = this.text(opts.text);
    // {"insert": {"equip": ["phoenix", "lucky"]}}: the EQUIP page, what each of them is holding (engine/Collision.js).
    if (Array.isArray(opts.equip)) {
      opts.rows = opts.equip.flatMap((id) => {
        const m = this.state.party.get(id);
        const held = m && m.equip ? m.equip.instrument : null;
        const name = held ? ((services.data.equipment || {})[held] || { name: held }).name : isEmptied(this.state, m, 'instrument') ? EMPTIED : '-';
        return [{ text: ((this.characters[id] || {}).name || id).toUpperCase(), head: true }, { text: `INSTRUMENT: ${name.toUpperCase()}` }];
      });
    }
    if (typeof this.ui.insert === 'function') await this.ui.insert(opts);
    else if (opts.text) await this.ui.say({ text: opts.text, who: 'narrator' });
  }

  /**
   * {"music": "id"} / {"music": null} / {"music": {"volume": 0.3}} (duck the playing song; 1 restores it).
   * {"music": {"bend": -50, "ms": 900}} pulls the playing song that many cents out of tune, over that long.
   * `"cut": true` beside it stops (or starts) with no fade: {"music": null, "cut": true} is every voice gone at
   * once, with no tail. Silence is scored (docs/chapters/CH03_DESIGN.md "Audio").
   */
  cmd_music(id, cmd = null) {
    const a = this.audio;
    if (!a) return;
    const cut = !!(cmd && cmd.cut);
    if (id && typeof id === 'object') {
      if (id.volume !== undefined && typeof a.setMusicLevel === 'function') a.setMusicLevel(Number(id.volume), { ramp: id.ramp ?? 0.3 });
      if (id.bend !== undefined && typeof a.bendMusic === 'function') a.bendMusic(Number(id.bend) || 0, { ms: id.ms ?? 600 });
      if (id.id !== undefined) this.cmd_music(id.id, { cut: cut || !!id.cut });
      return;
    }
    // AudioEngine fades are in seconds (ARCHITECTURE §7), like every other playMusic/stopMusic caller.
    const fade = cut ? 0 : 0.3;
    if (id === null || id === undefined || id === '') { if (typeof a.stopMusic === 'function') a.stopMusic({ fade }); }
    else if (typeof a.playMusic === 'function') a.playMusic(id, { fade });
  }

  /** {"sfx": "squelch"}, or {"sfx": {"id": "synth_key", "semis": 7}}: that many semitones up. */
  cmd_sfx(arg) {
    if (arg && typeof arg === 'object') this.sfx(arg.id, { pitch: 2 ** ((arg.semis || 0) / 12) });
    else this.sfx(arg);
  }

  /**
   * {"battle": "id", "onWin": [...], "onLose": "gameover" | [...]}. A script started by an enemy touch
   * carries `ctx.ambush` (touched from behind) into the launch and reports the result via `ctx.onBattle`.
   */
  async cmd_battle(encounterId, cmd, ctx) {
    // A fight an enemy started inside the chase after a Shush opens with the band SHUSHED (engine/Noise.js).
    const result = await this.explore.startBattle(encounterId, { ambush: !!ctx.ambush, shushed: !!(ctx.entity && ctx.entity.shushChase) });
    if (typeof ctx.onBattle === 'function') ctx.onBattle(result);
    if (result === 'win' && Array.isArray(cmd.onWin)) return this.exec(cmd.onWin, ctx);
    if (result === 'lose') {
      if (Array.isArray(cmd.onLose)) return this.exec(cmd.onLose, ctx);
      this.explore.gameOver(typeof cmd.onLose === 'string' && cmd.onLose !== 'gameover' ? cmd.onLose : undefined);
      return END;
    }
    return undefined;
  }

  async cmd_scene(key, cmd) {
    const sceneKey = key.charAt(0).toUpperCase() + key.slice(1);
    // `variant` on the command is shorthand for data.variant ({"scene": "parking", "variant": "combine"}).
    const data = cmd.variant ? { ...(cmd.data || {}), variant: cmd.variant } : (cmd.data || {});
    const result = await this.explore.runSpecialScene(sceneKey, data);
    // A scene may hand back flags and vars to set ({ set: { "flags.bajonkaParked": true } }): the parking scene does.
    if (result && typeof result === 'object' && result.set) for (const [path, value] of Object.entries(result.set)) this.state.set(path, value);
  }

  /** {"practice": true}: open the PRACTICE page (the first chop opens it once; after that it is in the pause menu). */
  async cmd_practice() {
    if (this.ui && typeof this.ui.runPractice === 'function') await this.ui.runPractice(this.state);
  }

  /**
   * {"card": {"lines": ["SLIME MONSTERS", "FROM OUTER SPACE"], "sub": "CHAPTER 2: ...", "pattern": "space", "sprite": "obj_van_small",
   *  "ms": 3600, "skipAfter": 1200}}: a title card with a background and a sprite crossing it (the Chapter 2 card).
   */
  async cmd_card(arg) {
    const opts = { ...arg };
    if (typeof opts.sub === 'string') opts.sub = this.text(opts.sub);
    if (PARAMS.fast) { opts.ms = Math.min(opts.ms || 3600, 300); opts.skipAfter = 0; }
    if (typeof this.ui.card === 'function') await this.ui.card(opts);
    else await this.ui.caption([...(opts.lines || []), opts.sub || ''].filter(Boolean).join('\n'), opts.ms || 2400, { style: 'flyer' });
  }

  /**
   * {"moneyTick": {"to": 4, "label": "AUTOPAY"}}: the money counter is shown top right and ticks down to `to`,
   * on screen. Nothing happens when the band already holds `to` or less. `"by": "bajonka"` writes it in her column of the ledger.
   */
  async cmd_moneyTick(arg) {
    const to = Math.max(0, Number(arg.to) || 0);
    const from = this.state.money;
    if (from <= to) return;
    const ui = this.ui;
    const show = (n) => { if (typeof ui.status === 'function') ui.status(`${arg.label ? `${arg.label} ` : ''}$${n}`); };
    show(from);
    await this.delay(500);
    const steps = Math.min(24, from - to);
    for (let i = 1; i <= steps; i++) {
      const n = Math.round(from - ((from - to) * i) / steps);
      this.state.addMoney(n - this.state.money, arg.label || 'GONE', arg.by || null);
      show(n);
      this.sfx('cursor');
      await this.delay(70);
    }
    this.state.addMoney(to - this.state.money, arg.label || 'GONE', arg.by || null);
    show(to);
    await this.delay(900);
    if (typeof ui.status === 'function') ui.status(null);
  }

  /**
   * {"word": {"word": "squelch", "x": 6, "y": 8, "ms": 900, "shake": 300}}: an SFX word lands on the map as an
   * object (Toon 2 and up: sound effects are things). Tile coordinates; it bounces in, holds and is gone.
   * {"word": {"word": "shh", "text": "SHHHHHHHHH!", "fill": true}} fills the screen with it, and `"over": true`
   * draws it white over a `blackout`. A `then` beside it runs while the word is up: behind a word that fills the
   * screen, things can come and go (`spawn`, `despawn`) and be there, or gone, when it lifts. `"refresh": true`
   * re-reads the map's entity conditions once the `then` has run, so what a flag set there shows or hides is
   * already in place when the word lifts (the WHACK: the table on its side, the potatoes on the floor).
   */
  async cmd_word(arg, cmd, ctx) {
    if (typeof this.explore.showWord !== 'function') return undefined;
    const opts = arg && typeof arg === 'object' ? { ...arg } : { word: String(arg) };
    if (typeof opts.text === 'string') opts.text = this.text(opts.text);
    let result;
    const refresh = !!opts.refresh;
    delete opts.refresh;
    if (cmd && Array.isArray(cmd.then)) {
      opts.under = async () => {
        result = await this.exec(cmd.then, ctx);
        if (refresh && !this.destroyed) this.explore.refreshConditions();
      };
    }
    await this.explore.showWord(opts);
    return result;
  }

  /**
   * {"deadline": {"label": "EVICTION", "seconds": 1200}} starts the clock on the deadline tag (engine/Deadline.js).
   * {"deadline": {"runOut": true}} spins whatever is left down to 0:00 in two seconds, ticking. If nothing is left,
   * nothing moves. {"deadline": {"label": "EVICTION", "value": "FINALIZED"}} stops the clock on a word, and
   * {"deadline": null} takes the tag away. `"long": true` reads 00:00:45; `"hold": "box"` stops the clock while a window is
   * open, and `"hold": true` until the next command; `"floor": 20, "onFloor": "script"` stops it there and runs that.
   * {"deadline": {"runOut": true, "to": 15}} spins it down to fifteen and holds it there.
   * {"deadline": {"hold": true}} by itself holds a running clock at what it says.
   */
  async cmd_deadline(arg) {
    const ex = this.explore;
    const vars = this.state.vars;
    const redraw = () => { if (typeof ex.refreshDeadline === 'function') ex.refreshDeadline(); };
    if (!arg || typeof arg !== 'object') {
      for (const k of Deadline.KEYS) delete vars[k];
      redraw();
      return;
    }
    if (arg.hold !== undefined && arg.seconds === undefined && !arg.label) { Deadline.hold(this.state, arg.hold); redraw(); return; }
    if (arg.runOut) {
      if (!Deadline.isLive(this.state)) return;
      const from = vars.deadlineLeft;
      const to = Math.max(0, Number(arg.to) || 0); // `"to": 15` spins it down that far and holds it there
      if (from > to) {
        const hold = typeof ex.holdClock === 'function';
        if (hold) ex.holdClock(true);
        try {
          const steps = 24;
          for (let i = 1; i <= steps && !this.destroyed; i++) {
            vars.deadlineLeft = from + (to - from) * (i / steps);
            redraw();
            if (i % 2 === 1) this.sfx('tick');
            await this.delay(Math.round(2000 / steps));
          }
        } finally {
          if (hold) ex.holdClock(false);
        }
      }
      if (to > 0) { vars.deadlineLeft = Math.min(from, to); Deadline.hold(this.state); redraw(); return; }
      vars.deadlineLeft = 0;
      vars.deadlineOut = true;
      redraw();
      return;
    }
    if (arg.seconds !== undefined) Deadline.start(this.state, { label: arg.label, seconds: Number(resolveValue(arg.seconds, this.state)) || 0, long: arg.long, hold: arg.hold, floor: arg.floor, onFloor: arg.onFloor });
    else Deadline.stop(this.state, { label: arg.label, value: arg.value !== undefined ? this.text(String(arg.value)) : undefined });
    redraw();
  }

  /**
   * {"noise": {"letters": 4}} sets the letters lit on the room's word (engine/Noise.js). {"noise": {"add": 1}}
   * lights one (a negative number puts some out) and stops one short of a Shush: a script does not call her.
   * {"noise": {"fade": true}} puts them all out.
   */
  async cmd_noise(arg) {
    // {"noise": {"act": 4}}: something loud was done. It can fill the word, and the script waits for that to be over.
    if (arg && arg.act) { if (typeof this.explore.loudAct === 'function') await this.explore.loudAct(arg.act); return; }
    if (typeof this.explore.scriptNoise === 'function') this.explore.scriptNoise(arg && typeof arg === 'object' ? arg : {});
  }

  /**
   * {"fieldStatus": {"who": "lucky", "id": "BRUISED", "sheet": "lucky_bruised"}}: a status a member carries from
   * map to map. Every fight opens with it, and with `sheet` their map sprite wears it. {"fieldStatus": {"who":
   * "lucky", "clear": true}} takes it off. With a `sheet` and no `id` it is a look and not a status: Lucky stays
   * magenta from room to room after Alibi, and no fight opens with anything. (A map's own `fieldStatus` is the
   * other kind: MELTING in the Belt.)
   */
  cmd_fieldStatus(arg) {
    const who = arg && arg.who;
    if (!who) throw new Error('fieldStatus: needs "who"');
    const vars = this.state.vars;
    if (arg.clear || (!arg.id && !arg.sheet)) {
      delete vars[fieldStatusVar(who)];
      delete vars[fieldSheetVar(who)];
    } else if (!arg.id) {
      delete vars[fieldStatusVar(who)];
      vars[fieldSheetVar(who)] = String(arg.sheet);
    } else {
      vars[fieldStatusVar(who)] = String(arg.id);
      if (arg.sheet) vars[fieldSheetVar(who)] = String(arg.sheet); else delete vars[fieldSheetVar(who)];
    }
    if (typeof this.explore.refreshFieldSheet === 'function') this.explore.refreshFieldSheet(who);
  }

  /**
   * {"pickup": {"prefix": "potato_", "inc": "vars.ch03_potatoes", "flag": "ch03_got_", "helpers": ["phoenix",
   * "diego"], "sfx": "item"}}, in the script of a thing the player picks up off the floor. It is booked
   * (`flags.<flag><its id>`, and the count goes up) and taken off the map. Then one of the `helpers` walks to the
   * nearest thing left whose id starts with `prefix` and takes that one too, so the count moves by two. A map
   * entity that can be picked up carries the condition `!flags.<flag><its id>`.
   */
  cmd_pickup(arg, cmd, ctx) {
    const e = ctx && ctx.entity;
    if (!e) throw new Error('pickup: only in the script of the thing picked up');
    const book = (thing) => {
      thing.claimed = true;
      if (arg.flag) this.state.set(`flags.${arg.flag}${thing.id}`, true);
      if (arg.inc) this.state.inc(arg.inc, 1);
    };
    const sound = arg.sfx === false ? null : (arg.sfx || 'item');
    // A helper already on the way to this one booked it when they set off: the player beat them to it.
    if (!e.claimed) book(e);
    if (sound) this.sfx(sound);
    this.explore.despawnEntity(e.id);
    if (Array.isArray(arg.helpers) && arg.helpers.length && arg.prefix && typeof this.explore.helperPickup === 'function') {
      this.explore.helperPickup({ prefix: arg.prefix, helpers: arg.helpers, book, sfx: sound });
    }
  }

  /** {"toast": "text", "tip": true}: a top notification on its own (how-to lines are `tip`). */
  async cmd_toast(text, cmd) {
    await this.toast(text, cmd.tip ? { tip: true } : undefined);
  }

  // ---- saving (E13) -----------------------------------------------------------------------------

  /**
   * The slot this game saves to: `?slot=N`, else the page it was loaded from or last initialed on. 0 when there is
   * neither: the player has not picked a page, and the game never picks one for them.
   */
  activeSlot() {
    return PARAMS.slot || this.state.slot || 0;
  }

  /**
   * {"checkpoint": true}: remember this moment for TRY AGAIN after a game over. It writes no page and says nothing. The
   * game never saves by itself: only the clipboard writes to a page.
   */
  cmd_checkpoint() {
    this.state.set('vars.lastCheckpoint', this.state.map);
    this.state.markCheckpoint();
  }

  /** {"hold": true}: keep the player's place outside the pages while the INTERMISSION runs. {"hold": false} lets it go. */
  cmd_hold(arg) { if (arg) this.state.hold(); else this.state.letGo(); }

  /** One menu row per save page (slot) for the clipboard prompt (SaveSlots.js). */
  slotRows() { return slotRows(this.state); }

  /**
   * {"save": true} / {"save": {"prompt": "INITIAL HERE TO…"}} → the clipboard prompt, the only thing that
   * writes a page. A save bumps vars.saveCount, restores AMP and plays `save`. With no `prompt` it is
   * the save point's own (`prompt` on the entity whose script this is), then the default.
   * `"pages": true` keeps the Band Agreement's page count true (`vars.contractPages`: three, one for every page
   * initialed and one for every page BAJONKA added). A save that is initialed signs BAJONKA's new page too when
   * one is due (`flags.bajonkaPageDue`); DECLINE leaves it due. `"away": true` is a clipboard with no dog at it.
   */
  async cmd_save(arg, cmd, ctx) {
    const opts = arg && typeof arg === 'object' ? arg : {};
    const point = ctx && ctx.entity && ctx.entity.def ? ctx.entity.def : null;
    const prompt = opts.prompt || (point && point.type === 'save' && point.prompt) || SAVE_PROMPT;
    // The prompt keeps every word: it wraps onto up to two disabled rows above the pages.
    const promptRows = wrapWords(this.text(prompt), PROMPT_COLS, 2).map((label) => ({ label, disabled: true }));
    const first = promptRows.length;
    // The COVER slot is changed at a save (docs/PROGRESSION.md "Covers"): a row under DECLINE, once there are two to pick from.
    const riffs = (services.data && services.data.riffs) || {};
    const covers = ensureCovers(this.state, riffs).covers;
    const coverName = (id) => (riffs[id] ? riffs[id].name.toUpperCase() : '-');
    const coverRow = () => ({ label: `COVER: ${coverName(this.state.vars.cover)}`, hint: 'Somebody else\'s move, played badly on purpose.' });
    const rows = [...promptRows, ...this.slotRows(), { label: 'DECLINE', hint: 'Not today.' }, ...(covers.length > 1 ? [coverRow()] : [])];
    const coverAt = covers.length > 1 ? rows.length - 1 : -1;
    // Lucky reads now (docs/chapters/CH07_DESIGN.md "READ").
    const readAt = canRead(this.state) && typeof this.ui.agreement === 'function' ? rows.push({ label: 'READ', hint: 'Lucky does not read it.', struck: true }) - 1 : -1;
    // The forge is wherever Sticky is, from the first pedal on (engine/Weld.js).
    const weldAt = canWeld(this.state) && typeof this.ui.weld === 'function' ? rows.push({ label: 'WELD', hint: 'SCRAP, pedals, the boards.' }) - 1 : -1;
    // From the first invoice on she rearranges a branch for five dollars, or for what there is (docs/PROGRESSION.md).
    const moveAt = this.state.flags.ch09_invoiced && this.rearrangeable().length ? rows.push({ label: 'REARRANGEMENT', value: '1 @ $5', hint: 'One branch comes back as jammies. She invoices.' }) - 1 : -1;
    // The clipboard is not play time: a live deadline holds while it is out.
    const hold = typeof this.explore.holdClock === 'function';
    if (hold) this.explore.holdClock(true);
    let idx;
    try {
      // The cursor starts on this game's page, else the first unsigned one, else DECLINE: never on another game's.
      let at = first - 1 + Math.min(SAVE_SLOTS + 1, this.activeSlot() || firstUnsigned(this.state) || SAVE_SLOTS + 1);
      for (;;) {
        const print = (i) => { if (typeof this.ui.slotPhoto === 'function') this.ui.slotPhoto((rows[i] && rows[i].photo) || null); };
        print(at);
        idx = await this.ui.menu(rows, { x: 8, y: 96, width: 240, rows: CLIPBOARD_ROWS, pin: first, cancelable: true, selected: at, onMove: print });
        print(-1);
        if (idx === readAt && readAt >= 0) { await this.readAgreement(ctx); at = readAt; continue; }
        if (idx === weldAt && weldAt >= 0) { await this.ui.weld({}); at = weldAt; continue; }
        if (idx === moveAt && moveAt >= 0) { await this.rearrange(); at = moveAt; continue; }
        if (idx !== coverAt || coverAt < 0) {
          const page = idx - first + 1;
          if (page < 1 || page > SAVE_SLOTS || await this.mayWriteOver(page)) break;
          at = idx;
          continue;
        }
        // Pick the cover, then back to the clipboard with the cursor where it was.
        const pick = await this.ui.menu(covers.map((id) => ({ label: coverName(id), hint: `${(this.state.party.def((riffs[id] || {}).who) || { name: '' }).name}. ${riffs[id].desc || ''}`.trim() })), { x: 8, y: 96, width: 240, cancelable: true, selected: Math.max(0, covers.indexOf(this.state.vars.cover)) });
        if (pick >= 0 && pick < covers.length && setCover(this.state, covers[pick])) { this.sfx('confirm'); rows[coverAt] = coverRow(); }
        at = coverAt;
      }
    } finally {
      if (hold) this.explore.holdClock(false);
    }
    const slot = idx >= first && idx < first + SAVE_SLOTS ? idx - first + 1 : 0;
    if (!slot) {
      await this.ui.say({ text: 'The clipboard does not move.', who: 'narrator' });
      return;
    }
    const count = this.state.inc('vars.saveCount', 1);
    for (const m of this.state.party.members) this.state.party.heal(m.id, { amp: 999 });
    const newPage = !!this.state.flags.bajonkaPageDue;
    if (newPage) this.state.set('flags.bajonkaPageDue', false);
    if (opts.pages) this.state.set('vars.contractPages', 3 + count + (Number(this.state.vars.bajonkaPages) || 0));
    // Thirteen in a row, on one page, at one save point, without a step (docs/MANUAL_SECRETS_DESIGN.md "Section 13").
    const runs = countSave(this.state, { slot, map: this.state.map, at: `${this.state.x},${this.state.y}` });
    this.state.save(slot);
    this.sfx('save');
    await this.toast(newPage ? `Saved to PAGE ${slot}. You initial the new page too. Bajonka sneezes.` : opts.away ? `Saved to PAGE ${slot}. Nobody sneezes.` : `Saved to PAGE ${slot}. Bajonka sneezes.`);
    if (runs >= SECTION_13_SAVES && !this.state.flags.section13 && this.scripts[SECTION_13_SCRIPT]) await this.cmd_run(SECTION_13_SCRIPT, {}, ctx);
  }

  /** True when `slot` is this game's page or unsigned. Another game's page asks first, with the cursor on NO. */
  async mayWriteOver(slot) {
    if (slot === this.activeSlot() || !this.state.hasSave(slot) || this.ui.autoAdvance) return true;
    const row = this.slotRows()[slot - 1];
    const rows = [{ label: `WRITE OVER PAGE ${slot}?`, disabled: true }, { label: 'NO', hint: 'That game stays.' }, { label: 'YES', hint: `Gone for good: ${row.hint}` }];
    return (await this.ui.menu(rows, { x: 8, y: 96, width: 240, cancelable: true, selected: 1 })) === 2;
  }

  /** Every branch somebody here has paid for: `{ m, name, branch, chops }`. */
  rearrangeable() {
    const practice = services.data && services.data.practice;
    return this.state.party.members.flatMap((m) => branchesOf(practice, m.id)
      .map((branch) => ({ m, name: (this.characters[m.id] || { name: m.id }).name, branch, chops: boughtIn(practice, m, branch.id).chops }))
      .filter((r) => r.chops > 0));
  }

  /** Which one, then the invoice: 1 @ $5, on screen, down to what there is. */
  async rearrange() {
    const list = this.rearrangeable();
    const i = await this.ui.menu(list.map((r) => ({ label: `${r.name.toUpperCase()}: ${r.branch.name}`, value: String(r.chops), hint: `${jammies(r.chops)} back. The branch closes.` })), { x: 8, y: 96, width: 240, cancelable: true });
    if (i < 0 || !list[i]) return;
    const { m, branch, chops } = list[i];
    refundBranch(services.data.practice, m, branch.id);
    await this.cmd_moneyTick({ to: Math.max(0, this.state.money - INVOICE), label: 'REARRANGEMENT', by: 'bajonka' });
    this.sfx('save');
    await this.toast(`${jammies(chops)} back. Bajonka sneezes.`);
  }

  async cmd_shop(shopId) {
    await runShop(shopId, { shops: this.shops, state: this.state, ui: this.ui, audio: this.audio });
  }

  async cmd_run(id, cmd, ctx) {
    const cmds = this.scripts[id];
    if (!cmds) throw new Error(`run: unknown script "${id}"`);
    await this.execScript(cmds, { ...ctx, scriptId: id });
  }

  cmd_label() { /* no-op; labels are indexed by exec() */ }

  cmd_end() { return END; }

  /** {"setEntity": {"id": "cop_a", "behavior": "idle", "sheet": "ryan_slimed", "x", "y", "facing", "solid", "visible"}} */
  cmd_setEntity(arg) {
    const e = this.entity(arg.id);
    const cfg = { ...arg };
    if (cfg.sheet !== undefined && cfg.sprite === undefined) cfg.sprite = cfg.sheet;
    e.configure(cfg);
  }

  /**
   * {"commandWindow": {"who": "lucky", "lock": "riff", "reason": "The contract."}}: the battle command window over the
   * map (CS4-19). The cursor goes to `lock`, it grays over 600 ms, and the reason prints under it. It takes no input.
   * With `"unlock": true` it opens gray, the reason is struck through and the command comes back; with `"wait": true` the
   * window stays until the player presses that command, for as long as it takes (CS5-15).
   */
  async cmd_commandWindow(arg) {
    if (typeof this.ui.commandWindow === 'function') await this.ui.commandWindow({ ...(arg || {}) });
  }

  cmd_gameover(text) {
    this.explore.gameOver(typeof text === 'string' ? text : undefined);
    return END;
  }

  /**
   * {"nextChapter": true} / {"nextChapter": {"fade": 1000}}: chapter end. Fade to black and open the next chapter on its
   * entry script (Chapters.js), whether or not the clipboard was initialed. With no chapter to go to, and under
   * `?ends=title` (the chapter tests stop there), it goes to the title. Ends the script.
   */
  async cmd_nextChapter(arg) {
    const entry = PARAMS.endsOnTitle ? null : nextChapterEntry(this.state);
    if (!entry || !this.scripts[entry]) return this.cmd_title(arg);
    const ms = arg && typeof arg === 'object' && arg.fade !== undefined ? Math.max(0, Number(arg.fade) || 0) : 1000;
    await this.ui.fade('out', scaleMs(ms));
    this.explore.toChapter(entry);
    return END;
  }

  /**
   * {"title": true} / {"title": {"fade": 1000}}: fade to black, leave Explore and return to the title with
   * CONTINUE enabled (it loads the most recent save). Only a chapter that is not built yet ends here. Ends the script.
   */
  async cmd_title(arg) {
    const ms = arg && typeof arg === 'object' && arg.fade !== undefined ? Math.max(0, Number(arg.fade) || 0) : 1000;
    await this.ui.fade('out', scaleMs(ms));
    this.explore.toTitle();
    return END;
  }
}
