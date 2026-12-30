#!/usr/bin/env node
// Chapter 2, the wrong-path twin of tests/chapter2.mjs (docs/chapters/CH02_DESIGN.md "Tests"): every branch, loss,
// refusal and edge the honest playthrough does not take. All three morning-after lines. The toll paid with $0 and
// with $6, refused, clipped and won, clipped and lost. Parking clean, bumped and handed to Bajonka. The optional
// fights refused and fought. The set and the whole boss off the crash. The boss lost and retried from its autosave,
// and the line a band says after it breaks up. [Read it], which cannot be chosen. A stinger with less than $4.
// One timed riff judged on the real clock, on the crash and off it. PRACTICE with nothing to spend. Long Leg, which
// keeps the turn. Every NPC and every object in the states a player can find them in, and every map edge.
//
// Unlike the honest run this suite is allowed to arrange things: each section starts from the Chapter 2 start
// fixture with the flags of the real end-of-chapter save (tests/fixtures/ch03_start.json) up to the place it
// needs, then warps there. Inside a section every step is still a key press.
//
//   node tests/chapter2_wrong.mjs               (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, openGame, makeDriver, ch2Plan, idleOnMap, menu, has, qty, party, member, ent, levelsOf, sleep, GameOverSignal } from './lib/harness.mjs';

const START = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch02_start.json'), 'utf8'));
const END = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch03_start.json'), 'utf8'));
const XP_TABLE = JSON.parse(readFileSync(path.join(ROOT, 'src', 'data', 'characters.json'), 'utf8')).xpTable;

