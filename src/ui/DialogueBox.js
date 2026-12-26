// Dialogue box (docs/ARCHITECTURE.md section 12.2 geometry + DESIGN.md "UI & presentation"):
//   window x 8..248, y 160..216 (y 28..84 when the lower one would cover the speaker, `place: 'top'`); 3 lines of 8 px text on a 12 px line height; 28 chars per line
//   (23 with a 32x32 portrait at the left); name tag mini-window above the top-left corner;
//   typewriter at 30 ms/char (fast 15, slow 60, instant 0) driven by scene.time;
//   markup: \n, {pause:300}, {speed:fast|slow|instant}, {color:pink}...{/color}, {shake}...{/shake},
//   {var:name} (expanded before wrapping, DESIGN E6).
// Styles (`style` in debugState):
//   'window'  the flat zine window; narrator = no tag; the inner rule turns magenta from luckyRageLocked
//   'ff'      Dad's FF blue-gradient window (`window: "ff"` on the speaker, or who === 'dad'):
//             name tag VANGUARD INTERCOM; `collapse: true` squashes it 56 → 0 px in 4 frames with
//             `squelch` once the last page has been read (E10)
//   'caption' Ryan's inverted square box at x 8..152 from y 28, up to 3 lines of 16 chars, INSTANT text
//             with one `caption_tick`; `shake: true` jitters the whole box 1 px for its duration (E11).
//             `window: "subtitle"` is the same box in the lower third, 24 characters wide (Pete, Chapter 5)
//   'tip'     onboarding (`window: "tip"`): the flat window with a beige inner rule and beige text,
//             no name tag, no portrait, no blips. Every tutorial and help line in Disc 1 uses it
//             (docs/STORY_BIBLE.md, "Lucky and the fourth wall", "Onboarding")
//   'whisper' the potatoes' balloon (`window: "whisper"`, Chapter 3): pale green with a jagged edge, cut to fit
//             its line, in small type, with no name tag and no portrait. It sits at the bottom of the screen, or
//             over the head of whoever `at` names. `shake: true` jitters the text 1 px: thirteen voices at once
// Small type (`small: true` on the say or on the speaker): the same windows, set one size down. PAGE's parentheses
// and a whole room whispering "Woo." in the caption window (docs/chapters/CH03_DESIGN.md "UI and presentation").
import Phaser from 'phaser';
import Window, { WHISPER } from './Window.js';
import { services } from '../engine/services.js';
import { expandVars } from '../engine/TextVars.js';
import { PARAMS, scaleMs } from '../config.js';
import { CHAR_W, LINE_H, COLORS, SPEED_MS, DEPTH, SCREEN_W, SCREEN_H, textStyle, resolveColor, sfx, noteRatio, moodColor, moodPattern } from './theme.js';
import { UI_KEY, PORTRAIT_KEY, hasPortrait } from './atlas.js';
import { smallText, hasSmallType, SMALL_W, SMALL_LINE_H } from './SmallType.js';

/** Typewriter delay per character: the TEXT SPEED setting (Options), 30 ms when there is none. */
const baseDelay = () => SPEED_MS[(services.settings && services.settings.text) || 'normal'] ?? SPEED_MS.normal;

export const BOX = { x: 8, y: 160, w: 240, h: 56 };
/** The box at the top of the screen, name tag and all under y 8: for a line whose speaker the lower one would cover. */
export const BOX_TOP_Y = 28;
const PAD = 8;
export const LINES_PER_PAGE = 3;
export const COLS = 28;
export const COLS_PORTRAIT = 23;
const TEXT_X = BOX.x + PAD; // 16
const TEXT_X_PORTRAIT = TEXT_X + 40; // 56: text shifts right 40 px when a portrait is shown
const TEXT_DY = PAD + 2; // first text line; glyph tops land on the 12 px grid
const PORTRAIT = { x: TEXT_X, dy: 12, w: 32, h: 32 };
const ARROW = { x: BOX.x + BOX.w - 16, dy: BOX.h - 10 };
const TAG = { x: BOX.x, h: 20, pad: PAD };
/** Ryan's caption window (DESIGN.md E11): x 8..152, from y 28, up to 3 lines of 16 chars, cut to the lines it has. */
export const CAPTION_BOX = { x: 8, y: 28, w: 144, h: 28, cols: 16, lines: 3, textX: 16, textY: 34, lineH: 10, fit: true };
/** A subtitle: the caption window, wide and in the lower third. Somebody said it in a language the player reads. */
export const SUBTITLE_BOX = { x: 24, y: 184, w: 208, h: 26, cols: 24, lines: 2, textX: 32, textY: 188, lineH: 10 };
/**
 * The potatoes' balloon: at most 3 lines of 26 small characters, 8 px of green left and right of the text and
 * 6 px above and below, never narrower than 44 px, 4 px clear of the screen edge. With nobody to stand over,
 * its bottom edge is at y 212.
 */
