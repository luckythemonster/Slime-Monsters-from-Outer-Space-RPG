#!/usr/bin/env node
// Chapter 4, the wrong-path twin of tests/chapter4.mjs (docs/chapters/CH04_DESIGN.md "Tests"), part one.
//
// (A) The gate before the Scout, and the clipboard's two gray rows. (B) PRINCESS BAJONKA VS. PETE played wrong:
// every later objective clicks, a glance sits her five times, forty seconds idle, a treat kicked back, the kick at
// Pete pulled, the toy on the other two tiles, and KABOOM whatever was done. (C) The backstage door without the
// wristband. (D) The opening round with nothing dodged and nobody asking, to Diego's own question. (E) [That's
// enough] at every depth, and the sticker only at seven. (F) The plants: the board before and after the round, the
// plate twice, Greg, Alibi once, Salamander, Earl, the steps declined, and the stands after the round.
//
// Unlike the honest run this suite is allowed to arrange things. A section starts from the Chapter 4 start save
// (tests/fixtures/ch04_start.json) with the flags of the real midpoint save (tests/fixtures/ch04_mid.json) up to the
// place it needs, and stands the band there. Inside a section every step is a key press.
//
//   node tests/chapter4_wrong.mjs               (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   CH4W_ONLY=A,E node tests/chapter4_wrong.mjs only those sections (by letter)
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, openGame, makeDriver, mansionPlan, idleOnMap, menu, has, qty, member, ent, sleep, GameOverSignal } from './lib/harness.mjs';
import { THE_LIST } from '../src/engine/battle/scripts/ch04.js';

const START = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch04_start.json'), 'utf8'));
const MID = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch04_mid.json'), 'utf8'));
const ONLY = process.env.CH4W_ONLY ? new Set(process.env.CH4W_ONLY.split(',').map((s) => s.trim())) : null;

// Where in the chapter a flag is set. A section asks for "everything up to and including the grounds".
const PLACES = ['strip', 'scooters', 'signed', 'kaboom', 'grounds', 'backstage', 'side', 'round'];
const NAMED = {
  ch4Started: 'strip', visited_ch04_strip: 'strip', looked_ch04_strip_sign_weird: 'strip',
  cleared_ch04_scooters: 'scooters', cleared_ch04_scooters_ambassador: 'scooters',
  ch04_signed: 'signed', trig_ch04_strip_hilltop: 'signed',
  visited_ch04_apartment: 'kaboom', ch04_down: 'kaboom', ch04_stash: 'kaboom', ch04_mineOut: 'kaboom', ch04_mineSet: 'kaboom',
  ch04_spliced: 'kaboom', ch04_toySet: 'kaboom', ch04_emitterA: 'kaboom', ch04_armed: 'kaboom', ch04_underTable: 'kaboom',
  ch04_kaboom: 'kaboom', solo_ch04_apartment: 'kaboom',
  visited_ch04_grounds: 'grounds', ch04_packTaught: 'grounds', ch04_rationed: 'grounds', ch04_tinkered: 'grounds',
  cleared_ch04_checkers: 'grounds', cleared_ch04_hype: 'grounds', looked_ch04_grounds_kurt_table: 'grounds',
  visited_ch04_backstage: 'backstage', metGreg: 'backstage', ch04_linerNotes: 'backstage', ch04_sawRig: 'backstage',
  looked_ch04_backstage_board: 'backstage', looked_ch04_backstage_greg_rig: 'backstage', looked_ch04_backstage_riser_cover: 'backstage',
  visited_ch04_side_stage: 'side',
  ch04_roundOneStarted: 'round', ch04_roundOne: 'round', ch04_midpoint: 'round',
};
const DEADLINE = { strip: '24 HOURS', scooters: '24 HOURS', signed: '24 HOURS', kaboom: '24 HOURS', grounds: '21 HOURS', backstage: '18 HOURS', side: '18 HOURS', round: '14 HOURS' };
const reached = (through, place) => PLACES.indexOf(place) <= PLACES.indexOf(through);
const flagsThrough = (through) => {
  const out = { ...START.flags };
  for (const [k, v] of Object.entries(MID.flags)) {
    if (START.flags[k] === v) continue;
    const at = NAMED[k];
    if (!at) throw new Error(`chapter4_wrong: the midpoint flag ${k} has no place; add it to NAMED`);
    if (reached(through, at)) out[k] = v;
  }
  return out;
};
const varsThrough = (through) => {
  const out = { ...START.vars, ch04SaveBase: MID.vars.ch04SaveBase, deadlineLabel: 'EVICTION', deadlineValue: DEADLINE[through] };
  if (reached(through, 'kaboom')) out.ch04_toyTile = MID.vars.ch04_toyTile;
  return out;
};
const itemsThrough = (through) => {
  const give = [];
  if (reached(through, 'signed')) give.push(['bracket_wristband', 1], ['embargo_terms', 1]);
  if (reached(through, 'grounds')) give.push(['water', 1]);
  if (reached(through, 'backstage')) give.push(['water', 1], ['credit_ch04', 1]);
  return give;
};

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

