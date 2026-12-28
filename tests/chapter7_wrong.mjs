#!/usr/bin/env node
// Chapter 7, the wrong-path twin of tests/chapter7.mjs (docs/chapters/CH07_DESIGN.md "Tests").
//
// (A) The first drone with nothing but TUNE: a game over, CONTINUE, and the fight again with no clause in it. (B) One short
// clause all fight, until there is no Breath for it. (C) Piers: too short, off the end of one, every Breath spent on a map,
// and a save made standing on a sentence. (D) Everything in the wrong order: the neck, the lane, the forge and the door
// before anybody has asked for them, and the hubcap first. (E) LOST AND FOUND, read and never taken apart; the drones run
// from; and the guided pedal done wrong first. (F) After the door: a pedal that is not one, a board, WELD with nothing to
// spend, and CYAN on and off against a rock. (G) Not yet, not now and not yet, then the Repo-Mech: lost, CONTINUE, and won on
// one clause it has already accepted. (H) SCENE STUDY out of order: a drone gets back up, and the light is lost. (I) The
// clipboard, which cannot be slapped or signed; and the band agreement read past the end, where the rider is.
//
// Unlike the honest run this suite is allowed to arrange things. A section starts from tests/fixtures/ch07_start.json with
// the flags of the place it needs. Inside a section every step is a key press.
//
//   node tests/chapter7_wrong.mjs               (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   CH7W_ONLY=A,C node tests/chapter7_wrong.mjs only those sections (by letter)
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, openGame, makeDriver, idleOnMap, has, ent, member, party, sleep, GameOverSignal } from './lib/harness.mjs';
import { ch7Plan } from './chapter7.mjs';

/** The honest run's save with everything done but the last thing (`CH7_FIXTURE=1 node tests/chapter7.mjs` writes it). */
const REPO = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch07_repo.json'), 'utf8'));
const START = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch07_start.json'), 'utf8'));
const ONLY = process.env.CH7W_ONLY ? new Set(process.env.CH7W_ONLY.split(',').map((s) => s.trim())) : null;

