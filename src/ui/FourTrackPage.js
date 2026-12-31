// The four-track's page (engine/FourTrack.js has the rules). Two views of one tape:
//   the BOARD: a row for each voice (its time signature, and the parts it plays, in order), then PLAY, TEMPO, KEY,
//     SCALE, TITLE and WIPE. Confirm on a voice's name opens the part; confirm on anything else in the row turns it.
//   the PART: one bar of one voice on a grid. Confirm puts a note down or takes it off. Confirm held, with left or
//     right, makes it longer or shorter. Up from the top row reaches the part letter.
// The `run` key plays and stops from either one. An edit is heard the next time the bar comes round.
// Each voice loops in its own time. When they all come down on a one together, the frame lights up.
// Resolves with { type: 'back' | 'title' | 'wipe' }.
import { services } from '../engine/services.js';
import { DEPTH, COLORS, SCREEN_W, SCREEN_H, textStyle, sfx } from './theme.js';
import { smallText, SMALL_W } from './SmallType.js';
import {
  BPM, CHAIN, DRUMS, HOLD, KEY_NAMES, METERS, PARTS, ROWS, SCALES, STICKY_METER, TICKS, VOICES, barTicks, groupStarts, headOf,
  lengthAt, meeting, placeNote, playedChain, playedMeter, removeNote, rowNote, stretchNote, tapeId, tapeSong, toggleDrum,
} from '../engine/FourTrack.js';

const BOX = { x: 6, y: 6, w: 244, h: 212 };
const LEFT = BOX.x + 10;
const RIGHT = BOX.x + BOX.w - 8;
const BLACK = 0x141018;
const FILL = 0x142050;
const EDGE = 0xf8f8f8;
const DARK = 0x0c1434;
const LIGHT = 0x24346c;
const GOLD_N = 0xf8d820;
const GOLD = '#f8d820';
const GRAY = '#9aa0a8';
const INK = { guitar: 0xff5fd2, lead: 0x40e0f0, bass: 0x39ff8a, drums: 0xe88830 };
// The board.
const VOICE_Y = 38;
const VOICE_H = 18;
const NAME_COLS = 6;
const METER_X = LEFT + 62;
const SLOT_X = LEFT + 104;
const SLOT_W = 15;
const SETTINGS = ['PLAY', 'TEMPO', 'KEY', 'SCALE', 'TITLE', 'WIPE'];
const SETTING_Y = 116;
const SETTING_H = 11;
const VALUE_X = LEFT + 62;
// The part.
const GRID = { x: 36, y: 40, w: 208, h: 120, maxCell: 14 };
const NOTE_Y = 186;
const FOOT_Y = 204;
const FLASH_TICKS = TICKS / 2;
const AUTO_MS = 60;

export default class FourTrackPage {
  /**
   * @param {import('../scenes/UIScene.js').default} ui
   * @param {{ tape: object, n?: number, sticky?: boolean, memory?: object, onEdit?: () => boolean }} opts `memory` keeps
   *   the cursor while a dial or a question is up; `onEdit` writes the tape down, and says false when it could not
   */
  constructor(ui, { tape, n = 1, sticky = false, memory = {}, onEdit = () => true }) {
    this.ui = ui;
    this.tape = tape;
    this.n = n;
    this.sticky = sticky;
    this.onEdit = onEdit;
    this.at = memory;
    this.at.row ??= 0;
    this.at.col ??= 0;
    this.view = 'board';
    this.voice = VOICES[0].id;
    this.part = 0;
    this.step = 0;
    this.pitch = 1; // the row of the grid, from the bottom; one past the top is the part letter
    this.grab = null; // the note under a held confirm: { head, was: it was there before the press, moved }
    this.note = '';
    this.objs = [];
    this.frame = [];
    this.state = 'idle';
    this._resolve = null;
    this._auto = null;
    this._tick = () => this._update();
  }

