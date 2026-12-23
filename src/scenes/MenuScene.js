// MenuScene: pause menu overlay (Esc) above a paused Explore. Items / Tabs / Riffs / Equip / Status /
// Save / Quit, all driven through the UI service's menus so the windowed UI owns the look.
// TABS is the clipboard's own page (ui/TabsPage.js): it joins the list the first time a tab or a credit is held.
// EQUIP swaps instruments/accessories from the bag (DESIGN.md "Items, equipment, shops"); SAVE is
// grayed "Find the dog" unless a Bajonka `save` entity is adjacent, and then opens her clipboard.
import Phaser from 'phaser';
import { services } from '../engine/services.js';
import { audioCall } from '../engine/Audio.js';
import { EQUIP_SLOTS, isLocked } from '../engine/Party.js';
import { riffs as RIFFS } from '../engine/battle/data.js';
import { isBenched } from '../engine/battle/setup.js';
import { BENCH_NOTE, benchNoteVar } from '../engine/EventRunner.js';
import { isEmptied, EMPTIED, EMPTIED_HINT } from '../engine/Collision.js';
import { tabsPage } from '../engine/Tabs.js';
import { runOptions } from '../ui/Options.js';

/**
 * PRACTICE joins the list when its first tier opens (Chapter 2); Chapter 1's menu is as it shipped. TABS joins it
 * the first time a tab or a credit is held (docs/chapters/CH03_DESIGN.md "The TABS page").
 */
const TOP_ITEMS = ['Items', 'Tabs', 'Riffs', 'Practice', 'Equip', 'Status', 'Save', 'Options', 'Quit'];
const PRACTICE_FROM_CHAPTER = 2;
/** Every row has a hint, so the hint window under the menu is never blank. Save's depends on the dog. */
const TOP_HINTS = { Items: 'Use what is in the bag.', Tabs: 'Clipped to the agreement.', Riffs: 'What the band can play.', Practice: 'Spend jammies. Learn things.', Equip: 'Change the gear.', Status: 'Levels, HP, AMP, cash.', Options: 'Timing, volume, text.', Quit: 'Back to the title.' };
const SLOT_LABEL = { instrument: 'Inst', rig: 'Rig', wear: 'Wear', sticker: 'Stkr' };
const SLOT_COLS = 26; // w 234 fits once ListMenu clamps x

/** "Wear: Spiky Slime Sunglasses" is 28 columns: a row that does not fit is cut at a word, never mid-word. */
function slotRow(prefix, name) {
  const full = `${prefix}: ${name}`;
  if (full.length <= SLOT_COLS) return full;
  const words = full.slice(0, SLOT_COLS).split(' ');
  if (words.length > 2) words.pop();
  return `${words.join(' ').slice(0, SLOT_COLS - 1)}…`;
}

export default class MenuScene extends Phaser.Scene {
  constructor() { super({ key: 'Menu' }); }