/**
 * Runs in the page, once: the toasts, every volley a fight throws, and an ear that kicks a treat back. With `kick`
 * on, a treat in the air near her gets a confirm through the real input, the way a player watching it would.
 */
function installFn() {
  const s = window.__slime;
  const sv = s.services;
  if (window.__w4) return true;
  const W = window.__w4 = { toasts: [], volleys: [], kick: false, kicked: 0 };
  const ui = sv.ui;
  const orig = ui.toast.bind(ui);
  ui.toast = (text, ...rest) => { W.toasts.push(String(text)); return orig(text, ...rest); };
  const tick = () => {
    try {
      const b = sv.battle;
      if (b && b.model && !b.model.__w4) {
        const m = b.model;
        const emit = m.emit.bind(m);
        m.emit = (ev) => { if (ev && ev.type === 'volley') W.volleys.push({ battle: b.encounterId || b.id || null, who: ev.who || ev.actor || null }); return emit(ev); };
        m.__w4 = true;
      }
      const ex = s.explore ? s.explore() : null;
      const tr = ex && ex.solo ? ex.solo.treat : null;
      if (W.kick && tr && tr.air && !tr.done && !tr.__kicked && !ex.solo.busy) { tr.__kicked = true; W.kicked++; sv.input.simulate('confirm'); }
    } catch (err) {
      W.error = String(err && err.stack ? err.stack : err);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return true;
}

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const sections = [];
  const report = { test: 'chapter4_wrong', ok: false, checks: 0, failures, sections, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter4_wrong' });
  const { log } = game;
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok });
    if (!ok) { failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`); log(`FAIL ${name} ${detail !== undefined ? JSON.stringify(detail) : ''}`); }
  };

  const defaultPick = (labels, m) => {
    const l0 = labels[0] || '';
    if (/^PAGE 1 /.test(l0) && m) return m.selected;
    const row = (re) => labels.findIndex((l) => re.test(l));
    if (l0 === 'New Game') return labels.indexOf('Continue');
    if (/^INITIAL HERE/.test(l0)) return row(/^PAGE 1/);
    if (l0 === 'Sign it') return 0;
    if (l0 === 'Take the stage') return 0;
    if (l0 === 'Take a tab') return 1;
    if (l0 === 'Sure') return 1;
    if (l0 === 'Put $5 in the box') return 1;
    if (l0 === 'BUY') return labels.indexOf('LEAVE');
    if (l0.startsWith('Learn ')) return 1;
    if (l0 === 'Keep asking') return 0;
    notes.push(`menu with no policy: ${JSON.stringify(labels)}; picked 0`);
    return 0;
  };
  // Diego asks as soon as the question is on his TALK list, unless a section says nobody asks.
  let asking = true;
  const makePlan = (b) => {
    const me = b.party.find((c) => c.uid === b.actor);
    if (asking && b.id === 'ch04_bring_it_back' && me && me.id === 'diego' && b.commands.some((c) => c.id === 'talk' && !c.disabled)) return { cmd: 'talk', entry: 'greats', target: 'ppp_man' };
    return mansionPlan(b);
  };
  const d = makeDriver(game, { defaultPick, makePlan, wants: [], notes });
  const { ev, press, probe, drive, driveIdle, goTo, interact, seen, battleLog, uiPlan, menus } = d;
  const since = (n, who, text) => seen.slice(n).some((l) => (!who || l.who === who) && l.text.includes(text));
  const count = (n, who, text) => seen.slice(n).filter((l) => (!who || l.who === who) && l.text === text).length;
  const W = () => ev(() => { const w = window.__w4; return { toasts: w.toasts.slice(), volleys: w.volleys.slice(), kicked: w.kicked, error: w.error || null }; });

  /** Load a made save and make the band whole. */
  const loadSave = (saveObj) => ev(async (o) => {
    const s = window.__slime;
    s.autoAdvance(false);
    s.beat = 'on'; s.dodge = null; s.seed = null; s.talk = 'fit';
    await s.loadSave(o);
    s.state.party.healAll();
    const ex = s.explore();
    if (ex) { ex.refreshFollowers(); ex.refreshConditions(); }
  }, saveObj);
  /**
   * Stand the band at a place: the start save, the midpoint's flags and vars through `through`, the band as it was
   * there, a map and a tile. Then every step is the player's.
   */
  const setup = async (label, { through, map, x, y, facing = 'down', flags = {}, vars = {}, give = [], take = [], idle = true }) => {
    uiPlan.length = 0;
    d.resetPlan();
    asking = true;
    const inv = new Map(START.inventory.map((e) => [e.id, e.qty]));
    for (const [id, n] of [...itemsThrough(through), ...give]) inv.set(id, (inv.get(id) || 0) + n);
    for (const id of take) inv.delete(id);
    const late = reached(through, 'backstage');
    const party = (late ? MID : START).party.map((m) => {
      const equip = { ...m.equip };
      if (m.id === 'diego' && reached(through, 'grounds')) equip.instrument = 'red_strat_tinkered_2';
      return { ...m, equip, status: [] };
    });
    const saveObj = {
      ...START, chapter: 4, map, x, y, facing, money: late ? MID.money : START.money,
      flags: { ...flagsThrough(through), ...flags }, vars: { ...varsThrough(through), ...vars },
      party, inventory: [...inv].map(([id, n]) => ({ id, qty: n })),
    };
    await loadSave(saveObj);
    await ev(installFn);
    await ev(() => { window.__w4.kick = false; window.__w4.volleys.length = 0; });
    return idle ? driveIdle(`${label}: setup`) : probe();
  };
  const section = async (name, fn) => {
    if (ONLY && !ONLY.has(name.split(' ')[0])) return;
    const t0 = Date.now();
    const before = failures.length;
    const made = checks.length;
    try { await fn(); } catch (err) {
      failures.push(`${name}: ${err instanceof GameOverSignal ? `game over: ${err.where}` : `threw: ${err && err.stack ? err.stack.split('\n').slice(0, 4).join(' | ') : err}`}`);
      try { await d.shot(`ch4w_fail_${name.replace(/\W+/g, '_')}`, { freeze: false }); } catch { /* the page may be gone */ }
    }
    asking = true;
    sections.push({ name, ok: failures.length === before, checks: checks.length - made, ms: Date.now() - t0 });
    log(`${failures.length === before ? 'ok  ' : 'FAIL'} ${name} (${Date.now() - t0} ms)`);
  };

  // ---- Bajonka, by hand ---------------------------------------------------------------------------------------
  const sx = () => ev(soloFn);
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
  const keys = async (str, label = str) => {
    const map = { U: 'up', D: 'down', L: 'left', R: 'right', c: 'confirm', x: 'cancel' };
    let x = null;
    for (const ch of str) { await press(map[ch]); x = await calm(`${label}: ${ch}`); }
    return x;
  };
  const looksDown = async (ms, label) => {
    const t0 = Date.now();
    for (;;) {
      const x = await calm(`${label}: waiting for Shannon to look down`);
      if (!x.glance || (x.glance.state === 'idle' && x.glance.left > ms)) return x;
      if (Date.now() - t0 > 60_000) throw new Error(`${label}: Shannon never looked down (${JSON.stringify(x.glance)})`);
      await sleep(100);
    }
  };
  /** Shannon looks up now, and the glance runs its course. */
  const glance = async (label) => {
    await ev(() => { window.__slime.explore().solo.watchers[0].at = 0; return true; });
    const t0 = Date.now();
    let held = false;
    for (;;) {
      await drive(`${label}: reading`, () => true, { timeout: 20_000 }); // a line the glance starts is read and dismissed
      const x = await sx();
      const st = x.solo && x.solo.watchers[0] ? x.solo.watchers[0].state : null;
      if (st === 'hold') held = true;
      if (held && st === 'idle' && !x.solo.sitting) return calm(`${label}: up again`);
      if (Date.now() - t0 > 20_000) throw new Error(`${label}: the glance never passed (${st})`);
      await sleep(60);
    }
  };
  /** From a strip save past the scooters: up the hill, the Scout, [Sign it], and the room is hers. */
  const toKitchen = async (label) => {
    await setup(label, { through: 'scooters', map: 'ch04_strip', x: 41, y: 3, facing: 'right' });
    await goTo(43, 3, `${label}: the hilltop`, { until: (q) => q.runner || q.uiBusy, eager: true });
    await drive(`${label}: the Scout -> the apartment`, (q) => q.snap.map === 'ch04_apartment' && q.snap.flags.solo_ch04_apartment === true && !q.runner && !q.uiBusy && !q.transitioning, { timeout: 180_000 });
    return calm(`${label}: management`);
  };

  try {
    await d.boot();
    await ev((save) => { localStorage.setItem('smfos.save.1', JSON.stringify(save)); }, START);
    await d.boot();
    await ev(installFn);

    // ==== A: the gate before the Scout, and the clipboard =====================================================
    await section('A the gate and the clipboard', async () => {
      let p = await setup('A', { through: 'scooters', map: 'ch04_strip', x: 41, y: 3, facing: 'right' });
      // The exit to the grounds opens on flags.ch04_kaboom, and the hilltop trigger spans the road before it.
      const gate = await ev(() => { const ex = window.__slime.explore(); const by = (id) => ex.mapDef.entities.find((e) => e.id === id); return { exit: by('to_grounds').condition, hill: [by('hilltop').y, by('hilltop').h] }; });
      check('A before the Scout the gate is shut, the hill spans the road, and nobody sits by the gate', gate.exit === 'flags.ch04_kaboom' && !p.snap.flags.ch04_kaboom && gate.hill.join() === '2,3' && !ent(p, 'bajonka'), gate);
      // At the clipboard the player reaches for [Read it], then [Slap it]. The cursor will not go there.
      uiPlan.push({ match: (l) => l[0] === 'Sign it', pick: 1 });
      const n0 = notes.length;
      await goTo(43, 3, 'A the hilltop', { until: (q) => q.runner || q.uiBusy, eager: true });
      p = await drive('A the Scout -> the apartment', (q) => q.snap.map === 'ch04_apartment' && !q.runner && !q.uiBusy && !q.transitioning, { timeout: 180_000 });
      const clip = menus.filter((m) => m.labels[0] === 'Sign it');
      check('A the clipboard has three rows, and only [Sign it] can be picked', clip.length === 1 && clip[0].labels.join('|') === 'Sign it|Read it|Slap it' && notes.slice(n0).some((s) => s.startsWith('could not reach menu row 1 of ["Sign it"')), { clip, notes: notes.slice(n0) });
      check('A so it was signed, and the chapter went on to the kitchen', p.snap.flags.ch04_signed === true && has(p.snap, 'bracket_wristband') && p.snap.map === 'ch04_apartment', p.snap.flags);
      // The two gray rows, once more, from the other end of the list.
      p = await setup('A again', { through: 'scooters', map: 'ch04_strip', x: 41, y: 3, facing: 'right' });
      uiPlan.push({ match: (l) => l[0] === 'Sign it', pick: 2 });
      const n1 = notes.length;
      await goTo(43, 3, 'A the hilltop again', { until: (q) => q.runner || q.uiBusy, eager: true });
      p = await drive('A the Scout again', (q) => q.snap.map === 'ch04_apartment' && !q.runner && !q.uiBusy && !q.transitioning, { timeout: 180_000 });
      check('A [Slap it] cannot be reached either', notes.slice(n1).some((s) => s.startsWith('could not reach menu row 2 of ["Sign it"')) && p.snap.flags.ch04_signed === true, notes.slice(n1));
    });

    // ==== B: the kitchen, wrong ===============================================================================
    await section('B the kitchen out of order', async () => {
      const n0 = seen.length;
      let x = await toKitchen('B');
      check('B the room is hers, on top of the cabinets', x.solo && x.solo.objective === 'descend' && x.player.x === 12 && x.player.y === 1, { player: x.player, solo: x.solo });
      x = await keys('RRDc', 'B DROP');
      check('B DROP', x.player.x === 14 && x.player.y === 2 && x.solo.objective === 'stash', x.player);
      // Every later objective, before its turn: a dull click, and nothing else.
      x = await keys('DDLLLLL', 'B to the end of the counter');
      x = await keys('c', 'B the mine spot, empty-mouthed');
      x = await keys('URR', 'B to the splice');
      x = await keys('c', 'B the splice, too early');
      x = await keys('DLD', 'B to the first jamb');
      x = await keys('c', 'B the jamb, too early');
      const clicks = x.solo.log.filter((l) => l === 'click').length;
      check('B three later objectives, three clicks, no flag', clicks === 3 && !x.flags.ch04_mineSet && !x.flags.ch04_spliced && !x.flags.ch04_emitterA && !x.flags.ch04_stash && x.solo.objective === 'stash', { log: x.solo.log, objective: x.solo.objective });
      // Seen. Five times, standing in the doorway. Each glance sits her, and the first says what it saw.
      // Her line comes up through the threshold at a slant: the one kitchen tile it reaches is (13, 4).
      x = await keys('RRR', 'B into her line through the doorway');
      check('B past the doorway, in Shannon\'s line', x.player.x === 13 && x.player.y === 4, x.player);
      // She turns her head to the room as she looks up, and the yellow is a wedge from her chair, cut by the walls.
      await ev(() => { window.__slime.explore().solo.watchers[0].at = 0; return true; });
      let look = null;
      for (let t = 0; t < 100 && !look; t++) {
        look = await ev(() => {
          const ex = window.__slime.explore(); const w = ex.solo.watchers[0];
          if (w.state !== 'hold' || !w.cone) return null;
          const sh = ex.entities.get('shannon');
          const on = (x, y) => w.cone.some((c) => c[0] === x && c[1] === y);
          return { anim: sh.anims.getName(), tints: ex.solo.tints.length, cone: w.cone.length, me: on(13, 4), table: on(11, 7), behind: on(12, 7), kitchen: on(11, 3), back: w.cone.some((c) => c[0] <= 5) };
        });
        if (!look) await sleep(50);
      }
      check('B the glance: she turns her head, and the yellow is her line', !!look && look.anim === 'shannon_chair_look_right' && look.tints === look.cone && look.cone > 30 && look.me && !look.table && !look.behind && !look.kitchen && !look.back, look);
      for (const t0 = Date.now(); ;) {
        await drive('B the first glance: reading', () => true, { timeout: 20_000 });
        x = await sx();
        if (x.solo.watchers[0].state === 'idle' && !x.solo.sitting) break;
        if (Date.now() - t0 > 20_000) throw new Error('B the first glance never passed');
        await sleep(60);
      }
      x = await calm('B the first glance passes');
      for (let k = 2; k <= 5; k++) x = await glance(`B glance ${k}`);
      check('B seen five times, and nothing lost', x.vars.ch04_seen === 5 && x.solo.log.filter((l) => l === 'seen').length === 5 && x.solo.objective === 'stash' && x.flags.solo_ch04_apartment === true, { seen: x.vars.ch04_seen, objective: x.solo.objective });
      check('B the first glance says what it saw, once', count(n0, 'narrator', 'A dog is sitting on the linoleum. That is all there is to see.') === 1, null);
      // Forty seconds with no input, out of the line: FORM, once, slowly, by herself.
      x = await keys('R', 'B out of the line');
      const t0 = Date.now();
      while (Date.now() - t0 < 47_000) { x = await sx(); if (x.solo.log.includes('idle')) break; await sleep(500); }
      x = await calm('B after the idle');
      check('B forty seconds idle: FORM, by herself, once', x.solo.log.filter((l) => l === 'idle').length === 1 && Date.now() - t0 >= 35_000, { log: x.solo.log.slice(-4), ms: Date.now() - t0 });
      // The sequence, with the toy on the left tile.
      x = await keys('Dc', 'B the board');
      x = await keys('c', 'B the mine');
      check('B the stash and the mine, in their turn', x.flags.ch04_stash === true && x.solo.carry === 'mine', x.solo);
      await looksDown(2500, 'B the mine');
      x = await keys('LLLLLc', 'B the mine goes down');
      await looksDown(1500, 'B the floor');
      x = await keys('URR', 'B to the splice');
      await looksDown(3500, 'B the splice');
      x = await keys('ccc', 'B the splice');
      x = await keys('Lc', 'B the toy, on the left');
      check('B the toy on the left tile', x.flags.ch04_toySet === true && x.vars.ch04_toyTile === 0, { tile: x.vars.ch04_toyTile });
      x = await keys('Dc', 'B the first jamb');
      x = await keys('RRRDc', 'B the second jamb');
      check('B armed, with the toy on the left', x.flags.ch04_armed === true && x.solo.objective === 'wait', x.solo.objective);
      // A treat, kicked back to the bag. She stands where the throws land and watches the air.
      x = await keys('LDDLLLD', 'B down among the treats');
      check('B standing where the treats come down', x.player.x === 9 && x.player.y === 7, x.player);
      await ev(() => { window.__w4.kick = true; return true; });
      for (let k = 0; k < 6 && !(x.vars.ch04_treats > 0); k++) {
        await ev(() => { window.__slime.explore().solo.nextThrow = 0; return true; });
        const t1 = Date.now();
        while (Date.now() - t1 < 6000) { x = await sx(); if (x.solo.log.filter((l) => l === 'throw').length > k && !x.solo.treat && !x.solo.busy) break; await sleep(80); }
      }
      await ev(() => { window.__w4.kick = false; return true; });
      x = await calm('B after the treats');
      check('B a FORM kick sends a treat back to the bag', x.vars.ch04_treats >= 1 && x.solo.log.includes('treat'), { treats: x.vars.ch04_treats, log: x.solo.log.slice(-8) });
      // Beside Pete: the last kick of the form stops a pixel short.
      x = await keys('DDLL', 'B beside Pete');
      // Down here she is in Shannon's line: each step waits for her to look down, or a glance sits her mid-form.
      await looksDown(4000, 'B the form');
      for (let k = 0; k < 6 && !x.solo.log.includes('pull'); k++) x = await keys('c', 'B FORM beside Pete');
      check('B the kick at Pete is pulled, and the room says so once', x.solo.log.includes('pull') && count(n0, 'narrator', 'Not like this.') === 1 && x.player.x === 7 && x.player.y === 9, { player: x.player, log: x.solo.log.slice(-5) });
      // The pulled kick leaves her facing him, so the next confirm looks at him instead of starting another form.
      await looksDown(1500, 'B the look');
      x = await keys('c', 'B a look at Pete');
      check('B then confirm looks at Pete, and "Not like this." stays said once', since(n0, 'narrator', 'Pete is watching the wall. The wall has not moved.') && count(n0, 'narrator', 'Not like this.') === 1 && x.solo.log.filter((l) => l === 'pull').length === 1, x.solo.log.slice(-4));
      // Under the table, from below: up into a ROLL.
      await looksDown(3000, 'B to the table');
      // From the side, one tile away (where Lucky got stuck): the roll stops under the table, it does not go through.
      x = await keys('RDRRRURUUL', 'B beside the table');
      check('B beside the table, facing it', x.player.x === 12 && x.player.y === 7 && x.player.facing === 'left', x.player);
      await press('cancel');
      const p = await drive('B friendly fire -> the Strip', (q) => q.snap.map === 'ch04_strip' && idleOnMap(q), { timeout: 180_000 });
      check('B KABOOM, whatever was done', p.snap.flags.ch04_kaboom === true && since(n0, 'narrator', 'Management does not lose. This is filed as PENDING.') && p.snap.vars.ch04_toyTile === 0 && p.snap.vars.ch04_seen >= 5, { flags: p.snap.flags.ch04_kaboom, tile: p.snap.vars.ch04_toyTile });
      check('B she never said a word', seen.slice(n0).filter((l) => l.who === 'bajonka').length === 0, null);
    });

    await section('B2 the toy on the right, never seen', async () => {
      const n0 = seen.length;
      let x = await toKitchen('B2');
      x = await keys('RRDc', 'B2 DROP');
      x = await keys('DDDc', 'B2 the board');
      x = await keys('c', 'B2 the mine');
      await looksDown(2500, 'B2 the mine');
      x = await keys('LLLLLc', 'B2 the mine goes down');
      await looksDown(1500, 'B2 the floor');
      x = await keys('URR', 'B2 to the splice');
      await looksDown(3500, 'B2 the splice');
      x = await keys('ccc', 'B2 the splice');
      await looksDown(1500, 'B2 the toy');
      x = await keys('Rc', 'B2 the toy, on the right');
      check('B2 the toy on the right tile', x.flags.ch04_toySet === true && x.vars.ch04_toyTile === 2, { tile: x.vars.ch04_toyTile });
      await looksDown(3500, 'B2 the jambs');
      x = await keys('DLLDc', 'B2 the first jamb');
      await looksDown(3000, 'B2 the second jamb');
      x = await keys('RRRDc', 'B2 the second jamb');
      await looksDown(2500, 'B2 the table');
      x = await keys('LLD', 'B2 to the threshold');
      check('B2 nobody saw any of it', !x.vars.ch04_seen && !x.solo.log.includes('seen'), { seen: x.vars.ch04_seen });
      await press('cancel');
      const p = await drive('B2 friendly fire -> the Strip', (q) => q.snap.map === 'ch04_strip' && idleOnMap(q), { timeout: 180_000 });
      check('B2 KABOOM all the same', p.snap.flags.ch04_kaboom === true && p.snap.vars.ch04_toyTile === 2 && since(n0, 'narrator', 'Management has never lost before.'), { tile: p.snap.vars.ch04_toyTile });
    });

    // ==== C: the backstage door without the wristband =========================================================
    await section('C the door without the wristband', async () => {
      let p = await setup('C', { through: 'grounds', map: 'ch04_grounds', x: 18, y: 5, facing: 'up', take: ['bracket_wristband'] });
      check('C no wristband, no door', !has(p.snap, 'bracket_wristband') && !ent(p, 'to_backstage'), (p.entities || []).map((e) => e.id).filter((id) => /backstage/.test(id)));
      p = await goTo(18, 2, 'C the door');
      await press('up');
      p = await driveIdle('C pushing at the door');
      check('C the band stays in the grounds', p.snap.map === 'ch04_grounds', { map: p.snap.map, x: p.player && p.player.x, y: p.player && p.player.y });
      p = await setup('C with it', { through: 'grounds', map: 'ch04_grounds', x: 18, y: 5, facing: 'up' });
      p = await goTo(18, 2, 'C the door, with the wristband', { until: (q) => q.snap.map !== 'ch04_grounds' });
      p = await driveIdle('C the waiting room');
      check('C with the gray wristband the door opens', p.snap.map === 'ch04_backstage', p.snap.map);
    });

    // ==== D: the opening round, nothing dodged, nobody asking ================================================
    await section('D nobody asks', async () => {
      const n0 = seen.length;
      const b0 = battleLog.length;
      // A band that dodges nothing eats through its food: it brings some, the way a careful player would.
      await setup('D', { through: 'side', map: 'ch04_side_stage', x: 12, y: 9, facing: 'up', give: [['hotdish', 3], ['pizza_slice', 6]] });
      asking = false;
      // Seeded: three undodged choruses can wipe a band, and this section is about what Diego does, not the dice.
      await ev(() => { window.__slime.dodge = 'none'; window.__slime.seed = 7; return true; });
      await goTo(12, 6, 'D the stage steps', { until: (q) => q.runner || q.uiBusy, eager: true });
      const p = await drive('D the opening round -> control backstage', (q) => q.scene === 'Explore' && q.snap.map === 'ch04_backstage' && q.snap.flags.ch04_midpoint === true && !q.runner && !q.uiBusy, { predFirst: true, timeout: 900_000 });
      const w = await W();
      const bring = battleLog.slice(b0).filter((e) => e.id === 'ch04_bring_it_back');
      check('D nobody chose TALK', bring.length > 0 && !bring.some((e) => e.cmd === 'talk'), bring.filter((e) => e.cmd === 'talk'));
      check('D three choruses, none dodged', w.volleys.length >= 3, w.volleys);
      check('D after the third, Diego asks on his own', since(n0, 'diego', 'Which greats, man? Like, of days gone by. Who was into scat?') && since(n0, 'ppp', 'Ella Fitzgerald.') && since(n0, 'ppp', 'One of the greats.'), null);
      const mid = await ev(() => JSON.parse(localStorage.getItem('smfos.save.1')));
      check('D the list still runs to seven, and the round is won', mid.flags.ch04_roundOne === true && mid.vars.ch04_listDepth === 7 && mid.inventory.some((e) => e.id === 'sticker_greats'), { depth: mid.vars.ch04_listDepth });
      check('D control comes back backstage after the save', p.scene === 'Explore' && p.snap.map === 'ch04_backstage', p.scene);
      await ev(() => { window.__slime.dodge = null; window.__slime.seed = null; return true; });
    });

    // ==== E: [That's enough], at every depth =================================================================
    for (let depth = 1; depth <= 6; depth++) {
      await section(`E${depth} that's enough at ${depth}`, async () => {
        const n0 = seen.length;
        const m0 = menus.length;
        await setup(`E${depth}`, { through: 'side', map: 'ch04_side_stage', x: 12, y: 9, facing: 'up' });
        await ev(() => { window.__slime.dodge = 'all'; return true; });
        for (let k = 1; k < depth; k++) uiPlan.push({ match: (l) => l[0] === 'Keep asking', pick: 0 });
        uiPlan.push({ match: (l) => l[0] === 'Keep asking', pick: 1 });
        const bank0 = START.vars.crowdBank || 0;
        await goTo(12, 6, `E${depth} the stage steps`, { until: (q) => q.runner || q.uiBusy, eager: true });
        await drive(`E${depth} the round`, (q) => q.scene === 'Explore' && q.snap.map === 'ch04_backstage' && q.snap.flags.ch04_midpoint === true && !q.runner && !q.uiBusy, { predFirst: true, timeout: 600_000 });
        const said = seen.slice(n0).filter((l) => l.who === 'ppp' && THE_LIST.includes(l.text)).map((l) => l.text);
        check(`E${depth} he says ${depth} name${depth > 1 ? 's' : ''}, in order, and stops`, said.join('|') === THE_LIST.slice(0, depth).join('|'), said);
        const asked = menus.slice(m0).filter((m) => m.labels[0] === 'Keep asking');
        check(`E${depth} [That's enough] was the last thing asked`, asked.length === depth && asked[asked.length - 1].pick === 1, asked);
        const mid = await ev(() => JSON.parse(localStorage.getItem('smfos.save.1')));
        check(`E${depth} depth ${depth}: the PONCHO, no sticker, the crowd back by ${30 + 2 * depth}`, mid.vars.ch04_listDepth === depth && mid.inventory.some((e) => e.id === 'poncho') && !mid.inventory.some((e) => e.id === 'sticker_greats') && mid.vars.crowdBank - bank0 === 30 + 2 * depth, { depth: mid.vars.ch04_listDepth, bank: mid.vars.crowdBank - bank0, inv: mid.inventory.map((e) => e.id).slice(-4) });
        check(`E${depth} Earl only speaks at the end of the list`, !since(n0, 'earl', "Yep, that's the list."), null);
        if (depth >= 4) check(`E${depth} John Lennon, and he answers the question`, since(n0, 'diego', "Okay. That one's rock and roll, man."), null);
        await ev(() => { window.__slime.dodge = null; return true; });
      });
    }

    // ==== F: the plants ======================================================================================
    await section('F the plants', async () => {
      let n0 = seen.length;
      let p = await setup('F', { through: 'side', map: 'ch04_backstage', x: 12, y: 11, facing: 'up' });
      const water0 = qty(p.snap, 'water');
      p = await interact(10, 1, 'F the board');
      // (An insert with text reaches the driver as a narrator line.)
      check('F the board before the round: no sanitation line', since(n0, 'narrator', 'THE FOURTH STATE, DISQUALIFIED (DETONATION).') && !since(n0, 'narrator', 'DISQUALIFIED (SANITATION)') && !since(n0, 'narrator', 'The paint is wet.'), seen.slice(n0).map((l) => l.text));
      check('F the Fourth State line is old paint, and the narrator says so', since(n0, 'narrator', 'This line is paint, and older than the board\'s other paint. Somebody puts it up every year.'), null);
      check('F the credit is not given twice', !since(n0, 'phoenix', 'My brain thinks Dale Nixon would have stayed.') && qty(p.snap, 'credit_ch04') === 1, qty(p.snap, 'credit_ch04'));
      n0 = seen.length;
      p = await interact(16, 2, 'F the cover, again');
      check('F the plate again, and Phoenix does not say it twice', since(n0, 'narrator', 'A serial plate, where the cover rides up. XXX-666.') && !since(n0, 'phoenix', 'My brain thinks we should not lift that.'), null);
      n0 = seen.length;
      p = await interact(4, 2, 'F Alibi');
      p = await interact(4, 2, 'F Alibi, again');
      check('F Alibi answers once, then does not look up', count(n0, 'alibi', 'Ten minutes is a measurement. Not an invitation.') === 1 && since(n0, 'narrator', 'He does not look up.'), null);
      n0 = seen.length;
      p = await interact(1, 11, 'F Salamander');
      check('F Salamander: the carpet is winning, and he says nothing', since(n0, 'narrator', 'He is looking at the carpet. The carpet is winning.') && !seen.slice(n0).some((l) => l.who === 'salamander'), null);
      n0 = seen.length;
      p = await interact(20, 5, 'F Greg');
      check('F Greg asks for two flat waters, and [Later] leaves it', since(n0, 'greg', 'Two flat waters. No rush.') && !p.snap.flags.ch04_watersTaken && qty(p.snap, 'water') === water0, p.snap.flags.ch04_watersTaken);
      n0 = seen.length;
      p = await interact(20, 3, "F Greg's rig");
      check('F the rig: a clean amp, nothing about the bass', since(n0, 'narrator', 'A clean amp. Every knob at noon.') && !seen.slice(n0).some((l) => /float|hover|levitat/i.test(l.text)), null);
      // The Side Stage before the round: Earl, and the steps declined.
      n0 = seen.length;
      p = await goTo(0, 7, 'F the wings', { until: (q) => q.snap.map !== 'ch04_backstage' });
      p = await driveIdle('F the Side Stage');
      p = await interact(10, 3, 'F Earl');
      check('F Earl: "Yep."', since(n0, 'earl', 'Yep.'), null);
      uiPlan.push({ match: (l) => l[0] === 'Take the stage', pick: 1 });
      p = await goTo(12, 6, 'F the steps', { until: (q) => q.runner || q.uiBusy, eager: true });
      p = await driveIdle('F [Not yet]');
      check('F [Not yet] steps the band back down, and the round has not started', p.snap.map === 'ch04_side_stage' && !p.snap.flags.ch04_roundOneStarted && p.player.y === 7, { pos: p.player, started: p.snap.flags.ch04_roundOneStarted });
      // After the round, before the save: the board's wet paint, and the stands.
      n0 = seen.length;
      p = await setup('F after', { through: 'side', map: 'ch04_backstage', x: 12, y: 11, facing: 'up', flags: { ch04_roundOneStarted: true, ch04_roundOne: true }, give: [['poncho', 1]] });
      p = await interact(10, 1, 'F the board after the round');
      check('F the board after the round: the sanitation line, and the paint is wet', since(n0, 'narrator', 'THE POOPOOPEEPEE MAN, DISQUALIFIED (SANITATION).') && since(n0, 'narrator', 'The paint is wet.'), seen.slice(n0).map((l) => l.text));
      n0 = seen.length;
      p = await goTo(0, 7, 'F the wings after', { until: (q) => q.snap.map !== 'ch04_backstage' });
      p = await driveIdle('F the empty stage');
      check('F the stage is empty: no band, no steps', !ent(p, 'ppp') && !ent(p, 'session_guitar') && !ent(p, 'steps') && !!ent(p, 'amp_b'), (p.entities || []).map((e) => e.id));
      p = await interact(10, 3, 'F Earl after');
      check('F Earl stayed: "Yep."', since(n0, 'earl', 'Yep.'), null);
      p = await interact(17, 2, 'F the amp');
      p = await interact(17, 2, 'F the amp, again');
      check('F the amp still on, and the SESSION wristband, once', qty(p.snap, 'session_wristband') === 1 && since(n0, 'narrator', 'A silver wristband hangs on the handle. SESSION.') && since(n0, 'narrator', 'An amp, still on.'), qty(p.snap, 'session_wristband'));
    });
  } catch (err) {
    failures.push(err instanceof GameOverSignal ? `game over: ${err.where}` : `threw: ${err && err.stack ? err.stack : err}`);
    try { await d.shot('ch4w_failure', { freeze: false }); } catch { /* the page may be gone */ }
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