  show() {
    return new Promise((resolve) => {
      this._resolve = resolve;
      const d = DEPTH.MENU + 10;
      this.back = this.ui.add.graphics().setDepth(d);
      this.live = this.ui.add.graphics().setDepth(d + 3); // what moves with the song
      this.frame.push(this.back, this.live);
      this.back.fillStyle(BLACK, 1).fillRect(0, 0, SCREEN_W, SCREEN_H);
      this.back.fillStyle(EDGE, 1).fillRect(BOX.x - 1, BOX.y - 1, BOX.w + 2, BOX.h + 2);
      this.back.fillStyle(FILL, 1).fillRect(BOX.x, BOX.y, BOX.w, BOX.h);
      this.state = 'open';
      this._draw();
      this.ui.events.on('update', this._tick);
      if (this.ui.autoAdvance) this._auto = this.ui.time.delayedCall(AUTO_MS, () => { this._auto = null; this._close('back'); });
    });
  }

  // ---- the song ---------------------------------------------------------------------------------------------------

  /** The Sequencer playing this tape, or null. */
  get seq() {
    const a = services.audio;
    return a && a.currentMusic === tapeId(this.n) ? a.sequencer : null;
  }

  get meter() { return playedMeter(this.tape, this.voice, this.sticky); }
  get cells() { return this.tape.voices[this.voice].parts[this.part]; }
  get rows() { return this.voice === 'drums' ? DRUMS.length : ROWS; }

  playStop() {
    const a = services.audio;
    if (!a || typeof a.updateSong !== 'function') return;
    if (this.seq) a.stopMusic({ fade: 0.05 });
    else { a.updateSong(tapeSong(this.tape, this.n, this.sticky)); a.playMusic(tapeId(this.n), { fade: 0, restart: true }); }
    this._draw();
  }

  /** Something on the tape changed: write it down, and let the song that is playing have it. */
  _edited() {
    if (this.onEdit() === false) this.note = 'THIS MACHINE WOULD NOT KEEP IT.';
    if (this.seq) services.audio.updateSong(tapeSong(this.tape, this.n, this.sticky));
  }

  /** One note, so a press is heard when the song is not playing. */
  _sound(row) {
    const a = services.audio;
    if (this.seq || !a || !a.synth) return;
    const v = VOICES.find((q) => q.id === this.voice);
    if (this.voice === 'drums') a.synth.drum(DRUMS[row - 1].token, { volume: v.volume });
    else a.synth.tone({ wave: v.wave, duty: v.duty, volume: v.volume, env: v.env, note: rowNote(this.tape, this.voice, row), duration: 0.14 });
  }

  // ---- keys -------------------------------------------------------------------------------------------------------

  onAction(action) {
    if (this.state !== 'open') return;
    this.note = '';
    if (this.view === 'board') this._onBoard(action); else this._onPart(action);
    if (this.state === 'open') this._draw();
  }

  _onBoard(action) {
    const { at } = this;
    const total = VOICES.length + SETTINGS.length;
    if (action === 'cancel') { sfx('cancel'); this._close('back'); return; }
    if (action === 'up' || action === 'down') { at.row = (at.row + (action === 'up' ? total - 1 : 1)) % total; sfx('cursor'); return; }
    if (at.row >= VOICES.length) { this._onSetting(SETTINGS[at.row - VOICES.length], action); return; }
    const { id } = VOICES[at.row];
    const cols = 2 + CHAIN;
    if (action === 'left' || action === 'right') { at.col = (at.col + (action === 'left' ? cols - 1 : 1)) % cols; sfx('cursor'); return; }
    if (action !== 'confirm') return;
    const voice = this.tape.voices[id];
    if (at.col === 0) {
      this.view = 'part';
      this.voice = id;
      this.part = Math.max(0, voice.chain.find((p) => p >= 0) ?? 0);
      this.step = 0;
      this.pitch = 1;
      sfx('confirm');
    } else if (at.col === 1) {
      if (id === 'drums' && this.sticky) { sfx('cancel'); this.note = `STICKY PLAYS IN ${STICKY_METER}.`; return; }
      voice.meter = METERS[(METERS.findIndex((m) => m.id === voice.meter) + 1) % METERS.length].id;
      if (/T$/.test(voice.meter)) this.note = 'T IS TRIPLETS. THREE TO THE BEAT.';
      sfx('cursor');
      this._edited();
    } else {
      // Empty, A, B, C, D, empty again.
      voice.chain[at.col - 2] = ((voice.chain[at.col - 2] + 2) % (PARTS.length + 1)) - 1;
      sfx('cursor');
      this._edited();
    }
  }

