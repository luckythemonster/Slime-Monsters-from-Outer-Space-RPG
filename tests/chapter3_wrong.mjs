#!/usr/bin/env node
// Chapter 3, the wrong-path twin of tests/chapter3.mjs (docs/chapters/CH03_DESIGN.md "Tests"), the Library half.
// Every branch, loss, refusal and edge the honest playthrough does not take, as far as the midpoint save: a Shush on
// the field and the chase after it, a fight entered with letters lit and one entered SHUSHED, a Shush inside a fight
// with a cart in it, the quiet sting and the small count-in. OVERDUE left, shelved clean, caught on the field, caught
// in a fight and still open at the dock. The three credits and the rumor, before the set and after it. The Library
// of Things refusing to buy, and the contract gag once. BAJONKA: no legend in QUIET, PLEASE, the lesson with
// Phoenix down, the legend gray with a page due, a declined save and an autosave each leaving it due, the page read
// once, a second call, a call while SHUSHED, the last one standing served, the Card Catalog served and a Silverfish
// it called stacked, the Tomato served, the wasted call in the set, and no legend at the Great Tuber. The gates.
// The Tomato fought before TALK and talked down after it. The set off the crash, with a wipe and with Lucky out of
// AMP. The Great Tuber lost on hits and retried from its autosave, the potato mark, Diego's kit, the sticker and no
// sticker. The clock spun down and already out, the number typed and skipped. The stage edge refused, and sat down on
// with twelve and with thirteen; [Slap it] and [Read it] asked for, and gray. The midpoint save loaded cold. Everything
// that talks on every map, every edge, every exit both ways.
//
// Unlike the honest run this suite is allowed to arrange things: each section starts from the Chapter 3 start save
// (tests/fixtures/ch03_start.json) with the flags of the real midpoint save (tests/fixtures/ch03_mid.json) up to the
// place it needs, then stands the band there. Inside a section every step is still a key press.
//
//   node tests/chapter3_wrong.mjs               (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   CH3W_ONLY=A,F node tests/chapter3_wrong.mjs only those sections (by letter)
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, openGame, makeDriver, ch2Plan, idleOnMap, menu, has, qty, party, ent, sleep, GameOverSignal } from './lib/harness.mjs';
import { evaluateWith } from '../src/engine/Conditions.js';

const START = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch03_start.json'), 'utf8'));
const END = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch03_mid.json'), 'utf8'));
const XP_TABLE = JSON.parse(readFileSync(path.join(ROOT, 'src', 'data', 'characters.json'), 'utf8')).xpTable;
const ONLY = process.env.CH3W_ONLY ? new Set(process.env.CH3W_ONLY.split(',').map((s) => s.trim())) : null;

// Where in the chapter a flag is set. A section asks for "everything up to and including the set".
const PLACES = ['van', 'dock', 'hall', 'quiet', 'stacks', 'annex', 'table', 'alibi', 'merch', 'set', 'tuber', 'finalized', 'packed', 'briefcase', 'dock2'];
const NAMED = {
  ch3Started: 'van', ch03_titleSeen: 'dock', ch03_needTable: 'hall', shhTaught: 'quiet',
  bajonkaTaught: 'stacks', bajonkaPageDue: 'stacks', bajonkaUsed: 'stacks',
  ch03_hasTable: 'annex', ch03_staffDoor: 'annex', bajonkaPageSeen: 'annex',
  ch03_tableSet: 'table', bench_warner: 'table',
  ch03_boardCracked: 'alibi', alibiIn: 'alibi', metAlibi: 'alibi',
  clockLive: 'merch', talkUnlocked: 'merch',
  ch03_setPlayed: 'set',
  ch03_tuberStarted: 'tuber', ch03_tuberFlawless: 'tuber', tuberDone: 'tuber',
  evictionFinalized: 'finalized',
  littleGuyFound: 'packed', ch03_packed: 'packed',
  ch03_signedBlind: 'briefcase',
  warnerLeft: 'dock2', ch03_sackGiven: 'dock2', littleGuy: 'dock2', ch03_midpoint: 'dock2',
};
const VISITED = { ch03_van: 'van', ch03_dock: 'dock', ch03_library: 'hall', ch03_stacks: 'quiet', ch03_annex: 'annex', ch03_ya: 'table' };
const LOOKED = { ya_tape: 'table', ya_gap: 'packed', library_stage_edge: 'briefcase', dock_van: 'dock2' };
const placeOf = (flag) => {
  if (NAMED[flag]) return NAMED[flag];
  if (flag in START.flags) return 'ch2';
  let m = /^visited_(ch03_\w+)$/.exec(flag);
  if (m) return VISITED[m[1]] || null;
  m = /^looked_ch03_(\w+)$/.exec(flag);
  if (m) {
    if (LOOKED[m[1]]) return LOOKED[m[1]];
    if (/^ya_potato_/.test(m[1])) return 'packed';
    for (const [pre, place] of [['van_', 'van'], ['stacks_', 'stacks'], ['annex_', 'annex']]) if (m[1].startsWith(pre)) return place;
    return null;
  }
  if (/^cleared_ch03_/.test(flag)) return 'stacks';
  if (/^ch03_got_potato_/.test(flag)) return 'packed';
  return null;
};
const at = (place) => PLACES.indexOf(place);
const reached = (through, place) => at(place) <= at(through);
/** The midpoint save's flags as they stood when the band had finished `place`. */
function flagsThrough(place) {
  const out = { ...START.flags };
  for (const [k, v] of Object.entries(END.flags)) {
    const p = placeOf(k);
    if (p === 'ch2' || p === null) continue;
    if (reached(place, p)) out[k] = v;
  }
  return out;
}
/** What the chapter had written to `vars` by then. */
function varsThrough(place) {
  const v = { ...START.vars, ch03SaveBase: START.vars.saveCount };
  if (reached(place, 'stacks')) Object.assign(v, { bajonkaPages: 1, bajonkaLog: 'silverfish' });
  if (reached(place, 'merch') && !reached(place, 'finalized')) v.deadlineLeft = 1200;
  if (reached(place, 'set')) Object.assign(v, { crowdBank: END.vars.crowdBank, alibiNotes: END.vars.alibiNotes, benchNote_warner: END.vars.benchNote_warner });
  if (reached(place, 'finalized')) Object.assign(v, { deadlineValue: 'FINALIZED', deadlineOut: true });
  if (reached(place, 'packed')) v.ch03_potatoes = 13;
  if (reached(place, 'briefcase')) v.fieldSheet_phoenix = 'phoenix_case';
  return v;
}
function itemsThrough(place) {
  const give = [];
  const take = [];
  if (reached(place, 'annex')) give.push(['folding_table', 1]);
  if (reached(place, 'briefcase')) give.push(['contractor_waiver', 1], ['the_briefcase', 1]);
  if (reached(place, 'dock2')) { give.push(['little_guy', 1]); take.push('raw_cosmic_potatoes'); }
  return { give, take };
}
/** The ways out and the live triggers on the map the band is on, as `x,y` tiles (for `window.__pathAvoid`). */
const MAP_ZONES = new Map();
function liveZones(snap) {
  if (!MAP_ZONES.has(snap.map)) {
    const def = JSON.parse(readFileSync(path.join(ROOT, 'src', 'data', 'maps', `${snap.map}.json`), 'utf8'));
    MAP_ZONES.set(snap.map, (def.entities || []).filter((e) => e.type === 'exit' || e.type === 'trigger'));
  }
  const inv = new Map((snap.inventory || []).map((e) => [e.id, e.qty]));
  const ids = new Set((snap.party || []).map((m) => m.id));
  const ctx = { flags: snap.flags || {}, vars: snap.vars || {}, money: snap.money, chapter: snap.chapter, map: snap.map, party: { has: (id) => ids.has(id), size: ids.size }, inventory: { has: (id) => inv.has(id), count: (id) => inv.get(id) || 0 }, level: () => 0 };
  const tiles = [];
  for (const z of MAP_ZONES.get(snap.map)) {
    if (z.type === 'trigger' && z.condition && !evaluateWith(z.condition, ctx)) continue;
    for (let dx = 0; dx < (z.w || 1); dx++) for (let dy = 0; dy < (z.h || 1); dy++) tiles.push(`${z.x + dx},${z.y + dy}`);
  }
  return { map: snap.map, tiles };
}
const levelThrough = (place) => (at(place) < at('stacks') ? 10 : at(place) < at('tuber') ? 11 : 12);

// ---- the in-page recorder: what each fight said and did, the songs asked for, and the tag as it changed ----------
function installRecorderFn() {
  if (window.__w3) return true;
  const s = window.__slime;
  const w = (window.__w3 = { battles: [], music: [], tags: [], audio: false });
  const a = s.services.audio;
  if (a && typeof a.playMusic === 'function') {
    const pm = a.playMusic.bind(a);
    a.playMusic = (id, o) => {
      w.music.push({ id, volume: o && o.volume !== undefined ? o.volume : 1 });
      if (w.music.length > 400) w.music.shift();
      return pm(id, o);
    };
    w.audio = true;
  }
  const sc = s.game.scene.getScene('Battle');
  let lastModel = null;
  const cur = () => {
    if (sc.model && sc.model !== lastModel) {
      lastModel = sc.model;
      const m = sc.model;
      w.battles.push({ id: m.encounterId, ev: [], small: null, sting: sc.winSting || null, startLetters: m.noise ? m.noise.letters : null, stage: !!(m.noise && m.noise.stage), enemies: m.enemies().map((c) => ({ uid: c.uid, id: c.id })), party: m.party().map((c) => ({ uid: c.uid, id: c.id })) });
      if (w.battles.length > 80) w.battles.shift();
    }
    return w.battles[w.battles.length - 1];
  };
  const pe = sc.playEvents.bind(sc);
  sc.playEvents = (evs) => {
    const r = cur();
    if (r) {
      for (const e of evs || []) {
        const o = {};
        for (const [k, v] of Object.entries(e)) if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) o[k] = v;
        r.ev.push(o);
      }
      for (const c of sc.model.enemies()) if (!r.enemies.some((x) => x.uid === c.uid)) r.enemies.push({ uid: c.uid, id: c.id });
    }
    return pe(evs);
  };
  const ci = sc.countIn.bind(sc);
  sc.countIn = async () => {
    sc.smallCount = null;
    await ci();
    const r = cur();
    if (r) r.small = sc.smallCount || null;
  };
  // `w.lastTag` is cleared with the log, so the tag standing at a clear is logged again on the next tick.
  setInterval(() => {
    const t = s.deadline();
    const txt = t ? t.text : null;
    if (!('lastTag' in w) || txt !== w.lastTag) { w.lastTag = txt; w.tags.push(txt); if (w.tags.length > 600) w.tags.shift(); }
  }, 15);
  return true;
}

