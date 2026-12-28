// The TERMS panel (docs/chapters/CH07_DESIGN.md "In a fight"): the word bank in place of the command and status windows.
// The strip over it is the line being built, in pink, with its Breath and its POW counting up. Confirm adds a clause and
// the cursor goes to SHOUT, so two presses are a shout; cancel takes the last clause back, and then leaves. Under the
// clauses are the riffs that need no guitar, and under those the ones that do, gray.
// It answers onAction / forceClose like the other battle menus (ui/BattleHUD.js).
import Window from './Window.js';
import { services } from '../engine/services.js';
import { COLORS, textStyle, sfx, wrapWords } from './theme.js';
import { UI_KEY } from './atlas.js';
import { smallText, SMALL_W } from './SmallType.js';

export const TERMS_LAYOUT = { x: 8, y: 160, w: 240, h: 56, rowY: 164, rowH: 9, rows: 4, textX: 26, rightX: 234, cols: 30, shoutX: 26, shoutY: 203, strip: { x: 8, bottom: 158, w: 240, cols: 38, rowH: 9, pad: 4 } };
const AUTO_MS = 60;
const PINK = COLORS.pink;
const PALE = '#c890b8'; // the clause under the cursor, before it is in the line

/**
 * The best line the panel offers right now, for the tests and for auto-advance: the most words Breath will pay for,
 * leaving out what the swarm has already accepted. `[]` when nothing can be said.
 */
export function bestLine(menuOf, max) {
  let best = { ids: [], pow: 0, breath: 0 };
  const tryWith = (ids) => {
    const m = menuOf(ids);
    if (ids.length && (m.line.pow > best.pow || (m.line.pow === best.pow && m.line.breath < best.breath))) best = { ids, pow: m.line.pow, breath: m.line.breath };
    if (ids.length >= max) return;
    for (const r of m.rows) if (!r.disabled && !r.accepted) tryWith([...ids, r.id]);
  };
  tryWith([]);
  return best.ids;
}

export default class TermsPanel {
  /**
   * @param {import('./BattleHUD.js').default} hud @param {import('../engine/battle/BattleModel.js').BattleModel} model
   * @param {{ uid: string, extras?: object[], picked?: string[], at?: string|null, depth?: number }} opts `extras`: the
   * riff rows under the clauses, dividers included. `at`: the id of the row the cursor opens on.
   */
  constructor(hud, model, { uid, extras = [], picked = [], at = null, depth = 410 }) {
    this.hud = hud;
    this.scene = hud.scene;
    this.model = model;
    this.uid = uid;
    this.extras = extras;
    this.line = [...picked];
    this.depth = depth;
    this.state = 'idle';
    this.objs = [];
    this.stripObjs = [];
    this.top = 0;
    this.auto = null;
    this.resolve = null;
    const i = this.rows.findIndex((r) => r.id === at);
    /** A row's index, or `rows.length` for SHOUT. */
    this.i = i >= 0 ? i : 0;
  }

  get menu() { return this.model.termsMenu(this.uid, this.line); }

  get rows() { return [...this.menu.rows, ...this.extras]; }

  async open() {
    this.state = 'opening';
    const L = TERMS_LAYOUT;
    this.hud.clearMessage();
    this.win = new Window(this.scene, L.x, L.y, L.w, L.h, { depth: this.depth });
    await this.win.open(!!services.ui?.textInstant);
    if (this.state !== 'opening') return null;
    this.cursor = this.scene.add.image(0, 0, UI_KEY, 'cursor').setOrigin(0, 0).setDepth(this.depth + 3);
    this.render();
    this.state = 'open';
    services.input?.consume?.();
    if (services.ui?.autoAdvance) this.scheduleAuto();
    return new Promise((resolve) => { this.resolve = resolve; });
  }

  scheduleAuto() {
    this.auto = this.scene.time.delayedCall(AUTO_MS, () => {
      this.auto = null;
      if (this.state !== 'open') return;
      const clauses = this.suggestion();
      this.done(clauses.length ? { clauses } : null);
    });
  }

  suggestion() { return bestLine((ids) => this.model.termsMenu(this.uid, ids), this.menu.max); }

  render() {
    const L = TERMS_LAYOUT;
    const s = this.scene;
    for (const o of this.objs) o.destroy();
    this.objs = [];
    const rows = this.rows;
    if (this.i < rows.length) this.top = Math.max(0, Math.min(Math.max(this.top, this.i - L.rows + 1), this.i));
    const put = (o) => { this.objs.push(o.setDepth(this.depth + 2)); return o; };
    rows.slice(this.top, this.top + L.rows).forEach((r, k) => {
      const y = L.rowY + k * L.rowH;
      if (r.divider) { put(smallText(s, L.textX, y, `- ${r.label} -`, COLORS.blue)); return; }
      const inLine = this.line.includes(r.id);
      const ink = inLine ? PINK : r.disabled || r.accepted ? COLORS.disabled : COLORS.text;
      const label = String(r.label);
      put(smallText(s, L.textX, y, label.length > L.cols ? `${label.slice(0, L.cols - 1).trimEnd()}…` : label, ink));
      const right = r.accepted ? 'OK' : r.kind === 'clause' ? `${r.cost} BR` : String(r.right ?? r.cost ?? '');
      put(smallText(s, L.rightX - right.length * SMALL_W, y, right, ink));
    });
    const more = (on, y, ch) => { if (on) put(smallText(s, L.x + L.w - 8, y, ch, COLORS.text)); };
    more(this.top > 0, L.rowY, '^');
    more(this.top + L.rows < rows.length, L.rowY + (L.rows - 1) * L.rowH, 'v');
    put(s.add.text(L.shoutX, L.shoutY, 'SHOUT', textStyle(this.line.length ? PINK : COLORS.disabled)));
    const m = this.menu;
    const pool = `BREATH ${m.breath}/${m.maxBreath}`;
    put(smallText(s, L.rightX - pool.length * SMALL_W, L.shoutY, pool, COLORS.blue));
    this.place();
  }

