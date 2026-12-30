#!/usr/bin/env node
// The battle animations (src/ui/BattleFx.js, src/data/battlefx.json; ARCHITECTURE.md section 8.7), in a real browser:
//   A. Every action the band can take plays in a real fight: strums, riffs, Syncs, NOISE words, items, commands. Each
//      one ends by itself, leaves nothing on the screen and puts every sprite back on its mark.
//      In every Sync the two of them end up beside each other.
//   B. The same for every enemy skill in the game, and for every status mark, hit spark and grid accent.
//   T. The same at Punk 1, 2 and 3, where every action turns into something sillier: every STRUM at every level, every
//      other action at one of them, until every silly bit has had its turn. They end too, leave
//      nothing, and give every body its own size back.
//   C. A fight played with the confirm key: the model's own events reach the player, and between turns nobody is
//      left holding a pose or off their mark.
//   D. The debug menu's ANIMATIONS plays the move that is picked and nothing happens in the fight.
// tests/data.test.mjs holds that every action has a recipe. This holds that every recipe plays.
// Zero console errors throughout. Builds with Vite unless EXPLORE_KEEP_DIST=1. Prints one JSON line.
//
//   node tests/battlefx.mjs

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, SHOTS, openGame, sleep } from './lib/harness.mjs';

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, detail: ok ? undefined : detail }); process.stderr.write(`[battlefx] ${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` ${JSON.stringify(detail)}`}\n`); };
const data = (f) => JSON.parse(readFileSync(path.join(ROOT, 'src', 'data', f), 'utf8'));

/** In the page: play these previews one after another and say what each one left behind. */
async function playAll(rows) {
  const b = window.__slime.battle;
  const where = () => [...b.actors.values()].filter((v) => v.sprite && v.c.present !== false).map((v) => `${v.c.uid} ${v.sprite.x},${v.sprite.y} ${v.sprite.angle} ${v.sprite.alpha} ${v.sprite.visible} ${v.sprite.flipX} ${v.sprite.scaleX}x${v.sprite.scaleY} ${v.root.depth}`).join(' | ');
  const bad = [];
  const n0 = b.fx.count;
  for (const r of rows) {
    const before = where(), cut = b.fx.cut;
    await b.fx.preview(r);
    const after = where();
    if (b.fx.live.size || b.fx.cut !== cut || after !== before) bad.push({ move: `${r.who || ''} ${r.kind}.${r.id ?? r.i}`, left: b.fx.live.size, cut: b.fx.cut - cut, before: after === before ? undefined : before, after: after === before ? undefined : after });
  }
  return { played: b.fx.count - n0, bad };
}

