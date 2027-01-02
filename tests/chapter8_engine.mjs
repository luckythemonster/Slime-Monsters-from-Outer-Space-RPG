#!/usr/bin/env node
// Chapter 8's engine, on screen (docs/chapters/CH08_DESIGN.md "Engine extensions required" and "Tests"). What the fast suites
// prove in Node is played here with the keys: the ring and the hold on the real map, a landmark that is still down after a
// load, [Listen], the four parts of the duel by hand, and the windows they are picked from. Every section starts from
// tests/fixtures/ch08_start.json.
//
//   node tests/chapter8_engine.mjs              (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   ONLY=A,D node tests/chapter8_engine.mjs     runs some sections
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, SHOTS, idleOnMap, openGame, makeDriver, say, sleep } from './lib/harness.mjs';
import { byHand, ch8Plan, slowFn } from './chapter8.mjs';

const START = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch08_start.json'), 'utf8'));
const ONLY = (process.env.ONLY || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
const on = (...ids) => Object.fromEntries(ids.map((id) => [id, true]));
const HERE = on('ch8Started', 'visited_ch08_core', 'ch08_strat', 'ch08_landed', 'ch08_diegoLeads', 'cleared_ch08_staking', 'ch08_heavyTip');

/** What this suite reads that the shared probe does not. */
function extraFn() {
  const s = window.__slime;
  const ex = s.explore ? s.explore() : null;
  const b = s.services.battle;
  const m = s.scene() === 'Battle' && b && b.model ? b.model : null;
  const mnu = m && b.hud.activeMenu;
  const w = m && b.hud.commandWin;
  const k = m && m.find('kurt_grief');
  const p = m && b.slowPart;
  const t = p && p.kind === 'slow' ? p.clock.read() : null;
  return {
    scene: s.scene(), idle: s.idle(), errors: s.lastErrors.length, flags: { ...s.state.flags },
    player: ex && ex.player ? { x: ex.player.tileX, y: ex.player.tileY, sheet: ex.player.sheet, moving: ex.player.moving } : null,
    b: m ? {
      round: m.round, actor: m.current ? m.current.uid : null, hp: k ? k.hp : null, planet: m.stageBars && m.stageBars.right ? m.stageBars.right.value : null,
      order: (m.order || []).map((o) => (typeof o === 'string' ? o : o.uid)),
      items: mnu && mnu.items ? { state: mnu.state, labels: mnu.items.filter((i) => !i.blank).map((i) => i.label), sel: mnu.selected } : null,
      air: mnu && mnu.labels && w ? mnu.labels.map((l) => ({ left: Math.round(l.x - l.width * l.originX - w.x), right: Math.round(w.x + w.fullW - (l.x + l.width * (1 - l.originX))), bottom: Math.round(w.y + w.fullH - (l.y + l.height)) })) : [],
      part: p ? { kind: p.kind, step: p.step, held: !!(p.hold && p.hold.held), inBar: t ? t.inBar : null, right: Math.max(...p.objs.map((o) => o.x + o.width * (1 - o.originX))) } : null,
      ground: b.ground ? { shown: b.ground.shown, cracks: b.ground.cracks } : null,
    } : null,
  };
}

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const report = { test: 'chapter8_engine', ok: false, checks: 0, failures, sections: {}, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter8_engine' });
  const { log, page } = game;
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok });
    if (!ok) { failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`); log(`FAIL ${name} ${detail !== undefined ? JSON.stringify(detail) : ''}`); }
  };
  let pick = null;
  let policy = ch8Plan;
  const d = makeDriver(game, {
    defaultPick: (labels) => { const i = labels.indexOf(pick); if (i < 0) notes.push(`menu with no policy: ${JSON.stringify(labels)}`); return i < 0 ? 'cancel' : i; },
    makePlan: (b) => policy(b), notes,
  });
  const { ev, press, seen } = d;
  const extra = () => ev(extraFn);
  const shots = [];
  const shot = async (name) => {
    await ev(() => window.__slime.game.loop.sleep());
    try { const p = path.join(SHOTS, `ch8e_${name}.png`); await page.screenshot({ path: p }); shots.push(path.relative(ROOT, p)); } finally { await ev(() => window.__slime.game.loop.wake()); }
  };
  const until = async (label, pred, timeout = 15000) => {
    const t0 = Date.now();
    let x = null;
    while (Date.now() - t0 < timeout) { x = await extra(); if (pred(x)) return x; await sleep(15); }
    throw new Error(`timeout: ${label}; last=${JSON.stringify(x && { scene: x.scene, player: x.player, b: x.b })}`);
  };

  const sections = {};
  const section = async (name, title, fn) => {
    if (ONLY.length && !ONLY.includes(name)) return;
    const t0 = Date.now();
    const before = failures.length;
    log(`section ${name}: ${title}`);
    try { await fn(); } catch (err) {
      failures.push(`${name} threw: ${err && err.message ? err.message : String(err)}`);
      log(`${name} threw: ${err && err.stack ? err.stack : err}`);
      try { await shot(`fail_${name}`); } catch { /* the page may be gone */ }
    } finally { sections[name] = { title, ok: failures.length === before, ms: Date.now() - t0 }; }
  };

  /** Stand the band somewhere in the chapter, Diego in front. */
  const fresh = async ({ map = 'ch08_core', x = 24, y = 31, flags = {}, vars = {} } = {}) => {
    await ev(async (o) => {
      const g = window.__slime;
      g.services.input.releaseAll();
      g.seed = 8; g.beat = null; g.rest = null;
      g.settings.set('timing', 'normal');
      await g.loadSave(o);
      g.state.slot = 1;
      g.state.party.healAll();
    }, { ...START, chapter: 8, map, x, y, facing: 'up', flags: { ...START.flags, ...HERE, ...flags }, vars: { ...START.vars, leader: 'diego', ch08_down: 0, ch08_gone: 0, ...vars } });
    seen.length = 0;
    pick = null;
    policy = ch8Plan;
    d.resetPlan();
    await d.driveIdle('fresh');
    return extra();
  };
  const slow = () => ev(slowFn);

  try {
    await d.boot();

    await section('A', 'the ring, the plate and the hold', async () => {
      await fresh({ flags: on('ch08_saw_platform') });
      let s = await slow();
      check('A his arm is on the plate in front of a landmark', s && s.faced === 'platform' && s.plate === true, s);
      await shot('a_plate');
      const bar = (await slow()).chords;
      for (let i = 0; i < 60 && (await slow()).chords < bar + 1; i++) await sleep(100);
      check('A the chord comes round by itself', (await slow()).chords === bar + 1);
      // Three misses, and Diego counts the next one out loud.
      check('A early', (await byHand(d, { off: -1100 })) === 'early');
      await d.driveIdle('A early');
      check('A late', (await byHand(d, { off: 700 })) === 'late');
      await d.driveIdle('A late');
      await byHand(d, { off: -1100 });
      await d.driveIdle('A early again');
      check('A three misses', (await slow()).misses === 3);
      const floats = async () => ev(() => [...window.__slime.explore().slow.objects].map((o) => o.text).filter(Boolean));
      const counted = [];
      for (let i = 0; i < 400; i++) { s = await slow(); if (s.inBar > 2300 && s.inBar < 2700) break; await sleep(15); }
      const go = 4000 - s.inBar;
      await ev((ms) => { window.__slime.hold('confirm', ms); }, Math.round(go));
      const t0 = Date.now();
      while (Date.now() - t0 < go + 500) { for (const t of await floats()) if (!counted.includes(t)) counted.push(t); await sleep(30); }
      check('A Diego counts one out', counted.includes('And...') && counted.includes('now.'), counted);
      await d.driveIdle('A counted');
      for (let i = 0; i < 8 && !(await extra()).flags.ch08_firstDown; i++) { await byHand(d); await d.driveIdle('A again'); }
      const x = await extra();
      check('A it lands', x.flags.ch08_firstDown === true && (await ev(() => window.__slime.state.vars.ch08_set.platform)) === 'down');
      // Down is down: after a load it is lying where it fell, and it is floor.
      await ev(async () => { const g = window.__slime; await g.loadSave(JSON.parse(JSON.stringify(g.state.toJSON()))); });
      await d.driveIdle('A loaded');
      const v = (await slow()).up.find((u) => u.id === 'platform');
      check('A and it is still down after a load', v && v.y === v.foot, v);
      const p = await d.goTo(24, 27, 'A onto the roof');
      check('A with a roof to stand on', p.player.x === 24 && p.player.y === 27, p.player);
      await shot('a_roof');
    });

    await section('B', '[Listen], and TIMING: AUTO', async () => {
      await fresh({ x: 30, y: 36, flags: on('ch08_saw_platform') });
      await press('confirm');
      let s = await slow();
      check('B confirm on open ground listens', s.listening === true && s.heard && s.heard.dy < 0, s);
      await sleep(500);
      await shot('b_listen');
      await sleep(1300);
      s = await slow();
      check('B and gives the ground back', s.listening === false && (await extra()).idle === true, s);
      await ev(() => { window.__slime.state.set('vars.leader', ''); window.__slime.explore().refreshConditions(); });
      await press('confirm');
      check('B only Diego hears it', (await slow()).listening === false);
      await fresh({ flags: on('ch08_saw_platform') });
      await ev(() => { window.__slime.settings.set('timing', 'auto'); });
      await press('confirm');
      await d.drive('B AUTO', (q) => q.idle && q.snap.flags.ch08_firstDown === true, { timeout: 20000 });
      check('B on AUTO the press is the whole job', (await slow()).last === 'on');
      await ev(() => { window.__slime.settings.set('timing', 'normal'); });
    });

    await section('C', 'the four parts, by hand', async () => {
      await fresh({ map: 'ch08_bowl', x: 12, y: 33, flags: on('ch08_firstDown', 'ch08_homeDown') });
      await ev(() => { window.__slime.startBattle('ch08_duel'); return true; });
      /** The next command window. Anything somebody says on the way to it is read and put away. */
      const wait = async (label, pred, timeout = 40000) => {
        const t0 = Date.now();
        let y = null;
        while (Date.now() - t0 < timeout) {
          y = await extra();
          if (pred(y)) return y;
          if (say(await d.probe()).state === 'complete') await press('confirm');
          await sleep(30);
        }
        throw new Error(`timeout: ${label}; last=${JSON.stringify(y && y.b)}`);
      };
      const up = (label) => wait(label, (y) => y.b && y.b.items && y.b.items.state === 'open' && y.b.items.labels.includes('STRUM'));
      const PART = { sticky: 'REST', phoenix: 'DRONE', diego: 'COMMUNE', lucky: 'SLOW BEAT' };
      const air = [];
      const labels = {};
      const order = [];
      /** Whoever is up plays their part with the keys. */
      const play = async (who, { spoil = false } = {}) => {
        await press('confirm');
        if (who === 'sticky') {
          let y = await until('C the bar of rest', (q) => q.b && q.b.part && q.b.part.kind === 'rest', 8000);
          check('C the bar of rest is on the screen', y.b.part.right <= 256, y.b.part);
          y = await until('C halfway through it', (q) => q.b && (!q.b.part || q.b.part.step >= 6), 8000);
          if (!spoil) await shot('c_rest');
          if (spoil) await press('confirm');
          await until('C it is over', (q) => q.b && !q.b.part, 12000);
        }
        if (who === 'lucky') {
          const y = await until('C his arm', (q) => q.b && q.b.part && q.b.part.kind === 'slow' && q.b.part.inBar > 2300 && q.b.part.inBar < 2900, 12000);
          await ev((ms) => { window.__slime.hold('confirm', ms); }, Math.round(4000 - y.b.part.inBar));
          await until('C it is judged', (q) => q.b && !q.b.part, 8000);
        }
      };
      let x = null;
      for (let i = 0; i < 4; i++) {
        x = await up(`C turn ${i + 1}`);
        const who = x.b.actor;
        order.push(who);
        labels[who] = x.b.items.labels;
        air.push(...x.b.air);
        if (i === 0) await shot('c_menu');
        await play(who);
        await wait(`C ${who} is done`, (q) => q.b && (q.b.actor !== who || q.b.round > 1), 20000);
      }
      check('C a part each, at the top of the window', Object.entries(PART).every(([who, l]) => labels[who] && labels[who][0] === l), labels);
      check('C the slowest goes first', order[0] !== 'lucky' && order.length === 4, order);
      check('C seven commands, and still air round them', air.length > 0 && air.every((a) => a.left >= 6 && a.right >= 6 && a.bottom >= 6), air.filter((a) => a.left < 6 || a.right < 6 || a.bottom < 6));
      x = await up('C the second round');
      check('C the planet is coming back', x.b.planet > 10 && x.b.hp > 4500 && x.b.ground && x.b.ground.cracks <= 1, { planet: x.b.planet, hp: x.b.hp, ground: x.b.ground });
      // The second round: Sticky plays through his rest, and nobody can hear Diego.
      const hp = x.b.hp;
      for (let i = 0; i < 4; i++) {
        x = await up(`C again, turn ${i + 1}`);
        const who = x.b.actor;
        if (who === 'phoenix') check('C the drone is held', x.b.items.labels[0] === 'HOLD', x.b.items.labels);
        await play(who, { spoil: true });
        await wait(`C ${who} is done again`, (q) => q.b && (q.b.actor !== who || q.b.round > 2), 20000);
      }
      x = await up('C the third round');
      check('C a rest somebody played is a hit', x.b.hp < hp, { was: hp, is: x.b.hp });
      const texts = await ev(() => (window.__slime.services.battle.model.events || []).filter((e) => e.type === 'text').map((e) => e.text));
      check('C and it is the volume', texts.length === 0 || texts.some((t) => /Sticky played it/.test(t)), texts.slice(-12));
      await shot('c_third');
      await ev(() => { window.__slime.beat = 'on'; window.__slime.rest = 'rest'; });
      await d.drive('C the rest, by the driver', (q) => q.scene === 'Explore' && q.idle, { timeout: 200000 });
      check('C and Punk is at nothing when it ends', (await extra()).scene === 'Explore');
    });

    await section('D', 'the mix strip, and what they kept', async () => {
      await fresh({ map: 'ch08_vfw', x: 15, y: 9, vars: { leader: null }, flags: on('ch08_kneel', 'ch08_airship', 'ch08_lyric', 'ch08_postSeen', 'mike6') });
      let mix = null;
      const strip = () => ev(() => { const m = window.__slime.services.battle && window.__slime.services.battle.mixStrip; return m ? { at: { ...m.at }, hand: m.hand.visible, boxes: m.objects().filter((o) => o.visible).map((o) => ({ l: o.x, t: o.y, r: o.x + (o.displayWidth || o.width), b: o.y + (o.text ? 8 : o.displayHeight || o.height) })), knobs: m.rows.map((r) => Math.round(r.knob.x - r.tx)) } : null; });
      await d.goTo(16, 9, 'D to the carpet');
      pick = 'Play';
      await press('right');
      await d.drive('D the set', (q) => q.battle && q.battle.id === 'ch08_vfw_set' && q.battle.menu && q.battle.menu.kind === 'command', { predFirst: true, timeout: 90000 });
      await sleep(500);
      mix = await strip();
      check('D the vocal is up and the guitar is down', mix && mix.at.lucky === 'up' && mix.at.diego === 'down' && mix.at.phoenix === 'rest' && mix.hand === true && mix.knobs[0] > mix.knobs[1] && mix.knobs[2] < mix.knobs[1], mix);
      check('D the strip is under the windows and on the screen', mix && mix.boxes.every((b) => b.l >= 8 && b.r <= 248 && b.t >= 216 && b.b <= 224), mix && mix.boxes.filter((b) => !(b.l >= 8 && b.r <= 248 && b.t >= 216 && b.b <= 224)));
      await shot('d_mix');
      await d.drive('D round 2', (q) => q.battle && q.battle.round >= 2 && q.battle.menu && q.battle.menu.kind === 'command', { predFirst: true, timeout: 90000 });
      const two = await strip();
      check('D one up, one down, every round', two && Object.values(two.at).filter((a) => a === 'up').length === 1 && Object.values(two.at).filter((a) => a === 'down').length === 1, two && two.at);
      await d.drive('D the set, played', (q) => idleOnMap(q) && q.snap.flags.metDavid === true, { timeout: 240000 });
      check('D nobody\'s ears are ringing', !(await ev(() => window.__slime.state.party.members.some((m) => (m.statuses || m.field || []).some && JSON.stringify(m).includes('RINGING')))));
    });

    await section('E', 'the Model Home says how it works', async () => {
      await fresh({ map: 'ch08_lots', x: 13, y: 12, flags: on('cleared_ch08_frontage') });
      policy = (b) => (b.round === 2 && b.actor === 'phoenix' ? { cmd: 'riff', entry: 'root_note', target: 'model_home' } : { cmd: b.round > 1 ? 'strum' : 'tune', target: 'model_home' });
      // Every tip the player is shown, and the line under the SETLIST, as they are on the screen.
      await ev(() => {
        const g = window.__slime; const ui = g.services.ui; const was = ui.toast.bind(ui);
        g.tips = []; ui.toast = (t, ...r) => { g.tips.push(t); return was(t, ...r); };
        g.startBattle('ch08_model_home'); return true;
      });
      const note = () => ev(() => { const b = window.__slime.services.battle; const n = b && b.hud && b.hud.setlistNote; return n ? { text: n.text.text, right: n.text.x + n.text.width, shown: n.text.visible } : null; });
      const tips = () => ev(() => window.__slime.tips.slice());
      const turn = (n, who) => (q) => q.battle && q.battle.round >= n && (!who || q.battle.actor === who) && q.battle.menu && q.battle.menu.kind === 'command';
      await d.drive('E round 1', turn(1), { predFirst: true, timeout: 60000 });
      let n = await note();
      check('E DOOR: SHUT is under the SETLIST', n && n.shown && n.text === 'DOOR: SHUT' && n.right < 128, n);
      await shot('e_shut');
      await d.drive('E round 2', turn(2), { predFirst: true, timeout: 90000 });
      check('E round 2 names the riff', (await tips()).some((t) => /ROOT NOTE slows the house/.test(t)) && seen.some((l) => /slow goes first here/.test(JSON.stringify(l))), await tips());
      await sleep(300);
      await shot('e_how');
      await d.drive('E round 3', turn(3), { predFirst: true, timeout: 90000 });
      n = await note();
      check('E slowed, the door is open before the band plays', n && n.text === 'DOOR: OPEN' && (await tips()).some((t) => /^The door is OPEN/.test(t)), { n, tips: await tips() });
      await sleep(300);
      await shot('e_open');
    });

    const last = await extra();
    check('no errors in the game\'s own log', last.errors === 0, last.errors);
  } catch (err) {
    failures.push(`threw: ${err && err.message ? err.message : String(err)}`);
    log(err && err.stack ? err.stack : String(err));
  } finally {
    const errs = game.consoleMessages.filter((m) => m.type === 'error').map((m) => m.text);
    report.consoleErrors = errs;
    for (const e of errs) failures.push(`console error: ${e}`);
    for (const f of game.failures) failures.push(f);
    report.sections = sections;
    report.checks = checks.length;
    report.ok = failures.length === 0;
    report.durationMs = Date.now() - startedAt;
    report.screenshots = shots;
    await game.close();
  }
  process.stdout.write(`${JSON.stringify(report)}\n`);
  process.exit(report.ok ? 0 : 1);
}

main().catch((err) => {
  process.stdout.write(`${JSON.stringify({ test: 'chapter8_engine', ok: false, failures: [String(err && err.stack ? err.stack : err)] })}\n`);
  process.exit(1);
});
