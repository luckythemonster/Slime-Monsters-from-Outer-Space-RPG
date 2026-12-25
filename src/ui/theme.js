// Shared UI constants: pixel font, palette, text speeds, render depths and the key map.
// Everything in the UI layer is positioned on whole pixels (docs/ARCHITECTURE.md section 11).
import { services } from '../engine/services.js';

export const SCREEN_W = 256;
export const SCREEN_H = 224;

// Press Start 2P is a monospace pixel font: every glyph is exactly 8 px wide at 8 px.
export const FONT_FAMILY = '"Press Start 2P"';
export const FONT_SIZE = 8;
export const CHAR_W = 8;
export const LINE_H = 12;

export const COLORS = {
  text: '#ffffff',
  disabled: '#8c8ca0',
  caption: '#141018', // black text on Ryan's rigid captions and the tape/flyer cards
  moodPink: '#ff5fd2', // the flat window's inner rule (DESIGN.md "Window style")
  moodMagenta: '#ff1aa0', // from flags.luckyRageLocked on
  moodToon4: '#a050c0',
  moodTan: '#e8c890', // Bajonka's windows
  tip: '#e8c890', // onboarding: every tutorial and help line, Disc 1 (the TOON label's beige)
  // Named colours usable in dialogue markup: {color:pink}...{/color}
  pink: '#ff5fd2',
  green: '#39ff8a',
  yellow: '#ffe066',
  blue: '#6cb6ff',
  red: '#ff5a5a',
  orange: '#ffa040',
  purple: '#c080ff',
  beige: '#e8c890',
  gray: '#8c8ca0',
  grey: '#8c8ca0',
  white: '#ffffff',
  black: '#101018',
};

// Typewriter delay per character in ms, keyed by {speed:...} markup value.
export const SPEED_MS = { normal: 30, fast: 15, slow: 60, instant: 0 };

// Render depths inside UIScene (its own display list, so these only order UI objects).
// The fade overlay sits BELOW the windows so captions / narrator text can be shown over a
// faded-out world; the flash overlay sits above everything.
export const DEPTH = {
  FADE: 900,
  WINDOW: 1000,
  DIALOGUE: 1010,
  MENU: 1020,
  TOAST: 1030,
  CAPTION: 1040,
  FLASH: 1100,
};

// Physical key (KeyboardEvent.code) -> logical UI action.
export const KEY_ACTIONS = {
  KeyZ: 'confirm', Enter: 'confirm', Space: 'confirm',
  KeyX: 'cancel', Backspace: 'cancel', Escape: 'cancel',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

/** What a menu opened with `sides` resolves with when left or right is pressed (ui/ListMenu.js). */
export const SIDE = { LEFT: -2, RIGHT: -3 };

/** Phaser Text style for the pixel font. */
export function textStyle(color = COLORS.text, extra = {}) {
  return { fontFamily: FONT_FAMILY, fontSize: `${FONT_SIZE}px`, color, resolution: 1, ...extra };
}

/**
 * How long a line of notification text stays up: `base` ms for a short line, more for a long one so it can
 * be read (about 20 characters a second), never past 4 s.
 */
export function readMs(text, base = 1200) {
  return Math.min(4000, Math.max(base, 300 + 50 * String(text ?? '').length));
}

/**
 * Word-wrap plain text to `cols` monospace columns, at most `maxLines` lines (the rest is dropped; a
 * single word longer than a line is cut). Explicit '\n' always breaks. Used by toasts and menu hints.
 * @returns {string[]}
 */
export function wrapWords(text, cols, maxLines = Infinity) {
  const lines = [];
  for (const para of String(text ?? '').split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      if (!word) continue;
      if (!line) line = word.slice(0, cols);
      else if (line.length + 1 + word.length <= cols) line += ` ${word}`;
      else { lines.push(line); line = word.slice(0, cols); }
    }
    lines.push(line);
  }
  return (lines.length ? lines : ['']).slice(0, maxLines);
}

/** Resolve a markup colour name or '#rrggbb' to a CSS colour; null/unknown -> fallback. */
export function resolveColor(name, fallback = COLORS.text) {
  if (!name) return fallback;
  const key = String(name).trim().toLowerCase();
  if (COLORS[key]) return COLORS[key];
  if (/^#[0-9a-f]{6}$/i.test(key)) return key;
  if (/^[0-9a-f]{6}$/i.test(key)) return `#${key}`;
  return fallback;
}

/** Play a named SFX through the audio service if one is registered; never throws. */
export function sfx(name, opts) {
  try {
    if (opts) services.audio?.sfx?.(name, opts);
    else services.audio?.sfx?.(name);
  } catch {
    // Audio problems must never break the UI.
  }
}

const NOTE_INDEX = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/**
 * Pitch ratio of a note name ("A3", "G#5") relative to a base note (the `text_blip` recipe sits at
 * C6). Numbers pass through as ratios; anything unparseable is 1.
 */
export function noteRatio(note, base = 'C6') {
  if (typeof note === 'number') return note > 0 ? note : 1;
  const midi = (n) => {
    const m = /^([A-Ga-g])([#b]?)(-?\d)$/.exec(String(n).trim());
    if (!m) return null;
    let semi = NOTE_INDEX[m[1].toUpperCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    return (Number(m[3]) + 1) * 12 + semi;
  };
  const a = midi(note), b = midi(base);
  if (a === null || b === null) return 1;
  return Math.pow(2, (a - b) / 12);
}

/** Current mood colour for the flat window's inner rule (null = leave the atlas art alone). */
export function moodColor() {
  const flags = services.state?.flags;
  if (!flags) return null;
  if (flags.toon4) return COLORS.moodToon4;
  if (flags.luckyRageLocked) return COLORS.moodMagenta;
  return null;
}

/** True while SECOND TELL is on in Options: every cue that is only a color gets a mark as well. */
export function secondTell() { return !!(services.settings && services.settings.tell); }

/**
 * The second tell of the mood ring: how the rule is broken up, `[on, off]` in pixels, or null for a whole line.
 * Rage is dashes. Toon 4 is dots. The beige of a tip is not a mood and stays whole.
 */
export function moodPattern(color = moodColor()) {
  if (!secondTell()) return null;
  if (color === COLORS.moodMagenta) return [4, 2];
  if (color === COLORS.moodToon4) return [1, 1];
  return null;
}

/** The most columns the name plate has before it meets the meter. */
export const PLATE_COLS = 15;
/** A name too long for the plate gives up its first word before its last one (K. BREEZESTEIN). */
export function plateName(name, cols = PLATE_COLS) {
  const full = String(name);
  if (full.length <= cols || !full.includes(' ')) return full.slice(0, cols);
  return `${full[0]}. ${full.split(' ').slice(1).join(' ')}`.slice(0, cols);
}
