#!/usr/bin/env node
// Every menu fits on the screen (docs/ARCHITECTURE.md section 12.2), in a real browser, on a save that holds everything:
// one of every item, all six pause pages with something on them, every shop, a clipboard with every row it can have, and
// as many people in the band as the debug menu can put there. On each page the cursor walks every row, and at every stop
// the page is measured:
//   - every window, word and picture is inside the 256x224 screen;
//   - no line of words runs out of the window it starts in, or into another line;
//   - a list's hint does not lie over the list, and all of it is there.
// It also opens every choice in every script, every list in a fight, and the SET BREAK window after a whole band levels. Zero console errors. Builds with Vite unless EXPLORE_KEEP_DIST=1.
//
//   node tests/menufit.mjs          MENUFIT_SHOTS=1 also saves a picture of every page

import path from 'node:path';
import { readFileSync, readdirSync } from 'node:fs';
import { ROOT, SHOTS, openGame, sleep } from './lib/harness.mjs';

const START = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch10_start.json'), 'utf8'));
const SHOTS_ON = process.env.MENUFIT_SHOTS === '1';
const results = [];
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, detail: ok ? undefined : detail }); process.stderr.write(`[menufit] ${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` ${JSON.stringify(detail)}`}\n`); };

/** Every `choice` in the scripts, as its rows: `[file, options]`. */
function allChoices() {
  const dir = path.join(ROOT, 'src', 'data', 'scripts');
  const out = [];
  const walk = (o, file) => {
    if (Array.isArray(o)) { for (const v of o) walk(v, file); return; }
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o.choice)) out.push([file, o.choice.map((c) => ({ label: String(c.text ?? ''), hint: c.hint || null, disabled: !!c.disabled, gray: !!c.gray, loud: c.loud || 0 }))]);
    for (const v of Object.values(o)) walk(v, file);
  };
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.json'))) walk(JSON.parse(readFileSync(path.join(dir, f), 'utf8')), f);
  return out;
}

