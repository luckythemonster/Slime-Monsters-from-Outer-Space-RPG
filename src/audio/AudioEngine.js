/**
 * AudioEngine.js — the game's audio front door (docs/ARCHITECTURE.md §7, §12.5).
 *
 *   import { AudioEngine } from './audio/AudioEngine.js';
 *   const audio = AudioEngine.fromPhaser(game.sound);   // or new AudioEngine({ context, destination })
 *   audio.playMusic('title', { fade: 0.5 });
 *   audio.sfx('confirm');
 *
 * Graph: [Sequencer gain]* → musicBus ─┐
 *                                      ├→ master (mute) → limiter → destination
 *        SFX voices        → sfxBus  ─┘
 *
 * Works with any BaseAudioContext. With an OfflineAudioContext nothing is timer
 * driven: `playMusic` returns the Sequencer, call `seq.scheduleUntil(seconds)` and
 * render (see `AudioEngine.renderOffline`).
 */

import { Sequencer, validateSong } from './Sequencer.js';
import { Synth, isOfflineContext } from './Synth.js';
import { SFX, SFX_NAMES } from './sfx.js';
import SONGS, { ALIASES } from './songs/index.js';

export const DEFAULT_VOLUMES = Object.freeze({ music: 0.7, sfx: 0.8 });
const UNLOCK_EVENTS = ['keydown', 'pointerdown', 'touchstart', 'mousedown', 'click'];

const clamp01 = (v) => Math.min(1, Math.max(0, Number(v) || 0));

function createAudioContext() {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) throw new Error('AudioEngine: WebAudio is not available');
  return new AC();
}

function setParam(param, value, now, ramp = 0.02) {
  try {
    if (typeof param.cancelAndHoldAtTime === 'function') param.cancelAndHoldAtTime(now);
    else { param.cancelScheduledValues(now); param.setValueAtTime(param.value, now); }
    param.linearRampToValueAtTime(value, now + ramp);
  } catch (_) {
    param.value = value;
  }
}

/** RMS of an AudioBuffer (all channels) between `from` and `to` seconds. */
export function bufferRms(buffer, from = 0, to = buffer.duration) {
  const sr = buffer.sampleRate;
  const a = Math.max(0, Math.floor(from * sr));
  const b = Math.min(buffer.length, Math.ceil(to * sr));
  if (b <= a) return 0;
  let sum = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const d = buffer.getChannelData(c);
    for (let i = a; i < b; i++) sum += d[i] * d[i];
  }
  return Math.sqrt(sum / ((b - a) * buffer.numberOfChannels));
}

/** Peak absolute sample of an AudioBuffer. */
export function bufferPeak(buffer) {
  let peak = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const d = buffer.getChannelData(c);
    for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > peak) peak = v; }
  }
  return peak;
}

