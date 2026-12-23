// What stays on screen while the pause menu or the debug menu is open: a dark sheet over the map, the panes beside
// the lists, and one line of keys along the bottom. It takes no input. The lists are ui/ListMenu.js, drawn over it at
// the depths below, and every one of them puts its hint in the same place (HINT_BOX).
import Window from './Window.js';
import { COLORS, SCREEN_W, SCREEN_H, textStyle } from './theme.js';
import { smallText, smallPitch } from './SmallType.js';

const DEPTH_FRAME = 960;
/** Depth of a list opened from the menu (0), from a page (1), from a list on that page (2). All sit under dialogue. */
export const pageDepth = (level = 0) => 970 + level * 6;

/** The top 160 px: the lists and panes. */
export const PAGE = { x: 8, y: 6, w: 240, h: 158 };
/** Three rows of hint under every list. */
export const HINT_BOX = { x: 8, y: 166, w: 240, h: 48 };
const LEGEND_Y = 215;

export const HP_COLOR = 0x39ff8a;
export const AMP_COLOR = 0x6cb6ff;
const LOW_COLOR = 0xff5a5a;

/** A meter, `w` by 4 px. HP under a quarter is red. */
export function drawBar(g, x, y, w, value, max, color) {
  const part = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  g.fillStyle(0x3c3c50, 1);
  g.fillRect(x, y, w, 4);
  if (part <= 0) return;
  g.fillStyle(color === HP_COLOR && part < 0.25 ? LOW_COLOR : color, 1);
  g.fillRect(x, y, Math.max(1, Math.round(w * part)), 4);
}

export default class MenuFrame {
  /** @param {import('../scenes/UIScene.js').default} ui @param {string} key what the UI service keeps it under */
  constructor(ui, key) {
    this.ui = ui;
    this.panes = new Map();
    this.legendText = null;
    this.legendLine = '';
    this.sheet = ui.add.rectangle(0, 0, SCREEN_W, SCREEN_H, 0x08080f, 0.8).setOrigin(0, 0).setDepth(DEPTH_FRAME);
    ui.keepWidget(key, this);
  }

  /**
   * Draw a pane, in place of the one with the same name. `draw(add)` gets helpers that put things at the pane's depth.
   * @param {string} name
   * @param {{x:number,y:number,w:number,h:number}} box
   * @param {(p: {text:Function, small:Function, right:Function, bar:Function, sprite:Function}) => void} draw
   */
  pane(name, box, draw) {
    this.clearPane(name);
    const { ui } = this;
    const objs = [];
    const keep = (o, d = 2) => { objs.push(o.setDepth(DEPTH_FRAME + d)); return o; };
    const win = keep(new Window(ui, box.x, box.y, box.w, box.h, { depth: DEPTH_FRAME + 1 }), 1);
    win.open(true);
    const g = keep(ui.add.graphics(), 2);
    draw({
      text: (x, y, s, color = COLORS.text) => keep(ui.add.text(x, y, s, textStyle(color)), 3),
      small: (x, y, s, color = COLORS.text) => keep(smallText(ui, x, y, s, color), 3),
      right: (x, y, s, color = COLORS.text) => keep(ui.add.text(x - String(s).length * 8, y, s, textStyle(color)), 3),
      bar: (...a) => drawBar(g, ...a),
      /** A person, by the middle of their feet. */
      sprite: (x, y, key) => (key && ui.textures.exists(key) ? keep(ui.add.image(x, y, key, 0).setOrigin(0.5, 1), 3) : null),
    });
    this.panes.set(name, objs);
  }

  clearPane(name) {
    for (const o of this.panes.get(name) || []) o.destroy();
    this.panes.delete(name);
  }

  /** The keys that do something here. */
  legend(line) {
    if (line === this.legendLine) return;
    this.legendLine = line;
    if (this.legendText) this.legendText.destroy();
    const x = Math.round((SCREEN_W - line.length * smallPitch(this.ui)) / 2);
    this.legendText = smallText(this.ui, x, LEGEND_Y, line, COLORS.disabled).setDepth(DEPTH_FRAME + 3);
  }

  release() {
    for (const name of [...this.panes.keys()]) this.clearPane(name);
    this.legendText?.destroy();
    this.sheet?.destroy();
    this.legendText = this.sheet = null;
  }
}
