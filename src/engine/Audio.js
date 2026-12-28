// Audio access helpers: a silent shim with the AudioEngine method names (ARCHITECTURE §7) for
// when the real engine cannot start, and a guarded call so audio problems never break gameplay.
import { services } from './services.js';
import { evaluate } from './Conditions.js';

/** Method names every audio service must expose. */
export const AUDIO_METHODS = ['playMusic', 'stopMusic', 'sfx', 'setVolume', 'mute', 'resume', 'registerSong', 'ring'];

/** No-op audio engine. */
export function makeAudioShim() {
  const shim = { isShim: true, isMuted: false, currentMusic: null };
  for (const m of AUDIO_METHODS) shim[m] = () => null;
  shim.playMusic = (id) => { shim.currentMusic = id; if (id && typeof shim.onMusic === 'function') shim.onMusic(id); return null; };
  shim.stopMusic = () => { shim.currentMusic = null; };
  shim.mute = (on = true) => { shim.isMuted = !!on; };
  shim.resume = () => Promise.resolve('closed');
  return shim;
}

/** True when `audio` looks like an AudioEngine (every required method present). */
export function isAudioEngine(audio) {
  return !!audio && AUDIO_METHODS.every((m) => typeof audio[m] === 'function');
}

/**
 * A scene that is played in silence (the Osmium Dozen) shuts every sound effect while it is up, the menus' included.
 * A sound that is meant to get out passes `{ loud: true }`.
 */
let hushed = false;
export function hushSfx(on) { hushed = !!on; }

/**
 * Ringing (docs/STORY_BIBLE.md "The whole game"): a very loud fight leaves the next music muffled for a few
 * seconds, with a faint ring over it. The fight says so when it ends and the map takes it when it wakes.
 */
let ringing = false;
export function ringAfterFight(on = true) { ringing = !!on; }
export function takeRinging() { const r = ringing; ringing = false; return r; }

/**
 * Call `services.audio[method](...args)` if available; logs (warn) and returns null on failure.
 * @param {string} method
 * @param {...any} args
 */
export function audioCall(method, ...args) {
  const a = services.audio;
  if (!a || typeof a[method] !== 'function') return null;
  if (hushed && method === 'sfx' && !(args[1] && args[1].loud)) return null;
  try {
    return a[method](...args);
  } catch (err) {
    console.warn(`[audio] ${method} failed:`, err && err.message ? err.message : err);
    return null;
  }
}

/**
 * A map's song. `music` is a song id, null (silence), or a list of `{ "if": condition, "id": song }` tried in
 * order: the first whose condition holds wins, an entry with no `if` always holds, and `"id": null` is silence.
 * A list with nothing that holds is silence too.
 */
export function mapMusic(def, state) {
  const m = def ? def.music : null;
  if (!Array.isArray(m)) return m || null;
  for (const e of m) {
    if (!e || typeof e !== 'object') continue;
    if (e.if === undefined || evaluate(e.if, state)) return e.id || null;
  }
  return null;
}

/** A map's song volume, 0..1: `"musicVolume": 0.45` plays the map's song low (the hall: the keynote through a wall). */
export function mapMusicVolume(def) {
  const v = def ? Number(def.musicVolume) : NaN;
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
}