const alive = (c) => c.present && !c.ko && !c.fled && !c.offPanel && c.hp > 0;
const meOf = (b) => b.party.find((c) => c.uid === b.actor) || {};
const foes = (b) => b.enemies.filter(alive);
const cmdOk = (b, id) => b.commands.some((c) => c.id === id && !c.disabled);
const cmdOf = (w, id) => (w.commands || []).find((c) => c.id === id) || null;
const recTexts = (r) => (r ? r.ev : []).filter((e) => ['text', 'say', 'toast', 'caption'].includes(e.type)).map((e) => String(e.text || ''));
const recHas = (r, s) => recTexts(r).some((t) => t.includes(s));
const recEv = (r, type) => (r ? r.ev : []).filter((e) => e.type === type);
const clock = (t) => { const m = /: (\d+):(\d\d)$/.exec(t || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const sections = [];
  const report = { test: 'chapter3_wrong', ok: false, checks: 0, failures, sections, durationMs: 0, notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter3_wrong' });
  const { log, page } = game;
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok });
    if (ok && process.env.CH3W_VERBOSE) log(`  ok ${name}`);
    if (!ok) { failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail).slice(0, 900)})` : ''}`); log(`FAIL ${name} ${detail !== undefined ? JSON.stringify(detail).slice(0, 900) : ''}`); }
  };
  const unknown = Object.keys(END.flags).filter((k) => placeOf(k) === null);
  check('every flag the real chapter sets has a place in this suite\'s table', unknown.length === 0, unknown);

  // What the driver answers when no plan covers a menu. Sections change one answer for the branch they are on.
  const choice = { save: 'DECLINE', tab: 'Leave it', shop: 'LEAVE', set: 'Start the set', sit: 'Not yet', table: 'Not yet', van: 'Not yet' };
  const defaultPick = (labels, m) => {
    const l0 = labels[0] || '';
    const at0 = (label) => Math.max(0, labels.indexOf(label));
    if (/^PAGE 1 /.test(l0) && m) return m.selected; // CONTINUE's page list: the cursor starts on the newest page
    if (l0 === 'New Game') return labels.indexOf('Continue');
    if (/^INITIAL HERE/.test(l0) || labels.includes('DECLINE')) return choice.save === 'DECLINE' ? labels.indexOf('DECLINE') : labels.findIndex((l) => /^PAGE 1/.test(l));
    if (l0 === 'Take a tab') return at0(choice.tab);
    if (l0 === 'BUY') return at0(choice.shop);
    if (l0 === 'Start the set') return at0(choice.set);
    if (l0 === 'Sit down') return at0(choice.sit);
    if (l0 === 'Set it up') return at0(choice.table);
    if (l0 === 'Get in') return at0(choice.van);
    if (l0 === 'Sign it') return 0;
    if (l0.startsWith('Learn ')) return 1;
    if (l0 === 'Items') return 'cancel';
    if (/^x1\s/.test(l0)) return 0;
    if (labels.some((l) => /\$\d+\s*$/.test(l))) return 'cancel'; // a shelf, with nothing more to buy
    notes.push(`menu with no policy: ${JSON.stringify(labels)}; picked 0`);
    return 0;
  };

  // The player in the Library has read QUIET, PLEASE: nothing they pick lights the last letter (as in chapter3.mjs).
  const hush = (b, a) => {
    const w = b.word;
    if (!w || w.stage || !b.loud || !a) return a;
    const room = w.max - 1 - w.letters;
    const n = a.cmd === 'strum' ? b.loud.strum : a.cmd === 'riff' ? (b.loud.riffs[a.entry] ?? 0) : a.cmd === 'sync' ? b.loud.sync : 0;
    if (n <= room) return a;
    const foe = foes(b).sort((x, y) => x.hp - y.hp)[0];
    if (foe && b.loud.strum <= room) return { cmd: 'strum', target: foe.uid };
    return { cmd: 'tune' };
  };
  // Diego reads the Great Tuber (TALK, `__slime.talk` picks the handle); everyone else plays the Chapter 2 plan, quietly.
  const basePlan = (b) => {
    const me = meOf(b);
    const tuber = b.enemies.find((c) => c.id === 'great_tuber');
    if (me.id === 'diego' && tuber && cmdOk(b, 'talk')) return { cmd: 'talk', target: tuber.uid };
    return hush(b, ch2Plan(b));
  };
  let planFn = basePlan;
  /** Every command window the plan saw: { id, round, who, commands, word, status, riffs }. */
  const windows = [];
  const makePlan = (b) => {
    const me = meOf(b);
    windows.push({ id: b.id, round: b.round, who: me.id || null, commands: b.commands, word: b.word ? b.word.letters : null, status: me.status || [], riffs: b.riffs });
    if (windows.length > 3000) windows.splice(0, 1000);
    return planFn(b);
  };
  const d = makeDriver(game, { defaultPick, makePlan, wants: [], notes });
  const { ev, press, probe, drive, driveIdle, goTo, interact, fight, pos, seen, cards, battleLog, uiPlan } = d;
  const isAt = d.at;
  const since = (n, who, text) => seen.slice(n).some((l) => (!who || l.who === who) && l.text.includes(text));
  const count = (n, who, text) => seen.slice(n).filter((l) => (!who || l.who === who) && l.text.includes(text)).length;
  const cardSince = (c0, pred) => cards.slice(c0).some(pred);
  const insertHas = (c0, s) => cardSince(c0, (c) => c.type === 'insert' && c.lines.join(' ').includes(s));

  const installRecorder = () => ev(installRecorderFn);
  const recs = () => ev(() => (window.__w3 ? window.__w3.battles : []));
  const lastRec = async (id) => (await recs()).filter((r) => r.id === id).pop() || null;
  const clearRec = () => ev(() => { const w = window.__w3; if (w) { w.battles.length = 0; w.music.length = 0; w.tags.length = 0; delete w.lastTag; } });
  const tagLog = async () => ev(() => window.__w3.tags.slice());

  /**
   * Stand the band at a place: the Chapter 3 start save, the real flags and vars through `through`, the band as it
   * was there, a map and a tile. Then every step is the player's. `idle: false` returns before settling, for a map
   * whose entry script starts a fight.
   */
  const setup = async (label, { through, map, x, y, facing = 'down', level = null, money = 20, flags = {}, vars = {}, give = [], take = [], nodes = {}, hp = null, hpOf = {}, ampOf = {}, save = false, idle = true }) => {
    uiPlan.length = 0;
    d.resetPlan();
    Object.assign(choice, { save: 'DECLINE', tab: 'Leave it', shop: 'LEAVE', set: 'Start the set', sit: 'Not yet', table: 'Not yet', van: 'Not yet' });
    const lv = level ?? levelThrough(through);
    const it = itemsThrough(through);
    const inv = new Map(START.inventory.map((e) => [e.id, e.qty]));
    for (const id of [...it.take, ...take]) inv.delete(id);
    for (const [id, n] of [...it.give, ...give]) inv.set(id, (inv.get(id) || 0) + n);
    const three = reached(through, 'dock2');
    const members = START.party.filter((m) => !(three && m.id === 'warner')).map((m) => ({
      ...m, level: m.id === 'warner' ? m.level : lv, xp: m.id === 'warner' ? m.xp : XP_TABLE[lv - 1], nodes: [...(nodes[m.id] || m.nodes || [])], status: [],
    }));
    const saveObj = {
      ...START, chapter: 3, money, map, x, y, facing,
      flags: { ...flagsThrough(through), ...flags }, vars: { ...varsThrough(through), ...vars },
      party: members, inventory: [...inv].map(([id, n]) => ({ id, qty: n })), words: reached(through, 'tuber') ? ['squelch', 'whack'] : ['squelch'],
    };
    await ev(async (o) => {
      const s = window.__slime;
      s.autoAdvance(false);
      s.noise = null; s.bajonka = null; s.beat = 'on'; s.talk = 'fit'; s.seed = null;
      await s.loadSave(o.save);
      const st = s.state;
      st.party.healAll();
      for (const m of st.party.members) {
        if (o.hp !== null) m.hp = Math.min(m.hp, o.hp);
        if (o.hpOf[m.id] !== undefined) m.hp = o.hpOf[m.id];
        if (o.ampOf[m.id] !== undefined) m.amp = o.ampOf[m.id];
      }
      const ex = s.explore();
      if (ex) { ex.refreshFollowers(); ex.refreshConditions(); }
      if (o.slot) st.save(1);
    }, { save: saveObj, hp, hpOf, ampOf, slot: save });
    return idle ? driveIdle(`${label}: setup`) : probe();
  };
  const section = async (name, fn) => {
    if (ONLY && !ONLY.has(name.split(' ')[0])) return;
    const t0 = Date.now();
    const before = failures.length;
    const made = checks.length;
    try { await fn(); } catch (err) {
      failures.push(`${name}: ${err instanceof GameOverSignal ? `game over: ${err.where}` : `threw: ${err && err.stack ? err.stack.split('\n').slice(0, 4).join(' | ') : err}`}`);
      try { await d.shot(`ch3w_fail_${name.replace(/\W+/g, '_')}`, { freeze: false }); } catch { /* the page may be gone */ }
    }
    planFn = basePlan;
    d.onBattleMenu = null;
    if (avoiding) { avoiding = false; try { await ev(() => { window.__pathAvoid = null; }); } catch { /* the page may be gone */ } }
    sections.push({ name, ok: failures.length === before, checks: checks.length - made, ms: Date.now() - t0 });
    log(`${failures.length === before ? 'ok  ' : 'FAIL'} ${name} (${Date.now() - t0} ms)`);
  };
  let avoiding = false;
  /** In section P, keep the path finder off the ways out and live triggers of the map the band is on now. */
  const avoidWays = async (p) => {
    if (!avoiding) return p;
    const q = p || (await probe());
    await ev((z) => { window.__pathAvoid = z; }, liveZones(q.snap));
    return q;
  };
  /** A player who read QUIET, PLEASE stands still after a loud fight until the word is dark. */
  const hushUp = async (label) => {
    let p = await driveIdle(`${label}: before the hush`);
    const t0 = Date.now();
    while ((p.snap.vars.noise || 0) > 1 && Date.now() - t0 < 30_000) { await sleep(250); p = await driveIdle(`${label}: hush`); }
    return p;
  };
  /** Press confirm on everything on the map that has something to say, and make sure it says it. */
  const sweep = async (label, { skip = [] } = {}) => {
    let p = await avoidWays(await driveIdle(`${label}: sweep`));
    const map = p.snap.map;
    const things = p.entities.filter((e) => (e.type === 'npc' || e.type === 'object' || e.type === 'save') && (e.script || e.type === 'save') && !skip.includes(e.id));
    const quiet = [];
    for (const e of things) {
      const before = seen.length + cards.length + d.menus.length;
      p = await interact(e.x, e.y, `${label}: ${e.id}`);
      if (p.snap.map !== map) { quiet.push(`${e.id} left the map`); break; }
      if (seen.length + cards.length + d.menus.length === before) quiet.push(e.id);
    }
    check(`${label}: everything on ${map} answers (${things.length} things)`, things.length > 0 && quiet.length === 0, quiet);
    return p;
  };
  /** The edges of the map: walk into every walkable border tile that is not a way out, and stay on the map. */
  const edges = async (label) => {
    await avoidWays(await driveIdle(`${label}: edges`));
    const info = await ev(() => {
      const ex = window.__slime.explore();
      const w = ex.built.width, h = ex.built.height;
      const solid = new Set();
      // The ways out and live triggers: avoidWays has just put them in `window.__pathAvoid`.
      const ways = new Set(window.__pathAvoid && window.__pathAvoid.map === window.__slime.state.map ? window.__pathAvoid.tiles : []);
      for (const e of ex.entities.values()) {
        if (e === ex.player) continue;
        const [fw, fh] = e.footprint || [1, 1];
        if (e.solid && e.type !== 'follower' && e.type !== 'enemy') for (let dx = 0; dx < fw; dx++) for (let dy = 0; dy < fh; dy++) solid.add(`${e.tileX + dx},${e.tileY - dy}`);
      }
      const blocked = (x, y) => x < 0 || y < 0 || x >= w || y >= h || ex.built.solid[y * w + x] || solid.has(`${x},${y}`);
      const start = [ex.player.tileX, ex.player.tileY];
      const seenT = new Set([start.join()]);
      const q = [start];
      const side = { up: null, down: null, left: null, right: null };
      let reachedWays = 0;
      while (q.length) {
        const [x, y] = q.shift();
        if (ways.has(`${x},${y}`)) { reachedWays += 1; continue; }
        if (y === 0 && !side.up) side.up = [x, y];
        if (y === h - 1 && !side.down) side.down = [x, y];
        if (x === 0 && !side.left) side.left = [x, y];
        if (x === w - 1 && !side.right) side.right = [x, y];
        for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
          const nx = x + dx, ny = y + dy;
          if (blocked(nx, ny) || seenT.has(`${nx},${ny}`)) continue;
          seenT.add(`${nx},${ny}`); q.push([nx, ny]);
        }
      }
      return { map: window.__slime.state.map, reach: seenT.size, ways: reachedWays, side };
    });
    check(`${label}: the band can walk the map`, info.reach > 3, info);
    let walked = 0;
    for (const [dir, t] of Object.entries(info.side)) {
      if (!t) continue;
      let p = await goTo(t[0], t[1], `${label}: the ${dir} edge`);
      if (p.snap.map !== info.map || !isAt(p, t[0], t[1])) { notes.push(`${label}: did not reach the ${dir} edge at ${t}`); if (p.snap.map !== info.map) return; continue; }
      await press(dir);
      p = await driveIdle(`${label}: at the ${dir} edge`);
      walked += 1;
      check(`${label}: the ${dir} edge of the map holds`, p.snap.map === info.map && isAt(p, t[0], t[1]), pos(p));
      if (p.snap.map !== info.map) return;
    }
    notes.push(`${label}: ${info.reach} tiles walkable, ${info.ways} ways out reached, ${walked} edges walked into`);
  };
  /** Walk onto a way out, land where it leads, and walk back through the way that answers it. */
  const thereAndBack = async (label, out, to, back) => {
    let p = await avoidWays(await driveIdle(`${label}: before`));
    const home = p.snap.map;
    p = await goTo(out[0], out[1], `${label}: out`, { until: (x) => x.snap.map !== home });
    p = await avoidWays(await driveIdle(`${label}: on the other side`));
    check(`${label}: the way at (${out}) leads to ${to}`, p.snap.map === to, pos(p));
    if (p.snap.map !== to) return p;
    p = await goTo(back[0], back[1], `${label}: back`, { until: (x) => x.snap.map !== to });
    p = await driveIdle(`${label}: home again`);
    check(`${label}: and the way back leads to ${home}`, p.snap.map === home, pos(p));
    return p;
  };
  const luckyWindow = (x, id) => !!(x.battle && x.battle.id === id && x.battle.menu && x.battle.menu.kind === 'command' && x.battle.menu.state === 'open' && (x.battle.party.find((c) => c.uid === x.battle.actor) || {}).id === 'lucky');
  const callOn = (target) => ({ cmd: 'bajonka', entry: 'bajonka', target });
  let shelvedAt = 0;
  /**
   * 332.024 is shelved from (4,9), on the Shelver's round ((2,9) to (7,9) and back; carrels fill (4..7,10)). Wait at
   * (3,10) until the Shelver is at the east end of its round, then step up and over before it comes back.
   */
  const shelveWhenClear = async (label) => {
    let p = await goTo(3, 10, `${label} beside the Shelver's round`);
    let last = null;
    for (let i = 0; i < 120; i++) {
      const sh = ent(p, 'shelver');
      if (!sh) break;
      if (sh.x === 7 || (last !== null && sh.x === 6 && last === 5)) break;
      last = sh.x;
      await sleep(100);
      p = await probe();
    }
    shelvedAt = seen.length;
    await press('up');
    p = await driveIdle(`${label} onto the round`);
    await press('right');
    p = await driveIdle(`${label} in front of 332.024`);
    if (!isAt(p, 4, 9)) { notes.push(`${label}: did not reach (4,9): ${JSON.stringify(pos(p))}`); return p; }
    await press('up');
    p = await driveIdle(`${label} facing 332.024`);
    await press('confirm');
    return driveIdle(`${label} 332.024`);
  };

  try {
    await d.boot();
    await installRecorder();
    await ev(() => { window.__slime.beat = 'on'; window.__slime.talk = 'fit'; });

    // ==== A: a Shush on the field, the arm, the chase, a fight opened SHUSHED, and BAJONKA in it ==================
    await section('A the field Shush', async () => {
      let p = await setup('A', {
        through: 'quiet', map: 'ch03_stacks', x: 17, y: 20, facing: 'left', level: 11,
        flags: { bajonkaTaught: true, bajonkaUsed: true, ch03_overdueTaken: true }, vars: { ch03_shushes: 0, ch03_bookShushes: 0 },
        give: [['tab_overdue', 1], ['overdue_book', 1]],
      });
      check('A three Silverfish in the 300s, and the book in the bag', !!ent(p, 'fish_1') && has(p.snap, 'overdue_book'), p.entities.map((e) => e.id));
      await clearRec();
      const w0 = windows.length;
      let called = false;
      planFn = (b) => {
        const me = meOf(b);
        if (!called && me.id === 'lucky' && cmdOk(b, 'bajonka')) {
          const fish = foes(b).filter((c) => c.id === 'silverfish').sort((x, y) => y.hp - x.hp)[0];
          if (fish) { called = true; return callOn(fish.uid); }
        }
        return basePlan(b);
      };
      const n = seen.length;
      const c0 = cards.length;
      await ev(() => { window.__slime.noise = 9; window.__slime.noise = null; });
      await press('left');
      p = await drive('A the creak', (x) => x.snap.vars.ch03_shushes === 1, { predFirst: true, timeout: 15_000 });
      check('A nine letters and a creaky board: a Shush on the field, and the word goes dark', p.snap.vars.ch03_shushes === 1 && !(p.snap.vars.noise > 0), { shushes: p.snap.vars.ch03_shushes, noise: p.snap.vars.noise });
      p = await driveIdle('A the arm');
      check('A OVERDUE caught on the field: the arm, LATE. 3,285 DAYS, a Library Late Fee', insertHas(c0, '3,285 DAYS') && since(n, 'narrator', 'An arm in a studded sleeve') && has(p.snap, 'library_late_fee') && !has(p.snap, 'overdue_book') && p.snap.flags.ch03_overdueCaught === true && since(n, 'phoenix', 'still less than rent'), { inv: p.snap.inventory.map((e) => e.id), cards: cards.slice(c0) });
      p = await fight('fish_1', 'cleared_ch03_silverfish', 'A the chase');
      const mine = windows.slice(w0).filter((w) => w.id === 'ch03_silverfish');
      const first = mine[0] || {};
      check('A the Silverfish chase the band down, and the fight opens SHUSHED: RIFF gray, with its reason', mine.length > 0 && !!cmdOf(first, 'riff') && cmdOf(first, 'riff').disabled && cmdOf(first, 'riff').reason === 'She is looking right at you.' && first.status.includes('SHUSHED'), first);
      check('A the fight opened with the word all but dark (the creaks on the way to the fish)', first.word !== null && first.word <= 3, first.word);
      const rec = await lastRec('ch03_silverfish');
      const baj = recEv(rec, 'bajonka')[0];
      check('A BAJONKA while SHUSHED: open, called, a Silverfish stacked', battleLog.some((b) => b.id === 'ch03_silverfish' && b.cmd === 'bajonka') && !!baj && baj.fate === 'stack' && p.snap.vars.bajonkaPages === 1 && p.snap.vars.bajonkaLog === 'silverfish' && p.snap.flags.bajonkaPageDue === true, { baj, pages: p.snap.vars.bajonkaPages, log: p.snap.vars.bajonkaLog });
      check('A the word does not light for her', recHas(rec, 'The word does not light. Nobody heard a thing.'), recTexts(rec).slice(0, 30));
      check('A the count-in is small, in parentheses', rec && rec.small === '(1, 2, 3, 4.)', rec && rec.small);
      const w3 = await ev(() => ({ audio: window.__w3.audio, music: window.__w3.music.slice() }));
      if (w3.audio) check('A the win sting plays at a third of its volume', w3.music.some((m) => m.id === 'win_sting' && Math.abs(m.volume - 0.33) < 0.001), w3.music);
      else notes.push('A no audio engine: the sting\'s volume was not checked');
      check('A the Silverfish are cleared and the band is on the map', p.snap.map === 'ch03_stacks' && p.snap.flags.cleared_ch03_silverfish === true, pos(p));
    });

    // ==== B: a fight entered with letters lit, a Shush inside a fight with a cart in it, OVERDUE caught in it =====
    await section('B a Shush inside a fight', async () => {
      let p = await setup('B', {
        through: 'quiet', map: 'ch03_stacks', x: 12, y: 2, facing: 'right', level: 11,
        flags: { bajonkaTaught: true, bajonkaUsed: true, ch03_overdueTaken: true, cleared_ch03_silverfish: true, cleared_ch03_late_fees: true },
        vars: { ch03_shushes: 0, ch03_bookShushes: 0 }, give: [['tab_overdue', 1], ['overdue_book', 1]],
      });
      await clearRec();
      // Loud on purpose: every pick is the loudest riff the actor has, until the room shushes the band.
      planFn = (b) => {
        const me = meOf(b);
        const target = foes(b).sort((x, y) => x.hp - y.hp)[0];
        if (!target) return { cmd: 'tune' };
        if (me.status && me.status.includes('SHUSHED')) return ch2Plan(b);
        const riffs = b.riffs.filter((r) => !r.disabled && b.loud && (b.loud.riffs[r.id] || 0) > 0).sort((x, y) => b.loud.riffs[y.id] - b.loud.riffs[x.id]);
        if (riffs.length) return { cmd: 'riff', entry: riffs[0].id, target: target.uid };
        return { cmd: 'strum', target: target.uid };
      };
      const n = seen.length;
      const c0 = cards.length;
      await ev(() => { window.__slime.noise = 6; window.__slime.noise = null; });
      p = await fight('cart', 'cleared_ch03_cart', 'B the cart');
      const rec = await lastRec('ch03_cart_and_fish');
      check('B the fight opens with the letters the field had lit', rec && rec.startLetters >= 6, rec && rec.startLetters);
      const sh = recEv(rec, 'shush');
      const cart = rec ? rec.enemies.find((e) => e.id === 'squeaky_cart') : null;
      const iSh = rec ? rec.ev.findIndex((e) => e.type === 'shush') : -1;
      check('B a Shush inside the fight: the band SHUSHED, the cart DAZED', sh.length >= 1 && rec.ev.slice(iSh).some((e) => e.type === 'status' && e.status === 'SHUSHED' && e.on) && !!cart && rec.ev.slice(iSh).some((e) => e.type === 'status' && e.status === 'DAZED' && e.target === cart.uid && e.on), { shushes: sh.length, cart, after: rec ? rec.ev.slice(iSh, iSh + 12) : null });
      check('B and the counter on the map counts it', p.snap.vars.ch03_shushes >= 1, p.snap.vars.ch03_shushes);
      // (The harness keeps one copy of a card shown twice running, so section A's slip can hide this one: read the arm.)
      check('B OVERDUE caught in a fight: the arm comes after it', since(n, 'narrator', 'An arm in a studded sleeve') && has(p.snap, 'library_late_fee') && !has(p.snap, 'overdue_book') && since(n, 'phoenix', 'still less than rent'), { insert: insertHas(c0, '3,285 DAYS'), arm: since(n, 'narrator', 'An arm in a studded sleeve'), phoenix: since(n, 'phoenix', 'still less than rent'), said: seen.slice(n).filter((l) => l.who !== 'narrator' || /arm/i.test(l.text)).map((l) => `${l.who}: ${l.text}`).slice(-8), cards: cards.slice(c0).map((c) => c.type) });
    });

    // ==== C: OVERDUE left on the board, shelved clean, refused while the table is up, still open at the dock ======
    await section('C OVERDUE', async () => {
      let p = await setup('C', { through: 'stacks', map: 'ch03_library', x: 14, y: 20, facing: 'down', flags: { cleared_ch03_card_catalog: true, cleared_ch03_tomato: true }, vars: { ch03_shushes: 0 } });
      let n = seen.length;
      p = await interact(14, 21, 'C the board, leave it');
      check('C the board: OVERDUE ANYWAY? [Leave it] takes nothing', since(n, 'narrator', 'OVERDUE ANYWAY? TAKE ONE.') && d.menus.some((m) => m.labels[0] === 'Take a tab' && m.pick === 1) && !has(p.snap, 'tab_overdue') && !p.snap.flags.ch03_overdueTaken, p.snap.inventory.map((e) => e.id));
      choice.tab = 'Take a tab';
      n = seen.length;
      p = await interact(14, 21, 'C the board, take a tab');
      check('C [Take a tab]: the tab and PERSONAL FINANCE FOR THE RECENTLY GRADUATED', has(p.snap, 'tab_overdue') && has(p.snap, 'overdue_book') && p.snap.flags.ch03_overdueTaken === true && since(n, 'phoenix', 'I have had a book out since college.'), p.snap.inventory.map((e) => e.id));
      n = seen.length;
      p = await interact(14, 21, 'C the board again');
      check('C the board again: one tab is gone', since(n, 'narrator', 'One tab is gone. Yours.') && !since(n, 'narrator', 'OVERDUE ANYWAY?'), seen.slice(n).map((l) => l.text));
      p = await goTo(0, 10, 'C west to the stacks', { until: (q) => q.snap.map !== 'ch03_library' });
      p = await driveIdle('C the stacks');
      check('C the Shelver is out while the book is', p.snap.map === 'ch03_stacks' && !!ent(p, 'shelver'), p.entities.map((e) => e.id));
      // The Shelver's round (2,9) to (7,9) crosses the one tile in front of 332.024. Wait under it for the far end of
      // the round, then step in: a band that stands on the Shelver's row stops it on that tile.
      p = await shelveWhenClear('C');
      n = shelvedAt;
      check('C shelved clean: the SHHHH sticker, and the tab is settled', p.snap.flags.ch03_overdueDone === true && !has(p.snap, 'overdue_book') && has(p.snap, 'sticker_shhhh') && !has(p.snap, 'library_late_fee') && since(n, 'narrator', 'It fits.') && (p.snap.vars.ch03_shushes || 0) === 0, { inv: p.snap.inventory.map((e) => e.id), shushes: p.snap.vars.ch03_shushes });
      check('C the Shelver goes back to work', !ent(p, 'shelver'), p.entities.map((e) => e.id));
      n = seen.length;
      p = await interact(4, 8, 'C 332.024 again');
      check('C the shelf again: the gap, and no second sticker', since(n, 'narrator', 'There is a gap exactly one book wide.') && qty(p.snap, 'sticker_shhhh') === 1, qty(p.snap, 'sticker_shhhh'));

      // While the table is up and the eviction is not final, the board has no tabs for the band.
      p = await setup('C the board, later', { through: 'merch', map: 'ch03_library', x: 14, y: 20, facing: 'down' });
      n = seen.length;
      p = await interact(14, 21, 'C the board during the show');
      check('C the board during the show offers no tab', since(n, 'narrator', 'DRUMMER WANTED.') && !since(n, 'narrator', 'OVERDUE ANYWAY?') && !has(p.snap, 'tab_overdue'), seen.slice(n).map((l) => l.text));

      // Still open at the dock: the book return takes nothing.
      p = await setup('C the dock', { through: 'hall', map: 'ch03_dock', x: 14, y: 6, facing: 'up', flags: { ch03_overdueTaken: true }, give: [['tab_overdue', 1], ['overdue_book', 1]] });
      n = seen.length;
      p = await interact(15, 4, 'C the book return');
      check('C still open at the dock: RETURNS. NO REFUNDS. and the book stays', since(n, 'narrator', 'RETURNS. NO REFUNDS.') && has(p.snap, 'overdue_book') && !p.snap.flags.ch03_overdueDone, p.snap.inventory.map((e) => e.id));
    });

    // ==== D: LINER NOTES: the three credits in any order and the rumor, before the set and after it ===============
    await section('D the credits', async () => {
      let p = await setup('D', { through: 'hall', map: 'ch03_library', x: 3, y: 8, facing: 'left', give: [['credit_ch02', 1]] });
      let n = seen.length;
      p = await interact(1, 8, 'D LOCAL MUSIC, with the Belt credit held');
      check('D with the Belt credit held: the EP and the compilation, not the split again', has(p.snap, 'credit_ch03') && has(p.snap, 'credit_ch01') && qty(p.snap, 'credit_ch02') === 1 && since(n, 'narrator', 'The Rust & Bile EP.') && since(n, 'narrator', 'CEDAR AVENUE, VOL. 4.') && !since(n, 'narrator', 'CROP ROTATION'), p.snap.inventory.map((e) => e.id));
      check('D the rumor, before the set: no line from Phoenix about it', since(n, 'diego', "Dale Nixon played on my cousin's record, man. Cool guy.") && since(n, 'diego', 'No.') && !since(n, 'phoenix', 'Dale Nixon would have played that cleaner.'), seen.slice(n).map((l) => l.text));
      n = seen.length;
      p = await interact(1, 8, 'D LOCAL MUSIC again');
      check('D again: three records and nothing more', since(n, 'narrator', 'LOCAL MUSIC. Three records.') && seen.length - n === 1, seen.slice(n).map((l) => l.text));
      p = await setup('D after the set', { through: 'finalized', map: 'ch03_library', x: 3, y: 8, facing: 'left' });
      n = seen.length;
      p = await interact(1, 8, 'D LOCAL MUSIC after the set');
      check('D after the set: all three credits, the rumor, and Phoenix on Dale Nixon', ['credit_ch01', 'credit_ch02', 'credit_ch03'].every((id) => has(p.snap, id)) && since(n, 'narrator', 'CROP ROTATION') && since(n, 'diego', "Dale Nixon played on my cousin's record") && since(n, 'phoenix', 'Dale Nixon would have played that cleaner.'), seen.slice(n).map((l) => l.text));
    });

    // ==== E: the Library of Things does not buy; the contract gag, once =====================================
    await section('E the annex and the clipboard', async () => {
      let p = await setup('E', { through: 'annex', map: 'ch03_annex', x: 8, y: 8, facing: 'up' });
      const m0 = d.menus.length;
      const n = seen.length;
      p = await interact(8, 6, 'E the lending desk');
      const shop = d.menus.slice(m0).find((m) => m.labels[0] === 'BUY');
      check('E the Library of Things lends and does not buy: BUY and LEAVE, no SELL', !!shop && shop.labels.join() === 'BUY,LEAVE' && !since(n, 'warner', 'Use mine.'), shop);
      check('E the band is on the annex after it', p.snap.map === 'ch03_annex', pos(p));

      p = await setup('E the clipboard', { through: 'annex', map: 'ch03_library', x: 28, y: 21, facing: 'up', vars: { saveCount: START.vars.saveCount + 2 } });
      const gag = 'Was this always this thick?';
      let k = seen.length;
      choice.save = 'PAGE';
      p = await interact(28, 19, 'E page 8: no gag yet');
      check('E two pages into the chapter: no gag, and the page is initialed', !since(k, 'lucky', gag) && p.snap.vars.saveCount === START.vars.saveCount + 3, p.snap.vars.saveCount);
      k = seen.length;
      choice.save = 'DECLINE';
      p = await interact(28, 19, 'E page 9: the gag');
      check('E three pages in: the gag, in its order, and Bajonka sits down in the dark', since(k, 'lucky', gag) && since(k, 'phoenix', 'it grows a page every time she sits down') && since(k, 'lucky', 'Then stop sitting down.') && since(k, 'narrator', 'Bajonka sits down.') && since(k, 'narrator', 'One page.') && p.snap.flags.ch03_thickSeen === true, seen.slice(k).map((l) => l.text));
      check('E and DECLINE: the clipboard does not move', since(k, 'narrator', 'The clipboard does not move.') && p.snap.vars.saveCount === START.vars.saveCount + 3, p.snap.vars.saveCount);
      k = seen.length;
      p = await interact(28, 19, 'E the clipboard again');
      check('E the gag is once', !since(k, 'lucky', gag) && since(k, 'narrator', 'Bajonka holds out the clipboard.'), seen.slice(k).map((l) => l.text));
    });

    // ==== F: BAJONKA: none in QUIET, PLEASE; the lesson with Phoenix down; gray with a page due; the page ========
    await section('F the legend and the page', async () => {
      let p = await setup('F', { through: 'hall', map: 'ch03_library', x: 2, y: 10, facing: 'left', level: 10 });
      const w0 = windows.length;
      p = await goTo(0, 10, 'F into the stacks', { until: (q) => q.snap.map !== 'ch03_library' });
      p = await driveIdle('F QUIET, PLEASE');
      const quiet = windows.slice(w0).filter((w) => w.id === 'ch03_quiet_please');
      check('F QUIET, PLEASE: no BAJONKA on Lucky\'s window', quiet.some((w) => w.who === 'lucky') && quiet.every((w) => !cmdOf(w, 'bajonka')), quiet.filter((w) => w.who === 'lucky').slice(0, 2));
      check('F and no lesson in it', p.snap.flags.shhTaught === true && !p.snap.flags.bajonkaTaught, { shh: p.snap.flags.shhTaught, taught: p.snap.flags.bajonkaTaught });
      p = await hushUp('F after QUIET, PLEASE');
      // Phoenix is down when the band walks into the first fight with the legend.
      await ev(() => { const m = window.__slime.state.party.members.find((x) => x.id === 'phoenix'); m.hp = 0; });
      let called = 0;
      planFn = (b) => {
        const me = meOf(b);
        if (b.id === 'ch03_silverfish' && !called && me.id === 'lucky' && cmdOk(b, 'bajonka')) {
          const fish = foes(b).filter((c) => c.id === 'silverfish').sort((x, y) => y.hp - x.hp)[0];
          if (fish) { called += 1; return callOn(fish.uid); }
        }
        return basePlan(b);
      };
      let n = seen.length;
      p = await fight('fish_1', 'cleared_ch03_silverfish', 'F the fish, Phoenix down');
      check('F the lesson with Phoenix down: Lucky\'s line, and not Phoenix\'s', since(n, 'lucky', "That wasn't on there yesterday.") && !since(n, 'phoenix', 'a lot happened at the dock') && p.snap.flags.bajonkaTaught === true, seen.slice(n).filter((l) => l.who !== 'narrator').map((l) => l.text).slice(0, 8));
      check('F a Silverfish stacked; the first-call lines wait for Phoenix', called === 1 && p.snap.vars.bajonkaPages === 1 && p.snap.flags.bajonkaPageDue === true && !p.snap.flags.bajonkaUsed && !since(n, 'phoenix', 'we did not see that'), { pages: p.snap.vars.bajonkaPages, used: p.snap.flags.bajonkaUsed });
      // The fountain gets Phoenix up again before the next fight.
      p = await interact(1, 17, 'F the fountain');
      check('F the fountain gets Phoenix up', (p.snap.party.find((m) => m.id === 'phoenix') || {}).hp > 0, p.snap.party.map((m) => [m.id, m.hp]));
      p = await hushUp('F after the fountain');
      const w1 = windows.length;
      n = seen.length;
      p = await fight('fee_1', 'cleared_ch03_late_fees', 'F the fees, a page due');
      const due = windows.slice(w1).filter((w) => w.id === 'ch03_late_fees' && w.who === 'lucky');
      check('F with a page due the legend is gray, with its reason', due.length > 0 && due.every((w) => cmdOf(w, 'bajonka') && cmdOf(w, 'bajonka').disabled && cmdOf(w, 'bajonka').reason === 'There is a page to initial.'), due.slice(0, 1));
      check('F and the lesson is once', !since(n, 'lucky', "That wasn't on there yesterday."), null);
      p = await hushUp('F after the fees');

      // The walk back to a save point: DECLINE leaves the page due; a page initialed signs it.
      p = await goTo(39, 20, 'F back to the hall', { until: (q) => q.snap.map !== 'ch03_stacks' });
      p = await driveIdle('F the hall');
      n = seen.length;
      choice.save = 'DECLINE';
      p = await interact(28, 19, 'F the clipboard, declined');
      check('F the new page is read, and DECLINE leaves it due', since(n, 'narrator', 'There is a new page on top.') && p.snap.flags.bajonkaPageDue === true && p.snap.flags.bajonkaPageSeen === true, { due: p.snap.flags.bajonkaPageDue });
      n = seen.length;
      choice.save = 'PAGE';
      p = await interact(28, 19, 'F the clipboard, initialed');
      check('F initialed: the page is signed, and the new page is read once', p.snap.flags.bajonkaPageDue === false && !since(n, 'narrator', 'There is a new page on top.'), { due: p.snap.flags.bajonkaPageDue });
      choice.save = 'DECLINE';

      // A second call, back in the stacks, with Phoenix up: the first-call lines, now.
      p = await goTo(0, 10, 'F back to the stacks', { until: (q) => q.snap.map !== 'ch03_library' });
      p = await hushUp('F the stacks again');
      called = 0;
      planFn = (b) => {
        const me = meOf(b);
        if (b.id === 'ch03_cart_and_fish' && !called && me.id === 'lucky' && cmdOk(b, 'bajonka')) {
          const fish = foes(b).find((c) => c.id === 'silverfish');
          if (fish) { called += 1; return callOn(fish.uid); }
        }
        return basePlan(b);
      };
      n = seen.length;
      p = await fight('cart', 'cleared_ch03_cart', 'F the cart, the second call');
      check('F the second call: two pages, and now Phoenix says it', called === 1 && p.snap.vars.bajonkaPages === 2 && p.snap.flags.bajonkaUsed === true && since(n, 'phoenix', 'My brain thinks we did not see that.') && since(n, 'lucky', 'Nobody did.'), { pages: p.snap.vars.bajonkaPages, log: p.snap.vars.bajonkaLog });
    });

    // ==== G: BAJONKA serves: the last one standing, the Card Catalog; and stacks a Silverfish the Catalog called ==
    await section('G served', async () => {
      // The last Late Fee standing is served, not stacked.
      let p = await setup('G the fees', { through: 'quiet', map: 'ch03_stacks', x: 10, y: 14, facing: 'up', level: 11, flags: { bajonkaTaught: true, bajonkaUsed: true, cleared_ch03_silverfish: true } });
      let called = false;
      planFn = (b) => {
        if (b.id !== 'ch03_late_fees') return basePlan(b);
        const me = meOf(b);
        const fees = foes(b);
        if (called) return basePlan(b);
        if (me.id === 'lucky') return fees.length === 1 && cmdOk(b, 'bajonka') ? ((called = true), callOn(fees[0].uid)) : { cmd: 'tune' };
        if (fees.length === 1) return { cmd: 'tune' };
        const focus = fees.slice().sort((x, y) => x.hp - y.hp || (x.uid < y.uid ? -1 : 1))[0];
        return hush(b, { cmd: 'strum', target: focus.uid });
      };
      p = await fight('fee_1', 'cleared_ch03_late_fees', 'G the fees');
      let rec = await lastRec('ch03_late_fees');
      let baj = recEv(rec, 'bajonka')[0];
      check('G the last one standing is served: READING, and a star in the log', called && !!baj && baj.fate === 'serve' && /late_fee\*$/.test(p.snap.vars.bajonkaLog || '') && recHas(rec, 'Late Fee has been served. It reads.'), { baj, log: p.snap.vars.bajonkaLog });
      check('G she asks nothing of a Late Fee', !!baj && !baj.question, baj);

      // The Card Catalog (64 px) is served on the first window.
      p = await setup('G the catalog', { through: 'stacks', map: 'ch03_stacks', x: 34, y: 6, facing: 'up', level: 11, flags: { bajonkaPageDue: false } });
      called = false;
      planFn = (b) => {
        const cat = foes(b).find((c) => c.id === 'card_catalog');
        if (b.id === 'ch03_card_catalog' && !called && meOf(b).id === 'lucky' && cat && cmdOk(b, 'bajonka')) { called = true; return callOn(cat.uid); }
        return basePlan(b);
      };
      let n = seen.length;
      p = await fight('card_catalog', 'cleared_ch03_card_catalog', 'G the catalog, served');
      rec = await lastRec('ch03_card_catalog');
      baj = recEv(rec, 'bajonka')[0];
      check('G the Card Catalog is served: it files the contract', !!baj && baj.fate === 'serve' && /card_catalog\*$/.test(p.snap.vars.bajonkaLog || '') && recHas(rec, 'It files the contract. Under something else.'), { baj, log: p.snap.vars.bajonkaLog });
      check('G the catalog falls: one drawer stays open, a zine', p.snap.flags.cleared_ch03_card_catalog === true && since(n, 'narrator', 'SEE ALSO: ZINES.') && has(p.snap, 'zine'), p.snap.inventory.map((e) => e.id));

      // A Silverfish the catalog called is stacked.
      let gaveUp = false;
      p = await setup('G the catalog again', { through: 'stacks', map: 'ch03_stacks', x: 34, y: 6, facing: 'up', level: 11, flags: { bajonkaPageDue: false } });
      called = false;
      planFn = (b) => {
        if (b.id !== 'ch03_card_catalog' || called) return basePlan(b);
        const fish = foes(b).find((c) => c.id === 'silverfish');
        if (meOf(b).id === 'lucky' && fish && cmdOk(b, 'bajonka')) { called = true; return callOn(fish.uid); }
        if (b.round > 8) { if (!gaveUp) { gaveUp = true; notes.push('G the catalog called no Silverfish in eight rounds; the band plays it out'); } return basePlan(b); }
        return { cmd: 'tune' };
      };
      p = await fight('card_catalog', 'cleared_ch03_card_catalog', 'G the catalog, its Silverfish');
      rec = await lastRec('ch03_card_catalog');
      baj = recEv(rec, 'bajonka')[0];
      check('G SEE ALSO: a Silverfish, and that one is stacked', called && !!baj && baj.fate === 'stack' && /(^|,)silverfish$/.test(p.snap.vars.bajonkaLog || '') && recHas(rec, 'A drawer opens. SEE ALSO:'), { baj, log: p.snap.vars.bajonkaLog });
    });

    // ==== H: the gates: every way out while Alibi stands by his case, and the stacks after Rat Fight =============
    await section('H the gates', async () => {
      let p = await setup('H', { through: 'alibi', map: 'ch03_library', x: 20, y: 18, flags: { metAlibi: false } });
      check('H Alibi stands by his case', !!ent(p, 'alibi') && !!ent(p, 'alibi_case'), p.entities.map((e) => e.id));
      for (const [label, tx, ty] of [['south', 18, 23], ['west', 0, 11], ['east', 35, 11]]) {
        const n = seen.length;
        p = await goTo(tx, ty, `H the ${label} way`, { until: () => seen.length > n });
        p = await driveIdle(`H turned back ${label}`);
        check(`H the ${label} way: "Not yet. That's Steven Alibi." and the band stays in the hall`, since(n, 'lucky', "Not yet. That's Steven Alibi.") && p.snap.map === 'ch03_library' && !isAt(p, tx, ty), pos(p));
      }
      p = await setup('H after Alibi', { through: 'merch', map: 'ch03_library', x: 3, y: 10 });
      let n = seen.length;
      p = await goTo(0, 10, 'H the stacks after Rat Fight', { until: () => seen.length > n });
      p = await driveIdle('H turned back west');
      check('H the stacks after Rat Fight: "After the set."', since(n, 'lucky', 'After the set.') && p.snap.map === 'ch03_library' && !isAt(p, 0, 10), pos(p));
      n = seen.length;
      p = await interact(4, 2, 'H the staff door after Rat Fight');
      check('H and the staff door says the same', since(n, 'lucky', 'After the set.') && p.snap.map === 'ch03_library', pos(p));
      p = await thereAndBack('H the dock is still open', [17, 27], 'ch03_dock', [11, 4]);
    });

    // ==== I: the Heirloom Tomato fought before TALK (served, and beaten), and talked down after it ===============
    await section('I the tomato', async () => {
      let p = await setup('I before TALK', { through: 'stacks', map: 'ch03_stacks', x: 26, y: 11, facing: 'up', level: 11, flags: { bajonkaPageDue: false } });
      let called = false;
      const w0 = windows.length;
      planFn = (b) => {
        const t = foes(b).find((c) => c.id === 'heirloom_tomato');
        if (b.id === 'ch03_tomato' && !called && meOf(b).id === 'lucky' && t && cmdOk(b, 'bajonka')) { called = true; return callOn(t.uid); }
        return basePlan(b);
      };
      p = await fight('tomato', 'cleared_ch03_tomato', 'I the tomato, before TALK');
      const mine = windows.slice(w0).filter((w) => w.id === 'ch03_tomato');
      check('I before TALK: nobody has TALK in the fight', mine.length > 0 && mine.every((w) => !cmdOf(w, 'talk') || cmdOf(w, 'talk').disabled), mine.filter((w) => cmdOf(w, 'talk')).slice(0, 2));
      const rec = await lastRec('ch03_tomato');
      const baj = recEv(rec, 'bajonka')[0];
      check('I the Tomato is served: "Does it have papers?" and it compares them', !!baj && baj.fate === 'serve' && baj.question === 'Is that a dog? Does it have papers?' && recHas(rec, 'It has papers of its own. It compares them.'), baj);
      check('I and beaten', p.snap.flags.cleared_ch03_tomato === true && !p.snap.flags.ch03_tomatoTalked && !ent(p, 'tomato'), p.snap.flags.cleared_ch03_tomato);

      p = await setup('I with TALK', { through: 'finalized', map: 'ch03_stacks', x: 26, y: 11, facing: 'up', level: 12 });
      await ev(() => { window.__slime.talk = 'fit'; });
      planFn = (b) => {
        const t = foes(b).find((c) => c.id === 'heirloom_tomato');
        if (meOf(b).id === 'diego' && t && cmdOk(b, 'talk')) return { cmd: 'talk', target: t.uid };
        return { cmd: 'tune' };
      };
      const n = seen.length;
      p = await fight('tomato', 'cleared_ch03_tomato', 'I the tomato, talked down');
      const rec2 = await lastRec('ch03_tomato');
      check('I with TALK: Diego talks the Tomato down, and it rolls home', p.snap.flags.ch03_tomatoTalked === true && !ent(p, 'tomato') && recHas(rec2, 'The tomato rolls home.'), { talked: p.snap.flags.ch03_tomatoTalked, said: seen.slice(n).filter((l) => l.who === 'diego').map((l) => l.text).slice(0, 4) });
    });

    // ==== J1: the stage steps refused; THE SET with a page due: the autosave leaves it due ======================
    await section('J1 the set, a page due', async () => {
      let p = await setup('J1', { through: 'merch', map: 'ch03_library', x: 20, y: 16, flags: { bajonkaPageDue: true } });
      choice.set = 'Not yet';
      let n = seen.length;
      p = await goTo(17, 6, 'J1 the stage steps, not yet', { until: () => seen.length > n });
      p = await driveIdle('J1 not yet');
      check('J1 [Not yet]: the band steps back off the stage steps', since(n, 'narrator', 'The stage. Start the set?') && !p.snap.flags.ch03_setPlayed && p.snap.map === 'ch03_library' && !isAt(p, 17, 6), pos(p));
      choice.set = 'Start the set';
      let atWindow = null;
      d.onBattleMenu = async (q) => {
        if (atWindow || !luckyWindow(q, 'ch03_tantrum')) return;
        atWindow = { last: q.snap.vars.lastAutosave, due: q.snap.flags.bajonkaPageDue, dog: q.battle.commands.find((c) => c.id === 'bajonka') || null, saved: await ev(() => JSON.parse(localStorage.getItem('smfos.save.1')).flags.bajonkaPageDue) };
      };
      p = await goTo(17, 7, 'J1 below the stage steps');
      await press('up');
      p = await drive('J1 THE SET', (x) => idleOnMap(x) && x.snap.flags.ch03_setPlayed === true, { timeout: 240_000 });
      d.onBattleMenu = null;
      check('J1 the autosave before the set leaves the page due', !!atWindow && atWindow.last === 'ch03_library' && atWindow.due === true && atWindow.saved === true, atWindow);
      const dog = atWindow && atWindow.dog;
      check('J1 and in the set the legend is gray with its reason', !!dog && dog.disabled && dog.reason === 'There is a page to initial.', dog);
    });

    // ==== J2: THE SET off the crash, with a wipe, with Lucky out of AMP, and the wasted call; on to FINALIZED ======
    await section('J2 the set, wrong', async () => {
      let p = await setup('J2', { through: 'merch', map: 'ch03_library', x: 20, y: 16, hpOf: { lucky: 1, phoenix: 0, diego: 0, warner: 0 }, ampOf: { lucky: 0 } });
      // Fixed dice: the Reading Room turns a page on Lucky in round two, and the band is down.
      await ev(() => { window.__slime.beat = 'off'; window.__slime.seed = 3; });
      await clearRec();
      const bank0 = p.snap.vars.crowdBank;
      const noise0 = p.snap.vars.noise || 0;
      let called = false;
      planFn = (b) => {
        const room = foes(b).find((c) => c.id === 'reading_room');
        if (b.id === 'ch03_tantrum' && !called && meOf(b).id === 'lucky' && room && cmdOk(b, 'bajonka')) { called = true; return callOn(room.uid); }
        return basePlan(b);
      };
      const n = seen.length;
      p = await goTo(17, 7, 'J2 below the stage steps');
      await press('up');
      let noiseAfterSet;
      const afterSet = (x) => {
        if (noiseAfterSet === undefined && x.scene === 'Explore' && x.snap.flags.ch03_setPlayed === true) noiseAfterSet = x.snap.vars.noise || 0;
        return idleOnMap(x) && x.snap.flags.evictionFinalized === true;
      };
      p = await drive('J2 the set → the verdict → the argument → the Tuber → rock bottom', afterSet, { timeout: 400_000 });
      const rec = await lastRec('ch03_tantrum');
      check('J2 the set opens with Lucky out of AMP: nothing left but volume', recHas(rec, 'Lucky has nothing left but volume.'), recTexts(rec).slice(0, 12));
      check('J2 the wipe: the room waits, everybody gets back up, and no game over', recHas(rec, 'The room waits. Everybody gets back up.') && p.snap.flags.ch03_setPlayed === true, { said: recTexts(rec).filter((t) => /room|back up/.test(t)), party: rec && rec.party, ev: rec ? rec.ev.filter((e) => ['damage', 'ko', 'miss', 'action', 'status', 'heal', 'revive'].includes(e.type)).slice(0, 30) : null });
      const baj = recEv(rec, 'bajonka')[0];
      check('J2 the wasted call: the Reading Room is served (it was reading anyway), and Alibi writes it down', called && !!baj && baj.fate === 'serve' && baj.small === true && recHas(rec, 'Alibi watches the lights come back on. He writes something down.') && /reading_room\*$/.test(p.snap.vars.bajonkaLog || ''), { baj, log: p.snap.vars.bajonkaLog });
      check('J2 off the crash: Alibi\'s notes pile up, to thirteen at most', p.snap.vars.alibiNotes >= 3 && p.snap.vars.alibiNotes <= 13 && recEv(rec, 'stage').filter((e) => e.fx === 'note').length === p.snap.vars.alibiNotes, { notes: p.snap.vars.alibiNotes, drawn: recEv(rec, 'stage').filter((e) => e.fx === 'note').length });
      check('J2 nothing landed on the crash: the room gives the floor, 20', p.snap.vars.crowdBank - bank0 === 20, { before: bank0, after: p.snap.vars.crowdBank });
      check('J2 the set lights no letters until the slip tears off', !!rec && rec.stage && recEv(rec, 'noise').every((e) => e.source === 'finale' || !(e.delta > 0)), recEv(rec, 'noise').slice(0, 6));
      check('J2 and the field\'s word is where the band left it', noiseAfterSet === noise0, { before: noise0, after: noiseAfterSet });
      check('J2 the verdict, the Tuber, WHACK, FINALIZED', since(n, 'lucky', '...thanks.') && p.snap.flags.tuberDone === true && p.deadline === 'EVICTION: FINALIZED', { deadline: p.deadline });
      const tub = windows.filter((w) => w.id === 'ch03_great_tuber');
      check('J2 no legend at the Great Tuber: Diego alone, and no BAJONKA on any window', tub.length > 0 && tub.every((w) => w.who === 'diego' && !cmdOf(w, 'bajonka')), tub.slice(0, 2).map((w) => ({ who: w.who, cmds: w.commands.map((c) => c.id) })));
    });

    // ==== M: the Great Tuber lost on hits and retried from its autosave; the mark, Diego's kit, the sticker =========
    await section('M the Great Tuber', async () => {
      planFn = (b) => {
        const t = b.enemies.find((c) => c.id === 'great_tuber');
        return t ? { cmd: 'strum', target: t.uid } : basePlan(b);
      };
      let p = await setup('M', { through: 'set', map: 'ch03_ya', x: 4, y: 6, facing: 'down', flags: { ch03_tuberStarted: true }, nodes: { diego: ['raw_potato'] }, save: true, idle: false });
      await clearRec();
      p = await drive('M hit until it fills Young Adult', (x) => x.scene === 'GameOver', { allowGameOver: true, predFirst: true, timeout: 150_000 });
      let rec = await lastRec('ch03_great_tuber');
      const hits = recTexts(rec).filter((t) => t === 'It internalizes that.').length;
      check('M hitting it: it internalizes every hit, grows, and fills Young Adult', p.scene === 'GameOver' && hits >= 4 && recHas(rec, 'The Great Tuber spirals. It fills Young Adult.'), { hits, texts: recTexts(rec).slice(-6) });
      check('M a Shush inside it: she means it, and it climbs', recEv(rec, 'shush').length >= 1 && recHas(rec, 'It thinks she means it.'), recEv(rec, 'shush'));

      // CONTINUE: the autosave, the retry, and a reader this time.
      let dt = 0;
      const marks = [];
      d.onBattleMenu = async (q) => {
        const me = q.battle.party.find((c) => c.uid === q.battle.actor) || {};
        if (q.battle.id !== 'ch03_great_tuber' || me.id !== 'diego') return;
        dt += 1;
        const read = await ev(() => {
          const m = window.__slime.battle.model;
          const dg = m.party().find((c) => c.id === 'diego');
          const t = m.enemies().find((c) => c.id === 'great_tuber');
          return { menu: m.talkMenu(dg.uid, t.uid).map((e) => ({ id: e.id, mark: !!e.mark, fit: !!e.fit })), bar: t.bar.value, misses: t.talk.misses };
        });
        marks.push({ turn: dt, ...read });
        await ev((v) => { window.__slime.talk = v; }, dt <= 2 ? 'miss' : 'fit');
      };
      planFn = (b) => {
        const t = b.enemies.find((c) => c.id === 'great_tuber');
        if (!t || meOf(b).id !== 'diego') return basePlan(b);
        if (dt === 4 && b.riffs.some((r) => r.id === 'hold_space' && !r.disabled)) return { cmd: 'riff', entry: 'hold_space', target: t.uid };
        if (dt === 5 && b.riffs.some((r) => r.id === 'positive_vibration' && !r.disabled)) return { cmd: 'riff', entry: 'positive_vibration', target: t.uid };
        if (dt === 6 && b.riffs.some((r) => r.id === 'raw_potato' && !r.disabled)) return { cmd: 'riff', entry: 'raw_potato', target: 'diego' };
        return { cmd: 'talk', target: t.uid };
      };
      const n = seen.length;
      await clearRec();
      p = await drive('M game over → CONTINUE → the retry → won', (x) => idleOnMap(x) && x.snap.flags.evictionFinalized === true, { allowGameOver: true, timeout: 300_000 });
      d.onBattleMenu = null;
      rec = await lastRec('ch03_great_tuber');
      check('M CONTINUE: the autosave in Young Adult, and the merch agrees with itself again', since(n, 'narrator', 'The merch agrees with itself. Again.') && p.snap.flags.tuberDone === true, seen.slice(n).map((l) => l.text).slice(0, 6));
      const third = marks.find((m) => m.turn === 3);
      // (A finishing handle is always marked, and carries `fit`; a handle the mercy marks does not.)
      const mercy = (m) => m.menu.filter((e) => e.mark && !e.fit);
      check('M two misses in a row and the handle that fits is marked', !!third && third.misses >= 2 && mercy(third).length === 1 && marks.filter((m) => m.turn <= 2).every((m) => mercy(m).length === 0), marks.slice(0, 4));
      check('M every miss has an answer', recEv(rec, 'talk').filter((e) => e.fit === false).length >= 2 && recEv(rec, 'bubble').filter((e) => e.answer).length >= 2, recEv(rec, 'bubble').slice(0, 4));
      check('M Hold Space on it: it stops climbing', recHas(rec, 'It has room to feel things now. It stops climbing.'), recTexts(rec).slice(0, 20));
      check('M a raw potato in front of it', recHas(rec, 'Diego eats a raw potato in front of the Great Tuber. It has never felt so chosen.'), null);
      check('M Positive Vibration on it takes a little off', battleLog.some((b) => b.id === 'ch03_great_tuber' && b.entry === 'positive_vibration'), battleLog.filter((b) => b.id === 'ch03_great_tuber').slice(-8));
      check('M never hit (the first STRUM was habit): the sticker is out', p.snap.flags.ch03_tuberFlawless === true && !!ent(p, 'sticker'), { flawless: p.snap.flags.ch03_tuberFlawless });
      const k = seen.length;
      p = await interact(9, 11, 'M the sticker');
      check('M WE ARE ALL SLIME', has(p.snap, 'sticker_slime') && since(k, 'narrator', 'WE ARE ALL SLIME.') && !ent(p, 'sticker'), p.snap.inventory.map((e) => e.id));
    });

    // ==== K: the clock spun down with time left and the number typed; the clock already out and no number ========
    await section('K the clock and the number', async () => {
      let hitOnce = false;
      planFn = (b) => {
        const t = b.enemies.find((c) => c.id === 'great_tuber');
        if (t && meOf(b).id === 'diego' && !hitOnce) { hitOnce = true; return { cmd: 'strum', target: t.uid }; }
        return basePlan(b);
      };
      let p = await setup('K time left', { through: 'set', map: 'ch03_ya', x: 4, y: 6, facing: 'down', flags: { ch03_tuberStarted: true }, vars: { deadlineLeft: 400 }, idle: false });
      await clearRec();
      let c0 = cards.length;
      p = await drive('K the Tuber → rock bottom', (x) => idleOnMap(x) && x.snap.flags.evictionFinalized === true, { timeout: 240_000 });
      let tags = await tagLog();
      const fin = tags.lastIndexOf('EVICTION: FINALIZED');
      const before = tags.slice(0, fin).filter((t) => clock(t) !== null);
      let jumps = 0;
      for (let i = 1; i < before.length; i++) if (clock(before[i - 1]) - clock(before[i]) > 2) jumps += 1;
      check('K with time left, the clock spins down to 0:00 before it says FINALIZED', fin > 0 && before.length > 0 && before[before.length - 1] === 'EVICTION: 0:00' && jumps >= 5, { jumps, tail: before.slice(-12) });
      check('K the number is typed into the rent portal', insertHas(c0, `AMOUNT: ${p.snap.vars.bestSwing}`) && insertHas(c0, 'NOT A CURRENCY'), cards.slice(c0).filter((c) => c.type === 'insert'));
      check('K hit once on purpose: no sticker', p.snap.flags.ch03_tuberFlawless !== true && !ent(p, 'sticker'), { flawless: p.snap.flags.ch03_tuberFlawless });

      planFn = basePlan;
      p = await setup('K out of time', { through: 'set', map: 'ch03_ya', x: 4, y: 6, facing: 'down', flags: { ch03_tuberStarted: true }, vars: { deadlineLeft: 0, deadlineOut: true }, take: ['damage_number'], idle: false });
      await clearRec();
      c0 = cards.length;
      const n = seen.length;
      p = await drive('K the Tuber → rock bottom, out of time', (x) => idleOnMap(x) && x.snap.flags.evictionFinalized === true, { timeout: 240_000 });
      tags = await tagLog();
      const clocks = tags.filter((t) => clock(t) !== null);
      check('K at 0:00 already: nothing moves, and then FINALIZED', clocks.length > 0 && clocks.every((t) => t === 'EVICTION: 0:00') && tags[tags.length - 1] === 'EVICTION: FINALIZED', [...new Set(tags)]);
      check('K without the number, there is no rent portal', !insertHas(c0, 'RENT') && !since(n, 'narrator', 'Lucky types a number') && insertHas(c0, 'FINALIZED'), cards.slice(c0).filter((c) => c.type === 'insert'));
    });

    // ==== N: the stage edge refused with potatoes on the floor; sitting down with twelve; only [Sign it] ===========
    await section('N the stage edge', async () => {
      let p = await setup('N', { through: 'finalized', map: 'ch03_library', x: 20, y: 16, vars: { ch03_potatoes: 5 } });
      let n = seen.length;
      p = await interact(14, 6, 'N the stage edge, five potatoes');
      check('N with potatoes on the floor: "Pack it up first."', since(n, 'lucky', 'Pack it up first.') && !since(n, 'narrator', 'The edge of the stage. Sit down?'), seen.slice(n).map((l) => l.text));
      p = await setup('N twelve, one short', { through: 'packed', map: 'ch03_library', x: 20, y: 16, vars: { ch03_potatoes: 12 } });
      n = seen.length;
      p = await interact(14, 6, 'N the stage edge, the little guy found and one potato out');
      check('N twelve with the little guy found is one short: "Pack it up first."', since(n, 'lucky', 'Pack it up first.') && !since(n, 'narrator', 'The edge of the stage. Sit down?'), seen.slice(n).map((l) => l.text));
      p = await setup('N twelve', { through: 'finalized', map: 'ch03_library', x: 20, y: 16, vars: { ch03_potatoes: 12 }, flags: { ch03_packed: true } });
      n = seen.length;
      choice.sit = 'Not yet';
      p = await interact(14, 6, 'N the stage edge, not yet');
      check('N twelve and the little guy not found: the edge asks, and [Not yet] waits', since(n, 'narrator', 'The edge of the stage. Sit down?') && !p.snap.flags.ch03_signedBlind, seen.slice(n).map((l) => l.text));
      // [Slap it] and [Read it] are on the clipboard, gray. Ask for each: the cursor cannot land, and Lucky signs.
      const askFor = async (label, potatoes, extra, row, dust) => {
        p = await setup(`N ${label}`, extra);
        choice.sit = 'Sit down';
        n = seen.length;
        const m0 = d.menus.length;
        const k0 = notes.length;
        uiPlan.push({ match: (l) => l[0] === 'Sign it', pick: row });
        p = await interact(14, 6, `N sit down with ${potatoes}`);
        p = await driveIdle(`N signed, ${label}`);
        check(`N with ${potatoes}, Diego ${dust ? 'sits down last, with dust on his knees' : 'is already sitting'}`, since(n, 'narrator', 'Diego sits down last. There is dust on his knees.') === dust && since(n, 'phoenix', 'durable cardboard box'), seen.slice(n).map((l) => l.text).slice(0, 6));
        const sign = d.menus.slice(m0).find((m) => m.labels[0] === 'Sign it');
        check(`N asked for [${sign ? sign.labels[row] : '?'}]: it is there and gray, and Lucky signs anyway`, !!sign && sign.labels.join() === 'Sign it,Slap it,Read it' && sign.pick === row && notes.slice(k0).some((t) => t.startsWith(`could not reach menu row ${row}`)) && p.snap.flags.ch03_signedBlind === true && has(p.snap, 'contractor_waiver') && has(p.snap, 'the_briefcase') && since(n, 'lucky', "Fine. Where's the mansion?"), { sign, notes: notes.slice(k0) });
      };
      await askFor('twelve', 12, { through: 'finalized', map: 'ch03_library', x: 20, y: 16, vars: { ch03_potatoes: 12 }, flags: { ch03_packed: true } }, 1, true);
      await askFor('thirteen', 13, { through: 'packed', map: 'ch03_library', x: 20, y: 16 }, 2, false);
    });

    // ==== O: the midpoint save loaded cold =======================================================================
    await section('O the midpoint, cold', async () => {
      await ev((save) => { for (const k of [2, 3]) localStorage.removeItem(`smfos.save.${k}`); localStorage.setItem('smfos.save.1', JSON.stringify(save)); }, END);
      await d.boot();
      await installRecorder();
      const c0 = cards.length;
      let p = await drive('O CONTINUE → the van', (x) => x.scene === 'Explore' && x.snap.map === 'ch03_van' && !!x.player, { predFirst: true, timeout: 60_000 });
      check('O CONTINUE: chapter 3, in the van, the band of three, EVICTION: FINALIZED', p.snap.chapter === 3 && party(p.snap) === 'lucky,phoenix,diego' && p.snap.flags.ch03_midpoint === true && p.snap.vars.deadlineValue === 'FINALIZED', { chapter: p.snap.chapter, party: party(p.snap) });
      check('O the van after Warner: no stick bag, no sack', !ent(p, 'stick_bag') && !ent(p, 'sack') && !ent(p, 'bajonka'), p.entities.map((e) => e.id));
      p = await drive('O the second half: the yachts', (x) => x.snap.flags.ch03_secondHalf === true && x.snap.map === 'ch03_approach', { predFirst: true, timeout: 60_000 });
      check('O the midpoint save runs on into the mansion (CS3-21), and part one\'s ending is gone', p.snap.flags.ch03_secondHalf === true && !cards.slice(c0).some((c) => c.type === 'caption' && c.text === 'TO BE CONTINUED'), cards.slice(c0));
      p = await drive('O the turtlenecks -> Sticky', (x) => idleOnMap(x) && x.snap.map === 'ch03_van' && x.snap.flags.stickyJoined === true, { timeout: 120_000 });
      check('O control in the van, the band of four', party(p.snap) === 'lucky,phoenix,diego,sticky' && !!ent(p, 'bajonka_amp') && !ent(p, 'tarp'), { party: party(p.snap), ents: p.entities.map((e) => e.id) });
      const kept = await ev(() => JSON.parse(localStorage.getItem('smfos.save.1')));
      check('O the save is untouched', kept.flags.ch03_midpoint === true && !kept.flags.ch03_secondHalf && kept.map === 'ch03_van' && kept.vars.saveCount === END.vars.saveCount, { map: kept.map, saves: kept.vars.saveCount });
    });

    // ==== P: everywhere: everything that talks, every map edge, every way out both ways ==========================
    await section('P everywhere', async () => {
      avoiding = true;
      // The van, before the title.
      let p = await setup('P the van', { through: 'van', map: 'ch03_van', x: 6, y: 7, facing: 'down' });
      p = await sweep('P the van', { skip: ['side_door'] });
      await edges('P the van');
      let n = seen.length;
      p = await interact(6, 8, 'P the side door');
      p = await driveIdle('P the dock, the first time');
      check('P the side door: the dock, and the title card', p.snap.map === 'ch03_dock' && p.snap.flags.ch03_titleSeen === true, pos(p));
      p = await interact(1, 7, 'P the van from the dock');
      check('P and the van takes the band back in', p.snap.map === 'ch03_van', pos(p));
      // The dock.
      p = await setup('P the dock', { through: 'dock', map: 'ch03_dock', x: 6, y: 8, facing: 'right' });
      p = await sweep('P the dock', { skip: ['van'] });
      await edges('P the dock');
      p = await thereAndBack('P the dock and the hall', [11, 4], 'ch03_library', [17, 27]);
      check('P the first time in the hall: old paper', seen.some((l) => l.who === 'lucky' && l.text.includes('The acoustics smell like old paper.')), null);
      // The hall, before the table.
      p = await setup('P the hall', { through: 'stacks', map: 'ch03_library', x: 17, y: 20, flags: { cleared_ch03_card_catalog: true, cleared_ch03_tomato: true } });
      p = await sweep('P the hall', { skip: ['staff_door'] });
      await edges('P the hall');
      n = seen.length;
      p = await interact(4, 2, 'P the staff door, locked');
      check('P the staff door is locked from the hall until the annex opens it', since(n, 'narrator', 'STAFF ONLY. Locked from this side.') && p.snap.map === 'ch03_library', pos(p));
      p = await thereAndBack('P the hall and the stacks', [0, 10], 'ch03_stacks', [39, 20]);
      // The stacks.
      p = await setup('P the stacks', { through: 'stacks', map: 'ch03_stacks', x: 30, y: 20, flags: { cleared_ch03_card_catalog: true, cleared_ch03_tomato: true } });
      p = await sweep('P the stacks');
      await edges('P the stacks');
      p = await thereAndBack('P the stacks and the annex', [3, 1], 'ch03_annex', [9, 13]);
      // The annex, and its staff door both ways.
      p = await setup('P the annex', { through: 'annex', map: 'ch03_annex', x: 9, y: 10, facing: 'up' });
      p = await sweep('P the annex');
      await edges('P the annex');
      p = await goTo(16, 13, 'P the staff door out', { until: (q) => q.snap.map !== 'ch03_annex' });
      p = await driveIdle('P out the staff door');
      check('P the annex\'s staff door lets out in the hall', p.snap.map === 'ch03_library' && isAt(p, 4, 3), pos(p));
      p = await interact(4, 2, 'P the staff door back');
      check('P and from the hall it opens back into the annex', p.snap.map === 'ch03_annex', pos(p));
      // Young Adult, with the table up.
      p = await setup('P Young Adult', { through: 'merch', map: 'ch03_ya', x: 2, y: 9, facing: 'right' });
      p = await sweep('P Young Adult');
      await edges('P Young Adult');
      p = await thereAndBack('P Young Adult and the hall', [0, 6], 'ch03_library', [35, 10]);
      // The hall during the show (Alibi met, the set not played).
      p = await setup('P the hall, the show', { through: 'merch', map: 'ch03_library', x: 20, y: 18 });
      choice.set = 'Not yet';
      p = await sweep('P the hall, the show', { skip: ['mic', 'monitor_l', 'monitor_r'] });
      // The hall and Young Adult after the incident.
      p = await setup('P the hall, after', { through: 'packed', map: 'ch03_library', x: 20, y: 18 });
      p = await sweep('P the hall, after', { skip: ['staff_door'] });
      p = await setup('P Young Adult, after', { through: 'packed', map: 'ch03_ya', x: 2, y: 9, facing: 'right' });
      p = await sweep('P Young Adult, after');
      // The dock after Warner's shuttle.
      p = await setup('P the dock, after', { through: 'dock2', map: 'ch03_dock', x: 6, y: 8, facing: 'right' });
      p = await sweep('P the dock, after');
      check('P the van on the dock asks first, and [Not yet] stays', d.menus.some((m) => m.labels[0] === 'Get in' && m.pick === 1) && p.snap.map === 'ch03_dock', pos(p));
      avoiding = false;
      await ev(() => { window.__pathAvoid = null; });
      const words = seen.filter((l) => /\bjar\b/i.test(l.text));
      check('P nobody says the word', words.length === 0, words);
    });
  } catch (err) {
    failures.push(err instanceof GameOverSignal ? `game over: ${err.where}` : `threw: ${err && err.stack ? err.stack : err}`);
  } finally {
    report.consoleErrors = game.consoleMessages.filter((m) => m.type === 'error').map((m) => m.text);
    for (const e of report.consoleErrors) failures.push(`console.error: ${e}`);
    for (const f of game.failures) failures.push(f);
    try { const errs = await page.evaluate(() => window.__slime.lastErrors); if (Array.isArray(errs) && errs.length) failures.push(`__slime.lastErrors: ${JSON.stringify(errs).slice(0, 600)}`); } catch { /* the page may be gone */ }
    report.checks = checks.length;
    report.ok = failures.length === 0;
    report.durationMs = Date.now() - startedAt;
    await game.close();
  }
  process.stdout.write(`${JSON.stringify(report)}\n`);
  process.exit(report.ok ? 0 : 1);
}

main().catch((err) => { process.stdout.write(`${JSON.stringify({ test: 'chapter3_wrong', ok: false, failures: [`fatal: ${err && err.stack ? err.stack : err}`] })}\n`); process.exit(1); });
