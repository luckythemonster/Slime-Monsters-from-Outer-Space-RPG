#!/usr/bin/env node
// Chapter 6, the wrong-path twin of tests/chapter6.mjs (docs/chapters/CH06_DESIGN.md "Tests").
//
// (A) The Claims Adjuster lost, CONTINUE beside the dog, and won. (B) The Duel with nothing but TUNE, and HEY, MAN.
// (C) The Duel with the band already on the floor: everybody down in the first rounds, and the same ending. (D) The Duel
// with somebody healing every turn. (E) Quitting in the dark. (F) THE DEPOSIT never touched, no money, no Little Guy, and
// asking her before looking. (G) A bag full of gear nobody is wearing. (H) The kanban left alone, the couch in the way,
// the tank refused, the way back down.
//
// Unlike the honest run this suite is allowed to arrange things. A section starts from the Chapter 6 start save
// (tests/fixtures/ch06_start.json) with the flags of the place it needs. Inside a section every step is a key press.
//
//   node tests/chapter6_wrong.mjs               (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   CH6W_ONLY=A,C node tests/chapter6_wrong.mjs only those sections (by letter)
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, openGame, makeDriver, ch2Plan, idleOnMap, has, sleep, GameOverSignal } from './lib/harness.mjs';

const START = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch06_start.json'), 'utf8'));
const ONLY = process.env.CH6W_ONLY ? new Set(process.env.CH6W_ONLY.split(',').map((s) => s.trim())) : null;

