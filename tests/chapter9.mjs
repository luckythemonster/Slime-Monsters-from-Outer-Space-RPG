#!/usr/bin/env node
// Chapter 9, "Planet California": the honest playthrough (docs/chapters/CH09_DESIGN.md "Tests").
// From tests/fixtures/ch09_start.json (a real end-of-Chapter-8 save) through CONTINUE on the title screen: the third newsreel,
// the landing, the boulevard, the mall and its fights, a piece from behind the glass, the basement circuit and her house,
// UNIT 3, the frame with nothing in it, the ribbon cutting, the thirty-seventh floor, Lucky's dad, the roof, the count, the walk
// back to Kurt and the invoice. Every step is a key press and every map is walked.
//
//   node tests/chapter9.mjs                     (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   CH9_FROM=mall|circuit|house|units|lobby|floor|office|roof|walk CH9_KEEP=dir   starts later, on the save a run with CH9_KEEP=dir left
//   CH9_TO=<any of them>                        stops there
//   CH9_FIXTURE=1                               writes tests/fixtures/ch10_start.json from the end of the run
//   CH9_DUMP=path                               also writes every line, card and battle decision
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, openGame, makeDriver, ch2Plan, gridEarFn, idleOnMap, has, member, ent, say, sleep, GameOverSignal } from './lib/harness.mjs';

/** In the set, QUIET is for tuning up. Everywhere else it is a fight. */
export function ch9Plan(b) {
  if (b.id === 'ch09_four_headliners' && b.round === 5 && b.commands.some((c) => c.id === 'tune' && !c.disabled)) return { cmd: 'tune' };
  // Phoenix says it once, out loud, in the only fight where it matters.
  if (b.id === 'ch09_dad' && b.actor === 'phoenix' && b.round === 2 && b.riffs.some((r) => r.id === 'coward_sir' && !r.disabled)) return { cmd: 'riff', entry: 'coward_sir', target: b.enemies[0].uid };
  return ch2Plan(b);
}

