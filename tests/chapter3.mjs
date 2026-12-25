#!/usr/bin/env node
// Chapter 3, "The Merch Table Incident": the honest playthrough (docs/chapters/CH03_DESIGN.md "Tests").
// From tests/fixtures/ch03_start.json (a real end-of-Chapter-2 save) through CONTINUE on the title screen, past the
// midpoint save in the van, through the mansion to the stinger and the end-of-chapter save, the way a player goes: every step is a key press, every map is walked, the chokepoint
// fights are fought when the band walks into them, and the scripted fights are played. The player watches the word
// (nothing they pick lights its last letter), calls BAJONKA once at the first chokepoint and initials the page at
// the next save point. In the mansion Sticky's grid is tapped by ear, through the real input, on the fallback clock.
// Nothing is warped and no flag is set by hand. The only debug hooks used are the ones the spec names for a test:
// `__slime.beat = 'on'` (the timed riffs land) and `?fast=1`.
//
//   node tests/chapter3.mjs                     (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   CH3_SAVE_FIXTURE_OUT=path node tests/chapter3.mjs   also writes the midpoint save (tests/fixtures/ch03_mid.json)
//   CH3_END_FIXTURE_OUT=path node tests/chapter3.mjs    also writes the end-of-chapter save (tests/fixtures/ch04_start.json)
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, openGame, makeDriver, ch2Plan, mansionPlan, gridEarFn, idleOnMap, menu, has, party, member, ent, battleMenu, say, cap, sleep, GameOverSignal } from './lib/harness.mjs';
import { evaluateWith } from '../src/engine/Conditions.js';

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const levels = {};
  const report = { test: 'chapter3', ok: false, checks: 0, failures, levels, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter3' });
  const { log } = game;
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok });
    if (!ok) { failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`); log(`FAIL ${name} ${detail !== undefined ? JSON.stringify(detail) : ''}`); }
  };

  const defaultPick = (labels, m) => {
    const l0 = labels[0] || '';
    if (/^PAGE 1 /.test(l0) && m) return m.selected; // CONTINUE's page list: the cursor starts on the newest page
    const row = (re) => labels.findIndex((l) => re.test(l));
    if (l0 === 'New Game') return labels.indexOf('Continue');
    if (/^INITIAL HERE/.test(l0)) return row(/^PAGE 1/);
    if (l0 === 'Get in') return 0;
    if (l0 === 'Set it up') return 0;
    if (l0 === 'Start the set') return 0;
    if (l0 === 'Sit down') return 0;
    if (l0 === 'Sign it') return 0;
    if (l0 === 'Take a tab') return 1; // OVERDUE and SMALL PLATES are off the critical path
    if (l0 === 'Take the stage') return 0;
    if (l0 === 'Say "synergy"') return 0;
    if (l0 === 'BUY') return labels.indexOf('LEAVE');
    if (l0.startsWith('Learn ')) return 1;
    notes.push(`menu with no policy: ${JSON.stringify(labels)}; picked 0`);
    return 0;
  };
  const WANTS = [
    { name: 'ch3_01_next_night', when: (p) => cap(p).text === 'THE NEXT NIGHT' },
    { name: 'ch3_02_van', when: (p) => p.snap.map === 'ch03_van' && say(p).who === 'warner' && say(p).state === 'complete' },
    { name: 'ch3_03_title_card', when: (p) => !!(p.ui && p.ui.top && p.ui.top.type === 'card' && p.ui.top.aside) },
    { name: 'ch3_04_dock', when: (p) => p.snap.map === 'ch03_dock' && idleOnMap(p) },
    { name: 'ch3_05_old_paper', when: (p) => p.snap.map === 'ch03_library' && say(p).who === 'lucky' && say(p).state === 'complete' },
    { name: 'ch3_06_slip', when: (p) => !!(p.ui && p.ui.top && p.ui.top.type === 'insert' && p.ui.top.state === 'open' && p.snap.map === 'ch03_library'), delay: 150 },
    { name: 'ch3_07_stacks', when: (p) => p.snap.map === 'ch03_stacks' && idleOnMap(p) },
    { name: 'ch3_b1_quiet_please', when: (p) => battleMenu(p, 'ch03_quiet_please') },
    { name: 'ch3_08_annex', when: (p) => p.snap.map === 'ch03_annex' && say(p).who === 'page' && say(p).state === 'complete' },
    { name: 'ch3_09_ya', when: (p) => p.snap.map === 'ch03_ya' && idleOnMap(p) },
    { name: 'ch3_10_table', when: (p) => p.snap.map === 'ch03_ya' && say(p).who === 'warner' && say(p).state === 'complete' },
    { name: 'ch3_11_shh', when: (p) => !!(p.ui && p.ui.top && p.ui.top.type === 'word') || (p.snap.map === 'ch03_library' && say(p).who === 'room' && say(p).state === 'complete') },
    { name: 'ch3_12_alibi', when: (p) => p.snap.map === 'ch03_library' && say(p).who === 'alibi' && say(p).state === 'complete' },
    { name: 'ch3_13_merch_phone', when: (p) => !!(p.ui && p.ui.top && p.ui.top.type === 'insert' && p.ui.top.sprite === 'obj_phone' && p.ui.top.state === 'open' && p.snap.map === 'ch03_ya'), delay: 150 },
    { name: 'ch3_14_whisper', when: (p) => p.snap.map === 'ch03_ya' && say(p).who === 'potato' && say(p).state === 'complete' },
    { name: 'ch3_b2_the_set', when: (p) => battleMenu(p, 'ch03_tantrum') },
    { name: 'ch3_15_verdict', when: (p) => say(p).portrait === 'lucky_deflated' && say(p).state === 'complete' },
    { name: 'ch3_b3_great_tuber', when: (p) => battleMenu(p, 'ch03_great_tuber') },
    { name: 'ch3_16_whack', when: (p) => p.snap.map === 'ch03_ya' && say(p).who === 'alibi' && say(p).state === 'complete' },
    { name: 'ch3_17_finalized', when: (p) => !!(p.ui && p.ui.top && p.ui.top.type === 'insert' && p.ui.top.sprite === 'obj_phone' && p.ui.top.state === 'open' && p.snap.flags.tuberDone), delay: 150 },
    { name: 'ch3_18_pack_it_up', when: (p) => p.snap.map === 'ch03_ya' && idleOnMap(p) && p.snap.flags.evictionFinalized === true },
    { name: 'ch3_19_stage_edge', when: (p) => p.snap.map === 'ch03_library' && say(p).who === 'phoenix' && say(p).state === 'complete' && p.snap.flags.evictionFinalized === true },
    { name: 'ch3_20_briefcase', when: (p) => !!menu(p) && menu(p).labels[0] === 'Sign it' },
    { name: 'ch3_21_warner_leaves', when: (p) => p.snap.map === 'ch03_dock' && say(p).who === 'warner' && say(p).state === 'complete' },
    { name: 'ch3_22_cup_holder', when: (p) => p.snap.map === 'ch03_van' && say(p).who === 'diego' && say(p).state === 'complete' && p.snap.flags.ch03_sackGiven === true },
    { name: 'ch3_23_second_card', when: (p) => !!(p.ui && p.ui.top && p.ui.top.type === 'card') && p.snap.flags.ch03_sackGiven === true },
    { name: 'ch3_24_yachts', when: (p) => p.snap.map === 'ch03_approach' && p.snap.flags.ch03_secondHalf === true, delay: 600 },
    { name: 'ch3_25_turtlenecks', when: (p) => p.snap.map === 'ch03_van' && say(p).who === 'diego' && say(p).state === 'complete' && p.snap.flags.ch03_secondHalf === true && !p.snap.flags.stickyJoined },
    { name: 'ch3_26_sticky', when: (p) => p.snap.map === 'ch03_van' && say(p).who === 'sticky' && say(p).state === 'complete' },
    { name: 'ch3_b4_the_spill', when: (p) => battleMenu(p, 'ch03_spill') },
    { name: 'ch3_27_back_door', when: (p) => p.snap.map === 'ch03_service' && say(p).who === 'sticky' && say(p).state === 'complete' && p.snap.flags.cleared_ch03_pane === true },
    { name: 'ch3_28_keynote', when: (p) => p.snap.map === 'ch03_gala' && say(p).who === 'laserstein' && say(p).state === 'complete' },
    { name: 'ch3_29_networking', when: (p) => p.scene === 'Networking', delay: 500 },
    { name: 'ch3_30_synergy_triad', when: (p) => p.snap.map === 'ch03_hall' && say(p).who === 'lucky' && say(p).state === 'complete' && !p.snap.flags.denimDown },
    { name: 'ch3_31_crime_scene', when: (p) => p.snap.map === 'ch03_hall' && say(p).who === 'diego' && say(p).state === 'complete' && p.snap.flags.denimDown === true },
    { name: 'ch3_32_main_course', when: (p) => p.snap.map === 'ch03_dining_hall' && say(p).who === 'shannon' && say(p).state === 'complete' && !p.snap.flags.splatter },
    { name: 'ch3_33_inner_truth', when: (p) => p.snap.map === 'ch03_dining_hall' && say(p).portrait === 'lucky_deflated' && say(p).state === 'complete' },
    { name: 'ch3_b5_dome', when: (p) => battleMenu(p, 'ch03_dinner_service') },
    { name: 'ch3_34_vacuum', when: (p) => p.snap.map === 'ch03_dining_hall' && p.snap.flags.ch03_domeStarted === true && say(p).who === 'narrator' && say(p).state === 'complete' && p.scene !== 'Battle' },
    { name: 'ch3_35_rent', when: (p) => !!(p.ui && p.ui.top && p.ui.top.type === 'insert' && p.ui.top.sprite === 'obj_phone' && p.ui.top.state === 'open' && p.snap.flags.domeDown === true), delay: 150 },
    { name: 'ch3_36_stinger', when: (p) => p.snap.map === 'apartment' && say(p).who === 'shannon' && say(p).state === 'complete' },
  ];
  // The Chapter 2 plan, and Diego reads the Great Tuber: TALK every turn (`__slime.talk = 'fit'` picks the handle
  // that fits what it is saying, and VERSATILE when it is on the list). He never hits it.
  // In the Library the player has read QUIET, PLEASE ("Every riff lights letters. STRUM lights one. TUNE puts one
  // out."), so nothing they pick lights the last letter: a riff that would is a STRUM if a STRUM fits, else TUNE.
  const hush = (b, a) => {
    const w = b.word;
    if (!w || w.stage || !b.loud || !a) return a;
    const room = w.max - 1 - w.letters;
    const n = a.cmd === 'strum' ? b.loud.strum : a.cmd === 'riff' ? (b.loud.riffs[a.entry] ?? 0) : a.cmd === 'sync' ? b.loud.sync : 0;
    if (n <= room) return a;
    const foe = b.enemies.filter((c) => c.present && !c.ko && !c.fled && !c.offPanel && c.hp > 0).sort((x, y) => x.hp - y.hp)[0];
    if (foe && b.loud.strum <= room) return { cmd: 'strum', target: foe.uid };
    return { cmd: 'tune' };
  };
  // BAJONKA once, at the first chokepoint, on the healthiest silverfish (the spec's honest player calls her once).
  let dogCalled = false;
  const ch3Plan = (b) => {
    const me = b.party.find((c) => c.uid === b.actor);
    if (!dogCalled && b.id === 'ch03_silverfish' && me && me.id === 'lucky' && b.commands.some((c) => c.id === 'bajonka' && !c.disabled)) {
      const fish = b.enemies.filter((c) => c.id === 'silverfish' && c.present && !c.ko && !c.fled && c.hp > 0).sort((x, y) => y.hp - x.hp)[0];
      if (fish) { dogCalled = true; return { cmd: 'bajonka', entry: 'bajonka', target: fish.uid }; }
    }
    const tuber = b.enemies.find((c) => c.id === 'great_tuber');
    if (me && me.id === 'diego' && tuber && b.commands.some((c) => c.id === 'talk' && !c.disabled)) return { cmd: 'talk', target: tuber.uid };
    // In the mansion: the plan for a player who has read its tips (Sticky on the grid, the Dome's lasers tuned through).
    if (b.party.some((c) => c.id === 'sticky')) return mansionPlan(b);
    return hush(b, ch2Plan(b));
  };
  const d = makeDriver(game, { defaultPick, makePlan: ch3Plan, wants: WANTS, notes });
  const { ev, drive, driveIdle, goTo, interact, fight, at, pos, seen, seenLine, seenIndex, cards } = d;

  // A player who read QUIET, PLEASE stands still after a loud fight until the word is dark (it puts a letter out
  // every two seconds), so the stacks do not shush the band on the next creak. A Shush in the stacks is the wrong
  // path's to test.
  const hushUp = async (label) => {
    let p = await driveIdle(`${label}: before the hush`);
    const t0 = Date.now();
    while ((p.snap.vars.noise || 0) > 1 && Date.now() - t0 < 30_000) { await sleep(250); p = await driveIdle(`${label}: hush`); }
    if ((p.snap.vars.noise || 0) > 1) notes.push(`${label}: the word stayed at ${p.snap.vars.noise}`);
    return p;
  };

  const fixture = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch03_start.json'), 'utf8'));

  try {
    // ==== boot: the end-of-Chapter-2 save is on page 1, and CONTINUE is how Chapter 3 starts ================
    await d.boot();
    await ev((save) => { localStorage.setItem('smfos.save.1', JSON.stringify(save)); }, fixture);
    let p = await d.boot();
    await ev(() => { window.__slime.beat = 'on'; window.__slime.talk = 'fit'; });
    await ev(gridEarFn, [1, 1, 1, 1, 1]);
    check('S0 title up with the Chapter 2 save on page 1', p.scene === 'Title' && (await ev(() => window.__slime.state.hasSave(1))) === true, p.scene);

    // ==== 1: the next night ===================================================================================
    p = await driveIdle('CONTINUE -> ch03_start');
    check('1 CONTINUE runs ch03_start: chapter 3, in the van, ch3Started', p.snap.chapter === 3 && p.snap.map === 'ch03_van' && p.snap.flags.ch3Started === true, { chapter: p.snap.chapter, map: p.snap.map });
    check('1 THE NEXT NIGHT, then thirteen potatoes and a Sharpie', cards.some((c) => c.type === 'caption' && c.text === 'THE NEXT NIGHT') && seenLine('warner', "That's twelve. Sorry. The last one's a little crooked.") && seenLine('lucky', "It's merch."), cards);
    {
      const hp0 = Object.fromEntries(fixture.party.map((m) => [m.id, m.hp]));
      check('1 the band is four and healed', party(p.snap) === 'lucky,phoenix,diego,warner' && p.snap.party.every((m) => m.hp >= hp0[m.id]) && member(p.snap, 'warner').hp > hp0.warner, p.snap.party.map((m) => [m.id, m.hp]));
    }
    check('1 vars.ch03SaveBase is the page count the chapter started on', p.snap.vars.ch03SaveBase === fixture.vars.saveCount, { base: p.snap.vars.ch03SaveBase, saves: fixture.vars.saveCount });
    levels.start = member(p.snap, 'lucky').level;
    p = await interact(11, 4, 'the cup holder');
    p = await interact(6, 8, 'the side door');
    p = await driveIdle('the dock');

    // ==== 2: the dock and the title card ======================================================================
    check('2 the dock: the title card, with "Pick one." while it is up', p.snap.map === 'ch03_dock' && p.snap.flags.ch03_titleSeen === true && cards.some((c) => c.type === 'card' && c.aside && /Pick one\./.test(c.aside)), cards.filter((c) => c.type === 'card'));
    check('2 "the parenthetical is a threat"', seenLine('phoenix', 'My brain thinks the parenthetical is a threat.'), null);
    check('2 the band follows on the dock', p.followers.map((f) => f.id).join(',') === 'phoenix,diego,warner', p.followers);
    p = await goTo(11, 4, 'into the Library', { until: (q) => q.snap.map !== 'ch03_dock' });
    p = await driveIdle('old paper');

    // ==== 3: old paper ========================================================================================
    check('3 old paper: "The acoustics smell like old paper."', p.snap.map === 'ch03_library' && seenLine('lucky', 'I kind of love this room. The acoustics smell like old paper.'), pos(p));
    check('3 the Librarian answers only in slips: BRING YOUR OWN TABLE / THE ANNEX / NO.', cards.some((c) => c.type === 'insert' && c.lines.join(' ').includes('BRING YOUR OWN TABLE')) && cards.some((c) => c.type === 'insert' && c.lines.join(' ').includes('THE LIBRARY OF THINGS')) && cards.some((c) => c.type === 'insert' && c.lines.join(' ') === 'NO.'), cards.filter((c) => c.type === 'insert'));
    check('3 ch03_needTable', p.snap.flags.ch03_needTable === true, p.snap.flags);
    p = await goTo(0, 10, 'west to the stacks', { until: (q) => q.snap.map !== 'ch03_library' });
    p = await driveIdle('the stacks');

    // ==== 4: the stacks =======================================================================================
    check('4 the stacks: QUIET, PLEASE is fought on the way in and teaches the word', p.snap.map === 'ch03_stacks' && p.snap.flags.shhTaught === true, { map: p.snap.map, shh: p.snap.flags.shhTaught });
    levels.stacks = member(p.snap, 'lucky').level;
    p = await hushUp('after QUIET, PLEASE');
    p = await fight('fish_1', 'cleared_ch03_silverfish');
    check('4 the first fight with the legend teaches it, once', seenLine('lucky', "That wasn't on there yesterday.") && seenLine('phoenix', 'My brain thinks a lot happened at the dock.'), null);
    check('4 BAJONKA, called once on a silverfish: one page, and one due', d.battleLog.some((e) => e.id === 'ch03_silverfish' && e.cmd === 'bajonka') && p.snap.vars.bajonkaPages === 1 && /silverfish/.test(p.snap.vars.bajonkaLog || '') && p.snap.flags.bajonkaPageDue === true, { pages: p.snap.vars.bajonkaPages, log: p.snap.vars.bajonkaLog, due: p.snap.flags.bajonkaPageDue });
    check('4 and nobody saw it', seenLine('phoenix', 'My brain thinks we did not see that.') && seenLine('lucky', 'Nobody did.'), null);
    const whole = () => ev(() => { const pt = window.__slime.state.party; return pt.members.every((m) => m.hp === pt.stats(m.id).maxHp && m.amp === pt.stats(m.id).maxAmp); });
    const hurt = !(await whole());
    p = await interact(1, 17, 'the drinking fountain');
    check('4 the drinking fountain between the 200s and the 300s makes the band whole', (await whole()) && seenLine('narrator', 'the quietest thing in the building'), { hurt });
    p = await hushUp('after the silverfish');
    p = await fight('fee_1', 'cleared_ch03_late_fees');
    p = await hushUp('after the late fees');
    p = await fight('cart', 'cleared_ch03_cart');
    p = await hushUp('after the cart');
    check('4 the three chokepoints are cleared', ['cleared_ch03_silverfish', 'cleared_ch03_late_fees', 'cleared_ch03_cart'].every((f) => p.snap.flags[f] === true), p.snap.flags);
    check('4 level 11 on the stacks', member(p.snap, 'lucky').level === 11 && member(p.snap, 'lucky').xp === 626, { level: member(p.snap, 'lucky').level, xp: member(p.snap, 'lucky').xp });
    p = await goTo(3, 1, 'the annex door', { until: (q) => q.snap.map !== 'ch03_stacks' });
    p = await driveIdle('the annex');

    // ==== 4: the Library of Things ============================================================================
    check('4 the annex', p.snap.map === 'ch03_annex', pos(p));
    p = await interact(9, 6, 'the lending desk');
    check('4 the Library of Things: Warner\'s card, a Folding Table, the staff door', has(p.snap, 'folding_table') && p.snap.flags.ch03_hasTable === true && p.snap.flags.ch03_staffDoor === true && seenLine('warner', 'Use mine. Sorry. I study here.'), p.snap.inventory);
    p = await goTo(16, 13, 'the staff door', { until: (q) => q.snap.map !== 'ch03_annex' });
    p = await driveIdle('back in the Library');
    check('4 the staff door lets out in the Library', p.snap.map === 'ch03_library' && at(p, 4, 3), pos(p));

    p = await interact(28, 19, 'Bajonka, the save point');
    check('4 the save point in the hall: the new page is read once and initialed', !p.snap.flags.bajonkaPageDue && p.snap.flags.bajonkaPageSeen === true && seenLine('narrator', 'There is a new page on top. It is already filled in, in very small print. There is a line at the bottom.'), { due: p.snap.flags.bajonkaPageDue, seen: p.snap.flags.bajonkaPageSeen });

    // ==== 5: Rat Fight ========================================================================================
    p = await goTo(35, 10, 'east to Young Adult', { until: (q) => q.snap.map !== 'ch03_library' });
    p = await driveIdle('Young Adult');
    check('5 Young Adult', p.snap.map === 'ch03_ya', pos(p));
    p = await interact(4, 7, 'the tape rectangle');
    check('5 the table is set; Warner goes on and leaves the field', p.snap.flags.ch03_tableSet === true && party(p.snap).split(',').includes('warner') && !p.followers.some((f) => f.id === 'warner') && seenLine('warner', "It's a double shift."), { party: party(p.snap), followers: p.followers.map((f) => f.id) });
    check('5 the stool Bajonka is at the table', !!ent(p, 'bajonka') && ent(p, 'bajonka').x === 6, ent(p, 'bajonka'));
    p = await goTo(0, 6, 'back to the hall', { until: (q) => q.snap.map !== 'ch03_ya' });
    p = await driveIdle('Rat Fight, and Alibi');

    // ==== 6: Alibi ============================================================================================
    check('6 "SHHHHHHHHH!" / "Woo."', seenLine('room', 'Woo.') && p.snap.flags.alibiIn === true, p.snap.flags);
    check('6 Alibi comes in: THUD, a cracked board, reverent pink', p.snap.flags.ch03_boardCracked === true && seenLine('lucky', "Whoa. That's Steven Alibi."), null);
    p = await interact(17, 21, 'Alibi');
    check('6 the foil: math and pressure, verbatim', p.snap.flags.metAlibi === true && seenLine('alibi', 'Music is math and pressure. Everything else is just a tantrum.') && seenLine('lucky', "Punk isn't about perfectly quantized drum machines, Alibi. It's about raw energy."), p.snap.flags);

    // ==== 7: the merch table ==================================================================================
    p = await goTo(35, 10, 'to the merch table', { until: (q) => q.snap.map !== 'ch03_library' });
    p = await driveIdle('the merch table');
    check('7 EVICTION IMMINENT; the clock goes live', p.snap.flags.clockLive === true && cards.some((c) => c.type === 'insert' && c.sprite === 'obj_phone' && c.lines.join(' ') === 'EVICTION IMMINENT  THE TOWERS UNIT 4') && /^EVICTION: \d\d:\d\d$/.test(p.deadline || ''), { deadline: p.deadline });
    check('7 TALK: "We are all slime." / "Rice is a more desirable side dish."', p.snap.flags.talkUnlocked === true && seenLine('potato', 'We are all slime.') && seenLine('potato', 'Rice is a more desirable side dish.'), p.snap.flags);

    // ==== 8 / 9: the double shift, the verdict ================================================================
    p = await goTo(0, 6, 'into the hall', { until: (q) => q.snap.map !== 'ch03_ya' });
    p = await driveIdle('the hall');
    const bankBefore = p.snap.vars.crowdBank;
    p = await goTo(17, 6, 'the stage steps', { until: (q) => q.snap.flags.ch03_setPlayed === true || q.snap.scene === 'Battle' });
    p = await drive('the set -> the verdict -> the argument -> the Great Tuber -> the incident', (q) => idleOnMap(q) && q.snap.flags.evictionFinalized === true, { timeout: 240_000 });
    check('8 the set was played, and the room liked it: the crowd bank gains 20 to 40', p.snap.flags.ch03_setPlayed === true && p.snap.vars.crowdBank - bankBefore >= 20 && p.snap.vars.crowdBank - bankBefore <= 40 && p.snap.vars.alibiNotes >= 1, { before: bankBefore, bank: p.snap.vars.crowdBank, notes: p.snap.vars.alibiNotes });
    check('9 the verdict: "...thanks."', seenLine('lucky', '...thanks.'), null);

    // ==== 10 / 11: the Great Tuber, WHACK, rock bottom ========================================================
    check('10 the Great Tuber is Diego\'s fight, and won', p.snap.flags.tuberDone === true && d.battleLog.filter((b) => b.id === 'ch03_great_tuber').every((b) => b.actor === 'diego' || /^diego/.test(String(b.actor))), d.battleLog.filter((b) => b.id === 'ch03_great_tuber').slice(0, 4));
    check('11 the word WHACK', (p.snap.words || []).includes('whack'), p.snap.words);
    check('11 FINALIZED; Lucky is BRUISED', p.deadline === 'EVICTION: FINALIZED' && cards.some((c) => c.type === 'insert' && c.sprite === 'obj_phone' && c.lines.join(' ').startsWith('EVICTION FINALIZED')) && cards.some((c) => c.type === 'insert' && c.lines.join(' ') === `RENT PORTAL  AMOUNT: ${p.snap.vars.bestSwing}`), { deadline: p.deadline });
    levels.tuber = member(p.snap, 'lucky').level;
    check('10 Diego only talked: flawless, and level 12 arrives on the Tuber', p.snap.flags.ch03_tuberFlawless === true && member(p.snap, 'diego').level === 12, { flawless: p.snap.flags.ch03_tuberFlawless, diego: member(p.snap, 'diego').level });

    // ==== 12: pack it up ======================================================================================
    p = await interact(14, 5, 'under the sci-fi shelves');
    check('12 the little guy under the sci-fi shelves', p.snap.flags.littleGuyFound === true && seenLine('diego', 'There you are, little guy.'), p.snap.flags);
    for (let i = 1; i <= 12; i++) {
      const e = ent(p, `potato_${i}`);
      if (!e) { notes.push(`potato_${i} is not on the floor`); continue; }
      p = await interact(e.x, e.y, `potato ${i}`);
    }
    check('12 thirteen potatoes: the merch is packed', p.snap.vars.ch03_potatoes === 13 && p.snap.flags.ch03_packed === true, { potatoes: p.snap.vars.ch03_potatoes });

    // ==== 13: the briefcase ===================================================================================
    p = await goTo(0, 6, 'to the stage edge', { until: (q) => q.snap.map !== 'ch03_ya' });
    p = await driveIdle('the hall, after');
    p = await interact(14, 6, 'the stage edge');
    check('13 the cardboard box near a heating vent', seenLine('phoenix', 'My brain thinks I should start looking for a durable cardboard box near a heating vent.'), null);
    {
      const m = d.menus.find((x) => x.labels[0] === 'Sign it');
      check('13 the briefcase: [Sign it] is the only answer', !!m && m.pick === 0 && p.snap.flags.ch03_signedBlind === true && has(p.snap, 'contractor_waiver') && has(p.snap, 'the_briefcase'), m);
    }

    // ==== 14: the dock, the van, the midpoint =================================================================
    p = await goTo(17, 27, 'out to the dock', { until: (q) => q.snap.map !== 'ch03_library' });
    p = await driveIdle('Warner leaves');
    check('14 Warner leaves on the last shuttle', p.snap.flags.warnerLeft === true && party(p.snap) === 'lucky,phoenix,diego' && seenLine('warner', "That's mine. Sorry. Midterms."), party(p.snap));
    p = await interact(1, 7, 'the van', { settle: false });
    p = await drive('the seed cart -> the cup holder -> the second card -> the save -> the second half', (q) => q.snap.flags.ch03_secondHalf === true, { predFirst: true, timeout: 120_000 });
    check('14 the potatoes are accessioned', p.snap.flags.ch03_sackGiven === true && !has(p.snap, 'raw_cosmic_potatoes') && cards.some((c) => c.type === 'insert' && c.lines.join(' ').includes('ACCESSIONED.')), p.snap.inventory);
    check('14 Little Guy in the cup holder', has(p.snap, 'little_guy') && p.snap.flags.littleGuy === true, p.snap.inventory);

    // ==== the midpoint save ===================================================================================
    const mid = await ev(() => JSON.parse(localStorage.getItem('smfos.save.1')));
    levels.mid = (mid.party.find((m) => m.id === 'lucky') || {}).level;
    check('MID the save on page 1: chapter 3, ch03_midpoint, in the van, before the second half', mid.chapter === 3 && mid.flags.ch03_midpoint === true && !mid.flags.ch03_secondHalf && mid.map === 'ch03_van' && !mid.flags.ch3Complete, { chapter: mid.chapter, map: mid.map });
    check('MID the band is three; Warner left', mid.party.map((m) => m.id).join(',') === 'lucky,phoenix,diego', mid.party.map((m) => m.id));
    check('MID level 12', levels.mid === 12, levels);
    check('MID one page called, none due', mid.vars.bajonkaPages === 1 && !mid.flags.bajonkaPageDue, { pages: mid.vars.bajonkaPages, due: mid.flags.bajonkaPageDue });
    check('MID the tag reads EVICTION: FINALIZED', mid.vars.deadlineLabel === 'EVICTION' && mid.vars.deadlineValue === 'FINALIZED', { label: mid.vars.deadlineLabel, value: mid.vars.deadlineValue });
    check('MID the sack is gone', !mid.inventory.some((e) => e.id === 'raw_cosmic_potatoes'), mid.inventory.map((e) => e.id));
    check('MID the briefcase, the waiver and Little Guy are in the bag', ['the_briefcase', 'contractor_waiver', 'little_guy'].every((id) => mid.inventory.some((e) => e.id === id)), mid.inventory.map((e) => e.id));
    if (process.env.CH3_SAVE_FIXTURE_OUT) { writeFileSync(process.env.CH3_SAVE_FIXTURE_OUT, `${JSON.stringify(mid, null, 2)}\n`); notes.push(`wrote ${process.env.CH3_SAVE_FIXTURE_OUT}`); }

    // ==== 15 / 16: the yachts, the turtlenecks, Sticky ========================================================
    p = await drive('the yachts -> the turtlenecks -> Sticky', (q) => idleOnMap(q) && q.snap.map === 'ch03_van' && q.snap.flags.stickyJoined === true, { timeout: 120_000 });
    check('15 the approach, then the van in transit', seenLine('phoenix', 'My brain thinks if we so much as scratch the paint on one of these yachts, I will be legally required to sell my vital organs on the Vanguard black market.'), null);
    const worn = (q, id) => (member(q.snap, id) || { equip: {} }).equip.wear;
    check('15 WARDROBE (MANDATORY): turtlenecks on Lucky, Phoenix and Diego', ['lucky', 'phoenix', 'diego'].every((id) => worn(p, id) === 'black_turtleneck') && p.snap.flags.ch03_disguised === true, ['lucky', 'phoenix', 'diego'].map((id) => worn(p, id)));
    check('16 Sticky joins at Lucky\'s level, with a jammy for every level from 9', party(p.snap) === 'lucky,phoenix,diego,sticky' && member(p.snap, 'sticky').level === member(p.snap, 'lucky').level && member(p.snap, 'sticky').chops === member(p.snap, 'lucky').level - 8, member(p.snap, 'sticky'));
    check('16 "It\'s time to eat the rich."', seenLine('lucky', "His programming is fried. He physically can't play in 4/4 time. We're just going to have to lean into it and play math-rock tonight. Grab the amps. It's time to eat the rich."), null);
    p = await interact(2, 5, 'Bajonka on the amp');
    check('16 the save point on the amp: TINKER and the first Challah', p.snap.flags.ch03_tinkered === true && has(p.snap, 'challah'), p.snap.inventory);

    // ==== 17: the service corridor ============================================================================
    p = await interact(6, 8, 'the side door', { settle: false });
    p = await drive('the oil -> THE SPILL', (q) => idleOnMap(q) && q.snap.map === 'ch03_service' && q.snap.flags.gridTaught === true, { timeout: 300_000 });
    check('17 THE SPILL teaches the grid; the sting in thirteen once, and "Better."', p.snap.flags.gridTaught === true && p.snap.flags.sting138Once === true && seenLine('lucky', 'Better.'), p.snap.flags);
    {
      const spill = d.battleLog.filter((e) => e.id === 'ch03_spill');
      const ear = await ev(() => window.__gridEar);
      check('17 THE SPILL: Sticky goes first, on the grid, and the ear taps the accents through the real input', spill.length > 0 && /^sticky/.test(String(spill[0].actor)) && spill[0].entry === 'thirteen_eight' && ear.bars >= 1 && ear.pressed >= 4, { first: spill[0], ear });
    }
    p = await fight('unit_1', 'cleared_ch03_pairing');
    check('17 the next win: "It went back."', p.snap.flags.stingWentBack === true && seenLine('lucky', 'It went back.'), null);
    p = await fight('pane', 'cleared_ch03_pane');
    check('17 both chokepoints are cleared', p.snap.flags.cleared_ch03_pairing === true && p.snap.flags.cleared_ch03_pane === true, p.snap.flags);
    p = await interact(27, 1, 'the sealed door');
    check('17 the back door: Sticky stays with the amp; the staff door opens', p.snap.flags.backDoorFound === true && p.snap.flags.bench_sticky === true && !p.followers.some((f) => f.id === 'sticky') && !!ent(p, 'sticky'), { flags: p.snap.flags.backDoorFound, followers: p.followers.map((f) => f.id) });

    // ==== 18 / 19: the gala, the investor =====================================================================
    p = await goTo(12, 1, 'the staff door', { until: (q) => q.snap.map !== 'ch03_service' });
    p = await driveIdle('the keynote');
    check('18 the keynote; Bajonka is not in the room, and neither is Diego', p.snap.map === 'ch03_gala' && p.snap.flags.keynoteSeen === true && p.snap.flags.bench_diego === true && seenLine('lucky', 'Wait, where did Diego go?') && !ent(p, 'bajonka_crowd'), pos(p));
    p = await interact(28, 11, 'Diego at the hors d\'oeuvres table');
    check('19 the investor: THE TRUNK FUND, and "Steve Jobs" once', p.snap.flags.networked === true && has(p.snap, 'trunk_fund_card') && seen.filter((l, i) => /Steve Jobs/.test(l.text) && !(i > 0 && seen[i - 1].text === l.text)).length === 1, p.snap.inventory);
    check('19 three again', !p.snap.flags.bench_diego && p.followers.some((f) => f.id === 'diego'), p.followers.map((f) => f.id));

    // ==== 20 / 21: the green room, load-in ====================================================================
    p = await goTo(0, 11, 'west to the green room', { until: (q) => q.snap.map !== 'ch03_gala' });
    p = await driveIdle('the hall');
    p = await interact(17, 6, 'the green room door');
    check('20 THE SYNERGY TRIAD, then the lights go out', seenLine('voice2', "Ope, a little flat there, Brent. Let's pivot our frequency.") && seenLine('voice2', 'augh!'), null);
    check('20 the crime scene: no thumbs, no explanation', seenLine('diego', 'Bajonka... how did you tie those knots without thumbs?') && seenLine('narrator', 'Bajonka offers no explanation.'), null);
    check('21 load-in: the back door open, four on stage again, control backstage', p.snap.flags.denimDown === true && p.snap.flags.backDoorOpen === true && p.snap.flags.ch03_loadedIn === true && !p.snap.flags.bench_sticky && p.snap.map === 'ch03_dining_hall', { map: p.snap.map, bench: p.snap.flags.bench_sticky });
    // A careful player who drank at the fountain in the stacks walks back to the green room before the main course
    // and drinks the sparkling water: the only heal in the mansion.
    p = await goTo(0, 16, 'back to the green room', { until: (q) => q.snap.map !== 'ch03_dining_hall' });
    p = await driveIdle('the green room, after load-in');
    p = await interact(12, 9, 'the sparkling water');
    check('21 the sparkling water in the green room makes the band whole before the main course', p.snap.map === 'ch03_hall' && (await whole()) && seenLine('narrator', 'It was the wildest thing in the room.'), p.snap.party.map((m) => [m.id, m.hp, m.amp]));
    p = await goTo(4, 10, 'the stage door', { until: (q) => q.snap.map !== 'ch03_hall' });
    p = await driveIdle('the dining hall again');

    // ==== 22 / 23: the main course, the Dome, the vacuum, rent, the armchair ==================================
    p = await interact(15, 14, 'the crack in the curtains', { settle: false });
    p = await drive('the main course -> the inner truth -> the Dome -> the vacuum -> rent -> the stinger -> the save', (q) => q.scene === 'Title' && !!menu(q), { predFirst: true, timeout: 600_000 });
    {
      const dome = d.battleLog.filter((e) => e.id === 'ch03_dinner_service');
      check('23 the Dome is played: Sticky cracks it, the glass goes in two phases, and the band takes the room', dome.some((e) => e.entry === 'thirteen_eight') && seenLine('laserstein', 'That glass is rated for artillery.') && seenLine('shannon', 'Better! Whatever that is, do it AGAIN!') && p.snap.flags.domeDown === true, { rounds: dome.length ? dome[dome.length - 1].round : 0 });
      notes.push(`the Dome fell in round ${dome.length ? dome[dome.length - 1].round : '?'}`);
    }
    check('22 "I was wearing the glasses! I said \'synergy\'!"', seenLine('lucky', "I was wearing the glasses! I said 'synergy'!") && seenLine('shannon', 'Lucky? Is that you?'), null);
    check('23 the vacuum: a door where the hole was', seenLine('narrator', 'Somebody has put a door where the hole was.') && seenLine('narrator', 'A yacht leaves. It does not look back.'), null);
    check('24 rent: the fees print one at a time', cards.some((c) => c.type === 'insert' && c.sprite === 'obj_phone' && c.lines.join(' ').includes('FEE FEE')), cards.filter((c) => c.type === 'insert' && c.sprite === 'obj_phone').slice(-1));
    check('25 the armchair, Pete, and the caption', seenLine('shannon', "I'll take the chair. I have been horizontal all day.") && seenLine('narrator', "Bajonka's eyes narrow.") && cards.some((c) => c.type === 'caption' && c.text === 'NEXT: BATTLE OF THE BANDS'), cards.filter((c) => c.type === 'caption'));

    // ==== the end-of-chapter save =============================================================================
    const end = await ev(() => JSON.parse(localStorage.getItem('smfos.save.1')));
    levels.end = (end.party.find((m) => m.id === 'lucky') || {}).level;
    const endWorn = (id) => ((end.party.find((m) => m.id === id) || { equip: {} }).equip || {}).wear;
    check('END the save on page 1: chapter 3, ch3Complete, in the apartment', end.chapter === 3 && end.flags.ch3Complete === true && end.map === 'apartment', { chapter: end.chapter, map: end.map });
    check('END the band is four: Sticky in, Warner out', end.party.map((m) => m.id).join(',') === 'lucky,phoenix,diego,sticky', end.party.map((m) => m.id));
    check('END the bag: Little Guy, the waiver, the business card and the Rent Receipt; no briefcase, no sack, no warning', ['little_guy', 'contractor_waiver', 'trunk_fund_card', 'rent_receipt'].every((id) => end.inventory.some((e) => e.id === id)) && !['the_briefcase', 'raw_cosmic_potatoes', 'eviction_warning'].some((id) => end.inventory.some((e) => e.id === id)), end.inventory.map((e) => e.id));
    check('END the tag reads RENT DUE: 30 DAYS', end.vars.deadlineLabel === 'RENT DUE' && end.vars.deadlineValue === '30 DAYS', { label: end.vars.deadlineLabel, value: end.vars.deadlineValue });
    check('END broke: four dollars at most', end.money <= 4, end.money);
    check('END SPLATTER; the word WHACK', end.flags.splatter === true && (end.words || []).includes('whack'), end.words);
    check('END Lucky out of the turtleneck; Phoenix and Diego still in theirs', endWorn('lucky') !== 'black_turtleneck' && endWorn('phoenix') === 'black_turtleneck' && endWorn('diego') === 'black_turtleneck', ['lucky', 'phoenix', 'diego'].map(endWorn));
    check('END Shannon is rescued, and lives here now', end.flags.shannonRescued === true && end.flags.domeDown === true && end.flags.rentPaid === true, end.flags);
    check('END one page called, none due', end.vars.bajonkaPages === 1 && !end.flags.bajonkaPageDue, { pages: end.vars.bajonkaPages, due: end.flags.bajonkaPageDue });
    check('END level 13', levels.end === 13 && end.party.every((m) => m.id === 'sticky' || m.level === 13), end.party.map((m) => [m.id, m.level]));
    check('END the crowd bank holds 140 to 180', end.vars.crowdBank >= 140 && end.vars.crowdBank <= 180, end.vars.crowdBank);
    check('END the lyric sheet: Lucky wrote a line at the quiet moment', !!end.vars.lyrics && end.vars.lyrics.ch3 === 0, end.vars.lyrics);
    check('END the Band Agreement: three pages, one for every save, one for the call', end.vars.contractPages === 3 + end.vars.saveCount + end.vars.bajonkaPages, { pages: end.vars.contractPages, saves: end.vars.saveCount, called: end.vars.bajonkaPages });
    {
      // Shannon and Pete are in the apartment on this save: the map's own conditions, read against it.
      const apt = JSON.parse(readFileSync(path.join(ROOT, 'src', 'data', 'maps', 'apartment.json'), 'utf8'));
      const inv = new Map(end.inventory.map((e) => [e.id, e.qty]));
      const ids = new Set(end.party.map((m) => m.id));
      const ctx = { flags: end.flags, vars: end.vars, money: end.money, chapter: end.chapter, map: end.map, party: { has: (id) => ids.has(id), size: ids.size }, inventory: { has: (id) => inv.has(id), count: (id) => inv.get(id) || 0 }, level: () => 0 };
      const here = (id) => { const e = apt.entities.find((x) => x.id === id); return !!e && (!e.condition || evaluateWith(e.condition, ctx)); };
      check('END Shannon and Pete are in the apartment', here('shannon') && here('pete'), { shannon: here('shannon'), pete: here('pete') });
    }
    check('END nobody says the word', seen.filter((l) => /\bjar\b/i.test(l.text)).length === 0, seen.filter((l) => /\bjar\b/i.test(l.text)));
    if (process.env.CH3_END_FIXTURE_OUT) { writeFileSync(process.env.CH3_END_FIXTURE_OUT, `${JSON.stringify(end, null, 2)}\n`); notes.push(`wrote ${process.env.CH3_END_FIXTURE_OUT}`); }
    void seenIndex;
    await sleep(100);
  } catch (err) {
    failures.push(err instanceof GameOverSignal ? `game over: ${err.where}` : `threw: ${err && err.stack ? err.stack : err}`);
    try { await d.shot('ch3_failure', { freeze: false }); } catch { /* the page may be gone */ }
  } finally {
    report.consoleErrors = game.consoleMessages.filter((m) => m.type === 'error').map((m) => m.text);
    for (const e of report.consoleErrors) failures.push(`console.error: ${e}`);
    for (const f of game.failures) failures.push(f);
    report.warnings = [...new Set(game.consoleMessages.filter((m) => m.type === 'warning').map((m) => m.text))].slice(0, 20);
    report.screenshots = d.screenshots;
    if (process.env.CH3_DUMP) writeFileSync(process.env.CH3_DUMP, JSON.stringify({ seen: d.seen, cards: d.cards, menus: d.menus, battleLog: d.battleLog }, null, 1));
    await game.close();
  }
  report.checks = checks.length;
  report.durationMs = Date.now() - startedAt;
  report.ok = failures.length === 0;
  process.stdout.write(`${JSON.stringify(report)}\n`);
  process.exit(report.ok ? 0 : 1);
}

main();
