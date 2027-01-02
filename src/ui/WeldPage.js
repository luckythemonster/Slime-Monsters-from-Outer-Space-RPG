// The forge page (docs/chapters/CH07_DESIGN.md "SCRAP, WELD and the board"). Four pages under one row of names:
//
//   WELD     what each instrument is, what the next mark is, and what it costs in SCRAP
//   SOLDER   the tin of parts and an open blank: two or three parts make a pedal
//   PEDALS   every pedal the band has built. Confirm takes one apart, and everything in it comes back
//   BOARD    three spaces each for Lucky, Phoenix and Diego, signal going left to right, and what the row adds up to
//
// Left and right change the page while the cursor is on the names. Everything it knows is in engine/Weld.js.
// `guided` is the first pedal (CS7-08): only SOLDER, only the parts Sticky nods at, and the last press is on his hammer.
import { services } from '../engine/services.js';
import { DEPTH, textStyle, sfx, wrapWords } from './theme.js';
import { smallText, smallPitch, SMALL_LINE_H } from './SmallType.js';
import * as Weld from '../engine/Weld.js';

const BOX = { x: 8, y: 8, w: 240, h: 208 };
const LEFT = BOX.x + 10;
const RIGHT = BOX.x + BOX.w - 10;
const TABS_Y = BOX.y + 24;
const BODY_Y = BOX.y + 42;
const FOOT_Y = BOX.y + BOX.h - 36;
const ROWS = 9;
const FILL = 0x30303c;
const EDGE = 0xe88830;
const BLACK = 0x141018;
const WHITE = '#f8f8f8';
const GRAY = '#9aa0a8';
const DIM = '#6c7078';
const GOLD = '#f8d820';
const HOT = '#e88830';
const CYAN = '#40e0f0';
const AUTO_MS = 60;
const PAGES = ['weld', 'solder', 'pedals', 'board'];
/** Sticky's hammer, while the first pedal is waiting for it: one blow every BEAT ms, and how near a press has to be. */
export const BEAT = 700;
export const NEAR = 130;

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** One line for what a row of pedals does. */
export function fxLine(fx) {
  const out = [];
  const plus = (n) => (n > 0 ? `+${n}` : `${n}`);
  if (fx.atk) out.push(`ATK ${plus(fx.atk)}`);
  if (fx.amp) out.push(`AMP ${plus(fx.amp)}`);
  if (fx.riffPct) out.push(`riffs ${plus(fx.riffPct)}%`);
  if (fx.warmPct) out.push(`${plus(fx.warmPct)}% for ${fx.warmRounds} rounds`);
  if (fx.octave) out.push('HIGH too');
  if (fx.crit) out.push(`crits ${plus(fx.crit)}`);
  if (fx.missPct) out.push(`misses ${plus(fx.missPct)}%`);
  if (fx.crackle) out.push(`${fx.crackle}% OUT OF TUNE`);
  if (fx.echo) out.push(`${fx.echo}% twice`);
  if (fx.wobble) out.push(`${fx.wobble}% TEMPO DOWN`);
  if (fx.flat) out.push('no luck');
  if (fx.eq) out.push('STRUM HIGH or LOW');
  return out.join(', ');
}

export default class WeldPage {
  /**
   * @param {import('../scenes/UIScene.js').default} ui
   * @param {{ guided?: string[]|null }} opts `guided`: the parts of the one pedal that can be made
   */
  constructor(ui, { guided = null } = {}) {
    this.ui = ui;
    this.guided = guided;
    this.page = guided ? 'solder' : 'weld';
    /** Row -1 is the row of names. */
    this.row = guided ? 0 : -1;
    this.col = 0;
    this.picked = [];
    /** The space being filled, `{ who, at }`, while the list of pedals is up over the board. */
    this.filling = null;
    this.note = '';
    this.objs = [];
    this.frame = [];
    this.state = 'idle';
    this.made = null;
    this._resolve = null;
    this._auto = null;
    this._hammer = null;
    this.beatAt = 0;
  }

  get game() { return services.state; }
  get data() { return services.data; }

  show() {
    return new Promise((resolve) => {
      this._resolve = resolve;
      const d = DEPTH.MENU + 10;
      const g = this.ui.add.graphics().setDepth(d);
      g.fillStyle(BLACK, 1); g.fillRect(BOX.x - 2, BOX.y - 2, BOX.w + 4, BOX.h + 4);
      g.fillStyle(EDGE, 1); g.fillRect(BOX.x - 1, BOX.y - 1, BOX.w + 2, BOX.h + 2);
      g.fillStyle(FILL, 1); g.fillRect(BOX.x, BOX.y, BOX.w, BOX.h);
      this.frame.push(g);
      this.state = 'open';
      this._draw();
      sfx('solder');
      if (this.ui.autoAdvance) this._auto = this.ui.time.delayedCall(AUTO_MS, () => { this._auto = null; this._autoPlay(); });
    });
  }

