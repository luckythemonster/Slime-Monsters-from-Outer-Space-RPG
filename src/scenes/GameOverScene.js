// GameOverScene: the `game_over` jingle (DESIGN cue list: dental_plan in minor, Dad wins) cuts the battle
// song. TRY AGAIN goes back to the checkpoint (GameState.retry); TITLE leaves. With no checkpoint yet, confirm or a
// timeout returns to Title.
import Phaser from 'phaser';
import { services } from '../engine/services.js';
import { audioCall } from '../engine/Audio.js';
import { nextChapterEntry } from '../engine/Chapters.js';
import { PIXEL_FONT, WIDTH, HEIGHT, FADE_MS, scaleMs } from '../config.js';

const FONT = { fontFamily: PIXEL_FONT, fontSize: '8px', color: '#ffffff', resolution: 1, align: 'center' };

export default class GameOverScene extends Phaser.Scene {
  constructor() { super({ key: 'GameOver' }); }

  init(data) {
    this.message = (data && data.text) || 'The band broke up.';
    // Counted outside the save (engine/Settings.js): Lucky has something to say about it on the next load.
    if (services.settings) services.settings.noteBreakup();
    this.ready = false;
    this.done = false;
  }

  create() {
    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x000000, 1).setOrigin(0, 0);
    this.add.text(WIDTH / 2, 80, 'GAME OVER', { ...FONT, color: '#ff5a5a' }).setOrigin(0.5, 0);
    this.add.text(WIDTH / 2, 110, this.message, { ...FONT, wordWrap: { width: 224 } }).setOrigin(0.5, 0);
    audioCall('playMusic', 'game_over', { fade: 0 }); // fade 0: cut whatever was still playing, start the one-shot
    audioCall('sfx', 'ko');
    services.ui.fade('in', scaleMs(300));
    if (services.state.checkpoint) { this.time.delayedCall(scaleMs(800), () => this.ask()); return; }
    this.time.delayedCall(scaleMs(800), () => { this.ready = true; });
    this.time.delayedCall(scaleMs(6000), () => this.toTitle());
  }

  update() {
    if (this.ready && (services.input.justPressed('confirm') || services.input.justPressed('cancel'))) this.toTitle();
  }

  /** Nothing was saved: TRY AGAIN is the last checkpoint or page of this sitting, whichever is newer. */
  async ask() {
    const pick = await services.ui.menu([{ label: 'TRY AGAIN', hint: 'From just before.' }, { label: 'TITLE', hint: 'Back to your last PAGE.' }], { y: 140, cancelable: false });
    if (this.done || !this.scene.isActive()) return;
    if (pick !== 0) { this.toTitle(); return; }
    this.done = true;
    services.input.consume();
    await services.ui.fade('out', scaleMs(FADE_MS));
    services.state.retry();
    this.scene.start('Explore', { chapterEntry: nextChapterEntry(services.state) || null });
  }

  toTitle() {
    if (this.done) return;
    this.done = true;
    services.input.consume();
    this.scene.start('Title');
  }
}
