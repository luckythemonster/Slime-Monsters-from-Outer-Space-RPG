// MenuScene: pause menu overlay (Esc) above a paused Explore. Items / Tabs / Riffs / Practice / Equip / Status /
// Save / Options / Quit. Everything is a ui/ListMenu.js list over one ui/MenuFrame.js frame:
//   - The band is beside the main list, and every list puts its hint in the same place along the bottom.
//   - Every cursor stays where it was left: after using an item, after equipping, on the way back out, and the next
//     time the menu is opened. `state.menus` holds them (never saved).
//   - What just happened is a note in the hint window. Nothing makes the player wait.
//   - Left or right from the main list goes to the band window, where two members trade places (`arrange`).
//   - Cancel and Escape go back one list. C (or Start) closes the menu from anywhere.
// TABS is the clipboard's own page (ui/TabsPage.js): it joins the list the first time a tab or a credit is held.
// ZINE is Δ TRANSMISSION (ui/ZinePage.js): it joins the list when the first issue comes, at the end of Chapter 1.
// EQUIP swaps instruments/accessories from the bag (DESIGN.md "Items, equipment, shops"); SAVE is
// grayed "Find the dog" unless a Bajonka `save` entity is adjacent, and then opens her clipboard.
import Phaser from 'phaser';
import { services } from '../engine/services.js';
import { audioCall } from '../engine/Audio.js';
import { SECOND_STICKER, isLocked, leaderOf, slotKind, slotsOf } from '../engine/Party.js';
import { applyOptimize, fitsMember, optimizable, optimizePlan } from '../engine/Optimize.js';
import { riffs as RIFFS } from '../engine/battle/data.js';
import { coverFor, ensureCovers } from '../engine/Covers.js';
import { isBenched } from '../engine/battle/setup.js';
import { BENCH_NOTE, benchNoteVar } from '../engine/EventRunner.js';
import { isEmptied, EMPTIED, EMPTIED_HINT } from '../engine/Collision.js';
import { tabsPage } from '../engine/Tabs.js';
import { zinePage } from '../engine/Zine.js';
import { lyricsPage } from '../engine/Lyrics.js';
import { longboxPage } from '../engine/Longbox.js';
import { bankOf, sourceOf, termsOn } from '../engine/Terms.js';
import { breathMax, breathNow } from '../engine/Clause.js';
import { runOptions } from '../ui/Options.js';
import { boardOf } from '../engine/Weld.js';
import { dressedSheet } from '../engine/Gear.js';
import MenuFrame, { AMP_COLOR, HINT_BOX, HP_COLOR, PAGE, pageDepth } from '../ui/MenuFrame.js';
import { COLORS, SIDE } from '../ui/theme.js';

/**
 * PRACTICE joins the list when its first tier opens (Chapter 2); Chapter 1's menu is as it shipped. TABS joins it
 * the first time a tab or a credit is held (docs/chapters/CH03_DESIGN.md "The TABS page").
 */
const TOP_ITEMS = ['Items', 'Terms', 'Tabs', 'Zine', 'Lyrics', 'Longbox', 'Riffs', 'Practice', 'Equip', 'Status', 'Save', 'Options', 'Quit'];
const PRACTICE_FROM_CHAPTER = 2;
/** Every row has a hint, so the hint window under the menu is never blank. Save's depends on the dog. */
const TOP_HINTS = { Items: 'Use what is in the bag.', Terms: 'Fine print. Lucky says it out loud.', Tabs: 'Clipped to the agreement.', Zine: 'Out of Duluth. Free. Take one.', Lyrics: 'A line a chapter.', Longbox: 'An issue a chapter.', Riffs: 'What the band can play.', Practice: 'Spend jammies. Learn things.', Equip: 'Change the gear.', Status: 'Levels, HP, AMP, cash.', Options: 'Timing, volume, text.', Quit: 'Back to the title.' };
const UNPLUG = 'unplug';
const PEDALS_OFF = 'Turns pedals off.';
const SLOT_LABEL = { instrument: 'Inst', rig: 'Rig', wear: 'Wear', sticker: 'Stkr', sticker2: 'Stk2' };
const SLOT_NAME = { instrument: 'INSTRUMENT', rig: 'RIG', wear: 'WEAR', sticker: 'STICKER', sticker2: 'STICKER 2' };
const SLOT_COLS = 26; // the gear window, less its border and the cursor
const STAT_ROWS = [['HP', 'maxHp'], ['AMP', 'maxAmp'], ['ATK', 'atk'], ['DEF', 'def'], ['SPD', 'spd'], ['LCK', 'lck']];

