#!/usr/bin/env node
// Chapter 5, the wrong-path twin of tests/chapter5.mjs (docs/chapters/CH05_DESIGN.md "Tests").
//
// (A) The room is loud: three anomalies, the Noise Complaint once, and nothing else. (B) The closet one tuft short,
// and the toaster put off. (C) The puddle: caught by every line in the hall and in the living room, back to the last
// gap each time, and "No hands." (D) The audit lost on fragments, CONTINUE at the door, then won on sentences that
// never answer the question. (E) A save with no Chapter 4 credit and no money. (F) The midpoint save opened again: Day 21.
// (G) The errand refused, the bins in the wrong order, the Boiler left alone, nobody at the shelf, and no Chapter 4
// credit. (H) A loud riff pressed on the stairs. (I) Every wrong by-law, case and stamp, and the grievance filed
// without a look in Options. (J) The Dozen lost, CONTINUE in the closet, won by LISTENing, the slap missed, and the
// last walk not taken.
//
// Unlike the honest run this suite is allowed to arrange things. A section starts from the Chapter 5 start save
// (tests/fixtures/ch05_start.json) with the flags of the real midpoint save (tests/fixtures/ch05_mid.json) up to the
// place it needs, and stands the band there. From G on it starts from the midpoint save itself. Inside a section every step is a key press.
//
//   node tests/chapter5_wrong.mjs               (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   CH5W_ONLY=A,C node tests/chapter5_wrong.mjs only those sections (by letter)
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, openGame, makeDriver, mansionPlan, idleOnMap, qty, sleep, GameOverSignal } from './lib/harness.mjs';
import { PAGES } from '../src/engine/Paperwork.js';

const pos2 = (p) => p.player && [p.player.x, p.player.y];
const START = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch05_start.json'), 'utf8'));
const MID = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch05_mid.json'), 'utf8'));
const ONLY = process.env.CH5W_ONLY ? new Set(process.env.CH5W_ONLY.split(',').map((s) => s.trim())) : null;

// Where in the chapter a midpoint flag is set. A section asks for "everything up to and including the fur".
const PLACES = ['start', 'fur', 'hum', 'confession', 'door', 'audit'];
const NAMED = [
  [/^(ch5Started|visited_ch05_apartment|ch05_meterTaught|ch05_harvest)$/, 'start'],
  [/^(looked_ch05_apartment_|looked_ch05_hall_|visited_ch05_hall$|ch05_got_tuft_|ch05_dogOut$|ch05_shannonUp$|ch05_coldWar$|ch05_furDone$)/, 'fur'],
  [/^(visited_ch05_closet$|looked_ch05_closet_|ch05_grid$|ch05_hummed$|ch05_puddle$|ch05_red$)/, 'hum'],
  [/^(ch05_underBox|ch05_confessed|cyan)$/, 'confession'],
  [/^(ch05_stickyOut|ch05_atDoor)$/, 'door'],
  [/^(ch05_audited|ch05_midpoint)$/, 'audit'],
];
const flagsThrough = (through) => {
  const out = { ...START.flags };
  for (const [k, v] of Object.entries(MID.flags)) {
    if (START.flags[k] === v) continue;
    const at = NAMED.find(([re]) => re.test(k));
    if (!at) throw new Error(`chapter5_wrong: the midpoint flag ${k} has no place; add it to NAMED`);
    if (PLACES.indexOf(at[1]) <= PLACES.indexOf(through)) out[k] = v;
  }
  return out;
};

// Days 21 and 29, for the sections after the midpoint.
const DAY21 = { ...MID.flags, ch05_day21: true, ch05_puddle: false, ch05_loophole: true, ch05_catUp: true, ch05_catSeen: true };
const DAY29 = { ...DAY21, ch05_recycled: true, ch05_day29: true, ch05_plate: true, cleared_ch05_second_floor: true, cleared_ch05_recycling: true };

/** Runs in the page, once: the toasts, which the driver does not keep. */
function installFn() {
  if (window.__toasts) return;
  const ui = window.__slime.services.ui;
  window.__toasts = [];
  const orig = ui.toast.bind(ui);
  ui.toast = (text, ...rest) => { window.__toasts.push(String(text)); return orig(text, ...rest); };
}

