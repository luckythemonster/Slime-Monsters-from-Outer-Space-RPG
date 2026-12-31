// IntermissionScene (docs/chapters/CH06_DESIGN.md CS6-06): the end of the first disc.
// Launched by {"scene": "intermission"} through ExploreScene.runSpecialScene('Intermission', data); calls onDone().
//
//   the dark   ten seconds. After the first, one word. No sound, no cursor, no blink, and no key does anything.
//   the card   PLEASE TURN THE CARTRIDGE OVER. It waits for CONFIRM, and then it turns, in four frames.
//   the row    the page the band is saved on, as the clipboard draws it. Its first six letters are typed over.
//
// `{"scene": "intermission", "data": {"from": "card"}}` opens on the card: a game quit in the dark continues there.
// ?fast=1 shortens the dark. The collision, the checkpoint and the held place are the script's, before this opens.
import Phaser from 'phaser';
import { services } from '../engine/services.js';
import { audioCall } from '../engine/Audio.js';
import { slotRows } from '../engine/SaveSlots.js';
import Window from '../ui/Window.js';
import { COLORS, textStyle } from '../ui/theme.js';
import { WIDTH, HEIGHT, PIXEL_FONT, PARAMS, SAVE_SLOTS, scaleMs } from '../config.js';

export const DARK_MS = 10000;
export const WORD_MS = 1000;
export const CARD_LINES = ['PLEASE TURN', 'THE CARTRIDGE', 'OVER.'];
const CARD = { w: 168, h: 112 };

export default class IntermissionScene extends Phaser.Scene {
  constructor() { super({ key: 'Intermission' }); }

  init(data) {
    this.onDone = data && data.onDone;
    this.from = (data && data.from) || 'dark';
    this.finished = false;
    this.waiting = null;
    /** What is on screen, for the tests: dark | word | card | turn | row. */
    this.part = 'dark';
    this.elapsed = 0;
    this.rowText = '';
  }