// Where things are. The main list and the money on the left, the band on the right; a page takes the whole width.
const NAV = { x: 8, y: 6, w: 92, h: 122 };
const CASH = { x: 8, y: 130, w: 92, h: 34 };
// A tenth row (the Zine) makes the list one row taller, and the money and the clock share a line under it.
const NAV_ROWS = 9;
const ROW_H = 12;
const TIGHT_ROW_H = 11;
// A twelfth row (the Longbox) takes one more pixel off each, and the list is no taller for it.
const TIGHTEST_ROW_H = 10;
const TIGHTEST_FROM = 12;
// The thirteenth (the Terms, from Chapter 7) is the last one that fits.
const FULL_ROW_H = 9;
const FULL_FROM = 13;
const BAND = { x: 102, y: 6, w: 146, h: 158 };
const WHO = { x: 8, y: 6, w: 104, h: 86 };
const STATS = { x: 114, y: 6, w: 134, h: 86 };
const GEAR = { x: 8, y: 94, w: 240, h: 70 };
const PAGE_ROWS = 10;
// Four slots and OPTIMIZE in the gear window. The pane behind it keeps the same pitch, so nothing jumps. A Mark II has a
// second sticker, and six rows sit a pixel tighter.
const GEAR_ROW_H = 10;
const gearRowH = (slots) => (slots > 4 ? GEAR_ROW_H - 1 : GEAR_ROW_H);
const OPTIMIZE = 'optimize';
const LEGEND = {
  top: 'Z PICK   X BACK   C CLOSE',
  band: 'Z PICK   > BAND ORDER   X BACK   C CLOSE',
  arrange: 'Z PICK   < MENU   X BACK   C CLOSE',
  member: '< > MEMBER   X BACK   C CLOSE',
  options: '< > CHANGE   X BACK   C CLOSE',
};

/** "Wear: Spiky Slime Sunglasses" is 28 columns: a row that does not fit is cut at a word, never mid-word. */
function slotRow(prefix, name) {
  const full = `${prefix}: ${name}`;
  if (full.length <= SLOT_COLS) return full;
  const words = full.slice(0, SLOT_COLS).split(' ');
  if (words.length > 2) words.pop();
  return `${words.join(' ').slice(0, SLOT_COLS - 1)}…`;
}

const newPieces = (who, plan) => `${who}: ${plan.length} new ${plan.length === 1 ? 'piece' : 'pieces'} on.`;

export default class MenuScene extends Phaser.Scene {
  constructor() { super({ key: 'Menu' }); }

