#!/usr/bin/env node
// Chapter 4's engine, on screen (docs/chapters/CH04_DESIGN.md "Engine extensions required" and "Tests"). The dev room
// (src/data/maps/dev_ops.json) and its two dev fights prove, in a real browser, what the fast suites prove in Node:
// solo mode (the trot, the high strip, CLIMB and DROP, ROLL, VAULT, FORM and the pulled kick, objectives in order,
// the dull click, what she carries, the glance that sits her and the ROLL that goes under it, the treat, the pause
// line, the look), the dodge ring pressed by hand on the swung eighth, TOO CLEAN, the swing pip, a volley with a
// syllable knocked out of it, tier 2 on the PRACTICE page, the linoleum card, and part two's battle engine (a
// quantized schedule four ahead, BZZZZT's struck step, the judges' strikes, the cycle judge's quarter marks). Every section starts from a save
// made here, so one failure does not hide the rest.
//
//   node tests/chapter4_engine.mjs              (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   G. Spot the cop: the fan in Lot C is counted when looked at, can be left alone, and can be fought.
//   H. Crate digging: the distro crate opens on its first record, and the one worth having is a tape, once.
//   ONLY=A,C node tests/chapter4_engine.mjs     runs some sections
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import path from 'node:path';
import { readFileSync } from 'node:fs';
import { ROOT, SHOTS, openGame, makeDriver, idleOnMap, battleMenu, sleep } from './lib/harness.mjs';

const practice = JSON.parse(readFileSync(path.join(ROOT, 'src', 'data', 'practice.json'), 'utf8'));
const ONLY = (process.env.ONLY || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);

// ---- in-page helpers (each runs in the page, so each is self-contained) ---------------------------------