  _onSetting(name, action) {
    const dir = action === 'left' ? -1 : 1;
    const { tape } = this;
    const turn = (v, n) => (v + dir + n) % n;
    if (action === 'confirm' && name === 'TITLE') { sfx('confirm'); this._close('title'); return; }
    if (action === 'confirm' && name === 'WIPE') { sfx('confirm'); this._close('wipe'); return; }
    if (name === 'PLAY') { if (action === 'confirm') this.playStop(); return; }
    if (name === 'TEMPO') tape.bpm = Math.max(BPM.min, Math.min(BPM.max, tape.bpm + dir * BPM.step));
    else if (name === 'KEY') tape.key = turn(tape.key, KEY_NAMES.length);
    else if (name === 'SCALE') tape.scale = turn(tape.scale, SCALES.length);
    else return;
    sfx('cursor');
    this._edited();
  }

  _onPart(action) {
    const { cells } = this;
    const { steps } = this.meter;
    const top = this.rows + 1;
    if (action === 'cancel') { this.grab = null; this.view = 'board'; sfx('cancel'); return; }
    if (this.pitch === top) {
      if (action === 'left' || action === 'right') { this.part = (this.part + (action === 'left' ? PARTS.length - 1 : 1)) % PARTS.length; sfx('cursor'); } else if (action === 'up' || action === 'down') { this.pitch = action === 'up' ? 1 : this.rows; sfx('cursor'); }
      return;
    }
    if (action === 'up' || action === 'down') {
      this.grab = null;
      this.pitch += action === 'up' ? 1 : -1;
      if (this.pitch < 1) this.pitch = top;
      sfx('cursor');
      return;
    }
    if (action === 'left' || action === 'right') {
      const dir = action === 'left' ? -1 : 1;
      if (this.grab && this._holding()) {
        this.grab.moved = true;
        if (stretchNote(cells, this.grab.head, dir, steps)) { this.step = this.grab.head + lengthAt(cells, this.grab.head, steps) - 1; this._edited(); }
        return;
      }
      this._release();
      this.step = (this.step + dir + steps) % steps;
      sfx('cursor');
      return;
    }
    if (action !== 'confirm') return;
    this._release();
    if (this.voice === 'drums') {
      toggleDrum(cells, this.step, this.pitch);
      if (cells[this.step] & (1 << (this.pitch - 1))) this._sound(this.pitch); else sfx('cancel');
      this._edited();
      return;
    }
    const head = headOf(cells, this.step);
    if (head >= 0 && cells[head] === this.pitch) { this.grab = { head, was: true, moved: false }; return; } // taken off when confirm comes up, unless it is dragged
    placeNote(cells, this.step, this.pitch);
    this.grab = { head: this.step, was: false, moved: false };
    this._sound(this.pitch);
    this._edited();
  }

  _holding() { return !!(services.input && services.input.isDown('confirm')); }

  /** Confirm came up. A note that was already there, and was not dragged, comes off. */
  _release() {
    const g = this.grab;
    this.grab = null;
    if (!g || !g.was || g.moved) return false;
    removeNote(this.cells, g.head);
    sfx('cancel');
    this._edited();
    return true;
  }

  // ---- drawing ----------------------------------------------------------------------------------------------------

  _update() {
    if (this.state !== 'open') return;
    if (services.input && services.input.justPressed('run')) this.playStop();
    if (this.grab && !this._holding() && this._release()) this._draw();
    this._drawLive();
  }

  _clear() {
    for (const o of this.objs) o.destroy();
    this.objs = [];
  }

  _draw() {
    this._clear();
    const d = DEPTH.MENU + 12;
    this.g = this.ui.add.graphics().setDepth(d);
    this.objs.push(this.g);
    this.big = (x, y, t, c = COLORS.text) => { const o = this.ui.add.text(x, y, t, textStyle(c)).setDepth(d + 2); this.objs.push(o); return o; };
    this.small = (x, y, t, c = COLORS.text) => { const o = smallText(this.ui, x, y, t, c).setDepth(d + 2); this.objs.push(o); return o; };
    if (this.view === 'board') this._drawBoard(); else this._drawPart();
    this._drawLive();
  }

  _foot(text) { this.small(LEFT, FOOT_Y, text, GRAY); }

