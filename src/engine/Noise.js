// The SHHH meter on the field (docs/chapters/CH03_DESIGN.md "The SHHH meter"). Pure module: no Phaser.
//
// A map may carry a noise record. The word is the meter: loud things light its letters from the left, and every
// letter lit is a Shush.
//
//   "noise": {
//     "word": "SHHHHHHHHH",                 the meter; its length is how many letters there are to light
//     "decay": 2,                           letters put out at the end of a battle round (default 2)
//     "counter": "ch03_shushes",            the var a Shush counts up (optional)
//     "condition": "flags.ch03_listening",  no meter until this holds (optional)
//     "hold": { "at": 9, "condition": "…" } while this holds the word shows `at` letters and nothing moves them
//     "creak": ["floor_creak"],             tile names that light a letter when the player steps on one
//     "onShush": "ch03_shush",              a script to run after a Shush on the field (optional)
//     "thin": 3,                            the map's song loses a voice for every `thin` letters lit (optional)
//     "reset": 5,                           the letters still lit after the last one (default 0)
//     "text": "ANOMALY",                    what fills the screen when the word is full (default: the word)
//     "line": "ANOMALY REVIEWED.",          a line printed under it on the field (optional)
//     "colors": "signal"                    green, amber from the seventh, red at the last (default: white, then red)
//   }
//
// It is one meter on the field and in battle: a fight opens with the letters the map had lit and hands back what
// it has left (scenes/ExploreScene.js startBattle). The letters are in the save, under `vars.noise`, and they go
// out when the band walks onto a map that is not listening.
//
// An entity may be loud: `"noise": { "radius": 3, "every": 1000 }` lights a letter every `every` ms while the
// player is within `radius` tiles (the Squeaky Cart, the Shelver). `"creak": true` on an entity makes its tile
// a creaky board (the one Alibi's case cracked).
//
// Some things cost what they cost (CH05_DESIGN.md "The meter"): `"loud": n` on an option of a `choice`, on an entity
// with a script or on an exit lights `n` letters when it is used. The price is drawn beside it as lit pips.

/** The field's own numbers. Times are play time in milliseconds. */
export const FIELD = Object.freeze({
  /** Running lights a letter every this many tiles. */
  runTiles: 4,
  /** Standing or walking puts a letter out every this long. */
  quietMs: 2000,
  /** A loud entity's defaults. */
  nearTiles: 3,
  nearMs: 1000,
  /** A Shush: how long the room holds still, and how far she is heard. */
  freezeMs: 1200,
  chaseTiles: 8,
  /** How far a shushed enemy will follow. */
  chaseSight: 12,
});

/** The var the field's letters live in. */
export const NOISE_VAR = 'noise';

/**
 * A map's noise record, normalized, or null when the map has none or is not listening yet.
 * @param {object|null} mapDef @param {object} state GameState @param {(expr: string, state: object) => boolean} evaluate
 */
export function noiseRecord(mapDef, state, evaluate) {
  const n = mapDef && mapDef.noise;
  if (!n || typeof n !== 'object' || !n.word) return null;
  if (n.condition && !evaluate(n.condition, state)) return null;
  const word = String(n.word);
  const hold = n.hold && (!n.hold.condition || evaluate(n.hold.condition, state)) ? Math.max(0, Math.min(word.length, n.hold.at | 0)) : null;
  return {
    word, max: word.length, decay: n.decay ?? 2, counter: n.counter || null, hold,
    creak: Array.isArray(n.creak) ? n.creak : [], onShush: n.onShush || null, thin: n.thin > 0 ? n.thin : 0,
    reset: Math.max(0, Math.min(word.length - 1, n.reset | 0)), text: n.text ? String(n.text) : word, line: n.line ? String(n.line) : null,
    colors: n.colors === 'signal' ? 'signal' : null,
  };
}

