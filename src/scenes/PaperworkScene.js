// PaperworkScene (docs/chapters/CH05_DESIGN.md "The grievance"): Lucky files a complaint, in a closet, by candle.
// Launched by {"scene": "paperwork"} through ExploreScene.runSpecialScene('Paperwork', data); calls onDone({ set }).
//
//   A          three things Phoenix did, on the form at the right; nine tabbed by-laws at the left. LEFT and RIGHT turn
//              the page, CONFIRM stamps it onto the line. A wrong one costs an answer. After two, Shannon turns the page.
//   B          three case cards. CONFIRM puts one on the form. The one that is not about parking stays.
//   the forty  five stamps, each a held CONFIRM. Eight pages flip on each. Shannon counts.
//   C          the notary's box, a tray of four stamps that are not it, and [File it]. The pause key opens Options, which
//              has a new row while the form is open (ui/Options.js). It is always filed with this box empty.
//   hands back flags.ch05_readPrecedent, flags.ch05_grievance; flags.ch05_sawNotarize is set by the Options page.
//   ?fast=1    it fills itself in. `__slime.paperwork = 'play'` leaves it to the player even then; `'auto'` always fills it.
// The rules and the words are engine/Paperwork.js. Nothing here can be failed, and nothing is timed.
import Phaser from 'phaser';
import { services } from '../engine/services.js';
import { audioCall } from '../engine/Audio.js';
import Window from '../ui/Window.js';
import { runOptions } from '../ui/Options.js';
import { smallText, registerSmallType } from '../ui/SmallType.js';
import { COLORS, LINE_H, FONT_SIZE, textStyle, wrapWords } from '../ui/theme.js';
import { UI_KEY } from '../ui/atlas.js';
import { WIDTH, HEIGHT, PARAMS } from '../config.js';
import { VIOLATIONS, PAGES, CASES, PRECEDENT_LINE, STAMPS, PAGES_PER_STAMP, COUNTS, TRAY, TRAY_WRONG, NOTARY, stampPage } from '../engine/Paperwork.js';

const BOOK = { x: 8, y: 20, w: 112, h: 132 };
const FORM = { x: 128, y: 12, w: 120, h: 148 };
const HELP = { x: 8, y: 176, w: 240, h: 40 };
const INK = '#141018';
const HOLD_MS = 700;
const PAPER = 0xf8f0d8;

export default class PaperworkScene extends Phaser.Scene {
  constructor() { super({ key: 'Paperwork' }); }

  init(data) {
    this.onDone = data && data.onDone;
    this.finished = false;
    this.part = null;
    this.waiting = null;
    this.page = 0;
    this.sel = 0;
    this.filled = [];
    this.stamped = 0;
    this.left = [];
    this.right = [];
  }

  create() {
    this.cameras.main.roundPixels = true;
    registerSmallType(this);
    services.state.set('flags.ch05_grievance', true);
    this.buildDesk();
    services.ui.fade('in', PARAMS.fast ? 60 : 200);
    services.input.consume();
    this.run().catch((err) => { console.error('[paperwork]', err && err.stack ? err.stack : err); this.finish(); });
  }

  get ui() { return services.ui; }

  forced() { return typeof window !== 'undefined' && window.__slime ? window.__slime.paperwork : null; }

  // ---- the desk ------------------------------------------------------------------------------------------

