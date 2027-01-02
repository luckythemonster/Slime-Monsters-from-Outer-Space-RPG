#!/usr/bin/env node
// The pause menu and the debug menu stay where they were left (src/scenes/MenuScene.js, src/engine/DebugMenu.js,
// src/ui/ListMenu.js), in a real browser, driven by real key presses:
//   A. The main list opens on the row it was closed on.
//   B. Items: using one keeps the cursor on it and on the member, says what happened, and never waits. The last one of
//      a stack goes and the cursor stays in its place. The list scrolls.
//   C. Escape goes back one list; C closes the menu from inside a page.
//   D. Riffs: left and right change the member, and each member's row is remembered.
//   E. Equip: the numbers show what a piece would do; after equipping the cursor is still on the slot.
//   O. Optimize: the row shows what it would do, one press does it, and the row goes gray. The one under the band does everybody.
//   U. An amp comes out of RIG with Unplug it. With pedals on the board, the page says an amp turns them off.
//   R. The band's order: right goes to the band window, two members trade places on the map and in the save, Lucky in front.
//   F. Practice opens where it was left. Status turns with left and right. Options: left and right change a value in place. Quit, then [Keep playing].
//   G. Debug menu: a toggle keeps the cursor on it; ITEMS gives twice in a row from one row; left and right jump by
//      group; WARP comes back to the last map.
//   H. Closing takes every window with it, and a new save starts with fresh cursors.
//   M. The Mikes: Mike I on the Blue Line counts once.
//   N. The lyric sheet: Lucky writes a line, all three are offered, a bleeped line is a bar, and the LYRICS page reads back.
//   L. The band photo: the shutter, the save, and the print on the save page.
//   K. The merch table: three designs, and Lot C wears the one that was picked.
//   J. The clipboard's COVER row: pick a cover, and the cursor comes back to the row.
//   I. The Zine row: Δ TRANSMISSION opens on its newest issue, turns back to the first, scrolls, and comes back to its row.
// Zero console errors throughout. Builds with Vite unless EXPLORE_KEEP_DIST=1. Prints one JSON line.
//
//   node tests/menus.mjs

import path from 'node:path';
import { readFileSync } from 'node:fs';
import { ROOT, SHOTS, openGame, sleep } from './lib/harness.mjs';

const START = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch05_mid.json'), 'utf8'));
const results = [];
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, detail: ok ? undefined : detail }); process.stderr.write(`[menus] ${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` ${JSON.stringify(detail)}`}\n`); };

function probe() {
  const s = window.__slime;
  const ui = s.services.ui;
  const d = ui.debugState();
  const top = d.top;
  return {
    scene: s.scene(), idle: s.idle(), top, on: top && top.labels ? top.labels[top.selected] : null, kept: [...ui._kept.keys()], toast: d.toast,
    hint: ui._stack.length && ui._stack[ui._stack.length - 1].hintText ? ui._stack[ui._stack.length - 1].hintText.text.replace(/\n/g, ' ') : null,
    inv: Object.fromEntries(s.state.inventory.entries.map((e) => [e.id, e.qty])), money: s.state.money, map: s.state.map,
    party: s.state.party.members.map((m) => ({ id: m.id, hp: m.hp, equip: { ...m.equip } })), volume: s.services.settings.values.music,
    debug: s.debug ? { open: s.debug.open, god: s.debug.god } : null, errors: [...s.lastErrors],
  };
}

