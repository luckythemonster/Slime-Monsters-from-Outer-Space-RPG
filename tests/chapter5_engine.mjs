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
      x = await keys('c');
      check('E confirm at a gap pours Lucky in', x.puddle && at(x, 4, 6) && x.followers === 0, x.player);
      x = await keys('Dc');
      check('E and on open floor stands them up, band and all', !x.puddle && at(x, 4, 7) && x.followers === 2, { p: x.player, f: x.followers });
      await place(7, 8, 'down');
      pick = '[Look]';
      x = await keys('c');
      check('E something to look at asks which', !x.puddle && saidLine('There is a gap under it.'), seen);
      pick = '[Pour]';
      x = await keys('c');
      check('E [Pour]', x.puddle && at(x, 7, 9), x.player);
      x = await keys('Dc');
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
