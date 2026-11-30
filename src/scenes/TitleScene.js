// TitleScene: logo + New Game / Continue menu (via the UI service).
import Phaser from 'phaser';
import { services } from '../engine/services.js';
import { markReady } from '../engine/Debug.js';
import { audioCall } from '../engine/Audio.js';
import { nextChapterEntry } from '../engine/Chapters.js';
import { runOptions } from '../ui/Options.js';
import { PIXEL_FONT, WIDTH, PARAMS, FADE_MS, SAVE_SLOTS, scaleMs } from '../config.js';

const FONT = { fontFamily: PIXEL_FONT, fontSize: '8px', color: '#ffffff', resolution: 1, align: 'center' };

export default class TitleScene extends Phaser.Scene {
  constructor() { super({ key: 'Title' }); }

  create() {
    this.closed = false;
    this.cameras.main.setBackgroundColor('#101018');
    services.ui.fade('in', scaleMs(FADE_MS)); // a chapter end ({"title"}) arrives under a black fade; a no-op otherwise
    this.add.text(WIDTH / 2, 56, 'SLIME MONSTERS\nFROM OUTER SPACE', { ...FONT, color: '#ff5fd2', lineSpacing: 4 }).setOrigin(0.5, 0);
    this.add.text(WIDTH / 2, 96, 'A PUNK ROCK JRPG', { ...FONT, color: '#8c8ca0' }).setOrigin(0.5, 0);
    this.add.text(WIDTH / 2, 208, 'Z/ENTER: CONFIRM  X: CANCEL', { ...FONT, color: '#8c8ca0' }).setOrigin(0.5, 0);
    audioCall('playMusic', 'title', { fade: 0.5 });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.closed = true;
      if (services.ui) services.ui.closeAll();
    });
    markReady(this);
    this.showMenu();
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

  /** Menu loop: Continue is disabled without a save; cancel does nothing. */
  async showMenu() {
    const state = services.state;
    while (!this.closed) {
      const slot = this.continueSlot();
      const hasSave = slot > 0;
      // Both rows carry a hint so the hint window under the menu is never blank.
      const items = [{ label: 'New Game', hint: 'Chapter 1: Coagulation' }, { label: 'Continue', disabled: !hasSave, hint: hasSave ? `Page ${slot}` : 'No save' }, { label: 'Options', hint: 'Timing, volume, text.' }];
      const idx = await services.ui.menu(items, { x: 72, y: 124, cancelable: false });
      if (this.closed) return;
      if (idx === 2) { await runOptions(services.ui, services.settings, () => this.closed); continue; }
      if (idx === 0) { state.newGame(); await this.startExplore(); return; }
      // A save that finished its chapter does not resume in the rubble: it starts the next chapter's entry script.
      if (idx === 1 && hasSave) { state.load(slot); await this.startExplore(nextChapterEntry(state)); return; }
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
