#!/usr/bin/env node
// The manual's secrets, played by somebody who has not read the booklet (docs/MANUAL_SECRETS_DESIGN.md). The twin of
// tests/secrets.mjs: every wrong answer gets what the game always gave, and nothing is handed over by accident.
//   A. The operator door: no wheels before a knock; a wrong form number; a knock in four; one knock; TIMING AUTO
//      does not knock for anybody; the transfer comes once; pigeons do not read it.
//   B. Section 13: twelve saves, a step and one more is nothing; so is the thirteenth on another page.
//   C. The special order: a wrong artist, a blank slip, NO, MIKE, and the right name twice.
//   D. The price gun: two seconds is not three; a wrong item number; the pause menu is not the title page.
//   E. 8:51: a minute either side, the morning, and noon leave the row blank, and a blank row does nothing.
//
//   node tests/secrets_wrong.mjs              (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   ONLY=A,D node tests/secrets_wrong.mjs     runs some sections
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import { openGame, makeDriver, idleOnMap, has, qty, ent, sleep } from './lib/harness.mjs';
import { START, makeSecrets, saveAt, toasts, WANT_13 } from './lib/secrets.mjs';

const ONLY = (process.env.ONLY || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const report = { test: 'secrets_wrong', ok: false, checks: 0, failures, sections: {}, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'secrets_wrong' });
  const { log } = game;
  const baseUrl = game.url;
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok });
    if (!ok) { failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`); log(`FAIL ${name} ${detail !== undefined ? JSON.stringify(detail) : ''}`); }
  };
  const brain = { plan: { cmd: 'strum' } };
  const defaultPick = (labels, m) => (labels.includes('DECLINE') && m ? m.selected : labels[0] === 'New Game' ? labels.indexOf('Continue') : labels[0] === 'Items' ? 'cancel' : labels.length - 1);
  const d = makeDriver(game, { defaultPick, makePlan: () => brain.plan, notes });
  const { ev, press, drive, driveIdle, uiPlan } = d;
  const secrets = makeSecrets(d);
  const x = secrets.x;
  const pick = (first, label) => uiPlan.push({ match: (l) => l[0] === first, pick: (l) => l.indexOf(label) });
  const load = async (over = {}) => {
    d.resetPlan();
    uiPlan.length = 0;
    secrets.plan.length = 0;
    await ev(async (o) => { const s = window.__slime; s.services.input.releaseAll(); await s.loadSave(o); s.state.party.healAll(); window.__toastLog.length = 0; window.__sfxLog.length = 0; }, { ...START, ...over, flags: { ...START.flags, ...(over.flags || {}) }, vars: { ...START.vars, ...(over.vars || {}) } });
    const p = await driveIdle('load');
    await secrets.watchDark();
    return p;
  };
  const section = async (name, title, fn) => {
    if (ONLY.length && !ONLY.includes(name)) return;
    const t0 = Date.now();
    const before = failures.length;
    log(`section ${name}: ${title}`);
    try { await fn(); } catch (err) {
      failures.push(`${name} threw: ${err && err.stack ? err.stack.split('\n').slice(0, 3).join(' | ') : String(err)}`);
      try { await d.shot(`secrets_wrong_fail_${name}`, { freeze: false }); } catch { /* the page may be gone */ }
    } finally { report.sections[name] = { title, ok: failures.length === before, ms: Date.now() - t0 }; }
  };
  const said = (from, who, text) => d.seen.slice(from).some((l) => l.who === who && l.text.includes(text));
  const lines = (from) => d.seen.slice(from).map((l) => `${l.who}: ${l.text}`);
  const nothingGiven = (p) => !has(p.snap, 'sticker_nobody_driving') && !has(p.snap, 'transfer') && !has(p.snap, 'section_13') && !has(p.snap, 'special_order_slip');

  try {
    await secrets.boot();

    // ==== A: the operator door ==================================================================================
    await section('A', 'the operator door', async () => {
      let p = await load({ map: 'rail_car', x: 56, y: 7, facing: 'right' });
      // Before a knock there are no wheels to turn.
      let s0 = d.seen.length;
      await press('confirm');
      p = await driveIdle('A walk away');
      let m = d.menus[d.menus.length - 1];
      check('A before a knock the door offers Knock and Don\'t', m.labels.join('|') === 'Knock|Don\'t' && m.pick === 1 && !p.snap.flags.knockedOperator, m);
      pick('Knock', 'Knock');
      await press('confirm');
      p = await driveIdle('A the first knock');
      check('A the first knock is the old knock: no window, a knock back in 7/8', p.snap.flags.knockedOperator === true && said(s0, 'narrator', 'Someone knocks back. In 7/8.') && secrets.knocks.length === 0, lines(s0));

      // The wheels, left alone.
      s0 = d.seen.length;
      pick('Knock', 'Turn the wheels');
      secrets.plan.push({ type: 'dial', cancel: true });
      await press('confirm');
      p = await driveIdle('A the wheels, left');
      check('A the wheels left alone: the plate, and nothing more', lines(s0).join('|') === 'narrator: OPERATOR ONLY.|phoenix: My brain thinks nobody is driving.|narrator: A brass plate under the handle. FORM NUMBER. Four wheels.' && nothingGiven(p), lines(s0));

      // A wrong form number, and the one the wheels start on.
      for (const wrong of ['13-A', '0000', 'B-13']) {
        s0 = d.seen.length;
        pick('Knock', 'Turn the wheels');
        secrets.plan.push({ type: 'dial', value: wrong });
        await press('confirm');
        p = await driveIdle(`A ${wrong}`);
        const dial = secrets.dials[secrets.dials.length - 1];
        check(`A ${wrong}: the plate does not care, and Lucky says so to the door`, dial.entered === wrong && said(s0, 'narrator', 'The plate does not care.') && said(s0, 'lucky', "You're a door. Who gives a door a form.") && !said(s0, 'narrator', 'The latch gives.'), lines(s0));
        check(`A ${wrong}: nothing opens and nothing is given`, !p.snap.flags.cabOpen && nothingGiven(p) && !(await x()).sfx.includes('latch'), p.snap.inventory.map((e) => e.id));
      }

      // A knock in four, and one knock.
      for (const [name, steps] of [['four on the floor', [1, 4, 7, 10]], ['one knock', [1]], ['every step', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]]]) {
        s0 = d.seen.length;
        const c0 = d.cards.length;
        pick('Knock', 'Knock');
        secrets.plan.push({ type: 'knock', steps });
        await press('confirm');
        p = await driveIdle(`A ${name}`, { timeout: 60_000 });
        const kn = secrets.knocks[secrets.knocks.length - 1];
        check(`A ${name}: someone knocks back, in 7/8`, kn.pressed.length === steps.length && said(s0, 'narrator', 'Someone knocks back. In 7/8.') && !said(s0, 'narrator', 'In thirteen.'), { kn, lines: lines(s0) });
        check(`A ${name}: no slip comes under the door`, nothingGiven(p) && !p.snap.flags.knockedThirteen && !d.cards.slice(c0).some((c) => c.type === 'insert'), p.snap.inventory.map((e) => e.id));
      }

      // TIMING AUTO does not knock for anybody. It only gives a knock more room.
      await ev(() => window.__slime.settings.set('timing', 'auto'));
      s0 = d.seen.length;
      pick('Knock', 'Knock');
      secrets.plan.push({ type: 'knock', wait: 6000, steps: WANT_13 });
      await press('confirm');
      p = await driveIdle('A TIMING AUTO', { timeout: 60_000 });
      let kn = secrets.knocks[secrets.knocks.length - 1];
      check('A TIMING AUTO: a bar and more goes by, and the window is still waiting for a knock', !!kn.waited && kn.waited.state === 'open' && kn.waited.result === null && kn.waited.knocks.length === 0 && kn.window === 0.5, kn);
      check('A the player still has to knock it, and then it is thirteen', said(s0, 'narrator', 'Someone knocks back. In thirteen.') && qty(p.snap, 'transfer') === 1, lines(s0));
      await ev(() => window.__slime.settings.set('timing', 'normal'));

      // The transfer comes once.
      s0 = d.seen.length;
      const c0 = d.cards.length;
      pick('Knock', 'Knock');
      secrets.plan.push({ type: 'knock', steps: WANT_13 });
      await press('confirm');
      p = await driveIdle('A thirteen again', { timeout: 60_000 });
      check('A thirteen again: the knock comes back, and no second slip', said(s0, 'narrator', 'Someone knocks back. In thirteen.') && qty(p.snap, 'transfer') === 1 && !d.cards.slice(c0).some((c) => c.type === 'insert') && (await toasts(d)).filter((t) => t === 'Got a Transfer.').length === 1, { qty: qty(p.snap, 'transfer'), toasts: await toasts(d) });
      check('A the cab is still shut: a knock is not the form number', !p.snap.flags.cabOpen && !has(p.snap, 'sticker_nobody_driving'));

      // Pigeons do not read it.
      d.resetPlan();
      let offered = null;
      d.onBattleMenu = async (q) => { if (!offered) offered = q.battle.items.find((e) => e.id === 'transfer') || { missing: true }; };
      brain.plan = { cmd: 'item', entry: 'transfer', target: null };
      await ev(() => { window.__fight = window.__slime.startBattle('rail_pigeons'); });
      await drive('A the pigeons', (q) => q.scene === 'Battle', { predFirst: true });
      p = await drive('A the pigeons are dealt with', (q) => idleOnMap(q), { timeout: 120_000 });
      brain.plan = { cmd: 'strum' };
      d.onBattleMenu = null;
      check('A in a fight with pigeons the Transfer is gray: nobody to show it to', !!offered && offered.disabled === true, offered);
      check('A and it is still in the bag afterwards', qty(p.snap, 'transfer') === 1, qty(p.snap, 'transfer'));
    });

    // ==== B: Section 13 =========================================================================================
    await section('B', 'Section 13', async () => {
      let p = await load({ map: 'extreme_noise', x: 14, y: 8, facing: 'right' });
      const dog = ent(p, 'bajonka');
      const s0 = d.seen.length;
      for (let i = 1; i <= 12; i++) p = await saveAt(d, dog, `B save ${i}`);
      check('B twelve saves in a row', p.snap.vars.saveRun.n === 12, p.snap.vars.saveRun);
      // A step, and back.
      p = await d.goTo(4, 7, 'B across the store');
      const away = d.pos(p);
      p = await d.goTo(14, 8, 'B and back');
      check('B a step ends the run', !d.at({ player: away }, 14, 8) && d.at(p, 14, 8) && !p.snap.vars.saveRun, { away, pos: d.pos(p), run: p.snap.vars.saveRun });
      p = await saveAt(d, dog, 'B one more');
      check('B twelve, a step and one more: a save, and nothing else', p.snap.vars.saveRun.n === 1 && nothingGiven(p) && !p.snap.flags.section13 && (await x()).blackouts === 0 && !said(s0, 'narrator', 'A page. It is warm.'), { run: p.snap.vars.saveRun, blackouts: (await x()).blackouts });

      // Twelve on one page, the thirteenth on another.
      for (let i = 2; i <= 12; i++) p = await saveAt(d, dog, `B page one ${i}`);
      check('B twelve on PAGE 1', p.snap.vars.saveRun.n === 12 && p.snap.vars.saveRun.slot === 1, p.snap.vars.saveRun);
      uiPlan.push({ match: (l) => l.includes('DECLINE'), pick: (l) => l.findIndex((r) => /^PAGE 2/.test(r)) });
      p = await saveAt(d, dog, 'B the thirteenth, on PAGE 2');
      check('B the thirteenth on PAGE 2 starts over', p.snap.vars.saveRun.n === 1 && p.snap.vars.saveRun.slot === 2 && nothingGiven(p) && (await x()).blackouts === 0, p.snap.vars.saveRun);

      // DECLINE is not a save.
      for (let i = 2; i <= 12; i++) p = await saveAt(d, dog, `B page two ${i}`);
      const saves = p.snap.vars.saveCount;
      uiPlan.push({ match: (l) => l.includes('DECLINE'), pick: (l) => l.indexOf('DECLINE') });
      p = await saveAt(d, dog, 'B decline');
      check('B twelve and a DECLINE: the clipboard does not move, and nothing counts', p.snap.vars.saveRun.n === 12 && p.snap.vars.saveCount === saves && said(s0, 'narrator', 'The clipboard does not move.') && nothingGiven(p), p.snap.vars.saveRun);
      check('B through all of it the lights stayed on and the dog stayed a dog', (await x()).blackouts === 0 && (await x()).dark.length === 0 && ent(p, 'bajonka').facing === dog.facing && !ent(p, 'section13_page'), await x());
      // No sheet on the clipboard.
      const sheet = await ev(() => { const s = window.__slime; return s.services.data.tabs.section13 ? s.state.inventory.has('section_13') : null; });
      check('B no page, no SECTION 13 sheet', sheet === false, sheet);
    });

    // ==== C: the special order ==================================================================================
    await section('C', 'the special order', async () => {
      let p = await load({ map: 'extreme_noise', x: 4, y: 5, facing: 'up', flags: { metVolunteer: true } });
      const order = async (step, label) => {
        const s0 = d.seen.length;
        const c0 = d.cards.length;
        pick('Shop', 'Special order');
        secrets.plan.push(step);
        await press('confirm');
        p = await driveIdle(label, { timeout: 60_000 });
        return { s0, slip: d.cards.slice(c0).some((c) => c.type === 'insert') };
      };
      let r = await order({ type: 'dial', value: 'SLIME' }, 'C SLIME');
      check('C an artist the store cannot get: "We can\'t get that."', said(r.s0, 'volunteer', "We can't get that.") && !r.slip && nothingGiven(p), lines(r.s0));
      r = await order({ type: 'dial', value: '' }, 'C a blank slip');
      check('C a blank slip: "We can\'t get that."', secrets.dials[secrets.dials.length - 1].entered === '' && said(r.s0, 'volunteer', "We can't get that.") && !r.slip && nothingGiven(p), lines(r.s0));
      r = await order({ type: 'dial', value: 'DALE NIXO' }, 'C one letter short');
      check('C one letter short: "We can\'t get that."', said(r.s0, 'volunteer', "We can't get that.") && !r.slip && nothingGiven(p), lines(r.s0));
      r = await order({ type: 'dial', value: 'NO' }, 'C NO');
      check('C NO: somewhere in the store, a cat looks up', said(r.s0, 'narrator', 'Somewhere in the store, a cat looks up.') && !said(r.s0, 'volunteer', "We can't get that.") && !r.slip && nothingGiven(p), lines(r.s0));
      r = await order({ type: 'dial', value: 'MIKE' }, 'C MIKE');
      check('C MIKE: "Which one."', said(r.s0, 'volunteer', 'Which one.') && !r.slip && nothingGiven(p), lines(r.s0));
      r = await order({ type: 'dial', cancel: true }, 'C the pad, left alone');
      check('C the pad left alone: nothing is ordered', lines(r.s0).join('|') === 'volunteer: Need anything? The binder says I have to ask.|narrator: A pad of slips. SPECIAL ORDERS. PRINT CLEARLY.' && nothingGiven(p), lines(r.s0));
      check('C the menu still ends on Bye, and cancel says Bye', d.menus[d.menus.length - 1].labels.join('|') === 'Shop|Can I volunteer?|Special order|Sell the weed|Bye', d.menus[d.menus.length - 1].labels);
      // The right name, twice.
      r = await order({ type: 'dial', value: 'DALE NIXON' }, 'C DALE NIXON');
      check('C DALE NIXON: the slip', r.slip && qty(p.snap, 'special_order_slip') === 1, lines(r.s0));
      r = await order({ type: 'dial', value: 'DALE NIXON' }, 'C DALE NIXON again');
      check('C DALE NIXON again: the line, and no second slip', said(r.s0, 'volunteer', "Everything he's on? That's the store.") && !r.slip && qty(p.snap, 'special_order_slip') === 1 && (await toasts(d)).filter((t) => t === 'Got a Special Order Slip.').length === 1, { toasts: await toasts(d) });
      check('C nothing was paid for any of it', p.snap.money === START.money, p.snap.money);
      // Without the weed the menu is one row shorter and the order is still on it.
      p = await load({ map: 'extreme_noise', x: 4, y: 5, facing: 'up', flags: { metVolunteer: true }, inventory: START.inventory.filter((e) => e.id !== 'half_ounce') });
      await press('confirm');
      p = await driveIdle('C without the weed');
      check('C with no weed in the bag: Shop, Can I volunteer?, Special order, Bye', d.menus[d.menus.length - 1].labels.join('|') === 'Shop|Can I volunteer?|Special order|Bye', d.menus[d.menus.length - 1].labels);
    });

    // ==== D: the price gun ======================================================================================
    await section('D', 'the price gun', async () => {
      await ev(() => { localStorage.removeItem('smfos.meta'); });
      let t = await secrets.title();
      const titleMenu = (q) => q.scene === 'Title' && q.top && q.top.type === 'menu' && q.top.state === 'open' && q.top.labels[0] === 'New Game';
      // Two seconds is not three.
      await ev(() => { window.__slime.hold('cancel', 2000); });
      await sleep(2700);
      t = await x();
      check('D cancel held for two seconds: the title page', titleMenu(t) && !t.top.labels.includes('JUKEBOX'), t.top);
      // A tap is a tap.
      await press('cancel');
      await sleep(300);
      t = await secrets.until('D a tap', titleMenu);
      check('D cancel tapped: the title page', titleMenu(t), t.top);
      // Three seconds: the dial. Left alone.
      await ev(() => { window.__hold = window.__slime.hold('cancel', 3400); });
      t = await secrets.until('D the dial', (q) => q.top && q.top.type === 'dial' && q.top.state === 'open', 8000);
      await ev(() => window.__hold); // its own key-up would cut the next hold short
      await ev(() => window.__slime.services.input.releaseAll());
      await sleep(200);
      await press('cancel');
      t = await secrets.until('D the dial is left', titleMenu);
      check('D the dial left alone: no sale, no row', !t.top.labels.includes('JUKEBOX') && !t.toasts.includes('NO SALE.') && t.jukebox === false, { labels: t.top.labels, toasts: t.toasts });
      // A wrong item number: one digit off, all zeroes, the number backwards.
      for (const wrong of ['0312882112139', '0000000000000', '8312112880310']) {
        await ev(() => { window.__toastLog.length = 0; window.__hold = window.__slime.hold('cancel', 3400); });
        t = await secrets.until(`D the dial for ${wrong}`, (q) => q.top && q.top.type === 'dial' && q.top.state === 'open', 8000);
        await ev(() => window.__hold); // its own key-up would cut the next hold short
        await ev(() => window.__slime.services.input.releaseAll());
        await secrets.enter(wrong);
        t = await secrets.until(`D ${wrong}: NO SALE.`, (q) => q.toasts.includes('NO SALE.'), 8000);
        t = await secrets.until(`D ${wrong}: the title page`, (q) => titleMenu(q) && !q.toast, 8000);
        check(`D ${wrong}: NO SALE., and no row`, !t.top.labels.includes('JUKEBOX') && t.jukebox === false && !t.sfx.includes('register'), { labels: t.top.labels, sfx: t.sfx.slice(-6) });
      }
      const meta = await ev(() => JSON.parse(localStorage.getItem('smfos.meta') || '{}'));
      check('D nothing about a JUKEBOX is kept on this machine', !meta.jukebox, meta);
      // The pause menu is not the title page.
      let p = await load({ map: 'extreme_noise', x: 4, y: 7, facing: 'down' });
      await press('menu');
      await drive('D the pause menu', (q) => !!q.ui && !!q.ui.top && q.ui.top.type === 'menu' && q.ui.top.labels[0] === 'Items', { predFirst: true, timeout: 10_000 });
      await ev(() => { window.__slime.hold('cancel', 3600); });
      await sleep(4200);
      t = await x();
      check('D cancel held in the game: no dial', (!t.top || t.top.type !== 'dial') && t.scene !== 'Title', t.top);
      await ev(() => window.__slime.services.input.releaseAll());
      p = await driveIdle('D back on the map');
      t = await secrets.title();
      check('D the title page still has no JUKEBOX', !t.top.labels.includes('JUKEBOX'), t.top.labels);
    });

    // ==== E: 8:51 ===============================================================================================
    await section('E', '8:51', async () => {
      for (const clock of ['20:50', '20:52', '08:51', null]) {
        game.url = clock ? `${baseUrl}&clock=${clock}` : baseUrl;
        await secrets.boot();
        let p = await load({ map: 'extreme_noise', x: 4, y: 7, facing: 'down' });
        const under = p.music;
        const name = clock || 'a driven browser (noon)';
        let rows = null;
        uiPlan.push(
          { match: (l) => l[0] === 'Items', pick: (l) => l.indexOf('Options') },
          { match: (l) => /^TIMING/.test(l[0]), pick: (l) => { rows = l; return l.findIndex((r) => !r.trim()); } },
          { match: (l) => /^TIMING/.test(l[0]), pick: (l) => l.indexOf('BACK') },
          { match: (l) => l[0] === 'Items', pick: 'cancel' },
        );
        const before = await ev(() => JSON.stringify(window.__slime.settings.values));
        await press('menu');
        p = await driveIdle(`E ${name}`);
        const after = await ev(() => ({ values: JSON.stringify(window.__slime.settings.values), heard: window.__slime.settings.heard }));
        check(`E at ${name} one row is blank and none reads 8:51`, !!rows && rows.filter((r) => !r.trim()).length === 1 && !rows.some((r) => /8:51/.test(r)), rows);
        check(`E at ${name} the blank row does nothing: no song, no setting changed`, p.music === under && after.values === before && !after.heard.includes('eight_fifty_one') && d.menus.filter((mm) => /^TIMING/.test(mm.labels[0])).length >= 2, { music: p.music, under, heard: after.heard });
      }
      game.url = baseUrl;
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