export class AudioEngine {
  /**
   * @param {object} [o]
   * @param {BaseAudioContext} [o.context]   Phaser's `sound.context`; created (and gesture-unlocked) if omitted
   * @param {AudioNode} [o.destination]      Phaser's `sound.destination`; default context.destination
   * @param {object} [o.songs]               id → song map (default: src/audio/songs/index.js)
   * @param {object} [o.aliases]             alias → song id map (default: ALIASES from songs/index.js); aliases whose song is missing are skipped
   * @param {number} [o.music=0.7]           music bus gain
   * @param {number} [o.sfx=0.8]             sfx bus gain
   * @param {boolean} [o.limiter=true]       DynamicsCompressor safety limiter on the master
   * @param {boolean} [o.unlock=true]        when the engine owns the context, resume it on first key/pointer
   */
  constructor({ context = null, destination = null, songs = SONGS, aliases = ALIASES, music = DEFAULT_VOLUMES.music, sfx = DEFAULT_VOLUMES.sfx, limiter = true, unlock = true } = {}) {
    let ownsContext = false;
    if (!context) { context = createAudioContext(); ownsContext = true; }
    this.context = context;
    this.ownsContext = ownsContext;
    this.offline = isOfflineContext(context);
    this.destination = destination || context.destination;

    this.master = context.createGain();
    let tail = this.master;
    this.limiter = null;
    if (limiter && typeof context.createDynamicsCompressor === 'function') {
      const comp = context.createDynamicsCompressor();
      comp.threshold.value = -8;
      comp.knee.value = 6;
      comp.ratio.value = 6;
      comp.attack.value = 0.002;
      comp.release.value = 0.12;
      this.master.connect(comp);
      tail = comp;
      this.limiter = comp;
    }
    tail.connect(this.destination);
    this.musicBus = context.createGain();
    this.musicBus.connect(this.master);
    this.sfxBus = context.createGain();
    this.sfxBus.connect(this.master);
    this.synth = new Synth(context, this.sfxBus);

    this.songs = new Map();
    this.aliases = new Map();
    for (const song of Object.values(songs || {})) this.registerSong(song);
    for (const [alias, id] of Object.entries(aliases || {})) if (this.songs.has(id)) this.registerAlias(alias, id);

    this._volumes = { music: clamp01(music), sfx: clamp01(sfx) };
    this._muted = false;
    this._applyVolumes(0);
    this.current = null; // { id, seq }
    /** Called with the canonical id each time a song starts. */
    this.onMusic = null;
    /** How many voices the playing song has given up (setMusicThin). It carries over to the next song. */
    this._thin = 0;
    this._fading = new Set();
    this._unlock = null;
    this._warned = new Set();
    if (ownsContext && unlock) this.unlockOnGesture();
  }

  /** Build from a Phaser sound manager (`game.sound` / `scene.sound`); falls back to an own context. */
  static fromPhaser(sound, opts = {}) {
    const ctx = sound && sound.context;
    if (ctx && typeof ctx.createGain === 'function') {
      return new AudioEngine({ context: ctx, destination: sound.destination || ctx.destination, ...opts });
    }
    return new AudioEngine(opts);
  }

  // --- songs -----------------------------------------------------------------

  /** Validate and register a song object (§7). Throws with every problem listed. */
  registerSong(song) {
    const errs = validateSong(song);
    if (errs.length) throw new Error(`AudioEngine.registerSong(${song && song.id}): ${errs.join('; ')}`);
    this.songs.set(song.id, song);
    return song;
  }

  /** Make `alias` another name for registered song `id` (no copy; playMusic/hasSong resolve it). */
  registerAlias(alias, id) {
    if (!this.songs.has(id)) throw new Error(`AudioEngine.registerAlias(${alias}): unknown song "${id}"`);
    this.aliases.set(alias, id);
    return id;
  }

  /** Canonical song id for `id` (an alias resolves to its song; unknown ids come back unchanged). */
  resolveSongId(id) { return this.songs.has(id) ? id : (this.aliases.get(id) ?? id); }

  hasSong(id) { return this.songs.has(this.resolveSongId(id)); }
  get songIds() { return Array.from(this.songs.keys()); }
  get songAliases() { return Object.fromEntries(this.aliases); }
  get sfxNames() { return SFX_NAMES; }

  // --- music -----------------------------------------------------------------

  /** Id of the song that is playing (or fading in), else null. */
  get currentMusic() { return this.current ? this.current.id : null; }
  /** The live Sequencer (position, ticks) or null. */
  get sequencer() { return this.current ? this.current.seq : null; }

