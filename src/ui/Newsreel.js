// The newsreel (docs/chapters/CH07_DESIGN.md CS7-01): what is on top of the picture while a Vanguard film is running.
// Grain, a flicker, a hair in the gate, and the cards: white type on black in a thin double rule. The picture under it is
// the game's own maps, turned gray by the scene that draws them (scenes/ExploreScene.js `reel`). Windows open over it, so
// somebody in the audience can answer back.
import { DEPTH, wrapWords } from './theme.js';
import { PIXEL_FONT, WIDTH, HEIGHT } from '../config.js';

const LAYER = DEPTH.FADE - 40;
const FRAME_MS = 83; // twelve pictures a second
const SPECKS = 14;
const WHITE = '#f0f0e8';

export default class Newsreel {
  /** @param {import('../scenes/UIScene.js').default} ui */
  constructor(ui) {
    this.ui = ui;
    this.cardText = null;
    this.cardObjs = [];
    this.n = 0;
    this.grain = ui.add.graphics().setDepth(LAYER + 3);
    this.flicker = ui.add.rectangle(0, 0, WIDTH, HEIGHT, 0x000000, 1).setOrigin(0, 0).setDepth(LAYER + 2).setAlpha(0);
    this.timer = ui.time.addEvent({ delay: FRAME_MS, loop: true, callback: () => this.frame() });
    this.frame();
  }

  /** One picture of film: new specks, now and then a scratch, the hair always, and the lamp not quite steady. */
  frame() {
    this.n += 1;
    const g = this.grain;
    g.clear();
    for (let i = 0; i < SPECKS; i++) {
      g.fillStyle(Math.random() < 0.5 ? 0xffffff : 0x000000, 0.45);
      g.fillRect(Math.floor(Math.random() * WIDTH), Math.floor(Math.random() * HEIGHT), Math.random() < 0.2 ? 2 : 1, 1);
    }
    if (this.n % 17 < 3) { g.fillStyle(0xffffff, 0.3); g.fillRect(60 + ((this.n * 37) % 140), 0, 1, HEIGHT); }
    // The hair: it hangs in from the top edge and shivers.
    const s = this.n % 2;
    g.fillStyle(0x000000, 0.85);
    [[214, 0], [214, 4], [213, 8], [211 + s, 12], [208 + s, 15], [204 + s, 17], [200, 16 + s], [197, 13 + s]].forEach(([x, y]) => g.fillRect(x, y, 1 + (y < 10 ? 0 : 2), 4));
    this.flicker.setAlpha([0, 0.06, 0.02, 0.1, 0, 0.05][this.n % 6]);
  }

  /** A card fills the picture until the next one, or until footage. `null` takes it down. */
  card(text) {
    for (const o of this.cardObjs) o.destroy();
    this.cardObjs = [];
    this.cardText = text || null;
    if (!text) return;
    const put = (o, d = 0) => { this.cardObjs.push(o.setDepth(LAYER + d)); return o; };
    put(this.ui.add.rectangle(0, 0, WIDTH, HEIGHT, 0x101010, 1).setOrigin(0, 0));
    for (const [m, w] of [[14, 2], [19, 1]]) put(this.ui.add.rectangle(m, m, WIDTH - 2 * m, HEIGHT - 2 * m).setOrigin(0, 0).setStrokeStyle(w, 0xf0f0e8), 1);
    // Big type when every word fits a line of it. The card sits high, so a window along the foot covers none of it.
    const big = String(text).split(/\s+/).every((w) => w.length <= 12) && String(text).length <= 48;
    const size = big ? 16 : 8;
    const rows = wrapWords(String(text), Math.floor(196 / size));
    const step = size + 8;
    const y0 = Math.max(30, Math.round(84 - (rows.length * step) / 2));
    rows.forEach((r, i) => put(this.ui.add.text(Math.round((WIDTH - r.length * size) / 2), y0 + i * step, r, { fontFamily: PIXEL_FONT, fontSize: `${size}px`, color: WHITE, resolution: 1 }), 1));
  }

  destroy() {
    if (this.timer) this.timer.remove();
    this.timer = null;
    this.card(null);
    this.grain.destroy();
    this.flicker.destroy();
  }

  debugState() { return { card: this.cardText, frames: this.n }; }
}
