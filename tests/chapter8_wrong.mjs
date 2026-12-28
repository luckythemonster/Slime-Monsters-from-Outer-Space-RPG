#!/usr/bin/env node
// Chapter 8, the wrong-path twin of tests/chapter8.mjs (docs/chapters/CH08_DESIGN.md "Tests").
//
// (A) Every landmark missed or let go: early, late, and [Let it go], and then the long way round both gaps, through the two
// fights nobody has to have. (B) Back up the ramp, the completist, the shelf, and Diego still in front after a load. (C) The
// duel fought like a fight: Kurt broken, the card that says so, CONTINUE, a REST that is played, and the duel again the right
// way. (D) The band wiped instead: the plain game over, and CONTINUE on TIMING: AUTO. (E) A save that talked to Kurt in
// Chapter 6, hit nothing there, and carries his record. (F) The bowl has no way back, and a page saved where the chapter used to
// stop goes on into the sky. (G) Every "not yet" there is, the tenth regular, and the chapter ended without playing Post 13.
//
// Unlike the honest run this suite is allowed to arrange things. A section starts from tests/fixtures/ch08_start.json with
// the flags of the place it needs. Inside a section every step is a key press.
//
//   node tests/chapter8_wrong.mjs               (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   CH8W_ONLY=A,C node tests/chapter8_wrong.mjs only those sections (by letter)
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, openGame, makeDriver, ch2Plan, idleOnMap, ent, sleep, GameOverSignal } from './lib/harness.mjs';
import { ch8Plan, slowFn } from './chapter8.mjs';

const START = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch08_start.json'), 'utf8'));
const ONLY = process.env.CH8W_ONLY ? new Set(process.env.CH8W_ONLY.split(',').map((s) => s.trim())) : null;