/** Install the recorders once: the battle strip, the model's volleys and misses, and the labels that float. */
function hooksFn() {
  const s = window.__slime;
  const sv = s.services;
  const T = window.__t4 = window.__t4 || { strip: [], events: [], labels: [], ear: null, earPressed: 0, treatEar: false, treatPressed: 0 };
  if (T.loop) return true;
  T.loop = true;
  const tick = () => {
    try {
      const b = sv.battle;
      if (b && b.model && !b.model.__ch4rec) {
        const m = b.model;
        const emit = m.emit.bind(m);
        m.emit = (ev) => { if (ev && (ev.type === 'volley' || (ev.type === 'damage' && ev.miss))) T.events.push(JSON.parse(JSON.stringify(ev))); return emit(ev); };
        m.__ch4rec = true;
      }
      if (b && b.hud) {
        const proto = Object.getPrototypeOf(b.hud);
        if (!proto.__ch4hooked) {
          const o = proto.showMessage;
          proto.showMessage = function showMessage(text, opts) { T.strip.push(String(text)); return o.call(this, text, opts); };
          proto.__ch4hooked = true;
        }
        const bp = Object.getPrototypeOf(b);
        if (!bp.__ch4hooked) {
          const o = bp.floatLabel;
          bp.floatLabel = function floatLabel(text, ...rest) { T.labels.push(String(text)); return o.call(this, text, ...rest); };
          bp.__ch4hooked = true;
        }
      }
      // A player with an ear: `late` presses each ring on the swung eighth it lands on, `beat` presses on the beat.
      const d = b && s.scene() === 'Battle' ? b.dodge : null;
      if (d && !d.answer && T.ear) {
        const { ms, beatMs } = b.songNow();
        for (const o of d.objs) {
          if (o.state !== 'pending' || !o.h.can || o.__pressed) continue;
          const at = T.ear === 'late' ? o.at : o.at - (beatMs * 2) / 3;
          if (ms >= at - 10) { o.__pressed = true; T.earPressed++; sv.input.simulate('confirm'); }
        }
      }
      // Stop the loop once, mid-dodge, with something in the air: the picture is taken while it sleeps.
      if (d && T.freezeDodge && !T.frozen && d.objs.some((o) => o.obj && o.obj.active && o.obj.visible)) {
        T.frozen = { rings: d.objs.filter((o) => o.ring).length, pip: b.swingPip ? { x: b.swingPip.x, y: b.swingPip.y, scale: b.swingPip.scaleX } : null };
        s.game.loop.sleep();
      }
      // A treat in the air gets one kick.
      const ex = s.explore ? s.explore() : null;
      const tr = ex && ex.solo ? ex.solo.treat : null;
      if (T.treatEar && tr && tr.air && !tr.done && !tr.__kicked && !ex.solo.busy) { tr.__kicked = true; T.treatPressed++; sv.input.simulate('confirm'); }
    } catch (err) {
      T.hookError = String(err && err.stack ? err.stack : err);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return true;
}

function extraFn() {
  const s = window.__slime;
  const sv = s.services;
  const T = window.__t4 || {};
  const ex = s.explore ? s.explore() : null;
  const out = {
    scene: s.scene(), vars: { ...s.state.vars }, flags: { ...s.state.flags },
    strip: [...(T.strip || [])], events: [...(T.events || [])], labels: [...(T.labels || [])], earPressed: T.earPressed || 0, treatPressed: T.treatPressed || 0,
    errors: s.lastErrors.length, hookError: T.hookError || null, solo: null, player: null, followers: 0,
  };
  if (ex && ex.player) {
    out.player = { x: ex.player.tileX, y: ex.player.tileY, facing: ex.player.facing, sheet: ex.player.sheet, moving: !!ex.player.moving };
    out.followers = (ex.followers || []).filter((f) => f.visible).length;
    out.running = !!(ex.runner && ex.runner.running);
    if (ex.solo) out.solo = ex.solo.debug();
  }
  const b = sv.battle;
  if (out.scene === 'Battle' && b && b.model) {
    out.b = {
      round: b.model.round, swung: !!b.swung, lastDodge: b.lastDodge ? JSON.parse(JSON.stringify(b.lastDodge)) : null, dodging: !!b.dodge,
      rings: b.dodge ? b.dodge.objs.filter((o) => o.ring).length : 0, flying: b.dodge ? b.dodge.objs.filter((o) => o.obj && o.obj.active && o.obj.visible).length : 0,
      pip: b.swingPip ? { visible: b.swingPip.visible, x: b.swingPip.x, y: b.swingPip.y, scale: b.swingPip.scaleX } : null,
      hp: Object.fromEntries(b.model.party().map((c) => [c.id, c.hp])), maxHp: Object.fromEntries(b.model.party().map((c) => [c.id, c.maxHp])),
    };
  }
  return out;
}

// ---- the test ---------------------------------------------------------------------------------------------

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const report = { test: 'chapter4_engine', ok: false, checks: 0, failures, sections: {}, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter4_engine' });
  const { log, page } = game;
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok });
    if (!ok) { failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`); log(`FAIL ${name} ${detail !== undefined ? JSON.stringify(detail) : ''}`); }
  };

  let brain = 'tune';
  const makePlan = (b) => {
    const live = (b.enemies || []).filter((e) => !e.ko && !e.fled && e.hp > 0);
    if (brain === 'bail') return { cmd: 'bail' };
    if (brain === 'strum') return { cmd: 'strum', target: live[0] ? live[0].uid : null };
    return { cmd: 'tune' };
  };
  const d = makeDriver(game, {
    defaultPick: (labels) => { notes.push(`menu with no policy: ${JSON.stringify(labels)}; cancelled`); return 'cancel'; },
    makePlan, notes,
  });
  const { ev, probe, press } = d;
  const extra = () => ev(extraFn);
  const hooks = () => ev(hooksFn);
  const shots = [];
  const shot = async (name) => {
    await ev(() => window.__slime.game.loop.sleep());
    try {
      const p = path.join(SHOTS, `ch4e_${name}.png`);
      await page.screenshot({ path: p });
      shots.push(path.relative(ROOT, p));
    } finally {
      await ev(() => window.__slime.game.loop.wake());
    }
  };

  /** Poll until `pred(extra, probe)` holds, settling dialogue (recorded) on the way. */
  const said = [];
  const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const settle = async (label, pred, { timeout = 15000 } = {}) => {
    const t0 = Date.now();
    let lastKey = null;
    let x = null;
    while (Date.now() - t0 < timeout) {
      x = await extra();
      const p = await probe();
      if (await pred(x, p)) return { x, p };
      const top = p.ui && p.ui.top;
      if (top && top.type === 'say' && (top.state === 'complete' || top.state === 'typing')) {
        const key = `${top.who}|${top.page}|${top.text}`;
        if (key !== lastKey) { lastKey = key; said.push({ who: top.who, text: flat(top.text) }); }
        await press('confirm');
        continue;
      }
      await sleep(30);
    }
    throw new Error(`timeout: ${label}; last=${JSON.stringify(x && { scene: x.scene, player: x.player, solo: x.solo, b: x.b })}`);
  };
  const saidLine = (text) => said.some((l) => l.text.includes(text));
  /** The room is hers again: no move playing, no script, no window. */
  const calm = (label) => settle(label, (x, p) => x.scene === 'Explore' && x.player && !x.player.moving && !x.running && !(p.ui && p.ui.busy) && (!x.solo || !x.solo.busy));
  /** One key, then wait for whatever it started. */
  const key = async (action, label = action) => { await press(action); return (await calm(`after ${label}`)).x; };
  /** A string of keys: U D L R trot (or turn, into something solid), c confirm, x cancel. */
  const keys = async (str, label = str) => {
    let x = null;
    const map = { U: 'up', D: 'down', L: 'left', R: 'right', c: 'confirm', x: 'cancel' };
    for (const ch of str) if (map[ch]) x = await key(map[ch], `${label}: ${ch}`);
    return x;
  };
  const at = (x, tx, ty) => !!(x.player && x.player.x === tx && x.player.y === ty);
  const poke = (fn) => ev(fn);
  const runNoWait = (id) => ev((sid) => { window.__slime.runScript(sid); return true; }, id);

  const startFight = async (id) => {
    await ev((eid) => { window.__slime.startBattle(eid); return true; }, id);
    await settle(`fight ${id} starts`, (x) => x.scene === 'Battle');
  };
  /** Let the driver play (TUNE, or whatever the brain says) until the command window of round `n` is open. */
  const toRound = (n, label) => d.drive(label, (p) => p.scene === 'Battle' && p.battle && p.battle.round >= n && battleMenu(p), { predFirst: true, timeout: 60000 });
  const leaveFight = async (label) => {
    brain = 'bail';
    await ev(() => { window.__slime.dodge = 'all'; window.__t4.ear = null; window.__slime.services.battle.model.rng.chance = () => true; return true; });
    d.resetPlan();
    await d.drive(label, (p) => idleOnMap(p), { timeout: 60000 });
    brain = 'tune';
  };

  const sections = {};
  const section = async (name, title, fn) => {
    if (ONLY.length && !ONLY.includes(name)) return;
    const t0 = Date.now();
    const before = failures.length;
    log(`section ${name}: ${title}`);
    try {
      await fn();
    } catch (err) {
      failures.push(`${name} threw: ${err && err.message ? err.message : String(err)}`);
      log(`${name} threw: ${err && err.stack ? err.stack : err}`);
      try { await shot(`fail_${name}`); } catch { /* the page may be gone */ }
    } finally {
      try { await ev(() => { window.__slime.dodge = null; if (window.__t4) { window.__t4.ear = null; window.__t4.treatEar = false; window.__t4.freezeDodge = false; window.__slime.game.loop.wake(); } window.__slime.services.input.releaseAll(); return true; }); } catch { /* the page may be gone */ }
      sections[name] = { title, ok: failures.length === before, ms: Date.now() - t0 };
    }
  };

  try {
    await d.boot();
    await hooks();
    // Saves from the title: the band at level 13 in the dev room, as Chapter 4 finds it.
    const tier1 = practice.members.lucky.map((b) => (b.nodes.find((n) => n.tier === 1) || {}).id);
    const bases = await ev((TIER1) => {
      const st = window.__slime.state;
      const make = (ids, chapter) => {
        st.newGame();
        st.chapter = chapter;
        st.setPosition('dev_ops', 3, 4, 'right');
        st.flags.visited_dev_ops = true;
        for (const id of ids) if (id !== 'lucky') st.party.add(id);
        for (const id of ids) st.party.addXp(id, 926);
        // One tier 1 node a branch, so that tier 2 is a question of the chapter and nothing else.
        if (ids.includes('lucky')) { const l = st.party.get('lucky'); l.nodes = [...TIER1]; l.chops = 6; }
        st.party.healAll();
        return st.toJSON();
      };
      return { two: make(['lucky', 'phoenix'], 4), three: make(['lucky', 'phoenix', 'diego'], 4), four: make(['lucky', 'phoenix', 'diego', 'sticky'], 4), early: make(['lucky', 'phoenix', 'diego'], 2) };
    }, tier1);
    const fresh = async (base, label) => {
      await ev(async (b) => {
        const s = window.__slime;
        s.dodge = null;
        s.services.input.releaseAll();
        await s.loadSave(JSON.parse(JSON.stringify(b)));
        s.textInstant(true);
        s.autoAdvance(false);
        Object.assign(window.__t4, { strip: [], events: [], labels: [], ear: null, earPressed: 0, treatEar: false, treatPressed: 0 });
        return true;
      }, base);
      await hooks();
      said.length = 0;
      brain = 'tune';
      d.resetPlan();
      return d.driveIdle(`${label}: fresh`);
    };

    // ---- A: solo ------------------------------------------------------------------------------------------------
    await section('A', 'solo: the room is hers', async () => {
      const p0 = await fresh(bases.three, 'A');
      check('A before the sequence the band walks the room', p0.player.sheet !== 'bajonka' && p0.followers.filter((f) => f.visible).length === 2, { sheet: p0.player.sheet, followers: p0.followers });
      await runNoWait('dev_ops_begin');
      let x = (await settle('A solo begins', (y) => !!y.solo && !y.running && at(y, 12, 1) && !!y.solo.arrow)).x;
      check('A she starts on the high strip, drawn from her sheet, alone', x.player.sheet === 'bajonka' && x.solo.level === 'high' && x.followers === 0, { player: x.player, level: x.solo.level, followers: x.followers });
      check('A the first objective is marked', x.solo.objective === 'descend' && !!x.solo.arrow && x.solo.mark.join() === '12,2', x.solo);

      // The high strip is three tiles and nothing else.
      x = await keys('LL');
      check('A the strip ends where it ends', at(x, 11, 1), x.player);
      x = await keys('D');
      check('A she cannot walk off it', at(x, 11, 1) && x.solo.level === 'high', x.player);
      x = await keys('x');
      check('A ROLL is closed up high: a dull click', at(x, 11, 1) && x.solo.log.includes('click') && !x.solo.log.includes('roll'), x.solo.log);
      // The pause key gets one line.
      await press('menu');
      await calm('A pause line');
      check('A the pause menu is closed, and says so', saidLine('DEV: management does not pause.'), said);
      // Left alone, she runs FORM once by herself.
      await poke(() => { window.__slime.explore().solo.lastInput = -1e9; return true; });
      x = (await settle('A idle FORM', (y) => y.solo && y.solo.log.includes('form') && !y.solo.busy)).x;
      check('A left alone she runs FORM once, by herself', x.solo.log.includes('idle') && x.solo.log.filter((l) => l === 'form').length === 1, x.solo.log);
      await sleep(200);
      x = await extra();
      check('A and only once', x.solo.log.filter((l) => l === 'idle').length === 1, x.solo.log);

      // DROP, and the objective that only asked her to get down.
      x = await keys('RDc');
      check('A DROP: the three-point landing puts her on the floor', at(x, 12, 2) && x.solo.level === 'low' && x.solo.log.includes('drop'), { player: x.player, log: x.solo.log });
      check('A getting down was the first objective', x.flags.dev_ops_down === true && x.solo.objective === 'board', { flags: x.flags.dev_ops_down, objective: x.solo.objective });
      await shot('a_solo');

      // A later objective answers with a dull click and nothing else.
      const clicks = x.solo.log.filter((l) => l === 'click').length;
      x = await keys('LLLLLLLDDDDc');
      check('A a later objective answers with a click and nothing else', at(x, 5, 6) && x.solo.log.filter((l) => l === 'click').length === clicks + 1 && !x.flags.dev_ops_spliced && x.solo.presses === 0, { player: x.player, log: x.solo.log });

      // CLIMB back up, and DROP again.
      x = await keys('UUUURRRRRRRUc');
      check('A CLIMB: back on the strip', at(x, 12, 1) && x.solo.level === 'high' && x.solo.log.includes('climb') && x.player.facing === 'down', { player: x.player, log: x.solo.log });
      x = await keys('c');
      check('A and down again', at(x, 12, 2) && x.solo.level === 'low' && x.solo.log.filter((l) => l === 'drop').length === 2, x.player);

      // The board: it hands her something, and with it in her teeth ROLL is closed.
      x = await keys('DRc');
      check('A the board: the objective is met facing it, and its script runs', x.flags.dev_ops_board === true && x.solo.carry === 'mine' && saidLine('DEV: the board comes up. One mine.'), { flags: x.flags.dev_ops_board, carry: x.solo.carry, said });
      const before = x.solo.log.length;
      x = await keys('x');
      check('A carrying, ROLL is closed', at(x, 12, 3) && x.solo.log[before] === 'click', { player: x.player, log: x.solo.log.slice(before) });
      x = await keys('ULLLLUc');
      check('A she sets it down where the objective says', x.flags.dev_ops_mineSet === true && x.solo.carry === null && x.solo.objective === 'splice', { flags: x.flags.dev_ops_mineSet, carry: x.solo.carry, objective: x.solo.objective });

      // VAULT over the counter.
      x = await keys('LDDDDRc');
      check('A VAULT: over the counter onto the tile behind it', at(x, 9, 6) && x.solo.log.includes('vault'), { player: x.player, log: x.solo.log });

      // A player's tap, not the driver's: she turns on the spot (src/engine/Steering.js).
      await ev(() => window.__slime.hold('left', 40));
      await sleep(80);
      x = await extra();
      check('A a tap at a new side turns her and she stays put', at(x, 9, 6) && x.player.facing === 'left', x.player);

      // A glance: the tell, the tinted tiles, and a ROLL that goes under it.
      x = await keys('ULLL');
      check('A in place for the glance', at(x, 6, 5) && x.player.facing === 'left', x.player);
      await poke(() => { window.__slime.explore().solo.watchers[0].at = 0; return true; });
      x = (await settle('A the glance holds', (y) => y.solo && y.solo.watchers[0].state === 'hold')).x;
      check('A the glance tints its tiles', x.solo.tints === 4 && !x.solo.sitting, x.solo);
      await shot('a_glance');
      x = await keys('x');
      check('A a ROLL goes under a glance', at(x, 4, 5) && x.solo.log.includes('roll') && !x.solo.sitting && !x.vars.dev_ops_seen, { player: x.player, sitting: x.solo.sitting, seen: x.vars.dev_ops_seen });
      await press('right');
      x = (await settle('A seen', (y) => y.solo && y.solo.sitting && !y.running && !y.solo.busy && y.vars.dev_ops_seen === 1)).x;
      check('A walking into it, she is a dog on the floor', at(x, 5, 5) && x.solo.sitting && saidLine('DEV: she is a dog on the floor.'), { player: x.player, said });
      await press('left');
      await sleep(150);
      x = await extra();
      check('A while it holds she does not move', at(x, 5, 5) && x.solo.sitting, x.player);
      await poke(() => { window.__slime.explore().solo.watchers[0].at = 0; return true; });
      x = (await settle('A the glance passes', (y) => y.solo && y.solo.watchers[0].state === 'idle')).x;
      check('A the glance passes and she is up', !x.solo.sitting && x.solo.tints === 0, x.solo);

      // The splice takes three presses. A glance in the middle starts it over.
      x = await keys('Dc');
      check('A the splice: one press in', at(x, 5, 6) && x.solo.presses === 1 && !x.flags.dev_ops_spliced, { player: x.player, presses: x.solo.presses });
      await poke(() => { window.__slime.explore().solo.watchers[0].at = 0; return true; });
      x = (await settle('A seen mid-splice', (y) => y.solo && y.solo.sitting && y.vars.dev_ops_seen === 2)).x;
      check('A a glance in the middle starts the objective over', x.solo.presses === 0 && !x.flags.dev_ops_spliced, x.solo);
      await poke(() => { window.__slime.explore().solo.watchers[0].at = 0; return true; });
      await settle('A the second glance passes', (y) => y.solo && y.solo.watchers[0].state === 'idle' && !y.solo.sitting);
      x = await keys('cc');
      check('A two presses are not three', x.solo.presses === 2 && !x.flags.dev_ops_spliced, x.solo.presses);
      x = await keys('c');
      check('A the third press finishes it and hands her the toy', x.flags.dev_ops_spliced === true && x.solo.carry === 'toy', { flags: x.flags.dev_ops_spliced, carry: x.solo.carry });

      // The toy goes on one of three tiles, and the game remembers which.
      x = await keys('DRDc');
      check('A the toy: any of its tiles, and the one she used is kept', at(x, 6, 8) && x.flags.dev_ops_toySet === true && x.vars.dev_ops_toyTile === 2 && x.solo.carry === null, { player: x.player, tile: x.vars.dev_ops_toyTile });

      // A thing to look at.
      const forms = x.solo.log.filter((l) => l === 'form').length;
      x = await keys('DRRRRc');
      check('A confirm on a thing looks at it', at(x, 9, 9) && saidLine('DEV: a sack. She looks at it.') && x.solo.log.filter((l) => l === 'form').length === forms, { player: x.player, said });

      // A treat in the air, and a kick that sends it back.
      x = await keys('DRRU');
      check('A in place for the treat', at(x, 11, 9), x.player);
      await poke(() => { window.__t4.treatEar = true; window.__slime.explore().solo.nextThrow = 0; return true; });
      x = (await settle('A the treat', (y) => y.solo && y.solo.log.includes('throw') && !y.solo.treat && !y.solo.busy, { timeout: 8000 })).x;
      check('A a FORM kick sends the treat back to the bag', x.solo.log.includes('treat') && x.vars.dev_ops_treats === 1, { log: x.solo.log, treats: x.vars.dev_ops_treats, pressed: x.treatPressed });
      await poke(() => { window.__t4.treatEar = false; return true; });

      // FORM beside him: the last kick stops a pixel short, and he says something once.
      x = await keys('U');
      for (let k = 0; k < 3 && !x.solo.log.includes('pull'); k++) x = await keys('c');
      check('A FORM beside him: the kick is pulled', at(x, 11, 8) && x.solo.log.includes('pull') && saidLine('DEV: not like this.') && x.player.facing === 'right', { player: x.player, log: x.solo.log, said });

      // Under the table: only a ROLL gets in, and getting in ends the sequence.
      x = await keys('LLLLLLLLDD');
      check('A a low tile cannot be walked into', at(x, 3, 9) && x.player.facing === 'down', x.player);
      await press('cancel');
      x = (await settle('A the sequence ends', (y) => !y.solo && !y.running && y.player && y.player.sheet !== 'bajonka' && y.flags.dev_ops_waited === true)).x;
      check('A a ROLL gets in, and the last objective hands the room back', saidLine('DEV: she waits under the table.') && at(x, 3, 4) && x.followers === 2 && x.flags.solo_dev_ops === false, { player: x.player, followers: x.followers, said });
    });

    // ---- B: the dodge ring, on the swung eighth ------------------------------------------------------------------
    await section('B', 'dodges and swing', async () => {
      await fresh(bases.two, 'B');
      // STRUM, not TUNE: a member who is TUNING cannot dodge.
      brain = 'strum';
      await ev(() => { window.__slime.dodge = 'all'; return true; });
      await startFight('dev_ops_swing');
      let p = await toRound(1, 'B round 1');
      let x = await extra();
      check('B the fight is swung, and the pip is up beside the lamp', x.b.swung && x.b.pip && x.b.pip.visible && x.b.pip.x === 92 && x.b.pip.scale === 1, x.b);
      check('B forced: every hit dodged, nobody hurt', x.b.lastDodge && x.b.lastDodge.grid === 'swing' && x.b.lastDodge.hits === 2 && x.b.lastDodge.result.join() === '1,1' && x.b.hp.lucky === x.b.maxHp.lucky && x.b.hp.phoenix === x.b.maxHp.phoenix, x.b);
      check('B the move says so in its own words', x.strip.some((t) => /DEV: it goes past Lucky\./.test(t)) && x.events.filter((e) => e.type === 'damage' && e.dodged).length === 2, x.strip.slice(-6));

      await ev(() => { window.__slime.dodge = 'none'; return true; });
      p = await toRound(2, 'B round 2');
      x = await extra();
      check('B forced the other way: every hit lands', x.b.lastDodge.result.join() === '0,0' && x.b.hp.lucky < x.b.maxHp.lucky && x.b.hp.phoenix < x.b.maxHp.phoenix, x.b);

      // By hand, late: on the swung eighth each one lands on.
      const hp2 = x.b.hp;
      await ev(() => { window.__slime.dodge = null; window.__t4.ear = 'late'; window.__t4.earPressed = 0; window.__t4.labels = []; return true; });
      p = await toRound(3, 'B round 3');
      x = await extra();
      check('B by hand, behind the beat: both rings dodged', x.b.lastDodge.forced === false && x.b.lastDodge.result.join() === '1,1' && x.earPressed === 2 && x.b.hp.lucky >= hp2.lucky && x.b.hp.phoenix >= hp2.phoenix, { last: x.b.lastDodge, pressed: x.earPressed, hp: x.b.hp, hp2, labels: x.labels });

      // By hand, on the beat: too clean.
      await ev(() => { window.__t4.ear = 'beat'; window.__t4.earPressed = 0; window.__t4.labels = []; return true; });
      p = await toRound(4, 'B round 4');
      x = await extra();
      check('B by hand, on the beat: TOO CLEAN, and it lands', x.b.lastDodge.result.join() === '0,0' && x.labels.filter((l) => l === 'TOO CLEAN').length === 2, { last: x.b.lastDodge, labels: x.labels, pressed: x.earPressed });

      // No hands: the rings close, the pip comes to the middle, and everything lands.
      await ev(() => { window.__t4.ear = null; return true; });
      await ev(() => { window.__t4.freezeDodge = true; window.__t4.frozen = null; return true; });
      d.resetPlan();
      const round5 = toRound(5, 'B round 5');
      let seen = null;
      for (const t0 = Date.now(); Date.now() - t0 < 20000 && !seen;) {
        seen = await ev(() => window.__t4.frozen);
        if (!seen) await sleep(20);
      }
      if (seen) {
        const file = path.join(SHOTS, 'ch4e_b_dodge.png');
        await page.screenshot({ path: file });
        shots.push(path.relative(ROOT, file));
      }
      await ev(() => { window.__t4.freezeDodge = false; window.__slime.game.loop.wake(); return true; });
      check('B on screen: a ring for each of them, the pip in the middle', !!seen && seen.rings === 2 && seen.pip.scale === 2 && seen.pip.y === 96, seen);
      p = await round5;
      x = await extra();
      check('B no press at all: it lands', x.b.lastDodge.result.join() === '0,0', x.b.lastDodge);
      await leaveFight('B out');
      check('B back on the map', (await probe()).snap.map === 'dev_ops', null);
      void p;
    });

    // ---- C: a volley, and the drummer -----------------------------------------------------------------------------
    await section('C', 'a volley', async () => {
      await fresh(bases.four, 'C');
      brain = 'strum';
      await ev(() => { window.__slime.dodge = 'all'; return true; });
      await startFight('dev_ops_volley');
      await toRound(2, 'C round 2');
      const x = await extra();
      const v = x.events.find((e) => e.type === 'volley');
      check('C the volley is one event: six syllables, one knocked out by the drummer', !!v && v.knocked === 1 && v.throws.length === 5 && v.grid === 'swing', v);
      check('C CLANG', x.labels.includes('CLANG') && x.strip.some((t) => /CLANG\. One .* leaves the air\./.test(t)), { labels: x.labels, strip: x.strip.slice(-8) });
      check('C every syllable that was thrown has a press', x.b.lastDodge && x.b.lastDodge.hits === 5 && x.b.lastDodge.result.every((r) => r === 1), x.b.lastDodge);
      check('C and when they all go past, the move says so', x.strip.some((t) => /DEV: every syllable goes past\./.test(t)), x.strip.slice(-8));
      await leaveFight('C out');
    });

    // ---- D: tier 2 on the page, and the card -------------------------------------------------------------------------
    await section('D', 'tier 2 and the linoleum card', async () => {
      const page2 = async (base, label) => {
        await fresh(base, label);
        const n = d.practiceSeen.length;
        await ev(() => { const ex = window.__slime.explore(); ex.runner.run([{ practice: true }], { scriptId: 'dev_practice' }); return true; });
        await d.drive(`${label}: the page`, (p) => idleOnMap(p) && d.practiceSeen.length > n, { timeout: 15000 });
        return d.practiceSeen[n];
      };
      const early = await page2(bases.early, 'D chapter 2');
      const now = await page2(bases.three, 'D chapter 4');
      check('D in Chapter 2 the second row is locked', early && early.rows[1] === 'xo xo xo' && early.rows[2] === 'll ll ll', early && early.rows);
      check('D in Chapter 4 the second row is open: two nodes a branch', now && now.rows[2] === 'oo oo oo' && now.rows[3] === 'll ll ll', now && now.rows);
      await fresh(bases.three, 'D card');
      await runNoWait('dev_ops_card');
      await sleep(150);
      await shot('d_card');
      await d.driveIdle('D card over');
      const x = await extra();
      check('D the card comes and goes clean', x.errors === 0, x.errors);
    });

    // ---- E: part two's battle engine on screen: four ahead, the struck step, the strikes, the quarter marks ----------
    await section('E', 'quantized, the cycle judge and the strikes', async () => {
      await fresh(bases.four, 'E');
      brain = 'strum';
      await ev(() => { window.__slime.dodge = 'all'; window.__slime.cycle = 'clean'; return true; });
      await startFight('dev_ops_quant');
      await toRound(2, 'E round 2');
      await ev(async () => { const b = window.__slime.services.battle; b.model.setStrikes(2); await b.playEvents(b.model.drain()); return true; });
      const st = await ev(() => {
        const b = window.__slime.services.battle; const m = b.model; const e = m.living('enemy')[0];
        const sched = b.hud.schedules ? [...b.hud.schedules.values()][0] : null;
        return {
          sched: sched ? sched.map((x) => x.name) : null, objs: (b.hud.scheduleObjs || []).length,
          lit: (b.hud.strikeObjs || []).filter((o) => o.mark.visible).length, boxes: (b.hud.strikeObjs || []).length,
          quarters: !!(b.hud.lamp && b.hud.lamp.quarters), step: e.step, judge: m.judge,
        };
      });
      check('E the SETLIST shows his next four moves under his name', !!st.sched && st.sched.length === 4 && st.objs === 5 && st.step >= 1, st);
      check('E the judges\' table: three boxes, two lit', st.boxes === 3 && st.lit === 2, st);
      check('E a cycle fight shows the four quarter marks', st.judge === 'cycle' && st.quarters, st);
      await shot('e_quant');
      // BZZZZT on him: the next step is struck through, in red, on the list.
      await ev(async () => { const b = window.__slime.services.battle; const m = b.model; m.cancelAnnounced(m.living('enemy')[0], null); await b.playEvents(m.drain()); return true; });
      await sleep(600);
      const struck = await ev(() => {
        const b = window.__slime.services.battle; const e = b.model.living('enemy')[0];
        const sched = [...b.hud.schedules.values()][0];
        return { first: sched[0], step: e.step, struck: [...e.struck] };
      });
      check('E BZZZZT strikes his next step, and the list shows it', struck.first && (struck.first.struck === true || struck.first.reach === true), struck);
      await toRound(3, 'E round 3');
      const after = await ev(() => { const e = window.__slime.services.battle.model.living('enemy')[0]; return { step: e.step, struck: [...e.struck] }; });
      check('E the struck turn passes with nothing in it, and the schedule does not slip', after.step > struck.step && after.struck.length === 0, { struck, after });
      await ev(() => { window.__slime.cycle = null; return true; });
      await leaveFight('E out');
    });

    // ---- F: the pit, at the lip of the stage (engine/battle/Pit.js) -------------------------------------------------
    await section('F', 'the pit opens, asks, and is heckled', async () => {
      await fresh(bases.four, 'F');
      brain = 'strum';
      await ev(() => { window.__slime.dodge = 'all'; return true; });
      await startFight('ch04_bring_it_back');
      await toRound(1, 'F round 1');
      const pitNow = () => ev(() => {
        const b = window.__slime.services.battle; const m = b.model; const v = b.pitView;
        return { open: !!(m.pit && m.pit.open), request: m.pit && m.pit.request ? m.pit.request.id : null, people: v ? v.people.length : 0, ask: v && v.ask ? v.ask.text : null, heckler: !!(v && v.heckler), round: m.round, crowd: m.stageBars.right.value };
      });
      let pv = await pitNow();
      check('F Punk 2 at the door: five people at the lip of the stage, and one of them wants a song', pv.open && pv.people === 5 && !!pv.request && /!$/.test(pv.ask || '') && !pv.heckler, pv);
      await shot('f_pit');
      await toRound(2, 'F round 2');
      pv = await pitNow();
      check('F round 2: somebody at the back', pv.heckler && pv.round === 2, pv);
      await shot('f_heckler');
      await ev(async () => { const b = window.__slime.services.battle; const m = b.model; m.pit.action(m, m.find('lucky'), { cmd: 'noise' }); await b.playEvents(m.drain()); return true; });
      pv = await pitNow();
      check('F NOISE: he is gone, and the five are still there', !pv.heckler && pv.people === 5, pv);
      await fresh(bases.four, 'F out');
    });

    // ---- F2: the eternal worm turns behind Vermis Aeternus (BattleScene.showWorm) --------------------------------
    await section('F2', 'the eternal worm turns behind the band for one song', async () => {
      await fresh(bases.four, 'F2');
      brain = 'tune';
      await ev(() => { const s = window.__slime; s.dodge = 'all'; s.state.vars.setlist = { ...(s.state.vars.setlist || {}), ch04_bring_it_back: ['vermis', 'monsters', 'inflation', 'spud'] }; return true; });
      await startFight('ch04_bring_it_back');
      await toRound(1, 'F2 round 1');
      const worm = () => ev(() => { const b = window.__slime.services.battle; return { on: !!b.wormView, song: b.model.song ? b.model.song.id : null, round: b.model.round }; });
      let w = await worm();
      check('F2 round 1 is Vermis Aeternus, and the worm is behind the band', w.on && w.song === 'vermis', w);
      await sleep(400);
      await shot('f2_worm');
      await toRound(2, 'F2 round 2');
      w = await worm();
      check('F2 round 2 is Monsters, and the worm is gone', !w.on && w.song === 'monsters', w);
      await fresh(bases.four, 'F2 out');
    });

    // ---- G: spot the cop ------------------------------------------------------------------------------------------
    await section('G', 'spot the cop: the fan in Lot C can be left alone, or not', async () => {
      await fresh(bases.four, 'G');
      await ev(() => { const s = window.__slime; s.state.flags.visited_ch04_lot = true; s.explore().runner.exec([{ teleport: { map: 'ch04_lot', x: 25, y: 14, facing: 'right' } }], {}); return true; });
      let p = await d.drive('G in the lot', (q) => q.scene === 'Explore' && q.snap.map === 'ch04_lot' && idleOnMap(q), { timeout: 30000 });
      const cop = () => ev(() => { const e = window.__slime.explore().entities.get('lot_cop'); return e ? { sheet: e.sheet, x: e.tileX, y: e.tileY } : null; });
      const tally = () => ev(() => { const st = window.__slime.state; return { n: st.vars.stats.copsSpotted || 0, found: !!st.flags.cop4, down: !!st.flags.ch04_copDown, scene: window.__slime.scene() }; });
      let c = await cop();
      check('G a man with a pink mohawk stands in the corner of Lot C', !!c && c.x === 27 && c.y === 14 && /^cop_fan/.test(c.sheet || ''), c);
      await shot('g_fan');
      let m0 = d.menus.length;
      d.uiPlan.push({ match: (l) => l[0] === 'Leave it', pick: 0 });
      p = await d.interact(27, 14, 'G the fan');
      let t = await tally();
      check('G looking at him counts him, and the choice is to leave it or say something', t.n === 1 && t.found && d.menus.slice(m0).some((m) => m.labels.join() === 'Leave it,Say something' && m.pick === 0), { t, menus: d.menus.slice(m0) });
      check('G [Leave it]: no fight', t.scene === 'Explore' && !t.down && !!(await cop()), t);
      d.uiPlan.push({ match: (l) => l[0] === 'Leave it', pick: 1 });
      brain = 'strum';
      await ev(() => { window.__slime.dodge = 'all'; return true; });
      await d.interact(27, 14, 'G the fan again', { settle: false });
      p = await d.drive('G the fight with the fan', (q) => q.scene === 'Explore' && q.snap.flags.ch04_copDown === true && idleOnMap(q), { timeout: 300000 });
      t = await tally();
      check('G [Say something]: he calls it in, the band wins, and he is gone', t.down && !(await cop()) && d.seenLine('cop_fan', 'Dispatch. I have been made.') && d.seenLine('narrator', 'He leaves the mohawk. It is still warm.'), t);
      check('G he is counted once', t.n === 1, t);
      brain = 'tune';
    });

    // ---- H: crate digging -----------------------------------------------------------------------------------------
    await section('H', 'crate digging: the distro crate by the merch table', async () => {
      await fresh(bases.four, 'H');
      await ev(() => { const s = window.__slime; s.state.flags.visited_ch04_grounds = true; s.explore().runner.exec([{ teleport: { map: 'ch04_grounds', x: 3, y: 10, facing: 'up' } }], {}); return true; });
      await d.drive('H on the grounds', (q) => q.scene === 'Explore' && q.snap.map === 'ch04_grounds' && idleOnMap(q), { timeout: 30000 });
      const crate = await ev(() => { const e = window.__slime.explore().entities.get('distro_crate'); return e ? { sheet: e.sheet, x: e.tileX, y: e.tileY } : null; });
      check('H a crate of records sits by the merch table', !!crate && crate.sheet === 'obj_record_crate' && crate.x === 2 && crate.y === 8, crate);
      const tapes = () => ev(() => { const st = window.__slime.state; return { tapes: st.inventory.count('mixtape'), mine: st.vars.crates.ch4 || null }; });
      const before = await tapes();
      // Open the bin by hand to look at the page, then let the driver flip through it.
      await ev(() => { window.__slime.explore().runner.exec([{ crate: 'ch4' }], {}); return true; });
      let p = await d.drive('H the bin is open', (q) => q.ui && q.ui.top && q.ui.top.type === 'crate' && q.ui.top.state === 'open', { predFirst: true, timeout: 10000 });
      const top = p.ui.top;
      check('H it opens on THE SCHWAG, first of four, and its cover is drawn', top.name === 'DISTRO CRATE' && top.title === 'THE SCHWAG' && top.cover === 'the_schwag' && top.count === 4 && !top.keeper, top);
      await shot('h_crate');
      const c0 = d.cards.length;
      p = await d.drive('H the bin is put away', (q) => idleOnMap(q), { timeout: 30000 });
      const flipped = d.cards.slice(c0).filter((c) => c.type === 'crate');
      const after = await tapes();
      check('H the driver flips to the tape and takes it', flipped.length >= 1 && flipped[flipped.length - 1].keeper && flipped[flipped.length - 1].record === 'tape_ch4', flipped);
      check('H the tape is in the bag, and the bin remembers', after.tapes === before.tapes + 1 && !!after.mine && after.mine.kept === true && after.mine.seen.includes('the_schwag') && after.mine.seen.includes('tape_ch4'), { before, after });
      p = await d.interact(2, 8, 'H the crate again');
      const again = await tapes();
      check('H the second time there is no tape to take', again.tapes === after.tapes && d.seenLine('narrator', 'DISTRO, in marker.'), again);
    });

    const last = await extra();
    check('no errors in the game\'s own log', last.errors === 0, last.errors);
    check('the recorders ran clean', !last.hookError, last.hookError);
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
  process.stdout.write(`${JSON.stringify({ test: 'chapter4_engine', ok: false, failures: [String(err && err.stack ? err.stack : err)] })}\n`);
  process.exit(1);
});