/** Runs in the page once: `window.__fit` measures what is up, and walks it. */
function install() {
  const s = window.__slime;
  const W = 256, H = 224;
  const isWindow = (o) => typeof o.fullW === 'number' && typeof o.fullH === 'number' && typeof o.baseY === 'number';
  const isText = (o) => typeof o.text === 'string' && (o.type === 'Text' || o.type === 'BitmapText');
  /** Where the ink of a line can be: its rows and columns, without the texture's own padding. */
  const inkBox = (o) => {
    const small = o.type === 'BitmapText';
    const size = small ? 8 : parseInt(o.style.fontSize, 10) || 8;
    const pitch = small ? 6 * (o.scaleX || 1) : size * (o.scaleX || 1);
    const rows = o.text.split('\n').map((l) => l.trimEnd());
    while (rows.length > 1 && !rows[rows.length - 1]) rows.pop();
    const b = o.getBounds();
    const w = Math.max(...rows.map((r) => r.length)) * pitch;
    const rowH = rows.length > 1 ? (b.height - size) / Math.max(1, o.text.split('\n').length - 1) : 0;
    return { x: b.x, y: b.y, w: Math.min(b.width || w, w), h: Math.min(b.height, size + rowH * (rows.length - 1)) };
  };
  const measure = () => {
    const bad = [];
    const ui = s.services.ui;
    const list = (scene, from) => scene.children.list.filter((o) => o.visible && o.alpha > 0 && o.depth >= from);
    const groups = [[list(ui, 901), 'ui']];
    if (s.scene() === 'Battle' && s.battle) groups.push([list(s.battle, 400).filter((o) => o.scrollFactorX === 0 || isWindow(o) || isText(o)), 'fight']);
    for (const [objs, where] of groups) {
      const wins = objs.filter(isWindow);
      const off = (b) => b.x < -0.01 || b.y < -0.01 || b.x + b.w > W + 0.01 || b.y + b.h > H + 0.01;
      for (const w of wins) {
        const b = { x: w.x, y: w.baseY, w: w.fullW, h: w.fullH };
        if (off(b)) bad.push(`${where}: a window off the screen, ${b.x},${b.y} ${b.w}x${b.h}`);
      }
      const lines = [];
      for (const o of objs) {
        if (isWindow(o)) continue;
        if (isText(o)) {
          if (!o.text.trim()) continue;
          const b = inkBox(o);
          const at = `"${o.text.replace(/\n/g, ' / ').slice(0, 44)}" at ${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)}x${Math.round(b.h)}`;
          if (off(b)) { bad.push(`${where}: words off the screen, ${at}`); continue; }
          for (const l of lines) if (l.depth === o.depth && !o.text.includes('\n') && !l.many && Math.min(b.x + b.w, l.x + l.w) - Math.max(b.x, l.x) > 2 && Math.min(b.y + b.h, l.y + l.h) - Math.max(b.y, l.y) > 2) bad.push(`${where}: words over words, ${at} and "${l.text}"`);
          lines.push({ ...b, depth: o.depth, text: o.text, many: o.text.includes('\n') });
          // The window it starts in: the top-most one under it, on the same page, that holds its first letter.
          const home = wins.filter((w) => w.depth <= o.depth && o.depth - w.depth <= 3 && b.x >= w.x && b.x < w.x + w.fullW && b.y + 3 >= w.baseY && b.y + 3 < w.baseY + w.fullH).sort((p, q) => q.depth - p.depth)[0];
          if (home && (b.x + b.w > home.x + home.fullW - 3 || b.y + b.h > home.baseY + home.fullH - 2)) bad.push(`${where}: words out of their window, ${at}, window ${home.x},${home.baseY} ${home.fullW}x${home.fullH}`);
        } else if (o.type === 'Image' || o.type === 'Sprite') {
          const b = o.getBounds();
          if (off({ x: b.x, y: b.y, w: b.width, h: b.height })) bad.push(`${where}: a picture off the screen, ${o.texture.key} at ${Math.round(b.x)},${Math.round(b.y)} ${b.width}x${b.height}`);
        }
      }
    }
    const top = ui._stack[ui._stack.length - 1];
    if (top && top.win && top.hintWin && top.hintWin.visible && top.hint && !top.hintBox) {
      const a = top, b = top.hint;
      if (b.y < a.y + a.h && a.y < b.y + b.h && b.x < a.x + a.w && a.x < b.x + b.w) bad.push(`the hint lies over the list: list ${a.y}+${a.h}, hint ${b.y}+${b.h}`);
    }
    if (top && top.items && top.hintText && !top.note) {
      const it = top.items[top.selected];
      const words = (t) => t.split(/\s+/).filter(Boolean).join(' ');
      if (it && it.hint && !words((top.hintSmall || top.hintText).text).endsWith(words(it.hint))) bad.push(`a hint is cut: "${it.label}": "${it.hint}" reads "${words((top.hintSmall || top.hintText).text)}"`);
    }
    return bad;
  };
  const top = () => s.services.ui.debugState().top;
  /** Every row of the page that is up, by `keys`, measured at each stop. Returns what was wrong, each thing once. */
  const walk = async (steps = 0, keys = ['down']) => {
    const bad = new Set(measure());
    const t = top();
    const n = steps || (t && (Array.isArray(t.items) ? t.items.length : t.items)) || 12;
    for (const k of keys) for (let i = 0; i < n; i++) {
      s.services.ui.press(k);
      await s.steps(1);
      for (const b of measure()) bad.add(b);
    }
    return [...bad];
  };
  window.__fit = { measure, walk, top };
}

