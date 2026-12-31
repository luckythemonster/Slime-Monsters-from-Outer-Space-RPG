// TitleScene: logo + New Game / Continue menu (via the UI service).
import Phaser from 'phaser';
import { services } from '../engine/services.js';
import { markReady } from '../engine/Debug.js';
import { audioCall } from '../engine/Audio.js';
import { nextChapterEntry } from '../engine/Chapters.js';
import { runOptions } from '../ui/Options.js';
import { heldRow, slotRows } from '../engine/SaveSlots.js';
import { latestPhoto } from '../engine/Photos.js';
import { stickyOnKit } from '../engine/FourTrack.js';
import { runFourTrack, tapeRows } from '../ui/FourTrack.js';
import { ITEM_NO, ITEM_NO_LABEL, PRICE_GUN_HOLD_MS, jukeboxRows } from '../engine/Secrets.js';
import { PIXEL_FONT, WIDTH, HEIGHT, PARAMS, FADE_MS, SAVE_SLOTS, scaleMs } from '../config.js';

const FONT = { fontFamily: PIXEL_FONT, fontSize: '8px', color: '#ffffff', resolution: 1, align: 'center' };

/** Where the snow starts. */
const GROUND_Y = 164;

export default class TitleScene extends Phaser.Scene {
  constructor() { super({ key: 'Title' }); }

