#!/usr/bin/env node
// Chapter 6's engine, on screen (docs/chapters/CH06_DESIGN.md "Engine extensions required" and "Tests"). What the fast
// suites prove in Node, in a real browser: a floor that leans (and holds still while anybody is talking), the window
// with one line in it, the cut to black, the ten seconds, and the row that says DISC 2. It uses the chapter's own maps.
// Section W is the whole game's: words stay where they land (a map's `words`).
// Section D runs without ?fast=1: ten seconds are ten seconds.
//
//   node tests/chapter6_engine.mjs              (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   ONLY=A,D node tests/chapter6_engine.mjs     runs some sections (C goes on from where B stops)
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, openGame, makeDriver, idleOnMap, sleep } from './lib/harness.mjs';

const ONLY = (process.env.ONLY || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
const START = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch06_start.json'), 'utf8'));
const FLAGS = { ...START.flags, ch6Started: true, ch06_ampsUp: true, ch06_leanTaught: true };

/** Runs in the page: what this suite reads that the shared probe does not. */
function extraFn() {
  const s = window.__slime;
  const ex = s.explore ? s.explore() : null;
  const b = s.services.battle;
  const i = s.game.scene.isActive('Intermission') ? s.game.scene.getScene('Intermission') : null;
  const eng = s.services.audio;
  return {
    scene: s.scene(), ui: s.services.ui.isBusy(), idle: s.idle(),
    lean: ex && ex.lean ? ex.lean.debug() : null, speed: ex ? ex.lastStepSpeed : null,
    player: ex && ex.player ? { x: ex.player.tileX, y: ex.player.tileY } : null,
    things: ex ? Object.fromEntries([...ex.entities.values()].filter((e) => e.def && e.def.loose).map((e) => [e.id, `${e.tileX},${e.tileY}`])) : {},
    part: i ? i.part : null, elapsed: i ? i.elapsed : 0, row: i ? i.rowText : '', waiting: !!(i && i.waiting),
    voices: eng && eng.synth && eng.synth.active ? eng.synth.active.size : -1, song: eng ? eng.currentMusic ?? null : null,
    oneLine: !!(s.scene() === 'Battle' && b && b.hud && b.hud.oneLine), hpShown: s.scene() === 'Battle' && b && b.hud ? b.hud.statusRows.filter((r) => r.name.visible).length : 0,
    menu: s.scene() === 'Battle' && b && b.hud && b.hud.activeMenu && b.hud.activeMenu.items ? b.hud.activeMenu.items.map((x) => x.label) : null,
    ended: b && b.model ? b.model.ended : null, errors: s.lastErrors.length,
  };
}

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const report = { test: 'chapter6_engine', ok: false, checks: 0, failures, sections: {}, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter6_engine' });
  const { log, page } = game;
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok });
    if (!ok) { failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`); log(`FAIL ${name} ${detail !== undefined ? JSON.stringify(detail) : ''}`); }
  };
  const defaultPick = (labels, m) => (/^(PAGE|DISC) \d /.test(labels[0]) && m ? m.selected : labels[0] === 'New Game' ? labels.indexOf('Continue') : 0);
  const d = makeDriver(game, { defaultPick, makePlan: () => ({ cmd: 'tune' }), notes });
  const { ev, press, drive, driveIdle } = d;
  const x = () => ev(extraFn);
  const until = async (label, pred, timeout = 20_000, every = 15) => {
    const t0 = Date.now();
    let last = null;
    while (Date.now() - t0 < timeout) { last = await x(); if (pred(last)) return last; await sleep(every); }
    throw new Error(`timeout: ${label}; last=${JSON.stringify(last)}`);
  };
  const load = async (over) => { d.resetPlan(); await ev(async (o) => { const s = window.__slime; s.services.input.releaseAll(); s.lean = null; await s.loadSave(o); s.state.slot = 1; s.state.party.healAll(); }, { ...START, chapter: 6, ...over, flags: { ...FLAGS, ...(over.flags || {}) }, vars: { ...START.vars, ...(over.vars || {}) } }); };
  const section = async (name, title, fn) => {
    if (ONLY.length && !ONLY.includes(name)) return;
    const t0 = Date.now();
    const before = failures.length;
    log(`section ${name}: ${title}`);
    try { await fn(); } catch (err) {
      failures.push(`${name} threw: ${err && err.stack ? err.stack.split('\n').slice(0, 3).join(' | ') : String(err)}`);
      try { await d.shot(`ch6e_fail_${name}`, { freeze: false }); } catch { /* the page may be gone */ }
    } finally { report.sections[name] = { title, ok: failures.length === before, ms: Date.now() - t0 }; }
  };

  try {
    await d.boot();

    await section('A', 'the lean', async () => {
      await load({ map: 'ch06_apartment', x: 9, y: 11, facing: 'down' });
      await driveIdle('A the apartment');
      let a = await x();
      check('A it starts downhill to the right', a.lean && a.lean.down === 'right' && a.lean.flips === 0, a.lean);
      await sleep(400);
      let b = await x();
      check('A the clock runs while the player has the floor', b.lean.ms > a.lean.ms, [a.lean.ms, b.lean.ms]);
      // A window holds it.
      await ev(() => { window.__line = window.__slime.explore().runner.run([{ say: 'Hold on.', who: 'narrator' }]); });
      await until('A the window is up', (q) => q.ui);
      await sleep(200);
      a = await x();
      await sleep(900);
      b = await x();
      check('A it holds while a window is open', b.lean.ms === a.lean.ms && b.lean.flips === a.lean.flips, [a.lean.ms, b.lean.ms]);
      await press('confirm');
      await driveIdle('A the window is down');
      // Downhill is quick, uphill is slow.
      const step = async (dir) => {
        await ev(() => {
          window.__step = null;
          const pl = window.__slime.explore().player;
          let from = 0;
          const look = (t) => { if (pl.moving && !from) from = t; if (!pl.moving && from) { window.__step = t - from; return; } requestAnimationFrame(look); };
          requestAnimationFrame(look);
        });
        await press(dir);
        for (let i = 0; i < 100; i++) { const ms = await ev(() => window.__step); if (ms) { await driveIdle(`A a step ${dir}`); return ms; } await sleep(20); }
        throw new Error(`A: no step ${dir}`);
      };
      await step('right');
      const down = await step('right');
      await press('left'); await driveIdle('A a turn');
      const up = await step('left');
      check('A a step downhill is quicker than one uphill', up / down > 1.6, [down, up].map(Math.round));
      // The low note. Everything loose crosses, and it crosses back.
      const before = (await x()).things;
      await ev(() => { window.__slime.explore().lean.clock.ms = 11_900; });
      a = await until('A the note', (q) => q.lean.flips === 1 && !q.lean.busy && q.idle);
      check('A everything loose crosses the floor', a.lean.down === 'left' && Object.keys(before).length === 3 && Object.keys(before).every((k) => a.things[k] !== before[k]), [before, a.things]);
      await ev(() => { window.__slime.explore().lean.clock.ms = 11_900; });
      b = await until('A the note again', (q) => q.lean.flips === 2 && !q.lean.busy && q.idle);
      check('A and back', JSON.stringify(b.things) === JSON.stringify(before), b.things);
      // Somebody in the way goes ahead of it. Nobody is hurt.
      await ev(() => { const e = window.__slime.explore(); e.player.setTile(9, 10); e.lean.clock.ms = 11_900; });
      const hp = await ev(() => window.__slime.state.party.members.map((m) => m.hp).join());
      a = await until('A the table and the player', (q) => q.lean.flips === 3 && !q.lean.busy && q.idle);
      check('A the player goes ahead of the table, and keeps their HP', a.player.x < 9 && a.player.y === 10 && hp === await ev(() => window.__slime.state.party.members.map((m) => m.hp).join()), a.player);
    });

    await section('B', 'one line in the window', async () => {
      await load({ map: 'ch06_roof', x: 12, y: 15, facing: 'up', flags: { visited_ch06_roof: true, ch06_golem: true, ch06_broadcast: true, ch06_rigged: true, ch06_onRoof: true } });
      await drive('B GRAVITY 100', (q) => !!(q.battle && q.battle.menu && q.battle.menu.items && q.battle.menu.items[0] && q.battle.menu.items[0].id === 'finale'), { predFirst: true, timeout: 300_000 });
      await sleep(300);
      let a = await x();
      check('B one line, and nobody\'s HP', a.menu && a.menu.join() === 'ONE MORE CHORD' && a.oneLine && a.hpShown === 0, [a.menu, a.hpShown]);
      check('B the chord is still going', a.song === 'ch06_one_chord', a.song);
      for (const k of ['cancel', 'down', 'up', 'left', 'right', 'menu']) await press(k);
      await sleep(2500);
      a = await x();
      check('B it waits', a.scene === 'Battle' && a.menu && a.menu.join() === 'ONE MORE CHORD' && a.ended === false, a);
      await d.shot('ch6e_one_line');
      // The cut: on the first frame after the battle there is nothing on the screen and nothing in the speakers.
      await ev(() => {
        const s = window.__slime;
        window.__cut = null;
        window.__loud = 0;
        const look = () => {
          const eng = s.services.audio;
          // Voices that can be heard. One that was stopped is silent at once, but the browser says so a frame or two later.
          const n = eng && eng.synth ? [...eng.synth.active].filter((h) => h.silentAt === null || h.silentAt > eng.context.currentTime).length : -1;
          if (s.scene() === 'Battle') window.__loud = Math.max(window.__loud, n);
          else if (!window.__cut) window.__cut = { scene: s.scene(), voices: n, song: eng.currentMusic ?? null };
          if (!window.__cut) requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      });
      await press('confirm');
      await until('B the dark', (q) => q.part !== null, 60_000);
      const cut = await ev(() => ({ cut: window.__cut, loud: window.__loud }));
      check('B every voice stops at once', cut.cut && cut.cut.voices === 0 && !cut.cut.song && cut.loud > 0, cut);
      a = await x();
      check('B no win sting, no rewards, no level', a.song === null, a.song);
    });

    await section('C', 'the cartridge', async () => {
      await until('C the card', (q) => q.part === 'card' && q.waiting);
      for (const k of ['cancel', 'up', 'menu']) await press(k);
      await sleep(500);
      let a = await x();
      check('C the card waits for CONFIRM', a.part === 'card' && a.waiting, a.part);
      check('C the collision wrote no page', (await ev(() => localStorage.getItem('smfos.save.1'))) === null);
      await ev(() => localStorage.setItem('smfos.save.1', window.__slime.state.checkpoint)); // the page this game is on
      await press('confirm');
      a = await until('C the row', (q) => q.part === 'row');
      check('C the page as it was', /^PAGE 1 {2}CH6/.test(a.row), a.row);
      a = await until('C typed over', (q) => /^DISC 2/.test(q.row), 20_000, 5);
      check('C the same columns, and DISC 2', /^DISC 2 {2}CH6 \d\d:\d\d LV\d+/.test(a.row), a.row);
    });

    await section('W', 'words stay where they land', async () => {
      const words = () => ev(() => { const ex = window.__slime.explore(); return [...ex.landed.entries()].map(([id, o]) => ({ id, x: o.x, y: o.y, depth: o.depth, fell: !!o.fell, on: o.active && o.visible })); });
      await load({ map: 'ch06_apartment', x: 9, y: 11, facing: 'down' });
      await driveIdle('W the apartment');
      let w = await words();
      check('W the chord that ended the embargo is still on the apartment floor', w.length === 1 && w[0].id === 'krrrraaannnggggg@8,13' && w[0].on && w[0].x === 8 * 16 + 8 && w[0].y === 13 * 16, w);
      check('W it lies over the floor and under every pair of feet', w.length === 1 && w[0].depth > 1 && w[0].depth < 2, w);
      await load({ map: 'palmers_rubble', x: 16, y: 9, facing: 'right', flags: { ch1Complete: false, ep0_wordsFell: false } });
      await driveIdle('W the rubble, before');
      w = await words();
      check('W nothing lies in the rubble before it falls', w.length === 0, w);
      await ev(() => window.__slime.explore().runner.run([{ word: { word: 'thud', x: 18, y: 7, ms: 60, sfx: false } }, { word: { word: 'thud', x: 18, y: 7, ms: 60, sfx: false } }, { word: { word: 'doom', x: 3, y: 9, ms: 60, sfx: false } }]));
      await driveIdle('W THUD has landed');
      w = await words();
      check('W a word that lands on its own tile is not taken away, and it lands once', w.length === 1 && w[0].id === 'thud@18,7' && w[0].fell && w[0].on && w[0].y === 7 * 16, w);
      await ev(() => { const s = window.__slime; s.state.set('flags.ep0_wordsFell', true); s.explore().refreshConditions(); });
      w = await words();
      check('W the flag lays the other two beside it and leaves the first alone', w.map((o) => o.id).sort().join() === 'crack@23,7,doom@20,6,thud@18,7' && w.filter((o) => o.fell).length === 1, w);
      await load({ map: 'palmers_rubble', x: 16, y: 9, facing: 'right', flags: { ch1Complete: true } });
      await driveIdle('W the rubble, on a return');
      w = await words();
      check('W all three are lying there on a return', w.length === 3 && w.every((o) => o.on && !o.fell), w);
    });

    await section('D', 'ten seconds, and a player who does not believe them', async () => {
      await page.goto(game.url.replace('fast=1&', ''), { waitUntil: 'load' });
      await page.waitForFunction(() => window.__slime && window.__slime.isReady, null, { timeout: 60_000, polling: 50 });
      await ev(() => { window.__slime.textInstant(true); });
      const roof = { map: 'ch06_roof', x: 12, y: 15, facing: 'up', flags: { ch06_golem: true, ch06_broadcast: true, ch06_rigged: true, ch06_onRoof: true, visited_ch06_roof: true } };
      const dark = async () => {
        await ev(async (o) => { const s = window.__slime; s.lastErrors.length = 0; await s.loadSave(o); s.state.slot = 1; }, { ...START, chapter: 6, ...roof, flags: { ...FLAGS, ...roof.flags, ch06_collided: true } });
        await until('D on the roof', (q) => q.scene === 'Explore' && q.idle);
        await ev(() => { window.__slime.explore().runner.run('ch06_intermission'); });
        await until('D the dark', (q) => q.part === 'dark' || q.part === 'word', 30_000, 5);
        return Date.now();
      };
      const t0 = await dark();
      let word = 0, n = 0;
      while (Date.now() - t0 < 30_000) {
        const a = await x();
        if (a.part === 'word' && !word) word = a.elapsed;
        if (a.part === 'card') break;
        await press(['confirm', 'cancel', 'menu', 'up', 'down', 'left', 'right'][n % 7]); n += 1;
        await sleep(30);
      }
      const a = await x();
      check('D every key pressed, and it is still ten seconds', a.part === 'card' && n > 30 && a.elapsed >= 9_500 && a.elapsed < 13_000, { part: a.part, elapsed: a.elapsed, keys: n });
      check('D the word comes after the first second', word >= 800 && word < 2_500, word);
      check('D nothing pressed in the dark presses the card', a.waiting, a);
      // A page made in the middle of it, as the game used to: it goes on from the card.
      await dark();
      await sleep(4_000);
      check('D in the middle of the ten', (await x()).part === 'word', (await x()).part);
      // A second page, so that CONTINUE asks which.
      await ev((o) => { localStorage.setItem('smfos.save.1', window.__slime.state.checkpoint); localStorage.setItem('smfos.save.2', JSON.stringify(o)); }, START);
      const p = await d.boot();
      check('D quit, and back at the title', p.scene === 'Title', p.scene);
      let row = null; // the pages; the INTERMISSION that was still on has a row of its own above them
      await drive('D CONTINUE -> the card', (q) => { const t = q.ui && q.ui.top; const pages = t && t.type === 'menu' ? (t.labels || []).filter((l) => !/^INTERMISSION/.test(l)) : []; if (/CH6/.test(pages[0] || '')) row = pages.slice(0, 2); return q.scene === 'Intermission'; }, { predFirst: true });
      check('D the page on the title already says DISC 2, and the other one does not', !!row && /^DISC 2 {2}CH6/.test(row[0]) && /^PAGE 2 {2}CH5/.test(row[1]), row);
      const b = await until('D the card', (q) => q.part === 'card' && q.waiting);
      check('D CONTINUE opens on the card', b.part === 'card', b.part);
      await press('confirm');
      await drive('D the asteroid', (q) => q.snap.map === 'ch06_asteroid' && idleOnMap(q) && q.snap.flags.ch06_debris === true, { timeout: 60_000 });
      check('D and goes on from there', true);
    });
  } catch (err) {
    failures.push(`threw: ${err && err.stack ? err.stack : err}`);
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
