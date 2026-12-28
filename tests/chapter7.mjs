#!/usr/bin/env node
// Chapter 7, "The Luthier of Debris", part one: the honest playthrough (docs/chapters/CH07_DESIGN.md "Tests").
// From tests/fixtures/ch07_start.json (a real end-of-Disc-1 save) through CONTINUE on the title screen: the newsreel, the
// first clause, the cartridge, the bridge, the list, the neck, the lane, LOST AND FOUND, the first pedal, Shannon, and the
// door. Every step is a key press and every map is walked. A gap is crossed the way the tip says: face it and shout.
//
//   node tests/chapter7.mjs                     (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   CH7_FROM=north|west|drift|forge             starts later, on the same save moved on by flags
//   CH7_TO=north|west|drift|forge               stops there
//   CH7_DUMP=path                               also writes every line, card and battle decision
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, openGame, makeDriver, ch2Plan, gridEarFn, idleOnMap, has, party, member, ent, say, sleep, GameOverSignal } from './lib/harness.mjs';

/** Lucky shouts, everybody else is themselves, and Shannon reads in. */
export function ch7Plan(b) {
  const base = ch2Plan(b);
  const me = b.party.find((c) => c.uid === b.actor);
  if (!me || base.cmd === 'item' || (base.cmd === 'riff' && ['positive_vibration', 'shared_aura'].includes(base.entry))) return base;
  const foe = b.enemies.filter((c) => c.present && !c.ko && c.hp > 0).sort((x, y) => x.hp - y.hp)[0];
  if (me.id === 'lucky' && foe) return { cmd: 'riff', entry: 'terms', target: foe.uid };
  if (me.id === 'shannon' && foe && b.riffs.some((e) => e.id === 'projection' && !e.disabled)) return { cmd: 'riff', entry: 'projection', target: foe.uid };
  return base;
}

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const levels = {};
  const report = { test: 'chapter7', ok: false, checks: 0, failures, levels, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter7' });
  const { log } = game;
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok });
    if (!ok) { failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`); log(`FAIL ${name} ${detail !== undefined ? JSON.stringify(detail) : ''}`); }
  };
  const defaultPick = (labels, m) => {
    const l0 = labels[0] || '';
    if (/^(PAGE|DISC) \d /.test(l0) && m) return m.selected;
    if (l0 === 'New Game') return labels.indexOf('Continue');
    if (/^INITIAL HERE/.test(l0)) return labels.findIndex((l) => /^(PAGE 1|DISC 2)/.test(l));
    if (l0 === 'Take it apart') return 0;
    if (l0 === 'Leave it') return 0;
    notes.push(`menu with no policy: ${JSON.stringify(labels)}; picked 0`);
    return 0;
  };
  const on = (p, map) => p.snap.map === map && p.scene === 'Explore';
  const F = (p) => p.snap.flags;
  const insertUp = (p, sprite) => !!(p.ui && p.ui.insert && p.ui.insert.sprite === sprite && p.ui.top && ['open', 'complete'].includes(p.ui.top.state));
  const talking = (p, who, text) => say(p).who === who && say(p).state === 'complete' && (!text || String(say(p).text || '').replace(/\s+/g, ' ').includes(text));
  const fighting = (p, id, round = 1) => !!(p.battle && p.battle.id === id && p.battle.menu && p.battle.menu.kind === 'command' && p.battle.round >= round);
  const line = (name, who, text) => ({ name, when: (p) => talking(p, who, text) });
  const WANTS = [
    line('ch7_01_line', 'shannon', "That's a line"),
    line('ch7_02_welding', 'phoenix', 'trying to make you one'),
    { name: 'ch7_03_field', when: (p) => on(p, 'ch07_field') && idleOnMap(p) && F(p).ch07_meanwhile },
    line('ch7_04_unregistered', 'salvage_drone', 'UNREGISTERED'),
    { name: 'ch7_05_fine_print', when: (p) => insertUp(p, 'obj_fine_print') },
    line('ch7_06_void', 'lucky', 'VOID WHERE'),
    line('ch7_07_warranty', 'phoenix', 'with the warranty'),
    { name: 'ch7_08_drones', when: (p) => fighting(p, 'ch07_first_drone') },
    { name: 'ch7_09_drones_2', when: (p) => fighting(p, 'ch07_first_drone', 2) },
    line('ch7_10_projection', 'shannon', 'projection'),
    line('ch7_11_card', 'narrator', 'A gray card'),
    { name: 'ch7_12_back', when: (p) => insertUp(p, 'obj_cartridge_back') },
    line('ch7_13_sentence', 'phoenix', 'walked on a sentence'),
    { name: 'ch7_14_list', when: (p) => insertUp(p, 'obj_parts_list') },
    line('ch7_15_neck', 'narrator', 'covers the light'),
    line('ch7_16_tow', 'salvage_drone', 'ONE BAR'),
    { name: 'ch7_17_tow_fight', when: (p) => fighting(p, 'ch07_tow') },
    { name: 'ch7_18_lane', when: (p) => on(p, 'ch07_lane') && idleOnMap(p) },
    line('ch7_19_burrito', 'diego', 'burrito'),
    { name: 'ch7_20_drift', when: (p) => on(p, 'ch07_drift') && idleOnMap(p) },
    line('ch7_21_toaster', 'narrator', 'toaster'),
    line('ch7_22_table', 'narrator', 'Folding Table'),
    line('ch7_23_cat', 'narrator', 'STILL FINE'),
    line('ch7_24_opened', 'phoenix', 'he opened it'),
    { name: 'ch7_25_guided', when: (p) => !!(p.ui && p.ui.top && p.ui.top.type === 'weld' && p.ui.top.state === 'open' && p.ui.top.picked.length === 2) },
    line('ch7_26_two_grand', 'diego', 'two grand'),
    line('ch7_27_read_in', 'shannon', 'read in'),
    line('ch7_28_panel', 'panel_door', 'PRESENT A PROFESSIONAL'),
    line('ch7_29_want_to', 'phoenix', "doesn't want to"),
    line('ch7_30_cyan', 'phoenix', 'Good afternoon'),
    line('ch7_31_fast', 'lucky', 'I count fast'),
  ];
  const d = makeDriver(game, { defaultPick, makePlan: ch7Plan, wants: WANTS, notes });
  const { ev, probe, drive, driveIdle, goTo, pos, seenLine, seenIndex, cards, press } = d;
  const vars = () => ev(() => JSON.parse(JSON.stringify(window.__slime.state.vars)));
  const scrap = () => ev(() => window.__slime.state.scrap || 0);
  const blocks = () => ev(() => window.__slime.explore().clauseBlocks.map((b) => ({ id: b.id, x: b.x, n: b.n })));
  const face = async (dir) => { await press(dir); await sleep(80); await driveIdle(`face ${dir}`); };
  /** Face a gap, open the bank, take the first clause that reaches, and wait for it to land. */
  const shout = async (x, y, dir, label) => {
    await goTo(x, y, `${label}: the edge`);
    await face(dir);
    const had = (await blocks()).length;
    const top = () => ev(() => window.__slime.services.ui.debugState().top);
    // Breath comes back standing still: a player who is out of it waits.
    for (let tries = 0; tries < 20; tries++) {
      await press('confirm');
      let t = null;
      for (let i = 0; i < 100; i++) { t = await top(); if (t && t.type === 'terms' && t.state === 'open') break; await sleep(20); }
      if (!t || t.type !== 'terms') throw new Error(`${label}: no bank (${JSON.stringify(t)})`);
      const at = t.rows.findIndex((r) => !r.disabled && r.tiles >= t.room);
      if (at < 0) { await press('cancel'); await sleep(1500); continue; }
      if (label === 'east') await d.shot('ch7_40_bank');
      for (let i = 0; i < 40; i++) { t = await top(); if (!t || t.at === at) break; await press(at > t.at ? 'down' : 'up'); await sleep(20); }
      await press('confirm');
      for (let i = 0; i < 600; i++) { if ((await blocks()).length > had && (await probe()).idle) { await d.shot(`ch7_41_${label.replace(/\W+/g, '_')}`); return; } await sleep(20); }
      throw new Error(`${label}: nothing landed`);
    }
    throw new Error(`${label}: nothing long enough`);
  };
  /** Stand next to something, face it, press confirm, and see what it starts through to `until`. */
  const touch = async (id, label, { until = idleOnMap, timeout = 120000 } = {}) => {
    let q = await probe();
    const e = ent(q, id);
    if (!e) throw new Error(`${label}: no ${id} on ${q.snap.map}`);
    q = await d.interact(e.x, e.y, label, { settle: false });
    return drive(label, until, { timeout });
  };
  const leave = async (x, y, map, label) => {
    await goTo(x, y, label);
    const q = await driveIdle(label);
    if (q.snap.map !== map) throw new Error(`${label}: still on ${q.snap.map} at ${JSON.stringify(pos(q))}`);
    return q;
  };
  const heal = () => ev(() => window.__slime.state.party.members.every((m) => m.hp > 0));

  const fixture = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch07_start.json'), 'utf8'));
  const STAGES = ['start', 'north', 'west', 'drift', 'forge'];
  const FROM = process.env.CH7_FROM || 'start';
  const from = STAGES.indexOf(FROM);
  const to = process.env.CH7_TO ? STAGES.indexOf(process.env.CH7_TO) : STAGES.length;
  if (from < 0 || to < 0) throw new Error('CH7_FROM and CH7_TO name a stage');
  /** True when the run plays this stage. */
  const plays = (name) => STAGES.indexOf(name) >= from && STAGES.indexOf(name) < to;
  if (from > 0) {
    const at = (map, x, y) => Object.assign(fixture, { map, x, y, facing: 'down', chapter: 7 });
    const flags = ['ch7Started', 'ch07_meanwhile', 'ch07_termsOn', 'ch07_saved', 'ch07_discJoke', 'ch07_cartridge', 'ch07_across', 'ch07_doorSeen', 'ch07_list'];
    const laid = { home_e: [{ id: 'resemblance', x: 29, n: 7, dir: 1 }] };
    at('ch07_field', 37, 15);
    if (from > 1) { flags.push('ch07_neck'); laid.north = [{ id: 'resemblance', x: 26, n: 10, dir: 1 }]; }
    if (from > 2) { flags.push('ch07_hubcap', 'ch07_laneStop'); laid.home_w = [{ id: 'resemblance', x: 7, n: 6, dir: 1 }]; }
    for (const f of flags) fixture.flags[f] = true;
    Object.assign(fixture.vars, { terms: ['void_where', 'all_rights', 'not_for_resale', 'resemblance'], clauses: { ch07_field: laid } });
    fixture.inventory = [...(fixture.inventory || []), { id: 'cartridge_card', qty: 1 }, { id: 'tab_guitar', qty: 1 }];
  }
  try {
    // ==== boot: the end of Disc 1 is on page 1 ================================================================
    await d.boot();
    await ev((save) => { localStorage.setItem('smfos.save.1', JSON.stringify(save)); }, fixture);
    let p = await d.boot();
    await ev(gridEarFn, [1, 1, 1, 1, 1]);
    check('0 title up with the Disc 1 save', p.scene === 'Title', p.scene);
    let v = null;
    if (plays('start')) {
    p = await drive('the newsreel and the card', (q) => on(q, 'ch07_field') && idleOnMap(q) && F(q).ch07_meanwhile === true, { timeout: 180000 });
    check('1 the chapter opens in the field', on(p, 'ch07_field') && seenLine('shannon', 'Now block the scene.') && seenLine('lucky', "We're finding Laserstein."), pos(p));
    check('1 the comic says the line first', seenIndex('lucky', "We're finding Laserstein.") < seenIndex('shannon', 'Now block the scene.'));
    check('1 Sticky tries, and it falls off', seenLine('narrator', 'It falls off.') && seenLine('phoenix', 'trying to make you one'));

    // ==== the first clause ====================================================================================
    p = await goTo(20, 18, 'a few steps');
    p = await drive('the first drone', (q) => on(q, 'ch07_field') && idleOnMap(q) && F(q).ch07_termsOn === true, { timeout: 180000 });
    check('2 the clause, the crash, the warranty', seenLine('lucky', 'VOID WHERE PROHIBITED BY LAW!') && seenLine('phoenix', 'with the warranty') && seenLine('shannon', 'Now that was projection.'));
    v = await vars();
    check('2 one clause in the bank', v.terms.includes('void_where'), v.terms);
    check('2 SCRAP off the drones', (await scrap()) === 2, await scrap());

    // ==== the cartridge and the first bridge ==================================================================
    await touch('bajonka', 'save at the rock', { until: (q) => idleOnMap(q) && F(q).ch07_saved === true });
    check('3 where is disc one', seenLine('lucky', "Where's disc one?") && seenLine('phoenix', 'it was in the van'));
    await goTo(28, 15, 'to the edge');
    p = await drive('the card turns over', (q) => idleOnMap(q) && F(q).ch07_cartridge === true, { timeout: 60000 });
    v = await vars();
    check('3 the card is three clauses', ['all_rights', 'not_for_resale', 'resemblance'].every((id) => v.terms.includes(id)) && has(p.snap, 'cartridge_card'), v.terms);
    await shout(28, 15, 'right', 'east');
    p = await goTo(37, 15, 'over the sentence');
    p = await driveIdle('across');
    check('4 they walked on it', F(p).ch07_across === true && seenLine('phoenix', 'we just walked on a sentence') && pos(p).x >= 36, pos(p));

    // ==== the door, too early =================================================================================
    await goTo(44, 15, 'the door, early');
    p = await touch('door', 'the door, early');
    check('5 the door has a policy, and it is not ready for them', seenLine('narrator', 'The door has a policy.') && seenLine('narrator', 'not done with the forge') && !F(p).ch07_doorOpen);

    // ==== the list ============================================================================================
    await goTo(20, 14, 'back to the forge');
    p = await touch('sticky_forge', 'the drawing', { until: (q) => idleOnMap(q) && F(q).ch07_list === true });
    check('6 four arrows and a circle', has(p.snap, 'tab_guitar') && seenLine('diego', "What's the circle, man?") && seenLine('phoenix', 'know it when we see it'));

    }
    p = await driveIdle('on the map');
    if (from > 0) await ev(() => window.__slime.state.party.healAll());
    if (plays('north')) {
    // ==== the neck ============================================================================================
    await goTo(37, 6, 'up the east side');
    await shout(36, 4, 'left', 'north');
    await goTo(21, 4, 'over to the bar');
    p = await touch('neck', 'the neck', { until: (q) => idleOnMap(q) && F(q).ch07_neck === true && q.scene === 'Explore', timeout: 240000 });
    check('7 the neck, and nobody else has it', has(p.snap, 'osmium_neck') && seenLine('salvage_drone', 'ITEM: ONE BAR, OSMIUM') && await heal());
    levels.neck = member(p.snap, 'lucky').level;

    }
    if (plays('west')) {
    // ==== the lane ============================================================================================
    await goTo(14, 15, 'home, the west side');
    await shout(13, 15, 'left', 'west');
    await goTo(2, 14, 'over to the west');
    await leave(0, 14, 'ch07_lane', 'the lane');
    p = await goTo(7, 7, 'down the lane');
    p = await touch('hubcap', 'the hubcap', { until: (q) => idleOnMap(q) && F(q).ch07_hubcap === true });
    check('8 one hubcap', has(p.snap, 'hubcap') && seenLine('diego', 'I left a burrito in there.') && seenLine('phoenix', 'My brain thinks we know.'));
    check('8 and nobody says it', !d.seen.some((l) => l.map === 'ch07_lane' && /\bvan\b/i.test(l.text) && l.who !== 'narrator'));
    await leave(23, 7, 'ch07_field', 'back');

    }
    if (plays('drift')) {
    // ==== LOST AND FOUND ======================================================================================
    await goTo(37, 25, 'the southeast');
    await shout(36, 25, 'left', 'south');
    await goTo(22, 27, 'over to the south');
    await leave(21, 29, 'ch07_drift', 'the drift');
    const s0 = await scrap();
    for (const [id, x, y, dir, px, py] of [['toaster', 13, 6, 'left', 4, 5], ['table', 18, 6, 'right', 27, 5], ['booth', 13, 16, 'left', 3, 15], ['hydrant', 18, 16, 'right', 28, 15]]) {
      await shout(x, y, dir, id);
      await goTo(px, py, `to the ${id}`);
      p = await touch(id, `the ${id}`);
    }
    check('9 four things, taken apart', F(p).ch07_lostDone === true && (await scrap()) >= s0 + 16 && seenLine('narrator', 'Nobody lost them. Nobody was looking.'), { was: s0, now: await scrap() });
    check('9 ANSWERS TO NO', F(p).ch07_catFine === true);
    v = await vars();
    check('9 and what was in them', v.parts && v.parts.old_transistor === 1 && v.parts.diode === 1, v.parts);
    await goTo(15, 2, 'back up');
    await leave(15, 0, 'ch07_field', 'out of the drift');

    }
    if (plays('forge')) {
    // ==== the first pedal =====================================================================================
    await goTo(18, 14, 'to the forge');
    p = await touch('forge', 'the first pedal', { until: (q) => idleOnMap(q) && F(q).ch07_split === true, timeout: 90000 });
    v = await vars();
    check('10 FUZZ, on Phoenix\'s board', v.pedals.length === 1 && v.pedals[0].circuit === 'fuzz' && v.board.phoenix[0] === v.pedals[0].id && v.circuits.fuzz === true, { pedals: v.pedals, board: v.board });
    check('10 the synth is Mark I', member(p.snap, 'phoenix').equip.instrument === 'salvaged_synth', member(p.snap, 'phoenix').equip);
    check('10 Shannon is reading in, and Sticky is welding', party(p.snap).includes('shannon') && F(p).bench_sticky === true && member(p.snap, 'shannon').level === member(p.snap, 'lucky').level, party(p.snap));
    check('10 the tape, in order', seenIndex('phoenix', 'he opened it') < seenIndex('diego', 'two grand') && seenIndex('diego', 'two grand') < seenIndex('shannon', "I'll read in."));

    // ==== the door ============================================================================================
    await goTo(44, 15, 'the door');
    await driveIdle('at the door');
    await d.shot('ch7_42_door');
    await goTo(44, 15, 'the door');
    await press('up');
    await sleep(100);
    await press('confirm');
    p = await drive('the walkthrough', (q) => q.scene === 'Title', { timeout: 120000 });
    check('11 the panel says no three times', d.seen.filter((l) => l.who === 'panel_door' && l.text === 'NO.').length >= 2 && seenLine('panel_door', 'NO LONGER.') && seenLine('shannon', "That's fair."));
    check('11 one minute, counted fast', seenIndex('phoenix', "doesn't want to") < seenIndex('lucky', "You don't have to.") && seenIndex('phoenix', 'Good afternoon.') < seenIndex('lucky', 'I count fast.') && seenLine('phoenix', 'that was forty'));
    check('11 TO BE CONTINUED, and the title', cards.some((c) => c.type === 'caption' && c.text === 'TO BE CONTINUED.'));
    const s = await ev(() => Object.keys(localStorage).filter((k) => /smfos/.test(k)).map((k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }).filter((x) => x && x.flags && x.flags.ch07_doorOpen));
    check('11 the save is at the open door', s.length > 0 && s[0].map === 'ch07_field' && s[0].flags.ch07_cyanToggle === true && !s[0].flags.cyan, s.length);
    if (s[0]) { levels.end = s[0].party.find((m) => m.id === 'lucky').level; report.money = s[0].money; }
    }
  } catch (err) {
    failures.push(err instanceof GameOverSignal ? `game over: ${err.where}` : `threw: ${err && err.stack ? err.stack : err}`);
    try { await d.shot(`ch7_failure_${FROM}`, { freeze: false }); } catch { /* the page may be gone */ }
  } finally {
    report.consoleErrors = game.consoleMessages.filter((m) => m.type === 'error').map((m) => m.text);
    for (const e of report.consoleErrors) failures.push(`console.error: ${e}`);
    for (const f of game.failures) failures.push(f);
    report.warnings = [...new Set(game.consoleMessages.filter((m) => m.type === 'warning').map((m) => m.text))].slice(0, 20);
    report.screenshots = d.screenshots;
    if (process.env.CH7_DUMP) writeFileSync(process.env.CH7_DUMP, JSON.stringify({ seen: d.seen, cards: d.cards, menus: d.menus, battleLog: d.battleLog }, null, 1));
    await game.close();
  }
  report.checks = checks.length;
  report.durationMs = Date.now() - startedAt;
  report.ok = failures.length === 0;
  process.stdout.write(`${JSON.stringify(report)}\n`);
  process.exit(report.ok ? 0 : 1);
}

// tests/chapter7_wrong.mjs borrows the plan; only a run of this file plays the chapter.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