/** The inks of a word: unlit, lit and the last letter. `signal` is a level meter's: green, amber, red. */
export const WORD_INK = Object.freeze({ dark: '#5c6068', lit: '#ffffff', last: '#ff5a5a', green: '#39ff8a', amber: '#e88830' });
/** The first letter of a `signal` word that is amber. */
export const SIGNAL_AMBER = 6;

/** The ink of letter `i` of `max` with `lit` letters on. */
export function letterInk(i, lit, max, colors = null) {
  if (i >= lit) return WORD_INK.dark;
  if (i === max - 1) return WORD_INK.last;
  if (colors === 'signal') return i >= SIGNAL_AMBER ? WORD_INK.amber : WORD_INK.green;
  return WORD_INK.lit;
}

/** The letters lit on the field right now. */
export function letters(state) {
  const v = state && state.vars ? Number(state.vars[NOISE_VAR]) : 0;
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

/** What the word shows: the held count while the room is holding it, else the letters lit. */
export function shown(state, rec) {
  if (!rec) return 0;
  return rec.hold !== null ? rec.hold : Math.min(rec.max, letters(state));
}

/**
 * Light (or, with a negative number, put out) letters. Returns `{ letters, delta, shush }`: `shush` is true when
 * this lit the last one. A held word does not move.
 */
export function addLetters(state, rec, n) {
  const before = letters(state);
  if (!rec || rec.hold !== null || !n) return { letters: before, delta: 0, shush: false };
  const after = Math.max(0, Math.min(rec.max, before + n));
  if (after) state.vars[NOISE_VAR] = after; else delete state.vars[NOISE_VAR];
  return { letters: after, delta: after - before, shush: after >= rec.max && before < rec.max };
}

/** Set the letters outright (a fight handing back what it has left; the debug hook). */
export function setLetters(state, n, max = 10) {
  const v = Math.max(0, Math.min(max, Math.floor(Number(n) || 0)));
  if (v) state.vars[NOISE_VAR] = v; else delete state.vars[NOISE_VAR];
  return v;
}

/** How many voices the map's song has lost: one for every `thin` letters lit. */
export function thinLevel(state, rec) {
  return rec && rec.thin ? Math.floor(shown(state, rec) / rec.thin) : 0;
}

/** Manhattan distance in tiles. */
export const tilesApart = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

/**
 * The counters between letters. One per Explore scene; `reset` on a map change. Nothing here touches the state:
 * each method returns how many letters to light or put out, and the scene hands that to `addLetters`.
 */
export class FieldMeter {
  constructor() { this.reset(); }

  reset() {
    this.runTiles = 0;
    this.quietMs = 0;
    /** entity id → ms inside its radius since its last letter */
    this.near = new Map();
  }

  /**
   * The player finished a step. `ran`: at a run. `creak`: onto a creaky board.
   * @returns {number} letters to light
   */
  step({ ran = false, creak = false } = {}) {
    let n = creak ? 1 : 0;
    if (ran) {
      this.quietMs = 0;
      this.runTiles += 1;
      if (this.runTiles >= FIELD.runTiles) { this.runTiles = 0; n += 1; }
    }
    return n;
  }

  /**
   * One frame of play time. `sources` are the loud entities in range, `[{ id, every }]`; `running` is true while
   * the player is mid-step at a run.
   * @returns {number} letters to light (positive) or put out (negative)
   */
  tick(deltaMs, { sources = [], running = false } = {}) {
    const dt = Math.max(0, Math.min(250, deltaMs));
    let n = 0;
    const live = new Set();
    for (const s of sources) {
      live.add(s.id);
      const every = s.every > 0 ? s.every : FIELD.nearMs;
      let t = (this.near.get(s.id) || 0) + dt;
      while (t >= every) { t -= every; n += 1; }
      this.near.set(s.id, t);
    }
    for (const id of [...this.near.keys()]) if (!live.has(id)) this.near.delete(id);
    if (running || sources.length) { this.quietMs = 0; return n; }
    this.quietMs += dt;
    if (this.quietMs >= FIELD.quietMs) { this.quietMs -= FIELD.quietMs; return n - 1; }
    return n;
  }
}
