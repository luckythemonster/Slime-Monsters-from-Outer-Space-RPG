// ExploreScene: overworld — map, player, followers, NPCs, triggers, exits, enemies, night dressing
// and the camera effects (ARCHITECTURE §4, §10, §12.3; DESIGN.md E12, E14–E17). Chapter 3 adds the room's word
// (the SHHH meter, engine/Noise.js), the live deadline tag (engine/Deadline.js), the bench, statuses a member
// carries from map to map, and the band helping with a pickup (docs/chapters/CH03_DESIGN.md).
import Phaser from 'phaser';
import { services } from '../engine/services.js';
import { TILE, DEPTH, PIXEL_FONT, PARAMS, FADE_MS, WIDTH, HEIGHT, scaleMs } from '../config.js';
import { buildMap, isSolidAt, mapToday, tileNamesAt } from '../engine/MapLoader.js';
import { Entity, DELTA, PATH_DIR } from '../engine/Entities.js';
import { dressedSheet, gearRoot, gearSignature } from '../engine/Gear.js';
import { EventRunner, SAVE_PROMPT, pathTo } from '../engine/EventRunner.js';
import * as Deadline from '../engine/Deadline.js';
import { FIELD, FieldMeter, noiseRecord, shown, addLetters, setLetters, thinLevel, tilesApart, letterInk, WORD_INK } from '../engine/Noise.js';
import { fieldStatuses, fieldSheetVar, isBenched, stanceOf } from '../engine/battle/setup.js';
import { evaluate } from '../engine/Conditions.js';
import { audioCall, mapMusic, mapMusicVolume, takeRinging } from '../engine/Audio.js';
import InteractHints from '../engine/InteractHints.js';
import { NextLine } from '../engine/NextLine.js';
import { Solo, soloActive } from '../engine/Solo.js';
import { Steering } from '../engine/Steering.js';
import { LeanField, leanStepMs } from '../engine/Lean.js';
import { BeamField } from '../engine/Beams.js';
import { Chatter, current as currentChatter } from '../engine/Chatter.js';
import { BreathClock, blocksOf, breathMax, breathNow, canShout, isCovered, isOpenGap, layClause, setBreath, shoutAt, shoutRows } from '../engine/Clause.js';
import { clauseOf, termsOn } from '../engine/Terms.js';
import { GapMarks } from '../ui/GapMarks.js';
import { SlowGround } from '../ui/SlowGround.js';
import { leaderOf } from '../engine/Party.js';
import { isRoof } from '../engine/Landmark.js';
import { CLAUSE_INK, clauseBlock, clauseFloor, clauseRest } from '../ui/ClauseArt.js';
import { GapGlints, PUDDLE_FLAG, PUDDLE_SHEET, canPour, isGap, isPuddle } from '../engine/Puddle.js';
import { readMs } from '../ui/theme.js';
import { breakSaveRun } from '../engine/Secrets.js';

const CamEvents = Phaser.Cameras.Scene2D.Events;
const SNAP_KEY = '__cam_snapshot';
const LIGHT_KEY = '__light_glow';
const BEND_STRIP = 8; // px
const TEAR_SPLIT = 112; // y of the panel tear
/** `camera.shake` intensity → whole pixels (DESIGN.md "Transitions"). */
const SHAKE_PX = [[0.01, 1], [0.02, 2], [0.03, 4], [0.04, 6]];
/** What a word sounds like when it lands, unless the script names a sound (`sfx`). */
/** A word lying on the floor: over the deco, under every pair of feet. */
const LANDED_DEPTH = DEPTH.DECO + 0.5;
/** A clause on the ground is scenery, and dimmer than one that is a bridge. */
const LYING_ALPHA = 0.45;
/** What Lucky looks like shouting, on the map. */
const SCREAM_SHEET = 'lucky_scream';
const landedId = (w) => `${w.word}@${w.x},${w.y}`;
const WORD_SFX = { squelch: 'squelch_big', boom: 'roof_boom', thud: 'thud', zap: 'zap', click: 'fuzz_click', smash: 'crash_big', shh: 'shush', shh_long: 'shush', whack: 'crash_big', schluck: 'schluck', whoosh: 'door_whoosh', swoosh: 'door_whoosh', krrr_crack: 'crack_big', r_r_r_rip: 'tear', pop: 'slime_pop' };