async function main() {
  const g = await openGame({ name: 'menufit', query: '?fast=1&mute=1&debug=1' });
  const { page } = g;
  const top = () => page.evaluate(() => window.__fit.top());
  const press = (k) => page.evaluate(async (a) => { window.__slime.services.ui.press(a); await window.__slime.steps(3); }, k);
  const until = async (label, pred, ms = 15_000) => {
    const t0 = Date.now();
    for (;;) {
      const t = await top();
      if (pred(t)) return t;
      if (Date.now() - t0 > ms) throw new Error(`timed out: ${label} ${JSON.stringify(t)}`);
      await sleep(30);
    }
  };
  const open = (label, type = null) => until(label, (t) => t && (!type || t.type === type) && (t.state === 'open' || t.state === undefined));
  /** The list that is up and holds a row starting with `text`: put the cursor there and confirm. */
  const pick = async (text) => {
    await until(`a list with ${text}`, (t) => t && t.type === 'menu' && t.state === 'open' && t.labels.some((l) => l.startsWith(text)));
    for (let i = 0; i < 300; i++) { const t = await top(); if (t.labels[t.selected].startsWith(text)) break; await press('down'); }
    await press('confirm');
  };
  const fits = async (name, steps = 0, keys = ['down']) => {
    const shot = (tag) => page.screenshot({ path: path.join(SHOTS, `fit_${name.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}${tag}.png`) });
    await sleep(60);
    if (SHOTS_ON) await shot('');
    const bad = await page.evaluate(([n, k]) => window.__fit.walk(n, k), [steps, keys]);
    if (SHOTS_ON) await shot('_end');
    check(`${name}: on the screen`, bad.length === 0, bad.slice(0, 6));
  };
  const run = (cmds) => page.evaluate((c) => { window.__ran = false; window.__slime.explore().runner.exec(c, {}).then(() => { window.__ran = true; }); return true; }, cmds);
  /** Back out of whatever is open until the map is quiet. */
  const out = async (label) => {
    for (let i = 0; i < 300; i++) {
      const q = await page.evaluate(() => ({ scene: window.__slime.scene(), idle: window.__slime.idle(), type: (window.__fit.top() || {}).type || null }));
      if (q.scene === 'Explore' && q.idle && !q.type) return;
      if (q.scene === 'Menu' && !q.type) { await sleep(40); continue; }
      await press(q.type === 'menu' || q.type === 'say' ? 'cancel' : 'confirm');
      if (q.type === 'say') await press('confirm');
      await sleep(20);
    }
    throw new Error(`never got out: ${label}`);
  };
  const boot = async () => {
    await page.goto(g.url);
    await page.waitForFunction(() => window.__slime && window.__slime.isReady, null, { timeout: 30_000 });
    await page.evaluate(install);
  };
  const loadFull = async () => {
    await page.evaluate((save) => window.__slime.loadSave(save), START);
    await sleep(300);
    for (let i = 0; i < 100; i++) { const t = await top(); if (!t && await page.evaluate(() => window.__slime.idle())) break; await press('confirm'); await sleep(30); }
    await page.evaluate(async () => {
      const s = window.__slime;
      const { state } = s;
      await s.warp('dev_ext', 3, 5, 'up');
      for (const id of Object.keys(state.inventory.items)) if (!state.inventory.count(id)) s.give(id, 12);
      s.setMoney(99999);
      state.scrap = 999;
      state.vars.noise = 0;
      // Every clause, cover and page there is.
      state.vars.terms = Object.keys(((s.services.data.terms || {}).clauses) || {}).length ? Object.keys(s.services.data.terms.clauses) : state.vars.terms;
      for (let n = 1; n <= 12; n++) state.vars.lyrics[`ch${n}`] = 0;
      for (const f of ['ch07_termsOn', 'ch09_invoiced']) state.set(`flags.${f}`, true);
      s.addParty('shannon');
      // Everybody wears the longest names there are, and Lucky's guitar has the second sticker.
      const eq = state.party.equipment;
      for (const m of state.party.members) {
        for (const slot of ['instrument', 'rig', 'wear', 'sticker']) {
          const mine = Object.entries(eq).filter(([, e]) => e.slot === slot && (!e.who || [].concat(e.who).includes(m.id) || [].concat(e.who).includes('any')));
          mine.sort((a, b) => ((b[1].stickers || 0) - (a[1].stickers || 0)) || (b[1].name.length - a[1].name.length));
          if (mine.length) m.equip[slot] = mine[0][0];
        }
        if (eq[m.equip.instrument] && eq[m.equip.instrument].stickers > 1) m.equip.sticker2 = m.equip.sticker;
        m.xp += 0; m.chops = 24;
      }
      state.party.healAll();
    });
    await sleep(200);
    await out('settling');
  };

  /** The pause menu, page by page. */
  const pause = async () => {
    const who = 'pause';
    await page.keyboard.press('KeyC');
    let t = await open('the pause menu', 'menu');
    const rows = t.labels;
    check('the pause menu has every row', rows.length === 13, rows);
    await fits(`${who} main list`);
    for (const [row, type, steps, keys] of [['Items', 'menu', 0, ['down']], ['Terms', 'terms', 40, ['down']], ['Tabs', 'tabs', 14, ['down', 'right', 'down']], ['Zine', 'zine', 14, ['down', 'left', 'down']], ['Lyrics', 'lyrics', 12, ['down']], ['Longbox', 'longbox', 10, ['right']], ['Practice', 'practice', 8, ['down', 'right', 'down']], ['Status', 'status', 8, ['right']], ['Options', 'menu', 0, ['down']]]) {
      if (!rows.includes(row)) continue;
      await pick(row);
      await open(row, type);
      await fits(`${who} ${row}`, steps, keys);
      if (row === 'Items') {
        await pick('Pizza Slice');
        await until('who gets it', (q) => q && q.title && q.title.startsWith('Pizza'));
        await fits(`${who} Items, on whom`);
        await press('cancel');
        await until('the bag', (q) => q && q.title === 'ITEMS' && q.state === 'open');
      }
      await press('cancel');
      await until(`back from ${row}`, (q) => q && q.type === 'menu' && q.labels.includes('Quit') && q.state === 'open');
    }
    // Every member's riffs, then every member's slots, and every piece for each slot.
    await pick('Riffs');
    const n = await page.evaluate(() => window.__slime.state.party.members.length);
    for (let i = 0; i < n; i++) { await until('RIFFS', (q) => q && q.title === 'RIFFS' && q.state === 'open'); await fits(`${who} Riffs ${i + 1}`); await press('right'); }
    await press('cancel');
    await pick('Equip');
    await until('EQUIP', (q) => q && q.title === 'EQUIP' && q.state === 'open');
    await fits(`${who} Equip`);
    const names = (await top()).labels.slice(0, n);
    for (const name of names) {
      await pick(name);
      t = await until(`${name}'s slots`, (q) => q && q.title === '' && q.labels.includes('Optimize') && q.state === 'open');
      await fits(`${who} Equip ${name}`);
      if (name === names[0]) {
        for (const slot of t.labels.filter((l) => l !== 'Optimize')) {
          await pick(slot);
          const q = await open('pieces', 'menu');
          if (q.labels.includes('Optimize')) continue;
          await fits(`${who} Equip ${name} ${slot.split(':')[0]}`);
          await press('cancel');
          await until('the slots', (r) => r && r.labels.includes('Optimize') && r.state === 'open');
        }
      }
      await press('cancel');
      await until('EQUIP', (q) => q && q.title === 'EQUIP' && q.state === 'open');
    }
    await press('cancel');
    await pick('Quit');
    await until('the question', (q) => q && q.labels && q.labels[0] === 'Quit to title' && q.state === 'open');
    await fits(`${who} Quit`);
    await press('cancel');
    await until('back', (q) => q && q.labels && q.labels.includes('Items') && q.state === 'open');
    await press('cancel');
    await out('the pause menu');
  };

  try {
    await boot();
    await page.evaluate(() => window.__slime.textInstant(true));
    await loadFull();
    await pause();

    // ---- the shops ----
    const shops = await page.evaluate(() => Object.keys(window.__slime.services.data.shops || window.__slime.explore().runner.shops));
    check('there are shops', shops.length >= 8, shops);
    for (const id of shops) {
      await run([{ shop: id }]);
      let t = await until(`${id}`, (q) => q && q.labels && q.labels.includes('BUY') && q.state === 'open');
      const sells = t.labels.includes('SELL');
      await fits(`shop ${id}`);
      for (const side of sells ? ['BUY', 'SELL'] : ['BUY']) {
        await pick(side);
        t = await until(`${id} ${side}`, (q) => q && ((q.type === 'menu' && !q.labels.includes('LEAVE') && q.state === 'open') || q.type === 'say'));
        if (t.type === 'say') { await press('confirm'); continue; }
        await fits(`shop ${id} ${side}`);
        // How many: the first row that asks.
        for (let i = 0; i < t.items; i++) {
          await press('confirm');
          await sleep(30);
          const q = await top();
          if (q && q.labels && /^x1 /.test(q.labels[0])) { await fits(`shop ${id} ${side}, how many`); await press('cancel'); break; }
          await until('the list again', (r) => r && r.type === 'menu' && r.state === 'open' && !r.labels.includes('LEAVE'));
          await press('down');
        }
        await until('the list', (q) => q && q.type === 'menu' && q.state === 'open' && !/^x1 /.test(q.labels[0]));
        await press('cancel');
        await until('the counter', (q) => q && q.labels && q.labels.includes('BUY') && q.state === 'open');
      }
      await press('cancel');
      await out(id);
    }

    // ---- the clipboard, with every row it can have ----
    await page.evaluate(() => { const s = window.__slime; for (let n = 1; n <= 9; n++) s.state.save(n); });
    await run([{ save: { prompt: 'INITIAL HERE TO ACKNOWLEDGE RHYTHM SECTION' } }]);
    let t = await until('the clipboard', (q) => q && q.labels && q.labels.includes('DECLINE') && q.state === 'open');
    check('the clipboard has COVER, READ, WELD and REARRANGEMENT', ['COVER', 'READ', 'WELD', 'REARR'].every((r) => t.labels.some((l) => l.startsWith(r))), t.labels);
    await fits('clipboard');
    // The prompt stays put and whole while the pages scroll under it.
    const prompt = await page.evaluate(async () => {
      const s = window.__slime;
      const cut = [];
      for (let i = 0; i < window.__fit.top().labels.length; i++) {
        const words = s.services.ui.children.list.filter((o) => o.visible && typeof o.text === 'string').map((o) => o.text.trim());
        for (const w of ['INITIAL HERE TO', 'ACKNOWLEDGE RHYTHM SECTION']) if (!words.includes(w)) cut.push([i, w]);
        s.services.ui.press('down');
        await s.steps(1);
      }
      return cut;
    });
    check('clipboard: the prompt is whole on every row', prompt.length === 0, prompt.slice(0, 6));
    for (const [row, type, steps, keys] of [['COVER', 'menu', 0, ['down']], ['REARR', 'menu', 0, ['down']], ['WELD', null, 12, ['down', 'right', 'down']]]) {
      await pick(row);
      await until(row, (q) => q && q.state === 'open' && !(q.labels && q.labels.includes('DECLINE')) && (!type || q.type === type));
      await fits(`clipboard ${row}`, steps, keys);
      for (let i = 0; i < 8; i++) { const q = await top(); if (q && q.labels && q.labels.includes('DECLINE') && q.state === 'open') break; await press('cancel'); await sleep(60); }
      await until('the clipboard again', (q) => q && q.labels && q.labels.includes('DECLINE') && q.state === 'open');
    }
    await press('cancel');
    await out('the clipboard');

    // ---- every choice in every script ----
    const choices = allChoices();
    const wrong = await page.evaluate(async (all) => {
      const s = window.__slime;
      const bad = [];
      for (const [file, rows] of all) {
        const done = s.services.ui.choice(rows, { cancelIndex: 0 });
        for (let i = 0; i < 20 && !(window.__fit.top() && window.__fit.top().state === 'open'); i++) await s.steps(1);
        const w = await window.__fit.walk(rows.length);
        if (w.length) bad.push([file, rows[0].label, w[0]]);
        s.services.ui.closeAll();
        await done;
      }
      return bad;
    }, choices);
    check(`all ${choices.length} choices in the scripts: on the screen`, choices.length > 80 && wrong.length === 0, wrong.slice(0, 8));

    // ---- the debug menu ----
    await page.keyboard.press('Backquote');
    t = await until('the debug menu', (q) => q && q.title === 'DEBUG' && q.state === 'open');
    await fits('debug');
    for (const row of ['CHAPTER', 'WARP', 'PARTY', 'ITEMS', 'MONEY', 'COUNTERS', 'SAVE']) {
      await pick(row);
      await until(row, (q) => q && q.title === row && q.state === 'open');
      await fits(`debug ${row}`);
      await press('cancel');
      await until('DEBUG', (q) => q && q.title === 'DEBUG' && q.state === 'open');
    }
    await press('cancel');
    await out('the debug menu');

    // ---- in a fight: every list of every member, and the SET BREAK window when five people learn something ----
    await page.evaluate(() => { window.__slime.seed = 7; window.__slime.startBattle('ch09_food_court'); return true; });
    const hudMenu = () => page.evaluate(() => { const b = window.__slime.battle; const m = b && b.hud && b.hud.activeMenu; return m && m.state === 'open' && m.items ? { labels: m.items.map((i) => i.label), at: m.selected, cols: m.cols } : null; });
    const hud = (a) => page.evaluate(async (k) => { window.__slime.battle.hud.onAction(k); await window.__slime.steps(3); }, a);
    const command = async (label) => {
      for (let i = 0; i < 600; i++) { const m = await hudMenu(); if (m && m.cols === 2) return m; if (await top()) await press('confirm'); await sleep(30); }
      throw new Error(`no command window: ${label}`);
    };
    let m = await command('the first turn');
    const measured = async (name, keys) => {
      const bad = await page.evaluate(async (ks) => {
        const seen = new Set(window.__fit.measure());
        for (const k of ks) { window.__slime.battle.hud.onAction(k); await window.__slime.steps(1); for (const x of window.__fit.measure()) seen.add(x); }
        return [...seen];
      }, keys);
      if (SHOTS_ON) await page.screenshot({ path: path.join(SHOTS, `fit_fight_${name.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}.png`) });
      check(`fight ${name}: on the screen`, bad.length === 0, bad.slice(0, 6));
    };
    await measured('command window', ['down', 'right', 'down', 'left', 'down']);
    for (const cmd of ['RIFF', 'NOISE', 'ITEM']) {
      m = await command(cmd);
      const want = m.labels.findIndex((l) => String(l).toUpperCase() === cmd);
      if (want < 0) { check(`fight has ${cmd}`, false, m.labels); continue; }
      for (let i = 0; i < 12; i++) { const q = await hudMenu(); if (q.at === want) break; await hud(q.at % 2 !== want % 2 ? 'right' : 'down'); }
      await hud('confirm');
      let list = null;
      for (let i = 0; i < 60 && !list; i++) { const q = await hudMenu(); if (q && q.cols === 1) list = q; else await sleep(30); }
      if (!list) { check(`fight ${cmd} opens a list`, false, await hudMenu()); break; }
      await measured(cmd, list.labels.map(() => 'down'));
      await hud('cancel');
      await sleep(100);
    }
    // The whole band levels, and each of them learns two things.
    const pages = await page.evaluate(async () => {
      const s = window.__slime;
      const { hud: h, model } = s.battle;
      h.commandMenu = () => new Promise(() => {}); // the fight stands still from here
      h.closeMenus();
      await s.steps(10);
      const levelups = s.state.party.members.map((x) => ({ who: x.id, to: 30, chops: 1, riffs: ['Something With A Long Name', 'Another'] }));
      const words = new Set();
      const bad = new Set();
      let turns = 0;
      let over = false;
      h.rewards({ xp: 9999, money: 9999, scrap: 99, drops: ['pizza_slice', 'hotdish'], levelups }, model).then(() => { over = true; });
      for (let i = 0; i < 400 && !over; i++) {
        await s.steps(1);
        if (!h.activeMenu || h.activeMenu.state !== 'open' || h.activeMenu.items) continue;
        for (const b of window.__fit.measure()) bad.add(b);
        for (const o of s.services.battle.children.list) if (typeof o.text === 'string' && o.depth > 420) words.add(o.text);
        turns++;
        h.onAction('confirm');
      }
      return { over, turns, bad: [...bad], names: levelups.length, told: [...words].filter((w) => / LV 30!/.test(w)).length };
    });
    check('fight SET BREAK: on the screen, on more than one page, and everybody who leveled is named', pages.over && pages.turns > 1 && !pages.bad.length && pages.told === pages.names, pages);

    // ---- the title, its list of pages, and the game over ----
    await page.evaluate(() => { const s = window.__slime; s.state.markCheckpoint(); s.battle.scene.start('GameOver'); });
    await until('TRY AGAIN', (q) => q && q.labels && q.labels.includes('TRY AGAIN') && q.state === 'open');
    await fits('game over');
    await pick('TITLE');
    await until('the title', (q) => q && q.labels && q.labels.includes('Continue') && q.state === 'open');
    await fits('title');
    await pick('Continue');
    t = await until('the pages', (q) => q && q.labels && !q.labels.includes('Continue') && q.state === 'open');
    check('the title lists nine pages', t.labels.length === 9, t.labels);
    await fits('title pages');
    await press('cancel');
    // The four-track: its tapes, its board and a part of each kind, in the longest time signature.
    await until('the title again', (q) => q && q.labels && q.labels.includes('Continue') && q.state === 'open');
    await pick('Four-Track');
    await until('the tapes', (q) => q && q.labels && q.labels.length === 6 && q.state === 'open');
    await fits('four-track tapes');
    await press('confirm');
    await open('the board', 'fourtrack');
    await fits('four-track board', 10, ['down', 'right', 'down']);
    for (const v of ['guitar', 'drums']) {
      await page.evaluate((id) => { const u = window.__slime.services.ui; const w = u._stack[u._stack.length - 1]; w.tape.voices[id].meter = '13/8'; w.tape.key = 3; w.at.row = id === 'guitar' ? 0 : 3; w.at.col = 0; }, v);
      await press('confirm');
      await fits(`four-track ${v}`, 13, ['down', 'right']);
      await press('cancel');
    }
  } catch (err) {
    check('ran to the end', false, String(err && err.stack ? err.stack : err));
    await page.screenshot({ path: path.join(SHOTS, 'fit_error.png') }).catch(() => {});
  }
  const errs = g.failures.concat(g.consoleMessages.filter((m) => m.type === 'error').map((m) => m.text));
  check('zero console errors', errs.length === 0, errs);
  await g.close();
  const failed = results.filter((r) => !r.ok);
  console.log(JSON.stringify({ suite: 'menufit', checks: results.length, failed: failed.length }));
  process.exit(failed.length ? 1 : 0);
}

main();
