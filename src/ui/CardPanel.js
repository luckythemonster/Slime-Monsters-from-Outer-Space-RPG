// The card panel (docs/chapters/CH05_DESIGN.md "The Audit"): the hand in place of the command and status windows.
// Five rows, one card each, and a row of buttons under them: SAY IT, CIRCLE BACK, and the card the script is holding
// back. Confirm on a card picks it up or puts it down. The strip over the panel says what the picked cards are worth.
// It answers onAction / forceClose like the other battle menus (ui/BattleHUD.js).
import Window from './Window.js';
import { services } from '../engine/services.js';
import { COLORS, textStyle, sfx } from './theme.js';
import { UI_KEY } from './atlas.js';
import { smallText, SMALL_W } from './SmallType.js';
import { TOPICS, suggest } from '../engine/battle/Cards.js';

export const CARD_LAYOUT = { x: 8, y: 160, w: 240, h: 56, rowY: 163, rowH: 8, iconX: 22, textX: 34, rightX: 242, buttonY: 205, buttonX: [26, 88, 196] };
/** A part's color: the card's edge, its icon and the word when it is said. */
export const PART_COLORS = { opener: 0x39ff8a, subject: 0xf8d820, closer: 0xff5fd2 };
const PART_NAMES = { opener: 'An opener', subject: 'A subject', closer: 'A closer' };
const AUTO_MS = 60;

export default class CardPanel {
  /** @param {import('./BattleHUD.js').default} hud @param {import('../engine/battle/BattleModel.js').BattleModel} model */
  constructor(hud, model, depth = 410) {
    this.hud = hud;
    this.scene = hud.scene;
    this.model = model;
    this.depth = depth;
    this.picked = [];
    this.at = 0; // 0..n-1 the cards, then the buttons
    this.state = 'idle';
    this.objs = [];
    this.win = null;
    this.cursor = null;
    this.resolve = null;
    this.auto = null;
  }

  get menu() { return this.model.cardMenu(this.picked); }

  buttons() {
    const m = this.menu;
    const out = [{ id: 'say', label: 'SAY IT', reason: m.say }, { id: 'circle', label: 'CIRCLE BACK', reason: m.circle }];
    if (m.finisher) out.push({ id: 'finisher', label: m.finisher.label, reason: m.finisher.ready ? null : m.finisher.reason, bright: m.finisher.ready });
    return out;
  }

  async open() {
    this.state = 'opening';
    const L = CARD_LAYOUT;
    this.win = new Window(this.scene, L.x, L.y, L.w, L.h, { depth: this.depth });
    await this.win.open(!!services.ui?.textInstant);
    if (this.state !== 'opening') return null;
    const f = this.model.finisher;
    if (f && f.ready) this.at = this.menu.cards.length + 2;
    this.cursor = this.scene.add.image(0, 0, UI_KEY, 'cursor').setOrigin(0, 0).setDepth(this.depth + 3);
    this.render();
    this.state = 'open';
    services.input?.consume?.();
    if (services.ui?.autoAdvance) this.scheduleAuto();
    return new Promise((resolve) => { this.resolve = resolve; });
  }

  /** Under auto-advance the panel plays the audit's own policy (`__slime.cards`: 'fit' | 'any' | 'fragment'). */
  scheduleAuto() {
    this.auto = this.scene.time.delayedCall(AUTO_MS, () => {
      this.auto = null;
      if (this.state === 'open') this.done(this.suggestion());
    });
  }

  suggestion() {
    if (this.model.finisher && this.model.finisher.ready) return { finisher: true };
    const policy = (typeof window !== 'undefined' && window.__slime && window.__slime.cards) || 'fit';
    const s = suggest(this.model.cards, this.model.cardTopic, policy);
    return s.circle ? { circle: s.circle } : { cards: s.play };
  }

  icon(part, topic, x, y, dim) {
    const s = this.scene;
    const c = dim ? 0x5c6068 : PART_COLORS[part];
    const g = s.add.graphics().setDepth(this.depth + 2);
    g.fillStyle(c, 1);
    // An opener points in, a subject is a box with its topic's letter in it, a closer is a stop.
    if (part === 'opener') { g.fillRect(x, y + 1, 4, 6); g.fillTriangle(x + 4, y + 1, x + 8, y + 4, x + 4, y + 7); }
    else if (part === 'subject') g.fillRect(x, y, 8, 8);
    else { g.fillRect(x + 1, y + 2, 6, 4); g.fillRect(x + 2, y + 1, 4, 6); }
    const out = [g];
    if (topic) out.push(smallText(s, x + 1, y, String(TOPICS[topic]).slice(4, 5), '#141018').setDepth(this.depth + 3));
    return out;
  }