export const WHISPER_BOX = { cols: 26, lines: 3, padX: 8, padY: 6, minW: 44, bottom: 212, margin: 4, gap: 3 };
const AUTO_ADVANCE_MS = 60;
/** How long a live box holds a finished page: this long, or this much a character. */
const LIVE_HOLD_MS = 1200;
const LIVE_CHAR_MS = 40;
const BLINK_MS = 260;
const SHAKE_MS = 50;
const COLLAPSE_HOLD_MS = 350;
const BOX_SHAKE_MS = 33; // whole-box jitter period (every other frame)

// ---------------------------------------------------------------------------------------------
// Markup -> wrapped pages (pure functions, exported for tests)
// ---------------------------------------------------------------------------------------------

/**
 * Parse dialogue markup into a flat item list.
 * Items: { ch, color, shake } for characters, { pause: ms } and { speed: name } for controls.
 */
export function parseMarkup(text) {
  const src = String(text ?? '').replace(/\\n/g, '\n');
  const items = [];
  let color = null;
  let shake = false;
  const re = /\{(\/?)([a-zA-Z]+)(?::([^}]*))?\}/g;
  let last = 0;
  let m;
  const pushText = (s) => {
    for (const ch of s) items.push({ ch, color, shake });
  };
  while ((m = re.exec(src))) {
    pushText(src.slice(last, m.index));
    last = re.lastIndex;
    const close = m[1] === '/';
    const tag = m[2].toLowerCase();
    const arg = m[3];
    if (tag === 'color' || tag === 'colour') color = close ? null : (arg || null);
    else if (tag === 'shake') shake = !close;
    else if (tag === 'pause') items.push({ pause: Math.max(0, parseInt(arg, 10) || 0) });
    else if (tag === 'speed') items.push({ speed: String(arg || 'normal').toLowerCase() });
    else pushText(m[0]); // unknown tag: show it literally
  }
  pushText(src.slice(last));
  return items;
}

/**
 * Word-wrap parsed items to `maxCols` monospace columns. Words are never split unless a single
 * word is longer than a line. Explicit '\n' always breaks. Returns an array of lines (item arrays);
 * control items travel with the word that follows them.
 */
export function wrapItems(items, maxCols) {
  const lines = [[]];
  let col = 0;
  let word = [];
  let wordLen = 0;
  const line = () => lines[lines.length - 1];
  const newLine = () => {
    lines.push([]);
    col = 0;
  };
  const flush = () => {
    if (wordLen > 0 && col > 0 && col + wordLen > maxCols) newLine();
    for (const it of word) {
      if (it.ch === undefined) {
        line().push(it);
      } else {
        if (col >= maxCols) newLine(); // only for words longer than a whole line
        line().push(it);
        col++;
      }
    }
    word = [];
    wordLen = 0;
  };
  for (const it of items) {
    if (it.ch === undefined) {
      word.push(it);
    } else if (it.ch === '\n') {
      flush();
      newLine();
    } else if (it.ch === ' ') {
      flush();
      if (col > 0 && col < maxCols) {
        line().push(it);
        col++;
      }
    } else {
      word.push(it);
      wordLen++;
    }
  }
  flush();
  return lines;
}

/** Split lines into pages of `perPage` lines. Always returns at least one page. */
export function paginate(lines, perPage = LINES_PER_PAGE) {
  const pages = [];
  for (let i = 0; i < lines.length; i += perPage) pages.push(lines.slice(i, i + perPage));
  if (pages.length === 0) pages.push([[]]);
  return pages;
}

