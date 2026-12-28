#!/usr/bin/env node
// Chapter 9, the wrong-path twin of tests/chapter9.mjs (docs/chapters/CH09_DESIGN.md "Tests"). Part one: the landing to the
// four bolts.
//
// (A) The glass with money, and the fight lost with the Executive on: CONTINUE, and it is on loan again. (B) The glass with
// nothing, a page saved and loaded with it on, the kiosk in the food court bailed on, and one try is one try. (C) No circuit,
// no tab, no food court, no window: straight from the lobby plan to the gate and out the other side. (D) Two short sets with
// no press in them. (E) Her house: every "Think about it", the porch lied to, the third basement lost and played again.
// (F) The ninth cop, and everything on the street that is not yet, or closed, or late.
//
// Unlike the honest run this suite is allowed to arrange things. A section starts from tests/fixtures/ch09_start.json with
// the flags of the place it needs. Inside a section every step is a key press.
//
//   node tests/chapter9_wrong.mjs               (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   CH9W_ONLY=A,C node tests/chapter9_wrong.mjs only those sections (by letter)
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, openGame, makeDriver, idleOnMap, ent, sleep, GameOverSignal } from './lib/harness.mjs';
import { ch9Plan, stageFn } from './chapter9.mjs';

const START = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch09_start.json'), 'utf8'));
const ONLY = process.env.CH9W_ONLY ? new Set(process.env.CH9W_ONLY.split(',').map((s) => s.trim())) : null;