/** The battle's stage as the four of her stand on it, and what is lent out of the glass. */
export const stageFn = () => {
  const s = window.__slime; const b = s.services.battle;
  if (s.scene() !== 'Battle' || !b || !b.model) return null;
  const m = b.model;
  return {
    round: m.round, crowd: m.stageBars && m.stageBars.right ? m.stageBars.right.value : null, quiet: !!m.nobodyHurt, note: m.setlistNote ? m.setlistNote.text : null,
    watchers: [...b.watchers.entries()].map(([id, spr]) => [id, spr.texture.key]),
    wears: Object.fromEntries(m.party().map((c) => [c.id, { ...c.equip }])), atk: Object.fromEntries(m.party().map((c) => [c.id, c.atk])),
  };
};

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const levels = {};
  const report = { test: 'chapter9', ok: false, checks: 0, failures, levels, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter9' });
  const { log } = game;
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok });
    if (!ok) { failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`); log(`FAIL ${name} ${detail !== undefined ? JSON.stringify(detail) : ''}`); }
  };
  let tryIt = false;
  const defaultPick = (labels, m) => {
    const l0 = labels[0] || '';
    if (/^(PAGE|DISC) \d /.test(l0) && m) return m.selected;
    if (l0 === 'New Game') return labels.indexOf('Continue');
    if (/^INITIAL HERE/.test(l0)) return labels.findIndex((l) => /^(PAGE 1|DISC 2)/.test(l));
    if (l0 === 'Try it') return tryIt ? 0 : 1;
    if (['Leave it', 'Go down', 'Go in', 'Play', 'Go down and play', "We'll go on first", "Then everybody's headlining", "That's us. All four.", 'Tell them it will be', 'LAMINATED'].includes(l0)) return l0 === 'Tell them it will be' ? 1 : 0;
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
    line('ch9_01_open', 'lucky', 'Open for what'),
    line('ch9_02_close', 'phoenix', 'it was close'),
    line('ch9_03_sits', 'narrator', 'taller than the mall'),
    line('ch9_04_come_home', 'narrator', 'A school photo'),
    line('ch9_05_mall', 'phoenix', 'a mall that ate a mall'),
    line('ch9_06_models', 'narrator', 'Two Floor Models'),
    { name: 'ch9_07_concourse', when: (p) => fighting(p, 'ch09_concourse') },
    { name: 'ch9_08_concourse_2', when: (p) => fighting(p, 'ch09_concourse', 2) },
    { name: 'ch9_09_case', when: (p) => insertUp(p, 'obj_case_executive') },
    { name: 'ch9_10_executive', when: (p) => fighting(p, 'ch09_escalator') },
    line('ch9_11_pool', 'laserstein', 'It has a pool'),
    line('ch9_12_we_are', 'lucky', 'We are.'),
    { name: 'ch9_13_food_court', when: (p) => fighting(p, 'ch09_food_court') },
    line('ch9_14_window', 'narrator', 'The third one is breathing'),
    { name: 'ch9_15_flyer', when: (p) => insertUp(p, 'obj_flyer_pole') },
    line('ch9_16_shoes', 'house_kid', 'Shoes off'),
    line('ch9_17_mike', 'mike_vii', 'The seventh'),
    { name: 'ch9_18_heads', when: (p) => !!(p.ui && p.ui.top && p.ui.top.type === 'shortset' && p.ui.top.state === 'open' && p.ui.top.t > 900) },
    line('ch9_19_cool', 'kool_cool', 'Whoever'),
    line('ch9_20_sunny', 'kool_sunny', 'headline slot'),
    line('ch9_21_business', 'kool_business', 'annually'),
    line('ch9_22_scream', 'kool_scream', 'LOVELY'),
    line('ch9_23_four', 'narrator', 'Four hands'),
    ...[1, 2, 3, 4, 5, 6].map((n) => ({ name: `ch9_24_set_${n}`, when: (p) => fighting(p, 'ch09_four_headliners', n) && p.battle.round === n })),
    line('ch9_30_gate', 'narrator', 'The dog does not'),
    { name: 'ch9_31_unit', when: (p) => insertUp(p, 'obj_unit_sign') },
    { name: 'ch9_32_gap', when: (p) => insertUp(p, 'obj_unit_gap') },
    line('ch9_33_frame', 'narrator', 'nothing in it'),
    line('ch9_34_clinks', 'narrator', 'It clinks'),
    line('ch9_35_tower', 'narrator', 'sign comes on'),
    line('ch9_52_stage', 'narrator', 'about the right height'),
    line('ch9_53_vendor', 'dad', 'We have a vendor'),
    line('ch9_54_yacht', 'shareholder', 'drawn on a yacht'),
    line('ch9_55_delicious', 'laserstein', 'been delicious'),
    line('ch9_56_four_feet', 'narrator', 'four feet away'),
    line('ch9_57_coward', 'phoenix', 'a coward, sir'),
    line('ch9_58_clip', 'phoenix', 'protecting the set'),
    line('ch9_70_toes', 'narrator', 'up on their toes'),
    line('ch9_71_run', 'lucky', 'They took RUN'),
    line('ch9_72_retention', 'dad', 'retention'),
    line('ch9_73_flyer', 'narrator', 'GIG TONIGHT'),
    line('ch9_74_rises', 'narrator', 'Nobody is driving'),
    line('ch9_75_dog', 'operator', 'is that a dog'),
    line('ch9_76_stutters', 'narrator', 'beam stutters'),
    line('ch9_78_core', 'narrator', 'the size of a car engine'),
    line('ch9_79_driver', 'narrator', 'keys in her mouth'),
    line('ch9_80_couch', 'narrator', 'between them'),
    line('ch9_81_dock', 'narrator', 'docks against'),
    line('ch9_82_morning', 'narrator', 'Morning.'),
    line('ch9_83_rate', 'phoenix', 'a fair rate'),
    line('ch9_84_asleep', 'narrator', 'asleep on top'),
    ...['ribbon', 'turnstiles', 'open_plan', 'dad'].map((id) => ({ name: `ch9_59_${id}`, when: (p) => fighting(p, `ch09_${id}`, 2) })),
    { name: 'ch9_71_rollcall', when: (p) => !!(p.ui && p.ui.top && p.ui.top.type === 'rollcall' && p.ui.top.gray.length === 2) },
    { name: 'ch9_77_count', when: (p) => !!(p.ui && p.ui.top && p.ui.top.type === 'count' && p.ui.top.t > p.ui.top.four * 0.7) },
  ];
  const d = makeDriver(game, { defaultPick, makePlan: ch9Plan, wants: WANTS, notes });
  const { ev, probe, drive, driveIdle, goTo, pos, seenLine, seenIndex, press } = d;
  const vars = () => ev(() => JSON.parse(JSON.stringify(window.__slime.state.vars)));
  const touch = async (id, label, { until = idleOnMap, timeout = 120000, predFirst = false } = {}) => {
    const q = await probe();
    const e = ent(q, id);
    if (!e) throw new Error(`${label}: no ${id} on ${q.snap.map}`);
    await d.interact(e.x, e.y, label, { settle: false });
    return drive(label, until, { timeout, predFirst });
  };
  const leave = async (x, y, map, label) => {
    await goTo(x, y, label);
    const q = await driveIdle(label);
    if (q.snap.map !== map) throw new Error(`${label}: still on ${q.snap.map} at ${JSON.stringify(pos(q))}`);
    return q;
  };
  const twice = () => ev(() => {
    const ex = window.__slime.explore(); const n = {};
    for (const e of new Set([...ex.entities.values(), ...ex.followers])) {
      const who = ['lucky', 'phoenix', 'diego', 'sticky', 'bajonka'].find((b) => String(e.sheet).split('__')[0].split('_')[0] === b);
      if (who && e.active && e.visible) n[who] = (n[who] || 0) + 1;
    }
    return Object.entries(n).filter(([, c]) => c > 1).map(([w]) => w).join();
  });
  const rest = async (after) => {
    const down = await ev(() => { const s = window.__slime.state.party; const ids = s.members.filter((m) => m.hp <= 0).map((m) => m.id); s.healAll(); return ids; });
    if (down.length) notes.push(`${after}: ${down.join(', ')} went down and won anyway`);
  };
  /** Fights are seeded: a playthrough is about the chapter, not the dice. */
  const fight = async (label, flag, timeout = 300000) => { const q = await drive(label, (r) => idleOnMap(r) && F(r)[flag] === true, { timeout }); await rest(label); return q; };

  const fixture = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch09_start.json'), 'utf8'));
  const STAGES = ['start', 'mall', 'circuit', 'house', 'units', 'lobby', 'floor', 'office', 'roof', 'walk'];
  const FROM = process.env.CH9_FROM || 'start';
  const from = STAGES.indexOf(FROM);
  const to = process.env.CH9_TO ? STAGES.indexOf(process.env.CH9_TO) : STAGES.length;
  if (from < 0 || to < 0) throw new Error('CH9_FROM and CH9_TO name a stage');
  const plays = (name) => STAGES.indexOf(name) >= from && STAGES.indexOf(name) < to;
  const KEEP = process.env.CH9_KEEP;
  if (from > 0) {
    for (const k of Object.keys(fixture)) delete fixture[k];
    Object.assign(fixture, JSON.parse(readFileSync(path.join(KEEP || '.', `${FROM}.json`), 'utf8')));
  }
  const keep = async (name) => { if (KEEP) { await driveIdle(`keep ${name}`); writeFileSync(path.join(KEEP, `${name}.json`), JSON.stringify(await ev(() => window.__slime.state.toJSON()))); } };
  const SCRAP0 = fixture.scrap;
  try {
    await d.boot();
    await ev((save) => { localStorage.setItem('smfos.save.1', JSON.stringify(save)); }, fixture);
    let p = await d.boot();
    await ev(gridEarFn, [1, 1, 1, 1, 1]);
    await ev(() => { window.__slime.beat = 'on'; window.__slime.slap = 'hit'; });
    check('0 title up with the save', p.scene === 'Title', p.scene);
    let v = null;
    if (plays('start')) {
      // ==== the newsreel and the landing ========================================================================
      p = await drive('the newsreel and the landing', (q) => on(q, 'ch09_boulevard') && idleOnMap(q) && F(q).ch09_arrived === true, { timeout: 180000 });
      check('1 the third newsreel', seenLine('lucky', 'Open for what?') && seenLine('phoenix', 'My brain thinks it was close.'));
      check('1 the band lands', seenLine('narrator', 'LUCKY: COME HOME.') && seenIndex('diego', "That's a big sign, man.") < seenIndex('phoenix', 'My brain thinks this planet is a mall that ate a mall.') && seenLine('diego', 'The vibes here are laminated.'));
      check('1 nobody is in two places', (await twice()) === '', await twice());
      check('1 the band is walking', p.followers.length === 3, p.followers);
      await d.shot('ch9_40_boulevard');
      levels.start = member(p.snap, 'lucky').level;
      await touch('bajonka', 'save on the boulevard', { until: (q) => idleOnMap(q) && F(q).ch09_clipboard === true });
      p = await touch('gate_early', 'the gate is not yet');
      check('2 mall first', seenLine('lucky', 'Mall first.'));
      await d.shot('ch9_41_gate');
      p = await touch('blue_bird', 'the bird', { until: (q) => idleOnMap(q) && F(q).ch09_bird === true });
      check('2 VALUE!', seenLine('blue_bird', 'VALUE!'));
      await touch('exits', 'two exits');
      p = await touch('pole', 'the flyer', { until: (q) => idleOnMap(q) && has(q.snap, 'tab_circuit') });
      await touch('cellar_3', 'the third door, too early');
      check('2 the third door is last', d.seen.some((l) => /There is music under the other two doors/.test(l.text)) && on(await probe(), 'ch09_boulevard'));
      await goTo(26, 9, 'to the doors');
      await leave(26, 8, 'ch09_mall', 'into the mall');
      await keep('mall');
    }
    if (from > 0) await driveIdle('on the map');
    if (plays('mall')) {
      // ==== the concourse ======================================================================================
      await d.shot('ch9_42_mall');
      await goTo(19, 20, 'up the mall');
      await press('up');
      p = await fight('the concourse', 'ch09_concourseWon');
      check('3 they have us in a size', seenLine('phoenix', 'My brain thinks they have us in a size.'));
      // The glass: broke, so ten SCRAP, and one fight with it on.
      await touch('clerk', 'the clerk');
      tryIt = true;
      p = await touch('case_executive', 'the Executive', { until: (q) => idleOnMap(q) && q.snap.vars.ch09_out === 'executive' });
      const scrap = await ev(() => window.__slime.state.scrap);
      check('3 the deposit is ten SCRAP', scrap === SCRAP0 + 6 - 10 && p.snap.money === 0, { scrap, SCRAP0 });
      await d.shot('ch9_43_glass');
      check('3 it is on loan', !!ent(p, 'case_out_a') && !ent(p, 'case_executive') && JSON.stringify(p.snap.vars.ch09_demo) === JSON.stringify({ item: 'executive', who: 'lucky' }), p.snap.vars.ch09_demo);
      const worn = member(p.snap, 'lucky').equip.instrument;
      await goTo(19, 14, 'to the escalator').catch(() => null);
      await press('up');
      await drive('the escalator, with it on', (q) => fighting(q, 'ch09_escalator'), { predFirst: true });
      let st = await ev(stageFn);
      check('3 Lucky has the Executive', st.wears.lucky.instrument === 'executive', st.wears.lucky);
      p = await fight('the escalator', 'ch09_escalatorWon');
      check('3 it went back', member(p.snap, 'lucky').equip.instrument === worn && !p.snap.vars.ch09_demo && !p.snap.vars.ch09_out && F(p).ch09_tried === true && !!ent(p, 'case_executive'), { worn, now: member(p.snap, 'lucky').equip });
      await touch('case_cardigan', 'one try');
      check('3 one try', seenLine('clerk9', 'One try. Per customer. Per planet.'));
      p = await touch('screen', 'the screen', { until: (q) => idleOnMap(q) && F(q).ch09_protected === true });
      check('4 it has a pool', seenIndex('laserstein', 'I am under arrest. It has a pool.') < seenIndex('dad', 'Tonight, in the Tower lobby') && seenIndex('diego', "Who's playing the lobby?") < seenIndex('lucky', 'We are.'));
      await touch('window', 'the window', { until: (q) => idleOnMap(q) && F(q).cop9 === true });
      const k = ent(await probe(), 'court_kiosk');
      if (k) { await goTo(k.x, k.y + 1, 'the food court').catch(() => null); }
      for (let i = 0; i < 12 && !(await probe()).snap.flags.cleared_ch09_food_court; i++) {
        const e = ent(await probe(), 'court_kiosk');
        if (!e) break;
        await d.interact(e.x, e.y, 'the food court', { settle: false }).catch(() => null);
        await driveIdle('the food court', { timeout: 240000 });
      }
      p = await fight('the food court', 'cleared_ch09_food_court');
      check('4 the food court pays nobody', p.snap.money === 0, p.snap.money);
      levels.mall = member(p.snap, 'lucky').level;
      await leave(19, 25, 'ch09_boulevard', 'back out');
      await keep('circuit');
    }
    if (plays('circuit')) {
      // ==== two short sets =====================================================================================
      p = await touch('cellar_1', 'down the first', { until: (q) => idleOnMap(q) && on(q, 'ch09_basement') });
      await d.shot('ch9_44_basement');
      p = await touch('house_kid', 'the first set', { until: (q) => idleOnMap(q) && F(q).ch09_house1 === true });
      check('5 before everybody', seenLine('house_kid', "There's a band here before everybody.") && p.snap.vars.ch09_set1 >= 2, p.snap.vars.ch09_set1);
      p = await touch('table', 'the merch table', { until: (q) => idleOnMap(q) && !!(q.snap.vars.merch || {}).ch9 });
      check('5 they pay in rides home', seenLine('narrator', 'They sell out. It is a small room.') && p.snap.money === 0);
      await leave(8, 13, 'ch09_boulevard', 'up the stairs');
      await touch('cellar_2', 'down the second', { until: (q) => idleOnMap(q) && on(q, 'ch09_basement') });
      p = await touch('mike7', 'the second set', { until: (q) => idleOnMap(q) && F(q).ch09_house2 === true });
      check('6 who ran over', seenIndex('mike_vii', 'You could do another.') < seenIndex('mike_vii', 'I remember who ran over.') && F(p).mike7 === true, p.snap.vars.ch09_set2);
      await leave(8, 13, 'ch09_boulevard', 'up the stairs');
      await keep('house');
    }
    if (plays('house')) {
      // ==== four of her ========================================================================================
      p = await touch('cellar_3', 'the landlord is upstairs', { until: (q) => idleOnMap(q) && on(q, 'ch09_house') && F(q).ch09_houseIn === true });
      check('7 one of those', seenLine('phoenix', "My brain thinks we're one of those."));
      await d.shot('ch9_45_house');
      p = await touch('cellar', 'the cellar is locked');
      check('7 locked', d.seen.some((l) => /Somebody has to talk to all of her first/.test(l.text)));
      for (const mood of ['cool', 'sunny', 'business', 'scream']) {
        p = await touch(`kool_${mood}`, `Kool Thing, ${mood}`, { until: (q) => idleOnMap(q) && F(q)[`ch09_kool_${mood}`] === true });
        check(`7 ${mood}: she does that`, seenLine(`kool_${mood}`, 'Yeah. She does that.'));
      }
      check('7 a cool one', d.seen.some((l) => l.text === 'A cool one.') && d.seen.some((l) => l.text === 'Two of me were.'));
      check('7 the song', seenIndex('kool_business', 'I sold him a song about') < seenIndex('kool_business', "I've never done anything annually."));
      await d.shot('ch9_46_porch');
      await touch('jaw', 'the box of jaws');
      await touch('crate', 'the crate');
      check('7 somebody told the porch', F(p).ch09_porchTold === true || (await probe()).snap.flags.ch09_porchTold === true);
      await touch('cellar', 'down to the third basement', { until: (q) => fighting(q, 'ch09_four_headliners'), timeout: 120000, predFirst: true });
      let st = await ev(stageFn);
      check('8 four of her on stage', st.watchers.filter(([id]) => /^kool_/.test(id)).length === 4 && st.note === 'NEXT: A, SUNNY', st);
      const rounds = {};
      p = await drive('the set', (q) => { if (q.battle && q.battle.round) rounds[q.battle.round] = true; return idleOnMap(q) && F(q).ch09_house3 === true; }, { timeout: 420000, predFirst: true });
      check('8 the set reaches LOUD', !!rounds[5] && !!rounds[6], Object.keys(rounds));
      check('8 the pretender', seenIndex('lucky', 'Which one of you is the pretender?') < seenIndex('narrator', 'Four hands.') && seenLine('the_porch', 'I moved four times.') && seenLine('kool_business', 'She does that.'));
      check('8 paid, on time', p.snap.money === 11 && seenLine('kool_business', 'On time.') && has(p.snap, 'credit_ch09'), p.snap.money);
      await rest('the set');
      await touch('kool_cool', 'the marriage, one');
      await touch('kool_sunny', 'the marriage, two');
      check('8 two lines and no more', seenLine('kool_cool', 'He married one of me.') && seenLine('kool_sunny', 'He wanted a longer outro.'));
      await d.shot('ch9_47_third');
      await leave(8, 13, 'ch09_boulevard', 'up the stairs');
      levels.circuit = member((await probe()).snap, 'lucky').level;
      await keep('units');
    }
    if (plays('units')) {
      // ==== UNIT 3, and the bolts ===============================================================================
      await goTo(46, 20, 'to the gate');
      await leave(47, 20, 'ch09_units', 'through the gate').catch(async (e) => { p = await driveIdle('through the gate'); if (p.snap.map !== 'ch09_units') throw e; });
      p = await drive('the band stops', (q) => idleOnMap(q) && F(q).ch09_unitsIn === true);
      check('9 the band stops and the dog does not', p.followers.length === 0 && seenLine('narrator', 'The band stops at the gate. The dog does not.'), p.followers);
      await d.shot('ch9_48_units');
      const at = d.seen.length;
      p = await touch('unit_3', 'UNIT 3', { until: (q) => idleOnMap(q) && F(q).ch09_unit3 === true });
      check('9 nobody says anything', !d.seen.slice(at).some((l) => l.who && l.who !== 'narrator'), d.seen.slice(at));
      await d.shot('ch9_49_door');
      const dogs = [];
      for (const x of [15, 12, 9]) { await goTo(x, 6, 'back along the doors'); await sleep(250); const e = ent(await probe(), 'bajonka_by'); dogs.push(Math.abs(e.x - x) + Math.abs(e.y - 6)); }
      check('9 she walks beside, not behind', dogs.every((n) => n === 1), dogs);
      await goTo(1, 8, 'to the gate');
      await press('left');
      p = await drive('the lights', (q) => on(q, 'ch09_boulevard') && idleOnMap(q) && F(q).ch09_bolts === true, { timeout: 120000 });
      check('10 four bolts', seenIndex('narrator', 'The frame has nothing in it.') < seenIndex('phoenix', 'My brain thinks somebody stole a billboard.') && seenIndex('narrator', 'It clinks.') < seenIndex('narrator', 'Everybody is looking at the frame.'));
      await d.shot('ch9_50_frame');
      check('10 the frame is empty and the Tower is lit', !!ent(p, 'board_gone') && !!ent(p, 'bolts') && !!ent(p, 'tower_lit') && !ent(p, 'to_units'));
      await goTo(42, 10, 'to the Tower');
      await d.shot('ch9_51_tower');
      await leave(42, 8, 'ch09_lobby', 'through the Tower doors');
      await keep('lobby');
    }
    if (plays('lobby')) {
      // ==== the ribbon cutting =================================================================================
      p = await drive('the lobby', (q) => idleOnMap(q) && F(q).ch09_lobbyIn === true);
      await d.shot('ch9_60_lobby');
      check('12 forty shareholders', p.entities.filter((e) => /^holder_/.test(e.id)).length === 40);
      await touch('bajonka', 'she is by the amp');
      await touch('laserstein', 'Laserstein');
      p = await touch('stage', 'plug in', { until: (q) => idleOnMap(q) && F(q).ch09_ribbon === true, timeout: 420000 });
      await rest('the ribbon');
      check('12 a vendor and a harpist', seenIndex('dad', 'We have a vendor.') < seenIndex('laserstein', 'I asked for a harpist.'));
      check('12 the arrest', seenIndex('shareholder', 'This is drawn on a yacht.') < seenIndex('dad', 'Jeffrey Laserstein is under arrest.') && seenIndex('dad', 'This is the other kind.') < seenIndex('phoenix', 'My brain thinks he took the quotation marks off.') && seenLine('laserstein', "You'd have been delicious."));
      check('12 she does this', seenIndex('diego', "Where's Jonka?") < seenIndex('lucky', 'She does this.') && !ent(p, 'bajonka') && !ent(p, 'laserstein') && !!ent(p, 'elevator_open'));
      check('12 nobody is in two places', (await twice()) === '', await twice());
      await d.shot('ch9_61_cut');
      await touch('lost', 'the lost and found');
      await keep('floor');
      await goTo(13, 4, 'to the elevator');
      await leave(13, 2, 'ch09_floor37', 'up');
    }
    if (from === STAGES.indexOf('floor')) { await goTo(13, 4, 'to the elevator'); await leave(13, 2, 'ch09_floor37', 'up'); }
    if (plays('floor')) {
      // ==== the thirty-seventh floor ===========================================================================
      p = await drive('thirty-seven', (q) => idleOnMap(q) && F(q).ch09_floorIn === true);
      await d.shot('ch9_62_floor');
      await touch('turn_1', 'the turnstiles', { until: (q) => idleOnMap(q) && F(q).cleared_ch09_turnstiles === true, timeout: 300000 });
      p = await probe();
      check('13 whatever you have', p.snap.money === 0 && !ent(p, 'turn_1'), p.snap.money);
      await rest('the turnstiles');
      await goTo(14, 11, 'between the desks');
      p = await touch('stand_a', 'open plan', { until: (q) => idleOnMap(q) && F(q).cleared_ch09_open_plan === true, timeout: 300000 });
      await rest('open plan');
      await touch('cooler', 'the other water cooler');
      await keep('office');
    }
    if (plays('office')) {
      // ==== Lucky's dad ========================================================================================
      p = await touch('door', 'knock', { until: (q) => idleOnMap(q) && on(q, 'ch09_office') && F(q).ch09_afterDad === true, timeout: 600000 });
      check('14 onboarding', seenIndex('lucky', 'You wrote the tutorials.') < seenIndex('dad', 'Somebody had to onboard you.') && seenIndex('dad', 'Sit up.') < seenIndex('phoenix', "My brain thinks you're a coward, sir."));
      check('14 every pane, still in its frame', !!ent(p, 'window_cracked') && !!ent(p, 'migraine') && !ent(p, 'window'));
      check('14 Phoenix said it in the fight', d.battleLog.some((b) => b.entry === 'coward_sir'));
      await d.shot('ch9_63_office');
      p = await touch('clipping', 'the clipping', { until: (q) => idleOnMap(q) && F(q).ch09_badged === true, timeout: 180000 });
      check('14 you knew', seenIndex('lucky', 'You knew.') < seenIndex('phoenix', 'My brain thinks I was protecting the set.') && has(p.snap, 'clipping'));
      check('14 expense it', seenIndex('dad', "I'm proud of you, in a demographic sense.") < seenIndex('dad', 'Expense it.') && has(p.snap, 'vanguard_badge') && p.snap.money === 5, p.snap.money);
      check('14 stamped', seenIndex('diego', "That's it, man?") < seenIndex('assistant', "That's it."));
      await rest('Dad');
      await keep('roof');
    }
    if (plays('roof')) {
      // ==== the roof ===========================================================================================
      await goTo(17, 3, 'to the stairs');
      await leave(17, 2, 'ch09_roof', 'up the stairs');
      p = await drive('the roof', (q) => idleOnMap(q) && F(q).ch09_roofIn === true);
      await d.shot('ch9_64_roof');
      await goTo(13, 9, 'to the edge');
      await press('up');
      p = await drive('the beam, the billboard and the count', (q) => idleOnMap(q) && on(q, 'ch09_boulevard') && F(q).ch09_shot === true, { timeout: 300000, predFirst: true });
      const rolls = d.cards.filter((c) => c.type === 'rollcall');
      check('15 six rows', rolls.length >= 1 && rolls[0].rows.length === 6, rolls);
      check('15 they took RUN', seenIndex('lucky', 'They took RUN.') < seenIndex('phoenix', "My brain thinks we've never had RUN."));
      check('15 bill it to retention', seenIndex('dad', 'Bill it to retention.') < seenIndex('phoenix', 'My brain thinks this is the part where we get re-podded.'));
      check('15 is that a dog', seenIndex('narrator', 'GIG TONIGHT') < seenIndex('operator', 'Hey... is that a dog?'));
      check('15 one count did it', (await vars()).ch09_count === 1, (await vars()).ch09_count);
      check('15 nobody asks', seenLine('narrator', 'They do not ask.') && !!ent(p, 'landed') && (await twice()) === '', await twice());
      await d.shot('ch9_65_landed');
      await keep('walk');
    }
    if (plays('walk')) {
      // ==== the walk, the couch and the invoice ================================================================
      const tab = has((await probe()).snap, 'no_tab');
      await goTo(19, 17, 'left, to Kurt');
      await goTo(17, 17, 'under the billboard', { settle: false }).catch(() => {});
      p = await driveIdle('under LUCKY: COME HOME');
      check('16 the line under it', tab ? !!ent(p, 'home_line') && F(p).ch09_underBillboard === true : !!ent(p, 'home'), { tab });
      await d.shot('ch9_66_home');
      await goTo(7, 16, 'to Kurt');
      await press('left');
      await sleep(120);
      await drive('the couch and the invoice', (q) => q.scene === 'Title', { timeout: 300000 });
      check('17 the lyric', d.cards.some((c) => c.type === 'lyrics' && c.chapter === 9 && c.lines.length === 3));
      check('17 a fair rate', seenLine('narrator', 'INVOICE. BEAM EXTRACTION. 1 @ $5.') && seenLine('phoenix', "My brain thinks that's a fair rate."));
      const s = await ev(() => { for (const k of Object.keys(localStorage)) { try { const o = JSON.parse(localStorage.getItem(k)); if (o && o.flags && o.flags.ch9Complete) return o; } catch { /* not a save */ } } return null; });
      check('17 it is written down', !!s && s.money === 0 && s.map === 'ch08_shoulder' && s.inventory.some((e) => e.id === 'invoice_beam'), s && { money: s.money, map: s.map });
      if (s) {
        const book = s.vars.ledger || (s.vars.stats && s.vars.stats.ledger) || [];
        check('17 the first line in her column', JSON.stringify(s).includes('BEAM EXTRACTION'), book);
        levels.end = s.party.find((m) => m.id === 'lucky').level;
        if (process.env.CH9_FIXTURE) writeFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch10_start.json'), `${JSON.stringify(s)}\n`);
      }
    }
    v = v || {};
  } catch (err) {
    failures.push(err instanceof GameOverSignal ? `game over: ${err.where}` : `threw: ${err && err.stack ? err.stack : err}`);
    try { await d.shot(`ch9_failure_${FROM}`, { freeze: false }); } catch { /* the page may be gone */ }
  } finally {
    report.consoleErrors = game.consoleMessages.filter((m) => m.type === 'error').map((m) => m.text);
    for (const e of report.consoleErrors) failures.push(`console.error: ${e}`);
    for (const f of game.failures) failures.push(f);
    report.warnings = [...new Set(game.consoleMessages.filter((m) => m.type === 'warning').map((m) => m.text))].slice(0, 20);
    report.screenshots = d.screenshots;
    if (process.env.CH9_DUMP) writeFileSync(process.env.CH9_DUMP, JSON.stringify({ seen: d.seen, cards: d.cards, menus: d.menus, battleLog: d.battleLog }, null, 1));
    await game.close();
  }
  report.checks = checks.length;
  report.durationMs = Date.now() - startedAt;
  report.ok = failures.length === 0;
  process.stdout.write(`${JSON.stringify(report)}\n`);
  process.exit(report.ok ? 0 : 1);
}

// tests/chapter9_wrong.mjs borrows the plan; only a run of this file plays the chapter.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