  _drawBoard() {
    const { at, tape } = this;
    this.big(LEFT, BOX.y + 9, 'FOUR-TRACK');
    this.small(RIGHT - tape.title.length * SMALL_W, BOX.y + 10, tape.title, GOLD);
    VOICES.forEach((v, i) => {
      const y = VOICE_Y + i * VOICE_H;
      const on = (col) => at.row === i && at.col === col;
      const voice = tape.voices[v.id];
      const name = v.id === 'drums' && this.sticky ? 'STICKY' : v.label;
      this.g.fillStyle(INK[v.id], 1).fillRect(LEFT - 5, y, 2, 9);
      this.big(LEFT, y + 1, name.slice(0, NAME_COLS), on(0) ? GOLD : COLORS.text);
      this.small(METER_X, y + 1, playedMeter(tape, v.id, this.sticky).id, on(1) ? GOLD : v.id === 'drums' && this.sticky ? GRAY : COLORS.text);
      const last = playedChain(voice).length;
      voice.chain.forEach((p, k) => {
        const x = SLOT_X + k * SLOT_W;
        this.g.fillStyle(p >= 0 ? LIGHT : DARK, 1).fillRect(x, y - 2, SLOT_W - 2, 13);
        if (on(2 + k)) this.g.lineStyle(1, GOLD_N, 1).strokeRect(x + 0.5, y - 1.5, SLOT_W - 3, 12);
        if (p >= 0) this.small(x + 4, y + 1, PARTS[p]);
        else if (k < last) this.small(x + 4, y + 1, '-', GRAY); // a bar of rest
      });
    });
    const values = { PLAY: this.seq ? 'STOP IT' : 'FROM THE TOP', TEMPO: `< ${tape.bpm} >`, KEY: `< ${KEY_NAMES[tape.key]} >`, SCALE: `< ${SCALES[tape.scale].id} >`, TITLE: tape.title, WIPE: 'BLANK TAPE' };
    SETTINGS.forEach((s, i) => {
      const y = SETTING_Y + i * SETTING_H;
      const on = at.row === VOICES.length + i;
      this.big(LEFT, y, s, on ? GOLD : COLORS.text);
      this.small(VALUE_X, y, values[s], on ? GOLD : GRAY);
    });
    const meet = meeting(tape, this.sticky);
    const who = meet && VOICES.find((v) => v.id === meet.voice).label;
    this.small(LEFT, NOTE_Y, this.note || (meet ? `ALL ON THE ONE EVERY ${meet.bars} ${who} BARS.` : ''), this.note ? COLORS.text : GRAY);
    const setting = SETTINGS[at.row - VOICES.length];
    const what = setting ? { TEMPO: '< > CHANGE', KEY: '< > CHANGE', SCALE: '< > CHANGE', PLAY: 'Z PLAY' }[setting] || 'Z PICK' : ['Z OPEN IT', 'Z NEXT TIME'][at.col] || 'Z NEXT PART';
    this._foot(`${what}   SHIFT ${this.seq ? 'STOP' : 'PLAY'}   X DONE`);
  }

  /** The size of a grid cell for this voice. */
  get cell() { return { w: Math.min(GRID.maxCell, Math.floor(GRID.w / this.meter.steps)), h: this.voice === 'drums' ? 20 : 10 }; }
  _rowY(row) { return GRID.y + (this.rows - row) * this.cell.h; }

