// BattleScene: presentation layer for engine/battle/BattleModel (ARCHITECTURE §8, §12.4; DESIGN.md
// "Battle system"; design_feel.md "Battle system (presentation focus)").
// Launched by ExploreScene.runSub('Battle', { encounterId, encounter, background, onDone, ambush? }).
// Contract: build the fight, drive the model, drain its events into animation, then
// `await services.ui.fade('out')`, `this.scene.stop()`, `onDone('win'|'lose'|'flee')`.
// Explore has already faded to black before launching us, so the "static burst" plays on OUR first
// frame: the laid-out battle is covered by 28 noise/black strips that slide apart alternately and
// flicker (20 frames, 8 under ?fast=1), then the two windows slide up and the count-in plays.
// Nothing here may throw when a sheet / frame / sfx / song is missing: every lookup falls back
// (battle sheet → <id>_battle → the overworld sheet's idle frame → a flat placeholder).
// Chapter 3 (docs/chapters/CH03_DESIGN.md "Battle additions"): the room's word and the Shush, TALK with the enemy's
// line over its head, bars, BAJONKA's dark, and the deadline counting on the party window. Launch data gains
// `noise` (the map's word and the letters lit), `shushed` and `winSting`; what the fight leaves is in
// `services.lastBattle`.
import Phaser from 'phaser';
import { services } from '../engine/services.js';
import { audioCall, hushSfx, ringAfterFight } from '../engine/Audio.js';
import { WIDTH, HEIGHT, PIXEL_FONT, PARAMS, scaleMs } from '../config.js';
import { buildBattle, applyResults } from '../engine/battle/setup.js';
import { battleData, battleFx } from '../engine/battle/data.js';
import { bandActions, foeActions } from '../engine/battle/fx.js';
import { makeRng } from '../engine/battle/rng.js';
import { toonDamagePct } from '../engine/battle/formulas.js';
import { STATUS, hasStatus } from '../engine/battle/statuses.js';
import { BeatClock, TIMED_BARS, TIMING_WINDOWS } from '../engine/battle/BeatClock.js';
import { ClickTrack } from '../engine/battle/ClickTrack.js';
import { HANDS, DIRS } from '../engine/battle/Hush.js';
import { BAJONKA_LINES, GRID_WORDS, LOUD_CMDS } from '../engine/battle/BattleModel.js';
import * as Deadline from '../engine/Deadline.js';
import { dressedSheet } from '../engine/Gear.js';
import { FOUR_NOTES_STEPS } from '../audio/songs/four_notes_stem.js';
import { clauseBlock } from '../ui/ClauseArt.js';
import { PART_COLORS } from '../ui/CardPanel.js';
import BattleHUD, { PALE_GREEN, wordPlate } from '../ui/BattleHUD.js';
import BattleBackground from '../ui/BattleBackground.js';
import BattleFx from '../ui/BattleFx.js';
import { spawnDamage } from '../ui/DamageText.js';
import { COLORS, readMs, textStyle, wrapWords } from '../ui/theme.js';
import { UI_KEY } from '../ui/atlas.js';
import { CAPTION_BOX } from '../ui/DialogueBox.js';
import MixStrip from '../ui/MixStrip.js';
import { BalloonView } from '../ui/BalloonView.js';
import CountIn from '../ui/CountIn.js';
import { DuelGround, dropPress, restBar, slowPress, tick as tickPart } from '../ui/SlowPart.js';
import { registerSmallType, smallPitch, smallText, SMALL_W } from '../ui/SmallType.js';

const FRAME = 1000 / 60;
const DEPTH = { bg: 0, word: 90, enemy: 100, party: 110, fx: 200, icons: 210, burst: 900 };
// The stage and the audience (DESIGN.md "Battle HUD pixel map"): the band plays on a stage across the top of the
// screen and the enemies stand in the audience below it, the command windows under them.
const FEET_Y = 144;          // the audience's feet line
const LIFT = 16;             // a 32 px enemy with nothing to say stands this much further back: a second row of text clears its feet
const STAGE_Y = 84;          // the front line of the stage: the band's feet, the lip under them
const RISER_X = 160;         // the drummer's riser, upstage, clear of Ryan's caption (x 8..152)
const RISER_Y = 64;
const STEP = 8;              // the active member steps this far downstage, toward the audience
// The pit: five people from other bands, backs to the audience, at the lip of the stage on its right, and where a
// heckler stands at the back of the room.
const PIT_SHEETS = ['lot_band', 'lot_band_b', 'lot_band_c'];
// The eternal worm's ring behind the band: its center, its radii, how thick it is and how many segments long.
const WORM = { cx: 128, cy: 52, rx: 108, ry: 16, r: 4, segs: 56 };
const PIT_BACK = 2;          // the sheets' frame that faces the stage
const PIT_XS = [176, 190, 204, 218, 232];
const PIT_Y = STAGE_Y + 30;
const HECKLER = { x: 244, y: 154 };
const WORD_SHEETS = {
  pop: 'word_pop', kraaang: 'word_kraaang', krathoom: 'word_krathoom', doom: 'word_doom', crack: 'word_crack', thud: 'word_thud', pow: 'word_pow', thwap: 'word_thwap', bonk: 'word_bonk',
  squelch: 'word_squelch', zap: 'word_zap', boom: 'word_boom', click: 'word_click', smash: 'word_smash',
  krraaanng: 'word_krraaanng', whack: 'word_whack', bzzzzt: 'word_bzzzzt', krrrraaannnggggg: 'word_krrrraaannnggggg',
  // Sticky's five accents, in the comic's order (docs/chapters/CH03_DESIGN.md "The 13-step grid").
  // The first swing of the hubcap guitar (Chapter 7).
  wraaang: 'word_wraaang',
  migraine: 'word_migraine',
  // Anna Joy's spelling class (NIGHT SCHOOL, Chapter 9).
  hex: 'word_hex',
  clang: 'word_clang', splat: 'word_splat', bam: 'word_bam', whirr: 'word_whirr', crash: 'word_crash',
};
/** How a word reads when its sheet is not drawn yet, where the id does not spell it (the comic's own spellings). */
const WORD_TEXT = { pop: 'POP!', krraaanng: 'KRRAAANNNG!', crash: 'CRASH!' };
/** The Dome's mercy (docs/chapters/CH03_DESIGN.md): the TIMING window one step wider, and the count over the lamp. */
const GRID_WIDER = { normal: 'wide', wide: 'auto' };
const GRID_COUNT = [1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 1, 2];
/** How long the gap before the sting's last chord is, by TIMING, and how long a letter takes to go out by itself. */
const SLAP_MS = { normal: 600, wide: 1200 };
const STILL_MS = 500;
/** COATED: a pink overlay on the battle sprite (a multiply tint, put back after every hit flash). */
const COATED_TINT = 0xff9ae6;
/** `__slime.seed` (tests): a number fixes every fight's dice. Unset, they roll on the clock. */
const debugSeed = () => {
  const v = typeof window !== 'undefined' && window.__slime ? window.__slime.seed : null;
  return typeof v === 'number' ? v : undefined;
};
// Each NOISE word has its own recipe (sfx.js); `thud` is the caption-card thud, the word is `thud_word`.
const WORD_SFX = { whack: 'table_clack', pop: 'slime_pop', kraaang: 'kraaang', krraaanng: 'kraaang', krathoom: 'krathoom', bzzzzt: 'buzzer', krrrraaannnggggg: 'kraaang', doom: 'doom', crack: 'crack', thud: 'thud_word', squelch: 'squelch_big', zap: 'zap', boom: 'roof_boom', click: 'fuzz_click', smash: 'crash_big', wraaang: 'wraaang', migraine: 'krrrraaannnggggg', hex: 'crack' };
const WORD_SFX_FALLBACK = { squelch: 'squelch', zap: 'crack', boom: 'krathoom', click: 'cursor', smash: 'cymbal', wraaang: 'kraaang' };
const STATUS_SHORT = {
  DAZED: 'DZ', DEAF: 'DF', OUT_OF_TUNE: 'OT', TEMPO_DOWN: 'T-', TEMPO_UP: 'T+', BRISTLING: 'BR', SLIMED: 'SL', BAKED: 'BK', ON_HOLD: 'OH', DEADPAN: 'DP', BASS_DOWN: 'B-', BASS_UP: 'B+',
  MELTING: 'ML', HIDING: 'HD', CONFUSED: '??', TARGETED: '<>', STUNNED: 'ST', BURROWED: 'UN', HOLD_SPACE: 'HS', YIELD_UP: 'Y+',
  SHUSHED: 'SH', COWARD: 'CS', OFFLINE: 'OF', DRAGGING: 'DG', BRUISED: 'BZ', READING: 'RD', HECKLED: 'HK', TUNING: 'TU', HERITAGE: 'HE',
  REVERENT: 'RV', GRINDING: 'GR', COATED: 'CO', STUCK: 'SK', NOTED: 'NO', OPAQUE: 'OP',
};
// The enemy's line over its head (TALK): never higher than this, so it clears the stage lip and the list above it.
const BUBBLE_TOP = 88;
// Where BAJONKA leaves a stacked enemy: at the back of the audience against the right wall, one on another.
const STACK = { x: 232, y: FEET_Y - 16, step: 14 };
// Someone who is not in the fight and watches it from the back of the audience, against the left wall (Alibi).
const WATCHER = { x: 16, y: FEET_Y + 2 };
// Someone in the fight but off the menu: behind the line, against the left wall (Laserstein, behind the table).
const OFF_MENU = { x: 26, y: FEET_Y - 18, top: 95 }; // `top`: a tall one stands low enough to show his head under the stage bars
// The back wall of the room, behind the audience and centred (the Dome): it is hit, and it never steps forward.
const BACK_WALL = { x: 128, y: FEET_Y - 14 };
/** The chord's letters (the Sludge Duel): where the first one lands in the sky, and how far apart they are. */
const LETTERS = { x: 104, y: 24, step: 25 };
/** A status that puts the sprite in a held pose instead of its idle loop: the animation suffix on the sheet. */
const STATUS_POSE = { HIDING: 'hide', BURROWED: 'burrow', OPAQUE: 'opaque', REVERENT: 'reverent', GRINDING: 'grinding' };
/** Where shouted clauses come to rest, in the order they land: behind the audience, a row at a time, wall to wall. */
const CLAUSE_SLOTS = [{ y: 92 }, { y: 116, right: true }, { y: 104, right: true }, { y: 126 }, { y: 98, right: true }, { y: 110 }];
const CLAUSE_OLD_ALPHA = 0.55;
const HIT_WORDS = ['pow', 'thwap', 'bonk'];
const T = { text: 420, textPerChar: 25, hit: 220, turn: 160, word: 520, wordHold: 700, ko: 260, status: 200, join: 400 };

function hashColor(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  const r = 96 + ((h >>> 0) % 128), g = 96 + ((h >>> 8) % 128), b = 96 + ((h >>> 16) % 128);
  return (r << 16) | (g << 8) | b;
}

export default class BattleScene extends Phaser.Scene {
  constructor() { super({ key: 'Battle' }); }

  init(data) {
    this.encounterId = data.encounterId;
    this.launchEncounter = data.encounter || null;
    this.backgroundId = data.background || 'street';
    this.ambush = !!data.ambush;
    this.fieldStatus = data.fieldStatus || null;
    /** The map's word (`{ word, decay, counter, letters }`), whether the band walks in SHUSHED, and the map's sting. */
    this.noise = data.noise || null;
    this.shushed = !!data.shushed;
    this.winSting = data.winSting || null;
    this.onDone = data.onDone;
    /** Lines over enemies' heads, by uid. */
    this.bubbles = new Map();
    /** Who watches from the back of the audience (`stage` fx `watcher`): id -> sprite. */
    this.watchers = new Map();
    /** The pit (`stage` fx `pit`): { people, heckler, timer, beat }, or null while there is none. */
    this.pitView = null;
    this.wormView = null;
    /** BAJONKA's dark while it is down: { rect, thud }. */
    this.dark = null;
    this.stackCount = 0;
    /** The drummer's real hits when a script has him off the lamp: bar index -> ms off the downbeat. */
    this.drifts = new Map();
    this.lastCrash = -1;
    /** The timed press in progress (GUITAR SWING, Crash): { resolve, deadline } or null. */
    this.timed = null;
    /** The click track (Options), and how many clicks this fight has sounded. */
    this.clickTrack = new ClickTrack();
    this.countTrack = new ClickTrack();
    this.clicks = 0;
    /** The silent bar in progress, the stillness after the last one, and the hand coming for the sting. */
    this.hushing = null;
    this.still = null;
    this.slapping = null;
    this.lastBar = -1;
    this.lockLines = new Map();
    this.finished = false;
    this.actors = new Map();
    this.words = [];
    /** Shouted clauses, for as long as the fight lasts, and the one the panel opens on. */
    this.clauseBlocks = [];
    this.lastClause = null;
    this.shake = null;
    this.letters = [];
    this.burst = null;
    this.inputLocked = false;
    this.lastErr = null;
    this.swungWord = false; // the current KRAAANG word already swung the G (one swing per KRAAANG)
  }

  get ui() { return services.ui; }

  create() {
    this.cameras.main.roundPixels = true;
    this.cameras.main.setScroll(0, 0);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    try {
      this.data_ = battleData(services.data || {});
      const enc = this.launchEncounter || this.data_.encounters[this.encounterId] || { name: this.encounterId, enemies: [] };
      this.encounter = enc;
      // Under test: `__slime.noise` sets the letters or turns the word off, `__slime.bajonka` sets her charge.
      const dbg = typeof window !== 'undefined' && window.__slime ? window.__slime : {};
      let noise = this.noise;
      if (dbg.noise === 'off') noise = null;
      else if (typeof dbg.noise === 'number') noise = { word: 'SHHHHHHHHH', decay: 2, ...(noise || {}), letters: dbg.noise };
      if (dbg.bajonka === 'ready' || dbg.bajonka === 'due') { services.state.flags.bajonkaSummon = true; services.state.flags.bajonkaPageDue = dbg.bajonka === 'due'; }
      this.model = buildBattle({ state: services.state, data: this.data_, encounterId: this.encounterId, encounter: enc, rng: makeRng(debugSeed()), ambush: this.ambush, fieldStatus: this.fieldStatus, difficulty: services.settings ? services.settings.difficulty : undefined, noise, shushed: this.shushed });
      if (dbg.debug && dbg.debug.god) this.model.invincible = true; // the debug menu's GOD MODE
      services.battle = this;
      if (enc.mute) hushSfx(true);
      this.clock = this.makeClock(enc);
      this.bg = new BattleBackground(this, enc.background || this.backgroundId, { depth: DEPTH.bg });
      this.bg.setToonLevel(this.model.toonLevel);
      this.drawStage();
      for (const c of this.model.combatants) this.makeActor(c);
      this.layoutEnemies(true);
      // Someone at the back of the audience who is not in the fight (THE SET: Alibi, with his notepad).
      // A watcher may stand somewhere of its own (`x`, `y`: Shannon on the rotisserie, at the right of the Dome).
      for (const w of enc.watchers || []) this.playStage({ fx: 'watcher', id: w.id, sprite: w.sprite, x: w.x, y: w.y });
      this.fx = new BattleFx(this, battleFx, services.data.manifest);
      this.hud = new BattleHUD(this, this.model);
      this.hud.setTear(0);
      // Alibi's four under the thirteen, in a fight that is judged against them (phase 1's dodges, THE FINGER).
      const offgrid = (enc.enemies || []).some((e) => { const d = (this.model.data.enemies || {})[typeof e === 'string' ? e : e.id]; return d && Object.values(d.skills || {}).some((k) => k && k.dodge === 'offgrid'); });
      this.hud.setQuarterMarks(enc.judge === 'cycle' || offgrid || !!enc.marks);
    } catch (err) {
      console.error('[battle] setup failed:', err);
      this.finish('win');
      return;
    }
    this.run().catch((err) => {
      console.error('[battle] run failed:', err && err.stack ? err.stack : err);
      this.finish(this.model && this.model.result ? this.model.result : 'win');
    });
  }

  /**
   * The beat clock (engine/battle/BeatClock.js): the playing song's own clock when the audio is running, the scene
   * clock at the song's tempo when it is not.
   */
  makeClock(enc) {
    const a = services.audio;
    let bpm = enc.bpm || 0;
    let beatsPerBar = 4;
    let accents = null;
    try {
      const id = a && typeof a.resolveSongId === 'function' ? a.resolveSongId(this.songId()) : null;
      const song = id && a.songs && typeof a.songs.get === 'function' ? a.songs.get(id) : null;
      if (!bpm && song && song.bpm > 0) bpm = song.bpm;
      if (song && song.beatsPerBar > 0) beatsPerBar = song.beatsPerBar;
      if (song && Array.isArray(song.accents)) accents = song.accents;
    } catch { /* the shim has no songs: 120 */ }
    // Sticky cannot play in four: with him on stage and no song to say so, the frame clock is in thirteen anyway.
    const grid = this.gridOnStage();
    if (beatsPerBar === 4 && grid) { beatsPerBar = 13; accents = [1, 4, 7, 10, 12]; bpm = 300; }
    // The song's own clock, whatever the lamp is doing: a swung fight is judged on the song, not on Sticky's bar.
    let songBpm = enc.bpm || 0; let songBeats = 4; let swung = !!enc.swing; let swingSteps = null;
    try {
      const id = a && typeof a.resolveSongId === 'function' ? a.resolveSongId(this.songId()) : null;
      const song = id && a.songs && typeof a.songs.get === 'function' ? a.songs.get(id) : null;
      if (song) { songBpm = songBpm || song.bpm; songBeats = song.beatsPerBar || 4; if (song.swing === true) swung = true; }
    } catch { /* the shim has no songs */ }
    this.swung = swung;
    this.songClock = new BeatClock({
      bpm: songBpm || 120,
      beatsPerBar: songBeats,
      now: () => this.time.now,
      song: () => { try { return a && typeof a.beatInfo === 'function' ? a.beatInfo() : null; } catch { return null; } },
    });
    return new BeatClock({
      bpm: bpm || 120,
      beatsPerBar,
      accents,
      strict: grid,
      now: () => this.time.now,
      song: () => { try { return a && typeof a.beatInfo === 'function' ? a.beatInfo() : null; } catch { return null; } },
    });
  }

  /** True when Sticky (anyone on the 13-step grid) is on stage in this fight. */
  gridOnStage() {
    return !!(this.model && this.model.combatants.some((c) => c.side === 'party' && c.present !== false && c.traits && c.traits.grid13));
  }

  /**
   * The fight's song. A scripted fight names its own; an ordinary one plays `battle`, or `battle_138` when Sticky is
   * on stage: whenever he plays, the song is in thirteen.
   */
  songId() {
    if (this.model && this.model.quiet) return null; // the embargo: no song at all (CH05_DESIGN.md E5-8)
    if (this.encounter && this.encounter.music) return this.encounter.music;
    if (this.encounter && this.encounter.music === null) return null; // a fight with no song at all
    return this.gridOnStage() ? 'battle_138' : 'battle';
  }

  cleanup() {
    if (services.battle === this) services.battle = null;
    if (this.encounter && this.encounter.mute) hushSfx(false);
    this.hushing = null;
    this.still = null;
    this.slapping = null;
    this.grid = null;
    dropPress(this);
    this.ground = null;
    this.mixStrip = null;
    for (const g of this.lockLines.values()) g.destroy();
    this.lockLines.clear();
    this.timed = null;
    this.dodge = null;
    if (this.balloons) this.balloons.drop();
    this.balloons = null;
    if (this.fx) this.fx.destroy();
    this.fx = null;
    if (this.hud) this.hud.destroy();
    if (this.bg) this.bg.destroy();
    this.actors.clear();
    this.bubbles.clear();
    this.watchers.clear();
    if (this.pitView && this.pitView.timer) this.pitView.timer.remove(false);
    this.pitView = null;
    this.hideWorm();
    if (this.dark) audioCall('setMusicLevel', 1, { ramp: 0 });
    this.dark = null;
  }

  // ---- main loop -------------------------------------------------------------------------------

  async run() {
    await this.entry();
    this.model.start();
    // The debug menu's AUTO-WIN: the fight is won as it opens (its script's own win lines never play).
    const dbg = typeof window !== 'undefined' && window.__slime ? window.__slime.debug : null;
    if (dbg && dbg.autoWin && !this.model.ended) this.model.finish('win');
    await this.playEvents(this.model.drain());
    while (!this.model.ended && !this.finished) {
      const turn = this.model.advance();
      await this.playEvents(this.model.drain());
      if (!turn) break;
      if (turn.prompt) { await this.playPrompt(turn.prompt); continue; } // normally answered while its batch played
      this.hud.refresh();
      this.setActiveActor(turn.actor.uid);
      let action;
      if (turn.needsInput) {
        action = await this.chooseAction(turn.actor);
        // The cycle judge: a loud action waits for one more press, judged on Sticky's accents and Alibi's four.
        if (action && this.model.judge === 'cycle' && LOUD_CMDS.includes(action.cmd) && !action.taps) action.cycle = await this.cyclePress(turn.actor, action);
      } else {
        await this.wait(T.turn);
        action = this.model.decide(turn.actor);
        // A move with a dodge: one press a hit, collected before the model acts (CH04_DESIGN.md "Dodges").
        const plan = action ? this.model.dodgePlan(turn.actor.uid, action) : null;
        if (plan && plan.hits.length) action.dodges = await this.dodgePresses(turn.actor, action, plan);
        // Somebody talking (Dad): the sentence is slapped, or it lands, before the model hears it.
        if (action && action.cmd === 'balloon') action.slap = await this.balloonView().press(action.balloon);
      }
      if (this.finished) break;
      if (!this.model.act(turn.actor.uid, action)) this.model.act(turn.actor.uid, { cmd: 'tune' });
      await this.playEvents(this.model.drain());
      this.clearBubbles();
      this.setActiveActor(null);
    }
    await this.playEvents(this.model.drain());
    await this.end();
  }

  async end() {
    if (this.finished) return;
    const result = this.model.result || 'flee';
    const summary = applyResults(services.state, this.model);
    if (summary.ringing) ringAfterFight();
    if (this.encounter.endCut) { this.cutOut(result); return; }
    if (result === 'win') {
      if (this.model.flags && this.model.flags.eternityFired) await this.destruction();
      for (const v of this.actors.values()) {
        const win = v.c.side === 'party' && !v.c.ko && v.sheet ? `${v.sheet.key}_win` : null;
        if (win && this.anims.exists(win)) v.sprite.play(win);
      }
      // A fight inside a song (the set, the Riot Solo) has no sting: the band is still playing. `noSting`: the fight's
      // last event is the cutscene's (the Dome's shockwave).
      if (this.encounter.slap) await this.slapSting(this.encounter.slap);
      else if (!this.encounter.musicContinue && !this.encounter.noSting && !this.model.quiet) this.playVictory();
      this.hud.refresh();
      await this.wait(T.text);
      if (this.stingLine) { await this.ui.say({ who: 'lucky', text: this.stingLine }); this.stingLine = null; }
      if (summary.levelups.length && !this.model.quiet) this.sfx('level_up'); // DESIGN cue list: the arpeggio follows the sting when earned
      await this.hud.rewards(summary, this.model);
    } else if (result === 'lose') {
      await this.wait(T.text * 2);
    }
    await this.finish(result);
  }