  /** Auto-advance makes the guided pedal and leaves everything else alone. */
  _autoPlay() {
    if (this.state !== 'open') return;
    if (this.guided) { this.picked = [...this.guided]; this._solder(); return; }
    this._close();
  }

  // ---- what is on each page ------------------------------------------------------------------------------

  rows() {
    const st = this.game, data = this.data;
    if (this.filling) {
      const list = Weld.pedalsOf(st).map((p) => ({ id: p.id, label: Weld.pedalName(st, data, p), right: this._where(p.id), hint: this._pedalHint(p) }));
      return [{ id: null, label: 'Nothing', hint: 'Leave the space empty.' }, ...list];
    }
    switch (this.page) {
      case 'weld': return Weld.weldRows(st, data.equipment).map((r) => ({
        id: r.who, label: r.name, right: r.next ? `${r.cost} SCRAP` : '', disabled: !!r.reason, reason: r.reason,
        hint: r.to ? `ATK +${r.from.atk || 0} becomes ATK +${r.to.atk || 0}.` : `ATK +${r.from.atk || 0}.`,
      }));
      case 'solder': {
        const left = (id) => Weld.partCount(st, id) - this.picked.filter((p) => p === id).length;
        const rows = Weld.partIds(data).filter((id) => id !== 'blank' && (Weld.partCount(st, id) > 0 || this.picked.includes(id))).map((id) => {
          const nod = !this.guided || this.guided.filter((p) => p === id).length > this.picked.filter((p) => p === id).length;
          const reason = left(id) < 1 ? 'None left.' : this.picked.length >= 3 ? 'It has room for three.' : nod ? null : 'He shakes his head.';
          return { id, label: Weld.partName(data, id), right: `x${left(id)}`, disabled: !!reason, reason, hint: data.circuits.parts[id].desc };
        });
        const why = Weld.whyNotSolder(st, this.picked) || (this.guided && this.picked.length < this.guided.length ? 'Not yet.' : null);
        rows.push({ id: 'SOLDER', label: 'SOLDER', disabled: !!why, reason: why, hint: this.guided ? 'On the hammer.' : 'It cannot go wrong. It can come out strange.' });
        return rows;
      }
      case 'pedals': return Weld.pedalsOf(st).map((p) => ({ id: p.id, label: Weld.pedalName(st, data, p), right: this._where(p.id), hint: this._pedalHint(p) }));
      default: return st.party.members.filter((m) => Weld.hasBoard(data, m.id)).map((m) => ({ id: m.id, label: st.party.def(m.id).name, hint: m.equip && m.equip.rig ? `Plugged into ${data.equipment[m.equip.rig].name}. To use the pedals, unplug it in EQUIP, under RIG.` : '' }));
    }
  }

  _where(id) {
    const at = Weld.whereIs(this.game, id);
    return at ? this.game.party.def(at.who)?.name || at.who : '';
  }

  _pedalHint(p) { return `${p.parts.map((x) => Weld.partName(this.data, x)).join(', ')}. ${Weld.pedalDesc(this.data, p)}`; }

  // ---- drawing --------------------------------------------------------------------------------------------

  _clear() { for (const o of this.objs) o.destroy(); this.objs = []; }
  _put(o, d = 2) { this.objs.push(o.setDepth(DEPTH.MENU + 10 + d)); return o; }
  _small(x, y, text, color = WHITE) { return this._put(smallText(this.ui, x, y, text, color)); }
  _smallRight(x, y, text, color = WHITE) { return this._small(x - text.length * smallPitch(this.ui), y, text, color); }

  _draw() {
    if (this.state !== 'open') return;
    this._clear();
    const ui = this.ui;
    const st = this.game;
    this._put(ui.add.text(LEFT, BOX.y + 8, 'THE FORGE', textStyle(HOT)));
    this._smallRight(RIGHT, BOX.y + 9, `${st.scrap || 0} SCRAP`, GOLD);
    if (this.guided) this._small(LEFT, TABS_Y, 'SOLDER', GOLD);
    else {
      let x = LEFT;
      for (const p of PAGES) {
        const on = p === this.page;
        this._small(x, TABS_Y, `${on && this.row === -1 ? '>' : ' '}${p.toUpperCase()}`, on ? GOLD : GRAY);
        x += 56;
      }
    }
    const rows = this.rows();
    if (this.filling || this.page !== 'board') this._drawList(rows); else this._drawBoard(rows);
    if (this.page === 'solder') this._drawBlank();
    const r = this.row >= 0 ? rows[this.row] : null;
    const hint = this.note || (r && (r.reason || r.hint)) || this._pageHint(rows);
    this._put(ui.add.rectangle(LEFT, FOOT_Y - 6, RIGHT - LEFT, 1, EDGE, 1).setOrigin(0, 0));
    wrapWords(hint, Math.floor((RIGHT - LEFT) / smallPitch(ui)), 3).forEach((line, k) => this._small(LEFT, FOOT_Y + k * SMALL_LINE_H, line));
  }

