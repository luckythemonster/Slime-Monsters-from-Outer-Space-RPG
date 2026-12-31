// Debug/test API on window.__slime (ARCHITECTURE §9). Installed from main.js.
import Phaser from 'phaser';
import { services } from './services.js';
import { setLetters } from './Noise.js';
import * as Deadline from './Deadline.js';

/** console.error + window errors captured from the moment captureErrors() runs. */
export const lastErrors = [];

let readyResolve;
const readyPromise = new Promise((resolve) => { readyResolve = resolve; });
let isReady = false;

/** Hook console.error / window.onerror / unhandledrejection (call before Phaser boots). */
export function captureErrors() {
  const orig = console.error.bind(console);
  console.error = (...args) => {
    lastErrors.push(args.map((a) => (a && a.stack) || String(a)).join(' '));
    orig(...args);
  };
  window.addEventListener('error', (ev) => lastErrors.push(`error: ${ev.message || ev}`));
  window.addEventListener('unhandledrejection', (ev) => {
    const r = ev.reason;
    lastErrors.push(`unhandledrejection: ${(r && (r.stack || r.message)) || String(r)}`);
  });
}

/** Called by TitleScene.create: resolves `__slime.ready` (and the smoke test's `__smoke`). */
export function markReady(scene) {
  if (isReady) return;
  isReady = true;
  const renderer = scene.sys.game.renderer.type === Phaser.WEBGL ? 'WebGL' : 'Canvas';
  const fontLoaded = typeof document.fonts?.check === 'function' ? document.fonts.check('8px "Press Start 2P"') : null;
  // tests/smoke.mjs (owned elsewhere) polls window.__smoke; keep it alongside __slime.
  window.__smoke = { ready: true, renderer, phaser: Phaser.VERSION, fontLoaded };
  readyResolve();
}

const SCENE_PRIORITY = ['GameOver', 'Freefall', 'Viewport', 'Parking', 'Networking', 'Paperwork', 'Intermission', 'Battle', 'Menu', 'Explore', 'Title', 'Boot'];

/**
 * @param {Phaser.Game} game
 */
