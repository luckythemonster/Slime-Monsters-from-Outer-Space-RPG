#!/usr/bin/env node
// Chapter 5, "The Acoustic Embargo": the honest playthrough (docs/chapters/CH05_DESIGN.md "Tests").
// From tests/fixtures/ch05_start.json (a real end-of-Chapter-4 save) through CONTINUE on the title screen: Day 14,
// six tufts of dog fur, the Cold War, the Sanctuary, the hum, the puddle run under the red lines, the audit fought
// with the card hand, and the midpoint save. Every step is a key press and every map is walked. The puddle run is
// played the way a player plays it: wait in a gap, watch the lines, go; and the last stretch under a text box.
// Then Day 21 to Day 31: the stairs, the stand-up, the grievance, the Osmium Dozen, Pete's window, the last minute, the
// chord by hand, and the title.
//
//   node tests/chapter5.mjs                     (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   CH5_MID_FIXTURE_OUT=path node tests/chapter5.mjs   also writes the midpoint save (tests/fixtures/ch05_mid.json)
//   CH5_FROM_MID=1 node tests/chapter5.mjs      starts from tests/fixtures/ch05_mid.json (Day 21 on)
//   CH5_FROM_MID=29 node tests/chapter5.mjs     the same save, moved on by flags to the evening of the recycling (Day 29 on)
//   CH5_TO_MID=1 node tests/chapter5.mjs        stops at the midpoint save
//   CH5_END_FIXTURE_OUT=path                    also writes the end-of-chapter save (tests/fixtures/ch06_start.json)
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, openGame, makeDriver, mansionPlan, idleOnMap, menu, has, qty, party, member, say, sleep, GameOverSignal } from './lib/harness.mjs';
import { beamHits } from '../src/engine/Beams.js';