const on = (...ids) => Object.fromEntries(ids.map((id) => [id, true]));
const HERE = on('ch7Started', 'ch07_meanwhile');
const SHOUTING = { ...HERE, ...on('ch07_termsOn', 'ch07_saved', 'ch07_discJoke', 'ch07_cartridge') };
const LISTED = { ...SHOUTING, ...on('ch07_across', 'ch07_list') };
const BANK = ['void_where', 'all_rights', 'not_for_resale', 'resemblance'];
/** Whole bridges, the way they are kept in a save. */
const EAST = { home_e: [{ id: 'resemblance', x: 29, n: 7, dir: 1 }] };
const NORTH = { north: [{ id: 'resemblance', x: 26, n: 10, dir: 1 }] };
const WEST = { home_w: [{ id: 'resemblance', x: 7, n: 6, dir: 1 }] };
const SOUTH = { south: [{ id: 'resemblance', x: 28, n: 8, dir: 1 }] };

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const sections = [];
  const report = { test: 'chapter7_wrong', ok: false, checks: 0, failures, sections, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter7_wrong' });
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
    if (l0 === 'Leave it') return 0;
    if (l0 === 'Slap it') return 2;
    if (['Be professional', 'Places', 'Is it done?'].includes(l0)) return 0;
    if (l0 === 'Take it apart') return labels.indexOf('Leave it');
    notes.push(`menu with no policy: ${JSON.stringify(labels)}; picked 0`);
    return 0;
  };
  let planFn = ch7Plan;
  const d = makeDriver(game, { defaultPick, makePlan: (b) => planFn(b), wants: [], notes });
  const { ev, press, drive, driveIdle, goTo, interact, probe, seen } = d;
  const since = (n, who, text) => seen.slice(n).some((l) => (!who || l.who === who) && l.text.includes(text));
  const vars = () => ev(() => JSON.parse(JSON.stringify(window.__slime.state.vars)));
  const blocks = () => ev(() => window.__slime.explore().clauseBlocks.map((b) => ({ gap: b.gap, id: b.id, x: b.x, n: b.n })));
  const breath = () => ev(() => window.__slime.state.party.get('lucky').breath);
  const top = () => ev(() => window.__slime.services.ui.debugState().top);
  const topWhen = async (label, pred, timeout = 6000) => { const t0 = Date.now(); let t = null; while (Date.now() - t0 < timeout) { t = await top(); if (pred(t)) return t; await sleep(20); } throw new Error(`${label}: ${JSON.stringify(t)}`); };
  const isOpen = (type) => (t) => !!t && t.type === type && t.state === 'open';
  /** Move the cursor of a page with a `row` or an `at` onto a row, and press confirm. */
  const pickRow = async (label, key, find) => {
    for (let i = 0; i < 40; i++) {
      const t = await top();
      const to = t.rows.findIndex(find);
      if (to < 0) throw new Error(`${label}: not on the page (${JSON.stringify(t.rows)})`);
      if (t[key] === to) { await press('confirm'); await sleep(60); return top(); }
      await press(to > t[key] ? 'down' : 'up');
      await sleep(20);
    }
    throw new Error(`${label}: the cursor never got there`);
  };
  /** A menu: the cursor to a label, and confirm. */
  const pickLabel = async (label) => {
    const t = await topWhen(`the menu with ${label}`, (q) => isOpen('menu')(q) && q.labels.includes(label));
    const to = t.labels.indexOf(label);
    for (let i = 0; i < 40; i++) {
      const q = await top();
      if (q.selected === to) { await press('confirm'); return; }
      await press(to > q.selected ? 'down' : 'up');
      await sleep(20);
    }
    throw new Error(`the cursor never got to ${label}`);
  };
  /** Face a gap from where the band stands and shout one clause by id. */
  const shout = async (dir, id, label) => {
    await press(dir);
    await sleep(80);
    await driveIdle(label);
    const had = (await blocks()).length;
    await press('confirm');
    await topWhen(`${label}: the bank`, isOpen('terms'));
    await pickRow(label, 'at', (r) => r.id === id);
    for (let i = 0; i < 400; i++) { if ((await blocks()).length > had && (await probe()).idle) return blocks(); await sleep(20); }
    throw new Error(`${label}: nothing landed`);
  };
  const touch = async (id, label, opts = {}) => {
    const q = await probe();
    const e = ent(q, id);
    if (!e) throw new Error(`${label}: no ${id} on ${q.snap.map}`);
    await interact(e.x, e.y, label, { settle: false });
    return drive(label, opts.until || idleOnMap, { timeout: opts.timeout || 120_000, ...opts.drive });
  };
  const section = async (name, fn) => {
    if (ONLY && !ONLY.has(name.split(' ')[0])) return;
    const t0 = Date.now();
    const before = failures.length;
    const made = checks.length;
    try { await fn(); } catch (err) {
      failures.push(`${name}: ${err instanceof GameOverSignal ? `game over: ${err.where}` : `threw: ${err && err.stack ? err.stack.split('\n').slice(0, 4).join(' | ') : err}`}`);
      try { await d.shot(`ch7w_fail_${name.replace(/\W+/g, '_')}`, { freeze: false }); } catch { /* the page may be gone */ }
    }
    planFn = ch7Plan;
    sections.push({ name, ok: failures.length === before, checks: checks.length - made, ms: Date.now() - t0 });
    log(`${failures.length === before ? 'ok  ' : 'FAIL'} ${name} (${Date.now() - t0} ms)`);
  };

  /** Stand the band at a place in the chapter. `page` also writes it on page 1, for CONTINUE. */
  const setup = async (label, { map = 'ch07_field', x, y, facing = 'down', flags = {}, terms = BANK, laid = {}, items = [], page = false, from = null }) => {
    d.uiPlan.length = 0; answer = {};
    d.resetPlan();
    const o = from ? { ...from, map, x, y, facing, flags: { ...from.flags, ...flags } } : {
      ...START, chapter: 7, map, x, y, facing, flags: { ...START.flags, ...flags },
      vars: { ...START.vars, ch07SaveBase: START.vars.saveCount, terms, clauses: { ch07_field: laid } },
      inventory: [...(START.inventory || []), ...items.map((id) => ({ id, qty: 1 }))],
    };
    await ev(async ([obj, write]) => {
      const s = window.__slime;
      s.seed = null;
      await s.loadSave(obj);
      s.state.slot = 1; // these games are on page 1, the way a loaded one is
      s.state.party.healAll();
      if (write) localStorage.setItem('smfos.save.1', JSON.stringify(s.state.toJSON()));
    }, [o, page]);
    return driveIdle(`${label}: setup`);
  };

  try {
    await d.boot();

    await section('A the first drone, lost and won', async () => {
      await setup('A', { x: 20, y: 15, flags: HERE, terms: [], page: true });
      planFn = () => ({ cmd: 'tune' });
      let p = await goTo(20, 18, 'A south', { until: (q) => q.scene === 'Battle', eager: true });
      p = await drive('A TUNE and nothing else', (q) => q.scene === 'GameOver', { predFirst: true, allowGameOver: true, timeout: 400_000 });
      check('A it can be lost', p.scene === 'GameOver', p.scene);
      planFn = (b) => ({ cmd: 'strum', target: (b.enemies.find((e) => e.present && !e.ko && e.hp > 0) || {}).uid });
      p = await drive('A CONTINUE', idleOnMap, { allowGameOver: true, timeout: 60_000 });
      check('A back in the field, before it', p.snap.map === 'ch07_field' && !p.snap.flags.ch07_termsOn, p.snap.map);
      const n = seen.length;
      await goTo(15, 15, 'A west this time', { until: (q) => q.scene === 'Battle' || q.snap.flags.ch07_termsOn === true });
      p = await drive('A won on STRUM', (q) => idleOnMap(q) && q.snap.flags.ch07_termsOn === true, { timeout: 240_000 });
      check('A a drone can be hit with a mic stand', since(n, 'shannon', 'Now that was projection.') && (await vars()).terms.includes('void_where'), (await vars()).terms);
    });

    await section('B one short clause, all fight', async () => {
      await setup('B', { x: 21, y: 4, flags: { ...LISTED }, laid: { ...EAST, ...NORTH }, items: ['cartridge_card', 'tab_guitar'] });
      const lines = [];
      planFn = (b) => {
        const me = b.party.find((c) => c.uid === b.actor);
        const foe = b.enemies.find((e) => e.present && !e.ko && e.hp > 0) || {};
        if (!me || me.id !== 'lucky') return { cmd: 'tune' };
        lines.push(b.round);
        return { cmd: 'riff', entry: 'terms', clauses: ['all_rights'], target: foe.uid };
      };
      const p = await touch('neck', 'B the neck', { until: (q) => idleOnMap(q) && q.snap.flags.ch07_neck === true && !q.entities.some((e) => e.id === 'tow_a'), timeout: 400_000 });
      check('B one person can win it with one sentence', has(p.snap, 'osmium_neck') && lines.length > 1, lines);
    });

    await section('C piers', async () => {
      await setup('C', { x: 28, y: 15, facing: 'right', flags: SHOUTING });
      let b = await shout('right', 'not_for_resale', 'C four tiles of seven');
      check('C it stops short', b.length === 1 && b[0].x === 29 && b[0].n === 4, b);
      let p = await goTo(32, 15, 'C the end of it');
      await press('right');
      await sleep(400);
      p = await driveIdle('C off the end');
      check('C nobody walks off the end of a sentence', p.player.x === 32 && p.player.y === 15, p.player);
      // A save made here is a save made here.
      await ev(async () => { const s = window.__slime; const o = JSON.parse(JSON.stringify(s.state.toJSON())); await s.loadSave(o); s.state.slot = 1; });
      p = await driveIdle('C loaded');
      check('C loaded standing on it', p.player.x === 32 && (await blocks()).length === 1, p.player);
      await press('down');
      await sleep(200);
      p = await driveIdle('C and it is still the only floor');
      check('C there is nothing below it', p.player.y === 15, p.player);
      // Every Breath on the map: the long ones go gray, and standing still brings them back.
      await ev(() => { const L = window.__slime.state.party.get('lucky'); L.breath = 1; });
      await press('right');
      await press('confirm');
      const t = await topWhen('C the bank, out of breath', isOpen('terms'));
      check('C with one Breath everything long is gray', t.rows.every((r) => r.disabled), t.rows);
      const had = (await blocks()).length;
      await press('confirm');
      await sleep(200);
      check('C and gray is no', isOpen('terms')(await top()) && (await blocks()).length === had, await top());
      await press('cancel');
      p = await driveIdle('C closed');
      for (let i = 0; i < 60 && (await breath()) !== null && (await breath()) < 4; i++) await sleep(500);
      check('C it comes back, standing still', (await breath()) === null || (await breath()) >= 4, await breath());
      b = await shout('right', 'void_where', 'C the rest of it');
      check('C seven tiles in three: the end breaks off', b.length === 2 && b[1].x === 33 && b[1].n === 3, b);
      p = await goTo(37, 15, 'C across');
      check('C across, on two sentences', p.player.x === 37 && p.snap.flags.ch07_across === true, p.player);
      p = await goTo(27, 15, 'C and back');
      check('C and back', p.player.x === 27, p.player);
    });

    await section('D the wrong order', async () => {
      await setup('D', { x: 14, y: 15, flags: SHOUTING, laid: { ...EAST, ...NORTH, ...WEST } });
      let n = seen.length;
      let p = await touch('sticky_forge', 'D Sticky first');
      check('D he has not got a list yet', since(n, 'narrator', 'They are not getting along.') && !p.snap.flags.ch07_list, seen.slice(n));
      n = seen.length;
      p = await touch('forge', 'D the forge first');
      check('D it is lit', since(n, 'narrator', 'It is lit.') && !p.snap.flags.ch07_split);
      // The road west is not for now, and it lets go of them.
      n = seen.length;
      p = await goTo(1, 15, 'D the lane first', { until: (q) => since(n, 'lucky', 'One thing at a time.') && idleOnMap(q) });
      check('D one thing at a time', p.snap.map === 'ch07_field' && p.player.x === 2, p.player);
      check('D across is across, west too', p.snap.flags.ch07_across === true);
      // The bar before anybody wants a bar.
      await goTo(21, 4, 'D up to the bar');
      n = seen.length;
      p = await touch('neck', 'D the bar first');
      check('D it is a drum machine, and it stays', since(n, 'narrator', 'It blinks in four.') && !has(p.snap, 'osmium_neck') && !p.snap.flags.ch07_neck);
      // The door before anything.
      await goTo(44, 15, 'D the door first');
      n = seen.length;
      p = await touch('door', 'D the door first');
      check('D NO, and then once more about it', since(n, 'narrator', 'The door has a policy.') && !p.snap.flags.ch07_doorOpen);
      n = seen.length;
      p = await touch('door', 'D the door again');
      check('D it only introduces itself once', !since(n, 'narrator', 'The door has a policy.') && since(n, 'panel_door', 'PLEASE PRESENT A PROFESSIONAL.'));
      check('D and one line of it is worth having', (await vars()).terms.filter((id) => id === 'other_restrictions').length === 1, (await vars()).terms);
      // The list, then the hubcap first, then the forge with half of it.
      await goTo(20, 14, 'D home');
      p = await touch('sticky_forge', 'D the list', { until: (q) => idleOnMap(q) && q.snap.flags.ch07_list === true });
      await goTo(1, 14, 'D west now');
      p = await goTo(0, 14, 'D the lane', { until: (q) => q.snap.map === 'ch07_lane' });
      p = await driveIdle('D in the lane');
      for (const id of ['chicago', 'omaha', 'mirror']) await touch(id, `D ${id}`);
      check('D the route goes around', since(0, 'narrator', 'OMAHA. CLOSED.') && since(0, 'narrator', 'CHICAGO. CLOSED.') && (await vars()).terms.includes('objects'));
      p = await touch('hubcap', 'D the hubcap', { until: (q) => idleOnMap(q) && q.snap.flags.ch07_hubcap === true });
      await goTo(22, 7, 'D out');
      await goTo(23, 7, 'D out of the lane', { until: (q) => q.snap.map === 'ch07_field' });
      await driveIdle('D home again');
      await goTo(6, 5, 'D the edge by the window');
      const pier = await shout('right', 'void_where', 'D over to the window');
      check('D three tiles take the front of it', pier.some((b) => b.gap === 'pawn' && b.n === 3), pier);
      n = seen.length;
      p = await touch('pawn', 'D the window');
      check('D forty on the hubcap: no', since(n, 'pawn_clerk', 'I can do forty on the hubcap.') && has(p.snap, 'hubcap'));
      n = seen.length;
      p = await touch('forge', 'D half of it');
      check('D the forge waits for both', !p.snap.flags.ch07_split && since(n, 'narrator', 'Sticky built it out of what was going past.'));
      p = await touch('neck', 'D now the neck', { until: (q) => idleOnMap(q) && q.snap.flags.ch07_neck === true && !q.entities.some((e) => e.id === 'tow_a'), timeout: 300_000 });
      check('D and then there are both', has(p.snap, 'osmium_neck') && has(p.snap, 'hubcap'));
    });

    await section('E read, not taken', async () => {
      await setup('E', { map: 'ch07_drift', x: 15, y: 2, flags: { ...LISTED, ...on('ch07_neck', 'ch07_hubcap', 'ch07_laneStop') }, laid: { ...EAST, ...SOUTH }, items: ['osmium_neck', 'hubcap'] });
      await ev(() => { window.__slime.state.vars.clauses.ch07_drift = { toaster: [{ id: 'resemblance', x: 7, n: 6, dir: 1 }], table: [{ id: 'resemblance', x: 19, n: 6, dir: 1 }], booth: [{ id: 'resemblance', x: 6, n: 7, dir: 1 }], hydrant: [{ id: 'resemblance', x: 19, n: 7, dir: 1 }] }; window.__slime.explore().clearClauses(); window.__slime.explore().refreshConditions(); });
      const scrap0 = await ev(() => window.__slime.state.scrap || 0);
      let p = null;
      for (const [id, x, y] of [['toaster', 4, 5], ['table', 27, 5], ['booth', 3, 15], ['hydrant', 28, 15]]) {
        answer = { 'Take it apart': 2 };
        await goTo(x, y, `E to the ${id}`);
        await touch(id, `E leave the ${id}`);
        answer = { 'Take it apart': 1 };
        p = await touch(id, `E read the ${id}`);
        const n = seen.length;
        p = await touch(id, `E the ${id} again`);
        check(`E the ${id} is still there, and says so once`, p.entities.some((e) => e.id === id) && seen.length === n + 1, seen.slice(n));
      }
      const v = await vars();
      check('E four labels, four clauses, nothing in the bag', ['do_not_immerse', 'maximum_load', 'exact_change', 'no_parking'].every((id) => v.terms.includes(id)) && p.snap.flags.ch07_lostDone === true && !(v.parts && v.parts.old_transistor), v.parts);
      check('E and no SCRAP from it', (await ev(() => window.__slime.state.scrap || 0)) === scrap0);
      // The guided pedal, wrong first.
      await setup('E2', { x: 18, y: 14, flags: { ...LISTED, ...on('ch07_neck', 'ch07_hubcap', 'ch07_laneStop') }, items: ['osmium_neck', 'hubcap'] });
      const f = ent(await probe(), 'forge');
      await interact(f.x, f.y, 'E the forge', { settle: false });
      await drive('E the page', (q) => isOpen('weld')(q.ui && q.ui.top), { predFirst: true, timeout: 60_000 });
      let t = await pickRow('E the cap', 'row', (r) => r.id === 'cap');
      check('E he shakes his head', t.note === 'He shakes his head.' && t.picked.length === 0, t);
      await press('cancel');
      await sleep(60);
      t = await top();
      check('E and he is still holding it out', isOpen('weld')(t) && t.note === 'He is still holding out the board.', t);
      t = await pickRow('E SOLDER on nothing', 'row', (r) => r.id === 'SOLDER');
      check('E nothing is not a pedal', isOpen('weld')(t) && !!t.note, t);
      await pickRow('E the pot first', 'row', (r) => r.id === 'pot');
      await pickRow('E a transistor', 'row', (r) => r.id === 'transistor');
      await press('cancel');
      await sleep(60);
      t = await top();
      check('E the last one comes back out', t.picked.join() === 'pot', t.picked);
      await pickRow('E a transistor again', 'row', (r) => r.id === 'transistor');
      await pickRow('E and the other', 'row', (r) => r.id === 'transistor');
      t = await top();
      check('E SOLDER is ready', t.rows[t.row].id === 'SOLDER' && !t.rows[t.row].disabled, t);
      await press('confirm');
      p = await drive('E the pedal', (q) => idleOnMap(q) && q.snap.flags.ch07_split === true, { timeout: 90_000 });
      const w = await vars();
      check('E the pot first is still FUZZ', w.pedals.length === 1 && w.pedals[0].circuit === 'fuzz', w.pedals);
    });

    await section('F after the door', async () => {
      await setup('F', { x: 44, y: 15, facing: 'up', flags: { ...LISTED, ...on('ch07_neck', 'ch07_hubcap', 'ch07_laneStop') }, laid: { ...EAST, ...NORTH, ...WEST, ...SOUTH }, items: ['osmium_neck', 'hubcap'] });
      await goTo(18, 14, 'F to the forge');
      await touch('forge', 'F the first pedal', { until: (q) => idleOnMap(q) && q.snap.flags.ch07_split === true, timeout: 90_000 });
      await goTo(44, 15, 'F the door');
      let p = await probe();
      await interact(ent(p, 'door').x, ent(p, 'door').y, 'F the walkthrough', { settle: false });
      p = await drive('F the armory', (q) => q.snap.map === 'ch07_armory' && idleOnMap(q), { timeout: 120_000 });
      await goTo(1, 27, 'F thinks again');
      await goTo(0, 27, 'F straight back out', { until: (q) => q.snap.map === 'ch07_field' });
      p = await driveIdle('F outside');
      check('F out again, with the door open', p.snap.map === 'ch07_field' && p.snap.flags.ch07_doorOpen === true && !p.snap.flags.cyan && party(p.snap).includes('shannon'), party(p.snap));
      // The dog's clipboard: WELD is a row on it.
      const dog = ent(await probe(), 'bajonka');
      await interact(dog.x, dog.y, 'F the dog', { settle: false });
      await drive('F the clipboard', (q) => isOpen('menu')(q.ui && q.ui.top), { predFirst: true, timeout: 30_000 });
      await pickLabel('WELD');
      let t = await topWhen('F the forge', isOpen('weld'));
      check('F WELD is on the clipboard', t.page === 'weld' && !t.guided, t);
      check('F Mark II takes more SCRAP than there is, and Shannon brought her own', t.rows.map((r) => r.id).join() === 'phoenix' && t.rows[0].disabled && t.rows[0].reason === 'It takes 16 SCRAP.', t.rows);
      await pickRow('F WELD on it anyway', 'row', (r) => r.id === 'phoenix');
      check('F and no is no', member((await probe()).snap, 'phoenix').equip.instrument === 'salvaged_synth');
      await press('cancel');
      await sleep(60);
      // A pedal that is not one of the thirteen.
      await press('right');
      await sleep(60);
      await press('confirm');
      await sleep(60);
      t = await topWhen('F SOLDER', (q) => isOpen('weld')(q) && q.page === 'solder');
      await pickRow('F a cap', 'row', (r) => r.id === 'cap');
      t = await pickRow('F SOLDER on one', 'row', (r) => r.id === 'SOLDER');
      check('F one part is not enough', isOpen('weld')(t) && t.picked.length === 1 && !!t.note, t);
      await pickRow('F a diode', 'row', (r) => r.id === 'diode');
      t = await pickRow('F SOLDER anyway', 'row', (r) => r.id === 'SOLDER');
      let v = await vars();
      check('F it works wrong', v.pedals.length === 2 && /works wrong/.test(t.note), { note: t.note, pedals: v.pedals });
      await d.shot('ch7w_wrong_pedal');
      // On a board, and off it, and apart.
      await press('cancel');
      await sleep(60);
      await press('right');
      await sleep(60);
      t = await top();
      if (t.page !== 'board') { await press('right'); await sleep(60); t = await top(); }
      check('F the boards', t.page === 'board' && t.rows.map((r) => r.id).join() === 'lucky,phoenix,diego', t);
      await press('confirm');
      await sleep(60);
      await press('confirm');
      await sleep(60);
      t = await top();
      check('F Lucky, the first space', t.filling && t.filling.who === 'lucky', t);
      const wrong = v.pedals[1].id;
      await pickRow('F in it goes', 'row', (r) => r.id === wrong);
      await d.shot('ch7w_board');
      v = await vars();
      check('F it is on Lucky\'s board', v.board.lucky[0] === wrong, v.board);
      await press('cancel');
      await sleep(60);
      for (let i = 0; i < 4 && (await top()).page !== 'pedals'; i++) { await press('left'); await sleep(60); }
      await pickRow('F apart', 'row', (r) => r.id === wrong);
      v = await vars();
      check('F parts again, and off the board', v.pedals.length === 1 && v.parts.cap === 1 && v.parts.diode === 1 && v.parts.blank === 1 && !v.board.lucky[0], v);
      for (let i = 0; i < 12 && !idleOnMap(await probe()); i++) { await press('cancel'); await sleep(150); }
      // CYAN, on and off, at a rock.
      await driveIdle('F put away');
      await goTo(37, 25, 'F south');
      await goTo(27, 25, 'F to the rock');
      const stance = [];
      const labels = [];
      planFn = (b) => {
        const me = b.party.find((c) => c.uid === b.actor);
        const foe = b.enemies.find((e) => e.present && !e.ko && e.hp > 0) || {};
        if (me && me.id === 'phoenix') {
          const row = b.riffs.find((e) => e.id === 'cyan');
          if (row) labels.push(row.name);
          if (row && !row.disabled && stance.length < 2) { stance.push(b.round); return { cmd: 'riff', entry: 'cyan' }; }
        }
        return stance.length < 2 ? { cmd: 'tune' } : { cmd: 'strum', target: foe.uid };
      };
      answer = { 'Leave it': 1 };
      p = await touch('cop_rock', 'F the rock', { until: (q) => idleOnMap(q) && q.snap.flags.ch07_copDown === true, timeout: 300_000 });
      check('F CYAN on, and CYAN off', labels.some((l) => /ON/.test(l)) && labels.some((l) => /OFF/.test(l)), labels);
      check('F Phoenix is Phoenix after it', !p.snap.flags.cyan && member(p.snap, 'phoenix').hp > 0, p.snap.flags.cyan);
      check('F the sunglasses are evidence', (await vars()).parts.blank === 2 && !p.entities.some((e) => e.id === 'cop_rock'), (await vars()).parts);
      // The door again is a door, not the scene again.
      await goTo(37, 25, 'F back east');
      await goTo(44, 15, 'F the door again');
      const n = seen.length;
      p = await probe();
      await interact(ent(p, 'door').x, ent(p, 'door').y, 'F the open door', { settle: false });
      await drive('F the armory, again', (q) => q.snap.map === 'ch07_armory' && idleOnMap(q), { timeout: 60_000 });
      check('F one minute was one minute', !since(n, 'phoenix', "doesn't want to"));
    });

    await section('G the Repo-Mech, lost and won', async () => {
      await setup('G', { from: REPO, map: 'ch07_field', x: 19, y: 13, facing: 'up', page: true });
      answer = { 'Is it done?': 1 };
      let n = seen.length;
      let p = await touch('sticky_forge', 'G not yet');
      check('G not yet is allowed', since(n, 'narrator', 'He was not going to stop either way.') && !p.snap.flags.ch07_repoMech);
      answer = { 'Is it done?': 0 };
      planFn = () => ({ cmd: 'tune' });
      await ev(() => { for (const m of window.__slime.state.party.members) m.hp = 1; });
      p = await touch('sticky_forge', 'G TUNE and nothing else', { until: (q) => q.scene === 'GameOver', timeout: 400_000, drive: { predFirst: true, allowGameOver: true } });
      check('G it can be lost', p.scene === 'GameOver', p.scene);
      // One clause, over and over. It is accepted, and accepted, and there are still three other people in the band.
      const said = [];
      planFn = (b) => {
        const plan = ch7Plan(b);
        const me = b.party.find((c) => c.uid === b.actor);
        if (b.id !== 'ch07_repo_mech' || !me || me.id !== 'lucky' || plan.entry !== 'terms') return plan;
        said.push(b.round);
        return { ...plan, clauses: ['void_where'] };
      };
      p = await drive('G CONTINUE', idleOnMap, { allowGameOver: true, timeout: 60_000 });
      check('G back at the forge, before it', p.snap.map === 'ch07_field' && !p.snap.flags.ch07_guitarBorn && party(p.snap).includes('shannon'), party(p.snap));
      await ev(() => { for (const m of window.__slime.state.party.members) m.level = 26; window.__slime.state.party.healAll(); });
      p = await touch('sticky_forge', 'G the same sentence', { until: (q) => idleOnMap(q) && q.snap.flags.ch07_guitarDone === true, timeout: 600_000 });
      check('G one sentence is enough, slowly', said.length >= 3 && member(p.snap, 'lucky').equip.instrument === 'hubcap_guitar', said);
      n = seen.length;
      p = await touch('mark_a', 'G the marks are gone', { until: idleOnMap }).catch(() => probe());
      check('G and the marks went with the walker', !ent(p, 'mark_a'), !!ent(p, 'mark_a'));
    });

    await section('H the scene, out of order', async () => {
      let p = await setup('H', { from: REPO, map: 'ch07_field', x: 19, y: 20, facing: 'up', flags: { ch07_sceneStudyDone: false, ch07_sceneStudy: false } });
      answer = { Places: 1 };
      await touch('mark_a', 'H not now');
      check('H not now is allowed', !(await probe()).snap.flags.ch07_sceneStudyDone);
      answer = { Places: 0 };
      // Lucky hits everything, whoever's line it is, and nobody else does anything.
      let back = 0;
      const was = {};
      planFn = (b) => {
        for (const e of b.enemies) { if (was[e.uid] === 0 && e.hp > 0) back += 1; was[e.uid] = e.hp; }
        const me = b.party.find((c) => c.uid === b.actor);
        const foe = b.enemies.filter((e) => e.present && !e.ko && e.hp > 0).sort((x, y) => x.hp - y.hp)[0] || {};
        return me && me.id === 'lucky' ? { cmd: 'riff', entry: 'terms', target: foe.uid } : { cmd: 'tune' };
      };
      const n = seen.length;
      p = await touch('mark_a', 'H one person does all of it', { until: (q) => idleOnMap(q) || q.scene === 'GameOver', timeout: 400_000, drive: { allowGameOver: true } });
      check('H one person cannot', !p.snap.flags.ch07_sceneStudyDone && since(n, 'shannon', 'We lost the light. Again?'), { back, scene: p.scene });
      check('H and it is only a scene', p.scene === 'Explore' && party(p.snap).length >= 4, p.scene);
    });

    await section('I the clipboard', async () => {
      const after = REPO.party.filter((m) => m.id !== 'shannon').map((m) => (m.id === 'lucky' ? { ...m, equip: { ...m.equip, instrument: 'hubcap_guitar' } } : m));
      await setup('I', { from: { ...REPO, party: after }, map: 'ch07_field', x: 21, y: 12, facing: 'up', flags: { ch07_repoMech: true, ch07_guitarBorn: true, ch07_guitarDone: true, ch07_welding: false, bench_sticky: false } });
      await goTo(21, 11, 'I to the shuttle');
      await press('up');
      await drive('I the clipboard', (q) => isOpen('menu')(q.ui && q.ui.top) && q.ui.top.labels[0] === 'Slap it', { predFirst: true, timeout: 120_000 });
      for (const label of ['Slap it', 'Sign it']) {
        const t0 = await top();
        for (let i = 0; i < 4 && (await top()).selected !== t0.labels.indexOf(label); i++) { await press('down'); await sleep(40); }
        await press('confirm');
        await sleep(250);
        const t = await top();
        check(`I ${label}: no`, isOpen('menu')(t) && t.labels[0] === 'Slap it', t);
      }
      const n = seen.length;
      let p = await drive('I all nine pages', (q) => q.snap.map === 'ch07_shuttle' && idleOnMap(q) && q.snap.flags.ch07_readIt === true, { timeout: 300_000 });
      check('I read, in the end', since(n, 'shannon', 'You read it this time.'));
      // Her clipboard, past the last page.
      const dog = ent(p, 'bajonka');
      const read = async (label) => {
        await interact(dog.x, dog.y, label, { settle: false });
        await drive(label, (q) => isOpen('menu')(q.ui && q.ui.top), { predFirst: true, timeout: 30_000 });
        await pickLabel('READ');
        return topWhen(`${label}: open`, isOpen('agreement'));
      };
      let t = await read('I the thicker one');
      check('I it opens on page one, and it is long', t.at === 0 && t.count > 10 && !t.doc, { at: t.at, count: t.count });
      await d.shot('ch7w_read_one');
      await press('left');
      await sleep(80);
      check('I nothing before page one', (await top()).at === 0);
      const m = seen.length;
      await sleep(200);
      await press('confirm');
      await sleep(200);
      p = await drive('I the first no', (q) => isOpen('agreement')(q.ui && q.ui.top) && q.snap.flags.ch07_firstNo === true, { predFirst: true, timeout: 90_000 });
      t = await top();
      check('I the marriage rider, and the first no', since(m, 'lucky', "I can't marry a dog.") && t.kind === 'rider', t);
      await d.shot('ch7w_rider');
      await press('cancel');
      await sleep(100);
      answer = {};
      p = await drive('I put away', idleOnMap, { timeout: 60_000 }).catch(() => probe());
      check('I and it is said once', p.snap.flags.ch07_firstNo === true);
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