  render() {
    const L = CARD_LAYOUT;
    const s = this.scene;
    for (const o of this.objs) o.destroy();
    this.objs = [];
    const m = this.menu;
    const only = !!(m.finisher && m.finisher.ready);
    m.cards.forEach((c, i) => {
      const y = L.rowY + i * L.rowH;
      const on = this.picked.includes(c.id);
      if (on) this.objs.push(s.add.rectangle(L.iconX - 2, y, L.rightX - L.iconX + 4, 8, 0x4c5878, 1).setOrigin(0, 0).setDepth(this.depth + 1));
      this.objs.push(...this.icon(c.part, c.topic, L.iconX, y, only));
      const ink = only || c.heard ? COLORS.disabled : COLORS.text;
      this.objs.push(smallText(s, L.textX, y, c.text, ink).setDepth(this.depth + 2));
      const n = Number.isInteger(c.worth) ? String(c.worth) : c.worth.toFixed(1);
      this.objs.push(smallText(s, L.rightX - n.length * SMALL_W, y, n, ink).setDepth(this.depth + 2));
    });
    this.buttons().forEach((b, i) => {
      const ink = b.reason ? COLORS.disabled : b.bright ? COLORS.yellow : COLORS.text;
      this.objs.push(s.add.text(L.buttonX[i], L.buttonY, b.label, textStyle(ink)).setDepth(this.depth + 2));
    });
    this.place();
  }

  place() {
    const L = CARD_LAYOUT;
    const m = this.menu;
    const n = m.cards.length;
    if (this.at < n) {
      this.cursor.setPosition(L.x + 4, L.rowY + this.at * L.rowH);
      const c = m.cards[this.at];
      const bits = [c.topic ? `About ${TOPICS[c.topic]}.` : `${PART_NAMES[c.part]}.`];
      if (c.heard) bits.push('He has heard it.');
      this.hud.showMessage(this.picked.length ? this.worth(m) : bits.join(' '));
      return;
    }
    const b = this.buttons()[this.at - n];
    this.cursor.setPosition(L.buttonX[this.at - n] - 10, L.buttonY);
    this.hud.showMessage(b.reason || (b.id === 'say' ? this.worth(m) : b.id === 'circle' ? 'Swap them. Free, once a round.' : 'Say it.'));
  }

  /** What the picked cards would do, in one line. */
  worth(m) {
    const w = m.said;
    if (m.say && m.say !== 'Pick your words.') return m.say;
    if (!w.sentence) return `A fragment. Worth ${w.value}.`;
    return w.match ? `Worth ${w.value}. It is what he asked.` : `A sentence. Worth ${w.value}.`;
  }

  onAction(action) {
    if (this.state !== 'open') return;
    const m = this.menu;
    const n = m.cards.length;
    const btn = this.buttons();
    const move = (to) => { if (to !== this.at) { this.at = to; sfx('cursor'); this.place(); } };
    switch (action) {
      case 'up': move(this.at >= n ? n - 1 : this.at === 0 ? n : this.at - 1); break;
      case 'down': move(this.at >= n ? 0 : this.at + 1); break;
      case 'left': if (this.at >= n) move(n + ((this.at - n - 1 + btn.length) % btn.length)); break;
      case 'right': if (this.at >= n) move(n + ((this.at - n + 1) % btn.length)); break;
      case 'cancel': if (this.picked.length) { sfx('cancel'); this.picked.pop(); this.render(); } break;
      case 'confirm': {
        if (this.at < n) {
          if (m.finisher && m.finisher.ready) { sfx('cancel'); this.hud.showMessage(m.say); break; }
          const id = m.cards[this.at].id;
          const i = this.picked.indexOf(id);
          if (i >= 0) this.picked.splice(i, 1);
          else if (this.picked.length >= 3) { sfx('cancel'); this.hud.showMessage('Three at most.'); break; }
          else this.picked.push(id);
          sfx('confirm');
          // A finished sentence: the cursor goes to SAY IT, so the next press says it.
          if (i < 0 && this.menu.said.sentence) this.at = n;
          this.render();
          break;
        }
        const b = btn[this.at - n];
        if (b.reason) { sfx('cancel'); this.hud.showMessage(b.reason); break; }
        sfx('confirm');
        if (b.id === 'say') this.done({ cards: [...this.picked] });
        else if (b.id === 'circle') this.done({ circle: [...this.picked] });
        else this.done({ finisher: true });
        break;
      }
      default: break;
    }
  }

  done(v) {
    if (this.state === 'closed') return;
    this.state = 'closed';
    if (this.auto) { this.auto.remove(); this.auto = null; }
    for (const o of this.objs) o.destroy();
    this.objs = [];
    if (this.cursor) { this.cursor.destroy(); this.cursor = null; }
    if (this.win) { this.win.destroy(); this.win = null; }
    if (this.hud.activeMenu === this) this.hud.activeMenu = null;
    this.hud.clearMessage();
    const r = this.resolve; this.resolve = null;
    if (r) r(v);
  }

  forceClose() { this.done(null); }

  debugState() {
    const m = this.menu;
    return { type: 'cards', suggestion: this.suggestion(), at: this.at, picked: [...this.picked], cards: m.cards.map((c) => ({ id: c.id, part: c.part, topic: c.topic, heard: c.heard })), buttons: this.buttons().map((b) => ({ id: b.id, label: b.label, reason: b.reason })), worth: m.said.value };
  }
}