const PACKED = { ch6Started: true, ch06_ampsUp: true, ch06_leanTaught: true, visited_ch06_apartment: true };
const LANDING = { ...PACKED, visited_ch06_stairs: true, ch06_leanFight: true, cleared_ch06_landing: true, cleared_ch06_spin_cycle: true, ch06_noticeSeen: true };
const ROOF = { ...LANDING, ch06_adjusted: true, visited_ch06_roof: true, ch06_golem: true, ch06_broadcast: true };
const RIGGED = { ...ROOF, ch06_rigged: true, ch06_onRoof: true };
const LOST = { ...RIGGED, ch06_collided: true, disc2: true };
const NEAR = { deadlineLabel: 'PLANET', deadlineValue: 'NEAR' };

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const sections = [];
  const report = { test: 'chapter6_wrong', ok: false, checks: 0, failures, sections, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter6_wrong' });
  const { log } = game;
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok });
    if (!ok) { failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`); log(`FAIL ${name} ${detail !== undefined ? JSON.stringify(detail) : ''}`); }
  };
  let answer = {};
  const defaultPick = (labels, m) => {
    const l0 = labels[0] || '';
    if (answer[l0] !== undefined) return answer[l0];
    if (/^((PAGE|DISC) \d |INTERMISSION )/.test(l0) && m) return m.selected;
    if (l0 === 'New Game') return labels.indexOf('Continue');
    if (/^INITIAL HERE/.test(l0)) return labels.findIndex((l) => /^(PAGE 1|DISC 2)/.test(l));
    if (['[Kick it loose]', '[Set up]'].includes(l0)) return 0;
    notes.push(`menu with no policy: ${JSON.stringify(labels)}; picked 0`);
    return 0;
  };
  let planFn = ch2Plan;
  const d = makeDriver(game, { defaultPick, makePlan: (b) => planFn(b), wants: [], notes });
  const { ev, press, drive, driveIdle, goTo, interact, seen, inserts } = d;
  const since = (n, who, text) => seen.slice(n).some((l) => (!who || l.who === who) && l.text.includes(text));
  const model = () => ev(() => { const b = window.__slime.services.battle; const m = b && b.model; if (!m) return null; const k = m.enemies().find((c) => c.id === 'kurt'); return { round: m.round, dealt: m.dealt, bar: k ? k.bar.value : null, wiped: !!m.wipeFired, party: m.party().map((c) => [c.id, c.hp, !!c.ko]) }; });
  const held = () => ev(() => JSON.parse(window.__slime.state.checkpoint));
  const save1 = () => ev(() => JSON.parse(localStorage.getItem('smfos.save.1')));
  const lean = () => ev(() => { const ex = window.__slime.explore(); return ex && ex.lean ? ex.lean.debug() : null; });
  const note = async (label) => { const l = await lean(); await ev(() => { window.__slime.explore().lean.clock.ms = 11_800; }); for (let i = 0; i < 200; i++) { const now = await lean(); if (now && now.flips !== l.flips && !now.busy) return driveIdle(`${label}: after the note`); await sleep(50); } throw new Error(`${label}: no note`); };

  /** Stand the band at a place in the chapter. */
  const setup = async (label, { map, x, y, facing = 'down', flags = {}, vars = {}, save = {}, idle = true, hp = null, page = false }) => {
    d.uiPlan.length = 0; answer = {}; inserts.length = 0;
    d.resetPlan();
    const o = { ...START, chapter: 6, map, x, y, facing, ...save, flags: { ...START.flags, ...flags }, vars: { ...START.vars, ch06SaveBase: START.vars.saveCount, ...NEAR, ...vars } };
    await ev(async ([obj, low, write]) => {
      const s = window.__slime;
      s.seed = null; s.beat = 'on'; s.lean = null;
      if (write) localStorage.setItem('smfos.save.1', JSON.stringify(obj));
      await s.loadSave(obj);
      s.state.slot = 1; // these games are on page 1, the way a loaded one is
      s.state.party.healAll();
      if (low) for (const m of s.state.party.members) m.hp = low;
    }, [o, hp, page]);
    return idle ? driveIdle(`${label}: setup`) : null;
  };
  const dark = (label) => drive(label, (q) => q.scene === 'Intermission' || q.snap.flags.disc2 === true, { predFirst: true, timeout: 300_000 });
  const section = async (name, fn) => {
    if (ONLY && !ONLY.has(name.split(' ')[0])) return;
    const t0 = Date.now();
    const before = failures.length;
    const made = checks.length;
    try { await fn(); } catch (err) {
      failures.push(`${name}: ${err instanceof GameOverSignal ? `game over: ${err.where}` : `threw: ${err && err.stack ? err.stack.split('\n').slice(0, 4).join(' | ') : err}`}`);
      try { await d.shot(`ch6w_fail_${name.replace(/\W+/g, '_')}`, { freeze: false }); } catch { /* the page may be gone */ }
    }
    planFn = ch2Plan;
    d.onBattleMenu = null;
    sections.push({ name, ok: failures.length === before, checks: checks.length - made, ms: Date.now() - t0 });
    log(`${failures.length === before ? 'ok  ' : 'FAIL'} ${name} (${Date.now() - t0} ms)`);
  };
  /** Into the asteroid from the card, whatever the section did to get there. */
  const ashore = async (label) => {
    await drive(`${label}: the card`, (q) => q.scene === 'Intermission', { predFirst: true });
    for (let i = 0; i < 100; i++) { const w = await ev(() => { const s = window.__slime.game.scene.getScene('Intermission'); return !!(s && s.waiting); }); if (w) break; await sleep(30); }
    await press('confirm');
    return drive(`${label}: the debris`, (q) => q.snap.map === 'ch06_asteroid' && q.snap.flags.ch06_debris === true && idleOnMap(q), { timeout: 60_000 });
  };

  try {
    await d.boot();

    await section('A the Claims Adjuster, lost and won', async () => {
      await setup('A', { map: 'ch06_stairs', x: 9, y: 4, flags: LANDING, vars: { deadlineValue: 'FAR' }, page: true });
      let p = await interact(7, 2, 'A Bajonka');
      const n0 = seen.length;
      planFn = () => ({ cmd: 'tune' });
      p = await goTo(11, 3, 'A the door', { until: (q) => q.scene === 'Battle', eager: true });
      p = await drive('A TUNE and nothing else', (q) => q.scene === 'GameOver', { predFirst: true, allowGameOver: true, timeout: 400_000 });
      check('A it can be lost', p.scene === 'GameOver' && !since(n0, 'adjuster', 'ACT OF GOD.'), p.scene);
      planFn = ch2Plan;
      p = await drive('A CONTINUE', idleOnMap, { allowGameOver: true, timeout: 60_000 });
      check('A back beside the dog, and the door is still measured', p.snap.map === 'ch06_stairs' && !p.snap.flags.ch06_adjusted && p.entities.some((e) => e.id === 'adjuster'), p.snap.map);
      const n1 = seen.length;
      p = await goTo(11, 3, 'A the door again', { until: (q) => q.snap.flags.ch06_adjusted === true });
      p = await driveIdle('A won');
      check('A ACT OF GOD', p.snap.flags.ch06_adjusted === true && since(n1, 'adjuster', 'I will put: ACT OF GOD.') && p.deadline === 'PLANET: NEAR', p.deadline);
    });

    await section('B the Duel, TUNE, and HEY, MAN', async () => {
      await setup('B', { map: 'ch06_roof', x: 12, y: 15, facing: 'up', flags: RIGGED, idle: false });
      let talked = false;
      const bars = {};
      d.onBattleMenu = async () => { const m = await model(); if (m) bars[m.round] = m.bar; };
      planFn = (b) => { if (b.actor === 'diego' && !talked && b.commands.some((c) => c.id === 'talk' && !c.disabled)) { talked = true; return { cmd: 'talk', entry: 'hey_man', target: 'kurt' }; } return { cmd: 'tune' }; };
      await drive('B the fight', (q) => q.scene === 'Battle' && !!(q.battle && q.battle.menu), { predFirst: true });
      await drive('B the last line', (q) => !!(q.battle && q.battle.menu && q.battle.menu.items && q.battle.menu.items[0] && q.battle.menu.items[0].id === 'finale'), { predFirst: true, timeout: 300_000 });
      const dealt = (await model()).dealt;
      check('B nobody hit him, and it reads 100', dealt === 0 && (await model()).bar === 100, { dealt });
      check('B the numbers are the numbers', [1, 2, 3, 4, 5, 6].map((r) => bars[r]).join() === '0,12,26,42,60,80', bars);
      check('B Diego said it, and he cannot hear anybody', talked && (await ev(() => window.__slime.services.battle.model.flags.ch06_talkedKurt)) === true, talked);
      await dark('B the dark');
      const s = await held();
      check('B the last chord is real', s.vars.ch06_lastChord >= 700 && s.vars.ch06_dealt === s.vars.ch06_lastChord, { l: s.vars.ch06_lastChord, d: s.vars.ch06_dealt });
      const q = await ashore('B');
      check('B the same rock', q.snap.map === 'ch06_asteroid', q.snap.map);
    });

    await section('C the Duel, flat on the roof', async () => {
      await setup('C', { map: 'ch06_roof', x: 12, y: 15, facing: 'up', flags: RIGGED, idle: false, hp: 9 });
      await ev(() => { window.__slime.seed = 7; });
      planFn = () => ({ cmd: 'strum', target: 'kurt' });
      await drive('C the last line', (q) => !!(q.battle && q.battle.menu && q.battle.menu.items && q.battle.menu.items[0] && q.battle.menu.items[0].id === 'finale'), { predFirst: true, timeout: 300_000 });
      const m = await model();
      check('C everybody went down and nobody lost', m.wiped === true && m.bar === 100, m);
      check('C everybody is standing for the end, at 1', m.party.every(([, hp, ko]) => hp >= 1 && !ko), m.party);
      await dark('C the dark');
      const q = await ashore('C');
      check('C the same rock, no game over', q.snap.map === 'ch06_asteroid' && q.snap.party.every((x) => x.hp > 0), q.snap.party.map((x) => x.hp));
    });

    await section('D the Duel, everybody healed', async () => {
      await setup('D', { map: 'ch06_roof', x: 12, y: 15, facing: 'up', flags: RIGGED, idle: false, save: { inventory: [...START.inventory.filter((e) => e.id !== 'challah'), { id: 'challah', qty: 20 }] } });
      planFn = (b) => { const low = b.party.filter((c) => !c.ko).sort((a, c) => a.hp / a.maxHp - c.hp / c.maxHp)[0]; return low.hp < low.maxHp && b.commands.some((c) => c.id === 'item' && !c.disabled) ? { cmd: 'item', entry: 'challah', target: low.uid } : { cmd: 'strum', target: 'kurt' }; };
      await drive('D the last line', (q) => !!(q.battle && q.battle.menu && q.battle.menu.items && q.battle.menu.items[0] && q.battle.menu.items[0].id === 'finale'), { predFirst: true, timeout: 300_000 });
      const m = await model();
      check('D bread does not stop a planet', m.bar === 100 && m.round === 6 && !m.wiped, m);
      await dark('D the dark');
    });

    await section('E quitting in the dark', async () => {
      await setup('E', { map: 'ch06_roof', x: 12, y: 16, facing: 'up', flags: { ...RIGGED, ch06_collided: true }, page: true });
      await ev(() => { window.__slime.explore().runner.run('ch06_intermission'); });
      await dark('E the dark');
      const p = await d.boot();
      check('E they believed it', p.scene === 'Title', p.scene);
      const page = await save1();
      check('E no page was written: page 1 is still the roof', page.map === 'ch06_roof' && !page.flags.disc2, page.map);
      const q = await ashore('E CONTINUE');
      check('E the list had one more row, INTERMISSION, and the cursor was on it', d.menus.some((m) => /^INTERMISSION \d\d:\d\d LV\d+$/.test(m.labels[0]) && m.labels.length === 10 && m.pick === 0), d.menus.slice(-2));
      check('E and once the card is turned it is let go', (await ev(() => window.__slime.state.peekHeld())) === null && (await ev(() => window.__slime.state.slot)) === 1);
      check('E and were not punished', q.snap.map === 'ch06_asteroid' && q.snap.vars.resumeAt == null && q.snap.flags.disc2 === true, q.snap.vars.resumeAt);
      // A page initialed by hand after that is an ordinary page.
      await ev(() => { window.__slime.state.save(1); });
      await d.boot();
      const r = await driveIdle('E CONTINUE again');
      check('E the next CONTINUE is the asteroid, and no card', r.snap.map === 'ch06_asteroid' && r.scene === 'Explore', r.scene);
    });

    await section('F nothing done, and asking first', async () => {
      const bag = START.inventory.filter((e) => e.id !== 'little_guy');
      let p = await setup('F', { map: 'ch06_asteroid', x: 12, y: 8, flags: { ...LOST, ch06_debris: true }, vars: { ch06_vanMoney: 0, ch06_looked: 0 }, save: { money: 0, inventory: bag } });
      const n0 = seen.length;
      p = await interact(8, 7, 'F her, first');
      check('F there are still places to look', since(n0, 'narrator', 'There are still places to look.') && !p.snap.flags.ch06_guitarLost, null);
      p = await interact(6, 7, 'F the couch');
      p = await interact(6, 7, 'F the couch again');
      check('F the same place twice is one place', p.snap.vars.ch06_looked === 1, p.snap.vars.ch06_looked);
      for (const [x, y] of [[12, 9], [4, 5], [14, 9], [10, 2]]) p = await interact(x, y, `F ${x},${y}`);
      check('F nobody has anything to say', !seen.slice(n0).some((l) => ['diego', 'phoenix', 'sticky', 'lucky'].includes(l.who)) && since(n0, 'narrator', 'That way was also home.'), seen.slice(n0).map((l) => l.who));
      await interact(10, 5, 'F the synth');
      await interact(14, 7, 'F the pod');
      await interact(8, 7, 'F her', { settle: false });
      p = await drive('F to the title', (q) => q.scene === 'Title', { predFirst: true, timeout: 200_000 });
      check('F nobody scraped a closet', !since(n0, 'phoenix', 'I scraped the closet') && since(n0, 'phoenix', 'We are never getting that deposit back.'), null);
      check('F there was no money in the van and no Little Guy in the cup holder', !since(n0, 'narrator', 'in the van') && !inserts.includes('obj_cup_holder_guy') && inserts.includes('obj_cymbal_belt'), inserts);
      const s = await save1();
      check('F it ends the same', s.flags.ch6Complete === true && s.money === 0, s.money);
    });

    await section('G a bag full of gear nobody is wearing', async () => {
      const gear = await ev(() => Object.entries(window.__slime.services.data.equipment).filter(([, e]) => e.slot && !e.key).map(([id, e]) => [id, e.slot]));
      const bag = [...START.inventory.filter((e) => !gear.some(([id]) => id === e.id)), ...gear.map(([id]) => ({ id, qty: 1 }))];
      const party = JSON.parse(JSON.stringify(START.party));
      party[0].equip.wear = 'price_tag_jacket';
      await setup('G', { map: 'ch06_roof', x: 12, y: 16, facing: 'up', flags: RIGGED, save: { inventory: bag, party, money: 61 }, idle: false });
      await ev(() => { window.__slime.beat = 'on'; });
      planFn = () => ({ cmd: 'tune' });
      await dark('G the dark');
      const s = await held();
      const slots = Object.fromEntries(gear);
      const left = s.inventory.map((e) => e.id).filter((id) => slots[id]);
      check('G no RIG and no WEAR came along in the bag', left.every((id) => !['rig', 'wear'].includes(slots[id])), left);
      check('G every sticker did', gear.filter(([, slot]) => slot === 'sticker').every(([id]) => s.inventory.some((e) => e.id === id) || s.party.some((m) => m.equip.sticker === id)), left);
      check('G what was on somebody is on them', s.party[0].equip.wear === 'price_tag_jacket' && s.party[0].equip.instrument === null && s.party[1].equip.instrument === 'synth' && s.party[1].equip.wear === START.party[1].equip.wear, s.party.map((m) => m.equip));
      check('G the Folding Table is out there somewhere', !has(s, 'folding_table') && s.vars.ch06_vanMoney === 61, s.vars.ch06_vanMoney);
      const q = await ashore('G');
      check('G and everybody can stand up in what they have', q.snap.map === 'ch06_asteroid', q.snap.map);
    });

    await section('H in the way', async () => {
      let p = await setup('H', { map: 'ch06_apartment', x: 9, y: 11, flags: PACKED, vars: { deadlineValue: 'FAR' } });
      let n0 = seen.length;
      p = await interact(9, 3, 'H the kanban, no checklist');
      check('H it is only a kanban', since(n0, 'narrator', 'DONE has one thing in it: BE QUIET.') && !p.snap.flags.ch06_kicked, seen.slice(n0));
      p = await interact(9, 5, 'H the checklist');
      answer = { '[Kick it loose]': 1 };
      p = await goTo(10, 4, 'H beside it');
      p = await interact(9, 3, 'H the kanban, left alone');
      check('H [Leave it] leaves it', !p.snap.flags.ch06_kicked, null);
      // The stairs: the sofa is in the way, and then it is not.
      p = await setup('H2', { map: 'ch06_stairs', x: 12, y: 27, flags: { ...PACKED, visited_ch06_stairs: true, cleared_ch06_landing: true }, vars: { deadlineValue: 'FAR' } });
      n0 = seen.length;
      const sofa = p.entities.find((e) => e.id === 'sofa_low');
      p = await interact(sofa.x + 1, sofa.y, 'H the sofa');
      check('H somebody else\'s sofa', since(n0, 'narrator', "Somebody else's sofa."), seen.slice(n0));
      p = await note('H the note');
      check('H it goes', p.entities.find((e) => e.id === 'sofa_low').x < sofa.x, p.entities.find((e) => e.id === 'sofa_low'));
      p = await goTo(13, 22, 'H up');
      check('H and the flight is open', p.player.y === 22, p.player);
      // The roof: not yet, back down, and up again.
      p = await setup('H3', { map: 'ch06_roof', x: 9, y: 14, flags: ROOF });
      answer = { '[Set up]': 1 };
      p = await interact(11, 13, 'H the tank');
      check('H [Not yet]', !p.snap.flags.ch06_rigged && idleOnMap(p), null);
      p = await goTo(4, 17, 'H down', { until: (q) => q.snap.map === 'ch06_stairs' });
      p = await driveIdle('H on the landing');
      check('H the way down is open', p.snap.map === 'ch06_stairs', p.snap.map);
      p = await goTo(11, 1, 'H up again', { until: (q) => q.snap.map === 'ch06_roof' });
      n0 = seen.length;
      p = await driveIdle('H the roof again');
      check('H Laserstein says it once', p.snap.map === 'ch06_roof' && !since(n0, 'laserstein', ''), seen.slice(n0));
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