export function installDebug(game) {
  const sm = game.scene;
  const explore = () => (sm.isActive('Explore') || sm.isSleeping('Explore') || sm.isPaused('Explore') ? sm.getScene('Explore') : null);
  const requireExplore = () => {
    const ex = explore();
    if (!ex) throw new Error('Explore scene is not running');
    return ex;
  };

  const steps = (n) => new Promise((resolve) => {
    let c = 0;
    const h = () => { if (++c >= n) { game.events.off(Phaser.Core.Events.POST_STEP, h); resolve(); } };
    game.events.on(Phaser.Core.Events.POST_STEP, h);
  });

  const waitFor = (predicate, timeoutMs = 5000) => new Promise((resolve, reject) => {
    let elapsed = 0;
    const h = (_t, delta) => {
      elapsed += delta;
      let ok = false;
      try { ok = !!predicate(); } catch { ok = false; }
      if (ok) { game.events.off(Phaser.Core.Events.POST_STEP, h); resolve(true); }
      else if (elapsed >= timeoutMs) { game.events.off(Phaser.Core.Events.POST_STEP, h); reject(new Error(`waitFor timed out after ${timeoutMs}ms`)); }
    };
    game.events.on(Phaser.Core.Events.POST_STEP, h);
  });

  /**
   * Stop every gameplay scene and start Explore from the current GameState position. `data` is Explore's start data:
   * `{ chapterEntry }` runs that chapter's entry script, as CONTINUE does on a save whose chapter is complete.
   */
  const restartExplore = (data = {}) => new Promise((resolve) => {
    // Called over the title menu, closeAll() answers that menu "New Game": tell the title it is closing first, so a
    // load made from the title screen is not replaced by a new game.
    const title = sm.getScene('Title');
    if (title && sm.isActive('Title')) title.closed = true;
    if (services.ui) services.ui.closeAll();
    for (const k of SCENE_PRIORITY) {
      if (k !== 'Boot' && (sm.isActive(k) || sm.isPaused(k) || sm.isSleeping(k))) sm.stop(k);
    }
    const ex = sm.getScene('Explore');
    ex.events.once(Phaser.Scenes.Events.CREATE, () => resolve(api.snapshot()));
    sm.start('Explore', { ...data }); // always a fresh object: Phaser would otherwise reuse the last start data
    sm.bringToTop('UI');
  });

  const idle = () => {
    const ui = services.ui;
    if (ui && ui.isBusy()) return false;
    const ex = explore();
    if (!ex) return true;
    return !(ex.runner && ex.runner.running) && !ex.transitioning && !(ex.player && ex.player.moving) && ex.lockCount === 0;
  };

  /** `__slime.noise`: a number, 'off' or null (see the property below). */
  let noiseOverride = null;

  const api = {
    ready: readyPromise,
    get isReady() { return isReady; },
    game,
    get state() { return services.state; },
    services,
    scene: () => SCENE_PRIORITY.find((k) => sm.isActive(k)) || null,
    /** The pod bay viewport while it runs: its caption list and the one on screen now, or null. */
    viewport() {
      if (!sm.isActive('Viewport')) return null;
      const vp = sm.getScene('Viewport');
      return { captions: (vp.captions || []).map((c) => c.text), caption: vp.captionText || '', shown: vp.caption ? vp.caption.text : '', elapsed: vp.elapsed };
    },
    explore,
    idle,
    waitIdle: (timeoutMs = 5000) => waitFor(idle, timeoutMs),

    async newGame() { services.state.newGame(); return restartExplore(); },
    async load(slot = 1) {
      if (!services.state.load(slot)) throw new Error(`no save in slot ${slot}`);
      return restartExplore();
    },
    save(slot = 1) { return services.state.save(slot); },
    /** Start from a save object (any version): how a chapter's tests begin at tests/fixtures/chNN_start.json. */
    async loadSave(obj) { services.state.fromJSON(obj); return restartExplore(); },
    restartExplore,

    warp(mapId, x, y, facing) { return requireExplore().changeMap(mapId, x, y, facing); },
    setFlag(path, value = true) {
      services.state.set(path.includes('.') ? path : `flags.${path}`, value);
      const ex = explore();
      if (ex) ex.refreshConditions();
    },
    give(itemId, qty = 1) { return services.state.inventory.add(itemId, qty); },
    setMoney(n) { return services.state.addMoney(Math.max(0, n) - services.state.money, 'DEBUG'); },
    addParty(id) { const m = services.state.party.add(id); const ex = explore(); if (ex) ex.refreshFollowers(); return m; },
    removeParty(id) { const r = services.state.party.remove(id); const ex = explore(); if (ex) ex.refreshFollowers(); return r; },

    startBattle(encounterId, opts = {}) { return requireExplore().startBattle(encounterId, opts); },
    runScript(scriptId) { return requireExplore().runner.run(scriptId); },

    async press(action) {
      // On a map a direction is one tile, even at a new side, where a player's own tap only turns (engine/Steering.js).
      services.input.stride = action;
      services.input.simulate(action);
      try { await steps(2); } finally { services.input.stride = null; }
      await waitFor(() => { const ex = explore(); return !ex || !ex.player || !ex.player.moving; }, 3000);
    },
    /** The key as a player's finger has it: down for `ms` of game time. */
    hold(action, ms) { return services.input.hold(action, ms); },
    camera(fx) { return requireExplore().camera(fx); },
    toggle(name) { return services.input.toggle(name); },
    get muted() { return !!(services.audio && services.audio.isMuted); },
    textInstant(v) { if (services.ui) services.ui.setTextInstant(v); },
    autoAdvance(v) { if (services.ui) services.ui.setAutoAdvance(v); },
    get chooseIndex() { return services.ui ? services.ui.chooseIndex : 0; },
    set chooseIndex(v) { if (services.ui) services.ui.chooseIndex = v; },
    /** The option a scripted battle prompt picks under auto-advance, over the prompt's own default and chooseIndex. null: off. */
    promptIndex: null,
    /**
     * Force the answer of every timed action (GUITAR SWING, Crash): 'on' | 'off' | null. Unset, a timed action
     * lands on the crash under autoAdvance and is judged on the real clock otherwise.
     */
    beat: null,
    /** 'off' stops the lean's clock (engine/Lean.js); a test turns the floor itself with `explore().lean.turn…`. */
    lean: null,
    /** Resolve the parking scene at once: 'clean' | 'bumps' | 'bajonka'. null plays it (?fast=1 parks it); 'play' always plays it. */
    parking: null,
    /**
     * The room's word (engine/Noise.js). A number lights that many letters on the map now, and every fight opens
     * with that many while it stays set. 'off' turns the meter off, on the map and in battle. null is the game's own.
     */
    get noise() { return noiseOverride; },
    set noise(v) {
      noiseOverride = v === 'off' || typeof v === 'number' ? v : null;
      if (typeof v === 'number' && services.state) setLetters(services.state, v);
      const ex = explore();
      if (ex && ex.player) { ex.meter.reset(); ex.refreshNoise(); }
    },
    /** TALK's handle, chosen for the player: 'fit' takes the finishing handle, 'miss' the first wrong one. null asks. */
    talk: null,
    /**
     * The thirteen-step grid's taps (Sticky's grid riffs and Syncs): 'all' lands every accent, 'none' only the first
     * (it always lands), an array of five 0/1 lands those. null is the player's own (AUTO lands every accent).
     */
    grid: null,
    /** 'play' opens the drill (CS3-23) even under ?fast=1 and auto-advance, where it is skipped; it closes itself on auto-advance. */
    drill: null,
    /** Resolve the networking scene at once: 'sincere' (filled by play) | 'jargon' (ten exchanges, the rule fills it). 'play' always plays it. */
    networking: null,
    /** BAJONKA's charge at the start of a fight: 'ready' | 'due' (the page is not initialed). null is the save's own. */
    bajonka: null,
    /** A number seeds every fight's dice (engine/battle/rng.js), so a test can replay one exactly. null rolls on the clock. */
    seed: null,
    /**
     * The deadline tag (engine/Deadline.js). `deadline()` reads it: `{ text, live, urgent, out, left }` or null.
     * `deadline(seconds)` puts that many seconds on a live clock, keeping its label (EVICTION when there is none).
     */
    deadline(seconds) {
      const st = services.state;
      if (!st) return null;
      if (typeof seconds === 'number') {
        Deadline.start(st, { label: st.vars.deadlineLabel || 'EVICTION', seconds });
        const ex = explore();
        if (ex && ex.player) ex.refreshDeadline();
      }
      const tag = Deadline.tag(st);
      return tag ? { ...tag, left: Deadline.isLive(st) ? st.vars.deadlineLeft : null } : null;
    },
    /** Options (TIMING, volumes, text speed) and the game-over count: engine/Settings.js. */
    get settings() { return services.settings; },
    /** The running battle scene (its `model`, `clock`, `hud`), or null. */
    get battle() { return services.battle || null; },
    waitFor,
    steps,
    snapshot() {
      const snap = services.state ? services.state.snapshot() : {};
      snap.scene = api.scene();
      // The band on the title screen, left to right (TitleScene.newestLineup).
      snap.lineup = sm.isActive('Title') && sm.getScene('Title') ? sm.getScene('Title').lineup || null : null;
      // The band photo: the last one a script put up, and the one on the save page under the cursor (ui/Photo.js).
      snap.photo = services.ui ? { last: services.ui.lastPhoto || null, slot: services.ui._slotPhoto ? services.ui._slotPhoto.photo.chapter : null } : null;
      const ex = explore();
      if (ex && ex.player) {
        snap.entities = [...ex.entities.values()].map((e) => ({ id: e.id, type: e.type, x: e.tileX, y: e.tileY, facing: e.facing, behavior: e.behavior, visible: e.visible, w: e.w, footprint: e.footprint }));
        snap.followers = (ex.followers || []).map((f) => ({ id: f.memberId, x: f.tileX, y: f.tileY, facing: f.facing, visible: f.visible, shadowed: !!f.shadowed }));
        snap.overlay = ex.overlay ? ex.overlay.visible : null;
        snap.lean = ex.lean ? ex.lean.debug() : null;
        snap.lights = (ex.lights || []).filter((l) => l.obj.visible).length;
        snap.hints = ex.hints ? ex.hints.debugState() : null;
        // The room's word and the deadline tag, as drawn: `{ word, lit }`, and the tag's text.
        snap.noise = ex.noiseHud ? { word: ex.noiseHud.word, lit: ex.noiseHud.lit } : null;
        snap.deadline = ex.deadline && ex.deadline.text.active ? ex.deadline.text.text : null;
      }
      return snap;
    },
    lastErrors,
  };

  window.__slime = api;
  return api;
}
