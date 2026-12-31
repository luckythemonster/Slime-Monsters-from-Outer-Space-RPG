#!/usr/bin/env node
// Chapter 4, "Battle of the Bands": the honest playthrough (docs/chapters/CH04_DESIGN.md "Tests").
// From tests/fixtures/ch04_start.json (a real end-of-Chapter-3 save) through CONTINUE on the title screen, up the
// Strip, through the Scout's clipboard, PRINCESS BAJONKA VS. PETE played by hand, the grounds, the waiting room and
// the opening round on the Side Stage, to the midpoint save. Then part two: TWO WATERS and THE LOT, the judges,
// the final to the lyric, THE FINGER filled, the coupon, and the guitar case, to the end save and the title. Every step is a key press, every map is walked and
// every fight is fought. In the apartment the player is Bajonka: she waits for Shannon to look down before she
// crosses the doorway, the way a player who has been seen once does. Nothing is warped and no flag is set by hand.
//
//   node tests/chapter4.mjs                     (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   CH4_MID_FIXTURE_OUT=path node tests/chapter4.mjs   also writes the midpoint save
//   CH4_END_FIXTURE_OUT=path node tests/chapter4.mjs   also writes the end save (tests/fixtures/ch05_start.json)
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, openGame, makeDriver, mansionPlan, idleOnMap, menu, has, qty, party, member, ent, battleMenu, say, cap, sleep, GameOverSignal } from './lib/harness.mjs';

