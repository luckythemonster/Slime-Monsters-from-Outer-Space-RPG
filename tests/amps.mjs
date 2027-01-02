#!/usr/bin/env node
// The amps nobody sells (docs/PROGRESSION.md "Amps"), in a real browser, through key presses: the one on the curb (Chapter 1),
// the one left on at the Side Stage (4), Phoenix's own in the debris (7), the bingo speaker at Post 13 (8) and the one marked
// DO NOT (9). Each is left where it is first, then taken, and is gone from the floor after. Then each goes in RIG and is
// drawn beside whoever plugged in.
//
//   node tests/amps.mjs              (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
//
// Prints one JSON line and exits non-zero on any failure, console error included.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, openGame, makeDriver, idleOnMap, qty, ent } from './lib/harness.mjs';

const fixture = (n) => JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', `${n}.json`), 'utf8'));
const AMPS = [
  { item: 'curb_amp', does: /RIG.*\+5 Punk/, who: 'lucky', save: 'ch02_start', map: 'street_cedar', x: 17, y: 10, ent: 'curb_amp', at: [15, 9], take: 'Take it',
    flags: { hubOpen: true, gigFlyer: true, ch2Started: false }, line: 'FREE. WORKS. GETS THE GAME.' },
  { item: 'clean_combo', does: /RIG.*AMP \+4.*always hit/, who: 'diego', save: 'ch04_start', map: 'ch04_side_stage', x: 15, y: 3, ent: 'amp_a', at: [14, 2], take: 'Take it',
    flags: { ch04_roundOne: true }, line: 'Nobody is coming back for it.' },
  { item: 'phoenix_amp', does: /RIG.*ATK \+6/, who: 'phoenix', save: 'ch07_start', map: 'ch07_drift', x: 15, y: 11, ent: 'phoenix_amp', at: [14, 13], take: 'Take it', flags: {}, line: 'One sticker. It says STICKER.' },
  { item: 'bingo_pa', does: /RIG.*LCK \+10.*Pedals are off/, who: 'lucky', save: 'ch08_start', map: 'ch08_vfw', x: 18, y: 14, ent: 'bingo_pa', at: [20, 15], take: 'Take it',
    flags: { ch08_vfwPlayed: true }, before: { flag: 'ch08_vfwPlayed', line: 'Bingo is the other night.' }, line: 'THIS ONE IS LOUDER.' },
  { item: 'do_not_amp', does: /RIG.*Damage \+20%.*Pedals are off/, who: 'phoenix', save: 'ch09_start', map: 'ch09_basement', x: 7, y: 6, ent: 'amp_a', at: [5, 4], take: 'Do',
    flags: { ch09_kid: true, ch09_house1: true }, vars: { ch09_room: 1 }, before: { flag: 'ch09_house1', line: 'It does not say what.' }, line: 'It was like that when we got it.' },
];

async function main() {
  const startedAt = Date.now();
  const checks = [];
  const failures = [];
  const notes = [];
  const report = { test: 'amps', ok: false, checks: 0, failures, durationMs: 0, screenshots: [], notes, consoleErrors: [] };
  const game = await openGame({ name: 'amps' });
  const check = (name, ok, detail) => { checks.push(name); if (!ok) failures.push(`${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`); };
  const d = makeDriver(game, { defaultPick: (labels) => labels.length - 1, makePlan: () => ({ cmd: 'strum' }), notes });
  const { ev, drive, driveIdle, interact, uiPlan, shot } = d;
  const load = async (a, flags) => {
    const save = fixture(a.save);
    uiPlan.length = 0;
    await ev(async (o) => { const s = window.__slime; s.services.input.releaseAll(); await s.loadSave(o); s.state.party.healAll(); },
      { ...save, map: a.map, x: a.x, y: a.y, facing: 'up', flags: { ...save.flags, ...flags }, vars: { ...save.vars, ...(a.vars || {}) } });
    return driveIdle(`${a.item}: load`);
  };
  const said = (from, text) => d.seen.slice(from).some((l) => l.text.replace(/\s+/g, ' ').includes(text));
  try {
    await d.boot();
    for (const a of AMPS) {
      let p;
      if (a.before) {
        p = await load(a, { ...a.flags, [a.before.flag]: false });
        const from = d.seen.length, menus = d.menus.length;
        p = await interact(...a.at, `${a.item}: early`);
        check(`${a.item}: early, it is only looked at`, said(from, a.before.line) && d.menus.length === menus && qty(p.snap, a.item) === 0 && !!ent(p, a.ent), d.seen.slice(from));
      }
      p = await load(a, a.flags);
      check(`${a.item}: it is there`, !!ent(p, a.ent), (p.entities || []).map((e) => e.id));
      let from = d.seen.length;
      p = await interact(...a.at, `${a.item}: leave it`);
      check(`${a.item}: left alone, it stays`, said(from, a.line) && qty(p.snap, a.item) === 0 && !!ent(p, a.ent), d.seen.slice(from));
      await shot(`amps_${a.item}_map`);
      from = d.seen.length;
      await ev(() => {
        const { ui } = window.__slime.services;
        window.__toasts = [];
        if (!ui.__heard) { ui.__heard = ui.toast; ui.toast = function toast(t, ...rest) { window.__toasts.push(String(t)); return ui.__heard.call(this, t, ...rest); }; }
      });
      uiPlan.push({ match: (l) => l[0] === a.take, pick: (l) => l.indexOf(a.take) });
      p = await interact(...a.at, `${a.item}: take it`);
      check(`${a.item}: taken, once, and gone from the floor`, qty(p.snap, a.item) === 1 && !ent(p, a.ent), d.seen.slice(from));
      const toasts = await ev(() => window.__toasts);
      check(`${a.item}: the toast says what it does`, toasts.some((t) => a.does.test(t)), toasts);
      // Plug in, and look at the stage.
      const on = await ev(({ who, item }) => {
        const { party, inventory } = window.__slime.state;
        if (!party.get(who)) return 'nobody';
        inventory.remove(item, 1); party.equip(who, item);
        window.__fight = window.__slime.startBattle('hub_goose');
        return party.get(who).equip.rig;
      }, a);
      check(`${a.item}: it goes in ${a.who}'s RIG`, on === a.item, on);
      await drive(`${a.item}: the fight`, (q) => q.scene === 'Battle' && q.battle && q.battle.menu && q.battle.menu.state === 'open', { predFirst: true });
      const tex = await ev((who) => window.__slime.game.scene.getScene('Battle').actors.get(who).sprite.texture.key, a.who);
      check(`${a.item}: ${a.who === 'diego' ? 'Diego is drawn as he always is' : 'it is drawn on stage'}`, tex.includes(a.item) === (a.who !== 'diego'), tex);
      await shot(`amps_${a.item}_stage`);
      await drive(`${a.item}: the fight is over`, (q) => idleOnMap(q), { timeout: 60_000 });
    }
  } catch (err) {
    failures.push(`threw: ${err && err.stack ? err.stack.split('\n').slice(0, 3).join(' | ') : String(err)}`);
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
