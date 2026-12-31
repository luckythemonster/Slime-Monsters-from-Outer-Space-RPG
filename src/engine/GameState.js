// GameState: flags, vars, party, inventory, money, position, playtime; save/load (ARCHITECTURE §6).
// Pure module (no Phaser). Scenes never mutate state except through these APIs.
import { Party } from './Party.js';
import { Inventory } from './Inventory.js';
import { chapterAhead } from './Chapters.js';
import { HELD_KEY, SAVE_PREFIX, SAVE_SLOTS } from '../config.js';
import { bump, ensureStats, logMoney, noteLine } from './Stats.js';
import { ensureZine } from './Zine.js';
import { ensureCoverVars } from './Covers.js';
import { ensurePhotoVars, peekPhotos } from './Photos.js';
import { ensureLyricVars } from './Lyrics.js';
import { ensureCrateVars } from './Crates.js';
import { ensureSetlistVars } from './Setlist.js';

export const SAVE_VERSION = 2;

/** Forty people at Zerkel Pit, forty at Palmer's: what each Chapter 1 gig puts in `vars.crowdBank`. */
const CH1_CROWD = 40;

/**
 * One step per save version: MIGRATIONS[n] turns a version-n save object into version n+1. Never edit a shipped
 * step; add the next one. `data` is the game's data files (the equipment table decides where old gear goes).
 */
const MIGRATIONS = {
  // 1 → 2, Foundations: the accessory slot becomes RIG / WEAR / STICKER; members gain chops, nodes and breath;
  // the state gains words, stickers and scrap; the Pothole Invoice and the crowd bank are back-filled.
  1(s, data) {
    const equipment = (data && data.equipment) || {};
    s.inventory = Array.isArray(s.inventory) ? s.inventory : [];
    const bag = (id) => {
      const row = s.inventory.find((e) => e.id === id);
      if (row) row.qty = (row.qty || 0) + 1; else s.inventory.push({ id, qty: 1 });
    };
    for (const m of s.party || []) {
      const eq = { instrument: null, rig: null, wear: null, sticker: null, ...(m.equip || {}) };
      const old = eq.accessory;
      delete eq.accessory;
      if (old) {
        const slot = (equipment[old] || {}).slot;
        if (slot && slot !== 'instrument' && slot in eq && !eq[slot]) eq[slot] = old;
        else bag(old); // unknown gear, or the slot is taken: it goes back in the bag, never lost
      }
      m.equip = eq;
      m.chops = m.chops || 0;
      m.nodes = Array.isArray(m.nodes) ? m.nodes : [];
      m.breath = m.breath ?? null;
    }
    s.words = Array.isArray(s.words) ? s.words : [];
    s.stickers = Array.isArray(s.stickers) ? s.stickers : [];
    s.scrap = s.scrap || 0;
    const flags = s.flags || (s.flags = {});
    const vars = s.vars || (s.vars = {});
    // The alley hands Lucky the invoice now; a save from after the alley gets it here.
    if ((flags.metPhoenix || flags.phoenixJoined) && !s.inventory.some((e) => e.id === 'pothole_invoice')) bag('pothole_invoice');
    if (vars.crowdBank === undefined) vars.crowdBank = (flags.zerkelPlayed ? CH1_CROWD : 0) + (flags.eternityDone ? CH1_CROWD : 0);
    return s;
  },
};

/**
 * Bring a save object of any earlier version up to SAVE_VERSION. Returns a new object; the argument is not touched.
 * Throws on a missing version or a save from a newer build. An old save is never refused.
 * @param {object} obj parsed save
 * @param {object} [data] game data ({ equipment })
 */
export function migrateSave(obj, data) {
  if (!obj || typeof obj !== 'object' || !Number.isInteger(obj.version) || obj.version < 1) throw new Error('GameState: bad or missing save');
  if (obj.version > SAVE_VERSION) throw new Error(`GameState: this save is from a newer build (version ${obj.version}, this build reads up to ${SAVE_VERSION})`);
  let s = JSON.parse(JSON.stringify(obj));
  for (let v = s.version; v < SAVE_VERSION; v++) {
    s = MIGRATIONS[v](s, data);
    s.version = v + 1;
  }
  return s;
}