  _pageHint(rows) {
    if (this.page === 'weld') return rows.length ? 'SCRAP raises an instrument a mark.' : 'Nothing here he can weld.';
    if (this.page === 'solder') return 'Two parts or three, and a blank.';
    if (this.page === 'pedals') return rows.length ? 'Confirm takes one apart. You get all of it back.' : 'No pedals yet.';
    return 'Signal goes left to right.';
  }

  _drawList(rows) {
    const top = Math.max(0, Math.min(this.row - ROWS + 1, rows.length - ROWS));
    rows.slice(top, top + ROWS).forEach((r, k) => {
      const i = top + k;
      const y = BODY_Y + (this.filling ? 12 : 0) + k * (SMALL_LINE_H + 1);
      if (i === this.row) this._small(LEFT, y, '>', GOLD);
      const ink = r.id === 'SOLDER' ? (r.disabled ? DIM : HOT) : r.disabled ? DIM : WHITE;
      this._small(LEFT + 10, y, r.label, ink);
      if (r.right) this._smallRight(this.page === 'solder' && !this.filling ? LEFT + 110 : RIGHT, y, r.right, r.disabled ? DIM : GRAY);
    });
    if (this.filling) this._small(LEFT, BODY_Y, `${cap(this.filling.who)}, space ${this.filling.at + 1}:`, CYAN);
  }

  /** The open blank on the right of the SOLDER page: a box, three places, what is in them, and the lamp. */
  _drawBlank() {
    const x = LEFT + 126, y = BODY_Y;
    const g = this._put(this.ui.add.graphics(), 1);
    g.fillStyle(BLACK, 1); g.fillRect(x, y, 90, 92);
    g.lineStyle(1, 0x9aa0a8, 1); g.strokeRect(x + 0.5, y + 0.5, 89, 91);
    this._small(x + 6, y + 5, `BLANKS x${Weld.partCount(this.game, 'blank')}`, GRAY);
    for (let i = 0; i < 3; i++) {
      const id = this.picked[i];
      const ry = y + 22 + i * 16;
      g.fillStyle(id ? 0x24386c : 0x1c1c26, 1); g.fillRect(x + 6, ry - 3, 78, 13);
      this._small(x + 10, ry, id ? Weld.partName(this.data, id) : i === 2 && this.picked.length === 2 ? '(one more)' : '-', id ? WHITE : DIM);
    }
    this.lamp = this._put(this.ui.add.rectangle(x + 45, y + 80, 6, 6, 0x5c2020, 1), 3);
  }

  _drawBoard(rows) {
    const st = this.game, data = this.data;
    const W = 52, GAP = 4;
    rows.forEach((r, k) => {
      const y = BODY_Y + k * 34;
      const m = st.party.get(r.id);
      const rig = m && m.equip && m.equip.rig;
      this._small(LEFT, y + 6, r.label, this.row === k ? GOLD : WHITE);
      const board = Weld.boardOf(st, r.id);
      const g = this._put(this.ui.add.graphics(), 1);
      for (let i = 0; i < 3; i++) {
        const x = LEFT + 52 + i * (W + GAP);
        const on = this.row === k && this.col === i;
        const p = board[i] ? Weld.pedalOf(st, board[i]) : null;
        g.fillStyle(p ? 0x24386c : 0x1c1c26, 1); g.fillRect(x, y, W, 19);
        g.lineStyle(1, on ? 0xf8d820 : 0x5c6068, 1); g.strokeRect(x + 0.5, y + 0.5, W - 1, 18);
        if (i) { g.fillStyle(0x9aa0a8, 1); g.fillRect(x - GAP, y + 9, GAP, 1); }
        if (p) wrapWords(Weld.pedalShort(st, data, p), 8, 2).forEach((t, n, all) => this._small(x + 3, y + (all.length > 1 ? 1 : 6) + n * 9, t, rig ? DIM : WHITE));
      }
      const line = rig ? 'Off. There is an amp in RIG.' : fxLine(Weld.chainFx(data, Weld.chainOf(st, r.id)));
      if (line) this._small(LEFT + 52, y + 22, line.length > 28 ? `${line.slice(0, 27)}…` : line, rig ? DIM : CYAN);
    });
  }

  // ---- the hammer -------------------------------------------------------------------------------------------