const on = (...ids) => Object.fromEntries(ids.map((id) => [id, true]));
const STREET = on('ch9Started', 'ch09_opened', 'visited_ch09_boulevard', 'ch09_arrived', 'ch09_clipboard');
const MALL = { ...STREET, ...on('ch09_concourseWon', 'cleared_ch09_concourse', 'ch09_modelsSeen') };
const PLAN = { ...MALL, ...on('ch09_escalatorWon', 'cleared_ch09_escalator', 'ch09_protected') };
const CIRCUIT = { ...PLAN, ...on('ch09_house1', 'ch09_kid', 'ch09_house2', 'mike7', 'ch09_flyerSeen') };

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const sections = [];
  const report = { test: 'chapter9_wrong', ok: false, checks: 0, failures, sections, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter9_wrong' });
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
    notes.push(`menu with no policy: ${JSON.stringify(labels)}; picked 0`);
    return 0;
  };
  let planFn = ch9Plan;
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
      try { await d.shot(`ch9w_fail_${name.replace(/\W+/g, '_')}`, { freeze: false }); } catch { /* the page may be gone */ }
    }
    planFn = ch9Plan;
    sections.push({ name, ok: failures.length === before, checks: checks.length - made, ms: Date.now() - t0 });
    log(`${failures.length === before ? 'ok  ' : 'FAIL'} ${name} (${Date.now() - t0} ms)`);
  };

  /** Stand the band at a place in the chapter. It is written on page 1 too, for CONTINUE. */
  const setup = async (label, { map, x, y, facing = 'up', flags = {}, vars: v = {}, money = 0, scrap = 0 }) => {
    d.uiPlan.length = 0; answer = {};
    d.resetPlan();
    const o = { ...START, chapter: 9, map, x, y, facing, money, scrap, flags: { ...START.flags, ...flags }, vars: { ...START.vars, ...v } };
    await ev(async (obj) => {
      const s = window.__slime;
      s.seed = 9; s.beat = 'on';
      s.settings.set('timing', 'normal');
      await s.loadSave(obj);
      s.state.slot = 1; // these games are on page 1, the way a loaded one is
      s.state.party.healAll();
      localStorage.setItem('smfos.save.1', JSON.stringify(s.state.toJSON()));
    }, o);
    return driveIdle(`${label}: setup`);
  };
  const save = () => ev(() => localStorage.setItem('smfos.save.1', JSON.stringify(window.__slime.state.toJSON())));
  const wears = (p, id) => p.snap.party.find((m) => m.id === id).equip;
  const F = (p) => p.snap.flags;
  const inFight = (id) => (q) => !!(q.battle && q.battle.id === id && q.battle.menu && q.battle.menu.kind === 'command');
  /** The band at 1 HP, and nobody does anything about it. */
  const lose = async (label, id) => {
    planFn = () => ({ cmd: 'tune' });
    await drive(`${label}: in it`, inFight(id), { predFirst: true });
    await ev(() => { for (const c of window.__slime.services.battle.model.combatants) if (c.side === 'party') c.hp = 1; });
    await drive(`${label}: lost`, (q) => q.scene === 'GameOver', { predFirst: true, allowGameOver: true, timeout: 240_000 });
    planFn = ch9Plan;
  };

  try {
    await d.boot();

    await section('A the glass with money, and a loss', async () => {
      await setup('A', { map: 'ch09_mall', x: 30, y: 16, flags: MALL, money: 20, scrap: 30 });
      answer = { 'Try it': 0 };
      let p = await touch('case_executive', 'A the Executive', { until: (q) => idleOnMap(q) && q.snap.vars.ch09_out === 'executive' });
      check('A the deposit is all of the money and none of the SCRAP', p.snap.money === 0 && (await ev(() => window.__slime.state.scrap)) === 30, p.snap.money);
      const own = wears(p, 'lucky').instrument;
      await save();
      await goTo(19, 14, 'A to the escalator').catch(() => null);
      await press('up');
      await lose('A', 'ch09_escalator');
      p = await drive('A CONTINUE', (q) => q.scene === 'Explore' && idleOnMap(q) && q.snap.map === 'ch09_mall', { allowGameOver: true, predFirst: true, timeout: 90_000 });
      check('A the page has it on loan, and Lucky still owns their own', p.snap.vars.ch09_out === 'executive' && wears(p, 'lucky').instrument === own && !!ent(p, 'case_out_a'), { out: p.snap.vars.ch09_out, wears: wears(p, 'lucky') });
      await goTo(19, 14, 'A back to the escalator').catch(() => null);
      await press('up');
      await drive('A on again', inFight('ch09_escalator'), { predFirst: true });
      const st = await ev(stageFn);
      check('A and it is on in the fight', st.wears.lucky.instrument === 'executive', st.wears.lucky);
      p = await drive('A won', (q) => idleOnMap(q) && F(q).ch09_escalatorWon === true, { timeout: 300_000 });
      check('A it went back', wears(p, 'lucky').instrument === own && !p.snap.vars.ch09_out && !p.snap.vars.ch09_demo && F(p).ch09_tried === true && !!ent(p, 'case_executive'), p.snap.vars.ch09_out);
    });

    await section('B the glass with nothing', async () => {
      await setup('B', { map: 'ch09_mall', x: 36, y: 16, flags: MALL, money: 0, scrap: 9 });
      answer = { 'Lucky tries it': 3 };
      let n = seen.length;
      let p = await touch('case_cardigan', 'B leave it');
      check('B left', !p.snap.vars.ch09_out && since(n, 'narrator', 'cannot be knocked out'));
      answer = { 'Lucky tries it': 1 };
      n = seen.length;
      p = await touch('case_cardigan', 'B Phoenix tries it', { until: (q) => idleOnMap(q) && q.snap.vars.ch09_out === 'signature_cardigan' });
      check('B just take it', since(n, 'clerk9', 'Just take it. We can see you.') && (await ev(() => window.__slime.state.scrap)) === 9);
      n = seen.length;
      await touch('case_quiet', 'B one at a time');
      await touch('clerk', 'B the clerk');
      check('B one at a time', since(n, 'clerk9', 'One try. Per customer.') && since(n, 'clerk9', 'It suits you.'));
      await save();
      await d.boot();
      p = await drive('B CONTINUE', (q) => q.scene === 'Explore' && idleOnMap(q) && q.snap.map === 'ch09_mall', { timeout: 60_000 });
      check('B a loaded page remembers who has it', JSON.stringify(p.snap.vars.ch09_demo) === JSON.stringify({ item: 'signature_cardigan', who: 'phoenix' }), p.snap.vars.ch09_demo);
      // The kiosk in the food court, and out the side door.
      planFn = (b) => (b.commands.some((c) => c.id === 'bail' && !c.disabled) ? { cmd: 'bail' } : { cmd: 'tune' });
      // It wanders, so the fight can start on the way over. The page writes down the first fight it sees.
      await ev(() => {
        window.__worn = null;
        const t = setInterval(() => { const b = window.__slime.scene() === 'Battle' && window.__slime.services.battle; if (!b || !b.model) return; window.__worn = b.model.find('phoenix').equip.wear; clearInterval(t); }, 50);
      });
      const worn = () => ev(() => window.__worn);
      for (let i = 0; i < 12 && !(await worn()); i++) {
        const e = ent(await probe(), 'court_kiosk');
        if (!e) break;
        await interact(e.x, e.y, 'B the food court', { settle: false }).catch(() => null);
        await driveIdle('B the kiosk', { timeout: 240_000 });
      }
      check('B Phoenix has it on', (await worn()) === 'signature_cardigan', await worn());
      p = await drive('B out of the food court', (q) => idleOnMap(q), { timeout: 240_000 });
      check('B leaving a fight spends the try', !p.snap.vars.ch09_out && F(p).ch09_tried === true && !Object.values(wears(p, 'phoenix')).includes('signature_cardigan'), { out: p.snap.vars.ch09_out, wears: wears(p, 'phoenix') });
    });

    await section('C no circuit and no tab', async () => {
      await setup('C', { map: 'ch09_boulevard', x: 45, y: 19, facing: 'right', flags: PLAN });
      let n = seen.length;
      await goTo(46, 20, 'C to the gate');
      await goTo(47, 20, 'C through it').catch(() => null);
      let p = await drive('C the band stops', (q) => idleOnMap(q) && F(q).ch09_unitsIn === true);
      await goTo(1, 8, 'C back to the gate').catch(() => null);
      await press('left'); await sleep(300); await press('confirm'); await sleep(60);
      p = await driveIdle('C not yet');
      check('C the gate waits', p.snap.map === 'ch09_units' && since(n, 'narrator', 'The band is standing in it.'), p.snap.map);
      for (const id of ['phoenix', 'diego', 'sticky', 'bajonka', 'unit_9']) await touch(id, `C ${id}`);
      check('C nobody has anything to say', !seen.slice(n).some((l) => l.who && l.who !== 'narrator'), seen.slice(n).map((l) => l.who));
      await touch('unit_3', 'C UNIT 3', { until: (q) => idleOnMap(q) && F(q).ch09_unit3 === true });
      n = seen.length;
      await touch('unit_3', 'C UNIT 3 again');
      check('C it still says it', since(n, 'narrator', 'UNIT 3. NOW LEASING.'));
      await goTo(1, 8, 'C out');
      await press('left');
      await drive('C the bolts', (q) => q.scene === 'Title', { timeout: 120_000 });
      const s = await ev(() => { for (const k of Object.keys(localStorage)) { try { const o = JSON.parse(localStorage.getItem(k)); if (o && o.flags && o.flags.ch09_bolts) return o; } catch { /* not a save */ } } return null; });
      check('C the end of the half, with no circuit and nothing in the bag', !!s && !s.flags.ch09_house1 && !JSON.stringify(s.inventory).includes('tab_circuit') && s.money === 0, s && s.money);
      // The basements are still open on the other side of it.
      await setup('C after', { map: 'ch09_boulevard', x: 11, y: 21, flags: { ...PLAN, ...on('ch09_unitsIn', 'ch09_unit3', 'ch09_bolts') } });
      answer = { 'Go down': 0 };
      p = await touch('cellar_1', 'C late to the first', { until: (q) => idleOnMap(q) && q.snap.map === 'ch09_basement' });
      check('C the circuit waits', JSON.stringify(p.snap.inventory).includes('tab_circuit') && !!ent(p, 'house_kid'));
    });

    await section('D two sets with nobody counting', async () => {
      await setup('D', { map: 'ch09_boulevard', x: 11, y: 21, flags: PLAN });
      await ev(() => { window.__slime.settings.set('timing', 'tight'); });
      answer = { 'Go down': 0, Play: 0 };
      /** Up to a set, then hands off until it is over. */
      const idleSet = async (id, label, flag) => {
        const e = ent(await probe(), id);
        await interact(e.x, e.y, label, { settle: false });
        const q = await drive(`${label}: it starts`, (r) => !!(r.ui && r.ui.top && r.ui.top.type === 'shortset' && r.ui.top.state === 'open'), { predFirst: true });
        await press('confirm'); // long before the first cue: it is nothing
        await press('cancel'); // and there is no way out of it
        const open = (await probe()).ui.top.type === 'shortset' && (await probe()).ui.top.hits === 0;
        for (let i = 0; i < 400 && ((await probe()).ui.top || {}).type === 'shortset'; i++) await sleep(40);
        return { cue: q.ui.top.cue, open, p: await drive(`${label}: over`, (r) => idleOnMap(r) && F(r)[flag] === true) };
      };
      await touch('cellar_1', 'D down', { until: (q) => idleOnMap(q) && q.snap.map === 'ch09_basement' });
      let n = seen.length;
      let r = await idleSet('house_kid', 'D the first', 'ch09_house1');
      check('D no press, no harm', r.cue === 'heads' && r.open && r.p.snap.vars.ch09_set1 === 0 && since(n, 'narrator', 'Near enough. Everybody is in socks.'), r.p.snap.vars.ch09_set1);
      await goTo(8, 13, 'D up the stairs'); await driveIdle('D up');
      await touch('cellar_2', 'D down the second', { until: (q) => idleOnMap(q) && q.snap.map === 'ch09_basement' });
      n = seen.length;
      r = await idleSet('mike7', 'D the second', 'ch09_house2');
      check('D Mike does not mind either', r.cue === 'flash' && r.open && r.p.snap.vars.ch09_set2 === 0 && since(n, 'mike_vii', 'You could do another.') && F(r.p).mike7 === true, r.p.snap.vars.ch09_set2);
      await ev(() => { window.__slime.settings.set('timing', 'normal'); });
    });

    await section('E her house, and the porch lied to', async () => {
      await setup('E', { map: 'ch09_house', x: 13, y: 20, flags: CIRCUIT });
      const no = { "We'll go on first": 1, "Then everybody's headlining": 1, "That's us. All four.": 1, 'Tell them it will be': 2 };
      answer = no;
      let p = null;
      for (const mood of ['cool', 'sunny', 'business', 'scream']) p = await touch(`kool_${mood}`, `E ${mood}, not yet`);
      check('E nothing is settled by thinking about it', !p.snap.vars.ch09_kool && !F(p).ch09_kool_cool && !F(p).ch09_kool_scream && !F(p).ch09_porchLied, p.snap.vars.ch09_kool);
      answer = { "We'll go on first": 0, "Then everybody's headlining": 0, "That's us. All four.": 0, 'Tell them it will be': 0, 'Go down and play': 1 };
      for (const mood of ['scream', 'business', 'sunny', 'cool']) p = await touch(`kool_${mood}`, `E ${mood}`, { until: (q) => idleOnMap(q) && F(q)[`ch09_kool_${mood}`] === true });
      check('E in the other order it still opens', p.snap.vars.ch09_kool === 4 && F(p).ch09_porchLied === true);
      p = await touch('cellar', 'E not yet');
      check('E not yet', p.snap.map === 'ch09_house');
      await save();
      answer = { 'Go down and play': 0 };
      const e = ent(await probe(), 'cellar');
      await interact(e.x, e.y, 'E down', { settle: false });
      planFn = () => ({ cmd: 'tune' });
      p = await drive('E in it', inFight('ch09_four_headliners'), { predFirst: true });
      const porch = p.battle.enemies.find((x) => x.id === 'the_porch');
      check('E lied to, all of the porch comes', porch.hp === porch.maxHp, porch);
      await lose('E', 'ch09_four_headliners');
      answer = { 'Go down and play': 0 };
      p = await drive('E CONTINUE', (q) => q.scene === 'Explore' && idleOnMap(q) && ['ch09_house', 'ch09_basement'].includes(q.snap.map), { allowGameOver: true, predFirst: true, timeout: 90_000 });
      check('E back in her house, with everybody talked to', p.snap.map === 'ch09_house' && p.snap.vars.ch09_kool === 4 && !F(p).ch09_house3, p.snap.map);
      const c = ent(await probe(), 'cellar');
      await interact(c.x, c.y, 'E down again', { settle: false });
      p = await drive('E the set', (q) => idleOnMap(q) && F(q).ch09_house3 === true, { timeout: 420_000 });
      check('E eleven dollars', p.snap.money === 11, p.snap.money);
    });

    await section('F the ninth cop, and what is closed', async () => {
      await setup('F', { map: 'ch09_mall', x: 25, y: 16, flags: MALL });
      let n = seen.length;
      answer = { 'Leave it': 1 };
      let p = await touch('window', 'F say something', { until: (q) => idleOnMap(q) && F(q).ch09_copDown === true, timeout: 240_000 });
      check('F Regular.', since(n, 'cop_mannequin', 'Regular.') && F(p).cop9 === true && !!ent(p, 'window_after'));
      n = seen.length;
      await touch('window_after', 'F the lanyard');
      check('F the lanyard has a price', since(n, 'narrator', 'LANYARD: $40.'));
      await setup('F street', { map: 'ch09_boulevard', x: 26, y: 10, flags: STREET });
      n = seen.length;
      p = await touch('tower', 'F the Tower');
      check('F the Tower opens at five', p.snap.map === 'ch09_boulevard' && since(n, 'narrator', 'The doors open at five'));
      await setup('F late', { map: 'ch09_boulevard', x: 42, y: 11, flags: { ...PLAN, ...on('ch09_unitsIn', 'ch09_unit3', 'ch09_bolts') } });
      n = seen.length;
      await touch('gate_late', 'F the gate, after');
      await touch('look_work', 'F the frame');
      check('F the light is off, and the street goes through it', since(n, 'narrator', 'The light over it is off.') && since(n, 'narrator', 'the street through it'), seen.slice(n).map((l) => l.text));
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