/**
 * @typedef {object} GameData
 * @property {object} characters characters.json
 * @property {object} items items.json
 * @property {object} equipment equipment.json
 * @property {{map: string, x: number, y: number, facing: string, party?: string[], money?: number, items?: {id: string, qty: number}[]}} start start.json
 */

export class GameState {
  /**
   * @param {GameData} data
   * @param {Storage|null} [storage] defaults to globalThis.localStorage (tests pass a fake)
   */
  constructor(data, storage) {
    this.data = data;
    this.storage = storage !== undefined ? storage : (typeof localStorage !== 'undefined' ? localStorage : null);
    this.party = new Party(data.characters, data.equipment);
    // Equipment ids are valid inventory items too (type "equipment"), so give/take/shops can carry them.
    const equipItems = {};
    for (const [id, eq] of Object.entries(data.equipment || {})) equipItems[id] = { type: 'equipment', ...eq };
    this.inventory = new Inventory({ ...equipItems, ...(data.items || {}) });
    this.reset();
  }

  /** Blank state (before newGame/load). */
  reset() {
    this.version = SAVE_VERSION;
    this.chapter = 1;
    this.map = null;
    this.x = 0;
    this.y = 0;
    this.facing = 'down';
    /** @type {Record<string, any>} */
    this.flags = {};
    /** @type {Record<string, any>} */
    this.vars = {};
    this.money = 0;
    this.meter = 0;
    this.playtimeMs = 0;
    this.savedAt = null;
    this.slot = null;
    /** Where TRY AGAIN goes after a game over: the newest checkpoint, initialed page or loaded page. In memory only, never in storage. @type {string|null} */
    this.checkpoint = null;
    /** NOISE words collected from set pieces (docs/PROGRESSION.md "Words"). Chapter 1's three are learned by Punk level. @type {string[]} */
    this.words = [];
    /** The sticker sheet clipped to the Band Agreement: stickers the band owns that are not on an instrument. @type {string[]} */
    this.stickers = [];
    /** SCRAP, the Disc 2 currency. Not money. */
    this.scrap = 0;
    /** Where the pause menu's cursors were left, page by page. Kept while the game runs, never saved. */
    this.menus = {};
    this.party.fromJSON([], []);
    this.inventory.fromJSON([]);
  }

  /** Seed a fresh game from start.json + characters.json. */
  newGame() {
    this.reset();
    const s = this.data.start || {};
    this.map = s.map || null;
    this.x = s.x || 0;
    this.y = s.y || 0;
    this.facing = s.facing || 'down';
    this.money = s.money || 0;
    this.chapter = s.chapter || 1;
    for (const id of s.party || ['lucky']) this.party.add(id);
    for (const it of s.items || []) this.inventory.add(it.id, it.qty || 1);
    if (s.flags) Object.assign(this.flags, s.flags);
    if (s.vars) Object.assign(this.vars, s.vars);
    ensureStats(this);
    ensureZine(this);
    ensureCoverVars(this);
    ensurePhotoVars(this);
    ensureLyricVars(this);
    ensureCrateVars(this);
    ensureSetlistVars(this);
    if (typeof this.vars.mikes !== 'number') this.vars.mikes = 0; // Mikes met, of eight (STORY_BIBLE.md "The Mikes")
    if (!this.vars.merch || typeof this.vars.merch !== 'object') this.vars.merch = {};
    return this;
  }

  /** Record the player's position (called by Explore on every step / map change). */
  setPosition(map, x, y, facing) {
    this.map = map;
    this.x = x;
    this.y = y;
    if (facing) this.facing = facing;
  }

  /** Accumulate playtime. */
  tick(ms) { this.playtimeMs += ms; }

  // ---- dotted-path access ("flags.metPhoenix", "vars.coffeeCount", "money") ----------------

  /** @param {string} path */
  get(path) {
    const parts = String(path).split('.');
    let cur = this;
    for (const p of parts) {
      if (cur === null || cur === undefined) return undefined;
      cur = cur[p];
    }
    return cur;
  }

