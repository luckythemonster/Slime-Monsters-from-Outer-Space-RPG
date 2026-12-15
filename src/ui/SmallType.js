// Small type (docs/chapters/CH03_DESIGN.md "UI and presentation"): one size down from the game's 8 px face. The
// potatoes whisper in it, PAGE's parentheses are set in it, and a script can set any line `small`.
// The glyphs are drawn in tools/sprites/font_small.txt, one 6x8 cell a character, white on nothing. They are
// registered here as a fixed-pitch bitmap font, so a line can be tinted any colour. When the sheet is missing the
// callers get ordinary type instead, so a line never waits on art.
import Phaser from 'phaser';
import { textStyle } from './theme.js';

export const SMALL_FONT = 'small';
export const SMALL_SHEET = 'font_small';
export const SMALL_W = 6;
export const SMALL_H = 8;
export const SMALL_LINE_H = 10;

/** The cells of the sheet, in order: ASCII 32 to 126, then the ellipsis. tests/data.test.mjs counts them. */
export const SMALL_CHARS = `${Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('')}…`;

const PLAIN = { '‘': "'", '’': "'", '“': '"', '”': '"', '–': '-', '—': '-', ' ': ' ' };

/** Text the sheet can draw: typographic quotes and dashes become plain ones, and anything else unknown a `?`. */
export function smallClean(text) {
  let out = '';
  for (const ch of String(text ?? '')) {
    if (ch === '\n' || SMALL_CHARS.includes(ch)) out += ch;
    else out += PLAIN[ch] ?? '?';
  }
  return out;
}

/** Register the bitmap font from the generated sheet. True when small type can be drawn. */
export function registerSmallType(scene) {
  const cache = scene.cache.bitmapFont;
  if (cache.exists(SMALL_FONT)) return true;
  if (!scene.textures.exists(SMALL_SHEET)) return false;
  const entry = Phaser.GameObjects.RetroFont.Parse(scene, {
    image: SMALL_SHEET,
    width: SMALL_W,
    height: SMALL_H,
    chars: SMALL_CHARS,
    charsPerRow: SMALL_CHARS.length,
    lineSpacing: SMALL_LINE_H - SMALL_H,
  });
  if (!entry) return false;
  cache.add(SMALL_FONT, entry);
  return true;
}

export function hasSmallType(scene) {
  return !!(scene && scene.cache && scene.cache.bitmapFont.exists(SMALL_FONT));
}

const tintOf = (color) => Phaser.Display.Color.HexStringToColor(color || '#ffffff').color;

/**
 * A line of small type with its top-left corner at x, y. `color` is a CSS '#rrggbb'. The object answers
 * setText, setPosition, setDepth and destroy like a Text does, and `setInk(color)` recolours it.
 */
export function smallText(scene, x, y, text = '', color = '#ffffff') {
  if (!hasSmallType(scene)) {
    const plain = scene.add.text(x, y, String(text ?? ''), textStyle(color));
    plain.setInk = (c) => plain.setColor(c);
    plain.isSmall = false;
    return plain;
  }
  const obj = scene.add.bitmapText(x, y, SMALL_FONT, smallClean(text));
  const set = obj.setText.bind(obj);
  obj.setText = (value) => set(smallClean(value));
  obj.setInk = (c) => obj.setTint(tintOf(c));
  obj.setInk(color);
  obj.isSmall = true;
  return obj;
}

/** The pitch a run of text is laid out on: small type when the sheet is there, the 8 px face when it is not. */
export function smallPitch(scene) {
  return hasSmallType(scene) ? SMALL_W : 8;
}