  create() {
    this.closed = false;
    this.frame = new MenuFrame(this.ui, 'pause.frame');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.closed = true; });
    this.loop();
  }

  update() {
    if (this.closed || !services.input.justPressed('menu')) return;
    // Escape is also the open list's cancel (theme.js KEY_ACTIONS): there it goes back one list, and only C or Start
    // closes the menu whole.
    const escape = services.input.lastCode === 'Escape' && this.ui.isBusy();
    services.input.consume();
    if (!escape) this.close();
  }

  get ui() { return services.ui; }
  get state() { return services.state; }

  /** The cursor memory of one page. */
  memory(page) { return (this.state.menus[page] ||= {}); }

  /**
   * A list on this menu. It stays on screen under whatever it opens, its cursor comes back to the row it left, and its
   * hint is in the usual place. `page` names all three.
   */
  list(page, items, level, opts) {
    return this.ui.menu(items, { depth: pageDepth(level), hintBox: HINT_BOX, instant: true, keep: `pause.${page}`, memory: this.memory(page), cancelable: true, ...opts });
  }

  /** Let go of a page's lists when it is left by any door but cancel. */
  release(...pages) { for (const p of pages) this.ui.releaseKept(`pause.${p}`); }

  async loop() {
    while (!this.closed) {
      const dog = this.nearbySave();
      const tabs = tabsPage(this.state, services.data.tabs);
      const zine = zinePage(this.state, services.data.zine, services.data.enemies);
      const lyrics = lyricsPage(this.state, services.data);
      const longbox = longboxPage(this.state, services.data);
      const terms = termsOn(this.state.flags) ? bankOf(this.state.vars, services.data).map((c) => ({ ...c, source: sourceOf(services.data, c.id, this.state.flags) })) : [];
      const rows = TOP_ITEMS.filter((label) => (label !== 'Practice' || (this.state.chapter || 1) >= PRACTICE_FROM_CHAPTER) && (label !== 'Tabs' || tabs.any) && (label !== 'Zine' || zine.any) && (label !== 'Lyrics' || lyrics.any) && (label !== 'Longbox' || longbox.any) && (label !== 'Terms' || terms.length));
      const items = rows.map((label) => (label === 'Save' ? { id: label, label, disabled: !dog, hint: dog ? 'Bajonka is here.' : 'Find the dog' } : { id: label, label, hint: TOP_HINTS[label] }));
      this.extraRows = Math.max(0, items.length - NAV_ROWS);
      // An eleventh row (the Lyrics) sits the rows a pixel tighter, so the money keeps its line.
      const tight = this.extraRows > 1;
      const rowH = items.length >= FULL_FROM ? FULL_ROW_H : items.length >= TIGHTEST_FROM ? TIGHTEST_ROW_H : tight ? TIGHT_ROW_H : ROW_H;
      this.squeeze = tight ? items.length * rowH - NAV_ROWS * ROW_H : this.extraRows * ROW_H;
      this.drawBand();
      const several = this.state.party.members.length > 1;
      this.frame.legend(several ? LEGEND.band : LEGEND.top);
      const idx = await this.list('top', items, 0, { x: NAV.x, y: NAV.y, width: NAV.w, height: NAV.h + this.squeeze, rowH, sides: several });
      if (this.closed) return;
      if (idx === SIDE.LEFT || idx === SIDE.RIGHT) { await this.arrange(); continue; }
      if (idx < 0) { this.close(); return; }
      switch (rows[idx]) {
        case 'Items': await this.items(); break;
        case 'Terms': {
          const lucky = this.state.party.get('lucky');
          await this.ui.terms({ mode: 'read', rows: terms, breath: breathNow(lucky, services.data.riffs), max: breathMax(lucky, services.data.riffs) });
          break;
        }
        case 'Tabs': await this.ui.tabs(tabs); break;
        case 'Zine': await this.ui.zine(zine); break;
        case 'Lyrics': await this.ui.lyrics(lyrics); break;
        case 'Longbox': await this.ui.longbox(longbox); break;
        case 'Riffs': await this.riffs(); break;
        case 'Practice': await this.ui.runPractice(this.state, () => this.closed, this.memory('practice')); break;
        case 'Equip': await this.equip(); break;
        case 'Status':
          this.frame.legend(this.state.party.members.length > 1 ? LEGEND.member : LEGEND.top);
          await this.ui.statusPage(this.statusPages(), this.memory('status'));
          break;
        case 'Save': await this.save(dog); return;
        case 'Options':
          this.frame.legend(LEGEND.options);
          await runOptions(this.ui, services.settings, () => this.closed, this.state, { depth: pageDepth(1), hintBox: HINT_BOX, memory: this.memory('options') });
          break;
        case 'Quit': if (await this.quit()) return; break;
        default: break;
      }
    }
  }

  /** The texture a member is drawn with on the map, gear and all (Diego's hair makes that sheet taller). Lucky keeps the mood the map has them in. */
  spriteOf(m) {
    const { manifest } = services.data;
    const def = this.state.party.def(m.id);
    const pl = this.explore && this.explore.player;
    const mood = pl && m === leaderOf(this.state) ? pl.sheet : null;
    const fits = (k) => { const e = k && manifest && manifest[k]; return e && e.frameWidth <= 24 && e.frameHeight <= 32; };
    const sheet = [mood, def.sprite].find(fits);
    return sheet ? dressedSheet(this.ui, manifest, sheet, m.equip) : null;
  }

  /** How far apart the members are in the band window. */
  get bandStep() { return Math.min(36, Math.floor((BAND.h - 12) / Math.max(1, this.state.party.members.length))); }

  /** The band and the money, beside the main list. `held` is the member who is about to trade places. */
  drawBand(held = null) {
    const p = this.state.party;
    const step = this.bandStep;
    const room = step >= 28; // six or more (the debug menu can do it): the AMP line goes
    this.frame.pane('band', BAND, (d) => {
      p.members.forEach((m, i) => {
        const s = p.stats(m.id);
        const x = BAND.x + 30;
        const right = BAND.x + BAND.w - 8;
        const y = BAND.y + 8 + i * step;
        const down = m.hp <= 0;
        d.sprite(BAND.x + 16, y + 24, this.spriteOf(m));
        d.text(x, y, p.def(m.id).name, m.id === held ? COLORS.yellow : down ? COLORS.red : this.benchNote(m) ? COLORS.disabled : COLORS.text);
        d.right(right, y, `Lv${p.levelOf(m.id)}`, COLORS.tip);
        d.small(x, y + 10, down ? 'DOWN' : `HP ${m.hp}/${s.maxHp}`, down ? COLORS.red : COLORS.text);
        d.bar(x + 68, y + 12, right - x - 68, m.hp, s.maxHp, HP_COLOR);
        if (!room) return;
        d.small(x, y + 19, `AMP ${m.amp}/${s.maxAmp}`);
        d.bar(x + 68, y + 21, right - x - 68, m.amp, s.maxAmp, AMP_COLOR);
      });
    });
    const min = Math.floor(this.state.playtimeMs / 60000);
    const played = `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
    const squeeze = this.squeeze || 0;
    this.frame.pane('cash', { ...CASH, y: CASH.y + squeeze, h: CASH.h - squeeze }, (d) => {
      const cash = `$${this.state.money}`;
      // Squeezed, there is one line. SCRAP is worth more on it than the clock is. A lot of money goes in small type to
      // leave it room, and more than that has the line to itself.
      const side = this.state.scrap > 0 ? `${this.state.scrap} SCRAP` : played;
      const room = CASH.w - 16 - 4 - side.length * 6;
      const tiny = squeeze > 0 && cash.length * 8 > room && cash.length * 6 <= room;
      if (tiny) d.small(CASH.x + 8, CASH.y + squeeze + 8, cash, COLORS.yellow);
      else d.text(CASH.x + 8, CASH.y + squeeze + 7, cash, COLORS.yellow);
      if (this.state.scrap > 0 && !squeeze) d.right(CASH.x + CASH.w - 8, CASH.y + 7, `${this.state.scrap} SCRAP`, COLORS.tip);
      if (squeeze && (tiny || cash.length * 8 <= room)) d.small(CASH.x + CASH.w - 8 - side.length * 6, CASH.y + squeeze + 8, side);
      if (!squeeze) d.small(CASH.x + 8, CASH.y + 19, `PLAYED ${played}`);
    });
  }

  /**
   * The band's order: pick a member in the band window, pick another, and they trade places. The cursor is the only
   * thing drawn; the rows are the window's own. Cancel lets go of the first one, then goes back to the main list.
   */
  async arrange() {
    const p = this.state.party;
    const { members } = p;
    const name = (m) => p.def(m.id).name;
    const at = { x: BAND.x - 12, y: BAND.y - 2, width: BAND.w, height: BAND.h, rowH: this.bandStep, bare: true };
    let note = '';
    this.frame.legend(LEGEND.arrange);
    while (!this.closed) {
      const front = name(leaderOf(this.state));
      const rows = members.map((m) => ({ id: m.id, label: name(m), hint: [this.benchNote(m), `Move ${name(m)}?`, `${front} walks in front, whatever the order.`].filter(Boolean).join('\n') }));
      const i = await this.list('order', rows, 1, { ...at, sides: true, note });
      if (this.closed) return;
      if (i < 0) break;
      note = '';
      const a = members[i];
      this.drawBand(a.id);
      const spots = members.map((m) => ({ id: m.id, label: name(m), hint: m === a ? `Who trades places with ${name(a)}?` : `${name(a)} and ${name(m)} trade places.` }));
      const j = await this.list('place', spots, 2, { ...at, memory: { id: a.id } });
      if (this.closed) return;
      this.release('place');
      const b = members[j];
      if (b && p.swap(a.id, b.id)) {
        this.explore?.reorderFollowers();
        audioCall('sfx', 'item');
        note = `${name(a)} and ${name(b)} traded places.`;
      }
      this.drawBand();
    }
    this.release('order');
  }

  /** The Explore scene this menu sits over (paused). */
  get explore() { return this.scene.get('Explore'); }

  /** A `save` entity (Bajonka) on a tile next to the player, or null. */
  nearbySave() {
    const ex = this.explore;
    if (!ex || !ex.player || !ex.entities) return null;
    for (const e of ex.entities.values()) {
      if (e.type !== 'save') continue;
      if (Math.abs(e.tileX - ex.player.tileX) + Math.abs(e.tileY - ex.player.tileY) === 1) return e;
    }
    return null;
  }

  /** Resume Explore and stop this overlay. */
  close() {
    if (this.closed) return;
    this.closed = true;
    audioCall('sfx', 'cancel');
    this.ui.closeAll();
    this.scene.resume('Explore');
    this.scene.stop();
  }

  /** Where a benched member is ("With the amp."), or null for someone on stage. */
  benchNote(m) {
    if (!isBenched(this.state, m.id)) return null;
    return String(this.state.vars[benchNoteVar(m.id)] || BENCH_NOTE);
  }

  /**
   * Rows for a list of the band. While anyone is on the bench every row says where its member is, so the hint
   * window under the list is never blank.
   */
  memberRows(members) {
    const p = this.state.party;
    const anyBenched = members.some((m) => this.benchNote(m));
    return members.map((m) => ({ id: m.id, label: p.def(m.id).name, hint: anyBenched ? this.benchNote(m) || 'On stage.' : null }));
  }

  /** The bag. Using something leaves the cursor on it; the band window stays up while there is more of it to use. */
  async items() {
    const inv = this.state.inventory;
    let note = '';
    while (!this.closed) {
      const list = inv.consumables();
      this.frame.legend(LEGEND.top);
      const rows = list.length ? list.map((e) => ({ id: e.id, label: e.def.name, value: `x${e.qty}`, hint: e.def.desc })) : [{ label: 'No items.', gray: true, hint: 'The bag is empty.' }];
      const i = await this.list('items', rows, 1, { x: PAGE.x, y: PAGE.y, width: PAGE.w, height: PAGE.h, rows: PAGE_ROWS, title: 'ITEMS', note });
      if (this.closed || i < 0) return;
      if (!list.length) { this.release('items'); return; } // autoAdvance: a gray row cannot be confirmed by hand
      note = await this.use(list[i]);
      if (this.closed) return;
      this.drawBand();
    }
  }

  /** Use an item from the bag. Returns the line for the hint window: what happened, or why it did not. */
  async use(item) {
    const inv = this.state.inventory;
    const p = this.state.party;
    const eff = item.def.effect || {};
    const spend = () => { inv.remove(item.id, 1); audioCall('sfx', 'item'); };
    // The Lint Strip: letters of the room's word, not anybody's HP.
    if (eff.hush) {
      if (!(this.state.vars.noise > 0)) return 'It is quiet already.';
      this.state.set('vars.noise', Math.max(0, this.state.vars.noise - eff.hush));
      spend();
      return `${eff.hush} letters go out.`;
    }
    // RECESS: the band rests where it stands, once a chapter. The pass is never used up.
    if (eff.recess) {
      if (this.state.vars.recessChapter === this.state.chapter) return 'Recess was already today. One a chapter.';
      p.healAll();
      this.state.set('vars.recessChapter', this.state.chapter);
      audioCall('sfx', 'item');
      return 'Recess. Everybody is full. One a chapter.';
    }
    if (item.def.battleOnly && eff.hpPctAll) return 'Save it for a fight.';
    // A loaf heals everyone 20%: no one to pick (Challah).
    if (eff.hpPctAll) {
      for (const m of p.members) {
        if (m.hp > 0) p.heal(m.id, { hp: Math.floor((p.stats(m.id).maxHp * eff.hpPctAll) / 100) });
      }
      spend();
      return `Everyone: +${eff.hpPctAll}% HP.`;
    }
    if (item.def.battleOnly) return 'Save it for a fight.';
    if (p.members.length === 1) return this.useOn(item, p.members[0], spend);
    let note = '';
    while (!this.closed && inv.has(item.id)) {
      const { members } = p;
      const rows = members.map((m) => {
        const s = p.stats(m.id);
        const down = m.hp <= 0;
        return { id: m.id, label: p.def(m.id).name, value: down ? 'DOWN' : `${m.hp}/${s.maxHp}`, valueColor: down ? COLORS.red : null, hint: `HP ${m.hp}/${s.maxHp}  AMP ${m.amp}/${s.maxAmp}${this.benchNote(m) ? `\n${this.benchNote(m)}` : ''}` };
      });
      const i = await this.list('target', rows, 2, { x: 72, width: 168, y: 34, title: item.def.name.slice(0, 19), note });
      if (this.closed || i < 0) return '';
      note = this.useOn(item, members[i], spend);
      // The bag behind the band counts down too.
      const bag = this.ui.kept('pause.items');
      if (bag && inv.has(item.id)) bag.setValue(item.id, `x${inv.count(item.id)}`);
    }
    this.release('target');
    return note;
  }

  /** Use an item on one member, if it does anything for them. */
  useOn(item, m, spend) {
    const p = this.state.party;
    const eff = item.def.effect || {};
    const { name } = p.def(m.id);
    const { maxHp } = p.stats(m.id);
    const down = m.hp <= 0;
    // A revive (the Hotdish, the Jumper Cables) only works on someone who is down; anything else waits for one.
    if (eff.revive && !down) return `${name} is still standing.`;
    if (!eff.revive && down) return `${name} is down. That takes a revive.`;
    if (eff.revive) {
      m.hp = Math.max(1, Math.floor((maxHp * eff.revive) / 100));
      m.status = (m.status || []).filter((st) => st !== 'KO');
      spend();
      return `${name} is back up. HP ${m.hp}`;
    }
    // `hpPct` is a share of their own max HP (the Quantum Brisket).
    const pct = eff.hpPct ? Math.floor((maxHp * eff.hpPct) / 100) : 0;
    const d = p.heal(m.id, { hp: (eff.hp || 0) + pct, amp: eff.amp || 0 });
    spend();
    return `${name}: +${d.hp} HP${d.amp ? ` +${d.amp} AMP` : ''}`;
  }

  /** What a member can play: the kit up to their level, then what they learned on the PRACTICE page. */
  riffsOf(m) {
    const p = this.state.party;
    const ids = (p.def(m.id).riffs || []).filter((id) => RIFFS[id] && RIFFS[id].kind === 'riff' && !RIFFS[id].node && (RIFFS[id].level || 1) <= p.levelOf(m.id) && (!RIFFS[id].flag || !!this.state.flags[RIFFS[id].flag]));
    for (const [id, r] of Object.entries(RIFFS)) if (r.kind === 'riff' && r.node && r.who === m.id && (m.nodes || []).includes(r.node)) ids.push(id);
    // The band's cover is on the page of whoever plays it.
    const cover = coverFor(ensureCovers(this.state, RIFFS), RIFFS, m.id);
    if (cover) ids.push(cover);
    return ids;
  }

  /** One member's riffs at a time, with what each costs and does. Left and right change the member. */
  async riffs() {
    const { members } = this.state.party;
    const at = this.memory('riffs');
    while (!this.closed) {
      const who = Math.max(0, members.findIndex((m) => m.id === at.who));
      const m = members[who];
      at.who = m.id;
      const { name } = this.state.party.def(m.id);
      const rows = this.riffsOf(m).map((id) => ({ id, label: RIFFS[id].name || id, value: RIFFS[id].amp ? `${RIFFS[id].amp} AMP` : '', hint: RIFFS[id].desc || '' }));
      if (!rows.length) rows.push({ label: 'No riffs yet.', gray: true, hint: `${name} is working on it.` });
      this.frame.legend(members.length > 1 ? LEGEND.member : LEGEND.top);
      const i = await this.ui.menu(rows, {
        depth: pageDepth(1), hintBox: HINT_BOX, instant: true, keep: 'pause.riffs', memory: this.memory(`riffs.${m.id}`), cancelable: true,
        x: PAGE.x, y: PAGE.y, width: PAGE.w, height: PAGE.h, rows: PAGE_ROWS, title: 'RIFFS', tag: members.length > 1 ? `< ${name.toUpperCase()} >` : name.toUpperCase(), sides: members.length > 1,
      });
      if (this.closed || i === -1) return;
      if (i === SIDE.LEFT || i === SIDE.RIGHT) at.who = members[(who + (i === SIDE.RIGHT ? 1 : -1) + members.length) % members.length].id;
      else if (this.ui.autoAdvance) { this.release('riffs'); return; }
    }
  }

  /** A member's gear as rows. The hint says what the piece does, and carries the full name when the row was cut. */
  slotRows(m) {
    const eq = this.state.party.equipment;
    return slotsOf(m.equip, eq).map((slot) => {
      const id = m.equip[slot];
      const def = id ? eq[id] || { name: id } : null;
      const lost = isEmptied(this.state, m, slot);
      const label = slotRow(SLOT_LABEL[slot], lost ? EMPTIED : def ? def.name : '-');
      return { id: slot, label, hint: def ? `${label.endsWith('…') ? `${def.name}. ` : ''}${def.desc || ''}${slot === 'rig' && boardOf(this.state, m.id).some((p) => p !== null) ? ` ${PEDALS_OFF}` : ''}` : lost ? EMPTIED_HINT : 'Nothing on.' };
    });
  }

  /** The numbers beside the gear. With `tryOn` (equipment ids) each one shows where it would go: `at`, or its own slot. */
  drawStats(m, tryOn = [], at = null) {
    const p = this.state.party;
    const now = p.stats(m.id);
    const worn = m.equip;
    m.equip = { ...worn };
    for (const id of tryOn) m.equip[at || p.equipment[id].slot] = id;
    const then = p.stats(m.id);
    m.equip = worn;
    this.frame.pane('stats', STATS, (d) => {
      STAT_ROWS.forEach(([label, k], i) => {
        const y = STATS.y + 10 + i * 12;
        d.text(STATS.x + 8, y, label, COLORS.tip);
        d.right(STATS.x + 72, y, now[k]);
        if (then[k] === now[k]) return;
        const color = then[k] > now[k] ? COLORS.green : COLORS.red;
        d.text(STATS.x + 80, y, '>', color);
        d.right(STATS.x + STATS.w - 10, y, then[k], color);
      });
    });
  }

  /** The gear of the member the cursor is on, before they are picked. */
  drawGear(m) {
    this.frame.pane('gear', GEAR, (d) => {
      const slots = this.slotRows(m);
      slots.forEach((r, i) => d.text(GEAR.x + 18, GEAR.y + 10 + i * gearRowH(slots.length), r.label, COLORS.disabled));
    });
  }

  /** OPTIMIZE for the whole band, before it is picked: how many new pieces each member gets, and which. */
  drawPlan(plan) {
    const p = this.state.party;
    this.frame.pane('stats', STATS, (d) => {
      optimizable(this.state).forEach((m, i) => {
        const n = plan.filter((c) => c.who === m.id).length;
        const y = STATS.y + 10 + i * 12;
        d.text(STATS.x + 8, y, p.def(m.id).name, COLORS.tip);
        d.right(STATS.x + STATS.w - 10, y, n ? `${n} new` : '-', n ? COLORS.green : COLORS.disabled);
      });
    });
    this.frame.pane('gear', GEAR, (d) => {
      const room = 5;
      const shown = plan.length > room ? plan.slice(0, room - 1) : plan;
      const lines = shown.map((c) => slotRow(p.def(c.who).name, p.equipment[c.to].name));
      if (plan.length > room) lines.push(`and ${plan.length - shown.length} more`);
      lines.forEach((line, i) => d.text(GEAR.x + 18, GEAR.y + 10 + i * GEAR_ROW_H, line, COLORS.disabled));
    });
  }

  /**
   * Member → slot → a piece from the bag that fits (slot, `who`, not locked); the old piece goes back in the bag.
   * OPTIMIZE is the last row of the slots (this member) and of the band (everyone): engine/Optimize.js.
   */
  async equip() {
    const p = this.state.party;
    const { members } = p;
    // The band window goes: this page has its own panes in the same place.
    this.frame.clearPane('band');
    this.frame.clearPane('cash');
    this.release('top');
    let note = '';
    while (!this.closed) {
      this.frame.legend(LEGEND.top);
      const plan = optimizePlan(this.state, optimizable(this.state));
      const rows = [...this.memberRows(members), { id: OPTIMIZE, label: 'Optimize', gray: !plan.length, hint: plan.length ? 'The best of the bag, for the whole band. Stickers stay put.' : 'Nothing in the bag beats what the band has on.' }];
      const mi = await this.list('equip', rows, 1, {
        x: WHO.x, y: WHO.y, width: WHO.w, height: WHO.h, rows: rows.length > 5 ? 6 : 5, rowH: rows.length > 5 ? 9 : 12, title: 'EQUIP', note,
        onMove: (i) => { if (members[i]) { this.drawStats(members[i]); this.drawGear(members[i]); } else this.drawPlan(plan); },
      });
      note = '';
      if (this.closed || mi < 0) break;
      if (!members[mi]) {
        applyOptimize(this.state, plan);
        audioCall('sfx', 'item');
        note = newPieces('The band', plan);
        continue;
      }
      await this.equipMember(members[mi]);
    }
    this.frame.clearPane('stats');
    this.frame.clearPane('gear');
  }

  async equipMember(m) {
    const p = this.state.party;
    const eq = p.equipment;
    const inv = this.state.inventory;
    const { name } = p.def(m.id);
    let note = p.def(m.id).noEquip || '';
    while (!this.closed) {
      const plan = optimizePlan(this.state, [m]);
      const slots = this.slotRows(m);
      const rows = [...slots, { id: OPTIMIZE, label: 'Optimize', gray: !plan.length, hint: p.def(m.id).noEquip || (plan.length ? `The best of the bag, on ${name}. Stickers stay put.` : `Nothing in the bag beats what ${name} has on.`) }];
      const si = await this.list('slot', rows, 1, {
        x: GEAR.x, y: GEAR.y, width: GEAR.w, height: GEAR.h, rowH: gearRowH(slots.length), rows: rows.length, note,
        onMove: (i) => this.drawStats(m, rows[i].id === OPTIMIZE ? plan.map((c) => c.to) : []),
      });
      if (this.closed || si < 0) return;
      if (rows[si].id === OPTIMIZE) {
        applyOptimize(this.state, plan);
        audioCall('sfx', 'item');
        note = newPieces(name, plan);
        if (this.ui.autoAdvance) { this.release('slot'); return; }
        continue;
      }
      const slot = rows[si].id;
      if (p.def(m.id).noEquip) { note = p.def(m.id).noEquip; continue; }
      const { flags } = this.state;
      const cur = m.equip[slot] ? eq[m.equip[slot]] : null;
      if (cur && isLocked(cur, flags)) { note = `${cur.name} stays on. It is not up for discussion.`; continue; }
      const fits = inv.list().filter((e) => fitsMember(e.def, m.id, slotKind(slot), flags));
      // An amp in RIG turns the pedals off (Weld.js), so the page says so, and RIG is the one slot that can be emptied.
      const pedals = slot === 'rig' && boardOf(this.state, m.id).some((id) => id !== null);
      const choices = fits.map((e) => ({ id: e.id, label: e.def.name, value: e.qty > 1 ? `x${e.qty}` : '', hint: `${e.def.desc || ''}${pedals ? ` ${PEDALS_OFF}` : ''}` }));
      if (slot === 'rig' && cur) choices.push({ id: UNPLUG, label: 'Unplug it', hint: pedals ? `It goes in the bag. The pedals come back on.` : 'It goes in the bag.' });
      // Sticky's WEAR: "There was no turtleneck in his size. There was no size."
      const wearLine = slot === 'wear' && (p.def(m.id).traits || {}).wearLine;
      if (!choices.length) { note = wearLine || `Nothing in the bag fits ${name}'s ${slotKind(slot)}.`; continue; }
      const ii = await this.list('piece', choices, 2, {
        x: GEAR.x, y: GEAR.y, width: GEAR.w, height: GEAR.h, rows: 4, memory: this.memory(`piece.${slot}`),
        onMove: (i) => this.drawStats(m, [fits[i] ? fits[i].id : null], slot),
      });
      note = '';
      if (this.closed) return;
      if (ii < 0) continue;
      this.release('piece');
      if (choices[ii].id === UNPLUG) {
        inv.add(p.unequip(m.id, slot), 1);
        audioCall('sfx', 'item');
        note = `${name}: ${cur.name} off.`;
        if (this.ui.autoAdvance) { this.release('slot'); return; }
        continue;
      }
      const pick = fits[ii];
      const prev = p.equip(m.id, pick.id, slot);
      inv.remove(pick.id, 1);
      if (prev && eq[prev] && !isLocked(eq[prev], flags)) inv.add(prev, 1);
      // The new instrument has no room for the second sticker: it is back in the bag.
      if (m.equip[SECOND_STICKER] && !slotsOf(m.equip, eq).includes(SECOND_STICKER)) { inv.add(m.equip[SECOND_STICKER], 1); delete m.equip[SECOND_STICKER]; }
      audioCall('sfx', 'item');
      note = `${name}: ${pick.def.name} on.`;
      // Under autoAdvance (tests) a page answers itself: one pass, then out.
      if (this.ui.autoAdvance) { this.release('slot'); return; }
    }
  }

  /** One page a member for ui/StatusPage.js. */
  statusPages() {
    const p = this.state.party;
    return p.members.map((m) => {
      const s = p.stats(m.id);
      const pinned = p.def(m.id).levelFrom;
      const next = p.xpToNext(m.id);
      const lines = [this.benchNote(m)];
      lines.push(pinned ? `Levels with ${p.def(pinned).name}.` : next > 0 ? `XP ${m.xp}. ${next} to the next level.` : `XP ${m.xp}.`);
      if (m.chops) lines.push(`Jammies to spend: ${m.chops}`);
      return {
        id: m.id, name: p.def(m.id).name, level: p.levelOf(m.id), sprite: this.spriteOf(m),
        hp: m.hp, maxHp: s.maxHp, amp: m.amp, maxAmp: s.maxAmp,
        stats: [['ATK', s.atk], ['DEF', s.def], ['SPD', s.spd], ['LCK', s.lck]],
        gear: slotsOf(m.equip, p.equipment).map((slot) => {
          const def = m.equip[slot] ? p.equipment[m.equip[slot]] : null;
          return [SLOT_NAME[slot], isEmptied(this.state, m, slot) ? EMPTIED : def ? def.name : '-'];
        }),
        note: lines.filter(Boolean).join('\n'),
      };
    });
  }

  /** Close the menu and hand the adjacent Bajonka's clipboard to Explore (the same prompt as talking to her). */
  async save(dog) {
    if (!dog) return;
    const ex = this.explore;
    this.close();
    if (ex && typeof ex.runSave === 'function') ex.runSave(dog);
  }

  /** True when the player really quit. [Keep playing] goes back to the menu, the cursor still on Quit. */
  async quit() {
    const idx = await this.ui.choice(['Quit to title', 'Keep playing'], { cancelIndex: 1 });
    if (this.closed) return true;
    if (idx !== 0) return false;
    this.closed = true;
    this.ui.closeAll();
    audioCall('stopMusic', { fade: 0.3 });
    this.scene.stop('Explore');
    this.scene.start('Title');
    return true;
  }
}