const SENTENCE_END = /[.?!\u2026]/;
const CLAUSE_END = /[,;:\u2013\u2014]/;
const CLOSER = /["'\u2019\u201d\])]/;
/** Fewest characters worth a page of their own. */
const MIN_PAGE_CHARS = 14;

/** How a page reads when it stops before the space at `i`: 2 after a sentence, 1 after a clause, 0 mid-phrase. */
function breakRank(items, i) {
  if (items[i].ch === '\n') return 2;
  for (let k = i - 1; k >= 0; k--) {
    const ch = items[k].ch;
    if (ch === undefined || CLOSER.test(ch)) continue;
    return SENTENCE_END.test(ch) ? 2 : CLAUSE_END.test(ch) ? 1 : 0;
  }
  return 0;
}

/**
 * Pages that end where a voice would: after a sentence if one ends on the page, else after a clause, and never with a
 * word or two left over for the last page. It never takes more pages than filling every line would.
 */
export function paginateItems(items, maxCols, perPage = LINES_PER_PAGE) {
  const lines = wrapItems(items, maxCols);
  const total = Math.ceil(lines.length / perPage);
  if (total <= 1) return paginate(lines, perPage);
  const chars = items.filter((it) => it.ch !== undefined).length;
  let best = null;
  let seen = 0;
  for (let i = 0; i < items.length; i++) {
    const ch = items[i].ch;
    if (ch === undefined) continue;
    seen++;
    if ((ch !== ' ' && ch !== '\n') || seen === chars) continue;
    if (wrapItems(items.slice(0, i), maxCols).length > perPage) break;
    const rest = items.slice(i + 1);
    if (Math.ceil(wrapItems(rest, maxCols).length / perPage) > total - 1) continue;
    const small = Math.min(seen, chars - seen);
    const score = breakRank(items, i) * 40 - (small < MIN_PAGE_CHARS ? 60 : 0) - Math.abs(seen - chars / total) / 4;
    if (!best || score > best.score) best = { score, i, rest };
  }
  if (!best) return paginate(lines, perPage);
  return [wrapItems(items.slice(0, best.i), maxCols), ...paginateItems(best.rest, maxCols, perPage)];
}

/** Full pipeline: markup string -> pages for the given column width. */
export function layoutText(text, maxCols, perPage = LINES_PER_PAGE) {
  return paginateItems(parseMarkup(text), maxCols, perPage);
}

/** Speaker entry from the registry (characters.json + npcs/*.json) when the caller gave none. */
/** The word face (Sticky): the NOISE words' yellow, on their dark red edge. */
const WORD_FACE = { ink: '#f8d820', edge: '#6c2828' };

function speakerDef(who) {
  if (!who) return null;
  const data = services.data;
  if (data && data.speakers && data.speakers[who]) return data.speakers[who];
  const chars = services.state?.data?.characters?.characters;
  return (chars && chars[who]) || null;
}

function resolveName(who, name) {
  if (name) return String(name);
  if (!who || who === 'narrator' || who === 'ryan_caption') return '';
  const def = speakerDef(who);
  if (def && def.name) return String(def.name);
  return String(who).toUpperCase();
}

/**
 * The frame laid over a speaker's portrait by what they wear (E3-21): a worn piece's `portraitStrip` names a
 * frame for each member it covers. Null when nothing applies. Only the speaker's own portrait gets it.
 */
export function portraitStripFor(who) {
  return wornPortraitKey(who, 'portraitStrip');
}

/** A worn piece's whole-portrait swap (`portraitAs`, Lucky's `lucky_collar`), or null. */
export function portraitAsFor(who) {
  return wornPortraitKey(who, 'portraitAs');
}

function wornPortraitKey(who, key) {
  const state = services.state;
  const party = state?.party;
  const m = party && who && typeof party.get === 'function' ? party.get(who) : null;
  if (!m || !m.equip) return null;
  const table = party.equipment || state?.data?.equipment || {};
  for (const id of Object.values(m.equip)) {
    const map = id && table[id] && table[id][key];
    if (map && map[who]) return String(map[who]);
  }
  return null;
}

function resolvePortraitId(who, portrait) {
  if (portrait) return String(portrait);
  if (!who || who === 'narrator' || who === 'ryan_caption') return null;
  const def = speakerDef(who);
  return def?.portrait ? String(def.portrait) : String(who);
}

/** Which window family a say uses. */
export function resolveStyle(who, window) {
  if (window === 'caption' || window === 'subtitle' || who === 'ryan_caption') return 'caption';
  if (window === 'tip') return 'tip';
  if (window === 'whisper') return 'whisper';
  if (window === 'ff' || who === 'dad') return 'ff';
  if (window === 'flat' || window === 'window') return 'window';
  const def = speakerDef(who);
  if (def && def.window === 'ff') return 'ff';
  if (def && (def.window === 'caption' || def.window === 'subtitle')) return 'caption';
  if (def && def.window === 'whisper') return 'whisper';
  return 'window';
}

/** How many characters the widest line of any page holds, and how many lines the tallest page has. */
export function pageExtent(pages) {
  let cols = 0, lines = 0;
  for (const page of pages) {
    lines = Math.max(lines, page.length);
    for (const line of page) cols = Math.max(cols, line.filter((it) => it.ch !== undefined).length);
  }
  return { cols, lines: Math.max(1, lines) };
}

/**
 * Where a whisper balloon of `cols` x `lines` characters goes. `at` is the top-centre of whoever is speaking, in
 * screen pixels ({ x, y }); the balloon stands over it, and under it when there is no room above. With no `at`
 * it is centred at the bottom of the screen.
 */
export function whisperGeometry(cols, lines, at = null, pitch = SMALL_W) {
  const B = WHISPER_BOX;
  const w = Math.max(B.minW, cols * pitch + B.padX * 2);
  const h = lines * SMALL_LINE_H - 2 + B.padY * 2;
  let x = Math.round(((at ? at.x * 2 : SCREEN_W) - w) / 2);
  x = Math.max(B.margin, Math.min(SCREEN_W - B.margin - w, x));
  let y = B.bottom - h;
  if (at) {
    y = Math.round(at.y) - B.gap - h;
    if (y < B.margin) y = Math.round(at.y + (at.h || 24)) + B.gap;
    y = Math.max(B.margin, Math.min(SCREEN_H - B.margin - h, y));
  }
  return { x, y, w, h, textX: x + B.padX, textY: y + B.padY, lineH: SMALL_LINE_H };
}

// ---------------------------------------------------------------------------------------------

export default class DialogueBox {
  /** @param {import('../scenes/UIScene.js').default} ui */
  constructor(ui) {
    this.ui = ui;
    this.state = 'idle'; // idle | opening | typing | complete | closing | closed
    this.pages = [];
    this.pageIndex = 0;
    this.depth = DEPTH.DIALOGUE;
    this.style = 'window';
    this.textColor = COLORS.text;
    this.win = null;
    this.tagWin = null;
    this.tagText = null;
    this.portrait = null;
    this.portraitStrip = null;
    this.stripId = null;
    this.arrow = null;
    this.moodRing = [];
    this.runs = [];
    this.steps = [];
    this.stepIndex = 0;
    this.delay = baseDelay();
    this.blips = 0;
    this.blipPitch = 1;
    this.collapse = false;
    this.shakeBox = false;
    this.shakeText = false;
    this.small = false;
    this.charW = CHAR_W;
    this.geo = null;
    this._timer = null;
    this._blink = null;
    this._shaker = null;
    this._boxShaker = null;
    this._auto = null;
    this._collapseTimer = null;
    this._resolve = null;
    this._skipping = false;
  }

  /**
   * Show the box; resolves when the last page is dismissed.
   * @param {{text?: string, who?: string, portrait?: string, name?: string, window?: string, blip?: string|number, collapse?: boolean, shake?: boolean, small?: boolean, at?: {x: number, y: number, h?: number}, place?: 'top'|'bottom'}} opts
   */
  show({ text = '', who = null, portrait = null, name = null, window = null, blip = null, collapse = false, shake = false, small = false, at = null, live = false, place = 'bottom' } = {}) {
    return new Promise((resolve) => {
      this._resolve = resolve;
      this.style = resolveStyle(who, window);
      this.who = who;
      this.live = !!live; // UIScene.live: it turns its own pages and closes itself
      const caption = this.style === 'caption';
      const tip = this.style === 'tip';
      const whisper = this.style === 'whisper';
      const bare = caption || tip || whisper;
      this.textColor = caption ? COLORS.caption : tip ? COLORS.tip : whisper ? WHISPER.ink : COLORS.text;
      this.name = bare ? '' : resolveName(who, name);
      const pid = bare ? null : resolvePortraitId(who, portrait);
      // A say names its speaker's default portrait when it names none (EventRunner); only a face it chose is left alone.
      const own = !portrait || String(portrait) === String(speakerDef(who)?.portrait || who);
      const swap = pid && own ? portraitAsFor(who) : null;
      this.portraitId = swap && hasPortrait(this.ui.textures, swap) ? swap : hasPortrait(this.ui.textures, pid) ? pid : null;
      // A named portrait (a say's own `portrait`) is drawn as asked; the strip only covers the speaker's default face.
      this.stripId = this.portraitId && own ? portraitStripFor(who) : null;
      this.collapse = !!collapse && !caption && !whisper;
      this.shakeBox = !!shake && caption;
      this.shakeText = !!shake && whisper;
      const def = speakerDef(who);
      // Sticky speaks in the word face: the comic's sound-effect lettering, yellow on a dark edge, no portrait.
      this.wordFace = !bare && !!(def && def.face === 'word');
      if (this.wordFace) { this.textColor = WORD_FACE.ink; this.portraitId = null; }
      // Small type needs its sheet. Without it the line is set in the ordinary face and wraps to that.
      this.small = (whisper || !!small || !!(def && def.small)) && hasSmallType(this.ui);
      this.charW = this.small ? SMALL_W : CHAR_W;
      this.blipPitch = noteRatio(blip ?? (def && def.blip) ?? 1);
      this.silent = bare || who === 'narrator' || !who;
      const body = expandVars(text, services.state);
      if (caption) {
        const box = window === 'subtitle' || (!window && def && def.window === 'subtitle') ? SUBTITLE_BOX : CAPTION_BOX;
        this.geo = { ...box };
        this.cols = this.small ? Math.floor((box.w - 16) / SMALL_W) : box.cols;
        this.textX = box.textX;
        this.pages = layoutText(body, this.cols, box.lines);
        if (box.fit) this.geo.h = pageExtent(this.pages).lines * box.lineH + 10;
      } else if (whisper) {
        // A balloon is cut to its text: lay the text out first, then measure it.
        this.cols = this.small ? WHISPER_BOX.cols : Math.floor((WHISPER_BOX.cols * SMALL_W) / CHAR_W);
        this.pages = layoutText(body, this.cols, WHISPER_BOX.lines);
        const extent = pageExtent(this.pages);
        this.geo = whisperGeometry(extent.cols, extent.lines, at, this.charW);
        this.textX = this.geo.textX;
      } else {
        const y = place === 'top' ? BOX_TOP_Y : BOX.y;
        this.atTop = place === 'top';
        if (this.atTop && this.ui._toast) this.ui._toast.dodge(); // a notice already up there makes room
        this.geo = { ...BOX, y, textY: y + TEXT_DY, lineH: LINE_H };
        const textW = BOX.w - PAD * 2 - (this.portraitId ? 40 : 0);
        this.cols = this.small ? Math.floor(textW / SMALL_W) : this.portraitId ? COLS_PORTRAIT : COLS;
        this.textX = this.portraitId ? TEXT_X_PORTRAIT : TEXT_X;
        this.pages = layoutText(body, this.cols, LINES_PER_PAGE);
      }
      this.pageIndex = 0;
      this.state = 'opening';
      this._open();
    });
  }

  async _open() {
    const ui = this.ui;
    const instant = ui.textInstant;
    const g = this.geo;
    if (this.style === 'caption') {
      this.win = new Window(ui, g.x, g.y, g.w, g.h, { depth: this.depth, prefix: 'capwin' });
      await this.win.open(true);
      if (this.state !== 'opening') return;
      sfx('caption_tick');
    } else if (this.style === 'whisper') {
      this.win = new Window(ui, g.x, g.y, g.w, g.h, { depth: this.depth, prefix: 'whisperwin' });
      await this.win.open(instant);
      if (this.state !== 'opening') return;
      sfx('whisper');
    } else {
      const prefix = this.style === 'ff' ? 'ffwin' : 'win';
      this.win = new Window(ui, g.x, g.y, g.w, g.h, { depth: this.depth, prefix });
      await this.win.open(instant);
      if (this.state !== 'opening') return; // closed while unfolding
      if (this.style === 'window') this._drawMoodRing();
      else if (this.style === 'tip') this._drawMoodRing(COLORS.tip);
      if (this.name) {
        const w = this.name.length * CHAR_W + TAG.pad * 2;
        this.tagWin = new Window(ui, TAG.x, g.y - TAG.h, w, TAG.h, { depth: this.depth + 1, prefix });
        await this.tagWin.open(true);
        this.tagText = ui.add.text(TAG.x + TAG.pad, g.y - TAG.h + 6, this.name, textStyle(COLORS.text)).setDepth(this.depth + 2);
      }
      if (this.portraitId) {
        this.portrait = ui.add.image(PORTRAIT.x, g.y + PORTRAIT.dy, PORTRAIT_KEY, this.portraitId).setOrigin(0, 0).setDepth(this.depth + 2);
        // The collar strip (E3-21): a frame over the bottom rows while the turtleneck is on. Until the frame is drawn,
        // a black band six rows tall stands in.
        const strip = this.stripId;
        if (strip && hasPortrait(ui.textures, strip)) {
          this.portraitStrip = ui.add.image(PORTRAIT.x, g.y + PORTRAIT.dy, PORTRAIT_KEY, strip).setOrigin(0, 0).setDepth(this.depth + 3);
        } else if (strip) {
          this.portraitStrip = ui.add.rectangle(PORTRAIT.x, g.y + PORTRAIT.dy + PORTRAIT.h - 6, PORTRAIT.w, 6, 0x101010).setOrigin(0, 0).setDepth(this.depth + 3);
        }
      }
    }
    // The caption box and the balloon have no spare column, so their "more" arrow hangs just under the right corner.
    const hung = this.style === 'caption' || this.style === 'whisper';
    const ax = hung ? g.x + g.w - 12 : ARROW.x;
    const ay = hung ? g.y + g.h + 1 : g.y + ARROW.dy;
    this.arrow = ui.add.image(ax, ay, UI_KEY, 'arrow_more').setOrigin(0, 0).setDepth(this.depth + 3).setVisible(false);
    if (this.shakeBox) this._startBoxShaker();
    this._typePage(0);
  }

  /**
   * 1 px mood-coloured ring inset 3 px inside the flat frame (only when the mood is not the default
   * pink). The tip style passes its beige here instead of the mood.
   */
  _drawMoodRing(color = moodColor()) {
    if (!color) return;
    const g = this.geo;
    const c = Phaser.Display.Color.HexStringToColor(color).color;
    const ui = this.ui;
    const d = this.depth + 1;
    // SECOND TELL: the mood is in the rule's pattern as well as its color (dashes for rage, dots for Toon 4).
    const pattern = moodPattern(color);
    if (pattern) {
      const [on, off] = pattern;
      const gfx = ui.add.graphics().setDepth(d);
      gfx.fillStyle(c, 1);
      for (let x = 3; x < g.w - 3; x += on + off) {
        const w = Math.min(on, g.w - 3 - x);
        gfx.fillRect(g.x + x, g.y + 3, w, 1);
        gfx.fillRect(g.x + x, g.y + g.h - 4, w, 1);
      }
      for (let y = 3; y < g.h - 3; y += on + off) {
        const h = Math.min(on, g.h - 3 - y);
        gfx.fillRect(g.x + 3, g.y + y, 1, h);
        gfx.fillRect(g.x + g.w - 4, g.y + y, 1, h);
      }
      this.moodRing = [gfx];
      this.moodPattern = pattern;
      return;
    }
    this.moodPattern = null;
    this.moodRing = [
      ui.add.rectangle(g.x + 3, g.y + 3, g.w - 6, 1, c, 1).setOrigin(0, 0).setDepth(d),
      ui.add.rectangle(g.x + 3, g.y + g.h - 4, g.w - 6, 1, c, 1).setOrigin(0, 0).setDepth(d),
      ui.add.rectangle(g.x + 3, g.y + 3, 1, g.h - 6, c, 1).setOrigin(0, 0).setDepth(d),
      ui.add.rectangle(g.x + g.w - 4, g.y + 3, 1, g.h - 6, c, 1).setOrigin(0, 0).setDepth(d),
    ];
  }

  // --- typing -------------------------------------------------------------------------------

  _clearPage() {
    for (const r of this.runs) r.obj?.destroy();
    this.runs = [];
    this.steps = [];
    this.stepIndex = 0;
    this._stopTimer();
    this._stopShaker();
    this._hideArrow();
  }

  _typePage(index) {
    this._clearPage();
    this.pageIndex = index;
    const page = this.pages[index] || [[]];
    const ui = this.ui;
    const runs = [];
    const steps = [];
    page.forEach((lineItems, li) => {
      let cur = null;
      let col = 0;
      for (const it of lineItems) {
        if (it.ch === undefined) {
          steps.push(it);
          continue;
        }
        const shake = !!it.shake || this.shakeText;
        if (!cur || cur.color !== it.color || cur.shake !== shake) {
          cur = { col, line: li, color: it.color, shake, text: '', obj: null };
          runs.push(cur);
        }
        steps.push({ run: cur, ch: it.ch });
        col++;
      }
    });
    for (const r of runs) {
      r.x = this.textX + r.col * this.charW;
      r.y = this.geo.textY + r.line * this.geo.lineH;
      const color = resolveColor(r.color, this.textColor);
      r.obj = (this.small ? smallText(ui, r.x, r.y, '', color) : ui.add.text(r.x, r.y, '', textStyle(color))).setDepth(this.depth + 2);
      if (this.wordFace && r.obj.setShadow) r.obj.setShadow(1, 1, WORD_FACE.edge, 0, false, true);
    }
    this.runs = runs;
    this.steps = steps;
    this.stepIndex = 0;
    this.delay = baseDelay();
    this.blips = 0;
    this._skipping = this.style === 'caption'; // Ryan's captions never type
    this.state = 'typing';
    if (runs.some((r) => r.shake)) this._startShaker();
    this._pump();
  }

  /** Reveal steps until a delay is needed (or the page is done). */
  _pump() {
    this._timer = null;
    const ui = this.ui;
    const instant = ui.textInstant || this._skipping;
    while (this.state === 'typing') {
      const st = this.steps[this.stepIndex];
      if (!st) {
        this._completePage();
        return;
      }
      this.stepIndex++;
      if (st.speed !== undefined) {
        this.delay = st.speed === 'normal' ? baseDelay() : (SPEED_MS[st.speed] ?? baseDelay());
        continue;
      }
      if (st.pause !== undefined) {
        if (!instant && st.pause > 0) {
          this._timer = ui.time.delayedCall(st.pause, () => this._pump());
          return;
        }
        continue;
      }
      st.run.text += st.ch;
      st.run.obj.setText(st.run.text);
      if (!instant && st.ch !== ' ' && !this.silent) {
        this.blips++;
        if (this.blips % 2 === 0) sfx('text_blip', this.blipPitch !== 1 ? { pitch: this.blipPitch } : undefined);
      }
      const d = instant ? 0 : this.delay;
      if (d > 0) {
        this._timer = ui.time.delayedCall(d, () => this._pump());
        return;
      }
    }
  }

  _completePage() {
    this._stopTimer();
    this.state = 'complete';
    const last = this.pageIndex >= this.pages.length - 1;
    if (!last) this._showArrow();
    if (last && this.collapse) {
      // Dad gets cut off: no confirm needed, the window squashes after a short beat (E10).
      this._collapseTimer = this.ui.time.delayedCall(PARAMS.fast || this.ui.textInstant ? 40 : scaleMs(COLLAPSE_HOLD_MS), () => {
        this._collapseTimer = null;
        if (this.state === 'complete') this._close();
      });
      return;
    }
    if (this.live) {
      const n = this.runs.reduce((sum, r) => sum + r.text.length, 0);
      this._hideArrow();
      this._auto = this.ui.time.delayedCall(Math.max(LIVE_HOLD_MS, n * LIVE_CHAR_MS), () => {
        this._auto = null;
        if (this.state !== 'complete') return;
        if (last) this._close(); else this._typePage(this.pageIndex + 1);
      });
      return;
    }
    if (this.ui.autoAdvance) {
      this._auto = this.ui.time.delayedCall(AUTO_ADVANCE_MS, () => {
        this._auto = null;
        if (this.state === 'complete') this._advance();
      });
    }
  }

  _skipToEnd() {
    if (this.state !== 'typing') return;
    this._stopTimer();
    this._skipping = true;
    this._pump();
  }

  _advance() {
    if (this.state !== 'complete') return;
    if (this.pageIndex < this.pages.length - 1) {
      sfx('confirm');
      this._typePage(this.pageIndex + 1);
    } else {
      this._close();
    }
  }

  /** Logical input from UIScene. Only confirm does anything; cancel is ignored by design. */
  onAction(action) {
    if (action !== 'confirm') return;
    if (this.state === 'typing') this._skipToEnd();
    else if (this.state === 'complete') this._advance();
  }

  // --- decorations ----------------------------------------------------------------------

  _showArrow() {
    if (!this.arrow) return;
    this.arrow.setVisible(true);
    this._blink = this.ui.time.addEvent({
      delay: BLINK_MS,
      loop: true,
      callback: () => this.arrow && this.arrow.setVisible(!this.arrow.visible),
    });
  }

  _hideArrow() {
    if (this._blink) {
      this._blink.remove();
      this._blink = null;
    }
    this.arrow?.setVisible(false);
  }

  _startShaker() {
    this._stopShaker();
    this._shaker = this.ui.time.addEvent({
      delay: SHAKE_MS,
      loop: true,
      callback: () => {
        for (const r of this.runs) {
          if (r.shake && r.obj) r.obj.setPosition(r.x + Phaser.Math.Between(-1, 1), r.y + Phaser.Math.Between(-1, 1));
        }
      },
    });
  }

  _stopShaker() {
    if (this._shaker) {
      this._shaker.remove();
      this._shaker = null;
    }
  }

  /** Whole-box 1 px jitter for Ryan's terrified caption (E11 `shake: true`). */
  _startBoxShaker() {
    this._stopBoxShaker();
    const base = { x: this.geo.x, y: this.geo.y };
    let phase = 0;
    this._boxShaker = this.ui.time.addEvent({
      delay: BOX_SHAKE_MS,
      loop: true,
      callback: () => {
        if (!this.win) return;
        const pattern = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        const [dx, dy] = pattern[phase++ % 4];
        this.win.setPosition(base.x + dx, base.y + dy);
        this.win.baseY = base.y + dy;
        for (const r of this.runs) if (r.obj) r.obj.setPosition(r.x + dx, r.y + dy);
        if (this.arrow) this.arrow.setPosition(this.geo.x + this.geo.w - 12 + dx, this.geo.y + this.geo.h + 1 + dy);
      },
    });
  }

  _stopBoxShaker() {
    if (this._boxShaker) {
      this._boxShaker.remove();
      this._boxShaker = null;
    }
  }

  _stopTimer() {
    if (this._timer) {
      this._timer.remove();
      this._timer = null;
    }
    if (this._auto) {
      this._auto.remove();
      this._auto = null;
    }
    if (this._collapseTimer) {
      this._collapseTimer.remove();
      this._collapseTimer = null;
    }
  }

  // --- closing ----------------------------------------------------------------------------

  async _close() {
    if (this.state === 'closing' || this.state === 'closed') return;
    this.state = 'closing';
    this._clearPage();
    this._stopBoxShaker();
    this.arrow?.destroy();
    this.arrow = null;
    this.portrait?.destroy();
    this.portrait = null;
    this.portraitStrip?.destroy();
    this.portraitStrip = null;
    this.tagText?.destroy();
    this.tagText = null;
    for (const r of this.moodRing) r.destroy();
    this.moodRing = [];
    if (this.collapse) {
      sfx('squelch');
      const tag = this.tagWin;
      this.tagWin = null;
      if (this.win) {
        await Promise.all([this.win.collapse(), tag ? tag.collapse() : Promise.resolve()]);
        this.win.destroy();
        this.win = null;
      }
      tag?.destroy();
      this._finish();
      return;
    }
    if (this.tagWin) {
      this.tagWin.destroy();
      this.tagWin = null;
    }
    if (this.win) {
      await this.win.close(this.ui.textInstant || this.style === 'caption');
      this.win.destroy();
      this.win = null;
    }
    this._finish();
  }

  /** Immediate teardown (closeAll / scene change). Resolves the pending promise. */
  forceClose() {
    if (this.state === 'closed') return;
    this.state = 'closing';
    this._clearPage();
    this._stopBoxShaker();
    this.arrow?.destroy();
    this.portrait?.destroy();
    this.portraitStrip?.destroy();
    this.tagText?.destroy();
    this.tagWin?.destroy();
    for (const r of this.moodRing) r.destroy();
    this.win?.destroy();
    this.arrow = this.portrait = this.portraitStrip = this.tagText = this.tagWin = this.win = null;
    this.moodRing = [];
    this._finish();
  }

  _finish() {
    this.state = 'closed';
    const r = this._resolve;
    this._resolve = null;
    if (r) r();
  }

  /** Test/debug snapshot. */
  debugState() {
    return {
      type: 'say',
      state: this.state,
      page: this.pageIndex,
      pages: this.pages.length,
      revealed: this.runs.reduce((n, r) => n + r.text.length, 0),
      total: this.steps.filter((s) => s.ch !== undefined).length,
      cols: this.cols,
      portrait: this.portraitId,
      name: this.name,
      style: this.style,
      who: this.who,
      textColor: this.textColor,
      ring: this.moodRing.length,
      ringPattern: this.moodPattern || null,
      collapse: this.collapse,
      shake: this.shakeBox || this.shakeText,
      small: this.small,
      drawn: !!(this.win && this.win.drawn),
      box: this.geo ? { x: this.geo.x, y: this.geo.y, w: this.geo.w, h: this.geo.h } : null,
      text: this.pages.map((pg) => pg.map((ln) => ln.filter((it) => it.ch !== undefined).map((it) => it.ch).join('')).join('\n')).join('\f'),
    };
  }
}
