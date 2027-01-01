#!/usr/bin/env node
// Chapter 5's engine, on screen (docs/chapters/CH05_DESIGN.md "Engine extensions required" and "Tests"). The dev room
// (src/data/maps/dev_puddle.json) proves in a real browser what the fast suites prove in Node: what a costed option, a
// costed object and a door light and how the full word plays; the puddle (gaps, no hands, no run, no band, no meter);
// the scan, a gap and a text box as cover, and the put-back; boxes that do not stop the player; PUDDLE as a verb; and
// the card hand, played by hand. Every section starts from a save made here.
//
//   node tests/chapter5_engine.mjs              (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   ONLY=A,C node tests/chapter5_engine.mjs     runs some sections
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import path from 'node:path';
import { readFileSync } from 'node:fs';
import { ROOT, SHOTS, openGame, makeDriver, idleOnMap, menu, sleep } from './lib/harness.mjs';

const ONLY = (process.env.ONLY || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);

/** What this suite reads that the shared probe does not. */
function extraFn() {
  const s = window.__slime;
  const sv = s.services;
  const ex = s.explore ? s.explore() : null;
  const ui = sv.ui.debugState();
  const b = sv.battle;
  return {
    scene: s.scene(), vars: { ...s.state.vars }, flags: { ...s.state.flags }, ui,
    player: ex && ex.player ? { x: ex.player.tileX, y: ex.player.tileY, px: ex.player.x, sheet: ex.player.sheet, moving: ex.player.moving } : null,
    followers: ex ? ex.followers.length : 0, puddle: ex ? ex.puddleForm : null, step: ex ? ex.lastStepSpeed : null,
    word: ex && ex.noiseHud ? { word: ex.noiseHud.word, lit: ex.noiseHud.lit, inks: ex.noiseHud.letters.map((t) => t.style.color) } : null,
    price: ex ? ex.hints.price : 0, beams: ex && ex.beams ? ex.beams.debug() : null, glints: ex ? ex.gapGlints.imgs.length : 0,
    idle: s.idle(), errors: s.lastErrors.length,
    b: s.scene() === 'Battle' && b && b.model ? { round: b.model.round, script: b.model.script && b.model.script.debug ? b.model.script.debug() : null, bars: b.model.stageBars, said: (b.saidWords || []).length, music: sv.audio ? sv.audio.currentMusic ?? null : null, menu: b.hud.activeMenu && b.hud.activeMenu.picked ? b.hud.activeMenu.debugState() : null } : null,
  };
}

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const report = { test: 'chapter5_engine', ok: false, checks: 0, failures, sections: {}, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter5_engine' });
  const { log, page } = game;
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok });
    if (!ok) { failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`); log(`FAIL ${name} ${detail !== undefined ? JSON.stringify(detail) : ''}`); }
  };
  let pick = null;
  const d = makeDriver(game, {
    defaultPick: (labels) => { const i = labels.indexOf(pick); if (i < 0) notes.push(`menu with no policy: ${JSON.stringify(labels)}`); return i < 0 ? 'cancel' : i; },
    makePlan: (b) => ({ cmd: 'strum', target: (b.enemies.find((e) => e.hp > 0) || {}).uid }), notes,
  });
  const { ev, press, probe, seen } = d;
  const extra = () => ev(extraFn);
  const shots = [];
  const shot = async (name) => {
    await ev(() => window.__slime.game.loop.sleep());
    try { const p = path.join(SHOTS, `ch5e_${name}.png`); await page.screenshot({ path: p }); shots.push(path.relative(ROOT, p)); } finally { await ev(() => window.__slime.game.loop.wake()); }
  };
  const until = async (label, pred, timeout = 12000) => {
    const t0 = Date.now();
    let x = null;
    while (Date.now() - t0 < timeout) { x = await extra(); if (pred(x)) return x; await sleep(15); }
    throw new Error(`timeout: ${label}; last=${JSON.stringify(x && { scene: x.scene, player: x.player, ui: x.ui.top, live: x.ui.live && x.ui.live.text, beams: x.beams, word: x.word })}`);
  };
  /** Keys, a step at a time, with whatever they start played out. U D L R c. */
  const keys = async (str) => {
    for (const ch of str) {
      await press({ U: 'up', D: 'down', L: 'left', R: 'right', c: 'confirm' }[ch]);
      await d.drive(`key ${ch}`, idleOnMap);
    }
    return extra();
  };
  const at = (x, tx, ty) => !!x.player && x.player.x === tx && x.player.y === ty;
  const saidLine = (t) => seen.some((l) => l.text.includes(t));
  const place = (x, y, facing) => ev(([a, b, f]) => { const e = window.__slime.explore(); e.player.setTile(a, b); e.player.face(f); return true; }, [x, y, facing]);
  const flags = (o) => ev((f) => { const e = window.__slime.explore(); for (const [k, v] of Object.entries(f)) window.__slime.state.set(k, v); e.refreshConditions(); return true; }, o);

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

  try {
    await d.boot();
    const base = await ev(() => {
      const st = window.__slime.state;
      st.newGame();
      st.chapter = 5;
      st.setPosition('dev_puddle', 3, 4, 'right');
      for (const id of ['phoenix', 'diego']) st.party.add(id);
      for (const id of ['lucky', 'phoenix', 'diego']) st.party.addXp(id, 1446);
      st.party.healAll();
      return st.toJSON();
    });
    const fresh = async (set = {}) => {
      await ev(async ([b, s]) => {
        const g = window.__slime;
        g.services.input.releaseAll();
        await g.loadSave(JSON.parse(JSON.stringify(b)));
        for (const [k, v] of Object.entries(s)) g.state.set(k, v);
        g.explore().refreshConditions();
        g.textInstant(true);
        g.autoAdvance(false);
        return true;
      }, [base, set]);
      seen.length = 0;
      pick = null;
      d.resetPlan();
      await d.driveIdle('fresh');
      return extra();
    };

    await section('A', 'what things cost, and the tenth letter', async () => {
      let x = await fresh();
      check('A the room listens in its own word', x.word && x.word.word === 'PANOPTICON' && x.word.lit === 0, x.word);
      await place(6, 4, 'up');
      x = await until('A the price', (y) => y.price === 3);
      check('A a costed thing says so before it is touched', x.price === 3, x.price);
      await shot('a_price');
      x = await keys('c');
      check('A and it lights that many', x.word.lit === 3 && saidLine('It rattles.'), x.word);
      check('A in the microphone\'s green', new Set(x.word.inks.slice(0, 3)).size === 1 && x.word.inks[0] !== x.word.inks[5] && x.word.inks[0] === '#39ff8a', x.word.inks);
      // The options say what they cost.
      await place(9, 4, 'up');
      await press('confirm');
      let p = await d.drive('A the menu', (q) => !!menu(q), { predFirst: true });
      check('A an option shows its price', JSON.stringify(menu(p).loud) === '[4,1,0]', menu(p));
      await shot('a_options');
      pick = '[No.]';
      p = await d.driveIdle('A [No.]');
      x = await extra();
      check('A [No.] is four, before anything else happens', x.word.lit === 7 && x.vars.dev5_said === 'loud' && x.word.inks[6] === '#e88830', { word: x.word, said: x.vars.dev5_said });
      // A door.
      await place(13, 2, 'right');
      x = await until('A the door price', (y) => y.price === 1);
      x = await keys('R');
      check('A a door is one, and it still opens', at(x, 2, 2) && x.word.lit === 8, { p: x.player, w: x.word });
      // The tenth.
      await place(6, 4, 'up');
      await press('confirm');
      x = await until('A the tenth letter', (y) => y.ui.lastWord && y.ui.lastWord.text === 'ANOMALY');
      check('A the tenth fills the screen with the room\'s own word, in type', x.ui.lastWord.fill && !x.ui.lastWord.art, x.ui.lastWord);
      await d.driveIdle('A after');
      x = await extra();
      check('A five stay lit, it is counted, its script ran and the thing still happened', x.word.lit === 5 && x.vars.dev5_anomalies === 1 && x.vars.dev5_heard === 1 && seen.filter((l) => l.text.includes('It rattles.')).length === 2, { w: x.word, v: x.vars.dev5_anomalies, h: x.vars.dev5_heard, seen });
    });

    await section('B', 'the puddle', async () => {
      let x = await fresh();
      check('B the band is in the line', x.followers === 2 && !x.puddle, x.followers);
      await place(4, 5, 'down');
      x = await keys('D');
      check('B standing, a gap is a wall', at(x, 4, 5), x.player);
      await flags({ 'flags.ch05_puddle': true });
      x = await extra();
      check('B a puddle has no band and no meter', x.puddle && x.followers === 0 && x.word === null, { f: x.followers, w: x.word });
      x = await keys('D');
      check('B it fits under the wall', at(x, 4, 6), x.player);
      x = await keys('D');
      check('B and out the other side', at(x, 4, 7), x.player);
      await ev(() => {
        const pl = window.__slime.explore().player;
        const step = pl.step;
        window.__gaits = [];
        pl.step = function (dir, speed, o) { window.__gaits.push(speed); return step.call(this, dir, speed, o); };
        const inp = window.__slime.services.input;
        const down = inp.isDown;
        inp.isDown = (a) => a === 'run' || down.call(inp, a);
        return true;
      });
      x = await keys('R');
      const gaits = await ev(() => { delete window.__slime.explore().player.step; delete window.__slime.services.input.isDown; return window.__gaits; });
      check('B at its own pace, with the run key down', gaits.join() === 'puddle' && at(x, 5, 7), gaits);
      await place(10, 8, 'down');
      x = await keys('c');
      check('B what a puddle can use, it uses', x.flags.dev5_drained === true && !saidLine('No hands.'), x.flags.dev5_drained);
      await place(9, 4, 'up');
      x = await keys('c');
      check('B what needs hands says so', saidLine('No hands.') && !x.vars.dev5_said, seen);
      await place(8, 11, 'down');
      x = await keys('c');
      check('B and without the verb it cannot stand up', x.puddle === true, x.puddle);
      await flags({ 'flags.ch05_puddle': false });
      x = await extra();
      check('B the band is back when Lucky is', x.followers === 2 && !!x.word && !x.puddle, x.followers);
    });

    await section('C', 'the scan', async () => {
      await fresh({ 'flags.ch05_puddle': true, 'flags.dev5_scan': true });
      const clock = (ms) => ev((m) => { window.__slime.explore().beams.ms = m; return true; }, ms);
      await place(4, 6, 'down');
      let x = await until('C the last gap', (y) => y.beams && y.beams.last && y.beams.last.x === 4);
      await clock(0);
      await place(4, 8, 'right');
      x = await until('C caught', (y) => y.vars.dev5_scans === 1);
      x = await until('C put back', (y) => at(y, 4, 6) && y.idle);
      check('C a line on open floor puts Lucky back under the last gap', at(x, 4, 6), x.player);
      check('C and says what it saw, and nothing else happens', x.ui.toast === true && x.beams.scans === 1, x.ui.toast);
      await shot('c_scan');
      // Under the sofa, the line goes over.
      await clock(0);
      await place(7, 9, 'down');
      x = await until('C the line passes the sofa', (y) => y.beams.at[0] > 150);
      check('C a gap hides Lucky', x.vars.dev5_scans === 1 && at(x, 7, 9), x.vars.dev5_scans);
      // Under a text box.
      await flags({ 'flags.dev5_talk': true });
      await until('C somebody talks', (y) => !!y.ui.live);
      await place(9, 11, 'down');
      await ev(() => { const b = window.__slime.explore().beams; const l = b.def.lines[0]; b.ms = ((9 - l.from) / (l.to - l.from)) * (l.period / 2); return true; });
      await sleep(80);
      x = await extra();
      check('C an open text box covers the floor under it', !!x.ui.live && x.vars.dev5_scans === 1 && at(x, 9, 11), { live: !!x.ui.live, scans: x.vars.dev5_scans, p: x.player });
      await shot('c_box');
      check('C it is nice under here, once', x.ui.lastNote === "It's nice under here." && x.flags.dev5_under === true, x.ui.lastNote);
    });

    await section('D', 'boxes that do not stop the player', async () => {
      await fresh();
      await flags({ 'flags.dev5_talk': true });
      let x = await until('D Diego', (y) => y.ui.live && y.ui.live.who === 'diego');
      check('D nothing is busy while they talk', x.ui.busy === false && x.idle, x.ui.busy);
      await press('right');
      x = await until('D a step under it', (y) => at(y, 4, 4));
      check('D the player walks while the box is up', !!x.ui.live, x.ui.live);
      await press('confirm');
      x = await extra();
      check('D and confirm is not for it', !!x.ui.live && x.ui.live.who === 'diego', x.ui.live && x.ui.live.who);
      await until('D it closes itself', (y) => !y.ui.live);
      x = await until('D Phoenix answers', (y) => y.ui.live && y.ui.live.who === 'phoenix');
      // The one that waits for a speaker.
      await flags({ 'flags.ch05_puddle': true, 'flags.dev5_under': true });
      await place(9, 11, 'down');
      await until('D Phoenix talks over Lucky', (y) => y.flags.dev5_under2 === true);
      await d.driveIdle('D under the interface');
      check('D a line that waits for its speaker, in a box that does stop the player', saidLine('Get out from under the interface, Lucky.'), seen);
      await flags({ 'flags.dev5_talk': false });
      await until('D the talk is over', (y) => !y.ui.live);
      await ev(() => { window.__slime.runScript('dev5_live'); return true; });
      x = await until('D a live say in a script', (y) => y.ui.live && y.ui.live.text.includes('I close myself.'));
      await until('D the script goes on by itself', (y) => y.flags.dev5_lived === true);
      check('D a script can wait for one', true);
    });

    await section('E', 'PUDDLE, the verb', async () => {
      let x = await fresh();
      await place(4, 5, 'down');
      x = await keys('c');
      check('E no verb, no pour', !x.puddle && x.glints === 0, x.puddle);
      await ev(() => { window.__slime.runScript('dev5_node'); return true; });
      await d.driveIdle('E the node');
      x = await until('E the gaps twinkle', (y) => y.glints === 3);
      await ev(() => { const ui = window.__slime.services.ui, was = ui.toast; window.__puddleTips = []; ui.toast = function (t, ...r) { window.__puddleTips.push(t); return was.call(this, t, ...r); }; return true; });
      pick = '[Leave it]';
      x = await keys('c');
      check('E confirm at a gap asks, and [Leave it] leaves it', !x.puddle && at(x, 4, 5), x.player);
      pick = '[Pour]';
      x = await keys('c');
      check('E [Pour] pours Lucky in', x.puddle && at(x, 4, 6) && x.followers === 0, x.player);
      const tips = () => ev(() => window.__puddleTips);
      check('E and the game says how to stand up', /CONFIRM stands you up/.test((await tips())[0]), await tips());
      x = await keys('c');
      check('E there is no standing up in a gap, and it says so', x.puddle && at(x, 4, 6) && /Slide out first/.test((await tips()).at(-1)), { p: x.player, tips: await tips() });
      x = await keys('Dc');
      check('E and on open floor stands them up, band and all', !x.puddle && at(x, 4, 7) && x.followers === 2, { p: x.player, f: x.followers });
      await place(7, 8, 'down');
      pick = '[Look]';
      x = await keys('c');
      check('E something to look at asks which', !x.puddle && saidLine('There is a gap under it.'), seen);
      pick = '[Pour]';
      x = await keys('c');
      check('E [Pour]', x.puddle && at(x, 7, 9), x.player);
      await place(7, 8, 'down');
      x = await keys('c');
      check('E on open floor, facing something that needs hands, Lucky stands up', !x.puddle && at(x, 7, 8) && !saidLine('No hands.'), { p: x.player, seen });
      await ev(() => { window.__slime.state.set('flags.ch05_puddle', true); window.__slime.explore().refreshConditions(); window.__slime.startBattle('ch04_scooters'); return true; });
      x = await until('E a fight', (y) => y.scene === 'Battle');
      check('E Lucky stands up to fight', x.flags.ch05_puddle === false, x.flags.ch05_puddle);
    });

    await section('F', 'the card hand', async () => {
      await fresh({ 'flags.cyan': true });
      await ev(() => { window.__slime.startBattle('ch05_the_audit'); return true; });
      let x = await until('F the hand', (y) => y.b && y.b.menu && y.b.menu.cards.length === 5, 30000);
      check('F five cards, and three things to do with them', x.b.menu.buttons.map((b) => b.id).join() === 'say,circle,finisher' && x.b.menu.buttons[2].reason === 'He still has a script.', x.b.menu.buttons);
      check('F no song', x.b.music === null, x.b.music);
      await shot('f_hand');
      await press('confirm');
      x = await extra();
      check('F confirm picks a card up', x.b.menu.picked.length === 1, x.b.menu.picked);
      await shot('f_picked');
      await press('confirm');
      x = await extra();
      check('F and puts it down', x.b.menu.picked.length === 0, x.b.menu.picked);
      const xp0 = Object.fromEntries((await probe()).snap.party.map((m) => [m.id, m.xp]));
      const p = await d.drive('F the audit, played by hand', idleOnMap, { timeout: 90000 });
      check('F won: 150 XP each, no money', p.snap.party.every((m) => m.xp === xp0[m.id] + 150), p.snap.party.map((m) => m.xp));
      check('F and the page plays to its last line', saidLine("Close the ticket, Kevin. Let's touch base offline in Q4. Pivot."), seen.slice(-4));
    });

    /** Take the embargo's settings for a section, and put the player's back after. */
    const setting = (k, v) => ev(([key, val]) => { const st = window.__slime.services.settings; const was = st.values[key]; st.values[key] = val; return was; }, [k, v]);

    await section('G', 'the silent bar', async () => {
      await fresh({ 'flags.embargo': true });
      await setting('timing', 'normal');
      await ev(() => { window.__slime.state.party.add('sticky'); window.__slime.startBattle('ch05_osmium_dozen'); return true; });
      const hush = () => ev(() => {
        const b = window.__slime.services.battle;
        if (!b || !b.model || !b.model.hush) return null;
        const m = b.model;
        const menu = b.hud.activeMenu;
        return { menu: menu && menu.items ? menu.items.map((i) => i.label) : null, letters: m.noise.letters, wave: m.hush.wave, left: m.hush.left, phase: m.hush.phase, bars: m.hush.bars, prompts: m.hush.prompts.map((p) => ({ dir: p.dir, done: p.done })), playing: !!b.hushing, still: !!b.still, result: m.result, slapping: !!b.slapping, slapped: b.slapped ?? null };
      });
      const when = async (label, pred, timeout = 20000) => { const t0 = Date.now(); let x; while (Date.now() - t0 < timeout) { x = await hush(); if (x && pred(x)) return x; await sleep(10); } throw new Error(`timeout: ${label} ${JSON.stringify(x)}`); };
      let x = await when('G the menu', (y) => y.menu && y.menu.includes('HUSH'));
      check('G two things to do between bars', x.menu.join() === 'HUSH,LISTEN', x.menu);
      check('G and no song', (await extra()).b.music === null);
      await sleep(400);
      await shot('g_menu');
      // A finger that presses each hand on its accent, and gets `wrong` of them wrong.
      const finger = (wrong) => ev((bad) => new Promise((resolve) => {
        const b = window.__slime.services.battle;
        const sent = new Set();
        const h = b.model.hush;
        const prompts = h.prompts;
        const step = () => {
          const g = b.hushing;
          if (g && h.prompts === prompts) {
            const info = b.clock.read();
            const acc = b.clock.gridAccents(info);
            const rel = (info.bar - g.bar) * info.barMs + info.inBar;
            prompts.forEach((p, i) => {
              if (sent.has(i) || rel < acc.at[p.accent] - 20) return;
              sent.add(i);
              const other = { left: 'up', up: 'right', right: 'left' }[p.dir];
              window.__slime.services.input.simulate(bad.includes(i) ? other : p.dir);
            });
          }
          if (prompts.every((p) => p.done !== null) || b.model.ended) { resolve(prompts.map((p) => p.done)); } else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }), wrong);
      await press('confirm');
      x = await when('G the bar', (y) => y.playing);
      await shot('g_bar');
      let done = await finger([1]);
      check('G three stopped, one got out', done.join() === 'true,false,true,true', done);
      x = await when('G between', (y) => y.menu && y.menu.includes('HUSH') && !y.playing && y.bars === 1);
      check('G it lit one letter, and it is back in the next bar', x.letters === 1 && x.left === 1 && x.prompts.length === 1, x);
      await press('confirm');
      await when('G the second bar', (y) => y.playing);
      done = await finger([]);
      x = await when('G the second wave', (y) => y.menu && y.menu.includes('HUSH') && !y.playing && y.wave === 1);
      check('G clean, and four more', x.letters === 0 && x.left === 8, x);
      // Nobody presses anything.
      await press('confirm');
      x = await when('G nothing pressed', (y) => y.menu && y.menu.includes('HUSH') && y.bars === 3);
      check('G nothing pressed lights five', x.letters === 5 && x.left === 8, x);
      await press('down');
      await sleep(100);
      await shot('g_listen');
      await press('confirm');
      x = await when('G LISTEN', (y) => y.menu && y.letters === 2);
      check('G LISTEN puts out three, and one wants another', x.left === 9, x);
      // To the last one, then the letters go out by themselves.
      await ev(() => { const m = window.__slime.services.battle.model; m.hush.wave = 2; m.hush.machines.forEach((k, i) => { k.left = i ? 0 : 1; k.need = 1; }); m.hush.deal(); m.noise.letters = 9; window.__slime.hush = 'all'; window.__slime.slap = null; return true; });
      await press('confirm');
      x = await when('G still', (y) => y.still);
      check('G clean puts out three, and the rest go by themselves', x.letters <= 6 && x.phase === 'still' && !x.result, x);
      const n = (await hush()).letters;
      await press('left');
      await sleep(60);
      x = await hush();
      check('G moving lights one', x.letters >= n, { n, now: x.letters });
      x = await when('G dark', (y) => y.result === 'win');
      check('G it is over when it is dark', x.letters === 0, x);
      // The gap.
      await when('G the gap', (y) => y.slapping);
      await shot('g_slap');
      await press('confirm');
      await when('G slapped', (y) => y.slapped === true);
      await shot('g_slapped');
      await d.driveIdle('G after');
      const y = await extra();
      check('G SQUELCH, and the A never plays', y.flags.ch05_slapped === true && saidLine("I've wanted to skip that since the van."), seen);
      await ev(() => { window.__slime.hush = 'all'; return true; });
    });

    await section('H', 'the sting, not slapped', async () => {
      await fresh({ 'flags.embargo': true });
      await setting('timing', 'normal');
      await ev(() => { window.__slime.state.party.add('sticky'); window.__slime.hush = 'all'; window.__slime.slap = null; window.__asked = []; const a = window.__slime.services.audio; const p = a.playMusic; a.playMusic = function (id, ...r) { window.__asked.push(id); return p.call(this, id, ...r); }; window.__slime.startBattle('ch05_osmium_dozen'); return true; });
      await until('H the fight', (y) => y.scene === 'Battle');
      await d.driveIdle('H the Dozen, and nobody slaps it');
      const x = await extra();
      const asked = await ev(() => { delete window.__slime.services.audio.playMusic; return window.__asked.filter((s) => /sting|battle/.test(s)); });
      check('H the last chord plays, once, and the fight stays won', asked.join() === 'win_sting_open,win_sting_last' && !x.flags.ch05_slapped && x.scene === 'Explore', asked);
      check('H and Lucky says it anyway', saidLine("I've wanted to skip that since the van."), seen);
    });

    await section('I', 'the grievance, and the row in Options', async () => {
      await fresh({ 'flags.embargo': true, 'flags.ch04_linerNotes': true });
      await ev(() => { window.__slime.paperwork = 'play'; window.__slime.runScript('dev5_paperwork'); return true; });
      const pw = () => ev(() => { const s = window.__slime.game.scene.getScene('Paperwork'); return s && s.scene.isActive() ? s.debugState() : null; });
      const when = async (label, pred, timeout = 15000) => {
        const t0 = Date.now(); let x;
        while (Date.now() - t0 < timeout) {
          x = await pw();
          if (pred(x)) return x;
          const p = await probe();
          if (p.ui.top && p.ui.top.type === 'say') await d.handleUi(p);
          await sleep(15);
        }
        throw new Error(`timeout: ${label} ${JSON.stringify(x)}`);
      };
      const ready = (part) => (x) => x && x.part === part && x.waiting;
      let x = await when('I the form', ready('A'));
      await shot('i_form');
      const go = async (k, part) => { await press(k); return when(`I ${k}`, ready(part)); };
      x = await go('confirm', 'A');
      check('I a wrong by-law costs an answer', saidLine("That's for boats.") && x.filled.length === 0, seen);
      x = await go('confirm', 'A');
      check('I after two she turns the page', x.page === 4, x);
      x = await go('confirm', 'A');
      check('I 804-A', x.filled.join() === '804-A', x);
      for (const page of [1, 7]) {
        while ((await pw()).page !== page) await go('right', 'A');
        await press('confirm');
        await sleep(60);
      }
      x = await when('I the drawer', ready('B'));
      check('I three lines, three by-laws', x.filled.join() === '804-A,611-C,212-F', x);
      await go('confirm', 'B');
      check('I two are about parking', saidLine("That's parking."), seen.slice(-3));
      await go('down', 'B');
      await shot('i_drawer');
      await press('confirm');
      x = await when('I the pages', (y) => y && y.holding);
      check('I the precedent', saidLine('VANGUARD v. THE FOURTH STATE. CHARGE: INDECENT VOLUME. SENTENCE: RENEWABLE.') && saidLine('The only act that ever got a longer embargo than you.') && saidLine('They were on the board.'), seen.slice(-4));
      await shot('i_pages');
      for (let i = 1; i <= 5; i++) {
        await ev(() => window.__slime.services.input.hold('confirm', 1100));
        x = await when(`I stamp ${i}`, (y) => y && y.stamped >= i);
      }
      x = await when('I the tray', ready('C'));
      check('I it is in the other menu', saidLine("Notary stamp. It's in the other menu."), seen.slice(-2));
      await shot('i_tray');
      await press('menu');
      let p = null;
      for (let i = 0; i < 100 && !(p && menu(p)); i++) { p = await probe(); await sleep(20); }
      check('I Options has a new row', menu(p) && menu(p).labels.includes('NOTARIZE'), menu(p) && menu(p).labels);
      // It is under every setting the page has (CLICK and TELL came after this was written), so count the rows.
      for (let i = 0; i < menu(p).labels.indexOf('NOTARIZE'); i++) await press('down');
      await sleep(60);
      p = await probe();
      const on = menu(p);
      await shot('i_notarize');
      check('I the cursor stops on it', on && on.labels[on.selected] === 'NOTARIZE' && (await extra()).flags.ch05_sawNotarize === true, on && on.selected);
      await press('confirm');
      await sleep(80);
      p = await probe();
      check('I and nothing happens', menu(p) && menu(p).labels[menu(p).selected] === 'NOTARIZE', menu(p) && menu(p).selected);
      await press('cancel');
      await when('I back on the form', ready('C'));
      await go('confirm', 'C');
      check('I it did receive it', saidLine('We did receive it.'), seen.slice(-1));
      await press('up');
      await when('I [File it]', (y) => y && y.waiting && y.sel === 4);
      await press('confirm');
      await d.driveIdle('I filed');
      x = await extra();
      const tail = seen.slice(-4).map((l) => l.text).join(' / ');
      check('I the exchange, and it is filed', tail === "That's a lie. / Bureaucracy is a setting. / Then turn it off. / It's greyed out." && x.flags.dev5_filed === true && x.flags.ch05_readPrecedent === true, tail);
      // And by itself.
      await fresh({ 'flags.embargo': true });
      await ev(() => { window.__slime.paperwork = null; window.__slime.runScript('dev5_paperwork'); return true; });
      await d.drive('I it fills itself in', (q) => q.scene === 'Explore' && q.idle && q.snap.flags && q.snap.flags.dev5_filed === true);
      check('I ?fast=1 fills it in, and nothing is missed', saidLine('The only act that ever got a longer embargo than you.') && saidLine("It's greyed out."), seen);
    });

    await section('J', 'the command that comes back', async () => {
      await fresh();
      await ev(() => { window.__slime.runScript('dev5_unlock'); return true; });
      let x = await until('J gray', (y) => y.ui.top && y.ui.top.type === 'commandWindow' && y.ui.top.locked === 'riff');
      await sleep(150);
      await shot('j_gray');
      x = await until('J it waits', (y) => y.ui.top && y.ui.top.waiting);
      await shot('j_back');
      await press('left');
      await sleep(40);
      x = await extra();
      const off = x.ui.top.at;
      await press('confirm');
      await sleep(80);
      x = await extra();
      check('J only RIFF answers', off !== 'riff' && x.ui.top && x.ui.top.waiting && !x.flags.dev5_riffed, { off, top: x.ui.top });
      await press('right');
      await press('confirm');
      x = await until('J RIFF', (y) => y.flags.dev5_riffed === true);
      check('J and it goes on', true);
    });

    await section('K', 'the long clock, and the room leaning', async () => {
      await fresh();
      await ev(() => { window.__slime.runScript('dev5_clock'); return true; });
      let x = await until('K it runs', (y) => y.vars.deadlineLeft < 21.5);
      await shot('k_clock');
      x = await until('K the floor', (y) => y.flags.dev5_floored === true);
      check('K it stops at its floor and says so', x.vars.deadlineLeft === 20, x.vars.deadlineLeft);
      await ev(() => { window.__slime.runScript('dev5_tilt'); return true; });
      await until('K tilted', (y) => y.flags.dev5_tilted === true);
      const r = await ev(() => window.__slime.explore().cameras.main.rotation);
      await shot('k_tilt');
      check('K forty-five degrees', Math.abs(r - Math.PI / 4) < 1e-6, r);
      await until('K upright', (y) => y.flags.dev5_upright === true);
      check('K and back', (await ev(() => window.__slime.explore().cameras.main.rotation)) === 0);
    });

    await section('V', 'van talk: said once, and it never stops the player', async () => {
      const save = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch03_start.json'), 'utf8'));
      await ev(async (b) => { const g = window.__slime; g.services.input.releaseAll(); await g.loadSave(b); g.textInstant(true); g.autoAdvance(false); return true; }, save);
      let x = await until('V the van', (y) => y.scene === 'Explore' && y.idle && !!y.player);
      const said = [];
      const hear = (y) => { if (y.ui.live && said[said.length - 1] !== `${y.ui.live.who}: ${y.ui.live.text}`) said.push(`${y.ui.live.who}: ${y.ui.live.text}`); return y; };
      x = await until('V Warner asks about the seat', (y) => hear(y).ui.live && y.ui.live.who === 'warner', 20000);
      check('V nothing is busy while they talk', x.ui.busy === false && x.idle, x.ui.busy);
      await shot('v_van_talk');
      x = await until('V the bench talk is over', (y) => hear(y).flags.vanTalk_bench === true, 60000);
      check('V two people, five lines', said.length === 5 && said.every((l) => /^(warner|diego): /.test(l)), said);
      x = await until('V the wheel talk is over', (y) => hear(y).flags.vanTalk_wheel === true, 60000);
      check('V then Lucky and Phoenix, four lines', said.length === 9 && said.slice(5).every((l) => /^(lucky|phoenix): /.test(l)), said);
      await sleep(7000);
      x = hear(await extra());
      check('V and then the van is quiet', !x.ui.live && said.length === 9, said);
      await ev(async () => { const g = window.__slime; await g.loadSave(g.state.toJSON()); return true; });
      await until('V the van again', (y) => y.scene === 'Explore' && y.idle && !!y.player);
      await sleep(4000);
      check('V a save keeps what was said: nobody says it twice', !(await extra()).ui.live);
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
  process.stdout.write(`${JSON.stringify({ test: 'chapter5_engine', ok: false, failures: [String(err && err.stack ? err.stack : err)] })}\n`);
  process.exit(1);
});
