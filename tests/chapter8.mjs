#!/usr/bin/env node
// Chapter 8, "The Golem's Grief", as far as it is built: the honest playthrough (docs/chapters/CH08_DESIGN.md "Tests").
// From tests/fixtures/ch08_start.json (a real end-of-Chapter-7 save) through CONTINUE on the title screen: the second
// newsreel, the shuttle, the core with Diego in front, the seven landmarks, the lots, the Model Home, the bowl, the duel,
// and Kurt standing up with the band on him. Every step is a key press and every map is walked. The first landmark is brought
// down by hand, on the chord; the rest are landed by `__slime.beat`.
//
//   node tests/chapter8.mjs                     (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   CH8_FROM=core|lots|bowl CH8_KEEP=dir        starts later, on the save a run with CH8_KEEP=dir left
//   CH8_TO=<any of them>                        stops there
//   CH8_DUMP=path                               also writes every line, card and battle decision
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, openGame, makeDriver, ch2Plan, gridEarFn, idleOnMap, has, member, ent, say, sleep, GameOverSignal } from './lib/harness.mjs';

/** In the duel everybody plays their part, unless somebody needs a hand. Everywhere else it is a fight. */
export function ch8Plan(b) {
  const base = ch2Plan(b);
  const me = b.party.find((c) => c.uid === b.actor);
  if (!me || base.cmd === 'item' || (base.cmd === 'riff' && ['positive_vibration', 'shared_aura'].includes(base.entry))) return base;
  const foe = b.enemies.filter((c) => c.present && !c.ko && c.hp > 0).sort((x, y) => x.hp - y.hp)[0];
  if (b.id === 'ch08_duel') return b.commands.some((c) => c.id === 'part' && !c.disabled) ? { cmd: 'part' } : { cmd: 'tune' };
  if (me.id === 'lucky' && foe && b.riffs.some((e) => e.id === 'terms' && !e.disabled)) return { cmd: 'riff', entry: 'terms', target: foe.uid };
  return base;
}

/** Kurt's chord on the map: where the bar is, and what the ground is doing. */
export const slowFn = () => { const s = window.__slime.explore().slow; return s ? s.debugState() : null; };