  /** @param {string} path @param {any} value */
  set(path, value) {
    const parts = String(path).split('.');
    const last = parts.pop();
    let cur = this;
    for (const p of parts) {
      if (cur[p] === undefined || cur[p] === null || typeof cur[p] !== 'object') cur[p] = {};
      cur = cur[p];
    }
    cur[last] = value;
  }

  /** @param {string} path @param {number} [by] */
  inc(path, by = 1) {
    const cur = Number(this.get(path)) || 0;
    this.set(path, cur + by);
    return cur + by;
  }

  /**
   * Money helpers (never negative). Every movement goes on the ledger under `why` (engine/Stats.js): what was
   * really gained or lost, so a debit the band could not cover is written at what it had.
   */
  addMoney(n, why = 'MISC', by = null) {
    ensureStats(this);
    const before = this.money;
    this.money = Math.max(0, this.money + n);
    logMoney(this, this.money - before, why, by);
    return this.money;
  }
  spendMoney(n, why = 'MISC') {
    if (this.money < n) return false;
    ensureStats(this);
    this.money -= n;
    logMoney(this, -n, why);
    return true;
  }
  /** Count one thing in `vars.stats` (engine/Stats.js). */
  stat(key, by = 1) { return bump(this, key, by); }
  /** A line shown on screen: Phoenix's count. */
  noteLine(who, text) { return noteLine(this, who, text); }

  // ---- save / load -----------------------------------------------------------------------------

  /** Plain save object (ARCHITECTURE §6). */
  toJSON() {
    return {
      version: SAVE_VERSION,
      chapter: this.chapter,
      map: this.map, x: this.x, y: this.y, facing: this.facing,
      flags: { ...this.flags },
      vars: { ...this.vars },
      money: this.money,
      party: this.party.toJSON(),
      roster: [...this.party.roster],
      inventory: this.inventory.toJSON(),
      meter: this.meter,
      words: [...this.words],
      stickers: [...this.stickers],
      scrap: this.scrap,
      playtimeMs: Math.round(this.playtimeMs),
      savedAt: this.savedAt,
    };
  }

  /** Restore from a save object. */
  fromJSON(saved) {
    const obj = migrateSave(saved, this.data); // any earlier version loads; see MIGRATIONS
    this.reset();
    this.chapter = obj.chapter || 1;
    this.map = obj.map; this.x = obj.x; this.y = obj.y; this.facing = obj.facing || 'down';
    this.flags = { ...(obj.flags || {}) };
    this.vars = { ...(obj.vars || {}) };
    // The counters are nested: copy them, so the game never writes into the object it was loaded from.
    for (const k of ['stats', 'ledger', 'zine', 'merch']) if (this.vars[k] && typeof this.vars[k] === 'object') this.vars[k] = JSON.parse(JSON.stringify(this.vars[k]));
    this.money = obj.money || 0;
    ensureStats(this);
    ensureZine(this);
    ensureCoverVars(this);
    ensurePhotoVars(this);
    ensureLyricVars(this);
    ensureCrateVars(this);
    ensureSetlistVars(this);
    if (typeof this.vars.mikes !== 'number') this.vars.mikes = 0; // Mikes met, of eight (STORY_BIBLE.md "The Mikes")
    if (!this.vars.merch || typeof this.vars.merch !== 'object') this.vars.merch = {};
    this.party.fromJSON(obj.party, obj.roster);
    this.inventory.fromJSON(obj.inventory);
    this.meter = obj.meter || 0;
    this.words = [...(obj.words || [])];
    this.stickers = [...(obj.stickers || [])];
    this.scrap = obj.scrap || 0;
    this.playtimeMs = obj.playtimeMs || 0;
    this.savedAt = obj.savedAt || null;
    return this;
  }

  static key(slot) { return `${SAVE_PREFIX}${slot}`; }

  /** @param {number} slot 1..SAVE_SLOTS */
  hasSave(slot = 1) {
    if (!this.storage) return false;
    try { return this.storage.getItem(GameState.key(slot)) !== null; } catch { return false; }
  }

