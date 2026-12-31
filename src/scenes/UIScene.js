// UIScene: the permanent overlay scene above Explore/Battle/Menu that implements the UI service
// from docs/ARCHITECTURE.md section 12.2. It registers itself as `services.ui` in create().
//
//   ui.say({ text, who, portrait, name })   -> Promise<void>
//   ui.live(sayOpts) -> Promise<void>   a dialogue box that closes itself and does not stop the player
//   ui.choice(options, { cancelIndex = -1, x, y }) -> Promise<number>
//   ui.menu(items, { x, y, width, columns = 1, cancelable = true, selected = 0 }) -> Promise<number>
//     and { rows, title, tag, memory, keep, hintBox, note, sides, onMove, height, instant, depth }: see ui/ListMenu.js
//   ui.keepWidget(key, w); ui.releaseKept(key?)              (widgets left on screen under the ones they opened)
//   ui.caption(text, ms = 1500, { style: 'plain'|'tape'|'flyer' }) / ui.toast(text, ms = 1200, { tip }) -> Promise<void>
//   ui.insert({ sprite, frame, text }) -> Promise<void>      (DESIGN E9: sprite window + narrator line)
//   ui.insert({ slip: "text" }) -> Promise<void>             (Chapter 3: the Librarian's stamped slip)
//   ui.bigWord({ word, text, fill, over, ms, shake, under }) -> Promise<void>   (a word that fills the screen)
//   ui.tabs(page) -> Promise<void>                           (the TABS page: engine/Tabs.js tabsPage())
//   ui.statusPage(pages, memory) -> Promise<void>            (the pause menu's Status: ui/StatusPage.js)
//   ui.drill({ text }) -> Promise<void>                      (Sticky's lamp over a box, CS3-23: taps score nothing)
//   ui.dial({ label, wheels, set }) -> Promise<string|null>   (a row of wheels: docs/MANUAL_SECRETS_DESIGN.md E-1)
//   ui.knock({ steps, want }) -> Promise<boolean|null>        (a bar of plain steps, knocked with confirm: E-2)
//   ui.jukebox(rows) -> Promise<void>                        (the title's sound test: E-6)
//   ui.fourTrack(opts) -> Promise<{type}>                    (the song maker's page: ui/FourTrackPage.js)
//   ui.status(text | null)                                   (small persistent window, top-right: shop money)
//   ui.fade('out'|'in', ms = 400, color = 0x000000) / ui.flash(ms = 150, color = 0xffffff) -> Promise<void>
//   ui.setTextInstant(bool); ui.setAutoAdvance(bool); ui.chooseIndex = 0   (test hooks)
//   ui.isBusy(); ui.closeAll()
//   ui.press(action)   extra: feed a logical action ('confirm','cancel','up',...) to the open widget
//
// Requires the generated `ui` atlas (frames win_*, cursor, arrow_more) to be registered on
// this.textures before the first widget opens (see src/ui/atlas.js registerAtlasFrames) and the
// optional `portraits` texture with one frame per portrait id.
import Phaser from 'phaser';
import { services } from '../engine/services.js';
import DialogueBox from '../ui/DialogueBox.js';
import ListMenu from '../ui/ListMenu.js';
import Caption from '../ui/Caption.js';
import { PhotoCard, drawPhoto, photoSize } from '../ui/Photo.js';
import Toast from '../ui/Toast.js';
import InsertWindow from '../ui/InsertWindow.js';
import Card from '../ui/Card.js';
import PracticePanel from '../ui/PracticePanel.js';
import TabsPage from '../ui/TabsPage.js';
import ZinePage from '../ui/ZinePage.js';
import LyricSheet from '../ui/LyricSheet.js';
import TermsPage from '../ui/TermsPage.js';
import Newsreel from '../ui/Newsreel.js';
import LongboxPage from '../ui/LongboxPage.js';
import AgreementPage from '../ui/AgreementPage.js';
import SetlistPlate from '../ui/SetlistPlate.js';
import CrateBin from '../ui/CrateBin.js';
import WeldPage from '../ui/WeldPage.js';
import StatusPage from '../ui/StatusPage.js';
import GridDrill from '../ui/GridDrill.js';
import Dial from '../ui/Dial.js';
import KnockWindow from '../ui/KnockWindow.js';
import ShortSet from '../ui/ShortSet.js';
import Jukebox from '../ui/Jukebox.js';
import FourTrackPage from '../ui/FourTrackPage.js';
import CountIn from '../ui/CountIn.js';
import FieldCommandWindow from '../ui/FieldCommandWindow.js';
import RollCall from '../ui/RollCall.js';
import { runPractice } from '../ui/Practice.js';
import Window from '../ui/Window.js';
import { smallText, SMALL_W } from '../ui/SmallType.js';
import { PUDDLE_SHEET } from '../engine/Puddle.js';
import { expandVars } from '../engine/TextVars.js';
import { DEPTH, KEY_ACTIONS, SCREEN_W, SCREEN_H, CHAR_W, COLORS, textStyle } from '../ui/theme.js';