const on = (...ids) => Object.fromEntries(ids.map((id) => [id, true]));
const HERE = on('ch8Started', 'visited_ch08_core', 'ch08_strat', 'ch08_landed', 'ch08_diegoLeads');
const ACROSS = { ...HERE, ...on('cleared_ch08_staking', 'ch08_saw_platform', 'ch08_firstDown', 'ch08_acrossOne', 'ch08_heavyTip') };
const RIDGE = { ...ACROSS, ...on('cleared_ch08_open_house', 'ch08_garage', 'ch08_acrossThree', 'cleared_ch08_frontage', 'ch08_homeDown') };

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const sections = [];
  const report = { test: 'chapter8_wrong', ok: false, checks: 0, failures, sections, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter8_wrong' });
  const { log } = game;
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok });
    if (!ok) { failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`); log(`FAIL ${name} ${detail !== undefined ? JSON.stringify(detail) : ''}`); }
  };
  let answer = {};
  const defaultPick = (labels, m) => {
    const l0 = labels[0] || '';
    if (answer[l0] !== undefined) return answer[l0];
    if (/^(PAGE|DISC) \d /.test(l0) && m) return m.selected;
    if (l0 === 'New Game') return labels.indexOf('Continue');
    if (/^INITIAL HERE/.test(l0)) return labels.findIndex((l) => /^(PAGE 1|DISC 2)/.test(l));
    if (l0 === '[Set it down]') return 0;
    notes.push(`menu with no policy: ${JSON.stringify(labels)}; picked 0`);
    return 0;
  };
  let planFn = ch8Plan;
  const d = makeDriver(game, { defaultPick, makePlan: (b) => planFn(b), wants: [], notes });
  const { ev, press, drive, driveIdle, goTo, interact, probe, seen } = d;
  const pos = (p) => ({ x: p.player.x, y: p.player.y });
  const since = (n, who, text) => seen.slice(n).some((l) => (!who || l.who === who) && l.text.includes(text));
  const vars = () => ev(() => JSON.parse(JSON.stringify(window.__slime.state.vars)));
  const say = (k, v) => ev(([a, b]) => { window.__slime[a] = b; }, [k, v]);
  const touch = async (id, label, opts = {}) => {
    const q = await probe();
    const e = ent(q, id);
    if (!e) throw new Error(`${label}: no ${id} on ${q.snap.map}`);
    await interact(e.x, e.y, label, { settle: false });
    return drive(label, opts.until || idleOnMap, { timeout: opts.timeout || 120_000 });
  };
  const section = async (name, fn) => {
    if (ONLY && !ONLY.has(name.split(' ')[0])) return;
    const t0 = Date.now();
    const before = failures.length;
    const made = checks.length;
    try { await fn(); } catch (err) {
      failures.push(`${name}: ${err instanceof GameOverSignal ? `game over: ${err.where}` : `threw: ${err && err.stack ? err.stack.split('\n').slice(0, 4).join(' | ') : err}`}`);
      try { await d.shot(`ch8w_fail_${name.replace(/\W+/g, '_')}`, { freeze: false }); } catch { /* the page may be gone */ }
    }
    planFn = ch8Plan;
    sections.push({ name, ok: failures.length === before, checks: checks.length - made, ms: Date.now() - t0 });
    log(`${failures.length === before ? 'ok  ' : 'FAIL'} ${name} (${Date.now() - t0} ms)`);
  };

  /** Stand the band at a place in the chapter, Diego in front. It is written on page 1 too, for CONTINUE. */
  const setup = async (label, { map, x, y, facing = 'up', flags = {}, vars: v = {}, items = [] }) => {
    d.uiPlan.length = 0; answer = {};
    d.resetPlan();
    const o = {
      ...START, chapter: 8, map, x, y, facing, flags: { ...START.flags, ...flags },
      vars: { ...START.vars, ch08SaveBase: START.vars.saveCount, leader: 'diego', ch08_down: 0, ch08_gone: 0, ...v },
      inventory: [...(START.inventory || []), ...items.map((id) => ({ id, qty: 1 }))],
    };
    await ev(async (obj) => {
      const s = window.__slime;
      s.seed = 8; s.beat = null; s.rest = null;
      s.settings.set('timing', 'normal');
      await s.loadSave(obj);
      s.state.slot = 1; // these games are on page 1, the way a loaded one is
      s.state.party.healAll();
      localStorage.setItem('smfos.save.1', JSON.stringify(s.state.toJSON()));
    }, o);
    return driveIdle(`${label}: setup`);
  };
  /** In front of a landmark, with its line read. */
  const under = async (id, x, y) => {
    await goTo(x, y, `under ${id}`);
    await press('up'); await sleep(80);
    await driveIdle(`${id}, faced`);
    await press('confirm'); await sleep(60);
    await driveIdle(`${id}, read`);
  };
  const slow = () => ev(slowFn);
  const FIRST = { platform: 'down' };
  /** The plain attack, every time: what you do in every other fight. */
  const loud = ch2Plan;

  try {
    await d.boot();

    await section('A everything let go, and the long way round', async () => {
      await setup('A', { map: 'ch08_core', x: 24, y: 25, flags: ACROSS, vars: { ch08_set: FIRST, ch08_down: 1 } });
      await under('extreme_noise', 24, 19);
      // Early: the button goes up while his arm is still coming.
      for (let i = 0; i < 400; i++) { const s = await slow(); if (s.inBar > 1900 && s.inBar < 2400) break; await sleep(15); }
      await ev(() => window.__slime.hold('confirm', 500));
      await sleep(700);
      let p = await driveIdle('A early');
      check('A early is early, and Diego says so once', (await slow()).last === 'early' && seen.some((l) => l.who === 'diego' && l.text === "He's not there yet, man.") && !(p.snap.vars.ch08_set || {}).extreme_noise, (await slow()).last);
      // Late: held through the chord and out the other side.
      for (let i = 0; i < 400; i++) { const s = await slow(); if (s.inBar > 2600 && s.inBar < 3000) break; await sleep(15); }
      await ev(() => window.__slime.hold('confirm', 2400));
      await sleep(2700);
      p = await driveIdle('A late');
      const s = await slow();
      check('A late is late, and it goes back up', s.last === 'late' && s.misses === 2 && s.up.some((v) => v.id === 'extreme_noise' && !v.busy && v.y < v.foot), s);
      // Landed, and let go. All three.
      answer = { '[Set it down]': 1 };
      await say('beat', 'on');
      await press('confirm');
      const gone = (id) => (q) => idleOnMap(q) && (q.snap.vars.ch08_set || {})[id] === 'gone';
      await drive('A let go', gone('extreme_noise'), { timeout: 30_000 });
      for (const [id, x] of [['hard_luck', 12], ['city_sound', 36]]) { await under(id, x, 19); await press('confirm'); await drive(`A ${id} let go`, gone(id), { timeout: 30_000 }); }
      const v = await vars();
      check('A three gone, one down, and the counts say so', v.ch08_gone === 3 && v.ch08_down === 1, v.ch08_set);
      await goTo(24, 19, 'A back to the hole');
      await press('up'); await sleep(300);
      p = await driveIdle('A no roof');
      check('A there is no roof to walk on', p.player.y === 19, p.player);
      p = await goTo(44, 16, 'A the long way round the second gap');
      check('A there is a strip of ground on the east side', p.player.x === 44 && p.player.y === 16, p.player);
      await goTo(44, 14, 'A up the edge');
      await press('up');
      p = await drive('A the open house', (q) => idleOnMap(q) && q.snap.flags.cleared_ch08_open_house === true, { timeout: 240_000 });
      check('A there is always a way round', p.player.y <= 13, p.player);
      await ev(() => window.__slime.state.party.healAll());
      // The third gap, with nothing over it touched.
      await goTo(3, 9, 'A west, past the garage');
      p = await goTo(3, 7, 'A the setback', { until: (q) => q.scene === 'Battle' || q.snap.flags.cleared_ch08_setback === true });
      await press('up');
      p = await drive('A the setback, moved', (q) => idleOnMap(q) && q.snap.flags.cleared_ch08_setback === true, { timeout: 240_000 });
      p = await goTo(24, 2, 'A round the third gap');
      check('A he is close, whatever you did', p.snap.flags.ch08_acrossThree === true && Object.keys(p.snap.vars.ch08_set).length === 4, p.snap.vars.ch08_set);
      await goTo(23, 0, 'A into the lots');
      p = await driveIdle('A the lots');
      check('A the lots open for nobody\'s help', p.snap.map === 'ch08_lots', p.snap.map);
    });

    await section('B back the way they came', async () => {
      await setup('B', { map: 'ch08_core', x: 23, y: 36, flags: { ...HERE, cleared_ch08_staking: true } });
      let n = seen.length;
      await touch('completist', 'B the neighbor');
      await touch('completist', 'B the neighbor again');
      await touch('one_shelf', 'B the shelf');
      check('B a repress, and hands off', since(n, 'completist', 'This is a repress.') && since(n, 'completist', "Don't touch the shelf.") && since(n, 'narrator', 'Alphabetical'));
      await goTo(23, 39, 'B up the ramp');
      let p = await driveIdle('B aboard');
      check('B Diego leads on the shuttle too', p.snap.map === 'ch08_shuttle' && p.player.sheet.startsWith('diego') && p.followers.filter((f) => f.id === 'diego').length === 0, { map: p.snap.map, sheet: p.player.sheet });
      await ev(async () => { const s = window.__slime; const o = JSON.parse(JSON.stringify(s.state.toJSON())); await s.loadSave(o); s.state.slot = 1; });
      p = await driveIdle('B loaded');
      check('B and after a load', p.player.sheet.startsWith('diego') && p.followers.some((f) => f.id === 'lucky'), p.followers);
      n = seen.length;
      await goTo(9, 12, 'B down again');
      p = await driveIdle('B the core again');
      check('B nobody has the same talk twice', p.snap.map === 'ch08_core' && !since(n, 'lucky', 'Which way?'), p.snap.map);
    });

    await section('C the duel, fought', async () => {
      await setup('C', { map: 'ch08_bowl', x: 12, y: 31, flags: RIDGE });
      planFn = loud;
      let n = seen.length;
      await goTo(12, 30, 'C up to him');
      await press('up');
      // Long enough to be told twice, and then his last few points: a riff-first band breaks him, and this is only sooner.
      await drive('C three rounds of it', (q) => q.battle && q.battle.id === 'ch08_duel' && q.battle.menu && q.battle.round >= 4, { predFirst: true, timeout: 180_000 });
      await ev(() => { const m = window.__slime.services.battle.model; m.find('kurt_grief').hp = 60; for (const c of m.party()) if (!c.ko) c.hp = c.maxHp; });
      let p = await drive('C louder than him', (q) => q.scene === 'GameOver', { predFirst: true, allowGameOver: true, timeout: 420_000 });
      const over = await ev(() => { const out = []; const walk = (o) => { if (o.text) out.push(o.text); if (o.list) o.list.forEach(walk); }; for (const s of window.__slime.game.scene.getScenes(true)) s.children.list.forEach(walk); return out.join(' ').replace(/\s+/g, ' '); });
      check('C winning is losing, and the card says why', /You beat the golem\. There was nothing left to stand on\./.test(over), { over: over.slice(0, 300), lost: (await vars()).ch08_lost, log: d.battleLog.slice(-8) });
      check('C they were told', since(n, 'phoenix', 'the ground did that') && since(n, 'diego', "We're standing on what you're hitting."));
      await d.shot('ch8w_broke', { freeze: false });
      // CONTINUE: straight back to the duel. Sticky plays through one REST, and then nobody does anything loud.
      n = seen.length;
      planFn = ch8Plan;
      await say('beat', 'on');
      await say('rest', 'press');
      p = await drive('C CONTINUE', (q) => q.battle && q.battle.id === 'ch08_duel' && q.battle.round >= 2, { predFirst: true, allowGameOver: true, timeout: 90_000 });
      check('C straight to the duel, without the walk', !since(n, 'narrator', 'He does not look up') && since(n, 'diego', "Don't be louder than him, man. Be with him."));
      check('C everybody is on their feet', p.battle.party.every((c) => c.hp > 0), p.battle.party.map((c) => c.hp));
      await say('rest', 'rest');
      p = await drive('C with him', (q) => idleOnMap(q) && q.snap.flags.ch08_hand === true, { timeout: 420_000 });
      check('C he puts his hand down', p.snap.flags.ch08_duelWon === true && !p.snap.vars.resumeAt && p.snap.vars.ch08_lost == null, p.snap.vars);
    });

    await section('D the band wiped', async () => {
      await setup('D', { map: 'ch08_bowl', x: 12, y: 31, flags: RIDGE });
      planFn = () => ({ cmd: 'tune' });
      await goTo(12, 30, 'D up to him');
      await press('up');
      // The dirge would get there by itself. This is only to get there sooner.
      await drive('D in it', (q) => q.battle && q.battle.id === 'ch08_duel' && q.battle.menu, { predFirst: true });
      await ev(() => { for (const c of window.__slime.services.battle.model.combatants) if (c.side === 'party') c.hp = 1; });
      await drive('D TUNE and nothing else', (q) => q.scene === 'GameOver', { predFirst: true, allowGameOver: true, timeout: 240_000 });
      const over = await ev(() => { const out = []; const walk = (o) => { if (o.text) out.push(o.text); if (o.list) o.list.forEach(walk); }; for (const s of window.__slime.game.scene.getScenes(true)) s.children.list.forEach(walk); return out.join(' ').replace(/\s+/g, ' '); });
      check('D nobody beat the golem', !/You beat the golem/.test(over), over.slice(0, 200));
      planFn = ch8Plan;
      await ev(() => { window.__slime.settings.set('timing', 'auto'); });
      const p = await drive('D CONTINUE, on AUTO', (q) => idleOnMap(q) && q.snap.flags.ch08_hand === true, { allowGameOver: true, timeout: 420_000 });
      check('D AUTO plays the duel through', p.snap.flags.ch08_duelWon === true && p.scene === 'Explore', p.scene);
      await ev(() => { window.__slime.settings.set('timing', 'normal'); });
    });

    await section('E somebody he knows', async () => {
      await setup('E', { map: 'ch08_bowl', x: 12, y: 31, flags: { ...RIDGE, ch06_talkedKurt: true }, vars: { ch06_dealt: 0 }, items: ['mystery_7inch'] });
      await say('beat', 'on'); await say('rest', 'rest');
      const n = seen.length;
      await goTo(12, 30, 'E up to him');
      await press('up');
      let full = null;
      await drive('E his bar', (q) => { const k = q.battle && q.battle.id === 'ch08_duel' && q.battle.menu && q.battle.enemies.find((e) => e.id === 'kurt_grief'); if (!k) return false; full = k.hp === k.maxHp; return true; }, { predFirst: true });
      check('E nothing was dealt, so nothing is missing', full === true && !since(n, 'diego', 'That part was us'), full);
      const p = await drive('E with him', (q) => idleOnMap(q) && q.snap.flags.ch08_hand === true, { timeout: 420_000 });
      const said = d.battleLog.length;
      check('E his record is in the bag', p.snap.flags.ch08_hasRecord === true && said > 0, p.snap.flags.ch08_hasRecord);
      check('E Diego does not introduce himself twice', !since(n, 'diego', "Hey, man. It's us.") && since(n, 'diego', 'We have your record, man.'), seen.slice(n).filter((l) => l.who === 'diego').map((l) => l.text));
    });

    await section('F no way back, and an old page', async () => {
      await setup('F', { map: 'ch08_bowl', x: 9, y: 28, flags: { ...RIDGE, ...on('ch08_duelWon', 'ch08_hand') } });
      let p = await goTo(12, 36, 'F back to the ridge');
      await press('down'); await sleep(400);
      p = await driveIdle('F the way back');
      check('F there is no going back to the lots', p.snap.map === 'ch08_bowl', p.snap.map);
      const n = seen.length;
      await goTo(9, 23, 'F up the rivets');
      await press('up');
      p = await drive('F all aboard', (q) => q.snap.map === 'ch08_sky' && idleOnMap(q), { timeout: 120_000 });
      check('F he stands up', since(n, 'narrator', 'the ground goes away') && since(n, 'lucky', 'We have an airship.') && !p.snap.vars.leader);
      // A page from before the rest of the chapter was built stopped here, and said where to go on from.
      const m = seen.length;
      await ev(() => { const o = JSON.parse(JSON.stringify(window.__slime.state.toJSON())); o.map = 'ch08_bowl'; o.x = 9; o.y = 23; delete o.flags.ch08_airship; o.vars.resumeAt = 'ch08_part_one'; localStorage.clear(); localStorage.setItem('smfos.save.1', JSON.stringify(o)); });
      await d.boot();
      p = await drive('F the old page', (q) => q.snap.map === 'ch08_sky' && idleOnMap(q) && q.snap.flags.ch08_airship === true, { timeout: 120_000 });
      check('F the old page goes on into the sky', !since(m, 'narrator', 'four bungee cords') && since(m, 'lucky', 'We have an airship.') && !p.snap.vars.resumeAt, p.snap.vars.resumeAt);
    });

    const UP = on('ch08_duelWon', 'ch08_hand', 'ch08_kneel', 'ch08_airship');
    await section('G nobody plays the VFW', async () => {
      await setup('G', { map: 'ch08_sky', x: 30, y: 11, facing: 'right', flags: { ...RIDGE, ...UP }, vars: { leader: null } });
      // California first: not tonight.
      let n = seen.length;
      let p = await touch('california', 'G California, too soon');
      check('G not tonight', p.snap.map === 'ch08_sky' && since(n, 'phoenix', 'Not tonight. Somebody has to sleep.'));
      await touch('sign_omaha', 'G the exit');
      await goTo(20, 11, 'G open sky');
      await press('confirm');
      p = await drive('G down', (q) => q.snap.map === 'ch08_shoulder' && idleOnMap(q) && q.snap.flags.ch08_lyric === true, { timeout: 60_000 });
      // Into Post 13 and out again, with the band standing on its hands.
      answer = { 'PLANET CALIFORNIA': 1 };
      await touch('ear', 'G the ear', { until: (q) => q.snap.map === 'ch08_sky' && idleOnMap(q) });
      answer = {};
      await press('confirm');
      await drive('G inside', (q) => q.snap.map === 'ch08_vfw' && idleOnMap(q), { timeout: 60_000 });
      n = seen.length;
      await goTo(16, 9, 'G to the carpet');
      await press('right');
      p = await driveIdle('G the carpet, before Mike');
      check('G nobody plays before Mike says so', since(n, 'narrator', 'two cables') && p.snap.flags.ch08_vfwPlayed !== true && pos(p).x === 16, pos(p));
      answer = { Play: 1 };
      await touch('bar_talk', 'G Mike', { until: (q) => idleOnMap(q) && q.snap.flags.mike6 === true });
      await goTo(16, 9, 'G to the carpet again');
      await press('right');
      p = await driveIdle('G not yet');
      check('G not yet is an answer', p.snap.flags.ch08_vfwPlayed !== true && pos(p).x === 16, pos(p));
      answer = { 'Leave it': 1 };
      p = await touch('tenth', 'G the tenth regular', { until: (q) => idleOnMap(q) && q.snap.flags.ch08_copDown === true, timeout: 240_000 });
      check('G What war?', since(n, 'lucky', 'What war?') && since(n, 'cop_regular', 'The regular one.') && !ent(p, 'tenth'));
      await goTo(11, 17, 'G out');
      await driveIdle('G out');
      await goTo(20, 11, 'G open sky again');
      answer = {};
      await press('confirm');
      await drive('G down again', (q) => q.snap.map === 'ch08_shoulder' && idleOnMap(q));
      answer = { Sleep: 1 };
      p = await touch('couch', 'G not yet');
      check('G she is still in the chair', !!ent(p, 'shannon_home') && p.snap.flags.ch08_shannonGone !== true);
      answer = {};
      await touch('couch', 'G sleep', { until: (q) => idleOnMap(q) && q.snap.flags.ch08_shannonGone === true });
      n = seen.length;
      answer = { 'Set the course': 1 };
      p = await touch('ear', 'G not yet');
      check('G it says what will be missed, and waits', since(n, 'narrator', 'Post 13 will not be on the way back.') && p.snap.flags.ch08_courseSet !== true);
      answer = {};
      await touch('ear', 'G go', { until: (q) => q.scene === 'Title', timeout: 180_000 });
      const s = await ev(() => { for (const k of Object.keys(localStorage)) { try { const o = JSON.parse(localStorage.getItem(k)); if (o && o.flags && o.flags.ch8Complete) return o; } catch { /* not a save */ } } return null; });
      check('G the chapter ends without it', !!s && !s.flags.metDavid && !s.flags.ch08_vfwPlayed && s.money === 0, s && s.money);
    });
  } catch (err) {
    failures.push(err instanceof GameOverSignal ? `game over: ${err.where}` : `threw: ${err && err.stack ? err.stack : err}`);
  } finally {
    report.consoleErrors = game.consoleMessages.filter((m) => m.type === 'error').map((m) => m.text);
    for (const e of report.consoleErrors) failures.push(`console.error: ${e}`);
    for (const f of game.failures) failures.push(f);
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
