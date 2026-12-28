#!/usr/bin/env node
// Chapter 9's engine, on screen (docs/chapters/CH09_DESIGN.md "Engine extensions required" and "Tests"). What the
// fast suites prove in Node is played here with the keys: the two short sets by hand, early, late and on TIMING: AUTO; the
// three pieces out of the glass, drawn on whoever has them; the round with no damage and the round after it; and a dog that
// walks beside Lucky; a sentence of Dad's slapped, missed and landed; the roll call; the count by hand; and a branch rearranged for
// five dollars. Every section starts from tests/fixtures/ch09_start.json.
//
//   node tests/chapter9_engine.mjs              (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   ONLY=A,D node tests/chapter9_engine.mjs     runs some sections
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, SHOTS, ent, idleOnMap, openGame, makeDriver, sleep } from './lib/harness.mjs';
import { ch9Plan, stageFn } from './chapter9.mjs';

const START = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch09_start.json'), 'utf8'));
const ONLY = (process.env.ONLY || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
const on = (...ids) => Object.fromEntries(ids.map((id) => [id, true]));
const HERE = on('ch9Started', 'ch09_opened', 'visited_ch09_boulevard', 'ch09_arrived', 'ch09_clipboard', 'ch09_concourseWon', 'ch09_modelsSeen', 'ch09_escalatorWon', 'ch09_protected', 'ch09_kid');

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const report = { test: 'chapter9_engine', ok: false, checks: 0, failures, sections: {}, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter9_engine' });
  const { log, page } = game;
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok });
    if (!ok) { failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`); log(`FAIL ${name} ${detail !== undefined ? JSON.stringify(detail) : ''}`); }
  };
  const d = makeDriver(game, { defaultPick: () => 0, makePlan: ch9Plan, notes });
  const { ev, press, probe, drive, driveIdle, goTo, interact } = d;
  const shots = [];
  const shot = async (name) => {
    await ev(() => window.__slime.game.loop.sleep());
    try { const p = path.join(SHOTS, `ch9e_${name}.png`); await page.screenshot({ path: p }); shots.push(path.relative(ROOT, p)); } finally { await ev(() => window.__slime.game.loop.wake()); }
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

  /** Stand the band somewhere in the chapter. */
  const fresh = async ({ map, x, y, facing = 'up', flags = {}, vars = {}, timing = 'normal' }) => {
    d.resetPlan();
    await ev(async ([o, t]) => {
      const g = window.__slime;
      g.services.input.releaseAll();
      g.seed = 9; g.beat = 'on';
      g.settings.set('timing', t);
      await g.loadSave(o);
      g.state.slot = 1;
      g.state.party.healAll();
    }, [{ ...START, chapter: 9, map, x, y, facing, flags: { ...START.flags, ...HERE, ...flags }, vars: { ...START.vars, ...vars } }, timing]);
    return driveIdle('fresh');
  };

  /** Open the set a room has, and play it in the page: a press at each of `at`, in ms from the first beat. */
  const playSet = async (room, who, at, { timing = 'normal', name = null } = {}) => {
    await fresh({ map: 'ch09_basement', x: 8, y: 11, vars: { ch09_room: room }, timing });
    const e = ent(await probe(), who);
    // The page watches from before it opens: what it says while it is up, and a press the moment each time has come.
    await ev((times) => {
      const w = { cues: null, window: 0, hits: 0, clock: [], out: [], box: null };
      window.__set = w;
      const left = [...times];
      const ui = window.__slime.services.ui;
      const tick = setInterval(() => {
        const top = ui.debugState().top;
        if (!top || top.type !== 'shortset' || top.state !== 'open') { if (w.cues) { clearInterval(tick); w.done = true; } return; }
        w.cues = top.cues; w.window = top.window; w.hits = top.hits; w.taken = top.taken;
        const texts = ui.children.list.filter((o) => o.type === 'BitmapText' || o.type === 'Text').filter((o) => o.visible && o.text);
        for (const t of texts) {
          if (/^9:5\d$/.test(t.text) && w.clock.at(-1) !== t.text) w.clock.push(t.text);
          if (t.text === top.line) { const b = t.getBounds(); w.line = { left: Math.round(b.x), right: Math.round(b.right) }; }
        }
        if (left.length && top.t >= left[0]) { left.shift(); window.__slime.services.input.hold('confirm', 30); }
      }, 4);
    }, at);
    await interact(e.x, e.y, `${who}: play`, { settle: false });
    // Up to the set by hand, then hands off: the driver would press on every cue.
    await drive(`${who}: it opens`, (q) => !!(q.ui && q.ui.top && q.ui.top.type === 'shortset'), { predFirst: true });
    if (name) { await sleep(900); await shot(name); }
    for (let i = 0; i < 600 && !(await ev(() => window.__set.done)); i++) await sleep(25);
    const w = await ev(() => window.__set);
    const q = await driveIdle(`${who}: after`);
    return { ...w, score: q.snap.vars[room === 1 ? 'ch09_set1' : 'ch09_set2'] };
  };
  const HEADS = [2080, 4160, 6240];
  const FLASH = [1040, 2080, 3120];

  try {
    await d.boot();

    await section('A', 'the heads, by hand', async () => {
      const r = await playSet(1, 'house_kid', HEADS, { name: 'a_heads' });
      check('A three counts of four', JSON.stringify(r.cues) === JSON.stringify(HEADS), r.cues);
      check('A all three', r.score === 3, r);
      check('A the line is inside its box', r.line && r.line.left >= 12 && r.line.right <= 244, r.line);
      const bad = await playSet(1, 'house_kid', [HEADS[0] - 700, HEADS[1] + 700]);
      check('A early is not on, late is not on, and nothing is taken for it', bad.score === 0, bad);
    });

    await section('B', 'the flash, and AUTO', async () => {
      const r = await playSet(2, 'mike7', FLASH, { name: 'b_flash' });
      check('B twice as fast, all three', JSON.stringify(r.cues) === JSON.stringify(FLASH) && r.score === 3, r);
      check('B one minute goes by', r.clock.join() === '9:58,9:59', r.clock);
      check('B the line is inside its box', r.line && r.line.left >= 12 && r.line.right <= 244, r.line);
      const wide = await playSet(2, 'mike7', [], { timing: 'wide' });
      check('B on WIDE two flashes never share a press', wide.window <= 260 && wide.score === 0, wide);
      const auto = await playSet(2, 'mike7', [], { timing: 'auto' });
      check('B AUTO lands every one', auto.score === 3, auto);
    });

    await section('C', 'what is lent is drawn', async () => {
      for (const [item, who, slot] of [['executive', 'lucky', 'instrument'], ['signature_cardigan', 'lucky', 'wear'], ['signature_cardigan', 'phoenix', 'wear'], ['signature_cardigan', 'diego', 'wear'], ['quiet_kit', 'sticky', 'rig']]) {
        await fresh({ map: 'ch09_mall', x: 19, y: 15, vars: { ch09_demo: { item, who }, ch09_out: item } });
        await ev(() => { window.__slime.startBattle('ch09_escalator'); });
        await drive(`${item} on ${who}`, (q) => !!(q.battle && q.battle.menu && q.battle.menu.kind === 'command'), { predFirst: true });
        const st = await ev(stageFn);
        const tex = await ev((id) => window.__slime.services.battle.actors.get(id).sheet.key, who);
        check(`C ${item} on ${who}`, st.wears[who][slot] === item && tex.split('+').includes(item), { wears: st.wears[who], tex });
        check(`C ${item} on nobody else`, Object.entries(st.wears).every(([id, w]) => id === who || w[slot] !== item));
        await shot(`c_${item}_${who}`);
      }
    });

    await section('D', 'QUIET, and then LOUD', async () => {
      await fresh({ map: 'ch09_basement', x: 8, y: 8, vars: { ch09_room: 3 } });
      await ev(() => { window.__slime.startBattle('ch09_four_headliners'); });
      const at = (n) => (q) => !!(q.battle && q.battle.menu && q.battle.menu.kind === 'command' && q.battle.round === n);
      await drive('D the set', at(1), { predFirst: true });
      let st = await ev(stageFn);
      const kool = (s) => s.watchers.filter(([id]) => /^kool_/.test(id)).map(([, k]) => k);
      check('D four of her, and none is a pixie', kool(st).length === 4 && !kool(st).some((k) => /pixie/.test(k)) && st.crowd === 40, st);
      await drive('D to the round before', at(5), { predFirst: true, timeout: 240_000 });
      st = await ev(stageFn);
      check('D QUIET: two of her are pixies', st.quiet && kool(st).filter((k) => /pixie/.test(k)).length === 2 && st.note === 'NEXT: LOUD', st);
      const hp = () => ev(() => window.__slime.services.battle.model.combatants.map((c) => [c.uid, c.hp]));
      const before = Object.fromEntries(await hp());
      await shot('d_quiet');
      let low = [];
      await drive('D nobody is hurt', (q) => { if (!q.battle || q.battle.round !== 5) return true; low = low.concat((q.battle.party || []).concat(q.battle.enemies || []).filter((c) => before[c.uid || c.id] !== undefined && c.hp < before[c.uid || c.id]).map((c) => c.uid || c.id)); return false; }, { predFirst: true, timeout: 240_000 });
      check('D nobody was hurt in it', low.length === 0, low);
      const q = await drive('D the end of the set', idleOnMap, { timeout: 240_000 });
      check('D and it ends', q.scene === 'Explore');
    });

    await section('E', 'a dog at heel', async () => {
      await fresh({ map: 'ch09_units', x: 12, y: 8, flags: on('ch09_unitsIn', 'ch09_unit3') });
      const off = [];
      const solid = [];
      let facing = 0;
      for (const [x, y] of [[16, 8], [16, 5], [10, 5], [10, 10], [22, 10], [22, 7], [5, 7]]) {
        await goTo(x, y, `E to ${x},${y}`);
        await sleep(260);
        const p = await probe();
        const e = ent(p, 'bajonka_by');
        const far = Math.abs(e.x - p.player.x) + Math.abs(e.y - p.player.y);
        if (far !== 1) off.push([x, y, e.x, e.y]);
        if (e.facing === p.player.facing) facing++;
        if (await ev(([a, b]) => window.__slime.explore().mapBlocked(a, b), [e.x, e.y])) solid.push([e.x, e.y]);
      }
      check('E one step away, all the way round the lot', off.length === 0, off);
      check('E never in a wall', solid.length === 0, solid);
      check('E she looks where Lucky looks', facing >= 6, facing);
      const p = await probe();
      await goTo(p.player.x + 1, p.player.y, 'E through her');
      check('E she is never in the way', (await probe()).player.x === p.player.x + 1);
    });

    const run = (cmds) => ev((c) => { window.__ran = false; window.__slime.explore().runner.run(c, { scriptId: 'dev_ch9' }).then(() => { window.__ran = true; }); return true; }, cmds);
    const top = () => ev(() => window.__slime.services.ui.debugState().top || null);
    /** Play on until something the page knows is true. */
    const playOn = async (label, cond, timeout = 120_000) => {
      let ok = false; let live = true;
      const watch = (async () => { while (live && !ok) { ok = !!(await cond()); await sleep(12); } })();
      try { await drive(label, () => ok, { predFirst: true, timeout }); } finally { live = false; await watch; }
    };
    const tap = (k) => ev((x) => { window.__slime.services.input.hold(x, 30); }, k);

    await section('F', 'a sentence, slapped and not', async () => {
      await fresh({ map: 'ch09_floor37', x: 14, y: 6, flags: on('ch09_bolts', 'ch09_ribbon', 'ch09_floorIn', 'ch09_noDog', 'cleared_ch09_turnstiles', 'cleared_ch09_open_plan') });
      // By hand from here: the page presses on the breath, or a long way before it.
      await ev(() => {
        const g = window.__slime; g.slap = null;
        const w = { said: [], how: 'on', results: [], mid: 0 }; window.__balloon = w;
        w.tick = setInterval(() => {
          const b = g.services.battle; const v = b && b.balloons; const o = v && v.open;
          if (!o) { w.cur = null; return; }
          if (w.cur !== o) { w.cur = o; w.done = false; w.said.push(o.b.text); const r = o.resolve; o.resolve = (x) => { w.results.push(x); r(x); }; }
          const { phase } = o.judge.read(b.time.now - o.start);
          if (!w.done && ((w.how === 'on' && phase === 'breath') || (w.how === 'early' && phase === 'grow' && b.time.now - o.start > 200))) { w.done = true; g.services.input.hold('confirm', 30); }
        }, 4);
      });
      await run([{ battle: 'ch09_dad', onLose: [] }]);
      const said = (n) => ev((k) => window.__balloon.results.length >= k, n);
      await drive('F his first turn', (q) => !!(q.battle && q.battle.menu && q.battle.menu.kind === 'command' && q.battle.round >= 1), { predFirst: true });
      await shot('f_dad');
      await playOn('F two sentences', () => said(2));
      let r = await ev(() => ({ ...window.__balloon, tick: 0, cur: 0 }));
      check('F slapped on the breath', r.results.slice(0, 2).join() === 'on,on', r);
      await drive('F round 2', (q) => !!(q.battle && q.battle.round >= 2 && q.battle.menu && q.battle.menu.kind === 'command'), { predFirst: true, timeout: 60_000 });
      check('F nothing is left on anybody', (await ev(() => window.__slime.services.battle.balloons.rows.size)) === 0);
      await ev(() => { window.__balloon.how = 'none'; });
      await playOn('F a sentence nobody stops', () => ev(() => { const o = window.__balloon.cur; const b = window.__slime.services.battle; return !!o && b.time.now - o.start > 1100; }));
      await shot('f_balloon');
      await playOn('F it lands', () => said(4));
      r = await ev(() => ({ results: window.__balloon.results, rows: window.__slime.services.battle.balloons.rows.size, beige: !!window.__slime.services.battle.balloons.drained }));
      check('F it lands and it stays', r.results.slice(2, 4).join() === 'off,off' && r.rows >= 1, r);
      check('F Lucky goes a little beige', r.beige, r);
      await drive('F round 3', (q) => !!(q.battle && q.battle.round >= 3 && q.battle.menu && q.battle.menu.kind === 'command'), { predFirst: true, timeout: 60_000 });
      await shot('f_landed');
      await ev(() => { window.__balloon.how = 'early'; });
      await playOn('F too early', () => said(5));
      check('F early is a swing and a miss', (await ev(() => window.__balloon.results[4])) === 'off');
      await ev(() => { clearInterval(window.__balloon.tick); window.__slime.slap = 'hit'; });
    });

    await section('G', 'the command window, taken away', async () => {
      await fresh({ map: 'ch09_units', x: 12, y: 8, flags: on('ch09_unitsIn', 'ch09_unit3') });
      await run([{ rollcall: { tip: 'Press Z to try one.', line: 'RIFF. STRUM. ITEM.' } }, { rollcall: { take: 'RUN' } }, { wait: 1 }]);
      for (let i = 0; i < 100 && !((await top()) || {}).waiting; i++) await sleep(20);
      await tap('down'); await sleep(120);
      check('G the cursor moves', (await top()).at === 'STRUM', await top());
      await tap('confirm'); await sleep(120); await tap('confirm'); await sleep(120);
      let t = await top();
      check('G each press takes a row', t.gray.length === 2 && t.waiting, t);
      await tap('confirm');
      let last = t;
      for (let i = 0; i < 300 && !(await ev(() => window.__ran)); i++) { last = (await top()) || last; await sleep(20); }
      const roll = await ev(() => { const r = window.__slime.services.ui._roll; return r && { rows: r.rows.length, gray: [...r.gray] }; });
      check('G the rest go by themselves, and it stays up', roll && roll.rows === 6 && roll.gray.length === 6, roll);
      await shot('g_gone');
      await run([{ rollcall: 'relight' }, { rollcall: 'close' }]);
      await sleep(900);
      check('G it comes back with no RUN', ((await top()) || {}).rows && !(await top()).rows.includes('RUN') && (await top()).rows.length === 5, await top());
      for (let i = 0; i < 300 && !(await ev(() => window.__ran)); i++) await sleep(20);
    });

    /** One count, with a press `off` ms from each four in turn. */
    const count = async (offs, timing = 'normal') => {
      await fresh({ map: 'ch09_units', x: 12, y: 8, flags: on('ch09_unitsIn', 'ch09_unit3'), timing });
      await ev((times) => {
        const w = { tips: [], cur: 0, done: false }; window.__count = w; let live = null;
        w.tick = setInterval(() => {
          const t = window.__slime.services.ui.debugState().top;
          if (!t || t.type !== 'count' || t.state !== 'open') { live = null; return; }
          if (!live) { live = { n: w.cur++, hit: false }; w.tips.push(t.tip); w.loose = t.loose; }
          const off = times[live.n];
          if (off !== undefined && off !== null && !live.hit && t.t >= t.four + off) { live.hit = true; window.__slime.services.input.hold('confirm', 30); }
        }, 4);
      }, offs);
      await run([{ count: { tip: 'Press Z on FOUR.', line: 'One, two, three, four!', beatMs: 480, to: 'vars.dev_count', miss: [{ wait: 60 }] } }]);
      for (let i = 0; i < 700 && !(await ev(() => window.__ran)); i++) await sleep(20);
      return ev(() => { clearInterval(window.__count.tick); return { tips: window.__count.tips, loose: window.__count.loose, n: window.__slime.state.vars.dev_count, ran: window.__ran }; });
    };
    await section('H', 'the count, by hand', async () => {
      let r = await count([0]);
      check('H on the four', r.ran && r.n === 1 && r.tips.join() === 'Press Z on FOUR.', r);
      r = await count([-300, null, 260]);
      check('H early, then nothing, then anything will do', r.ran && r.n === 3 && r.tips[1].startsWith('Too early.') && r.tips[2].startsWith('Too late.') && r.loose, r);
      r = await count([], 'auto');
      check('H TIMING: AUTO does it', r.ran && r.n === 1, r);
    });

    await section('I', 'one branch, five dollars', async () => {
      await fresh({ map: 'ch08_shoulder', x: 12, y: 10, flags: on('ch9Complete', 'ch09_shot', 'ch09_walked', 'ch09_docked', 'ch09_invoiced') });
      const bought = await ev(() => { const s = window.__slime; s.state.money = 7; const ex = s.explore(); return ex.runner.rearrangeable().map((x) => [x.m.id, x.branch.id, x.chops]); });
      let had = bought;
      if (!had.length) had = await ev(() => { const s = window.__slime; const lucky = s.state.party.members[0]; const id = 'play_fast'; if (!lucky.nodes.includes(id)) lucky.nodes.push(id); return s.explore().runner.rearrangeable().map((x) => [x.m.id, x.branch.id, x.chops]); });
      check('I there is a branch to move', had.length > 0, had);
      const chops = await ev((id) => window.__slime.state.party.members.find((m) => m.id === id).chops || 0, had[0][0]);
      await run([{ save: true }]);
      for (let i = 0; i < 100 && !((await top()) || {}).items; i++) await sleep(20);
      const labels = (t) => (t && t.labels) || [];
      let t = await top();
      check('I REARRANGEMENT is on the clipboard', labels(t).some((l) => /^REARRANGEMENT/.test(l)), t);
      const at = labels(t).findIndex((l) => /^REARRANGEMENT/.test(l));
      for (let i = 0; i < 14 && (await top()).selected !== at; i++) { await tap('down'); await sleep(90); }
      await shot('i_clipboard');
      await tap('confirm'); await sleep(250); await shot('i_branches'); await tap('confirm');
      await sleep(1800);
      const after = await ev((id) => ({ money: window.__slime.state.money, chops: window.__slime.state.party.members.find((m) => m.id === id).chops || 0, left: window.__slime.explore().runner.rearrangeable().length }), had[0][0]);
      check('I five dollars, and the jammies are back', after.money === 2 && after.chops === chops + had[0][2] && after.left === had.length - 1, { after, had, chops });
      await tap('cancel');
    });

    check('no errors in the game\'s own log', (await ev(() => window.__slime.lastErrors.length)) === 0);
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
  process.stdout.write(`${JSON.stringify({ test: 'chapter9_engine', ok: false, failures: [String(err && err.stack ? err.stack : err)] })}\n`);
  process.exit(1);
});