/** Runs in the page: where the puddle run stands. */
function runFn() {
  const s = window.__slime;
  const ex = s.explore();
  const ui = s.services.ui.debugState();
  return {
    scene: s.scene(), map: s.state.map, flags: { ...s.state.flags }, vars: { ...s.state.vars },
    player: ex && ex.player ? { x: ex.player.tileX, y: ex.player.tileY, moving: !!ex.player.moving, sheet: ex.player.sheet } : null,
    beams: ex && ex.beams ? ex.beams.debug() : null, live: ui.live ? { text: ui.live.text, who: ui.live.who } : null, note: ui.lastNote || null,
    puddle: ex ? ex.puddleForm : null, busy: !!(ex && (ex.runner.running || ex.lockCount || s.services.ui.isBusy())), next: ex && ex.nextLine && ex.nextLine.debug ? ex.nextLine.debug() : null,
    word: ex && ex.noiseHud ? ex.noiseHud.lit : null,
  };
}

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const levels = {};
  const report = { test: 'chapter5', ok: false, checks: 0, failures, levels, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter5' });
  const { log } = game;
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok });
    if (!ok) { failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`); log(`FAIL ${name} ${detail !== undefined ? JSON.stringify(detail) : ''}`); }
  };

  const FROM_MID = !!process.env.CH5_FROM_MID;
  const defaultPick = (labels, m) => {
    const l0 = labels[0] || '';
    const PART2 = ['[Dry the mug]', '[Dry the plate]', '[Plug it in]', '[Do]', '[Tear one off]'];
    if (PART2.includes(l0)) return 0;
    if (l0 === '[No.]' || labels[1] === '[Pour]') return 1;
    if (/^PAGE 1 /.test(l0) && m) return m.selected; // CONTINUE's page list: the cursor starts on the newest page
    if (l0 === 'New Game') return labels.indexOf('Continue');
    if (/^INITIAL HERE/.test(l0)) return labels.findIndex((l) => /^PAGE 1/.test(l));
    if (l0 === '[Seat the catch]') return 0;
    notes.push(`menu with no policy: ${JSON.stringify(labels)}; picked 0`);
    return 0;
  };
  const insertUp = (p, sprite) => !!(p.ui && p.ui.top && p.ui.top.type === 'insert' && p.ui.top.sprite === sprite);
  const on = (p, map) => p.snap.map === map && p.scene === 'Explore';
  const talking = (p, who, text) => say(p).who === who && say(p).state === 'complete' && (!text || String(say(p).text || '').includes(text));
  const WANTS = [
    { name: 'ch5_01_card', when: (p) => !!(p.ui && p.ui.top && p.ui.top.type === 'card') },
    { name: 'ch5_02_day14', when: (p) => on(p, 'ch05_apartment') && talking(p, 'diego') && !p.snap.flags.ch05_meterTaught },
    { name: 'ch5_03_toaster', when: (p) => on(p, 'ch05_apartment') && talking(p, 'phoenix') && p.snap.flags.ch05_meterTaught === true && !p.snap.flags.ch05_harvest },
    { name: 'ch5_04_harvest', when: (p) => on(p, 'ch05_apartment') && idleOnMap(p) && p.snap.flags.ch05_harvest === true },
    { name: 'ch5_05_dossier', when: (p) => insertUp(p, 'obj_dossier') && p.snap.flags.ch05_dogOut === true, delay: 150 },
    { name: 'ch5_06_cold_war', when: (p) => on(p, 'ch05_apartment') && talking(p, 'narrator') && p.snap.flags.ch05_dogOut === true },
    { name: 'ch5_07_hall', when: (p) => on(p, 'ch05_hall') && idleOnMap(p) && !p.snap.flags.ch05_hummed },
    { name: 'ch5_08_sanctuary', when: (p) => on(p, 'ch05_closet') && idleOnMap(p) },
    { name: 'ch5_09_hum', when: (p) => on(p, 'ch05_closet') && talking(p, 'lucky') },
    { name: 'ch5_10_red', when: (p) => on(p, 'ch05_apartment') && talking(p, 'ceiling') },
    { name: 'ch5_13_confession', when: (p) => on(p, 'ch05_apartment') && talking(p, 'phoenix') && p.snap.flags.ch05_confessed === true && !p.snap.flags.cyan },
    { name: 'ch5_14_optimized', when: (p) => on(p, 'ch05_apartment') && talking(p, 'phoenix') && p.snap.flags.cyan === true && !p.snap.flags.ch05_atDoor },
    { name: 'ch5_15_kevin', when: (p) => on(p, 'ch05_apartment') && talking(p, 'kevin') && !p.snap.flags.ch05_audited },
    { name: 'ch5_16_audit', when: (p) => !!(p.battle && p.battle.menu && p.battle.menu.kind === 'cards') },
    { name: 'ch5_17_closed', when: (p) => on(p, 'ch05_apartment') && talking(p, 'narrator') && p.snap.flags.ch05_audited === true },
    { name: 'ch5_20_day21', when: (p) => on(p, 'ch05_apartment') && talking(p, 'phoenix') && p.snap.flags.ch05_day21 === true && !p.snap.flags.ch05_day29 },
    { name: 'ch5_21_truce', when: (p) => on(p, 'ch05_apartment') && talking(p, 'narrator', 'It is a truce.') },
    { name: 'ch5_22_stairs', when: (p) => on(p, 'ch05_stairs') && idleOnMap(p) },
    { name: 'ch5_23_downstairs', when: (p) => on(p, 'ch05_downstairs') && talking(p, 'narrator') },
    { name: 'ch5_24_stand_up', when: (p) => on(p, 'ch05_apartment') && talking(p, 'diego') && p.snap.flags.ch05_day29 === true && !p.snap.flags.ch05_plate },
    { name: 'ch5_25_weapon', when: (p) => on(p, 'ch05_closet') && talking(p, 'shannon') && p.snap.flags.ch05_weapon === true },
    { name: 'ch5_26_dozen_arrives', when: (p) => insertUp(p, p.ui && p.ui.top && p.ui.top.sprite) && p.snap.flags.ch05_dozenOn === true && !p.snap.flags.ch05_dozenDown && String(p.ui.top.text || '').includes('TEMPO') , delay: 150 },
    { name: 'ch5_27_dozen', when: (p) => !!(p.battle && p.battle.id === 'ch05_osmium_dozen' && p.battle.menu) },
    { name: 'ch5_28_pete', when: (p) => on(p, 'ch05_apartment') && talking(p, 'pete_sub', 'brother') },
    { name: 'ch5_29_bark', when: (p) => on(p, 'ch05_apartment') && talking(p, 'narrator', 'That was a bark') },
    { name: 'ch5_30_file', when: (p) => on(p, 'ch05_apartment') && talking(p, 'phoenix', 'Managerial') },
    { name: 'ch5_31_drained', when: (p) => on(p, 'ch05_apartment') && idleOnMap(p) && p.snap.flags.ch05_drained === true },
    { name: 'ch5_32_window', when: (p) => !!(p.ui && p.ui.top && p.ui.top.type === 'commandWindow' && p.ui.top.waiting) },
    { name: 'ch5_33_quiet', when: (p) => on(p, 'ch05_apartment') && talking(p, 'lucky', 'Meeting adjourned') },
    { name: 'ch5_34_huh', when: (p) => on(p, 'ch05_apartment') && talking(p, 'diego', 'Huh.') },
  ];
  const d = makeDriver(game, { defaultPick, makePlan: mansionPlan, wants: WANTS, notes });
  const { ev, drive, driveIdle, goTo, interact, pos, seen, seenLine, cards, press } = d;
  const toasts = () => ev(() => window.__toasts || []);
  const songs = () => ev(() => window.__songs || []);

  // ---- the puddle, by hand --------------------------------------------------------------------------------------
  const rs = () => ev(runFn);
  const maps = Object.fromEntries(['ch05_hall', 'ch05_apartment'].map((id) => [id, JSON.parse(readFileSync(path.join(ROOT, 'src', 'data', 'maps', `${id}.json`), 'utf8'))]));
  const STEP = { U: ['up', 0, -1], D: ['down', 0, 1], L: ['left', -1, 0], R: ['right', 1, 0] };
  const STEP_MS = 230; // a puddle's tile, and a key press
  const isLow = (map, x, y) => maps[map].puddle.low.some((t) => t[0] === x && t[1] === y);
  /** Would a line cross this route if it started now? Read off the lines the way a player does: a little slack each way. */
  const clear = (map, from, route, ms) => {
    let [x, y] = from;
    let t = ms;
    for (const ch of route) {
      const [, dx, dy] = STEP[ch];
      for (let k = 0; k <= 8; k++) {
        const px = (x + (dx * k) / 8) * 16 + 8, py = (y + (dy * k) / 8) * 16 + 12;
        const tile = [Math.round(x + (dx * k) / 8), Math.round(y + (dy * k) / 8)];
        if (isLow(map, ...tile)) continue;
        for (const slack of [-60, 0, 120, 260]) if (maps[map].beams.lines.some((l) => beamHits(l, t + (STEP_MS * k) / 8 + slack, px, py))) return false;
      }
      x += dx; y += dy; t += STEP_MS;
    }
    return true;
  };
  const settled = async (label) => { for (let i = 0; i < 600; i++) { const x = await rs(); if (x.scene !== 'Explore' || (x.player && !x.player.moving && !x.busy)) return x; await sleep(8); } throw new Error(`the puddle never settled: ${label}`); };
  /** From one gap to the next: wait for the way to be clear (or for `when`), then go. A scan sends them back, and they try again. */
  const dash = async (route, label, when = null) => {
    for (let tries = 0; tries < 6; tries++) {
      let x = await settled(label);
      const from = [x.player.x, x.player.y];
      const map = x.map;
      const t0 = Date.now();
      while (!(when ? when(x) : clear(map, from, route, x.beams ? x.beams.ms : 0))) {
        if (Date.now() - t0 > 40_000) throw new Error(`${label}: the way was never clear`);
        await sleep(10);
        x = await rs();
      }
      const scans = x.vars.ch05_scans || 0;
      for (const ch of route) {
        await press(STEP[ch][0]);
        for (let i = 0; i < 200; i++) { x = await rs(); if (!x.player || !x.player.moving || x.map !== map) break; await sleep(4); }
        if ((x.vars.ch05_scans || 0) !== scans || x.map !== map || x.busy) break;
      }
      if ((x.vars.ch05_scans || 0) === scans) return x;
      notes.push(`${label}: scanned, back to the last gap`);
    }
    throw new Error(`${label}: scanned six times`);
  };

  // ---- Days 21 to 31 ---------------------------------------------------------------------------------------------
  const order = (list) => list.every(([w, t], i, a) => d.seenIndex(w, t) >= 0 && (i === 0 || d.seenIndex(w, t) > d.seenIndex(...a[i - 1])));
  const captioned = (t) => cards.some((c) => c.type === 'caption' && c.text === t);
  async function partTwo() {
    // The silent bar is judged against the ear, and a script has none: these say every press lands, the slap too.
    await ev(() => { window.__slime.hush = 'all'; window.__slime.slap = 'hit'; });
    let p; let xp0;
    if (process.env.CH5_FROM_MID !== '29') {
    // CS5-09: Day 21.
    p = await drive('sprint planning', (q) => q.snap.flags.ch05_catSeen === true && idleOnMap(q), { timeout: 120_000 });
    check('9 DAY 21: the sprint, the fridge, the three verbs', captioned('DAY 21') && p.deadline === 'EMBARGO: DAY 21/30' && order([['phoenix', 'Welcome to sprint planning.'], ['diego', 'It keeps the milk honest, man.'], ['phoenix', 'Lucky. You own recycling.'], ['shannon', "It doesn't say stomping."], ['narrator', 'It is a truce.']]), { tag: p.deadline });
    check('9 Lucky has a shape again, and the silent riffs are open', p.player.sheet !== 'lucky_puddle' && !p.snap.flags.ch05_puddle && p.snap.flags.ch05_loophole === true && p.snap.flags.embargo === true, p.player);
    p = await interact(7, 1, 'the cat');
    check("9 [no]: she answers to it at any volume", p.snap.flags.ch05_saidNo === true && !p.entities.some((e) => e.id === 'cat') && seenLine('narrator', 'She goes back down the hole.'), p.snap.flags.ch05_saidNo);
    p = await interact(6, 7, 'Diego and the ironing');
    check('9 an Ironed Shirt', has(p.snap, 'ironed_shirt') && seenLine('diego', "It's got a collar, man. It holds you."), null);
    p = await interact(5, 5, 'the croissants');
    check('9 two croissants', qty(p.snap, 'croissant_item') === 2, qty(p.snap, 'croissant_item'));
    p = await interact(4, 6, 'Bajonka, Day 21');
    check('9 TINKER, with a bread knife', p.snap.flags.ch05_tinkered === true && member(p.snap, 'diego').equip.instrument === 'red_strat_tinkered_3' && !has(p.snap, 'red_strat_tinkered_2'), member(p.snap, 'diego').equip);

    // The stairs.
    xp0 = member(p.snap, 'lucky').xp;
    p = await goTo(12, 13, 'the front door', { until: (q) => q.snap.map === 'ch05_stairs' });
    p = await driveIdle('the landing');
    check('10 the stairwell, with the band behind', p.snap.map === 'ch05_stairs' && (p.followers ? p.followers.length === 3 : true), p.followers);
    p = await interact(10, 1, 'the top flyer');
    check('10 a tab, or the one already taken', p.snap.flags.noTabTaken === true, p.snap.flags.noTabTaken);
    p = await goTo(12, 8, 'the first chokepoint');
    p = await driveIdle('past the first chokepoint');
    check('10 the first chokepoint', p.snap.flags.cleared_ch05_second_floor === true && member(p.snap, 'lucky').xp === xp0 + 65, member(p.snap, 'lucky').xp - xp0);
    p = await goTo(4, 11, 'the downstairs door');
    await press('up'); p = await driveIdle('facing it'); await press('confirm');
    p = await drive('[Pour]', (q) => q.snap.map === 'ch05_downstairs' && idleOnMap(q), { timeout: 60_000 });
    check('10 under the door', p.snap.map === 'ch05_downstairs', pos(p));
    p = await goTo(7, 5, 'the hole'); p = await driveIdle('that is your kitchen');
    check('10 downstairs: that is your kitchen', p.snap.flags.ch05_downstairs === true && seenLine('narrator', 'That is your kitchen.'), pos(p));
    p = await goTo(7, 13, 'out', { until: (q) => q.snap.map === 'ch05_stairs' }); p = await driveIdle('back on the stairs');
    if (p.snap.flags.ch05_puddle) { await press('confirm'); p = await driveIdle('Lucky stands up'); }
    check('10 and stands up again', !p.snap.flags.ch05_puddle, pos(p));
    p = await goTo(3, 18, 'the second chokepoint'); p = await driveIdle('past the second chokepoint');
    check('10 the second chokepoint', p.snap.flags.cleared_ch05_recycling === true && member(p.snap, 'lucky').xp === xp0 + 130, member(p.snap, 'lucky').xp - xp0);
    levels.stairs = member(p.snap, 'lucky').level;
    p = await interact(8, 21, 'BOTTLES');
    check('10 twenty espresso cups', p.snap.flags.ch05_recycled === true, null);
    p = await interact(9, 21, 'PAPER');
    check('10 LINER NOTES', has(p.snap, 'credit_ch05') && has(p.snap, 'credit_ch04') && seenLine('phoenix', 'Dale Nixon is an optimal resource.'), null);
    p = await interact(0, 24, 'DO NOT');
    check('10 the Boiler', p.snap.flags.ch05_boilerDone === true && seenLine('narrator', 'A tenant somewhere begins to cry.') && member(p.snap, 'lucky').xp === xp0 + 175, member(p.snap, 'lucky').xp - xp0);

    // CS5-10: Day 29.
    p = await goTo(7, 1, 'home', { until: (q) => q.snap.map === 'ch05_apartment' });
    } else xp0 = fixture.party.find((m) => m.id === 'lucky').xp - 175;
    p = await drive('the stand-up', (q) => q.snap.flags.ch05_plate === true && idleOnMap(q), { timeout: 120_000 });
    check('11 Day 29', captioned('Day 29 of the Acoustic Embargo.') && captioned('We survived the audit. We did not survive Phoenix.') && p.deadline === 'EMBARGO: DAY 29/30' && order([['phoenix', 'Good morning, team.'], ['diego', "I've bandwidth-optimized the drying rack, Phoenix."], ['phoenix', 'Excellent metric, Diego.'], ['phoenix', 'Lucky. Your scrubbing metrics are hostile.'], ['lucky', 'Synergy. Right.'], ['phoenix', 'Shattering inventory is a sub-optimal workflow, Lucky.'], ['diego', 'I can leverage the sweeping synergies to cover the breakage, boss.'], ['phoenix', "Touch base with me when it's done, Diego."]]), { tag: p.deadline });

    // CS5-11, CS5-12 and the grievance.
    p = await goTo(0, 11, 'the hall', { until: (q) => q.snap.map === 'ch05_hall' }); p = await driveIdle('the hall, Day 29');
    p = await goTo(2, 3, 'the closet', { until: (q) => q.snap.map === 'ch05_closet' });
    p = await drive('paperwork -> the Dozen -> Pete -> the last minute', (q) => q.snap.flags.ch05_finalMinute === true && idleOnMap(q), { timeout: 400_000 });
    check('12 you use paperwork', order([['shannon', "I was wondering when you'd reach your breaking point."], ['shannon', "But you can't hit them with a guitar."], ['shannon', 'When I was in the Galactic Navy'], ['shannon', 'If you want to kill a middle manager...'], ['shannon', '...You use paperwork.'], ['shannon', "It's airtight."]]) && captioned('Time to file.') && has(p.snap, 'formal_grievance'), null);
    check('13 the Osmium Dozen, and QTY 13', p.snap.flags.ch05_dozenDown === true && has(p.snap, 'packing_slip') && member(p.snap, 'lucky').xp === xp0 + 335, member(p.snap, 'lucky').xp - xp0);
    check('14 Pete', p.snap.flags.peteGone === true && order([['pete_sub', 'You thought you were the only operator in this sector.'], ['pete_sub', "This wasn't about the music. This was about Laserstein's mansion."], ['pete_sub', 'You blew the dome. You took my brother.'], ['pete_sub', 'I took your peace.'], ['narrator', 'Nobody heard it.'], ['diego', 'Excellent airflow on the window, Bajonka. Very synergistic.']]), seen.slice(-8));

    // CS5-15: the last minute.
    check('15 the clock runs, and NEXT says so', /^EMBARGO: 00:00:4\d$/.test(p.deadline || ''), p.deadline);
    const near = await goTo(12, 7, 'to Phoenix');
    check('15 the walk is short enough', near.snap.flags.ch05_finalMinute === true, near.deadline);
    p = near.snap.flags.ch05_served ? await driveIdle('File it.') : await interact(12, 6, 'File it.');
    check('15 void', p.snap.flags.ch05_drained === true && p.deadline === 'EMBARGO: 00:00:03' && order([['phoenix', 'Lucky. Unscheduled deliverables are a violation of our core workflow.'], ['phoenix', 'Managerial overreach...'], ['phoenix', 'Ah. You failed to notarize subsection C. This grievance is algorithmically void.']]) && !has(p.snap, 'formal_grievance'), p.deadline);
    p = await goTo(3, 7, 'the case'); await press('up'); await driveIdle('facing the case'); await press('confirm');
    p = await drive('the chord -> Day 31 -> the title', (q) => q.scene === 'Title', { timeout: 200_000 });
    check('15 no song before the chord but the slapped sting, and the band plays after it', (await songs()).filter((s) => s && s !== 'title').join() === 'win_sting_open,band_monsters', await songs());
    check('16 my brain thinks...', order([['phoenix', 'My brain thinks...'], ['lucky', "Meeting adjourned, boss. We've got a rehearsal."], ['narrator', 'The window is billed to the unit.'], ['diego', 'Huh.']]) && captioned('END OF ARC 2, PART 2.') && captioned('DAY 31'), seen.slice(-6));
    const end = await ev(() => JSON.parse(localStorage.getItem('smfos.save.1')));
    levels.end = (end.party.find((m) => m.id === 'lucky') || {}).level;
    check('END four dollars, the embargo off, nobody cyan, the word learned', end.flags.ch5Complete === true && end.money === 4 && !end.flags.embargo && !end.flags.cyan && end.words.includes('krrrraaannnggggg') && !end.inventory.some((e) => e.id === 'embargo_terms') && end.vars.deadlineLabel === undefined, { money: end.money, words: end.words, tag: end.vars.deadlineLabel });
    check('END nobody says the word', seen.filter((l) => /\bjar\b/i.test(l.text)).length === 0, null);
    if (process.env.CH5_END_FIXTURE_OUT) { writeFileSync(process.env.CH5_END_FIXTURE_OUT, `${JSON.stringify(end, null, 2)}\n`); notes.push(`wrote ${process.env.CH5_END_FIXTURE_OUT}`); }
    return p;
  }

  const fixture = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', FROM_MID ? 'ch05_mid.json' : 'ch05_start.json'), 'utf8'));
  if (process.env.CH5_FROM_MID === '29') {
    Object.assign(fixture.flags, { ch05_day21: true, ch05_loophole: true, ch05_catUp: true, ch05_catSeen: true, ch05_recycled: true, ch05_puddle: false });
    Object.assign(fixture.vars, { fieldSheet_lucky: 'lucky_rage', fieldSheet_phoenix: 'phoenix_cyan' });
  }

  try {
    // ==== boot: the end-of-Chapter-4 save is on page 1 ========================================================
    await d.boot();
    await ev((save) => { localStorage.setItem('smfos.save.1', JSON.stringify(save)); }, fixture);
    let p = await d.boot();
    await ev(() => {
      const ui = window.__slime.services.ui, audio = window.__slime.services.audio;
      window.__toasts = [];
      const orig = ui.toast.bind(ui);
      ui.toast = (text, ...rest) => { window.__toasts.push(String(text)); return orig(text, ...rest); };
      window.__songs = [];
      const play = audio.playMusic.bind(audio);
      audio.playMusic = (id, ...rest) => { window.__songs.push(id); return play(id, ...rest); };
    });
    check(`S0 title up with the ${FROM_MID ? 'midpoint' : 'Chapter 4'} save on page 1`, p.scene === 'Title' && (await ev(() => window.__slime.state.hasSave(1))) === true, p.scene);

    let x = null;
    if (!FROM_MID) {
    // ==== CS5-01: day 14 ======================================================================================
    p = await driveIdle('CONTINUE -> ch05_start');
    check('1 CONTINUE runs ch05_start: chapter 5, in the apartment', p.snap.chapter === 5 && p.snap.map === 'ch05_apartment' && p.snap.flags.ch5Started === true, { chapter: p.snap.chapter, map: p.snap.map });
    check('1 the card, then Day 14, halfway home', cards.some((c) => c.type === 'card') && ['Day 14 of the Acoustic Embargo.', 'Halfway home.'].every((t) => cards.some((c) => c.type === 'caption' && c.text === t)), cards.filter((c) => c.type === 'caption').map((c) => c.text));
    check('1 the comic, in order', [['diego', 'The paradigm of data entry is truly a blessing, Lucky.'], ['diego', 'Also, the dental plan covers psychic extractions. Very chill.'], ['lucky', 'Just gotta keep the hands busy. Idle hands play power chords. Power chords equal homelessness. Keep the hands busy.'], ['diego', 'Sticky says the yeast is screaming, but in a good way.'], ['lucky', 'I am so happy for you guys. I truly am.'], ['lucky', 'suffocating in a beige, synergistic void.'], ['diego', "See? Synergy. We're synergizing."], ['lucky', "I'm going to eat this toaster."], ['lucky', 'Fourteen.'], ['phoenix', "My brain thinks that's worse."]].every(([w, t], i, a) => d.seenIndex(w, t) >= 0 && (i === 0 || d.seenIndex(w, t) > d.seenIndex(...a[i - 1]))), seen.slice(0, 20));
    check('1 the tag, the broke band, and the challah', p.deadline === 'EMBARGO: DAY 14/30' && p.snap.money === fixture.money && qty(p.snap, 'challah') === (fixture.inventory.find((e) => e.id === 'challah') || { qty: 0 }).qty + 1 && party(p.snap) === 'lucky,phoenix,diego,sticky', { tag: p.deadline, money: p.snap.money });
    x = await rs();
    check('1 the room is listening, and the game says so', x.word !== null && (await toasts()).some((t) => t.startsWith('The room is listening.')), { word: x.word });
    levels.start = member(p.snap, 'lucky').level;

    // ==== the harvest =========================================================================================
    p = await interact(12, 13, 'the front door');
    p = await interact(2, 8, 'Shannon');
    check('2 Shannon: the first quiet since the Navy', seenLine('shannon', "Don't look at me. I'm resting."), null);
    p = await interact(6, 7, 'Diego');
    p = await goTo(0, 11, 'the hall, too early', { until: (q) => q.snap.map === 'ch05_hall' });
    check('2 the hall is open', p.snap.map === 'ch05_hall', pos(p));
    p = await interact(2, 3, 'the closet, too early');
    check('2 and the closet wants six', p.snap.map === 'ch05_hall' && seenLine('lucky', 'It needs six tufts. I have 0.'), seen.slice(-2));
    p = await goTo(15, 10, 'back', { until: (q) => q.snap.map === 'ch05_apartment' });
    p = await driveIdle('back in the apartment');
    const TUFTS = maps.ch05_apartment.entities.filter((e) => e.id.startsWith('tuft_'));
    check('2 six tufts', TUFTS.length === 6, TUFTS.length);
    for (const [i, t] of TUFTS.entries()) {
      p = await interact(t.x, t.y, `tuft ${i + 1}`);
      check(`2 tuft ${i + 1} of 6`, p.snap.vars.ch05_fur === i + 1, p.snap.vars.ch05_fur);
      if (i === 2) {
        check('3 the third runs the Cold War', p.snap.flags.ch05_coldWar === true && !p.snap.flags.ch05_dogOut && cards.some((c) => c.type === 'caption' && c.text === "At the floor level, the silence isn't a retreat. It's a theater of war."), p.snap.flags);
        check('3 the biomass', [['narrator', 'She has never been this disappointed in a rug.'], ['shannon', 'I gotta say, I am loving this acoustic embargo.'], ['lucky', 'Harvesting.'], ['shannon', "You're harvesting dog fur from the rug."], ['lucky', "Biomass, Shannon. It's all about the biomass."], ['lucky', 'I have to go to my sanctuary now. The toaster needs me.'], ['shannon', "Just don't bleed any of that pink stuff on the security deposit."]].every(([w, t2]) => seenLine(w, t2)), seen.slice(-12));
        check('3 she is a save point again, and the folder stays on the floor', p.entities.some((e) => e.id === 'bajonka' && e.type === 'save') && p.entities.some((e) => e.id === 'dossier') && !p.entities.some((e) => e.id === 'operative'), p.entities.map((e) => e.id));
      }
    }
    check('2 that is enough dog', p.snap.flags.ch05_furDone === true && !p.snap.vars.ch05_anomalies, { a: p.snap.vars.ch05_anomalies });
    const saves0 = p.snap.vars.saveCount;
    p = await interact(4, 6, 'Bajonka');
    check('2 she holds out the clipboard without looking away from him', seenLine('narrator', 'She holds out the clipboard without looking away from him.') && p.snap.vars.saveCount === saves0 + 1, p.snap.vars.saveCount);

    // ==== CS5-03, CS5-04: the Sanctuary, the hum ==============================================================
    p = await goTo(0, 11, 'the hall', { until: (q) => q.snap.map === 'ch05_hall' });
    p = await driveIdle('the hall');
    p = await goTo(2, 3, 'the closet', { until: (q) => q.snap.map === 'ch05_closet' });
    p = await driveIdle('the Sanctuary');
    check('4 the Sanctuary: they took the noise', p.snap.map === 'ch05_closet' && cards.some((c) => c.text === 'They took the noise.') && cards.some((c) => c.text === 'And left me with nothing but the acoustics of my own failure.'), pos(p));
    for (const [dir, line] of [['left', 'Egg cartons.'], ['up', 'One bulb.'], ['right', 'Dog fur, held up with something pink.']]) {
      await press(dir); await driveIdle(`look ${dir}`); await press('confirm'); p = await driveIdle(`look ${dir}: read`);
      check(`4 a look ${dir}`, seenLine('narrator', line) && p.player.x === 7 && p.player.y === 8, seen.slice(-1));
    }
    await press('down'); await driveIdle('the toaster'); await press('confirm');
    p = await drive('the hum', (q) => q.snap.map === 'ch05_hall' && q.snap.flags.ch05_puddle === true && idleOnMap(q), { timeout: 120_000 });
    check('4 Hmm-hmm...', seenLine('lucky', 'Hmm-hmm...') && p.snap.flags.ch05_hummed === true, null);
    check('4 AUDIT PENDING: the ceiling, and bad vibes', seenLine('ceiling', 'Acoustic Anomaly registered in Sector 4.') && seenLine('diego', 'Ah. Bad vibes.') && p.deadline === 'AUDIT: PENDING', p.deadline);

    // ==== the puddle run ======================================================================================
    x = await settled('under the closet door');
    check('5 Lucky is a puddle, under the closet door', x.puddle === true && x.player.x === 2 && x.player.y === 3 && !!x.beams && x.word === null, x);
    await dash('DRRR', 'to the radiator');
    await d.shot('ch5_11_hall_run', { freeze: true });
    x = await dash('DRRRRU', 'to the shoe rack');
    x = await dash('DRRRDDDR', 'to the phone table').catch(async (e) => { notes.push(e.message); return rs(); });
    check('5 radiator, shoe rack, phone table', x.player.x === 12 && x.player.y === 8, x.player);
    x = await dash('DD', 'to the corner');
    await sleep(700);
    // The last stretch: nothing to hide under but what they are saying.
    let fresh = null;
    x = await dash('RRR', 'under the talking', (y) => { const now = y.live ? y.live.text : null; const go = fresh === '' && !!now; fresh = now === null ? '' : fresh === '' ? '' : now; return go; });
    p = await drive('into the apartment', (q) => q.snap.map === 'ch05_apartment' && !q.transitioning && !q.runner && !q.uiBusy, { predFirst: true });
    x = await settled('home');
    check('5 the last bit is under a text box, and it is nice under there', x.map === 'ch05_apartment' && x.flags.ch05_underBox === true, { m: x.map, f: x.flags.ch05_underBox });
    await dash('RUUUR', 'to the armchair');
    await dash('RRRU', 'to the ironing board');
    await d.shot('ch5_12_living_room', { freeze: true });
    notes.push(`scans: ${(await rs()).vars.ch05_scans || 0}`);
    await dash('RR', 'to the rug');

    // ==== CS5-05 to CS5-08 ====================================================================================
    p = await drive('the confession -> the math -> cyan -> the audit -> the midpoint save', (q) => q.snap.flags.ch05_midpoint === true && cards.some((c) => c.text === 'TO BE CONTINUED.'), { predFirst: false, timeout: 400_000 });
    check('6 "My brain thinks you hummed."', [['phoenix', 'My brain thinks you hummed.'], ['lucky', 'I am a failure. I am a loud, useless void.'], ['lucky', 'And I am just a puddle of contraband audio!'], ['phoenix', 'my brain thinks I am absolutely done with this.'], ['phoenix', "My brain thinks you don't understand the gravity of this hum, Lucky."], ['phoenix', 'we instantly owe exactly 142,876.43 credits!'], ['phoenix', 'MY BRAIN THINKS WE ARE FINANCIALLY LIQUIDATED!'], ['diego', 'You look like expensive mouthwash.'], ['phoenix', 'I am optimized.'], ['lucky', "Phoenix... you didn't say 'my brain thinks'..."], ['phoenix', 'I am operating on absolute certainty.']].every(([w, t]) => seenLine(w, t)), seen.slice(-30));
    const cyanAt = d.seenIndex('phoenix', 'I am optimized.');
    check('6 and Phoenix never says it again', seen.slice(cyanAt).every((l) => l.who !== 'phoenix' || !/my brain thinks/i.test(l.text)), null);
    check('7 Kevin', [['diego', 'Get in the biomass, Sticky! Feel the fur!'], ['phoenix', 'Hold my calls. I will handle the audit.'], ['kevin', 'State your employee ID and surrender your lease deliverables. Vzzt.'], ['kevin', 'Uh, I mean... beep boop. I am here to evict you.']].every(([w, t]) => seenLine(w, t)), null);
    check('8 the audit is argued and won', d.screenshots.some((f) => String(f).includes('ch5_16_audit')) && seenLine('kevin', 'My... my metrics?') && seenLine('phoenix', "Let's touch base offline in Q4. Pivot."), seen.slice(-14));
    check('8 ticket closed', seenLine('kevin', 'Vzzt. Pivoting. Ticket closed. Synergizing offline. Vzzt.') && seenLine('phoenix', "Rent is secure. Now, let's optimize our lunch workflows.") && cards.some((c) => c.text === 'TO BE CONTINUED.'), null);
    check('8 no song was asked for, once', (await songs()).filter((s) => s && s !== 'title').length === 0, await songs());

    const mid = await ev(() => JSON.parse(localStorage.getItem('smfos.save.1')));
    levels.mid = (mid.party.find((m) => m.id === 'lucky') || {}).level;
    check('MID the save: audited, the midpoint, four dollars', mid.chapter === 5 && mid.flags.ch05_audited === true && mid.flags.ch05_midpoint === true && !mid.flags.ch5Complete && mid.money === 4 && mid.map === 'ch05_apartment', { money: mid.money, map: mid.map });
    check('MID the lyric sheet: Lucky wrote a line at the quiet moment', !!mid.vars.lyrics && mid.vars.lyrics.ch5 === 0, mid.vars.lyrics);
    check('MID Phoenix is still Cyan, Lucky is still a puddle, and owns it', mid.flags.cyan === true && mid.flags.ch05_puddle === true && mid.party.find((m) => m.id === 'lucky').nodes.includes('puddle'), mid.party.map((m) => m.nodes));
    check('MID nobody says the word', seen.filter((l) => /\bjar\b/i.test(l.text)).length === 0, null);
    if (process.env.CH5_MID_FIXTURE_OUT) { writeFileSync(process.env.CH5_MID_FIXTURE_OUT, `${JSON.stringify(mid, null, 2)}\n`); notes.push(`wrote ${process.env.CH5_MID_FIXTURE_OUT}`); }
    }
    if (!process.env.CH5_TO_MID) p = await partTwo();
    await sleep(100);
  } catch (err) {
    failures.push(err instanceof GameOverSignal ? `game over: ${err.where}` : `threw: ${err && err.stack ? err.stack : err}`);
    try { await d.shot('ch5_failure', { freeze: false }); } catch { /* the page may be gone */ }
  } finally {
    report.consoleErrors = game.consoleMessages.filter((m) => m.type === 'error').map((m) => m.text);
    for (const e of report.consoleErrors) failures.push(`console.error: ${e}`);
    for (const f of game.failures) failures.push(f);
    report.warnings = [...new Set(game.consoleMessages.filter((m) => m.type === 'warning').map((m) => m.text))].slice(0, 20);
    report.screenshots = d.screenshots;
    if (process.env.CH5_DUMP) writeFileSync(process.env.CH5_DUMP, JSON.stringify({ seen: d.seen, cards: d.cards, menus: d.menus, battleLog: d.battleLog }, null, 1));
    await game.close();
  }
  report.checks = checks.length;
  report.durationMs = Date.now() - startedAt;
  report.ok = failures.length === 0;
  process.stdout.write(`${JSON.stringify(report)}\n`);
  process.exit(report.ok ? 0 : 1);
}

main();
