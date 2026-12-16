#!/usr/bin/env node
// The debug menu (src/engine/DebugMenu.js), in a real browser, driven by real key presses:
//   A. Without ?debug=1 the backquote key does nothing and there is no menu.
//   B. On the title, ` opens the menu with CHAPTER and the toggles. Cancel puts the title menu back.
//   C. CHAPTER -> CH 3 START loads the Chapter 3 fixture through its entry script: chapter 3, in the van.
//   D. On the map: WARP to the pod bay; PARTY -> HEAL ALL and LEVEL +1; ITEMS gives one; MONEY +$100; SAVE to page 3.
//   E. GOD MODE and WIN NOW in a fight: the band floors at 1 HP, WIN NOW ends it in a win, the map comes back.
//   F. AUTO-WIN: the next fight is won as it opens.
//   G. TEXT FAST and a one-line look (the sleeping student in the stacks): one press opens the line, the next closes
//      it, and the press that closed it does not start the look again.
// Zero console errors throughout. Builds with Vite unless EXPLORE_KEEP_DIST=1. Prints one JSON line.
//
//   node tests/debug.mjs

import path from 'node:path';
import { SHOTS, openGame, sleep } from './lib/harness.mjs';

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, detail: ok ? undefined : detail }); process.stderr.write(`[debug] ${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` ${JSON.stringify(detail)}`}\n`); };

/** What the menu and the game look like now. */
function probe() {
  const s = window.__slime;
  if (!s || !s.isReady) return { ready: false };
  const ui = s.services.ui;
  const top = ui && ui._stack.length ? ui._stack[ui._stack.length - 1] : null;
  const st = s.state;
  const b = s.battle;
  return {
    ready: true,
    scene: s.scene(),
    idle: s.idle(),
    debug: s.debug ? { open: s.debug.open, god: s.debug.god, autoWin: s.debug.autoWin, rows: [...s.debug.rows] } : null,
    top: top && typeof top.debugState === 'function' ? top.debugState().type : null,
    menu: top && typeof top.debugState === 'function' && top.debugState().type === 'menu' ? top.debugState() : null,
    chapter: st.chapter, map: s.snapshot().map, money: st.money, flags: { ...st.flags },
    party: st.party.members.map((m) => ({ id: m.id, level: m.level, hp: m.hp })),
    inv: st.inventory.entries.map((e) => ({ ...e })),
    saved3: st.hasSave(3),
    battle: b && b.model ? { ended: b.model.ended, result: b.model.result, invincible: b.model.invincible, party: b.model.party().map((c) => c.hp) } : null,
    lastBattle: s.services.lastBattle ? { ...s.services.lastBattle } : null,
    errors: [...s.lastErrors],
  };
}

