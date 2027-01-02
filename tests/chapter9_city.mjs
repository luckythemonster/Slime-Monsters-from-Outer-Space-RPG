#!/usr/bin/env node
// Chapter 9, the lower level: the first mall, under the new one (docs/chapters/CH09_DESIGN.md "The lower level").
//
// (A) Down the stairs, up the escalator, and the other way about. (B) Everybody: every person and every thing on the five new
// maps, the street and the concourse is walked up to and talked to, and every menu is declined. (C) Money: the scale, the
// counter, the window, the blazer, an hour in a capsule. (D) GRAND OPENING. (E) THE LINE. (F) LOST PARENTS. (G) YOU ARE HERE,
// and the map that takes you there. (H) TILT: two old games, and the save they came from is as it was. (I) One flower.
// (J) After the shot the gates are across it. (K) NIGHT SCHOOL: four classes, what each one pays, and the paper. (L) The punks:
// a lap of the fountain, a circle in marker, a dessert, and who is who. Inside a section every step is a key press.
//
//   node tests/chapter9_city.mjs               (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   CH9C_ONLY=A,C node tests/chapter9_city.mjs only those sections (by letter)
//   CH9C_MAP=garage                            section B on one map only
//   CH9C_SHOTS=dir                             pictures of the place, at twice the size
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import { readFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { ROOT, openGame, makeDriver, idleOnMap, ent, sleep, GameOverSignal } from './lib/harness.mjs';
import { ch9Plan } from './chapter9.mjs';

const START = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch09_start.json'), 'utf8'));
const MAPS = Object.fromEntries(['under', 'hand', 'luggage', 'arcade', 'garage', 'school', 'boulevard', 'mall'].map((m) => [`ch09_${m}`, JSON.parse(readFileSync(path.join(ROOT, 'src', 'data', 'maps', `ch09_${m}.json`), 'utf8'))]));
const ONLY = process.env.CH9C_ONLY ? new Set(process.env.CH9C_ONLY.split(',').map((s) => s.trim())) : null;

const on = (...ids) => Object.fromEntries(ids.map((id) => [id, true]));
const STREET = on('ch9Started', 'ch09_opened', 'visited_ch09_boulevard', 'ch09_arrived', 'ch09_clipboard');
const MALL = { ...STREET, ...on('ch09_concourseWon', 'cleared_ch09_concourse', 'ch09_modelsSeen', 'ch09_escalatorWon', 'cleared_ch09_escalator', 'ch09_protected') };
const DOWN = { ...MALL, ...on('ch09_underIn', 'vanTalk_under') };

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const sections = [];
  const report = { test: 'chapter9_city', ok: false, checks: 0, failures, sections, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter9_city' });
  const { log } = game;
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok });
    if (!ok) { failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`); log(`FAIL ${name} ${detail !== undefined ? JSON.stringify(detail) : ''}`); }
  };
  let answer = {};
  let polite = false; // the last thing on every menu: no, thank you
  let counter = null; // what the band wants at a shop's counter: one thing, once
  const defaultPick = (labels, m) => {
    const l0 = labels[0] || '';
    if (counter) {
      if (l0 === 'BUY') return counter.done ? labels.indexOf('LEAVE') : labels.indexOf(counter.way);
      if (/^x1 /.test(l0)) return 0;
      if (counter.done) return 'cancel';
      if (/\$|--/.test(l0)) { counter.done = true; return counter.row; }
    }
    if (Array.isArray(answer[l0])) { const a = answer[l0]; return a.length > 1 ? a.shift() : a[0]; }
    if (answer[l0] !== undefined) return answer[l0];
    if (polite) return labels.length - 1;
    if (/^(PAGE|DISC) \d /.test(l0) && m) return m.selected;
    if (l0 === 'New Game') return labels.indexOf('Continue');
    if (/^INITIAL HERE/.test(l0)) return labels.findIndex((l) => /^(PAGE 1|DISC 2)/.test(l));
    notes.push(`menu with no policy: ${JSON.stringify(labels)}; picked 0`);
    return 0;
  };
  let planFn = ch9Plan;
  const d = makeDriver(game, { defaultPick, makePlan: (b) => planFn(b), wants: [], notes });
  const { ev, press, drive, driveIdle, goTo, interact, probe, seen, menus } = d;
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
      try { await d.shot(`ch9c_fail_${name.replace(/\W+/g, '_')}`, { freeze: false }); } catch { /* the page may be gone */ }
    }
    planFn = ch9Plan;
    sections.push({ name, ok: failures.length === before, checks: checks.length - made, ms: Date.now() - t0 });
    log(`${failures.length === before ? 'ok  ' : 'FAIL'} ${name} (${Date.now() - t0} ms)`);
  };

  /** Stand the band at a place in the chapter. It is written on page 1 too, for CONTINUE. */
  const setup = async (label, { map, x, y, facing = 'up', flags = {}, vars: v = {}, money = 0, scrap = 0 }) => {
    d.uiPlan.length = 0; answer = {}; polite = false; counter = null;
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
  const F = (p) => p.snap.flags;
  const has = (p, id) => JSON.stringify(p.snap.inventory).includes(`"${id}"`);
  const under = (x, y, more = {}) => ({ map: 'ch09_under', x, y, ...more, flags: { ...DOWN, ...(more.flags || {}) } });
  /** The next counter: buy this (or sell the first thing it takes), once, and leave. */
  const buy = async (shop, item) => { const at = (await ev((k) => window.__slime.services.data.shops[k].items, shop)).indexOf(item); counter = { way: 'BUY', row: at, done: false }; };
  const sell = () => { counter = { way: 'SELL', row: 0, done: false }; };
  const look = async (name) => { if (process.env.CH9C_SHOTS) { mkdirSync(process.env.CH9C_SHOTS, { recursive: true }); await sleep(350); await game.page.screenshot({ path: path.join(process.env.CH9C_SHOTS, `${name}.png`) }); } };

  try {
    await d.boot();

    await section('A in and out', async () => {
      await setup('A', { map: 'ch09_boulevard', x: 31, y: 22, flags: MALL });
      let n = seen.length;
      let p = await goTo(31, 20, 'A down', { until: (q) => q.snap.map === 'ch09_under' });
      p = await driveIdle('A down there');
      check('A the stairs go down to the lower level', p.snap.map === 'ch09_under', p.snap.map);
      check('A and somebody says what it is', since(n, 'narrator', 'There is a mall under the mall.') && F(p).ch09_underIn);
      p = await goTo(46, 3, 'A the escalator', { until: (q) => q.snap.map === 'ch09_mall' }); p = await driveIdle('A in the mall');
      check('A the escalator comes up in the concourse', p.snap.map === 'ch09_mall', p.snap.map);
      n = seen.length;
      p = await goTo(33, 25, 'A down again', { until: (q) => q.snap.map === 'ch09_under' }); p = await driveIdle('A down again');
      check('A and goes down again, and nobody explains it twice', p.snap.map === 'ch09_under' && !since(n, 'narrator', 'There is a mall'));
      p = await goTo(2, 3, 'A the stairs up', { until: (q) => q.snap.map === 'ch09_boulevard' }); p = await driveIdle('A the street');
      check('A the stairs come up on the street', p.snap.map === 'ch09_boulevard', p.snap.map);
    });

    await section('B everybody', async () => {
      const AT = { ch09_under: [2, 7], ch09_hand: [6, 9], ch09_luggage: [6, 9], ch09_arcade: [9, 10], ch09_garage: [2, 11], ch09_school: [9, 10], ch09_boulevard: [31, 22], ch09_mall: [33, 23] };
      for (const [map, def] of Object.entries(MAPS)) {
        if (process.env.CH9C_MAP && process.env.CH9C_MAP !== map.slice(5)) continue;
        const mine = def.entities.filter((e) => e.script && e.type !== 'save' && e.type !== 'enemy' && !/^way_down_(l|r|back)$/.test(e.id) && (/ch09_(st_|ml_|way_down)/.test(e.script) || !/ch09_(boulevard|mall)/.test(map)));
        await setup(`B ${map}`, { map, x: AT[map][0], y: AT[map][1], flags: DOWN });
        polite = true;
        const missed = [], quiet = [];
        for (const e of mine) {
          let q = await probe();
          if (!ent(q, e.id)) continue; // not here yet, or not any more
          // Somebody who paces is asked to stand where they are. A thumb catches them; a driver that plans a walk does not.
          await ev((id) => { const x = window.__slime.explore().entities.get(id); if (x && /patrol|wander/.test(x.behavior)) x.behavior = 'static'; }, e.id);
          const n = seen.length, m0 = menus.length; // a counter says it with its menu
          for (let t = 0; t < 16 && seen.length === n && menus.length === m0; t++) {
            q = await probe();
            const now = ent(q, e.id);
            if (!now) break;
            const cells = [];
            for (let i = 0; i < ((e.footprint && e.footprint[0]) || e.w || 1); i++) cells.push([now.x + i, now.y]);
            const [cx, cy] = cells[t % cells.length];
            const r = await interact(cx, cy, `B ${map} ${e.id}`, { settle: false });
            await sleep(60);
            await driveIdle(`B ${map} ${e.id}: after`);
            if (r && r.snap && r.snap.map !== map) break;
          }
          q = await probe();
          if (seen.length === n && menus.length === m0) (ent(q, e.id) ? missed : quiet).push(e.id);
          if (q.snap.map !== map) { missed.push(`${e.id} left the map`); break; }
        }
        const unreachable = notes.filter((t) => t.includes(`B ${map}`) && /not adjacent|no route|could not/.test(t));
        check(`B ${map}: everybody and everything can be walked up to, and says something`, missed.length === 0, { missed, unreachable: unreachable.slice(0, 4) });
      }
    });

    await section('C money', async () => {
      await setup('C', under(36, 30, { scrap: 62 }));
      answer['Sell 10 SCRAP'] = 1;
      let p = await touch('scale', 'C the scale'); p = await touch('scale', 'C the scale again');
      check('C thirty pieces, twice: $54', p.snap.money === 54 && p.snap.scrap === 2, [p.snap.money, p.snap.scrap]);
      p = await touch('scale', 'C not enough');
      check('C he is good at thirty', p.snap.money === 54 && p.snap.scrap === 2);
      await setup('C food', under(9, 8, { money: 54 }));
      await buy('ch09_noodles', 'stall_noodles'); p = await touch('cook', 'C noodles');
      check('C a bowl of noodles', has(p, 'stall_noodles') && p.snap.money === 47, [p.snap.money, seen.slice(-3)]);
      await setup('C blazer', { map: 'ch09_luggage', x: 6, y: 8, flags: DOWN, money: 54 });
      await buy('ch09_luggage', 'unclaimed_blazer'); p = await touch('counter', 'C the blazer');
      check('C the blazer is $38', has(p, 'unclaimed_blazer') && p.snap.money === 16, p.snap.money);
      await ev(() => { window.__slime.state.party.equip('lucky', 'unclaimed_blazer'); window.__slime.state.party.equip('phoenix', 'unclaimed_blazer'); });
      await look('blazer');
      await setup('C returns', under(34, 7, { money: 0 }));
      sell(); p = await touch('returns_window', 'C returns');
      check('C the window buys something', p.snap.money > 0, p.snap.money);
      await setup('C sleep', under(28, 7, { money: 6 }));
      await ev(() => { for (const m of window.__slime.state.party.members) m.hp = 1; });
      answer['Sleep an hour ($5)'] = 0; p = await touch('sleep_look', 'C an hour');
      check('C an hour is $5, and everybody is full', p.snap.money === 1 && p.snap.party.every((m) => m.hp > 100), [p.snap.money, p.snap.party.map((m) => m.hp)]);
      p = await touch('sleep_look', 'C broke'); check('C a dollar is not an hour', p.snap.money === 1);
    });

    await section('D GRAND OPENING', async () => {
      await setup('D', under(14, 9));
      answer['Stand in the way'] = 1;
      let p = await touch('go_kiosk', 'D not yet');
      check('D the tab, and a way out of it', has(p, 'tab_grand_opening') && !F(p).cleared_ch09_grand_opening);
      await look('grand_opening');
      answer['Stand in the way'] = 0;
      const n = seen.length;
      p = await touch('go_kiosk', 'D the fight', { timeout: 300_000 });
      check('D won: the paper is down, $30, and everybody ate', F(p).cleared_ch09_grand_opening === true && p.snap.money === 30 && since(n, 'um_dumpling', 'Is it Monday?'), p.snap.money);
      check('D the models are gone and the dumpling maker is not', !ent(p, 'go_model_a') && !!ent(p, 'dumpling_gran') && !!ent(p, 'dumplings'));
      await buy('ch09_dumplings', 'dumpling_bag'); p = await touch('dumpling_gran', 'D dumplings');
      check('D a bag of dumplings', has(p, 'dumpling_bag') && p.snap.money === 12, p.snap.money);
      await look('dumplings');
    });

    await section('E THE LINE', async () => {
      await setup('E', under(10, 11));
      let p = await touch('line_18', 'E the end of it');
      check('E the last person hands over the tab', has(p, 'tab_the_line'));
      answer['Play one'] = 1;
      p = await touch('line_1', 'E the front', { timeout: 200_000 });
      check('E the front, and not yet', !F(p).ch09_lineDone && F(p).ch09_lineFront);
      await look('the_line');
      answer['Play one'] = 0;
      const bank = (await vars()).crowdBank;
      p = await touch('line_1', 'E the set', { timeout: 200_000 });
      check('E played: a sticker and a crowd', F(p).ch09_lineDone === true && has(p, 'sticker_end_of_line') && (await vars()).crowdBank === bank + 6, (await vars()).crowdBank - bank);
      check('E and somebody at the back has a view', seen.some((l) => l.text.includes('yells that you suck')));
      check('E the line is not a line any more', !ent(p, 'line_1') && !ent(p, 'line_sign') && !!ent(p, 'crowd_1'));
      await look('the_line_after');
    });

    await section('F LOST PARENTS', async () => {
      await setup('F', under(40, 22));
      let p = await touch('desk', 'F the desk');
      check('F the tab', has(p, 'tab_lost_parents'));
      p = await touch('sleep_look', 'F the one asleep'); check('F one sleeps', F(p).ch09_lp1 && !!ent(p, 'parent_1'));
      p = await touch('line_11', 'F the one in the line'); check('F one waits, and her place is empty', F(p).ch09_lp2 && !!ent(p, 'parent_2') && !ent(p, 'line_11'));
      p = await goTo(55, 30, 'F the parking levels', { until: (q) => q.snap.map === 'ch09_garage' }); p = await driveIdle('F P9');
      await look('p9');
      p = await touch('parent_c', 'F the one with the car'); check('F one cannot find the car', F(p).ch09_lp3 === true);
      p = await goTo(0, 11, 'F back', { until: (q) => q.snap.map === 'ch09_under' }); p = await driveIdle('F back');
      const n = seen.length;
      p = await touch('desk', 'F all three');
      check('F found, stamped, and a sticker', F(p).ch09_lpDone === true && has(p, 'sticker_found') && since(n, 'um_desk_kid', "That's the hardest one."));
      await look('lost_parents');
    });

    await section('G YOU ARE HERE', async () => {
      await setup('G', under(23, 20));
      let p = await touch('directory_0', 'G the map'); check('G the tab', has(p, 'tab_you_are_here'));
      p = await touch('mascot', 'G the bag'); check('G one off the bag', F(p).ch09_dot3 && (await vars()).ch09_dots === 1);
      for (const [map, x, y, id, n] of [['ch09_arcade', 9, 9, 'dot_1', 2], ['ch09_garage', 20, 11, 'dot_2', 3], ['ch09_luggage', 5, 9, 'dot_4', 4]]) {
        await ev(async ([m, a, b]) => { await window.__slime.explore().enterMap(m, { x: a, y: b, facing: 'up' }); }, [map, x, y]).catch(() => {});
        p = await driveIdle(`G to ${map}`);
        if (p.snap.map !== map) await setup(`G ${map}`, { map, x, y, flags: F(p), vars: await vars() });
        p = await touch(id, `G ${id}`); check(`G ${id}: ${n} of 4`, (await vars()).ch09_dots === n && !ent(p, id), (await vars()).ch09_dots);
      }
      await setup('G back', under(23, 20, { flags: F(p), vars: await vars() }));
      answer['SECOND HAND'] = [4, 3];
      const n = seen.length;
      p = await touch('directory_4', 'G the last dot'); check('G it works', F(p).ch09_dirDone && since(n, 'lucky', 'Finally.') && p.snap.map === 'ch09_under');
      await look('directory');
      p = await touch('directory_4', 'G to the Tower'); check("G the Tower's doors", p.snap.map === 'ch09_boulevard' && p.player.x === 42, [p.snap.map, p.player.x]);
      for (const [i, map] of [[0, 'ch09_under'], [1, 'ch09_under'], [2, 'ch09_garage']]) {
        await setup(`G stop ${i}`, under(23, 20, { flags: F(p), vars: await vars() })); answer['SECOND HAND'] = i;
        const q = await touch('directory_4', `G stop ${i}`); check(`G stop ${i} is somewhere else`, q.snap.map === map && !(q.player.x === 23 && q.player.y === 19), pos(q));
      }
    });

    await section('H TILT', async () => {
      await setup('H', { map: 'ch09_arcade', x: 6, y: 7, flags: { ...DOWN, bajonkaParked: false, flyingSquirrel: false }, vars: { parkTries: 2, billboardsTagged: 3 } });
      await look('tilt');
      answer['Play it'] = 0;
      const n = seen.length;
      let p = await touch('cab_fall', 'H the drop', { timeout: 200_000 });
      let v = await vars();
      check('H the drop ends back in TILT, and counts', p.snap.map === 'ch09_arcade' && since(n, 'narrator', 'THE GROUND: 1.'), p.snap.map);
      check('H and Chapter 1 is as it was', v.billboardsTagged === 3 && F(p).flyingSquirrel === false, [v.billboardsTagged, F(p).flyingSquirrel]);
      p = await touch('cab_park', 'H parallel', { timeout: 240_000 });
      v = await vars();
      check('H parallel ends back in TILT', p.snap.map === 'ch09_arcade' && since(n, 'phoenix', 'My brain thinks'), p.snap.map);
      check('H and Chapter 2 is as it was', v.parkTries === 2 && F(p).bajonkaParked === false, [v.parkTries, F(p).bajonkaParked]);
    });

    await section('I one flower', async () => {
      await setup('I', under(33, 21, { money: 1 }));
      answer['Buy one ($1)'] = 0;
      let p = await touch('flower', 'I a dollar'); check('I a flower, and no dollar', has(p, 'plastic_flower') && p.snap.money === 0);
      const keep = { flags: F(p), inv: p.snap.inventory };
      answer['Give him the flower'] = 0;
      p = await touch('pipe_man', 'I the pipe'); check('I in the pipe', F(p).ch09_flowerPipe && !has(p, 'plastic_flower') && !!ent(p, 'pipe_f'));
      await look('the_pipe');
      await setup('I again', under(33, 21, { money: 1 })); answer['Buy one ($1)'] = 0; await touch('flower', 'I another game');
      answer['Put the flower in it'] = 0;
      p = await touch('fountain', 'I the fountain'); check('I in the fountain', F(p).ch09_flowerFountain && !has(p, 'plastic_flower') && !!ent(p, 'fountain_f') && !!keep);
      await look('the_fountain');
    });

    await section('J after the shot', async () => {
      const late = { ...DOWN, ...on('ch09_unitsIn', 'ch09_unit3', 'ch09_bolts', 'ch09_lobbyIn', 'ch09_shot', 'ch09_walked') };
      await setup('J', { map: 'ch09_boulevard', x: 31, y: 22, flags: late });
      const n = seen.length;
      const p = await touch('way_down_shut', 'J the gate'); check('J the stairs are shut, and nobody is on the street', p.snap.map === 'ch09_boulevard' && since(n, 'narrator', 'The gate is across it.') && !ent(p, 'st_shop_a'));
    });

    await section('K NIGHT SCHOOL', async () => {
      const park = (id) => ev((i) => { const x = window.__slime.explore().entities.get(i); if (x) x.behavior = 'static'; }, id);
      let n = seen.length;
      await setup('K', { map: 'ch09_under', x: 52, y: 7, flags: DOWN });
      let p = await goTo(52, 5, 'K the door', { until: (q) => q.snap.map === 'ch09_school' }); p = await driveIdle('K inside');
      check('K the shut shop has a door, and a classroom behind it', p.snap.map === 'ch09_school' && since(n, 'narrator', 'Every desk is from a different school.'), p.snap.map);
      await look('night_school');
      // spelling: a wrong letter first, and then the word on the board
      answer.Spelling = 0; answer.X = 0;
      n = seen.length; p = await touch('annajoy', 'K spelled wrong');
      check('K she says who she is, and hands over the tab', has(p, 'tab_night_school') && since(n, 'um_annajoy', "It's always night."));
      check('K a wrong letter is only a wrong letter', !F(p).ch09_ns_spell && since(n, 'um_annajoy', 'Look at the board.'));
      answer.X = 1; answer.H = 1; answer.E = 2;
      n = seen.length; p = await touch('annajoy', 'K spelled');
      const words = await ev(() => [...(window.__slime.state.words || [])]);
      check('K H, E, X: the word is the band\'s', F(p).ch09_ns_spell === true && words.includes('hex') && since(n, 'um_annajoy', 'HEX.'), words);
      // natural history
      n = seen.length; p = await touch('prof', 'K natural history');
      check('K natural history pays a sticker, and the back row has a part', has(p, 'sticker_adapt') && F(p).ch09_ns_adapt && since(n, 'um_backrow', 'Ahhh.'));
      // the little class
      answer['A guitar'] = 0; answer.Four = 0; answer['A teacher'] = 1;
      p = await touch('class_kid', 'K three questions'); check('K three questions, and any answer passes', F(p).ch09_nsKid === true);
      // the one who is enrolled
      const cups = await ev(() => { const i = window.__slime.state.inventory; i.add('coffee', 1); return i.count('coffee'); });
      p = await touch('student_desk', 'K his desk, with him on it'); check('K the desk keeps its ALL while he is at it', !has(p, 'sticker_all'));
      answer['Give him a coffee'] = 0;
      p = await touch('student', 'K a coffee'); check('K a coffee, and he is gone', F(p).ch09_studentGone && !ent(p, 'student') && (await ev(() => window.__slime.state.inventory.count('coffee'))) === cups - 1, [F(p).ch09_studentGone, !!ent(p, 'student')]);
      p = await touch('student_desk', 'K his desk'); check('K and the ALL comes off the desk', has(p, 'sticker_all'));
      // chemistry is at the counter
      await setup('K lunch', under(10, 8, { flags: on('ch09_nsMet', 'ch09_ns_spell', 'ch09_ns_adapt', 'ch09_nsKid', 'ch09_cook') }));
      await ev(() => window.__slime.state.inventory.add('tab_night_school', 1));
      answer['One drop'] = 0;
      n = seen.length; p = await touch('doctor', 'K one drop');
      check('K one drop, three eyes, and the bottle', has(p, 'one_drop') && F(p).ch09_ns_drop && since(n, 'narrator', 'All three eyes water.'));
      // recess is a bag, and the bag still has its dot
      await setup('K recess', under(44, 8, { flags: on('ch09_nsMet', 'ch09_ns_spell', 'ch09_ns_adapt', 'ch09_nsKid', 'ch09_ns_drop') }));
      p = await touch('mascot', 'K the dot first'); check('K the bag hands over its dot first', F(p).ch09_dot3 === true && !has(p, 'recess'));
      n = seen.length; p = await touch('mascot', 'K recess');
      check('K then recess', has(p, 'recess') && F(p).ch09_ns_bag && since(n, 'um_mascot', 'Under here? Violence.'));
      await ev(() => { for (const m of window.__slime.state.party.members) m.hp = 1; });
      // the paper
      await setup('K paper', { map: 'ch09_school', x: 9, y: 8, flags: { ...DOWN, ...on('ch09_nsIn', 'ch09_nsMet', 'ch09_ns_spell', 'ch09_ns_adapt', 'ch09_nsKid', 'ch09_ns_drop', 'ch09_ns_bag') } });
      const bank = (await vars()).crowdBank || 0, money = p.snap.money;
      p = await touch('annajoy', 'K the paper');
      check('K four classes: a diploma, a crowd and no money', has(p, 'diploma') && F(p).ch09_nsDone && (await vars()).crowdBank === bank + 4 && p.snap.money === 0, [(await vars()).crowdBank - bank, p.snap.money, money]);
      n = seen.length; p = await touch('annajoy', 'K after'); check('K and class starts again', since(n, 'um_annajoy', 'Class dismissed.'));
    });

    await section('L the punks', async () => {
      const park = (id) => ev((i) => { const x = window.__slime.explore().entities.get(i); if (x) x.behavior = 'static'; }, id);
      await setup('L', under(34, 18));
      let p = await probe(); const a = ent(p, 'ring_1');
      await sleep(2600); p = await probe(); const b = ent(p, 'ring_1');
      check('L somebody is walking around the fountain', !!a && !!b && (a.x !== b.x || a.y !== b.y), [a, b]);
      answer['Walk a lap'] = 0;
      let n = seen.length; const bank = (await vars()).crowdBank || 0;
      p = await touch('johnny', 'L a lap');
      check('L Johnny Bob, a lap, and who played bass', F(p).ch09_toured === true && since(n, 'um_johnny', 'Dale Nixon. Nice guy. Never met him.') && since(n, 'um_johnny', "Now you've toured.") && (await vars()).crowdBank === bank + 1);
      await look('the_circle');
      for (const id of ['ring_1', 'ring_2', 'ring_3']) await park(id);
      n = seen.length; await touch('camera', 'L the camera'); check('L part one', since(n, 'um_camera', 'documenting the decline') && since(n, 'um_camera', "You're in part one."));
      await setup('L returns', under(39, 9));
      n = seen.length; await touch('same_b', 'L the second one'); await touch('night_a', 'L the first one');
      check('L two of them, one last name', since(n, 'um_same_b', "We're not brothers.") && since(n, 'um_same_a', 'We get that a lot.') && since(n, 'um_same_a', "It's green."));
      await setup('L dessert', under(47, 10, { money: 3 }));
      await buy('ch09_jello', 'wobble'); n = seen.length; p = await touch('candidate', 'L the Candidate');
      check('L the platform, and a dessert for $3', has(p, 'wobble') && p.snap.money === 0 && since(n, 'um_candidate', 'clown suit'), p.snap.money);
      await look('the_candidate');
      await setup('L cords', under(53, 22));
      n = seen.length; await touch('cords', 'L cords'); check('L cords only', since(n, 'um_cords', 'No effects. Cords only.'));
      await setup('L dock', under(52, 30));
      answer.OK = 0;
      p = await touch('marker', 'L the marker'); check('L a circle, from somebody who has one', F(p).ch09_circle === true);
      n = seen.length; await touch('secret_door', 'L the door'); check('L and the door knocks back', since(n, 'narrator', 'Somebody inside knocks once.'));
      n = seen.length; await touch('loader', 'L the bay'); await touch('loader', 'L the bay again'); check('L the east bay', since(n, 'um_ray', 'east bay'));
      await setup('L TILT', { map: 'ch09_arcade', x: 14, y: 10, flags: DOWN });
      n = seen.length; await touch('date_a', 'L a name tag'); await touch('date_b', 'L an X');
      check('L a name tag and an X', since(n, 'narrator', 'JOHN DOE') && since(n, 'um_x', 'Put an X.'));
      await setup('L SECOND HAND', { map: 'ch09_hand', x: 11, y: 4, flags: DOWN });
      n = seen.length; await touch('first_one', 'L the first one'); check('L the record says who sang and who played bass', since(n, 'narrator', 'VOCALS: JOHNNY BOB. BASS: DALE NIXON.'));
      await setup('L P9', { map: 'ch09_garage', x: 21, y: 19, flags: { ...DOWN, ch09_garageIn: true } });
      n = seen.length; await touch('pillar_b', 'L a sign'); await park('p9_walk'); await sleep(500); await touch('p9_walk', 'L leaving'); await touch('pillar_9', 'L four bars');
      check('L the parking level', since(n, 'narrator', 'KEEP THEM SEPARATED') && since(n, 'um_leaving', 'Leaving.') && since(n, 'narrator', 'four black bars'), seen.slice(n).map((l) => `${l.who}: ${l.text.slice(0, 30)}`));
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
