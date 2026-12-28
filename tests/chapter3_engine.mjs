#!/usr/bin/env node
// Chapter 3's engine, on screen (docs/chapters/CH03_DESIGN.md "Engine extensions" and "Tests"). The dev room
// (src/data/maps/dev_quiet.json) and its four dev fights prove, in a real browser, what the fast suites prove in
// Node: the room's word on the field and in battle, the Shush and the chase it starts, the deadline clock, the
// bench and a carried status, whispers and small type, the library slip, the words that fill the screen, the TABS
// page, the pickup helpers, the save point's new page, TALK, and BAJONKA; and from part two the thirteen-step grid
// tapped by hand, a crack, SPLATTER and a Sync, the collar (THE COLLAR, the portrait strip, the return at the curtain),
// Sticky's word face, the drill, and the networking scene. Every section starts from a save made
// here and ends in a state the next one does not depend on, so one failure does not hide the rest.
//
//   node tests/chapter3_engine.mjs              (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   ONLY=A,J node tests/chapter3_engine.mjs     runs some sections
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import path from 'node:path';
import { ROOT, SHOTS, openGame, makeDriver, idleOnMap, sleep } from './lib/harness.mjs';

const ONLY = (process.env.ONLY || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
const WHITE = '#f8f8f8';
/** The field draws white as #f8f8f8 and the battle HUD as #ffffff. */
const isWhite = (c) => c === '#f8f8f8' || c === '#ffffff';

// ---- in-page helpers (each runs in the page, so each is self-contained) ---------------------------------

/** Install the recorders once: toasts, the battle strip, and a frame log that can freeze the loop on a word. */
function hooksFn() {
  const s = window.__slime;
  const sv = s.services;
  const T = window.__t = window.__t || { toasts: [], strip: [], frames: [], events: [], logging: false, freezeOn: null, frozen: null };
  if (sv.ui && !sv.ui.__ch3hooked) {
    const orig = sv.ui.toast.bind(sv.ui);
    sv.ui.toast = (text, ...rest) => { T.toasts.push(String(text)); return orig(text, ...rest); };
    sv.ui.__ch3hooked = true;
  }
  if (T.loop) return true;
  T.loop = true;
  const tick = () => {
    try {
      const b = sv.battle;
      // The scene drains the model's events as it plays them; keep the ones the grid sections read.
      if (b && b.model && !b.model.__ch3rec) {
        const m = b.model;
        const emit = m.emit.bind(m);
        m.emit = (ev) => { if (ev && ['grid', 'damage', 'text', 'crack'].includes(ev.type)) T.events.push({ ...ev }); return emit(ev); };
        m.__ch3rec = true;
      }
      if (b && b.hud) {
        const proto = Object.getPrototypeOf(b.hud);
        if (!proto.__ch3hooked) {
          const o = proto.showMessage;
          proto.showMessage = function showMessage(text, opts) { T.strip.push(String(text)); return o.call(this, text, opts); };
          proto.__ch3hooked = true;
        }
      }
      const ui = sv.ui;
      const word = ui && ui._word ? ui._word.word : null;
      if (T.logging) {
        const ex = s.explore ? s.explore() : null;
        const scene = s.scene();
        const f = { t: Math.round(performance.now()), scene, word, lock: ex ? ex.lockCount : 0, fade: ex && ex.cameras && ex.cameras.main ? ex.cameras.main.fadeEffect.alpha : null };
        if (ex && ex.entities) {
          for (const id of ['fish_near', 'fish_far', 'dev_stand', 'dev_ghost', 'spud_1', 'spud_5']) {
            const e = ex.entities.get(id);
            f[id] = e && e.active ? { x: e.tileX, y: e.tileY, b: e.behavior, sc: !!e.shushChase } : null;
          }
          const d = typeof ex.follower === 'function' ? ex.follower('diego') : null;
          f.diego = d ? { x: d.tileX, y: d.tileY, fetching: d.fetching || 0 } : null;
        }
        if (scene === 'Battle' && b && b.model && b.hud) {
          f.b = {
            dark: !!b.dark, thud: !!(b.dark && b.dark.thud && b.dark.thud.visible), lit: b.hud.word ? b.hud.word.lit : null,
            stacked: [...b.actors.values()].filter((v) => v.stacked).map((v) => v.uid),
            bubbles: [...b.bubbles.values()].map((v) => v.text),
            reading: b.model.enemies().filter((c) => (c.status || []).some((st) => st.id === 'READING')).map((c) => c.uid),
          };
        }
        T.frames.push(f);
      }
      // Freeze two frames after the word is first seen, so the canvas has drawn it.
      if (T.freezeOn && word === T.freezeOn && !T.frozen) {
        T.freezeIn = (T.freezeIn ?? 3) - 1;
        if (T.freezeIn <= 0) {
          s.game.loop.sleep();
          T.frozen = word;
          T.freezeOn = null;
          T.freezeIn = null;
        }
      }
    } catch (err) {
      T.hookError = String(err && err.message ? err.message : err);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return true;
}

/** What the probe does not carry: the field word, the tag, entity internals, and the battle screen's pieces. */
function extraFn() {
  const s = window.__slime;
  const sv = s.services;
  const T = window.__t || {};
  const ex = s.explore ? s.explore() : null;
  const ui = sv.ui;
  const out = {
    scene: s.scene(), vars: { ...s.state.vars }, flags: { ...s.state.flags }, money: s.state.money,
    party: s.state.party.toJSON(), deadline: s.deadline(),
    toasts: [...(T.toasts || [])], strip: [...(T.strip || [])],
    word: ui && ui._word ? { ...ui._word } : null, lastWord: ui && ui.lastWord ? { ...ui.lastWord } : null,
    thin: sv.audio ? sv.audio.musicThin ?? null : null,
    lastBattle: sv.lastBattle ? JSON.parse(JSON.stringify(sv.lastBattle)) : null,
    errors: s.lastErrors.length, hookError: T.hookError || null,
  };
  if (ex && ex.player) {
    const h = ex.noiseHud;
    out.field = h && h.back.active ? { word: h.word, lit: h.lit, n: h.letters.length, colors: h.letters.map((t) => t.style.color) } : null;
    const d = ex.deadline;
    out.tag = d && d.text.active ? { text: d.text.text, look: d.look, color: d.text.style.color } : null;
    out.clockHolds = ex.clockHolds;
    out.ents = {};
    for (const e of ex.entities.values()) {
      if (e === ex.player || e.type === 'follower') continue;
      out.ents[e.id] = { x: e.tileX, y: e.tileY, behavior: e.behavior, sight: e.sight, engaged: !!e.engaged, shushChase: !!e.shushChase, shushFrom: e.shushFrom || null, fetching: e.fetching || 0, claimed: !!e.claimed, active: !!e.active };
    }
    out.followers = (ex.followers || []).map((f) => ({ id: f.memberId, x: f.tileX, y: f.tileY, fetching: f.fetching || 0, visible: f.visible }));
    out.player = { x: ex.player.tileX, y: ex.player.tileY, sheet: ex.player.sheet, facing: ex.player.facing };
  }
  const top = ui && ui._stack ? ui._stack[ui._stack.length - 1] : null;
  out.hints = top && Array.isArray(top.items) ? top.items.map((it) => it.hint ?? null) : null;
  // The dialogue box on top: its portrait, the collar strip over it, and the word face.
  out.box = top && top.portraitId !== undefined && typeof top.forceClose === 'function'
    ? { who: top.who || null, state: top.state, portrait: top.portraitId || null, strip: top.portraitStrip ? { w: top.portraitStrip.width, h: top.portraitStrip.height, frame: top.portraitStrip.frame && top.portraitStrip.frame.name !== '__BASE' ? top.portraitStrip.frame.name : null } : null, wordFace: !!top.wordFace, color: top.textColor || null }
    : null;
  const sm = s.game.scene;
  if (sm.isActive('Networking')) {
    const nw = sm.getScene('Networking');
    out.net = { list: nw.listResolve ? nw.listItems.map((it) => it.kind) : null, sel: nw.listSel, roi: nw.roi, shown: nw.shown, exchanges: nw.exchanges, marks: nw.listObjs.length, balloon: nw.balloonText ? nw.balloonText.text : null };
  }
  const b = sv.battle;
  if (out.scene === 'Battle' && b && b.model && b.hud) {
    const hud = b.hud;
    const m = b.model;
    const mn = hud.activeMenu;
    let menu = null;
    if (mn) {
      if (mn.targets) menu = { kind: 'target', state: mn.state, i: mn.i, targets: mn.targets.map((t) => ({ uid: t.uid, name: t.name, side: t.side, tag: t.tag || null, gray: t.gray || null, bar: t.bar || null })) };
      else if (mn.items) menu = { kind: mn.cols > 1 ? 'command' : 'list', state: mn.state, selected: mn.selected, items: mn.items.map((it) => ({ id: it.id ?? null, label: it.label ?? null, right: it.right ?? null, disabled: !!it.disabled, desc: it.desc || null, reason: it.reason || null })) };
      else menu = { kind: 'prompt', state: mn.state };
    }
    const cur = m.current;
    out.b = {
      id: m.encounterId, round: m.round,
      word: hud.word ? { lit: hud.word.lit, n: hud.word.letters.length } : null,
      noise: m.noise ? { letters: m.noise.letters, shushes: m.noise.shushes, max: m.noise.max } : null,
      legend: hud.legend ? { text: hud.legend.text.text, color: hud.legend.text.style.color, x: hud.legend.back.x } : null,
      tag: hud.deadlineTag ? { text: hud.deadlineTag.text.text, color: hud.deadlineTag.text.style.color } : null,
      bubbles: [...b.bubbles.entries()].map(([uid, v]) => ({ uid, text: v.text })),
      bars: [...hud.barPlates.entries()].map(([uid, v]) => ({ uid, num: v.num.text })),
      lamp: hud.lamp ? { steps: hud.lamp.steps, pips: hud.lamp.pips.length, shown: hud.lamp.shown } : null,
      gridOpen: !!b.grid,
      grids: (T.events || []).filter((e) => e.type === 'grid').map((e) => ({ i: e.i, word: e.word, landed: e.landed })),
      gridHits: (T.events || []).filter((e) => e.type === 'damage' && !e.miss && e.grid).length,
      cracks: m.enemies().map((c) => ({ uid: c.uid, id: c.id, cracks: c.cracks || 0 })),
      hums: (T.events || []).filter((e) => e.type === 'text' && /rated for four-four/.test(e.text || '')).length,
      tint: (() => { const v = [...b.actors.values()].find((a) => a.c && a.c.id === 'sticky'); return v && v.sprite ? v.sprite.tintTopLeft : null; })(),
      dark: !!b.dark, darkCount: b.darkCount || 0, stackCount: b.stackCount || 0, shushWord: b.shushWord || null, smallCount: b.smallCount || null,
      msg: hud.msgText && hud.msgText.visible ? hud.msgText.text : null,
      menu,
      actor: cur ? cur.uid : null, actorId: cur ? cur.id : null,
      commands: cur && cur.side === 'party' ? m.commands(cur.uid).map((c) => ({ id: c.id, disabled: !!c.disabled, reason: c.reason || null, legend: !!c.legend })) : [],
      enemies: m.enemies().map((c) => ({ uid: c.uid, id: c.id, name: c.name, hp: c.hp, status: (c.status || []).map((st) => st.id), stacked: !!(b.actors.get(c.uid) || {}).stacked, fled: !!c.fled, ko: !!c.ko, bar: c.bar ? c.bar.value : null })),
      party: m.party().map((c) => ({ uid: c.uid, id: c.id, status: (c.status || []).map((st) => st.id), amp: c.amp })),
    };
  }
  return out;
}

/**
 * Tap the grid by hand: wait for the battle's grid bar, then press confirm through the real input on each accent the
 * pattern marks (the first is never pressed: it lands on its own). Resolves with the accents pressed.
 */
function tapGridFn(pattern) {
  const s = window.__slime;
  return new Promise((resolve) => {
    const pressed = [];
    let seen = false;
    const t0 = performance.now();
    const tick = () => {
      const b = s.services.battle;
      const g = b ? b.grid : null;
      if (!g) {
        if (seen || performance.now() - t0 > 15000) { resolve({ pressed, seen }); return; }
        requestAnimationFrame(tick);
        return;
      }
      seen = true;
      const info = b.clock.read();
      const acc = b.clock.gridAccents(info);
      const rel = (info.bar - g.bar) * info.barMs + info.inBar;
      acc.at.forEach((at, i) => {
        if (i > 0 && pattern[i] && !pressed.includes(i) && !g.done.has(i) && Math.abs(rel - at) <= 12) { pressed.push(i); s.services.input.simulate('confirm'); }
      });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

// ---- the test ---------------------------------------------------------------------------------------------

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const report = { test: 'chapter3_engine', ok: false, checks: 0, failures, sections: {}, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter3_engine' });
  const { log, page } = game;
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok });
    if (!ok) { failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`); log(`FAIL ${name} ${detail !== undefined ? JSON.stringify(detail) : ''}`); }
  };

  // The driver settles dialogue and plays the fights this test does not play by hand. Its brain is set per fight.
  let brain = 'strum';
  let onMenu = null;
  const makePlan = (b) => {
    const live = (b.enemies || []).filter((e) => !e.ko && !e.fled && e.hp > 0);
    const target = live.sort((a, z) => a.hp - z.hp)[0];
    const want = typeof brain === 'function' ? brain(b) : brain;
    if (want === 'tune') return { cmd: 'tune' };
    if (want === 'bail') return { cmd: 'bail' };
    return { cmd: 'strum', target: target ? target.uid : null };
  };
  const d = makeDriver(game, {
    defaultPick: (labels) => { notes.push(`menu with no policy: ${JSON.stringify(labels)}; cancelled`); return 'cancel'; },
    makePlan, notes,
  });
  d.onBattleMenu = async (p) => { if (onMenu) await onMenu(p); };
  const { ev, probe, press, driveIdle, walk, goTo } = d;
  const extra = () => ev(extraFn);
  const hooks = () => ev(hooksFn);
  const shots = [];
  /** A picture of the screen as it is while the loop is frozen on a word (no steps: the loop is asleep). */
  const frozenShot = async (name) => {
    const p = path.join(SHOTS, `ch3e_${name}.png`);
    await page.screenshot({ path: p });
    shots.push(path.relative(ROOT, p));
  };
  const shot = async (name) => {
    await ev(() => window.__slime.steps(2));
    await ev(() => window.__slime.game.loop.sleep());
    try {
      const p = path.join(SHOTS, `ch3e_${name}.png`);
      await page.screenshot({ path: p });
      shots.push(path.relative(ROOT, p));
    } finally {
      await ev(() => window.__slime.game.loop.wake());
    }
  };

  /** Poll until `pred(extra)` holds, settling dialogue (recorded) and reward prompts on the way. Menus are left alone. */
  const said = [];
  const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const settle = async (label, pred, { timeout = 20000, confirmSays = true } = {}) => {
    const t0 = Date.now();
    let lastKey = null;
    let x = null;
    while (Date.now() - t0 < timeout) {
      x = await extra();
      const p = await probe();
      if (await pred(x, p)) return { x, p };
      const top = p.ui && p.ui.top;
      if (confirmSays && top && top.type === 'say' && (top.state === 'complete' || top.state === 'typing')) {
        const key = `${top.who}|${top.page}|${top.text}`;
        if (key !== lastKey) { lastKey = key; said.push({ who: top.who, text: flat(top.text), style: top.style }); }
        await press('confirm');
        continue;
      }
      if (confirmSays && top && top.type === 'insert' && top.state === 'open') { await press('confirm'); continue; }
      if (p.scene === 'Battle' && p.battle && p.battle.menu && p.battle.menu.kind === 'prompt' && p.battle.menu.state === 'open') { await press('confirm'); continue; }
      await sleep(30);
    }
    throw new Error(`timeout: ${label}; last=${JSON.stringify(x && { scene: x.scene, b: x.b && { menu: x.b.menu, actor: x.b.actorId }, field: x.field })}`);
  };
  const saidLine = (who, text) => said.some((l) => (!who || l.who === who) && l.text.includes(text));
  const run = (id) => ev(async (sid) => { await window.__slime.runScript(sid); return true; }, id);
  const runNoWait = (id) => ev((sid) => { window.__slime.runScript(sid); return true; }, id);
  const setLetters = (n) => ev((k) => { window.__slime.noise = k; window.__slime.noise = null; return true; }, n);
  const quiet0 = () => ev(() => { window.__slime.explore().meter.reset(); return true; });
  const runKey = (down) => ev((dn) => { window.__slime.services.input.dispatch(dn ? 'keydown' : 'keyup', 'ShiftLeft'); return true; }, down);
  const setFlag = (k, v = true) => ev(([kk, vv]) => { window.__slime.setFlag(kk, vv); return true; }, [k, v]);
  const startLog = () => ev(() => { window.__t.frames = []; window.__t.logging = true; return true; });
  const stopLog = () => ev(() => { window.__t.logging = false; const f = window.__t.frames; window.__t.frames = []; return f; });
  const clearRec = () => ev(() => { window.__t.toasts = []; window.__t.strip = []; return true; });
  const waitFrozen = async (word, timeout = 8000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      if (await ev(() => window.__t.frozen)) return true;
      await sleep(10);
    }
    notes.push(`the loop never froze on ${word}`);
    return false;
  };
  const thaw = () => ev(() => { window.__t.frozen = null; window.__slime.game.loop.wake(); return true; });

  /** Start a fight from the map, the way battle.mjs does, and wait for the Battle scene. */
  const startFight = async (id) => {
    await ev((eid) => { window.__battleResult = null; window.__slime.startBattle(eid).then((r) => { window.__battleResult = r; }); return true; }, id);
    await settle(`fight ${id} starts`, (x) => x.scene === 'Battle', { timeout: 15000 });
  };
  const battleMenuOpen = (x, kind) => !!(x.scene === 'Battle' && x.b && x.b.menu && x.b.menu.kind === kind && x.b.menu.state === 'open');
  const waitMenu = (label, kind = 'command') => settle(label, (x) => battleMenuOpen(x, kind));
  const backOnMap = (label) => settle(label, (x, p) => x.scene === 'Explore' && idleOnMap(p), { timeout: 30000 });
  /** On an open command window, move to `id` and confirm. */
  const gridTo = async (id) => {
    for (let k = 0; k < 10; k++) {
      const p = await probe();
      const m = p.battle && p.battle.menu;
      if (!m || m.kind !== 'command' || m.state !== 'open') throw new Error(`gridTo ${id}: no command window`);
      const idx = m.items.findIndex((it) => it.id === id);
      if (idx < 0) throw new Error(`gridTo ${id}: not on the window (${m.items.map((it) => it.id).join(',')})`);
      if (m.selected === idx) { await press('confirm'); return; }
      if (m.selected % (m.cols || 2) !== idx % (m.cols || 2)) await press('right'); else await press('down');
    }
    throw new Error(`gridTo ${id}: could not reach it`);
  };
  const listTo = async (id) => {
    for (let k = 0; k < 14; k++) {
      const x = await extra();
      const m = x.b && x.b.menu;
      if (!m || m.kind !== 'list' || m.state !== 'open') throw new Error(`listTo ${id}: no list`);
      const idx = m.items.findIndex((it) => it.id === id);
      if (idx < 0) throw new Error(`listTo ${id}: not in the list`);
      if (m.selected === idx) { await press('confirm'); return; }
      await press('down');
    }
    throw new Error(`listTo ${id}: could not reach it`);
  };
  const targetTo = async (uid) => {
    for (let k = 0; k < 10; k++) {
      const x = await extra();
      const m = x.b && x.b.menu;
      if (!m || m.kind !== 'target' || m.state !== 'open') throw new Error(`targetTo ${uid}: no picker`);
      if (!uid || m.targets[m.i].uid === uid) { await press('confirm'); return; }
      if (!m.targets.some((t) => t.uid === uid)) throw new Error(`targetTo ${uid}: not a target`);
      await press('down');
    }
    throw new Error(`targetTo ${uid}: could not reach it`);
  };
  const forceFlee = () => ev(() => { window.__slime.services.battle.model.rng.chance = () => true; return true; });
  /** The actor's window is open: TUNE, STRUM (the first target) or BAIL. */
  const act = async (cmd) => {
    if (cmd === 'bail') await forceFlee();
    await gridTo(cmd);
    if (cmd === 'strum') { await waitMenu('strum target', 'target'); await targetTo(null); }
  };
  /** Play a fight by hand: `decide(x)` runs at every new command window and does its own key presses. */
  const playBattle = async (label, decide, { until = null, timeout = 90000 } = {}) => {
    const t0 = Date.now();
    let lastKey = null;
    while (Date.now() - t0 < timeout) {
      const { x, p } = await settle(`${label}: next`, (xx, pp) => battleMenuOpen(xx, 'command') || (xx.scene === 'Explore' && idleOnMap(pp)) || (until && until(xx)), { timeout: 60000 });
      if (until && until(x)) return x;
      if (x.scene === 'Explore') return x;
      const key = `${x.b.round}:${x.b.actor}:${p.battle.log}`;
      if (key === lastKey) { await sleep(30); continue; }
      lastKey = key;
      const r = await decide(x);
      if (r === 'stop') return x;
    }
    throw new Error(`${label}: timeout`);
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
      try {
        await ev(() => { if (window.__t) { window.__t.logging = false; window.__t.freezeOn = null; if (window.__t.frozen) { window.__t.frozen = null; window.__slime.game.loop.wake(); } } window.__slime.services.input.releaseAll(); return true; });
      } catch { /* the page may be gone */ }
      sections[name] = { title, ok: failures.length === before, ms: Date.now() - t0 };
    }
  };

  try {
    await d.boot();
    await hooks();
    // Two saves from the title: Lucky and Diego, and the three of them, all at level 5, in the dev room.
    const bases = await ev(() => {
      const st = window.__slime.state;
      const make = (ids) => {
        st.newGame();
        st.setPosition('dev_quiet', 3, 7, 'right');
        st.flags.visited_dev_quiet = true;
        for (const id of ids) if (id !== 'lucky') st.party.add(id);
        for (const id of ids) st.party.addXp(id, 61);
        st.party.healAll();
        return st.toJSON();
      };
      return { two: make(['lucky', 'diego']), three: make(['lucky', 'phoenix', 'diego']), four: make(['lucky', 'phoenix', 'diego', 'sticky']) };
    });
    const fresh = async (base, label, edit = null) => {
      await ev(async ([b, e]) => {
        const s = window.__slime;
        s.noise = null; s.talk = null; s.bajonka = null; s.beat = null; s.grid = null; s.networking = null; s.drill = null;
        s.services.lastBattle = null;
        s.services.input.releaseAll();
        const obj = JSON.parse(JSON.stringify(b));
        await s.loadSave(obj);
        if (e) { for (const [k, v] of Object.entries(e)) s.state.set(k, v); s.explore().refreshConditions(); }
        s.textInstant(true);
        s.autoAdvance(false);
        window.__t.toasts = []; window.__t.strip = []; window.__t.events = [];
        return true;
      }, [base, edit]);
      await hooks();
      said.length = 0;
      brain = 'strum';
      onMenu = null;
      d.resetPlan();
      return driveIdle(`${label}: fresh`);
    };
    const lit = async () => (await extra()).field?.lit ?? null;

    // ---- A: the word on the field -------------------------------------------------------------------
    await section('A', 'the word on the field', async () => {
      await fresh(bases.two, 'A');
      let x = await extra();
      check('A the dev room draws its word: ten letters, none lit', x.field && x.field.word === 'SHHHHHHHHH' && x.field.n === 10 && x.field.lit === 0, x.field);
      const dark = x.field ? x.field.colors[0] : null;
      check('A every letter starts dark', x.field && x.field.colors.every((c) => c === dark) && dark !== WHITE, x.field && x.field.colors);
      await shot('a_word_dark');
      await walk('RRRR', 'A walk');
      x = await extra();
      check('A walking lights nothing', !x.vars.noise && x.field.lit === 0, { noise: x.vars.noise, lit: x.field.lit });
      await runKey(true);
      await walk('LLLL', 'A run');
      const afterFour = await lit();
      await walk('UUU', 'A run on');
      const afterSeven = await lit();
      await walk('R', 'A run on');
      const afterEight = await lit();
      await runKey(false);
      check('A four tiles of running light one letter', afterFour === 1, afterFour);
      check('A three more stay at one', afterSeven === 1, afterSeven);
      check('A the fourth lights the second', afterEight === 2, afterEight);
      x = await extra();
      check('A lit letters are drawn in another color', x.field.colors[0] !== dark && x.field.colors[1] !== dark && x.field.colors[2] === dark, x.field.colors);
      await shot('a_word_two');
      const t0 = Date.now();
      await sleep(500);
      check('A half a second of quiet changes nothing', (await lit()) === 2);
      await settle('A a letter goes out', (xx) => xx.field && xx.field.lit === 1, { timeout: 6000 });
      const outAt = Date.now() - t0;
      check('A quiet puts one out after about two seconds', outAt >= 1000 && outAt <= 4500, outAt);
      await settle('A all out', (xx) => xx.field && xx.field.lit === 0, { timeout: 6000 });

      // The creaky board: a tile by name, and an entity on a tile.
      await goTo(5, 8, 'A to the creak');
      await setLetters(0);
      await quiet0();
      await walk('D', 'A onto the creak');
      const onCreak = await lit();
      await walk('R', 'A off it');
      const offCreak = await lit();
      await walk('R', 'A onto the board');
      const onBoard = await lit();
      check('A a creaky tile lights one', onCreak === 1, onCreak);
      check('A a plain tile lights nothing', offCreak === 1, offCreak);
      check('A a creaky board (an entity) lights one', onBoard === 2, onBoard);

      // The cart: loud while the band is in earshot, and not past it.
      await setLetters(0);
      await goTo(10, 10, 'A to the cart');
      const t1 = Date.now();
      await settle('A the cart lights letters', (xx) => xx.field && xx.field.lit >= 2, { timeout: 4000 });
      check('A standing by the cart lights two within a few seconds', Date.now() - t1 < 4000);
      await goTo(10, 7, 'A away from the cart');
      const far = await lit();
      await sleep(1500);
      const later = await lit();
      check('A out of earshot it stops rising', later <= far, { far, later });

      // A held word does not move.
      await setLetters(3);
      await setFlag('devHold', true);
      x = await extra();
      check('A a held word shows its count', x.field.lit === 9 && x.vars.noise === 3, { lit: x.field.lit, noise: x.vars.noise });
      await runKey(true);
      await walk('LLLL', 'A run while held');
      await runKey(false);
      x = await extra();
      check('A running does not move a held word', x.field.lit === 9 && x.vars.noise === 3, { lit: x.field.lit, noise: x.vars.noise });
      await setFlag('devHold', false);
      x = await extra();
      check('A let go, it shows the real letters', x.field.lit === 3, x.field.lit);

      // A script's {"noise": …}.
      await run('dev_quiet_noise');
      x = await extra();
      check('A a script sets, adds, stops one short, and puts out', [x.vars.devNoiseA, x.vars.devNoiseB, x.vars.devNoiseC, x.vars.devNoiseD].join() === '4,6,9,6', [x.vars.devNoiseA, x.vars.devNoiseB, x.vars.devNoiseC, x.vars.devNoiseD]);
      check('A and fades to dark', x.field.lit === 0 && !x.vars.noise, { lit: x.field.lit, noise: x.vars.noise });

      // The song thins with the word.
      await setLetters(7);
      x = await extra();
      check('A seven letters thin the song by two voices', x.thin === 2, x.thin);
      await setLetters(0);
      x = await extra();
      check('A none thins nothing', x.thin === 0, x.thin);

      // A map that is not listening.
      await setLetters(5);
      await ev(async () => { await window.__slime.warp('dev_alley', 2, 7, 'right'); return true; });
      await driveIdle('A the alley');
      x = await extra();
      check('A a map with no word draws none and its letters go out', x.field === null && !x.vars.noise && x.thin === 0, { field: x.field, noise: x.vars.noise, thin: x.thin });
    });

    // ---- B: the Shush and the chase --------------------------------------------------------------------
    await section('B', 'the Shush and the chase', async () => {
      await fresh(bases.two, 'B');
      let x = await extra();
      const sight = x.ents.fish_near.sight;
      await goTo(4, 9, 'B next to the creak');
      await setLetters(9);
      await quiet0();
      let first = null;
      onMenu = async () => { if (!first) first = await extra(); };
      await startLog();
      await press('right');
      await d.drive('B the Shush, the chase and the fight', (p) => !!p.snap.flags.cleared_dev_fish_near && idleOnMap(p));
      const frames = await stopLog();
      x = await extra();
      check('B the last letter is a Shush: the counter and the hook ran once', x.vars.devShushes === 1 && x.vars.devShushScripts === 1, { shushes: x.vars.devShushes, hook: x.vars.devShushScripts });
      check('B the word filled the screen', x.lastWord && x.lastWord.word === 'shh' && x.lastWord.text === 'SHHHHHHHHH!' && x.lastWord.fill, x.lastWord);
      const wordFrames = frames.filter((f) => f.word === 'shh');
      const firstWord = frames.findIndex((f) => f.word === 'shh');
      check('B the word was on screen', wordFrames.length > 0, frames.length);
      check('B the room held still while it was up', wordFrames.every((f) => f.lock > 0), wordFrames.map((f) => f.lock));
      const chase = frames.findIndex((f) => f.fish_near && f.fish_near.b === 'chase' && f.fish_near.sc);
      check('B the near fish gave chase, after the word', chase >= 0 && firstWord >= 0 && chase >= firstWord, { chase, firstWord });
      check('B the far fish never moved', frames.every((f) => !f.fish_far || f.fish_far.b === 'idle'), frames.find((f) => f.fish_far && f.fish_far.b !== 'idle'));
      check('B the fight opened with the band SHUSHED', first && first.b && first.b.party.every((c) => c.status.includes('SHUSHED')), first && first.b && first.b.party);
      const cmd = (id) => (first && first.b ? first.b.commands.find((c) => c.id === id) : null) || {};
      check('B RIFF and NOISE are gray, and say why', cmd('riff').disabled && cmd('noise').disabled && cmd('riff').reason === 'She is looking right at you.', { riff: cmd('riff'), noise: cmd('noise') });
      check('B the fish is gone after the win', !x.ents.fish_near, Object.keys(x.ents));
      check('B the fight was the fish, and a win', x.lastBattle && x.lastBattle.encounterId === 'dev_quiet_fish' && x.lastBattle.result === 'win', x.lastBattle);
      check('B the map took back what the fight had left', x.lastBattle && x.lastBattle.noise && x.field.lit === x.lastBattle.noise.letters, { field: x.field.lit, back: x.lastBattle && x.lastBattle.noise });

      // A BAIL out of the chase: the chase ends at the fight.
      await fresh(bases.two, 'B2');
      await goTo(4, 9, 'B2 next to the creak');
      await setLetters(9);
      await quiet0();
      let opened = null;
      brain = 'bail';
      onMenu = async (p) => { if (!opened) opened = await extra(); await forceFlee(); };
      await press('right');
      await d.drive('B2 the Shush, the chase and the BAIL', (p) => opened !== null && p.scene === 'Explore' && idleOnMap(p));
      x = await extra();
      check('B2 the band BAILed', x.lastBattle && x.lastBattle.result === 'flee', x.lastBattle);
      const f = x.ents.fish_near || {};
      check('B2 the fish stops chasing: idle, its sight back, nothing left of the Shush', f.behavior === 'idle' && !f.shushChase && f.shushFrom === null && f.sight === sight, f);
      await sleep(900);
      x = await extra();
      const f2 = x.ents.fish_near || {};
      check('B2 a moment later it is idle and can be fought again', f2.behavior === 'idle' && !f2.engaged, f2);
      brain = 'strum';
      let again = null;
      onMenu = async () => { if (!again) again = await extra(); };
      d.resetPlan();
      await d.fight('fish_near', 'cleared_dev_fish_near', 'B2 walk into the fish');
      await driveIdle('B2 after');
      check('B2 a fight after the chase does not open SHUSHED', again && again.b && again.b.party.every((c) => !c.status.includes('SHUSHED')), again && again.b && again.b.party);
    });

    // ---- C: the bench, a carried status, the letters in and out -------------------------------------
    await section('C', 'the bench and a carried status', async () => {
      await fresh(bases.three, 'C');
      let x = await extra();
      check('C two in the line', x.followers.map((f) => f.id).join() === 'phoenix,diego', x.followers);
      await run('dev_quiet_bench');
      await driveIdle('C benched');
      x = await extra();
      check('C Diego leaves the line', x.followers.map((f) => f.id).join() === 'phoenix', x.followers);
      check('C and stays in the band', x.party.members ? x.party.members.length === 3 : (x.party.length === 3 || Object.keys(x.party).length > 0), x.party);
      check('C the bench flag and the default note', x.flags.bench_diego === true && x.vars.benchNote_diego === 'With the amp.', { flag: x.flags.bench_diego, note: x.vars.benchNote_diego });
      await press('menu');
      let r = await settle('C the pause menu', (xx, p) => p.ui && p.ui.top && p.ui.top.type === 'menu' && p.ui.top.state === 'open');
      const rows = r.p.ui.top.labels;
      check('C the pause menu has no Tabs row without a tab', rows.join() === 'Items,Riffs,Equip,Status,Save,Options,Quit', rows);
      const pick = async (label) => {
        for (let k = 0; k < 12; k++) {
          const p = await probe();
          const t = p.ui && p.ui.top;
          if (!t || t.type !== 'menu') throw new Error(`pick ${label}: no menu`);
          const idx = t.labels.indexOf(label);
          if (idx < 0) throw new Error(`pick ${label}: not in ${t.labels.join()}`);
          if (t.selected === idx) { await press('confirm'); return; }
          await press('down');
        }
        throw new Error(`pick ${label}: could not reach it`);
      };
      await pick('Status');
      r = await settle('C the status page', (xx, p) => p.ui && p.ui.top && p.ui.top.type === 'status');
      check('C Lucky\'s page has the numbers', r.p.ui.top.member === 'lucky' && r.p.ui.top.stats.ATK > 0, r.p.ui.top);
      await press('left'); // around to the last member
      r = await settle('C the last status page', (xx, p) => p.ui && p.ui.top && p.ui.top.type === 'status' && p.ui.top.member === 'diego');
      check('C Diego\'s status page says where he is', r.p.ui.top.note.includes('With the amp.'), r.p.ui.top.note);
      await press('cancel');
      await settle('C the status page put away', (xx, p) => p.ui && p.ui.top && p.ui.top.type === 'menu' && p.ui.top.labels[0] === 'Items');
      await pick('Equip');
      r = await settle('C the band to equip', (xx, p) => p.ui && p.ui.top && p.ui.top.type === 'menu' && p.ui.top.labels[0] !== 'Items');
      check('C every member row says where they are', (r.x.hints || []).slice(0, 3).join('|') === 'On stage.|On stage.|With the amp.' && r.p.ui.top.labels.join() === 'Lucky,Phoenix,Diego,Optimize', r.x.hints);
      await shot('c_bench_equip');
      await press('cancel');
      await settle('C back to the top', (xx, p) => p.ui && p.ui.top && p.ui.top.type === 'menu' && p.ui.top.labels[0] === 'Items');
      await press('cancel');
      await driveIdle('C menu closed');
      await run('dev_quiet_bench_note');
      await press('menu');
      await settle('C the pause menu again', (xx, p) => p.ui && p.ui.top && p.ui.top.type === 'menu' && p.ui.top.labels[0] === 'Items');
      await pick('Equip');
      r = await settle('C the band to equip again', (xx, p) => p.ui && p.ui.top && p.ui.top.type === 'menu' && p.ui.top.labels[0] !== 'Items');
      check('C a script can say where he is', (r.x.hints || [])[2] === 'DEV: asleep in a corner.', r.x.hints);
      await press('cancel');
      await settle('C back to the top', (xx, p) => p.ui && p.ui.top && p.ui.top.type === 'menu' && p.ui.top.labels[0] === 'Items');
      await press('cancel');
      await driveIdle('C menu closed again');

      await run('dev_quiet_bruise');
      await driveIdle('C bruised');
      x = await extra();
      check('C a carried status shows on the map', x.player.sheet === 'lucky_bruised' && x.vars.fieldStatus_lucky === 'BRUISED', { sheet: x.player.sheet, status: x.vars.fieldStatus_lucky });
      const xpBefore = (x.party.members || x.party).find ? (x.party.members || x.party).find((m) => m.id === 'diego').xp : null;
      await setLetters(5);
      let first = null;
      onMenu = async () => { if (!first) first = await extra(); };
      await startFight('dev_quiet_fish');
      await d.drive('C the fight', (p) => p.scene === 'Explore' && idleOnMap(p));
      x = await extra();
      check('C on stage: Lucky and Phoenix, not the bench', first && first.b && first.b.party.map((c) => c.id).join() === 'lucky,phoenix', first && first.b && first.b.party);
      check('C Lucky opens BRUISED', first && first.b && first.b.party.find((c) => c.id === 'lucky').status.includes('BRUISED'), first && first.b && first.b.party);
      check('C the fight opens with the room\'s five letters', first && first.b && first.b.word && first.b.word.lit === 5, first && first.b && first.b.word);
      const xpAfter = (x.party.members || x.party).find((m) => m.id === 'diego').xp;
      check('C the bench earns XP', xpBefore !== null && xpAfter > xpBefore, { xpBefore, xpAfter });
      check('C the map took back what the fight had left', x.lastBattle && x.lastBattle.noise && x.field.lit === x.lastBattle.noise.letters, { field: x.field && x.field.lit, back: x.lastBattle && x.lastBattle.noise });
      await run('dev_quiet_heal');
      await driveIdle('C healed');
      x = await extra();
      check('C the status comes off, and the sheet with it', x.player.sheet !== 'lucky_bruised' && !x.vars.fieldStatus_lucky, { sheet: x.player.sheet, status: x.vars.fieldStatus_lucky });
      await run('dev_quiet_field');
      await driveIdle('C back in the line');
      x = await extra();
      check('C Diego is back in the line, the flag and the note gone', x.followers.map((f) => f.id).join() === 'phoenix,diego' && !x.flags.bench_diego && x.vars.benchNote_diego === undefined, { followers: x.followers, flag: x.flags.bench_diego, note: x.vars.benchNote_diego });
    });

    // ---- D: the deadline -------------------------------------------------------------------------------
    await section('D', 'the deadline', async () => {
      await fresh(bases.two, 'D');
      let x = await extra();
      check('D no tag before the clock starts', x.tag === null && x.deadline === null, { tag: x.tag, deadline: x.deadline });
      await run('dev_quiet_clock');
      x = await extra();
      check('D the clock starts at twenty minutes', x.tag && /^EVICTION: (20:00|19:59)$/.test(x.tag.text) && x.deadline.live, x.tag);
      check('D a live clock is white', x.tag && x.tag.look === 'calm' && x.tag.color === WHITE, x.tag);
      await shot('d_clock');
      const l0 = x.deadline.left;
      await sleep(1200);
      x = await extra();
      check('D it counts down', x.deadline.left < l0, { l0, l1: x.deadline.left });
      // The save prompt holds the clock.
      await goTo(3, 4, 'D to the dog');
      await press('up');
      await press('confirm');
      const r = await settle('D the clipboard', (xx, p) => p.ui && p.ui.top && p.ui.top.type === 'menu' && p.ui.top.state === 'open');
      const labels = r.p.ui.top.labels;
      check('D the prompt, three pages and DECLINE', labels[0] === 'INITIAL HERE. QUIETLY.' && labels.filter((l) => /^PAGE \d/.test(l)).length === 3 && labels[labels.length - 1] === 'DECLINE', labels);
      const h1 = (await extra()).deadline.left;
      await sleep(700);
      x = await extra();
      check('D the clock holds while the clipboard is out', x.deadline.left === h1 && x.clockHolds === 1, { h1, h2: x.deadline.left, holds: x.clockHolds });
      await press('cancel');
      await settle('D cancelled', (xx, p) => idleOnMap(p));
      check('D cancel: the clipboard does not move', saidLine(null, 'The clipboard does not move.'), said);
      const g0 = (await extra()).deadline.left;
      await sleep(800);
      x = await extra();
      check('D and then it runs again', x.deadline.left < g0 && x.clockHolds === 0, { g0, g1: x.deadline.left, holds: x.clockHolds });
      await ev(() => window.__slime.deadline(119));
      x = await extra();
      check('D under two minutes it is red', x.deadline.urgent && x.tag.look === 'red' && x.tag.color !== WHITE, x.tag);
      await shot('d_clock_red');
      await ev(() => window.__slime.deadline(0.4));
      await settle('D the clock runs out', (xx) => xx.deadline && xx.deadline.out, { timeout: 4000 });
      x = await extra();
      check('D at zero it reads 0:00 and says so', x.deadline.text === 'EVICTION: 0:00' && !!x.vars.deadlineOut, { text: x.deadline.text, out: x.vars.deadlineOut });
      await ev(() => window.__slime.deadline(300));
      await run('dev_quiet_clock_out');
      x = await extra();
      check('D a script runs it out and stops it on a word', x.tag && x.tag.text === 'EVICTION: FINALIZED' && !x.deadline.live, { tag: x.tag, deadline: x.deadline });
      await run('dev_quiet_clock_off');
      x = await extra();
      check('D and takes it away', x.tag === null && x.deadline === null, { tag: x.tag, deadline: x.deadline });
      // In battle the tag sits on the party window and keeps counting.
      await ev(() => window.__slime.deadline(600));
      const marks = [];
      onMenu = async () => {
        const e = await extra();
        marks.push(e.b && e.b.tag);
        if (marks.length === 1) { await ev(() => window.__slime.deadline(100)); await sleep(300); marks.push((await extra()).b.tag); }
      };
      await startFight('dev_quiet_fish');
      await d.drive('D the fight', (p) => p.scene === 'Explore' && idleOnMap(p));
      x = await extra();
      check('D the party window carries the tag, white', marks[0] && /^EVICTION: (10:00|9:5\d)$/.test(marks[0].text) && isWhite(marks[0].color), marks[0]);
      check('D under two minutes it turns red there too', marks[1] && !isWhite(marks[1].color) && /^EVICTION: 1:\d\d$/.test(marks[1].text), marks[1]);
      check('D the clock went on after the fight', x.deadline && x.deadline.live && x.deadline.left < 100 && x.tag, { deadline: x.deadline, tag: x.tag });
    });

    // ---- E: whispers, small type, slips and the big words -------------------------------------------
    await section('E', 'whispers, small type, slips and words', async () => {
      await fresh(bases.two, 'E');
      await ev(() => { window.__slime.noise = 'off'; return true; });
      let x = await extra();
      check('E the word can be turned off', x.field === null, x.field);
      await goTo(6, 6, 'E to the pile');
      await press('up');
      await press('confirm');
      const tops = [];
      for (let i = 0; i < 5; i++) {
        const r = await settle(`E line ${i + 1}`, (xx, p) => p.ui && p.ui.top && p.ui.top.type === 'say' && p.ui.top.state === 'complete' && !tops.some((t) => t.text === p.ui.top.text), { confirmSays: false });
        tops.push(r.p.ui.top);
        await shot(`e_line_${i + 1}`);
        await press('confirm');
      }
      await driveIdle('E after the lines');
      const [w1, w2, w3, sm, cp] = tops;
      const mid = (t) => t.box.x + t.box.w / 2;
      const bottom = (t) => t.box.y + t.box.h;
      check('E a whisper: its own window, small, no name, no portrait', w1.style === 'whisper' && w1.small && !w1.name && !w1.portrait && w1.text === 'DEV: hey.', { style: w1.style, small: w1.small, name: w1.name, portrait: w1.portrait, text: w1.text });
      check('E it sits over the pile', Math.abs(mid(w1) - 104) <= 2 && bottom(w1) <= 80 && bottom(w1) >= 56, w1.box);
      check('E a whisper can shake', !!w2.shake && w2.style === 'whisper', { shake: w2.shake, style: w2.style });
      check('E a whisper with nobody under it is centred at the bottom', w3.style === 'whisper' && Math.abs(mid(w3) - 128) <= 1 && bottom(w3) === 212 && w3.text.includes('\n'), { box: w3.box, text: w3.text });
      check('E a line in small type fits more than 28 columns', sm.style === 'window' && sm.small && sm.cols > 28, { style: sm.style, small: sm.small, cols: sm.cols });
      check('E a caption in small type fits more than 14 columns', cp.style === 'caption' && cp.small && cp.cols > 14, { style: cp.style, small: cp.small, cols: cp.cols });

      log('E slips');
      await runNoWait('dev_quiet_slip');
      const slips = [];
      for (let i = 0; i < 2; i++) {
        const r = await settle(`E slip ${i + 1}`, (xx, p) => p.ui && p.ui.top && p.ui.top.type === 'insert' && p.ui.top.state === 'open' && !slips.some((s) => s.text === p.ui.top.text), { confirmSays: false });
        slips.push(r.p.ui.top);
        await shot(`e_slip_${i + 1}`);
        await press('confirm');
      }
      await driveIdle('E after the slips');
      const long = 'LATE. 3,285 DAYS AT $0.10. $328.50.';
      check('E a slip is the engine\'s, and says NO.', slips[0].slip && (slips[0].lines || []).join(' ') === 'NO.', slips[0]);
      check('E a long slip wraps in rows of 22 or fewer', slips[1].slip && (slips[1].lines || []).every((l) => l.length <= 22) && (slips[1].lines || []).join(' ') === long, slips[1].lines);

      // Words that fill the screen, and a THUD on a blackout. Freeze on each one for a picture.
      log('E words');
      await ev(() => { window.__t.freezeOn = 'shh'; return true; });
      await startLog();
      await runNoWait('dev_quiet_word');
      if (await waitFrozen('shh')) { await frozenShot('e_word_shh'); await ev(() => { window.__t.freezeOn = 'thud'; return true; }); await thaw(); }
      if (await waitFrozen('thud')) { await frozenShot('e_word_thud'); await thaw(); }
      log('E words done');
      await driveIdle('E after the words');
      await sleep(200);
      const frames = await stopLog();
      x = await extra();
      const shh = frames.map((f, i) => (f.word === 'shh' ? i : -1)).filter((i) => i >= 0);
      const thud = frames.filter((f) => f.word === 'thud');
      const ghostIn = frames.findIndex((f) => f.dev_ghost);
      const lastShh = shh.length ? shh[shh.length - 1] : -1;
      check('E SHHHHHHHHH! filled the screen', shh.length > 0, frames.length);
      check('E something can arrive behind it', ghostIn >= 0 && shh.length && ghostIn >= shh[0] && frames[lastShh + 1] && !!frames[lastShh + 1].dev_ghost, { ghostIn, shh0: shh[0], lastShh });
      check('E THUD. is on a black screen', thud.length > 0 && thud.every((f) => f.fade !== null && f.fade >= 0.99), thud.map((f) => f.fade));
      check('E and is gone in the dark', !frames[frames.length - 1].dev_ghost && !x.ents.dev_ghost, frames[frames.length - 1]);
      check('E the last word was THUD, over', x.lastWord && x.lastWord.word === 'thud' && x.lastWord.over, x.lastWord);
      check('E the lights come back up', frames[frames.length - 1].fade === 0, frames[frames.length - 1].fade);
    });

    // ---- F: the TABS page --------------------------------------------------------------------------------
    await section('F', 'the TABS page', async () => {
      await fresh(bases.two, 'F', { 'flags.noTabTaken': true, 'flags.ch02_valetTaken': true, 'flags.ch02_valetDone': true });
      await ev(() => { window.__slime.give('credit_ch01', 1); window.__slime.give('band_agreement', 1); return true; });
      await press('menu');
      let r = await settle('F the pause menu', (xx, p) => p.ui && p.ui.top && p.ui.top.type === 'menu' && p.ui.top.state === 'open');
      check('F a tab held puts Tabs under Items', r.p.ui.top.labels.join() === 'Items,Tabs,Riffs,Equip,Status,Save,Options,Quit', r.p.ui.top.labels);
      await press('down');
      await press('confirm');
      r = await settle('F the page', (xx, p) => p.ui && p.ui.top && p.ui.top.type === 'tabs' && p.ui.top.state === 'open');
      const t = r.p.ui.top;
      check('F the first sheet: the tabs held, done or not', t.sheet === 'tabs' && (t.tabs || []).map((x) => `${x.id}:${x.done}`).join() === 'no:false,valet:true', t.tabs);
      check('F three sheets when a credit is held: the ledger is the last', (t.sheets || []).join() === 'tabs,credits,ledger', t.sheets);
      check('F twelve credit lines, one filled', (t.credits || []).length === 12 && t.credits.filter(Boolean).length === 1 && !!t.credits[0], t.credits);
      await shot('f_tabs');
      await press('right');
      r = await settle('F the credits', (xx, p) => p.ui && p.ui.top && p.ui.top.type === 'tabs' && p.ui.top.sheet === 'credits');
      await shot('f_credits');
      await press('right');
      r = await settle('F the ledger', (xx, p) => p.ui && p.ui.top && p.ui.top.type === 'tabs' && p.ui.top.sheet === 'ledger');
      const money = await ev(() => window.__slime.services.state.money);
      check('F the ledger has its lines, and NET is the money in hand', r.p.ui.top.ledger && r.p.ui.top.ledger.lines > 0 && r.p.ui.top.ledger.net === money, { ledger: r.p.ui.top.ledger, money });
      await shot('f_ledger');
      await press('right');
      r = await settle('F around again', (xx, p) => p.ui && p.ui.top && p.ui.top.type === 'tabs' && p.ui.top.sheet === 'tabs');
      check('F the sheets turn and wrap', r.p.ui.top.sheet === 'tabs');
      await press('cancel');
      await settle('F back to the menu', (xx, p) => p.ui && p.ui.top && p.ui.top.type === 'menu' && p.ui.top.labels[0] === 'Items');
      await press('cancel');
      await driveIdle('F closed');
    });

    // ---- G: the pickup helpers ----------------------------------------------------------------------
    await section('G', 'the pickup helpers', async () => {
      await fresh(bases.two, 'G');
      await ev(() => { window.__slime.noise = 'off'; return true; });
      await goTo(15, 10, 'G to the fourth sack');
      await press('right');
      await startLog();
      await press('confirm');
      let x = await extra();
      check('G one taken by the band and one booked for the helper, at once', x.flags.dev_got_spud_4 && x.flags.dev_got_spud_1 && x.vars.devSpuds === 2, { f4: x.flags.dev_got_spud_4, f1: x.flags.dev_got_spud_1, n: x.vars.devSpuds });
      await settle('G the helper gets there', (xx) => !xx.ents.spud_1 && !xx.ents.dev_stand?.fetching, { timeout: 15000 });
      let frames = await stopLog();
      x = await extra();
      const stand = frames.map((f) => f.dev_stand).filter(Boolean);
      check('G the helper walks around the shelf, never through it', stand.length > 0 && !stand.some((s) => s.x === 14 && s.y >= 6 && s.y <= 8), stand.filter((s) => s.x === 14));
      check('G and ends beside the sack it took', x.ents.dev_stand && x.ents.dev_stand.x === 15 && x.ents.dev_stand.y === 7, x.ents.dev_stand);
      await goTo(19, 11, 'G along row 11');
      await press('up');
      await driveIdle('G up');
      await press('right');
      x = await extra();
      check('G lined up: Diego is a step behind', x.player.x === 19 && x.player.y === 10 && x.followers[0] && x.followers[0].x === 19 && x.followers[0].y === 11, { player: x.player, followers: x.followers });
      await startLog();
      await press('confirm');
      await settle('G Diego fetches the fifth', (xx) => !xx.ents.spud_5 && xx.followers[0] && !xx.followers[0].fetching, { timeout: 15000 });
      await sleep(300);
      frames = await stopLog();
      x = await extra();
      const diego = frames.map((f) => f.diego).filter(Boolean);
      check('G Diego reached for it from the tile beside it', diego.some((p) => p.fetching && p.x === 18 && p.y === 11), diego.filter((p) => p.fetching));
      check('G four sacks in all', x.vars.devSpuds === 4, x.vars.devSpuds);
      check('G and he is back in the line', x.followers[0] && Math.abs(x.followers[0].x - x.player.x) + Math.abs(x.followers[0].y - x.player.y) === 1, { player: x.player, followers: x.followers });
      const left = Object.keys(x.ents).filter((k) => k.startsWith('spud_')).sort();
      check('G two sacks left', left.join() === 'spud_2,spud_3', left);
      await ev(async () => { const s = window.__slime; await s.loadSave(s.state.toJSON()); return true; });
      await driveIdle('G reloaded');
      x = await extra();
      check('G a reload keeps the four gone', Object.keys(x.ents).filter((k) => k.startsWith('spud_')).sort().join() === 'spud_2,spud_3', Object.keys(x.ents));
    });

    // ---- H: the save point's new page ---------------------------------------------------------------
    await section('H', 'the save point and its new page', async () => {
      await fresh(bases.two, 'H', { 'vars.bajonkaPages': 1, 'flags.bajonkaPageDue': true, 'flags.bajonkaSummon': true });
      await ev(() => { window.__slime.noise = 'off'; return true; });
      await goTo(3, 4, 'H to the dog');
      await press('up');
      d.uiPlan.push({ match: (l) => /^INITIAL HERE/.test(l[0]), pick: (l) => l.indexOf('DECLINE') });
      await press('confirm');
      await driveIdle('H declined');
      let x = await extra();
      check('H the first visit shows the new page', d.seenLine('narrator', 'Bajonka holds out the clipboard.') && d.seenLine('narrator', 'DEV: there is a new page on top.'), d.seen.slice(-4));
      check('H DECLINE leaves it due', x.flags.bajonkaPageDue === true && !x.vars.saveCount, { due: x.flags.bajonkaPageDue, saves: x.vars.saveCount });
      const n0 = d.seen.length;
      d.uiPlan.push({ match: (l) => /^INITIAL HERE/.test(l[0]), pick: (l) => l.findIndex((s) => /^PAGE 1/.test(s)) });
      await press('confirm');
      await driveIdle('H initialed');
      await sleep(300);
      x = await extra();
      check('H the second visit does not say it again', !d.seen.slice(n0).some((l) => l.text.includes('new page on top')), d.seen.slice(n0));
      check('H the toast counts the new page', x.toasts.includes('Saved to PAGE 1. You initial the new page too. Bajonka sneezes.'), x.toasts);
      check('H the page is initialed', !x.flags.bajonkaPageDue && x.vars.contractPages === 5, { due: x.flags.bajonkaPageDue, pages: x.vars.contractPages });
      d.uiPlan.push({ match: (l) => /^INITIAL HERE/.test(l[0]), pick: (l) => l.findIndex((s) => /^PAGE 2/.test(s)) });
      await press('confirm');
      await driveIdle('H again');
      await sleep(300);
      x = await extra();
      check('H with nothing new it is the plain toast', x.toasts.includes('Saved to PAGE 2. Bajonka sneezes.') && x.vars.contractPages === 6, { toasts: x.toasts, pages: x.vars.contractPages });
    });

    // ---- I: TALK ---------------------------------------------------------------------------------------
    await section('I', 'TALK', async () => {
      await fresh(bases.three, 'I', { 'flags.talkUnlocked': true });
      await startFight('dev_quiet_talk');
      const seen = { luckyBail: null, diego: null };
      let talks = 0;
      await playBattle('I the tomato', async (x) => {
        const who = x.b.actorId;
        const ids = x.b.menu.items.map((it) => it.id);
        if (who === 'lucky') { if (seen.luckyBail === null) seen.luckyBail = ids.includes('bail') && !ids.includes('talk'); await act('tune'); return; }
        if (who === 'phoenix') { await act('tune'); return; }
        if (who !== 'diego') return;
        talks++;
        if (talks === 1) {
          seen.diego = { ids, bubble: x.b.bubbles.map((b) => b.text), bars: x.b.bars.map((b) => b.num) };
          await shot('i_talk_window');
          await gridTo('talk');
          const tg = (await waitMenu('I talk target', 'target')).x;
          seen.target = tg.b.menu.targets;
          await targetTo(null);
          const ls = (await waitMenu('I the handles', 'list')).x;
          seen.list = ls.b.menu.items.map((it) => it.label);
          seen.hover = ls.b.msg;
          seen.hoverWant = ls.b.menu.items[ls.b.menu.selected].desc;
          await shot('i_talk_list');
          await startLog();
          await listTo(ls.b.menu.items[1].id);
          return;
        }
        if (talks === 2) {
          seen.missFrames = await stopLog();
          const e = x.b.enemies[0];
          seen.afterMiss = { bar: e.bar, bubbles: x.b.bubbles.map((b) => b.text) };
          await ev(() => { window.__slime.talk = 'fit'; return true; });
        }
        if (talks === 3) seen.afterFit = { bar: x.b.enemies[0].bar, bubbles: x.b.bubbles.map((b) => b.text) };
        if (talks === 4) seen.afterFit2 = { bar: x.b.enemies[0].bar };
        await gridTo('talk');
        await waitMenu('I talk target', 'target');
        await targetTo(null);
      });
      await backOnMap('I after');
      const x = await extra();
      check('I Lucky keeps BAIL', seen.luckyBail === true, seen.luckyBail);
      check('I Diego has TALK where BAIL was', seen.diego && seen.diego.ids.includes('talk') && !seen.diego.ids.includes('bail'), seen.diego);
      check('I the tomato says its line over its head', seen.diego && seen.diego.bubble.includes('DEV: I am an heirloom.'), seen.diego);
      check('I its PRIDE plate reads 80', seen.diego && seen.diego.bars.includes('80'), seen.diego);
      check('I the target row carries the bar', seen.target && seen.target.some((t) => t.bar === 'PRIDE 80'), seen.target);
      check('I the handles', seen.list && seen.list.join() === 'ADMIRE,AGREE,REFRAME', seen.list);
      check('I the hovered handle shows what Diego would say', seen.hover && flat(seen.hover) === flat(seen.hoverWant), { hover: seen.hover, want: seen.hoverWant });
      check('I Diego says it', saidLine('diego', 'DEV: totally, man.'), said.filter((l) => l.who === 'diego'));
      check('I a miss pushes the bar up ten', seen.afterMiss && seen.afterMiss.bar === 90, seen.afterMiss);
      check('I and gets an answer', (seen.missFrames || []).some((f) => f.b && f.b.bubbles.includes('DEV: do not agree with me. Look at me.')), [...new Set((seen.missFrames || []).flatMap((f) => (f.b ? f.b.bubbles : [])))]);
      check('I a fit takes forty and moves it on', seen.afterFit && seen.afterFit.bar === 50 && seen.afterFit.bubbles.includes('DEV: it was dark in the drawer.'), seen.afterFit);
      check('I and another', seen.afterFit2 && seen.afterFit2.bar === 10, seen.afterFit2);
      check('I talked down, it leaves', x.strip.includes('DEV: the Tomato rolls off. It has been seen.') && x.flags.devTomatoTalked === true, { strip: x.strip.slice(-6), flag: x.flags.devTomatoTalked });
      check('I and that is a win', x.lastBattle && x.lastBattle.result === 'win' && x.lastBattle.noise && x.lastBattle.noise.shushes === 0, x.lastBattle);
      check('I no money for it', x.money === 4, x.money);
    });

    // ---- J: BAJONKA ------------------------------------------------------------------------------------
    await section('J', 'BAJONKA', async () => {
      await fresh(bases.three, 'J');
      await ev(() => { window.__slime.bajonka = 'ready'; return true; });
      await startFight('dev_quiet_stack');
      const J = {};
      let luckyTurns = 0;
      await playBattle('J fight 1', async (x) => {
        const who = x.b.actorId;
        if (who !== 'lucky') { await act('tune'); return; }
        luckyTurns++;
        if (luckyTurns === 1) {
          J.first = { legend: x.b.legend, cmd: x.b.commands.find((c) => c.id === 'bajonka') || null, darkCount: x.b.darkCount };
          await shot('j_legend');
          await press('cancel');
          const ls = (await waitMenu('J the list', 'list')).x;
          J.list = { items: ls.b.menu.items, msg: ls.b.msg };
          await shot('j_list');
          await press('confirm');
          const tg = (await waitMenu('J the targets', 'target')).x;
          J.targets = tg.b.menu.targets.map((t) => ({ id: tg.b.enemies.find((e) => e.uid === t.uid).id, tag: t.tag }));
          const fish = tg.b.enemies.find((e) => e.id === 'dev_fish');
          J.fish = fish.uid;
          await shot('j_targets');
          await clearRec();
          await startLog();
          await targetTo(fish.uid);
          return;
        }
        if (luckyTurns === 2) {
          J.frames = await stopLog();
          J.second = { legend: x.b.legend, stackCount: x.b.stackCount, darkCount: x.b.darkCount, dark: x.b.dark, strip: x.strip, vars: x.vars, flags: x.flags };
          await press('cancel');
          await sleep(250);
          const y = await extra();
          J.due = { msg: y.b.msg, menu: y.b.menu && y.b.menu.kind };
          await gridTo('strum');
          const tg = (await waitMenu('J strum targets', 'target')).x;
          J.strumTargets = tg.b.menu.targets.map((t) => t.uid);
          await press('cancel');
          await waitMenu('J back to the window');
          await act('bail');
          return 'stop';
        }
        return undefined;
      });
      await backOnMap('J after fight 1');
      check('J the legend is on Lucky\'s window, white', J.first && J.first.legend && J.first.legend.text === 'X: BAJONKA' && isWhite(J.first.legend.color), J.first);
      check('J and a live seventh command', J.first && J.first.cmd && !J.first.cmd.disabled && J.first.cmd.legend, J.first && J.first.cmd);
      check('J the first time it teaches itself', saidLine('lucky', "That wasn't on there yesterday.") && saidLine('phoenix', 'My brain thinks a lot happened at the dock.'), said.slice(0, 6));
      check('J cancel opens one row: BAJONKA, 1 PAGE', J.list && J.list.items.length === 1 && J.list.items[0].label === 'BAJONKA' && J.list.items[0].right === '1 PAGE', J.list);
      check('J and the strip says what she does', J.list && flat(J.list.msg) === 'The lights go out. One of them is gone.', J.list && J.list.msg);
      check('J the 32 px ones stack and the big one is served', J.targets && J.targets.map((t) => `${t.id}:${t.tag}`).join() === 'dev_fish:STACK,dev_cart:STACK,dev_catalog:SERVE', J.targets);
      const fr = J.frames || [];
      const darkAt = fr.findIndex((f) => f.b && f.b.dark);
      const stackAt = fr.findIndex((f) => f.b && f.b.stacked.includes(J.fish));
      const upAt = fr.findIndex((f, i) => i > darkAt && f.b && !f.b.dark);
      check('J the lights go out before the fish is on the pile, and stay out until it is there', darkAt >= 0 && stackAt > darkAt && fr.slice(darkAt, stackAt).every((f) => f.b && f.b.dark), { darkAt, stackAt });
      check('J THUD. in the dark', fr.some((f) => f.b && f.b.dark && f.b.thud));
      check('J the fish is never seen going', fr.every((f, i) => !f.b || i < darkAt || f.b.dark || f.b.stacked.includes(J.fish)) && fr.slice(0, darkAt).every((f) => !f.b || !f.b.stacked.includes(J.fish)));
      check('J it is still on the pile when the lights come up', upAt >= 0 && fr[upAt].b.stacked.includes(J.fish), { upAt });
      const lits = fr.slice(0, upAt >= 0 ? upAt + 1 : fr.length).map((f) => f.b && f.b.lit).filter((v) => v !== null && v !== undefined);
      check('J the word does not move during the call', lits.length > 0 && lits.every((v) => v === lits[0]), lits);
      check('J the strip: her name, the pile, and nobody heard', J.second && J.second.strip.includes('Lucky says her name.') && J.second.strip.includes('DEV: the fish is on the pile. It is quiet there.') && J.second.strip.includes('The word does not light. Nobody heard a thing.'), J.second && J.second.strip);
      check('J one page', saidLine(null, 'One page.'), said.filter((l) => l.text.includes('page')));
      check('J the first call: nobody saw it', saidLine('phoenix', 'My brain thinks we did not see that.') && saidLine('lucky', 'Nobody did.'), said.slice(-6));
      check('J the books', J.second && J.second.vars.bajonkaPages === 1 && J.second.vars.bajonkaLog === 'dev_fish' && J.second.flags.bajonkaPageDue === true, J.second && { pages: J.second.vars.bajonkaPages, log: J.second.vars.bajonkaLog, due: J.second.flags.bajonkaPageDue });
      check('J one stacked, one blackout', J.second && J.second.stackCount === 1 && J.second.darkCount === J.first.darkCount + 1 && !J.second.dark, J.second && { stack: J.second.stackCount, dark: J.second.darkCount, was: J.first.darkCount });
      check('J with a page due the legend is gray', J.second && J.second.legend && !isWhite(J.second.legend.color), J.second && J.second.legend);
      check('J and cancel says why, and opens nothing', J.due && flat(J.due.msg) === 'There is a page to initial.' && J.due.menu === 'command', J.due);
      check('J a stacked enemy is not a target', J.strumTargets && !J.strumTargets.includes(J.fish), J.strumTargets);

      // Initial the page, and call her again on the big one.
      await ev(() => { window.__slime.bajonka = null; window.__slime.noise = 'off'; return true; });
      await goTo(3, 4, 'J to the dog');
      await press('up');
      d.uiPlan.push({ match: (l) => /^INITIAL HERE/.test(l[0]), pick: (l) => l.findIndex((s) => /^PAGE 1/.test(s)) });
      await press('confirm');
      await driveIdle('J initialed');
      await sleep(300);
      let x = await extra();
      check('J the page is initialed', !x.flags.bajonkaPageDue && x.toasts.some((t) => t.includes('You initial the new page too.')), { due: x.flags.bajonkaPageDue, toasts: x.toasts });
      await ev(() => { window.__slime.noise = null; return true; });
      const n0 = said.length;
      await startFight('dev_quiet_stack');
      luckyTurns = 0;
      await playBattle('J fight 2', async (y) => {
        const who = y.b.actorId;
        if (who !== 'lucky') { await act('tune'); return; }
        luckyTurns++;
        if (luckyTurns === 1) {
          J.again = { legend: y.b.legend };
          await press('cancel');
          await waitMenu('J2 the list', 'list');
          await press('confirm');
          const tg = (await waitMenu('J2 the targets', 'target')).x;
          const cat = tg.b.enemies.find((e) => e.id === 'dev_catalog');
          J.cat = cat.uid;
          await clearRec();
          await startLog();
          await targetTo(cat.uid);
          return;
        }
        J.frames2 = await stopLog();
        J.after2 = { strip: y.strip, vars: y.vars, cat: y.b.enemies.find((e) => e.uid === J.cat) };
        await act('bail');
        return 'stop';
      });
      await backOnMap('J after fight 2');
      x = await extra();
      const fr2 = J.frames2 || [];
      check('J2 the legend is white again, and no lesson this time', J.again && J.again.legend && isWhite(J.again.legend.color) && said.slice(n0).every((l) => !l.text.includes("That wasn't on there")), J.again);
      check('J2 the big one is asked the question first', fr2.some((f) => f.b && f.b.bubbles.includes('Hey... is that a dog?')), [...new Set(fr2.flatMap((f) => (f.b ? f.b.bubbles : [])))]);
      check('J2 in the dark', fr2.some((f) => f.b && f.b.dark));
      check('J2 it is served and reads', J.after2 && J.after2.strip.includes('Dev Catalog has been served. It reads.') && fr2.some((f) => f.b && f.b.reading.includes(J.cat)), J.after2 && { strip: J.after2.strip });
      check('J2 one page, and no first-call lines', said.slice(n0).some((l) => l.text.includes('One page.')) && !said.slice(n0).some((l) => l.text.includes('did not see that')), said.slice(n0));
      check('J2 the books', J.after2 && J.after2.vars.bajonkaPages === 2 && J.after2.vars.bajonkaLog === 'dev_fish,dev_catalog*', J.after2 && { pages: J.after2.vars.bajonkaPages, log: J.after2.vars.bajonkaLog });
      check('J2 reading, it loses its turn', J.after2 && J.after2.strip.includes('Dev Catalog turns a page.'), J.after2 && J.after2.strip);
    });

    // ---- K: the word in battle -------------------------------------------------------------------------
    await section('K', 'the word in battle', async () => {
      await fresh(bases.three, 'K', { 'flags.bajonkaSummon': true });
      const menus = [];
      await startFight('dev_quiet_loud');
      await playBattle('K the loud room', async (x) => {
        menus.push({ who: x.b.actorId, round: x.b.round, lit: x.b.word && x.b.word.lit, legend: x.b.legend, cmds: x.b.commands, party: x.b.party, shushWord: x.b.shushWord, shushes: x.b.noise && x.b.noise.shushes, small: x.b.smallCount, counter: x.vars.devShushes });
        if (menus.length === 1) await shot('k_word_eight');
        if (menus.length === 3) await shot('k_shushed');
        if (x.b.round >= 2) { await act('bail'); return 'stop'; }
        await act('strum');
        return undefined;
      });
      await backOnMap('K after');
      const x = await extra();
      const [m1, m2, m3] = menus;
      check('K the count-in is small, in parentheses', m1 && m1.small === '(1, 2, 3, 4.)', m1 && m1.small);
      check('K a fight can keep her out', m1 && !m1.legend && !m1.cmds.some((c) => c.id === 'bajonka'), m1 && { legend: m1.legend, cmds: m1.cmds.map((c) => c.id) });
      check('K the fight opens at eight letters', m1 && m1.lit === 8, m1 && m1.lit);
      check('K a STRUM lights one, and the last one is a Shush', m2 && m3 && m2.lit === 9 && m3.lit === 0, menus.map((m) => m.lit));
      check('K the Shush: everyone SHUSHED, RIFF gray', m3 && m3.party.every((c) => c.status.includes('SHUSHED')) && (m3.cmds.find((c) => c.id === 'riff') || {}).disabled && (m3.cmds.find((c) => c.id === 'riff') || {}).reason === 'She is looking right at you.', m3 && { party: m3.party, riff: m3.cmds.find((c) => c.id === 'riff') });
      check('K the word filled the stage', m3 && m3.shushWord === 'SHHHHHHHHH!' && m3.shushes === 1 && m3.counter === 1, m3 && { word: m3.shushWord, shushes: m3.shushes, counter: m3.counter });
      const r2 = menus.find((m) => m.round >= 2);
      check('K still SHUSHED the next round', r2 && r2.party.every((c) => c.status.includes('SHUSHED')), r2 && r2.party);
      check('K the map takes back the letters and the Shush', x.lastBattle && x.lastBattle.noise && x.lastBattle.noise.shushes === 1 && x.field && x.field.lit === x.lastBattle.noise.letters, { back: x.lastBattle, field: x.field });
    });

    // ---- L: the grid, tapped by hand, and a crack ---------------------------------------------------------------
    await section('L', 'thirteen: the lamp, the taps and a crack', async () => {
      await fresh(bases.four, 'L');
      await startFight('dev_quiet_grid');
      const L = { sticky: 0 };
      await playBattle('L the grid', async (x) => {
        if (!L.lamp) L.lamp = x.b.lamp;
        const who = x.b.actorId;
        if (who !== 'sticky') { await act('tune'); return undefined; }
        L.sticky++;
        const pane = x.b.enemies.find((e) => e.id === 'dev_pane');
        if (L.sticky === 1) {
          L.before = { hums: x.b.hums, grids: x.b.grids.length };
          await gridTo('riff');
          await waitMenu('L riffs', 'list');
          await listTo('thirteen_eight');
          await waitMenu('L target', 'target');
          const tapping = ev(tapGridFn, [1, 1, 0, 1, 1]);
          await targetTo(pane.uid);
          await settle('L the grid bar opens', (y) => y.b && y.b.gridOpen, { timeout: 8000 });
          await shot('l_grid');
          L.tapped = await tapping;
          return undefined;
        }
        if (L.sticky === 2) {
          L.afterRiff = { grids: x.b.grids, gridHits: x.b.gridHits, hums: x.b.hums, cracks: x.b.cracks };
          await gridTo('strum');
          await waitMenu('L strum target', 'target');
          await targetTo(pane.uid);
          return undefined;
        }
        L.afterStrum = { cracks: x.b.cracks };
        await act('bail');
        return 'stop';
      });
      await backOnMap('L after');
      check('L the lamp has thirteen pips with Sticky on stage', L.lamp && L.lamp.steps === 13 && L.lamp.pips === 13, L.lamp);
      check('L the grid bar was tapped through the real input', L.tapped && L.tapped.seen && L.tapped.pressed.join() === '1,3,4', L.tapped);
      const g = L.afterRiff ? L.afterRiff.grids.slice(-5) : [];
      check('L the accents tapped land, and the one lands on its own', g.length === 5 && JSON.stringify(g.map((e) => e.landed)) === JSON.stringify([true, true, false, true, true]) && g.map((e) => e.word).join(' ') === 'clang splat bam whirr crash', g);
      check('L each landed accent is a hit on the glass', L.afterRiff && L.afterRiff.gridHits === 4, L.afterRiff && L.afterRiff.gridHits);
      const paneId = (x) => (x || []).find((c) => c.id === 'dev_pane') || {};
      check('L the STRUM sets a crack in the glass', L.afterStrum && L.afterRiff && (paneId(L.afterStrum.cracks).cracks === paneId(L.afterRiff.cracks).cracks + 1), L.afterStrum);
    });

    // ---- M: SPLATTER, COATED and a Sync ---------------------------------------------------------------------------
    await section('M', 'SPLATTER, COATED and Math Rock', async () => {
      await fresh(bases.four, 'M', { 'flags.splatter': true });
      await ev(() => { window.__slime.grid = 'all'; return true; });
      await startFight('dev_quiet_grid');
      const M = {};
      await playBattle('M the coat', async (x) => {
        const who = x.b.actorId;
        if (who === 'lucky' && !M.kept) {
          await gridTo('riff');
          const ls = (await waitMenu('M riffs', 'list')).x;
          M.list = ls.b.menu.items.map((it) => ({ id: it.id, disabled: it.disabled, reason: it.reason }));
          await listTo('splatter');
          const tg = (await waitMenu('M ally target', 'target')).x;
          M.targets = tg.b.menu.targets.map((t) => ({ uid: t.uid, gray: t.gray }));
          const st = tg.b.party.find((c) => c.id === 'sticky');
          await targetTo(st.uid);
          const again = (await waitMenu('M Lucky keeps the turn')).x;
          M.kept = { actor: again.b.actorId, round: again.b.round, sticky: again.b.party.find((c) => c.id === 'sticky').status, tint: again.b.tint };
          await shot('m_coated');
          await gridTo('riff');
          const ls2 = (await waitMenu('M riffs again', 'list')).x;
          M.list2 = ls2.b.menu.items.map((it) => ({ id: it.id, disabled: it.disabled, reason: it.reason }));
          await press('cancel');
          await waitMenu('M back to the window');
          await act('tune');
          return undefined;
        }
        // The next round, whichever of the two comes up first starts Math Rock.
        if ((who === 'lucky' || who === 'sticky') && M.kept && !M.synced && x.b.round > M.kept.round) {
          M.synced = who;
          M.before = { gridHits: x.b.gridHits, hums: x.b.hums };
          await gridTo('riff');
          const ls3 = (await waitMenu('M riffs for the Sync', 'list')).x;
          M.list3 = ls3.b.menu.items.map((it) => ({ id: it.id, disabled: it.disabled, reason: it.reason }));
          await listTo('math_rock');
          return undefined;
        }
        if (M.synced) {
          M.after = { gridHits: x.b.gridHits - M.before.gridHits, hums: x.b.hums - M.before.hums };
          await act('bail');
          return 'stop';
        }
        await act('tune');
        return undefined;
      });
      await backOnMap('M after');
      const sp = (M.list || []).find((it) => it.id === 'splatter');
      check('M SPLATTER is on Lucky\'s list once the slime is out', sp && !sp.disabled, M.list);
      check('M SPLATTER reaches the dry ones only: Diego and Sticky', M.targets && M.targets.filter((t) => !t.gray).map((t) => t.uid.replace(/\d+$/, '')).sort().join() === 'diego,sticky', M.targets);
      check('M Sticky is COATED, and the turn stays with Lucky', M.kept && M.kept.actor === 'lucky' && M.kept.sticky.includes('COATED'), M.kept);
      check('M the coat shows: Sticky is tinted pink', M.kept && M.kept.tint === 0xff9ae6, M.kept && M.kept.tint);
      const sp2 = (M.list2 || []).find((it) => it.id === 'splatter');
      check('M SPLATTER is once a round', sp2 && sp2.disabled, M.list2);
      const mr = (M.list3 || []).find((it) => it.id === 'math_rock');
      check('M Math Rock opens with Sticky coated', mr && !mr.disabled, M.list3);
      check('M Math Rock is thirteen hits through the glass', M.after && M.after.gridHits >= 13 && M.after.hums === 0, M.after);
    });

    // ---- N: the collar, the strip, the word face and the drill ------------------------------------------------
    await section('N', 'the collar, the strip, the word face and the drill', async () => {
      await fresh(bases.four, 'N');
      const lines = {};
      await runNoWait('dev_quiet_collar');
      // Each line is looked at once it is typing (the portrait and the strip are drawn before the first letter).
      for (let k = 0; k < 200 && !lines.lucky; k++) {
        const x = await extra();
        if (x.box && (x.box.state === 'typing' || x.box.state === 'complete')) { lines[x.box.who] = x.box; await press('confirm'); }
        await sleep(30);
      }
      const on = (await settle('N the collar on', (x, p) => x.scene === 'Explore' && idleOnMap(p))).x;
      check('N the turtleneck is on Lucky, Phoenix and Diego', ['lucky', 'phoenix', 'diego'].every((id) => on.party.find((m) => m.id === id).equip.wear === 'black_turtleneck'), on.party.map((m) => [m.id, m.equip.wear]));
      check('N Phoenix\'s and Diego\'s portraits wear the collar strip', ['phoenix', 'diego'].every((id) => lines[id] && lines[id].strip && lines[id].strip.w === 32), lines);
      check('N Lucky has no strip (the collar portrait is a whole face)', lines.lucky && !lines.lucky.strip, lines.lucky);
      await startFight('dev_quiet_fish');
      const N = {};
      await playBattle('N the collar in battle', async (x) => {
        if (x.b.actorId !== 'lucky') { await act('tune'); return undefined; }
        await gridTo('riff');
        const ls = (await waitMenu('N riffs', 'list')).x;
        N.list = ls.b.menu.items.map((it) => ({ id: it.id, disabled: it.disabled, reason: it.reason }));
        await press('cancel');
        await waitMenu('N back');
        await act('bail');
        return 'stop';
      });
      await backOnMap('N after the fight');
      const slap = (N.list || []).find((it) => it.id === 'pseudopod_slap');
      check('N THE COLLAR grays the SLIME branch, with its reason', slap && slap.disabled && slap.reason === 'It is under the collar.', N.list);
      await run('dev_quiet_uncollar');
      const off = await extra();
      check('N the turtleneck comes off Lucky at the curtain, and theirs stays on the others', off.party.find((m) => m.id === 'lucky').equip.wear !== 'black_turtleneck' && off.party.filter((m) => m.id === 'phoenix' || m.id === 'diego').every((m) => m.equip.wear === 'black_turtleneck'), off.party.map((m) => [m.id, m.equip.wear]));
      // Sticky speaks in the word face.
      await runNoWait('dev_quiet_sticky');
      const face = await settle('N Sticky speaks', (x) => x.box && x.box.who === 'sticky', { confirmSays: false });
      await shot('n_word_face');
      check('N Sticky\'s line is in the word face: yellow, no portrait', face.x.box.wordFace && face.x.box.color === '#f8d820' && !face.x.box.portrait, face.x.box);
      await driveIdle('N after Sticky');
      // The drill: skipped under ?fast=1, opened on request, and it closes itself on auto-advance.
      await ev(() => { const ui = window.__slime.services.ui; window.__drills = 0; if (!ui.__drillHooked) { const o = ui.drill.bind(ui); ui.drill = (opts) => { window.__drills++; return o(opts); }; ui.__drillHooked = true; } return true; });
      await run('dev_quiet_drill');
      const skipped = await ev(() => window.__drills);
      await ev(() => { window.__slime.drill = 'play'; window.__slime.autoAdvance(true); return true; });
      await run('dev_quiet_drill');
      const played = await ev(() => window.__drills);
      await ev(() => { window.__slime.drill = null; window.__slime.autoAdvance(false); return true; });
      check('N the drill is skipped under ?fast=1, and opens when asked', skipped === 0 && played === 1, { skipped, played });
    });

    // ---- O: the networking scene ------------------------------------------------------------------------------------
    await section('O', 'the networking scene', async () => {
      await fresh(bases.three, 'O');
      await ev(() => { window.__slime.networking = 'play'; return true; });
      await runNoWait('dev_quiet_pitch');
      const O = { lists: [] };
      for (let k = 0; k < 12; k++) {
        const { x } = await settle(`O exchange ${k}`, (y) => (y.net && y.net.list) || (y.scene === 'Explore' && !y.net && y.vars.ch03_pitches !== undefined), { timeout: 20000 });
        if (!x.net) break;
        O.lists.push({ list: x.net.list, roi: x.net.roi, balloon: x.net.balloon });
        if (k === 0) await shot('o_pitch');
        const want = x.net.list.indexOf('sincere');
        for (let j = 0; j < 3 && (await extra()).net.sel !== want; j++) await press('down');
        await press('confirm');
        await sleep(60);
      }
      const done = await settle('O back on the map', (x, p) => x.scene === 'Explore' && idleOnMap(p));
      check('O the scene opens on its intro lines', saidLine('techbro', 'DEV: pitch me.') && saidLine('diego', 'DEV: okay.'), said.slice(0, 4));
      check('O he asks in order: the burn rate first', O.lists[0] && /burn rate/.test(flat(O.lists[0].balloon)), O.lists[0]);
      check('O the sincere reply moves between first and second', O.lists[0] && O.lists[1] && O.lists[0].list[0] === 'sincere' && O.lists[1].list[0] === 'jargon' && O.lists.every((l) => l.list[2] === 'silence'), O.lists.map((l) => l.list));
      check('O four honest answers fill the bar', done.x.vars.ch03_roi === 100 && done.x.flags.ch03_roiByPlay === true && done.x.vars.ch03_pitches === 4, { roi: done.x.vars.ch03_roi, byPlay: done.x.flags.ch03_roiByPlay, n: done.x.vars.ch03_pitches });
      check('O his answers climb', saidLine('techbro', 'Wow.') && saidLine('techbro', "That's a thesis.") && saidLine('techbro', 'call my guy'), said.filter((l) => l.who === 'techbro').map((l) => l.text));
      // The rule: ten exchanges whatever the bar says, and he talks himself into it.
      said.length = 0;
      await ev(() => { window.__slime.networking = 'jargon'; return true; });
      await runNoWait('dev_quiet_pitch');
      const rule = await settle('O the rule', (x, p) => x.scene === 'Explore' && idleOnMap(p) && x.vars.ch03_pitches === 10);
      check('O on jargon the rule fills it, not play', saidLine('narrator', 'He talks himself into it.') && rule.x.flags.ch03_roiByPlay === false, { said, byPlay: rule.x.flags.ch03_roiByPlay });
      // With Sincerity the honest reply carries the small potato.
      said.length = 0;
      await ev(() => { const d = window.__slime.state.party.get('diego'); d.nodes = [...(d.nodes || []), 'sincerity']; window.__slime.networking = 'play'; return true; });
      await runNoWait('dev_quiet_pitch');
      const marked = await settle('O the potato', (y) => y.net && y.net.list);
      check('O with Sincerity the sincere reply carries the small potato', marked.x.net.marks > 5, marked.x.net);
      await ev(() => { window.__slime.networking = null; const nw = window.__slime.game.scene.getScene('Networking'); nw.choose(nw.listItems.findIndex((it) => it.kind === 'sincere')); return true; });
      await ev(() => { window.__slime.autoAdvance(true); return true; });
      await settle('O the potato run ends', (x, p) => x.scene === 'Explore' && idleOnMap(p), { timeout: 30000 });
      await ev(() => { window.__slime.autoAdvance(false); return true; });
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
  process.stdout.write(`${JSON.stringify({ test: 'chapter3_engine', ok: false, failures: [String(err && err.stack ? err.stack : err)] })}\n`);
  process.exit(1);
});