  create() {
    this.closed = false;
    this.menuUp = false; // the title menu itself is the window on top
    this.heldMs = 0; // how long cancel has been held on it
    this.gun = false;
    this.cameras.main.setBackgroundColor('#101018');
    services.ui.fade('in', scaleMs(FADE_MS)); // a chapter end ({"title"}) arrives under a black fade; a no-op otherwise
    this.drawBackdrop();
    const logo = this.idle('title_logo', WIDTH / 2, 92);
    if (!logo) this.add.text(WIDTH / 2, 40, 'SLIME MONSTERS', { ...FONT, color: '#ff5fd2' }).setOrigin(0.5, 0);
    this.add.text(WIDTH / 2, 97, 'FROM OUTER SPACE', { ...FONT, color: '#39ff8a' }).setOrigin(0.5, 0);
    this.add.text(WIDTH / 2, 109, 'A PUNK ROCK JRPG', { ...FONT, color: '#c8ccd4' }).setOrigin(0.5, 0);
    // The lineup of the newest save's band photo; Lucky and Phoenix when nobody has finished a chapter.
    this.lineup = this.newestLineup();
    const spots = { 1: [40], 2: [40, 204], 3: [18, 48, 204], 4: [18, 48, 194, 222] }[Math.min(4, this.lineup.length)] || [40, 204];
    this.lineup.slice(0, 4).forEach((key, i) => this.idle(key, spots[i], GROUND_Y + 8));
    this.idle('bajonka', this.lineup.length > 3 ? 246 : 236, GROUND_Y + 9, 'sit');
    this.add.text(WIDTH / 2, 210, 'Z/ENTER: CONFIRM  X: CANCEL', { ...FONT, color: '#24386c' }).setOrigin(0.5, 0);
    audioCall('playMusic', 'title', { fade: 0.5 });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.closed = true;
      if (services.ui) services.ui.closeAll();
    });
    markReady(this);
    this.showMenu();
  }

  /** Battle sheets of the band in the newest save's newest photo, left to right. */
  newestLineup() {
    const state = services.state;
    const chars = (services.data.characters && services.data.characters.characters) || {};
    const slot = this.continueSlot();
    const peek = slot > 0 ? state.peekSave(slot) : null;
    const photo = peek ? latestPhoto(peek.photos, services.data) : null;
    const keys = photo ? photo.who.map((w) => chars[w.id] && chars[w.id].battleSprite).filter((k) => k && this.textures.exists(k)) : [];
    return keys.length ? keys : ['lucky_battle', 'phoenix_battle'];
  }

  /** A sheet standing on its feet at (x, y), playing its idle (or `anim`) when it has one. Null when it is not drawn yet. */
  idle(key, x, y, anim = 'idle') {
    if (!this.textures.exists(key)) return null;
    const spr = this.add.sprite(x, y, key, 0).setOrigin(0.5, 1);
    const play = [`${key}_${anim}`, `${key}_idle`, `${key}_idle_down`].find((k) => this.anims.exists(k));
    if (play) spr.play(play);
    return spr;
  }

  /** Night over the West Bank: stars that blink, the planet they came off, rooftops with a few lights on, snow on the ground. */
  drawBackdrop() {
    const rnd = new Phaser.Math.RandomDataGenerator(['title']);
    const g = this.add.graphics();
    for (const [y, h, c] of [[0, 70, 0x101018], [70, 40, 0x140f26], [104, 30, 0x1c0c2c], [134, 40, 0x142050]]) g.fillStyle(c, 1).fillRect(0, y, WIDTH, h);
    for (let i = 0; i < 70; i++) {
      const star = this.add.rectangle(rnd.between(0, WIDTH - 1), rnd.between(0, 124), 1, 1, rnd.pick([0xf8f8f8, 0x8ca4cc, 0x5c6068, 0xff9ae6]), 1).setOrigin(0, 0);
      if (i % 5 === 0) this.time.addEvent({ delay: rnd.between(500, 1700), loop: true, callback: () => star.setVisible(!star.visible) });
    }
    // rooftops, far and near
    let x = 0;
    while (x < WIDTH) { const w = rnd.between(14, 30), h = rnd.between(12, 44); g.fillStyle(0x141018, 1).fillRect(x, GROUND_Y - h, w, h); for (let wy = GROUND_Y - h + 4; wy < GROUND_Y - 6; wy += 7) for (let wx = x + 3; wx < x + w - 3; wx += 6) if (rnd.frac() < 0.3) g.fillStyle(rnd.pick([0xf8d820, 0xe88830, 0x40e0f0]), 1).fillRect(wx, wy, 2, 3); x += w + rnd.between(0, 4); }
    g.fillStyle(0xbcd0ec, 1).fillRect(0, GROUND_Y, WIDTH, HEIGHT - GROUND_Y);
    g.fillStyle(0xe8f0ff, 1).fillRect(0, GROUND_Y, WIDTH, 3);
    for (let i = 0; i < 60; i++) g.fillStyle(0x8ca4cc, 1).fillRect(rnd.between(0, WIDTH), rnd.between(GROUND_Y + 5, HEIGHT - 1), rnd.between(2, 6), 1);
  }

  /** The page (slot) Continue loads: `?slot=N`, else the most recently initialed one. */
  continueSlot() {
    const state = services.state;
    if (PARAMS.slot) return state.hasSave(PARAMS.slot) ? PARAMS.slot : 0;
    let best = 0;
    let bestAt = '';
    for (let slot = 1; slot <= SAVE_SLOTS; slot++) {
      const peek = state.peekSave(slot);
      if (!peek) continue;
      const at = peek.savedAt || '';
      if (!best || at > bestAt) { best = slot; bestAt = at; }
    }
    return best;
  }

  /**
   * The page CONTINUE loads: a list of every page, unsigned ones grayed, the cursor on the most recent. `?slot=N` skips
   * the list. A game quit during the INTERMISSION is a row above the pages, and the cursor is on it. Returns 0 on
   * cancel, 'held' for that row.
   * @param {number} latest the most recently initialed page
   */
  async pickSlot(latest) {
    const state = services.state;
    if (PARAMS.slot) return latest;
    const held = heldRow(state);
    const rows = [...(held ? [held] : []), ...slotRows(state, { disableEmpty: true })];
    const first = held ? 1 : 0; // the row page 1 is on
    const at = held ? 0 : latest - 1;
    const print = (i) => services.ui.slotPhoto((rows[i] && rows[i].photo) || null);
    print(at);
    const idx = await services.ui.menu(rows, { x: 8, y: 112, width: 240, rows: 5, cancelable: true, selected: at, onMove: print });
    print(-1);
    if (held && idx === 0) return 'held';
    const slot = idx - first + 1;
    return idx >= 0 && slot <= SAVE_SLOTS && state.hasSave(slot) ? slot : 0;
  }

  /**
   * Cancel does nothing on the title menu. Held for three seconds it opens the price gun
   * (docs/MANUAL_SECRETS_DESIGN.md "The price gun"). Nothing on the screen says so.
   */
  update(time, delta) {
    const input = services.input;
    if (this.closed || !this.menuUp || this.gun || !input || !input.isDown('cancel')) { this.heldMs = 0; return; }
    this.heldMs += delta;
    if (this.heldMs < PRICE_GUN_HOLD_MS) return;
    this.heldMs = 0;
    this.gun = true;
    services.ui.closeAll(); // the menu answers -1 and the loop below opens the dial
  }

  /** Thirteen wheels under ITEM NO. The booklet's barcode adds JUKEBOX to this machine's title menu. */
  async priceGun() {
    const ui = services.ui;
    const out = await ui.dial({ label: ITEM_NO_LABEL, wheels: ITEM_NO.length, set: 'digits' });
    if (this.closed || out === null || out === undefined) return;
    if (out !== ITEM_NO) { audioCall('sfx', 'cancel'); await ui.toast('NO SALE.'); return; }
    audioCall('sfx', 'register');
    if (services.settings) services.settings.unlockJukebox();
  }

  /** The sound test: what this machine has heard. The title's own song comes back when the page is put away. */
  async jukebox() {
    const a = services.audio;
    const rows = jukeboxRows(services.settings ? services.settings.heard : [], (a && a.songs) || {});
    rows.push(...tapeRows(services.settings && services.settings.storage, a, stickyOnKit(services.state)));
    await services.ui.jukebox(rows);
    if (!this.closed) audioCall('playMusic', 'title', { fade: 0.5 });
  }

  /** The four-track: the player's own songs. The title's song comes back after it. */
  async fourTrack() {
    await runFourTrack(services.ui, { storage: services.settings ? services.settings.storage : null, sticky: stickyOnKit(services.state), closed: () => this.closed });
    if (!this.closed) audioCall('playMusic', 'title', { fade: 0.5 });
  }

  /** Menu loop: Continue is disabled without a save; cancel does nothing. */
  async showMenu() {
    const state = services.state;
    while (!this.closed) {
      const slot = this.continueSlot();
      const hasSave = slot > 0 || (!PARAMS.slot && !!state.peekHeld());
      const ahead = slot > 0 ? state.peekSave(slot)?.ahead : null; // a finished chapter: say what CONTINUE opens
      // Both rows carry a hint so the hint window under the menu is never blank.
      const items = [{ label: 'New Game', hint: 'Chapter 1: Coagulation' }, { label: 'Continue', disabled: !hasSave, hint: !hasSave ? 'No save' : ahead ? `Chapter ${ahead.n}: ${ahead.title}` : 'Pick a page.' }, { label: 'Options', hint: 'Timing, volume, text.' }, { label: 'Four-Track', hint: 'Write a song. Four voices.' },
        ...(services.settings && services.settings.jukebox ? [{ label: 'JUKEBOX', hint: 'What this machine has heard.' }] : [])];
      this.menuUp = true;
      const idx = await services.ui.menu(items, { x: 72, y: 124, cancelable: false });
      this.menuUp = false;
      if (this.closed) return;
      if (this.gun) { await this.priceGun(); this.gun = false; continue; }
      if (idx === 4) { await this.jukebox(); continue; }
      if (idx === 3) { await this.fourTrack(); continue; }
      if (idx === 2) { await runOptions(services.ui, services.settings, () => this.closed); continue; }
      if (idx === 0) { state.newGame(); await this.startExplore(); return; }
      if (idx !== 1 || !hasSave) continue;
      const pick = await this.pickSlot(slot);
      if (this.closed) return;
      if (!pick) continue; // cancel: back to the title menu
      // A save that finished its chapter does not resume in the rubble: it starts the next chapter's entry script.
      if (pick === 'held') state.loadHeld(); else state.load(pick);
      await this.startExplore(nextChapterEntry(state));
      return;
    }
  }

  /** @param {string|null} [chapterEntry] entry script of the chapter this save moves on to (Chapters.js) */
  async startExplore(chapterEntry = null) {
    audioCall('sfx', 'confirm');
    await services.ui.fade('out', scaleMs(FADE_MS));
    if (this.closed) return;
    // Always pass a data object: Phaser keeps a scene's last start data when none is given, and a stale
    // chapterEntry would send the next New Game through the chapter card.
    this.scene.start('Explore', { chapterEntry: chapterEntry || null });
  }
}