  /** Persist to localStorage. Returns the saved object. */
  save(slot = 1) {
    if (slot < 1 || slot > SAVE_SLOTS) throw new Error(`GameState.save: bad slot ${slot}`);
    this.savedAt = new Date().toISOString();
    this.slot = slot;
    const obj = this.toJSON();
    if (this.storage) this.storage.setItem(GameState.key(slot), JSON.stringify(obj));
    this.checkpoint = JSON.stringify(obj);
    return obj;
  }

  /** Remember where the game stands, for TRY AGAIN. Writes no page: closing the game loses it. */
  markCheckpoint() { this.checkpoint = JSON.stringify(this.toJSON()); }

  /** Go back to the checkpoint. It stays, and so does the page this game is on. False when there is none. */
  retry() {
    const { checkpoint, slot } = this;
    if (!checkpoint) return false;
    this.fromJSON(JSON.parse(checkpoint));
    this.checkpoint = checkpoint;
    this.slot = slot;
    return true;
  }

  /**
   * Hold the player's place outside the pages, for the one scene that looks like the machine was switched off (the
   * INTERMISSION). A player who believes it and quits finds it on CONTINUE. No page is written.
   */
  hold() {
    if (!this.storage) return;
    try { this.storage.setItem(HELD_KEY, JSON.stringify({ ...this.toJSON(), slot: this.slot })); } catch { /* storage full: the pages still stand */ }
  }

  /** The place is let go: the player sat through it. */
  letGo() { if (this.storage) try { this.storage.removeItem(HELD_KEY); } catch { /* nothing to let go */ } }

  /** The held place as { chapter, playtimeMs, level }, or null. */
  peekHeld() {
    if (!this.storage) return null;
    try {
      const o = JSON.parse(this.storage.getItem(HELD_KEY));
      if (!o || !o.party) return null;
      const lead = o.party.find((m) => m.id === 'lucky') || o.party[0];
      return { chapter: o.chapter, playtimeMs: o.playtimeMs || 0, level: lead ? lead.level : undefined };
    } catch { return null; }
  }

  /** Go back to the held place, on the page that game was on. False when there is none. */
  loadHeld() {
    if (!this.peekHeld()) return false;
    const { slot, ...obj } = JSON.parse(this.storage.getItem(HELD_KEY));
    this.fromJSON(obj);
    this.slot = slot || null;
    this.checkpoint = JSON.stringify(obj);
    return true;
  }

  /** Load from localStorage. Returns true on success. */
  load(slot = 1) {
    if (!this.storage) return false;
    const raw = this.storage.getItem(GameState.key(slot));
    if (!raw) return false;
    this.fromJSON(JSON.parse(raw));
    this.slot = slot;
    this.checkpoint = raw;
    return true;
  }

  /** Summary of a slot without loading it (for Continue menus). */
  peekSave(slot = 1) {
    if (!this.storage) return null;
    try {
      const raw = this.storage.getItem(GameState.key(slot));
      if (!raw) return null;
      const o = JSON.parse(raw);
      const lead = (o.party || []).find((m) => m.id === 'lucky') || (o.party || [])[0];
      return {
        slot, map: o.map, chapter: o.chapter, playtimeMs: o.playtimeMs, savedAt: o.savedAt,
        party: (o.party || []).map((m) => m.id),
        level: lead ? lead.level : undefined,
        saveCount: o.vars ? o.vars.saveCount : undefined,
        disc2: !!(o.flags && o.flags.disc2),
        ahead: chapterAhead(o), // the chapter CONTINUE opens, when this page finished its own
        photos: peekPhotos(o),
      };
    } catch { return null; }
  }

  deleteSave(slot = 1) { if (this.storage) this.storage.removeItem(GameState.key(slot)); }

  /** Debug/test view (ARCHITECTURE §9 `snapshot()`). */
  snapshot() {
    return {
      map: this.map, x: this.x, y: this.y, facing: this.facing,
      chapter: this.chapter,
      flags: { ...this.flags },
      vars: { ...this.vars },
      party: this.party.toJSON(),
      inventory: this.inventory.toJSON(),
      money: this.money,
      words: [...this.words],
      stickers: [...this.stickers],
      scrap: this.scrap,
      playtimeMs: Math.round(this.playtimeMs),
    };
  }
}