async function main() {
  const g = await openGame({ name: 'menus', query: '?fast=1&mute=1&debug=1' });
  const { page } = g;
  const P = () => page.evaluate(probe);
  const key = async (k, n = 1) => { for (let i = 0; i < n; i++) { await page.keyboard.press(k); await sleep(50); } return P(); };
  const until = async (label, pred, ms = 15_000) => {
    const t0 = Date.now();
    for (;;) {
      const p = await P();
      if (pred(p)) return p;
      if (Date.now() - t0 > ms) throw new Error(`timed out: ${label} ${JSON.stringify(p)}`);
      await sleep(40);
    }
  };
  /** Cursor to the row starting with `text`, by real presses. */
  const to = async (text) => {
    let p = await until(`a list with ${text}`, (q) => q.top && q.top.type === 'menu' && q.top.state === 'open' && q.top.labels.some((l) => l.startsWith(text)));
    const n = p.top.labels.length;
    for (let i = 0; i <= n && !p.on.startsWith(text); i++) p = await key('ArrowDown');
    return p;
  };
  const pick = async (text) => { await to(text); return key('KeyZ'); };
  const shot = (name) => page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
  const closed = (label) => until(label, (q) => q.scene === 'Explore' && q.idle && !q.top);
  const load = async () => {
    await page.evaluate((save) => window.__slime.loadSave(save), START);
    for (let i = 0; i < 400; i++) {
      const p = await P();
      if (p.scene === 'Explore' && p.idle && !p.top) return;
      if (p.top && p.top.type !== 'menu') await page.evaluate(() => window.__slime.services.ui.press('confirm'));
      await sleep(50);
    }
    throw new Error('the save never settled');
  };

  try {
    await page.goto(g.url);
    await page.waitForFunction(() => window.__slime && window.__slime.isReady, null, { timeout: 30_000 });
    await load();
    // A full bag, a hurt band and a spare piece of gear for Lucky.
    await page.evaluate(() => {
      const s = window.__slime;
      s.warp('ch04_grounds', 17, 20, 'down');
      const { items } = s.state.inventory;
      for (const [id, it] of Object.entries(items)) if ((it.type || 'consumable') === 'consumable') s.give(id, 1);
      s.state.inventory.remove('pizza_slice', s.state.inventory.count('pizza_slice'));
      s.give('pizza_slice', 2);
      s.give('thrift_telecaster', 1);
      s.give('slime_sunglasses', 1);
      const lucky = s.state.party.get('lucky');
      lucky.equip.instrument = 'beatup_guitar';
      lucky.equip.wear = null;
      for (const m of s.state.party.members) m.hp = 5;
    });
    await sleep(400);
    await closed('on the map');

    // ---- A: the main list ----
    await key('KeyC');
    let p = await to('Equip');
    await shot('menus_main');
    await key('KeyX');
    await closed('closed');
    p = await key('KeyC');
    check('A the menu opens on the row it was closed on', p.on === 'Equip', p.on);

    // ---- B: Items ----
    await pick('Items');
    p = await to('Pizza Slice');
    const row = p.top.selected;
    check('B a long bag scrolls: ten rows on screen, the cursor among them', p.top.items > 10 && p.top.visible === 10 && row >= p.top.top && row < p.top.top + 10, p.top);
    await shot('menus_items');
    await key('KeyZ');
    p = await to('Phoenix');
    const t0 = Date.now();
    p = await key('KeyZ');
    const behind = await page.evaluate(() => window.__slime.services.ui.kept('pause.items').debugState().labels.find((l) => l.startsWith('Pizza Slice')));
    check('B and the bag behind it counts down', behind === 'Pizza Slice x1', behind);
    check('B using one: still on Phoenix, the note says so, no toast to sit through', p.on.startsWith('Phoenix') && /^Phoenix: \+\d+ HP/.test(p.hint) && !p.toast && p.inv.pizza_slice === 1 && Date.now() - t0 < 1000, p);
    await shot('menus_target');
    p = await key('KeyZ');
    check('B the last one goes: back in the bag, the cursor in the same place', !p.inv.pizza_slice && p.top.title === 'ITEMS' && p.top.selected === Math.min(row, p.top.items - 1), p.top);
    p = await key('ArrowRight');
    check('B right goes a window down', p.top.selected === Math.min(row + 10, p.top.items - 1), p.top);

    // ---- C: Escape and C ----
    p = await key('Escape');
    check('C Escape goes back one list, not out of the menu', p.scene === 'Menu' && p.on === 'Items', p);
    await key('KeyZ');
    await key('KeyC');
    p = await closed('C closes');
    check('C the C key closes the whole menu from inside a page, windows and all', p.kept.length === 0, p.kept);

    // ---- D: Riffs ----
    await key('KeyC');
    await pick('Riffs');
    p = await key('ArrowDown', 2);
    const mine = p.on;
    await shot('menus_riffs');
    p = await key('ArrowRight');
    const theirs = p.top.labels;
    p = await key('ArrowLeft');
    check('D left and right change the member, and Lucky\'s row is where it was', p.on === mine && theirs.join() !== p.top.labels.join(), { mine, on: p.on, theirs });
    await key('KeyX');

    // ---- E: Equip ----
    await pick('Equip');
    await pick('Lucky');
    await pick('Inst');
    await to('Thrift Telecaster');
    await shot('menus_equip');
    p = await key('KeyZ');
    check('E the Telecaster is on and the cursor is still on the instrument', p.party[0].equip.instrument === 'thrift_telecaster' && p.on.startsWith('Inst: Thrift') && /on\.$/.test(p.hint), p);
    p = await key('ArrowDown');
    check('E the note gives way to the hint when the cursor moves', !p.top.note && p.on.startsWith('Rig'), p.top);

    // ---- O: Optimize ----
    await key('KeyX');
    await page.evaluate(() => {
      const s = window.__slime;
      for (const m of s.state.party.members) if (m.id !== 'diego') m.equip.wear = null;
      for (const id of ['left_behind_offset', 'left_behind_thunderbird', 'feed_trough_cab', 'price_tag_jacket', 'denim_vest', 'fried_pedalboard']) s.give(id, 1);
      s.state.party.get('lucky').equip.rig = null;
      s.state.party.get('phoenix').equip.instrument = 'beatup_bass';
    });
    await key('KeyX');
    await key('KeyZ');
    const lucky = (q) => q.party.find((m) => m.id === 'lucky').equip;
    await pick('Lucky');
    p = await to('Optimize');
    check('O the slots end in Optimize, and all five rows are on screen', p.top.labels.length === 5 && p.top.visible === 5 && /best of the bag/.test(p.hint), p);
    await shot('menus_optimize');
    p = await key('KeyZ');
    check('O one press: the best guitar, a cab and the jacket, the cursor still on the row', lucky(p).instrument === 'left_behind_offset' && lucky(p).rig === 'feed_trough_cab' && lucky(p).wear === 'price_tag_jacket' && p.on === 'Optimize' && /^Lucky: 3 new pieces on\.$/.test(p.hint), p);
    check('O the Telecaster went back in the bag', p.inv.thrift_telecaster === 1 && !p.inv.left_behind_offset, p.inv);
    await shot('menus_optimize_done');
    p = await key('ArrowDown');
    p = await to('Optimize');
    check('O and now there is nothing to do', /^Nothing in the bag beats/.test(p.hint), p.hint);
    const same = JSON.stringify([p.party, p.inv]);
    p = await key('KeyZ');
    check('O so the row does nothing', JSON.stringify([p.party, p.inv]) === same, p.party);
    await key('KeyX');
    p = await to('Optimize');
    await shot('menus_optimize_all');
    p = await key('KeyZ');
    const phoenix = p.party.find((m) => m.id === 'phoenix').equip;
    check('O Optimize under the band: Phoenix has the Thunderbird, everybody has something on, Lucky keeps the lot', phoenix.instrument === 'left_behind_thunderbird' && p.party.every((m) => m.equip.wear) && lucky(p).wear === 'price_tag_jacket' && p.on === 'Optimize' && p.top.title === 'EQUIP' && /^The band: \d+ new pieces? on\.$/.test(p.hint), p);
    check('O the Fried Pedalboard is still in the bag', p.inv.fried_pedalboard >= 1, p.inv);
    await shot('menus_optimize_all_done');

    // ---- U: an amp comes out of RIG, and the page says it turns the pedals off ----
    await page.evaluate(() => {
      const { state } = window.__slime;
      state.vars.pedals = [{ id: 1, parts: ['transistor', 'transistor', 'pot'], circuit: 'fuzz' }];
      state.vars.board = { lucky: [1, null, null] };
      for (const id of ['bingo_pa', 'do_not_amp']) window.__slime.give(id, 1);
    });
    const cab = lucky(p).rig;
    await pick('Lucky');
    p = await to('Rig');
    check('U the amp in RIG says it turns the pedals off', cab === 'feed_trough_cab' && /Turns pedals off\.$/.test(p.hint), p.hint);
    await key('KeyZ');
    p = await to('DO NOT');
    check('U so does one in the bag, after what it does', /Damage \+20%.*Turns pedals off\.$/.test(p.hint), p.hint);
    await shot('menus_amp');
    p = await to('Unplug it');
    check('U the last row unplugs it, and says the pedals come back', /pedals come back on/.test(p.hint), p.hint);
    await shot('menus_unplug');
    p = await key('KeyZ');
    check('U it is out of RIG and in the bag', lucky(p).rig === null && p.inv.feed_trough_cab === 1 && p.on === 'Rig: -' && /off\.$/.test(p.hint), p);
    await key('KeyZ');
    p = await P();
    check('U an empty RIG has nothing to unplug', p.top.labels.includes('DO NOT') && !p.top.labels.includes('Unplug it'), p.top.labels);
    await key('KeyX');
    await page.evaluate(() => {
      const { state } = window.__slime;
      delete state.vars.pedals; delete state.vars.board;
      for (const id of ['bingo_pa', 'do_not_amp']) state.inventory.remove(id, 1);
    });
    await key('KeyX');
    await key('KeyX');

    // ---- R: the band's order ----
    const line = () => page.evaluate(() => {
      const ex = window.__slime.game.scene.getScene('Explore');
      return { front: ex.player.sheet, line: ex.followers.map((f) => f.memberId), at: ex.followers.map((f) => `${f.tileX},${f.tileY}`) };
    });
    const ids = (q) => q.party.map((m) => m.id);
    p = await until('the main list', (q) => q.top && q.top.type === 'menu' && q.top.labels.includes('Equip'));
    const rowWas = p.on;
    const bandWas = ids(p);
    const lineWas = await line();
    const names = await page.evaluate(() => window.__slime.state.party.members.map((m) => window.__slime.state.party.def(m.id).name));
    await key('ArrowRight');
    p = await until('the band window', (q) => q.top && q.top.type === 'menu' && q.top.state === 'open' && q.top.labels.join() === names.join());
    check('R right goes to the band, and says who walks in front', p.on === names[0] && /Lucky walks in front/.test(p.hint), [p.on, p.hint]);
    await key('KeyZ');
    p = await until('who trades', (q) => q.top && q.top.state === 'open' && /trades places with/.test(q.hint || ''));
    p = await key('ArrowDown');
    await shot('menus_band_order');
    p = await key('KeyZ');
    p = await until('traded', (q) => q.top && q.top.state === 'open' && /traded places/.test(q.hint || ''));
    check('R the first two trade places, the cursor still on the second row', ids(p).join() === [bandWas[1], bandWas[0], ...bandWas.slice(2)].join() && p.top.selected === 1, [ids(p), p.top]);
    p = await to(names[names.length - 1]);
    await key('KeyZ');
    await until('who trades again', (q) => q.top && q.top.state === 'open' && /trades places with/.test(q.hint || ''));
    p = await key('KeyX');
    p = await until('let go', (q) => q.top && q.top.state === 'open' && /^Move/.test(q.hint || ''));
    check('R cancel lets go of them, and nobody moved', p.on === names[names.length - 1] && ids(p)[1] === bandWas[0], [p.on, ids(p)]);
    const mid = p.top.labels.find((l, i) => i !== 1 && i !== p.top.labels.length - 1);
    await key('KeyZ');
    await until('who trades a third time', (q) => q.top && q.top.state === 'open' && /trades places with/.test(q.hint || ''));
    await pick(mid);
    p = await until('traded again', (q) => q.top && q.top.state === 'open' && /traded places/.test(q.hint || ''));
    const bandNow = ids(p);
    let now = await line();
    check('R the line follows in the new order, on the tiles it stood on, and Lucky is in front', now.line.join() === bandNow.filter((i) => i !== 'lucky').join() && now.line.join() !== lineWas.line.join() && now.at.join() === lineWas.at.join() && now.front === lineWas.front, [lineWas, now, bandNow]);
    await key('ArrowLeft');
    p = await until('the main list again', (q) => q.top && q.top.labels && q.top.labels.includes('Equip') && q.top.state === 'open');
    check('R left goes back to the row it was on', p.on === rowWas, p.on);
    const saved = await page.evaluate(() => window.__slime.state.toJSON().party.map((m) => m.id));
    check('R the order is in the save', saved.join() === bandNow.join(), saved);
    // Back the way it was, for the sections after this one.
    await page.evaluate((order) => { const s = window.__slime; s.state.party.members.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)); s.game.scene.getScene('Explore').reorderFollowers(); }, bandWas);

    // ---- F: Status, Options, Quit ----
    await pick('Status');
    p = await P();
    const first = p.top.member;
    await shot('menus_status');
    p = await key('ArrowRight');
    check('F Status turns to the next member', p.top.type === 'status' && p.top.member !== first, p.top);
    await key('KeyX');
    await pick('Practice');
    p = await key('ArrowDown', 2);
    const node = [p.top.row, p.top.col, p.top.slot].join();
    await key('KeyX');
    p = await key('KeyZ');
    check('F Practice opens on the pick it was left on', p.top.type === 'practice' && p.top.row === 1 && [p.top.row, p.top.col, p.top.slot].join() === node, p.top);
    await key('KeyX');
    await pick('Options');
    p = await to('MUSIC');
    const vol = p.volume;
    p = await key('ArrowLeft');
    check('F left turns the music down, the cursor still on MUSIC', p.volume === vol - 2 && p.on.startsWith('MUSIC'), { vol, now: p.volume, on: p.on });
    p = await key('ArrowRight');
    check('F right turns it back up', p.volume === vol && p.on.startsWith('MUSIC'), p.volume);
    await shot('menus_options');
    await key('KeyX');
    await pick('Quit');
    await until('the question', (q) => q.on === 'Quit to title');
    await sleep(200);
    await pick('Keep playing');
    p = await until('back on the menu', (q) => q.top && q.top.labels && q.top.labels[0] === 'Items');
    check('F [Keep playing] goes back to the menu, the cursor on Quit', p.on === 'Quit', p.on);
    await key('KeyX');
    await closed('out');

    // ---- G: the debug menu ----
    await key('Backquote');
    await to('GOD MODE');
    p = await key('KeyZ');
    check('G a toggle keeps the cursor on it', p.debug.god && p.on === 'GOD MODE ON', p.on);
    await shot('menus_debug');
    await pick('ITEMS');
    p = await to('COFFEE');
    const had = p.inv.coffee || 0;
    p = await key('KeyZ', 3);
    check('G ITEMS gives three in three presses', p.inv.coffee === had + 3 && p.on === `COFFEE x${had + 3}`, { on: p.on, coffee: p.inv.coffee });
    await shot('menus_debug_items');
    await key('KeyX');
    await pick('WARP');
    p = await P();
    check('G WARP opens on the map the band is on', p.on === p.map.toUpperCase(), { on: p.on, map: p.map });
    p = await key('ArrowRight');
    check('G right jumps to the next chapter\'s maps', /^CH05_/.test(p.on), p.on);
    await shot('menus_debug_warp');
    await pick('CH06_ASTEROID');
    p = await until('warped', (q) => !q.debug.open && q.map === 'ch06_asteroid');
    await page.evaluate(() => window.__slime.warp('pod_bay', 7, 9, 'down'));
    await closed('in the pod bay');
    await key('Backquote');
    p = await until('the debug menu', (q) => q.debug.open && q.top);
    check('G it opens on WARP, where it was left', p.on === 'WARP', p.on);
    p = await key('KeyZ');
    check('G and WARP on the last map picked', p.on === 'CH06_ASTEROID', p.on);
    await key('KeyX', 2);
    p = await closed('debug closed');
    check('H the debug menu takes every window with it', p.kept.length === 0 && !p.debug.open, p);

    // ---- H: another save ----
    await load();
    await key('KeyC');
    p = await until('the pause menu', (q) => q.top && q.top.type === 'menu');
    check('H a loaded save starts at the top', p.on === 'Items', p.on);

    // ---- I: the zine ----
    check('I the list has eleven rows now: Zine is under Tabs, and the Longbox under that', p.top.labels.join() === 'Items,Tabs,Zine,Longbox,Riffs,Practice,Equip,Status,Save,Options,Quit', p.top.labels);
    p = await key('ArrowDown', 2);
    check('I two down is Zine', p.on === 'Zine' && /Duluth/.test(p.hint || ''), [p.on, p.hint]);
    await key('KeyZ');
    p = await until('the zine', (q) => q.top && q.top.type === 'zine' && q.top.state === 'open');
    check('I it opens on Issue 4 of Δ TRANSMISSION, the newest it holds', p.top.masthead === 'Δ TRANSMISSION' && p.top.issue === 4 && p.top.issues.join() === '1,2,3,4', p.top);
    check('I a save from before the zine gets the whole issue: three gigs, eighteen acts, one letter', p.top.shows.length === 3 && p.top.shows.every((x) => x.grade === 'fine') && p.top.reviews.length === 18 && p.top.letters === 1, p.top);
    await shot('menus_zine_4');
    p = await key('ArrowLeft', 3);
    check('I left three times is Issue 1: both gigs, nineteen acts, no letter yet', p.top.issue === 1 && p.top.shows.length === 2 && p.top.reviews.length === 19 && p.top.letters === 0, p.top);
    p = await key('ArrowDown');
    check('I down moves down the page', p.top.top === 1 && p.top.more === true, p.top);
    await shot('menus_zine');
    await key('KeyX');
    p = await until('back on the list', (q) => q.top && q.top.type === 'menu');
    check('I putting it away comes back to the Zine row', p.on === 'Zine', p.on);
    await key('KeyX');

    // ---- J: the COVER row on the clipboard ----
    await closed('J the menu is away');
    await page.evaluate(async () => { await window.__slime.warp('dev_ext', 3, 4, 'up'); return true; });
    await closed('J the dev room');
    const clipboard = async (label) => {
      for (let i = 0; i < 200; i++) {
        const q = await P();
        if (q.top && q.top.type === 'menu' && q.top.state === 'open' && q.top.labels.includes('DECLINE')) return q;
        await key('KeyZ');
      }
      throw new Error(`timed out: ${label}`);
    };
    p = await clipboard('J the clipboard');
    const cover = () => page.evaluate(() => ({ cover: window.__slime.state.vars.cover, covers: [...window.__slime.state.vars.covers] }));
    let c = await cover();
    check('J a Chapter 5 save has learned three covers, and the last is in the slot', c.covers.join() === 'siren,shhhh,swing' && c.cover === 'swing', c);
    check('J the clipboard has a COVER row under DECLINE', p.top.labels[p.top.labels.length - 1] === 'COVER: SWING' && p.top.labels[p.top.labels.length - 2] === 'DECLINE', p.top.labels);
    for (let i = 0; i < p.top.labels.length && !(await P()).on.startsWith('COVER'); i++) await key('ArrowDown');
    await key('KeyZ');
    p = await until('J the covers', (q) => q.top && q.top.type === 'menu' && q.top.state === 'open' && q.top.labels.join() === 'SIREN,SHHHH,SWING');
    check('J the list opens on the one in the slot', p.on === 'SWING' && /Phoenix/.test(p.hint || ''), [p.on, p.hint]);
    await shot('menus_cover');
    await key('ArrowUp', 2);
    await key('KeyZ');
    p = await until('J back on the clipboard', (q) => q.top && q.top.type === 'menu' && q.top.state === 'open' && q.top.labels.includes('DECLINE'));
    c = await cover();
    check('J SIREN is in the slot, the row says so, and the cursor is still on it', c.cover === 'siren' && p.on === 'COVER: SIREN', [c, p.on]);
    await key('KeyX');
    for (let i = 0; i < 100; i++) { const q = await P(); if (q.scene === 'Explore' && q.idle && !q.top) break; await key('KeyZ'); }
    await closed('J the clipboard is away');

    // ---- K: the merch table ----
    await page.evaluate(async () => { const s = window.__slime; s.state.set('vars.merch', {}); await s.warp('ch04_grounds', 13, 9, 'up'); return true; });
    await closed('K the grounds');
    const money0 = (await P()).money;
    for (let i = 0; i < 100; i++) { const q = await P(); if (q.top && q.top.type === 'menu' && q.top.state === 'open' && q.top.labels.includes('Not yet')) break; await key('KeyZ'); }
    p = await P();
    check('K the band\'s table offers three designs and a way out', p.top && p.top.labels.join('|') === 'WE ARE ALL SLIME|THEY CAME FROM THE SKY|MY BRAIN THINKS|Not yet', p.top && p.top.labels);
    await shot('menus_merch');
    await key('ArrowDown');
    await key('KeyZ');
    for (let i = 0; i < 100; i++) { const q = await P(); if (q.scene === 'Explore' && q.idle && !q.top && !q.toast) break; await key('KeyZ'); }
    p = await P();
    const merch = await page.evaluate(() => ({ ...window.__slime.state.vars.merch }));
    check('K the second one is picked, and three sold', merch.ch4 === 'sky' && p.money === money0 + 15, [merch, p.money - money0]);
    await page.evaluate(async () => { await window.__slime.warp('ch04_lot', 14, 2, 'down'); return true; });
    await closed('K Lot C');
    const lot = await page.evaluate(() => [...window.__slime.explore().entities.values()].filter((e) => e.def && /^lot_[a-f](_|$)/.test(e.def.id)).map((e) => `${e.def.id}:${e.def.sprite}`).sort());
    check('K two people in Lot C are wearing it', lot.length === 6 && lot.includes('lot_a_sky:lot_band_sky') && lot.includes('lot_e_sky:lot_band_sky'), lot);
    await shot('menus_merch_lot');

    // ---- L: the band photo ----
    const photoSnap = () => page.evaluate(() => window.__slime.snapshot().photo);
    await page.evaluate(() => { window.__photoDone = false; window.__slime.explore().runner.exec([{ photo: 4, ms: 1500 }], {}).then(() => { window.__photoDone = true; }); return true; });
    await sleep(1100);
    let ph = await photoSnap();
    check('L the shutter: Chapter 4, four of them and the dog', ph.last && ph.last.chapter === 4 && ph.last.who.join() === 'sticky,lucky,phoenix,diego' && ph.last.dog === true && ph.last.by === 'A FAN', ph.last);
    await shot('menus_photo');
    for (let i = 0; i < 100 && !(await page.evaluate(() => window.__photoDone)); i++) await sleep(100);
    const kept = await page.evaluate(() => Object.keys(window.__slime.state.vars.photos).sort());
    check('L the photo is gone, and it is in the save with the three before it', (await page.evaluate(() => window.__photoDone)) && kept.join() === 'ch1,ch2,ch3,ch4', kept);
    await page.evaluate(async () => { const s = window.__slime; s.state.save(1); await s.warp('dev_ext', 3, 4, 'up'); return true; });
    await closed('L the dev room');
    p = await clipboard('L the clipboard');
    ph = await photoSnap();
    check('L the save page under the cursor shows its newest photo', ph.slot === 4, ph);
    await shot('menus_photo_slot');
    await key('KeyX');
    for (let i = 0; i < 100; i++) { const q = await P(); if (q.scene === 'Explore' && q.idle && !q.top) break; await key('KeyZ'); }
    await closed('L the clipboard is away');
    ph = await photoSnap();
    check('L and it goes with the clipboard', ph.slot === null, ph);
    // ---- M: the Mikes ----
    await page.evaluate(async () => { const s = window.__slime; s.state.set('vars.mikes', 0); s.state.set('flags.mike1', false); await s.warp('rail_car', 48, 8, 'right'); return true; });
    await closed('M the Blue Line');
    const talk = async (label) => {
      await key('KeyZ');
      await until(`${label}: he talks`, (q) => q.top && q.top.type === 'say');
      for (let i = 0; i < 100; i++) { const q = await P(); if (q.scene === 'Explore' && q.idle && !q.top && !q.toast) break; await key('KeyZ'); }
      await closed(label);
      return page.evaluate(() => ({ mikes: window.__slime.state.vars.mikes, met: !!window.__slime.state.flags.mike1 }));
    };
    let mk = await talk('M Mike I');
    check('M the man in the jersey is Mike I, and that is one of eight', mk.mikes === 1 && mk.met, mk);
    mk = await talk('M Mike I again');
    check('M he counts once', mk.mikes === 1, mk);

    // ---- N: the lyric sheet ----
    const lyricVars = () => page.evaluate(() => ({ ...window.__slime.state.vars.lyrics }));
    const write = (n) => page.evaluate((ch) => { window.__lyricDone = false; window.__slime.explore().runner.exec([{ lyric: ch }], {}).then(() => { window.__lyricDone = true; }); return true; }, n);
    const written = async () => { for (let i = 0; i < 100 && !(await page.evaluate(() => window.__lyricDone)); i++) await sleep(50); return page.evaluate(() => window.__lyricDone); };
    await write(4);
    p = await until('the notebook', (q) => q.top && q.top.type === 'lyrics' && q.top.state === 'open');
    check('N Chapter 4: the notebook opens to write, on the first line', p.top.mode === 'write' && p.top.chapter === 4 && p.top.cursor === 0, p.top);
    check('N all three of Chapter 4 are on the page', p.top.lines.map((l) => l.index).join() === '0,1,2' && p.top.lines.some((l) => /boogie/.test(l.text)), p.top.lines);
    await shot('menus_lyric_write');
    p = await key('KeyX');
    check('N cancel does not put it away', p.top && p.top.type === 'lyrics' && p.top.state === 'open', p.top);
    p = await key('ArrowDown');
    check('N down moves the pen', p.top.cursor === 1, p.top);
    p = await key('ArrowDown');
    await key('KeyZ');
    check('N confirm writes the line under the pen', (await written()) && (await lyricVars()).ch4 === 2, await lyricVars());
    await write(4);
    check('N a chapter that has its line goes by', (await written()) && !(await P()).top && (await lyricVars()).ch4 === 2, await lyricVars());
    await write(5);
    p = await until('the notebook again', (q) => q.top && q.top.type === 'lyrics' && q.top.state === 'open');
    check('N Chapter 5: the bleeped line is on the page with no words', p.top.lines.length === 3 && p.top.lines[0].bleep && p.top.lines[0].text === '', p.top.lines);
    await shot('menus_lyric_bleep');
    await key('KeyZ');
    check('N and it can be written', (await written()) && (await lyricVars()).ch5 === 0, await lyricVars());
    await closed('N after the notebook');
    await key('KeyC');
    p = await until('the pause menu with Lyrics', (q) => q.top && q.top.type === 'menu');
    check('N the pause menu has a Lyrics row under Zine', p.top.labels.join().includes('Zine,Lyrics,Longbox,Riffs'), p.top.labels);
    await shot('menus_lyric_row');
    await pick('Lyrics');
    p = await until('the LYRICS page', (q) => q.top && q.top.type === 'lyrics' && q.top.state === 'open');
    check('N the page reads: five rows, three empty, one line, one bar', p.top.mode === 'read' && p.top.rows.map((r) => r.chapter).join() === '1,2,3,4,5' && p.top.rows.filter((r) => !r.text && !r.bleep).length === 3 && p.top.rows[3].text === 'Uh oh.' && p.top.rows[4].bleep, p.top.rows);
    await shot('menus_lyric_page');
    await key('KeyX');
    p = await until('back on the list', (q) => q.top && q.top.type === 'menu');
    check('N putting it away comes back to the Lyrics row', p.on === 'Lyrics', p.on);
    // ---- P: the setlist ----
    const plateVars = () => page.evaluate(() => ({ ...window.__slime.state.vars.setlist }));
    const plate = (gig) => page.evaluate((id) => { window.__plateDone = false; window.__slime.explore().runner.exec([{ setlist: id }], {}).then(() => { window.__plateDone = true; }); return true; }, gig);
    const plated = async () => { for (let i = 0; i < 100 && !(await page.evaluate(() => window.__plateDone)); i++) await sleep(50); return page.evaluate(() => window.__plateDone); };
    await key('KeyX');
    await closed('P the menu closed for the plate');
    await plate('ch04_great_big_thing');
    p = await until('the plate', (q) => q.top && q.top.type === 'setlist' && q.top.state === 'open');
    check('P the Main Stage: six songs, four to a plate, nothing on it yet', p.top.songs.length === 6 && p.top.count === 4 && p.top.order.length === 0 && p.top.on === 'monsters', p.top);
    check('P the song under the pen is named the way Lucky names it', p.top.note === 'THE ONE ABOUT US', p.top);
    p = await key('ArrowUp');
    check('P and so is the last one', p.top.on === 'vanguard' && p.top.note === 'THE ONE THAT SOUNDS LIKE A NEUROLOGICAL DISORDER', p.top);
    await shot('menus_setlist_pen');
    p = await key('ArrowDown');
    p = await key('KeyX');
    check('P it cannot be put away empty', p.top && p.top.type === 'setlist' && p.top.state === 'open', p.top);
    p = await key('ArrowDown', 3);
    p = await key('KeyZ');
    check('P confirm writes the song under the pen: Spud Nothin\' first', p.top.order.join() === 'spud' && p.top.on === 'monsters', p.top);
    p = await key('KeyZ', 2);
    p = await key('KeyX');
    check('P cancel takes the last one off', p.top.order.join() === 'spud,monsters', p.top);
    p = await key('ArrowUp');
    p = await key('KeyZ');
    p = await key('KeyZ');
    check('P four songs and the plate is full', p.top.full && p.top.order.length === 4 && p.top.order[0] === 'spud', p.top);
    await shot('menus_setlist');
    const fullOrder = p.top.order.join();
    await key('KeyZ');
    check('P confirm plays it, and the save has the order', (await plated()) && ((await plateVars()).ch04_great_big_thing || []).join() === fullOrder, await plateVars());
    await plate('ch02_monsters');
    p = await until('the Barn plate', (q) => q.top && q.top.type === 'setlist' && q.top.state === 'open');
    check('P the Barn: Monsters is on the plate already', p.top.opener === 'monsters' && p.top.order.join() === 'monsters' && p.top.on === 'inflation', p.top);
    p = await key('KeyX');
    check('P and it stays', p.top.order.join() === 'monsters', p.top);
    await key('KeyZ', 3);
    check('P confirm three times fills it and plays it', (await plated()) && (await plateVars()).ch02_monsters.join() === 'monsters,inflation,vermis', await plateVars());
    await closed('P after the plate');
    await key('KeyC');
    p = await until('the pause menu again', (q) => q.top && q.top.type === 'menu');

    // ---- O: the longbox ----
    check('O twelve rows, and the Longbox is one of them', p.top.labels.length === 12 && p.top.labels.includes('Longbox'), p.top.labels);
    await pick('Longbox');
    p = await until('the longbox', (q) => q.top && q.top.type === 'longbox' && q.top.state === 'open');
    const heldIssues = await page.evaluate(() => [1, 2, 3, 4, 5, 6].filter((n) => window.__slime.state.flags[`ch${n}Complete`]));
    check('O the box holds an issue for every finished chapter, and opens on the newest', p.top.issues.join() === heldIssues.join() && p.top.issue === heldIssues[heldIssues.length - 1] && p.top.cover === `longbox_${p.top.issue}`, [p.top, heldIssues]);
    await shot('menus_longbox');
    p = await key('ArrowRight');
    check('O right flips round to the first issue', p.top.issue === heldIssues[0] && p.top.title === 'COAGULATION', p.top);
    p = await key('ArrowLeft');
    check('O left flips back', p.top.issue === heldIssues[heldIssues.length - 1], p.top);
    await key('KeyX');
    p = await until('back on the list', (q) => q.top && q.top.type === 'menu');
    check('O putting it away comes back to the Longbox row', p.on === 'Longbox', p.on);
    await key('KeyX');
    await closed('O the menu closed');

    // The title screen stands the newest save's lineup up.
    const before = (await P()).errors;
    await page.goto(g.url);
    await page.waitForFunction(() => window.__slime && window.__slime.isReady, null, { timeout: 30_000 });
    const lineup = await page.evaluate(() => window.__slime.snapshot().lineup);
    check('L the title screen shows the four in the newest photo', Array.isArray(lineup) && lineup.join() === 'sticky_battle,lucky_battle,phoenix_battle,diego_battle', lineup);
    await sleep(600);
    await shot('menus_title_lineup');
    const errs = before.concat((await P()).errors, g.failures, g.consoleMessages.filter((m) => m.type === 'error').map((m) => m.text));
    check('zero console errors', errs.length === 0, errs);
  } catch (err) {
    await shot('menus_failed');
    check('the run finished', false, String(err && err.stack ? err.stack : err));
  } finally {
    await g.close();
  }
  const ok = results.every((r) => r.ok);
  process.stdout.write(`${JSON.stringify({ test: 'menus', ok, passed: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok) })}\n`);
  process.exit(ok ? 0 : 1);
}

main().catch((err) => { process.stderr.write(`${err.stack || err}\n`); process.exit(1); });
