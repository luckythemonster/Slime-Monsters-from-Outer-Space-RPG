#!/usr/bin/env node
// Chapter 2, "Gig in the Potato Belt": the honest playthrough (docs/chapters/CH02_DESIGN.md "Tests").
// From tests/fixtures/ch02_start.json (a real end-of-Chapter-1 save) through CONTINUE on the title screen to the
// potato in the cup holder, the way a player goes: every step is a key press, every map is walked, the chokepoint
// fights are fought when the band walks into them, and the boss is played on the crash. Nothing is warped and no
// flag is set by hand. The only debug hooks used are the ones the spec names for a test: `__slime.beat = 'on'`
// (the timed riffs land) and `?fast=1` (which also parks the van by itself).
//
//   node tests/chapter2.mjs                     (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   CH2_SAVE_FIXTURE_OUT=path node tests/chapter2.mjs   also writes the end-of-chapter save (tests/fixtures/make.mjs)
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, openGame, makeDriver, ch2Plan, idleOnMap, menu, has, qty, party, member, ent, battleMenu, say, cap, sleep, GameOverSignal } from './lib/harness.mjs';

const MAX_RETRIES = 2;

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const levels = {};
  const report = { test: 'chapter2', ok: false, checks: 0, failures, levels, retries: 0, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter2' });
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
    if (l0 === 'Pay the toll') return 0;
    if (l0 === 'Clip it') return labels.indexOf("Don't");
    if (l0 === 'Yes' && labels[1] === 'No') return 1; // the two optional fights: not on the critical path
    if (l0 === 'Start the set') return 0;
    if (l0 === 'Slap it') return 0;
    if (l0 === 'BUY') return labels.indexOf('LEAVE');
    if (l0 === 'Let Bajonka park it') return 1;
    if (l0.startsWith('Learn ')) return 0;
    notes.push(`menu with no policy: ${JSON.stringify(labels)}; picked 0`);
    return 0;
  };
  const WANTS = [
    { name: 'ch2_01_next_morning', when: (p) => cap(p).text === 'THE NEXT MORNING' },
    { name: 'ch2_02_door_diego', when: (p) => p.snap.map === 'apartment' && say(p).who === 'diego' && say(p).state === 'complete' },
    { name: 'ch2_03_door_warner', when: (p) => p.snap.map === 'apartment' && say(p).who === 'warner' && say(p).state === 'complete' },
    { name: 'ch2_04_curb', when: (p) => p.snap.map === 'ch02_curb' && say(p).who === 'diego' && say(p).state === 'complete' },
    { name: 'ch2_05_title_card', when: (p) => !!(p.ui && p.ui.top && p.ui.top.type === 'card'), delay: 500 },
    { name: 'ch2_06_van_drive', when: (p) => p.snap.map === 'ch02_van' && say(p).who === 'lucky' && say(p).state === 'complete' },
    { name: 'ch2_07_lanes', when: (p) => p.snap.map === 'ch02_lanes' && idleOnMap(p) && p.player.x >= 6 },
    { name: 'ch2_08_the_name', when: (p) => say(p).portrait === 'lucky_rage' && p.snap.map === 'ch02_van' && say(p).state === 'complete' },
    { name: 'ch2_09_toll', when: (p) => p.snap.map === 'ch02_lanes' && say(p).who === 'toll' && say(p).state === 'complete' },
    { name: 'ch2_10_parking', when: (p) => p.scene === 'Parking', delay: 400 },
    { name: 'ch2_11_descent', when: (p) => p.snap.map === 'ch02_descent' && say(p).who === 'warner' && say(p).state === 'complete' },
    { name: 'ch2_12_humidity', when: (p) => p.snap.map === 'ch02_trench' && say(p).portrait === 'phoenix_melting' && say(p).state === 'complete' },
    { name: 'ch2_b1_welcome', when: (p) => battleMenu(p, 'ch02_welcome') },
    { name: 'ch2_b2_gnats', when: (p) => battleMenu(p, 'ch02_gnats') },
    { name: 'ch2_13_trench', when: (p) => p.snap.map === 'ch02_trench' && idleOnMap(p) && p.player.x >= 20 },
    { name: 'ch2_b3_seed_drills', when: (p) => battleMenu(p, 'ch02_seed_drills') },
    { name: 'ch2_14_ramp', when: (p) => p.snap.map === 'ch02_ramp' && idleOnMap(p) && p.player.y >= 10 },
    { name: 'ch2_b4_duster', when: (p) => battleMenu(p, 'ch02_duster') },
    { name: 'ch2_15_loadin', when: (p) => p.snap.map === 'ch02_barn' && say(p).who === 'farmer_weld' && say(p).state === 'complete' },
    { name: 'ch2_16_barn', when: (p) => p.snap.map === 'ch02_barn' && idleOnMap(p) && p.snap.flags.loadedIn === true },
    { name: 'ch2_17_khakis', when: (p) => p.snap.map === 'ch02_barn' && say(p).portrait === 'diego_panic' && say(p).state === 'complete' },
    { name: 'ch2_b5_the_set', when: (p) => battleMenu(p, 'ch02_monsters') },
    { name: 'ch2_18_positive_id', when: (p) => say(p).who === 'agent_a' && say(p).state === 'complete' },
    { name: 'ch2_b6_riot_solo', when: (p) => battleMenu(p, 'ch02_riot_solo') },
    { name: 'ch2_b6b_riot_rally', when: (p) => battleMenu(p, 'ch02_riot_solo') && p.battle.round >= 3 },
    { name: 'ch2_19_is_that_a_dog', when: (p) => p.snap.map === 'ch02_dock' && say(p).who === 'guard' && say(p).state === 'complete' },
    { name: 'ch2_20_load_out', when: (p) => p.snap.map === 'ch02_barn_breach' && idleOnMap(p) },
    { name: 'ch2_21_clipboard', when: (p) => !!menu(p) && menu(p).labels[0] === 'Slap it' },
    { name: 'ch2_22_phone', when: (p) => !!(p.ui && p.ui.top && p.ui.top.type === 'insert' && p.ui.top.sprite === 'obj_phone' && p.ui.top.state === 'open'), delay: 150 },
    { name: 'ch2_23_orbit', when: (p) => p.snap.map === 'ch02_van' && idleOnMap(p) && p.snap.flags.evictionWarned === true },
    { name: 'ch2_24_potato', when: (p) => !!(p.ui && p.ui.top && p.ui.top.type === 'insert' && p.ui.top.sprite === 'obj_potato_sharpie' && p.ui.top.box && p.ui.top.box.state === 'complete') },
    { name: 'ch2_25_title_end', when: (p) => p.scene === 'Title' && p.snap.flags.ch2Complete === true && !!menu(p) },
  ];
  const d = makeDriver(game, { defaultPick, makePlan: ch2Plan, wants: WANTS, notes });
  // PRACTICE: whenever the page is open, each member with a chop spends it on one node, by walking the cursor there.
  const LEARN = { lucky: { node: 'long_leg', row: 1, col: 2, slot: 0 }, phoenix: { node: 'tupperware', row: 1, col: 1, slot: 0 }, diego: { node: 'raw_potato', row: 1, col: 1, slot: 1 } };
  d.onPractice = (top, p) => {
    const need = Object.keys(LEARN).filter((id) => { const m = member(p.snap, id); return !!m && m.chops >= 1 && !(m.nodes || []).includes(LEARN[id].node); });
    if (!need.length) return 'cancel';
    const who = need.includes(top.member) ? top.member : need[0];
    if (top.member !== who) return top.row === -1 ? 'right' : 'up';
    const w = LEARN[who];
    if (top.row < w.row) return 'down';
    if (top.row > w.row) return 'up';
    if (top.col !== w.col || top.slot !== w.slot) return 'right';
    return 'confirm';
  };
  const { ev, press, drive, driveIdle, goTo, interact, fight, at, pos, seen, seenLine, seenIndex, cards, battleLog, uiPlan } = d;

  const fixture = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch02_start.json'), 'utf8'));

  try {
    // ==== boot: the end-of-Chapter-1 save is on page 1, and CONTINUE is how Chapter 2 starts ================
    await d.boot();
    await ev((save) => { localStorage.setItem('smfos.save.1', JSON.stringify(save)); }, fixture);
    let p = await d.boot();
    await ev(() => { window.__slime.beat = 'on'; });
    check('S0 title up with the Chapter 1 save on page 1', p.scene === 'Title' && (await ev(() => window.__slime.state.hasSave(1))) === true, p.scene);

    // ==== S1: the morning after ============================================================================
    p = await driveIdle('CONTINUE -> ch02_start');
    check('S1 CONTINUE runs ch02_start: chapter 2, in the apartment, ch2Started', p.snap.chapter === 2 && p.snap.map === 'apartment' && p.snap.flags.ch2Started === true, { chapter: p.snap.chapter, map: p.snap.map });
    check('S1 THE NEXT MORNING card, then Lucky corrects it', cards.some((c) => c.type === 'caption' && c.text === 'THE NEXT MORNING') && seenLine('lucky', "It's two in the afternoon.") && seenLine('phoenix', "My brain thinks that's morning for a band."), cards);
    check('S1 Phoenix remembers PLEAD (vars.quitResponse 1), once', seenLine('phoenix', 'you asked for one more show') && !seenLine('phoenix', 'weather event') && !seenLine('phoenix', 'yelled at a man'), seen.filter((l) => l.who === 'phoenix').map((l) => l.text));
    check('S1 the magenta lock lifts on "...I know."', seenLine('lucky', '...I know.') && p.snap.flags.luckyRageLocked === false && p.player.sheet === 'lucky', { locked: p.snap.flags.luckyRageLocked, sheet: p.player.sheet });
    check('S1 the band is healed and two people', party(p.snap) === 'lucky,phoenix' && member(p.snap, 'lucky').hp > 0 && p.snap.vars.crowdBank === 80, { party: party(p.snap), bank: p.snap.vars.crowdBank });
    levels.start = member(p.snap, 'lucky').level;
    await d.shot('ch2_01b_apartment');

    // The cupboard: two containers with lids that fit.
    p = await interact(11, 2, 'the cupboard');
    check('S1 the cupboard gives Tupperware x2', qty(p.snap, 'tupperware') === 2 && p.snap.flags.ch02_tupperwareTaken === true, p.snap.inventory);

    // ==== S2 / S3: both doors ==============================================================================
    p = await goTo(12, 12, 'to the door', { until: (q) => q.snap.flags.warnerJoined === true });
    check('S2 the door: a band is more than two people, then three knocks', seenLine('phoenix', 'My brain thinks a band is more than two people.'), null);
    check('S2 Diego: the mohawk line, verbatim', seenLine('diego', 'Man, I think this is yours? Also I play guitar. The vibes last night were heavy.'), null);
    check('S2 Diego joined at Lucky\'s level and XP, with the Mohawk in the bag', p.snap.flags.diegoJoined === true && member(p.snap, 'diego') && member(p.snap, 'diego').level === member(p.snap, 'lucky').level && member(p.snap, 'diego').xp === member(p.snap, 'lucky').xp && has(p.snap, 'the_mohawk'), member(p.snap, 'diego'));
    check('S2 "Can somebody fix his picture?" / "It\'s fixed on the inside."', seenIndex('lucky', 'Can somebody fix his picture?') >= 0 && seenIndex('diego', "It's fixed on the inside.") > seenIndex('lucky', 'Can somebody fix his picture?'), null);
    check('S3 Warner: the wave line, verbatim, and "until"', seenLine('warner', 'Is this the band from the... the wave? Sorry, I had midterms.') && seenLine('warner', 'Sure. Yes. Until finals.') && seenLine('narrator', "He said 'until.' Everyone heard it."), null);
    check('S3 party = lucky,phoenix,diego,warner; Warner sits at Lucky\'s level', party(p.snap) === 'lucky,phoenix,diego,warner' && p.snap.flags.warnerJoined === true, party(p.snap));
    check('S3 Bajonka is by the door; Diego is at the window, Warner at the posters', !!ent(p, 'bajonka_door') && !!ent(p, 'diego') && ent(p, 'diego').x === 6 && ent(p, 'diego').y === 2 && !!ent(p, 'warner') && ent(p, 'warner').x === 3, p.entities.filter((e) => ['bajonka_door', 'diego', 'warner'].includes(e.id)));
    p = await interact(6, 2, 'Diego at the window');
    check('S3 Diego on the billboard', seenLine('diego', "That billboard has never blinked, man."), null);

    // ==== S4: the curb =====================================================================================
    p = await goTo(12, 13, 'out the door');
    p = await driveIdle('the curb');
    check('S4 the curb: CS2-04 ran on entry', p.snap.map === 'ch02_curb' && seenLine('diego', 'Oh, nice. I painted that.') && seenLine('lucky', "It's a tour vehicle."), pos(p));
    check('S4 all three follow', p.followers.map((f) => f.id).join(',') === 'phoenix,diego,warner', p.followers);
    p = await interact(6, 9, 'the spiral');
    p = await interact(7, 9, 'the van door');
    p = await drive('title card -> the van -> the lanes', (q) => idleOnMap(q) && q.snap.map === 'ch02_lanes');
    check('S4 [Get in]: an autosave, the title card, the drive', p.snap.flags.vanBoarded === true && cards.some((c) => c.type === 'card') && seenLine('lucky', "Take the next orbital exit, Phoenix. And don't clip the toll booth, I don't want to know who Bajonka stole this van from."), cards);
    check('S4 Diego on the stars, verbatim', seenLine('diego', 'Man, the stars out here are heavy. Really makes you feel small, you know?'), null);
    check('S5 on Orbital Route 4 as the van, nobody following', p.player.sheet === 'van_map' && p.followers.length === 0 && at(p, 2, 8), { sheet: p.player.sheet, pos: pos(p) });
    check('S5 the drive plays the tape (band_spud_nothin)', p.music === 'band_spud_nothin', p.music);

    // ==== S5-S8: driving, the name, the toll, parking =======================================================
    p = await interact(4, 6, 'the route sign');
    check('S5 a sign: ORBITAL ROUTE 4', seenLine('narrator', 'ORBITAL ROUTE 4. SPEED LIMIT: ASPIRATIONAL.'), null);
    p = await goTo(33, 10, 'to the plaza', { until: (q) => q.snap.flags.tollPaid === true });
    check('S6 "We don\'t say his name." / "Cool. Cool cool cool."', p.snap.flags.nameSaid === true && seenLine('lucky', "We don't say his name.") && seenLine('warner', 'Cool. Cool cool cool.') && seenLine('warner', 'So, uh. Ryan'), null);
    const moneyBeforeToll = p.snap.money;
    p = await goTo(34, 10, 'the staffed lane', { until: (q) => q.snap.flags.tollPaid === true });
    check('S7 the toll: $6, the gate lifts', p.snap.flags.tollPaid === true && p.snap.money === Math.max(0, moneyBeforeToll - 6) && !ent(p, 'gate_staffed'), { before: moneyBeforeToll, money: p.snap.money });
    p = await goTo(50, 10, 'exit 4B', { until: (q) => q.snap.map !== 'ch02_lanes' });
    p = await drive('parking -> descent -> the trench', (q) => idleOnMap(q) && q.snap.map === 'ch02_trench');
    check('S8 the sun line, verbatim; the van is parked', seenLine('phoenix', 'My brain thinks if I have to manually parallel park this thing in zero gravity, I am going to walk into the sun.') && p.snap.flags.parked === true, p.snap.flags);
    check('S9 the descent: gentrified, SQUELCH, "Please don\'t make me drive back."', seenLine('warner', 'Wow. They really gentrified the farming sector. Real dystopian vibe.') && seenLine('phoenix', "We're here. Please don't make me drive back.") && p.snap.flags.landed === true && p.snap.words.includes('squelch'), p.snap.words);

    // ==== S10: humidity, and the first fight as four =========================================================
    check('S10 MELTING: the Tupperware line, verbatim; Phoenix walks in phoenix_melt', seenLine('phoenix', 'My brain thinks I am going to become a puddle. Put me in a Tupperware container.') && seenLine('lucky', 'Hold it together, Phoenix. We load in, we play fast, we get paid.') && p.snap.flags.melting === true && (p.followers.find((f) => f.id === 'phoenix') || {}).sheet === 'phoenix_melt', p.followers);
    p = await interact(7, 10, 'a valve');
    p = await goTo(10, 9, 'past the welcome committee');
    check('S10 THE WELCOME COMMITTEE: won, 75 XP, level 8', p.snap.flags.cleared_ch02_welcome === true && member(p.snap, 'lucky').level === 8 && p.snap.flags.beatTaught === true, { lvl: member(p.snap, 'lucky').level, flags: p.snap.flags.beatTaught });
    check('S10 the win sting: "Four, five, one." / "In four-four."', seenLine('lucky', 'Four, five, one. Every time we win.') && seenLine('diego', "It's a happy progression, man.") && seenLine('lucky', 'In four-four.'), null);
    check('S10 Phoenix was MELTING in the fight and a Tupperware was used', battleLog.some((b) => b.id === 'ch02_welcome' && b.actor === 'phoenix' && b.entry === 'tupperware'), battleLog.filter((b) => b.id === 'ch02_welcome').slice(0, 6));
    p = await fight('gnats', 'cleared_ch02_gnats');
    p = await fight('seed_drills', 'cleared_ch02_seed_drills');
    p = await goTo(29, 1, 'north through the trench');
    check('S10 the two chokepoint fights in the trench are cleared', p.snap.flags.cleared_ch02_gnats === true && p.snap.flags.cleared_ch02_seed_drills === true, p.snap.flags);
    check('S10 the honest road walks past the post: no tab, no combine, no sticker', !p.snap.flags.ch02_valetTaken && !p.snap.flags.ch02_valetDone && !has(p.snap, 'my_other_van_sticker'), { flags: p.snap.flags, inv: p.snap.inventory });
    p = await goTo(29, 0, 'onto the ramp');
    p = await driveIdle('the ramp');

    // ==== S11: the ramp =====================================================================================
    check('S11 the ramp: "Is she crew?" / "management"; Bajonka holds the snare', p.snap.map === 'ch02_ramp' && seenLine('warner', 'Is she, uh. Is she crew?') && seenLine('phoenix', 'My brain thinks she is management.') && !!ent(p, 'bajonka') && ent(p, 'bajonka').sheet === 'bajonka_snare', pos(p));
    p = await interact(4, 11, 'Bajonka on the landing');
    check('S11 a page initialed on the ramp', p.snap.vars.saveCount === fixture.vars.saveCount + 1, p.snap.vars.saveCount);
    p = await fight('duster', 'cleared_ch02_duster');
    p = await fight('sprinklers', 'cleared_ch02_sprinklers');
    p = await goTo(8, 27, 'down the ramp');
    check('S11 the ramp\'s two chokepoint fights are cleared; level 9', p.snap.flags.cleared_ch02_duster === true && p.snap.flags.cleared_ch02_sprinklers === true && member(p.snap, 'lucky').level === 9, { lvl: member(p.snap, 'lucky').level, flags: p.snap.flags });
    {
      const first = d.practiceSeen[0] || {};
      check('S11 the first chop opens PRACTICE once: Lucky\'s three branches, tier 1 open, tiers 2 to 4 locked', p.snap.flags.practiceSeen === true && first.member === 'lucky' && first.chops === 1 && (first.branches || []).join() === 'GUITAR,VOICE,SLIME' && (first.rows || []).join('|') === 'x x x|oo oo oo|ll ll ll|ll ll ll|l l l', first);
      check('S11 the page says what Long Leg does before it is bought', d.practiceSeen.some((x) => x.cell && x.cell.id === 'long_leg' && x.cell.state === 'open' && /Does not end the turn/.test(x.help.replace(/\n/g, ' '))), d.practiceSeen.filter((x) => x.cell && x.cell.id === 'long_leg').slice(0, 1));
      check('S11 the page asked before it took the chop: [Learn Long Leg] / [Not yet]', d.menus.some((x) => x.labels[0] === 'Learn Long Leg' && x.labels[1] === 'Not yet' && x.pick === 0), d.menus.filter((x) => /^Learn/.test(x.labels[0])));
      check('S11 one chop each, spent: Long Leg, Tupperware, Raw Potato', ['lucky', 'phoenix', 'diego'].every((id) => member(p.snap, id).chops === 0 && member(p.snap, id).nodes.join() === LEARN[id].node), ['lucky', 'phoenix', 'diego'].map((id) => [id, member(p.snap, id).chops, member(p.snap, id).nodes]));
      check('S11 SYNTH and TALK are closed columns', d.practiceSeen.some((x) => x.member === 'phoenix' && x.branches.join() === 'BASS,BRAIN,SYNTH' && x.rows.every((r) => r.split(' ')[2] === 'l')) && d.practiceSeen.some((x) => x.member === 'diego' && x.branches.join() === 'STRAT,VIBES,TALK'), null);
    }
    check('S11 Warner has no chops and no tree', member(p.snap, 'warner').chops === 0 && !d.practiceSeen.some((x) => x.member === 'warner'), member(p.snap, 'warner'));
    // The page is in the pause menu from here on, between Riffs and Equip.
    uiPlan.push({ match: (l) => l[0] === 'Items', pick: (l) => l.indexOf('Practice') }, { match: (l) => l[0] === 'Items', pick: 'cancel' });
    const pagesBefore = d.practiceSeen.length;
    await press('menu');
    p = await driveIdle('the pause menu: PRACTICE, and out');
    check('S11 the pause menu: Items, Riffs, Practice, Equip, Status, Save, Options, Quit', d.menus.some((x) => x.labels.join() === 'Items,Riffs,Practice,Equip,Status,Save,Options,Quit'), d.menus.filter((x) => x.labels[0] === 'Items').map((x) => x.labels.join()));
    check('S11 PRACTICE opens from the pause menu and shows Long Leg learned', d.practiceSeen.length > pagesBefore && d.practiceSeen[pagesBefore].member === 'lucky' && d.practiceSeen[pagesBefore].chops === 0 && d.practiceSeen[pagesBefore].rows[1] === 'oo oo xo', d.practiceSeen[pagesBefore]);
    p = await interact(10, 27, 'the Promoter');
    check('S11 the Promoter at the door', seenLine('promoter', "Load-in's through there. Play like something's chasing you."), null);
    p = await goTo(8, 29, 'into the barn');
    p = await driveIdle('load-in');

    // ==== S12-S14: the barn ================================================================================
    check('S12 load-in: "Good vibes tonight, brothers." / "I am going to bite someone."', p.snap.map === 'ch02_barn' && p.snap.flags.loadedIn === true && seenLine('diego', 'Right on. Good vibes tonight, brothers.') && seenLine('farmer_weld', 'I am going to bite someone.'), pos(p));
    p = await interact(3, 3, 'the swap table');
    p = await interact(13, 3, 'the bar');
    check('S12 the bar is flavor: beer is two', seenLine('farmer_tap', 'Beer is two. It is made of what everything is made of.'), null);
    p = await goTo(20, 10, 'to the stage', { until: (q) => q.snap.flags.sawKhakis === true });
    check('S13 the khakis: audit a mosh pit / no visa / the sun', p.snap.flags.sawKhakis === true && seenLine('lucky', "Feds. 3 o'clock. They look like they're about to audit a mosh pit.") && seenLine('diego', "Man, I do not have an interstellar visa.") && seenLine('lucky', "Diego. If you send a cop a 'positive vibration,' I will personally launch you into the sun."), null);
    p = await interact(12, 12, 'the welder, after');
    check('S13 the welder hands over the POTATO BELT sticker', has(p.snap, 'potato_belt_sticker'), p.snap.inventory);
    levels.stage = member(p.snap, 'lucky').level;
    const bankBefore = p.snap.vars.crowdBank;
    p = await goTo(21, 10, 'the stage steps', { until: (q) => q.snap.map !== 'ch02_barn' || q.snap.flags.riotWon === true });
    p = await drive('the set -> positive ID -> the Riot Solo -> the dock -> load out', (q) => idleOnMap(q) && q.snap.map === 'ch02_barn_breach');

    // ==== S14-S18 ===========================================================================================
    check('S14 "This one\'s called Monsters!", and Warner counts it in', seenLine('lucky', "We are the Slime Monsters From Outer Space! This one's called Monsters!") && seenLine('warner', 'One! Two! Three! Four!'), seen.filter((l) => l.who === 'warner').map((l) => l.text).slice(-3));
    check('S14 the set banked the crowd: 40 to 60 on top of 80', p.snap.flags.setPlayed === true && p.snap.vars.crowdBank >= bankBefore + 40 && p.snap.vars.crowdBank <= bankBefore + 60 && p.snap.vars.crowdBank >= 120 && p.snap.vars.crowdBank <= 140, { before: bankBefore, bank: p.snap.vars.crowdBank, onBeat: p.snap.vars.setOnBeat });
    check('S15 positive ID: both lines, verbatim', seenLine('agent_a', "Command! Positive ID! It's the missing Vanguard biological asset! The pink slime!") && seenLine('agent_a', 'Sector 4 underground! Execute breach! EXECUTE BREACH!'), null);
    check('S16 the Riot Solo: Diego hid, Phoenix lost the one, both came back, in that order', seenLine('diego', 'Whoa. Bad vibes. No visa.') && seenLine('phoenix', 'My brain thinks we missed a time signature change.') && seenIndex('phoenix', "...Oh. It's in four.") >= 0 && seenIndex('diego', 'That was actually a really nice phrasing, man.') > seenIndex('phoenix', "...Oh. It's in four."), seen.filter((l) => l.map === 'ch02_barn').slice(-12).map((l) => `${l.who}: ${l.text}`));
    check('S16 won on the crash: riotWon, GUITAR SWING kept, a number', p.snap.flags.riotWon === true && p.snap.flags.guitarSwing === true && p.snap.vars.bestSwing > 100 && battleLog.some((b) => b.id === 'ch02_riot_solo' && b.entry === 'guitar_swing'), { best: p.snap.vars.bestSwing });
    check('S16 the boss cannot be bailed from', battleLog.filter((b) => b.id === 'ch02_riot_solo').every((b) => b.bail === true), null);
    levels.afterBoss = member(p.snap, 'lucky').level;
    check('S16 level 10 after the boss, and a second chop to spend', member(p.snap, 'lucky').level === 10 && member(p.snap, 'lucky').chops === 1 && member(p.snap, 'lucky').nodes.join() === 'long_leg', member(p.snap, 'lucky'));
    check('S17 "Hey... is that a dog?" then MEANWHILE, the wall, THUD', cards.some((c) => c.type === 'caption' && c.text === 'MEANWHILE') && seenLine('guard', 'Hey... is that a dog?') && p.snap.flags.dogAsked === true && p.snap.flags.bajonkaSummon === true, cards.filter((c) => c.type === 'caption'));
    check('S18 "Show\'s over! Load out!"; Diego crawls and Warner jogs', seenLine('lucky', "Show's over! Load out!") && (p.followers.find((f) => f.id === 'diego') || {}).sheet === 'diego_crawl' && (p.followers.find((f) => f.id === 'warner') || {}).sheet === 'warner_jog', p.followers);
    check('S18 Lucky pocketed the number', has(p.snap, 'damage_number') && seenLine('narrator', `A number is lying on the stage where it landed: ${p.snap.vars.bestSwing}.`), p.snap.inventory);
    p = await interact(13, 12, 'the clipboard in the pit');
    p = await goTo(29, 9, 'out the back', { until: (q) => q.snap.map !== 'ch02_barn_breach' });
    p = await driveIdle('the dock');

    // ==== S19: door money ===================================================================================
    check('S19 the dock: two legs in a trash can; the gaits are back to normal', p.snap.map === 'ch02_dock' && (p.followers.find((f) => f.id === 'diego') || {}).sheet === 'diego', p.followers);
    p = await interact(5, 6, 'the trash can');
    check('S19 the guard is filed', seenLine('narrator', 'A guard. Folded. He is breathing. He is filed.'), null);
    p = await goTo(9, 8, 'to the Promoter', { until: (q) => q.snap.flags.clipboardSlapped === true });
    check('S19 the Promoter: no door money, the Eclipse, section 4A, verbatim', seenLine('promoter', 'There is no door money. The gig was a stress test. And you passed.') && seenLine('promoter', 'sign section 4A to join the Vanguard Resistance Committee') && seenLine('lucky', 'A test?'), null);
    check('S19 "We did N." / "That\'s damage." / "It\'s a number."', seenLine('lucky', `We did ${p.snap.vars.bestSwing}.`) && seenLine('promoter', "That's damage.") && seenLine('lucky', "It's a number."), null);
    {
      const m = d.menus.find((x) => x.labels[0] === 'Slap it');
      check('S19 the clipboard: [Slap it] / [Read it], and it is slapped', !!m && m.labels[1] === 'Read it' && m.pick === 0 && p.snap.flags.clipboardSlapped === true, m);
    }
    check('S19 the book club line, verbatim, and the sack', seenLine('lucky', "I'm not joining your bureaucratic book club!") && seenLine('lucky', "I'm taking these as payment! Diego, get in! Phoenix, drive!") && has(p.snap, 'raw_cosmic_potatoes'), p.snap.inventory);
    p = await interact(10, 10, 'section 4A, face down');
    check('S19 the clipboard can be read only as an object', seenLine('narrator', 'Section 4A. Face down. It is already filed somewhere.'), null);
    const moneyAtDock = p.snap.money;
    p = await interact(13, 7, 'the van');
    p = await drive('orbit', (q) => idleOnMap(q) && q.snap.map === 'ch02_van' && q.snap.flags.evictionWarned === true);

    // ==== S20 / S21: orbit and the cup holder ================================================================
    check('S20 orbit: "The energy was very grounding."', seenLine('diego', 'Honestly, guys? Great first gig. The energy was very grounding.'), null);
    check('S20 the phone: FINAL NOTICE, then PARTIAL PAYMENT RECEIVED', cards.some((c) => c.type === 'insert' && c.sprite === 'obj_phone' && c.lines.join(' ').includes('FINAL NOTICE')) && cards.some((c) => c.type === 'insert' && c.sprite === 'obj_phone' && c.lines.join(' ').includes('PARTIAL PAYMENT RECEIVED')), cards.filter((c) => c.type === 'insert'));
    check('S20 the chapter ends broke: autopay took the money down to $4 or less', p.snap.money <= 4 && (moneyAtDock <= 4 ? p.snap.money === moneyAtDock : p.snap.money === 4), { dock: moneyAtDock, money: p.snap.money });
    check('S20 the eviction warning, the deadline tag, and merch', has(p.snap, 'eviction_warning') && p.deadline === 'EVICTION: PENDING' && seenLine('phoenix', 'My brain thinks we need to start selling merch.'), { deadline: p.deadline });
    check('S20 orbit plays ch02_broke_orbit', p.music === 'ch02_broke_orbit', p.music);
    p = await interact(8, 7, 'the sack');
    p = await interact(11, 4, 'the cup holder', { settle: false });
    p = await drive('the stinger -> the save -> the title', (q) => q.scene === 'Title' && !!menu(q), { predFirst: true });
    check('S21 the potato: "We are all slime."', seenLine('narrator', '"We are all slime."') && seenLine('narrator', 'A potato in the cup holder. Somebody has written on it in Sharpie.'), null);
    check('S21 NEXT: THE MERCH TABLE INCIDENT', cards.some((c) => c.type === 'caption' && c.text === 'NEXT: THE MERCH TABLE INCIDENT'), cards.filter((c) => c.type === 'caption'));

    // ==== the end state (docs/chapters/CH02_DESIGN.md "Tests") ===============================================
    const end = await ev(() => JSON.parse(localStorage.getItem('smfos.save.1')));
    levels.end = (end.party.find((m) => m.id === 'lucky') || {}).level;
    check('END the save on page 1: chapter 2, ch2Complete', end.chapter === 2 && end.flags.ch2Complete === true, { chapter: end.chapter });
    check('END the nodes learned are in the save', ['lucky', 'phoenix', 'diego'].every((id) => (end.party.find((m) => m.id === id).nodes || []).join() === LEARN[id].node), end.party.map((m) => [m.id, m.chops, m.nodes]));
    check('END Diego and Warner are in the band', end.party.map((m) => m.id).join(',') === 'lucky,phoenix,diego,warner', end.party.map((m) => m.id));
    check('END the potatoes and the eviction warning are in the bag', end.inventory.some((e) => e.id === 'raw_cosmic_potatoes') && end.inventory.some((e) => e.id === 'eviction_warning'), end.inventory.map((e) => e.id));
    check('END vars.crowdBank is between 120 and 140', end.vars.crowdBank >= 120 && end.vars.crowdBank <= 140, end.vars.crowdBank);
    check('END money is at most 4', end.money <= 4, end.money);
    check('END luckyRageLocked is false; the word SQUELCH is collected', end.flags.luckyRageLocked === false && end.words.includes('squelch'), end.words);
    check('END the Chapter 1 carry-overs rode along (Pothole Invoice, Tinny Ride Cymbal, quitResponse)', end.inventory.some((e) => e.id === 'pothole_invoice') && end.inventory.some((e) => e.id === 'tinny_ride_cymbal') && end.vars.quitResponse === 1, null);
    check('END the critical path: level 7 at the door, 9 at the stage, 10 at the stinger', levels.start === 7 && levels.stage === 9 && levels.end === 10, levels);
    check('END nothing about the other drummer was said but one cut-off line', seen.filter((l) => /Ryan/i.test(l.text)).length === 1 && seen.filter((l) => /\bjar\b/i.test(l.text)).length === 0, seen.filter((l) => /Ryan|\bjar\b/i.test(l.text)));
    if (process.env.CH2_SAVE_FIXTURE_OUT) { writeFileSync(process.env.CH2_SAVE_FIXTURE_OUT, `${JSON.stringify(end, null, 2)}\n`); notes.push(`wrote ${process.env.CH2_SAVE_FIXTURE_OUT}`); }

    // CONTINUE on the finished chapter starts Chapter 3: the next night, in the van (tests/chapter3.mjs goes on).
    p = await drive('CONTINUE -> ch03_start -> the van', (q) => q.snap.map === 'ch03_van' && idleOnMap(q));
    check('END CONTINUE on a finished Chapter 2 starts Chapter 3: THE NEXT NIGHT, in the van, chapter 3', p.snap.chapter === 3 && p.snap.flags.ch3Started === true && cards.some((c) => c.type === 'caption' && c.text === 'THE NEXT NIGHT'), { chapter: p.snap.chapter, captions: cards.filter((c) => c.type === 'caption').map((c) => c.text) });
    await sleep(100);
  } catch (err) {
    failures.push(err instanceof GameOverSignal ? `game over: ${err.where}` : `threw: ${err && err.stack ? err.stack : err}`);
    try { await d.shot('ch2_failure', { freeze: false }); } catch { /* the page may be gone */ }
  } finally {
    report.consoleErrors = game.consoleMessages.filter((m) => m.type === 'error').map((m) => m.text);
    for (const e of report.consoleErrors) failures.push(`console.error: ${e}`);
    for (const f of game.failures) failures.push(f);
    report.warnings = [...new Set(game.consoleMessages.filter((m) => m.type === 'warning').map((m) => m.text))].slice(0, 20);
    report.screenshots = d.screenshots;
    await game.close();
  }
  report.checks = checks.length;
  report.durationMs = Date.now() - startedAt;
  report.ok = failures.length === 0;
  process.stdout.write(`${JSON.stringify(report)}\n`);
  process.exit(report.ok ? 0 : 1);
}

main();