export default class UIScene extends Phaser.Scene {
  constructor() {
    super({ key: 'UI' });
  }

  create() {
    this.textInstant = false;
    this.autoAdvance = false;
    this.chooseIndex = 0;

    this._stack = []; // input consumers, top-most last
    this._open = new Set(); // modal widgets currently open (busy)
    this._kept = new Map(); // key -> a widget left on screen under the ones it opened
    this._modal = Promise.resolve(); // serialises say/choice/menu/caption
    this._toasts = Promise.resolve();
    this._toast = null;
    this._status = null; // { win, text }
    this._live = null; // the box that does not stop the player
    this._liveNote = null;
    this._liveMark = null;
    this._word = null; // the word filling the screen, if any
    this.lastWord = null; // the last one shown (tests)
    this._held = new Set(); // physical keys held (confirm/cancel need a key-up between presses)

    this._fadeRect = this.add.rectangle(0, 0, SCREEN_W, SCREEN_H, 0x000000, 1).setOrigin(0, 0).setDepth(DEPTH.FADE).setAlpha(0).setVisible(false);
    this._flashRect = this.add.rectangle(0, 0, SCREEN_W, SCREEN_H, 0xffffff, 1).setOrigin(0, 0).setDepth(DEPTH.FLASH).setAlpha(0).setVisible(false);

    const kb = this.input.keyboard;
    if (kb) {
      this._onKeyDown = (ev) => this._handleKeyDown(ev);
      this._onKeyUp = (ev) => this._held.delete(ev.code);
      kb.on('keydown', this._onKeyDown);
      kb.on('keyup', this._onKeyUp);
    }
    this._onBlur = () => this._held.clear();
    this.game.events.on(Phaser.Core.Events.BLUR, this._onBlur);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this._shutdown());