function hexToRgb(color, fallback = [0, 0, 0]) {
  if (typeof color === 'number') return [(color >> 16) & 255, (color >> 8) & 255, color & 255];
  if (typeof color === 'string' && /^#?[0-9a-f]{6}$/i.test(color)) {
    const n = parseInt(color.replace('#', ''), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  return fallback;
}

function hexToInt(color, fallback = 0x102040) {
  const [r, g, b] = hexToRgb(color, [(fallback >> 16) & 255, (fallback >> 8) & 255, fallback & 255]);
  return (r << 16) | (g << 8) | b;
}

export default class ExploreScene extends Phaser.Scene {
  constructor() { super({ key: 'Explore' }); }

  /** @param {{map?: string, x?: number, y?: number, facing?: string}} data */
  init(data) {
    this.startData = { ...(data || {}) };
    // Start data is for this start only (Phaser hands the same object back on a restart with no data).
    if (this.sys && this.sys.settings) this.sys.settings.data = {};
    /** @type {Map<string, Entity>} 'player' is always present; followers sit under their member id */
    this.entities = new Map();
    this.landed = new Map(); // words lying on this map (refreshWords)
    /** @type {Entity[]} party members trailing the leader (E14), in party order */
    this.followers = [];
    this.zones = [];
    this.despawned = new Set();
    this.built = null;
    this.mapDef = null;
    this.mapId = null;
    this.player = null;
    this.lockCount = 0;
    this.transitioning = false;
    this.leaving = false;
    this.steering = new Steering();
    this.runner = null;
    this.overlay = null;
    this.lights = [];
    this.fx = { shake: null, objects: [] };
    /** Song id (or null for silence) that was current when a sub-scene was launched; undefined = none pending. */
    this.musicBeforeSub = undefined;
    this.ambientTimer = null;
    this.deadline = null;
    this.stepCount = 0;
    /** The room's word (engine/Noise.js): the counters between letters, the word on the HUD, and a Shush in progress. */
    this.meter = new FieldMeter();
    this.noiseHud = null;
    this.shushing = false;
    /** How the player took their last step ('walk' | 'run'): running is loud. */
    this.lastStepSpeed = 'walk';
    /** Holds on the deadline clock (the save prompt, a script spinning it down). While any is open it does not run. */
    this.clockHolds = 0;
    /** Glints and the talk bubble (InteractHints.js); rebuilt with every start of the scene. */
    this.hints = new InteractHints(this);
    this.nextLine = new NextLine(this);
    /** Solo mode on this map (engine/Solo.js), or null. */
    this.solo = null;
    /** The puddle (engine/Puddle.js): the shape the player's sheet shows, and the twinkle on the map's gaps. */
    this.puddleForm = false;
    this.gapGlints = new GapGlints(this);
    this.gapMarks = new GapMarks(this);
    /** Clauses that have been shouted into the map's gaps (engine/Clause.js), and the clock Breath comes back on. */
    this.clauseBlocks = [];
    this.breathClock = new BreathClock();
    this.lastClause = null;
    /** The scan (engine/Beams.js) and the talk that does not stop the player (engine/Chatter.js), or null. */
    this.beams = null;
    this.chatter = null;
    /** The lean (engine/Lean.js), or null. */
    this.lean = null;
    /** The slow beat and what turns over the gaps (ui/SlowGround.js), or null. */
    this.slow = null;
  }

  get state() { return services.state; }
  get gameData() { return services.data; }
  get manifest() { return services.data.manifest; }
  get inputLocked() { return this.lockCount > 0 || this.transitioning; }
  get isWebGL() { return this.sys.game.renderer && this.sys.game.renderer.type === Phaser.WEBGL; }

  create() {
    const st = this.state;
    const d = this.startData;
    const data = this.gameData;
    this.runner = new EventRunner({ scripts: data.scripts, state: st, explore: this, characters: data.characters, speakers: data.speakers, shops: data.shops });
    this.cameras.main.roundPixels = true;
    services.input.consume(); // a confirm held from the title menu must not leak into the first frame
    this.onResume = () => { services.input.consume(); }; // pause menu: never changes music
    this.onWake = () => {
      // Battle / Freefall returned: put back what was playing when we slept (a script's own cue, or the
      // silence after {"music": null}), not the map's default song.
      services.input.consume();
      const own = mapMusic(this.mapDef, this.state);
      const id = this.musicBeforeSub === undefined ? own : this.musicBeforeSub;
      this.musicBeforeSub = undefined;
      const volume = id && id === own ? mapMusicVolume(this.mapDef) : 1;
      if (id) audioCall('playMusic', id, { fade: 0.3, volume }); else audioCall('stopMusic', { fade: 0.3 });
      if (takeRinging()) audioCall('ring');
    };
    this.events.on(Phaser.Scenes.Events.RESUME, this.onResume);
    this.events.on(Phaser.Scenes.Events.WAKE, this.onWake);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    if (PARAMS.debug) {
      this.debugText = this.add.text(2, 2, '', { fontFamily: PIXEL_FONT, fontSize: '8px', color: '#39ff8a', resolution: 1 })
        .setScrollFactor(0).setDepth(DEPTH.OVER + 50);
    }
    // A new chapter opens in silence, and its first map brings the first song: the old chapter's last map is never heard.
    this.unheard = !!(d.chapterEntry && data.scripts[d.chapterEntry]);
    this.loadMap(d.map || st.map, d.x ?? st.x, d.y ?? st.y, d.facing || st.facing);
    this.unheard = false;
    this.transitioning = true; // the fade-in is not play time: no steps, triggers, menu or encounters on a black screen
    // A finished chapter (`toChapter`, or CONTINUE on its save) starts on the next chapter's entry script,
    // under a black camera: the old chapter's last map is loaded but never shown, and its enter hooks do not run.
    const chapterEntry = d.chapterEntry && data.scripts[d.chapterEntry] ? d.chapterEntry : null;
    if (chapterEntry) this.cameras.main.fadeOut(1, 0, 0, 0);
    // The scene can start over (a load) while this waits on the fade or on the line after a game over. What was
    // waiting belongs to the old run: carrying on would run the new map's enter script a second time beside the first.
    const { runner } = this;
    services.ui.fade('in', scaleMs(FADE_MS)).then(async () => {
      if (runner.destroyed) return;
      this.transitioning = false;
      if (chapterEntry) { this.runner.run(chapterEntry, { hook: 'chapter' }); return; }
      await this.breakupLine();
      if (!runner.destroyed) this.enterMap();
    });
  }

  /**
   * "The band broke up." (docs/chapters/CH02_BRIEF.md): the first thing Lucky says after a save is loaded behind a game
   * over. From Chapter 2 on; Chapter 1 stays as it shipped. The count lives outside the save (engine/Settings.js)
   * and is copied into `vars.breakups` here.
   */
  async breakupLine() {
    const settings = services.settings;
    const n = settings ? settings.takeBreakup() : 0;
    if (!n) return;
    this.state.set('vars.breakups', Math.max(n, this.state.vars.breakups || 0));
    if ((this.state.chapter || 1) < 2 || !this.state.party.has('lucky') || !this.gameData.scripts.ch02_breakup_line) return;
    await this.runner.run('ch02_breakup_line', { hook: 'load' });
  }

  /** Scene shutdown: Phaser destroys the display list itself, so only drop references here. */
  cleanup() {
    this.runner.destroy();
    this.stopAmbient();
    this.events.off(Phaser.Scenes.Events.RESUME, this.onResume);
    this.events.off(Phaser.Scenes.Events.WAKE, this.onWake);
    this.entities.clear();
    this.followers = [];
    this.zones = [];
    this.built = null;
    this.player = null;
    this.mapDef = null;
    this.overlay = null;
    this.lights = [];
    this.deadline = null;
    this.noiseHud = null;
    this.beams = null;
    this.chatter = null;
    if (this.lean) this.lean.gone = true;
    this.lean = null;
    this.slow = null;
    this.gapGlints.imgs = [];
    this.clauseBlocks = [];
    this.fx = { shake: null, objects: [] };
    if (this.textures.exists(SNAP_KEY)) this.textures.remove(SNAP_KEY);
  }

  // ---- map lifecycle ---------------------------------------------------------------------------

  clearMap() {
    this.stopAmbient();
    for (const t of this.tweens.getTweens()) t.stop();
    if (this.hints) this.hints.destroy();
    if (this.nextLine) this.nextLine.destroy();
    this.gapGlints.destroy();
    this.gapMarks.destroy();
    this.clearClauses();
    if (this.beams) { this.beams.destroy(); this.beams = null; }
    if (this.lean) { this.lean.destroy(); this.lean = null; }
    if (this.slow) { this.slow.destroy(); this.slow = null; }
    this.chatter = null;
    if (services.ui && services.ui.closeLive) services.ui.closeLive();
    for (const w of this.landed.values()) w.destroy();
    this.landed.clear();
    for (const e of this.entities.values()) e.destroy();
    for (const f of this.followers) if (f.active) f.destroy();
    this.entities.clear();
    this.followers = [];
    this.zones = [];
    this.despawned = new Set();
    this.cameras.main.stopFollow();
    if (this.overlay) { this.overlay.destroy(); this.overlay = null; }
    for (const l of this.lights) l.obj.destroy();
    this.lights = [];
    if (this.solo) { this.solo.destroy(); this.solo = null; }
    if (this.built) { this.built.destroy(); this.built = null; }
  }

  /** Synchronously replace the current map (no fade). */
  loadMap(mapId, x, y, facing) {
    let def = this.gameData.maps[mapId];
    if (!def) throw new Error(`ExploreScene: unknown map "${mapId}"`);
    def = mapToday(def, (c) => evaluate(c, this.state));
    this.clearMap();
    this.mapId = mapId;
    this.mapDef = def;
    this.built = buildMap(this, def, this.manifest);
    for (const e of def.entities || []) if (e.type === 'exit' || e.type === 'trigger') this.zones.push(e);

    const leader = leaderOf(this.state);
    const chars = this.gameData.characters.characters;
    // A vehicle map (`"playerSheet": "van_map"`) draws the band as what it is riding in: one tile of collision,
    // whatever the frame size. Such a map also sets `"followers": false`.
    let sprite = def.playerSheet || this.playerSheet(leader && chars[leader.id] ? chars[leader.id].sprite : 'lucky', leader ? leader.id : null);
    // Solo (engine/Solo.js): the map belongs to one character, who is not in the band's line. She starts where the
    // map says, whatever tile the script named.
    if (this.solo) { this.solo.destroy(); this.solo = null; }
    const solo = soloActive(def, this.state) ? def.solo : null;
    if (solo) {
      this.solo = new Solo(this, solo);
      sprite = this.solo.sheet();
      const st = solo.start || {};
      x = st.x ?? x; y = st.y ?? y; facing = st.facing || facing;
    }
    this.player = new Entity(this, {
      id: 'player', type: 'player', sprite, behavior: 'idle',
      x: x ?? def.spawn.x, y: y ?? def.spawn.y, facing: facing || def.spawn.facing,
    });
    this.entities.set('player', this.player);
    this.puddleForm = isPuddle(this.state);
    this.buildOverlay(def);
    this.refreshConditions();
    this.refreshFollowers();

    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.built.width * TILE, this.built.height * TILE);
    cam.startFollow(this.player, true, 1, 1);
    this.state.setPosition(mapId, this.player.tileX, this.player.tileY, this.player.facing);
    this.steering.reset();
    const song = this.unheard ? null : mapMusic(def, this.state);
    if (song) audioCall('playMusic', song, { fade: 0.5, volume: mapMusicVolume(def) });
    else if (!this.gray) audioCall('stopMusic', { fade: 0.5 }); // a newsreel's footage keeps the newsreel's band
    this.startAmbient(this.unheard ? null : def.ambient);
    this.stepCount = 0;
    this.refreshDeadline();
    // The word: its letters go out when the band walks onto a map that is not listening.
    this.meter.reset();
    if (!this.noiseRec()) setLetters(this.state, 0);
    this.refreshNoise();
    this.events.emit('mapload', mapId);
  }

  /**
   * The map's field status when its condition holds (`"fieldStatus": { "id": "MELTING", "who": "phoenix",
   * "condition": "flags.melting" }`): every battle fought here opens with it, and the member's follower wears
   * `sheet` (`phoenix_melt`).
   */
  fieldStatus() {
    const fs = this.mapDef && this.mapDef.fieldStatus;
    if (!fs || !fs.id || !fs.who) return null;
    if (fs.condition && !evaluate(fs.condition, this.state)) return null;
    return fs;
  }

  /**
   * The sheet a follower walks in: a gait a script set for them (`flags.gait_<id>`: Diego crawling out of the
   * raid), else the sheet of a status they carry (`{"fieldStatus": …}`: Phoenix DRAGGING the amp), else the map's
   * field-status sheet, else their own.
   */
  followerSheet(id) {
    const chars = this.gameData.characters.characters;
    const base = chars[id] ? chars[id].sprite : id;
    const gait = this.state.flags[`gait_${id}`];
    if (typeof gait === 'string' && gait && this.manifest && this.manifest[gait]) return gait;
    const carried = this.carriedSheet(id);
    if (carried) return carried;
    const stance = this.stanceSheet(id);
    if (stance) return stance;
    const fs = this.fieldStatus();
    if (fs && fs.who === id && fs.sheet && this.manifest && this.manifest[fs.sheet]) return fs.sheet;
    return base;
  }

  /** The sheet of a status a member carries from map to map (`vars.fieldSheet_<id>`), when the art exists. */
  carriedSheet(id) {
    const sheet = id ? this.state.vars[fieldSheetVar(id)] : null;
    return typeof sheet === 'string' && sheet && this.manifest && this.manifest[sheet] ? sheet : null;
  }

  /** The sheet of the stance the story has a member in (Phoenix in Cyan), when the art exists. */
  stanceSheet(id) {
    const s = id ? stanceOf(this.gameData.characters.characters[id], this.state.flags) : null;
    return s && s.sheet && this.manifest && this.manifest[s.sheet] ? s.sheet : null;
  }

  /** A script changed what a member carries (`{"fieldStatus": …}`): their map sprite changes now, mid-scene. */
  refreshFieldSheet(who) {
    const leader = leaderOf(this.state);
    const chars = this.gameData.characters.characters;
    if (leader && leader.id === who && this.player) {
      if (this.mapDef && this.mapDef.playerSheet) return;
      const want = this.playerSheet(chars[who] ? chars[who].sprite : who, who);
      if (this.player.sheet !== want) this.player.setSheet(want);
      return;
    }
    const f = this.follower(who);
    if (!f) return;
    const want = this.followerSheet(who);
    if (f.wantSheet !== want) f.setSheet(want);
    f.wantSheet = want;
  }

  /**
   * The deadline tag (docs/chapters/CH02_DESIGN.md "UI and presentation"): a small label at the top right of the
   * map, shown while `vars.deadlineLabel` is set. Chapter 2 shows EVICTION: PENDING. Chapter 3 makes it count
   * (engine/Deadline.js): a live clock is white, red under two minutes, and blinks at 0:00.
   */
  refreshDeadline() {
    const tag = Deadline.tag(this.state);
    let d = this.deadline;
    if (!tag) {
      if (d) { d.back.destroy(); d.text.destroy(); this.deadline = null; }
      return;
    }
    if (!d || !d.text.active || d.len !== tag.text.length) {
      if (d) { d.back.destroy(); d.text.destroy(); }
      const w = tag.text.length * 8 + 8;
      const back = this.add.rectangle(WIDTH - 4 - w, 4, w, 12, 0x10101c, 0.9).setOrigin(0, 0).setScrollFactor(0).setDepth(DEPTH.OVER + 40);
      const t = this.add.text(WIDTH - w, 6, tag.text, { fontFamily: PIXEL_FONT, fontSize: '8px', color: '#ff5a5a', resolution: 1 }).setScrollFactor(0).setDepth(DEPTH.OVER + 41);
      back.isFx = true; t.isFx = true;
      d = this.deadline = { back, text: t, len: tag.text.length, look: null };
    }
    if (d.text.text !== tag.text) d.text.setText(tag.text);
    // A label that is not counting is red, as Chapter 2 drew it. A live clock is white until two minutes are left.
    const look = tag.live && !tag.urgent ? 'calm' : 'red';
    if (d.look !== look) {
      d.look = look;
      d.text.setColor(look === 'calm' ? '#f8f8f8' : '#ff5a5a');
      d.back.setStrokeStyle(1, look === 'calm' ? 0xc8ccd4 : 0xd83030);
    }
    d.text.setVisible(!(tag.out && Math.floor(this.time.now / 500) % 2 === 1));
  }

  /** One frame of the live clock: the field and its cutscenes are play time (engine/Deadline.js). */
  tickDeadline(delta) {
    if (!Deadline.isLive(this.state)) return;
    if (this.clockHolds === 0) {
      const r = Deadline.tick(this.state, delta, { busy: !!(services.ui && services.ui.isBusy()) });
      if (r && typeof r.floor === 'string') this.floorScript = r.floor;
      if (r && r.out) audioCall('sfx', 'phone_buzz');
      else if (r && r.second) audioCall('sfx', 'tick', { volume: 0.5 });
    }
    this.refreshDeadline();
  }

  /** The deadline and the room's word step aside while a window is where they hang: a box at the top, a shop's cash. */
  coverTags() {
    const a = services.ui && services.ui.coversTop && services.ui.coversTop() ? 0 : 1;
    const tags = [];
    if (this.deadline) tags.push(this.deadline.back, this.deadline.text);
    if (this.noiseHud) tags.push(this.noiseHud.back, ...this.noiseHud.letters);
    for (const o of tags) if (o.active && o.alpha !== a) o.setAlpha(a);
  }

  /** Hold the deadline clock (`true`) or let it go (`false`). Counted, so two holders can overlap. */
  holdClock(on) {
    this.clockHolds = Math.max(0, this.clockHolds + (on ? 1 : -1));
  }

  // ---- the room's word (docs/chapters/CH03_DESIGN.md "The SHHH meter") --------------------------------

  /** The map's noise record while the room is listening (engine/Noise.js), or null. `__slime.noise = 'off'` turns it off. */
  noiseRec() {
    if (typeof window !== 'undefined' && window.__slime && window.__slime.noise === 'off') return null;
    if (isPuddle(this.state)) return null; // a puddle makes no sound
    return noiseRecord(this.mapDef, this.state, evaluate);
  }

  /**
   * Draw the word at the top left of the map, one letter per unit, in the word's own inks.
   * A map that is not listening has no word. The map's song thins with it (`"thin"`).
   */
  refreshNoise() {
    const rec = this.noiseRec();
    let hud = this.noiseHud;
    if (hud && (!rec || hud.word !== rec.word || !hud.back.active)) {
      hud.back.destroy();
      for (const t of hud.letters) t.destroy();
      hud = this.noiseHud = null;
    }
    if (!rec) { audioCall('setMusicThin', 0); return; }
    if (!hud) {
      const back = this.add.rectangle(4, 4, rec.max * 8 + 8, 12, 0x10101c, 0.9).setOrigin(0, 0).setScrollFactor(0).setDepth(DEPTH.OVER + 40).setStrokeStyle(1, 0x5c6068);
      back.isFx = true;
      const letters = [...rec.word].map((ch, i) => {
        const t = this.add.text(8 + i * 8, 6, ch, { fontFamily: PIXEL_FONT, fontSize: '8px', color: WORD_INK.dark, resolution: 1 }).setScrollFactor(0).setDepth(DEPTH.OVER + 41);
        t.isFx = true;
        return t;
      });
      hud = this.noiseHud = { back, letters, word: rec.word, lit: -1 };
    }
    const lit = shown(this.state, rec);
    if (hud.lit !== lit) {
      hud.lit = lit;
      hud.letters.forEach((t, i) => t.setColor(letterInk(i, lit, rec.max, rec.colors)));
    }
    audioCall('setMusicThin', thinLevel(this.state, rec));
  }

  /**
   * Light letters (or, with a negative number, put some out), redraw the word, and call the Shush when the last
   * one lights. True when it did.
   */
  lightLetters(rec, n) {
    const r = addLetters(this.state, rec, n);
    if (!r.delta) return false;
    if (r.delta > 0) audioCall('sfx', 'letter_on', { volume: 0.5 });
    this.refreshNoise();
    if (!r.shush) return false;
    this.shushDone = this.fieldShush(rec);
    return true;
  }

  /**
   * Something with a price was done (`"loud": n` on an option, an entity or an exit; `{"noise": {"act": n}}`): light
   * its letters, and when that fills the word wait for the Shush to be over.
   */
  async loudAct(n) {
    const rec = this.noiseRec();
    if (!rec || !(n > 0) || this.shushing) return;
    if (this.lightLetters(rec, n)) await this.shushDone;
  }

  /** One frame with the player in control: loud things in earshot light letters, and quiet puts them out. */
  tickNoise(delta) {
    const rec = this.noiseRec();
    if (!rec || rec.hold !== null || this.shushing) return;
    const p = this.player;
    const sources = [];
    for (const e of this.entities.values()) {
      const n = e.def && e.def.noise;
      if (!n || e === p || !e.active || e.type === 'follower') continue;
      if (tilesApart(e.tileX, e.tileY, p.tileX, p.tileY) <= (n.radius ?? FIELD.nearTiles)) sources.push({ id: e.id, every: n.every, sfx: n.sfx });
    }
    const n = this.meter.tick(delta, { sources, running: p.moving && this.lastStepSpeed === 'run' });
    if (n > 0) audioCall('sfx', sources[0].sfx || 'squeak', { volume: 0.6 });
    if (n) this.lightLetters(rec, n);
  }

  /** The player finished a step of their own: a run, or a creaky board, lights letters. True on a Shush. */
  stepNoise() {
    const rec = this.noiseRec();
    if (!rec || rec.hold !== null || this.shushing) return false;
    const p = this.player;
    let creak = rec.creak.length > 0 && tileNamesAt(this.mapDef, p.tileX, p.tileY).some((name) => rec.creak.includes(name));
    if (!creak) for (const e of this.entities.values()) if (e !== p && e.def && e.def.creak && e.active && e.tileX === p.tileX && e.tileY === p.tileY) { creak = true; break; }
    if (creak) audioCall('sfx', 'squeak', { volume: 0.6, pitch: 0.5 });
    const n = this.meter.step({ ran: this.lastStepSpeed === 'run', creak });
    return n ? this.lightLetters(rec, n) : false;
  }

  /**
   * Ten letters on the field is a Shush: the word (or the map's `text` for it) fills the screen, the room holds still, and every enemy within
   * eight tiles gives chase. A fight that starts inside that chase opens with the band SHUSHED (startBattle). The
   * chase ends at the fight (onEnemyTouch puts the enemy back to what it was doing), or when the band leaves the map.
   */
  async fieldShush(rec) {
    if (this.shushing) return;
    this.shushing = true;
    this.lockInput(true);
    const mapId = this.mapId;
    try {
      setLetters(this.state, rec.reset, rec.max);
      this.meter.reset();
      if (rec.counter) this.state.inc(`vars.${rec.counter}`, 1);
      audioCall('sfx', 'shush');
      const own = rec.text !== rec.word; // a map with its own word for it does not borrow the Library's art
      await services.ui.bigWord({ word: own ? rec.text.toLowerCase() : 'shh', text: own ? rec.text : `${rec.word}!`, fill: true, ms: scaleMs(FIELD.freezeMs), shake: scaleMs(300) });
      if (mapId !== this.mapId || !this.player) return;
      this.refreshNoise();
      if (rec.line) services.ui.toast(rec.line, readMs(rec.line));
      for (const e of this.entities.values()) {
        if (e.type !== 'enemy' || e.engaged || !e.active) continue;
        if (tilesApart(e.tileX, e.tileY, this.player.tileX, this.player.tileY) > FIELD.chaseTiles) continue;
        if (!e.shushFrom) e.shushFrom = { behavior: e.behavior, sight: e.sight };
        e.behavior = 'chase';
        e.sight = Math.max(e.sight || 0, FIELD.chaseSight);
        e.shushChase = true;
        e.nextThink = 0;
        e.showEmote('!', 500);
      }
    } finally {
      this.shushing = false;
      this.lockInput(false);
    }
    if (rec.onShush && this.scripts(rec.onShush) && mapId === this.mapId && !this.leaving) await this.runner.run(rec.onShush, { hook: 'shush' });
  }

  /**
   * `{"noise": …}` from a script: `letters` sets them, `add` lights some (or puts some out) and stops one short of
   * a Shush, `fade` puts them all out.
   */
  scriptNoise({ letters, add, fade, fall } = {}) {
    if (fall) { this.dropWord(); return; }
    const rec = this.noiseRec();
    const max = rec ? rec.max : 10;
    if (letters !== undefined) setLetters(this.state, letters, max);
    else if (fade) setLetters(this.state, 0);
    else if (add && rec) {
      const before = shown(this.state, rec);
      const after = setLetters(this.state, Math.min(max - 1, before + add), max);
      if (after > before) audioCall('sfx', 'letter_on', { volume: 0.5 });
    }
    this.meter.reset();
    this.refreshNoise();
  }

  /**
   * A map's `ambient` (ARCHITECTURE §4): a looping SFX. The recipe reports its length, so it is re-fired
   * 300 ms before it ends; the scene clock pauses while Explore sleeps for a battle, and so does the loop.
   */
  startAmbient(id) {
    this.stopAmbient();
    if (!id) return;
    const fire = () => {
      const d = audioCall('sfx', id);
      if (!(d > 0)) { this.stopAmbient(); return; } // unknown recipe (the engine warned) or the silent shim
      this.ambientTimer = this.time.delayedCall(Math.max(100, d * 1000 - 300), fire);
    };
    fire();
  }

  stopAmbient() {
    if (this.ambientTimer) { this.ambientTimer.remove(); this.ambientTimer = null; }
  }

  /**
   * The leader's map sheet follows the story flags (DESIGN.md "Lucky's color on the map"): `lucky_rage`
   * from `flags.luckyRageLocked` on, for the rest of the chapter, so a map change or CONTINUE keeps it.
   * Scripts still swap sheets freely on top of this (`{"sprite"}`).
   */
  /**
   * `sheet` as its party member wears it (engine/Gear.js). `who` is an entity or an entity definition: the
   * player is the leader, and any entity whose id is a party member's (a follower, or the map NPC standing
   * in for one) is that member. Anyone else gets `sheet` back.
   */
  dressSheet(sheet, who) {
    if (!sheet || !who || !this.state) return sheet;
    const party = this.state.party;
    const m = who.type === 'player' ? leaderOf(this.state) : party.get(who.id);
    return m ? dressedSheet(this, this.manifest, sheet, m.equip) : sheet;
  }

  /** The sheet a color variant recolors (`lucky_rage` → `lucky`). */
  gearRootOf(sheet) { return gearRoot(this.manifest, sheet); }

  /** Redraw every party member's sprite when what the party has on (or who is in it) changed. */
  refreshGear() {
    const sig = gearSignature(this.state.party);
    if (sig === this.gearSig) return;
    this.gearSig = sig;
    for (const e of new Set([...this.entities.values(), ...this.followers])) e.refreshGear();
  }

  playerSheet(base, id = null) {
    if (isPuddle(this.state) && base === 'lucky' && this.manifest && this.manifest[PUDDLE_SHEET]) return PUDDLE_SHEET;
    // A status the leader carries wins (Lucky, BRUISED): it is what happened to them last.
    const carried = this.carriedSheet(id);
    if (carried) return carried;
    const stance = this.stanceSheet(id);
    if (stance) return stance;
    if (base === 'lucky' && this.state.flags.luckyRageLocked && this.manifest && this.manifest.lucky_rage) return 'lucky_rage';
    return base;
  }

  /**
   * Run onFirstEnter / onEnter hooks for the current map. Both accept a script id or an array of
   * `{ "script", "condition"?, "once"? }` entries (DESIGN.md E16); `once` is remembered in
   * flags.onenter_<map>_<script>.
   */
  async enterMap() {
    const def = this.mapDef;
    if (!def) return;
    const flag = `visited_${this.mapId}`;
    const first = !this.state.flags[flag];
    if (first) this.state.set(`flags.${flag}`, true);
    const { runner } = this;
    if (first) await this.runHooks(def.onFirstEnter, 'first');
    if (runner.destroyed) return; // started over in the middle of it
    await this.runHooks(def.onEnter, 'enter');
  }

  async runHooks(hooks, kind) {
    if (!hooks || this.mapDef === null) return;
    const list = Array.isArray(hooks) ? hooks : [hooks];
    const mapId = this.mapId;
    const { runner } = this;
    for (const h of list) {
      if (mapId !== this.mapId || runner.destroyed) return; // a hook teleported away, or the scene started over
      const entry = typeof h === 'string' ? { script: h } : h;
      if (!entry || !entry.script) continue;
      if (entry.condition && !evaluate(entry.condition, this.state)) continue;
      if (entry.once) {
        const f = `onenter_${mapId}_${entry.script}`;
        if (this.state.flags[f]) continue;
        this.state.set(`flags.${f}`, true);
      }
      await this.runner.run(entry.script, { hook: kind });
    }
  }

  /**
   * Fade out, swap map, fade in, run enter hooks (ARCHITECTURE §12.3). `{ fade: false }` cuts.
   */
  async changeMap(mapId, x, y, facing, { fade = true } = {}) {
    if (this.transitioning) return;
    this.transitioning = true;
    const { runner } = this;
    try {
      if (fade) await services.ui.fade('out', scaleMs(FADE_MS));
      if (runner.destroyed) return; // the scene started over in the dark: this map change belonged to the old run
      this.loadMap(mapId, x, y, facing);
      if (fade) await services.ui.fade('in', scaleMs(FADE_MS));
    } finally {
      if (!runner.destroyed) this.transitioning = false;
    }
    if (runner.destroyed) return;
    await this.enterMap();
  }

  /** Create/destroy conditional entities (and the night overlay) so they match the current state. */
  refreshConditions() {
    if (!this.mapDef) return;
    for (const e of this.mapDef.entities || []) {
      if (e.type === 'exit' || e.type === 'trigger') continue;
      const want = evaluate(e.condition, this.state) && !this.despawned.has(e.id);
      const cur = this.entities.get(e.id);
      const have = !!cur && cur.type !== 'follower';
      if (want && !have) {
        if (cur) this.entities.delete(e.id); // a follower was parked under this id; the map NPC wins
        this.entities.set(e.id, new Entity(this, e));
      } else if (!want && have && !cur.temporary && !cur.claimed) {
        // (`claimed`: a helper is on the way to pick it up. It is booked already, and it goes when they get there.)
        cur.destroy();
        this.entities.delete(e.id);
      }
    }
    this.refreshWords();
    this.refreshLying();
    this.refreshOverlay();
    this.refreshPuddle();
    this.refreshClauses();
    this.refreshLean();
    this.refreshSlow();
    this.refreshFollowers();
    this.refreshDeadline();
    this.refreshNoise();
  }

  /**
   * Words stay where they land (docs/STORY_BIBLE.md "The whole game"). A map's `"words": [{ "word": "thud",
   * "x": 18, "y": 7, "condition": "flags.eternityDone" }]` are the letters of a sound effect lying on the floor as
   * scenery: drawn where `{"word": …}` rests one, under everybody's feet, with nothing to bump into and nothing
   * to read. A word that lands on its own tile in a cutscene is kept, so it never blinks.
   */
  refreshWords() {
    for (const w of (this.mapDef && this.mapDef.words) || []) {
      const id = landedId(w);
      const cur = this.landed.get(id);
      const want = evaluate(w.condition, this.state);
      if (want && !cur && this.textures.exists(`word_${w.word}`)) {
        this.landed.set(id, this.add.image(w.x * TILE + TILE / 2, w.y * TILE, `word_${w.word}`, 0).setOrigin(0.5, 1).setDepth(LANDED_DEPTH));
      } else if (!want && cur && !cur.fell) {
        cur.destroy();
        this.landed.delete(id);
      }
    }
  }

  /** A map's `"lying": [{ "id": "void_where", "x": 24, "y": 15, "condition": "…" }]`: clauses on the floor as scenery. */
  refreshLying() {
    for (const w of (this.mapDef && this.mapDef.lying) || []) {
      const key = `clause:${w.id}@${w.x},${w.y}`;
      const cur = this.landed.get(key);
      const want = evaluate(w.condition, this.state);
      if (want && !cur) this.landed.set(key, this.lyingClause(w));
      else if (!want && cur && !cur.fell) { cur.destroy(); this.landed.delete(key); }
    }
  }

  lyingClause({ id, x, y }) {
    const c = clauseOf(this.gameData, id);
    const box = clauseBlock(this, 0, 0, c ? c.text : id);
    box.setPosition(Math.round(x * TILE + TILE / 2 - box.blockW / 2), y * TILE + TILE - box.blockH).setDepth(LANDED_DEPTH).setAlpha(LYING_ALPHA);
    return box;
  }

  /** `{"clause": …}`: said on the open map. It hangs in front of Lucky, swings, hits, and lies where it lands. */
  async showClause({ id, x, y, hit = null }) {
    const c = clauseOf(this.gameData, id);
    if (!c) return;
    const p = this.player;
    const tween = (cfg) => new Promise((resolve) => this.tweens.add({ ...cfg, onComplete: resolve }));
    const pause = (ms) => new Promise((resolve) => this.time.delayedCall(scaleMs(ms), resolve));
    const box = clauseBlock(this, 0, 0, c.text);
    const w = box.blockW, h = box.blockH;
    const view = this.cameras.main.worldView;
    const sx = Math.round(Math.max(view.x + 4, Math.min(view.right - w - 4, p.x - w / 2)));
    const sy = Math.round(Math.max(view.y + 4, p.y - 40 - h));
    box.setPosition(sx, sy).setDepth(DEPTH.OVER + 5);
    // The letters go solid one after another: the words first, and the block round them when they are all there.
    const [slab, ...rows] = box.list;
    slab.setVisible(false);
    const full = rows.map((r) => r.text);
    rows.forEach((r) => { r.setText(''); r.setInk('#ff5fd2'); });
    for (let i = 0; i < rows.length; i++) for (let k = 2; k <= full[i].length + 1; k += 2) {
      rows[i].setText(full[i].slice(0, k));
      audioCall('sfx', 'clause_solid', { volume: 0.25 });
      await pause(45);
    }
    rows.forEach((r) => r.setInk(CLAUSE_INK));
    slab.setVisible(true);
    await pause(400);
    const mark = hit ? this.entities.get(hit) : null;
    if (mark) {
      const mx = Math.round(mark.x - w / 2), my = Math.round(mark.y - 20 - h / 2);
      audioCall('sfx', 'door_whoosh');
      await tween({ targets: box, x: sx - (Math.sign(mx - sx) || 1) * 28, angle: -8, duration: scaleMs(220), ease: 'Quad.easeOut' });
      await tween({ targets: box, x: mx, y: my, angle: 6, duration: scaleMs(150), ease: 'Quad.easeIn' });
      audioCall('sfx', 'crash_big');
      this.shake(scaleMs(300), 0.02);
      const dir = Math.sign(mx - sx) || 1;
      this.tweens.add({ targets: mark, x: mark.x + dir * 40, y: mark.y + 6, angle: dir * 200, duration: scaleMs(420), ease: 'Quad.easeOut', onComplete: () => { if (mark.active) mark.setVisible(false).setAngle(0); } });
    }
    const lx = Math.round(x * TILE + TILE / 2 - w / 2), ly = y * TILE + TILE - h;
    await tween({ targets: box, x: lx, y: ly, angle: 0, duration: scaleMs(380), ease: 'Bounce.easeOut' });
    box.setPosition(lx, ly).setDepth(LANDED_DEPTH);
    audioCall('sfx', 'thud');
    this.shake(scaleMs(160), 0.01);
    const key = `clause:${id}@${x},${y}`;
    if (((this.mapDef && this.mapDef.lying) || []).some((l) => l.id === id && l.x === x && l.y === y) && !this.landed.has(key)) { box.fell = true; this.landed.set(key, box); this.tweens.add({ targets: box, alpha: LYING_ALPHA, delay: scaleMs(900), duration: scaleMs(900) }); } else box.destroy();
  }

  spawnEntity(def) {
    const cur = this.entities.get(def.id);
    if (cur && cur.type === 'follower') this.entities.delete(def.id);
    else if (cur) this.despawnEntity(def.id);
    const e = new Entity(this, def);
    e.temporary = true;
    this.entities.set(def.id, e);
    this.despawned.delete(def.id);
    this.refreshFollowers();
    return e;
  }

  despawnEntity(id) {
    const e = this.entities.get(id);
    if (!e || e === this.player) return;
    if (e.type === 'follower') { e.setVisible(false); e.hiddenByScript = true; return; }
    e.destroy();
    this.entities.delete(id);
    this.despawned.add(id);
    this.refreshFollowers();
  }

  /** Counter-based so nested scripts/encounters can each lock and unlock. */
  lockInput(on) {
    this.lockCount = on ? this.lockCount + 1 : Math.max(0, this.lockCount - 1);
    if (on) this.steering.reset();
  }

  /** The map's own collision: its solid tiles and its edges. */
  mapBlocked(tx, ty) {
    return !this.built || (isSolidAt(this.built, tx, ty) && !isCovered(this.state, this.mapDef, tx, ty) && !isRoof(this.state, this.mapDef, tx, ty));
  }

  isBlocked(tx, ty, self) {
    // In solo the player has a second strip to walk on and tiles only a roll reaches (engine/Solo.js).
    if (this.solo && self === this.player) return this.solo.blocked(tx, ty);
    if (self === this.player && isPuddle(this.state) && isGap(this.mapDef, tx, ty)) return false;
    if (self && self.def && self.def.floats) { if (!isOpenGap(this.state, this.mapDef, tx, ty)) return true; }
    else if (this.mapBlocked(tx, ty)) return true;
    for (const e of this.entities.values()) {
      if (e === self || !e.solid) continue;
      if (e.occupies(tx, ty)) return true;
    }
    return false;
  }

  // ---- the puddle (docs/chapters/CH05_DESIGN.md "Lucky as a puddle") ----------------------------------------

  /** True when the player is a puddle in one of the map's gaps: nothing sees them there. */
  inGap(tx = this.player && this.player.tileX, ty = this.player && this.player.tileY) {
    return !!this.player && isPuddle(this.state) && isGap(this.mapDef, tx, ty);
  }

  /** The flag moved: the player's sheet, the scan and the room's talk follow it. */
  refreshPuddle() {
    const def = this.mapDef;
    const on = isPuddle(this.state);
    if (this.player && on !== this.puddleForm) {
      this.puddleForm = on;
      const m = leaderOf(this.state);
      if (m) this.refreshFieldSheet(m.id);
    }
    const scan = !!def.beams && (!def.beams.condition || evaluate(def.beams.condition, this.state));
    if (scan && !this.beams) this.beams = new BeamField(this, def.beams);
    else if (!scan && this.beams) { this.beams.destroy(); this.beams = null; }
    if (def.chatter && !this.chatter) {
      this.chatter = new Chatter(def.chatter, {
        pick: (sets) => currentChatter(sets, evaluate, this.state),
        // Where the box is cover from the scan it stays over the floor it covers, whoever is standing there.
        say: (line) => services.ui.live(this.runner.sayOpts(line.text, { ...line, live: !!def.beams })),
        isOpen: () => services.ui.isLive(),
        hush: () => services.ui.closeLive(),
        done: (set) => this.state.set(set.once, true),
      });
    }
  }

  /** The floor leans while the map says so (engine/Lean.js). What has just come loose starts where the rest of it is. */
  refreshLean() {
    const def = this.mapDef.lean;
    const on = !!def && (!def.condition || evaluate(def.condition, this.state));
    if (on && !this.lean) this.lean = new LeanField(this, def);
    else if (on) this.lean.adopt();
    else if (this.lean) { this.lean.destroy(); this.lean = null; }
  }

  /** The map is on Kurt's beat (`"slowBeat"`), or it is not. */
  refreshSlow() {
    const def = this.mapDef.slowBeat;
    const on = !!def && (def === true || !def.condition || evaluate(def.condition, this.state));
    if (on && !this.slow) this.slow = new SlowGround(this, def === true ? {} : def);
    else if (!on && this.slow) { this.slow.destroy(); this.slow = null; }
    if (this.slow) this.slow.refresh();
  }

  /** `{"leader": "diego"}`: somebody else walks in front. The two of them trade places where they stand. */
  setLeader(id) {
    const was = leaderOf(this.state);
    this.state.vars.leader = id || null;
    const now = leaderOf(this.state);
    if (!this.player || !now || now === was) return;
    const f = this.follower(now.id);
    const at = f && f.visible && !f.shadowed ? { x: f.tileX, y: f.tileY, facing: f.facing } : null;
    const from = { x: this.player.tileX, y: this.player.tileY, facing: this.player.facing };
    const chars = this.gameData.characters.characters;
    if (!this.mapDef.playerSheet) this.player.setSheet(this.playerSheet(chars[now.id] ? chars[now.id].sprite : now.id, now.id));
    if (at) { this.player.setTile(at.x, at.y); this.player.face(at.facing); }
    this.refreshFollowers();
    const back = was ? this.follower(was.id) : null;
    if (back && at) { back.setTile(from.x, from.y); back.face(from.facing); }
    this.state.setPosition(this.mapId, this.player.tileX, this.player.tileY, this.player.facing);
  }

  /** Pour, or stand up. */
  setPuddle(on) {
    this.state.set(`flags.${PUDDLE_FLAG}`, !!on);
    audioCall('sfx', on ? 'squelch' : 'slime_pop');
    this.refreshConditions();
  }

  /**
   * CONFIRM as a puddle. What a puddle can use, it uses. With the verb, on open floor, it stands Lucky up, whatever is
   * in front of them; in a gap there is no room to, and it says so. Without the verb there are only no hands.
   */
  puddleInteract(tx, ty) {
    const verb = canPour(this.state);
    for (const e of this.entities.values()) {
      if (e === this.player || e.type === 'follower' || !e.occupies(tx, ty) || !(e.def.script || e.type === 'save')) continue;
      if (e.def.puddle && e.def.script) { this.hints.markLooked(e); this.runner.run(e.def.script, { entity: e }); return true; }
      if (verb) break;
      this.runner.run([{ say: 'No hands.', who: 'narrator' }], { scriptId: 'no_hands' });
      return true;
    }
    if (!verb) return false;
    if (this.inGap()) this.puddleTip('Slide out first. Then CONFIRM stands you up.');
    else this.setPuddle(false);
    return true;
  }

  /** One line on how a puddle works, never two at once. */
  puddleTip(text) {
    if (!services.ui.debugState().toast) services.ui.toast(text, readMs(text), { tip: true });
  }

  /** CONFIRM facing a gap, with the verb. It always asks first. True when it answered. */
  pourInto(tx, ty) {
    if (!canPour(this.state) || this.solo || !isGap(this.mapDef, tx, ty)) return false;
    if (this.mapDef.slow && evaluate(this.mapDef.slow, this.state)) return false; // the last walk is on two feet
    const pour = () => {
      this.setPuddle(true);
      this.puddleTip('You are a puddle. On open floor, CONFIRM stands you up.');
      return this.player.step(this.player.facing, 'puddle');
    };
    const e = [...this.entities.values()].find((o) => o !== this.player && o.type !== 'follower' && o.def.script && o.occupies(tx, ty));
    this.lockInput(true);
    services.ui.choice(e ? ['[Look]', '[Pour]'] : ['[Pour]', '[Leave it]'], { cancelIndex: 2 }).then((i) => {
      this.lockInput(false);
      if (i === (e ? 1 : 0)) pour(); else if (e && i === 0) this.answer(e);
    });
    return true;
  }

  /** The text box over the floor, while a live one is open (engine/Beams.js). */
  boxOpen() { return !!services.ui && services.ui.isLive(); }

  /** The scan had them: it says what it thinks it saw, and Lucky is back under the last gap they were in. */
  async scanned(def, back) {
    if (def.counter) this.state.inc(`vars.${def.counter}`, 1);
    audioCall('sfx', 'zap', { volume: 0.5 });
    if (def.say && !services.ui.debugState().toast) services.ui.toast(def.say, readMs(def.say));
    const p = this.player;
    while (p.active && p.moving) await new Promise((resolve) => this.time.delayedCall(16, resolve));
    if (p !== this.player || !p.active) return;
    if (back) { p.setTile(back.x, back.y); this.state.setPosition(this.mapId, back.x, back.y, p.facing); }
  }

  /**
   * Lucky under a text box: a faint mark on the box shows where they are, and the map's `underBox` lines are said, each
   * once: `{ "flag", "text" }` is a small note over the box; `{ "flag", "who", "script" }` waits for `who` to be the
   * one talking and runs a script.
   */
  updateUnderBox(inControl) {
    const ui = services.ui;
    if (!ui || !ui.liveMark) return;
    const p = this.player;
    const cam = this.cameras.main;
    const under = inControl && isPuddle(this.state) && ui.isLive() && p.y - 4 - cam.scrollY >= 160;
    ui.liveMark(under ? { x: Math.round(p.x - cam.scrollX), y: Math.round(p.y - cam.scrollY) } : null);
    if (!under) return;
    for (const l of this.mapDef.underBox || []) {
      if (this.state.flags[l.flag] || (l.condition && !evaluate(l.condition, this.state)) || (l.who && ui.liveWho() !== l.who)) continue;
      this.state.set(`flags.${l.flag}`, true);
      if (l.script) this.runner.run(l.script); else ui.liveNote(l.text, readMs(l.text));
      return;
    }
  }

  // ---- [Shout] (docs/chapters/CH07_DESIGN.md "On the map") ---------------------------------------------------

  clearClauses() {
    for (const b of this.clauseBlocks) b.box.destroy();
    this.clauseBlocks = [];
    if (this.clauseGhost) { this.clauseGhost.destroy(); this.clauseGhost = null; }
  }

  /** The blocks the save has in this map's gaps, drawn once each. */
  refreshClauses() {
    const want = blocksOf(this.state, this.mapDef);
    if (this.clauseBlocks.length === want.length) return;
    this.clearClauses();
    for (const b of want) this.clauseBlocks.push({ ...b, box: this.drawClause(b) });
  }

  drawClause(b) {
    const c = clauseOf(this.gameData, b.id);
    return clauseFloor(this, b.x * TILE, b.y * TILE - 2, c ? c.text : '', { tiles: c ? c.tiles : b.n, n: b.n, dir: b.dir }).setDepth(LANDED_DEPTH);
  }

  /** CONFIRM at the edge of a gap, or at the end of a pier: the bank, and what is said goes solid. */
  shoutInto() {
    if (this.solo || !canShout(this.state)) return false;
    const spot = this.shoutSpot();
    if (!spot) return false;
    this.shout(spot);
    return true;
  }

  /** Where a clause shouted from here would go, or null (engine/Clause.js `shoutAt`). */
  shoutSpot() {
    const p = this.player;
    const taken = (x, y) => [...this.entities.values()].some((e) => e !== p && e.solid && e.occupies(x, y));
    return shoutAt(this.state, this.mapDef, p.tileX, p.tileY, p.facing, taken);
  }

  async shout(spot) {
    const lucky = this.state.party.get('lucky');
    const riffs = this.gameData.riffs;
    const rows = shoutRows(this.state, this.gameData, lucky);
    if (!rows.length) return;
    this.lockInput(true);
    try {
      const id = await services.ui.terms({
        mode: 'shout', rows, room: spot.room, breath: breathNow(lucky, riffs), max: breathMax(lucky, riffs), at: this.lastClause,
        onHover: (c) => this.ghostClause(spot, c),
      });
      const c = rows.find((r) => r.id === id);
      if (!c) return;
      this.lastClause = id;
      setBreath(lucky, riffs, breathNow(lucky, riffs) - c.breath);
      await this.sayBlock(spot, c);
    } finally { this.lockInput(false); }
  }

  /** Where the clause under the cursor would reach. */
  ghostClause(spot, c) {
    if (this.clauseGhost) { this.clauseGhost.destroy(); this.clauseGhost = null; }
    if (!c || !this.player) return;
    const n = Math.min(c.tiles, spot.room);
    const x = spot.dir > 0 ? spot.x : spot.x - n + 1;
    this.clauseGhost = this.add.rectangle(x * TILE, spot.gap.y * TILE + 1, n * TILE, TILE - 2, 0xff5fd2, c.disabled ? 0.12 : 0.3).setOrigin(0, 0).setStrokeStyle(1, 0xff5fd2, 0.8).setDepth(LANDED_DEPTH);
  }

  /** The block leaves Lucky's mouth and lands in the gap a tile at a time. What does not fit breaks off and floats away. */
  async sayBlock(spot, c) {
    const p = this.player;
    const sheet = p.sheet;
    const facing = p.facing;
    // The mood the map has them in comes along (`lucky_resolve` screams in `lucky_scream_resolve`).
    const scream = [`${SCREAM_SHEET}${String(sheet).replace(/^lucky/, '')}`, SCREAM_SHEET].find((k) => this.manifest && this.manifest[k]);
    if (scream) { p.setSheet(scream); p.face(facing); }
    const laid = layClause(this.state, this.mapDef, spot, c);
    const box = this.drawClause({ ...laid, y: spot.gap.y });
    this.clauseBlocks.push({ gap: spot.gap.id, y: spot.gap.y, ...laid, box });
    for (let k = 1; k <= laid.n; k++) {
      box.reveal(k);
      audioCall('sfx', 'clause_solid', { volume: 0.3 });
      await new Promise((resolve) => this.time.delayedCall(scaleMs(60), resolve));
    }
    this.shake(scaleMs(120), 0.01, 1);
    if (p.active && p.sheet !== sheet) { p.setSheet(sheet); p.face(facing); }
    if (c.tiles > laid.n) this.floatAway(clauseRest(this, box).setDepth(LANDED_DEPTH), spot.dir);
  }

  /** The end of a clause that was longer than its gap. */
  floatAway(rest, dir) {
    this.tweens.add({ targets: rest, x: rest.x + dir * 24, y: rest.y - 40, alpha: 0, duration: scaleMs(1600), ease: 'Quad.easeIn', onUpdate: () => { rest.x = Math.round(rest.x); rest.y = Math.round(rest.y); }, onComplete: () => rest.destroy() });
  }

  // ---- followers (E14) ---------------------------------------------------------------------------

  get followersEnabled() { return !!this.mapDef && this.mapDef.followers !== false && !this.solo && !isPuddle(this.state); }

  /** A follower by party member id (hidden ones included). */
  follower(id) { return this.followers.find((f) => f.memberId === id) || null; }

  /**
   * Make the follower list match the party (members after the leader). A follower is parked in
   * `entities` under its member id so scripts can `move`/`face`/`anim` it, unless a map NPC or a
   * script `spawn` already uses that id — then the follower hides until that entity goes away. A map NPC under
   * another id that is one of the band says so (`"member": "sticky"`): nobody is in two places. When it goes, the
   * follower joins the line from where it stood.
   */
  refreshFollowers() {
    if (!this.player || !this.mapDef) return;
    // A benched member is in the band and not in the line (`{"party": {"bench": id}}`).
    const want = this.followersEnabled ? this.state.party.members.filter((m) => m !== leaderOf(this.state) && !isBenched(this.state, m.id)).map((m) => m.id) : [];
    for (const f of [...this.followers]) {
      if (want.includes(f.memberId)) continue;
      if (this.entities.get(f.memberId) === f) this.entities.delete(f.memberId);
      f.destroy();
      this.followers.splice(this.followers.indexOf(f), 1);
    }
    want.forEach((id, i) => {
      let f = this.follower(id);
      if (!f) {
        const prev = i === 0 ? this.player : this.followers[i - 1] || this.player;
        f = new Entity(this, {
          id, type: 'follower', sprite: this.followerSheet(id),
          x: prev.tileX, y: prev.tileY, facing: prev.facing,
        });
        f.memberId = id;
        f.wantSheet = f.sheet;
        this.followers.splice(i, 0, f);
      } else if (!this.runner.running) {
        // The gait or the weather changed (a flag a script set): the follower changes into it. A sheet a script
        // swapped by hand is left alone until then.
        const want = this.followerSheet(id);
        if (f.wantSheet !== want) f.setSheet(want);
        f.wantSheet = want;
      }
      const other = this.entities.get(id);
      const twin = [...this.entities.values()].find((e) => e.active && e.def && e.def.member === id);
      const shadowed = !!twin || (!!other && other !== f);
      if (shadowed) {
        f.setVisible(false);
        f.shadowed = true;
        f.twinAt = twin ? { x: twin.tileX, y: twin.tileY, facing: twin.facing } : null;
        if (!other) this.entities.set(id, f);
      } else {
        this.entities.set(id, f);
        if (f.shadowed) { const at = f.twinAt || { x: this.player.tileX, y: this.player.tileY, facing: this.player.facing }; f.setTile(at.x, at.y); f.face(at.facing); }
        f.twinAt = null;
        f.shadowed = false;
        if (!this.runner.running) f.hiddenByScript = false;
        f.setVisible(!f.hiddenByScript);
      }
    });
    this.followers.sort((a, b) => want.indexOf(a.memberId) - want.indexOf(b.memberId));
  }

  /** The player changed the band's order (the pause menu): the line re-forms on the tiles it is standing on. */
  reorderFollowers() {
    const inLine = () => this.followers.filter((f) => !f.fetching && !f.twinAt && !f.shadowed && f.visible);
    const before = inLine();
    const spots = before.map((f) => ({ x: f.tileX, y: f.tileY, facing: f.facing }));
    this.refreshFollowers();
    if (before.some((f) => f.moving)) return; // mid-step: they sort themselves out on the next one
    const now = inLine();
    if (now.length === spots.length) now.forEach((f, i) => { f.setTile(spots[i].x, spots[i].y); f.face(spots[i].facing); });
  }

  /** The leader started a step from (fromX, fromY): every follower moves into the tile ahead of it. */
  trailFollowers(fromX, fromY, speed) {
    let tx = fromX, ty = fromY;
    for (const f of this.followers) {
      if (f.fetching || f.twinAt) continue; // off picking something up (helperPickup), or standing on the map: the line closes up without them
      const px = f.tileX, py = f.tileY;
      if (!f.moving && (px !== tx || py !== ty)) {
        const dist = Math.abs(tx - px) + Math.abs(ty - py);
        if (dist > 3) { f.setTile(tx, ty); f.face(this.player.facing); }
        else f.stepToward(tx, ty, speed);
      }
      tx = px; ty = py;
    }
  }

  // ---- night dressing (E17) ----------------------------------------------------------------------

  /** `"overlay": { color, alpha, condition }` at depth 50 (above sprites, below `over`) + `lights`. */
  buildOverlay(def) {
    if (!def.overlay && !(def.lights && def.lights.length)) return;
    const w = this.built.width * TILE, h = this.built.height * TILE;
    if (def.overlay) {
      this.overlay = this.add.rectangle(0, 0, w, h, 0, 0.45).setOrigin(0, 0).setDepth(DEPTH.OVERLAY).setVisible(false);
    }
    for (const l of def.lights || []) {
      const key = l.sprite && this.textures.exists(l.sprite) ? l.sprite : this.ensureLightTexture();
      const obj = this.add.image(l.x * TILE + TILE / 2, l.y * TILE + TILE / 2, key)
        .setDepth(DEPTH.OVERLAY + 1).setBlendMode(Phaser.BlendModes.ADD).setAlpha(l.alpha ?? 0.7).setVisible(false);
      this.lights.push({ def: l, obj });
    }
    this.refreshOverlay();
  }

  ensureLightTexture() {
    if (this.textures.exists(LIGHT_KEY)) return LIGHT_KEY;
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    const rings = [[16, 0x402810], [12, 0x806020], [8, 0xc0a040], [4, 0xffe088]];
    for (const [r, c] of rings) { g.fillStyle(c, 1); g.fillCircle(16, 16, r); }
    g.generateTexture(LIGHT_KEY, 32, 32);
    g.destroy();
    return LIGHT_KEY;
  }

  refreshOverlay() {
    const def = this.mapDef;
    if (!def) return;
    // A list of overlays: the first that holds. `keep: "player"` leaves the leader out of it, in their own color.
    const tint = def.overlay ? [].concat(def.overlay).find((o) => evaluate(o.condition, this.state)) : null;
    const night = !!tint;
    if (this.overlay) {
      this.overlay.setVisible(night);
      if (tint) this.overlay.setFillStyle(hexToInt(tint.color), tint.alpha ?? 0.45);
    }
    this.keepPlayer = !!tint && tint.keep === 'player';
    for (const l of this.lights) {
      const cond = l.def.condition !== undefined ? evaluate(l.def.condition, this.state) : (def.overlay ? night : true);
      l.obj.setVisible(cond);
    }
  }

  // ---- per-frame --------------------------------------------------------------------------------

  update(time, delta) {
    this.state.tick(delta);
    this.tickDeadline(delta);
    this.coverTags();
    if (this.debugText && this.player && this.game.loop.frame % 10 === 0) {
      this.debugText.setText(`${this.mapId} ${this.player.tileX},${this.player.tileY} ${Math.round(this.game.loop.actualFps)}fps`);
    }
    this.updateShake();
    if (!this.player) return;
    this.refreshGear();
    // Hints show only while the player is in control: no cutscene, no window, no fade.
    const inControl = !this.inputLocked && !(this.runner && this.runner.running) && !(services.ui && services.ui.isBusy()) && !this.transitioning;
    this.hints.update(time, !this.inputLocked && !(this.runner && this.runner.running) && !(services.ui && services.ui.isBusy()));
    // The NEXT line: where to go. The kitchen's own strip owns the foot of the screen while she is on.
    if (this.nextLine) this.nextLine.update(time, inControl && !this.solo);
    this.breathClock.tick(delta, inControl && !this.player.moving, termsOn(this.state.flags) ? this.state.party.get('lucky') : null, this.gameData.riffs);
    this.gapGlints.update(time, inControl && !this.solo && !isPuddle(this.state) && canPour(this.state));
    const shouts = inControl && !this.solo && canShout(this.state);
    this.gapMarks.update(time, shouts, shouts && !this.player.moving && !!this.shoutSpot());
    if (this.chatter) this.chatter.update(delta, inControl);
    this.updateUnderBox(inControl);
    if (this.beams) this.beams.update(delta, inControl);
    if (this.lean) this.lean.update(delta, inControl);
    if (this.slow) this.slow.update(inControl);
    // A clock that has reached its floor runs its script, once the player is standing on a tile.
    if (this.floorScript && inControl && !this.inputLocked && !this.player.moving) { const id = this.floorScript; this.floorScript = null; this.runner.run(id); return; }
    const frozen = this.inputLocked;
    if (!frozen) for (const e of this.entities.values()) if (e !== this.player) e.updateBehavior(time);
    if (this.solo && (this.inputLocked || (this.runner && this.runner.running) || (services.ui && services.ui.isBusy()))) { this.solo.update(time, true); return; }
    if (this.inputLocked) return; // re-read: a behavior above may have started an encounter (lockInput) this frame
    this.tickNoise(delta);
    if (this.inputLocked) return; // the last letter lit: the room is holding still

    const input = services.input;
    // Solo: her own moves, her own confirm, and no pause menu.
    if (this.solo) { this.solo.update(time, false); return; }
    if (input.justPressed('menu')) { this.openMenu(); return; }
    if (input.justPressed('confirm') && !this.player.moving) { this.interact(); return; }
    if (this.player.moving) { this.steering.during(input); return; }
    const move = this.steering.next(input, time, this.player.facing);
    if (!move) return;
    const { dir } = move;
    if (!move.walk) { this.player.face(dir); return; }
    const speed = isPuddle(this.state) ? 'puddle' : this.mapDef.slow && evaluate(this.mapDef.slow, this.state) ? 'slow' : input.isDown('run') ? 'run' : 'walk';
    this.player.step(dir, this.lean ? leanStepMs(speed, dir, this.lean.down) : speed, { ghost: false });
  }

  /**
   * `confirm` while facing an entity with a script, or a save point. `only: 'script'` looks and does nothing else
   * (solo: nobody turns to face her, nothing is fought, nothing is saved). Returns true when something answered.
   */
  interact({ only = null } = {}) {
    const [dx, dy] = DELTA[this.player.facing];
    const tx = this.player.tileX + dx, ty = this.player.tileY + dy;
    if (!only && isPuddle(this.state)) return this.puddleInteract(tx, ty);
    if (!only && this.pourInto(tx, ty)) return true;
    if (!only && this.shoutInto()) return true;
    if (!only && this.slow && this.slow.take()) return true;
    for (const e of this.entities.values()) {
      if (e === this.player || e.type === 'follower' || !e.occupies(tx, ty)) continue;
      if (only === 'script') {
        if (e.def.script && this.scripts(e.def.script)) { this.hints.markLooked(e); this.runner.run(e.def.script, { entity: e }); return true; }
        continue;
      }
      if (e.type === 'enemy') { this.onEnemyTouch(e, { initiator: 'player', emote: false }); return true; }
      if (e.type === 'npc' && !e.moving) e.faceToward(this.player);
      if (e.def.script) { this.answer(e); return true; }
      if (e.type === 'save') { this.runSave(e); return true; }
    }
    if (!only && this.slow && this.slow.listen()) return true;
    // A vehicle map's button (`"onConfirm": "<script>"`): CONFIRM with nothing in front of it.
    if (!only && this.mapDef.onConfirm) { this.runner.run(this.mapDef.onConfirm); return true; }
    return false;
  }

  /** An entity answers CONFIRM with its script. One with a price (`"loud": n`) lights its letters first. */
  answer(e) {
    this.hints.markLooked(e);
    if (!e.def.loud) return this.runner.run(e.def.script, { entity: e });
    return this.runner.run([{ noise: { act: e.def.loud } }, { run: e.def.script }], { entity: e, scriptId: e.def.script });
  }

  /** Through an exit. A door with a price lights its letters before it opens. */
  async useExit(z) {
    if (z.loud && this.noiseRec()) {
      const mapId = this.mapId;
      this.lockInput(true);
      try { await this.loudAct(z.loud); } finally { this.lockInput(false); }
      if (mapId !== this.mapId || this.leaving) return;
    }
    await this.changeMap(z.to.map, z.to.x, z.to.y, z.to.facing);
  }

  /** Bajonka's clipboard for a `save` entity (interact, or SAVE in the pause menu next to her). */
  runSave(e) {
    this.player.faceToward(e);
    // A save point with a script of its own runs that (Chapter 3: `ch03_save`, the contract gag and the new page).
    if (e.def.script && this.scripts(e.def.script)) return this.runner.run(e.def.script, { entity: e });
    return this.runner.run([
      { sfx: 'sneeze' },
      { say: 'Bajonka holds out the clipboard.', who: 'narrator' },
      { save: { prompt: e.def.prompt || SAVE_PROMPT } },
    ], { entity: e, scriptId: 'bajonka_save' });
  }

  /** Called by Entity when it turns without moving (keeps the save position's facing current). */
  onEntityFace(entity) {
    if (entity === this.player) this.state.facing = entity.facing;
  }

  /** Called by Entity when a step begins (followers trail the leader, E14). */
  onEntityStepStart(entity, fromX, fromY, speed) {
    if (entity === this.player) this.lastStepSpeed = speed === 'run' ? 'run' : 'walk';
    if (entity === this.player && this.followers.length && (!this.runner.running || entity.trailBand)) this.trailFollowers(fromX, fromY, speed);
    if (entity === this.player && !this.runner.running) this.heel(entity.facing, fromX, fromY, speed);
  }

  /**
   * `"behavior": "heel"` walks beside the leader, not behind: the open tile at their side, the one it is nearer to, and
   * behind them when there is a wall on both sides (Bajonka on the way back from UNIT 3).
   */
  heel(dir, fromX, fromY, speed) {
    const [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[dir] || [0, 0];
    for (const e of this.entities.values()) {
      if (e.behavior !== 'heel' || !e.active || e.moving) continue;
      const at = { x: fromX + dx, y: fromY + dy };
      const far = (t) => Math.abs(t.x - e.tileX) + Math.abs(t.y - e.tileY);
      const spots = [{ x: at.x + dy, y: at.y + dx }, { x: at.x - dy, y: at.y - dx }].filter((t) => !this.mapBlocked(t.x, t.y)).sort((a, b) => far(a) - far(b));
      const to = spots[0] || { x: fromX, y: fromY };
      if (far(to) > 4) e.setTile(to.x, to.y);
      else e.stepToward(to.x, to.y, speed);
    }
  }

  /**
   * Called by Entity when a non-ghost step was blocked: the player stepping into an enemy's tile, or an
   * enemy (any behavior) stepping into the player's, is a touch and starts that enemy's encounter.
   */
  onEntityBump(entity, tx, ty) {
    if (this.inputLocked || !this.player) return;
    if (entity === this.player) {
      for (const e of this.entities.values()) {
        if (e.type === 'enemy' && !e.engaged && e.occupies(tx, ty)) { this.onEnemyTouch(e, { initiator: 'player' }); return; }
      }
    } else if (entity.type === 'enemy' && this.player.occupies(tx, ty)) {
      this.onEnemyTouch(entity, { initiator: 'enemy' });
    }
  }

  /** Called by Entity when a tile step completes. */
  onEntityStep(entity) {
    if (entity === this.player) {
      this.state.setPosition(this.mapId, entity.tileX, entity.tileY, entity.facing);
      breakSaveRun(this.state); // thirteen saves in a row means nobody took a step (engine/Secrets.js)
      // `"stepSfx": { "id": "squelch", "every": 4 }`: the mud says so every fourth step.
      const ss = this.mapDef && this.mapDef.stepSfx;
      if (ss && ss.id && !this.solo && !this.runner.running && (++this.stepCount % Math.max(1, ss.every || 1)) === 0) audioCall('sfx', ss.id, { volume: ss.volume ?? 0.5 });
      if (this.inputLocked) return; // scripts, transitions and an engagement in progress own the player
      for (const z of this.zones) {
        const inside = entity.tileX >= z.x && entity.tileX < z.x + (z.w || 1) && entity.tileY >= z.y && entity.tileY < z.y + (z.h || 1);
        if (!inside) continue;
        if (z.type === 'exit') {
          if (z.condition && !evaluate(z.condition, this.state)) { if (z.refuse && this.scripts(z.refuse)) this.runner.run(z.refuse); continue; }
          this.useExit(z);
          return;
        }
        if (z.condition && !evaluate(z.condition, this.state)) continue;
        if (z.once) {
          const flag = `trig_${this.mapId}_${z.id}`;
          if (this.state.flags[flag]) continue;
          this.state.set(`flags.${flag}`, true);
        }
        this.runner.run(z.script);
        return;
      }
      // After the zones, so an exit or a trigger on this tile wins. A Shush owns the rest of the step.
      if (this.stepNoise()) return;
    }
    this.checkEnemyContact(entity);
  }

  scripts(id) { return !!this.gameData.scripts[id]; }

  /** A chasing enemy next to the player (after its own step, or the player's) has caught it. */
  checkEnemyContact(stepper) {
    if (this.inputLocked || !this.player) return;
    for (const e of this.entities.values()) {
      if (e.type !== 'enemy' || e.behavior !== 'chase' || e.engaged) continue;
      if (Math.abs(e.tileX - this.player.tileX) + Math.abs(e.tileY - this.player.tileY) === 1) {
        this.onEnemyTouch(e, { initiator: stepper === e ? 'enemy' : 'player' });
        return;
      }
    }
  }

  /**
   * An enemy and the player touched (either stepped into the other, a chaser caught up, or the player
   * pressed confirm facing it). Enemies with a `script` fight through it (the flavor line, {"battle"}
   * and its onWin flags); the rest run `encounter` directly. `ambush` (enemy behind the player: its
   * facing equals the player's when the enemy initiated contact) reaches the battle launch. After a
   * win the enemy is gone (setOnWin / the script's flags / despawn); after BAIL it idles 2 s.
   * @param {Entity} enemy
   * @param {{initiator?: 'enemy'|'player', emote?: boolean}} [opts]
   */
  async onEnemyTouch(enemy, { initiator = 'enemy', emote = true } = {}) {
    if (enemy.engaged || !enemy.active || this.inputLocked || this.leaving) return;
    if (this.inGap()) return; // under the furniture nobody is there
    // What it goes back to after a BAIL. A chase a Shush started ends at this fight.
    const behavior = enemy.shushFrom ? enemy.shushFrom.behavior : enemy.behavior;
    enemy.engaged = true;
    this.lockInput(true);
    try {
      enemy.faceToward(this.player);
      const ambush = initiator === 'enemy' && enemy.facing === this.player.facing;
      this.player.faceToward(enemy);
      if (emote) await enemy.showEmote('!', 350);
      let result = null;
      if (enemy.def.script) {
        await this.runner.run(enemy.def.script, { entity: enemy, ambush, onBattle: (r) => { result = r; } });
      } else {
        result = await this.startBattle(enemy.def.encounter, { ambush, shushed: !!enemy.shushChase });
      }
      if (enemy.shushFrom) {
        enemy.sight = enemy.shushFrom.sight;
        enemy.shushFrom = null;
        enemy.shushChase = false;
      }
      if (result === 'win') {
        if (enemy.def.setOnWin) this.state.set(enemy.def.setOnWin, true);
        if (enemy.def.onDefeat) await this.runner.run(enemy.def.onDefeat, { entity: enemy });
        this.despawnEntity(enemy.id);
      } else if (result === 'lose') {
        this.gameOver();
        return;
      } else if (enemy.active) {
        enemy.behavior = 'idle';
        this.time.delayedCall(scaleMs(2000), () => { if (enemy.active) { enemy.engaged = false; enemy.behavior = behavior; } });
      }
    } finally {
      this.lockInput(false);
      this.refreshConditions();
    }
  }

  /**
   * An SFX word lands on the map as an object ({"word": {"word": "squelch", "x", "y", "ms", "shake"}}): Toon 2
   * and up, sound effects are things. Tile coordinates (default: over the player). It drops in, holds and goes.
   * With `fill` the word fills the screen on a panel of its own, and with `over` it is white on a blackout
   * (UIScene.bigWord). `text` is what it says when there is no `word_<word>` art. `under` runs while the word
   * is up: behind a `fill`, or after an ordinary word has landed.
   */
  async showWord({ word = 'thud', x, y, ms = 900, shake = 0, sfx = null, fill = false, over = false, text = null, color = null, ink = null, under = null } = {}) {
    if (fill || over) {
      if (sfx !== false) audioCall('sfx', sfx || WORD_SFX[word] || 'thud');
      await services.ui.bigWord({ word, text, fill: !!fill, over: !!over, ms: scaleMs(ms), shake: scaleMs(shake), color, ink, under });
      return;
    }
    const key = `word_${word}`;
    const px = (x ?? this.player.tileX) * TILE + TILE / 2;
    const py = (y ?? this.player.tileY) * TILE;
    const obj = this.textures.exists(key)
      ? this.add.image(px, py - 48, key, 0).setOrigin(0.5, 1)
      : this.add.text(px, py - 48, String(text || word).toUpperCase(), { fontFamily: PIXEL_FONT, fontSize: '16px', color: '#f8f8f8', resolution: 1 }).setOrigin(0.5, 1);
    obj.setDepth(DEPTH.OVER + 5);
    // Near the edge of the picture it comes in far enough to be read, unless it is too long for the screen anyway.
    const view = this.cameras.main.worldView;
    const half = Math.ceil(obj.width / 2) + 4;
    if (half * 2 <= view.width) obj.x = Math.round(Math.max(view.x + half, Math.min(view.right - half, obj.x)));
    if (sfx !== false) audioCall('sfx', sfx || WORD_SFX[word] || 'thud');
    await new Promise((resolve) => this.tweens.add({ targets: obj, y: py, duration: scaleMs(260), ease: 'Bounce.easeOut', onUpdate: () => { obj.y = Math.round(obj.y); }, onComplete: resolve }));
    if (shake) this.shake(scaleMs(shake), 0.02);
    if (typeof under === 'function') await under();
    await new Promise((resolve) => this.time.delayedCall(scaleMs(ms), resolve));
    // Words stay where they land: on a tile the map keeps a word on, this one is not taken away.
    const id = landedId({ word, x, y });
    const stays = obj.type === 'Image' && ((this.mapDef && this.mapDef.words) || []).some((w) => landedId(w) === id);
    if (!stays || this.landed.has(id) || !obj.active) { obj.destroy(); return; }
    obj.setDepth(LANDED_DEPTH);
    obj.fell = true;
    this.landed.set(id, obj);
  }

  // ---- the band helps (`{"pickup": …}`) ------------------------------------------------------------

  /** A walkable route between two tiles as a path string (breadth-first over the collision grid), or null. */
  routeTo(from, to, self = null) {
    if (!this.built) return null;
    const W = this.built.width, H = this.built.height;
    const key = (tx, ty) => ty * W + tx;
    const prev = new Map([[key(from.x, from.y), null]]);
    const queue = [[from.x, from.y]];
    for (let i = 0; i < queue.length; i++) {
      const [tx, ty] = queue[i];
      if (tx === to.x && ty === to.y) break;
      for (const [ch, dx, dy] of [['U', 0, -1], ['D', 0, 1], ['L', -1, 0], ['R', 1, 0]]) {
        const nx = tx + dx, ny = ty + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || prev.has(key(nx, ny))) continue;
        if (!(nx === to.x && ny === to.y) && this.isBlocked(nx, ny, self)) continue;
        prev.set(key(nx, ny), [tx, ty, ch]);
        queue.push([nx, ny]);
      }
    }
    if (!prev.has(key(to.x, to.y))) return null;
    let path = '';
    for (let cur = prev.get(key(to.x, to.y)); cur; cur = prev.get(key(cur[0], cur[1]))) path = cur[2] + path;
    return path;
  }

  /**
   * The player picked one up, so a helper picks up another: whoever has the least to carry walks to the nearest one
   * left, faces it and takes it. It is booked the moment they set off (`book`), so a save in between stays true.
   * Helpers are members standing in the room (a map NPC or a spawned stand-in under their id) or in the line.
   * @param {{prefix: string, helpers: string[], book: (target: Entity) => void, sfx?: string|null}} o
   * @returns {Entity|null} what the helper is going for
   */
  helperPickup({ prefix, helpers = [], book, sfx = null }) {
    const dist = (a, b) => tilesApart(a.tileX, a.tileY, b.tileX, b.tileY);
    const left = [...this.entities.values()].filter((e) => e.active && !e.claimed && e !== this.player && typeof e.id === 'string' && prefix && e.id.startsWith(prefix));
    const crew = helpers.map((id) => this.entities.get(id) || this.follower(id)).filter((h) => h && h.active && h.visible && h !== this.player);
    if (!left.length || !crew.length) return null;
    const nearest = (h) => left.reduce((best, e) => (!best || dist(h, e) < dist(h, best) ? e : best), null);
    crew.sort((a, b) => (a.fetching || 0) - (b.fetching || 0) || dist(a, nearest(a)) - dist(b, nearest(b)));
    const h = crew[0];
    const target = nearest(h);
    target.claimed = true;
    book(target);
    h.fetching = (h.fetching || 0) + 1;
    const mapId = this.mapId;
    const fetch = async () => {
      if (!h.active || !target.active || mapId !== this.mapId) return;
      const goal = { x: target.tileX, y: target.tileY };
      // Around the furniture when there is a way, and straight there when there is not. The last step is the reach.
      const route = this.routeTo({ x: h.tileX, y: h.tileY }, goal, h) ?? pathTo(h, goal);
      await h.walkPath(route.slice(0, -1), { ghost: true });
      if (!h.active || mapId !== this.mapId) return;
      const reach = PATH_DIR[route.slice(-1)];
      if (reach) h.face(reach);
      await h.pause(scaleMs(180));
      if (target.active && mapId === this.mapId) {
        this.despawnEntity(target.id);
        if (sfx) audioCall('sfx', sfx, { volume: 0.5 });
      }
    };
    h.fetchChain = (h.fetchChain || Promise.resolve()).then(fetch).catch((err) => console.warn('[explore] helper pickup failed', err)).then(async () => {
      h.fetching = Math.max(0, (h.fetching || 0) - 1);
      // Someone from the line walks back to it when they have nothing left to fetch, and stops beside the player.
      if (!h.fetching && h.active && h.type === 'follower' && mapId === this.mapId && this.player) {
        await h.walkPath((this.routeTo({ x: h.tileX, y: h.tileY }, { x: this.player.tileX, y: this.player.tileY }, h) ?? '').slice(0, -1), { ghost: true });
      }
    });
    return target;
  }

  // ---- sub-scenes --------------------------------------------------------------------------------

  /**
   * Launch Battle, sleep until it calls back (ARCHITECTURE §12.4).
   * @param {string} encounterId
   * @param {{ambush?: boolean, shushed?: boolean}} [opts] ambush: the enemy touched the player from behind (enemies
   *        act first in round 1). shushed: the fight starts inside the chase after a Shush (the band opens SHUSHED).
   */
  async startBattle(encounterId, { ambush = false, shushed = false } = {}) {
    const encounter = this.gameData.encounters[encounterId];
    if (!encounter) { console.error(`[explore] unknown encounter "${encounterId}"`); return 'win'; }
    services.ui.closeAll();
    // A puddle cannot fight. With the verb Lucky stands up first, if it is their fight.
    const inIt = !encounter.only || encounter.only.includes((leaderOf(this.state) || {}).id);
    if (inIt && isPuddle(this.state) && canPour(this.state) && !this.inGap()) this.setPuddle(false);
    audioCall('sfx', 'kraaang');
    await services.ui.fade('out', scaleMs(200));
    // It is one meter on the field and in battle: the fight opens with the letters the map had lit…
    const rec = this.noiseRec();
    const mapId = this.mapId;
    const result = await this.runSub('Battle', {
      encounterId, encounter, background: this.mapDef.battleBackground || 'street', ambush: !!ambush,
      fieldStatus: fieldStatuses(this.state, this.fieldStatus()),
      noise: rec ? { word: rec.word, decay: rec.decay, counter: rec.counter, letters: shown(this.state, rec), reset: rec.reset, text: rec.text, colors: rec.colors } : null,
      shushed: !!shushed, winSting: this.mapDef.winSting || null,
    });
    // …and hands back what it has left. (The set draws the word under a slip and lights nothing: `stage`.)
    const left = services.lastBattle && services.lastBattle.encounterId === encounterId ? services.lastBattle.noise : null;
    if (rec && left && mapId === this.mapId) {
      if (!left.stage && rec.hold === null) setLetters(this.state, left.letters, rec.max);
      this.meter.reset();
      this.refreshNoise();
    }
    return result;
  }

  /** Launch a special scene (e.g. 'Freefall') and sleep until it calls back. */
  runSpecialScene(key, data = {}) {
    return this.runSub(key, data);
  }

  runSub(key, data) {
    return new Promise((resolve) => {
      let result;
      this.events.once(Phaser.Scenes.Events.WAKE, () => resolve(result));
      const onDone = (r) => { result = r; this.scene.wake(); };
      const a = services.audio;
      this.musicBeforeSub = a ? (a.currentMusic ?? null) : null; // restored by onWake
      this.scene.launch(key, { ...data, onDone });
      this.scene.bringToTop('UI');
      this.scene.sleep();
    });
  }

  openMenu() {
    services.input.consume();
    audioCall('sfx', 'confirm');
    this.scene.launch('Menu');
    this.scene.bringToTop('UI');
    this.scene.pause();
  }

  /** Close every UI widget, stop the sub-scenes and this one, and start `key`. Once per Explore run. */
  leaveTo(key, data) {
    if (this.leaving) return;
    this.leaving = true;
    services.ui.closeAll();
    for (const k of ['Battle', 'Menu', 'Freefall', 'Viewport', 'Parking', 'Networking', 'Paperwork', 'Intermission']) {
      if (this.scene.isActive(k) || this.scene.isPaused(k) || this.scene.isSleeping(k)) this.scene.stop(k);
    }
    this.scene.start(key, data);
  }

  gameOver(text) { this.leaveTo('GameOver', { text }); }

  /**
   * Chapter end ({"nextChapter"}): Explore starts over on the next chapter's entry script, as CONTINUE starts it. The
   * state goes through its own save format first, so both ways in open on the same band.
   */
  toChapter(chapterEntry) {
    if (this.leaving) return;
    // The chapter's end is a checkpoint too: a fight lost before the next one starts the new chapter over.
    this.state.markCheckpoint();
    this.state.retry();
    this.leaveTo('Explore', { chapterEntry });
  }

  /** Back to the title ({"title"}) with CONTINUE enabled; the most recent save is what it loads. */
  toTitle() { this.leaveTo('Title'); }

  // ---- camera effects (E12) ----------------------------------------------------------------------

  /**
   * Camera effects with the {"camera": …} script command shape. Resolves when the effect ends.
   *   shake ms intensity → whole-pixel viewport shake (+x −x +y −y per frame; 0.01→1 px … 0.04→6 px)
   *   flash ms color / fade in|out ms / pan {x,y,ms} / follow id
   *   bend N        screen-border bulge: 28 TileSprite strips of a frozen snapshot for N frames
   *   tear px frames  panel tear: halves offset ±px with a 2 px gap, snap back with a 4 px shake
   *   tilt N steps ms  the room leans N degrees, in steps (0 stands it up again)
   *   mosaic N      pixelate 1→16→1 over 2N frames (fade when filters are unavailable)
   */
  camera(fx) {
    const cam = this.cameras.main;
    const [r, g, b] = hexToRgb(fx.color, fx.flash !== undefined ? [255, 255, 255] : [0, 0, 0]);
    return new Promise((resolve) => {
      const done = () => resolve();
      if (fx.shake !== undefined) this.shake(scaleMs(fx.shake || 300), fx.intensity ?? 0.01, fx.px).then(done);
      else if (fx.flash !== undefined) { cam.once(CamEvents.FLASH_COMPLETE, done); cam.flash(scaleMs(fx.flash || 150), r, g, b, true); }
      // A camera that is already faded out stays black (Fade.start would flash the scene and fade again).
      else if (fx.fade === 'out' && !cam.fadeEffect.isRunning && cam.fadeEffect.isComplete && cam.fadeEffect.direction && cam.fadeEffect.alpha >= 1) done();
      else if (fx.fade === 'out') { cam.once(CamEvents.FADE_OUT_COMPLETE, done); cam.fadeOut(scaleMs(fx.ms || FADE_MS), r, g, b); }
      // A camera that is not faded out has nothing to fade in from (Fade.start would cut to black first).
      else if (fx.fade === 'in' && !cam.fadeEffect.isRunning && cam.fadeEffect.alpha === 0) done();
      else if (fx.fade === 'in') { cam.once(CamEvents.FADE_IN_COMPLETE, done); cam.fadeIn(scaleMs(fx.ms || FADE_MS), r, g, b); }
      else if (fx.pan) { cam.stopFollow(); cam.once(CamEvents.PAN_COMPLETE, done); cam.pan(fx.pan.x, fx.pan.y, scaleMs(fx.pan.ms || 500), 'Sine.easeInOut', true); }
      else if (fx.follow) { const e = this.entities.get(fx.follow) || this.follower(fx.follow); if (e) cam.startFollow(e, true, 1, 1); done(); }
      else if (fx.bend !== undefined) this.bend(fx.bend || 60).then(done, (err) => { console.warn('[camera] bend failed', err); done(); });
      else if (fx.tear !== undefined) this.tear(fx.tear || 6, fx.frames || 6).then(done, (err) => { console.warn('[camera] tear failed', err); done(); });
      else if (fx.tilt !== undefined) this.tilt(fx.tilt, fx).then(done);
      else if (fx.mosaic !== undefined) this.mosaic(fx.mosaic || 10).then(done, (err) => { console.warn('[camera] mosaic failed', err); done(); });
      else done();
    });
  }

  /** A newsreel is running (ui/Newsreel.js): the camera sees in gray. */
  reel(on) {
    const cam = this.cameras.main;
    if (on && !this.gray && cam.filters) {
      this.gray = cam.filters.internal.addColorMatrix();
      this.gray.colorMatrix.grayscale(1);
      this.gray.colorMatrix.contrast(0.25, true);
    } else if (!on && this.gray) {
      cam.filters.internal.remove(this.gray);
      this.gray = null;
    }
  }

  /** A shot of a shipped map for the newsreel: nobody plays in it, nothing on it runs, and the camera moves once. */
  async footage({ shot, at = null, to = null, ms = 2200, without = [], with: cast = [] }) {
    this.unheard = true;
    try { this.loadMap(shot, at ? at[0] : undefined, at ? at[1] : undefined); } finally { this.unheard = false; }
    for (const id of without) this.despawnEntity(id);
    for (const def of cast) this.spawnEntity({ type: 'object', solid: false, ...def });
    this.player.setVisible(false);
    for (const f of this.followers || []) f.setVisible(false);
    const cam = this.cameras.main;
    cam.stopFollow();
    const px = ([x, y]) => [x * TILE + TILE / 2, y * TILE + TILE / 2];
    const from = px(at || [this.player.tileX, this.player.tileY]);
    cam.centerOn(from[0], from[1]);
    cam.fadeIn(1);
    if (to) { const [x, y] = px(to); cam.pan(x, y, scaleMs(ms), 'Linear', true); }
    await new Promise((resolve) => this.time.delayedCall(scaleMs(ms), resolve));
  }

  /** Frames → ms at 60 fps, honouring ?fast=1. */
  frameMs(frames) { return scaleMs(Math.round((frames * 1000) / 60)); }

  /** The room leans: `deg` degrees in `steps` jumps, each held. It stays there until something tilts it back. */
  async tilt(deg, { steps = 5, ms = 900 } = {}) {
    const cam = this.cameras.main;
    const from = cam.rotation;
    const to = (Number(deg) || 0) * (Math.PI / 180);
    const n = Math.max(1, steps | 0);
    for (let i = 1; i <= n && !this.leaving; i++) {
      cam.setRotation(from + ((to - from) * i) / n);
      await new Promise((resolve) => this.time.delayedCall(scaleMs(ms / n), resolve));
    }
  }

  /** The word lights all at once and comes off the screen a letter at a time, as objects. The room stops listening to it. */
  dropWord() {
    const hud = this.noiseHud;
    setLetters(this.state, 0);
    this.noiseHud = null;
    if (!hud) return;
    hud.back.destroy();
    hud.letters.forEach((t, i) => {
      t.setColor(letterInk(hud.letters.length - 1, hud.letters.length, hud.letters.length, 'signal'));
      this.tweens.add({
        targets: t, y: HEIGHT + 12, x: t.x + ((i * 7) % 5 - 2) * 6, ease: 'Quad.easeIn', duration: scaleMs(700), delay: scaleMs(200 + ((i * 3) % 10) * 60),
        onUpdate: () => { t.x = Math.round(t.x); t.y = Math.round(t.y); }, onComplete: () => t.destroy(),
      });
    });
  }

  /** Whole-pixel viewport shake. Resolves when it ends. */
  shake(ms, intensity = 0.01, px) {
    const amount = px || (SHAKE_PX.find(([i]) => intensity <= i + 1e-9) || [0, 6])[1];
    return new Promise((resolve) => {
      if (this.fx.shake) this.fx.shake.resolve();
      this.fx.shake = { until: this.time.now + Math.max(16, ms), px: amount, phase: 0, resolve };
    });
  }

  updateShake() {
    const s = this.fx.shake;
    const cam = this.cameras.main;
    if (!s) return;
    if (this.time.now >= s.until) {
      this.fx.shake = null;
      cam.setPosition(0, 0);
      s.resolve();
      return;
    }
    const pattern = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const [dx, dy] = pattern[s.phase++ % 4];
    cam.setPosition(dx * s.px, dy * s.px);
  }

  /** Freeze what the camera sees into a DynamicTexture (WebGL + Canvas). Returns the key or null. */
  snapshot() {
    const cam = this.cameras.main;
    if (this.textures.exists(SNAP_KEY)) this.textures.remove(SNAP_KEY);
    const dt = this.textures.addDynamicTexture(SNAP_KEY, WIDTH, HEIGHT);
    if (!dt) return null;
    dt.camera.setScroll(Math.round(cam.scrollX), Math.round(cam.scrollY));
    dt.camera.roundPixels = true;
    const list = this.children.list.filter((o) => o.visible && o !== this.debugText && !o.isFx);
    dt.draw(list);
    dt.render();
    return SNAP_KEY;
  }

  clearFx() {
    for (const o of this.fx.objects) if (o.active !== false) o.destroy();
    this.fx.objects = [];
  }

  fxObject(o) { o.isFx = true; o.setScrollFactor(0).setDepth(DEPTH.FX); this.fx.objects.push(o); return o; }

  /** Screen-border bend (Toon 2): strips wave with tilePositionX = round(amp·sin(t/8 + y/16)). */
  async bend(frames = 60) {
    const key = this.snapshot();
    if (!key) return this.shake(600, 0.03);
    this.clearFx();
    const strips = [];
    for (let y = 0; y < HEIGHT; y += BEND_STRIP) {
      const ts = this.add.tileSprite(0, y, WIDTH, BEND_STRIP, key).setOrigin(0, 0);
      ts.tilePositionY = y;
      strips.push(this.fxObject(ts));
    }
    const total = Math.max(2, Math.round(PARAMS.fast ? frames / 4 : frames));
    await new Promise((resolve) => {
      let t = 0;
      const ev = this.time.addEvent({
        delay: 16, repeat: total,
        callback: () => {
          t++;
          const amp = 6 * Math.sin(Math.PI * Math.min(1, t / total));
          strips.forEach((s, i) => { s.tilePositionX = Math.round(amp * Math.sin(t / 8 + (i * BEND_STRIP) / 16)); });
          if (t >= total) { ev.remove(); resolve(); }
        },
      });
    });
    this.clearFx();
  }

  /** Panel tear (Toon 3): top half +px, bottom half −px with a 2 px black gap, then a 4 px snap-back shake. */
  async tear(px = 6, frames = 6) {
    const key = this.snapshot();
    if (!key) return this.shake(300, 0.03);
    this.clearFx();
    // TileSprites (not cropped Images: those do not render from a DynamicTexture) so the halves
    // wrap at the screen edge like the bend strips do.
    const top = this.fxObject(this.add.tileSprite(0, 0, WIDTH, TEAR_SPLIT, key).setOrigin(0, 0));
    top.tilePositionX = -px;
    const bottom = this.fxObject(this.add.tileSprite(0, TEAR_SPLIT + 2, WIDTH, HEIGHT - TEAR_SPLIT - 2, key).setOrigin(0, 0));
    bottom.tilePositionX = px;
    bottom.tilePositionY = TEAR_SPLIT + 2;
    this.fxObject(this.add.rectangle(0, TEAR_SPLIT - 1, WIDTH, 3, 0x000000, 1).setOrigin(0, 0).setDepth(DEPTH.FX + 1));
    audioCall('sfx', 'tear');
    await new Promise((resolve) => this.time.delayedCall(this.frameMs(frames), resolve));
    this.clearFx();
    await this.shake(this.frameMs(8), 0.03, 4);
  }

  /** Mosaic: pixelate 1→2→4→8→16→8→4→2→1 over 2·frames (camera filter), else a fade out/in. */
  async mosaic(frames = 10) {
    const cam = this.cameras.main;
    const canFilter = this.isWebGL && cam.filters && cam.filters.internal && typeof cam.filters.internal.addPixelate === 'function';
    if (!canFilter) {
      await services.ui.fade('out', this.frameMs(frames));
      await services.ui.fade('in', this.frameMs(frames));
      return;
    }
    const sizes = [2, 4, 8, 16, 16, 8, 4, 2];
    const filter = cam.filters.internal.addPixelate(0);
    const stepMsValue = Math.max(8, this.frameMs((frames * 2) / sizes.length));
    try {
      for (const size of sizes) {
        filter.amount = size - 2;
        await new Promise((resolve) => this.time.delayedCall(stepMsValue, resolve));
      }
    } finally {
      cam.filters.internal.remove(filter);
    }
  }
}
