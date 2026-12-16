// NetworkingScene (docs/chapters/CH03_DESIGN.md "Networking"): Diego pitches a Tech-Bro at the hors d'oeuvres table.
// Launched by {"scene": "networking"} through ExploreScene.runSpecialScene('Networking', data); calls onDone({ set })
// and stops itself.
//
//   data       `intro`: the lines the scene opens on, [{ who, text, portrait? }] (CS3-27 step 1; they live in the
//              script so the comic's words stay in the data).
//   the bar    ROI, 0 to 100, starting at 20, across the top.
//   exchanges  (the rules and the words are engine/Networking.js) he says a line from PROMPTS in a balloon over his head; three replies on a list under the table.
//              Sincere raises the bar 18 to 25, jargon lowers it 10, "..." raises it 5. Six prompts, in order, then
//              around again. With Diego's Sincerity node the sincere reply carries the small potato.
//   the end    the bar full, or ten exchanges whatever it says ("He talks himself into it."). No fail state.
//   hands back vars.ch03_roi (where play left the bar, 0 to 100), flags.ch03_roiByPlay (the bar was filled by play,
//              not by the ten-exchange rule; the gift bag reads it) and vars.ch03_pitches (exchanges played).
//   ?fast=1    the pitch makes itself in 2 seconds. `__slime.networking = 'sincere' | 'jargon'` resolves it at once
//              (filled by play, or by the rule after ten jargon answers); `'play'` leaves it to the player even
//              under ?fast=1. With the UI on auto-advance and nothing forced, the list picks the sincere reply.
import Phaser from 'phaser';
import { services } from '../engine/services.js';
import { audioCall } from '../engine/Audio.js';
import { dressedSheet } from '../engine/Gear.js';
import Window from '../ui/Window.js';
import { CHAR_W, LINE_H, FONT_SIZE, COLORS, DEPTH, textStyle, wrapWords } from '../ui/theme.js';
import { UI_KEY } from '../ui/atlas.js';
import { potatoMark } from '../ui/BattleHUD.js';
import { WIDTH, PARAMS } from '../config.js';
import { ROI_START, ROI_FULL, MAX_EXCHANGES, PROMPTS, MERCY_LINE, pitchStep, pitchReaction, pitchReplies } from '../engine/Networking.js';

const BAR = { x: 36, y: 8, w: 212, h: 8 };
const BALLOON = { x: 96, y: 22, w: 152, h: 34 };
const LIST = { x: 8, y: 122, w: 240, pad: 8, cursorW: 10 };
const DIEGO = { x: 36, y: 52 };
const TECHBRO = { x: 188, y: 52 };
const TABLE = { x: 76, y: 100, w: 104, h: 14 };

export default class NetworkingScene extends Phaser.Scene {
  constructor() { super({ key: 'Networking' }); }

  init(data) {
    this.onDone = data && data.onDone;
    this.intro = Array.isArray(data && data.intro) ? data.intro : [];
    this.finished = false;
    this.roi = ROI_START;
    this.shown = ROI_START;
    this.exchanges = 0;
    this.sincereCount = 0;
    this.byPlay = false;
    this.listItems = [];
    this.listSel = 0;
    this.listResolve = null;
    this.listObjs = [];
  }

  create() {
    this.cameras.main.roundPixels = true;
    this.buildStage();
    this.buildBar();
    services.ui.fade('in', PARAMS.fast ? 60 : 200);
    services.input.consume();
    this.run();
  }