/** Face a landmark and bring it down by hand: hold as the arm comes up, let go as it lands. */
export async function byHand(d, { off = 0 } = {}) {
  let s = null;
  for (let i = 0; i < 400; i++) { s = await d.ev(slowFn); if (s && s.faced && s.inBar > 2300 && s.inBar < 2900) break; await sleep(15); }
  await d.ev((ms) => { window.__slime.hold('confirm', ms); }, Math.round(4000 - s.inBar + off));
  await sleep(4200 - s.inBar + Math.max(0, off));
  return (await d.ev(slowFn)).last;
}

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const levels = {};
  const report = { test: 'chapter8', ok: false, checks: 0, failures, levels, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter8' });
  const { log } = game;
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok });
    if (!ok) { failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`); log(`FAIL ${name} ${detail !== undefined ? JSON.stringify(detail) : ''}`); }
  };
  let letGo = false;
  let earTo = 'POST 13';
  const defaultPick = (labels, m) => {
    const l0 = labels[0] || '';
    if (/^(PAGE|DISC) \d /.test(l0) && m) return m.selected;
    if (l0 === 'New Game') return labels.indexOf('Continue');
    if (/^INITIAL HERE/.test(l0)) return labels.findIndex((l) => /^(PAGE 1|DISC 2)/.test(l));
    if (l0 === '[Set it down]') return letGo ? 1 : 0;
    if (l0 === 'Down to the shoulder' || l0 === 'Take a tab' || l0 === 'Go in' || l0 === 'Leave it' || l0 === 'Play' || l0 === 'Sleep' || l0 === 'Set the course' || l0 === 'POST 13') return 0;
    if (l0 === 'PLANET CALIFORNIA') return labels.indexOf(earTo);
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
    line('ch8_01_missing', 'lucky', "It's not missing"),
    line('ch8_02_of_note', 'lucky', 'Of note'),
    line('ch8_03_no_ground', 'phoenix', 'there was no ground'),
    { name: 'ch8_04_window', when: (p) => insertUp(p, 'obj_window_core') },
    line('ch8_05_not_steering', 'shannon', 'not steering'),
    line('ch8_06_home', 'diego', 'Home, man'),
    line('ch8_07_heavier', 'diego', "It's heavier"),
    line('ch8_08_which_way', 'lucky', 'Which way'),
    line('ch8_09_not_words', 'diego', 'not saying it in words'),
    { name: 'ch8_10_staking', when: (p) => fighting(p, 'ch08_staking') },
    line('ch8_11_removed', 'lucky', 'removed from that'),
    line('ch8_12_felt', 'diego', 'He felt that'),
    { name: 'ch8_13_open_house', when: (p) => fighting(p, 'ch08_open_house') },
    { name: 'ch8_14_frontage', when: (p) => fighting(p, 'ch08_frontage') },
    line('ch8_15_mind', 'lucky', "nobody'll mind"),
    { name: 'ch8_16_model_home', when: (p) => fighting(p, 'ch08_model_home') },
    { name: 'ch8_17_model_home_2', when: (p) => fighting(p, 'ch08_model_home', 2) },
    { name: 'ch8_18_brochure', when: (p) => insertUp(p, 'obj_brochure') },
    line('ch8_19_bowl', 'narrator', 'He does not look up'),
    line('ch8_20_pick_it_up', 'diego', 'trying to pick it up'),
    { name: 'ch8_21_duel_rest', when: (p) => fighting(p, 'ch08_duel') },
    { name: 'ch8_22_duel_2', when: (p) => fighting(p, 'ch08_duel', 2) },
    { name: 'ch8_23_duel_4', when: (p) => fighting(p, 'ch08_duel', 4) },
    line('ch8_24_he_said', 'kurt', 'GOD WANTED'),
    line('ch8_25_real_estate', 'diego', 'real estate'),
    line('ch8_26_bulletin', 'dad', 'retention bulletin'),
    { name: 'ch8_27_wanted', when: (p) => insertUp(p, 'obj_wanted') },
    line('ch8_28_stands', 'narrator', 'Kurt stands'),
    { name: 'ch8_29_hand', when: (p) => on(p, 'ch08_bowl') && idleOnMap(p) && F(p).ch08_hand },
    line('ch8_30_cords', 'narrator', 'four bungee cords'),
    line('ch8_31_goes_away', 'narrator', 'the ground goes away'),
    line('ch8_32_bend', 'narrator', 'stars bend'),
    line('ch8_33_airship', 'lucky', 'We have an airship'),
    line('ch8_34_couch', 'narrator', 'about a half step flat'),
    { name: 'ch8_35_sign', when: (p) => insertUp(p, 'obj_vfw_sign') },
    { name: 'ch8_36_mix_1', when: (p) => fighting(p, 'ch08_vfw_set') },
    { name: 'ch8_37_mix_2', when: (p) => fighting(p, 'ch08_vfw_set', 2) },
    line('ch8_38_check', 'david', 'Check'),
    { name: 'ch8_39_ham', when: (p) => insertUp(p, 'obj_ham') },
    { name: 'ch8_60_log', when: (p) => insertUp(p, 'obj_board_log') },
    line('ch8_61_adult', 'lucky', 'only adult'),
    { name: 'ch8_62_matchbook', when: (p) => insertUp(p, 'obj_matchbook') },
    line('ch8_63_executive', 'lucky', 'I know an executive'),
    { name: 'ch8_64_torn', when: (p) => insertUp(p, 'obj_torn_page') },
    line('ch8_65_neck', 'narrator', "looks at Kurt's neck"),
    { name: 'ch8_66_feed', when: (p) => insertUp(p, 'obj_feed') },
    line('ch8_67_closes', 'narrator', 'closes the feed'),
  ];
  const d = makeDriver(game, { defaultPick, makePlan: ch8Plan, wants: WANTS, notes });
  const { ev, probe, drive, driveIdle, goTo, pos, seenLine, seenIndex, cards, press } = d;
  const vars = () => ev(() => JSON.parse(JSON.stringify(window.__slime.state.vars)));
  const face = async (dir) => { await press(dir); await sleep(80); return driveIdle(`face ${dir}`); };
  const touch = async (id, label, { until = idleOnMap, timeout = 120000 } = {}) => {
    const q = await probe();
    const e = ent(q, id);
    if (!e) throw new Error(`${label}: no ${id} on ${q.snap.map}`);
    await d.interact(e.x, e.y, label, { settle: false });
    return drive(label, until, { timeout });
  };
  const leave = async (x, y, map, label) => {
    await goTo(x, y, label);
    const q = await driveIdle(label);
    if (q.snap.map !== map) throw new Error(`${label}: still on ${q.snap.map} at ${JSON.stringify(pos(q))}`);
    return q;
  };
  /** Everybody on the map who is drawn, by whose body it is: nobody is in two places. */
  const twice = () => ev(() => {
    const ex = window.__slime.explore(); const n = {};
    for (const e of new Set([...ex.entities.values(), ...ex.followers])) {
      const who = ['lucky', 'phoenix', 'diego', 'sticky', 'shannon'].find((b) => String(e.sheet).split('__')[0].split('_')[0] === b);
      if (who && e.active && e.visible) n[who] = (n[who] || 0) + 1;
    }
    return Object.entries(n).filter(([, c]) => c > 1).map(([w]) => w).join();
  });
  /** The dice are not seeded. A fight can leave somebody down, and a player would rest before the next one. */
  const rest = async (after) => {
    const down = await ev(() => { const s = window.__slime.state.party; const ids = s.members.filter((m) => m.hp <= 0).map((m) => m.id); s.healAll(); return ids; });
    if (down.length) notes.push(`${after}: ${down.join(', ')} went down and won anyway`);
  };
  /** Stand under a landmark, read it, and land it. */
  const land = async (id, x, y, gone = false) => {
    await goTo(x, y, `under ${id}`);
    await face('up');
    await press('confirm');
    await sleep(60);
    await driveIdle(`${id}, read`);
    letGo = gone;
    await ev(() => { window.__slime.beat = 'on'; });
    await press('confirm');
    const q = await drive(`${id}, down`, (r) => idleOnMap(r) && !!(r.snap.vars.ch08_set || {})[id], { timeout: 30000 });
    letGo = false;
    return q;
  };

  const fixture = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch08_start.json'), 'utf8'));
  const STAGES = ['start', 'core', 'lots', 'bowl', 'sky', 'course'];
  const FROM = process.env.CH8_FROM || 'start';
  const from = STAGES.indexOf(FROM);
  const to = process.env.CH8_TO ? STAGES.indexOf(process.env.CH8_TO) : STAGES.length;
  if (from < 0 || to < 0) throw new Error('CH8_FROM and CH8_TO name a stage');
  const plays = (name) => STAGES.indexOf(name) >= from && STAGES.indexOf(name) < to;
  const KEEP = process.env.CH8_KEEP;
  if (from > 0) {
    for (const k of Object.keys(fixture)) delete fixture[k];
    Object.assign(fixture, JSON.parse(readFileSync(path.join(KEEP || '.', `${FROM}.json`), 'utf8')));
  }
  /** The save as a stage opens, for a later run to start from. */
  const keep = async (name) => { if (KEEP) { await driveIdle(`keep ${name}`); writeFileSync(path.join(KEEP, `${name}.json`), JSON.stringify(await ev(() => window.__slime.state.toJSON()))); } };
  try {
    // ==== boot: the end of Chapter 7 is on page 1 =============================================================
    await d.boot();
    await ev((save) => { localStorage.setItem('smfos.save.1', JSON.stringify(save)); }, fixture);
    let p = await d.boot();
    await ev(gridEarFn, [1, 1, 1, 1, 1]);
    check('0 title up with the save', p.scene === 'Title', p.scene);
    let v = null;
    if (plays('start')) {
      // ==== the newsreel, and the shuttle ======================================================================
      p = await drive('the newsreel and the heading', (q) => on(q, 'ch08_shuttle') && idleOnMap(q) && F(q).ch08_strat === true, { timeout: 180000 });
      check('1 the second newsreel', seenLine('lucky', "It's not missing. It's everywhere.") && seenLine('lucky', 'Of note.') && seenLine('lucky', 'That was on the ground.') && seenLine('phoenix', 'My brain thinks there was no ground.'));
      check('1 nobody is steering', seenIndex('shannon', "We're not steering.") < seenIndex('diego', "It's him. He's got one chord and he's pulling.") && seenLine('phoenix', 'Pulling what?') && seenLine('diego', 'Home, man.'));
      check('1 the Strat is welded, Mark I', member(p.snap, 'diego').equip.instrument === 'red_strat_welded' && seenLine('diego', "...It's heavier."), member(p.snap, 'diego').equip);
      check('1 nobody is in two places', (await twice()) === '', await twice());
      await touch('bajonka', 'save at the galley', { until: (q) => idleOnMap(q) && q.snap.vars.saveCount > q.snap.vars.ch08SaveBase });
      await leave(9, 12, 'ch08_core', 'down the ramp');
    }
    if (from > 0) await driveIdle('on the map');
    if (plays('core')) {
      // ==== the core ===========================================================================================
      p = await drive('Diego in front', (q) => idleOnMap(q) && F(q).ch08_diegoLeads === true);
      if (from === 0) check('2 Diego walks in front', seenLine('lucky', 'Which way?') && seenLine('diego', "He's not saying it in words.") && p.player.sheet.startsWith('diego') && p.followers.some((f) => f.id === 'lucky') && !p.followers.some((f) => f.id === 'diego'), { sheet: p.player.sheet, followers: p.followers });
      check('2 nobody is in two places', (await twice()) === '', await twice());
      await keep('core');
      await goTo(23, 36, 'up the road');
      await press('up');
      p = await drive('the staking', (q) => idleOnMap(q) && F(q).cleared_ch08_staking === true, { timeout: 240000 });
      check('3 somebody is selling this', seenLine('phoenix', 'My brain thinks somebody is selling this.'));
      await rest('the staking');
      // The first landmark, by hand.
      await goTo(24, 31, 'under the platform');
      await face('up');
      await press('confirm');
      await sleep(60);
      p = await driveIdle('the platform, read');
      check('3 the tip says how', seenLine('narrator', 'HOLD as his arm comes up. LET GO when it lands.') && seenLine('lucky', 'We were removed from that.'));
      await sleep(400);
      await d.shot('ch8_40_platform', { freeze: true });
      let r = null;
      for (let tries = 0; tries < 8 && r !== 'on'; tries++) { r = await byHand(d); if (r !== 'on') notes.push(`the platform, try ${tries + 1}: ${r}`); await driveIdle('the platform'); }
      p = await drive('the platform is down', (q) => idleOnMap(q) && F(q).ch08_firstDown === true, { timeout: 30000 });
      check('3 the platform, by hand', r === 'on' && p.snap.vars.ch08_set.platform === 'down' && seenLine('diego', 'He felt that.'), r);
      await d.shot('ch8_41_down');
      p = await goTo(24, 25, 'over the platform');
      check('3 they walked on its roof', F(p).ch08_acrossOne === true && pos(p).y <= 26, pos(p));
      // The second gap: two down and one let go.
      await land('hard_luck', 12, 19);
      check('4 the tab', has((await probe()).snap, 'tab_put_it_back'));
      p = await land('city_sound', 36, 19, true);
      check('4 City Sound is let go', p.snap.vars.ch08_set.city_sound === 'gone');
      p = await land('extreme_noise', 24, 19);
      await d.shot('ch8_42_noise');
      await goTo(24, 14, 'over Extreme Noise');
      await press('up');
      p = await drive('the open house', (q) => idleOnMap(q) && F(q).cleared_ch08_open_house === true, { timeout: 240000 });
      await rest('the open house');
      await goTo(24, 10, 'north');
      await press('up');
      await sleep(700);
      await d.shot('ch8_43_garage');
      p = await drive('the garage', (q) => idleOnMap(q) && F(q).ch08_garage === true);
      check('5 nobody says anything about the garage', !d.seen.some((l) => /garage|ryan/i.test(l.text)));
      await land('zerkel_pit', 12, 8);
      await land('billboard', 36, 8, true);
      p = await land('apartment', 24, 8);
      v = await vars();
      check('5 seven, and every one is written down', Object.keys(v.ch08_set).length === 7 && v.ch08_down === 5 && v.ch08_gone === 2, { set: v.ch08_set, down: v.ch08_down, gone: v.ch08_gone });
      p = await goTo(24, 3, 'over the apartment building');
      check('5 he is close', F(p).ch08_acrossThree === true && seenLine('diego', "He's close."));
      await d.shot('ch8_44_hills');
      levels.core = member(p.snap, 'lucky').level;
      await leave(23, 0, 'ch08_lots', 'into the lots');
      await keep('lots');
    }
    if (plays('lots')) {
      // ==== the lots ===========================================================================================
      p = await touch('bird_sign', 'the bird', { until: (q) => idleOnMap(q) && F(q).ch08_bird === true });
      check('6 SOLD!', seenLine('blue_bird', 'SOLD!'));
      await goTo(13, 15, 'up the gravel');
      await press('up');
      p = await drive('the frontage', (q) => idleOnMap(q) && F(q).cleared_ch08_frontage === true, { timeout: 240000 });
      await rest('the frontage');
      await goTo(13, 11, 'to the house');
      await press('up');
      p = await drive('the Model Home', (q) => idleOnMap(q) && F(q).ch08_homeDown === true, { timeout: 300000 });
      check('7 nobody lives here', seenLine('phoenix', 'My brain thinks nobody lives here.') && seenLine('lucky', "Good. Then nobody'll mind.") && has(p.snap, 'brochure'));
      check('7 ANOTHER BEAUTIFUL PLANET', d.seen.some((l) => /ANOTHER BEAUTIFUL PLANET FROM THE VANGUARD/.test(l.text)) && d.seen.some((l) => /GOD SAID WE COULD/.test(l.text)), d.seen.slice(-6));
      await d.shot('ch8_45_after');
      const before = p.snap.vars.saveCount;
      p = await touch('bajonka', 'save at the mailbox', { until: (q) => idleOnMap(q) && q.snap.vars.saveCount > before });
      check('7 she is asleep', ent(p, 'bajonka').sheet === 'bajonka_sleep');
      levels.home = member(p.snap, 'lucky').level;
      await goTo(13, 1, 'around the house');
      await leave(13, 0, 'ch08_bowl', 'over the ridge');
      await keep('bowl');
    }
    if (plays('bowl')) {
      // ==== the duel, and the kneel ============================================================================
      await rest('the lots');
      await ev(() => { window.__slime.beat = 'on'; window.__slime.rest = 'rest'; });
      await goTo(12, 30, 'up to him');
      await press('up');
      p = await drive('the duel, to the hand', (q) => idleOnMap(q) && F(q).ch08_hand === true, { timeout: 420000 });
      check('8 now he is trying to pick it up', seenIndex('lucky', 'He dropped a planet on us.') < seenIndex('diego', "Now he's trying to pick it up.") && seenLine('diego', "Don't be louder than him, man. Be with him."));
      check('8 everybody played their part', d.battleLog.filter((l) => l.id === 'ch08_duel' && l.cmd === 'part').length >= 8, d.battleLog.filter((l) => l.id === 'ch08_duel').length);
      check('9 four words', d.seen.filter((l) => l.who === 'kurt').map((l) => l.text).join('|') === 'HE SAID. GOD WANTED.', d.seen.filter((l) => l.who === 'kurt'));
      check('9 God does not do real estate', seenIndex('kurt', 'HE SAID') < seenIndex('diego', "Man, God doesn't do real estate."));
      check('9 the bulletin', seenLine('dad', 'Laserstein is under arrest. I arrested him. He is comfortable.') && seenLine('dad', 'do not book them') && seenLine('lucky', 'He said my name right.') && seenLine('phoenix', 'quotation marks around arrest'));
      check('9 less than the hole', has(p.snap, 'wanted_poster') && has(p.snap, 'pothole_invoice') && seenLine('lucky', "We're worth less than the hole."));
      check('9 the retry is over', !p.snap.vars.resumeAt, p.snap.vars.resumeAt);
      check('10 Diego still leads', p.player.sheet.startsWith('diego'), p.player.sheet);
      await goTo(9, 28, 'the foot of the arm');
      await goTo(9, 24, 'up the rivets');
      await d.shot('ch8_46_climb');
      await goTo(9, 23, 'up the rivets');
      await press('up');
      p = await drive('all aboard, and up', (q) => on(q, 'ch08_sky') && idleOnMap(q) && F(q).ch08_airship === true, { timeout: 120000 });
      check('10 four cords', d.seen.some((l) => /four bungee cords/.test(l.text)) && seenLine('narrator', 'He stands up, and the ground goes away.'));
      check('10 Lucky leads again, and the band is broke', F(p).ch08_kneel === true && !p.snap.vars.leader && p.snap.money === 0, { leader: p.snap.vars.leader, money: p.snap.money });
      await keep('sky');
    }
    if (plays('sky')) {
      // ==== the airship, and the shoulder at night ==============================================================
      if (FROM !== 'sky') check('11 a grieving airship', seenIndex('lucky', 'We have an airship.') < seenIndex('diego', "He's not an airship, man. He's grieving.") && seenLine('lucky', "He's a grieving airship."));
      p = await probe();
      check('11 the player is him', p.player.sheet === 'kurt_map', p.player.sheet);
      await d.shot('ch8_50_sky');
      await goTo(14, 11, 'to open sky');
      await press('confirm');
      p = await drive('down to the shoulder, and the lyric', (q) => on(q, 'ch08_shoulder') && idleOnMap(q) && F(q).ch08_lyric === true, { timeout: 60000 });
      v = await vars();
      check('12 a line for Chapter 8', v.lyrics && v.lyrics.ch8 !== undefined, v.lyrics);
      check('12 nobody corrects him', seenLine('narrator', 'Nobody corrects him.'));
      check('12 nobody is in two places', (await twice()) === '', await twice());
      await d.shot('ch8_51_shoulder');
      p = await touch('cork', 'the corkboard', { until: (q) => idleOnMap(q) && has(q.snap, 'tab_vfw') });
      await touch('shannon_home', 'Shannon, before');
      // ==== the VFW ===========================================================================================
      p = await touch('ear', 'to Post 13', { until: (q) => idleOnMap(q) && on(q, 'ch08_sky') });
      await press('confirm');
      p = await drive('landed', (q) => on(q, 'ch08_vfw') && idleOnMap(q) && F(q).ch08_postSeen === true, { timeout: 60000 });
      check('13 TBD', seenIndex('lucky', "Who's playing?") < seenIndex('phoenix', "My brain thinks we're TBD."));
      await d.shot('ch8_52_vfw');
      await touch('bar_talk', 'Mike VI', { until: (q) => idleOnMap(q) && F(q).mike6 === true });
      await touch('tenth', 'the tenth regular', { until: (q) => idleOnMap(q) && F(q).cop8 === true });
      p = await touch('wall', 'the signed setlists', { until: (q) => idleOnMap(q) && has(q.snap, 'credit_ch08') });
      await touch('crate', 'the crate');
      p = await touch('merch', 'the merch table', { until: (q) => idleOnMap(q) && !!(q.snap.vars.merch || {}).ch8 });
      check('13 they pay in pull tabs', seenLine('narrator', 'They pay in pull tabs.') && p.snap.money === 0, p.snap.money);
      await touch('log', 'the log, shut');
      check('13 the log is shut before the set', !F(await probe()).ch08_boardLog);
      await goTo(16, 9, 'to the carpet');
      await press('right');
      p = await drive('the set', (q) => idleOnMap(q) && F(q).metDavid === true, { timeout: 300000 });
      check('14 Check.', seenIndex('david', 'Check.') < seenIndex('diego', 'You play, man?') && seenIndex('diego', 'You play, man?') < seenIndex('david', 'I do sound.'));
      check('14 David says two things', d.seen.filter((l) => l.who === 'david').map((l) => l.text).join('|') === 'Check.|I do sound.');
      check('14 a ham, and no money', has(p.snap, 'ham') && has(p.snap, 'sticker_vfw') && p.snap.money === 0, p.snap.money);
      await touch('case', 'the case');
      check('14 the dust', d.seen.some((l) => /The latches have dust on them/.test(l.text)));
      await touch('log', 'the log', { until: (q) => idleOnMap(q) && F(q).ch08_boardLog === true });
      await rest('the set');
      await leave(11, 17, 'ch08_sky', 'out the door');
      levels.vfw = member((await probe()).snap, 'lucky').level;
      await keep('course');
    }
    if (plays('course')) {
      // ==== Shannon, and the course ============================================================================
      await goTo(14, 11, 'to open sky');
      await press('confirm');
      await drive('back down', (q) => on(q, 'ch08_shoulder') && idleOnMap(q));
      p = await touch('couch', 'sleep', { until: (q) => idleOnMap(q) && F(q).ch08_shannonGone === true });
      check('15 I know what I said', seenIndex('lucky', "You're the only adult we have.") < seenIndex('shannon', "You need a drummer. Different problem.") && seenLine('shannon', 'I know what I said.'));
      check('15 the matchbook', has(p.snap, 'matchbook') && !ent(p, 'shannon_home') && !ent(p, 'bag_shannon'));
      await d.shot('ch8_53_morning');
      await touch('jaw', 'his jaw', { until: (q) => idleOnMap(q) && F(q).ch08_heardShannon === true });
      earTo = 'PLANET CALIFORNIA';
      await touch('ear', 'set a course', { until: (q) => q.scene === 'Title', timeout: 180000 });
      check('16 I know an executive', seenLine('lucky', 'I know an executive.') && d.seen.some((l) => /LATE FEE/.test(l.text)));
      check('16 the page, and nobody says who', seenLine('lucky', "It's missing a page.") && seenLine('narrator', "Phoenix looks at Kurt's neck."));
      check('16 the feed', d.seen.some((l) => /I quit because they suck/.test(l.text)) && seenLine('narrator', 'Phoenix closes the feed.'));
      const s = await ev(() => { for (const k of Object.keys(localStorage)) { try { const o = JSON.parse(localStorage.getItem(k)); if (o && o.flags && o.flags.ch8Complete) return o; } catch { /* not a save */ } } return null; });
      check('17 it is written down, and the band is broke', !!s && s.money === 0 && s.flags.ch08_lateFee === true && !s.vars.leader, s && { money: s.money, leader: s.vars.leader });
      if (s) { levels.end = s.party.find((m) => m.id === 'lucky').level; if (process.env.CH8_FIXTURE) writeFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch09_start.json'), `${JSON.stringify(s, null, 2)}\n`); }
    }
  } catch (err) {
    failures.push(err instanceof GameOverSignal ? `game over: ${err.where}` : `threw: ${err && err.stack ? err.stack : err}`);
    try { await d.shot(`ch8_failure_${FROM}`, { freeze: false }); } catch { /* the page may be gone */ }
  } finally {
    report.consoleErrors = game.consoleMessages.filter((m) => m.type === 'error').map((m) => m.text);
    for (const e of report.consoleErrors) failures.push(`console.error: ${e}`);
    for (const f of game.failures) failures.push(f);
    report.warnings = [...new Set(game.consoleMessages.filter((m) => m.type === 'warning').map((m) => m.text))].slice(0, 20);
    report.screenshots = d.screenshots;
    if (process.env.CH8_DUMP) writeFileSync(process.env.CH8_DUMP, JSON.stringify({ seen: d.seen, cards: d.cards, menus: d.menus, battleLog: d.battleLog }, null, 1));
    await game.close();
  }
  report.checks = checks.length;
  report.durationMs = Date.now() - startedAt;
  report.ok = failures.length === 0;
  process.stdout.write(`${JSON.stringify(report)}\n`);
  process.exit(report.ok ? 0 : 1);
}

// tests/chapter8_wrong.mjs borrows the plan; only a run of this file plays the chapter.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
