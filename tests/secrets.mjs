#!/usr/bin/env node
// The manual's secrets, played by somebody who has read the booklet (docs/MANUAL_SECRETS_DESIGN.md), in a real
// browser, through key presses. Its twin, tests/secrets_wrong.mjs, is somebody who has not.
//   A. The operator door on the Blue Line: a knock, the form number on four wheels, the cab, the sticker; then a
//      knock in thirteen, the transfer, and Fare Compliance reading it.
//   B. Section 13: thirteen saves in a row at one save point, the dark, the page on the floor, the clipboard sheet.
//   C. The special order at Extreme Noise.
//   D. The price gun on the title page, and the JUKEBOX it leaves there.
//   E. 8:51 in the evening on the Options page.
//
//   node tests/secrets.mjs              (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//   ONLY=A,D node tests/secrets.mjs     runs some sections
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import { openGame, makeDriver, idleOnMap, has, qty, ent, sleep } from './lib/harness.mjs';
import { START, extraFn, makeSecrets, saveAt, toasts, WANT_13 } from './lib/secrets.mjs';

const ONLY = (process.env.ONLY || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const report = { test: 'secrets', ok: false, checks: 0, failures, sections: {}, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'secrets' });
  const { log } = game;
  const baseUrl = game.url;
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok });
    if (!ok) { failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`); log(`FAIL ${name} ${detail !== undefined ? JSON.stringify(detail) : ''}`); }
  };
  const brain = { plan: { cmd: 'strum' } };
  // A menu no plan covers: a clipboard is initialed on the page the cursor is on, the pause menu is put away, and
  // anybody else is told no (the last row).
  const defaultPick = (labels, m) => (labels.includes('DECLINE') && m ? m.selected : labels[0] === 'New Game' ? labels.indexOf('Continue') : labels[0] === 'Items' ? 'cancel' : labels.length - 1);
  const topIs = (p, type) => !!(p.ui && p.ui.top && p.ui.top.type === type && p.ui.top.state === 'open');
  const wants = [
    { name: 'secrets_knock', when: (p) => topIs(p, 'knock'), delay: 600 },
    { name: 'secrets_transfer', when: (p) => topIs(p, 'insert') && p.snap.map === 'rail_car' },
    { name: 'secrets_page_on_the_floor', when: (p) => !!ent(p, 'section13_page') && !!p.ui && !!p.ui.top && p.ui.top.type === 'say', delay: 250 },
    { name: 'secrets_order_slip', when: (p) => topIs(p, 'insert') && p.snap.map === 'extreme_noise' },
  ];
  const d = makeDriver(game, { defaultPick, makePlan: () => brain.plan, notes, wants });
  const { ev, press, drive, driveIdle, uiPlan } = d;
  const x = () => ev(extraFn);
  const secrets = makeSecrets(d);
  const pick = (first, label) => uiPlan.push({ match: (l) => l[0] === first, pick: (l) => l.indexOf(label) });
  const load = async (over = {}) => {
    d.resetPlan();
    uiPlan.length = 0;
    secrets.plan.length = 0;
    await ev(async (o) => { const s = window.__slime; s.services.input.releaseAll(); await s.loadSave(o); s.state.slot = 1; s.state.party.healAll(); window.__toastLog.length = 0; }, { ...START, ...over, flags: { ...START.flags, ...(over.flags || {}) }, vars: { ...START.vars, ...(over.vars || {}) } });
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
      try { await d.shot(`secrets_fail_${name}`, { freeze: false }); } catch { /* the page may be gone */ }
    } finally { report.sections[name] = { title, ok: failures.length === before, ms: Date.now() - t0 }; }
  };
  const said = (from, who, text) => d.seen.slice(from).some((l) => l.who === who && l.text.includes(text));

  try {
    await secrets.boot();

    // ==== A: the operator door ==================================================================================
    await section('A', 'the operator door', async () => {
      let p = await load({ map: 'rail_car', x: 56, y: 7, facing: 'right' });
      await ev(() => window.__slime.addParty('ryan'));
      // The first visit is what it always was: a knock, and a knock back in 7/8.
      let s0 = d.seen.length;
      pick('Knock', 'Knock');
      await press('confirm');
      p = await driveIdle('A the first knock');
      const first = d.menus[d.menus.length - 1];
      check('A the first visit offers Knock and Don\'t, and nothing else', first.labels.join('|') === 'Knock|Don\'t', first.labels);
      check('A a knock comes back in 7/8, and Ryan counts it', p.snap.flags.knockedOperator === true && said(s0, 'narrator', 'Someone knocks back. In 7/8.') && said(s0, 'ryan_caption', "[It's 7/8.]"), d.seen.slice(s0).map((l) => l.text));

      // After a knock there are wheels. The form number is on every page of the booklet.
      s0 = d.seen.length;
      pick('Knock', 'Turn the wheels');
      secrets.plan.push({ type: 'dial', value: '13-B' });
      await press('confirm');
      p = await driveIdle('A the wheels');
      const second = d.menus[d.menus.length - 1];
      const dial = secrets.dials[secrets.dials.length - 1];
      check('A after a knock the door offers the wheels', second.labels.join('|') === 'Knock|Turn the wheels|Don\'t', second.labels);
      check('A a brass plate, FORM NUMBER, four wheels that start on 0', said(s0, 'narrator', 'A brass plate under the handle. FORM NUMBER. Four wheels.') && !!dial && dial.label === 'FORM NUMBER' && dial.wheels === 4 && dial.start === '0000' && dial.entered === '13-B', dial);
      check('A 13-B: the latch gives, and the cab is one seat with nobody in it', said(s0, 'narrator', 'The latch gives.') && said(s0, 'narrator', 'The cab. One seat. Nobody in it.') && said(s0, 'narrator', 'The throttle is taped forward.'), d.seen.slice(s0).map((l) => l.text));
      check('A Phoenix was right and does not feel better', said(s0, 'phoenix', 'My brain thinks I was right. My brain thinks I do not feel better.'));
      check('A the sticker off the dash: NOBODY IS DRIVING, in the bag', has(p.snap, 'sticker_nobody_driving') && (await toasts(d)).includes('Got NOBODY IS DRIVING.') && p.snap.flags.cabOpen === true, { inv: p.snap.inventory.map((e) => e.id), toasts: await toasts(d) });
      check('A something knocks under the floor, in 7/8', said(s0, 'narrator', 'Something knocks. Under the floor. In 7/8.'));
      // The sticker is a sticker: SPD +2 on whoever wears it.
      const piece = await ev(() => window.__slime.state.party.equipment.sticker_nobody_driving);
      check('A it is a sticker, and it is SPD +2', !!piece && piece.slot === 'sticker' && piece.bonus.spd === 2 && Object.keys(piece.bonus).length === 1 && piece.name === 'NOBODY IS DRIVING', piece);

      // The door is open now, and says so. It still takes a knock.
      s0 = d.seen.length;
      pick('Knock', "Don't");
      await press('confirm');
      p = await driveIdle('A the open door');
      check('A afterwards the door reads: It is open. Nobody minds.', said(s0, 'narrator', 'OPERATOR ONLY. It is open. Nobody minds.') && d.menus[d.menus.length - 1].labels.join('|') === 'Knock|Don\'t', d.seen.slice(s0).map((l) => l.text));

      // A knock in thirteen: 1, 4, 7, 10, 12, the dark squares on page 13.
      s0 = d.seen.length;
      const c0 = d.cards.length;
      pick('Knock', 'Knock');
      secrets.plan.push({ type: 'knock', steps: WANT_13 });
      await press('confirm');
      p = await driveIdle('A the knock in thirteen', { timeout: 60_000 });
      const kn = secrets.knocks[secrets.knocks.length - 1];
      check('A the bar is thirteen steps, and the five knocks land on 1, 4, 7, 10 and 12', !!kn && kn.steps === 13 && kn.pressed.join() === WANT_13.join(), kn);
      check('A someone knocks back, in thirteen', said(s0, 'narrator', 'Someone knocks back. In thirteen.') && !said(s0, 'narrator', 'In 7/8.'), d.seen.slice(s0).map((l) => l.text));
      check('A Phoenix hears that it was not 7/8, and Ryan cannot count it', said(s0, 'phoenix', 'My brain thinks that was not 7/8.') && said(s0, 'ryan_caption', "[I can't count that.]"));
      const slip = d.cards.slice(c0).find((c) => c.type === 'insert');
      check('A a slip comes under the door: TRANSFER. GOOD FOR ONE RIDE. NOT VALID IN 4/4.', !!slip && /TRANSFER\. GOOD FOR ONE RIDE\. NOT VALID IN 4\/4\./.test([slip.sprite, ...(slip.lines || [])].join(' ').replace(/\s+/g, ' ')), slip);
      check('A the Transfer is in the bag', qty(p.snap, 'transfer') === 1 && p.snap.flags.knockedThirteen === true && (await toasts(d)).includes('Got a Transfer.'), await toasts(d));

      // Fare Compliance reads it and leaves. Full XP, no money.
      const before = { money: p.snap.money, xp: p.snap.party.find((m) => m.id === 'lucky').xp };
      brain.plan = { cmd: 'item', entry: 'transfer', target: 'fare' };
      d.resetPlan();
      await ev(() => { window.__fight = window.__slime.startBattle('rail_fare'); });
      await drive('A the fight opens', (q) => q.scene === 'Battle', { predFirst: true });
      p = await drive('A the fight is over', (q) => idleOnMap(q), { timeout: 60_000 });
      brain.plan = { cmd: 'strum' };
      const used = d.battleLog.filter((b) => b.id === 'rail_fare');
      const after = { money: p.snap.money, xp: p.snap.party.find((m) => m.id === 'lucky').xp };
      check('A shown the Transfer, Fare Compliance leaves on the first turn', used.length === 1 && used[0].cmd === 'item' && used[0].entry === 'transfer' && qty(p.snap, 'transfer') === 0, used);
      check('A full XP and no money', after.xp > before.xp && after.money === before.money, { before, after });
    });

    // ==== B: Section 13 =========================================================================================
    await section('B', 'Section 13', async () => {
      let p = await load({ map: 'extreme_noise', x: 14, y: 8, facing: 'right' });
      const dog = ent(p, 'bajonka');
      check('B Bajonka is at the local bin with the clipboard', !!dog && dog.type === 'save', p.entities.map((e) => e.id));
      const s0 = d.seen.length;
      for (let i = 1; i <= 12; i++) p = await saveAt(d, dog, `B save ${i}`);
      check('B twelve saves in a row: a clipboard, and nothing else', p.snap.vars.saveRun && p.snap.vars.saveRun.n === 12 && !has(p.snap, 'section_13') && !p.snap.flags.section13 && !said(s0, 'narrator', 'A page. It is warm.'), p.snap.vars.saveRun);
      const faced = ent(p, 'bajonka').facing;
      let sawPage = null;
      let dark = false;
      const c0 = d.cards.length;
      await press('confirm');
      p = await drive('B the thirteenth', (q) => { const pg = ent(q, 'section13_page'); if (pg) sawPage = { x: pg.x, y: pg.y }; return idleOnMap(q) && q.snap.flags.section13 === true; }, { timeout: 60_000, predFirst: true });
      const seenDark = await x();
      dark = seenDark.blackouts === 1;
      check('B the thirteenth: the lights go out, once', dark, seenDark.blackouts);
      check('B what a dog would not do is done in the dark: the page is put down, and she turns, with the lights out', seenDark.dark.length === 2 && seenDark.dark.every((c) => c.dark) && seenDark.dark.map((c) => c.cmd).sort().join() === 'face,spawn', seenDark.dark);
      const toPage = sawPage ? (sawPage.x > dog.x ? 'right' : sawPage.x < dog.x ? 'left' : sawPage.y > dog.y ? 'down' : 'up') : null;
      const awayFrom = { right: 'left', left: 'right', up: 'down', down: 'up' }[toPage];
      check('B a page is on the floor beside her when the lights come up, on a tile nobody is standing on', !!sawPage && Math.abs(sawPage.x - dog.x) + Math.abs(sawPage.y - dog.y) === 1 && !(sawPage.x === p.player.x && sawPage.y === p.player.y), { sawPage, dog: [dog.x, dog.y] });
      check('B and she is looking the other way', ent(p, 'bajonka').facing === awayFrom && faced === 'down', { toPage, facing: ent(p, 'bajonka').facing, faced });
      check('B "A page. It is warm."', said(s0, 'narrator', 'A page. It is warm.'));
      check('B Section 13 is in the bag, and the page is off the floor', has(p.snap, 'section_13') && !ent(p, 'section13_page') && (await toasts(d)).includes('Got Section 13.'), await toasts(d));
      check('B nobody says a word about it, and she does nothing a dog would not, in the light', d.seen.slice(s0).every((l) => l.who === 'narrator') && d.cards.slice(c0).every((c) => c.type !== 'insert'), d.seen.slice(s0).map((l) => `${l.who}: ${l.text}`));
      const saved = await ev(() => JSON.parse(localStorage.getItem('smfos.save.1') || 'null'));
      check('B the thirteenth save itself was made first', !!saved && saved.map === 'extreme_noise' && saved.vars.saveRun.n === 13, saved && saved.vars.saveRun);

      // The clipboard: a sheet after the LEDGER, in the handbook's print.
      pick('Items', 'Tabs');
      await press('menu');
      await drive('B the clipboard', (q) => !!q.ui && !!q.ui.top && q.ui.top.type === 'tabs' && q.ui.top.state === 'open', { predFirst: true, timeout: 20_000 });
      let t = await secrets.until('B the clipboard', (q) => q.top && q.top.type === 'tabs' && q.top.state === 'open');
      check('B the clipboard has a SECTION 13 sheet, last', t.top.sheets[t.top.sheets.length - 1] === 'section13' && t.top.sheets.indexOf('ledger') === t.top.sheets.length - 2, t.top.sheets);
      for (let i = 0; i < t.top.sheets.length && t.top.sheet !== 'section13'; i++) { await press('right'); t = await secrets.until('B the next sheet', (q) => q.top && q.top.type === 'tabs'); }
      check('B it is headed RETURNS, the N is the pink letter, and it has the handbook\'s five lines', t.top.sheet === 'section13' && t.top.section13 && t.top.section13.head === 'RETURNS' && t.top.section13.head[t.top.section13.pink] === 'N' && t.top.section13.lines === 5, t.top.section13);
      const text = await ev(() => window.__slime.services.ui._stack.map((w) => (w.objs || []).map((o) => o.text || '').join(' ')).join(' '));
      check('B the sheet says what the handbook says', ['Personnel are not returnable.', 'Personnel may return.', 'The window is not lit.', 'Bring all eight mikes.', 'Do not sign for anyone else.'].every((l) => text.replace(/\s+/g, ' ').includes(l)), text.slice(0, 600));
      await d.shot('secrets_section13', { freeze: false });
      await press('cancel');
      uiPlan.push({ match: (l) => l[0] === 'Items', pick: 'cancel' });
      p = await driveIdle('B the clipboard is put away');

      // It happens once.
      const s1 = d.seen.length;
      for (let i = 1; i <= 14; i++) p = await saveAt(d, dog, `B save again ${i}`);
      check('B thirteen more saves are thirteen more saves', qty(p.snap, 'section_13') === 1 && !said(s1, 'narrator', 'A page. It is warm.'), qty(p.snap, 'section_13'));
    });

    // ==== C: the special order ==================================================================================
    await section('C', 'the special order', async () => {
      let p = await load({ map: 'extreme_noise', x: 4, y: 5, facing: 'up' });
      // The first time at the counter is the binder and the shop, as it always was.
      await press('confirm');
      p = await driveIdle('C the first time at the counter');
      check('C the first visit is the shop', p.snap.flags.metVolunteer === true && d.menus[d.menus.length - 1].labels[0] === 'BUY', d.menus[d.menus.length - 1].labels);
      const s0 = d.seen.length;
      const c0 = d.cards.length;
      pick('Shop', 'Special order');
      secrets.plan.push({ type: 'dial', value: 'DALE NIXON' });
      await press('confirm');
      p = await driveIdle('C the special order', { timeout: 60_000 });
      const m = d.menus[d.menus.length - 1];
      const dial = secrets.dials[secrets.dials.length - 1];
      check('C the volunteer takes special orders', m.labels.includes('Special order') && m.labels[m.labels.length - 1] === 'Bye', m.labels);
      check('C a pad of slips, ARTIST, ten wheels that start blank', said(s0, 'narrator', 'A pad of slips. SPECIAL ORDERS. PRINT CLEARLY.') && !!dial && dial.label === 'ARTIST' && dial.wheels === 10 && dial.start === '' && dial.entered === 'DALE NIXON', dial);
      check('C "Everything he\'s on? That\'s the store."', said(s0, 'volunteer', "Everything he's on? That's the store."));
      const slip = d.cards.slice(c0).find((c) => c.type === 'insert');
      check('C the slip: ARTIST: DALE NIXON. TITLE: ALL. DEPOSIT: $0. READY: WHEN HE IS.', !!slip && /SPECIAL ORDER\. ARTIST: DALE NIXON\. TITLE: ALL\. DEPOSIT: \$0\. READY: WHEN HE IS\./.test([slip.sprite, ...(slip.lines || [])].join(' ').replace(/\s+/g, ' ')), slip);
      check('C the slip is in the bag, and it cost nothing', has(p.snap, 'special_order_slip') && p.snap.flags.specialOrderNixon === true && p.snap.money === START.money, { money: p.snap.money });
      const desc = await ev(() => window.__slime.state.inventory.items.special_order_slip.desc);
      check('C it reads READY: WHEN HE IS.', desc === 'READY: WHEN HE IS.', desc);
    });

    // ==== D: the price gun and the JUKEBOX ======================================================================
    await section('D', 'the price gun', async () => {
      await ev(() => { localStorage.removeItem('smfos.meta'); });
      let t = await secrets.title();
      check('D the title page has no JUKEBOX', !t.top.labels.includes('JUKEBOX'), t.top.labels);
      // Cancel, held for three seconds.
      await ev(() => { window.__slime.hold('cancel', 3400); });
      t = await secrets.until('D the dial', (q) => q.top && q.top.type === 'dial' && q.top.state === 'open', 8000);
      check('D cancel held on the title page: ITEM NO., thirteen wheels', t.top.label === 'ITEM NO.' && t.top.wheels === 13 && t.top.value === '0000000000000', t.top);
      await ev(() => window.__slime.services.input.releaseAll());
      await secrets.enter('0312882112138');
      t = await secrets.until('D the title page again', (q) => q.top && q.top.type === 'menu' && q.top.state === 'open' && q.top.labels[0] === 'New Game');
      check('D the barcode off the back cover: a JUKEBOX row', t.top.labels.includes('JUKEBOX') && t.jukebox === true && t.sfx.includes('register'), { labels: t.top.labels, sfx: t.sfx });
      // The list: what this machine has heard.
      await secrets.rowTo('JUKEBOX');
      await press('confirm');
      t = await secrets.until('D the JUKEBOX', (q) => q.top && q.top.type === 'jukebox' && q.top.state === 'open');
      check('D it lists what this machine has heard, by title', t.top.rows.length >= 1 && t.top.rows.some((r) => r.title === 'Slime Monsters from Outer Space') && t.top.rows.every((r) => r.title && r.credit), t.top.rows);
      check('D the band plays its own bass; everything else is Dale Nixon', t.top.rows.every((r) => r.credit === (/^band_/.test(r.id) ? 'BASS: PHOENIX' : 'BASS: DALE NIXON')), t.top.rows);
      await d.shot('secrets_jukebox', { freeze: false });
      const last = t.top.rows.length - 1;
      for (let i = 0; i < last; i++) await press('down');
      await press('confirm');
      t = await secrets.until('D a song plays', (q) => q.top && q.top.type === 'jukebox' && q.top.playing === q.top.rows[q.top.cursor].id);
      check('D confirm plays the row it is on', t.top.cursor === last && t.music === t.top.rows[last].id, { music: t.music, cursor: t.top.cursor });
      await press('cancel');
      t = await secrets.until('D the title page', (q) => q.top && q.top.type === 'menu' && q.top.labels[0] === 'New Game');
      check('D put away, the title song is back', t.music === 'title', t.music);
      // It is kept on this machine.
      t = await secrets.title();
      check('D the row is still there after the page is loaded again', t.top.labels.includes('JUKEBOX'), t.top.labels);
    });

    // ==== E: 8:51 ===============================================================================================
    await section('E', '8:51', async () => {
      game.url = `${baseUrl}&clock=20:51`;
      await secrets.boot();
      let p = await load({ map: 'extreme_noise', x: 4, y: 7, facing: 'down' });
      const under = p.music;
      let rows = null;
      uiPlan.push({ match: (l) => l[0] === 'Items', pick: (l) => l.indexOf('Options') }, { match: (l) => /^TIMING/.test(l[0]), pick: (l) => { rows = l; return l.indexOf('IT IS 8:51.'); } });
      await press('menu');
      p = await drive('E the row is pressed', (q) => q.music === 'eight_fifty_one', { predFirst: true, timeout: 20_000 });
      check('E at 20:51 the blank row reads IT IS 8:51.', !!rows && rows.includes('IT IS 8:51.') && !rows.some((l) => !l.trim()), rows);
      const song = await x();
      check('E confirm plays a song: one instrument and the room, 85 BPM, 51 seconds, once', p.music === 'eight_fifty_one' && song.song && song.song.bpm === 85 && song.song.loop === false && Math.round(song.song.duration) === 51 && song.song.channels.join() === 'guitar,room', song.song);
      let hint = null;
      uiPlan.push({ match: (l) => /^TIMING/.test(l[0]), pick: (l) => { hint = l.indexOf('IT IS 8:51.'); return l.indexOf('BACK'); } }, { match: (l) => l[0] === 'Items', pick: 'cancel' });
      const hintText = await ev(() => { const st = window.__slime.services.ui._stack; const w = st[st.length - 1]; return w && w.hintText ? w.hintText.text : null; });
      check('E the hint under it reads Again.', hintText === 'Again.', hintText);
      p = await driveIdle('E back out');
      check('E it plays while Options is open, and the room\'s song comes back after', p.music === under && under !== 'eight_fifty_one' && hint >= 0, { music: p.music, under });
      const heard = await ev(() => window.__slime.settings.heard);
      check('E it joins the songs this machine has heard', heard.includes('eight_fifty_one'), heard);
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