  /** The gala at the hors d'oeuvres table: white wall, glass, one green. Diego left, the Tech-Bro right. */
  buildStage() {
    this.add.rectangle(0, 0, WIDTH, 112, 0xf0f0f8, 1).setOrigin(0, 0).setDepth(0);
    for (let x = 8; x < WIDTH; x += 48) this.add.rectangle(x, 28, 32, 60, 0xa8d8f0, 1).setOrigin(0, 0).setDepth(0).setStrokeStyle(1, 0xc8c8d0);
    this.add.rectangle(0, 112, WIDTH, 112, 0xc8c8d0, 1).setOrigin(0, 0).setDepth(0);
    this.add.rectangle(212, 88, 12, 24, 0x2c8c3c, 1).setOrigin(0, 0).setDepth(1); // the one green
    this.add.rectangle(TABLE.x, TABLE.y, TABLE.w, TABLE.h, 0xf8f8f8, 1).setOrigin(0, 0).setDepth(3).setStrokeStyle(1, 0x8888a0);
    this.add.rectangle(TABLE.x + 36, TABLE.y - 3, 32, 3, 0xb8b8c8, 1).setOrigin(0, 0).setDepth(3); // the tray
    const party = services.state && services.state.party;
    const manifest = services.data && services.data.manifest;
    const diegoEquip = party && party.get && party.get('diego') ? party.get('diego').equip : null;
    this.diego = this.person('diego', DIEGO, 'right', manifest, diegoEquip, 0x6c2828);
    this.techbro = this.person('npc_techbro', TECHBRO, 'left', manifest, null, 0x405068);
    // The appetizer floats beside Diego's hand. It always has.
    const app = this.textures.exists('obj_appetizer');
    this.appetizer = app
      ? this.add.image(DIEGO.x + 34, DIEGO.y + 30, 'obj_appetizer', 0).setOrigin(0, 0).setDepth(6)
      : this.add.rectangle(DIEGO.x + 34, DIEGO.y + 30, 5, 3, 0xe8c890, 1).setOrigin(0, 0).setDepth(6);
    this.tweens.add({ targets: this.appetizer, y: this.appetizer.y - 1, duration: 600, yoyo: true, repeat: -1, ease: 'Stepped' });
    // AR glasses: a lit band over his eyes with a pixel that scrolls across it.
    const gx = TECHBRO.x + 8, gy = TECHBRO.y + 14;
    this.glasses = this.add.rectangle(gx, gy, 16, 2, 0x40e0f0, 1).setOrigin(0, 0).setDepth(7);
    this.glassDot = this.add.rectangle(gx, gy, 2, 2, 0xf8f8f8, 1).setOrigin(0, 0).setDepth(8);
    this.time.addEvent({ delay: 90, loop: true, callback: () => { this.glassDot.x = gx + ((this.glassDot.x - gx + 2) % 16); } });
  }

  /** A guest at 2x: the map sheet when it is drawn (dressed in what they wear), a plain figure when it is not. */
  person(sheet, at, facing, manifest, equip, color) {
    if (this.textures.exists(sheet)) {
      const key = equip && manifest ? dressedSheet(this, manifest, sheet, equip) : sheet;
      const s = this.add.sprite(at.x, at.y, key, 0).setOrigin(0, 0).setScale(2).setDepth(5);
      const anim = `${key}_idle_${facing}`;
      if (this.anims.exists(anim)) s.play(anim);
      return s;
    }
    const g = this.add.container(at.x, at.y).setDepth(5);
    g.add(this.add.rectangle(8, 0, 16, 16, 0xe8b890, 1).setOrigin(0, 0));
    g.add(this.add.rectangle(4, 16, 24, 36, color, 1).setOrigin(0, 0));
    g.add(this.add.rectangle(6, 52, 20, 8, 0x181820, 1).setOrigin(0, 0));
    return g;
  }

  buildBar() {
    this.add.text(8, BAR.y, 'ROI', textStyle(COLORS.text)).setDepth(20);
    this.add.rectangle(BAR.x - 1, BAR.y - 1, BAR.w + 2, BAR.h + 2, 0x181820, 1).setOrigin(0, 0).setDepth(19).setStrokeStyle(1, 0xf8f8f8);
    this.barFill = this.add.rectangle(BAR.x, BAR.y, 0, BAR.h, 0x39ff8a, 1).setOrigin(0, 0).setDepth(20);
    this.drawBar(this.roi);
  }

  drawBar(v) {
    this.shown = Math.max(0, Math.min(ROI_FULL, Math.round(v)));
    this.barFill.width = Math.round((BAR.w * this.shown) / ROI_FULL);
  }