  /** The first pedal is ready for the iron: Sticky's hammer goes, and the lamp with it. */
  _startHammer() {
    if (this._hammer) return;
    const blow = () => {
      this.beatAt = this.ui.time.now;
      sfx('hammer');
      if (this.lamp && this.lamp.active) { this.lamp.setFillStyle(0xf8d820, 1); this.ui.time.delayedCall(120, () => { if (this.lamp && this.lamp.active) this.lamp.setFillStyle(0x5c2020, 1); }); }
    };
    this._hammer = this.ui.time.addEvent({ delay: BEAT, loop: true, callback: blow });
    blow();
  }

  _stopHammer() { if (this._hammer) { this._hammer.remove(); this._hammer = null; } }

  // ---- keys --------------------------------------------------------------------------------------------------

  onAction(action) {
    if (this.state !== 'open') return;
    const rows = this.rows();
    this.note = '';
    if (action === 'up' || action === 'down') {
      const lo = this.guided || this.filling ? 0 : -1;
      const n = rows.length - lo;
      if (n < 1) return;
      this.row = lo + ((this.row - lo + (action === 'up' ? n - 1 : 1)) % n);
      sfx('cursor');
    } else if (action === 'left' || action === 'right') {
      const by = action === 'left' ? -1 : 1;
      if (this.row === -1) this.page = PAGES[(PAGES.indexOf(this.page) + by + PAGES.length) % PAGES.length];
      else if (this.page === 'board' && !this.filling) this.col = (this.col + by + 3) % 3;
      else return;
      sfx('cursor');
    } else if (action === 'confirm') { this._confirm(rows); if (this.state !== 'open') return; } else if (action === 'cancel') { if (this._cancel()) return; } else return;
    this._draw();
  }

  _cancel() {
    sfx('cancel');
    if (this.filling) { this.row = this.filling.row; this.filling = null; return false; }
    if (this.page === 'solder' && this.picked.length) { this.picked.pop(); this._stopHammer(); return false; }
    if (this.guided) { this.note = 'He is still holding out the board.'; return false; }
    if (this.row !== -1) { this.row = -1; return false; }
    this._close();
    return true;
  }

  _confirm(rows) {
    if (this.row === -1) { if (rows.length) { this.row = 0; sfx('confirm'); } else sfx('cancel'); return; }
    const r = rows[this.row];
    if (!r) return;
    if (r.disabled) { sfx('cancel'); this.note = r.reason || ''; return; }
    const st = this.game;
    if (this.filling) {
      const { who, at, row } = this.filling;
      Weld.plug(st, who, at, r.id);
      sfx('equip');
      this.filling = null;
      this.row = row;
      return;
    }
    switch (this.page) {
      case 'weld': {
        const next = Weld.weld(st, this.data.equipment, r.id);
        sfx(next ? 'hubcap_bell' : 'cancel');
        if (next) this.note = `${this.data.equipment[next].name}. CLANK.`;
        break;
      }
      case 'solder':
        if (r.id === 'SOLDER') { this._solder(); break; }
        this.picked.push(r.id);
        sfx('confirm');
        if (this.guided && this.picked.length === this.guided.length) { this.row = this.rows().length - 1; this._startHammer(); }
        break;
      case 'pedals':
        Weld.desolder(st, r.id);
        sfx('solder');
        this.row = Math.min(this.row, Weld.pedalsOf(st).length - 1);
        this.note = 'It is parts again.';
        break;
      default:
        sfx('confirm');
        this.filling = { who: r.id, at: this.col, row: this.row };
        this.row = 0;
    }
  }

  _solder() {
    const since = this.ui.time.now - this.beatAt;
    const clean = !this.guided || !this._hammer || Math.min(since, BEAT - since) <= NEAR;
    const pedal = Weld.solder(this.game, this.data, this.picked);
    if (!pedal) { sfx('cancel'); return; }
    sfx('solder');
    this.picked = [];
    this._stopHammer();
    if (this.guided) { this.made = { id: pedal.id, circuit: pedal.circuit, clean }; this._close(); return; }
    this.note = `One pedal. ${Weld.pedalDesc(this.data, pedal)}`;
  }

  _close() {
    if (this.state === 'closed') return;
    this.state = 'closed';
    this._stopHammer();
    if (this._auto) { this._auto.remove(); this._auto = null; }
    this._clear();
    for (const o of this.frame) o.destroy();
    this.frame = [];
    const r = this._resolve;
    this._resolve = null;
    if (r) r(this.made);
  }

  forceClose() { this._close(); }

  debugState() {
    const rows = this.state === 'open' ? this.rows() : [];
    return {
      type: 'weld', state: this.state, guided: this.guided ? [...this.guided] : null, page: this.page, row: this.row, col: this.col, picked: [...this.picked],
      filling: this.filling ? { who: this.filling.who, at: this.filling.at } : null, note: this.note,
      rows: rows.map((r) => ({ id: r.id, label: r.label, right: r.right || '', disabled: !!r.disabled, reason: r.reason || null })),
      beat: this._hammer ? this.ui.time.now - this.beatAt : null,
    };
  }
}
