// The Status page of the pause menu: one member to a page. Left and right (or up and down) turn to the next member,
// confirm or cancel goes back. The page is drawn from plain data (scenes/MenuScene.js `statusPages`).
import Window from './Window.js';
import { COLORS, sfx, textStyle, wrapWords } from './theme.js';
import { smallText, smallPitch } from './SmallType.js';
import { AMP_COLOR, HINT_BOX, HP_COLOR, PAGE, drawBar, pageDepth } from './MenuFrame.js';

const AUTO_MS = 60;
const LEFT = PAGE.x + 10;
const RIGHT = PAGE.x + PAGE.w - 10;

export default class StatusPage {
  /**
   * @param {import('../scenes/UIScene.js').default} ui
   * @param {{id:string,name:string,level:number,sprite:string|null,hp:number,maxHp:number,amp:number,maxAmp:number,
   *          stats:[string,number][],gear:[string,string][],note:string}[]} pages
   * @param {{index?: number}} [memory] the page it was left on
   */
  constructor(ui, pages, memory = {}) {
    this.ui = ui;
    this.pages = pages;
    this.memory = memory;
    this.i = Math.max(0, Math.min(pages.length - 1, memory.index | 0));
    this.objs = [];
    this.state = 'idle';
    this._resolve = null;
    this._auto = null;
  }

  show() {
    return new Promise((resolve) => {
      this._resolve = resolve;
      this.state = 'open';
      this._draw();
      if (this.ui.autoAdvance) this._auto = this.ui.time.delayedCall(AUTO_MS, () => { this._auto = null; this._close(); });
    });
  }

  _clear() {
    for (const o of this.objs) o.destroy();
    this.objs = [];
  }

  _draw() {
    this._clear();
    const { ui } = this;
    const p = this.pages[this.i];
    const depth = pageDepth(1);
    const add = (o, d = 2) => { this.objs.push(o.setDepth(depth + d)); return o; };
    const text = (x, y, s, color = COLORS.text) => add(ui.add.text(x, y, String(s), textStyle(color)));
    const small = (x, y, s, color = COLORS.text) => add(smallText(ui, x, y, String(s), color));
    const smallRight = (x, y, s, color) => small(x - String(s).length * smallPitch(ui), y, s, color);
    for (const box of [PAGE, HINT_BOX]) add(new Window(ui, box.x, box.y, box.w, box.h, { depth }), 0).open(true);
    const g = add(ui.add.graphics(), 1);
    const y = PAGE.y + 10;
    if (p.sprite && ui.textures.exists(p.sprite)) add(ui.add.image(LEFT + 18, y + 46, p.sprite, 0).setOrigin(0.5, 1).setScale(2));
    const x = LEFT + 46;
    text(x, y, p.name, COLORS.pink);
    text(x + (p.name.length + 1) * 8, y, `Lv${p.level}`);
    if (this.pages.length > 1) smallRight(RIGHT, y, `< ${this.i + 1}/${this.pages.length} >`, COLORS.tip);
    const meter = (row, label, v, max, color) => {
      text(x, row, label, COLORS.tip);
      text(x + 32, row, `${v}/${max}`);
      drawBar(g, x + 100, row + 2, RIGHT - x - 100, v, max, color);
    };
    meter(y + 16, 'HP', p.hp, p.maxHp, HP_COLOR);
    meter(y + 30, 'AMP', p.amp, p.maxAmp, AMP_COLOR);
    p.stats.forEach(([label, v], k) => {
      const sx = LEFT + (k % 4) * 56;
      text(sx, y + 56, label, COLORS.tip);
      text(sx, y + 68, v);
    });
    g.fillStyle(0x5c6068, 1);
    g.fillRect(LEFT, y + 86, RIGHT - LEFT, 1);
    // Four slots. A guitar with a second sticker makes five, and they sit closer.
    const [gearY, gearH] = p.gear.length > 4 ? [y + 91, 10] : [y + 94, 12];
    p.gear.forEach(([slot, name], k) => {
      small(LEFT, gearY + k * gearH, slot, COLORS.tip);
      small(LEFT + 66, gearY + k * gearH, name, name === '-' ? COLORS.disabled : COLORS.text);
    });
    const cols = Math.floor((HINT_BOX.w - 16) / 8);
    add(ui.add.text(HINT_BOX.x + 8, HINT_BOX.y + 8, wrapWords(p.note, cols, 3).join('\n'), textStyle(COLORS.text, { lineSpacing: 2 })));
    this.memory.index = this.i;
  }

  onAction(action) {
    if (this.state !== 'open') return;
    if (action === 'confirm' || action === 'cancel') { sfx('cancel'); this._close(); return; }
    if (this.pages.length < 2) return;
    const dir = action === 'right' || action === 'down' ? 1 : -1;
    this.i = (this.i + dir + this.pages.length) % this.pages.length;
    sfx('cursor');
    this._draw();
  }

  _close() {
    if (this.state !== 'open') return;
    this.state = 'closed';
    if (this._auto) { this._auto.remove(); this._auto = null; }
    this._clear();
    const r = this._resolve;
    this._resolve = null;
    if (r) r();
  }

  forceClose() { this._close(); }

  debugState() {
    const p = this.pages[this.i];
    return { type: 'status', state: this.state, i: this.i, pages: this.pages.length, member: p.id, level: p.level, hp: p.hp, maxHp: p.maxHp, stats: Object.fromEntries(p.stats), gear: p.gear, note: p.note };
  }
}