  /** Slide the bar to `to` in whole points. */
  moveBar(to, ms = 400) {
    const from = { v: this.shown };
    return new Promise((resolve) => {
      this.tweens.add({
        targets: from, v: Math.max(0, Math.min(ROI_FULL, to)), duration: PARAMS.fast ? Math.min(ms, 80) : ms,
        onUpdate: () => this.drawBar(from.v),
        onComplete: () => { this.drawBar(from.v); resolve(); },
      });
    });
  }

  forced() {
    return typeof window !== 'undefined' && window.__slime ? window.__slime.networking : null;
  }

  async run() {
    const forced = this.forced();
    if (forced === 'sincere') { this.roi = ROI_FULL; this.byPlay = true; this.exchanges = 4; this.sincereCount = 4; this.drawBar(ROI_FULL); return this.finish(); }
    if (forced === 'jargon') {
      this.exchanges = MAX_EXCHANGES;
      this.roi = 0;
      this.drawBar(0);
      await services.ui.say({ who: 'narrator', text: MERCY_LINE });
      await this.moveBar(ROI_FULL, 300);
      return this.finish();
    }
    for (const line of this.intro) {
      if (this.finished) return;
      await services.ui.say({ ...line });
    }
    if (PARAMS.fast && forced !== 'play') {
      // The pitch makes itself: the bar climbs to full in two seconds, as if every answer were sincere.
      this.byPlay = true;
      this.exchanges = 4;
      this.sincereCount = 4;
      this.roi = ROI_FULL;
      await this.moveBar(ROI_FULL, 2000);
      return this.finish();
    }
    while (!this.finished && this.roi < ROI_FULL && this.exchanges < MAX_EXCHANGES) await this.exchange();
    if (this.finished) return;
    if (this.roi >= ROI_FULL) this.byPlay = true;
    else {
      await services.ui.say({ who: 'narrator', text: MERCY_LINE });
      await this.moveBar(ROI_FULL, 600);
    }
    this.finish();
  }

  /** One exchange: his line, three replies, Diego's answer, the bar, his answer to it. */
  async exchange() {
    const n = this.exchanges;
    this.showBalloon(PROMPTS[n % PROMPTS.length].says);
    audioCall('sfx', 'text_blip');
    // The honest reply is not always on top (engine/Networking.js). With Sincerity it carries the small potato.
    const mark = this.hasSincerity();
    const items = pitchReplies(n).map((it) => ({ ...it, mark: mark && it.kind === 'sincere' }));
    const pick = items[await this.pickReply(items)];
    this.hideBalloon();
    this.exchanges += 1;
    if (pick.kind === 'silence') {
      audioCall('sfx', 'squelch', { volume: 0.5 }); // Diego keeps eating
      await this.wait(400);
    } else {
      await services.ui.say({ who: 'diego', text: pick.label });
    }
    const reaction = pitchReaction(pick.kind, this.sincereCount);
    this.roi = pitchStep(this.roi, pick.kind, n);
    if (pick.kind === 'sincere') { this.sincereCount += 1; audioCall('sfx', 'toon_up'); }
    else if (pick.kind === 'jargon') audioCall('sfx', 'miss');
    await this.moveBar(this.roi);
    await services.ui.say({ who: 'techbro', text: reaction });
  }

  hasSincerity() {
    const party = services.state && services.state.party;
    const d = party && party.get ? party.get('diego') : null;
    return !!(d && (d.nodes || []).includes('sincerity'));
  }

  wait(ms) { return new Promise((resolve) => this.time.delayedCall(PARAMS.fast ? Math.min(ms, 60) : ms, resolve)); }

  showBalloon(text) {
    this.hideBalloon();
    const cols = Math.floor((BALLOON.w - 16) / CHAR_W);
    const lines = wrapWords(text, cols, 2);
    this.balloon = new Window(this, BALLOON.x, BALLOON.y, BALLOON.w, BALLOON.h, { depth: DEPTH.WINDOW });
    this.balloon.open(true);
    this.balloonText = this.add.text(BALLOON.x + 8, BALLOON.y + 6, lines.join('\n'), textStyle(COLORS.text, { lineSpacing: LINE_H - FONT_SIZE - 2 })).setDepth(DEPTH.WINDOW + 2);
  }