  create() {
    this.closed = false;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.closed = true; });
    this.loop();
  }

  update() {
    if (!this.closed && services.input.justPressed('menu')) {
      services.input.consume();
      this.close();
    }
  }

  get ui() { return services.ui; }
  get state() { return services.state; }

  async loop() {
    let selected = 0;
    while (!this.closed) {
      const dog = this.nearbySave();
      const tabs = tabsPage(this.state, services.data.tabs);
      const rows = TOP_ITEMS.filter((label) => (label !== 'Practice' || (this.state.chapter || 1) >= PRACTICE_FROM_CHAPTER) && (label !== 'Tabs' || tabs.any));
      const items = rows.map((label) => (label === 'Save' ? { label, disabled: !dog, hint: dog ? 'Bajonka is here.' : 'Find the dog' } : { label, hint: TOP_HINTS[label] }));
      const idx = await this.ui.menu(items, { x: 48, y: rows.length > 7 ? 54 : 60, cancelable: true, selected });
      if (this.closed) return;
      if (idx < 0) { this.close(); return; }
      selected = idx;
      switch (rows[idx]) {
        case 'Items': await this.items(); break;
        case 'Tabs': await this.ui.tabs(tabs); break;
        case 'Riffs': await this.riffs(); break;
        case 'Practice': await this.ui.runPractice(this.state, () => this.closed); break;
        case 'Equip': await this.equip(); break;
        case 'Status': await this.status(); break;
        case 'Save': await this.save(dog); return;
        case 'Options': await runOptions(this.ui, services.settings, () => this.closed, this.state); break;
        case 'Quit': await this.quit(); return;
        default: break;
      }
    }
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

  memberLabel(m) {
    const s = this.state.party.stats(m.id);
    return `${this.state.party.def(m.id).name} ${m.hp <= 0 ? 'DOWN' : `HP${m.hp}/${s.maxHp}`}`;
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
  memberRows(members, label) {
    const anyBenched = members.some((m) => this.benchNote(m));
    return members.map((m) => (anyBenched ? { label: label(m), hint: this.benchNote(m) || 'On stage.' } : { label: label(m) }));
  }

  async items() {
    const inv = this.state.inventory;
    while (!this.closed) {
      const list = inv.consumables();
      if (!list.length) { await this.ui.say({ text: 'No items.', who: 'narrator' }); return; }
      const i = await this.ui.menu(list.map((e) => ({ label: `${e.def.name} x${e.qty}`, hint: e.def.desc })), { x: 128, y: 72, cancelable: true });
      if (this.closed || i < 0) return;
      const item = list[i];
      const members = this.state.party.members;
      const all = item.def.effect || {};
      // The Lint Strip: letters of the room's word, not anybody's HP.
      if (all.hush) {
        if (!(this.state.vars.noise > 0)) { await this.ui.toast('It is quiet already.'); continue; }
        this.state.set('vars.noise', Math.max(0, this.state.vars.noise - all.hush));
        inv.remove(item.id, 1);
        audioCall('sfx', 'item');
        await this.ui.toast(`${all.hush} letters go out.`);
        continue;
      }
      // A loaf heals everyone 20%: no one to pick (Challah).
      if (all.hpPctAll) {
        for (const mm of members) {
          if (mm.hp > 0) this.state.party.heal(mm.id, { hp: Math.floor((this.state.party.stats(mm.id).maxHp * all.hpPctAll) / 100) });
        }
        inv.remove(item.id, 1);
        audioCall('sfx', 'item');
        await this.ui.toast(`Everyone: +${all.hpPctAll}% HP.`);
        continue;
      }
      let m = 0;
      if (members.length > 1) {
        m = await this.ui.menu(this.memberRows(members, (mm) => this.memberLabel(mm)), { x: 128, y: 120, cancelable: true });
        if (this.closed || m < 0) continue;
      }
      const eff = item.def.effect || {};
      const who = members[m];
      const name = this.state.party.def(who.id).name;
      const down = who.hp <= 0;
      // A revive (the Hotdish, the Jumper Cables) only works on someone who is down; anything else waits for one.
      if (item.def.battleOnly) { await this.ui.toast('Save it for a fight.'); continue; }
      if (eff.revive && !down) { await this.ui.toast(`${name} is still standing.`); continue; }
      if (!eff.revive && down) { await this.ui.toast(`${name} is down. That takes a revive.`); continue; }
      if (eff.revive) {
        who.hp = Math.max(1, Math.floor((this.state.party.stats(who.id).maxHp * eff.revive) / 100));
        who.status = (who.status || []).filter((st) => st !== 'KO');
        inv.remove(item.id, 1);
        audioCall('sfx', 'item');
        await this.ui.toast(`${name} is back up. HP ${who.hp}`);
        continue;
      }
      // `hpPct` is a share of their own max HP (the Quantum Brisket).
      const pct = eff.hpPct ? Math.floor((this.state.party.stats(who.id).maxHp * eff.hpPct) / 100) : 0;
      const d = this.state.party.heal(who.id, { hp: (eff.hp || 0) + pct, amp: eff.amp || 0 });
      inv.remove(item.id, 1);
      audioCall('sfx', 'item');
      await this.ui.toast(`${name}: +${d.hp} HP${d.amp ? ` +${d.amp} AMP` : ''}`);
    }
  }

  async riffs() {
    const lines = this.state.party.members.map((m) => {
      // characters.json lists riff ids; riffs.json carries the names the battle RIFF list shows, level-gated the same way.
      const riffs = (this.state.party.def(m.id).riffs || []).filter((id) => RIFFS[id] && RIFFS[id].kind === 'riff' && !RIFFS[id].node && (RIFFS[id].level || 1) <= this.state.party.levelOf(m.id) && (!RIFFS[id].flag || !!this.state.flags[RIFFS[id].flag]));
      // Riffs learned on the PRACTICE page (riffs.json `node`) follow the kit.
      for (const [id, r] of Object.entries(RIFFS)) if (r.kind === 'riff' && r.node && r.who === m.id && (m.nodes || []).includes(r.node)) riffs.push(id);
      return `${this.state.party.def(m.id).name}: ${riffs.length ? riffs.map((id) => RIFFS[id].name || id).join(', ') : 'no riffs yet'}`;
    });
    await this.ui.say({ text: lines.join('\n'), who: 'narrator' });
  }

  /** Member → slot → a piece from the bag that fits (slot, `who`, not locked); the old piece goes back in the bag. */
  async equip() {
    const p = this.state.party;
    const eq = p.equipment;
    const inv = this.state.inventory;
    const nameOf = (id) => (id ? (eq[id] || {}).name || id : '-');
    while (!this.closed) {
      const members = p.members;
      const mi = await this.ui.menu(this.memberRows(members, (m) => p.def(m.id).name), { x: 128, y: 72, cancelable: true });
      if (this.closed || mi < 0) return;
      const m = members[mi];
      // The hint says what the piece does, and carries the full name when the row had to be cut to fit.
      const slotItems = EQUIP_SLOTS.map((slot) => {
        const id = m.equip[slot];
        const def = id ? eq[id] : null;
        const lost = isEmptied(this.state, m, slot);
        const label = slotRow(SLOT_LABEL[slot], lost ? EMPTIED : nameOf(id));
        const cut = label.endsWith('…');
        return { label, hint: def ? `${cut ? `${def.name}. ` : ''}${def.desc || ''}` : lost ? EMPTIED_HINT : 'Nothing on.' };
      });
      const si = await this.ui.menu(slotItems, { x: 128, y: 108, cancelable: true });
      if (this.closed || si < 0) continue;
      const slot = EQUIP_SLOTS[si];
      const cur = m.equip[slot] ? eq[m.equip[slot]] : null;
      const flags = this.state.flags;
      if (cur && isLocked(cur, flags)) { await this.ui.say({ text: `${nameOf(m.equip[slot])} stays on. It is not up for discussion.`, who: 'narrator' }); continue; }
      const fits = inv.list().filter((e) => e.def.type === 'equipment' && e.def.slot === slot && !isLocked(e.def, flags) && (!e.def.who || e.def.who.includes(m.id)));
      // Sticky's WEAR: "There was no turtleneck in his size. There was no size."
      const wearLine = slot === 'wear' && (p.def(m.id).traits || {}).wearLine;
      if (!fits.length) { await this.ui.say({ text: wearLine || `Nothing in the bag fits ${p.def(m.id).name}'s ${slot}.`, who: 'narrator' }); continue; }
      const ii = await this.ui.menu(fits.map((e) => ({ label: e.def.name.slice(0, 26), hint: e.def.desc || '' })), { x: 128, y: 168, cancelable: true });
      if (this.closed || ii < 0) continue;
      const pick = fits[ii];
      const prev = p.equip(m.id, pick.id);
      inv.remove(pick.id, 1);
      if (prev && eq[prev] && !isLocked(eq[prev], flags)) inv.add(prev, 1);
      audioCall('sfx', 'item');
      await this.ui.toast(`${p.def(m.id).name}: ${pick.def.name} on.`);
    }
  }

  async status() {
    const p = this.state.party;
    for (const m of p.members) {
      const s = p.stats(m.id);
      // Someone on the bench is not on stage: the line says where they are, in place of what they would hit with.
      const note = this.benchNote(m);
      const text = `${p.def(m.id).name} Lv${p.levelOf(m.id)}${p.def(m.id).levelFrom ? '' : ` XP${m.xp}`}\nHP ${m.hp}/${s.maxHp} AMP ${m.amp}/${s.maxAmp}\n${note || `ATK ${s.atk} DEF ${s.def} SPD ${s.spd}`}`;
      await this.ui.say({ text, who: 'narrator' });
      if (this.closed) return;
    }
    await this.ui.say({ text: `$${this.state.money}  Playtime ${Math.floor(this.state.playtimeMs / 60000)}m`, who: 'narrator' });
  }

  /** Close the menu and hand the adjacent Bajonka's clipboard to Explore (the same prompt as talking to her). */
  async save(dog) {
    if (!dog) return;
    const ex = this.explore;
    this.close();
    if (ex && typeof ex.runSave === 'function') ex.runSave(dog);
  }

  async quit() {
    const idx = await this.ui.choice(['Quit to title', 'Keep playing'], { cancelIndex: 1 });
    if (this.closed) return;
    if (idx !== 0) return;
    this.closed = true;
    this.ui.closeAll();
    audioCall('stopMusic', { fade: 0.3 });
    this.scene.stop('Explore');
    this.scene.start('Title');
  }
}