  place() {
    const L = TERMS_LAYOUT;
    const rows = this.rows;
    if (this.i >= rows.length) this.cursor.setPosition(L.x + 6, L.shoutY);
    else this.cursor.setPosition(L.x + 6, L.rowY + (this.i - this.top) * L.rowH);
    this.drawStrip();
  }

  /** The strip: the line so far, the clause the cursor is on after it in a paler pink, then the numbers and the note. */
  drawStrip() {
    for (const o of this.stripObjs) o.destroy();
    this.stripObjs = [];
    const S = TERMS_LAYOUT.strip;
    const m = this.menu;
    const r = this.i < this.rows.length ? this.rows[this.i] : null;
    const adds = r && r.kind === 'clause' && !r.disabled;
    const next = adds ? this.model.termsMenu(this.uid, [...this.line, r.id]).line : m.line;
    const solid = m.line.text;
    const lines = [];
    const text = r && r.kind === 'clause' && !this.line.length ? r.text : next.text;
    let used = 0;
    for (const row of text ? wrapWords(text, S.cols) : []) { lines.push({ text: row, from: used }); used += row.length + 1; }
    const info = [];
    if (next.breath) info.push(`${next.breath} BREATH   POW ${next.pow}`);
    const say = this.note(r, m);
    if (say) info.push(...wrapWords(say, S.cols));
    const h = (lines.length + info.length) * S.rowH + 2 * S.pad;
    if (lines.length + info.length === 0) return;
    const y0 = S.bottom - h;
    const put = (o, d = 1) => this.stripObjs.push(o.setDepth(this.depth + d));
    put(this.scene.add.rectangle(S.x, y0, S.w, h, 0x10101c, 0.94).setOrigin(0, 0), 0);
    lines.forEach((l, k) => {
      const y = y0 + S.pad + k * S.rowH;
      const cut = Math.max(0, Math.min(l.text.length, solid.length - l.from));
      if (cut) put(smallText(this.scene, S.x + 6, y, l.text.slice(0, cut), PINK));
      if (cut < l.text.length) put(smallText(this.scene, S.x + 6 + cut * SMALL_W, y, l.text.slice(cut), PALE));
    });
    info.forEach((t, k) => put(smallText(this.scene, S.x + 6, y0 + S.pad + (lines.length + k) * S.rowH, t, k === 0 && next.breath ? COLORS.blue : COLORS.text)));
  }

  /** What there is to say about the row under the cursor: why it is gray, what it does, or what SHOUT is waiting for. */
  note(r, m) {
    if (!r) return m.line.breath ? null : 'Pick your words.';
    if (r.reason) return r.reason;
    if (r.accepted) return 'ACCEPTED. It counts for nothing now.';
    return r.kind === 'clause' ? r.note || null : r.desc || null;
  }

  move(by) {
    const rows = this.rows;
    const n = rows.length + 1;
    let to = this.i;
    do { to = (to + by + n) % n; } while (to < rows.length && rows[to].divider);
    if (to === this.i) return;
    this.i = to;
    sfx('cursor');
    this.render();
  }

  onAction(action) {
    if (this.state !== 'open') return;
    switch (action) {
      case 'up': this.move(-1); break;
      case 'down': this.move(1); break;
      case 'cancel':
        sfx('cancel');
        if (!this.line.length) { this.done(null); break; }
        // The cursor goes back to the clause that came off.
        this.i = Math.max(0, this.rows.findIndex((r) => r.id === this.line[this.line.length - 1]));
        this.line.pop();
        this.render();
        break;
      case 'confirm': this.confirm(); break;
      default: break;
    }
  }

  confirm() {
    const rows = this.rows;
    const r = rows[this.i];
    if (!r) {
      if (!this.line.length) { sfx('cancel'); return; }
      sfx('confirm');
      this.done({ clauses: [...this.line] });
      return;
    }
    if (r.disabled) { sfx('cancel'); return; }
    sfx('confirm');
    if (r.kind !== 'clause') { this.done({ entry: r }); return; }
    this.line.push(r.id);
    this.i = rows.length;
    this.render();
  }

  done(v) {
    if (this.state === 'closed') return;
    this.state = 'closed';
    if (this.auto) { this.auto.remove(); this.auto = null; }
    for (const o of [...this.objs, ...this.stripObjs]) o.destroy();
    this.objs = []; this.stripObjs = [];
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
    return {
      type: 'terms', suggestion: this.suggestion(), at: this.i, picked: [...this.line], shout: this.rows.length,
      rows: this.rows.map((r) => ({ id: r.id ?? null, label: r.label, kind: r.kind ?? null, disabled: !!r.disabled, reason: r.reason ?? null, accepted: !!r.accepted, divider: !!r.divider })),
      breath: m.breath, maxBreath: m.maxBreath, pow: m.line.pow, cost: m.line.breath,
    };
  }
}