  hideBalloon() {
    this.balloon?.destroy();
    this.balloonText?.destroy();
    this.balloon = this.balloonText = null;
  }

  /**
   * The reply list under the table: each reply wrapped to the window, a hand cursor, the small potato after the
   * sincere one when Diego has Sincerity. Resolves the index picked. Cancel does nothing: there is no walking away.
   */
  pickReply(items) {
    const cols = Math.floor((LIST.w - LIST.pad * 2 - LIST.cursorW) / CHAR_W);
    const wrapped = items.map((it) => wrapWords(it.label, cols, 3));
    const rows = wrapped.reduce((a, w) => a + w.length, 0);
    const h = LIST.pad * 2 + rows * LINE_H - 2;
    const y = Math.min(LIST.y, 216 - h);
    const win = new Window(this, LIST.x, y, LIST.w, h, { depth: DEPTH.MENU });
    win.open(true);
    this.listObjs = [win];
    this.rowY = [];
    let ly = y + LIST.pad + 2;
    wrapped.forEach((lines, i) => {
      this.rowY.push(ly);
      const tx = LIST.x + LIST.pad + LIST.cursorW;
      this.listObjs.push(this.add.text(tx, ly, lines.join('\n'), textStyle(COLORS.text, { lineSpacing: LINE_H - FONT_SIZE - 2 })).setDepth(DEPTH.MENU + 2));
      if (items[i].mark) {
        const last = lines[lines.length - 1] || '';
        this.listObjs.push(...potatoMark(this, tx + last.length * CHAR_W + 4, ly + (lines.length - 1) * LINE_H, DEPTH.MENU + 2));
      }
      ly += lines.length * LINE_H;
    });
    this.cursor = this.add.image(0, 0, UI_KEY, 'cursor').setOrigin(0, 0).setDepth(DEPTH.MENU + 3);
    this.listObjs.push(this.cursor);
    this.listItems = items;
    this.listSel = 0;
    this.placeCursor();
    return new Promise((resolve) => {
      this.listResolve = resolve;
      if (services.ui.autoAdvance) {
        const i = items.findIndex((it) => it.kind === 'sincere');
        this.time.delayedCall(60, () => this.choose(i));
      }
    });
  }

  placeCursor() {
    if (this.cursor) this.cursor.setPosition(LIST.x + LIST.pad, this.rowY[this.listSel]);
  }

  choose(i) {
    const r = this.listResolve;
    if (!r) return;
    this.listResolve = null;
    audioCall('sfx', 'confirm');
    for (const o of this.listObjs) o.destroy();
    this.listObjs = [];
    this.cursor = null;
    r(i);
  }

  update() {
    if (!this.listResolve) return;
    const input = services.input;
    const n = this.listItems.length;
    if (input.justPressed('up')) { this.listSel = (this.listSel + n - 1) % n; audioCall('sfx', 'cursor'); this.placeCursor(); }
    else if (input.justPressed('down')) { this.listSel = (this.listSel + 1) % n; audioCall('sfx', 'cursor'); this.placeCursor(); }
    else if (input.justPressed('confirm')) this.choose(this.listSel);
  }

  async finish() {
    if (this.finished) return;
    this.finished = true;
    this.hideBalloon();
    const set = {
      'vars.ch03_roi': Math.max(0, Math.min(ROI_FULL, Math.round(this.roi))),
      'flags.ch03_roiByPlay': !!this.byPlay,
      'vars.ch03_pitches': this.exchanges,
    };
    await this.wait(400);
    await services.ui.fade('out', PARAMS.fast ? 60 : 250);
    const cb = this.onDone;
    this.scene.stop();
    if (cb) cb({ set });
    services.ui.fade('in', PARAMS.fast ? 60 : 250);
  }
}