  _drawPart() {
    const { g, cells, tape, voice, meter } = this;
    const { steps } = meter;
    const { w, h } = this.cell;
    const head = this.pitch === this.rows + 1;
    const name = voice === 'drums' && this.sticky ? 'STICKY' : VOICES.find((v) => v.id === voice).label;
    this.big(LEFT, BOX.y + 9, name);
    this.small(LEFT + 62, BOX.y + 10, meter.id, GRAY);
    this.big(LEFT + 112, BOX.y + 9, `PART < ${PARTS[this.part]} >`, head ? GOLD : COLORS.text);
    // The bar, a shade to a group, and a tick over the first step of each.
    let at = 0;
    meter.groups.forEach((n, k) => {
      g.fillStyle(k % 2 ? DARK : LIGHT, 1).fillRect(GRID.x + at * w, GRID.y, n * w, this.rows * h);
      at += n;
    });
    for (const s of groupStarts(meter)) g.fillStyle(EDGE, 1).fillRect(GRID.x + s * w, GRID.y - 4, w - 1, 2);
    g.fillStyle(FILL, 1);
    for (let s = 1; s < steps; s++) g.fillRect(GRID.x + s * w - 1, GRID.y, 1, this.rows * h);
    for (let r = 1; r <= this.rows; r++) {
      g.fillRect(GRID.x, this._rowY(r) + h - 1, steps * w, 1);
      const root = voice !== 'drums' && (r - 1) % SCALES[tape.scale].notes.length === 0;
      this.small(LEFT - 2, this._rowY(r) + (h - 9) / 2, voice === 'drums' ? DRUMS[r - 1].label : rowNote(tape, voice, r), r === this.pitch ? GOLD : root ? COLORS.text : GRAY);
    }
    g.fillStyle(INK[voice], 1);
    for (let s = 0; s < steps; s++) {
      const x = GRID.x + s * w;
      if (voice === 'drums') { for (let r = 1; r <= this.rows; r++) if (cells[s] & (1 << (r - 1))) g.fillRect(x, this._rowY(r) + 3, w - 1, h - 7); } else if (cells[s] > 0) g.fillRect(x, this._rowY(cells[s]) + 1, lengthAt(cells, s, steps) * w - 2, h - 3);
    }
    if (!head) g.lineStyle(1, GOLD_N, 1).strokeRect(GRID.x + this.step * w - 0.5, this._rowY(this.pitch) - 0.5, w, h);
    const unused = !tape.voices[voice].chain.includes(this.part);
    this.small(LEFT, NOTE_Y - 12, this.note || (unused ? `PART ${PARTS[this.part]} IS NOT IN THE SONG YET.` : ''), GOLD);
    this.small(LEFT, NOTE_Y, head ? '< > ANOTHER PART' : voice === 'drums' ? 'Z HIT' : 'Z NOTE   HOLD Z AND > LONGER', GRAY);
    this._foot(`SHIFT ${this.seq ? 'STOP' : 'PLAY'}   X BACK TO THE BOARD`);
  }

  /** Where a voice is in its own loop: `{ place, step }`, or null when it is not in the song or the song is not playing. */
  _where(id, tick) {
    const chain = playedChain(this.tape.voices[id]);
    if (!chain.length) return null;
    const m = playedMeter(this.tape, id, this.sticky);
    const t = tick % (chain.length * barTicks(m));
    return { place: Math.floor(t / barTicks(m)), step: Math.floor((t % barTicks(m)) / m.every), part: chain[Math.floor(t / barTicks(m))] };
  }

  _drawLive() {
    const { live } = this;
    live.clear();
    const pos = this.seq && this.seq.position;
    this.together = false;
    if (!pos) return;
    const meet = meeting(this.tape, this.sticky);
    if (meet && pos.step % meet.ticks < FLASH_TICKS) {
      this.together = true;
      live.lineStyle(3, GOLD_N, 1).strokeRect(BOX.x + 1.5, BOX.y + 1.5, BOX.w - 3, BOX.h - 3);
    }
    if (this.view === 'board') {
      VOICES.forEach((v, i) => {
        const at = this._where(v.id, pos.step);
        if (at) live.fillStyle(at.step === 0 ? EDGE : INK[v.id], 1).fillRect(SLOT_X + at.place * SLOT_W, VOICE_Y + i * VOICE_H + 11, SLOT_W - 2, 2);
      });
      return;
    }
    const at = this._where(this.voice, pos.step);
    if (at && at.part === this.part) live.fillStyle(EDGE, 1).fillRect(GRID.x + at.step * this.cell.w, GRID.y + this.rows * this.cell.h + 1, this.cell.w - 1, 3);
  }

  forceClose() { this._close('back'); }

  _close(type) {
    if (this.state === 'closed') return;
    this._release();
    this.state = 'closed';
    this.ui.events.off('update', this._tick);
    if (this._auto) { this._auto.remove(); this._auto = null; }
    this._clear();
    for (const o of this.frame) o.destroy();
    this.frame = [];
    const r = this._resolve;
    this._resolve = null;
    if (r) r({ type });
  }

  debugState() {
    return {
      type: 'fourtrack', state: this.state, view: this.view, row: this.at.row, col: this.at.col, voice: this.voice, part: this.part, step: this.step,
      pitch: this.pitch, playing: !!this.seq, together: !!this.together, sticky: this.sticky, meter: this.meter.id, note: this.note,
      holding: this.cells.filter((c) => c === HOLD).length, tape: JSON.parse(JSON.stringify(this.tape)),
    };
  }
}