// Where in the chapter a flag is set. A section asks for "everything up to and including the trench".
const PLACES = ['apartment', 'curb', 'van', 'lanes', 'descent', 'trench', 'ramp', 'barn', 'breach', 'dock', 'orbit'];
const NAMED = {
  ch2Started: 'apartment', diegoJoined: 'apartment', warnerJoined: 'apartment', ch02_tupperwareTaken: 'apartment',
  vanBoarded: 'curb', nameSaid: 'lanes', tollWarned: 'lanes', tollPaid: 'lanes', tollClipped: 'lanes',
  parked: 'descent', bajonkaParked: 'descent', landed: 'descent',
  melting: 'trench', beatTaught: 'trench', stingNoted: 'trench', rampSeen: 'ramp', practiceSeen: 'ramp', promoterMet: 'ramp',
  loadedIn: 'barn', sawKhakis: 'barn', onStageBelt: 'barn', setPlayed: 'barn', breachStarted: 'barn', guitarSwing: 'barn',
  sawCropRotation: 'barn', boughtAtSwap: 'barn', ch02_stickerGiven: 'barn', riotWon: 'breach', dogAsked: 'breach', bajonkaSummon: 'breach',
  gait_diego: 'breach', gait_warner: 'breach', clipboardDown: 'dock', clipboardSlapped: 'dock',
  evictionWarned: 'orbit', ch2Complete: 'orbit',
};
const MAP_PLACE = { ch02_curb: 'curb', ch02_van: 'van', ch02_lanes: 'lanes', ch02_descent: 'descent', ch02_trench: 'trench', ch02_ramp: 'ramp', ch02_barn: 'barn', ch02_barn_breach: 'breach', ch02_dock: 'dock' };
const placeOf = (flag) => {
  if (NAMED[flag]) return NAMED[flag];
  if (flag in START.flags) return 'ch1';
  let m = /^(?:visited|trig|looked)_(ch02_barn_breach|ch02_[a-z]+)/.exec(flag);
  if (m) return MAP_PLACE[m[1]] || null;
  if (/^(?:visited|trig|looked)_apartment/.test(flag)) return 'apartment';
  m = /^cleared_ch02_(\w+)$/.exec(flag);
  if (m) return ['welcome', 'gnats', 'seed_drills', 'thresher'].includes(m[1]) ? 'trench' : (m[1] === 'toll_booth' ? 'lanes' : 'ramp');
  return null;
};
/** The end-of-chapter flags as they stood when the band had finished `place`. */
function flagsThrough(place) {
  const limit = PLACES.indexOf(place);
  const out = { ...START.flags };
  for (const [k, v] of Object.entries(END.flags)) {
    const at = placeOf(k);
    if (at === 'ch1') continue;
    if (at !== null && PLACES.indexOf(at) <= limit) out[k] = v;
  }
  return out;
}

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const sections = [];
  const report = { test: 'chapter2_wrong', ok: false, checks: 0, failures, sections, durationMs: 0, notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter2_wrong' });
  const { log, page } = game;
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok });
    if (ok && process.env.CH2W_VERBOSE) log(`  ok ${name}`);
    if (!ok) { failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`); log(`FAIL ${name} ${detail !== undefined ? JSON.stringify(detail).slice(0, 600) : ''}`); }
  };
  const unknown = Object.keys(END.flags).filter((k) => placeOf(k) === null);
  check('every flag the real chapter sets has a place in this suite\'s table', unknown.length === 0, unknown);

  // What the driver answers when no plan covers a menu. Sections push one-shot plans for the branch they are on.
  const choice = { toll: 'Pay the toll', narrow: "Don't", fight: 'No', set: 'Start the set', van: 'Get in', learn: 'Not yet', save: 'DECLINE', shop: 'LEAVE', tab: 'Leave it', valet: 'Not yet' };
  const defaultPick = (labels, m) => {
    const l0 = labels[0] || '';
    if (/^PAGE 1 /.test(l0) && m) return m.selected; // CONTINUE's page list: the cursor starts on the newest page
    const at = (label) => Math.max(0, labels.indexOf(label));
    if (l0 === 'New Game') return labels.indexOf('Continue');
    if (/^INITIAL HERE/.test(l0) || labels.includes('DECLINE')) return choice.save === 'DECLINE' ? labels.indexOf('DECLINE') : labels.findIndex((l) => /^PAGE 1/.test(l));
    if (l0 === 'Pay the toll') return at(choice.toll);
    if (l0 === 'Clip it') return at(choice.narrow);
    if (l0 === 'Yes' && labels[1] === 'No') return at(choice.fight);
    if (l0 === 'Start the set') return at(choice.set);
    if (l0 === 'Get in') return at(choice.van);
    if (l0 === 'Slap it') return 0;
    if (l0.startsWith('Learn ')) return at(choice.learn);
    if (labels.includes('LEAVE')) return at(choice.shop);
    if (l0 === 'Let Bajonka park it') return 1;
    if (l0 === 'Tear a tab') return at(choice.tab);
    if (l0 === 'Park it') return at(choice.valet);
    if (l0 === 'Items') return 'cancel';
    if (/^x1\s/.test(l0)) return 0;                                   // how many: one
    if (labels.some((l) => /\$\d+\s*$/.test(l))) return 'cancel';     // a shelf, with nothing more to buy
    notes.push(`menu with no policy: ${JSON.stringify(labels)}; picked 0`);
    return 0;
  };
  let planFn = ch2Plan;
  const d = makeDriver(game, { defaultPick, makePlan: (b) => planFn(b), wants: [], notes });
  const { ev, press, drive, driveIdle, goTo, interact, fight, at, pos, seen, seenLine, cards, battleLog, uiPlan } = d;
  const since = (n, who, text) => seen.slice(n).some((l) => (!who || l.who === who) && l.text.includes(text));

  /**
   * Stand the band at a place: the Chapter 2 start save, the real flags through `through`, four in the band, a map
   * and a tile. Then every step is the player's.
   */
  const setup = async (label, { through, map, x, y, facing = 'down', level = 8, money = 14, flags = {}, vars = {}, four = true, give = [], equip = [], chops = 0, nodes = {}, hp = null, save = false }) => {
    uiPlan.length = 0;
    await ev(async (o) => {
      const s = window.__slime;
      s.autoAdvance(false);
      await s.loadSave(o.save);
      s.state.slot = 1; // these games are on page 1, the way a loaded one is
      const st = s.state;
      if (o.four) for (const id of ['diego', 'warner']) if (!st.party.has(id)) s.addParty(id);
      for (const m of st.party.members) {
        if (m.id !== 'warner') { m.level = o.level; m.xp = o.xp; }
        m.chops = o.chops; m.nodes = [...(o.nodes[m.id] || [])]; m.status = [];
      }
      st.party.healAll();
      if (o.hp !== null) for (const m of st.party.members) m.hp = Math.min(m.hp, o.hp);
      for (const [id, n] of o.give) st.inventory.add(id, n);
      for (const [who, id] of o.equip) st.party.equip(who, id);
      st.party.healAll();
      if (o.hp !== null) for (const m of st.party.members) m.hp = Math.min(m.hp, o.hp);
      const ex = s.explore();
      if (ex) { ex.refreshFollowers(); ex.refreshConditions(); }
      if (o.slot) st.save(1);
    }, {
      save: { ...START, chapter: 2, money, map, x, y, facing, flags: { ...flagsThrough(through), luckyRageLocked: false, ...flags }, vars: { ...START.vars, ...vars } },
      four, level, xp: XP_TABLE[level - 1], chops, nodes, hp, give, equip, slot: save,
    });
    return driveIdle(`${label}: setup`);
  };
  const section = async (name, fn) => {
    const t0 = Date.now();
    const before = failures.length;
    const made = checks.length;
    try { await fn(); } catch (err) {
      failures.push(`${name}: ${err instanceof GameOverSignal ? `game over: ${err.where}` : `threw: ${err && err.stack ? err.stack.split('\n').slice(0, 4).join(' | ') : err}`}`);
      try { await d.shot(`ch2w_fail_${name.replace(/\W+/g, '_')}`, { freeze: false }); } catch { /* the page may be gone */ }
    }
    sections.push({ name, ok: failures.length === before, checks: checks.length - made, ms: Date.now() - t0 });
    log(`${failures.length === before ? 'ok  ' : 'FAIL'} ${name} (${Date.now() - t0} ms)`);
  };
  /** Press confirm on everything on the map that has something to say, and make sure it says it. */
  const sweep = async (label, { skip = [], where = () => true } = {}) => {
    let p = await driveIdle(`${label}: sweep`);
    const map = p.snap.map;
    const things = p.entities.filter((e) => (e.type === 'npc' || e.type === 'object' || e.type === 'save') && (e.script || e.type === 'save') && !skip.includes(e.id) && where(e));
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
  /**
   * The edges of the map: from where the player stands, find a walkable tile on each side of the map that is not a
   * way out, walk to it, and walk at the edge. The band stays on the map, on that tile.
   */
  const edges = async (label) => {
    const info = await ev(() => {
      const ex = window.__slime.explore();
      const w = ex.built.width, h = ex.built.height;
      const solid = new Set();
      const ways = new Set();
      for (const e of ex.entities.values()) {
        if (e === ex.player) continue;
        const [fw, fh] = e.footprint || [1, 1];
        if (e.solid && e.type !== 'follower') for (let dx = 0; dx < fw; dx++) for (let dy = 0; dy < fh; dy++) solid.add(`${e.tileX + dx},${e.tileY - dy}`);
      }
      for (const z of ex.zones || []) for (let dx = 0; dx < (z.w || 1); dx++) for (let dy = 0; dy < (z.h || 1); dy++) ways.add(`${z.x + dx},${z.y + dy}`);
      const blocked = (x, y) => x < 0 || y < 0 || x >= w || y >= h || ex.built.solid[y * w + x] || solid.has(`${x},${y}`);
      const start = [ex.player.tileX, ex.player.tileY];
      const seenT = new Set([start.join()]);
      const q = [start];
      const side = { up: null, down: null, left: null, right: null };
      let reached = 0;
      while (q.length) {
        const [x, y] = q.shift();
        if (ways.has(`${x},${y}`)) { reached += 1; continue; } // a way out is where the walk ends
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
      return { map: ex.mapId || window.__slime.state.map, reach: seenT.size, ways: reached, side };
    });
    check(`${label}: the map is closed (every walkable edge tile is a way out, or is walked into below)`, info.reach > 3, info);
    let walked = 0;
    for (const [dir, t] of Object.entries(info.side)) {
      if (!t) continue;
      let p = await goTo(t[0], t[1], `${label}: the ${dir} edge`);
      if (p.snap.map !== info.map || !at(p, t[0], t[1])) { notes.push(`${label}: did not reach the ${dir} edge at ${t}`); if (p.snap.map !== info.map) return; continue; }
      await press(dir);
      p = await driveIdle(`${label}: at the ${dir} edge`);
      walked += 1;
      check(`${label}: the ${dir} edge of the map holds`, p.snap.map === info.map && at(p, t[0], t[1]), pos(p));
      if (p.snap.map !== info.map) return;
    }
    notes.push(`${label}: ${info.reach} tiles walkable, ${info.ways} ways out reached, ${walked} edges walked into`);
  };
  const hasMenu = (first) => d.menus.filter((x) => x.labels[0] === first);
  /** Walk onto an exit tile, land on the map it leads to, and walk back through the exit that answers it. */
  const thereAndBack = async (label, out, to, back) => {
    let p = await driveIdle(`${label}: before`);
    const home = p.snap.map;
    p = await goTo(out[0], out[1], `${label}: out`, { until: (x) => x.snap.map !== home });
    p = await driveIdle(`${label}: on the other side`);
    check(`${label}: the exit at (${out}) leads to ${to}`, p.snap.map === to, pos(p));
    if (p.snap.map !== to) return p;
    p = await goTo(back[0], back[1], `${label}: back`, { until: (x) => x.snap.map !== to });
    p = await driveIdle(`${label}: home again`);
    check(`${label}: and the way back leads to ${home}`, p.snap.map === home, pos(p));
    return p;
  };

  try {
    await d.boot();
    await ev(() => { window.__slime.beat = 'on'; });

    // ==== A: the morning after, three ways, and the apartment ==============================================
    await section('A the morning', async () => {
      const lines = [
        'My brain thinks you yelled at a man for being scared. My brain also thinks you meant it. It is not sure those cancel out.',
        'My brain thinks you asked for one more show. My brain thinks that is the only time I have heard you ask for anything.',
        "My brain thinks 'weather event' was funny. My brain thinks you said it so you would not say the other thing.",
      ];
      let p;
      for (const q of [0, 1, 2]) {
        const n = seen.length;
        await ev((save) => { for (const k of [2, 3]) window.localStorage.removeItem(`smfos.save.${k}`); window.localStorage.setItem('smfos.save.1', JSON.stringify(save)); }, { ...START, vars: { ...START.vars, quitResponse: q } });
        await d.boot();
        await ev(() => { window.__slime.beat = 'on'; });
        p = await drive(`A quitResponse ${q}: CONTINUE`, (x) => idleOnMap(x) && x.snap.map === 'apartment' && x.snap.flags.ch2Started === true);
        check(`A quitResponse ${q}: Phoenix says its own line, and only that one`, since(n, 'phoenix', lines[q]) && lines.filter((t) => since(n, 'phoenix', t)).length === 1, seen.slice(n).filter((l) => l.who === 'phoenix').map((l) => l.text));
        check(`A quitResponse ${q}: the color goes down and the band is two`, p.snap.flags.luckyRageLocked === false && p.player.sheet === 'lucky' && party(p.snap) === 'lucky,phoenix' && p.snap.chapter === 2, { sheet: p.player.sheet, party: party(p.snap) });
      }
      // The apartment before the knock.
      let n = seen.length;
      p = await interact(11, 2, 'the cupboard');
      check('A the cupboard: two Tupperware, once', qty(p.snap, 'tupperware') === 2 && since(n, 'narrator', 'Two containers with lids that fit.'), p.snap.inventory);
      p = await interact(11, 2, 'the cupboard again');
      check('A the cupboard again: one lid, no more Tupperware', qty(p.snap, 'tupperware') === 2 && since(n, 'narrator', 'The cupboard. One lid is left. It fits nothing.'), qty(p.snap, 'tupperware'));
      p = await sweep('A before the knock');
      check('A Bajonka is on the couch with the clipboard until the band is four', !!ent(p, 'bajonka_ch2') && hasMenu('INITIAL HERE?').length + d.menus.filter((x) => x.labels.includes('DECLINE')).length > 0, p.entities.map((e) => e.id));
      // The door: the knock, both of them, once.
      n = seen.length;
      p = await goTo(12, 12, 'A to the door', { until: (x) => x.snap.flags.warnerJoined === true });
      p = await driveIdle('A the door');
      check('A the door: the knock, Diego, then Warner; the band is four', party(p.snap) === 'lucky,phoenix,diego,warner' && since(n, 'phoenix', 'My brain thinks a band is more than two people.') && since(n, 'warner', 'Sure. Yes. Until finals.'), party(p.snap));
      check('A Warner is at Lucky\'s level and Diego joined at it', member(p.snap, 'diego').level === member(p.snap, 'lucky').level, p.snap.party.map((m) => [m.id, m.level]));
      n = seen.length;
      p = await goTo(12, 10, 'A away from the door');
      p = await goTo(12, 12, 'A back to the door', { until: (x) => x.snap.map !== 'apartment' });
      check('A the knock happens once', !since(n, 'phoenix', 'more than two people'), seen.slice(n).map((l) => l.text));
      if (p.snap.map === 'apartment') {
        // Diego is at the window and Warner is at the poster: they stand where the player would, and say the line instead.
        p = await sweep('A after the knock', { skip: ['window', 'poster_1'] });
        check('A Bajonka has left the couch', !ent(p, 'bajonka_ch2'), p.entities.map((e) => e.id));
        await edges('A apartment');
        p = await goTo(12, 13, 'A out the door', { until: (x) => x.snap.map !== 'apartment' });
      }
      p = await driveIdle('A the curb');
      check('A the door leads to the curb', p.snap.map === 'ch02_curb', pos(p));
      p = await sweep('A the curb', { skip: ['van_door'] });
      await edges('A the curb');
      p = await thereAndBack('A the curb and the apartment', [12, 6], 'apartment', [12, 13]);
    });

    // ==== B: the toll ====================================================================================
    const lanes = (label, o = {}) => setup(label, { through: 'van', map: 'ch02_lanes', x: 31, y: 11, facing: 'right', flags: { nameSaid: true, visited_ch02_lanes: true, trig_ch02_lanes_the_name: true, ...(o.flags || {}) }, ...o });
    await section('B the toll, paid', async () => {
      let p = await lanes('B not yet');
      check('B the band is the van on the lanes, with nobody following', p.player.sheet === 'van_map' && p.followers.length === 0, { sheet: p.player.sheet });
      choice.toll = 'Not yet';
      let n = seen.length;
      p = await goTo(34, 10, 'B the staffed lane, not yet', { until: () => seen.length > n });
      p = await driveIdle('B not yet');
      check('B [Not yet]: the van backs off, the gate stays, nothing is paid', since(n, 'toll', 'WELCOME. THE TOLL IS SIX DOLLARS.') && p.snap.money === 14 && !p.snap.flags.tollPaid && !!ent(p, 'gate_staffed') && at(p, 33, 10), { pos: pos(p), money: p.snap.money });
      choice.toll = 'Pay the toll';
      p = await goTo(34, 10, 'B the staffed lane, $14', { until: (x) => x.snap.flags.tollPaid === true });
      p = await driveIdle('B paid');
      check('B $14 pays $6: both gates lift', p.snap.money === 8 && p.snap.flags.tollPaid === true && !ent(p, 'gate_staffed') && !ent(p, 'gate_narrow') && seenLine('toll', 'THANK YOU. YOUR DEMOGRAPHIC HAS BEEN NOTED.'), { money: p.snap.money });
      p = await sweep('B the lanes');
      await edges('B the lanes');

      for (const [cash, left] of [[0, 0], [3, 0], [6, 0]]) {
        n = seen.length;
        p = await lanes(`B $${cash}`, { money: cash });
        p = await goTo(34, 10, `B the staffed lane, $${cash}`, { until: (x) => x.snap.flags.tollPaid === true });
        p = await driveIdle(`B $${cash}`);
        const poor = cash < 6;
        check(`B $${cash}: ${poor ? 'INSUFFICIENT FUNDS, and the gate lifts anyway' : 'exactly six, and it is gone'}`, p.snap.money === left && p.snap.flags.tollPaid === true && !ent(p, 'gate_staffed') && since(n, 'toll', poor ? 'INSUFFICIENT FUNDS. PLEASE REMAIN POOR. PROCEED.' : 'THANK YOU.'), { money: p.snap.money });
      }
      // Past the exit the lanes loop: the road puts the van back before the ramp.
      n = seen.length;
      p = await goTo(54, 5, 'B past the exit', { until: (x) => x.player && x.player.x < 50 && seen.length > n });
      p = await driveIdle('B the loop');
      check('B driving past exit 4B loops the road', seen.length > n && p.snap.map === 'ch02_lanes' && p.player.x < 54, { pos: pos(p), said: seen.slice(n).map((l) => l.text) });
    });

    await section('B the toll, clipped', async () => {
      let p = await lanes('B narrow, don\'t');
      choice.narrow = "Don't";
      let n = seen.length;
      p = await goTo(34, 12, 'B the narrow lane', { until: () => seen.length > n });
      p = await driveIdle('B don\'t');
      check('B the narrow lane: Phoenix warns once, [Don\'t] backs off', since(n, 'phoenix', 'My brain thinks we would lose.') && !p.snap.flags.tollClipped && !!ent(p, 'gate_narrow') && at(p, 33, 12), pos(p));
      n = seen.length;
      p = await goTo(34, 12, 'B the narrow lane again', { until: () => seen.length > n });
      p = await driveIdle('B don\'t, twice');
      check('B the warning is said once', !since(n, 'phoenix', 'My brain thinks we would lose.') && since(n, 'narrator', 'The other lane is one van wide.'), seen.slice(n).map((l) => l.text));
      // Clip it and win.
      choice.narrow = 'Clip it';
      const money0 = p.snap.money; const xp0 = member(p.snap, 'lucky').xp;
      n = seen.length;
      p = await goTo(34, 12, 'B clip it', { until: (x) => x.snap.flags.tollClipped === true });
      p = await driveIdle('B clipped and won');
      check('B clipped and won: the gate is wreckage, "Then who did?"', p.snap.flags.tollClipped === true && !!ent(p, 'gate_broken') && !ent(p, 'gate_staffed') && since(n, 'lucky', "...I said DON'T clip it.") && since(n, 'phoenix', "My brain thinks I didn't.") && since(n, 'lucky', 'Then who did?'), p.entities.map((e) => e.id).filter((id) => /gate/.test(id)));
      check('B the till: a chop each for the three who earn them, none for Warner, 60 XP, and the money comes back', ['lucky', 'phoenix', 'diego'].every((id) => member(p.snap, id).chops === 1) && member(p.snap, 'warner').chops === 0 && member(p.snap, 'lucky').xp === xp0 + 60 && p.snap.money >= money0, { chops: p.snap.party.map((m) => [m.id, m.chops]), money: [money0, p.snap.money] });
      check('B the Toll Booth was fought by four, with BAIL grayed', battleLog.some((b) => b.id === 'ch02_toll_booth' && b.actor === 'warner') && battleLog.filter((b) => b.id === 'ch02_toll_booth').every((b) => b.bail === true), battleLog.filter((b) => b.id === 'ch02_toll_booth').slice(0, 4));
      p = await goTo(36, 12, 'B through the wreck');
      check('B the van drives through where the gate was', at(p, 36, 12), pos(p));

      // Clip it and lose: a game over, the title, CONTINUE, and Lucky's line about it.
      const breakups0 = (p.settings || {}).breakups || 0;
      p = await lanes('B clip it and lose', { hp: 1, save: true });
      planFn = () => ({ cmd: 'tune' });
      p = await goTo(33, 12, 'B next to the narrow lane');
      await press('right');
      p = await drive('B lost to the Toll Booth', (x) => x.scene === 'GameOver', { allowGameOver: true, predFirst: true, timeout: 120_000 });
      check('B clipped and lost: THE BAND BROKE UP', p.scene === 'GameOver', p.scene);
      planFn = ch2Plan;
      n = seen.length;
      p = await drive('B game over → the title → CONTINUE', (x) => idleOnMap(x) && x.snap.map === 'ch02_lanes', { allowGameOver: true, timeout: 60_000 });
      check('B CONTINUE after the loss: back on the lanes before the toll, nothing clipped', p.snap.map === 'ch02_lanes' && !p.snap.flags.tollClipped && !!ent(p, 'gate_narrow'), pos(p));
      check('B the band broke up once more, and Lucky says so on the way back in', (p.settings || {}).breakups === breakups0 + 1 && since(n, 'lucky', breakups0 === 0 ? 'We did not break up.' : ''), { breakups: (p.settings || {}).breakups, said: seen.slice(n).map((l) => l.text) });
    });

    // ==== C: parking =====================================================================================
    await section('C parking', async () => {
      const tries = [
        ['clean', (p) => p.snap.flags.parked === true && !p.snap.flags.bajonkaParked && p.snap.vars.parkTries === 0, 'My brain thinks nobody saw that. My brain is furious.'],
        ['bumps', (p) => p.snap.flags.parked === true && !p.snap.flags.bajonkaParked && p.snap.vars.parkTries > 0, 'My brain thinks those were already there.'],
        ['bajonka', (p) => p.snap.flags.bajonkaParked === true, 'My brain thinks we should not discuss this.'],
        [null, (p) => p.snap.flags.parked === true, 'VALIDATED. DWELL TIME: 0:00.'],
      ];
      for (const [mode, ok, line] of tries) {
        let p = await lanes(`C ${mode}`, { flags: { tollPaid: true }, x: 50, y: 7 });
        await ev((m) => { window.__slime.parking = m; }, mode);
        const n = seen.length;
        p = await goTo(50, 10, `C exit 4B (${mode})`, { until: (x) => x.snap.map !== 'ch02_lanes' });
        p = await drive(`C parked (${mode}) → the trench`, (x) => idleOnMap(x) && x.snap.map === 'ch02_trench', { timeout: 120_000 });
        check(`C parking ${mode === null ? 'played (fast mode parks it)' : mode}: the flags and Phoenix's line`, ok(p) && since(n, null, line) && since(n, 'phoenix', 'manually parallel park this thing in zero gravity'), { flags: { parked: p.snap.flags.parked, baj: p.snap.flags.bajonkaParked }, tries: p.snap.vars.parkTries, said: seen.slice(n).filter((l) => l.who === 'phoenix').map((l) => l.text) });
        check(`C parking ${mode}: landed in the trench, SQUELCH collected, Phoenix melting`, p.snap.flags.landed === true && p.snap.words.includes('squelch') && p.snap.flags.melting === true, p.snap.words);
      }
      // Played for real, and badly: thrust into a hull three times, the skip button, the dog.
      {
        let p = await lanes('C played', { flags: { tollPaid: true }, x: 50, y: 7 });
        await ev(() => { window.__slime.parking = 'play'; });
        uiPlan.push({ match: (l) => l[0] === 'Let Bajonka park it', pick: 0 });
        const n = seen.length;
        p = await goTo(50, 9, 'C next to exit 4B');
        await press('down');
        p = await drive('C the parking scene, in hand', (x) => x.scene === 'Parking' && !x.uiBusy, { timeout: 60_000 });
        const dir = await ev(() => {
          const sc = window.__slime.game.scene.getScene('Parking');
          for (const [name, dx, dy] of [['left', -1, 0], ['right', 1, 0], ['up', 0, -1], ['down', 0, 1]]) {
            let x = sc.x, y = sc.y;
            for (let i = 0; i < 300; i++) { x += dx; y += dy; if (sc.hitsHull(x, y)) return name; }
          }
          return null;
        });
        check('C the space is between two hulls', !!dir, dir);
        for (let i = 0; i < 500 && dir; i++) {
          const q = await d.probe();
          if (q.scene !== 'Parking' || q.uiBusy) break;
          await ev((k) => window.__slime.services.input.simulate(k), dir);
          await sleep(50);
        }
        p = await drive('C three bumps → the skip → Bajonka parks it → the trench', (x) => idleOnMap(x) && x.snap.map === 'ch02_trench', { timeout: 120_000 });
        check('C played badly: three bumps, "Parking gets a skip button?", and Bajonka parks it', since(n, 'lucky', 'Parking gets a skip button?') && p.snap.flags.bajonkaParked === true && p.snap.vars.parkTries >= 3 && since(n, 'phoenix', 'My brain thinks we should not discuss this.'), { tries: p.snap.vars.parkTries, baj: p.snap.flags.bajonkaParked, said: seen.slice(n).map((l) => l.text).slice(0, 8) });
      }
      await ev(() => { window.__slime.parking = null; });
    });

    // ==== D: the Belt: the optional fights, everything that talks, every edge ================================
    await section('D the trench and the ramp', async () => {
      let n0 = 0;
      let p = await setup('D trench', { through: 'trench', map: 'ch02_trench', x: 12, y: 9, flags: { cleared_ch02_thresher: false }, give: [['tupperware', 2]] });
      check('D Phoenix walks the trench melting', (p.followers.find((f) => f.id === 'phoenix') || {}).sheet === 'phoenix_melt', p.followers);
      const thresher = ent(p, 'thresher');
      check('D the Thresher Arm is idling in its pocket', !!thresher, p.entities.map((e) => e.id));
      if (thresher) {
        choice.fight = 'No';
        let n = seen.length;
        p = await interact(thresher.x, thresher.y, 'D the thresher, no');
        check('D [No]: it keeps idling', since(n, 'narrator', "It's idling. Fight it?") && since(n, 'narrator', 'It keeps idling. It is paid by the hour. Nobody is.') && !p.snap.flags.cleared_ch02_thresher, seen.slice(n).map((l) => l.text));
        choice.fight = 'Yes';
        n = seen.length;
        await sleep(2400); // refused, it idles for two seconds before it can be walked up to again
        p = await interact(thresher.x, thresher.y, 'D the thresher, yes');
        p = await driveIdle('D the thresher fought');
        check('D [Yes]: the fight, and the arm goes slack', p.snap.flags.cleared_ch02_thresher === true && !ent(p, 'thresher') && since(n, 'narrator', 'The arm goes slack.') && battleLog.some((b) => b.id === 'ch02_thresher'), p.snap.flags.cleared_ch02_thresher);
        check('D Phoenix opened that fight MELTING and a Tupperware ended it', battleLog.some((b) => b.id === 'ch02_thresher' && b.actor === 'phoenix' && b.entry === 'tupperware'), battleLog.filter((b) => b.id === 'ch02_thresher').slice(0, 6));
        choice.fight = 'No';
      }
      p = await sweep('D the trench');
      await edges('D the trench');
      // Back through a map the band cleared: nothing has come back, and Lucky says so.
      p = await setup('D the trench again', { through: 'ramp', map: 'ch02_trench', x: 9, y: 12 });
      n0 = seen.length;
      p = await goTo(9, 15, 'D back toward the van');
      check('D nothing respawns: "Nothing comes back here." / "That\'s beautiful, man." / "It\'s not."', since(n0, 'lucky', 'Nothing comes back here.') && since(n0, 'diego', "That's beautiful, man.") && since(n0, 'lucky', "It's not.") && !p.entities.some((e) => e.type === 'enemy' && e.id !== 'thresher'), seen.slice(n0).map((l) => l.text));

      p = await setup('D ramp', { through: 'ramp', map: 'ch02_ramp', x: 8, y: 10, flags: { cleared_ch02_hose: false } });
      const hose = ent(p, 'hose');
      check('D the Feral Hose is coiled by its crate', !!hose, p.entities.map((e) => e.id));
      if (hose) {
        choice.fight = 'No';
        let n = seen.length;
        p = await interact(hose.x, hose.y, 'D the hose, no');
        check('D the hose can be left alone', !p.snap.flags.cleared_ch02_hose && seen.length > n, seen.slice(n).map((l) => l.text));
        choice.fight = 'Yes';
        await sleep(2400);
        p = await interact(hose.x, hose.y, 'D the hose, yes');
        p = await driveIdle('D the hose fought');
        check('D the hose fought and cleared', p.snap.flags.cleared_ch02_hose === true && battleLog.some((b) => b.id === 'ch02_hose'), p.snap.flags.cleared_ch02_hose);
        choice.fight = 'No';
      }
      p = await sweep('D the ramp');
      await edges('D the ramp');
      p = await thereAndBack('D the ramp and the trench', [7, 0], 'ch02_trench', [29, 0]);
    });

    // ==== D2: VALET, the flyer on the scarecrow post (docs/chapters/CH02_BRIEF.md) ============================
    await section('D2 VALET', async () => {
      const sticker = 'my_other_van_sticker';
      const POST = [24, 6], FARMER = [10, 19];
      const trench = (label, extra = {}) => setup(label, { through: 'trench', map: 'ch02_trench', x: 24, y: 8, ...extra });
      /** Walk up to the farmer and say yes; hand back once the parking scene has the keys. */
      const takeTheWheel = async (label) => {
        choice.valet = 'Park it';
        let p = await goTo(FARMER[0], FARMER[1] - 1, `${label}: to the farmer`);
        if (p.player.facing !== 'down') { await press('down'); p = await driveIdle(`${label}: turn`); }
        await press('confirm');
        p = await drive(`${label}: the south field`, (x) => x.scene === 'Parking' && !x.uiBusy, { timeout: 60_000 });
        choice.valet = 'Not yet';
        return p;
      };

      // The post: leave it, then tear a tab.
      let p = await trench('D2 the post');
      check('D2 nobody is waiting by the van before the tab is torn', !ent(p, 'valet_farmer'), p.entities.map((e) => e.id));
      let n = seen.length;
      let m = d.menus.length;
      p = await interact(POST[0], POST[1], 'D2 the post, left');
      check('D2 the post has a flyer: DRIVER WANTED, and [Leave it] leaves it', since(n, 'narrator', 'The post has a flyer on it. That is not better.') && since(n, 'narrator', 'DRIVER WANTED. COMBINE, CLASS 9. MUST PARK. PAYS: STICKER.') && d.menus.slice(m).some((x) => x.labels[0] === 'Tear a tab') && !p.snap.flags.ch02_valetTaken && !ent(p, 'valet_farmer'), seen.slice(n).map((l) => l.text));
      choice.tab = 'Tear a tab';
      n = seen.length;
      p = await interact(POST[0], POST[1], 'D2 the post, torn');
      choice.tab = 'Leave it';
      check('D2 [Tear a tab]: the job is taken, Phoenix said the sun out loud, a farmer is waiting at the south end', p.snap.flags.ch02_valetTaken === true && since(n, 'phoenix', 'My brain thinks I said the sun. Out loud. You were there.') && !!ent(p, 'valet_farmer'), seen.slice(n).map((l) => l.text));
      n = seen.length; m = d.menus.length;
      p = await interact(POST[0], POST[1], 'D2 the post, after');
      check('D2 the flyer after: one tab is gone, and it does not ask again', since(n, 'narrator', '(One tab is gone.)') && !d.menus.slice(m).some((x) => x.labels[0] === 'Tear a tab'), seen.slice(n).map((l) => l.text));

      // The farmer: not yet.
      n = seen.length;
      p = await interact(FARMER[0], FARMER[1], 'D2 the farmer, not yet');
      check('D2 the farmer: "You the driver?", and [Not yet] parks nothing', since(n, 'farmer', "You the driver? She's double-parked over the south field. I get docked at shift change.") && !p.snap.flags.ch02_valetDone && !has(p.snap, sticker), seen.slice(n).map((l) => l.text));

      // Parked three ways. The scene hands back its own flags and leaves the van's record alone.
      const ways = [
        ['clean', {}, (q) => q.snap.flags.bajonkaValet === false && q.snap.vars.valetTries === 0, ['farmer', 'Huh.']],
        ['bumps', { vars: { parkTries: 2 }, flags: { parked: true, bajonkaParked: false } }, (q) => q.snap.flags.bajonkaValet === false && q.snap.vars.valetTries > 0, ['farmer', 'Those were already there.']],
        ['bajonka', {}, (q) => q.snap.flags.bajonkaValet === true, ['narrator', 'He hands the sticker to the dog.']],
      ];
      for (const [mode, extra, ok, [who, line]] of ways) {
        p = await trench(`D2 ${mode}`, { ...extra, flags: { ...(extra.flags || {}), ch02_valetTaken: true } });
        const van = { parked: p.snap.flags.parked, baj: p.snap.flags.bajonkaParked, tries: p.snap.vars.parkTries };
        await ev((x) => { window.__slime.parking = x; }, mode);
        choice.valet = 'Park it';
        n = seen.length;
        p = await interact(FARMER[0], FARMER[1], `D2 the farmer, ${mode}`);
        choice.valet = 'Not yet';
        check(`D2 VALET ${mode}: done, the right line, the sticker`, p.snap.map === 'ch02_trench' && p.snap.flags.ch02_valetDone === true && ok(p) && since(n, who, line) && qty(p.snap, sticker) === 1, { flags: { done: p.snap.flags.ch02_valetDone, baj: p.snap.flags.bajonkaValet }, tries: p.snap.vars.valetTries, said: seen.slice(n).map((l) => l.text) });
        check(`D2 VALET ${mode}: the van's own parking record is untouched`, p.snap.flags.parked === van.parked && p.snap.flags.bajonkaParked === van.baj && p.snap.vars.parkTries === van.tries, { before: van, after: { parked: p.snap.flags.parked, baj: p.snap.flags.bajonkaParked, tries: p.snap.vars.parkTries } });
        check(`D2 VALET ${mode}: no XP and no money (the level table does not move)`, p.snap.money === 14 && p.snap.party.every((x) => x.id === 'warner' || x.level === 8), { money: p.snap.money, levels: levelsOf(p.snap) });
        if (mode === 'clean') {
          n = seen.length; m = d.menus.length;
          p = await interact(FARMER[0], FARMER[1], 'D2 the farmer, after');
          check('D2 the farmer after: shift change, and he does not ask again', since(n, 'farmer', 'Shift change. Nobody got docked.') && !d.menus.slice(m).some((x) => x.labels[0] === 'Park it') && qty(p.snap, sticker) === 1, seen.slice(n).map((l) => l.text));
          n = seen.length;
          p = await interact(POST[0], POST[1], 'D2 the post, filled');
          check('D2 the flyer when the job is done: POSITION FILLED', since(n, 'narrator', 'POSITION FILLED'), seen.slice(n).map((l) => l.text));
          const def = await ev((id) => {
            const pt = window.__slime.state.party;
            const m = pt.get('lucky');
            const was = m.equip.sticker;
            m.equip.sticker = null;
            const bare = pt.stats('lucky').def;
            pt.equip('lucky', id);
            const worn = { on: m.equip.sticker, def: pt.stats('lucky').def, bare };
            m.equip.sticker = was;
            return worn;
          }, sticker);
          check('D2 the sticker goes on the instrument: DEF +2', def.on === sticker && def.def === def.bare + 2, def);
        }
      }

      // Played for real, and badly: the combine into a silo three times, the skip button, the dog.
      for (const [label, extra, saysIt] of [['first skip', { parked: true, bajonkaParked: false }, true], ['second skip', { parked: true, bajonkaParked: false, parkSkipSeen: true }, false]]) {
        p = await trench(`D2 played, ${label}`, { flags: { ...extra, ch02_valetTaken: true }, vars: { parkTries: 0 } });
        await ev(() => { window.__slime.parking = 'play'; });
        uiPlan.push({ match: (l) => l[0] === 'Let Bajonka park it', pick: 0 });
        n = seen.length;
        p = await takeTheWheel(`D2 played, ${label}`);
        const sc = await ev(() => {
          const s = window.__slime.game.scene.getScene('Parking');
          let dir = null;
          for (const [name, dx, dy] of [['left', -1, 0], ['right', 1, 0], ['up', 0, -1], ['down', 0, 1]]) {
            let x = s.x, y = s.y;
            for (let i = 0; i < 300 && !dir; i++) { x += dx; y += dy; if (s.hitsHull(x, y)) dir = name; }
          }
          return { dir, variant: s.v.vehicle.key, w: s.v.vehicle.w, h: s.v.vehicle.h, gap: s.v.space.w, hulls: s.v.hulls.length };
        });
        check(`D2 the scene is the combine's: 64x32, a gap 72 px wide between two silos`, sc.variant === 'obj_combine' && sc.w === 64 && sc.h === 32 && sc.gap === 72 && !!sc.dir, sc);
        for (let i = 0; i < 500 && sc.dir; i++) {
          const q = await d.probe();
          if (q.scene !== 'Parking' || q.uiBusy) break;
          await ev((k) => window.__slime.services.input.simulate(k), sc.dir);
          await sleep(50);
        }
        p = await drive(`D2 three bumps → the skip → Bajonka parks it (${label})`, (x) => idleOnMap(x) && x.snap.map === 'ch02_trench', { timeout: 120_000 });
        check(`D2 played badly (${label}): three bumps, Bajonka parks it, the sticker goes to the dog`, p.snap.flags.ch02_valetDone === true && p.snap.flags.bajonkaValet === true && p.snap.vars.valetTries >= 3 && since(n, 'narrator', 'He hands the sticker to the dog.') && has(p.snap, sticker), { tries: p.snap.vars.valetTries, baj: p.snap.flags.bajonkaValet, said: seen.slice(n).map((l) => l.text) });
        check(`D2 "Parking gets a skip button?" is said once a game (${label}: ${saysIt ? 'said' : 'not again'})`, since(n, 'lucky', 'Parking gets a skip button?') === saysIt && p.snap.flags.parkSkipSeen === true, seen.slice(n).filter((l) => l.who === 'lucky').map((l) => l.text));
      }
      await ev(() => { window.__slime.parking = null; });

      // The window closes when the band takes the stage: the farmer's job is only ever in the trench before the set.
      p = await trench('D2 the honest road', {});
      check('D2 a band that never tore the tab has no farmer, no flags and no sticker', !ent(p, 'valet_farmer') && !p.snap.flags.ch02_valetTaken && !p.snap.flags.ch02_valetDone && !has(p.snap, sticker), p.snap.flags);
    });

    // ==== E: the barn: the swap table, the set off the crash, the boss off the crash, the boss lost ============
    await section('E the barn', async () => {
      let p = await setup('E barn', { through: 'ramp', map: 'ch02_barn', x: 15, y: 17, facing: 'up', level: 11, money: 30, flags: { visited_ch02_barn: true, loadedIn: true }, give: [['rebar_corn_dog', 9], ['tupperware', 2]], equip: [['lucky', 'slime_sunglasses']], save: true });
      choice.set = 'Not yet';
      const pit = (e) => e.x <= 21; // past the steps is the stage, and the steps start the set
      p = await sweep('E the barn before the khakis', { where: pit });
      p = await thereAndBack('E the barn and the ramp', [15, 19], 'ch02_ramp', [8, 29]);
      // The swap table: buy one Tupperware, sell nothing, leave.
      const money0 = p.snap.money; const tubs = qty(p.snap, 'tupperware');
      uiPlan.push({ match: (l) => l.includes('LEAVE'), pick: (l) => l.findIndex((x) => /^BUY/.test(x)) }, { match: (l) => l.some((x) => /Tupperware/.test(x)), pick: (l) => l.findIndex((x) => /Tupperware/.test(x)) });
      p = await interact(3, 3, 'E the swap table');
      p = await driveIdle('E the swap table');
      check('E the swap table sells a Tupperware', qty(p.snap, 'tupperware') === tubs + 1 && p.snap.money < money0, { tubs: [tubs, qty(p.snap, 'tupperware')], money: [money0, p.snap.money], menus: d.menus.slice(-4).map((x) => x.labels) });
      uiPlan.length = 0;
      // The khakis, then the steps refused.
      p = await goTo(20, 10, 'E to the stage', { until: (x) => x.snap.flags.sawKhakis === true });
      p = await driveIdle('E the khakis');
      p = await sweep('E the barn after the khakis', { where: pit });
      await edges('E the barn');
      let n = seen.length;
      p = await goTo(21, 10, 'E the steps, not yet', { until: () => seen.length > n });
      p = await driveIdle('E not yet');
      check('E [Not yet] at the steps: the band stays in the pit', !p.snap.flags.onStageBelt && since(n, 'narrator', 'The stage steps. Past them, it is a gig.') && at(p, 20, 10), pos(p));

      // The set and the Riot Solo, all of it off the crash.
      await ev(() => { window.__slime.beat = 'off'; });
      choice.set = 'Start the set';
      const bank0 = p.snap.vars.crowdBank;
      const rally = { phoenix: null, diego: null, rounds: 0, onTheCrashFrom: null };
      // Nobody swings: Lucky tunes and eats, so the only way Phoenix and Diego come back is the mercy rule. The band is
      // level 11 and Lucky wears the sunglasses (ZAP cannot stun them), so that it lives to see round 6 every time.
      planFn = (b) => {
        if (b.id !== 'ch02_riot_solo') return ch2Plan(b);
        if (rally.phoenix !== null && rally.diego !== null) {
          if (rally.onTheCrashFrom === null) { rally.onTheCrashFrom = b.round; ev(() => { window.__slime.beat = 'on'; }).catch(() => {}); }
          return ch2Plan(b);
        }
        const low = b.party.filter((c) => c.present && !c.ko && !c.auto && c.hp / c.maxHp < 0.65).sort((a, c) => a.hp / a.maxHp - c.hp / c.maxHp)[0];
        const food = b.items.find((e) => e.id === 'rebar_corn_dog' && e.qty > 0 && !e.disabled);
        if (low && food && b.commands.some((c) => c.id === 'item' && !c.disabled)) return { cmd: 'item', entry: food.id, target: low.uid };
        return { cmd: 'tune' };
      };
      d.onBattleMenu = async (q) => {
        if (q.battle.id !== 'ch02_riot_solo') return;
        rally.rounds = Math.max(rally.rounds, q.battle.round);
        const st = (id) => (q.battle.party.find((c) => c.id === id) || { status: [] }).status;
        if (rally.phoenix === null && !st('phoenix').includes('CONFUSED')) rally.phoenix = q.battle.round;
        if (rally.diego === null && !st('diego').includes('HIDING')) rally.diego = q.battle.round;
      };
      p = await goTo(20, 10, 'E next to the steps');
      await press('right');
      p = await drive('E the set and the boss, off the crash', (x) => x.scene === 'GameOver' || (idleOnMap(x) && x.snap.flags.riotWon === true), { allowGameOver: true, predFirst: true, timeout: 420_000 });
      d.onBattleMenu = null;
      planFn = ch2Plan;
      const snapNow = await ev(() => window.__slime.state.snapshot());
      check('E the set cannot be lost, and off the crash it banks the floor: 40', snapNow.flags.setPlayed === true && snapNow.vars.crowdBank === bank0 + 40 && snapNow.vars.setOnBeat === 0, { bank: [bank0, snapNow.vars.crowdBank], onBeat: snapNow.vars.setOnBeat });
      check('E the mercy rally, with nobody on the crash: Phoenix is back on round 3 and Diego on round 6', rally.phoenix !== null && rally.phoenix >= 3 && rally.phoenix <= 4 && rally.diego !== null && rally.diego >= 6 && rally.diego <= 7, rally);
      notes.push(`E off the crash: Phoenix back by round ${rally.phoenix}, Diego by round ${rally.diego}; on the crash from round ${rally.onTheCrashFrom}; the boss ${p.scene === 'GameOver' ? 'was lost' : 'was won'} in round ${rally.rounds}`);

      // The boss lost for certain, and retried from the autosave the breach made.
      await ev(() => { window.__slime.beat = 'on'; });
      if (p.scene !== 'GameOver') {
        p = await setup('E barn again', { through: 'ramp', map: 'ch02_barn', x: 20, y: 10, facing: 'right', level: 9, hp: 1, flags: { visited_ch02_barn: true, loadedIn: true, sawKhakis: true, trig_ch02_barn_khakis: true }, save: true });
        planFn = (b) => (b.id === 'ch02_riot_solo' ? { cmd: 'tune' } : ch2Plan(b));
        p = await goTo(20, 10, 'E next to the steps, at 1 HP');
        await press('right');
        p = await drive('E the boss lost', (x) => x.scene === 'GameOver', { allowGameOver: true, predFirst: true, timeout: 300_000 });
      }
      check('E the Riot Solo can be lost: THE BAND BROKE UP', p.scene === 'GameOver', p.scene);
      planFn = ch2Plan;
      // The breach autosave keeps the HP the set left, which after the 1 HP setup is next to nothing, and an unseeded
      // retry at 1 HP could lose until the drive timed out (CLAUDE.md, known rough edges). The band rests before it:
      // the retry is about where CONTINUE picks the fight up, not about winning it on 1 HP.
      await ev(() => {
        const s = window.__slime;
        const save = JSON.parse(localStorage.getItem('smfos.save.1'));
        for (const m of save.party) { const st = s.state.party.get(m.id) ? s.state.party.stats(m.id) : null; if (st) m.hp = st.maxHp; }
        localStorage.setItem('smfos.save.1', JSON.stringify(save));
      });
      n = seen.length;
      const breakups = await ev(() => window.__slime.settings.meta.breakups);
      p = await drive('E game over → CONTINUE → the breach autosave → the boss again → load out', (x) => idleOnMap(x) && x.snap.map === 'ch02_barn_breach' && x.snap.flags.riotWon === true, { allowGameOver: true, timeout: 420_000 });
      check('E CONTINUE picks the fight up where the roof came in: no second set, the retry line, then the boss', since(n, 'narrator', 'The roof is in the pit. Three Riot Drones. The song has not stopped.') && !since(n, 'lucky', "This one's called Monsters!") && p.snap.flags.riotWon === true, seen.slice(n, n + 6).map((l) => l.text));
      check('E a line for the breakup, on the way back in', breakups >= 1 && seen.slice(n).some((l) => l.who === 'lucky' && ['We did not break up.', 'That was a hiatus.', 'Creative differences. Resolved.', 'Reunion tour.', 'Farewell show. Fifth one.'].includes(l.text)), { breakups, said: seen.slice(n, n + 4).map((l) => l.text) });
      check('E won on the crash the second time: GUITAR SWING kept, the dog asked about', p.snap.flags.guitarSwing === true && p.snap.vars.bestSwing > 100 && p.snap.flags.dogAsked === true && seenLine('guard', 'Hey... is that a dog?'), { best: p.snap.vars.bestSwing });
      p = await sweep('E the breach');
      await edges('E the breach');
      check('E nothing is left to fight in the barn', !p.entities.some((e) => e.type === 'enemy'), p.entities.filter((e) => e.type === 'enemy').map((e) => e.id));
      p = await goTo(29, 9, 'E out the back', { until: (x) => x.snap.map !== 'ch02_barn_breach' });
      p = await driveIdle('E the dock');
      check('E the back hall leads to the dock', p.snap.map === 'ch02_dock', pos(p));
    });

    // ==== F: the dock, the clipboard, and a stinger with less than four dollars ==============================
    await section('F the dock and orbit', async () => {
      let p = await setup('F dock', { through: 'breach', map: 'ch02_dock', x: 2, y: 8, facing: 'right', level: 10, money: 2, vars: { crowdBank: 120, bestSwing: 312 }, give: [['damage_number', 1]], flags: { visited_ch02_dock: true } });
      check('F the gaits are put away at the dock', !p.snap.flags.gait_diego && !p.snap.flags.gait_warner && (p.followers.find((f) => f.id === 'diego') || {}).sheet === 'diego', p.followers);
      choice.van = 'Not yet';
      let n = seen.length;
      p = await goTo(7, 3, 'F around the Promoter');
      p = await goTo(12, 3, 'F along the wall');
      p = await goTo(13, 5, 'F above the van');
      p = await interact(13, 7, 'F the van before the Promoter');
      check('F the van before the slap: the cabinet is strapped in, and nobody leaves', since(n, 'narrator', 'The bass cabinet, in the van.') && !hasMenu('Get in').length, seen.slice(n).map((l) => l.text));
      // The clipboard: [Read it] is there and cannot be chosen.
      // The plan asks for [Read it]. The driver walks the cursor toward it, cannot land on it, and reports where it ended.
      uiPlan.push({ match: (l) => l[0] === 'Slap it', pick: 1 });
      p = await goTo(9, 8, 'F to the Promoter', { until: (x) => x.snap.flags.clipboardSlapped === true });
      p = await driveIdle('F the slap');
      const m = d.menus.find((x) => x.labels[0] === 'Slap it');
      check('F [Slap it] / [Read it]: asked for [Read it], the clipboard is slapped anyway', !!m && m.labels[1] === 'Read it' && m.pick === 1 && p.snap.flags.clipboardSlapped === true && has(p.snap, 'raw_cosmic_potatoes') && seenLine('lucky', "I'm not joining your bureaucratic book club!") && notes.some((t) => t.startsWith('could not reach menu row 1')), m);
      check('F "We did 312." / "That\'s damage." / "It\'s a number."', seenLine('lucky', 'We did 312.') && seenLine('promoter', "That's damage.") && seenLine('lucky', "It's a number."), null);
      p = await sweep('F the dock after the slap', { skip: ['van'] });
      await edges('F the dock');
      n = seen.length;
      p = await interact(13, 7, 'F the van, not yet');
      check('F [Not yet] at the van: the engine keeps running', since(n, 'narrator', 'The van. The engine is running. It has been running.') && p.snap.map === 'ch02_dock', pos(p));
      choice.van = 'Get in';
      p = await interact(13, 7, 'F the van');
      p = await drive('F orbit', (x) => idleOnMap(x) && x.snap.map === 'ch02_van' && x.snap.flags.evictionWarned === true, { timeout: 120_000 });
      check('F with $2 in the band fund the autopay takes nothing, and the chapter still ends broke', p.snap.money === 2 && has(p.snap, 'eviction_warning') && p.deadline === 'EVICTION: PENDING', { money: p.snap.money, deadline: p.deadline });
      p = await sweep('F the van in orbit', { skip: ['cup_holder'] });
      await edges('F the van');
      // The last clipboard, declined: the chapter still ends, and the page is not written.
      choice.save = 'DECLINE';
      await ev(() => { for (const k of [1, 2, 3]) window.__slime.state.deleteSave(k); });
      n = seen.length;
      p = await interact(11, 4, 'F the cup holder');
      p = await drive('F the stinger → the title', (x) => x.scene === 'Title' && !!menu(x), { predFirst: true, timeout: 120_000 });
      check('F the potato, the card, and the clipboard declined: the title, with no page written', since(n, 'narrator', '"We are all slime."') && cards.some((c) => c.type === 'caption' && c.text === 'NEXT: THE MERCH TABLE INCIDENT') && since(n, 'narrator', 'The clipboard does not move.') && (await ev(() => [1, 2, 3].every((k) => !window.__slime.state.hasSave(k)))), seen.slice(n).map((l) => l.text));
    });

    // ==== G: the beat on the real clock, the Options page, PRACTICE with nothing to spend, Long Leg ===========
    await section('G the beat and the pages', async () => {
      // A timed riff judged for real: confirm pressed on the crash, then half a bar late.
      await ev(() => { window.__slime.beat = null; });
      for (const want of ['on', 'off']) {
        await ev(() => { window.__slime.beat = null; });
        // CLICK TRACK is on for the first press and off for the second.
        await ev((on) => window.__slime.settings.set('click', on), want === 'on');
        let p = await setup(`G real timing, ${want}`, { through: 'trench', map: 'ch02_trench', x: 12, y: 9, level: 9, flags: { guitarSwing: true, cleared_ch02_gnats: false } });
        planFn = (b) => { const me = b.party.find((c) => c.uid === b.actor); return me && me.id === 'lucky' && !G.judged ? { cmd: 'riff', entry: 'guitar_swing', target: (b.enemies.find((e) => !e.ko) || {}).uid } : ch2Plan(b); };
        const G = { judged: null };
        const timer = (async () => {
          for (let i = 0; i < 2400 && !G.judged; i++) {
            const res = await ev((w) => {
              const b = window.__slime.battle;
              if (!b || !b.timed || !b.clock) return null;
              const c = b.clock.read();
              const off = Math.min(c.inBar, c.barMs - c.inBar);
              const half = Math.abs(c.inBar - c.barMs / 2);
              // With CLICK TRACK on, the press waits for the count-in to be heard first.
              if (w === 'on' ? off <= 16 && b.clicks >= 1 : half <= 16) { window.__slime.services.input.simulate('confirm'); return { pressedAt: Math.round(c.inBar), barMs: Math.round(c.barMs) }; }
              return false;
            }, want);
            if (res) { await sleep(60); G.judged = await ev(() => { const b = window.__slime.battle; return b ? { ...(b.lastJudge || {}), clicks: b.clicks } : null; }); if (G.judged) G.judged.press = res; await ev(() => { window.__slime.beat = 'on'; }); break; }
            await sleep(4);
          }
        })();
        p = await fight('gnats', 'cleared_ch02_gnats', `G gnats (${want})`);
        await timer;
        planFn = ch2Plan;
        check(`G a confirm ${want === 'on' ? 'on the crash' : 'half a bar off it'} is judged ${want.toUpperCase()} by the real clock`, !!G.judged && G.judged.result === want && !G.judged.timeout && (want === 'on' ? G.judged.offsetMs <= 90 : G.judged.offsetMs > 90), G.judged);
        check(`G CLICK TRACK ${want === 'on' ? 'on: the count-in was heard before the press' : 'off: no click'}`, !!G.judged && (want === 'on' ? G.judged.clicks >= 1 : G.judged.clicks === 0), G.judged);
      }
      await ev(() => { window.__slime.beat = 'on'; window.__slime.settings.set('click', false); });

      // Options, from the pause menu: TIMING steps NORMAL, WIDE, AUTO and is kept outside the save.
      let p = await setup('G options', { through: 'ramp', map: 'ch02_ramp', x: 8, y: 10, level: 9, chops: 0 });
      const timing0 = await ev(() => window.__slime.settings.values.timing);
      uiPlan.push({ match: (l) => l[0] === 'Items', pick: (l) => l.indexOf('Options') }, { match: (l) => /^TIMING/.test(l[0]), pick: 0 }, { match: (l) => /^TIMING/.test(l[0]), pick: (l) => l.indexOf('BACK') }, { match: (l) => l[0] === 'Items', pick: 'cancel' });
      await press('menu');
      p = await driveIdle('G options and out');
      const timing1 = await ev(() => ({ now: window.__slime.settings.values.timing, stored: JSON.parse(window.localStorage.getItem('smfos.settings') || '{}').timing }));
      const rowsSeen = d.menus.filter((x) => /^TIMING/.test(x.labels[0])).map((x) => x.labels[0]);
      check('G Options: TIMING steps to the next value and is kept on this machine', timing0 === 'normal' && timing1.now === 'wide' && timing1.stored === 'wide' && rowsSeen.length === 2 && /NORMAL/.test(rowsSeen[0]) && /WIDE/.test(rowsSeen[1]), { timing0, timing1, rowsSeen });
      check('G the Options page: TIMING, DIFFICULTY, MUSIC, SFX, TEXT, CLICK, TELL, a blank row, BACK', d.menus.some((x) => /^TIMING/.test(x.labels[0]) && /^DIFFICULTY +NORMAL/.test(x.labels[1]) && /^MUSIC/.test(x.labels[2]) && /^SFX/.test(x.labels[3]) && /^TEXT/.test(x.labels[4]) && /^CLICK +OFF/.test(x.labels[5]) && /^TELL +OFF/.test(x.labels[6]) && x.labels[7].trim() === '' && x.labels[8] === 'BACK'), d.menus.filter((x) => /^TIMING/.test(x.labels[0])).map((x) => x.labels));
      await ev(() => window.__slime.settings.set('timing', 'normal'));

      // PRACTICE with no chops: the page opens, the nodes are open and out of reach, confirm does nothing.
      const pages0 = d.practiceSeen.length;
      let pressed = 0;
      d.onPractice = (top) => { pressed += 1; if (pressed === 1) return 'down'; if (pressed === 2) return 'down'; if (pressed === 3) return 'confirm'; return 'cancel'; };
      uiPlan.push({ match: (l) => l[0] === 'Items', pick: (l) => l.indexOf('Practice') }, { match: (l) => l[0] === 'Items', pick: 'cancel' });
      await press('menu');
      p = await driveIdle('G practice with no chops');
      const broke = d.practiceSeen.slice(pages0);
      check('G PRACTICE with no chops: confirm on a node buys nothing and asks nothing', broke.length >= 4 && broke[2].cell && broke[2].cell.kind === 'node' && broke[2].cell.affordable === false && /Needs 1 jammy\./.test(broke[2].help.replace(/\n/g, ' ')) && !d.menus.some((x) => /^Learn /.test(x.labels[0])) && member(p.snap, 'lucky').nodes.length === 0, broke.slice(0, 4));
      // With a chop: [Not yet] keeps it.
      p = await setup('G practice, not yet', { through: 'ramp', map: 'ch02_ramp', x: 8, y: 10, level: 9, chops: 1 });
      pressed = 0; choice.learn = 'Not yet';
      uiPlan.push({ match: (l) => l[0] === 'Items', pick: (l) => l.indexOf('Practice') }, { match: (l) => l[0] === 'Items', pick: 'cancel' });
      await press('menu');
      p = await driveIdle('G practice, not yet');
      check('G PRACTICE [Not yet]: the chop is kept and nothing is learned', d.menus.some((x) => /^Learn /.test(x.labels[0]) && x.labels[1] === 'Not yet' && x.pick === 1) && member(p.snap, 'lucky').chops === 1 && member(p.snap, 'lucky').nodes.length === 0, member(p.snap, 'lucky'));
      d.onPractice = null;

      // Chapter 1's pause menu has no PRACTICE row.
      await ev(async (save) => { await window.__slime.loadSave(save); }, START);
      p = await driveIdle('G a Chapter 1 save');
      uiPlan.push({ match: (l) => l[0] === 'Items', pick: 'cancel' });
      await press('menu');
      p = await driveIdle('G the Chapter 1 pause menu');
      check('G a Chapter 1 save has no PRACTICE row (its ledger puts Tabs on the menu, and Chapter 1 is over, so Issue 1 has come, and the first cover is in the longbox)', d.menus.filter((x) => x.labels[0] === 'Items').pop().labels.join() === 'Items,Tabs,Zine,Longbox,Riffs,Equip,Status,Save,Options,Quit', d.menus.filter((x) => x.labels[0] === 'Items').pop());

      // Long Leg in a real fight: Lucky reaches over, and the command window comes back to Lucky.
      p = await setup('G long leg', { through: 'trench', map: 'ch02_trench', x: 12, y: 9, level: 9, nodes: { lucky: ['long_leg'] }, flags: { cleared_ch02_gnats: false }, give: [['tupperware', 2]] });
      let legs = 0;
      planFn = (b) => { const me = b.party.find((c) => c.uid === b.actor); if (me && me.id === 'lucky' && legs === 0 && b.riffs.some((r) => r.id === 'long_leg' && !r.disabled)) { legs += 1; return { cmd: 'riff', entry: 'long_leg', target: 'phoenix' }; } return ch2Plan(b); };
      const log0 = battleLog.length;
      p = await fight('gnats', 'cleared_ch02_gnats', 'G gnats with Long Leg');
      planFn = ch2Plan;
      const mine = battleLog.slice(log0).filter((b) => b.id === 'ch02_gnats');
      const i = mine.findIndex((b) => b.entry === 'long_leg');
      check('G Long Leg does not end the turn: Lucky chooses again in the same round', i >= 0 && !!mine[i + 1] && mine[i + 1].actor === 'lucky' && mine[i + 1].round === mine[i].round && mine[i + 1].entry !== 'long_leg', mine.slice(Math.max(0, i), i + 3));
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

main().catch((err) => { process.stdout.write(`${JSON.stringify({ test: 'chapter2_wrong', ok: false, failures: [`fatal: ${err && err.stack ? err.stack : err}`] })}\n`); process.exit(1); });