/** Runs in the page: where the solo sequence stands. */
function soloFn() {
  const s = window.__slime;
  const ex = s.explore ? s.explore() : null;
  const solo = ex && ex.solo ? ex.solo : null;
  const w = solo && solo.watchers[0] ? solo.watchers[0] : null;
  return {
    scene: s.scene(), map: s.state.map, flags: { ...s.state.flags }, vars: { ...s.state.vars },
    running: !!(ex && ex.runner && ex.runner.running),
    player: ex && ex.player ? { x: ex.player.tileX, y: ex.player.tileY, facing: ex.player.facing, moving: !!ex.player.moving, sheet: ex.player.sheet } : null,
    followers: ex ? (ex.followers || []).filter((f) => f.visible).length : 0,
    solo: solo ? solo.debug() : null,
    glance: w ? { state: w.state, left: Math.round(w.at - ex.time.now) } : null,
  };
}

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const levels = {};
  const report = { test: 'chapter4', ok: false, checks: 0, failures, levels, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter4' });
  const { log } = game;
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok });
    if (!ok) { failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`); log(`FAIL ${name} ${detail !== undefined ? JSON.stringify(detail) : ''}`); }
  };

  /** Part two takes both sidequests the first half left on the table. */
  let partTwo = false;
  /** Menus answered in order before any policy: `{ match: (labels) => bool, pick: number | 'cancel' | (labels) => number }`. */
  const uiPlan = [];
  const defaultPick = (labels, m) => {
    const l0 = labels[0] || '';
    if (uiPlan.length && uiPlan[0].match(labels)) {
      const { pick } = uiPlan.shift();
      return typeof pick === 'function' ? pick(labels) : pick;
    }
    if (partTwo && (l0 === 'Take a tab' || l0 === 'Sure')) return 0;
    if (l0 === 'Watch' || l0 === 'Pick it up' || l0 === 'Top it off' || l0 === 'Play') return 0;
    if (/^PAGE 1 /.test(l0) && m) return m.selected; // CONTINUE's page list: the cursor starts on the newest page
    const row = (re) => labels.findIndex((l) => re.test(l));
    if (l0 === 'New Game') return labels.indexOf('Continue');
    if (/^INITIAL HERE/.test(l0)) return row(/^PAGE 1/);
    if (l0 === 'Sign it') return 0;
    if (l0 === 'Take the stage') return 0;
    if (l0 === 'Take a tab') return 1; // THE LOT is off the critical path
    if (l0 === 'Sure') return 1; // so is TWO WATERS
    if (l0 === 'Put $5 in the box') return 1; // and the honor box
    if (l0 === 'BUY') return labels.indexOf('LEAVE');
    if (l0.startsWith('Learn ')) return 1;
    if (l0 === 'Keep asking') return 0; // all eight names
    notes.push(`menu with no policy: ${JSON.stringify(labels)}; picked 0`);
    return 0;
  };
  const insertUp = (p, sprite) => !!(p.ui && p.ui.top && p.ui.top.type === 'insert' && p.ui.top.state === 'open' && (!sprite || p.ui.top.sprite === sprite));
  const WANTS = [
    { name: 'ch4_01_card', when: (p) => !!(p.ui && p.ui.top && p.ui.top.type === 'card') && !p.snap.flags.ch04_signed },
    { name: 'ch4_02_strip', when: (p) => p.snap.map === 'ch04_strip' && say(p).who === 'narrator' && say(p).state === 'complete' && !p.snap.flags.ch04_signed },
    { name: 'ch4_03_phone', when: (p) => p.snap.map === 'ch04_strip' && insertUp(p, 'obj_phone'), delay: 150 },
    { name: 'ch4_04_hill', when: (p) => p.snap.map === 'ch04_strip' && idleOnMap(p) && !p.snap.flags.ch04_signed },
    { name: 'ch4_b1_scooters', when: (p) => battleMenu(p, 'ch04_scooters') },
    { name: 'ch4_05_scout', when: (p) => p.snap.map === 'ch04_strip' && say(p).who === 'scout' && say(p).state === 'complete' },
    { name: 'ch4_06_sign_it', when: (p) => !!menu(p) && menu(p).labels[0] === 'Sign it' },
    { name: 'ch4_07_linoleum', when: (p) => !!(p.ui && p.ui.top && p.ui.top.type === 'card') && p.snap.flags.ch04_signed === true },
    { name: 'ch4_08_good_boy', when: (p) => p.snap.map === 'ch04_apartment' && say(p).who === 'shannon' && say(p).state === 'complete' && !p.snap.flags.ch04_underTable },
    { name: 'ch4_13_kaboom', when: (p) => p.snap.map === 'ch04_apartment' && p.snap.flags.ch04_kaboom === true && say(p).who === 'narrator' && say(p).state === 'complete' },
    { name: 'ch4_14_gate', when: (p) => p.snap.map === 'ch04_grounds' && say(p).who === 'checker' && say(p).state === 'complete' },
    { name: 'ch4_15_grounds', when: (p) => p.snap.map === 'ch04_grounds' && idleOnMap(p) },
    { name: 'ch4_b2_checkers', when: (p) => battleMenu(p, 'ch04_checkers') },
    { name: 'ch4_16_hazard', when: (p) => p.snap.map === 'ch04_backstage' && say(p).who === 'alibi' && say(p).state === 'complete' && !p.snap.flags.metGreg },
    { name: 'ch4_17_greg', when: (p) => p.snap.map === 'ch04_backstage' && say(p).who === 'greg' && say(p).state === 'complete' },
    { name: 'ch4_18_backstage', when: (p) => p.snap.map === 'ch04_backstage' && idleOnMap(p) && p.snap.flags.metGreg === true },
    { name: 'ch4_19_board', when: (p) => p.snap.map === 'ch04_backstage' && insertUp(p, 'obj_bracket'), delay: 150 },
    { name: 'ch4_20_side_stage', when: (p) => p.snap.map === 'ch04_side_stage' && say(p).who === 'earl' && say(p).state === 'complete' && !p.snap.flags.ch04_roundOneStarted },
    { name: 'ch4_21_take_the_stage', when: (p) => !!menu(p) && menu(p).labels[0] === 'Take the stage' },
    { name: 'ch4_22_clean', when: (p) => p.snap.map === 'ch04_side_stage' && say(p).who === 'ppp' && say(p).state === 'complete' && !p.snap.flags.ch04_roundOne },
    { name: 'ch4_b3_bring_it_back', when: (p) => battleMenu(p, 'ch04_bring_it_back') },
    { name: 'ch4_23_four_of_them', when: (p) => p.snap.map === 'ch04_side_stage' && say(p).who === 'phoenix' && say(p).state === 'complete' && p.snap.flags.ch04_roundOne === true },
  ];
  // The opening round: Diego asks as soon as the question is on his TALK list. Until then the list has no such row,
  // the driver backs out, and he STRUMs. Everything else is the mansion's plan.
  const ch4Plan = (b) => {
    const me = b.party.find((c) => c.uid === b.actor);
    if (b.id === 'ch04_bring_it_back' && me && me.id === 'diego' && b.commands.some((c) => c.id === 'talk' && !c.disabled)) return { cmd: 'talk', entry: 'connected', target: 'ppp_man' };
    return mansionPlan(b);
  };
  const d = makeDriver(game, { defaultPick, makePlan: ch4Plan, wants: WANTS, notes });
  const { ev, drive, driveIdle, goTo, interact, fight, at, pos, seen, seenLine, cards, press } = d;

  // ---- Bajonka, by hand ---------------------------------------------------------------------------------------
  const sx = () => ev(soloFn);
  const toasts = () => ev(() => window.__toasts || []);
  /** The room is hers: no window, no script, no move playing. Dialogue on the way is read and dismissed. */
  const calm = async (label) => {
    const t0 = Date.now();
    while (Date.now() - t0 < 30_000) {
      await drive(label, (q) => q.scene === 'Explore' && !q.runner && !q.uiBusy && !q.moving && !q.transitioning, { timeout: 60_000 });
      const x = await sx();
      if (!x.solo || (!x.solo.busy && !x.solo.rolling && !x.running && !x.player.moving)) return x;
      await sleep(30);
    }
    throw new Error(`solo never settled: ${label}`);
  };
  /** A string of keys: U D L R trot (or turn, into something solid), c confirm, x cancel (ROLL). */
  const keys = async (str, label = str) => {
    const map = { U: 'up', D: 'down', L: 'left', R: 'right', c: 'confirm', x: 'cancel' };
    let x = null;
    for (const ch of str) { await press(map[ch]); x = await calm(`${label}: ${ch}`); }
    return x;
  };
  /** Wait until Shannon has just looked down: nothing she can see for the next `ms`. */
  const looksDown = async (ms, label) => {
    const t0 = Date.now();
    for (;;) {
      const x = await calm(`${label}: waiting for Shannon to look down`);
      if (!x.glance || (x.glance.state === 'idle' && x.glance.left > ms)) return x;
      if (Date.now() - t0 > 60_000) throw new Error(`${label}: Shannon never looked down (${JSON.stringify(x.glance)})`);
      await sleep(100);
    }
  };

  const fixture = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch04_start.json'), 'utf8'));

  try {
    // ==== boot: the end-of-Chapter-3 save is on page 1, and CONTINUE is how Chapter 4 starts ================
    await d.boot();
    await ev((save) => { localStorage.setItem('smfos.save.1', JSON.stringify(save)); }, fixture);
    let p = await d.boot();
    // A player who has read the tips: timed actions on the crash, and every dodge on the back of the beat. Unforced,
    // nothing presses for a dodge and the opening round's first chorus lands whole, sometimes on a band it can wipe.
    await ev(() => { window.__slime.beat = 'on'; window.__slime.dodge = 'all'; });
    await ev(() => {
      const ui = window.__slime.services.ui;
      window.__toasts = [];
      const orig = ui.toast.bind(ui);
      ui.toast = (text, ...rest) => { window.__toasts.push(String(text)); return orig(text, ...rest); };
    });
    // CH4_FROM_MID=1 (a debugging aid, not the proof): start part two from tests/fixtures/ch04_mid.json, backstage.
    const FROM_MID = !!process.env.CH4_FROM_MID;
    if (FROM_MID) {
      const midFix = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch04_mid.json'), 'utf8'));
      await ev(async (o) => { await window.__slime.loadSave(o); window.__slime.state.slot = 1; }, midFix);
      p = await driveIdle('from the midpoint fixture');
      notes.push('CH4_FROM_MID: part one skipped');
    } else {
    check('S0 title up with the Chapter 3 save on page 1', p.scene === 'Title' && (await ev(() => window.__slime.state.hasSave(1))) === true, p.scene);

    // ==== 1: twenty-nine days later ===========================================================================
    p = await driveIdle('CONTINUE -> ch04_start');
    check('1 CONTINUE runs ch04_start: chapter 4, on the Strip, ch4Started', p.snap.chapter === 4 && p.snap.map === 'ch04_strip' && p.snap.flags.ch4Started === true, { chapter: p.snap.chapter, map: p.snap.map });
    check('1 the card, then TWENTY-NINE DAYS LATER', cards.some((c) => c.type === 'card') && cards.some((c) => c.type === 'caption' && c.text === 'TWENTY-NINE DAYS LATER'), cards.filter((c) => c.type !== 'toast'));
    check('1 "A festival that ate a bazaar."', seenLine('narrator', 'South by South-Wasteland. A festival that ate a bazaar.') && seenLine('diego', 'We just have to find the loading dock, man.'), null);
    check('1 the phone: EVICTION IN 24 HOURS, and the tag says so', cards.some((c) => c.type === 'insert' && c.sprite === 'obj_phone' && c.lines.join(' ').includes('IN 24 HOURS')) && p.deadline === 'EVICTION: 24 HOURS', { deadline: p.deadline });
    check('1 Phoenix is MELTING out here, and the game says what that is', seenLine('phoenix', 'My brain thinks I am evaporating.') && (await toasts()).some((s) => /^MELTING\./.test(s)), await toasts());
    check('1 the band is four, healed, level 13, with four dollars', party(p.snap) === 'lucky,phoenix,diego,sticky' && member(p.snap, 'lucky').level === 13 && p.snap.money === fixture.money, { party: party(p.snap), money: p.snap.money });
    check('1 vars.ch04SaveBase is the page count the chapter started on', p.snap.vars.ch04SaveBase === fixture.vars.saveCount, { base: p.snap.vars.ch04SaveBase, saves: fixture.vars.saveCount });
    check('1 the band follows on the Strip', p.followers.map((f) => f.id).join(',') === 'phoenix,diego,sticky', p.followers);
    levels.start = member(p.snap, 'lucky').level;

    // ==== 2: the Strip ========================================================================================
    p = await interact(17, 11, 'the first sign');
    check('2 KEEP THE WASTELAND WEIRD (TM).', seenLine('narrator', 'KEEP THE WASTELAND WEIRD (TM).'), null);
    p = await fight('scooter_a2', 'cleared_ch04_scooters');
    check('2 the first switchback: the scooters are fought', p.snap.flags.cleared_ch04_scooters === true && d.battleLog.some((e) => e.id === 'ch04_scooters'), p.snap.flags);
    p = await fight('scooter_b2', 'cleared_ch04_scooters_ambassador');
    check('2 the second switchback', p.snap.flags.cleared_ch04_scooters_ambassador === true, p.snap.flags);
    check('2 the gate is shut', !ent(p, 'to_grounds') || p.snap.flags.ch04_kaboom !== true, null);

    // ==== 3: the Scout, and 4: Princess Bajonka vs. Pete ======================================================
    p = await goTo(43, 3, 'the hilltop', { until: (q) => q.runner || q.uiBusy });
    await drive('the Scout -> the save -> MEANWHILE -> the card -> the apartment', (q) => q.snap.map === 'ch04_apartment' && q.snap.flags.solo_ch04_apartment === true && !q.runner && !q.uiBusy && !q.transitioning, { timeout: 180_000 });
    let x = await calm('management');
    p = await d.probe();
    check('3 the Scout: un-optimized, the coupon, the Acoustic Embargo', seenLine('scout', 'You guys are fully un-optimized! I love it!') && seenLine('diego', "What's this clause about an 'Acoustic Embargo'?") && seenLine('scout', 'the Vanguard repossesses your organs!'), null);
    check('3 "Fine. We\'ll do it. Let\'s go sell out."', seenLine('lucky', "Fine. We'll do it. Let's go sell out.") && d.menus.some((m) => m.labels[0] === 'Sign it' && m.pick === 0), d.menus.slice(-3));
    check('3 signed: the gray wristband and the terms', p.snap.flags.ch04_signed === true && has(p.snap, 'bracket_wristband') && has(p.snap, 'embargo_terms'), p.snap.inventory);
    check('3 the save by the gate was initialed', p.snap.vars.saveCount === fixture.vars.saveCount + 1, { saves: p.snap.vars.saveCount });
    check('4 MEANWHILE, and the card', cards.some((c) => c.type === 'caption' && c.text === 'MEANWHILE') && cards.filter((c) => c.type === 'card').length >= 2, cards.filter((c) => c.type === 'card' || c.type === 'caption'));
    check('4 "Good boy, Pete." and the disrespect', seenLine('shannon', 'Good boy, Pete. You keep an eye on that wall.') && seenLine('narrator', 'The disrespect is palpable.'), null);
    check('4 she is alone on top of the cabinets, and the room is hers', x.map === 'ch04_apartment' && x.player.x === 12 && x.player.y === 1 && x.solo && x.solo.level === 'high' && x.followers === 0 && x.solo.objective === 'descend', { player: x.player, solo: x.solo });
    check('4 the tip names her three buttons', (await toasts()).includes('You are management. Arrows move, a tap turns. Confirm acts. Cancel rolls.'), null);

    // 1. Down the back of the cabinets.
    x = await keys('RRDc', 'DROP');
    check('4.1 DROP: she is behind the counter', x.player.x === 14 && x.player.y === 2 && x.solo.level === 'low' && x.flags.ch04_down === true && x.solo.objective === 'stash', { player: x.player, objective: x.solo.objective });
    // 2. The loose board. 3. The mine.
    x = await keys('DDDc', 'the board');
    check('4.2 the loose board: Vanguard ordnance, itemized', x.flags.ch04_stash === true && seenLine('narrator', 'A loose board. Under it, foam. In the foam, Vanguard ordnance, itemized.'), x.flags);
    x = await keys('c', 'the mine');
    check('4.3 FRONT TOWARD ENEMY: she has it in her teeth', x.flags.ch04_mineOut === true && x.solo.carry === 'mine' && seenLine('narrator', 'FRONT TOWARD ENEMY.'), { carry: x.solo.carry });
    await looksDown(2500, 'the mine');
    x = await keys('LLLLLc', 'the mine goes down');
    check('4.3 and she sets it down at the counter\'s end, facing the room', x.player.x === 9 && x.player.y === 4 && x.flags.ch04_mineSet === true && x.solo.carry === null, { player: x.player, carry: x.solo.carry });
    // 4. The splice, on three presses. 5. The toy.
    await looksDown(1500, 'to the middle of the floor');
    x = await keys('URR', 'to the middle of the floor');
    await looksDown(3500, 'the splice');
    x = await keys('ccc', 'the splice');
    check('4.4 spliced, on three presses', x.flags.ch04_spliced === true && x.solo.carry === 'toy' && seenLine('narrator', 'One detonator wire. One squeaky toy, neon pink, deeply chewed. Spliced.'), { carry: x.solo.carry, presses: x.solo.presses });
    await looksDown(1500, 'the toy');
    x = await keys('c', 'the toy');
    check('4.5 the toy is set where she stands', x.flags.ch04_toySet === true && x.vars.ch04_toyTile === 1 && x.solo.carry === null, { tile: x.vars.ch04_toyTile });
    // 6. The emitters.
    await looksDown(3000, 'the emitters');
    x = await keys('DLDc', 'the first jamb');
    check('4.6 one jamb', x.flags.ch04_emitterA === true && !x.flags.ch04_armed, x.flags);
    await looksDown(3000, 'the second jamb');
    x = await keys('RRRDc', 'the second jamb');
    check('4.6 and the other: armed', x.flags.ch04_armed === true && x.solo.objective === 'wait', { objective: x.solo.objective });
    check('4 nobody saw any of it', !x.vars.ch04_seen && !x.solo.log.includes('seen'), { seen: x.vars.ch04_seen, log: x.solo.log });
    // 7. Under the table, by ROLL.
    await looksDown(2500, 'the table');
    await press('left'); await calm('to the threshold: L');
    await press('left'); await calm('to the threshold: L');
    await press('down'); await calm('to the threshold: D');
    await press('cancel');
    p = await drive('friendly fire -> the Strip', (q) => q.snap.map === 'ch04_strip' && idleOnMap(q), { timeout: 180_000 });

    check('4.7 ROLL under the table starts it', p.snap.flags.ch04_underTable === true, p.snap.flags);
    check('5 "Hey Pete, you hungry? Let me grab"', seenLine('shannon', 'Hey Pete, you hungry? Let me grab'), null);
    check('5 SQUEAK. KABOOM.', p.snap.flags.ch04_kaboom === true, p.snap.flags);
    check('5 "Management does not lose. This is filed as PENDING."', seenLine('narrator', 'Management has never lost before.') && seenLine('narrator', 'Management does not lose. This is filed as PENDING.'), null);
    check('5 back on the Strip at the gate, the band whole, the room no longer hers', p.snap.map === 'ch04_strip' && at(p, 44, 3) && !p.snap.flags.solo_ch04_apartment && p.followers.map((f) => f.id).join(',') === 'phoenix,diego,sticky' && p.player.sheet !== 'bajonka', { pos: pos(p), sheet: p.player.sheet });
    check('5 the gate counts as rest', seenLine('narrator', 'The band has been standing at the gate the whole time. It counts as rest.') && p.snap.party.every((m) => m.hp > 0 && m.status.length === 0 || m.id === 'phoenix'), p.snap.party.map((m) => [m.id, m.hp]));
    check('5 she never said a word', seen.filter((l) => l.who === 'bajonka').length === 0, null);

    // ==== 5: the grounds ======================================================================================
    p = await goTo(47, 3, 'through the gate', { until: (q) => q.snap.map !== 'ch04_strip' });
    p = await driveIdle('the gate');
    check('6 the gate: "Talent. Unsigned."', p.snap.map === 'ch04_grounds' && seenLine('checker', 'Talent. Unsigned. Enjoy your access to the areas you have access to.') && seenLine('diego', 'Even the lanyards have lanyards.') && seenLine('sticky', 'CLANK.'), pos(p));
    check('6 21 HOURS, and tier 2 is announced', p.deadline === 'EVICTION: 21 HOURS' && (await toasts()).includes('Tier 2 is open on the PRACTICE page.'), { deadline: p.deadline });
    p = await interact(28, 10, 'hospitality');
    check('6 hospitality: one flat water per act, per day', seenLine('attendant', 'TALENT, UNSIGNED. One flat water per act, per day.') && qty(p.snap, 'water') === 1 && p.snap.flags.ch04_rationed === true, p.snap.inventory);
    p = await interact(28, 10, 'hospitality, again');
    check('6 "Per act."', seenLine('attendant', 'Per act.') && qty(p.snap, 'water') === 1, p.snap.inventory);
    p = await interact(10, 8, "Kurt's table");
    check('6 Kurt\'s table: "One size. It is a tarp."', seenLine('narrator', 'One size. It is a tarp.') && !p.snap.flags.ch04_tonnage, null);
    p = await fight('checkers', 'cleared_ch04_checkers');
    p = await fight('hype', 'cleared_ch04_hype');
    check('6 the two chokepoints are cleared', p.snap.flags.cleared_ch04_checkers === true && p.snap.flags.cleared_ch04_hype === true, p.snap.flags);
    p = await interact(31, 10, 'Bajonka, in the shade');
    check('6 the save point in the shade: TINKER, once', p.snap.flags.ch04_tinkered === true && member(p.snap, 'diego').equip.instrument === 'red_strat_tinkered_2' && !has(p.snap, 'red_strat_tinkered') && (await toasts()).includes('TINKER: the Red Strat reads ATK +11.'), member(p.snap, 'diego').equip);
    p = await goTo(18, 2, 'the backstage door', { until: (q) => q.snap.map !== 'ch04_grounds' });
    p = await driveIdle('the waiting room');

    // ==== 6: the waiting room =================================================================================
    check('7 the hazard', p.snap.map === 'ch04_backstage' && seenLine('alibi', 'I see the local biological hazard has arrived. Try not to track your slime onto the cable runs.'), pos(p));
    check('8 Greg: the root notes, the footage, the variables', seenLine('greg', "Hey. I'm Greg. I play the root notes. Good to see you guys made the bracket.") && seenLine('lucky', '...Thanks?') && seenLine('greg', 'The telepathic vegetable argument? Brilliant stagecraft. Very disruptive.') && seenLine('alibi', 'Stop socializing with the variables.'), null);
    check('8 "a nicer bass than mine", and nobody says what it does', seenLine('phoenix', "My brain thinks that's a nicer bass than mine.") && seen.filter((l) => /float|hover|levitat/i.test(l.text)).length === 0, null);
    check('8 friction', seenLine('alibi', "You aren't playing music. You're just generating friction.") && seenLine('lucky', "We'll see how the judges score the friction, Alibi."), null);
    check('8 metGreg, a water from Greg, 18 HOURS', p.snap.flags.metGreg === true && qty(p.snap, 'water') === 2 && p.deadline === 'EVICTION: 18 HOURS', { water: qty(p.snap, 'water'), deadline: p.deadline });
    check('8 Lucky is not magenta any more', p.player.sheet !== 'lucky_rage', p.player.sheet);
    p = await interact(10, 1, 'the bracket board');
    check('8 the board: the bye, the tonnage, the Fourth State, Dale Nixon', seenLine('narrator', "GREAT BIG THING CRAWLING ALL OVER ME: BYE (SPONSOR'S DISCRETION).") && seenLine('narrator', 'KURT BREEZESTEIN, DISQUALIFIED (EXCESSIVE TONNAGE).') && seenLine('narrator', 'THE FOURTH STATE, DISQUALIFIED (DETONATION).') && seenLine('narrator', 'THE ROOT CANALS, WITHDREW. BASS: DALE NIXON.') && !seenLine('narrator', 'DISQUALIFIED (SANITATION)') && has(p.snap, 'credit_ch04') && p.snap.flags.ch04_linerNotes === true && seenLine('phoenix', 'My brain thinks Dale Nixon would have stayed.'), p.snap.inventory);
    check('8 nobody in the band says anything about the Fourth State', seen.filter((l) => l.who !== 'narrator' && /fourth state/i.test(l.text)).length === 0, null);
    check('8 the wings are shut until the band has looked at the riser', !p.snap.flags.ch04_sawRig, null);
    p = await interact(16, 2, 'the dust cover');
    check('8 the cover: XXX-666, and the wings open', p.snap.flags.ch04_sawRig === true && seenLine('phoenix', 'My brain thinks we should not lift that.') && seenLine('narrator', 'A serial plate, where the cover rides up. XXX-666.'), null);
    p = await interact(20, 3, "Greg's rig");
    check('8 the rig is a clean amp, and that is all the game says', seenLine('narrator', 'A clean amp. Every knob at noon.'), null);
    levels.backstage = member(p.snap, 'lucky').level;

    // ==== 7: the Side Stage, 8: the opening round, 9: sanitation ==============================================
    p = await goTo(0, 7, 'the wings', { until: (q) => q.snap.map !== 'ch04_backstage' });
    p = await driveIdle('the Side Stage');
    check('9 the Side Stage: ponchos, two clean shirts, "Yep."', p.snap.map === 'ch04_side_stage' && seenLine('narrator', 'The front row has brought ponchos.') && seenLine('session_guitar', "The flyer said 'vocal jazz'.") && seenLine('session_drums', "The flyer said 'paid'.") && seenLine('earl', 'Yep.'), pos(p));
    await goTo(12, 6, 'the stage steps', { until: (q) => q.runner || q.uiBusy, eager: true });
    p = await drive('take the stage -> the opening round -> sanitation -> the save -> control backstage', (q) => q.scene === 'Explore' && q.snap.map === 'ch04_backstage' && q.snap.flags.ch04_midpoint === true && !q.runner && !q.uiBusy, { predFirst: true, timeout: 600_000 });
    check('10 the announcer, and why he is here', seenLine('announcer', 'Opening round. Side Stage. Judges, at your leisure.') && seenLine('ppp', 'Rock and roll got clean. Somebody has to bring poopoo and peepee back to rock and roll.') && seenLine('phoenix', 'My brain thinks nobody should ask a follow-up question.'), null);
    check('10 the opening round is played', d.battleLog.some((e) => e.id === 'ch04_bring_it_back'), null);
    const bring = d.battleLog.filter((e) => e.id === 'ch04_bring_it_back');
    check('10 he announces, in order, and the fight goes past the first chorus', seenLine('ppp', "Front row. You know what's coming.") && seenLine('ppp', 'Rows two and three. You are not safe either.') && bring.some((e) => e.round >= 4), null);
    check('10 Diego asks which greats', bring.some((e) => e.actor === 'diego' && e.cmd === 'talk' && e.entry === 'connected') && seenLine('diego', 'Which greats, man? Like, of days gone by. Who was into scat?') && seenLine('ppp', 'One of the greats.') && seenLine('phoenix', "My brain thinks he's technically correct and I hate it."), bring.filter((e) => e.actor === 'diego').slice(-3));
    const LIST = ['Ella Fitzgerald.', 'Louis Armstrong.', 'Cab Calloway.', 'John Lennon.', 'Scatman Crothers.', 'Scatman John.', 'Dave Matthews.', 'GG Allin.'];
    const said = seen.filter((l) => l.who === 'ppp' && LIST.includes(l.text)).map((l) => l.text);
    check('10 the list: eight names, in order, each once', said.join('|') === LIST.join('|'), said);
    check('10 Earl has the last word', seenLine('earl', "Yep, that's the list.") && seenLine('ppp', "They all are. 'Come Together.'"), null);
    check('10 it ended in one chorus', Math.max(...bring.map((e) => e.round)) <= 9, Math.max(...bring.map((e) => e.round)));
    check('11 sanitation: he leaves happy', seenLine('announcer', 'The judges thank the poopoopeepee man. The judges ask that the front row be checked.') && seenLine('ppp', "Thank you. You've been a beautiful audience. You were all in great danger."), null);
    check('11 "there were four of them"', seenLine('phoenix', 'My brain thinks there were four of them.') && seenLine('diego', 'They had a vibe of leaving, man. The whole time.'), null);
    check('11 the save hands back control backstage: part one no longer stops here', !cards.some((c) => c.type === 'caption' && c.text === 'TO BE CONTINUED'), cards.filter((c) => c.type === 'caption'));

    // ==== the midpoint save ===================================================================================
    const mid = await ev(() => JSON.parse(localStorage.getItem('smfos.save.1')));
    levels.mid = (mid.party.find((m) => m.id === 'lucky') || {}).level;
    check('MID the save on page 1: chapter 4, backstage, ch04_midpoint, not ch4Complete', mid.chapter === 4 && mid.map === 'ch04_backstage' && mid.flags.ch04_midpoint === true && mid.flags.ch04_roundOne === true && !mid.flags.ch4Complete, { chapter: mid.chapter, map: mid.map });
    check('MID the tag reads EVICTION: 14 HOURS', mid.vars.deadlineLabel === 'EVICTION' && mid.vars.deadlineValue === '14 HOURS', { label: mid.vars.deadlineLabel, value: mid.vars.deadlineValue });
    check('MID the list went all the way: depth 8, the sticker, and the crowd came back', mid.vars.ch04_listDepth === 8 && mid.inventory.some((e) => e.id === 'sticker_greats') && mid.vars.crowdBank - (fixture.vars.crowdBank || 0) === 46 + ((mid.vars.pit || {}).net || 0), { depth: mid.vars.ch04_listDepth, bank: mid.vars.crowdBank, was: fixture.vars.crowdBank });
    check('MID the fights paid: four chokepoints and the per diem', mid.money === fixture.money + 9 + 9 + 11 + 11 + 25, { money: mid.money, was: fixture.money });
    check('MID the band is four', mid.party.map((m) => m.id).join(',') === 'lucky,phoenix,diego,sticky', mid.party.map((m) => m.id));
    check('MID the bag: the wristband, the terms, the credit', ['bracket_wristband', 'embargo_terms', 'credit_ch04'].every((id) => mid.inventory.some((e) => e.id === id)), mid.inventory.map((e) => e.id));
    check('MID the room is not hers', !mid.flags.solo_ch04_apartment && mid.flags.ch04_kaboom === true, null);
    check('MID nobody says the word', seen.filter((l) => /\bjar\b/i.test(l.text)).length === 0, seen.filter((l) => /\bjar\b/i.test(l.text)));
    check('MID nobody named a real singer outside the list', seen.filter((l) => l.who !== 'ppp' && /\b(Iggy|Jagger|Elvis|Sinatra)\b/.test(l.text)).length === 0, null);
    if (process.env.CH4_MID_FIXTURE_OUT) { writeFileSync(process.env.CH4_MID_FIXTURE_OUT, `${JSON.stringify(mid, null, 2)}\n`); notes.push(`wrote ${process.env.CH4_MID_FIXTURE_OUT}`); }

    } // part one
    // ==== part two: the two sidequests ========================================================================
    partTwo = true;
    p = await interact(20, 5, 'Greg: TWO WATERS');
    check('P2 TWO WATERS: Greg asks, and the tab', p.snap.flags.ch04_watersTaken === true && has(p.snap, 'tab_two_waters') && seenLine('greg', "Hey, could I ask a thing? The rhythm section's dry. Hospitality rations by wristband, and mine says SIGNED, which gets sparkling. Sal can't do bubbles. Two flat waters. No rush."), p.snap.flags);
    p = await interact(20, 5, 'Greg: two flat waters');
    check('P2 TWO WATERS: two given, one sparkling back', p.snap.flags.ch04_watersDone === true && qty(p.snap, 'water') === 0 && has(p.snap, 'sparkling_water') && seenLine('greg', "Two. You're the best. Sal says thanks.") && seenLine('narrator', 'Salamander has not moved.'), { water: qty(p.snap, 'water'), inv: p.snap.inventory });
    p = await interact(10, 1, 'the board again: the flyer');
    check('P2 THE LOT: a tab from the flyer', p.snap.flags.ch04_lotTaken === true && has(p.snap, 'tab_the_lot') && seenLine('narrator', 'A flyer pinned to the frame, with tabs. NOT ON THE BRACKET? LOT C. AFTER DARK. BRING GAS.'), p.snap.flags);
    check('P2 the board has the wet paint now', seenLine('narrator', 'THE POOPOOPEEPEE MAN, DISQUALIFIED (SANITATION).') && seenLine('narrator', 'The paint is wet.'), null);
    p = await goTo(12, 13, 'out to the grounds', { until: (q) => q.snap.map !== 'ch04_backstage' });
    p = await driveIdle('the grounds');
    p = await goTo(0, 18, 'out to the Strip', { until: (q) => q.snap.map !== 'ch04_grounds' });
    p = await driveIdle('the Strip');
    const before = p.snap.money;
    uiPlan.push(
      { match: (l) => l[0] === 'BUY', pick: 0 },
      { match: (l) => l.some((x) => /^Gas Can/i.test(x)), pick: (l) => l.findIndex((x) => /^Gas Can/i.test(x)) },
      { match: (l) => /^x1/.test(l[0]), pick: 0 },
      { match: (l) => l.some((x) => /^Gas Can/i.test(x)), pick: 'cancel' },
      { match: (l) => l[0] === 'BUY', pick: (l) => l.indexOf('LEAVE') },
    );
    p = await interact(26, 6, 'the brisket truck: a gas can');
    p = await driveIdle('after the truck');
    check('P2 THE LOT: a gas can from the truck, six dollars', qty(p.snap, 'gas_can') === 1 && p.snap.money === before - 6, { money: p.snap.money, before, inv: p.snap.inventory, plan: uiPlan.length });
    uiPlan.length = 0;
    p = await goTo(47, 2, 'back to the grounds', { until: (q) => q.snap.map !== 'ch04_strip' });
    p = await driveIdle('the grounds again');
    p = await goTo(17, 23, 'down to Lot C', { until: (q) => q.snap.map !== 'ch04_grounds' });
    p = await driveIdle('Lot C');
    check('P2 Lot C: a flatbed and a sky, again', p.snap.map === 'ch04_lot' && seenLine('narrator', 'The bands that missed the bracket. A flatbed and a sky, again.'), pos(p));
    p = await interact(18, 6, 'the generator: top it off');
    check('P2 the generator, topped off', p.snap.flags.ch04_lotGassed === true && qty(p.snap, 'gas_can') === 0, p.snap.flags);
    const bank0 = p.snap.vars.crowdBank || 0;
    await interact(14, 6, 'the tailgate', { settle: false });
    p = await drive('THE LOT', (q) => q.scene === 'Explore' && q.snap.map === 'ch04_lot' && q.snap.flags.ch04_lotDone === true && !q.runner && !q.uiBusy, { predFirst: false, timeout: 300_000 });
    check('P2 THE LOT is played and won before the fuel runs out', d.battleLog.some((e) => e.id === 'ch04_the_lot') && !p.snap.flags.ch04_lotFuelOut && seenLine('narrator', 'The generator coughs on the last chord and holds.') && seenLine('diego', 'Nobody scored that, man.'), p.snap.flags);
    check('P2 the lot pays: the sticker, the crowd, and no coupon', has(p.snap, 'sticker_lot_c') && (p.snap.vars.crowdBank || 0) - bank0 === 15 && !has(p.snap, 'rent_coupon'), { bank: p.snap.vars.crowdBank, bank0 });

    // ==== CS4-12: the judges ==================================================================================
    p = await goTo(14, 0, 'up to the grounds', { until: (q) => q.snap.map !== 'ch04_lot' });
    p = await driveIdle('the grounds, after the lot');
    p = await goTo(30, 2, 'the Main Stage door', { until: (q) => q.snap.map !== 'ch04_grounds' });
    p = await driveIdle('CS4-12 the Tall Guitarist');
    check('12 the Main Stage: the judges, and the one chair that matters', p.snap.map === 'ch04_main_stage' && p.snap.flags.ch04_sawJudges === true && seenLine('narrator', "The judges' table. One chair matters.") && seenLine('sponsor', 'The next two acts test very differently. One is optimal. One is... organic.'), pos(p));
    check('12 nobody names him', seen.filter((l) => /tall guitarist/i.test(l.text)).length === 0 && p.deadline === 'EVICTION: 9 HOURS', p.deadline);

    // ==== CS4-13 to CS4-16: the final =========================================================================
    p = await goTo(0, 9, 'back to the waiting room', { until: (q) => q.snap.map !== 'ch04_main_stage' });
    p = await driveIdle('backstage, before the final');
    await interact(20, 10, 'the monitor', { settle: false });
    p = await drive('the final: phase 1, the ruling, THE FINGER, the thumb, the night', (q) => q.scene === 'Explore' && q.snap.map === 'ch04_apartment' && q.snap.flags.ch04_home === true && !q.runner && !q.uiBusy, { predFirst: false, timeout: 900_000 });
    const gbt = d.battleLog.filter((e) => e.id === 'ch04_great_big_thing');
    const finger = d.battleLog.filter((e) => e.id === 'ch04_the_finger');
    check('13 the monitor, then "We\'re B."', seenLine('announcer', 'Final round. Head to head. Slime Monsters from Outer Space, stage B.') && seenLine('lucky', "We're B.") && seenLine('phoenix', 'My brain thinks we have always been B.'), null);
    check('13 phase 1 is played to the lyric, not to a KO', gbt.length > 0 && p.snap.flags.alibiBuzzed === true && seenLine('narrator', 'The lyrics are graphic, medical, and specific about one person at the judges\' table\'s former wife.'), { rounds: gbt.length ? Math.max(...gbt.map((e) => e.round)) : 0 });
    check('14 the ruling: alimony, tacky, boring, and Greg', seenLine('tall_guitarist', "Kid. I pay seventy thousand credits a month in alimony specifically so I don't have to think about that woman.") && seenLine('tall_guitarist', "It's tacky. And it's boring. Get your cables off my stage.") && seenLine('greg', "It's cool, man. We'll get 'em next time. Let's hit the merch table."), null);
    check('15 the load-in: Diego is sorry about the divorce', seenLine('diego', 'Hey man. Sorry about your divorce.'), null);
    check('15 the count-in', seenLine('lucky', 'One, two, three, four!') && seenLine('sticky', 'CLANK.'), null);
    check('15 THE FINGER is filled, not survived', finger.length > 0 && p.snap.flags.ch04_thumb === true, { rounds: finger.length ? Math.max(...finger.map((e) => e.round)) : 0 });
    check('16 the thumb: a mess, but loud', seenLine('tall_guitarist', "It's a mess. But it's loud, and they aren't singing about my ex-wife.") && seenLine('greg', 'Good set. 13/8 is a bold choice for this market.'), null);
    check('17 the warzone: did we leave a window open?', seenLine('diego', 'Huh. Did we leave a window open?'), null);
    check('18 the coupon is spent, the eviction cancelled, and it leaves four', p.snap.flags.evictionCancelled === true && !has(p.snap, 'rent_coupon') && p.snap.money === 4 && seenLine('narrator', 'It leaves four.') && seenLine('phoenix', "My brain thinks I'm going to sleep for a week."), { money: p.snap.money });
    check('18 the tag is gone', !p.deadline, p.deadline);

    // ==== CS4-19: the case ====================================================================================
    p = await interact(12, 13, 'the front door');
    check('18 the door: not tonight', seenLine('narrator', 'Not tonight.') && p.snap.map === 'ch04_apartment', pos(p));
    await interact(3, 7, 'the guitar case', { settle: false });
    p = await drive('CS4-19 the case -> the save -> the title', (q) => q.scene === 'Title', { predFirst: false, timeout: 300_000 });
    check('19 one option, and it is Pick it up', d.menus.some((m) => m.labels.join('|') === 'Pick it up'), d.menus.slice(-4).map((m) => m.labels));
    check('19 "Lucky...", then the contract', seenLine('phoenix', 'Lucky...') && seenLine('narrator', 'No drones at the window. No lock on the guitar. Only the contract.'), null);
    check('19 the captions: voucher, anomalies, day 1, END OF ARC 1', ['RENT VOUCHER: VALID.', 'ACOUSTIC ANOMALIES: 0.', 'DAY 1 / 30.', 'END OF ARC 1', 'NEXT: THE ACOUSTIC EMBARGO'].every((t) => cards.some((c) => c.type === 'caption' && c.text === t)), cards.filter((c) => c.type === 'caption').map((c) => c.text).slice(-6));

    // ==== the end save ========================================================================================
    const end = await ev(() => JSON.parse(localStorage.getItem('smfos.save.1')));
    levels.end = (end.party.find((m) => m.id === 'lucky') || {}).level;
    check('END the save: ch4Complete, embargo, four dollars, in the apartment', end.flags.ch4Complete === true && end.flags.embargo === true && end.money === 4 && end.map === 'ch04_apartment', { flags: { c: end.flags.ch4Complete, e: end.flags.embargo }, money: end.money, map: end.map });
    check('END the band is four, and nobody says the word', end.party.map((m) => m.id).join(',') === 'lucky,phoenix,diego,sticky' && seen.filter((l) => /\bjar\b/i.test(l.text)).length === 0, end.party.map((m) => m.id));
    check('END the word BZZZZT is the band\'s', Array.isArray(end.words) && end.words.includes('bzzzzt'), end.words);
    check('END the lot\'s sticker and both tabs are spent or kept, and TWO WATERS is done', end.flags.ch04_watersDone === true && end.flags.ch04_lotDone === true, null);
    check('END the tag reads EMBARGO: DAY 1 / 30', end.vars.deadlineLabel === 'EMBARGO' && end.vars.deadlineValue === 'DAY 1 / 30', { l: end.vars.deadlineLabel, v: end.vars.deadlineValue });
    check('END the lyric sheet: Lucky wrote a line at the quiet moment', !!end.vars.lyrics && end.vars.lyrics.ch4 === 0 && cards.some((c) => c.type === 'lyrics' && c.chapter === 4 && c.lines.join() === '0,1,2'), end.vars.lyrics);
    if (process.env.CH4_END_FIXTURE_OUT) { writeFileSync(process.env.CH4_END_FIXTURE_OUT, `${JSON.stringify(end, null, 2)}\n`); notes.push(`wrote ${process.env.CH4_END_FIXTURE_OUT}`); }

    await sleep(100);
  } catch (err) {
    failures.push(err instanceof GameOverSignal ? `game over: ${err.where}` : `threw: ${err && err.stack ? err.stack : err}`);
    try { await d.shot('ch4_failure', { freeze: false }); } catch { /* the page may be gone */ }
  } finally {
    report.consoleErrors = game.consoleMessages.filter((m) => m.type === 'error').map((m) => m.text);
    for (const e of report.consoleErrors) failures.push(`console.error: ${e}`);
    for (const f of game.failures) failures.push(f);
    report.warnings = [...new Set(game.consoleMessages.filter((m) => m.type === 'warning').map((m) => m.text))].slice(0, 20);
    report.screenshots = d.screenshots;
    if (process.env.CH4_DUMP) writeFileSync(process.env.CH4_DUMP, JSON.stringify({ seen: d.seen, cards: d.cards, menus: d.menus, battleLog: d.battleLog }, null, 1));
    await game.close();
  }
  report.checks = checks.length;
  report.durationMs = Date.now() - startedAt;
  report.ok = failures.length === 0;
  process.stdout.write(`${JSON.stringify(report)}\n`);
  process.exit(report.ok ? 0 : 1);
}

main();
