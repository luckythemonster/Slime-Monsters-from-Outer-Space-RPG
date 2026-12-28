#!/usr/bin/env node
// Chapter 7's engine, on screen (docs/chapters/CH07_DESIGN.md "Engine extensions required" and "Tests"). What the fast
// suites prove in Node is played here with the keys: the word bank in a fight, the blocks that stay on the stage, and
// Breath on the status window. Every section starts from a save made here.
//
//   node tests/chapter7_engine.mjs              (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   ONLY=A,C node tests/chapter7_engine.mjs     runs some sections
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import path from 'node:path';
import { ROOT, SHOTS, openGame, makeDriver, idleOnMap, sleep } from './lib/harness.mjs';

const ONLY = (process.env.ONLY || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
const BANK = ['void_where', 'all_rights', 'not_for_resale', 'resemblance', 'liable', 'exact_change'];

/** What this suite reads that the shared probe does not. */
function extraFn() {
  const s = window.__slime;
  const sv = s.services;
  const ex = s.explore ? s.explore() : null;
  const b = sv.battle;
  const m = s.scene() === 'Battle' && b && b.model ? b.model : null;
  const mnu = m && b.hud.activeMenu;
  const L = m && m.find('lucky');
  return {
    scene: s.scene(), idle: s.idle(), errors: s.lastErrors.length, vars: JSON.parse(JSON.stringify(s.state.vars)), flags: { ...s.state.flags }, ui: sv.ui.debugState(),
    player: ex && ex.player ? { x: ex.player.tileX, y: ex.player.tileY, sheet: ex.player.sheet, moving: ex.player.moving } : null,
    b: m ? {
      round: m.round, actor: m.current ? m.current.uid : null, breath: L ? L.breath : null, ended: m.ended,
      menu: mnu && mnu.debugState ? { ...mnu.debugState(), state: mnu.state } : null,
      items: mnu && mnu.items ? { state: mnu.state, labels: mnu.items.map((i) => i.label), sel: mnu.selected } : null,
      targets: !!(mnu && mnu.targets && mnu.state === 'open'),
      blocks: (b.clauseBlocks || []).map((c) => ({ id: c.id, x: c.box.x, y: c.box.y, w: c.box.blockW, depth: c.box.depth, stamped: !!c.stamp })),
      row: b.hud.statusRows.filter((r) => r.breath.visible).map((r) => ({ text: r.breath.text, x: r.breath.x, right: r.breath.x + r.breath.width, hp: r.hp.x - r.hp.width, name: r.name.x + r.name.width })),
    } : null,
  };
}

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const report = { test: 'chapter7_engine', ok: false, checks: 0, failures, sections: {}, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'chapter7_engine' });
  const { log, page } = game;
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok });
    if (!ok) { failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`); log(`FAIL ${name} ${detail !== undefined ? JSON.stringify(detail) : ''}`); }
  };
  let pick = null;
  const strumPlan = (b) => ({ cmd: 'strum', target: (b.enemies.find((e) => e.hp > 0) || {}).uid });
  let policy = strumPlan;
  const d = makeDriver(game, {
    defaultPick: (labels) => { const i = labels.indexOf(pick); if (i < 0) notes.push(`menu with no policy: ${JSON.stringify(labels)}`); return i < 0 ? 'cancel' : i; },
    makePlan: (b) => policy(b), notes,
  });
  const { ev, press, seen } = d;
  const extra = () => ev(extraFn);
  const shots = [];
  const shot = async (name) => {
    await ev(() => window.__slime.game.loop.sleep());
    try { const p = path.join(SHOTS, `ch7e_${name}.png`); await page.screenshot({ path: p }); shots.push(path.relative(ROOT, p)); } finally { await ev(() => window.__slime.game.loop.wake()); }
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

  try {
    await d.boot();
    const base = await ev(() => {
      const st = window.__slime.state;
      st.newGame();
      st.chapter = 7;
      st.setPosition('dev_puddle', 3, 4, 'right');
      st.party.add('phoenix');
      for (const id of ['lucky', 'phoenix']) st.party.addXp(id, 4000);
      st.party.healAll();
      return st.toJSON();
    });
    const fresh = async (set = {}, { guitar = false, bank = BANK } = {}) => {
      await ev(async ([b, s, g0, ids]) => {
        const g = window.__slime;
        g.services.input.releaseAll();
        await g.loadSave(JSON.parse(JSON.stringify(b)));
        for (const [k, v] of Object.entries(s)) g.state.set(k, v);
        const L = g.state.party.get('lucky');
        L.equip = { ...L.equip, instrument: g0 ? 'beatup_guitar' : null };
        g.state.vars.terms = [...ids];
        g.explore().refreshConditions();
        g.textInstant(true);
        g.autoAdvance(false);
        return true;
      }, [base, set, guitar, bank]);
      seen.length = 0;
      pick = null;
      policy = strumPlan;
      d.resetPlan();
      await d.driveIdle('fresh');
      return extra();
    };
    const fight = (id, seed = 7) => ev(([e, n]) => { window.__slime.seed = n; window.__slime.startBattle(e); return true; }, [id, seed]);
    const luckyUp = (label) => until(label, (y) => y.b && y.b.actor === 'lucky' && y.b.items && y.b.items.state === 'open' && y.b.items.labels.includes('STRUM'), 40000);
    /** Move a command window's cursor onto a label with the keys. */
    const command = async (label) => {
      for (let i = 0; i < 8; i++) {
        const x = await extra();
        if (x.b.items.labels[x.b.items.sel] === label) { await press('confirm'); return; }
        const at = x.b.items.sel, to = x.b.items.labels.indexOf(label);
        await press(at % 2 !== to % 2 ? 'right' : at < to ? 'down' : 'up');
      }
      throw new Error(`no ${label}`);
    };
    const bankOpen = (label) => until(label, (y) => y.b && y.b.menu && y.b.menu.type === 'terms' && y.b.menu.state === 'open');

    await section('A', 'the word bank in a fight', async () => {
      await fresh({ 'flags.ch07_termsOn': true });
      await fight('ch04_scooters');
      let x = await luckyUp('A Lucky is up');
      check('A TERMS is where RIFF was', x.b.items.labels.includes('TERMS') && !x.b.items.labels.includes('RIFF'), x.b.items.labels);
      const r = x.b.row[0];
      check('A Breath is on one row, with air round it', x.b.row.length === 1 && r.text === String(x.b.breath) && r.right + 2 <= r.hp && r.name + 4 <= r.x, x.b.row);
      await command('TERMS');
      x = await bankOpen('A the bank');
      check('A every clause is on the list, and the guitar is not lost, it is gray', BANK.every((id) => x.b.menu.rows.some((q) => q.id === id)) && x.b.menu.rows.find((q) => q.id === 'power_chord').reason === 'No guitar.', x.b.menu.rows.map((q) => q.id));
      await shot('a_bank');
      await press('confirm');
      x = await extra();
      check('A a clause goes on the line, and the cursor to SHOUT', x.b.menu.picked.join() === 'void_where' && x.b.menu.at === x.b.menu.shout, x.b.menu.picked);
      await press('down');
      await press('down'); await press('down'); await press('down');
      await shot('a_line');
      await press('confirm');
      x = await extra();
      check('A two of them, with AND', x.b.menu.picked.join() === 'void_where,resemblance' && x.b.menu.pow > 200, x.b.menu);
      await shot('a_two');
      await press('cancel');
      x = await extra();
      check('A cancel takes the last one back and stays on it', x.b.menu.picked.join() === 'void_where' && x.b.menu.rows[x.b.menu.at].id === 'resemblance', x.b.menu.picked);
      await press('confirm');
      await press('confirm');
      x = await until('A who hears it', (y) => y.b && y.b.targets);
      await press('cancel');
      x = await bankOpen('A back to the line');
      check('A backing out of the target keeps the line', x.b.menu.picked.join() === 'void_where,resemblance', x.b.menu.picked);
      while ((await extra()).b.menu && (await extra()).b.menu.at !== x.b.menu.shout) await press('up');
      await press('confirm');
      await until('A again', (y) => y.b && y.b.targets);
      await press('confirm');
      x = await until('A both land', (y) => y.b && y.b.blocks.length === 2);
      await sleep(250);
      await shot('a_blocks');
      x = await extra();
      check('A nine Breath gone', x.b.breath === (12 - 9) || x.b.breath === (10 - 9) || x.b.breath < 6, x.b.breath);
      policy = (b) => (b.actor === 'lucky' ? { cmd: 'riff', entry: 'terms' } : strumPlan(b));
      x = await until('A it is still up there', (y) => y.b && y.b.blocks.length === 2 && y.b.blocks.every((q) => q.x >= 0 && q.x + q.w <= 256 && q.depth < 100));
      check('A the blocks stay, behind everybody, on the screen', x.b.blocks.length === 2, x.b.blocks);
      await d.drive('A the rest, by the driver', idleOnMap, { timeout: 120000 });
      check('A and the fight can be won by shouting', (await extra()).scene === 'Explore');
    });

    await section('B', 'with a guitar', async () => {
      await fresh({ 'flags.ch07_termsOn': true }, { guitar: true });
      await fight('ch04_scooters');
      let x = await luckyUp('B Lucky is up');
      check('B RIFF is back', x.b.items.labels.includes('RIFF') && !x.b.items.labels.includes('TERMS'), x.b.items.labels);
      await command('RIFF');
      x = await until('B the list', (y) => y.b && y.b.items && y.b.items.state === 'open' && y.b.items.labels.includes('TERMS'));
      check('B and TERMS is its first row', x.b.items.labels[0] === 'TERMS', x.b.items.labels);
      await shot('b_riffs');
      await press('confirm');
      x = await bankOpen('B the bank');
      check('B with only clauses in it', x.b.menu.rows.every((q) => q.kind === 'clause'), x.b.menu.rows.map((q) => q.id));
      await fresh({}, { guitar: true });
      await fight('ch04_scooters');
      x = await luckyUp('B before the drone');
      check('B a save that has not met the drone has no Breath at all', x.b.row.length === 0, x.b.row);
    });

    await section('C', 'a clause you can walk on', async () => {
      await fresh();
      const go = async (set) => { await ev(async (o) => { const g = window.__slime; for (const [k, v] of Object.entries(o)) g.state.set(k, v); await g.explore().changeMap('dev_shout', 9, 6, 'right'); return true; }, set); await d.driveIdle('dev_shout'); };
      const field = () => ev(() => { const e = window.__slime.explore(); const L = window.__slime.state.party.get('lucky'); return { x: e.player.tileX, y: e.player.tileY, idle: window.__slime.idle(), top: window.__slime.services.ui.debugState().top, breath: L.breath, blocks: e.clauseBlocks.map((b) => ({ id: b.id, x: b.x, n: b.n })), sheet: e.player.sheet, drone: e.entities.get('drone') ? e.entities.get('drone').tileX : null }; });
      const when = async (label, pred, timeout = 15000) => { const t0 = Date.now(); let x; while (Date.now() - t0 < timeout) { x = await field(); if (pred(x)) return x; await sleep(15); } throw new Error(`timeout: ${label} ${JSON.stringify(x)}`); };
      const walk = async (dir, n) => { for (let i = 0; i < n; i++) { const a = await field(); await press(dir); await when(`C ${dir}`, (q) => (q.x !== a.x || q.y !== a.y) && q.idle, 4000).catch(() => null); } return field(); };
      await go({});
      await press('confirm');
      let x = await field();
      check('C before the drone, confirm at an edge is nothing', x.idle && !x.top, x.top);
      await go({ 'flags.ch07_termsOn': true });
      x = await walk('right', 1);
      check('C the edge is an edge', x.x === 9, x);
      await press('confirm');
      x = await when('C the bank', (q) => q.top && q.top.type === 'terms' && q.top.state === 'open');
      check('C the list says how long each one is, and how wide the gap is', x.top.room === 7 && x.top.rows.find((r) => r.id === 'resemblance').tiles === 18, x.top);
      await shot('c_bank');
      await press('confirm');
      x = await when('C it lands', (q) => q.idle && q.blocks.length === 1);
      check('C seven tiles in a seven-tile gap, for three Breath', x.blocks[0].x === 10 && x.blocks[0].n === 7 && x.breath !== null, x);
      await shot('c_laid');
      x = await walk('right', 8);
      check('C and it is floor', x.x === 17, x);
      await sleep(300);
      x = await when('C the breath comes back, standing still', (q) => q.breath === null, 20000);
      x = await walk('right', 6);
      await press('confirm');
      await when('C the long one', (q) => q.top && q.top.type === 'terms' && q.top.state === 'open');
      await press('down');
      await press('confirm');
      x = await when('C a pier', (q) => q.idle && q.blocks.length === 2);
      check('C a short one is a pier', x.blocks[1].x === 24 && x.blocks[1].n === 5, x.blocks);
      x = await walk('right', 6);
      check('C that stops where it stops', x.x === 28, x);
      await press('confirm');
      await when('C from the end of it', (q) => q.top && q.top.type === 'terms' && q.top.state === 'open');
      await press('down'); await press('down');
      await press('confirm');
      x = await when('C the rest', (q) => q.idle && q.blocks.length === 3);
      check('C a long one breaks off at the far side', x.blocks[2].x === 29 && x.blocks[2].n === 7, x.blocks);
      await shot('c_pier');
      await ev(async () => { const g = window.__slime; await g.loadSave(JSON.parse(JSON.stringify(g.state.toJSON()))); return true; });
      x = await when('C loaded', (q) => q.idle && q.blocks.length === 3);
      check('C the save has them', x.x === 28, x);
      x = await walk('right', 8);
      check('C across', x.x === 36, x);
      // A drone lives in the gap, and a block is a wall.
      await ev(() => { const g = window.__slime; g.state.vars.clauses = { dev_shout: { long: [{ id: 'all_rights', x: 24, n: 5, dir: 1 }] } }; g.state.set('flags.dev7_drone', true); const e = g.explore(); e.clearClauses(); e.refreshConditions(); e.player.setTile(20, 9); return true; });
      const seenAt = new Set();
      for (let i = 0; i < 400; i++) { seenAt.add((await field()).drone); await sleep(15); }
      const xs = [...seenAt].filter((q) => q !== null);
      check('C a drone goes the length of the void and turns round at the block', Math.min(...xs) === 29 && Math.max(...xs) === 35, xs);
    });

    await section('D', 'TERMS on the pause menu', async () => {
      await fresh({ 'flags.ch07_termsOn': true, 'flags.tollClipped': true });
      await ev(() => { window.__slime.explore().runner.exec([{ term: 'pastDue' }, { term: 'other_restrictions' }], {}); return true; });
      let x = await until('D two more', (y) => y.vars.terms.length === BANK.length + 2);
      check('D PAST DUE finds what was already theirs', x.vars.terms.includes('violators') && x.vars.terms.includes('other_restrictions'), x.vars.terms);
      await d.driveIdle('D quiet');
      await press('menu');
      const top = () => ev(() => window.__slime.services.ui.debugState().top);
      const wait = async (pred) => { let t; for (let i = 0; i < 300; i++) { t = await top(); if (t && pred(t)) return t; await sleep(20); } throw new Error(`timeout: ${JSON.stringify(t)}`); };
      let t = await wait((q) => q.type === 'menu' && q.state === 'open');
      check('D the row is under Items', t.labels[0] === 'Items' && t.labels[1] === 'Terms', t.labels);
      await shot('d_menu');
      await press('down');
      await press('confirm');
      t = await wait((q) => q.type === 'terms' && q.state === 'open');
      check('D every clause, in the order it was read', t.mode === 'read' && t.rows.length === BANK.length + 2, t);
      for (let i = 0; i < 6; i++) await press('down');
      await shot('d_page');
      await press('cancel');
      await wait((q) => q.type === 'menu' && q.state === 'open');
      await press('cancel');
    });

    await section('E', 'the newsreel is about this save', async () => {
      const reel = () => ev(() => { const s = window.__slime; const ui = s.services.ui; const ex = s.explore(); return { card: ui.reel ? ui.reel.cardText : null, on: !!ui.reel, gray: !!ex.gray, map: ex.mapId, music: s.services.audio.currentMusic, top: ui.debugState().top, visited: Object.keys(s.state.flags).filter((f) => f.startsWith('visited_')).length }; });
      const show = async (name, over, vars, wanted, items = []) => {
        await fresh(over);
        await ev(({ v, it }) => { const g = window.__slime; Object.assign(g.state.vars, v); for (const i of it) g.state.inventory.add(i, 1); g.explore().runner.run('ch07_newsreel'); return true; }, { v: vars, it: items });
        const cards = []; const maps = []; let was = null; let first = null; let shotAt = false;
        for (let i = 0; i < 6000; i++) {
          const r = await reel();
          if (r.on) {
            was = r;
            if (first === null) first = r.visited;
            if (r.card && cards[cards.length - 1] !== r.card) { cards.push(r.card); if (name === 'E1' && (cards.length === 3 || cards.length === 8)) { await sleep(120); await shot(`e_card${cards.length}`); } }
            if (!r.card && r.map !== 'dev_shout' && maps[maps.length - 1] !== r.map) { maps.push(r.map); if (name === 'E1') await shot(`e_${r.map}`); shotAt = true; }
            if (!r.gray) { check(`${name} the film is gray`, false, r); break; }
            if (r.top && (r.top.type === 'dialogue' || r.top.type === 'say')) await press('confirm');
          } else if (was) break;
          await sleep(15);
        }
        await until(`${name} the script is over`, (x) => x.scene === 'Explore' && x.player);
        for (let i = 0; i < 200 && (await reel()).gray; i++) await sleep(15);
        const r = await reel();
        check(`${name} the cards are the save's`, JSON.stringify(cards) === JSON.stringify(wanted), cards);
        check(`${name} there is footage between them`, shotAt && maps.length === 4, maps);
        check(`${name} it burned through, and the color is back`, !r.on && !r.gray, r);
        check(`${name} and nobody has been anywhere`, r.visited === first, { was: first, now: r.visited });
      };
      const wrap = (two, n) => ['A VANGUARD NEWSREEL.', 'SLIME MONSTERS FROM OUTER SPACE', 'THEY CAME FROM THE SKY!', 'TO LOWER YOUR PROPERTY VALUES!', ...two, 'THEY DESTROYED MINNESOTA!', `DAMAGE THIS QUARTER: ${n}`, 'REPORT ANY PERSON WHO IS PINK.'];
      await show('E1', {}, { ch06_dealt: 3722 }, wrap(['THEY RUINED A HARVEST!', 'THEY ATE THE RICH!'], 3722));
      await show('E2', { 'flags.tollClipped': true }, { ch06_dealt: 41 }, wrap(['THEY ATTACKED A PUBLIC SERVANT!', 'THEY HATE BOOKS!'], 41), ['library_late_fee']);
      await show('E3', {}, { ch06_dealt: 9 }, wrap(['THEY RODE FREE!', 'THEY RUINED A HARVEST!'], 9), ['fare_citation']);
    });

    const pageTop = () => ev(() => window.__slime.services.ui.debugState().top);
    const topIs = async (label, pred) => { let t; for (let i = 0; i < 300; i++) { t = await pageTop(); if (t && pred(t)) return t; await sleep(20); } throw new Error(`${label}: ${JSON.stringify(t)}`); };

    await section('F', 'READ, with 26 pages', async () => {
      await fresh({ 'flags.ch07_readIt': true });
      await ev(() => {
        const g = window.__slime;
        Object.assign(g.state.vars, { saveCount: 20, contractPages: 26, bajonkaPages: 3, bajonkaLog: 'salvage_drone,claw,magnet*' });
        g.explore().runner.exec([{ read: 'agreement' }], {});
        return true;
      });
      const isPage = (at) => (q) => q.type === 'agreement' && q.state === 'open' && q.at === at;
      let t = await topIs('F page one', isPage(0));
      check('F 26 numbered pages, the ledger and the rider', t.count === 28 && t.no === 1, t);
      await shot('f_one');
      await sleep(250);
      await press('left');
      await sleep(60);
      check('F there is nothing before page one', (await pageTop()).at === 0);
      await press('right');
      await topIs('F page two', isPage(1));
      await sleep(250);
      await press('down');
      t = await topIs('F ten on', isPage(11));
      await shot('f_saved');
      check('F a save is a page, initialed and not read', t.kind === 'initialed' && !!t.mark, t);
      await sleep(250);
      await press('down');
      await topIs('F ten more', isPage(21));
      for (const at of [22, 23]) { await sleep(250); await press('right'); t = await topIs(`F page ${at + 1}`, isPage(at)); }
      check('F a removal says who', t.kind === 'removal' && /SALVAGE DRONE/.test(t.lines.join(' ')), t);
      await shot('f_removed');
      for (const at of [24, 25, 26]) { await sleep(250); await press('right'); t = await topIs(`F page ${at + 1}`, isPage(at)); }
      check('F the ledger is clipped to the back', t.kind === 'ledger' && t.no === null, t);
      await shot('f_ledger');
      await sleep(250);
      await press('right');
      for (let i = 0; i < 400; i++) { const q = await pageTop(); if (q && q.type === 'agreement' && q.state === 'open' && q.lines.length === 2) break; if (q && q.type !== 'agreement') await press('confirm'); await sleep(50); }
      t = await topIs('F the rider', (q) => q.type === 'agreement' && q.state === 'open' && q.kind === 'rider');
      check('F answered once, and there is a second line', (await extra()).flags.ch07_firstNo === true && t.lines[1] === 'ONE (1) NIGHT AS A LADY.', t);
      await shot('f_rider');
      await sleep(250);
      await press('cancel');
      await d.driveIdle('F put down');
    });

    await section('G', 'Mark II has room for two', async () => {
      await fresh({}, { guitar: true });
      const stickers = await ev(() => {
        const s = window.__slime.state;
        const ids = Object.entries(s.party.equipment).filter(([, e]) => e.slot === 'sticker' && (!e.who || e.who.includes('lucky'))).slice(0, 2).map(([id]) => id);
        for (const id of [...ids, 'hubcap_guitar']) s.inventory.add(id, 1);
        s.party.equip('lucky', 'hubcap_guitar_ii');
        return ids;
      });
      const menuIs = (first) => (q) => q.type === 'menu' && q.state === 'open' && (typeof first === 'function' ? first(q) : q.labels[0] === first);
      const row = async (label) => {
        for (let i = 0; i < 14; i++) { const q = await pageTop(); if (q.labels[q.selected].startsWith(label)) { await press('confirm'); return; } await press('down'); await sleep(30); }
        throw new Error(`G no ${label}`);
      };
      await press('menu');
      await topIs('G the menu', menuIs('Items'));
      await row('Equip');
      await topIs('G the band', menuIs((q) => /^Lucky/i.test(q.labels[0])));
      await press('confirm');
      let t = await topIs('G the slots', menuIs((q) => /^Inst/.test(q.labels[0])));
      check('G five slots, and OPTIMIZE', t.labels.length === 6 && /^Stk2/.test(t.labels[4]) && t.labels[5] === 'Optimize', t.labels);
      for (const slot of ['Stkr', 'Stk2']) {
        await row(slot);
        await topIs(`G the bag for ${slot}`, menuIs((q) => !/^Inst/.test(q.labels[0])));
        await press('confirm');
        await topIs(`G ${slot} on`, menuIs((q) => /^Inst/.test(q.labels[0])));
      }
      const worn = () => ev(() => ({ equip: { ...window.__slime.state.party.get('lucky').equip }, bag: window.__slime.state.inventory.list().map((e) => e.id) }));
      let w = await worn();
      check('G two stickers on one guitar', [w.equip.sticker, w.equip.sticker2].sort().join() === [...stickers].sort().join(), w.equip);
      await shot('g_two');
      await row('Inst');
      await topIs('G the instruments', menuIs((q) => !/^Inst/.test(q.labels[0])));
      await press('confirm');
      t = await topIs('G Mark I', menuIs((q) => /^Inst/.test(q.labels[0])));
      w = await worn();
      check('G Mark I has one, and the other is in the bag', t.labels.length === 5 && w.equip.instrument === 'hubcap_guitar' && !w.equip.sticker2 && stickers.some((id) => w.bag.includes(id)), w);
      for (let i = 0; i < 4; i++) { await press('cancel'); await sleep(150); }
      await d.driveIdle('G closed');
    });

    await section('H', 'the photo with five in it', async () => {
      await fresh();
      await ev(() => {
        const g = window.__slime;
        for (const id of ['diego', 'sticky']) g.state.party.add(id);
        g.services.ui.textInstant = false; // or the print is up for a tenth of a second
        g.explore().runner.exec([{ photo: 7, ms: 60000 }], {});
        return true;
      });
      await sleep(1500);
      await shot('h_photo');
      const p = await ev(() => window.__slime.services.ui.lastPhoto);
      check('H Shannon is in it, and the dog', p.chapter === 7 && p.who.length === 5 && p.who.some((s) => /shannon/.test(s)) && !!p.dog, p);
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
  process.stdout.write(`${JSON.stringify({ test: 'chapter7_engine', ok: false, failures: [String(err && err.stack ? err.stack : err)] })}\n`);
  process.exit(1);
});