    services.ui = this;
    this.scene.bringToTop();
  }

  // --- input ----------------------------------------------------------------------------

  _handleKeyDown(ev) {
    const action = KEY_ACTIONS[ev.code];
    if (!action) return;
    if (action === 'confirm' || action === 'cancel') {
      if (ev.repeat || this._held.has(ev.code)) return;
      this._held.add(ev.code);
    }
    this.press(action, ev);
  }

  /**
   * Feed a logical action to the top-most open widget (used by key events and the debug API).
   * A key a widget consumed is also consumed from the gameplay Input, otherwise Explore would
   * read the same `justPressed` on the next step (Phaser 4 dispatches keys synchronously, so a
   * confirm that closes the last page can end the script before that step runs). The key event goes with it, so
   * the gameplay Input's own listener, if it runs after this one, does not read the same press again.
   */
  press(action, ev) {
    const top = this._stack[this._stack.length - 1];
    if (top && typeof top.onAction === 'function') {
      top.onAction(action);
      if (services.input && typeof services.input.consume === 'function') services.input.consume(ev);
    }
  }

  _pushInput(widget) {
    this._stack.push(widget);
  }

  _popInput(widget) {
    const i = this._stack.lastIndexOf(widget);
    if (i >= 0) this._stack.splice(i, 1);
  }

  // --- modal plumbing ------------------------------------------------------------------

  /** Run one modal widget after any previous one has finished; returns its result. */
  _runModal(widget, start) {
    const run = async () => {
      this.closeLive(); // nobody talks over a window
      this._open.add(widget);
      this._pushInput(widget);
      try {
        return await start();
      } finally {
        this._popInput(widget);
        this._open.delete(widget);
      }
    };
    const p = this._modal.then(run, run);
    this._modal = p.catch(() => {});
    return p;
  }

  // --- section 12.2 API ------------------------------------------------------------------

  /** Dialogue box; resolves when the last page is dismissed. */
  say(opts = {}) {
    const box = new DialogueBox(this);
    return this._runModal(box, () => box.show(opts));
  }

  /**
   * A line somebody says while the player keeps moving (docs/chapters/CH05_DESIGN.md "Under the text box"): the
   * ordinary box, which turns its own pages and closes itself. It takes no key and nothing waits for it. A window that
   * opens closes it.
   */
  live(opts = {}) {
    this.closeLive();
    const box = new DialogueBox(this);
    this._live = box;
    return box.show({ ...opts, live: true }).then(() => { if (this._live === box) { this._live = null; this.liveMark(null); } });
  }

  /** True while a live box is up: the floor under it is covered. */
  isLive() { return !!this._live && this._live.state !== 'closed' && this._live.state !== 'idle'; }

  /** Who is talking in it. */
  liveWho() { return this.isLive() ? this._live.who : null; }

  closeLive() {
    const box = this._live;
    this._live = null;
    if (box) box.forceClose();
    this.liveMark(null);
    if (this._liveNote) { this._liveNote.destroy(); this._liveNote = null; }
  }

  /** The faint shape of somebody under the box, at a screen position (their feet), or null for nobody. */
  liveMark(at) {
    let m = this._liveMark;
    if (!at) { if (m) m.setVisible(false); return; }
    if (!m) {
      m = this.textures.exists(PUDDLE_SHEET) ? this.add.image(0, 0, PUDDLE_SHEET, 0).setOrigin(0.5, 1) : this.add.ellipse(0, 0, 14, 6, 0xff5fd2).setOrigin(0.5, 1);
      this._liveMark = m.setAlpha(0.4).setDepth(DEPTH.DIALOGUE + 5);
    }
    m.setPosition(at.x, at.y).setVisible(true);
  }

  /** A small line on a dark plate, over the box's top right corner. */
  liveNote(text, ms = 1600) {
    const old = this._liveNote;
    if (old) old.destroy();
    const line = expandVars(String(text), services.state);
    const w = line.length * SMALL_W;
    const x = SCREEN_W - 12 - w;
    const parts = [
      this.add.rectangle(x - 4, 146, w + 8, 12, 0x10101c, 0.9).setOrigin(0, 0).setDepth(DEPTH.DIALOGUE + 5),
      smallText(this, x, 148, line, COLORS.text).setDepth(DEPTH.DIALOGUE + 6),
    ];
    const t = { destroy: () => { for (const o of parts) o.destroy(); } };
    this._liveNote = t;
    this.lastNote = line;
    this.time.delayedCall(ms, () => { if (this._liveNote === t) { t.destroy(); this._liveNote = null; } });
  }

  /** Choice list (string[]); resolves the index, or cancelIndex on cancel (only when >= 0). */
  choice(options = [], { cancelIndex = -1, x, y } = {}) {
    const menu = new ListMenu(this, options, {
      x,
      y,
      columns: 1,
      cancelable: cancelIndex >= 0,
      cancelIndex,
      selected: 0,
      anchor: 'bottom-right',
    });
    return this._runModal(menu, () => menu.show());
  }

  /** Menu of { label, disabled?, hint? } items (or strings); resolves index or -1 on cancel. */
  menu(items = [], { x, y, width, columns = 1, cancelable = true, selected = 0, ...rest } = {}) {
    const menu = new ListMenu(this, items, { ...rest, x, y, width, columns, cancelable, cancelIndex: -1, selected, anchor: 'center' });
    return this._runModal(menu, () => menu.show());
  }

  /**
   * Leave a widget on screen after it has answered (a list under the list it opened, the pause menu's panes). It takes
   * no input. `release()` is called on it when its key is used again, on releaseKept() and on closeAll().
   */
  keepWidget(key, widget) {
    if (this._kept.get(key) !== widget) this.releaseKept(key);
    this._kept.set(key, widget);
  }

  /** The widget kept under a key, or null. */
  kept(key) { return this._kept.get(key) || null; }

  /** Let go of one kept widget, or of every one when no key is given. */
  releaseKept(key) {
    const keys = key === undefined ? [...this._kept.keys()] : [key];
    for (const k of keys) {
      const w = this._kept.get(k);
      this._kept.delete(k);
      if (w) w.release();
    }
  }

  /** Title card over black; `style` tape | flyer | plain (DESIGN E8). */
  caption(text, ms = 1500, opts = {}) {
    const cap = new Caption(this);
    return this._runModal(cap, () => cap.show(expandVars(text, services.state), ms, opts || {}));
  }

  /** The band photo at a chapter's end: black, a shutter, the print for `ms`, gone (ui/Photo.js). */
  photo(photo, ms = 2200) {
    const card = new PhotoCard(this);
    this.lastPhoto = photo ? { chapter: photo.chapter, caption: photo.caption, by: photo.by, who: photo.who.map((w) => w.sheet), dog: photo.dog } : null;
    return this._runModal(card, () => card.show(photo, ms));
  }

  /**
   * The print in the top right corner while a list of save pages is up: the photo of the page under the cursor.
   * `null` takes it down. It takes no input and closeAll() clears it.
   */
  slotPhoto(photo) {
    if (this._slotPhoto) { this._slotPhoto.destroy(); this._slotPhoto = null; }
    if (!photo) return;
    const { w } = photoSize(photo);
    this._slotPhoto = drawPhoto(this, SCREEN_W - 8 - w, 8, photo, { depth: DEPTH.WINDOW });
  }

  /** Title card with a background pattern and a sprite crossing it (the Chapter 2 card). */
  card(opts = {}) {
    const card = new Card(this);
    return this._runModal(card, () => card.show(opts || {}));
  }

  /** The PRACTICE grid for one visit; resolves { type: 'cancel' } or { type: 'node', member, node, sel }. */
  practice(opts = {}) {
    const panel = new PracticePanel(this, opts);
    return this._runModal(panel, () => panel.show());
  }

  /** The whole PRACTICE page (grid, question, chop spent) until the player backs out. */
  runPractice(state = services.state, closed = () => false, memory = {}) {
    return runPractice(this, state, closed, memory);
  }

  /** Centred 128×72 sprite window with an optional narrator line (DESIGN E9). */
  insert(opts = {}) {
    const ins = new InsertWindow(this);
    const o = typeof opts === 'string' ? { sprite: opts } : { ...opts };
    if (o.text) o.text = expandVars(o.text, services.state);
    if (o.slip !== undefined && o.slip !== null) o.slip = expandVars(String(o.slip), services.state);
    // A phone page can print a value the player made ("AMOUNT:" / "{var:bestSwing}", Chapter 3).
    if (Array.isArray(o.pages)) o.pages = o.pages.map((pg) => [].concat(pg).map((l) => expandVars(String(l), services.state)));
    return this._runModal(ins, () => ins.show(o));
  }

  /** The drill (CS3-23): Sticky's thirteen pips over a box. Taps light accents; a confirm after a full bar moves on. */
  drill(opts = {}) {
    const d = new GridDrill(this);
    const o = { ...opts };
    if (o.text) o.text = expandVars(o.text, services.state);
    return this._runModal(d, () => d.show(o));
  }

  /** A row of wheels under a label (ui/Dial.js). Resolves with what they spell, or null when it is left alone. */
  dial(opts = {}) {
    const o = { ...opts };
    if (o.label) o.label = expandVars(String(o.label), services.state);
    const d = new Dial(this, o);
    return this._runModal(d, () => d.show());
  }

  /** A bar of plain steps (ui/KnockWindow.js). Resolves true when the knocks fell on `want`, false when not, null when left. */
  knock(opts = {}) {
    const k = new KnockWindow(this, opts);
    return this._runModal(k, () => k.show());
  }

  /** A few presses on the beat (ui/ShortSet.js). Resolves with how many were on. */
  shortSet(opts = {}) {
    const s = new ShortSet(this, opts);
    return this._runModal(s, () => s.show());
  }

  /** The JUKEBOX page (ui/Jukebox.js): the songs this machine has heard. Resolves when it is put away. */
  jukebox(rows) {
    const page = new Jukebox(this, rows);
    return this._runModal(page, () => page.show());
  }

  /** The FOUR-TRACK (ui/FourTrackPage.js): one song's voices, parts and settings. Resolves with why it was left. */
  fourTrack(opts) {
    const page = new FourTrackPage(this, opts);
    return this._runModal(page, () => page.show());
  }

  /** A member's battle command window over the map, with no fight under it (CS4-19): one command grays, with its reason. */
  commandWindow(opts = {}) {
    const w = new FieldCommandWindow(this);
    return this._runModal(w, () => w.show(opts));
  }

  /** One count of four with a press on the last (ui/CountIn.js). Resolves 'on', 'early' or 'late'. */
  countIn(opts = {}) {
    const c = new CountIn(this, opts);
    return this._runModal(c, () => c.show());
  }

  /** The roll call (ui/RollCall.js): `open`, then `take` a row, `close`, `relight`. The window stays up in between. */
  rollCall(step, arg) {
    if (step === 'close') { if (this._roll) this._roll.clear(); this._roll = null; return Promise.resolve(); }
    if (!this._roll) this._roll = new RollCall(this);
    const r = this._roll;
    return this._runModal(r, () => r[step](arg));
  }

  /** The TABS page: the tabs and credits clipped to the Band Agreement. Resolves when it is put away. */
  tabs(page) {
    const sheet = new TabsPage(this, page);
    return this._runModal(sheet, () => sheet.show());
  }

  /** The ZINE page: the issues of Δ TRANSMISSION the band holds (engine/Zine.js zinePage()). Resolves when it is put away. */
  zine(page) {
    const sheet = new ZinePage(this, page);
    return this._runModal(sheet, () => sheet.show());
  }

  /** The LYRICS page: every line Lucky has written (engine/Lyrics.js lyricsPage()). Resolves when it is put away. */
  lyrics(page) {
    const sheet = new LyricSheet(this, { mode: 'read', title: page.title, rows: page.rows });
    return this._runModal(sheet, () => sheet.show());
  }

  /** The film over the picture (ui/Newsreel.js): on, off, and the card it is showing. Not modal: windows open over it. */
  newsreel(on) {
    if (on && !this.reel) this.reel = new Newsreel(this);
    else if (!on && this.reel) { this.reel.destroy(); this.reel = null; }
    return this.reel;
  }

  /** The word bank (ui/TermsPage.js): to read, or to shout from. Resolves with a clause's id, or null. */
  terms(opts) {
    const page = new TermsPage(this, opts);
    return this._runModal(page, () => page.show());
  }

  /** The paper plate before a gig (engine/Setlist.js plateFor()). Resolves with the order, a list of song ids. */
  setlist(plate) {
    const page = new SetlistPlate(this, plate);
    return this._runModal(page, () => page.show());
  }

  /** The LONGBOX page: the comic covers the band has (engine/Longbox.js longboxPage()). Resolves when it is put away. */
  longbox(page) {
    const sheet = new LongboxPage(this, page);
    return this._runModal(sheet, () => sheet.show());
  }

  /**
   * A clipboard to read (engine/Agreement.js, ui/AgreementPage.js). Resolves with `{ at, held }`. A page that is `held`
   * stays drawn under the dialogue until agreementDrop(); agreementRedraw() changes what it says, agreementShow(false)
   * takes it out of the picture for a moment.
   */
  agreement(pages, opts) {
    this.agreementDrop();
    const page = new AgreementPage(this, pages, opts);
    this._agreement = page;
    return this._runModal(page, () => page.show());
  }

  agreementRedraw(pages) { if (this._agreement) this._agreement.redraw(pages); }

  agreementShow(on) { if (this._agreement) for (const o of [...this._agreement.objs, ...this._agreement.frame]) o.setVisible(on); }

  agreementDrop() { if (this._agreement) { this._agreement.drop(); this._agreement = null; } }

  /** A thin line of color around the whole screen, under every window (Lucky's Dad's side: beige). null takes it off, slowly. */
  edge(color) {
    const old = this._edge;
    this._edge = null;
    if (old) this.tweens.add({ targets: old, alpha: 0, duration: 500, onComplete: () => old.destroy() });
    if (!color) return;
    const g = this.add.graphics().setDepth(DEPTH.WINDOW - 5);
    g.lineStyle(3, Number.parseInt(String(color).replace('#', ''), 16), 1);
    g.strokeRect(1.5, 1.5, SCREEN_W - 3, SCREEN_H - 3);
    this._edge = g;
  }

  /** Lucky writes a line: the chapter's three on the notebook page. Resolves with the line's place in its list, or -1. */
  lyricWrite(chapter, lines, title) {
    const sheet = new LyricSheet(this, { mode: 'write', title, chapter, lines });
    return this._runModal(sheet, () => sheet.show());
  }

  /** A record bin (engine/Crates.js crateView()). Resolves with `{ take, seen }` when the player leaves it. */
  crate(bin) {
    const page = new CrateBin(this, bin);
    return this._runModal(page, () => page.show());
  }

  /** The forge (ui/WeldPage.js). Resolves when it is put away; with `guided` parts, with the pedal they made. */
  weld(opts) {
    const page = new WeldPage(this, opts);
    return this._runModal(page, () => page.show());
  }

  /** The Status page: one member to a page. Resolves when it is put away. */
  statusPage(pages, memory) {
    const page = new StatusPage(this, pages, memory);
    return this._runModal(page, () => page.show());
  }

  /**
   * A word that takes the whole screen (docs/chapters/CH03_DESIGN.md "Words"). `fill`: a flat panel from edge to
   * edge with the word across it (SHHHHHHHHH!, WHACK). `over`: the word alone, white, on top of a `blackout`
   * (SWOOSH!, THUD.). The art is `word_<word>` when the manifest has it, scaled up by whole numbers, and big type
   * when it does not. `under` runs while the word is up: the room behind WHACK is rearranged there. Not modal:
   * nothing waits for a key, and it sits above every window, because nothing reads through a word this size.
   * @param {{word?: string, text?: string, fill?: boolean, over?: boolean, ms?: number, shake?: number,
   *          color?: string, ink?: string, under?: () => Promise<void>}} opts `shake`: ms the word rattles for
   */
  async bigWord({ word = 'thud', text = null, fill = false, over = false, ms = 900, shake = 0, color = null, ink = null, under = null } = {}) {
    const label = String(text || String(word).replace(/_/g, ' ').toUpperCase());
    const key = `word_${word}`;
    const depth = DEPTH.FLASH - 10;
    const hex = (c) => Phaser.Display.Color.HexStringToColor(c).color;
    const parts = [];
    const wait = (t) => new Promise((resolve) => this.time.delayedCall(Math.max(0, t), resolve));
    if (this.textInstant) { ms = Math.min(ms, 60); shake = Math.min(shake, 30); }
    if (fill) parts.push(this.add.rectangle(0, 0, SCREEN_W, SCREEN_H, hex(color || '#f8f8f8'), 1).setOrigin(0, 0).setDepth(depth));
    // Over a blackout the word is plain white type (as the battle's THUD. is): the comic art, tinted white, would
    // be a white block.
    const art = !over && this.textures.exists(key);
    let obj;
    if (art) {
      obj = this.add.image(0, 0, key, 0).setOrigin(0, 0);
      obj.setScale(Math.max(1, Math.min(Math.floor((SCREEN_W - 16) / obj.width), Math.floor((SCREEN_H - 48) / obj.height))));
    } else {
      const size = 8 * Math.max(1, Math.min(5, Math.floor((SCREEN_W - 16) / (label.length * 8))));
      obj = this.add.text(0, 0, label, textStyle(ink || (fill ? '#141018' : '#f8f8f8'), { fontSize: `${size}px` })).setOrigin(0, 0);
    }
    const x = Math.round((SCREEN_W - obj.displayWidth) / 2);
    const y = Math.round((SCREEN_H - obj.displayHeight) / 2);
    obj.setDepth(depth + 1).setPosition(x, y - 12);
    parts.push(obj);
    this._word = { word, text: label, fill: !!fill, over: !!over, art };
    this.lastWord = { ...this._word, at: this.time.now };
    try {
      // It lands in three frames. A word this size does not bounce.
      if (!this.textInstant) { await wait(33); obj.y = y - 4; await wait(33); }
      obj.y = y;
      let rattle = null;
      if (shake > 0) {
        let i = 0;
        rattle = this.time.addEvent({ delay: 33, loop: true, callback: () => { obj.x = x + [2, -2, 1, -1][i++ % 4]; } });
        this.time.delayedCall(shake, () => { rattle.remove(); if (obj.active) obj.x = x; });
      }
      if (typeof under === 'function') await under();
      await wait(ms);
      if (rattle) rattle.remove();
    } finally {
      for (const part of parts) part.destroy();
      this._word = null;
    }
  }

  /** Small persistent window at the top-right (e.g. "$4" during a shop). `null` removes it. */
  status(text) {
    if (this._status) {
      this._status.win.destroy();
      this._status.text.destroy();
      this._status = null;
    }
    if (text === null || text === undefined || text === '') return;
    const label = String(text);
    const w = Math.max(16, label.length * CHAR_W + 16);
    const x = SCREEN_W - 8 - w;
    const win = new Window(this, x, 8, w, 24, { depth: DEPTH.TOAST });
    win.open(true);
    const t = this.add.text(x + 8, 16, label, textStyle(COLORS.text)).setDepth(DEPTH.TOAST + 2);
    this._status = { win, text: t };
  }

  /** The dialogue box at the top of the screen (`place: 'top'`), while one is up, or null. */
  topBox() {
    return this._stack.find((w) => w instanceof DialogueBox && w.atTop && w.state !== 'closed') || null;
  }

  /** True while a window is over the top strip of the map, where the deadline and the room's word hang. */
  coversTop() { return !!this._status || !!this.topBox(); }

  /** Small top-centre notification. Not modal; toasts queue one after another. `tip`: onboarding beige. */
  toast(text, ms = 1200, opts = {}) {
    const run = async () => {
      const t = new Toast(this);
      this._toast = t;
      try {
        await t.show(expandVars(text, services.state), ms, opts);
      } finally {
        if (this._toast === t) this._toast = null;
      }
    };
    const p = this._toasts.then(run, run);
    this._toasts = p.catch(() => {});
    return p;
  }

  /** Full-screen fade overlay (below the UI windows, above the game scenes). */
  fade(dir = 'out', ms = 400, color = 0x000000) {
    return new Promise((resolve) => {
      const r = this._fadeRect;
      const target = dir === 'in' ? 0 : 1;
      this.tweens.killTweensOf(r);
      r.setFillStyle(color, 1).setVisible(true);
      if (this.textInstant) ms = Math.min(ms, 60);
      if (!(ms > 0) || r.alpha === target) {
        r.setAlpha(target);
        if (target === 0) r.setVisible(false);
        resolve();
        return;
      }
      this.tweens.add({
        targets: r,
        alpha: target,
        duration: ms,
        ease: 'Linear',
        onComplete: () => {
          if (target === 0) r.setVisible(false);
          resolve();
        },
      });
    });
  }

  /** Full-screen flash (above everything) that decays over ms. */
  flash(ms = 150, color = 0xffffff) {
    return new Promise((resolve) => {
      const r = this._flashRect;
      this.tweens.killTweensOf(r);
      r.setFillStyle(color, 1).setVisible(true).setAlpha(1);
      if (this.textInstant) ms = Math.min(ms, 60);
      if (!(ms > 0)) {
        r.setAlpha(0).setVisible(false);
        resolve();
        return;
      }
      this.tweens.add({
        targets: r,
        alpha: 0,
        duration: ms,
        ease: 'Linear',
        onComplete: () => {
          r.setVisible(false);
          resolve();
        },
      });
    });
  }

  setTextInstant(v) {
    this.textInstant = !!v;
  }

  setAutoAdvance(v) {
    this.autoAdvance = !!v;
  }

  /** True while a dialogue box, choice, menu or caption is open. */
  isBusy() {
    return this._open.size > 0;
  }

  /** Tear down every open widget immediately, resolving their promises (scene changes, game over). */
  closeAll() {
    for (const w of Array.from(this._open)) w.forceClose();
    this._open.clear();
    this._stack.length = 0;
    this.releaseKept();
    this.closeLive();
    if (this._toast) this._toast.forceClose();
    this.slotPhoto(null);
    this.agreementDrop();
    if (this._edge) { this._edge.destroy(); this._edge = null; }
    this._toast = null;
    this.status(null);
    this._held.clear();
  }

  /** Debug snapshot of the top-most widget (tests). */
  debugState() {
    const top = this._stack[this._stack.length - 1];
    return {
      busy: this.isBusy(),
      open: this._open.size,
      kinds: [...this._open].map((w) => (typeof w.debugState === 'function' ? w.debugState().type : null)),
      top: top && typeof top.debugState === 'function' ? top.debugState() : null,
      // The picture that is up, whether or not its words are the window on top of it.
      insert: [...this._open].map((w) => (typeof w.debugState === 'function' ? w.debugState() : null)).find((x) => x && x.type === 'insert' && x.sprite) || null,
      fadeAlpha: this._fadeRect ? this._fadeRect.alpha : 0,
      flashAlpha: this._flashRect ? this._flashRect.alpha : 0,
      live: this._live ? this._live.debugState() : null,
      lastNote: this.lastNote || null,
      toast: !!this._toast,
      toastTip: !!(this._toast && this._toast.tip),
      word: this._word ? { ...this._word } : null,
      lastWord: this.lastWord ? { ...this.lastWord } : null,
      status: this._status ? this._status.text.text : null,
    };
  }

  _shutdown() {
    this.closeAll();
    const kb = this.input.keyboard;
    if (kb && this._onKeyDown) {
      kb.off('keydown', this._onKeyDown);
      kb.off('keyup', this._onKeyUp);
    }
    this.game.events.off(Phaser.Core.Events.BLUR, this._onBlur);
    if (services.ui === this) services.ui = null;
  }
}