/** Runs in the page: where the puddle stands. */
function puddleFn() {
  const s = window.__slime;
  const ex = s.explore();
  return {
    scene: s.scene(), map: s.state.map, scans: s.state.vars.ch05_scans || 0, flags: { ...s.state.flags },
    player: ex && ex.player ? { x: ex.player.tileX, y: ex.player.tileY, moving: !!ex.player.moving } : null,
    beams: !!(ex && ex.beams), word: ex && ex.noiseHud ? ex.noiseHud.lit : null,
    busy: !!(ex && (ex.runner.running || ex.lockCount || s.services.ui.isBusy())),
  };
}

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const sections = [];
  const report = { test: 'chapter5_wrong', ok: false, checks: 0, failures, sections, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter5_wrong' });
  const { log } = game;
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok });
    if (!ok) { failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`); log(`FAIL ${name} ${detail !== undefined ? JSON.stringify(detail) : ''}`); }
  };
  const defaultPick = (labels, m) => {
    const l0 = labels[0] || '';
    if (/^PAGE 1 /.test(l0) && m) return m.selected;
    if (l0 === 'New Game') return labels.indexOf('Continue');
    if (/^INITIAL HERE/.test(l0)) return labels.findIndex((l) => /^PAGE 1/.test(l));
    if (l0 === '[Seat the catch]') return labels.indexOf('[Not yet]');
    if (l0 === '[Do]') return 1;
    if (['[Dry the mug]', '[Dry the plate]', '[Plug it in]'].includes(l0)) return 0;
    notes.push(`menu with no policy: ${JSON.stringify(labels)}; picked 0`);
    return 0;
  };
  let planFn = mansionPlan;
  const d = makeDriver(game, { defaultPick, makePlan: (b) => planFn(b), wants: [], notes });
  const { ev, press, drive, driveIdle, goTo, interact, seen, cards } = d;
  const since = (n, who, text) => seen.slice(n).some((l) => (!who || l.who === who) && l.text.includes(text));
  const toasts = () => ev(() => window.__toasts || []);
  const ps = () => ev(puddleFn);

  /** Stand the band at a place in the chapter. */
  const setup = async (label, { through, map, x, y, facing = 'down', flags = {}, vars = {}, idle = true }) => {
    d.uiPlan.length = 0;
    d.resetPlan();
    const late = PLACES.indexOf(through) >= PLACES.indexOf('hum');
    const saveObj = {
      ...START, chapter: 5, map, x, y, facing, flags: { ...flagsThrough(through), ...flags },
      vars: { ...START.vars, deadlineLabel: late ? 'AUDIT' : 'EMBARGO', deadlineValue: late ? 'PENDING' : 'DAY 14/30', ch05SaveBase: MID.vars.ch05SaveBase, ch05_fur: 0, ...vars },
    };
    await ev(async (o) => {
      const s = window.__slime;
      s.cards = null; s.seed = null;
      await s.loadSave(o);
      s.state.slot = 1; // these games are on page 1, the way a loaded one is
      s.state.party.healAll();
    }, saveObj);
    await ev(installFn);
    await ev(() => { window.__toasts.length = 0; });
    return idle ? driveIdle(`${label}: setup`) : null;
  };
  /** The same, after the midpoint: the midpoint save with a later day's flags. */
  const setup2 = async (label, { flags, day, map, x, y, facing = 'down', save = {} }) => {
    d.uiPlan.length = 0;
    d.resetPlan();
    const saveObj = { ...MID, map, x, y, facing, flags, vars: { ...MID.vars, deadlineValue: `DAY ${day}/30` }, ...save };
    await ev(async (o) => { const s = window.__slime; await s.loadSave(o); s.state.slot = 1; s.state.party.healAll(); }, saveObj);
    await ev(installFn);
    await ev(() => { window.__toasts.length = 0; });
    return driveIdle(`${label}: setup`);
  };
  const section = async (name, fn) => {
    if (ONLY && !ONLY.has(name.split(' ')[0])) return;
    const t0 = Date.now();
    const before = failures.length;
    const made = checks.length;
    try { await fn(); } catch (err) {
      failures.push(`${name}: ${err instanceof GameOverSignal ? `game over: ${err.where}` : `threw: ${err && err.stack ? err.stack.split('\n').slice(0, 4).join(' | ') : err}`}`);
      try { await d.shot(`ch5w_fail_${name.replace(/\W+/g, '_')}`, { freeze: false }); } catch { /* the page may be gone */ }
    }
    planFn = mansionPlan;
    await ev(() => { const s = window.__slime; s.seed = null; s.cards = null; s.hush = null; s.slap = null; s.paperwork = null; }).catch(() => {});
    sections.push({ name, ok: failures.length === before, checks: checks.length - made, ms: Date.now() - t0 });
    log(`${failures.length === before ? 'ok  ' : 'FAIL'} ${name} (${Date.now() - t0} ms)`);
  };

  try {
    await d.boot();

    // ==== A: the room is loud ================================================================================
    await section('A three anomalies', async () => {
      const n0 = seen.length;
      let p = await setup('A', { through: 'start', map: 'ch05_apartment', x: 2, y: 4 });
      const money = p.snap.money;
      const seenAt = [];
      const cable = async (n) => { // up and down the lead on the floor: a letter a step
        for (let i = 0; i < 200 && (p.snap.vars.ch05_anomalies || 0) < n; i++) { await press(i % 2 ? 'left' : 'right'); p = await driveIdle(`A the lead, to anomaly ${n}`); }
        seenAt.push((await ps()).word);
      };
      await cable(1);
      check('A the first anomaly: reviewed, not music, and nothing else', p.snap.vars.ch05_anomalies === 1 && qty(p.snap, 'noise_complaint') === 0, p.snap.vars);
      await cable(2);
      check('A the second: still nothing', p.snap.vars.ch05_anomalies === 2 && qty(p.snap, 'noise_complaint') === 0, p.snap.vars);
      await cable(3);
      check('A the third: a piece of paper under the front door', p.snap.vars.ch05_anomalies === 3 && qty(p.snap, 'noise_complaint') === 1 && since(n0, 'narrator', 'A piece of paper comes under the front door.'), p.snap.vars);
      await cable(4);
      check('A the fourth brings no second one', p.snap.vars.ch05_anomalies === 4 && qty(p.snap, 'noise_complaint') === 1, p.snap.vars);
      check('A the word drops to half after each, not to nothing', seenAt.every((n) => n >= 3 && n <= 6), seenAt);
      check('A it cannot be paid: the money has not moved', p.snap.money === money, p.snap.money);
      check('A and the band is still on the floor, on Day 14', p.deadline === 'EMBARGO: DAY 14/30' && p.scene === 'Explore', p.deadline);
    });

    // ==== B: one tuft short, and the toaster can wait ========================================================
    await section('B the closet, early', async () => {
      const n0 = seen.length;
      const all = flagsThrough('fur');
      let p = await setup('B', { through: 'fur', map: 'ch05_hall', x: 4, y: 5, flags: { ch05_furDone: false, ch05_got_tuft_5: false }, vars: { ch05_fur: 5 } });
      p = await interact(2, 3, 'B the closet with five');
      check('B five is not six', p.snap.map === 'ch05_hall' && since(n0, 'lucky', 'It needs six tufts. I have 5.'), seen.slice(n0));
      p = await setup('B2', { through: 'fur', map: 'ch05_closet', x: 7, y: 8, flags: { ...all, visited_ch05_closet: true }, vars: { ch05_fur: 6 } });
      await press('down'); await driveIdle('B the toaster');
      for (let i = 0; i < 2; i++) { await press('confirm'); p = await driveIdle('B [Not yet]'); }
      check('B [Not yet], twice: nobody hums', p.snap.map === 'ch05_closet' && !p.snap.flags.ch05_hummed && d.menus.filter((m) => m.labels[0] === '[Seat the catch]').length >= 2, p.snap.map);
    });

    // ==== C: the puddle, caught ==============================================================================
    await section('C every line', async () => {
      const step = { U: 'up', D: 'down', L: 'left', R: 'right' };
      const still = async () => { for (let i = 0; i < 800; i++) { const x = await ps(); if (x.scene === 'Explore' && x.player && !x.player.moving && !x.busy) return x; await sleep(8); } throw new Error('C the puddle never settled'); };
      /** From a gap onto open floor, and wait there for the line. */
      const caught = async (name, map, [gx, gy], route) => {
        await setup(`C ${name}`, { through: 'hum', map, x: gx, y: gy, flags: { ch05_underBox: true } });
        await still();
        const s0 = (await ps()).scans;
        for (const ch of route) { await press(step[ch]); await sleep(20); await still(); if ((await ps()).scans > s0) break; }
        let x = await still();
        const t0 = Date.now();
        while (x.scans === s0 && Date.now() - t0 < 20_000) { await sleep(20); x = await ps(); }
        await sleep(150);
        x = await still();
        check(`C ${name}: scanned, and back under the last gap`, x.scans === s0 + 1 && x.map === map && x.player.x === gx && x.player.y === gy && (await toasts()).includes('UNCLASSIFIED LIQUID.'), { scans: x.scans - s0, player: x.player });
      };
      await caught('the first line', 'ch05_hall', [2, 3], 'DRR');
      await caught('the second line', 'ch05_hall', [9, 4], 'R');
      await caught('the third line', 'ch05_hall', [12, 8], 'U');
      await caught('the last line, with nobody talking over it', 'ch05_hall', [12, 8], 'DDR');
      await caught('the living room, from the door', 'ch05_apartment', [0, 11], 'RR');
      await caught('the living room, from the armchair', 'ch05_apartment', [3, 6], 'D');
      // The box is cover, so it comes up over the floor Lucky is on: never at the top, however low on the screen they are.
      for (const [map, x, y] of [['ch05_hall', 12, 10], ['ch05_apartment', 0, 11]]) {
        await setup(`C the box, ${map}`, { through: 'hum', map, x, y, flags: { ch05_underBox: true } });
        const boxes = [];
        for (const t0 = Date.now(); Date.now() - t0 < 25_000 && boxes.length < 3;) {
          const b = await ev(() => { const l = window.__slime.services.ui._live; return l && l.state === 'complete' ? { text: l.runs.map((r) => r.text).join(' '), top: !!l.atTop } : null; });
          if (b && !boxes.some((o) => o.text === b.text)) boxes.push(b);
          await sleep(40);
        }
        check(`C ${map}: with Lucky low on the screen, the text box is down there with them`, boxes.length === 3 && boxes.every((b) => !b.top), boxes);
      }
      // Nothing is counted against anyone: a scan is a scan.
      const n0 = seen.length;
      await setup('C hands', { through: 'hum', map: 'ch05_hall', x: 8, y: 4, facing: 'right', flags: { ch05_underBox: true } });
      await press('confirm');
      const p = await driveIdle('C no hands');
      check('C the shoe rack: "No hands."', since(n0, 'narrator', 'No hands.') && p.snap.flags.ch05_puddle === true, seen.slice(n0));
      check('C a puddle makes no sound: no word on the wall', (await ps()).word === null, null);
    });

    // ==== D: the audit, lost and then won badly ==============================================================
    await section('D the audit', async () => {
      const n0 = seen.length;
      await setup('D', { through: 'hum', map: 'ch05_apartment', x: 5, y: 7, facing: 'right', flags: { ch05_underBox: true }, idle: false });
      await ev(() => { window.__slime.cards = 'fragment'; window.__slime.seed = 3; });
      // The rug is a gap away, and somebody is always watching the floor: press on until it takes.
      for (let i = 0; i < 60 && !(await ps()).flags.ch05_confessed; i++) { await press('right'); await sleep(60); }
      let p = await drive('D the confession -> the audit -> FINDINGS 100', (q) => q.scene === 'GameOver', { predFirst: true, allowGameOver: true, timeout: 400_000 });
      check('D fragments lose it: the lease is void', p.scene === 'GameOver' && since(n0, 'kevin', 'My form does not have a box for that.') && !since(n0, 'kevin', 'My... my metrics?'), seen.slice(n0).filter((l) => l.who === 'kevin').map((l) => l.text));
      const auto = await ev(() => { const s = window.__slime; s.cards = 'any'; s.seed = 3; return true; });
      const n1 = seen.length;
      p = await drive('D CONTINUE -> the door', (q) => q.scene === 'Battle' && q.battle && q.battle.menu && q.battle.menu.kind === 'cards', { predFirst: true, allowGameOver: true, timeout: 120_000 });
      check('D TRY AGAIN is the checkpoint at the door: Kevin again, and not the confession', auto && p.snap.flags.ch05_atDoor === true && since(n1, 'kevin', 'I am here to evict you.') && !since(n1, 'phoenix', 'I am optimized.'), seen.slice(n1));
      check('D and he starts over', p.battle.menu.cards.every((c) => !c.heard), p.battle.menu.cards);
      p = await drive('D sentences about something else -> Day 21', (q) => q.snap.flags.ch05_catSeen === true && idleOnMap(q), { allowGameOver: true, timeout: 150_000 });
      check('D sentences that miss the question still close the ticket', since(n1, 'kevin', 'My... my metrics?') && since(n1, 'kevin', 'Ticket closed.'), seen.slice(n1).filter((l) => l.who === 'kevin').map((l) => l.text));
      const end = await ev(() => JSON.parse(localStorage.getItem('smfos.save.1')));
      check('D the same midpoint save, four dollars and all', end && end.flags.ch05_midpoint === true && end.money === START.money && end.party.find((m) => m.id === 'lucky').nodes.includes('puddle'), end && end.money);
    });

    // ==== E: a save that skipped what it could ===============================================================
    await section('E no credit, no money', async () => {
      const n0 = seen.length;
      const lean = { ...START, money: 0, inventory: START.inventory.filter((e) => !/^credit_|^challah$/.test(e.id)) };
      await ev((o) => { localStorage.clear(); localStorage.setItem('smfos.save.1', JSON.stringify(o)); }, lean);
      await d.boot();
      const p = await driveIdle('E CONTINUE -> ch05_start');
      check('E Chapter 5 opens on a save with no credits and no money', p.snap.chapter === 5 && p.snap.flags.ch05_harvest === true && p.snap.money === 0 && qty(p.snap, 'challah') === 1 && since(n0, 'lucky', "...It's right."), { chapter: p.snap.chapter, money: p.snap.money });
      const q = await interact(12, 13, 'E the front door');
      check('E and plays', idleOnMap(q) && q.snap.map === 'ch05_apartment', q.snap.map);
    });

    // ==== F: the midpoint save, opened again =================================================================
    await section('F the midpoint, opened again', async () => {
      await ev((o) => { localStorage.clear(); localStorage.setItem('smfos.save.1', JSON.stringify(o)); }, MID);
      const c0 = cards.length;
      const n0 = seen.length;
      await d.boot();
      const p = await drive('F CONTINUE -> Day 21', (q) => q.snap.flags.ch05_catSeen === true && idleOnMap(q), { timeout: 120_000 });
      check('F the midpoint save goes on to Day 21', p.deadline === 'EMBARGO: DAY 21/30' && cards.slice(c0).some((c) => c.text === 'DAY 21') && since(n0, 'phoenix', 'Welcome to sprint planning.'), p.deadline);
      check('F and does not hold the audit again', !since(n0, 'kevin', '') && p.snap.money === MID.money, seen.slice(n0, n0 + 4));
    });

    // ==== G: the errand, refused =============================================================================
    await section('G the errand refused', async () => {
      let p = await setup2('G', { flags: DAY21, day: 21, map: 'ch05_apartment', x: 11, y: 11 });
      p = await goTo(12, 13, 'G the front door', { until: (q) => q.snap.map === 'ch05_stairs' });
      p = await driveIdle('G the landing');
      p = await goTo(7, 1, 'G straight back in', { until: (q) => q.snap.map === 'ch05_apartment' });
      p = await driveIdle('G home, with nothing recycled');
      check('G home early: it is still Day 21, and nobody moves the calendar', p.snap.map === 'ch05_apartment' && p.deadline === 'EMBARGO: DAY 21/30' && !p.snap.flags.ch05_day29, p.deadline);
      // The bins, out of order, on a save that never found the Chapter 4 credit.
      const n0 = seen.length;
      p = await setup2('G2', { flags: { ...DAY21, cleared_ch05_second_floor: true, cleared_ch05_recycling: true }, day: 21, map: 'ch05_stairs', x: 7, y: 23, save: { inventory: MID.inventory.filter((e) => !/^credit_/.test(e.id)) } });
      p = await interact(9, 21, 'G PAPER first');
      check('G PAPER before BOTTLES: the cups are not paper', since(n0, 'narrator', 'The cups are not paper.') && qty(p.snap, 'credit_ch05') === 0, seen.slice(n0));
      p = await interact(0, 24, 'G [Do not]');
      check('G DO NOT, and Lucky does not', !p.snap.flags.ch05_boilerDone && idleOnMap(p) && p.snap.map === 'ch05_stairs', p.scene);
      p = await interact(8, 21, 'G BOTTLES');
      p = await interact(9, 21, 'G PAPER');
      check('G both credits out of one bin', qty(p.snap, 'credit_ch05') === 1 && qty(p.snap, 'credit_ch04') === 1 && since(n0, 'narrator', 'THE ROOT CANALS, WITHDREW.'), p.snap.inventory);
      p = await goTo(7, 1, 'G home', { until: (q) => q.snap.map === 'ch05_apartment' });
      p = await drive('G the stand-up', (q) => q.snap.flags.ch05_plate === true && idleOnMap(q), { timeout: 120_000 });
      check('G Day 29 without the Boiler, and without anybody at the shelf', p.deadline === 'EMBARGO: DAY 29/30' && !p.snap.flags.ch05_saidNo && !p.snap.flags.ch05_boilerDone, p.deadline);
      check('G she did not wait eight days on a shelf', !p.entities.some((e) => e.id === 'cat'), p.entities.filter((e) => e.id === 'cat'));
    });

    // ==== H: a loud riff, on the stairs ======================================================================
    await section('H the contract, on the stairs', async () => {
      await setup2('H', { flags: DAY21, day: 21, map: 'ch05_stairs', x: 12, y: 4 });
      const loud = (b) => b.riffs.filter((e) => e.disabled && e.reason === 'The contract.').map((e) => e.id);
      let tries = 0;
      planFn = (b) => (loud(b).length && b.commands.some((c) => c.id === 'riff' && !c.disabled) ? { cmd: 'riff', entry: loud(b)[0] } : mansionPlan(b));
      await press('down');
      let p = null;
      for (; tries < 6; tries++) {
        p = await drive('H a RIFF menu', (q) => !!(q.battle && q.battle.menu && q.battle.menu.kind === 'list' && q.battle.menu.items.some((i) => i.disabled && i.reason === 'The contract.')) || (tries < 5 && idleOnMap(q)), { predFirst: true });
        if (p.battle) break;
        await press('down');
      }
      const m = p.battle.menu;
      const at = m.items.findIndex((i) => i.disabled && i.reason === 'The contract.');
      check('H the riffs that make no sound are open, and the rest say why not', m.items.some((i) => !i.disabled) && at >= 0, m.items);
      const before = { round: p.battle.round, actor: p.battle.actor, log: p.battle.log };
      for (let i = 0; i < 12; i++) { const q = await d.probe(); if (q.battle.menu.selected === at) break; await press('down'); await sleep(30); }
      const on = await d.probe();
      await press('confirm');
      await sleep(400);
      p = await d.probe();
      check('H pressed anyway: the menu stays, and nobody has spent a turn', on.battle.menu.selected === at && p.battle.menu && p.battle.menu.kind === 'list' && p.battle.round === before.round && p.battle.actor === before.actor && p.battle.log === before.log, { at, on: on.battle.menu.selected, now: p.battle.menu && p.battle.menu.kind });
      await press('cancel');
      planFn = mansionPlan;
      d.resetPlan();
      p = await driveIdle('H the fight, without it');
      check('H and the fight can be won without them', p.snap.flags.cleared_ch05_second_floor === true, p.scene);
    });

    // ==== I: every wrong answer on the form ==================================================================
    await section('I every wrong stamp', async () => {
      const n0 = seen.length;
      await setup2('I', { flags: { ...DAY29, ch04_linerNotes: false }, day: 29, map: 'ch05_hall', x: 2, y: 4, facing: 'up' });
      await ev(() => { window.__slime.paperwork = 'play'; window.__slime.hush = 'all'; window.__slime.slap = 'hit'; });
      await press('up');
      const pw = () => ev(() => { const s = window.__slime.game.scene.getScene('Paperwork'); return s && s.scene.isActive() ? s.debugState() : null; });
      const when = async (label, pred, timeout = 60_000) => {
        const t0 = Date.now(); let x;
        while (Date.now() - t0 < timeout) {
          x = await pw();
          const p = await d.probe();
          if (p.ui && p.ui.busy && p.ui.top) { await d.handleUi(p); continue; }
          if (pred(x)) return x;
          await sleep(15);
        }
        throw new Error(`timeout: ${label} ${JSON.stringify(x)}`);
      };
      const ready = (part) => (x) => x && x.part === part && x.waiting;
      const go = async (k, part) => { await press(k); await sleep(40); return when(`I ${k}`, ready(part)); };
      const turnTo = async (page) => { for (let i = 0; i < 12; i++) { const x = await pw(); if (x.page === page) return; await go('right', 'A'); } };
      let x = await when('I the form', ready('A'));
      const right = [PAGES.findIndex((q) => q.code === '804-A'), PAGES.findIndex((q) => q.code === '611-C'), PAGES.findIndex((q) => q.code === '212-F')];
      // Every page that is not the answer to anything, two a line, and the mercy after each second one.
      const wrong = PAGES.map((q, i) => i).filter((i) => !right.includes(i));
      const turned = [];
      for (let line = 0; line < 3; line++) {
        for (const page of wrong.slice(line * 2, line * 2 + 2)) { await turnTo(page); x = await go('confirm', 'A'); }
        turned.push(x.page === right[line]);
        await press('confirm');
        await sleep(60);
        x = await when('I the next line', (y) => y && y.waiting && (y.part === 'B' || y.filled.length === line + 1));
      }
      check('I six wrong by-laws, six answers, and she turns the page after every second one', turned.every(Boolean) && wrong.slice(0, 6).every((i) => since(n0, 'shannon', PAGES[i].wrong)), { turned, wrong: wrong.map((i) => PAGES[i].wrong) });
      await go('confirm', 'B');
      await go('up', 'B');
      await go('confirm', 'B');
      check('I both of the parking ones', since(n0, 'shannon', "That's parking.") && since(n0, 'shannon', 'Also parking.'), null);
      await press('up');
      await sleep(40);
      await press('confirm');
      await when('I the pages', (y) => y && y.holding);
      check('I the board is only mentioned by a band that read it', !since(n0, 'lucky', 'They were on the board.'), null);
      for (let i = 1; i <= 5; i++) { await ev(() => window.__slime.services.input.hold('confirm', 1100)); await when(`I stamp ${i}`, (y) => y && y.stamped >= i); }
      await when('I the tray', ready('C'));
      for (let i = 0; i < 4; i++) { await go('confirm', 'C'); await go('down', 'C'); }
      check('I four stamps that are not it', ['We did receive it.', 'So am I.', "It's never not.", "That's for the good ones."].every((t) => since(n0, 'shannon', t)), null);
      await go('confirm', 'C');
      check('I [File it] without a look: she says where it is, once', since(n0, 'shannon', 'Check Options, kid.'), seen.slice(-2));
      await press('confirm');
      const p = await drive('I filed anyway -> the mail slot', (q) => q.snap.flags.ch05_filed === true && q.scene === 'Battle', { predFirst: true, timeout: 120_000 });
      check('I filed without ever opening Options', !p.snap.flags.ch05_sawNotarize && since(n0, 'shannon', "It's greyed out.") && qty(p.snap, 'formal_grievance') === 1, p.snap.flags.ch05_sawNotarize);
    });

    // ==== J: the Dozen, lost; the slap, missed; the walk, not taken ==========================================
    await section('J the Dozen lost', async () => {
      const n0 = seen.length;
      await ev(() => { localStorage.clear(); });
      await setup2('J', { flags: DAY29, day: 29, map: 'ch05_hall', x: 2, y: 4, facing: 'up' });
      await ev(() => { window.__slime.hush = 'none'; window.__slime.slap = 'miss'; });
      await press('up');
      let p = await drive('J ten letters', (q) => q.scene === 'GameOver', { predFirst: true, allowGameOver: true, timeout: 200_000 });
      check('J ten letters is a game over', p.scene === 'GameOver' && !since(n0, 'pete_sub', ''), p.scene);
      // One hand always late, and he listens whenever three are lit.
      let listened = 0;
      planFn = (b) => { if (b.id !== 'ch05_osmium_dozen') return mansionPlan(b); if (b.word && b.word.letters >= 3) { listened++; return { cmd: 'listen' }; } return { cmd: 'hush' }; };
      await ev(() => { const s = window.__slime; s.hush = [1, 1, 0, 1]; window.__asked = []; const a = s.services.audio; const f = a.playMusic; a.playMusic = function (id, ...r) { window.__asked.push(id); return f.call(this, id, ...r); }; });
      const n1 = seen.length;
      p = await drive('J CONTINUE -> the mail slot again', (q) => q.scene === 'Battle' && q.battle && q.battle.menu, { predFirst: true, allowGameOver: true, timeout: 120_000 });
      check('J CONTINUE is the closet, filed: straight to the mail slot, and nothing is filed twice', since(n1, 'narrator', 'The mail slot.') && !since(n1, 'shannon', '') && qty(p.snap, 'formal_grievance') === 1 && p.snap.flags.ch05_filed === true, seen.slice(n1).map((l) => l.text));
      p = await drive('J LISTEN, and the slap missed -> the last minute', (q) => q.snap.flags.ch05_finalMinute === true && idleOnMap(q), { timeout: 400_000 });
      check('J won by LISTENing', listened > 0 && p.snap.flags.ch05_dozenDown === true && qty(p.snap, 'packing_slip') === 1, { listened });
      const asked = await ev(() => window.__asked.filter((s) => /sting/.test(s)));
      check('J not slapped: the A plays, and the fight stays won', asked.join() === 'win_sting_open,win_sting_last' && !p.snap.flags.ch05_slapped && since(n1, 'lucky', "I've wanted to skip that since the van."), asked);
      // The last minute, and nobody walks.
      p = await interact(3, 6, 'J the case, too early');
      check('J the case is shut: two latches', since(n1, 'narrator', 'Lucky knows what they sound like.') && !p.snap.flags.ch05_guitarOut, p.deadline);
      const from = pos2(p);
      p = await drive('J nobody walks', (q) => q.snap.flags.ch05_drained === true && idleOnMap(q), { timeout: 120_000 });
      check('J the clock walks Lucky over at twenty, and it is still void', p.deadline === 'EMBARGO: 00:00:03' && since(n1, 'phoenix', 'This grievance is algorithmically void.') && p.player.x === 12 && qty(p.snap, 'formal_grievance') === 0, { from, now: pos2(p), tag: p.deadline });
      p = await interact(3, 6, 'J the case', { settle: false });
      p = await drive('J the chord -> the title', (q) => q.scene === 'Title', { predFirst: true, timeout: 200_000 });
      const end = await ev(() => JSON.parse(localStorage.getItem('smfos.save.1')));
      check('J the same ending: four dollars, and the word', p.scene === 'Title' && end && end.flags.ch5Complete === true && end.money === 4 && end.words.includes('krrrraaannnggggg'), end && end.money);
    });
  } catch (err) {
    failures.push(err instanceof GameOverSignal ? `game over: ${err.where}` : `threw: ${err && err.stack ? err.stack : err}`);
    try { await d.shot('ch5w_failure', { freeze: false }); } catch { /* the page may be gone */ }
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