  create() {
    this.cameras.main.roundPixels = true;
    this.cameras.main.setBackgroundColor('#000000');
    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x000000, 1).setOrigin(0, 0);
    services.ui.fade('in', 0);
    services.input.consume();
    this.run().catch((err) => { console.error('[intermission]', err && err.stack ? err.stack : err); this.finish(); });
  }

  wait(ms) { return new Promise((resolve) => this.time.delayedCall(ms, resolve)); }

  async run() {
    if (this.from === 'dark') await this.dark();
    await this.card();
    await this.row();
    this.finish();
  }

  /** Ten seconds. It has to be long enough to be believed. */
  async dark() {
    const total = PARAMS.fast ? 500 : DARK_MS;
    const word = PARAMS.fast ? 50 : WORD_MS;
    await this.wait(word);
    const t = this.add.text(WIDTH / 2, HEIGHT / 2, 'INTERMISSION', { fontFamily: PIXEL_FONT, fontSize: '8px', color: '#ffffff', resolution: 1 }).setOrigin(0.5, 0.5);
    t.setPosition(Math.round(t.x), Math.round(t.y));
    this.part = 'word';
    await this.wait(total - word);
    t.destroy();
  }

  /** The card: a face, an edge, and a back with print on it nobody has time to read. */
  async card() {
    this.part = 'card';
    const cx = WIDTH / 2, cy = HEIGHT / 2;
    let objs = [];
    const put = (o) => { objs.push(o); return o; };
    const wipe = () => { for (const o of objs) o.destroy(); objs = []; };
    const plate = (w, color) => {
      const x = Math.round(cx - w / 2), y = Math.round(cy - CARD.h / 2);
      put(this.add.rectangle(x, y, w, CARD.h, 0x141018, 1).setOrigin(0, 0));
      if (w > 4) put(this.add.rectangle(x + 2, y + 2, w - 4, CARD.h - 4, color, 1).setOrigin(0, 0));
      if (w > 24) {
        // The shell: grip lines across the top, the notch, and the contacts along the foot.
        for (let i = 0; i < 3; i++) put(this.add.rectangle(x + 8, y + 6 + i * 4, w - 16, 2, 0x5c6068, 1).setOrigin(0, 0));
        for (let i = x + 12; i < x + w - 14; i += 6) put(this.add.rectangle(i, y + CARD.h - 8, 3, 6, 0xf8d820, 1).setOrigin(0, 0));
      }
      return { x, y };
    };
    const front = (w) => {
      const { x, y } = plate(w, 0x9aa0a8);
      if (w < CARD.w) return;
      put(this.add.rectangle(x + 10, y + 22, w - 20, 74, 0x101018, 1).setOrigin(0, 0));
      CARD_LINES.forEach((line, i) => put(this.add.text(cx, y + 38 + i * 16, line, { fontFamily: PIXEL_FONT, fontSize: '8px', color: '#ff5fd2', resolution: 1 }).setOrigin(0.5, 0)));
    };
    const back = (w) => {
      const { x, y } = plate(w, 0x8c8ca0);
      if (w < CARD.w) return;
      put(this.add.rectangle(x + 24, y + 26, w - 48, 66, 0xf0e8d0, 1).setOrigin(0, 0));
      for (let r = 0; r < 14; r++) for (let c = 0; c < 36; c++) if ((r * 31 + c * 17 + ((r * c) % 7)) % 5) put(this.add.rectangle(x + 30 + c * 3, y + 31 + r * 4, 2, 1, 0x5c6068, 1).setOrigin(0, 0));
    };
    front(CARD.w);
    await this.confirm();
    this.part = 'turn';
    audioCall('sfx', 'fuzz_click', { volume: 0.6 });
    for (const [face, w] of [[front, 96], [front, 6], [back, 96], [back, CARD.w]]) { wipe(); face(w); await this.wait(scaleMs(90)); }
    await this.wait(scaleMs(420));
    wipe();
  }

  /** One row of the clipboard. Its first six letters are struck out and typed over, one at a time. */
  async row() {
    this.part = 'row';
    const state = services.state;
    const slot = Math.max(1, Math.min(SAVE_SLOTS, state.slot || 1));
    // A game on no page yet has nothing to show but a blank one, never another game's row.
    const label = state.slot ? slotRows(state)[slot - 1].label : 'PAGE 1  - unsigned -';
    const was = `PAGE ${slot}`;
    const rest = label.slice(6);
    const win = new Window(this, 8, 96, 240, 32, {});
    win.open(true);
    const d = (win.depth || 0) + 10;
    const t = this.add.text(26, 108, was + rest, textStyle(COLORS.text)).setDepth(d);
    this.rowText = t.text;
    await this.wait(scaleMs(900));
    const strike = this.add.rectangle(26, 111, 1, 1, 0xe03040, 1).setOrigin(0, 0).setDepth(d + 1);
    for (let i = 1; i <= 6; i++) { strike.width = i * 8; await this.wait(scaleMs(60)); }
    await this.wait(scaleMs(300));
    const now = 'DISC 2';
    for (let i = 1; i <= 6; i++) {
      t.setText(now.slice(0, i) + was.slice(i) + rest);
      strike.x = 26 + i * 8; strike.width = Math.max(0, (6 - i) * 8); strike.setVisible(i < 6);
      audioCall('sfx', 'cursor', { volume: 0.6 });
      await this.wait(scaleMs(110));
    }
    this.rowText = t.text;
    await this.wait(scaleMs(1200));
  }

  /** CONFIRM, and nothing else. */
  confirm() {
    services.input.consume();
    return new Promise((resolve) => {
      this.waiting = resolve;
      if (services.ui.autoAdvance) this.time.delayedCall(80, () => this.go());
    });
  }

  go() { const r = this.waiting; this.waiting = null; if (r) r(); }

  update(time, delta) {
    this.elapsed += delta;
    const input = services.input;
    // In the dark every key is taken and nothing is done with it.
    if (this.part === 'dark' || this.part === 'word') { input.consume(); return; }
    if (this.waiting && (input.justPressed('confirm') || services.ui.autoAdvance)) this.go();
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    // The black holds: what runs next is on a camera that is still dark.
    const ex = this.scene.get('Explore');
    if (ex) { ex.musicBeforeSub = null; ex.cameras.main.fadeOut(0, 0, 0, 0); }
    const cb = this.onDone;
    this.scene.stop();
    if (cb) cb();
  }
}