  /**
   * Play a registered song (or an alias of one), crossfading from whatever is playing.
   * Same song already playing → it carries on (at the new `volume`, if that changed) unless `restart`.
   * `playMusic(null)` = stopMusic.
   * @returns {Sequencer|null}
   */
  playMusic(id, { fade = 0.5, restart = false, volume = 1 } = {}) {
    if (id == null) { this.stopMusic({ fade }); return null; }
    id = this.resolveSongId(id);
    const song = this.songs.get(id);
    if (!song) { this._warn(`unknown song "${id}"`); return null; }
    const f = this.offline ? 0 : Math.max(0, fade);
    if (this.current && this.current.id === id && this.current.seq.isPlaying && !restart) {
      // The same song carries on; a map that wants it lower (or back up) only moves its volume.
      if (Math.abs((this.current.volume ?? 1) - volume) > 1e-3) {
        this.current.seq.setVolume(volume, { ramp: f });
        this.current.volume = volume;
      }
      return this.current.seq;
    }
    this._stopCurrent(f);
    // Whoever keeps the list of songs this machine has heard is told (engine/Settings.js noteHeard).
    if (typeof this.onMusic === 'function') { try { this.onMusic(id); } catch (_) { /* a listener never stops the music */ } }
    const seq = new Sequencer({ context: this.context, destination: this.musicBus, song, volume: f > 0 ? 0 : volume });
    seq.setMuted(this._thinned(song));
    const entry = { id, seq, volume };
    this.current = entry;
    seq.on('end', () => { if (this.current === entry) this.current = null; });
    seq.play();
    if (f > 0) seq.setVolume(volume, { ramp: f });
    return seq;
  }

  /** Register an edited song under the id it already has. If it is playing, it changes under the needle and does not stop. */
  updateSong(song) {
    this.registerSong(song);
    if (this.current && this.current.id === song.id && this.current.seq.isPlaying) this.current.seq.update(song);
    return song;
  }

  /** Fade out and stop the current song. */
  stopMusic({ fade = 0.5 } = {}) {
    this._stopCurrent(this.offline ? 0 : Math.max(0, fade));
    return this;
  }

  /** Every sound at once, music and effects, tails and all: the picture is gone and so is this (an `endCut` fight). */
  cutAll() {
    this._stopCurrent(0);
    for (const seq of [...this._fading]) { try { seq._finish(); } catch (_) { /* already gone */ } }
    this._fading.clear();
    this.synth.stopAll(this.context.currentTime, 0.004);
    return this;
  }

  _stopCurrent(fade) {
    const cur = this.current;
    if (!cur) return;
    this.current = null;
    this._fading.add(cur.seq);
    cur.seq.on('stop', () => this._fading.delete(cur.seq));
    cur.seq.stop({ fade });
  }

  /**
   * The playing song's own clock for the beat lamp and the timing judge (engine/battle/BeatClock.js):
   * `{ time, barDur, beatsPerBar, bpm, id }` in seconds, or null when nothing is playing. `time` is what the
   * listener is hearing now: the context's output latency is taken off when the browser reports one.
   */
  beatInfo() {
    const cur = this.current;
    if (!cur || !cur.seq || !cur.seq.isPlaying) return null;
    const seq = cur.seq;
    const c = seq.compiled;
    const ctx = this.context;
    if (!c || !ctx || !(c.stepDur > 0)) return null;
    const latency = Number.isFinite(ctx.outputLatency) ? ctx.outputLatency : 0;
    return {
      id: cur.id, bpm: c.bpm, time: ctx.currentTime - seq.startTime - latency,
      barDur: c.stepDur * c.stepsPerBar, beatsPerBar: Math.max(1, Math.round(c.stepsPerBar / c.stepsPerBeat)),
      accents: c.accents || null,
    };
  }

  /** Duck or restore the playing song without touching the music volume setting ({"music": {"volume": 0.3}}). */
  setMusicLevel(level = 1, { ramp = 0.3 } = {}) {
    if (this.current && this.current.seq) this.current.seq.setVolume(Math.max(0, level), { ramp: this.offline ? 0 : ramp });
    return this;
  }