async function main() {
  // ---- A: no ?debug=1, no menu ----
  {
    const g = await openGame({ name: 'debug', query: '?fast=1&mute=1' });
    try {
      await g.page.goto(g.url);
      await g.page.waitForFunction(() => window.__slime && window.__slime.isReady, null, { timeout: 30_000 });
      await sleep(300);
      await g.page.keyboard.press('Backquote');
      await g.page.keyboard.press('F9');
      await sleep(300);
      const p = await g.page.evaluate(probe);
      check('A no ?debug=1: no debug menu installed, the title menu stays', p.debug === null && p.scene === 'Title' && p.menu && p.menu.labels.includes('New Game'), p);
    } finally { await g.close(); }
  }

  process.env.EXPLORE_KEEP_DIST = '1';
  const g = await openGame({ name: 'debug', query: '?fast=1&mute=1&debug=1' });
  const { page } = g;
  const P = () => page.evaluate(probe);
  const until = async (label, pred, ms = 20_000) => {
    const t0 = Date.now();
    let p;
    for (;;) {
      p = await P();
      if (p.ready && pred(p)) return p;
      if (Date.now() - t0 > ms) { check(`${label} (timed out)`, false, p); throw new Error(`timed out: ${label}`); }
      await sleep(40);
    }
  };
  const key = async (k, n = 1) => { for (let i = 0; i < n; i++) { await page.keyboard.press(k); await sleep(60); } };
  /** Move the cursor to the row whose label starts with `text` and confirm it. */
  const pick = async (text) => {
    const p = await until(`menu with ${text}`, (q) => q.menu && q.menu.state === 'open' && q.menu.labels.some((l) => l.startsWith(text)));
    const target = p.menu.labels.findIndex((l) => l.startsWith(text));
    let sel = p.menu.selected;
    while (sel !== target) {
      await key(sel < target ? 'ArrowDown' : 'ArrowUp');
      sel = (await P()).menu.selected;
    }
    await key('KeyZ');
    await sleep(120);
  };
  /** Page through a long list (MORE rows) to the row starting with `text`, then confirm it. */
  const pickPaged = async (text) => {
    for (let i = 0; i < 8; i++) {
      const p = await until('a list page', (q) => q.menu && q.menu.state === 'open');
      if (p.menu.labels.some((l) => l.startsWith(text))) return pick(text);
      await pick('MORE');
    }
    throw new Error(`no row ${text}`);
  };
  const toMap = (label) => until(label, (q) => q.scene === 'Explore' && q.idle && !q.debug.open);
  /** Confirm through the fight's reward windows until the map is back. */
  const throughRewards = async (label, pred, ms = 30_000) => {
    const t0 = Date.now();
    for (;;) {
      const q = await P();
      if (pred(q)) return q;
      if (Date.now() - t0 > ms) { check(`${label} (timed out)`, false, q); throw new Error(`timed out: ${label}`); }
      if (q.scene === 'Battle' && !q.debug.open) await key('KeyZ');
      await sleep(80);
    }
  };
  /** Read through a cutscene: confirm while a dialogue box is up, until the map is idle. */
  const readThrough = async (label, ms = 60_000) => {
    const t0 = Date.now();
    for (;;) {
      const q = await P();
      if (q.scene === 'Explore' && q.idle && !q.debug.open) return q;
      if (Date.now() - t0 > ms) { check(`${label} (timed out)`, false, q); throw new Error(`timed out: ${label}`); }
      // Straight to the open window, not the keyboard: a key held over the last line would talk to whoever is close.
      if (q.top === 'say' || q.top === 'insert') await page.evaluate(() => window.__slime.services.ui.press('confirm'));
      await sleep(60);
    }
  };

  try {
    await page.goto(g.url);
    await page.waitForFunction(() => window.__slime && window.__slime.isReady, null, { timeout: 30_000 });
    await page.evaluate(() => { window.__slime.textInstant(true); });

    // ---- B: the title ----
    let p = await until('title menu', (q) => q.scene === 'Title' && q.menu && q.menu.labels.includes('New Game'));
    await key('Backquote');
    p = await until('debug menu on the title', (q) => q.debug.open && q.menu && q.menu.labels[0] === 'CHAPTER');
    check('B ` on the title opens CHAPTER and the four toggles, nothing map-only', p.debug.rows.length === 5 && p.debug.rows.some((r) => r.startsWith('GOD MODE')) && !p.debug.rows.includes('WARP'), p.debug.rows);
    await key('KeyX');
    p = await until('title back', (q) => !q.debug.open && q.scene === 'Title' && q.menu && q.menu.labels.includes('New Game'));
    check('B cancel puts the title menu back', true);

    // ---- C: CHAPTER -> CH 3 START ----
    await key('F9');
    await pick('CHAPTER');
    p = await until('chapter list', (q) => q.menu && q.menu.labels.includes('CH 3 START'));
    check('C the chapter list has CH 1 START, CH 2 START, CH 3 START and CH 3 MIDPOINT', ['CH 1 START', 'CH 2 START', 'CH 3 START', 'CH 3 MIDPOINT'].every((l) => p.menu.labels.includes(l)), p.menu.labels);
    await pick('CH 3 START');
    p = await readThrough('Chapter 3 starts');
    check('C CH 3 START runs the entry script: chapter 3, in the van, ch3Started', p.chapter === 3 && p.map === 'ch03_van' && p.flags.ch3Started === true, { chapter: p.chapter, map: p.map });

    // ---- D: the map rows ----
    await key('Backquote');
    p = await until('map debug menu', (q) => q.debug.open && q.menu && q.menu.labels.includes('WARP'));
    check('D on the map the menu has WARP, PARTY, ITEMS, MONEY and SAVE', ['WARP', 'PARTY', 'ITEMS', 'MONEY', 'SAVE'].every((r) => p.debug.rows.includes(r)), p.debug.rows);
    await pick('WARP');
    await pickPaged('POD_BAY');
    p = await toMap('warped');
    check('D WARP -> POD_BAY lands in the pod bay', p.map === 'pod_bay', p.map);

    const levels = p.party.map((m) => m.level);
    await page.evaluate(() => { for (const m of window.__slime.state.party.members) m.hp = 1; });
    await key('Backquote');
    await pick('PARTY');
    await pick('HEAL ALL');
    await pick('LEVEL +1');
    await key('KeyX');
    await key('KeyX');
    p = await toMap('party done');
    // A member whose level is pinned to someone else's (characters.json levelFrom) does not move on their own.
    const pinned = await page.evaluate(() => Object.entries(window.__slime.services.data.characters.characters).filter(([, d]) => d.levelFrom).map(([id]) => id));
    check('D PARTY: HEAL ALL and LEVEL +1 raise every level by one and leave nobody at 1 HP', p.party.every((m, i) => (pinned.includes(m.id) || m.level === levels[i] + 1) && m.hp > 1), { before: levels, after: p.party, pinned });

    const coffee = (p.inv.find((e) => e.id === 'coffee') || { qty: 0 }).qty;
    const money = p.money;
    await key('Backquote');
    await pick('ITEMS');
    await pickPaged('COFFEE');
    await key('KeyX');
    await pick('MONEY');
    await pick('+$100');
    await pick('SAVE');
    await pick('PAGE 3');
    await key('KeyX');
    p = await toMap('items, money, save');
    check('D ITEMS gives one Coffee, MONEY adds $100, SAVE writes page 3', (p.inv.find((e) => e.id === 'coffee') || {}).qty === coffee + 1 && p.money === money + 100 && p.saved3, { coffee, inv: p.inv, money, now: p.money, saved3: p.saved3 });

    // ---- E: GOD MODE and WIN NOW ----
    await key('Backquote');
    await pick('GOD MODE');
    p = await until('god on', (q) => q.debug.god);
    await key('KeyX');
    await toMap('god set');
    await page.evaluate(() => { window.__slime.startBattle('hub_analyst'); });
    p = await until('the fight is up', (q) => q.scene === 'Battle' && q.battle && !q.battle.ended);
    check('E GOD MODE sets the fight invincible', p.battle.invincible === true, p.battle);
    await page.evaluate(() => {
      const m = window.__slime.battle.model;
      for (const c of m.party()) m.damage(c, 9999);
    });
    p = await P();
    check('E under GOD MODE 9999 damage leaves every member at 1 HP', p.battle.party.every((hp) => hp === 1), p.battle);
    await key('Backquote');
    p = await until('battle debug menu', (q) => q.debug.open && q.menu && q.menu.labels[0] === 'WIN NOW');
    await pick('WIN NOW');
    p = await throughRewards('back on the map after WIN NOW', (q) => q.scene === 'Explore' && q.idle && q.lastBattle && q.lastBattle.encounterId === 'hub_analyst');
    check('E WIN NOW ends the fight in a win and the map comes back', p.lastBattle.result === 'win', p.lastBattle);

    // ---- F: AUTO-WIN ----
    await key('Backquote');
    await pick('AUTO-WIN');
    await until('auto-win on', (q) => q.debug.autoWin);
    await key('KeyX');
    await toMap('auto-win set');
    await page.evaluate(() => { window.__slime.services.lastBattle = null; window.__slime.startBattle('hub_goose'); });
    p = await throughRewards('back on the map after AUTO-WIN', (q) => q.scene === 'Explore' && q.idle && q.lastBattle && q.lastBattle.encounterId === 'hub_goose');
    check('F AUTO-WIN wins the next fight as it opens', p.lastBattle.result === 'win', p.lastBattle);

    // ---- G: TEXT FAST and a one-line look ----
    // With TEXT FAST on a closing window has no animation, so the press that closed the last line used to reach the
    // map as a fresh confirm and start the same look again: the line never went away.
    await key('Backquote');
    p = await until('the toggles', (q) => q.debug.open && q.menu && q.menu.labels.some((l) => l.startsWith('TEXT FAST')));
    check('G TEXT FAST reads ON', p.debug.rows.some((r) => /^TEXT FAST\s+ON/.test(r)), p.debug.rows);
    await key('KeyX');
    await toMap('toggles shut');
    await page.evaluate(() => { window.__slime.warp('ch03_stacks', 18, 11, 'up'); });
    await until('in the stacks', (q) => q.map === 'ch03_stacks');
    // The stacks' roaming readers can catch the band on the way in (AUTO-WIN wins it): confirm through, then send
    // them home so none walks into the look.
    const settle = async (label) => {
      const t0 = Date.now();
      for (;;) {
        const q = await P();
        if (q.scene === 'Explore' && q.idle && !q.debug.open) return q;
        if (Date.now() - t0 > 60_000) { check(`${label} (timed out)`, false, q); throw new Error(`timed out: ${label}`); }
        if (q.scene === 'Battle') await key('KeyZ');
        else if (q.top === 'say' || q.top === 'insert') await page.evaluate(() => window.__slime.services.ui.press('confirm'));
        await sleep(80);
      }
    };
    await settle('in the stacks');
    await page.evaluate(() => {
      const ex = window.__slime.explore();
      for (const e of [...ex.entities.values()]) if (e.type === 'enemy') ex.despawnEntity(e.id);
      const pl = ex.player;
      if (pl.tileX !== 18 || pl.tileY !== 11 || pl.facing !== 'up') ex.changeMap('ch03_stacks', 18, 11, 'up');
    });
    await settle('at the student');
    await page.evaluate(() => {
      const ex = window.__slime.explore();
      for (const e of [...ex.entities.values()]) if (e.type === 'enemy') ex.despawnEntity(e.id);
    });
    await page.evaluate(() => {
      const r = window.__slime.explore().runner;
      const run = r.run.bind(r);
      window.__looks = 0;
      r.run = (id, ...rest) => { if (id === 'ch03_stacks_student') window.__looks++; return run(id, ...rest); };
    });
    const looks = () => page.evaluate(() => window.__looks);
    await key('KeyZ');
    p = await until('the student line', (q) => q.top === 'say');
    check('G one press on the sleeping student opens one line', (await looks()) === 1, await looks());
    await key('KeyZ');
    await sleep(300);
    p = await P();
    check('G the next press closes it and the map is idle, the look not started again', p.scene === 'Explore' && p.idle && p.top === null && (await looks()) === 1, { top: p.top, idle: p.idle, looks: await looks() });
    await key('KeyZ');
    p = await until('the student line again', (q) => q.top === 'say');
    await key('KeyZ');
    await sleep(300);
    p = await P();
    check('G a third press looks again, a fourth closes it: two looks in all', p.idle && p.top === null && (await looks()) === 2, { top: p.top, idle: p.idle, looks: await looks() });

    await page.screenshot({ path: path.join(SHOTS, 'debug.png') });
    const errs = (await P()).errors.concat(g.failures, g.consoleMessages.filter((m) => m.type === 'error').map((m) => m.text));
    check('zero console errors', errs.length === 0, errs);
  } catch (err) {
    check('the run finished', false, String(err && err.stack ? err.stack : err));
  } finally {
    await g.close();
  }
  const ok = results.every((r) => r.ok);
  process.stdout.write(`${JSON.stringify({ test: 'debug', ok, passed: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok) })}\n`);
  process.exit(ok ? 0 : 1);
}

main().catch((err) => { process.stderr.write(`${err.stack || err}\n`); process.exit(1); });