  /** Phone books under a clipboard under one bulb. */
  buildDesk() {
    this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x302018, 1).setOrigin(0, 0);
    for (let y = 0; y < HEIGHT; y += 14) this.add.rectangle(0, y, WIDTH, 1, 0x48281c, 1).setOrigin(0, 0);
    // The binder: a cover, a page, nine tabs down the outside edge.
    this.add.rectangle(BOOK.x - 3, BOOK.y - 3, BOOK.w + 6, BOOK.h + 6, 0x203050, 1).setOrigin(0, 0);
    this.add.rectangle(BOOK.x, BOOK.y, BOOK.w, BOOK.h, PAPER, 1).setOrigin(0, 0);
    this.tabs = PAGES.map((_, i) => this.add.rectangle(BOOK.x + BOOK.w - 1, BOOK.y + 6 + i * 13, 5, 10, 0xb8a878, 1).setOrigin(0, 0));
    // The clipboard and the form.
    this.add.rectangle(FORM.x - 4, FORM.y - 6, FORM.w + 8, FORM.h + 12, 0x7c4c2c, 1).setOrigin(0, 0);
    this.add.rectangle(FORM.x, FORM.y, FORM.w, FORM.h, 0xf8f8f8, 1).setOrigin(0, 0);
    this.add.rectangle(FORM.x + 40, FORM.y - 10, 40, 10, 0xa8a8b8, 1).setOrigin(0, 0);
    this.add.rectangle(FORM.x + 52, FORM.y - 8, 16, 3, 0x5c6068, 1).setOrigin(0, 0);
    this.help = new Window(this, HELP.x, HELP.y, HELP.w, HELP.h, {});
    this.help.open(true);
    this.helpText = this.add.text(HELP.x + 8, HELP.y + 9, '', textStyle(COLORS.tip, { lineSpacing: LINE_H - FONT_SIZE - 2 })).setDepth(this.help.depth !== undefined ? this.help.depth + 10 : 2000);
    this.cursor = this.add.image(0, 0, UI_KEY, 'cursor').setOrigin(0, 0).setDepth(30).setVisible(false);
  }

  setHelp(a, b = '') { this.helpText.setText([a, b].join('\n')); }

  small(list, x, y, text, color = INK) { const t = smallText(this, x, y, text, color); t.setDepth(10); list.push(t); return t; }
  big(list, x, y, text, color = INK) { const t = this.add.text(x, y, text, textStyle(color)).setDepth(10); list.push(t); return t; }
  wipe(list) { for (const o of list) o.destroy(); list.length = 0; }

  /** The by-law on the left. */
  drawPage() {
    this.wipe(this.left);
    const p = PAGES[this.page];
    this.tabs.forEach((t, i) => t.setFillStyle(i === this.page ? 0xff5fd2 : 0xb8a878, 1));
    if (p.ring) {
      // Somebody's cup.
      const g = this.add.graphics().setDepth(10);
      g.lineStyle(3, 0xb89868, 1); g.strokeCircle(BOOK.x + 56, BOOK.y + 66, 26);
      g.lineStyle(1, 0x987848, 1); g.strokeCircle(BOOK.x + 57, BOOK.y + 66, 23);
      this.left.push(g);
      return;
    }
    this.big(this.left, BOOK.x + 8, BOOK.y + 10, p.code, '#a02828');
    let y = BOOK.y + 26;
    for (const l of wrapWords(p.title, 16, 4)) { this.small(this.left, BOOK.x + 8, y, l); y += 10; }
    const rule = this.add.rectangle(BOOK.x + 8, y + 2, BOOK.w - 20, 1, 0xb8a878, 1).setOrigin(0, 0).setDepth(10);
    this.left.push(rule);
    y += 8;
    for (const l of wrapWords(`"${p.text}"`, 16, 5)) { this.small(this.left, BOOK.x + 8, y, l, '#404058'); y += 10; }
  }

  /** The case card on the left. */
  drawCase() {
    this.wipe(this.left);
    this.tabs.forEach((t) => t.setFillStyle(0xb8a878, 1));
    let top = BOOK.y + 6;
    CASES.forEach((c, i) => {
      const on = i === this.sel;
      const y = top;
      const h = on ? 62 : 25;
      top += h + 4;
      this.left.push(this.add.rectangle(BOOK.x + 4, y, BOOK.w - 12, h, on ? 0xf8f8f8 : 0xe0d4b0, 1).setOrigin(0, 0).setDepth(9).setStrokeStyle(1, on ? 0xff5fd2 : 0xb8a878));
      const lines = wrapWords(c.title, 16, 2);
      lines.forEach((l, k) => this.small(this.left, BOOK.x + 8, y + 3 + k * 9, l, on ? INK : '#706850'));
      if (on) c.lines.flatMap((l) => wrapWords(l, 16, 2)).slice(0, 5 - lines.length + 1).forEach((l, k) => this.small(this.left, BOOK.x + 8, y + 5 + (lines.length + k) * 9, l, '#a02828'));
    });
  }

  /** The form on the right, as far as it has got. */
  drawForm() {
    this.wipe(this.right);
    const x = FORM.x + 6;
    this.small(this.right, x, FORM.y + 5, 'FORMAL GRIEVANCE');
    this.right.push(this.add.rectangle(x, FORM.y + 14, FORM.w - 12, 1, 0x141018, 1).setOrigin(0, 0).setDepth(10));
    let y = FORM.y + 18;
    this.small(this.right, x, y, 'A. VIOLATIONS', '#5c6068'); y += 10;
    VIOLATIONS.forEach((v, i) => {
      const live = this.part === 'A' && i === this.filled.length;
      this.right.push(this.add.rectangle(x, y, FORM.w - 12, live ? 30 : 21, live ? 0xffe0f4 : 0xf0f0f4, 1).setOrigin(0, 0).setDepth(9).setStrokeStyle(1, live ? 0xff5fd2 : 0xc8ccd4));
      if (i < this.filled.length) {
        this.small(this.right, x + 3, y + 2, wrapWords(v.text, 17, 1)[0].slice(0, 17), '#a8a8b8');
        this.big(this.right, x + 58, y + 11, this.filled[i], '#a02828');
      } else if (live) wrapWords(v.text, 17, 3).forEach((l, k) => this.small(this.right, x + 3, y + 2 + k * 9, l));
      y += live ? 33 : 24;
    });
    this.small(this.right, x, y, 'B. PRECEDENT', '#5c6068'); y += 10;
    if (this.precedent) this.small(this.right, x, y, 'v. FOURTH STATE', '#a02828');
    y += 11;
    this.small(this.right, x, y, 'C. NOTARY', '#5c6068');
    this.right.push(this.add.rectangle(x + 62, y - 1, 46, 14, 0xf8f8f8, 1).setOrigin(0, 0).setDepth(9).setStrokeStyle(1, this.part === 'C' ? 0xff5fd2 : 0xc8ccd4));
    this.small(this.right, x + 64, y + 2, 'STAMP', '#c8ccd4');
  }

  /** The tray at the left: four stamps, and [File it]. */
  drawTray() {
    this.wipe(this.left);
    [...TRAY, '[File it]'].forEach((label, i) => {
      const y = BOOK.y + 10 + i * 22 + (i === TRAY.length ? 6 : 0);
      if (i < TRAY.length) this.left.push(this.add.rectangle(BOOK.x + 18, y - 4, 84, 16, 0xe0d4b0, 1).setOrigin(0, 0).setDepth(9).setStrokeStyle(1, 0xa02828));
      this.big(this.left, BOOK.x + 22, y, label, i < TRAY.length ? '#a02828' : INK);
    });
    this.cursor.setVisible(true).setPosition(BOOK.x + 6, BOOK.y + 10 + this.sel * 22 + (this.sel === TRAY.length ? 6 : 0));
  }

  // ---- the parts ----------------------------------------------------------------------------------------

  async run() {
    const forced = this.forced();
    if (forced === 'auto' || (PARAMS.fast && forced !== 'play') || (this.ui && this.ui.autoAdvance)) return this.fillItself();
    await this.partA();
    await this.partB();
    await this.forty();
    await this.partC();
    return this.finish();
  }

  /** The form fills itself in (tests, and ?fast=1): every part is seen, and nothing is asked. */
  async fillItself() {
    this.part = 'A';
    for (const v of VIOLATIONS) {
      this.page = PAGES.findIndex((p) => p.code === v.page);
      this.drawPage(); this.drawForm();
      await this.wait(120);
      this.stampA(v.page);
    }
    this.part = 'B'; this.sel = CASES.findIndex((c) => c.precedent);
    this.drawCase(); this.drawForm();
    await this.readPrecedent();
    this.part = 'pages';
    for (let i = 0; i < STAMPS; i++) { await this.flip(i); }
    this.part = 'C'; this.sel = TRAY.length;
    this.drawTray(); this.drawForm();
    await this.shannon(NOTARY.open);
    await this.shannon(NOTARY.nudge);
    await this.exchange();
    return this.finish();
  }

  stampA(code) {
    this.filled.push(code);
    audioCall('sfx', 'stamp', { volume: 0.5 });
    this.drawForm();
  }

  async partA() {
    this.part = 'A';
    let tries = 0;
    this.drawPage(); this.drawForm();
    this.setHelp('LEFT, RIGHT: turn the page.', 'CONFIRM: stamp what fits.');
    while (this.filled.length < VIOLATIONS.length && !this.finished) {
      const a = await this.nextPress(['left', 'right', 'confirm']);
      if (a === 'left' || a === 'right') {
        this.page = (this.page + (a === 'right' ? 1 : PAGES.length - 1)) % PAGES.length;
        this.drawPage();
        continue;
      }
      const r = stampPage(this.filled.length, this.page, tries);
      if (r.ok) { this.stampA(PAGES[this.page].code); tries = 0; continue; }
      tries += 1;
      await this.shannon(r.says);
      if (r.turn !== null) { this.page = r.turn; this.drawPage(); }
    }
  }

  async partB() {
    this.part = 'B';
    this.sel = 0;
    this.drawCase(); this.drawForm();
    this.setHelp('UP, DOWN: the drawer.', 'CONFIRM: put it on the form.');
    while (!this.precedent && !this.finished) {
      const a = await this.nextPress(['up', 'down', 'confirm']);
      if (a !== 'confirm') { this.sel = (this.sel + (a === 'down' ? 1 : CASES.length - 1)) % CASES.length; this.drawCase(); continue; }
      const c = CASES[this.sel];
      if (c.precedent) await this.readPrecedent();
      else await this.shannon(c.wrong);
    }
  }

  /** The third card. It is on the form whether or not anybody reads it twice. */
  async readPrecedent() {
    const c = CASES.find((x) => x.precedent);
    this.precedent = true;
    services.state.set('flags.ch05_readPrecedent', true);
    this.drawForm();
    await this.ui.say({ who: 'narrator', text: `${c.title} ${c.lines.join(' ')}` });
    await this.shannon(PRECEDENT_LINE);
    if (services.state.flags.ch04_linerNotes) await this.ui.say({ who: 'lucky', small: true, text: 'They were on the board.' });
  }

  async forty() {
    this.part = 'pages';
    this.wipe(this.left);
    this.drawForm();
    this.setHelp('Forty pages, all initialed.', 'Hold CONFIRM.');
    const ring = this.add.rectangle(BOOK.x + 16, BOOK.y + 100, 0, 6, 0xff5fd2, 1).setOrigin(0, 0).setDepth(12);
    const trough = this.add.rectangle(BOOK.x + 15, BOOK.y + 99, 82, 8, 0xe0d4b0, 1).setOrigin(0, 0).setDepth(11);
    this.ring = ring;
    for (let i = 0; i < STAMPS && !this.finished; i++) {
      this.big(this.left, BOOK.x + 16, BOOK.y + 40, `PAGE ${i * PAGES_PER_STAMP + 1}`);
      await this.hold();
      await this.flip(i);
      this.wipe(this.left);
    }
    ring.destroy();
    trough.destroy();
    if (this.count) this.count.destroy();
  }

  /** Eight pages go over, and somebody counts. */
  async flip(i) {
    this.stamped = i + 1;
    for (let k = 0; k < PAGES_PER_STAMP; k++) {
      const leaf = this.add.rectangle(BOOK.x + BOOK.w - 4, BOOK.y + 2, 8, BOOK.h - 4, k % 2 ? 0xf8f0d8 : 0xe8dcb8, 1).setOrigin(1, 0).setDepth(14);
      this.tweens.add({ targets: leaf, x: BOOK.x + 10, duration: PARAMS.fast ? 40 : 90, onComplete: () => leaf.destroy() });
      await this.wait(PARAMS.fast ? 8 : 40);
    }
    audioCall('sfx', 'page_turn', { volume: 0.4 });
    if (this.count) this.count.destroy(); // one count at a time, and none left over the tray
    const t = smallText(this, BOOK.x + 12, BOOK.y + 118, COUNTS[i], '#404058');
    t.setDepth(15);
    this.count = t;
    this.time.delayedCall(700, () => t.destroy());
    await this.wait(200);
  }

  async partC() {
    this.part = 'C';
    this.sel = 0;
    this.drawTray(); this.drawForm();
    this.setHelp('UP, DOWN, CONFIRM: the tray.', 'The pause key still works.');
    await this.shannon(NOTARY.open);
    let nudged = false;
    while (!this.finished) {
      const a = await this.nextPress(['up', 'down', 'confirm', 'menu']);
      const n = TRAY.length + 1;
      if (a === 'menu') { await runOptions(this.ui, services.settings, () => this.finished, services.state); services.input.consume(); continue; }
      if (a !== 'confirm') { this.sel = (this.sel + (a === 'down' ? 1 : n - 1)) % n; this.drawTray(); continue; }
      if (this.sel < TRAY.length) { await this.shannon(TRAY_WRONG[this.sel]); continue; }
      const saw = !!services.state.flags.ch05_sawNotarize;
      if (!saw && !nudged) { nudged = true; await this.shannon(NOTARY.nudge); continue; }
      await this.exchange();
      return;
    }
  }

  async exchange() { for (const [who, text] of NOTARY.exchange) await this.ui.say({ who, text, ...(who === 'shannon' ? { portrait: 'shannon_notes' } : {}) }); }

  shannon(text) { return this.ui.say({ who: 'shannon', portrait: 'shannon_notes', text }); }

  // ---- input --------------------------------------------------------------------------------------------

  /** The next press of one of these. */
  nextPress(actions) { return new Promise((resolve) => { services.input.consume(); this.waiting = { actions, resolve }; }); }

  /** A held confirm. Letting go early starts it again. */
  hold() { return new Promise((resolve) => { this.holding = { ms: 0, resolve }; }); }

  update(time, delta) {
    const input = services.input;
    if (this.finished || (this.ui && this.ui.isBusy())) return;
    if (this.waiting) {
      const a = this.waiting.actions.find((x) => input.justPressed(x));
      if (a) { const w = this.waiting; this.waiting = null; if (a !== 'menu') audioCall('sfx', 'cursor'); w.resolve(a); }
    }
    if (this.holding) {
      const h = this.holding;
      h.ms = input.isDown('confirm') ? h.ms + Math.min(100, delta) : 0;
      if (this.ring) this.ring.width = Math.round((80 * Math.min(HOLD_MS, h.ms)) / HOLD_MS);
      if (h.ms >= HOLD_MS) { this.holding = null; if (this.ring) this.ring.width = 0; h.resolve(); }
    }
  }

  wait(ms) { return new Promise((resolve) => this.time.delayedCall(PARAMS.fast ? Math.min(ms, 60) : ms, resolve)); }

  debugState() { return { part: this.part, page: this.page, sel: this.sel, filled: [...this.filled], stamped: this.stamped, precedent: !!this.precedent, waiting: !!this.waiting, holding: !!this.holding }; }

  async finish() {
    if (this.finished) return;
    this.finished = true;
    await this.ui.fade('out', PARAMS.fast ? 60 : 250);
    const cb = this.onDone;
    this.scene.stop();
    if (cb) cb({ set: { 'flags.ch05_readPrecedent': true } });
    this.ui.fade('in', PARAMS.fast ? 60 : 250);
  }
}