  /**
   * `"endCut": true` (docs/chapters/CH06_DESIGN.md E6-7): the fight ends on a frame. The picture and every voice stop
   * together. No sting, no window, no fade, and the black holds across the change of scene: whatever runs next lifts it.
   */
  cutOut(result) {
    if (this.finished) return;
    this.finished = true;
    this.ui.closeAll();
    audioCall('cutAll');
    audioCall('setMusicThin', 0);
    this.ui.fade('out', 0);
    services.lastBattle = { encounterId: this.encounterId, result, noise: null, cut: true };
    const ex = this.scene.get('Explore');
    if (ex) { ex.musicBeforeSub = null; ex.cameras.main.fadeOut(0, 0, 0, 0); }
    const cb = this.onDone;
    this.scene.stop();
    if (cb) cb(result);
  }

  /** @param {'win'|'lose'|'flee'} result */
  async finish(result) {
    if (this.finished) return;
    this.finished = true;
    if (this.hud) this.hud.closeMenus();
    // What the map takes back: the letters the room's word has left (a fight hands back what it has).
    const z = this.model && this.model.noise;
    services.lastBattle = { encounterId: this.encounterId, result, noise: z ? { letters: z.letters, shushes: z.shushes, stage: !!z.stage } : null };
    await this.ui.fade('out', scaleMs(300));
    // `musicContinue`: whatever is playing now (the song, or the silence a script left) is what the map wakes up to.
    if (this.encounter && this.encounter.musicContinue) {
      const ex = this.scene.get('Explore');
      const a = services.audio;
      if (ex && ex.musicBeforeSub !== undefined) ex.musicBeforeSub = a ? (a.currentMusic ?? null) : null;
    }
    if (this.thinned) audioCall('setMusicThin', 0);
    const cb = this.onDone;
    this.scene.stop();
    if (cb) cb(result);
    this.ui.fade('in', scaleMs(200));
  }

  // ---- entry: static burst, windows, count-in ----------------------------------------------------

  async entry() {
    this.makeNoiseTexture();
    const strips = [];
    const n = HEIGHT / 8;
    for (let i = 0; i < n; i++) {
      const black = this.add.rectangle(0, i * 8, WIDTH, 8, 0x000000, 1).setOrigin(0, 0).setDepth(DEPTH.burst);
      const noise = this.add.image(0, i * 8, '__bnoise').setOrigin(0, 0).setDepth(DEPTH.burst + 1);
      strips.push({ black, noise, dir: i % 2 === 0 ? 1 : -1 });
    }
    await this.ui.fade('in', 1);
    if (!this.model.quiet) audioCall('sfx', 'feedback');
    const frames = PARAMS.fast ? 8 : 20;
    const speeds = PARAMS.fast ? [8, 16, 24, 32] : [4, 8, 12, 16];
    for (let f = 0; f < frames; f++) {
      const v = speeds[Math.min(3, Math.floor((f * 4) / frames))];
      for (const s of strips) {
        s.black.x += s.dir * v; s.noise.x += s.dir * v;
        s.noise.setVisible(Math.floor(f / 2) % 2 === 0);
        if (f >= frames - 6) { s.black.alpha -= 1 / 6; s.noise.alpha -= 1 / 6; }
      }
      await this.nextFrame();
    }
    for (const s of strips) { s.black.destroy(); s.noise.destroy(); }
    await this.hud.slideIn();
    await this.countIn();
    // `musicContinue`: the song is already playing (the set runs straight into the raid) and must not restart.
    const a = services.audio;
    const want = this.songId();
    const same = a && typeof a.resolveSongId === 'function' && a.currentMusic && a.currentMusic === a.resolveSongId(want);
    if (want === null) audioCall('stopMusic', { fade: 0.2 });
    else if (!(this.encounter.musicContinue && same)) this.playMusic(want);
  }

  makeNoiseTexture() {
    if (this.textures.exists('__bnoise')) return;
    const tex = this.textures.createCanvas('__bnoise', WIDTH, 8);
    if (!tex) return;
    const ctx = tex.context;
    for (let y = 0; y < 8; y++) for (let x = 0; x < WIDTH; x++) { const v = Math.floor(Math.random() * 4) * 60; ctx.fillStyle = `rgb(${v},${v},${v + 20})`; ctx.fillRect(x, y, 1, 1); }
    tex.refresh();
  }

  /** 1-2-3-4 at 180 BPM (count_* frames when the ui atlas has them, else 16 px digits); the song starts after "4". */
  async countIn() {
    const beat = scaleMs(333);
    if (this.encounter.countIn === 'none') return; // the map cutscene already counted this one in
    if (this.encounter.countIn === 'lucky') {
      for (let i = 1; i <= 4; i++) this.time.delayedCall(beat * (i - 1), () => this.sfx('count_click', 'drum_hit'));
      await this.ui.say({ who: 'lucky', text: '{speed:instant}One, two, three, four!' });
      return;
    }
    // The one count-in in the game that is not Lucky's: Warner, at the Belt (the comic's count).
    if (this.encounter.countIn === 'warner') {
      for (let i = 1; i <= 4; i++) this.time.delayedCall(beat * (i - 1), () => this.sfx('count_click', 'drum_hit'));
      await this.ui.say({ who: 'warner', portrait: 'warner_count', text: '{speed:instant}One! Two! Three! Four!' });
      return;
    }
    if (this.model.quiet) { await this.countFingers(beat); return; }
    // In a room with a word the count-in is drawn small and in parentheses: (1, 2, 3, 4.)
    if (this.model.noise && !this.model.noise.stage) {
      const parts = ['(1,', ' 2,', ' 3,', ' 4.)'];
      const x = Math.round(WIDTH / 2 - (parts.join('').length * 8) / 2);
      const obj = this.add.text(x, 100, '', textStyle('#c8ccd4')).setDepth(DEPTH.fx);
      obj.setShadow(1, 1, '#141018', 0, false, true);
      this.smallCount = '';
      for (const part of parts) {
        this.smallCount += part;
        obj.setText(this.smallCount);
        this.sfx('count_click', 'drum_hit', { volume: 0.3 });
        await this.wait(333);
      }
      obj.destroy();
      return;
    }
    for (let i = 1; i <= 4; i++) {
      this.sfx('count_click', 'drum_hit');
      let obj;
      const frame = `count_${i}`;
      if (this.textures.exists(UI_KEY) && this.textures.get(UI_KEY).has(frame)) obj = this.add.image(WIDTH / 2, 96, UI_KEY, frame).setDepth(DEPTH.fx);
      else obj = this.add.text(WIDTH / 2, 96, String(i), { fontFamily: PIXEL_FONT, fontSize: '16px', color: '#f4f4f4', resolution: 1 }).setOrigin(0.5).setDepth(DEPTH.fx);
      obj.setShadow && obj.setShadow(2, 2, '#141018', 0, false, true);
      this.shakeFor(1, 60);
      await this.wait(beat);
      obj.destroy();
    }
  }

  /** The count-in under the embargo: four fingers, one at a time, and nobody says a number. */
  async countFingers(beat) {
    const x = WIDTH / 2 - 10, y = 84;
    const g = this.add.graphics().setDepth(DEPTH.fx);
    this.fingers = 0;
    for (let n = 1; n <= 4; n++) {
      this.fingers = n;
      g.clear();
      const part = (px, py, w, h) => { g.fillStyle(0x141018, 1); g.fillRect(x + px - 1, y + py - 1, w + 2, h + 2); };
      const fill = (px, py, w, h) => { g.fillStyle(0xff5fd2, 1); g.fillRect(x + px, y + py, w, h); g.fillStyle(0xff9ae6, 1); g.fillRect(x + px, y + py, 1, h); };
      const up = [0, 1, 2, 3].map((i) => (i < n ? [i * 5, i === 0 || i === 3 ? 3 : 0, 4, 14] : [i * 5, 11, 4, 5]));
      for (const draw of [part, fill]) { draw(0, 14, 19, 12); for (const u of up) draw(...u); draw(-5, 16, 6, 4); }
      await this.wait(beat);
    }
    g.destroy();
  }

  // ---- actors ------------------------------------------------------------------------------------

  /** Resolve a sheet for a combatant: battle sheet → <id>_battle → overworld sheet → placeholder. */
  resolveSheet(c, sheetOverride = null) {
    const form = c.forms && c.form ? c.forms[c.form] : null;
    const cands = [sheetOverride, c.sprite, c.sprite ? `${c.sprite}_battle` : null, `${c.id}_battle`, ...((form && form.fallbacks) || []), c.mapSprite, c.id].filter(Boolean);
    for (const key of cands) {
      if (!this.textures.exists(key)) continue;
      const tex = this.textures.get(key);
      const f0 = tex.has(0) ? tex.get(0) : tex.get('__BASE');
      const kind = f0 && f0.width === 16 && f0.height === 24 ? 'map' : 'battle';
      return { key, kind, w: f0 ? f0.width : c.size, h: f0 ? f0.height : c.size };
    }
    return { key: this.placeholderTexture(c.sprite || c.id, c.size || 32), kind: 'placeholder', w: c.size || 32, h: c.size || 32 };
  }

  /** Like resolveSheet but only among the given candidates; null when none exists. */
  resolveSheetFrom(c, cands) {
    for (const key of cands.filter(Boolean)) {
      if (!this.textures.exists(key)) continue;
      const tex = this.textures.get(key);
      const f0 = tex.has(0) ? tex.get(0) : tex.get('__BASE');
      const kind = f0 && f0.width === 16 && f0.height === 24 ? 'map' : 'battle';
      return { key, kind, w: f0 ? f0.width : c.size, h: f0 ? f0.height : c.size };
    }
    return null;
  }

