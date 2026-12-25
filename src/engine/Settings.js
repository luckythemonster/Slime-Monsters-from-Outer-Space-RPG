// Settings and the machine's own memory, both outside the save (docs/chapters/CH02_DESIGN.md "Options"):
//
//   smfos.settings  { timing: 'normal'|'wide'|'auto', difficulty: 'easy'|'normal'|'hard', music: 0..10, sfx: 0..10,
//                     text: 'slow'|'normal'|'fast' }
//   smfos.meta      { breakups: n, breakupPending: bool }   game overs, counted across loads
//                   (docs/chapters/CH02_BRIEF.md "The band broke up": a save cannot remember a game over, so the
//                   count lives here and is copied into vars.breakups when a save is next loaded)
//
// Pure module (no Phaser): Node tests pass a fake storage.
import { TIMING_MODES } from './battle/BeatClock.js';
import { DIFFICULTIES, DEFAULT_DIFFICULTY } from './battle/difficulty.js';

export const SETTINGS_KEY = 'smfos.settings';
export const META_KEY = 'smfos.meta';
export const TEXT_SPEEDS = ['slow', 'normal', 'fast'];
export const DEFAULT_SETTINGS = Object.freeze({ timing: 'normal', difficulty: DEFAULT_DIFFICULTY, music: 8, sfx: 8, text: 'normal', click: false, tell: false });

const clampStep = (v, fallback) => (Number.isInteger(v) && v >= 0 && v <= 10 ? v : fallback);

/** Coerce whatever was stored into a valid settings object. */
export function normalizeSettings(obj) {
  const o = obj && typeof obj === 'object' ? obj : {};
  return {
    timing: TIMING_MODES.includes(o.timing) ? o.timing : DEFAULT_SETTINGS.timing,
    difficulty: DIFFICULTIES.includes(o.difficulty) ? o.difficulty : DEFAULT_SETTINGS.difficulty,
    music: clampStep(o.music, DEFAULT_SETTINGS.music),
    sfx: clampStep(o.sfx, DEFAULT_SETTINGS.sfx),
    text: TEXT_SPEEDS.includes(o.text) ? o.text : DEFAULT_SETTINGS.text,
    // CLICK TRACK and SECOND TELL (docs/STORY_BIBLE.md "The whole game"): off unless they were turned on.
    click: o.click === true,
    tell: o.tell === true,
  };
}

export class Settings {
  /** @param {Storage|null} [storage] defaults to localStorage */
  constructor(storage) {
    this.storage = storage !== undefined ? storage : (typeof localStorage !== 'undefined' ? localStorage : null);
    this.values = normalizeSettings(this.read(SETTINGS_KEY));
    const meta = this.read(META_KEY) || {};
    this.meta = { breakups: Number.isInteger(meta.breakups) && meta.breakups > 0 ? meta.breakups : 0, breakupPending: !!meta.breakupPending };
    /** Called with the settings after every change (BootScene points it at the audio engine and the text speed). */
    this.onChange = null;
  }

  read(key) {
    if (!this.storage) return null;
    try { const raw = this.storage.getItem(key); return raw ? JSON.parse(raw) : null; } catch { return null; }
  }

  write(key, value) {
    if (!this.storage) return;
    try { this.storage.setItem(key, JSON.stringify(value)); } catch { /* a full or blocked store: the setting lasts for this session */ }
  }

  get timing() { return this.values.timing; }
  get difficulty() { return this.values.difficulty; }
  get music() { return this.values.music; }
  get sfx() { return this.values.sfx; }
  get text() { return this.values.text; }
  get click() { return this.values.click; }
  get tell() { return this.values.tell; }

  /** Set one value (ignored when it is not valid) and persist. */
  set(key, value) {
    const next = normalizeSettings({ ...this.values, [key]: value });
    this.values = next;
    this.write(SETTINGS_KEY, next);
    if (typeof this.onChange === 'function') this.onChange(next);
    return next[key];
  }

  /** Step a value to its next choice, or with `dir` -1 the one before. Confirm and left/right in Options do this. */
  cycle(key, dir = 1) {
    const step = (list) => this.set(key, list[(list.indexOf(this.values[key]) + dir + list.length) % list.length]);
    if (key === 'timing') return step(TIMING_MODES);
    if (key === 'difficulty') return step(DIFFICULTIES);
    if (key === 'text') return step(TEXT_SPEEDS);
    if (key === 'click' || key === 'tell') return this.set(key, !this.values[key]);
    if (key === 'music' || key === 'sfx') {
      const v = this.values[key];
      if (dir < 0) return this.set(key, v <= 0 ? 10 : Math.max(0, v - 2));
      return this.set(key, v >= 10 ? 0 : Math.min(10, v + 2));
    }
    return undefined;
  }

  // ---- the game-over count ---------------------------------------------------------------------

  /** A game over happened. Returns the new count. */
  noteBreakup() {
    this.meta.breakups += 1;
    this.meta.breakupPending = true;
    this.write(META_KEY, this.meta);
    return this.meta.breakups;
  }

  /** The count, once, if a game over has happened since the last time this was asked; else 0. */
  takeBreakup() {
    if (!this.meta.breakupPending) return 0;
    this.meta.breakupPending = false;
    this.write(META_KEY, this.meta);
    return this.meta.breakups;
  }
}

export default Settings;