async function main() {
  const g = await openGame({ name: 'battlefx', query: '?fast=1&mute=1&debug=1' });
  const { page } = g;
  const state = () => page.evaluate(() => {
    const s = window.__slime, b = s.battle, ui = s.services.ui;
    const top = ui && ui._stack.length ? ui._stack[ui._stack.length - 1] : null;
    const d = top && typeof top.debugState === 'function' ? top.debugState() : null;
    const m = b && b.hud && b.hud.activeMenu;
    return { command: !!(m && m.items && m.cols > 1 && m.state === 'open'), scene: s.scene(), idle: s.idle(), top: d && d.type, menu: d && d.type === 'menu' ? d : null, open: !!(s.debug && s.debug.open), fight: !!(b && b.fx && b.model && !b.model.ended), errors: [...s.lastErrors] };
  });
  const until = async (label, pred, { ms = 30_000, press = false } = {}) => {
    const t0 = Date.now();
    for (;;) {
      const p = await state();
      if (pred(p)) return p;
      if (Date.now() - t0 > ms) { check(`${label} (timed out)`, false, p); throw new Error(`timed out: ${label}`); }
      if (press) await page.evaluate(() => window.__slime.services.ui.press('confirm'));
      await sleep(40);
    }
  };
  const fight = async (id) => {
    await page.evaluate((e) => { window.__slime.startBattle(e); }, id);
    await until(`${id} is up`, (p) => p.scene === 'Battle' && p.fight && p.command);
  };
  const key = async (k) => { await page.keyboard.press(k); await sleep(60); };
  const pick = async (text) => {
    const p = await until(`menu with ${text}`, (q) => q.menu && q.menu.state === 'open' && q.menu.labels.some((l) => l.startsWith(text)));
    const target = p.menu.labels.findIndex((l) => l.startsWith(text));
    for (let sel = p.menu.selected; sel !== target; sel = (await state()).menu.selected) await key(sel < target ? 'ArrowDown' : 'ArrowUp');
    await key('KeyZ');
    await sleep(120);
  };

  try {
    await page.goto(g.url);
    await page.waitForFunction(() => window.__slime && window.__slime.isReady, null, { timeout: 30_000 });
    const save = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch05_mid.json'), 'utf8'));
    await page.evaluate((o) => { const s = window.__slime; s.textInstant(true); s.seed = 5; s.loadSave(o); }, save);
    await until('Chapter 5 midpoint', (p) => p.scene === 'Explore' && p.idle, { press: true });
    await page.evaluate(() => {
      const s = window.__slime, want = ['lucky', 'phoenix', 'diego', 'sticky'];
      for (const id of want) if (!s.state.party.members.some((m) => m.id === id)) s.addParty(id);
      for (const m of [...s.state.party.members]) if (!want.includes(m.id)) s.removeParty(m.id);
    });

    // ---- A: the band ----
    await fight('hub_goose_pair');
    const band = await page.evaluate(() => window.__slime.battle.fxRows().filter((r) => !r.foe));
    let r = await page.evaluate(playAll, band);
    check(`A all ${band.length} of the band's actions play, end, and leave the stage as it was`, band.length > 100 && r.played === band.length && r.bad.length === 0, r);

    // Together: how near the pair of each Sync gets, next to how far apart they stand.
    const pairs = await page.evaluate(async (rows) => {
      const b = window.__slime.battle, out = [];
      const view = (id) => [...b.actors.values()].find((v) => v.c.side === 'party' && v.c.id === id);
      for (const row of rows) {
        const [v, w] = [view(row.who), view(row.partner)];
        if (!v || !w) continue;
        const apart = () => Math.abs(b.fx.feet(v).x - b.fx.feet(w).x);
        const far = apart();
        let near = far, on = true;
        const look = () => { near = Math.min(near, apart()); if (on) requestAnimationFrame(look); };
        look();
        await b.fx.preview(row);
        on = false;
        out.push({ id: row.id, far, near, met: near <= 40 && near < far });
      }
      return out;
    }, band.filter((x) => x.group === 'SYNCS'));
    check('A in every Sync the two of them meet', pairs.length >= 7 && pairs.every((x) => x.met), pairs);

    // ---- B: the enemies, and the small ones ----
    const foes = Object.entries(data('enemies.json')).flatMap(([id, d]) => Object.entries(d.skills || {}).map(([sid, x]) => ({ kind: 'move', id: sid, who: id, foe: true, target: x.target || 'enemy' })));
    r = await page.evaluate(playAll, foes);
    check(`B all ${foes.length} enemy skills play, end, and leave the stage as it was`, foes.length > 150 && r.played === foes.length && r.bad.length === 0, r);
    const fx = data('battlefx.json');
    const small = [...Object.keys(fx.status).map((id) => ({ kind: 'status', id, target: 'ally' })), ...Object.keys(fx.impact).map((id) => ({ kind: 'impact', id, target: 'enemy' })), ...fx.accents.map((_, i) => ({ kind: 'accent', i, id: `accent_${i}`, who: 'sticky', target: 'enemy' }))];
    r = await page.evaluate(playAll, small);
    check(`B all ${small.length} marks, sparks and accents`, r.played === small.length && r.bad.length === 0, r);

    // ---- T: the same at each Punk level ----
    for (const toon of [1, 2, 3]) {
      const strums = band.filter((x) => x.kind === 'strum');
      // A STRUM is its own thing at each level, so all of them, twice. The rest share the bits: each at one level.
      const rows = [...strums, ...strums, ...band.filter((x, i) => x.kind !== 'strum' && i % 3 === toon - 1), ...foes.filter((_, i) => i % 18 === toon), ...fx.accents.map((_, i) => ({ kind: 'accent', i, id: `accent_${i}`, who: 'sticky', target: 'enemy' }))].map((x) => ({ ...x, toon }));
      r = await page.evaluate(playAll, rows);
      check(`T Punk ${toon}: all ${rows.length} play, end, and leave the stage as it was`, r.played === rows.length && r.bad.length === 0, r);
      const missed = await page.evaluate((n) => {
        const t = window.__slime.battle.fx, all = t.data.toon, out = [];
        for (const k of ['wind', 'hit', 'glad', 'ouch', 'accent']) if ((t.turns.get(`${k}.${n}`) || 0) < all[k][n - 1].length) out.push(k);
        for (const [k, v] of Object.entries(all.strum)) if (k !== 'default' && k !== 'shannon' && (t.turns.get(`strum.${k}.${n}`) || 0) < v[n - 1].length) out.push(`strum.${k}`);
        return out;
      }, toon);
      check(`T Punk ${toon}: every silly bit had its turn`, missed.length === 0, missed);
    }

    // ---- D: the debug menu (while this fight is still untouched) ----
    const hp = () => page.evaluate(() => window.__slime.battle.model.combatants.map((c) => `${c.uid}:${c.hp}/${c.amp}`).join());
    const hp0 = await hp();
    const n0 = await page.evaluate(() => window.__slime.battle.fx.count);
    await key('Backquote');
    await pick('ANIMATIONS');
    await pick('SYNCS');
    const list = await until('the Syncs', (q) => q.menu && q.menu.labels[0] === 'ALL OF THEM');
    await pick(list.menu.labels[1]);
    await until('the menu closed', (q) => !q.open);
    await page.waitForFunction((n) => window.__slime.battle.fx.count > n && !window.__slime.battle.fx.live.size && [...window.__slime.battle.actors.values()].every((v) => !v.fxHome), n0, { timeout: 10_000 });
    check('D ANIMATIONS -> SYNCS -> the first one plays it once and nobody is hurt', (await page.evaluate(() => window.__slime.battle.fx.count)) === n0 + 1 && (await hp()) === hp0, { hp0, now: await hp() });

    // ---- C: a fight, by the confirm key ----
    await page.evaluate(() => {
      const b = window.__slime.battle, play = b.fx.play.bind(b.fx);
      window.__fx = { kinds: {}, off: [] };
      b.model.invincible = true;
      for (const c of b.model.combatants) if (c.side === 'enemy') { c.maxHp = 4000; c.hp = 4000; }
      b.fx.play = (ev) => { const k = `${ev.kind}:${b.actors.get(ev.who).c.side}`; window.__fx.kinds[k] = (window.__fx.kinds[k] || 0) + 1; return play(ev); };
    });
    const t0 = Date.now();
    let kinds = {}, looks = 0;
    const off = [];
    while (Date.now() - t0 < 60_000 && !((kinds['strum:party'] || 0) >= 6 && (kinds['move:enemy'] || 0) >= 3)) {
      const p = await state();
      if (p.command) {
        looks += 1;
        off.push(...await page.evaluate(() => {
          const b = window.__slime.battle;
          const out = [...b.actors.values()].filter((v) => v.acting || v.fxHome || (v.sprite && (v.sprite.x || v.sprite.angle))).map((v) => v.c.uid);
          return b.fx.live.size > 0 && b.fx.cut ? [...out, `live ${b.fx.live.size}`] : out;
        }));
      }
      await key('KeyZ');
      kinds = await page.evaluate(() => window.__fx.kinds);
    }
    await page.screenshot({ path: path.join(SHOTS, 'battlefx_fight.png') });
    check('C strums and enemy moves come out of the fight itself', (kinds['strum:party'] || 0) >= 6 && (kinds['move:enemy'] || 0) >= 3, kinds);
    check('C at every command window the band stands on its marks at rest', looks >= 4 && off.length === 0, { looks, off });

    // ---- S: Shannon, who is only ever there when Sticky is not ----
    await page.evaluate((o) => { window.__slime.loadSave(o); }, save);
    await until('Chapter 5 midpoint again', (p) => p.scene === 'Explore' && p.idle, { press: true });
    await page.evaluate(() => {
      const s = window.__slime;
      for (const id of ['lucky', 'phoenix', 'diego', 'shannon']) if (!s.state.party.members.some((m) => m.id === id)) s.addParty(id);
      for (const m of [...s.state.party.members]) if (!['lucky', 'phoenix', 'diego', 'shannon'].includes(m.id)) s.removeParty(m.id);
    });
    await fight('hub_goose_pair');
    const hers = (await page.evaluate(() => window.__slime.battle.fxRows().filter((q) => !q.foe))).filter((x) => x.who === 'shannon');
    const all = [...hers, ...[1, 2, 3].flatMap((toon) => [...hers, ...hers].map((x) => ({ ...x, toon })))];
    r = await page.evaluate(playAll, all);
    check(`S all ${hers.length} of Shannon's play at every Punk, end, and leave the stage as it was`, hers.length >= 3 && r.played === all.length && r.bad.length === 0, r);
    const hersMissed = await page.evaluate(() => { const t = window.__slime.battle.fx; return [1, 2, 3].filter((n) => (t.turns.get(`strum.shannon.${n}`) || 0) < t.data.toon.strum.shannon[n - 1].length); });
    check('S and every silly bit of hers had its turn', hersMissed.length === 0, hersMissed);

    const p = await state();
    const errors = g.consoleMessages.filter((m) => m.type === 'error' || (m.type === 'warning' && /\[fx\]|\[battle\]/.test(m.text)));
    check('zero console errors', g.failures.length === 0 && errors.length === 0 && p.errors.length === 0, { failures: g.failures, errors, last: p.errors });
  } catch (err) {
    check('the run finished', false, String(err && err.stack ? err.stack : err));
  } finally { await g.close(); }
}

await main();
const ok = results.every((r) => r.ok);
process.stdout.write(`${JSON.stringify({ test: 'battlefx', ok, results })}\n`);
process.exit(ok ? 0 : 1);