  placeholderTexture(name, size) {
    const key = `__bph_${name}_${size}`;
    if (this.textures.exists(key)) return key;
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0x141018, 1); g.fillRect(0, 0, size, size);
    g.fillStyle(hashColor(name), 1); g.fillRect(2, 2, size - 4, size - 4);
    g.fillStyle(0x141018, 1); g.fillRect(Math.floor(size * 0.3), Math.floor(size * 0.35), 3, 3); g.fillRect(Math.floor(size * 0.6), Math.floor(size * 0.35), 3, 3);
    g.generateTexture(key, size, size);
    g.destroy();
    return key;
  }

  makeActor(c) {
    const sheet = this.resolveSheet(c);
    const root = this.add.container(0, 0).setDepth(c.side === 'enemy' ? DEPTH.enemy : DEPTH.party);
    const view = { uid: c.uid, c, root, sheet: null, sprite: null, label: null, icons: [], baseX: 0, baseY: 0, stepped: false };
    this.actors.set(c.uid, view);
    this.applySheet(view, sheet);
    this.placeActor(view);
    return view;
  }

  applySheet(view, sheet) {
    if (view.sprite) { view.sprite.destroy(); view.sprite = null; }
    if (view.label) { view.label.destroy(); view.label = null; }
    const c = view.c;
    // A party member wears what they have equipped (engine/Gear.js): `key` is the texture drawn and the
    // prefix of its animations, `base` the sheet it was resolved from.
    const base = sheet.base || sheet.key;
    const key = c.side === 'party' && sheet.kind !== 'placeholder' ? dressedSheet(this, services.data.manifest, base, c.equip) : base;
    sheet = { ...sheet, base, key };
    view.sheet = sheet;
    const spr = this.add.sprite(0, 0, sheet.key, 0).setOrigin(0.5, 1);
    if (sheet.kind === 'map') {
      const idle = `${sheet.key}_idle_left`;
      if (this.anims.exists(idle)) spr.play(idle);
      spr.setFlipX(c.side === 'enemy');
    } else if (sheet.kind === 'battle') {
      const idle = [`${sheet.key}_idle`, `${sheet.key}_loop`].find((k) => this.anims.exists(k));
      if (idle) spr.play(idle);
    } else {
      view.label = this.add.text(0, -Math.floor(sheet.h / 2), (c.name || c.id).slice(0, Math.max(3, Math.floor(sheet.w / 8))), textStyle(COLORS.white)).setOrigin(0.5, 0.5);
      view.label.setShadow(1, 1, '#141018', 0, false, true);
    }
    view.sprite = spr;
    view.root.add(spr);
    if (view.label) view.root.add(view.label);
    view.w = sheet.w; view.h = sheet.h;
    this.refreshIcons(view);
  }

  /**
   * The band on the stage. The drummer is on the riser upstage, x 160, feet y 64: AUTO Ryan in Chapter 1, Warner
   * from Chapter 2 whether the player has him or not. The others stand on the front line, feet y 84. With no
   * drummer: one at x 128; two at 104 and 152; three with the first (Lucky) centre at 128, then 72 and 184;
   * four at 100, 44, 156 and 212 (Shannon, in Chapter 7). With the drummer, the front line opens around the riser so nobody stands in front of the kit: 104, then 48, then 208.
   */
  partySlot(c) {
    const members = this.model.party().filter((m) => m.present);
    const atKit = (m) => m.auto || !!(m.traits && m.traits.drummer);
    if (atKit(c)) return { x: RISER_X, y: RISER_Y };
    const front = members.filter((m) => !atKit(m));
    const n = Math.min(4, Math.max(1, front.length));
    const xs = members.some(atKit) ? [104, 48, 208].slice(0, n) : { 1: [128], 2: [104, 152], 3: [128, 72, 184], 4: [100, 44, 156, 212] }[n];
    const i = Math.max(0, Math.min(xs.length - 1, front.indexOf(c)));
    return { x: xs[i], y: STAGE_Y };
  }

  /** Where an actor stands right now: the active party member is STEP px downstage of their mark. */
  homeX(view) { return view.baseX; }
  homeY(view) { return view.baseY + (view.stepped ? STEP : 0); }

  /** The stage lip: a wooden edge the width of the screen under the band's feet, 4 px, plank seams every 16 px. */
  drawStage() {
    const g = this.add.graphics().setDepth(DEPTH.bg + 1);
    g.fillStyle(0x7c4c2c, 1); g.fillRect(0, STAGE_Y, WIDTH, 3);
    g.fillStyle(0xcc6c50, 1); g.fillRect(0, STAGE_Y, WIDTH, 1);
    g.fillStyle(0x48281c, 1); for (let x = 12; x < WIDTH; x += 16) g.fillRect(x, STAGE_Y + 1, 1, 2);
    g.fillStyle(0x141018, 1); g.fillRect(0, STAGE_Y + 3, WIDTH, 1);
    this.stageLip = g;
  }

  placeActor(view) {
    const c = view.c;
    if (c.side === 'party') {
      const s = this.partySlot(c);
      view.baseX = s.x; view.baseY = s.y;
    }
    // The Eternity (64×64) towers over the riser, feet on the front line.
    if (c.form === 'eternity') { view.baseX = RISER_X; view.baseY = STAGE_Y; view.root.setDepth(DEPTH.party + 5); }
    view.root.setPosition(this.homeX(view), this.homeY(view));
  }

  /**
   * The audience: x 8..248, feet line y 144 (DESIGN.md "Battle HUD pixel map"), centred on x 128 below the stage.
   * 32 px ×1 at x 128; ×2 at 80/176; ×3 at 62/128/194; 48 px ×1 at 128; 48+32 at 104/194; 64 px at 128; 64+48 at
   * 92/188. Other mixes spread evenly around x 128, at most 64 px apart.
   */
  layoutEnemies(instant = false) {
    const standing = this.model.enemies().filter((c) => c.present && !c.ko && !c.fled && !c.offPanel);
    // Someone off the menu stands behind the line, against the left wall (Laserstein, behind the table).
    for (const c of standing.filter((x) => x.traits && x.traits.offMenu)) {
      const view = this.actors.get(c.uid);
      if (!view) continue;
      view.baseX = OFF_MENU.x; view.baseY = Math.max(OFF_MENU.y, OFF_MENU.top + (view.h || 32));
      view.root.setPosition(view.baseX, view.baseY);
    }
    for (const c of standing.filter((x) => x.traits && x.traits.backWall)) {
      const view = this.actors.get(c.uid);
      if (!view) continue;
      view.baseX = BACK_WALL.x; view.baseY = BACK_WALL.y;
      view.root.setPosition(BACK_WALL.x, BACK_WALL.y).setDepth(DEPTH.enemy - 1);
    }
    const list = standing.filter((c) => !(c.traits && (c.traits.offMenu || c.traits.backWall)));
    const sizes = list.map((c) => c.size || 32);
    const known = { '32': [128], '32,32': [80, 176], '32,32,32': [62, 128, 194], '48': [128], '48,32': [104, 194], '64': [128], '64,48': [92, 188], '48,32,32': [68, 146, 206], '48,48,48': [56, 128, 200], '32,48,32': [50, 128, 206], '48,48': [80, 176], '96': [176], '96,32': [176, 72], '96,32,32': [176, 40, 92], '96,32,32,32': [184, 28, 68, 108] };
    let centers = known[sizes.join(',')];
    if (!centers) {
      const n = Math.max(1, list.length);
      const spacing = Math.min(64, Math.floor(224 / n));
      centers = list.map((_, i) => Math.round(128 + (i - (n - 1) / 2) * spacing));
    }
    list.forEach((c, i) => {
      const view = this.actors.get(c.uid);
      const cx = centers[i];
      if (!view) return;
      // One who is too big for the room stands lower: his head is at the band's feet and his boots are off the screen.
      const sink = (c.traits && c.traits.sink) || 0;
      // Bars on the lip, or a set piece behind them, need the row the small ones would step back into.
      const small = (c.size || 32) <= 32 && !c.talk && !sink && !this.lipBars();
      const y = FEET_Y + sink - (small ? LIFT : 0);
      view.baseX = cx; view.baseY = y;
      if (instant) view.root.setPosition(cx, y);
      else this.tweens.add({ targets: view.root, x: cx, y, duration: scaleMs(150), onUpdate: () => { view.root.x = Math.round(view.root.x); } });
    });
    for (const view of this.actors.values()) if (view.c.side === 'party') this.placeActor(view);
  }

  /** True while a bar sits on the lip of the stage, between the band and the audience. */
  lipBars() { return Object.values((this.model && this.model.stageBars) || {}).some((b) => b && b.at !== 'top'); }

  setActiveActor(uid) {
    for (const v of this.actors.values()) {
      const on = v.uid === uid && v.c.side === 'party';
      if (v.stepped !== on) { v.stepped = on; v.root.y = this.homeY(v); }
    }
    if (this.hud) this.hud.setActive(uid);
  }

  refreshIcons(view) {
    for (const i of view.icons) i.destroy();
    view.icons = [];
    if (view.stacked) return; // out of the fight, in a bow
    const c = view.c;
    this.restTint(view);
    const ids = (c.status || []).map((s) => s.id).filter((id) => STATUS[id]);
    if (c.tuning) ids.push('TUNING');
    // Over a tall member's head the icons would sit on the room's word: they drop to just under its plate.
    let top = -view.h - 10;
    const plate = c.side === 'party' && this.model && this.model.noise ? wordPlate(this.model.noise) : null;
    if (plate) {
      const rx = view.baseX ?? view.root.x, ry = view.baseY ?? view.root.y;
      const x0 = rx - 8, x1 = rx - 8 + Math.min(3, ids.length) * 9;
      if (x1 > plate.x && x0 < plate.x + plate.w && ry + top < plate.y + plate.h + 1) top = plate.y + plate.h + 1 - ry;
    }
    ids.slice(0, 3).forEach((id, i) => {
      const frame = id === 'TUNING' ? 'icon_tuning' : (STATUS[id] || {}).icon;
      const x = -8 + i * 9, y = top;
      let obj;
      if (frame && this.textures.exists(UI_KEY) && this.textures.get(UI_KEY).has(frame)) obj = this.add.image(x, y, UI_KEY, frame).setOrigin(0, 0);
      else obj = this.add.text(x, y, STATUS_SHORT[id] || String(id).slice(0, 2), textStyle(id === 'TUNING' ? COLORS.blue : COLORS.yellow)).setOrigin(0, 0);
      view.root.add(obj);
      view.icons.push(obj);
    });
  }

  viewBounds(view) {
    return { uid: view.uid, x: view.root.x, y: view.root.y - Math.floor(view.h / 2), w: view.w, h: view.h, name: view.c.name, side: view.c.side };
  }

  // ---- player input -----------------------------------------------------------------------------

  async chooseAction(actor) {
    try {
      return await this.chooseActionLoop(actor);
    } finally {
      // The legend is on Lucky's window and nobody else's: it goes when the window changes hands.
      if (this.hud) this.hud.setLegend(null);
    }
  }

  // ---- the silent bar (docs/chapters/CH05_DESIGN.md "THE OSMIUM DOZEN") ----------------------------------------------

  /** Between bars: the next one, or LISTEN. After the last machine there is nothing to choose. */
  async chooseHush(actor) {
    const m = this.model;
    if (m.hush.phase !== 'bar') return this.stillness();
    this.drawMachines();
    for (;;) {
      if (this.finished || m.ended) return { cmd: 'tune' };
      const id = await this.hud.commandMenu(m.commands(actor.uid), 0);
      if (id === 'listen') return { cmd: 'listen' };
      if (id === 'hush') {
        const hands = await this.hushBar(actor);
        await this.flushHush();
        return { cmd: 'hush', hands };
      }
    }
  }

  /**
   * One bar of thirteen with nothing to hear. The whole bar is up before it starts: an arrow under each accent on the
   * big lamp, and each machine showing how to stop it. LEFT stomps, UP smothers, RIGHT rips, in the TIMING window of
   * the accent. TIMING: AUTO asks for the hands and not the time: the bar waits for each one. Answers go to the model
   * as they happen; what this returns is only what a test forced (`__slime.hush = 'all' | 'none' | [1, 0, ...]`).
   */
  async hushBar(actor) {
    const h = this.model.hush;
    const forced = typeof window !== 'undefined' && window.__slime ? window.__slime.hush : null;
    if (forced === 'none') return [];
    if (Array.isArray(forced)) return h.prompts.map((p, i) => (forced[i] ? p.dir : null));
    if (forced === 'all' || (this.ui && this.ui.autoAdvance)) return h.prompts.map((p) => p.dir);
    const mode = (services.settings && services.settings.timing) || 'normal';
    const info = this.clock.read();
    this.hud.setLampBig(true);
    this.hud.setLampLabel('');
    this.hud.setHushPrompts(h.prompts);
    this.hud.showMessage('LEFT stomps. UP smothers. RIGHT rips.', { tip: true });
    services.input?.consume?.();
    // At least a second to read it.
    const bar = info.bar + (info.barMs - info.inBar < 1000 ? 2 : 1);
    await new Promise((resolve) => { this.hushing = { resolve, mode, bar, started: this.time.now }; });
    this.hushing = null;
    await this.wait(200);
    this.hud.setHushPrompts(null);
    this.hud.setLampBig(false);
    this.hud.setLampLabel('CRASH');
    this.hud.clearMessage();
    return [];
  }

  /** Lucky counts somebody in, at the song's own speed. @returns {Promise<'on'|'off'>} */
  async pressCount() {
    const info = this.clock.read();
    const c = new CountIn(this, { beatMs: Math.round((info.barMs || 1920) / 4), tip: 'Press Z on FOUR.', depth: 420 });
    services.input?.consume?.();
    this.counting = c;
    const r = await c.show();
    this.counting = null;
    return r === 'on' ? 'on' : 'off';
  }

  updateHush() {
    const g = this.hushing;
    if (!g) return;
    const m = this.model;
    const prompts = m.hush.prompts;
    const input = services.input;
    const dir = input ? DIRS.find((d) => input.justPressed(d)) : null;
    const answer = (i, d) => { m.hushPress(i, d); for (const ev of m.drain()) this.drawHushNow(ev); this.hud.setHushPrompts(prompts); this.drawMachines(); };
    if (g.mode === 'auto') {
      const i = prompts.findIndex((p) => p.done === null);
      if (dir && i >= 0) answer(i, dir);
    } else {
      const info = this.clock.read();
      if (info.bar < g.bar - 3) g.bar = info.bar + 1;
      const acc = this.clock.gridAccents(info);
      const rel = (info.bar - g.bar) * info.barMs + info.inBar;
      const windowMs = TIMING_WINDOWS[g.mode] ?? TIMING_WINDOWS.normal;
      this.click(Math.min(...prompts.filter((p) => p.done === null).map((p) => Math.abs(rel - acc.at[p.accent])), Infinity));
      if (dir) {
        let best = -1; let off = Infinity;
        prompts.forEach((p, i) => { const d = Math.abs(rel - acc.at[p.accent]); if (p.done === null && d < off) { off = d; best = i; } });
        if (best >= 0 && off <= windowMs) answer(best, dir);
      }
      prompts.forEach((p, i) => { if (p.done === null && !m.ended && rel > acc.at[p.accent] + windowMs) answer(i, null); });
    }
    // The one that sounds next is shaking. It is the one the white arrow is for.
    const next = prompts.find((p) => p.done === null);
    for (const k of m.hush.machines) {
      const v = this.actors.get(k.uid);
      if (v) v.root.x = v.baseX + (next && next.uid === k.uid && Math.floor(this.time.now / 60) % 2 ? 1 : 0);
    }
    if (m.ended || prompts.every((p) => p.done !== null)) g.resolve();
  }

  /** After the twelfth: the letters go out by themselves, two a second. A press lights one. */
  async stillness() {
    const m = this.model;
    if (m.noise.letters > 0) {
      services.input?.consume?.();
      await new Promise((resolve) => { this.still = { resolve, next: this.time.now + scaleMs(STILL_MS) }; });
      this.still = null;
      await this.flushHush();
    }
    return { cmd: 'still' };
  }

  /** What the bar could not stop to draw: anything that is not a hit, a miss or a letter. */
  async flushHush() {
    const late = this.hushLate || [];
    this.hushLate = null;
    if (late.length) await this.playEvents(late);
  }

  updateStill() {
    const g = this.still;
    if (!g) return;
    const m = this.model;
    const input = services.input;
    const moved = !!input && ['up', 'down', 'left', 'right', 'confirm', 'cancel'].some((a) => input.justPressed(a));
    if (!moved && this.time.now < g.next) return;
    g.next = this.time.now + scaleMs(STILL_MS);
    const more = m.hushStill(moved);
    for (const ev of m.drain()) this.drawHushNow(ev);
    if (!more) g.resolve();
  }

  /** What a press did, drawn at once: the bar does not wait for it. */
  drawHushNow(ev) {
    if (ev.type === 'noise') { this.hud.setWord(ev.letters); return; }
    if (ev.type !== 'hush') { (this.hushLate = this.hushLate || []).push(ev); return; }
    const v = this.actors.get(ev.who);
    if (ev.kind !== 'hit' && ev.kind !== 'miss') return;
    if (ev.kind === 'miss') {
      // The only sound in the fight, and it is a real one.
      this.sfx('osmium_kick', 'drum_hit', { loud: true });
      this.shakeFor(2, scaleMs(120));
      if (v) this.floatLabel('DOOF', '#e88830', v.root.x, v.root.y - v.h - 4);
      return;
    }
    const st = this.actors.get('sticky');
    const key = st ? `${st.sheet.key}_${HANDS[ev.dir].verb}` : null;
    if (key && this.anims.exists(key)) { st.sprite.play(key); const rest = this.restKey(st); if (rest) st.sprite.chain(rest); }
    if (v) {
      const small = registerSmallType(this) ? smallText(this, Math.round(v.root.x - 18), v.root.y - v.h - 8, 'Fwump.', '#c8ccd4') : null;
      if (small) { small.setDepth(DEPTH.fx + 5); this.tweens.add({ targets: small, alpha: 0, duration: scaleMs(400), delay: scaleMs(150), onComplete: () => small.destroy() }); }
    }
  }

  /** Each machine as it stands: flat when it is finished, else showing the hand that stops it next. */
  drawMachines() {
    const h = this.model && this.model.hush;
    if (!h) return;
    for (const m of h.machines) {
      const v = this.actors.get(m.uid);
      if (!v || !v.sprite) continue;
      const p = h.prompts.find((x) => x.uid === m.uid && x.done === null);
      const state = m.left === 0 ? 'flat' : (p ? HANDS[p.dir].state : 'idle');
      if (v.machine === state) continue;
      v.machine = state;
      const key = `${v.sheet.key}_${state}`;
      if (this.anims.exists(key)) v.sprite.play(key);
      v.sprite.setAlpha(state === 'idle' ? 0.7 : 1);
    }
  }

  /** The wave is flat: it slides off under the audience and the next four are pushed in. */
  async showWave() {
    const views = this.model.hush.machines.map((m) => this.actors.get(m.uid)).filter(Boolean);
    const slide = (x) => Promise.all(views.map((v, i) => new Promise((resolve) => this.tweens.add({ targets: v.root, x: x(v), duration: scaleMs(260), delay: scaleMs(60 * i), ease: 'Quad.easeInOut', onUpdate: () => { v.root.x = Math.round(v.root.x); }, onComplete: resolve }))));
    await slide(() => -40);
    for (const v of views) { v.root.x = WIDTH + 40; v.machine = null; }
    this.drawMachines();
    await slide((v) => v.baseX);
  }

  /**
   * The sting that can be slapped (E5-11): two of its three chords, and then a gap with a pink arm reaching into it.
   * Confirm in the gap and the last chord never plays. Miss it and it plays, at full volume, and the word goes to nine
   * for as long as the chord lasts. The fight is won either way. TIMING: AUTO, autoAdvance and `__slime.slap = 'hit'`
   * land it; `'miss'` does not.
   */
  async slapSting({ flag = null, line = null } = {}) {
    hushSfx(false);
    const forced = typeof window !== 'undefined' && window.__slime ? window.__slime.slap : null;
    const mode = (services.settings && services.settings.timing) || 'normal';
    const own = forced !== 'hit' && forced !== 'miss' && mode !== 'auto' && !(this.ui && this.ui.autoAdvance);
    audioCall('playMusic', 'win_sting_open', { fade: 0, volume: 1 });
    const arm = this.slapArm();
    this.hud.showMessage('Slap it.', { tip: true });
    services.input?.consume?.();
    this.tweens.add({ targets: arm, x: WIDTH - 88, duration: scaleMs(500), ease: 'Quad.easeOut', onUpdate: () => { arm.x = Math.round(arm.x); } });
    // The two chords are a quarter second apart, and the gap opens a quarter second after the second.
    await this.wait(500);
    let hit = forced ? forced === 'hit' : true;
    if (own) { this.clickTrack.reset(); this.click(0); }
    if (own) hit = await new Promise((resolve) => { this.slapping = { resolve, until: this.time.now + (SLAP_MS[mode] || SLAP_MS.normal) }; });
    else await this.wait(200);
    this.slapping = null;
    this.hud.clearMessage();
    if (hit) {
      audioCall('stopMusic', { fade: 0 });
      this.sfx('squelch', 'slime_pop');
      arm.x = WIDTH - 112;
      this.shakeFor(2, scaleMs(150));
      this.floatLabel('SQUELCH', '#ff5fd2', WIDTH - 72, 112);
      if (flag) services.state.set(`flags.${flag}`, true);
      await this.wait(700);
    } else {
      audioCall('playMusic', 'win_sting_last', { fade: 0, volume: 1 });
      this.hud.setWord(9);
      this.shakeFor(2, scaleMs(300));
      await this.wait(1500);
      this.hud.setWord(0);
      await this.wait(300);
    }
    this.slapped = hit;
    await new Promise((resolve) => this.tweens.add({ targets: arm, x: WIDTH + 8, duration: scaleMs(250), onUpdate: () => { arm.x = Math.round(arm.x); }, onComplete: resolve }));
    arm.destroy();
    if (line) await this.ui.say({ who: 'lucky', small: true, text: line });
  }

  /** Lucky's arm, from under the hall door at the right of the frame: a sleeve of slime and a flat hand. */
  slapArm() {
    const art = this.textures.exists('fx_slap_arm');
    const c = this.add.container(WIDTH + 8, 124).setDepth(DEPTH.fx + 2);
    if (art) c.add(this.add.image(0, 0, 'fx_slap_arm', 0).setOrigin(0, 0));
    else for (const [x, y, w, h, color] of [[0, 0, 20, 14, 0x141018], [14, 3, 110, 8, 0x141018], [1, 1, 18, 12, 0xff5fd2], [18, 4, 106, 6, 0xff5fd2], [1, 1, 18, 2, 0xff9ae6]]) c.add(this.add.rectangle(x, y, w, h, color, 1).setOrigin(0, 0));
    return c;
  }

  balloonView() { return this.balloons || (this.balloons = new BalloonView(this)); }

  updateSlap() {
    const g = this.slapping;
    if (!g) return;
    const input = services.input;
    if (input && input.justPressed('confirm')) g.resolve(true);
    else if (this.time.now >= g.until) g.resolve(false);
  }

  /** The hand in place of the command window. CIRCLE BACK is free: the panel comes back with the new cards. */
  async chooseCards() {
    const m = this.model;
    for (;;) {
      if (this.finished || m.ended) return { cmd: 'tune' };
      const pick = await this.hud.cardMenu();
      if (!pick) return { cmd: 'tune' };
      if (pick.finisher) return { cmd: 'cards', finisher: true };
      if (pick.cards) return { cmd: 'cards', cards: pick.cards };
      if (pick.circle && m.circleBack(pick.circle)) this.sfx('page_turn', 'cursor');
    }
  }

  async chooseActionLoop(actor) {
    const m = this.model;
    if (m.cards) return this.chooseCards();
    if (m.hush) return this.chooseHush(actor);
    // A part that is only there to be tempting (ARGUE) does not get the cursor: it starts on STRUM, under it.
    let selected = m.parts[actor.uid] && m.parts[actor.uid].tempt ? 1 : 0;
    let tries = 0;
    for (;;) {
      if (this.finished || m.ended) return { cmd: 'tune' };
      // Under autoAdvance a menu that keeps coming back empty-handed (every target gray) must not spin forever.
      if (this.ui && this.ui.autoAdvance && ++tries > 12) {
        const t = m.targetable('enemy')[0];
        return t ? { cmd: 'strum', target: t.uid } : { cmd: 'tune' };
      }
      const cmds = m.commands(actor.uid);
      this.hud.setLegend(cmds.find((c) => c.legend) || null);
      const id = await this.hud.commandMenu(cmds, selected);
      if (!id) continue;
      if (id !== 'bajonka') selected = Math.max(0, cmds.findIndex((c) => c.id === id));
      if (id === 'finale') return { cmd: 'finale' };
      // The part this fight wants from them (the duel's four): it has no target and no price.
      if (id === 'part') {
        const input = m.parts[actor.uid] && m.parts[actor.uid].input;
        if (input === 'slow') return { cmd: 'part', timing: await slowPress(this, m.targetable('enemy')[0]) };
        if (input === 'rest') return { cmd: 'part', pressed: await restBar(this) };
        return { cmd: 'part' };
      }
      if (id === 'talk') {
        // TALK: who, then what to say. The enemy's line is over its head, the list is its handles, and the strip
        // shows what Diego would say before the player commits.
        const t = await this.pickTarget(m.targetsFor(actor.uid, 'talk'));
        if (t === null || t === undefined) continue;
        const entries = m.talkMenu(actor.uid, t);
        if (!entries.length) continue;
        const e = this.forcedTalk(t, entries) || await this.hud.listMenu(entries);
        if (!e) continue;
        return { cmd: 'talk', target: t, handle: e.id };
      }
      if (id === 'bajonka') {
        // MANAGEMENT: the RIFF submenu's window with one row, and `1 PAGE` where a riff shows its AMP.
        const e = await this.hud.listMenu([{ id: 'bajonka', kind: 'bajonka', label: 'BAJONKA', right: '1 PAGE', desc: BAJONKA_LINES.hint }]);
        if (!e) continue;
        const t = await this.pickTarget(m.targetsFor(actor.uid, 'bajonka'));
        if (t === null || t === undefined) continue;
        return { cmd: 'bajonka', target: t };
      }
      if (id === 'tune') return { cmd: 'tune' };
      if (id === 'bail') return { cmd: 'bail' };
      if (id === 'strum') {
        const t = await this.pickTarget(m.targetsFor(actor.uid, 'strum'));
        if (t === null) continue;
        return { cmd: 'strum', target: t };
      }
      if (id === 'riff') {
        const entries = [...m.riffMenu(actor.uid)];
        const syncs = m.syncMenu(actor.uid);
        if (syncs.length) entries.push({ divider: true, label: 'SYNC' }, ...syncs);
        let e;
        if (cmds.some((c) => c.id === 'riff' && c.panel === 'terms')) {
          // No instrument: the word bank is the window, and the riffs are under it, what needs a guitar last.
          const pick = await this.chooseTerms(actor, this.termsExtras(actor, entries));
          if (!pick) continue;
          if (pick.cmd) return pick;
          e = pick.entry;
        } else {
          if (m.hasTerms(actor)) entries.unshift({ id: 'terms', kind: 'terms', label: 'TERMS', right: `${actor.breath} BR`, desc: 'Say it instead.' });
          e = await this.hud.listMenu(entries);
          if (!e) continue;
          if (e.kind === 'terms') {
            const pick = await this.chooseTerms(actor, []);
            if (!pick) continue;
            return pick;
          }
        }
        if (e.kind === 'sync') {
          // A Sync on one enemy (Rhythm Section) picks it; a grid Sync (Math Rock) plays a bar on Sticky's lamp.
          const st = await this.pickTarget(m.targetsFor(actor.uid, 'riff', e.id));
          if (st === null) continue;
          const out = { cmd: 'sync', sync: e.id, target: st };
          if (e.grid) out.taps = await this.gridPress(m.find(e.partner) && m.find(e.partner).traits.grid13 ? m.find(e.partner) : actor);
          return out;
        }
        const t = await this.pickTarget(m.targetsFor(actor.uid, 'riff', e.id));
        if (t === null) continue;
        // Security Deposit: how much. Time Signature Change: which two names.
        if (e.perDollar) {
          const have = Math.max(0, m.money - m.moneySpent);
          const rows = [];
          for (let d = Math.min(e.perDollar.max, have); d >= 0; d--) rows.push({ id: `d${d}`, kind: 'riff', label: `$${d}`, right: `POW ${e.perDollar.pow * d}`, desc: d ? `Put down $${d}.` : 'Keep it.' });
          const pick = await this.hud.listMenu(rows);
          if (!pick) continue;
          return { cmd: 'riff', riff: e.id, target: t, dollars: Number(pick.id.slice(1)) };
        }
        if (e.swapOrder) {
          const next = m.upNext();
          if (next.length < 2) { this.hud.showMessage('Nobody is left to move.'); await this.wait(500); this.hud.clearMessage(); continue; }
          const row = (c) => ({ id: c.uid, kind: 'riff', label: c.name, right: '', desc: 'Trades places on the SETLIST.' });
          const first = await this.hud.listMenu(next.map(row));
          if (!first) continue;
          const second = await this.hud.listMenu(next.filter((c) => c.uid !== first.id).map(row));
          if (!second) continue;
          return { cmd: 'riff', riff: e.id, target: t, swap: [first.id, second.id] };
        }
        // Block the Scene: who goes on first, then who, until only one name is left.
        if (e.blockOrder) {
          const said = [];
          let left = m.living('party');
          let out = false;
          while (left.length > 1) {
            const who = await this.hud.listMenu(left.map((c) => ({ id: c.uid, kind: 'riff', label: c.name, right: `${said.length + 1}`, desc: said.length ? 'And then?' : 'Who goes on first?' })));
            if (!who) { out = true; break; }
            said.push(who.id);
            left = left.filter((c) => c.uid !== who.id);
          }
          if (out) continue;
          return { cmd: 'riff', riff: e.id, target: t, order: [...said, ...left.map((c) => c.uid)] };
        }
        // COUNT IN: the press is on the four, and the bandmate comes in on it.
        if (e.countIn) return { cmd: 'riff', riff: e.id, target: t, count: await this.pressCount() };
        // A timed riff waits for one more confirm, and the press is judged against the crash.
        if (e.timed) {
          this.lastJudge = null;
          this.lateRiff = !!e.late;
          const timing = await this.timedPress(actor, e.late && !this.swung ? 'Confirm late. A third behind the crash.' : null);
          this.lateRiff = false;
          // `clean`: the press was on the beat in a swung fight. The fight's script has a line for it.
          return { cmd: 'riff', riff: e.id, target: t, timing, ...(this.lastJudge && this.lastJudge.result === 'clean' ? { clean: true } : {}) };
        }
        // SLOW BEAT outside the duel: his chord is not in the song, so the press keeps its own.
        if (e.slow) return { cmd: 'riff', riff: e.id, target: t, slow: await slowPress(this, m.find(t), { own: true }) };
        // A grid action plays one bar of thirteen, and the player taps the accents.
        if (e.grid) return { cmd: 'riff', riff: e.id, target: t, taps: await this.gridPress(actor) };
        return { cmd: 'riff', riff: e.id, target: t };
      }
      if (id === 'noise') {
        const e = await this.hud.listMenu(m.noiseMenu(actor.uid));
        if (!e) continue;
        const t = await this.pickTarget(m.targetsFor(actor.uid, 'noise', e.id));
        if (t === null) continue;
        return { cmd: 'noise', word: e.id, target: t };
      }
      if (id === 'item') {
        const e = await this.hud.listMenu(m.usableItems());
        if (!e) continue;
        const t = await this.pickTarget(m.targetsFor(actor.uid, 'item', e.id));
        if (t === null) continue;
        return { cmd: 'item', item: e.id, target: t };
      }
    }
  }

  /** The riff rows the TERMS panel lists under the clauses: what Lucky can do now, then the GUITAR branch, gray. */
  termsExtras(actor, entries) {
    const m = this.model;
    const cut = entries.findIndex((e) => e.divider);
    const riffs = cut < 0 ? entries : entries.slice(0, cut);
    const syncs = cut < 0 ? [] : entries.slice(cut);
    const gone = (e) => m.needsGuitar(actor, m.data.riffs[e.id] || {});
    const out = [];
    const open = riffs.filter((e) => !gone(e));
    const shut = riffs.filter(gone);
    if (open.length) out.push({ divider: true, label: 'NO GUITAR NEEDED' }, ...open);
    out.push(...syncs);
    if (shut.length) out.push({ divider: true, label: 'GUITAR' }, ...shut);
    return out;
  }

  /**
   * The word bank, then who hears it. Backing out of the target goes back to the line as it was. Resolves a `terms`
   * action, `{ entry }` for a riff row, or null.
   */
  async chooseTerms(actor, extras) {
    const m = this.model;
    let picked = [];
    for (;;) {
      if (this.finished || m.ended) return null;
      const pick = await this.hud.termsMenu({ uid: actor.uid, extras, picked, at: this.lastClause || null });
      if (!pick) return null;
      if (pick.entry) return { entry: pick.entry };
      picked = pick.clauses;
      this.lastClause = picked[0];
      const t = await this.pickTarget(m.targetsFor(actor.uid, 'terms'));
      if (t !== null && t !== undefined) return { cmd: 'terms', clauses: picked, target: t };
      if (this.ui && this.ui.autoAdvance) return null;
    }
  }

  /**
   * `__slime.talk = 'fit' | 'miss'` (tests): the handle is chosen for the player. `fit` takes the finishing handle
   * when the list has one, else the handle that fits what the enemy is saying; `miss` takes the first that does not.
   */
  forcedTalk(targetUid, entries) {
    const want = typeof window !== 'undefined' && window.__slime ? window.__slime.talk : null;
    if (want !== 'fit' && want !== 'miss') return null;
    const st = this.model.talkState(this.model.find(targetUid));
    if (!st) return null;
    if (want === 'fit') { const fin = entries.find((e) => e.kind === 'talk' && e.fit); if (fin) return fin; }
    const h = (st.handles || []).find((x) => !!x.fit === (want === 'fit'));
    return h ? (entries.find((e) => e.id === h.id) || null) : null;
  }

  /**
   * A scripted choice (THE SET's [Keep fighting it] / [Let go]): the explore `choice` window and cursor, opened
   * where Ryan's caption just was, with nothing else taking input while it is up. The answer goes back through
   * `ev.resolve(index)`; the script reacts at once, so its events are drained and played here, in order, before
   * the rest of the batch. Under autoAdvance the window picks `chooseIndex` (default 0, the first option).
   */
  async playPrompt(ev) {
    if (!ev || ev.answered !== null || this.finished) return;
    this.hud.closeMenus();
    this.hud.clearMessage();
    this.setActiveActor(null);
    // Under auto-advance the window picks `ui.chooseIndex`. A prompt can name its own default (`auto`), and a test can
    // overrule both with `__slime.promptIndex`.
    const forced = typeof window !== 'undefined' && window.__slime ? window.__slime.promptIndex : null;
    const pick = Number.isInteger(forced) ? forced : (Number.isInteger(ev.auto) && !(this.ui.chooseIndex | 0) ? ev.auto : null);
    const was = this.ui.chooseIndex;
    if (pick !== null && this.ui.autoAdvance) this.ui.chooseIndex = pick;
    const i = await this.ui.choice(ev.options, { x: CAPTION_BOX.x, y: CAPTION_BOX.y });
    this.ui.chooseIndex = was;
    if (this.finished) return;
    ev.resolve(Math.max(0, i));
    await this.playEvents(this.model.drain());
  }

  /**
   * The timed press (docs/chapters/CH02_DESIGN.md "The beat"): the actor winds up, the lamp doubles at the centre
   * of the screen, and the next confirm is compared with the nearest crash. No press within two bars is off.
   * TIMING: AUTO never asks. Tests force the answer with `__slime.beat`; with autoAdvance on and no forced answer
   * the press lands.
   * @returns {Promise<'on'|'off'>}
   */
  async timedPress(actor, prompt = null, wider = false) {
    const forced = typeof window !== 'undefined' && window.__slime ? window.__slime.beat : null;
    if (forced === 'on' || forced === 'off') return forced;
    let mode = (services.settings && services.settings.timing) || 'normal';
    if (wider) mode = GRID_WIDER[mode] || mode;
    if (mode === 'auto' || (this.ui && this.ui.autoAdvance)) return 'on';
    const v = this.actors.get(actor.uid);
    const windup = v ? [`${v.sheet.key}_swing`, `${v.sheet.key}_attack`].find((k) => this.anims.exists(k)) : null;
    if (v && windup) { v.sprite.play(windup); v.sprite.anims.pause(v.sprite.anims.currentAnim.frames[0]); }
    this.hud.setLampBig(true);
    this.hud.showMessage(prompt || (this.swung ? 'Confirm late. Behind the beat.' : 'Confirm on the crash.'), { tip: true });
    services.input?.consume?.();
    const result = await new Promise((resolve) => {
      // A sticker that lets its wearer land late (ONE OF THE GREATS): that many ms more, behind the target only.
      const late = this.model.equipped(actor).reduce((n, g) => n + (g.lateMs || 0), 0);
      this.clickTrack.reset();
      this.countTrack.reset();
      this.timed = { resolve, mode, late, deadline: this.time.now + TIMED_BARS * this.clock.read().barMs };
    });
    this.timed = null;
    this.hud.setLampBig(false);
    this.hud.clearMessage();
    if (v) this.restPose(v);
    return result;
  }

  /**
   * The cycle judge's press (CH04_DESIGN.md "The cycle judge"): after the target, one more confirm within two bars,
   * judged `on` (an accent of Sticky's), `clean` (a quarter in four that is not one) or `off`. A timed riff's own
   * press is the judgment. AUTO is always `on`, and so is autoAdvance with nothing forced. `__slime.cycle = 'on' |
   * 'clean' | 'off'` forces it; `__slime.beat` forces `on` or `off`.
   * @returns {Promise<'on'|'clean'|'off'>}
   */
  async cyclePress(actor, action) {
    const sl = typeof window !== 'undefined' && window.__slime ? window.__slime : {};
    if (['on', 'clean', 'off'].includes(sl.cycle)) return sl.cycle;
    if (sl.beat === 'on' || sl.beat === 'off') return sl.beat;
    if (action.timing) return (this.lastJudge && this.lastJudge.result) || action.timing;
    const base = (services.settings && services.settings.timing) || 'normal';
    const mode = this.model.gridMercy ? (GRID_WIDER[base] || base) : base;
    if (mode === 'auto' || (this.ui && this.ui.autoAdvance)) return 'on';
    this.lastJudge = null;
    // The mercy (Greg's line): the window one step wider, and the count over the lamp.
    const mercy = !!this.model.gridMercy;
    if (mercy) this.hud.setLampLabel('THREE THREE THREE TWO TWO');
    await this.timedPress(actor, 'Confirm on an accent.', mercy);
    if (mercy) this.hud.setLampLabel('CRASH');
    const r = this.lastJudge && this.lastJudge.result;
    return r === 'on' || r === 'clean' ? r : 'off';
  }

  /**
   * A grid action (docs/chapters/CH03_DESIGN.md "The 13-step grid"): the lamp doubles at the centre of the screen,
   * the last two steps of the running bar count in, and one bar plays. Each confirm is judged against the nearest
   * accent with the TIMING window; the first accent always lands. Returns the five taps, or null for every accent.
   * `__slime.grid = 'all' | 'none' | [1, 1, 0, 1, 1]` forces them; AUTO, and autoAdvance with nothing forced, land
   * them all.
   * @returns {Promise<boolean[]|null>}
   */
  async gridPress(actor) {
    const forced = typeof window !== 'undefined' && window.__slime ? window.__slime.grid : null;
    if (forced === 'all') return null;
    if (forced === 'none') return [true, false, false, false, false];
    if (Array.isArray(forced)) return forced.slice(0, 5).map((x) => !!x);
    let mode = (services.settings && services.settings.timing) || 'normal';
    // The Dome's mercy: the window widens one step, and the count is printed over the lamp as it runs.
    const mercy = !!(this.model && this.model.gridMercy);
    if (mercy) mode = GRID_WIDER[mode] || mode;
    if (mode === 'auto' || (this.ui && this.ui.autoAdvance)) return null;
    const info = this.clock.read();
    this.hud.markAccent(null);
    this.hud.setLampBig(true);
    this.hud.setLampLabel(mercy ? 'THREE THREE THREE TWO TWO' : 'CLANG SPLAT BAM WHIRR CRASH!');
    this.hud.showMessage('Confirm on the accents.', { tip: true });
    services.input?.consume?.();
    const taps = await new Promise((resolve) => {
      this.grid = { resolve, mode, actor, mercy, bar: info.bar + 1, taps: [false, false, false, false, false], done: new Set(), counted: new Set(), started: this.time.now, step: -1 };
    });
    this.grid = null;
    this.hud.setLampBig(false);
    this.hud.setLampLabel('CRASH');
    this.hud.clearMessage();
    this.time.delayedCall(scaleMs(600), () => { if (this.hud && !this.grid) this.hud.markAccent(null); });
    return taps;
  }

  /** The grid bar, once a frame: the count-in, each tap judged, each accent that passes marked, then the answer. */
  updateGrid() {
    const g = this.grid;
    if (!g) return;
    const info = this.clock.read();
    // The clock re-anchored under us (the song dropped out): start the bar again from the next downbeat.
    if (info.bar < g.bar - 2) g.bar = info.bar + 1;
    const acc = this.clock.gridAccents(info);
    const rel = (info.bar - g.bar) * info.barMs + info.inBar; // ms from the grid bar's downbeat (negative: before it)
    const windowMs = TIMING_WINDOWS[g.mode] ?? TIMING_WINDOWS.normal;
    // The count-in: the last two steps of the running bar tick.
    for (const k of [2, 1]) if (rel >= -k * acc.stepMs && rel < 0 && !g.counted.has(k)) { g.counted.add(k); this.sfx('tick_138', 'count_click', { volume: 0.5 }); }
    // The mercy count: each step's number in its group, printed as the bar runs (1 2 3, 1 2 3, 1 2 3, 1 2, 1 2).
    if (g.mercy && rel >= 0 && acc.stepMs > 0) {
      const step = Math.min(GRID_COUNT.length - 1, Math.floor(rel / acc.stepMs));
      if (step !== g.step) { g.step = step; this.hud.setLampLabel(GRID_COUNT.slice(0, step + 1).join(' ')); }
    }
    const input = services.input;
    if (input && input.justPressed('confirm') && rel > -windowMs) {
      let best = -1; let off = Infinity;
      acc.at.forEach((at, i) => { const d = Math.abs(rel - at); if (!g.done.has(i) && d < off) { off = d; best = i; } });
      if (best >= 0 && off <= windowMs) { g.taps[best] = true; g.done.add(best); this.hud.markAccent(best, true); this.gridHit(g.actor, best); }
    }
    acc.at.forEach((at, i) => {
      if (g.done.has(i)) return;
      // The one always lands, on its own: it is the downbeat.
      if (i === 0 && rel >= 0) { g.taps[0] = true; g.done.add(0); this.hud.markAccent(0, true); this.gridHit(g.actor, 0); return; }
      if (rel > at + windowMs) { g.done.add(i); this.hud.markAccent(i, false); }
    });
    if (g.done.size >= acc.at.length || this.time.now - g.started > 4 * info.barMs) g.resolve(g.taps);
  }

  /** Sticky hits an accent: his sprite and a drum. */
  gridHit(actor, i) {
    this.sfx(i === 4 ? 'cymbal' : 'drum_hit', 'drum_hit', { volume: 0.6 });
    const v = actor ? this.actors.get(actor.uid) : null;
    const key = v ? `${v.sheet.key}_${i === 0 ? 'crash' : 'accent'}` : null;
    if (v && key && this.anims.exists(key)) { v.sprite.play(key); const rest = this.restKey(v); if (rest) v.sprite.chain(rest); }
  }

  /** Answer the timed press: a confirm judged against the crash, or the two-bar timeout. */
  updateTimed() {
    const t = this.timed;
    if (!t) return;
    // The click track: where this press is wanted. A cycle fight wants an accent, never one of the four.
    const cycle = this.model && this.model.judge === 'cycle';
    const onTarget = this.click(cycle ? this.clock.gridDistances(this.clock.read(), 0).accMs : this.judgeTimed('normal').offsetMs);
    // A crash comes once a bar, so the beats before it are counted in, lower and quieter.
    if (!cycle && !(this.swung && this.songClock)) {
      const info = this.clock.read();
      const beatMs = info.barMs / Math.max(1, info.beatsPerBar || 4);
      const pos = ((info.inBar % beatMs) + beatMs) % beatMs;
      this.click(Math.min(pos, beatMs - pos), { track: this.countTrack, mute: onTarget, pitch: 0.7, volume: 0.5 });
    }
    const input = services.input;
    if (input && input.justPressed('confirm')) {
      let j = this.judgeTimed(t.mode);
      if (j.result !== 'on' && t.late) {
        const behind = this.lateBy();
        if (behind >= 0 && behind <= (j.windowMs || 0) + t.late) j = { ...j, result: 'on', late: true };
      }
      this.lastJudge = j;
      if (j.result === 'clean') this.floatLabel(this.model && this.model.judge === 'cycle' ? 'CLEAN' : 'TOO CLEAN', '#c8ccd4');
      t.resolve(j.result === 'on' ? 'on' : 'off');
    } else if (this.time.now >= t.deadline) {
      this.lastJudge = { result: 'off', offsetMs: null, timeout: true };
      t.resolve('off');
    }
  }

  /**
   * CLICK TRACK (Options): a timed prompt says once a frame how far its nearest target is, and the click sounds on
   * the target. It is heard in a fight played in silence too.
   */
  click(ms, { track = this.clickTrack, mute = false, pitch = 1, volume = 1 } = {}) {
    if (!(services.settings && services.settings.click)) return false;
    if (!track.feed(ms)) return false;
    if (mute) return false;
    this.clicks += 1;
    audioCall('sfx', 'count_click', { loud: true, pitch, volume });
    return true;
  }

  /**
   * How far the drummer's crash `k` lands off the downbeat of bar `k`, in ms, early or late: nothing, unless a
   * script has him off the lamp (`model.drummerDrift`, the Library set). Rolled once a bar.
   */
  driftFor(k) {
    const max = (this.model && this.model.drummerDrift) || 0;
    if (!max) return 0;
    if (!this.drifts.has(k)) {
      this.drifts.set(k, Math.round((Math.random() * 2 - 1) * max));
      for (const old of this.drifts.keys()) if (old < k - 4) this.drifts.delete(old);
    }
    return this.drifts.get(k);
  }

  /** How far behind its target a press made now is, in ms: the crash, or the swung eighth in a swung fight. */
  lateBy() {
    if (this.swung && this.songClock) { const w = this.songClock.swing(); return w.pos - (w.beatMs * 2) / 3; }
    return this.clock.read().inBar;
  }

  /** Judge a press against the crash the drummer actually plays: the lamp's, unless he is off it. */
  judgeTimed(mode) {
    // A cycle fight: on an accent, clean on a quarter, or off (CH04_DESIGN.md "The cycle judge").
    if (this.model && this.model.judge === 'cycle') return this.clock.judgeCycle(mode);
    // A swung fight: every timed riff is judged on the late window (CH04_DESIGN.md "Swing").
    if (this.swung && this.songClock) return this.songClock.judgeSwing(mode);
    // A riff that is played late (the SWING cover): the target is a third of a bar behind the crash.
    if (this.lateRiff) {
      const info = this.clock.read();
      const windowMs = TIMING_WINDOWS[mode] ?? TIMING_WINDOWS.normal;
      const offsetMs = Math.abs(info.inBar - info.barMs / 3);
      return { result: offsetMs <= windowMs ? 'on' : 'off', offsetMs, windowMs, late: true };
    }
    if (!(this.model && this.model.drummerDrift)) return this.clock.judge(mode);
    const info = this.clock.read();
    const now = info.bar * info.barMs + info.inBar;
    const offsetMs = Math.min(...[info.bar, info.bar + 1].map((k) => Math.abs(now - (k * info.barMs + this.driftFor(k)))));
    const windowMs = TIMING_WINDOWS[mode] ?? TIMING_WINDOWS.normal;
    return { result: offsetMs <= windowMs ? 'on' : 'off', offsetMs, windowMs, drift: true };
  }

  // ---- dodges (docs/chapters/CH04_DESIGN.md "Dodges", "Swing", "Volleys and syllables") --------------------------

  /** Where the lamp is, in ms on its own clock: the thirteen a strict lamp keeps when the song is in four. */
  lampNow() {
    const info = this.clock.read();
    return { ms: info.bar * info.barMs + info.inBar, beatMs: info.barMs / 4, barMs: info.barMs };
  }

  /** Where the song is, in ms since it started, on the song's own clock. */
  songNow() {
    const info = this.songClock.read();
    return { ms: info.bar * info.barMs + info.inBar, beatMs: info.barMs / info.beatsPerBar };
  }

  /** A small word that lifts off the middle of the stage and fades: TOO CLEAN, DODGE. */
  floatLabel(text, color = '#f8d820', x = Math.round(WIDTH / 2), y = 112) {
    const label = this.add.text(x, y, text, { fontFamily: PIXEL_FONT, fontSize: '8px', color, resolution: 1 }).setOrigin(0.5, 0.5).setDepth(DEPTH.fx + 5);
    label.setShadow(1, 1, '#141018', 0, false, true);
    this.tweens.add({ targets: label, y: y - 8, alpha: 0, duration: scaleMs(600), delay: scaleMs(200), onComplete: () => label.destroy() });
  }

  /**
   * One press a hit. Each hit is an object that crosses from the enemy to its target and arrives on the grid the
   * move names: `swing` lands on the second eighth of a beat, two thirds through it. A ring closes on the target
   * as it comes. A confirm inside the TIMING window of an arrival dodges that hit; a confirm anywhere else spends
   * the next one. Members who cannot dodge get no ring. TIMING: AUTO dodges everything, as does autoAdvance with
   * nothing forced. `__slime.dodge = 'all' | 'none' | [1, 0, ...]` forces the answer.
   * @returns {Promise<number[]>} 1 for each hit dodged, in the plan's order
   */
  async dodgePresses(actor, action, plan) {
    const n = plan.hits.length;
    const forced = typeof window !== 'undefined' && window.__slime ? window.__slime.dodge : null;
    const mode = (services.settings && services.settings.timing) || 'normal';
    let answer = null;
    if (forced === 'all') answer = plan.hits.map((h) => (h.can ? 1 : 0));
    else if (forced === 'none') answer = plan.hits.map(() => 0);
    else if (forced === 'mark') answer = plan.hits.map((h) => (h.can && plan.grid === 'offgrid' ? -1 : 0));
    else if (Array.isArray(forced)) answer = plan.hits.map((h, i) => { const f = forced[i % forced.length]; return h.can && f ? (f === -1 && plan.grid === 'offgrid' ? -1 : 1) : 0; });
    else if (mode === 'auto' || (this.ui && this.ui.autoAdvance)) answer = plan.hits.map((h) => (h.can ? 1 : 0));
    this.lastDodge = { grid: plan.grid, hits: n, forced: answer !== null, result: answer };
    const move = this.model.moveFor(actor, action.skill) || {};
    const from = this.actors.get(actor.uid);
    this.hud.showMessage(`${actor.name}: ${move.name || action.skill}!`);
    if (from) this.playAnim(actor.uid, move.anim || 'attack');
    // Sticky takes syllables out of a volley before it is thrown.
    if (plan.volley && plan.knocked) {
      const knocker = this.model.volleyKnocker();
      if (knocker) this.drummerHit(knocker, 'accent');
      this.sfx('tin_clank', 'cymbal');
      this.floatLabel('CLANG', '#f8d820', from ? from.root.x : WIDTH / 2, from ? from.root.y - 30 : 112);
      await this.wait(260);
    }
    // When each one lands: the first swung eighth at least two beats off, then one a beat. Off the grid, each hit
    // lands on the downbeat after a whole bar of the lamp's thirteen, and that bar is when to press.
    const off = plan.grid === 'offgrid';
    const { ms, beatMs, barMs } = off ? this.lampNow() : this.songNow();
    const lateOf = off ? ((k) => k * barMs) : ((k) => k * beatMs + (plan.grid === 'swing' ? (beatMs * 2) / 3 : 0));
    let k = off ? Math.floor(ms / barMs) + 2 : Math.ceil((ms + beatMs * 2) / beatMs);
    const quick = answer !== null;
    const objs = plan.hits.map((h, i) => {
      const tv = this.actors.get(h.target);
      const x0 = from ? from.root.x : WIDTH / 2, y0 = from ? from.root.y - 20 : FEET_Y - 20;
      const x1 = tv ? tv.root.x : WIDTH / 2, y1 = tv ? tv.root.y - 12 : STAGE_Y - 12;
      const label = h.word ? String(h.word).replace(/_/g, '-').toUpperCase() : null;
      const key = h.word ? `word_${h.word}` : null;
      const obj = key && this.textures.exists(key) ? this.add.image(x0, y0, key, 0).setOrigin(0.5, 0.5)
        : (label ? this.add.text(x0, y0, label, { fontFamily: PIXEL_FONT, fontSize: '8px', color: '#f8f8f8', resolution: 1 }).setOrigin(0.5, 0.5).setShadow(1, 1, '#141018', 0, false, true)
          : this.add.rectangle(x0, y0, 6, 6, 0xf8d820, 1).setOrigin(0.5, 0.5));
      obj.setDepth(DEPTH.fx + 2).setVisible(false);
      const ring = h.can && !quick ? this.add.graphics().setDepth(DEPTH.fx + 1) : null;
      return { i, h, obj, ring, x0, y0, x1, y1, at: quick ? ms + 180 + i * 120 : lateOf(k + i), leave: quick ? ms + i * 120 : lateOf(k + i) - (off ? barMs : beatMs * 2), state: 'pending' };
    });
    services.input?.consume?.();
    const result = await new Promise((resolve) => {
      this.dodge = { resolve, objs, mode, answer, plan, offgrid: off, started: this.time.now, beatMs, lastMs: ms, lateOf: plan.grid === 'swing' ? 2 / 3 : 0 };
    });
    this.dodge = null;
    for (const o of objs) { if (o.ring) o.ring.destroy(); if (o.obj && o.obj.active) o.obj.destroy(); }
    this.hud.clearMessage();
    if (this.lastDodge) this.lastDodge.result = result;
    return result;
  }

  /** The dodge, once a frame: the objects fly, the rings close, a press is judged, and each arrival is resolved. */
  updateDodge() {
    const d = this.dodge;
    if (!d) return;
    const { ms, beatMs } = d.offgrid ? this.lampNow() : this.songNow();
    // The clock can change under a dodge: the song comes in a moment after the fight opens, and then it is the
    // song's bar that counts. Everything still in the air is put back on the new clock, in the same order. The lamp's
    // own thirteen (off the grid) does not follow the song.
    if (!d.answer && !d.offgrid && (ms < d.lastMs - 50 || Math.abs(beatMs - d.beatMs) > 1)) {
      d.beatMs = beatMs;
      let k = Math.ceil((ms + beatMs * 2) / beatMs);
      for (const o of d.objs) {
        if (o.state === 'done') continue;
        o.at = (k + d.lateOf) * beatMs;
        o.leave = o.at - beatMs * 2;
        o.obj.setVisible(false);
        if (o.ring) o.ring.clear();
        k += 1;
      }
    }
    d.lastMs = ms;
    const windowMs = TIMING_WINDOWS[d.mode] ?? TIMING_WINDOWS.normal;
    // The click track: each hit somebody can dodge, as it arrives.
    if (!d.answer) this.click(Math.min(...d.objs.filter((o) => o.state === 'pending' && o.h.can).map((o) => Math.abs(o.at - ms)), Infinity));
    const input = services.input;
    if (!d.answer && d.offgrid && input && input.justPressed('confirm')) {
      // Off the grid: the hit whose bar is running. A press on an accent that is not on four dodges it; a press on
      // one of the four marks is his grid, and the hit lands as a crit; anything else lets it land.
      const best = d.objs.filter((o) => o.state === 'pending' && o.h.can && ms >= o.leave && ms <= o.at + windowMs).sort((a, b) => a.at - b.at)[0];
      if (best) {
        const j = this.clock.judgeOffGrid(d.mode);
        if (j.result === 'on') { best.state = 'dodged'; this.sfx('whoosh', 'miss'); }
        else if (j.result === 'mark') { best.state = 'mark'; this.floatLabel('ON FOUR', '#e03040', best.x1, best.y1 - 10); }
        else { best.state = 'hit'; this.floatLabel('OFF', '#c8ccd4', best.x1, best.y1 - 10); }
      }
    } else if (!d.answer && input && input.justPressed('confirm')) {
      // The nearest hit still in the air that somebody can dodge.
      const open = d.objs.filter((o) => o.state === 'pending' && o.h.can);
      let best = null;
      for (const o of open) if (!best || Math.abs(o.at - ms) < Math.abs(best.at - ms)) best = o;
      if (best && Math.abs(best.at - ms) <= windowMs) {
        const j = d.plan.grid === 'swing' ? this.songClock.judgeSwing(d.mode) : { result: 'on' };
        if (j.result === 'clean') { best.state = 'hit'; this.floatLabel('TOO CLEAN', '#c8ccd4', best.x1, best.y1 - 10); }
        else { best.state = 'dodged'; this.sfx('whoosh', 'miss'); }
      } else {
        // A press on nothing spends the next one: it is going to land.
        const next = open.sort((a, b) => a.at - b.at)[0];
        if (next) {
          next.state = 'hit';
          const clean = d.plan.grid === 'swing' && this.songClock.judgeSwing(d.mode).result === 'clean';
          this.floatLabel(clean ? 'TOO CLEAN' : 'EARLY', '#c8ccd4', next.x1, next.y1 - 10);
        }
      }
    }
    let live = 0;
    for (const o of d.objs) {
      if (o.state === 'done') continue;
      live += 1;
      if (ms < o.leave) continue;
      const t = Math.max(0, Math.min(1, (ms - o.leave) / Math.max(1, o.at - o.leave)));
      o.obj.setVisible(true);
      // An arc, on whole pixels.
      o.obj.x = Math.round(o.x0 + (o.x1 - o.x0) * t);
      o.obj.y = Math.round(o.y0 + (o.y1 - o.y0) * t - Math.sin(t * Math.PI) * 28);
      if (o.ring) {
        o.ring.clear();
        if (o.state === 'pending') { o.ring.lineStyle(1, 0xf8d820, 1); o.ring.strokeCircle(o.x1, o.y1, Math.round(4 + (1 - t) * 18)); o.ring.lineStyle(1, 0xf8f8f8, 0.7); o.ring.strokeCircle(o.x1, o.y1, 4); }
      }
      if (ms >= o.at + (d.answer ? 0 : windowMs)) {
        const dodged = d.answer ? d.answer[o.i] > 0 : o.state === 'dodged';
        o.result = dodged ? 1 : ((d.answer ? d.answer[o.i] === -1 : o.state === 'mark') ? -1 : 0);
        o.state = 'done';
        if (o.ring) o.ring.clear();
        if (dodged) {
          // It goes past and lands in the wings.
          this.tweens.add({ targets: o.obj, x: o.x1 + (o.x1 >= o.x0 ? 60 : -60), y: o.y1 - 30, alpha: 0, duration: scaleMs(260), onComplete: () => o.obj.destroy() });
        } else o.obj.destroy();
      }
    }
    // Everything has landed or gone past, or the clock has stopped answering: four bars is the longest it can take.
    const stuck = this.time.now - d.started > d.beatMs * (16 + d.objs.length);
    if (!live || stuck) d.resolve(d.objs.map((o) => (stuck && o.state !== 'done' ? (d.answer ? (d.answer[o.i] || 0) : (o.state === 'dodged' ? 1 : (o.state === 'mark' ? -1 : 0))) : (o.result || 0))));
  }

  /**
   * Earl is the tell: in a swung fight a low pip beside the lamp lights on every swung eighth, the first and the
   * third step of each beat, which is where the song's swing voice plays.
   */
  updateSwingPip() {
    if (!this.swung || !this.songClock || !this.hud) { if (this.swingPip) this.swingPip.setVisible(false); return; }
    if (!this.swingPip) this.swingPip = this.add.rectangle(92, 19, 4, 4, 0x3a3a4a, 1).setOrigin(0, 0).setDepth(DEPTH.icons);
    const sw = this.songClock.swing();
    const lit = sw.pos < 60 || (sw.pos >= (sw.beatMs * 2) / 3 && sw.pos < (sw.beatMs * 2) / 3 + 60);
    this.swingPip.setVisible(this.hud.visible !== false).setFillStyle(lit ? 0xf8d820 : 0x3a3a4a, 1);
    if (this.dodge) this.swingPip.setPosition(Math.round(WIDTH / 2) - 2, 96).setScale(2); else this.swingPip.setPosition(92, 19).setScale(1);
  }

  /** The sprite's resting animation: a held pose while HIDING or BURROWED or holding a lock, else its idle loop. */
  restKey(v) {
    const key = v.sheet.key;
    const c = v.c;
    for (const s of c.status || []) {
      const pose = STATUS_POSE[s.id];
      if (pose && this.anims.exists(`${key}_${pose}`)) return `${key}_${pose}`;
    }
    // Under a balloon and under a quarter: nobody can read the number, so they kneel.
    if (this.model.covers && this.model.covers[c.uid] && c.hp * 4 < c.maxHp && this.anims.exists(`${key}_hurt`)) return `${key}_hurt`;
    if (c.lock && this.anims.exists(`${key}_lock`)) return `${key}_lock`;
    if (v.standing && this.anims.exists(`${key}_${v.standing}`)) return `${key}_${v.standing}`;
    if (v.sheet.kind === 'map') return `${key}_idle_left`;
    // A sheet can wear down: `idle_worn1` below two thirds of its HP, `idle_worn2` below a third (the Ice Sculpture melts).
    const frac = c.maxHp > 0 ? c.hp / c.maxHp : 1;
    for (const [n, at] of [[2, 1 / 3], [1, 2 / 3]]) if (frac <= at && this.anims.exists(`${key}_idle_worn${n}`)) return `${key}_idle_worn${n}`;
    return [`${key}_idle`, `${key}_loop`].find((k) => this.anims.exists(k)) || null;
  }

  restPose(v) {
    if (!v || !v.sprite || v.c.ko) return;
    // OFFLINE: it is not in the room.
    const away = (v.c.status || []).some((s) => s.id === 'OFFLINE');
    if (away !== !!v.away) { v.away = away; v.sprite.setAlpha(away ? 0.35 : 1); }
    const k = this.restKey(v);
    if (k && this.anims.exists(k)) v.sprite.play(k, true);
  }

  /**
   * Returns a uid, undefined (no choice needed) or null (cancelled). `gray` maps a uid to the line that says why
   * it cannot be chosen (the cursor still lands there); `tags` maps a uid to a word for its name plate.
   */
  async pickTarget({ mode, targets, gray = null, tags = null }) {
    if (mode === 'none' || mode === 'self' || mode === 'allEnemies' || mode === 'party' || mode === 'all') return undefined;
    const views = targets.map((uid) => this.actors.get(uid)).filter(Boolean).map((v) => ({
      ...this.viewBounds(v),
      gray: (gray && gray[v.uid]) || null,
      tag: (tags && tags[v.uid]) || null,
      bar: v.c.bar && !v.c.barDone ? `${v.c.bar.id} ${v.c.bar.value}` : null,
    }));
    if (!views.length) return undefined;
    const uid = await this.hud.targetMenu(views);
    return uid === null ? null : uid;
  }

  /**
   * The eternal worm (STORY_BIBLE.md "The setlist"): a ring that eats its own tail, turning behind the band for as
   * long as Vermis Aeternus is played. Drawn here, a segment at a time, so it can turn. Nobody on stage looks at it.
   */
  showWorm() {
    if (this.wormView) return;
    const g = this.add.graphics().setDepth(DEPTH.bg + 5);
    const view = { g, timer: null, phase: 0 };
    this.wormView = view;
    this.drawWorm(view);
    view.timer = this.time.addEvent({ delay: 140, loop: true, callback: () => { view.phase += 1; this.drawWorm(view); } });
  }

  hideWorm() {
    const view = this.wormView;
    if (!view) return;
    if (view.timer) view.timer.remove(false);
    view.g.destroy();
    this.wormView = null;
  }

  drawWorm(view) {
    const g = view.g;
    g.clear();
    const N = WORM.segs;
    const seg = (i) => {
      // i counts from the head (0) back to the tail (N - 1). The whole ring turns one segment a beat.
      const a = ((i + view.phase) / (N + 2)) * Math.PI * 2;
      const near = Math.sin(a); // 1 at the front of the ring, -1 at the back
      const taper = i > N - 7 ? (N - i) / 7 : 1;
      const r = Math.max(1, Math.round((WORM.r + near * 1.5) * taper));
      return { i, near, r, x: Math.round(WORM.cx + Math.cos(a) * WORM.rx), y: Math.round(WORM.cy + near * WORM.ry) };
    };
    const segs = [];
    for (let i = 0; i < N; i++) segs.push(seg(i));
    segs.sort((p, q) => p.near - q.near || q.i - p.i);
    for (const s of segs) {
      g.fillStyle(0x141018, 1); g.fillCircle(s.x, s.y, s.r + 1);
      g.fillStyle((s.i + 1) % 3 === 0 ? 0x6c7890 : 0x8ca4cc, 1); g.fillCircle(s.x, s.y, s.r);
      if (s.r > 3) { g.fillStyle(0xbcd0ec, 1); g.fillRect(s.x - 2, s.y - s.r + 1, 3, 1); }
      if (s.i === 0) {
        // The mouth, open on the tail in front of it.
        g.fillStyle(0x141018, 1); g.fillCircle(s.x, s.y, Math.max(1, s.r - 2));
        g.fillStyle(0xf8f8f8, 1); g.fillRect(s.x - 2, s.y - s.r + 2, 1, 1); g.fillRect(s.x + 1, s.y - s.r + 2, 1, 1); g.fillRect(s.x - 2, s.y + s.r - 3, 1, 1); g.fillRect(s.x + 1, s.y + s.r - 3, 1, 1);
      }
    }
  }

  update(time, delta) {
    if (this.bg) this.bg.update(delta);
    if (this.hud) this.hud.update(delta);
    this.updateShake();
    this.updateBeat();
    this.updateTimed();
    this.updateGrid();
    tickPart(this);
    this.updateHush();
    this.updateStill();
    this.updateSlap();
    this.updateDodge();
    if (this.balloons) this.balloons.tick();
    if (this.counting && services.input && services.input.justPressed('confirm')) this.counting.onAction('confirm');
    this.updateSwingPip();
    this.updateDeadline(delta);
    const input = services.input;
    if (this.hud && this.hud.hasMenu() && input && !(this.ui && this.ui.isBusy())) {
      for (const a of ['up', 'down', 'left', 'right', 'confirm', 'cancel']) if (input.justPressed(a)) { this.hud.onAction(a); break; }
    }
  }

  /**
   * A live deadline counts in battle too (docs/chapters/CH03_DESIGN.md "The deadline tag goes live"): the tag sits
   * on the top edge of the party window, red and ticking under two minutes, blinking at 0:00.
   */
  updateDeadline(delta) {
    const st = services.state;
    if (!st || !this.hud || !this.model) return;
    if (!this.finished) {
      const r = Deadline.tick(st, delta);
      if (r && r.out) this.sfx('phone_buzz');
      else if (r && r.second) this.sfx('tick', 'caption_tick', { volume: 0.5 });
    }
    const tag = Deadline.tag(st);
    if (!tag || !tag.live) { this.hud.setDeadline(null); return; }
    this.hud.setDeadline(tag.text, { urgent: tag.urgent, hidden: tag.out && Math.floor(this.time.now / 400) % 2 === 1 });
  }

  /**
   * Once a frame: the lamp follows the clock while a drummer is on stage, the drummer hits the crash on the
   * downbeat of every bar, and the targeting lines track their sprites.
   */
  updateBeat() {
    if (!this.model || !this.hud || !this.clock) return;
    const drummer = this.model.drummer();
    // He is resting (the second duel): no lamp and no hits, unless somebody is in the middle of a timed riff.
    if (!drummer || (this.encounter && this.encounter.stillKit && !this.grid && !this.timed)) { this.hud.setLamp(null); return; }
    const info = this.clock.read();
    this.hud.setLamp(info);
    if (this.model.drummerDrift) {
      // He is not on the lamp: crash `k` lands `driftFor(k)` ms off the downbeat of bar `k`, early or late.
      if (info.bar < this.lastCrash - 1) { this.lastCrash = info.bar - 1; this.drifts.clear(); } // the clock re-anchored
      const now = info.bar * info.barMs + info.inBar;
      for (const k of [info.bar, info.bar + 1]) {
        if (k > this.lastCrash && now >= k * info.barMs + this.driftFor(k)) { this.lastCrash = k; this.drummerHit(drummer); }
      }
      this.lastBar = info.bar;
    } else if (info.bar !== this.lastBar) {
      this.lastBar = info.bar;
      this.lastCrash = info.bar;
      this.drummerHit(drummer);
    } else if (info.accents && drummer.traits && drummer.traits.grid13 && !this.grid) {
      // Sticky hits every accent of his bar, not only the one.
      const key = info.bar * 32 + info.beat;
      if (key !== this.lastAccent && info.accents.includes(info.beat + 1) && info.beat > 0) { this.lastAccent = key; this.drummerHit(drummer, 'accent'); }
    }
    for (const [uid, g] of this.lockLines) this.drawLockLine(uid, g);
  }

  /** The drummer's crash. Only from the idle loop: a hit, a hurt frame or his own attack is not interrupted. */
  drummerHit(drummer, anim = 'crash') {
    const v = this.actors.get(drummer.uid);
    const crash = v ? `${v.sheet.key}_${anim}` : null;
    const cur = v && v.sprite.anims.currentAnim ? v.sprite.anims.currentAnim.key : '';
    if (v && crash && this.anims.exists(crash) && (!cur || cur === this.restKey(v))) { v.sprite.play(crash); const rest = this.restKey(v); if (rest) v.sprite.chain(rest); }
  }

  /** The red line from a drone to the member it has locked (TARGETED). */
  drawLockLine(uid, g) {
    const v = this.actors.get(uid);
    const lock = v && v.c.lock;
    const t = lock ? this.actors.get(lock.target) : null;
    g.clear();
    if (!v || !t || !v.root.visible) return;
    const blink = Math.floor(this.time.now / 120) % 2 === 0;
    g.lineStyle(1, blink ? 0xd83030 : 0xff5a5a, 1);
    g.lineBetween(Math.round(v.root.x + v.w / 2 - 4), Math.round(v.root.y - v.h / 2), Math.round(t.root.x - 6), Math.round(t.root.y - t.h / 2));
    g.strokeCircle(Math.round(t.root.x), Math.round(t.root.y - t.h / 2), 5);
  }

  // ---- event playback ---------------------------------------------------------------------------

  async playEvents(events) {
    for (const ev of events) {
      if (this.finished) break;
      // BAJONKA's dark lifts on the result (`stack` / `serve`). Anything a script says in between is said with the
      // lights on: a window over a black screen would read as a cutscene.
      if (this.dark && ['say', 'caption', 'prompt', 'word', 'scan', 'toast'].includes(ev.type)) this.lightsUp();
      try { await this.playEvent(ev); } catch (err) { console.error('[battle] event failed:', ev && ev.type, err && err.stack ? err.stack : err); }
    }
    this.restActed();
    if (this.dark) this.lightsUp(); // whatever happened, the lights come back
  }

  /** Whoever was playing puts it down. A riff's animation loops, so nothing else ends it. */
  restActed() {
    for (const v of this.actors.values()) if (v.acting) { v.acting = false; this.restPose(v); }
  }

  /** Rows for `playReel`: everything the band can do, and what the enemies in this fight can. */
  fxRows() {
    const here = [...new Set(this.model.combatants.filter((c) => c.side === 'enemy').map((c) => c.id))];
    return [...bandActions(this.data_), ...here.flatMap((id) => foeActions(id, this.data_.enemies[id] || {}))];
  }

  /** The debug menu's ANIMATIONS: play these one after another, by name, with nothing happening in the fight. */
  async playReel(rows) {
    const reel = (this.reel = {});
    for (const r of rows) {
      if (this.finished || !this.fx || this.reel !== reel) return;
      this.hud.showMessage(`${r.group}: ${r.label}`);
      await this.wait(200);
      if (this.fx) await this.fx.preview({ ...r, toon: this.model.toonLevel });
      if (!this.finished) await this.wait(250);
    }
    if (!this.finished && this.hud) this.hud.clearMessage();
  }

  /** A small picture nobody waits for: the spark of a hit, a heal, AMP going in, a status landing. */
  spark(kind, id, uid) { if (this.fx) this.fx.spark(kind, id, this.actors.get(uid)); }

  async playEvent(ev) {
    const m = this.model;
    switch (ev.type) {
      case 'round':
        this.hideWorm(); // a new round is a new song, or none
        this.hud.refresh();
        break;
      case 'setlist': case 'roundEnd':
        this.hud.refresh();
        break;
      case 'song':
        if (ev.stage === 'worm') this.showWorm();
        break;
      case 'turn':
        this.setActiveActor(ev.who);
        this.restActed();
        this.hud.refresh();
        break;
      case 'timing':
        await this.showTiming(ev);
        break;
      case 'lock': {
        const v = this.actors.get(ev.who);
        if (v) { this.restPose(v); if (!this.lockLines.has(ev.who)) this.lockLines.set(ev.who, this.add.graphics().setDepth(DEPTH.fx - 1)); }
        this.hud.refreshStatus();
        await this.wait(T.status);
        break;
      }
      case 'lockBreak': {
        const g = this.lockLines.get(ev.who);
        if (g) { g.destroy(); this.lockLines.delete(ev.who); }
        const v = this.actors.get(ev.who);
        if (v) this.restPose(v);
        this.hud.refreshStatus();
        break;
      }
      case 'rally': {
        const v = this.actors.get(ev.who);
        if (v) { this.restPose(v); this.sfx('slime_pop'); this.shakeFor(1, scaleMs(120)); }
        this.hud.refresh();
        break;
      }
      case 'groove':
        this.hud.setGroove(ev.value, ev.max || 3);
        break;
      case 'stage':
        await this.playStage(ev);
        break;
      case 'text':
        this.hud.showMessage(ev.text);
        // A line that wraps holds longer: 25 ms for every character past the first row.
        await this.wait(T.text + T.textPerChar * Math.max(0, String(ev.text).length - 29));
        break;
      case 'say':
        this.hud.clearMessage();
        await this.ui.say({ who: ev.who, text: ev.text, portrait: ev.portrait });
        break;
      case 'caption':
        this.hud.clearMessage();
        this.sfx('caption_tick', 'cursor');
        await this.ui.say({ who: 'ryan_caption', text: ev.text });
        break;
      case 'toast':
        this.ui.toast(ev.text, scaleMs(readMs(ev.text, 1400)), { tip: !!ev.tip });
        break;
      case 'fx':
        if (this.fx) await this.fx.play(ev);
        break;
      case 'anim':
        await this.playAnim(ev.who, ev.key, ev.alt);
        break;
      case 'damage':
        await this.showDamage(ev);
        break;
      case 'heal': {
        const v = this.actors.get(ev.target);
        if (v && ev.revive) await this.showRevive(v);
        if (v) { this.sfx('item'); this.spark('impact', 'heal', ev.target); await spawnDamage(this, v.root.x, v.root.y - v.h, { amount: ev.amount, heal: true }); }
        this.hud.refreshStatus();
        break;
      }
      case 'amp':
        if (ev.delta >= 3) this.spark('impact', 'amp', ev.who);
        this.hud.refreshStatus();
        break;
      case 'meter':
        this.hud.setMeter(ev.value, ev.level, { beige: m.hasBrian() });
        break;
      case 'toon':
        await this.onToonLevel(ev.level);
        break;
      case 'bounce':
        await this.throwWord(ev);
        break;
      case 'toonSave':
        this.sfx('tear', 'feedback');
        this.shakeFor(3, scaleMs(240));
        break;
      case 'transform':
        await this.transform(ev);
        break;
      case 'stance': {
        // CYAN, on or off: the sheet, the face and the color of the PUNK label.
        const v = this.actors.get(ev.who);
        if (v) { this.applySheet(v, this.resolveSheet(v.c)); this.sfx('slime_pop'); if (v.c.ko) this.showKoFrame(v); }
        this.hud.setMeter(m.meter, m.toonLevel, { beige: ev.beige });
        break;
      }
      case 'mood': {
        // Lucky's palette as HUD: the mood sheet (lucky_battle_rage …) or its overworld variant
        // (lucky_rage …) when present; never a tint. Calm restores the base battle sheet.
        const v = this.actors.get(ev.who);
        if (v) {
          const want = ev.mood === 'calm' ? this.resolveSheet(v.c) : this.resolveSheetFrom(v.c, [ev.sheet, `${v.c.id}_battle_${ev.mood}`, `${v.c.id}_${ev.mood}`]);
          if (want && want.key !== v.sheet.base) { this.applySheet(v, want); this.sfx('slime_pop'); }
          if (v.c.ko) this.showKoFrame(v);
        }
        break;
      }
      case 'status': {
        const v = this.actors.get(ev.target);
        if (v) this.refreshIcons(v);
        // Revived: rebuild the sprite so the KO pose (a held _ko frame, or angle 90 / alpha 0.6) gives way to idle.
        if (v && ev.status === 'KO' && !ev.on) this.applySheet(v, v.sheet);
        if (v && STATUS_POSE[ev.status]) this.restPose(v);
        // The contract is read: the paper at its feet goes with the page.
        if (v && ev.status === 'READING' && !ev.on && v.paper) { for (const o of v.paper) o.destroy(); v.paper = null; }
        if (ev.on && !ev.quiet) this.spark('status', ev.status, ev.target);
        if (ev.on && ev.status !== 'ON_HOLD' && !ev.quiet) { const v2 = this.actors.get(ev.target); if (v2) { this.hud.showMessage(`${v2.c.name}: ${STATUS[ev.status] ? STATUS[ev.status].name : ev.status}`); await this.wait(T.status); } }
        this.hud.refreshStatus();
        break;
      }
      case 'ko':
        await this.showKo(ev.who);
        break;
      case 'leave':
        await this.showLeave(ev);
        break;
      case 'join':
        await this.showJoin(ev);
        break;
      case 'spawn':
        await this.showSpawn(ev);
        break;
      case 'letter':
        await this.showLetter(ev);
        break;
      case 'finale':
        await this.showFinale(ev);
        break;
      case 'equip':
        await this.showEquip(ev);
        break;
      case 'balloon': {
        const view = this.balloonView();
        if (ev.act === 'land') view.land(ev.who, ev.text); else view.peel(ev.who);
        for (const v of this.actors.values()) if (v.c.side === 'party') this.restPose(v);
        break;
      }
      case 'beige':
        this.balloonView().beige(ev.who, ev.value, ev.max);
        await this.wait(200);
        break;
      case 'thin':
        audioCall('setMusicThin', ev.n | 0);
        this.thinned = ev.n > 0;
        break;
      case 'scan':
        await this.hud.showScan(ev.info);
        break;
      case 'word':
        await this.showWord(ev);
        break;
      case 'background':
        this.bg.setId(ev.id);
        this.bg.setToonLevel(m.toonLevel);
        break;
      case 'uiTear':
        this.hud.setTear(ev.level);
        this.sfx('tear', 'feedback');
        break;
      case 'lockInput':
        this.inputLocked = !!ev.on;
        if (ev.on) this.hud.closeMenus();
        break;
      case 'prompt':
        await this.playPrompt(ev);
        break;
      case 'music':
        // `thin` alone thins the playing song (the Great Tuber, a voice thicker at each size); the map takes it back.
        if (ev.mute !== undefined && ev.id === undefined) { audioCall('setMusicMute', ev.mute); break; }
        if (ev.thin !== undefined && ev.id === undefined) { this.thinned = true; audioCall('setMusicThin', ev.thin); break; }
        // `cut` stops every voice at once, with no tail (the end of the set): silence is scored.
        if (ev.id) this.playMusic(ev.id); else audioCall('stopMusic', { fade: ev.cut ? 0 : 0.2 });
        break;
      case 'noise':
        await this.showNoise(ev);
        break;
      case 'shush':
        await this.showShush(ev);
        break;
      case 'cards':
        await this.showCards(ev);
        break;
      case 'clause':
        await this.showClause(ev);
        break;
      case 'note':
        this.sfx('synth_key', null, { pitch: 2 ** (FOUR_NOTES_STEPS[(ev.n - 1) % FOUR_NOTES_STEPS.length] / 12) });
        await this.wait(420);
        break;
      case 'accepted':
        await this.stampClause(ev);
        break;
      case 'breath':
        this.hud.refreshStatus();
        break;
      case 'hush':
        // A bar played by hand has drawn its hits already. One a test answered is drawn here, a beat apart.
        if (ev.kind === 'hit' || ev.kind === 'miss') { this.drawHushNow(ev); this.drawMachines(); await this.wait(150); break; }
        if (ev.kind === 'bar') { if (ev.clean) { this.floatLabel('QUIET', '#39ff8a'); await this.wait(300); } this.drawMachines(); break; }
        if (ev.kind === 'wave') { await this.showWave(); break; }
        if (ev.kind === 'listen') { const v = this.actors.get(ev.who); this.drawMachines(); if (v) { for (const dx of [2, -2, 2, 0]) { v.root.x = v.baseX + dx; await this.frames(3); } } }
        break;
      case 'bubble':
        await this.showBubble(ev);
        break;
      case 'talk':
        await this.showTalk(ev);
        break;
      case 'bar':
        this.hud.flashBar(ev.who, ev.delta);
        await this.wait(T.status);
        break;
      case 'legend':
        await this.hud.setLegend({ disabled: false }, { slide: !!ev.slide });
        break;
      case 'grid':
        // One accent of the bar: a landed one rings; a missed one is a dull tick (or half, leaned into).
        if (!ev.landed) this.sfx('tick', 'cursor', { volume: ev.lean ? 0.6 : 0.3 });
        break;
      case 'crack':
        this.drawCracks(ev.who, ev.spent);
        break;
      case 'pose': {
        // How somebody stands from here on (the Model Home's door).
        const v = this.actors.get(ev.who);
        if (v) { v.standing = ev.key; this.restPose(v); }
        break;
      }
      case 'mix':
        if (!this.mixStrip) this.mixStrip = new MixStrip(this, 404, scaleMs);
        this.mixStrip.set(ev);
        break;
      case 'ground':
        if (!this.ground) this.ground = new DuelGround(this, STAGE_Y, DEPTH.bg + 2);
        this.ground.set(ev);
        break;
      case 'schedule':
        this.hud.setSchedule(ev.who, ev.moves);
        break;
      case 'strike':
        this.hud.setStrikes(ev.n);
        if (ev.n > 0) { this.sfx('buzzer', 'error'); this.shakeFor(2, scaleMs(160)); }
        break;
      case 'stageBar':
      {
        const had = this.lipBars();
        this.hud.setStageBar(ev.side, ev.bar);
        if (had !== this.lipBars()) this.layoutEnemies();
      }
        break;
      case 'bajonka':
        await this.playBajonka(ev);
        break;
      case 'stack':
        await this.showStack(ev);
        break;
      case 'serve':
        await this.showServe(ev);
        break;
      case 'skip':
        if (ev.reason === 'READING') this.sfx('page_turn', 'cursor');
        break;
      case 'sfx':
        this.sfx(ev.name);
        break;
      case 'shake':
        this.shakeFor(ev.px || 2, scaleMs(ev.ms || 300));
        break;
      case 'flash':
        await this.ui.flash(scaleMs(ev.ms || 150));
        break;
      case 'wait':
        await this.wait(ev.ms || 300);
        break;
      case 'win': case 'lose': case 'flee': case 'reward': case 'levelup': case 'sync': case 'start':
        break;
      default:
        break;
    }
  }

  async playAnim(who, key, alt = null) {
    const v = this.actors.get(who === 'word' ? '__none' : who);
    if (who === 'word') {
      // One swing per KRAAANG: the word event already swung the G when the letters were physical.
      if (key === 'kraaang_swing' && this.swungWord) { this.swungWord = false; return; }
      await this.swingWord(key);
      return;
    }
    if (!v) return;
    // `alt`: what is in the hand instead while nobody may play (a lint roller, a sponge). The arm does not strum.
    const anim = alt ? null : [`${v.sheet.key}_${key}`].find((k) => this.anims.exists(k));
    const idle = this.restKey(v);
    if (anim) {
      v.sprite.play(anim);
      if (key === 'riff' || key === 'talk') v.acting = true;
      if (idle && this.anims.exists(idle)) v.sprite.chain(idle);
    }
    if (alt) this.quietProp(v, alt);
    if (key === 'attack' || key === 'riff' || key === 'drum' || key === 'swing' || key === 'crash') {
      const dx = v.c.side === 'party' ? -8 : 8;
      await new Promise((resolve) => this.tweens.chain({ targets: v.root, tweens: [{ x: v.root.x + dx, duration: scaleMs(60) }, { x: v.root.x, duration: scaleMs(60) }], onUpdate: () => { v.root.x = Math.round(v.root.x); }, onComplete: resolve }));
    } else if (key === 'tune') {
      await new Promise((resolve) => this.tweens.chain({ targets: v.root, tweens: [{ y: v.root.y - 2, duration: scaleMs(60) }, { y: v.root.y, duration: scaleMs(60) }], onComplete: resolve }));
    } else if (key === 'mohawk_off') {
      this.sfx('mohawk_pop', 'slime_pop');
      const hair = this.add.rectangle(v.root.x, v.root.y - v.h, 6, 6, 0x39ff8a, 1).setDepth(DEPTH.fx);
      await new Promise((resolve) => this.tweens.add({ targets: hair, x: hair.x + 48, y: hair.y + 40, angle: 180, duration: scaleMs(400), ease: 'Quad.easeIn', onComplete: () => { hair.destroy(); resolve(); } }));
    }
  }

  /** The quiet STRUM's prop (`fx_quiet`: lint, memo, sponge, spatula): out of the hand, two wipes, and away. */
  quietProp(v, name) {
    const i = ['lint', 'memo', 'sponge', 'spatula'].indexOf(name);
    if (i < 0 || !this.textures.exists('fx_quiet')) return;
    const x = v.root.x - Math.round((v.sprite.width || 32) / 2) - 2;
    const p = this.add.image(x, v.root.y - 14, 'fx_quiet', i).setDepth(DEPTH.fx);
    const step = (y) => ({ x: x - 6, y, duration: scaleMs(90) });
    this.tweens.chain({ targets: p, tweens: [step(v.root.y - 18), step(v.root.y - 8), step(v.root.y - 18), step(v.root.y - 8)], onUpdate: () => { p.x = Math.round(p.x); p.y = Math.round(p.y); }, onComplete: () => p.destroy() });
  }

  async showDamage(ev) {
    const v = this.actors.get(ev.target);
    if (!v) return;
    const x = v.root.x, top = v.root.y - v.h;
    if (ev.miss) { this.spark('impact', 'miss', ev.target); await spawnDamage(this, x, top, { miss: true }); return; }
    // Below the deductible: a real 0, in white, and the model says why.
    if (ev.zero) { this.sfx('adjuster_stamp', 'cancel', { volume: 0.5 }); await Promise.race([spawnDamage(this, x, top, { amount: 0 }), this.wait(T.hit)]); return; }
    // The last number of Disc 1: six frames, and on the seventh there is no picture.
    if (ev.source === 'finale') {
      if (this.swing) { // The first swing is a hit like any other, only more of it. The picture stays.
        this.shakeFor(6, scaleMs(700));
        this.spark('impact', 'crit', ev.target);
        await spawnDamage(this, x, Math.max(40, top + 30), { amount: ev.amount, crit: true, big: true });
        await this.wait(500);
        return;
      }
      this.shakeFor(6, 2000);
      spawnDamage(this, x, Math.max(40, top + 30), { amount: ev.amount, crit: true, big: true });
      await this.frames(6);
      return;
    }
    if (ev.gray) { await Promise.race([spawnDamage(this, x, top, { amount: ev.amount, gray: true }), this.wait(T.hit)]); return; }
    if (ev.amount > 0) {
      // hit flash (tint FILL) 4 frames, then 2 frames of 2 px horizontal jitter
      const spr = v.sprite;
      if (spr && spr.setTintMode) spr.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      const hurt = `${v.sheet.key}_hurt`;
      if (this.anims.exists(hurt)) { spr.play(hurt); const idle = this.restKey(v); if (idle && this.anims.exists(idle)) spr.chain(idle); }
      if (ev.crit) this.shakeFor(2, scaleMs(120));
      if (ev.unmoved) this.shedRust(v, ev.amount);
      if (ev.scripted && ev.amount >= 999) this.shakeFor(4, scaleMs(300));
      this.hitWord(v, ev);
      if (!ev.grid) this.spark('impact', ev.crit ? 'crit' : [].concat(ev.freq || 'PHYS')[0], ev.target);
      const p = spawnDamage(this, x, ev.unmoved ? Math.max(100, top + 24) : top, { amount: ev.amount, crit: ev.crit });
      await this.frames(4);
      if (spr && spr.clearTint) { spr.clearTint(); spr.setTintMode(Phaser.TintModes.MULTIPLY); this.restTint(v); }
      v.root.x = this.homeX(v) + 2; await this.frames(1);
      v.root.x = this.homeX(v) - 2; await this.frames(1);
      v.root.x = this.homeX(v);
      this.hud.refreshStatus();
      await Promise.race([p, this.wait(T.hit)]);
    } else {
      await this.wait(T.hit / 2);
    }
  }

  /** Every hit spawns a small POW / THWAP / BONK word scaled by Punk level (level 1+). */
  hitWord(view, ev) {
    const lvl = this.model.toonLevel;
    // A grid hit always prints its accent's sound over the target: CLANG, SPLAT, BAM, WHIRR, CRASH!
    if (ev.grid && !ev.scripted) { this.gridWord(view, ev.grid); return; }
    if (lvl < 1 || ev.scripted || ev.source === 'bounce') return;
    const word = HIT_WORDS[Math.floor(Math.random() * HIT_WORDS.length)];
    const key = WORD_SHEETS[word];
    const x = view.root.x + (view.c.side === 'enemy' ? 12 : -12), y = view.root.y - Math.floor(view.h / 2);
    let obj;
    if (this.textures.exists(key)) obj = this.add.image(x, y, key, 0).setDepth(DEPTH.fx);
    else obj = this.add.text(x, y, word.toUpperCase(), { fontFamily: PIXEL_FONT, fontSize: `${8 * Math.min(2, lvl)}px`, color: '#ffe066', resolution: 1 }).setOrigin(0.5).setDepth(DEPTH.fx);
    if (obj.setShadow) obj.setShadow(1, 1, '#141018', 0, false, true);
    if (lvl >= 3) obj.setScale(2);
    obj.setAngle(Phaser.Math.Between(-15, 15));
    this.tweens.add({ targets: obj, y: y - 6, duration: scaleMs(200), ease: 'Quad.easeOut', onUpdate: () => { obj.y = Math.round(obj.y); }, onComplete: () => this.burstWord(obj, { shards: 8 }) });
  }

  /** Punk 2: the word off a hit is an object. It hops from the enemy it came off to the next one over, and bursts. */
  async throwWord(ev) {
    const a = this.actors.get(ev.from), b = this.actors.get(ev.target);
    if (!a || !b) return;
    const word = HIT_WORDS[Math.floor(Math.random() * HIT_WORDS.length)];
    const key = WORD_SHEETS[word];
    const x0 = a.root.x, y0 = a.root.y - Math.floor(a.h / 2), x1 = b.root.x, y1 = b.root.y - Math.floor(b.h / 2);
    const obj = this.textures.exists(key)
      ? this.add.image(x0, y0, key, 0).setDepth(DEPTH.fx)
      : this.add.text(x0, y0, word.toUpperCase(), { fontFamily: PIXEL_FONT, fontSize: '8px', color: '#ffe066', resolution: 1 }).setOrigin(0.5).setDepth(DEPTH.fx);
    await new Promise((resolve) => this.tweens.addCounter({
      from: 0, to: 1, duration: scaleMs(260),
      onUpdate: (tw) => {
        const k = tw.getValue();
        obj.setPosition(Math.round(x0 + (x1 - x0) * k), Math.round(y0 + (y1 - y0) * k - 96 * k * (1 - k)));
        obj.setAngle(Math.floor(k * 4) * 90 * (x1 < x0 ? -1 : 1));
      },
      onComplete: resolve,
    }));
    obj.setAngle(0);
    this.shakeFor(1, scaleMs(80));
    this.burstWord(obj, { shards: 12 });
  }

  /** The accent's sound over the target, in the comic's order; smaller and gray for a missed accent leaned into. */
  gridWord(view, grid) {
    const word = GRID_WORDS[grid.i] || 'clang';
    const key = WORD_SHEETS[word];
    const x = view.root.x + (grid.i - 2) * 6, y = view.root.y - Math.floor(view.h / 2) - 4 - (grid.i % 2) * 6;
    let obj;
    if (this.textures.exists(key)) obj = this.add.image(x, y, key, 0).setDepth(DEPTH.fx);
    else obj = this.add.text(x, y, WORD_TEXT[word] || word.toUpperCase(), { fontFamily: PIXEL_FONT, fontSize: '8px', color: grid.landed ? '#ffe066' : '#9aa0a8', resolution: 1 }).setOrigin(0.5).setDepth(DEPTH.fx);
    if (obj.setShadow) obj.setShadow(1, 1, '#141018', 0, false, true);
    if (!grid.landed) obj.setAlpha(0.7);
    this.tweens.add({ targets: obj, y: y - 6, duration: scaleMs(180), ease: 'Quad.easeOut', onUpdate: () => { obj.y = Math.round(obj.y); }, onComplete: () => this.burstWord(obj, { shards: 6 }) });
  }

  /**
   * Cracks Sticky has set in something rated for four-four: short white lines across its sprite, one for each,
   * in fixed places. A spent crack flashes out.
   */
  drawCracks(uid, spent = false) {
    const v = this.actors.get(uid);
    if (!v) return;
    if (!v.cracks) { v.cracks = this.add.graphics(); v.root.add(v.cracks); }
    const n = Math.max(0, v.c.cracks || 0);
    const g = v.cracks;
    g.clear();
    const SPOTS = [[-6, 0.3], [5, 0.5], [-2, 0.7], [8, 0.25], [-9, 0.6]];
    for (let i = 0; i < n; i++) {
      const [dx, fy] = SPOTS[i];
      const x = dx, y = -Math.round(v.h * fy);
      g.lineStyle(1, 0xf8f8f8, 1);
      g.lineBetween(x, y, x + 3, y + 2); g.lineBetween(x + 3, y + 2, x + 1, y + 5); g.lineBetween(x + 3, y + 2, x + 6, y + 1);
    }
    this.sfx(spent ? 'crack' : 'tin_clank', 'crack', { volume: 0.5 });
  }

  /** The sprite's tint at rest: pink while COATED, none otherwise. */
  restTint(v) {
    const spr = v && v.sprite;
    if (!spr || !spr.setTint) return;
    if (hasStatus(v.c, 'COATED') && !v.c.ko) { spr.setTint(COATED_TINT); if (spr.setTintMode) spr.setTintMode(Phaser.TintModes.MULTIPLY); }
    else if (spr.clearTint) spr.clearTint();
  }

  /**
   * NOISE words: Punk ≥ 2 letters are physical (fall in with a bounce, hold a beat, then burst into their own
   * pixels); below, they pop in place and burst. The battle does not wait on the hold or the burst. One word
   * stays up: the Eternity's scripted THUD, which destruction() throws at the ceiling and bursts there.
   */
  async showWord(ev) {
    const word = ev.word || 'pop';
    this.swungWord = false;
    this.sfx(WORD_SFX[word] || 'kraaang', WORD_SFX_FALLBACK[word] || null);
    const key = WORD_SHEETS[word];
    const physical = this.model.toonLevel >= 2 || ev.scripted;
    const targetX = physical ? (WORD_TEXT[word] && WORD_TEXT[word].length > 8 ? WIDTH / 2 : 40 + Phaser.Math.Between(0, 80)) : 72;
    const targetY = physical ? 140 : 80;
    let obj;
    if (this.textures.exists(key)) obj = this.add.image(targetX, -24, key, 0).setOrigin(0.5, 1).setDepth(DEPTH.word + (physical ? 0 : 20));
    else {
      const size = ev.level >= 4 ? 16 : (ev.level >= 2 ? 16 : 8);
      obj = this.add.text(targetX, -24, WORD_TEXT[word] || word.toUpperCase(), { fontFamily: PIXEL_FONT, fontSize: `${size}px`, color: ev.level >= 4 ? '#e0b0ff' : '#f4f4f4', resolution: 1 }).setOrigin(0.5, 1).setDepth(DEPTH.word + (physical ? 0 : 20));
      obj.setShadow(2, 2, ev.level >= 4 ? '#3a1050' : '#141018', 0, false, true);
    }
    if (physical) {
      this.words.push(obj);
      await new Promise((resolve) => this.tweens.add({ targets: obj, y: targetY, duration: scaleMs(320), ease: 'Bounce.easeOut', onUpdate: () => { obj.y = Math.round(obj.y); }, onComplete: resolve }));
      this.shakeFor(ev.level >= 3 ? 4 : 2, scaleMs(200));
      if (word === 'kraaang') { await this.swingWord('kraaang_swing', obj); this.swungWord = true; }
      if (ev.scripted && word === 'thud') return; // held for destruction()
      this.time.delayedCall(scaleMs(T.wordHold), () => this.burstWord(obj, { shards: 24, color: ev.level >= 4 ? 0xe0b0ff : 0xf4f4f4 }));
    } else {
      obj.setPosition(targetX, targetY);
      await new Promise((resolve) => this.tweens.add({ targets: obj, y: targetY - 6, duration: scaleMs(T.word / 2), ease: 'Quad.easeOut', onUpdate: () => { obj.y = Math.round(obj.y); }, onComplete: resolve }));
      this.burstWord(obj, { shards: 16, color: ev.level >= 4 ? 0xe0b0ff : 0xf4f4f4 });
    }
  }

  /**
   * A sound-effect word's exit: a 3-frame white flash and a 2 px hop, then the word is gone and its pixels fly
   * out as 2 px shards on integer parabolas, falling off the stage. Image words shed their own colors (read
   * from the sheet); text words shed `color`. Safe to call twice or after the scene stops.
   */
  burstWord(obj, { shards = 16, color = 0xf4f4f4 } = {}) {
    if (!obj || !obj.active || obj.bursting) return;
    obj.bursting = true;
    const i = this.words.indexOf(obj);
    if (i >= 0) this.words.splice(i, 1);
    const colors = this.wordColors(obj, color);
    const b = obj.getBounds();
    if (obj.setTintMode) obj.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    else if (obj.setTint) obj.setTint(0xffffff);
    this.tweens.add({
      targets: obj, y: Math.round(obj.y) - 2, duration: scaleMs(3 * FRAME),
      onComplete: () => {
        if (!obj.active) return;
        obj.destroy();
        if (!this.sys || !this.sys.isActive()) return;
        for (let n = 0; n < shards; n++) {
          const sx = Math.round(b.x + ((n * 37) % Math.max(1, Math.round(b.width))));
          const sy = Math.round(b.y + ((n * 23) % Math.max(1, Math.round(b.height))));
          const bit = this.add.rectangle(sx, sy, 2, 2, colors[n % colors.length], 1).setOrigin(0, 0).setDepth(DEPTH.fx + 1);
          const cx = b.centerX, cy = b.centerY;
          const vx = (sx - cx) / Math.max(1, b.width / 2) * Phaser.Math.Between(24, 48) + Phaser.Math.Between(-8, 8);
          const vy = -Phaser.Math.Between(28, 56) + (sy - cy);
          const ms = scaleMs(420 + (n % 4) * 60);
          const t = ms / 1000;
          this.tweens.addCounter({
            from: 0, to: 1, duration: ms,
            onUpdate: (tw) => {
              const k = tw.getValue() * t;
              bit.x = Math.round(sx + vx * k);
              bit.y = Math.round(sy + vy * k + 0.5 * 240 * k * k);
              bit.alpha = tw.getValue() > 0.7 ? 0.5 : 1;
            },
            onComplete: () => bit.destroy(),
          });
        }
      },
    });
  }

  /** Up to 4 opaque colors from a word's sheet frame (rim, fill, shadow), or the text color. */
  wordColors(obj, fallback) {
    if (obj.type !== 'Image' || !obj.frame) return [fallback];
    const key = obj.texture.key, frame = obj.frame.name;
    this._wordColors = this._wordColors || new Map();
    const id = `${key}/${frame}`;
    if (this._wordColors.has(id)) return this._wordColors.get(id);
    const seen = new Map();
    for (let y = 0; y < obj.frame.height; y += 1) {
      for (let x = 0; x < obj.frame.width; x += 1) {
        const c = this.textures.getPixel(x, y, key, frame);
        if (c && c.alpha > 0) { const v = c.color; seen.set(v, (seen.get(v) || 0) + 1); }
      }
    }
    const top = [...seen.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map((e) => e[0]);
    const out = top.length ? top : [fallback];
    this._wordColors.set(id, out);
    return out;
  }

  /** ON THE CRASH, in gold, where the damage is about to land; off the crash prints nothing. */
  async showTiming(ev) {
    if (ev.result !== 'on') return;
    const v = this.actors.get(ev.who);
    this.sfx('crash_big', 'cymbal');
    this.shakeFor(2, scaleMs(100));
    const label = this.add.text(Math.round(WIDTH / 2) - 24, 112, 'ON THE CRASH', { fontFamily: PIXEL_FONT, fontSize: '8px', color: '#f8d820', resolution: 1 }).setOrigin(0.5, 0.5).setDepth(DEPTH.fx + 5);
    label.setShadow(1, 1, '#141018', 0, false, true);
    this.tweens.add({ targets: label, y: 104, alpha: 0, duration: scaleMs(700), delay: scaleMs(250), onComplete: () => label.destroy() });
    if (v && v.c.side === 'party') await this.wait(60);
  }

  /**
   * Stage business a script asks for (`{ type: 'stage', fx }`): things that happen on the stage and are not an
   * attack. `leg`: Lucky's leg crosses the stage to the pedalboard and turns a knob (the set at the Belt).
   */
  async playStage(ev) {
    if (ev.fx === 'leg') {
      const lucky = this.actors.get('lucky');
      if (!lucky) return;
      const y = lucky.root.y - 4;
      const x1 = lucky.root.x - 8;
      const x0 = x1 - 54; // the pedalboard, down the stage to Lucky's left
      const hasLeg = this.textures.exists('obj_long_leg');
      const segs = [];
      const steps = Math.max(1, Math.ceil((x1 - x0) / 16));
      this.sfx('squelch');
      for (let i = 0; i < steps; i++) {
        const x = x1 - 16 * (i + 1);
        const last = i === steps - 1;
        const seg = hasLeg ? this.add.image(x, y, 'obj_long_leg', last ? 1 : 0).setOrigin(0, 1).setDepth(DEPTH.party + 1)
          : this.add.rectangle(x, y, 16, 4, 0xff5fd2, 1).setOrigin(0, 1).setDepth(DEPTH.party + 1);
        segs.push(seg);
        await this.frames(2);
      }
      this.sfx('fuzz_click', 'cursor');
      await this.wait(260);
      for (const seg of segs.reverse()) { seg.destroy(); await this.frames(1); }
      this.sfx('slime_pop');
    } else if (ev.fx === 'slip') {
      // The paper slip over the room's word comes off (the end of the set).
      this.sfx('tear', 'feedback');
      await this.hud.tearSlip();
    } else if (ev.fx === 'watcher') {
      // Someone at the back of the audience, facing the stage, who is not in the fight (Alibi, with his notepad).
      if (this.watchers.has(ev.id)) return;
      const key = this.textures.exists(ev.sprite) ? ev.sprite : null;
      const wx = Number.isFinite(ev.x) ? ev.x : WATCHER.x, wy = Number.isFinite(ev.y) ? ev.y : WATCHER.y;
      const spr = key ? this.add.sprite(wx, wy, key, 0).setOrigin(0.5, 1)
        : this.add.rectangle(wx, wy, 12, 22, 0x6a7080, 1).setOrigin(0.5, 1);
      spr.setDepth(DEPTH.enemy - 1);
      if (key) { const up = [`${key}_idle_up`, `${key}_idle`].find((k) => this.anims.exists(k)); if (up) spr.play(up); else spr.setFrame(0); }
      this.watchers.set(ev.id, spr);
    } else if (ev.fx === 'note') {
      // He writes something down: his own `note` animation when the art has one, else the pad goes up and a pencil ticks.
      const spr = this.watchers.get(ev.id);
      if (!spr) return;
      const note = spr.texture ? `${spr.texture.key}_note` : null;
      this.sfx('page_turn', 'cursor', { volume: 0.4 });
      if (note && this.anims.exists(note)) { spr.play(note); const rest = `${spr.texture.key}_idle_up`; if (this.anims.exists(rest)) spr.chain(rest); await this.wait(360); return; }
      const pad = this.add.rectangle(spr.x + 4, spr.y - 14, 5, 6, 0xf0dcb0, 1).setOrigin(0, 0).setDepth(DEPTH.enemy);
      const pencil = this.add.rectangle(spr.x + 6, spr.y - 13, 1, 3, 0x141018, 1).setOrigin(0, 0).setDepth(DEPTH.enemy + 1);
      for (let i = 0; i < 3; i++) { pencil.x = spr.x + 5 + (i % 2) * 2; await this.frames(4); }
      pad.destroy(); pencil.destroy();
    } else if (ev.fx === 'pit') {
      await this.playPit(ev);
    } else if (ev.fx === 'inch') {
      // A fixture moves a little toward the wings and stays there (the session players, a round at a time).
      const v = this.actors.get(ev.uid) || [...this.actors.values()].find((x) => x.c.id === ev.uid);
      if (!v || !v.root) return;
      const to = v.root.x + (Number(ev.dx) || 4);
      v.inched = (v.inched || 0) + (Number(ev.dx) || 4);
      await new Promise((resolve) => this.tweens.add({ targets: v.root, x: to, duration: scaleMs(ev.ms || 500), onUpdate: () => { v.root.x = Math.round(v.root.x); }, onComplete: resolve }));
    } else if (ev.fx === 'chairBack') {
      // Somebody pushes a chair back an inch: the sheet's own `chair` animation when it has one, else two pixels.
      const v = this.actors.get(ev.uid) || [...this.actors.values()].find((x) => x.c.id === ev.uid);
      if (!v || !v.root) return;
      this.sfx('chair_scrape', 'cursor', { volume: 0.5 });
      const key = `${v.sheet.key}_chair`;
      if (this.anims.exists(key)) { v.sprite.play(key); const rest = this.restKey(v); if (rest) v.sprite.chain(rest); await this.wait(300); return; }
      v.root.y -= 2; await this.frames(10);
    } else if (ev.fx === 'breath') {
      // The song drops out from under the room and the screen holds (the poopoopeepee man). The clock keeps counting.
      audioCall('setMusicLevel', 0, { ramp: 0.02 });
      await this.wait(ev.ms || 2000);
      audioCall('setMusicLevel', 1, { ramp: 0.05 });
    } else if (ev.fx === 'slide') {
      // A watcher crosses to somewhere else at the back of the room.
      const spr = this.watchers.get(ev.id);
      if (!spr) return;
      const x = Number.isFinite(ev.x) ? ev.x : spr.x, y = Number.isFinite(ev.y) ? ev.y : spr.y;
      await new Promise((resolve) => this.tweens.add({ targets: spr, x, y, duration: scaleMs(ev.ms || 800), onUpdate: () => { spr.x = Math.round(spr.x); spr.y = Math.round(spr.y); }, onComplete: resolve }));
    } else if (ev.fx === 'pluck') {
      // One of the four of her plays her string: a hop, and a ring in its color (Chapter 9).
      const spr = this.watchers.get(ev.id);
      if (!spr) return;
      const y = spr.y;
      const ring = this.add.circle(spr.x, y - 10, 4).setStrokeStyle(1, 0xf8f8f8, 1).setDepth(DEPTH.enemy - 1);
      await new Promise((resolve) => this.tweens.add({ targets: ring, scale: 5, alpha: 0, duration: scaleMs(320), onUpdate: (t) => { spr.y = y - Math.round(4 * Math.sin(Math.PI * t.progress)); }, onComplete: () => { ring.destroy(); spr.y = y; resolve(); } }));
    } else if (ev.fx === 'unwatch') {
      const spr = this.watchers.get(ev.id);
      if (spr) { spr.destroy(); this.watchers.delete(ev.id); }
    } else if (ev.fx === 'shockwave') {
      // The chord goes through the glass: a white flash from the middle of the room, and the room shakes.
      const flash = this.add.rectangle(0, 0, 256, 224, 0xf8f8f8, 1).setOrigin(0, 0).setDepth(DEPTH.fx);
      this.sfx('kraaang');
      this.shakeFor(3, scaleMs(500));
      await new Promise((resolve) => this.tweens.add({ targets: flash, alpha: 0, duration: scaleMs(600), onComplete: () => { flash.destroy(); resolve(); } }));
    } else if (ev.fx === 'yacht') {
      // Laserstein leaves: the engine lights, it is a line, and then it is nothing. On the stairs, the rack is empty.
      const spr = this.watchers.get('yacht');
      const rack = this.watchers.get('rack');
      if (rack && rack.setFrame && rack.texture && rack.texture.frameTotal > 2) rack.setFrame(1);
      if (!spr) return;
      this.watchers.delete('yacht');
      this.sfx('yacht_jump', 'door_whoosh');
      if (spr.setFrame && spr.texture && spr.texture.frameTotal > 2) { spr.anims?.stop?.(); spr.setFrame(1); }
      await this.wait(260);
      const line = this.add.rectangle(spr.x, spr.y - 10, 24, 1, 0xf8f8f8, 1).setOrigin(0, 0.5).setDepth(DEPTH.enemy - 2);
      spr.destroy();
      await new Promise((resolve) => this.tweens.add({ targets: line, width: WIDTH - line.x, duration: scaleMs(120), onComplete: resolve }));
      await this.wait(120);
      line.destroy();
      audioCall('setMusicThin', 1);
      this.thinned = true;
    } else if (ev.fx === 'dust') {
      for (let i = 0; i < 14; i++) {
        const d = this.add.rectangle(16 + ((i * 53) % 224), -4, 1, 2, 0xc8ccd4, 1).setDepth(DEPTH.fx);
        this.tweens.add({ targets: d, y: 150, duration: scaleMs(700 + (i % 5) * 90), delay: scaleMs(i * 30), onComplete: () => d.destroy() });
      }
      this.shakeFor(1, scaleMs(300));
    }
  }

  /** A letter of the chord (the Sludge Duel): it lands in the sky and stays there, and the planet is one size up. */
  async showLetter(ev) {
    const i = ev.i | 0;
    const k = this.model.enemies().find((c) => c.traits && c.traits.unmoved);
    const v = k && this.actors.get(k.uid);
    if (v) { const down = `${v.sheet.key}_strum`; if (this.anims.exists(down)) { v.sprite.play(down); const idle = this.restKey(v); if (idle) v.sprite.chain(idle); } }
    // The words the band has thrown go toward him, and the amps would if they were not tied down.
    if (i >= 2) for (const w of [...this.words]) this.tweens.add({ targets: w, x: 128, y: 96, duration: scaleMs(500), onUpdate: () => { w.x = Math.round(w.x); w.y = Math.round(w.y); } });
    const x = LETTERS.x + i * LETTERS.step;
    const has = this.textures.exists('letter_chord_b');
    const o = has ? this.add.image(x, -28, 'letter_chord_b', { D: 0, O: 1, M: 2 }[ev.letter] ?? 1).setOrigin(0, 0)
      : this.add.text(x, -28, ev.letter, { fontFamily: PIXEL_FONT, fontSize: '16px', color: '#c8ccd4', resolution: 1 }).setOrigin(0, 0);
    o.setDepth(DEPTH.word - 1);
    this.letters = this.letters || [];
    this.letters.push(o);
    this.sfx('letter_land', 'doom');
    await new Promise((resolve) => this.tweens.add({ targets: o, y: LETTERS.y, duration: scaleMs(420), ease: 'Quad.easeIn', onUpdate: () => { o.y = Math.round(o.y); }, onComplete: resolve }));
    this.shakeFor(1 + Math.min(4, i), scaleMs(320));
    this.bg.setId(`ch06_sky_${Math.min(6, i + 1)}`);
    this.bg.setToonLevel(this.model.toonLevel);
    if (i >= 4) this.hud.setTear(1);
    await this.wait(260);
  }

  /** GRAVITY 100: the SETLIST is empty, and one member's window has one line in it. */
  async showFinale(ev) {
    this.hud.clearMessage();
    this.hud.setLegend(null);
    this.swing = ev.style === 'swing';
    if (this.swing) { this.hud.refresh(); return; }
    this.hud.setTear(2);
    this.hud.refresh();
    this.hud.showOneLine();
    const v = this.actors.get(ev.who);
    if (v && this.anims.exists(`${v.sheet.key}_ready`)) v.sprite.play(`${v.sheet.key}_ready`);
    this.shakeFor(1, 60 * 60 * 1000);
    // The roof splits behind it: two panels, a hair apart.
    const g = this.add.graphics().setDepth(DEPTH.enemy - 3);
    g.fillStyle(0x141018, 1);
    for (let y = 0; y < STAGE_Y; y += 2) g.fillRect(150 + ((y * 7) % 11) - (y >> 2), y, 3, 2);
    this.split = g;
    await this.wait(400);
  }

  /**
   * Somebody is handed an instrument in the middle of a fight (Chapter 7, the hubcap guitar). It comes over the SETLIST,
   * spinning. The EQUIP row opens over the fight and fills in, and the gray word in the window goes pink a letter at a
   * time until it says RIFF.
   */
  async showEquip(ev) {
    const v = this.actors.get(ev.who);
    this.hud.closeMenus();
    this.hud.clearMessage();
    const key = `obj_${ev.id}`;
    if (v && this.textures.exists(key)) {
      const spr = this.add.image(-16, 30, key, 0).setDepth(DEPTH.fx + 2);
      this.sfx('whoosh', 'flee');
      const to = { x: v.root.x, y: v.root.y - Math.round(v.h / 2) };
      await new Promise((resolve) => this.tweens.add({
        targets: spr, x: to.x, duration: scaleMs(900), ease: 'Linear',
        onUpdate: (tw) => { const t = tw.progress; spr.x = Math.round(spr.x); spr.y = Math.round(30 + (to.y - 30) * t - Math.sin(Math.PI * t) * 24); spr.setAngle(Math.floor(t * 12) * 90); },
        onComplete: resolve,
      }));
      spr.destroy();
    }
    if (v) { this.applySheet(v, this.resolveSheet(v.c)); if (v.c.ko) this.showKoFrame(v); }
    this.sfx('hubcap_bell', 'level_up');
    this.shakeFor(2, scaleMs(200));
    await this.hud.equipRow(ev);
    this.hud.refresh();
  }

  /** Rust comes off the big man in sheets, more of it for a bigger hit. */
  shedRust(v, amount) {
    this.sfx('rust_sheet', 'tin_clank', { volume: 0.4 });
    const n = Math.min(10, 2 + Math.floor(amount / 50));
    for (let i = 0; i < n; i++) {
      const x = v.root.x - 30 + ((i * 23 + (amount | 0)) % 60), y = v.root.y - 80 + ((i * 17) % 50);
      const r = this.add.rectangle(x, y, 3 + (i % 3) * 2, 2, i % 2 ? 0xa04820 : 0x7c4c2c, 1).setDepth(DEPTH.fx - 2);
      this.tweens.add({ targets: r, y: FEET_Y, x: x + (i % 2 ? 5 : -5), duration: scaleMs(420 + i * 30), ease: 'Quad.easeIn', onUpdate: () => { r.x = Math.round(r.x); r.y = Math.round(r.y); }, onComplete: () => r.destroy() });
    }
  }

  /** The G swings like a bat (word_g sheet when present, else a 16 px "G"). */
  async swingWord(key, anchor = null) {
    const x = anchor ? anchor.x + 24 : 96, y = anchor ? anchor.y - 8 : 120;
    const g = this.textures.exists('word_g') ? this.add.image(x, y, 'word_g', 0).setOrigin(0.5, 1).setDepth(DEPTH.fx)
      : this.add.text(x, y, 'G', { fontFamily: PIXEL_FONT, fontSize: '16px', color: '#ffe066', resolution: 1 }).setOrigin(0.5, 1).setDepth(DEPTH.fx);
    this.sfx('kraaang');
    this.shakeFor(2, scaleMs(300));
    await new Promise((resolve) => this.tweens.chain({ targets: g, tweens: [{ angle: -60, duration: scaleMs(120) }, { angle: 70, duration: scaleMs(90), ease: 'Quad.easeIn' }, { angle: 0, duration: scaleMs(160) }], onComplete: resolve }));
    g.destroy();
  }

  /** Back up: the KO pose gave way to idle on the KO status event; the member hops to their feet, on whole pixels. */
  async showRevive(v) {
    if (!v || !v.root) return;
    v.root.setVisible(true); // an enemy that was beaten and is served again (Chapter 9)
    if (v.c.side === 'enemy') this.layoutEnemies();
    this.sfx('slime_pop');
    const y0 = v.root.y;
    await new Promise((resolve) => this.tweens.add({ targets: v.root, y: y0 - 6, duration: scaleMs(4 * FRAME), yoyo: true, ease: 'Quad.easeOut', onUpdate: () => { v.root.y = Math.round(v.root.y); }, onComplete: () => { v.root.y = y0; resolve(); } }));
  }

  async showKo(uid) {
    const v = this.actors.get(uid);
    if (!v) return;
    if (v.c.side === 'party') { this.showKoFrame(v); await this.wait(T.ko); this.hud.refreshStatus(); return; }
    // enemy: 8-frame horizontal slice dissolve (4 strips sliding alternately off), fallback fade
    try {
      const spr = v.sprite;
      const w = v.w, h = v.h;
      const strips = [];
      for (let i = 0; i < 4; i++) {
        const sh = Math.floor(h / 4);
        const img = this.add.image(v.root.x, v.root.y, spr.texture.key, spr.frame.name).setOrigin(0.5, 1).setDepth(DEPTH.enemy + 1);
        img.setFlipX(spr.flipX);
        img.setCrop(0, i * sh, w, sh);
        strips.push(img);
      }
      v.root.setVisible(false);
      await new Promise((resolve) => {
        let done = 0;
        strips.forEach((img, i) => this.tweens.add({ targets: img, x: img.x + (i % 2 ? 24 : -24), alpha: 0, duration: scaleMs(8 * FRAME * 2), ease: 'Linear', onUpdate: () => { img.x = Math.round(img.x); }, onComplete: () => { img.destroy(); if (++done === strips.length) resolve(); } }));
      });
    } catch (err) {
      await new Promise((resolve) => this.tweens.add({ targets: v.root, alpha: 0, duration: scaleMs(T.ko), onComplete: resolve }));
    }
    v.root.setVisible(false);
    this.layoutEnemies();
  }

  showKoFrame(v) {
    const ko = `${v.sheet.key}_ko`;
    if (this.anims.exists(ko)) v.sprite.play(ko);
    else if (v.sheet.kind === 'map' && this.anims.exists(`${v.sheet.key}_puddle`)) v.sprite.play(`${v.sheet.key}_puddle`);
    else if (v.sheet.kind === 'map' && this.anims.exists(`${v.sheet.key}_melt`)) v.sprite.play(`${v.sheet.key}_melt`);
    else { v.sprite.setAngle(90); v.sprite.setAlpha(0.6); }
  }

  async showLeave(ev) {
    const v = this.actors.get(ev.who);
    if (!v) return;
    this.clearBubble(ev.who);
    if (ev.how === 'offPanel') {
      await new Promise((resolve) => this.tweens.add({ targets: v.root, x: v.root.x + 120, y: -40, angle: 540, duration: scaleMs(450), ease: 'Quad.easeIn', onComplete: resolve }));
    } else if (ev.how === 'walk') {
      // Talked down: it turns around and walks out through the audience. Nobody is chasing it.
      v.sprite.setFlipX(!v.sprite.flipX);
      const to = v.root.x < WIDTH / 2 ? -40 : WIDTH + 40;
      const y0 = v.root.y;
      await new Promise((resolve) => this.tweens.add({
        targets: v.root, x: to, duration: scaleMs(900), ease: 'Linear',
        onUpdate: () => { v.root.x = Math.round(v.root.x); v.root.y = y0 - (Math.floor(v.root.x / 6) % 2 === 0 ? 0 : 1); },
        onComplete: resolve,
      }));
    } else {
      await new Promise((resolve) => this.tweens.add({ targets: v.root, x: -40, duration: scaleMs(400), ease: 'Quad.easeIn', onUpdate: () => { v.root.x = Math.round(v.root.x); }, onComplete: resolve }));
    }
    v.root.setVisible(false);
    this.layoutEnemies();
    this.hud.refresh();
  }

  // ---- Chapter 3: the room's word, TALK, BAJONKA -----------------------------------------------------------

  /** Letters light one at a time, with a click each. Letters going out just go out. */
  async showNoise(ev) {
    if (!this.hud.word) return;
    if (ev.all) {
      // Every letter at once (the end of the set: the slip is off and the room is the loudest thing in it).
      this.hud.setWord(ev.letters);
      this.sfx('letter_on', 'cursor');
      await this.wait(200);
    } else if (ev.delta > 0) {
      for (let n = Math.max(0, ev.letters - ev.delta) + 1; n <= ev.letters; n++) {
        this.hud.setWord(n);
        this.sfx('letter_on', 'cursor');
        await this.wait(40);
      }
    } else {
      this.hud.setWord(ev.letters);
    }
  }

  /**
   * Cards said out loud: each leaves the speaker's mouth as an object, crosses the stage and hangs in the doorway, one
   * under another. They stay there until the next thing is said.
   */
  async showCards(ev) {
    this.hud.clearMessage();
    const v = this.actors.get(ev.who);
    for (const o of this.saidWords || []) this.tweens.add({ targets: o, y: o.y + 40, alpha: 0, duration: scaleMs(220), onComplete: () => o.destroy() });
    this.saidWords = [];
    const words = ev.finisher ? [{ text: ev.finisher, part: 'subject' }] : ev.cards;
    let y = 30;
    for (const w of words) {
      const label = this.add.text(0, 0, w.text, textStyle('#141018'));
      const back = this.add.rectangle(-3, -3, label.width + 6, 13, PART_COLORS[w.part], 1).setOrigin(0, 0).setStrokeStyle(1, 0x141018);
      const box = this.add.container(v ? Math.round(v.root.x) : 200, v ? Math.round(v.root.y - 24) : 120, [back, label]).setDepth(DEPTH.fx - 1);
      this.saidWords.push(box);
      this.sfx('letter_on', 'cursor');
      const x = Math.max(8, Math.round(4 + (WIDTH - label.width) / 2) - 8);
      await new Promise((resolve) => this.tweens.add({ targets: box, x, y, duration: scaleMs(240), ease: 'Cubic.easeOut', onUpdate: () => { box.x = Math.round(box.x); box.y = Math.round(box.y); }, onComplete: resolve }));
      if (!ev.finisher) this.shakeFor(1, scaleMs(60));
      y += 14;
    }
    await this.wait(ev.sentence ? 420 : 260);
  }

  /**
   * A shouted line (CH07_DESIGN.md "In a fight"): each clause leaves Lucky's mouth, goes solid, hits, and comes to rest
   * behind everybody, where it stays until the fight ends. The one that lands last is the brightest.
   */
  async showClause(ev) {
    this.hud.clearMessage();
    const from = this.actors.get(ev.who);
    const to = this.actors.get(ev.target);
    this.clauseBlocks = this.clauseBlocks || [];
    for (let i = 0; i < ev.texts.length; i++) {
      const text = ev.texts[i];
      const dead = ev.stamped.includes(ev.ids[i]);
      const box = clauseBlock(this, 0, 0, text).setDepth(DEPTH.fx - 1);
      const inX = (x) => Phaser.Math.Clamp(Math.round(x - box.blockW / 2), 4, WIDTH - 4 - box.blockW);
      box.setPosition(inX(from ? from.root.x : 200), Math.round((from ? from.root.y : STAGE_Y) - 34));
      this.sfx('clause_solid', 'letter_on');
      await this.slide(box, { x: inX(to ? to.root.x : 80), y: Math.round((to ? to.root.y - to.h / 2 : 120) - box.blockH / 2) }, 260, 'Cubic.easeIn');
      this.sfx(dead ? 'adjuster_stamp' : 'table_clack', 'cancel');
      if (!dead) this.shakeFor(2, scaleMs(100));
      const slot = CLAUSE_SLOTS[this.clauseBlocks.length % CLAUSE_SLOTS.length];
      for (const b of this.clauseBlocks) b.box.setAlpha(CLAUSE_OLD_ALPHA);
      box.setDepth(DEPTH.word - 20 + this.clauseBlocks.length * 0.01);
      this.clauseBlocks.push({ id: ev.ids[i], box });
      const rest = { x: slot.right ? WIDTH - 4 - box.blockW : 4, y: slot.y };
      const settled = this.slide(box, rest, 220, 'Quad.easeOut');
      if (i === ev.texts.length - 1) break; // the hit does not wait for the last one to settle
      await settled;
    }
  }

  /** Move a block in whole pixels. */
  slide(box, to, ms, ease) {
    return new Promise((resolve) => this.tweens.add({ targets: box, ...to, duration: scaleMs(ms), ease, onUpdate: () => { box.x = Math.round(box.x); box.y = Math.round(box.y); }, onComplete: resolve }));
  }

  /** The swarm has heard it: ACCEPTED, in green, across the block that says it. */
  async stampClause(ev) {
    const last = [...(this.clauseBlocks || [])].reverse().find((b) => b.id === ev.id);
    this.sfx('stamp_accepted', 'adjuster_stamp');
    if (!last || last.stamp) return;
    const box = last.box;
    last.stamp = this.add.text(Math.round(box.blockW / 2), Math.round(box.blockH / 2), 'ACCEPTED', textStyle('#0c5c30')).setOrigin(0.5, 0.5);
    const back = this.add.rectangle(last.stamp.x, last.stamp.y, last.stamp.width + 6, 12, 0x39ff8a, 1).setStrokeStyle(1, 0x0c5c30);
    box.add([back, last.stamp]);
    box.setAlpha(1);
    await this.wait(260);
  }

  /**
   * The Shush: the room's word fills the screen and everything shakes. `word_shh` when the art is in (`long` is the
   * comic's twelve letters, at the end of the set, running off the edge of the screen), big type otherwise.
   */
  async showShush(ev) {
    this.hud.closeMenus();
    this.hud.clearMessage();
    this.clearBubbles();
    const key = ev.long ? 'word_shh_long' : 'word_shh';
    const label = `${ev.word || 'SHHHHHHHHH'}!`;
    this.sfx('shush', 'feedback');
    this.shakeFor(4, scaleMs(300));
    const back = this.add.rectangle(-8, -8, WIDTH + 16, HEIGHT + 16, 0x101018, 0.55).setOrigin(0, 0).setDepth(DEPTH.burst - 2);
    let obj;
    if (this.textures.exists(key)) obj = this.add.image(WIDTH / 2, 112, key, 0).setOrigin(0.5, 0.5);
    else {
      // Ten letters at 24 px are the width of the screen. Twelve run off the end of it.
      obj = this.add.text(ev.long ? 4 : WIDTH / 2, 112, label, { fontFamily: PIXEL_FONT, fontSize: '24px', color: '#f8f8f8', resolution: 1 }).setOrigin(ev.long ? 0 : 0.5, 0.5);
      obj.setShadow(2, 2, '#d83030', 0, false, true);
    }
    obj.setDepth(DEPTH.burst - 1);
    this.shushWord = label;
    await this.wait(700);
    back.destroy();
    this.burstWord(obj, { shards: 32 });
  }

  /**
   * A line over an enemy's head: what it is saying (TALK reads it), its answer to a miss, or the question it asks
   * when Lucky says a name. It sits under the stage lip, clear of the list, and never off the screen.
   */
  setBubble(v, text, { plain = false, small = false, beside = false } = {}) {
    this.clearBubble(v.uid);
    // Small type (a room full of readers asking under its breath): six pixels a letter, when the sheet is in.
    // Under bars on the lip there is a row less, so the line is set small there too.
    const lip = this.lipBars();
    const tiny = (small || lip) && registerSmallType(this);
    const pitch = tiny ? smallPitch(this) : 8;
    // Beside: between the left wall and the enemy, under the stage bars, for a face the bubble must not cover.
    const room = Math.round(v.root.x - v.w / 2) - 8;
    const cols = beside ? Math.floor((room - 8) / pitch) : lip && !this.bubbles.size ? Math.floor((WIDTH - 20) / pitch) : Math.floor(((this.bubbles.size > 0 || this.model.targetable('enemy').filter((e) => e.talk).length > 1 ? 14 : 26) * 8) / pitch);
    const lines = wrapWords(String(text), cols, 3);
    const w = Math.max(...lines.map((l) => l.length)) * pitch + 8;
    const h = lines.length * 10 + 4;
    const y = beside ? BUBBLE_TOP + 8 : Math.max(lip ? BUBBLE_TOP + 7 : BUBBLE_TOP, Math.round(v.root.y - v.h - 2 - h));
    const x = beside ? 4 + room - w : Math.max(4, Math.min(WIDTH - 4 - w, Math.round(v.root.x - w / 2)));
    const back = this.add.rectangle(x, y, w, h, 0x10101c, 0.92).setOrigin(0, 0).setDepth(DEPTH.icons + 1).setStrokeStyle(1, plain ? 0xf8f8f8 : PALE_GREEN);
    const ink = plain ? COLORS.text : '#a8f0b8';
    const txt = tiny ? smallText(this, x + 4, y + 3, lines.join('\n'), ink).setDepth(DEPTH.icons + 2)
      : this.add.text(x + 4, y + 3, lines.join('\n'), textStyle(ink, { lineSpacing: 0 })).setDepth(DEPTH.icons + 2);
    this.bubbles.set(v.uid, { back, txt, text: String(text), small: tiny });
  }

  clearBubble(uid) {
    const b = this.bubbles.get(uid);
    if (!b) return;
    b.back.destroy(); b.txt.destroy();
    this.bubbles.delete(uid);
  }

  clearBubbles() { for (const uid of [...this.bubbles.keys()]) this.clearBubble(uid); }

  /** `bubble`: the enemy's line goes up and stays for the turn (no text takes it down). An answer to a miss is read, then it goes. */
  async showBubble(ev) {
    const v = this.actors.get(ev.who);
    if (!v) return;
    if (!ev.text) { this.clearBubble(ev.who); return; }
    this.setBubble(v, ev.text, { beside: !!ev.beside });
    if (ev.answer) {
      await this.wait(readMs(ev.text, 900));
      this.clearBubble(ev.who);
    }
  }

  /** `talk`: a handle that fit takes the enemy's line down with a chime. A miss makes it flinch. */
  async showTalk(ev) {
    const v = this.actors.get(ev.target);
    if (ev.fit) {
      this.clearBubble(ev.target);
      this.sfx('item');
    } else {
      this.sfx('miss', 'cancel');
      if (v) { v.root.x = this.homeX(v) + 2; await this.frames(2); v.root.x = this.homeX(v) - 2; await this.frames(2); v.root.x = this.homeX(v); }
    }
    await this.wait(T.status);
  }

  /**
   * BAJONKA (docs/chapters/CH03_DESIGN.md "BAJONKA"): the question, the lights go out, THUD in the dark. The dark
   * covers the stage, the audience and the HUD, and it stays down until the result is in place (`stack`, `serve`).
   * She is not on the stage and was not: there is nothing of hers here to draw.
   */
  async playBajonka(ev) {
    const v = this.actors.get(ev.target);
    this.hud.closeMenus();
    this.hud.clearMessage();
    this.clearBubbles();
    if (v && ev.question) {
      // A target with a voice asks, over its own head.
      this.setBubble(v, ev.question, { plain: true, small: !!ev.small });
      await this.wait(readMs(ev.question, 700));
      this.clearBubble(v.uid);
    } else if (v) {
      // One with none turns to the wings and gets the "?".
      v.turned = true;
      v.sprite.setFlipX(!v.sprite.flipX);
      const q = this.add.text(v.root.x, v.root.y - v.h - 10, '?', textStyle(COLORS.yellow)).setOrigin(0.5, 0).setDepth(DEPTH.icons + 2);
      q.setShadow(1, 1, '#141018', 0, false, true);
      await this.wait(500);
      q.destroy();
    }
    await this.lightsOut();
  }

  /** The battle's own blackout: black over everything, then THUD. in white, a thud and a shake. */
  async lightsOut() {
    if (this.dark) return;
    // Under the embargo the THUD is in small type, and it lights nothing.
    const quiet = !!(this.model && this.model.quiet);
    const rect = this.add.rectangle(-8, -8, WIDTH + 16, HEIGHT + 16, 0x000000, 1).setOrigin(0, 0).setDepth(DEPTH.burst + 10);
    const tasteful = !!(this.model && this.model.tasteful);
    const thud = this.add.text(WIDTH / 2, 104, tasteful ? 'a tasteful thud.' : quiet ? 'thud.' : 'THUD.', { fontFamily: PIXEL_FONT, fontSize: quiet || tasteful ? '8px' : '16px', color: '#f8f8f8', resolution: 1 }).setOrigin(0.5, 0.5).setDepth(DEPTH.burst + 11).setVisible(false);
    this.dark = { rect, thud };
    this.darkCount = (this.darkCount || 0) + 1;
    audioCall('setMusicLevel', 0.3, { ramp: 0.05 }); // the song plays on underneath, ducked
    await this.wait(120);
    if (!this.dark) return;
    thud.setVisible(true);
    if (!quiet) { this.sfx('thud_word', 'thud'); this.shakeFor(3, scaleMs(300)); }
    await this.wait(300);
  }

  lightsUp() {
    const d = this.dark;
    if (!d) return;
    this.dark = null;
    d.rect.destroy();
    d.thud.destroy();
    audioCall('setMusicLevel', 1, { ramp: 0.3 });
  }

  /**
   * `stack`: when the lights come up it is at the back of the audience on its side, in a bow, with a tag, and it
   * stays there to the end of the fight (`fx_stacked` when the art is in, a ribbon and a tag otherwise).
   */
  async showStack(ev) {
    const v = this.actors.get(ev.who);
    if (v && !v.stacked) {
      v.stacked = true;
      for (const i of v.icons) i.destroy();
      v.icons = [];
      const g = this.lockLines.get(v.uid);
      if (g) { g.destroy(); this.lockLines.delete(v.uid); }
      const n = this.stackCount++;
      const half = Math.floor(v.h / 2);
      if (v.sprite.anims) v.sprite.anims.stop();
      v.sprite.setOrigin(0.5, 0.5).setAngle(90).setFlipX(false).setPosition(0, 0);
      if (v.label) v.label.setPosition(0, 0);
      const bow = this.textures.exists('fx_stacked') ? [this.add.image(0, 0, 'fx_stacked', 0).setOrigin(0.5, 0.5)] : [
        this.add.rectangle(-1, -half + 3, 2, v.h - 6, 0xff5fd2, 1).setOrigin(0, 0),   // the ribbon
        this.add.rectangle(-5, -half + 1, 4, 4, 0xff9ae6, 1).setOrigin(0, 0),         // the bow, two loops
        this.add.rectangle(1, -half + 1, 4, 4, 0xff9ae6, 1).setOrigin(0, 0),
        this.add.rectangle(-1, -half + 2, 2, 2, 0xb0308c, 1).setOrigin(0, 0),         // its knot
        this.add.rectangle(5, -half + 6, 5, 7, 0xf0dcb0, 1).setOrigin(0, 0),          // the tag
        this.add.rectangle(6, -half + 8, 3, 1, 0x141018, 1).setOrigin(0, 0),
      ];
      for (const o of bow) v.root.add(o);
      this.tweens.killTweensOf(v.root);
      v.root.setPosition(STACK.x, STACK.y - n * STACK.step).setDepth(DEPTH.word + 1 + n).setVisible(true);
    }
    this.layoutEnemies(true);
    this.hud.refresh();
    this.lightsUp();
    await this.wait(T.status);
  }

  /** `serve`: a stack of paper at its feet (`fx_contract`, or three sheets), and a page for its status icon. */
  async showServe(ev) {
    const v = this.actors.get(ev.who);
    if (v) {
      if (v.turned) { v.turned = false; v.sprite.setFlipX(!v.sprite.flipX); }
      if (!v.paper) {
        v.paper = this.textures.exists('fx_contract') ? [this.add.image(0, 0, 'fx_contract', 0).setOrigin(0.5, 1)] : [
          this.add.rectangle(-7, -3, 13, 3, 0xc8ccd4, 1).setOrigin(0, 0),
          this.add.rectangle(-6, -5, 13, 3, 0xf0dcb0, 1).setOrigin(0, 0),
          this.add.rectangle(-8, -7, 13, 3, 0xf8f8f8, 1).setOrigin(0, 0),
        ];
        for (const o of v.paper) v.root.add(o);
      }
      this.refreshIcons(v);
    }
    this.hud.refresh();
    this.lightsUp();
    await this.wait(T.status);
  }

  async showJoin(ev) {
    const c = this.model.find(ev.who);
    if (!c) return;
    const v = this.makeActor(c);
    this.layoutEnemies();
    v.root.x = WIDTH + 24;
    this.sfx('squelch');
    await new Promise((resolve) => this.tweens.add({ targets: v.root, x: v.baseX, duration: scaleMs(T.join), ease: 'Quad.easeOut', onUpdate: () => { v.root.x = Math.round(v.root.x); }, onComplete: resolve }));
    this.hud.refresh();
  }

  async showSpawn(ev) {
    const c = this.model.find(ev.who);
    if (!c) return;
    const v = this.makeActor(c);
    this.layoutEnemies();
    v.root.x = -40;
    this.sfx('door');
    await new Promise((resolve) => this.tweens.add({ targets: v.root, x: v.baseX, duration: scaleMs(T.join), ease: 'Quad.easeOut', onUpdate: () => { v.root.x = Math.round(v.root.x); }, onComplete: resolve }));
    this.hud.refresh();
  }

  async transform(ev) {
    const v = this.actors.get(ev.who);
    if (!v) return;
    const sheet = this.resolveSheet(v.c, ev.sheet);
    this.sfx('squelch');
    await this.ui.flash(scaleMs(80));
    this.applySheet(v, sheet);
    if (ev.form === 'eternity') {
      v.w = 64; v.h = 64;
      if (sheet.kind === 'placeholder') { this.applySheet(v, { key: this.placeholderTexture('ryan_eternity', 64), kind: 'placeholder', w: 64, h: 64 }); this.eternityPlaceholderTint(v); }
      this.placeActor(v);
      this.shakeFor(4, scaleMs(600));
      await this.wait(T.text);
    }
    this.hud.refresh();
  }

  /**
   * Palmer's destruction (DESIGN.md "The roof peel and wall blow"), the cut-order version that needs
   * no Explore snapshot: THUD breaks from the ring and hits the ceiling (flash, 4 px shake, `crash`),
   * the top 64 px fade to the starfield row by row, the walls slide off with 12 brick chunks on integer
   * parabolas (`wall_blow`), the cymbal crash freezes everything with a 6/4/2/1 px shake, then 2 s of
   * silence. Frame counts scale under ?fast=1.
   */
  async destruction() {
    this.hud.closeMenus();
    this.hud.clearMessage();
    const thud = this.words.find((w) => w && w.active && /THUD/i.test(w.text || '')) || this.words[this.words.length - 1];
    if (thud && thud.active) {
      await new Promise((resolve) => this.tweens.add({ targets: thud, y: 24, duration: scaleMs(8 * FRAME), ease: 'Linear', onUpdate: () => { thud.y = Math.round(thud.y); }, onComplete: resolve }));
      this.sfx('crash', 'drum_hit');
      this.ui.flash(scaleMs(4 * FRAME));
      this.shakeFor(4, scaleMs(12 * FRAME));
      this.burstWord(thud, { shards: 32 });
    }
    for (const w of [...this.words]) this.burstWord(w);
    // Roof: four 16 px rows go to night sky, right to left, with the peel noise.
    this.sfx('roof_peel', 'feedback');
    this.bg.setId('palmers_roof_peel');
    this.bg.setToonLevel(this.model.toonLevel);
    for (let row = 0; row < 4; row++) {
      const band = this.add.rectangle(WIDTH, row * 16, WIDTH, 16, 0x2a1a4a, 1).setOrigin(1, 0).setDepth(DEPTH.bg + 1);
      this.tweens.add({ targets: band, alpha: 0, duration: scaleMs(60 * FRAME), delay: scaleMs(row * 15 * FRAME), onComplete: () => band.destroy() });
      await this.wait(15 * FRAME);
    }
    // Walls blow outward with brick chunks on integer parabolas.
    this.sfx('wall_blow', 'kraaang');
    this.shakeFor(4, scaleMs(60 * FRAME));
    const walls = [this.add.rectangle(0, 64, 16, 96, 0x3a3a4a, 1).setOrigin(0, 0).setDepth(DEPTH.fx), this.add.rectangle(WIDTH, 64, 16, 96, 0x3a3a4a, 1).setOrigin(1, 0).setDepth(DEPTH.fx)];
    this.tweens.add({ targets: walls[0], x: -32, duration: scaleMs(60 * FRAME), ease: 'Linear', onUpdate: () => { walls[0].x = Math.round(walls[0].x); }, onComplete: () => walls[0].destroy() });
    this.tweens.add({ targets: walls[1], x: WIDTH + 32, duration: scaleMs(60 * FRAME), ease: 'Linear', onUpdate: () => { walls[1].x = Math.round(walls[1].x); }, onComplete: () => walls[1].destroy() });
    const chunks = [];
    for (let i = 0; i < 12; i++) chunks.push({ r: this.add.rectangle(i < 6 ? 16 : WIDTH - 16, 96 + (i % 6) * 8, 8, 8, 0x8c6a4a, 1).setDepth(DEPTH.fx), vx: (i < 6 ? -3 : 3) - (i % 3), vy: -4 - (i % 2), t: 0 });
    for (let f = 0; f < 60; f++) {
      for (const c of chunks) { c.t++; c.r.x += c.vx; c.r.y += c.vy; if (c.t % 4 === 0) c.vy += 1; }
      await this.nextFrame();
    }
    for (const c of chunks) c.r.destroy();
    // The cymbal crash: everything freezes; the shake is the last thing that moves.
    this.sfx('cymbal');
    audioCall('stopMusic', { fade: 0 });
    for (const [px, frames] of [[6, 8], [4, 8], [2, 8], [1, 8]]) { this.shakeFor(px, scaleMs(frames * FRAME)); await this.wait(frames * FRAME); }
    await this.wait(2000);
  }

  /** Placeholder Eternity: a slow purple-black palette cycle so the finisher still reads. */
  eternityPlaceholderTint(v) {
    const cols = [0x3a1050, 0x6a2a8a, 0xa050c0, 0x1a0a2a];
    let i = 0;
    this.time.addEvent({ delay: scaleMs(90), loop: true, callback: () => { if (v.sprite && v.sprite.active) v.sprite.setTint(cols[i++ % cols.length]); } });
  }

  async onToonLevel(level) {
    this.sfx('toon_up', 'level_up');
    this.bg.setToonLevel(level);
    if (level >= 3) this.hud.setTear(level >= 4 ? 3 : 2);
    if (level >= 4) { this.hud.setMoodColor('purple'); this.shakeFor(4, scaleMs(400)); }
    else this.shakeFor(1, scaleMs(120));
    this.hud.showMessage(`PUNK ${level}! Hits do +${toonDamagePct(level)}%.`);
    await this.wait(T.status);
  }

  // ---- helpers ----------------------------------------------------------------------------------

  sfx(name, fallback = null, opts = undefined) {
    const a = services.audio;
    const known = (n) => { try { return !!(a && (a.has ? a.has(n) : (a.sfxNames ? a.sfxNames.includes(n) : true))); } catch { return true; } };
    const names = [name, fallback].filter(Boolean);
    for (const n of names) if (known(n)) { if (opts) audioCall('sfx', n, opts); else audioCall('sfx', n); return; }
  }

  /** The set-piece cues (`audition`, `rehearsal_brian`, `palmers_set`, `eternity`) are aliases the engine resolves. */
  playMusic(id) {
    if (this.model && this.model.quiet) return;
    const a = services.audio;
    const has = (s) => { try { return !!a && (typeof a.hasSong === 'function' ? a.hasSong(s) : true); } catch { return false; } };
    if (has(id)) audioCall('playMusic', id, { fade: 0.1 });
    else if (id === 'eternity') audioCall('stopMusic', { fade: 0.3 }); // missing-song fallback: the Eternity is silence
    else if (has('battle')) audioCall('playMusic', 'battle', { fade: 0.1 });
  }

  /** Hard cut from the battle song to the 2 s win sting (DESIGN cue list); `level_up` only follows when earned (end()). */
  playVictory() {
    const a = services.audio;
    const has = (s) => { try { return !!a && typeof a.hasSong === 'function' && a.hasSong(s); } catch { return false; } };
    // The first win with Sticky on stage: the sting starts in four, falls down the stairs in thirteen and lands on its
    // feet (`win_sting_138`, once). The next win's sting went back. end() says the line for each.
    const flags = services.state && services.state.flags ? services.state.flags : {};
    this.stingLine = null;
    if (this.gridOnStage() && !flags.sting138Once) {
      flags.sting138Once = true;
      this.stingLine = 'Better.';
      if (has('win_sting_138')) { audioCall('playMusic', 'win_sting_138', { fade: 0, volume: this.winSting === 'quiet' ? 0.33 : 1 }); return; }
    } else if (flags.sting138Once && !flags.stingWentBack) {
      flags.stingWentBack = true;
      this.stingLine = 'It went back.';
    }
    // A map may ask for the sting at a third of its volume (`"winSting": "quiet"`: the Library).
    if (has('win_sting')) audioCall('playMusic', 'win_sting', { fade: 0, volume: this.winSting === 'quiet' ? 0.33 : 1 });
    else audioCall('stopMusic', { fade: 0.1 });
  }

  /** Integer camera shake: alternates +x, −x, +y, −y per frame for `ms`. */
  shakeFor(px, ms) {
    const until = this.time.now + ms;
    if (!this.shake || px >= this.shake.px) this.shake = { px: Math.max(1, Math.round(px)), until };
    else this.shake.until = Math.max(this.shake.until, until);
  }

  updateShake() {
    const cam = this.cameras.main;
    if (!this.shake) return;
    if (this.time.now >= this.shake.until) { this.shake = null; cam.setScroll(0, 0); return; }
    const f = this.game.loop.frame % 4;
    const p = this.shake.px;
    cam.setScroll(f === 0 ? p : f === 1 ? -p : 0, f === 2 ? p : f === 3 ? -p : 0);
  }

  wait(ms) {
    return new Promise((resolve) => this.time.delayedCall(scaleMs(ms), resolve));
  }

  /**
   * The pit (engine/battle/Pit.js): five people with their backs to the audience, pressed against the lip of the
   * stage, who do not stand still. `open` brings them in, `request` is one of them jumping, `cheer` is all of them,
   * `heckle` puts somebody at the back of the room, and `hush` or `laugh` is the last of him.
   */
  async playPit(ev) {
    const person = (x, y, sheet) => {
      const key = PIT_SHEETS.find((k) => k === sheet && this.textures.exists(k)) || (this.textures.exists(PIT_SHEETS[0]) ? PIT_SHEETS[0] : null);
      const spr = key ? this.add.sprite(x, y, key, PIT_BACK).setOrigin(0.5, 1) : this.add.rectangle(x, y, 10, 20, 0x30303c, 1).setOrigin(0.5, 1);
      spr.setDepth(DEPTH.enemy - 1);
      spr.homeY = y;
      return spr;
    };
    const hop = async (list, px, times = 1) => {
      for (let i = 0; i < times; i++) {
        for (const spr of list) spr.y = spr.homeY - px;
        await this.frames(5);
        for (const spr of list) spr.y = spr.homeY;
        await this.frames(4);
      }
    };
    if (ev.act === 'open') {
      if (this.pitView) return;
      const xs = Array.isArray(ev.xs) ? ev.xs : PIT_XS;
      const y = Number.isFinite(ev.y) ? ev.y : PIT_Y;
      const people = xs.map((x, i) => person(x, y, PIT_SHEETS[i % PIT_SHEETS.length]));
      const view = { people, heckler: null, ask: null, timer: null, beat: 0, busy: false };
      this.pitView = view;
      for (const spr of people) spr.y = spr.homeY + 8;
      await this.frames(3);
      for (const spr of people) spr.y = spr.homeY + 4;
      await this.frames(3);
      for (const spr of people) spr.y = spr.homeY;
      // They do not stand still: every other one is a pixel up, and then the others are.
      view.timer = this.time.addEvent({ delay: 220, loop: true, callback: () => {
        if (view.busy) return;
        view.beat += 1;
        people.forEach((spr, i) => { spr.y = spr.homeY - ((i + view.beat) % 2); });
      } });
      return;
    }
    const view = this.pitView;
    if (!view) return;
    view.busy = true;
    try {
      const unask = () => { if (view.ask) { view.ask.destroy(); view.ask = null; } };
      if (ev.act === 'request') {
        // What they want stays under their feet until somebody plays it or they let it go.
        unask();
        if (ev.name && registerSmallType(this)) {
          const word = `${String(ev.name).toUpperCase()}!`;
          view.ask = smallText(this, 0, 0, word, '#f8f8f8');
          const right = view.people[view.people.length - 1].x + 8;
          view.ask.setPosition(Math.max(2, Math.round(right - word.length * SMALL_W)), view.people[0].homeY + 2).setDepth(DEPTH.enemy - 1);
        }
        await hop([view.people[view.beat % view.people.length]], 6, 2);
      } else if (ev.act === 'settle') {
        unask();
      } else if (ev.act === 'cheer') {
        unask();
        this.sfx('cheer', 'confirm', { volume: 0.5 });
        await hop(view.people, 5, 3);
      } else if (ev.act === 'heckle') {
        if (!view.heckler) view.heckler = person(HECKLER.x, HECKLER.y, PIT_SHEETS[2]);
        await hop([view.heckler], 3, 2);
      } else if (ev.act === 'hush' || ev.act === 'laugh') {
        const h = view.heckler;
        if (h) {
          if (ev.act === 'laugh') await hop([h], 2, 2);
          else { h.y = h.homeY + 4; await this.frames(6); }
          h.destroy();
          view.heckler = null;
        }
      }
    } finally { view.busy = false; }
  }

  frames(n) {
    return new Promise((resolve) => {
      let c = 0;
      const h = () => { if (++c >= n) { this.events.off(Phaser.Scenes.Events.POST_UPDATE, h); resolve(); } };
      this.events.on(Phaser.Scenes.Events.POST_UPDATE, h);
    });
  }

  nextFrame() { return this.frames(1); }
}