  /**
   * Ringing ears: the music bus goes through a low-pass that opens back up over `seconds`, and a faint high tone
   * fades out over it. Sound effects are not muffled. The filter is in the graph only while the ears ring, so
   * nothing can stay muffled after it.
   */
  ring({ seconds = 2.5, hz = 5200, level = 0.03 } = {}) {
    const ctx = this.context;
    if (this.offline || typeof ctx.createBiquadFilter !== 'function' || typeof ctx.createOscillator !== 'function') return this;
    const now = ctx.currentTime;
    const open = Math.min(20000, (ctx.sampleRate || 44100) * 0.45);
    if (!this._muffle) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.Q.value = 0.5;
      f.frequency.value = open;
      f.connect(this.master);
      this._muffle = f;
    }
    this.musicBus.disconnect();
    this.musicBus.connect(this._muffle);
    const freq = this._muffle.frequency;
    freq.cancelScheduledValues(now);
    freq.setValueAtTime(450, now);
    freq.setValueAtTime(450, now + seconds * 0.35);
    freq.exponentialRampToValueAtTime(open, now + seconds);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = hz;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + seconds + 0.05);
    this._ringTone = osc;
    osc.onended = () => {
      try { g.disconnect(); } catch (_) { /* noop */ }
      if (this._ringTone !== osc) return; // a later ring has the filter now
      this._ringTone = null;
      this.musicBus.disconnect();
      this.musicBus.connect(this.master);
    };
    /** When the ears are clear again, on the context's clock. */
    this.ringingUntil = now + seconds;
    return this;
  }

  /** True while a ring is fading. */
  get isRinging() { return (this.ringingUntil || 0) > this.context.currentTime; }

  /** Pull the playing song out of tune by `cents`, over `ms` ({"music": {"bend": -50}}). It ends with the song. */
  bendMusic(cents = 0, { ms = 600 } = {}) {
    if (this.current && this.current.seq) this.current.seq.bend(cents, ms / 1000);
    return this;
  }

  /**
   * Music that follows the room. A song may list `thin: ['lead', 'bass', …]`: the voices it gives up, in order.
   * `setMusicThin(n)` mutes the first `n` of them in whatever is playing, and in the next song too, until it is set
   * back to 0. A song with no `thin` list plays whole.
   */
  setMusicThin(level = 0) {
    this._thin = Math.max(0, Math.floor(Number(level) || 0));
    if (this.current && this.current.seq) this.current.seq.setMuted(this._thinned(this.current.seq.song));
    return this;
  }

  get musicThin() { return this._thin; }

  /**
   * Leave named voices out of whatever is playing now, whatever the room has thinned (the duel in Chapter 8: a voice for
   * each part the band got right). It does not carry over to the next song.
   */
  setMusicMute(names = []) {
    if (this.current && this.current.seq) this.current.seq.setMuted([...new Set([...this._thinned(this.current.seq.song), ...(names || [])])]);
    return this;
  }

  _thinned(song) {
    return song && Array.isArray(song.thin) ? song.thin.slice(0, this._thin) : [];
  }

  /** True while any song is playing or still fading out. */
  get isMusicPlaying() { return !!this.current || this._fading.size > 0; }

  // --- sfx ---------------------------------------------------------------------

  /**
   * Play a named SFX (§7 list). Returns its approximate duration in seconds (0 if unknown).
   * @param {object} [o] { volume = 1, pitch = 1, delay = 0 (seconds) }
   */
  sfx(name, { volume = 1, pitch = 1, delay = 0 } = {}) {
    const recipe = SFX[name];
    if (!recipe) { this._warn(`unknown sfx "${name}"`); return 0; }
    const when = this.context.currentTime + Math.max(0, delay);
    return recipe(this.synth, { when, volume, pitch, dest: this.sfxBus });
  }

  // --- volume ----------------------------------------------------------------

  /** `setVolume({ music, sfx })` or `setVolume(music, sfx)`; omitted/null values are kept. Linear 0..1. */
  setVolume(music, sfx) {
    if (music && typeof music === 'object') ({ music, sfx } = music);
    if (music != null) this._volumes.music = clamp01(music);
    if (sfx != null) this._volumes.sfx = clamp01(sfx);
    this._applyVolumes();
    return this;
  }

  get volumes() { return { ...this._volumes }; }

  mute(on = true) {
    this._muted = !!on;
    this._applyVolumes();
    return this;
  }

  get isMuted() { return this._muted; }

  _applyVolumes(ramp = 0.02) {
    const now = this.context.currentTime;
    setParam(this.master.gain, this._muted ? 0 : 1, now, ramp);
    setParam(this.musicBus.gain, this._volumes.music, now, ramp);
    setParam(this.sfxBus.gain, this._volumes.sfx, now, ramp);
  }

  // --- context ---------------------------------------------------------------

  /** Resume a suspended context (call from a user gesture). Resolves with the context state. */
  resume() {
    const ctx = this.context;
    if (this.offline || typeof ctx.resume !== 'function') return Promise.resolve(ctx.state);
    if (ctx.state === 'running') return Promise.resolve('running');
    return ctx.resume().then(() => ctx.state, () => ctx.state);
  }

  /** Resume the context on the first key/pointer event on `target` (window by default). */
  unlockOnGesture(target = typeof window !== 'undefined' ? window : null) {
    if (!target || this.offline || this._unlock) return this;
    const handler = () => {
      this.resume().then((state) => { if (state === 'running') this._removeUnlock(); });
    };
    this._unlock = { target, handler };
    for (const e of UNLOCK_EVENTS) target.addEventListener(e, handler, { passive: true });
    return this;
  }

  _removeUnlock() {
    if (!this._unlock) return;
    const { target, handler } = this._unlock;
    for (const e of UNLOCK_EVENTS) target.removeEventListener(e, handler);
    this._unlock = null;
  }

  /**
   * Render music and/or one SFX through a full engine into an OfflineAudioContext. `thin` is the level the song is
   * rendered at (setMusicThin): how many of the voices it lists are left out.
   * @returns {Promise<{ buffer: AudioBuffer, rms: number, peak: number, engine: AudioEngine }>}
   */
  static async renderOffline({ music = null, sfx = null, seconds = 2, sampleRate = 44100, songs = SONGS, volumes = null, limiter = true, thin = 0 } = {}) {
    const OAC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
    if (!OAC) throw new Error('OfflineAudioContext is not available');
    const ctx = new OAC(1, Math.ceil(seconds * sampleRate), sampleRate);
    const engine = new AudioEngine({ context: ctx, destination: ctx.destination, songs, unlock: false, limiter });
    if (volumes) engine.setVolume(volumes);
    if (thin) engine.setMusicThin(thin);
    if (music) {
      const seq = engine.playMusic(music, { fade: 0 });
      if (!seq) throw new Error(`renderOffline: unknown song "${music}"`);
      seq.scheduleUntil(seconds);
    }
    if (sfx) {
      if (!SFX[sfx]) throw new Error(`renderOffline: unknown sfx "${sfx}"`);
      engine.sfx(sfx);
    }
    const buffer = await ctx.startRendering();
    return { buffer, rms: bufferRms(buffer), peak: bufferPeak(buffer), engine };
  }

  /** Stop everything, disconnect, and close the context if the engine created it. */
  destroy() {
    this._ringTone = null;
    this._stopCurrent(0);
    for (const seq of Array.from(this._fading)) seq.stop({ fade: 0 });
    this._fading.clear();
    this.synth.stopAll();
    this._removeUnlock();
    for (const n of [this.musicBus, this._muffle, this.sfxBus, this.master, this.limiter]) {
      if (n) { try { n.disconnect(); } catch (_) { /* noop */ } }
    }
    if (this.ownsContext && typeof this.context.close === 'function') this.context.close().catch(() => {});
  }

  _warn(msg) {
    if (this._warned.has(msg)) return;
    this._warned.add(msg);
    console.warn(`AudioEngine: ${msg}`);
  }
}

export { SFX_NAMES, SONGS, ALIASES };
export default AudioEngine;
