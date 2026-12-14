#!/usr/bin/env node
// Pure-Node tests of the battle model (no Phaser, no browser). Prints one JSON line per group and a
// summary line; exits non-zero on any failure. Also prints a Monte-Carlo sanity table (seeded).
//
//   node tests/battle.test.mjs
//   MC_RUNS=200 node tests/battle.test.mjs      (default 200 runs per cell)

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as F from '../src/engine/battle/formulas.js';
import { makeRng } from '../src/engine/battle/rng.js';
import { STATUS, applyStatus, removeStatus, hasStatus, tickRound, statusMods, statusId } from '../src/engine/battle/statuses.js';
import { BattleModel, PASSIVES, LOCK_IN_MULT } from '../src/engine/battle/BattleModel.js';
import { decide, aiContext } from '../src/engine/battle/BattleAI.js';
import { BATTLE_SCRIPTS } from '../src/engine/battle/scripts/index.js';
import { partySeed, levelStats, buildBattle, applyResults } from '../src/engine/battle/setup.js';
import { GameState } from '../src/engine/GameState.js';
import { Settings } from '../src/engine/Settings.js';
import { DIFFICULTY, scaleEnemyHp } from '../src/engine/battle/difficulty.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'src', 'data');
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const characters = readJson(path.join(DATA, 'characters.json'));
const items = readJson(path.join(DATA, 'items.json'));
const equipment = readJson(path.join(DATA, 'equipment.json'));
const enemies = readJson(path.join(DATA, 'enemies.json'));
const encounters = readJson(path.join(DATA, 'encounters.json'));
const riffs = readJson(path.join(DATA, 'riffs.json'));
const start = readJson(path.join(DATA, 'start.json'));

const data = {
  characters: characters.characters, xpTable: characters.xpTable, riffs, items, equipment, enemies, encounters,
};
data.makeSeed = (id, member = {}, opts = {}) => partySeed(data, id, member, opts);

let failures = 0;
let total = 0;
function group(name, fn) {
  const errors = [];
  const check = (cond, msg) => { total++; if (!cond) { errors.push(msg); failures++; } };
  try { fn(check); } catch (err) { errors.push(`threw: ${err && err.stack ? err.stack : err}`); failures++; }
  process.stdout.write(`${JSON.stringify({ test: name, ok: errors.length === 0, errors })}\n`);
}

// ---- helpers -----------------------------------------------------------------------------------

/** RNG that always rolls the minimum (deterministic order / no crits / always hits / max damage variance 0). */
const zeroRng = { seed: 0, float: () => 0, int: (a) => a, chance: (p) => p >= 100, pick: (arr) => arr[0] };
/** RNG that rolls the maximum. */
const maxRng = { seed: 1, float: () => 0.999999, int: (a, b) => b, chance: (p) => p > 0, pick: (arr) => arr[arr.length - 1] };
/** Deterministic "normal" rolls: every attack hits (hit% ≥ 55), nothing crits (≤ 21%), ≥50% statuses land, min variance. */
const calmRng = { seed: 2, float: () => 0, int: (a) => a, chance: (p) => p >= 50, pick: (arr) => arr[0] };
/** Hits, never crits, lands ≥25% rolls (KRAAANG's DAZED 40% and knock-off 25%), max variance. */
const knockRng = { seed: 3, float: () => 0.999999, int: (a, b) => b, chance: (p) => p >= 25, pick: (arr) => arr[0] };
/** Every percentage roll fails. */
const failRng = { seed: 4, float: () => 0.999999, int: (a, b) => b, chance: () => false, pick: (arr) => arr[0] };

function seed(id, level = 1, extra = {}) {
  return partySeed(data, id, { level, ...extra }, extra.opts || {});
}

function model({ party = [seed('lucky')], enemyIds = ['drone'], rng = makeRng(1), meter = null, encounter = {}, script = null, inventory = [], flags = {} } = {}) {
  return new BattleModel({ encounter: { enemies: enemyIds, ...encounter }, party, data, rng, meter, flags, script, inventory, money: 10 });
}

/**
 * Drive a model to its end with a policy for controllable members. A scripted choice (`advance()` returns
 * `{ prompt }`) is answered with `choose`: an index or `(m, prompt) => index`; 0 is the first option, what the
 * scene picks under autoAdvance. Returns the model.
 */
function run(m, policy = strumPolicy, { maxRounds = 60, choose = 0 } = {}) {
  if (m.round === 0) m.start();
  let guard = 0;
  while (!m.ended) {
    const t = m.advance();
    if (!t) break;
    if (t.prompt) { t.prompt.resolve(typeof choose === 'function' ? choose(m, t.prompt) : choose); continue; }
    const action = t.needsInput ? policy(m, t.actor) : m.decide(t.actor);
    const ok = m.act(t.actor.uid, action);
    if (!ok) m.act(t.actor.uid, { cmd: 'tune' });
    if (++guard > maxRounds * 20) throw new Error(`run: guard tripped at round ${m.round}`);
    if (m.round > maxRounds) throw new Error(`run: exceeded ${maxRounds} rounds`);
  }
  return m;
}

function lowestEnemy(m) {
  const e = m.living('enemy');
  return e.reduce((a, b) => (b.hp < a.hp ? b : a), e[0]);
}

function strumPolicy(m, actor) {
  const t = lowestEnemy(m);
  return t ? { cmd: 'strum', target: t.uid } : { cmd: 'tune' };
}

/** A reasonable player: words when lit, Shared Aura when hurt, pizza when low, best riff, else STRUM. */
function smartPolicy(m, actor) {
  const cmds = Object.fromEntries(m.commands(actor.uid).map((c) => [c.id, c]));
  const party = m.living('party').filter((c) => !c.auto);
  const hurt = party.filter((c) => c.hp * 100 < c.maxHp * 45);
  if (!cmds.noise.disabled) {
    const words = m.noiseMenu(actor.uid).filter((w) => !w.disabled);
    if (words.length) {
      const w = words[words.length - 1];
      return { cmd: 'noise', word: w.id, target: w.target === 'enemy' ? lowestEnemy(m).uid : undefined };
    }
  }
  if (!cmds.item.disabled && actor.hp * 100 < actor.maxHp * 30) {
    const pizza = m.usableItems().find((i) => i.id === 'pizza_slice' && !i.disabled);
    if (pizza) return { cmd: 'item', item: 'pizza_slice', target: actor.uid };
  }
  if (!cmds.riff.disabled) {
    const sync = m.syncMenu(actor.uid).find((s) => s.id === 'shared_aura' && !s.disabled);
    if (sync && hurt.length) return { cmd: 'sync', sync: 'shared_aura' };
    const best = m.riffMenu(actor.uid).filter((r) => !r.disabled && riffs[r.id].pow).sort((a, b) => riffs[b.id].pow - riffs[a.id].pow)[0];
    if (best) return { cmd: 'riff', riff: best.id, target: best.target === 'enemy' ? lowestEnemy(m).uid : undefined };
  }
  return strumPolicy(m, actor);
}

/**
 * tests/chapter1.mjs's `makePlan` on the model: Hotdish for a KO, Shared Aura / pizza / TUNE when someone is
 * under 40%, KRAAANG against two or more (or the Chorus), POP on a healthy single, the best-frequency riff
 * while AMP stays above a reserve, else STRUM the lowest enemy.
 */
function chapter1Policy(m, me) {
  const living = m.party().filter((c) => c.present && !c.ko);
  const enemies = m.living('enemy');
  const items = m.usableItems();
  const item = (id) => items.find((e) => e.id === id && e.qty > 0 && !e.disabled);
  const sync = (id) => m.syncMenu(me.uid).find((e) => e.id === id && !e.disabled);
  const riff = (id) => m.riffMenu(me.uid).find((e) => e.id === id && !e.disabled);
  const noise = (id) => m.noiseMenu(me.uid).find((e) => e.id === id && !e.disabled);
  const cmdOk = (id) => m.commands(me.uid).some((c) => c.id === id && !c.disabled);
  const resists = (c, f) => (c.resist || []).includes(f);
  const ko = m.party().find((c) => c.present && c.ko && !c.auto);
  const weakest = living.filter((c) => !c.auto).sort((a, c) => a.hp / a.maxHp - c.hp / c.maxHp)[0];
  const lowest = enemies.slice().sort((a, c) => a.hp - c.hp)[0];
  const slime = me.id === 'lucky' || me.id === 'phoenix';
  if (ko && cmdOk('item') && item('hotdish')) return { cmd: 'item', item: 'hotdish', target: ko.uid };
  if (weakest && weakest.hp / weakest.maxHp < 0.4) {
    if (slime && cmdOk('riff') && sync('shared_aura')) return { cmd: 'sync', sync: 'shared_aura' };
    if (cmdOk('item') && item('pizza_slice')) return { cmd: 'item', item: 'pizza_slice', target: weakest.uid };
    if (weakest.uid === me.uid && me.hp / me.maxHp < 0.25) return { cmd: 'tune' };
  }
  if (!lowest) return { cmd: 'tune' };
  if (cmdOk('noise')) {
    const chorus = m.encounterId === 'ep0_rehearsal';
    const noiseWorks = enemies.some((e) => !resists(e, 'NOISE'));
    if (m.toonLevel >= 2 && noise('kraaang') && (chorus || (enemies.length >= 2 && noiseWorks))) return { cmd: 'noise', word: 'kraaang', target: lowest.uid };
    if (m.toonLevel >= 1 && !chorus && noise('pop') && !resists(lowest, 'NOISE') && lowest.hp > 20) return { cmd: 'noise', word: 'pop', target: lowest.uid };
  }
  if (cmdOk('riff')) {
    const reserve = slime ? 4 : 0;
    const choices = me.id === 'lucky' ? [['power_chord', 3, 'HIGH'], ['pseudopod_slap', 3, 'PHYS']]
      : me.id === 'phoenix' ? [['root_note', 3, 'LOW']]
        : me.id === 'brian' ? [['sterile_chord', 0, 'HIGH'], ['tube_screamer', 5, 'HIGH']] : [];
    const ranked = choices.filter(([id, cost]) => riff(id) && me.amp - cost >= reserve)
      .map(([id, , f]) => ({ id, score: (lowest.weak || []).includes(f) ? 2 : resists(lowest, f) ? 0 : 1 }))
      .sort((a, c) => c.score - a.score);
    if (ranked.length && ranked[0].score > 0) return { cmd: 'riff', riff: ranked[0].id, target: lowest.uid };
  }
  return { cmd: 'strum', target: lowest.uid };
}

const evTypes = (m) => m.events.map((e) => e.type);

// ---------------------------------------------------------------------------------------------
group('formulas', (check) => {
  check(F.hitChance({ attSpd: 7, tgtSpd: 7 }) === 90, 'base hit 90');
  check(F.hitChance({ attSpd: 0, tgtSpd: 30 }) === 55, 'hit clamps at 55');
  check(F.hitChance({ attSpd: 20, tgtSpd: 0 }) === 100, 'hit clamps at 100');
  check(F.hitChance({ attSpd: 7, tgtSpd: 7, accMod: -10 }) === 80, 'riff acc mod');
  check(F.hitChance({ attSpd: 7, tgtSpd: 7, outOfTune: true }) === 60, 'OUT OF TUNE -30');
  check(F.hitChance({ attSpd: 0, tgtSpd: 30, alwaysHit: true }) === 100, 'always hit = 100');
  check(F.critChance({ lck: 6, toon: 0 }) === 6 && F.critChance({ lck: 7, toon: 2 }) === 12, 'crit = 3 + floor(lck/2) + 3*toon');
  check(F.critChance({ lck: 9, noCrit: true }) === 0, 'Brian cannot crit');
  check(F.rawDamage(1, 50) === 1, 'raw min 1');
  check(F.rawDamage(10, 3) === 17 && F.rawDamage(10, 3, { crit: true }) === 20, 'raw = atk*2 - def; crit ignores def');
  // Lucky L1 (ATK 7+3) STRUM vs Drone (DEF 3): raw 17 → 15..18 (DESIGN sanity line)
  const [lo, hi] = F.damageRange({ atk: 10, def: 3, pow: 100, isParty: true });
  check(lo === 15 && hi === 18, `±10% bounds 15..18, got ${lo}..${hi}`);
  check(F.damage({ atk: 10, def: 3, pow: 100, variance: 10, freqMult: 1.5 }) === 25, 'weak ×1.5 (17*1.5=25.5 → 25)');
  check(F.damage({ atk: 10, def: 3, pow: 100, variance: 10, freqMult: 0.5 }) === 8, 'resist ×0.5');
  check(F.damage({ atk: 10, def: 3, pow: 100, variance: 10, isParty: true, toon: 2 }) === 18, 'party +5%/toon (17*1.10=18.7 → 18)');
  check(F.damage({ atk: 10, def: 3, pow: 100, variance: 10, crit: true }) === 40, 'crit doubles (raw 20 → 40)');
  check(F.damage({ atk: 10, def: 3, pow: 100, variance: 10, tuning: true }) === 8, 'TUNE halves (17 → 8)');
  check(F.damage({ atk: 1, def: 99, pow: 10, variance: 0, freqMult: 0.5, tuning: true }) === 1, 'min 1');
  check(F.damage({ atk: 10, def: 3, pow: 100, variance: 10, ignoreDef: true }) === 20, 'ignoreDef (KRATHOOM)');
  check(F.freqMult('NOISE', { weak: ['NOISE'] }) === 1.5 && F.freqMult('PHYS', { resist: ['PHYS'] }) === 0.5 && F.freqMult('LOW', {}) === 1, 'freq multipliers');
  check(F.freqMult('NOISE', { weak: ['NOISE'], weakMult: 2 }) === 2, 'billboard NOISE ×2');
  check(F.freqMult(['LOW', 'HIGH'], { weak: ['HIGH'], resist: ['LOW'] }) === 1.5, 'Low-End Theory takes the better multiplier');
  check(F.heal(20, 0) === 18 && F.heal(20, 20) === 22, 'heal ±10%');
  check(F.fleeChance(7, 10) === 35 && F.fleeChance(0, 30) === 10 && F.fleeChance(30, 0) === 90, 'flee clamp 10..90');
  check(F.toonLevel(0) === 0 && F.toonLevel(24) === 0 && F.toonLevel(25) === 1 && F.toonLevel(99) === 3 && F.toonLevel(100) === 4, 'toon levels');
  check(F.toonGain(5, { halved: true }) === 2 && F.toonGain(4, { halved: true }) === 2, 'Brian halves, floored');
  check(F.meterCarryover(99) === 49 && F.meterCarryover(0) === 0, 'carryover floor(meter/2)');
  check(F.effSpd(9, { tempoUp: true }) === 13 && F.effSpd(9, { tempoDown: true }) === 4, 'TEMPO ×1.5 / ×0.5 floored');
});

// ---------------------------------------------------------------------------------------------
group('stats tables L1-8', (check) => {
  const luckyT = [[28, 8, 7, 4, 7, 6], [34, 10, 9, 5, 8, 7], [40, 12, 11, 6, 9, 8], [46, 14, 13, 7, 10, 9], [52, 16, 15, 8, 11, 10], [58, 18, 17, 9, 12, 11], [64, 20, 19, 10, 13, 12], [70, 22, 21, 11, 14, 13]];
  const phoenixT = [[34, 10, 5, 6, 5, 4], [41, 12, 6, 8, 6, 5], [48, 14, 8, 10, 7, 6], [55, 16, 9, 12, 8, 7], [62, 18, 11, 14, 9, 8], [69, 20, 12, 16, 10, 9], [76, 22, 14, 18, 11, 10], [83, 24, 15, 20, 12, 11]];
  const keys = ['hp', 'amp', 'atk', 'def', 'spd', 'lck'];
  for (let l = 1; l <= 8; l++) {
    const ls = levelStats(data.characters.lucky, l);
    const ps = levelStats(data.characters.phoenix, l);
    check(keys.every((k, i) => ls[k] === luckyT[l - 1][i]), `Lucky L${l}: ${JSON.stringify(ls)}`);
    check(keys.every((k, i) => ps[k] === phoenixT[l - 1][i]), `Phoenix L${l}: ${JSON.stringify(ps)}`);
  }
  const b = levelStats(data.characters.brian, 3);
  check(b.hp === 30 && b.amp === 6 && b.atk === 8 && b.def === 5 && b.spd === 9 && b.lck === 0, 'Brian fixed L3 30/6/8/5/9/0');
  const r = levelStats(data.characters.ryan, 4);
  check(r.hp === 40 && r.amp === 12 && r.atk === 10 && r.def === 6 && r.spd === 11 && r.lck === 5, 'Ryan fixed L4 40/12/10/6/11/5');
  check(JSON.stringify(characters.xpTable.slice(0, 8)) === JSON.stringify([0, 10, 24, 48, 85, 135, 200, 275]), 'XP table');
  const s = seed('lucky', 1);
  check(s.atk === 10 && s.freq === 'HIGH' && s.maxHp === 28, 'seed applies Beat-Up Guitar (+3 ATK, HIGH)');
  const p = seed('phoenix', 1);
  check(p.atk === 7 && p.def === 7 && p.freq === 'PHYS', 'Phoenix seed: Trash Bag +2 PHYS, Hoodie +1 DEF');
  const glasses = partySeed(data, 'lucky', { equip: { wear: 'slime_sunglasses' } });
  check(glasses.lck === 8 && glasses.immune.includes('DAZED'), 'sunglasses LCK +2, immune DAZED');
  for (const id of Object.keys(data.characters)) for (const rid of data.characters[id].riffs.concat(data.characters[id].syncs)) check(!!riffs[rid], `${id} riff ${rid} exists`);
  for (const [id, enc] of Object.entries(encounters)) for (const e of enc.enemies) check(!!enemies[typeof e === 'string' ? e : e.id], `encounter ${id} enemy exists`);
  for (const [id, e] of Object.entries(enemies)) for (const row of e.ai) check(row.do === 'flee' || !!e.skills[row.do] || !!riffs[row.do], `enemy ${id} ai move ${row.do} exists`);
  check(Object.keys(riffs).length === 50, `riff entries (24 design + 5 Ryan auto moves + Chapter 2's 9 + 12 PRACTICE riffs): ${Object.keys(riffs).length}`);
});

// ---------------------------------------------------------------------------------------------
group('turn order', (check) => {
  // Same effSPD everywhere → ties: party before enemies, roster order, then enemy slot.
  const party = [seed('phoenix', 1, { spd: 0 }), seed('lucky', 1)];
  party[0].spd = 7; party[1].spd = 7;
  const m = model({ party, enemyIds: ['dev_cop', 'dev_cop'], rng: zeroRng });
  m.combatants.filter((c) => c.side === 'enemy').forEach((c) => { c.spd = 7; });
  m.start();
  check(JSON.stringify(m.order) === JSON.stringify(['lucky', 'phoenix', 'dev_cop', 'dev_cop_2']), `tie order ${m.order}`);
  // init = effSPD + rng(0..3): maxRng gives +3 to everyone, order still by speed.
  const m2 = model({ party: [seed('lucky', 1)], enemyIds: ['goose'], rng: maxRng });
  m2.start();
  check(m2.order[0] === 'goose', 'faster enemy (SPD 9 vs 7) goes first');
  // TEMPO DOWN halves speed.
  const m3 = model({ party: [seed('lucky', 1)], enemyIds: ['goose'], rng: zeroRng });
  applyStatus(m3.find('goose'), 'TEMPO_DOWN');
  m3.start();
  check(m3.order[0] === 'lucky' && m3.eff(m3.find('goose')).spd === 4, 'TEMPO DOWN goose goes second');
  // Ambush: enemies first in round 1 only.
  const m4 = model({ party: [seed('lucky', 1)], enemyIds: ['dev_cop'], rng: zeroRng, encounter: { ambush: true } });
  m4.start();
  check(m4.order[0] === 'dev_cop', 'ambush: enemy first');
  check(m4.getTurnOrder().length === 2 && m4.getTurnOrder()[0].uid === 'dev_cop', 'getTurnOrder shape');
});

// ---------------------------------------------------------------------------------------------
group('AMP economy', (check) => {
  const m = model({ party: [seed('lucky', 3, { amp: 3 })], enemyIds: ['drone'], rng: calmRng });
  m.start();
  const lucky = m.find('lucky');
  m.advance();
  m.act('lucky', { cmd: 'strum', target: 'drone' });
  check(lucky.amp === 5, `STRUM hit +2 AMP (got ${lucky.amp})`);
  check(m.events.some((e) => e.type === 'amp' && e.delta === 2), 'amp event');
  m.drain();
  lucky.acted = false; m.turnIndex = -1; m.order = ['lucky'];
  m.advance();
  m.act('lucky', { cmd: 'tune' });
  check(lucky.amp === 9 && lucky.tuning, 'TUNE +4 AMP and tuning');
  lucky.acted = false; m.turnIndex = -1;
  m.advance();
  check(lucky.tuning === false, 'tuning clears at the next turn start');
  m.act('lucky', { cmd: 'riff', riff: 'power_chord', target: 'drone' });
  check(lucky.amp === 6, `Power Chord costs 3 (got ${lucky.amp})`);
  lucky.amp = 2; lucky.acted = false; m.turnIndex = -1;
  m.advance();
  const menu = m.riffMenu('lucky');
  check(menu[0].disabled && menu[0].reason === 'needs 3 AMP', 'riff grayed with AMP reason');
  check(m.act('lucky', { cmd: 'riff', riff: 'power_chord', target: 'drone' }) === false, 'cannot riff without AMP');
  // Max AMP clamps.
  lucky.amp = lucky.maxAmp;
  check(m.changeAmp(lucky, 5) === 0, 'AMP clamps at max');
});

// ---------------------------------------------------------------------------------------------
group('toon meter', (check) => {
  const m = model({ party: [seed('lucky', 3), seed('phoenix', 3)], enemyIds: ['analyst'], rng: calmRng });
  m.start();
  m.advance();
  m.act('lucky', { cmd: 'strum', target: 'analyst' });
  check(m.meter === 4, `STRUM hit +4 (got ${m.meter})`);
  m.order = ['phoenix']; m.turnIndex = -1; m.find('phoenix').acted = false;
  m.advance();
  m.act('phoenix', { cmd: 'riff', riff: 'root_note', target: 'analyst' });
  check(m.meter === 10, `RIFF +6 (got ${m.meter})`);
  m.order = ['phoenix']; m.turnIndex = -1; m.find('phoenix').acted = false;
  m.advance();
  m.act('phoenix', { cmd: 'riff', riff: 'my_brain_thinks', target: 'analyst' });
  check(m.meter === 15, `My Brain Thinks +5 (got ${m.meter})`);
  check(m.events.some((e) => e.type === 'scan' && e.info.weak.includes('NOISE') && e.info.resist.includes('HIGH')), 'scan event carries weakness/resist');
  // A party member taking damage +3; enemies never fill it on their own hits otherwise.
  const before = m.meter;
  m.damage(m.find('lucky'), 5, { by: 'analyst' });
  check(m.meter === before + 3, 'party damaged +3');
  // Enemy KO +5.
  m.damage(m.find('analyst'), 999, { by: 'lucky' });
  check(m.meter === before + 8 && m.find('analyst').ko && m.result === 'win', 'enemy KO +5 (and the win)');
  // Levels and onToon hook, cap 99.
  const fired = [];
  const m2 = model({ party: [seed('lucky', 3)], enemyIds: ['chorus'], rng: zeroRng, script: { onToon: (mm, l) => fired.push(l) } });
  m2.start();
  m2.setMeter(24); check(m2.toonLevel === 0 && fired.length === 0, 'level 0 below 25');
  m2.setMeter(25); check(m2.toonLevel === 1 && fired[0] === 1, 'level 1 at 25 fires onToon(1)');
  m2.setMeter(76); check(m2.toonLevel === 3 && JSON.stringify(fired) === JSON.stringify([1, 2, 3]), 'levels 2 and 3 fire in order');
  m2.setMeter(500); check(m2.meter === 99 && m2.toonLevel === 3, 'player cap 99 (never Toon 4)');
  check(m2.addToon(10) === 0 && m2.meter === 99, 'addToon at cap is a no-op');
  m2.setMeter(100, { force: true }); check(m2.meter === 100 && m2.toonLevel === 4 && fired.includes(4), 'scripts force 100 = Toon 4');
  m2.addToon(5); check(m2.meter === 100, 'a forced 100 is not pulled back to 99');
  // Brian halves, floored.
  const m3 = model({ party: [seed('lucky', 3), seed('brian')], enemyIds: ['chorus'], rng: calmRng });
  m3.start();
  m3.advance();
  m3.act('lucky', { cmd: 'strum', target: 'chorus' });
  check(m3.meter === 2, `Brian halves STRUM +4 → +2 (got ${m3.meter})`);
  check(m3.addToon(3) === 1 && m3.meter === 3, 'floor(3/2) = 1');
  // Band sticker +1 per action; carryover.
  const st = partySeed(data, 'lucky', { level: 3, equip: { sticker: 'band_sticker' } });
  const m4 = model({ party: [st], enemyIds: ['chorus'], rng: zeroRng });
  m4.start(); m4.advance(); m4.act('lucky', { cmd: 'tune' });
  check(m4.meter === 1, 'sticker +1 on a TUNE');
  check(F.meterCarryover(37) === 18, 'carryover');
  // Starting meter from encounter.toonStart.
  const m5 = model({ party: [seed('lucky', 3)], enemyIds: ['cop'], encounter: { toonStart: 25 } });
  check(m5.meter === 25 && m5.toonLevel === 1, 'toonStart 25');
});

// ---------------------------------------------------------------------------------------------
group('noise words', (check) => {
  // POP!: single, NOISE, removes one buff.
  const m = model({ party: [seed('lucky', 3)], enemyIds: ['cop'], rng: calmRng, meter: 30 });
  m.start();
  applyStatus(m.find('cop'), 'TEMPO_UP');
  m.advance();
  const words = m.noiseMenu('lucky');
  check(words.find((w) => w.id === 'pop').disabled === false && words.find((w) => w.id === 'kraaang').reason === 'needs Toon 2', 'POP lit, KRAAANG grayed');
  check(words.find((w) => w.id === 'doom').reason === '???', 'DOOM grayed ???');
  const hpBefore = m.find('cop').hp;
  m.act('lucky', { cmd: 'noise', word: 'pop', target: 'cop' });
  check(m.meter === 5 && m.find('cop').hp < hpBefore && !hasStatus(m.find('cop'), 'TEMPO_UP'), `POP: -25, damage, buff removed (meter ${m.meter})`);
  check(m.events.some((e) => e.type === 'word' && e.word === 'pop'), 'word event');
  // KRAAANG: all enemies, 40% DAZED, 25% knock-off for 32 px enemies (maxRng → both happen).
  const m2 = model({ party: [seed('lucky', 3)], enemyIds: ['scooter', 'scooter', 'analyst'], rng: knockRng, meter: 55 });
  m2.start(); m2.advance();
  m2.act('lucky', { cmd: 'noise', word: 'kraaang' });
  check(m2.meter === 5, 'KRAAANG costs 50');
  check(m2.find('scooter').offPanel && m2.find('scooter_2').offPanel, 'both 32 px scooters knocked off-panel');
  check(!m2.find('analyst').offPanel && hasStatus(m2.find('analyst'), 'DAZED'), '48 px analyst stays, DAZED');
  check(m2.events.some((e) => e.type === 'leave' && e.how === 'offPanel'), 'leave event');
  // KRATHOOM: ignores DEF, self BRISTLING 2, uiTear.
  const m3 = model({ party: [seed('lucky', 3)], enemyIds: ['cop'], rng: calmRng, meter: 80 });
  m3.start(); m3.advance();
  m3.act('lucky', { cmd: 'noise', word: 'krathoom' });
  const dmg = m3.events.find((e) => e.type === 'damage' && e.target === 'cop');
  // Lucky L3 ATK 11+3=14, BRISTLING applies first (ATK ×1.5 = 21) → raw 42 (DEF ignored) × 2.6 × 0.9 = 98;
  // the word is paid before the hit (80 → 5 = Toon 0), so no +5%/level bonus.
  check(dmg && dmg.amount === 98, `KRATHOOM damage ignores DEF (got ${dmg && dmg.amount})`);
  check(m3.meter === 5, 'KRATHOOM costs 75');
  check(hasStatus(m3.find('lucky'), 'BRISTLING') && m3.events.some((e) => e.type === 'uiTear'), 'self BRISTLING + uiTear');
  check(m3.events.some((e) => e.type === 'mood' && e.mood === 'rage'), 'Lucky swaps to the rage sheet');
  // Brian never makes noise.
  const m4 = model({ party: [seed('brian')], enemyIds: ['cop'], rng: zeroRng, meter: 80 });
  m4.start(); m4.advance();
  check(m4.commands('brian').find((c) => c.id === 'noise').reason === 'Brian hates this', 'Brian hates this');
});

// ---------------------------------------------------------------------------------------------
group('slime sync', (check) => {
  const m = model({ party: [seed('lucky', 3), seed('phoenix', 3), seed('brian')], enemyIds: ['analyst'], rng: zeroRng });
  m.start();
  const lucky = m.find('lucky'); const phoenix = m.find('phoenix');
  const menu = () => Object.fromEntries(m.syncMenu('lucky').map((s) => [s.id, s]));
  check(menu().shared_aura.disabled === false, 'Shared Aura available');
  check(menu().low_end_theory.disabled === false, 'Low-End Theory at L3');
  check(menu().wall_of_sound.reason === 'both need L5', 'Wall of Sound needs L5');
  check(!('pocket' in menu()), 'Pocket is AI-only');
  phoenix.acted = true;
  check(menu().shared_aura.reason === 'Phoenix already played', 'partner acted');
  phoenix.acted = false; phoenix.amp = 2;
  check(menu().shared_aura.reason === 'needs 4 AMP', 'needs AMP');
  phoenix.amp = 10; applyStatus(phoenix, 'DEAF');
  check(menu().shared_aura.reason === 'DEAF', 'DEAF blocks sync');
  removeStatus(phoenix, 'DEAF');
  check(m.syncMenu('brian').length === 0, 'Brian has no syncs');
  // Execute: both heal 25%, cured, +10 Toon, partner consumed.
  lucky.hp = 10; phoenix.hp = 10; applyStatus(lucky, 'OUT_OF_TUNE');
  m.order = ['lucky', 'phoenix']; m.turnIndex = -1;
  m.advance();
  check(m.act('lucky', { cmd: 'sync', sync: 'shared_aura' }), 'sync executes');
  check(lucky.hp === 20 && phoenix.hp === 10 + Math.floor(phoenix.maxHp / 4), 'both heal 25%');
  check(!hasStatus(lucky, 'OUT_OF_TUNE'), 'statuses cured');
  check(lucky.amp === 8 && phoenix.amp === 6, 'both pay 4 AMP');
  check(m.meter === 10, `+10 Toon halved by Brian… no: Brian halves → 10? got ${m.meter}`);
  check(phoenix.acted && m.getTurnOrder()[1].consumed, 'partner turn consumed (icon crossed out)');
  check(m.advance() === null || m.round === 2, 'partner skipped: next is round 2');
  // Low-End Theory uses the better of LOW/HIGH.
  const m2 = model({ party: [seed('lucky', 3), seed('phoenix', 3)], enemyIds: ['slush'], rng: zeroRng });
  m2.start(); m2.order = ['lucky', 'phoenix']; m2.turnIndex = -1; m2.advance();
  m2.act('lucky', { cmd: 'sync', sync: 'low_end_theory' });
  const d = m2.events.find((e) => e.type === 'damage' && e.target === 'slush');
  // Lucky ATK 14 vs slush DEF 4: raw 24 × 1.6 × 0.9 = 34 → weak HIGH ×1.5 = 51
  check(d && d.amount === 51, `Low-End Theory ×1.5 vs HIGH-weak slush (got ${d && d.amount})`);
});

// ---------------------------------------------------------------------------------------------
group('statuses', (check) => {
  check(statusId('OUT OF TUNE') === 'OUT_OF_TUNE' && statusId('tempo down') === 'TEMPO_DOWN', 'id normalization');
  const c = { status: [], immune: [] };
  applyStatus(c, 'DEAF');
  check(c.status[0].turns === 3, 'DEAF 3 rounds');
  applyStatus(c, 'DEAF', 1);
  check(c.status[0].turns === 3, 'reapply refreshes to the longer duration');
  applyStatus(c, 'TEMPO_DOWN');
  check(applyStatus(c, 'TEMPO_UP') === false && !hasStatus(c, 'TEMPO_DOWN') && !hasStatus(c, 'TEMPO_UP'), 'TEMPO UP and DOWN cancel');
  check(tickRound(c).length === 0 && c.status[0].turns === 2, 'round tick decrements');
  tickRound(c); const exp = tickRound(c);
  check(exp.includes('DEAF') && c.status.length === 0, 'expires after 3 round ends');
  applyStatus(c, 'BRISTLING'); applyStatus(c, 'SLIMED'); applyStatus(c, 'BAKED');
  const mods = statusMods(c);
  check(mods.atkMult === 1.5 && mods.defMult === 0.75 && mods.defAdd === 0 && mods.spdAdd === -3, 'BRISTLING + SLIMED(-3) + BAKED(+3) mods');
  const imm = { status: [], immune: ['DAZED'] };
  check(applyStatus(imm, 'DAZED') === false, 'immunity');
  // In-model: DAZED skips the next turn and is consumed; DEAF blocks RIFF; OUT OF TUNE -30 hit and TUNE cures.
  const m = model({ party: [seed('lucky', 3), seed('phoenix', 3)], enemyIds: ['cop'], rng: zeroRng });
  m.start();
  m.inflict(m.find('phoenix'), 'DAZED');
  m.order = ['phoenix', 'lucky']; m.turnIndex = -1;
  const t = m.advance();
  check(t.actor.id === 'lucky' && m.events.some((e) => e.type === 'skip' && e.who === 'phoenix') && !hasStatus(m.find('phoenix'), 'DAZED'), 'DAZED skips and is consumed');
  m.inflict(m.find('lucky'), 'DEAF');
  check(m.commands('lucky').find((x) => x.id === 'riff').reason === 'DEAF' && m.commands('lucky').find((x) => x.id === 'noise').reason === 'DEAF', 'DEAF blocks RIFF/NOISE');
  removeStatus(m.find('lucky'), 'DEAF');
  m.inflict(m.find('lucky'), 'OUT_OF_TUNE');
  const ea = m.eff(m.find('lucky')); const et = m.eff(m.find('cop'));
  check(F.hitChance({ attSpd: ea.spd, tgtSpd: et.spd, outOfTune: true }) === F.hitChance({ attSpd: ea.spd, tgtSpd: et.spd }) - 30, 'OUT OF TUNE -30 hit');
  m.act('lucky', { cmd: 'tune' });
  check(!hasStatus(m.find('lucky'), 'OUT_OF_TUNE'), 'TUNE cures OUT OF TUNE');
  // SLIMED: DEF -3 and ×1.25 from LOW/HIGH.
  const m2 = model({ party: [seed('lucky', 3)], enemyIds: ['cop'], rng: calmRng });
  m2.start(); m2.advance();
  m2.inflict(m2.find('cop'), 'SLIMED');
  check(m2.eff(m2.find('cop')).def === 7, 'SLIMED DEF -3 (10 → 7)');
  m2.act('lucky', { cmd: 'strum', target: 'cop' });
  const d2 = m2.events.find((e) => e.type === 'damage' && e.target === 'cop');
  // raw 28-7=21 × 0.9 = 18 → ×1.25 = 22 (HIGH vs SLIMED); cop has no HIGH resist
  check(d2 && d2.amount === 22, `SLIMED ×1.25 from HIGH (got ${d2 && d2.amount})`);
  // Lucky's crit inflicts SLIMED.
  const m3 = model({ party: [seed('lucky', 3)], enemyIds: ['chorus'], rng: maxRng });
  m3.start(); m3.advance();
  m3.act('lucky', { cmd: 'strum', target: 'chorus' });
  check(hasStatus(m3.find('chorus'), 'SLIMED') && m3.events.some((e) => e.type === 'damage' && e.crit), "Lucky's crit inflicts SLIMED");
  // ON HOLD counts down at round end; DEADPAN DEF +50% and cures DAZED; items cure.
  const m4 = model({ party: [seed('phoenix', 3), seed('lucky', 3)], enemyIds: ['cop'], rng: zeroRng, inventory: [{ id: 'hand_warmer', qty: 1 }, { id: 'hotdish', qty: 1 }] });
  m4.start();
  m4.inflict(m4.find('cop'), 'ON_HOLD', 2);
  m4.endRound();
  check(m4.find('cop').status.find((s) => s.id === 'ON_HOLD').turns === 1, 'ON HOLD counts down');
  m4.inflict(m4.find('lucky'), 'DAZED');
  m4.order = ['phoenix']; m4.turnIndex = -1; m4.advance();
  m4.act('phoenix', { cmd: 'riff', riff: 'deadpan', target: 'lucky' });
  check(hasStatus(m4.find('lucky'), 'DEADPAN') && !hasStatus(m4.find('lucky'), 'DAZED') && m4.eff(m4.find('lucky')).def === Math.floor(m4.find('lucky').def * 1.5), 'Deadpan: DEF +50%, cures DAZED');
  m4.inflict(m4.find('lucky'), 'DEAF'); m4.inflict(m4.find('lucky'), 'TEMPO_DOWN');
  m4.order = ['phoenix']; m4.turnIndex = -1; m4.find('phoenix').acted = false; m4.advance();
  m4.act('phoenix', { cmd: 'item', item: 'hand_warmer', target: 'lucky' });
  check(!hasStatus(m4.find('lucky'), 'DEAF') && !hasStatus(m4.find('lucky'), 'TEMPO_DOWN') && m4.itemsUsed.includes('hand_warmer'), 'Hand Warmer cures DEAF + TEMPO DOWN');
  m4.damage(m4.find('lucky'), 999, { by: 'cop' });
  check(m4.find('lucky').ko && m4.events.some((e) => e.type === 'ko' && e.who === 'lucky') && m4.events.some((e) => e.type === 'mood' && e.mood === 'bruised'), 'KO + bruised sheet');
  check(m4.usableItems().find((i) => i.id === 'hotdish').disabled === false && m4.itemTargets('hotdish')[0].id === 'lucky', 'Hotdish targets the KO');
  m4.order = ['phoenix']; m4.turnIndex = -1; m4.find('phoenix').acted = false; m4.advance();
  m4.act('phoenix', { cmd: 'item', item: 'hotdish', target: 'lucky' });
  check(!m4.find('lucky').ko && m4.find('lucky').hp === Math.floor(m4.find('lucky').maxHp / 2), 'Hotdish revives at 50%');
  // Half-Ounce: party AMP to max, BAKED 3.
  const m5 = model({ party: [seed('lucky', 3, { amp: 0 }), seed('phoenix', 3, { amp: 0 })], enemyIds: ['cop'], rng: zeroRng, inventory: [{ id: 'half_ounce', qty: 4 }] });
  m5.start(); m5.advance();
  m5.act('lucky', { cmd: 'item', item: 'half_ounce' });
  check(m5.find('lucky').amp === m5.find('lucky').maxAmp && m5.find('phoenix').amp === m5.find('phoenix').maxAmp && hasStatus(m5.find('phoenix'), 'BAKED'), 'Half-Ounce session');
  check(m5.inventory.find((e) => e.id === 'half_ounce').qty === 3, 'consumed one');
  // Earplugs immune DEAF; fried pedalboard self OUT OF TUNE per RIFF (maxRng → always).
  const plugs = partySeed(data, 'lucky', { level: 3, equip: { wear: 'earplugs' } });
  const m6 = model({ party: [plugs], enemyIds: ['chorus'], rng: zeroRng });
  check(m6.inflict(m6.find('lucky'), 'DEAF') === false, 'Earplugs immune DEAF');
  const fried = partySeed(data, 'lucky', { level: 3, equip: { rig: 'fried_pedalboard' } });
  const m7 = model({ party: [fried], enemyIds: ['chorus'], rng: maxRng });
  m7.start(); m7.advance(); m7.act('lucky', { cmd: 'riff', riff: 'power_chord', target: 'chorus' });
  check(hasStatus(m7.find('lucky'), 'OUT_OF_TUNE') && fried.atk === 18, 'Fried Pedalboard: ATK +4, self OUT OF TUNE on a riff');
});

// ---------------------------------------------------------------------------------------------
group('enemy AI', (check) => {
  const m = model({ party: [seed('lucky', 3), seed('phoenix', 3)], enemyIds: ['goose'], rng: makeRng(7) });
  m.start();
  const goose = m.find('goose');
  let a = decide(m, goose, zeroRng);
  check(a.cmd === 'skill' && a.skill === 'hiss', `goose round 1 hisses (got ${a.skill})`);
  const r1 = new Set(); for (let i = 0; i < 20; i++) r1.add(decide(m, goose, makeRng(i)).skill);
  check(!r1.has('flee') && r1.has('hiss'), `round 1 weighted between hiss and peck, never flee (${[...r1]})`);
  m.round = 2;
  const picks = new Set();
  for (let i = 0; i < 20; i++) picks.add(decide(m, goose, makeRng(i)).skill);
  check(picks.has('peck') && !picks.has('hiss'), `goose after round 1 pecks only (${[...picks]})`);
  m.find('lucky').hp = 5;
  a = decide(m, goose, makeRng(1));
  check(a.target[0] === 'lucky', 'peck targets lowestHp');
  goose.hp = 10;
  const flees = []; for (let i = 0; i < 30; i++) flees.push(decide(m, goose, makeRng(i)).cmd);
  check(flees.includes('flee') && flees.includes('skill'), 'goose below 30% alone sometimes flees (weighted)');
  check(aiContext(m, goose).hpPct === 14 && aiContext(m, goose).allies === 0, 'ai context hp/allies');
  // Analyst: Dental Plan only below 50%.
  const m2 = model({ party: [seed('lucky', 3)], enemyIds: ['analyst'], rng: makeRng(2) });
  m2.start();
  let dental = 0; for (let i = 0; i < 40; i++) if (decide(m2, m2.find('analyst'), makeRng(i)).skill === 'dental_plan') dental++;
  check(dental === 0, 'no Dental Plan above 50%');
  m2.find('analyst').hp = 40;
  for (let i = 0; i < 40; i++) if (decide(m2, m2.find('analyst'), makeRng(i)).skill === 'dental_plan') dental++;
  check(dental > 0, 'Dental Plan below 50%');
  // Scooters: Swarm only while 3 alive; every(3) for slush; once for the cop.
  const m3 = model({ party: [seed('lucky', 3)], enemyIds: ['scooter', 'scooter', 'scooter'], rng: makeRng(5) });
  m3.start();
  let swarm = 0; for (let i = 0; i < 30; i++) if (decide(m3, m3.find('scooter'), makeRng(i)).skill === 'swarm') swarm++;
  check(swarm > 0, 'Swarm while 3 alive');
  m3.find('scooter_3').ko = true;
  swarm = 0; for (let i = 0; i < 30; i++) if (decide(m3, m3.find('scooter'), makeRng(i)).skill === 'swarm') swarm++;
  check(swarm === 0, 'no Swarm with 2 alive');
  const m4 = model({ party: [seed('lucky', 3)], enemyIds: ['slush'], rng: makeRng(5) });
  m4.start(); m4.round = 3;
  check(decide(m4, m4.find('slush'), makeRng(1)).skill === 'freeze', 'Freeze on round % 3 == 0');
  m4.round = 4;
  check(decide(m4, m4.find('slush'), makeRng(1)).skill === 'splash', 'Splash otherwise');
  const m5 = model({ party: [seed('lucky', 5), seed('phoenix', 5), seed('ryan', 4, { opts: { form: 'pocket', guest: true } })], enemyIds: ['cop'], rng: makeRng(5) });
  m5.start(); m5.round = 2;
  const cop = m5.find('cop');
  let kids = 0; for (let i = 0; i < 60; i++) { cop.usedRows = new Set(); if (decide(m5, cop, makeRng(i)).skill === 'hello_fellow_kids') kids++; }
  check(kids > 0, 'Hello Fellow Kids available from round 2');
  decide(m5, cop, makeRng(0)); cop.usedRows = new Set([0]);
  kids = 0; for (let i = 0; i < 60; i++) if (decide(m5, cop, makeRng(i)).skill === 'hello_fellow_kids') kids++;
  check(kids === 0, 'once: never again');
  const targets = new Set(); for (let i = 0; i < 40; i++) { const d = decide(m5, cop, makeRng(i)); if (d.skill === 'baton') targets.add(d.target[0]); }
  check(!targets.has('ryan') && targets.size > 0, `notRyan never targets Ryan (${[...targets]})`);
  // Ryan Pocket: Pocket sync at Toon >= 50 with Lucky un-acted.
  m5.setMeter(60);
  const rd = decide(m5, m5.find('ryan'), makeRng(0));
  const rdSet = new Set(); for (let i = 0; i < 40; i++) rdSet.add(decide(m5, m5.find('ryan'), makeRng(i)).cmd + ':' + (decide(m5, m5.find('ryan'), makeRng(i)).sync || decide(m5, m5.find('ryan'), makeRng(i)).skill));
  check(rdSet.has('sync:pocket'), `Pocket sync offered at Toon 60 (${[...rdSet]})`);
  m5.find('lucky').acted = true;
  const noSync = new Set(); for (let i = 0; i < 40; i++) noSync.add(decide(m5, m5.find('ryan'), makeRng(i)).cmd);
  check(!noSync.has('sync'), 'no Pocket once Lucky has acted');
  check(rd !== null, 'decide returns an action');
  // Possessed Ryan's Fill can hit the party (randomAny with maxRng = friendly).
  const m6 = model({ party: [seed('lucky', 3), seed('ryan', 4, { opts: { form: 'possessed', guest: true } })], enemyIds: ['whrnnng'], rng: maxRng });
  m6.start();
  const fill = decide(m6, m6.find('ryan'), { ...maxRng, float: () => 0.5 });
  check(fill.cmd === 'skill', 'Ryan decides');
  m6.act('ryan', { cmd: 'skill', skill: 'fill', target: ['lucky'] });
  check(m6.find('lucky').hp < m6.find('lucky').maxHp && m6.meter >= 8, 'friendly fire lands and Ryan adds +8 Toon');
});

// ---------------------------------------------------------------------------------------------
group('ko / win / lose / flee', (check) => {
  const m = model({ party: [seed('lucky', 1)], enemyIds: ['dev_cop', 'dev_cop'], rng: makeRng(11) });
  run(m);
  check(m.result === 'win' && m.rewards && m.rewards.xp === 6 && m.rewards.money === 0, `L1 Lucky beats two dev cops (3 XP each, $0): ${m.result} ${JSON.stringify(m.rewards)}`);
  check(evTypes(m).includes('win') && evTypes(m).includes('reward'), 'win + reward events');
  // Lose: all controllables KO'd; AUTO Ryan does not keep the party alive.
  const m2 = model({ party: [seed('lucky', 1), seed('ryan', 4, { opts: { form: 'possessed', guest: true } })], enemyIds: ['cop'], rng: makeRng(3) });
  m2.start();
  m2.damage(m2.find('lucky'), 999, { by: 'cop' });
  check(m2.result === 'lose' && m2.find('ryan').hp > 0, 'lose with Ryan still standing');
  // minHp floor and invincibility.
  const m3 = model({ party: [seed('lucky', 1)], enemyIds: ['chorus'], rng: zeroRng });
  m3.start();
  m3.damage(m3.find('chorus'), 999, { by: 'lucky' });
  check(m3.find('chorus').hp === 1 && !m3.find('chorus').ko, 'minHp 1: the chorus repeats');
  m3.invincible = true;
  m3.damage(m3.find('lucky'), 999, { by: 'chorus' });
  check(m3.find('lucky').hp === 1 && !m3.ended, 'invincible party floors at 1');
  // Flee: BAIL refused in scripted battles; otherwise a roll.
  const m4 = model({ party: [seed('lucky', 3)], enemyIds: ['goose'], rng: zeroRng, encounter: { noFlee: true } });
  m4.start(); m4.advance();
  check(m4.commands('lucky').find((c) => c.id === 'bail').reason === 'the dog has the contract', 'BAIL grayed in scripted battles');
  check(m4.act('lucky', { cmd: 'bail' }) === false, 'bail refused');
  const m5 = model({ party: [seed('lucky', 3)], enemyIds: ['goose'], rng: calmRng });
  m5.start(); m5.advance();
  m5.act('lucky', { cmd: 'bail' });
  check(m5.result === 'flee' && evTypes(m5).includes('flee'), 'bail succeeds on a 0 roll');
  const m6 = model({ party: [seed('lucky', 3)], enemyIds: ['goose'], rng: failRng });
  m6.start(); m6.advance();
  m6.act('lucky', { cmd: 'bail' });
  check(m6.result === null && m6.events.some((e) => e.type === 'text' && /bail/i.test(e.text)), "failed bail uses the turn");
  // Enemy flee leaves the fight and pays nothing; win still triggers.
  const m7 = model({ party: [seed('lucky', 3)], enemyIds: ['goose'], rng: zeroRng });
  m7.start(); m7.act('goose', { cmd: 'flee' });
  check(m7.result === 'win' && m7.rewards.xp === 0 && m7.rewards.money === 0, 'fled goose pays nothing');
  // Tutorial encounter: BAIL grayed "Not yet."
  const m8 = model({ party: [seed('lucky', 1)], enemyIds: ['drone'], rng: zeroRng, encounter: { canFlee: false, bailReason: 'Not yet.' } });
  m8.start();
  check(m8.commands('lucky').find((c) => c.id === 'bail').reason === 'Not yet.', 'tutorial BAIL reason');
});

// ---------------------------------------------------------------------------------------------
group('rewards + level-up (setup bridge)', (check) => {
  const gs = new GameState({ characters, items, equipment, start }, null).newGame();
  gs.party.add('phoenix');
  gs.party.add('brian');
  gs.party.addXp('lucky', 20); gs.party.addXp('phoenix', 20); // L2 each, 20 xp
  gs.inventory.add('pizza_slice', 1);
  const pizzaBefore = gs.inventory.count('pizza_slice');
  gs.meter = 30;
  const m = buildBattle({ state: gs, data, encounterId: 'hub_goose', rng: makeRng(21) });
  check(m.party().length === 3 && m.find('brian').fixedLevel && m.meter === 30, 'built from state with carryover meter');
  check(m.inventory.find((e) => e.id === 'pizza_slice').qty === pizzaBefore, 'inventory snapshot');
  // Force a clean, deterministic outcome: use a pizza, then KO the goose.
  m.start(); m.advance();
  const lucky = m.find('lucky');
  lucky.hp = 5;
  m.act(lucky.uid, { cmd: 'item', item: 'pizza_slice', target: 'lucky' });
  m.find('goose').drops = [{ item: 'pizza_slice', chance: 1 }];
  m.damage(m.find('goose'), 999, { by: 'lucky' });
  check(m.result === 'win' && m.rewards.xp === 9 && m.rewards.money === 4 && m.rewards.drops.includes('pizza_slice'), `rewards ${JSON.stringify(m.rewards)}`);
  check(m.rewards.levelups.length === 2 && m.rewards.levelups[0].to === 3 && m.rewards.levelups.find((l) => l.who === 'lucky').riffs.includes('Pseudopod Slap'), `level-up events ${JSON.stringify(m.rewards.levelups)}`);
  const moneyBefore = gs.money;
  const summary = applyResults(gs, m);
  check(summary.result === 'win' && gs.money === moneyBefore + 4, 'money applied');
  check(gs.party.level('lucky') === 3 && gs.party.level('phoenix') === 3 && gs.party.level('brian') === 3, 'XP to everyone; Brian stays fixed');
  check(gs.party.get('lucky').hp === gs.party.stats('lucky').maxHp && gs.party.get('lucky').amp === gs.party.stats('lucky').maxAmp, 'level-up restores HP/AMP');
  check(gs.inventory.count('pizza_slice') === pizzaBefore, 'used one pizza, dropped one');
  check(gs.meter === Math.floor(m.meter / 2), `meter carryover ${gs.meter}`);
  check(summary.levelups.some((l) => l.who === 'lucky' && l.riffs.includes('Pseudopod Slap')), 'summary carries new riffs');
  // Lose zeroes the meter; KO persists as hp 0 + KO status.
  const gs2 = new GameState({ characters, items, equipment, start }, null).newGame();
  const m2 = buildBattle({ state: gs2, data, encounterId: 'hub_goose', rng: makeRng(1) });
  m2.start(); m2.damage(m2.find('lucky'), 999, { by: 'goose' });
  applyResults(gs2, m2);
  check(gs2.party.get('lucky').hp === 0 && gs2.party.get('lucky').status.includes('KO') && gs2.meter === 0, 'lose: KO written back, meter 0');
  // Guests are not written back; joined members are added.
  const gs3 = new GameState({ characters, items, equipment, start }, null).newGame();
  const m3 = buildBattle({ state: gs3, data, encounterId: 'ep0_audition', rng: makeRng(1) });
  check(m3.find('ryan') && m3.find('ryan').guest && m3.find('ryan').form === 'possessed' && m3.find('ryan').auto, 'audition adds Ryan as a possessed guest');
  const m4 = buildBattle({ state: gs3, data, encounterId: 'alley_drone', rng: makeRng(1) });
  m4.start(); m4.join(m4.data.makeSeed('phoenix')); m4.damage(m4.find('drone'), 999, { by: 'lucky' });
  applyResults(gs3, m4);
  check(gs3.party.has('phoenix') && gs3.flags.phoenixJoined === true && !gs3.party.has('ryan'), 'Phoenix joined the real party; no Ryan');
});

// ---------------------------------------------------------------------------------------------
group('script: alley_drone (tutorial)', (check) => {
  const m = model({ party: [seed('lucky', 1)], enemyIds: ['drone'], rng: makeRng(4), script: BATTLE_SCRIPTS.ep0_drone(), encounter: { canFlee: false, bailReason: 'Not yet.', script: 'ep0_drone' } });
  m.start();
  check(m.events.some((e) => e.type === 'toast' && /STRUM/.test(e.text) && e.tip === true), 'onStart toast, as a beige tip');
  const cmds = m.commands('lucky');
  check(cmds.find((c) => c.id === 'riff').reason === 'Not yet.' && !cmds.find((c) => c.id === 'strum').disabled && !cmds.find((c) => c.id === 'tune').disabled, 'round 1: only STRUM and TUNE lit');
  const all = [];
  run(m, (mm, actor) => { all.push(...mm.drain()); return strumPolicy(mm, actor); });
  all.push(...m.drain());
  const join = all.find((e) => e.type === 'join');
  check(join && join.who === 'phoenix', 'Phoenix joins');
  const joinRound = all.slice(0, all.indexOf(join)).filter((e) => e.type === 'round').pop();
  check(joinRound && joinRound.n === 2, `joins on round 2 (round ${joinRound && joinRound.n})`);
  check(all.some((e) => e.type === 'text' && /NONCOMPLIANT/.test(e.text)), 'onHpBelow 50 fired');
  const toasts = all.filter((e) => e.type === 'toast');
  check(toasts.some((e) => /RIFF spends/.test(e.text)) && toasts.filter((e) => /RIFF spends|TOON meter/.test(e.text)).every((e) => e.tip === true), 'the tutorial toasts are tips');
  check(toasts.filter((e) => /^Phoenix:/.test(e.text)).every((e) => !e.tip), "Phoenix's line is not a tip");
  check(all.some((e) => e.type === 'text' && /severance/.test(e.text)), 'onDefeat line');
  check(m.result === 'win' && m.flags.tutorialDone === true && m.round <= 4, `win by round ${m.round}`);
  check(m.find('lucky').hp >= 10, `Lucky survives comfortably (${m.find('lucky').hp}/28)`);
  check(m.rewards.xp === 8 && m.rewards.money === 2, 'drone pays 8 XP, $2');
  // Every roll at its best: Lucky crits for the drone's whole 40 HP in round 1. It must not end the fight
  // before Phoenix arrives.
  const c = model({ party: [seed('lucky', 1, { equip: { wear: 'slime_sunglasses' } })], enemyIds: ['drone'], rng: maxRng, script: BATTLE_SCRIPTS.ep0_drone(), encounter: { canFlee: false, bailReason: 'Not yet.', script: 'ep0_drone' } });
  c.start();
  c.damage(c.find('drone'), 40, { by: 'lucky' });
  check(!c.ended && c.find('drone').hp === 1, `a 40-damage hit in round 1 leaves the drone at 1 (${c.find('drone').hp})`);
  run(c);
  check(c.result === 'win' && !!c.find('phoenix') && c.find('phoenix').joined === true, 'the drone falls after Phoenix has joined');
});

// ---------------------------------------------------------------------------------------------
group('script: ep0_audition', (check) => {
  const party = (l) => [seed('lucky', l), seed('phoenix', l), seed('brian'), seed('ryan', 4, { opts: { form: 'possessed', guest: true } })];
  const enc = { ...encounters.ep0_audition };
  const m = new BattleModel({ encounter: enc, party: party(4), data, rng: makeRng(2024), meter: 0, flags: {}, script: BATTLE_SCRIPTS.ep0_audition(), inventory: [{ id: 'pizza_slice', qty: 2 }], money: 4 });
  const all = [];
  run(m, (mm, actor) => { all.push(...mm.drain()); return smartPolicy(mm, actor); });
  all.push(...m.drain());
  check(m.result === 'win', `audition result ${m.result} at round ${m.round}`);
  check(m.round === 7 || m.living('enemy').length === 0, `ends on round 7 (${m.round}) or both walls down`);
  check(all.some((e) => e.type === 'caption' && /arms belong to the goo/.test(e.text)), 'onStart caption');
  check(all.some((e) => e.type === 'caption' && /Tempo's good/.test(e.text)), 'round 3 caption');
  check(all.some((e) => e.type === 'uiTear' && e.level === 1), 'uiTear 1');
  check(all.some((e) => e.type === 'transform' && e.who === 'ryan'), 'Ryan transforms');
  check(m.flags.auditionWon === true && m.rewards.xp === 50 && m.rewards.money === 0 && !m.rewards.drops.includes('tinny_ride_cymbal'), `reward ${JSON.stringify(m.rewards)}`);
  check(m.commands('lucky').find((c) => c.id === 'bail').disabled, 'noFlee');
  check(all.filter((e) => e.type === 'damage' && e.by === 'ryan').length > 0, 'Ryan did damage');
});

// ---------------------------------------------------------------------------------------------
group('script: ep0_zerkel', (check) => {
  const mk = (rngSeed, party) => new BattleModel({ encounter: { ...encounters.ep0_zerkel }, party: party || [seed('lucky', 4), seed('phoenix', 4), seed('brian'), seed('ryan', 4, { opts: { form: 'possessed', guest: true } })], data, rng: makeRng(rngSeed), meter: 0, flags: {}, script: BATTLE_SCRIPTS.ep0_zerkel(), inventory: [], money: 4 });
  // Played straight: the band wins the front row over.
  const m = mk(77);
  const all = [];
  run(m, (mm, actor) => { all.push(...mm.drain()); return smartPolicy(mm, actor); });
  all.push(...m.drain());
  check(m.result === 'win' && m.flags.zerkelWon === true, `Zerkel is won (${m.result}, round ${m.round})`);
  check(all.some((e) => e.type === 'text' && /arms come unfolded/.test(e.text)), 'the arms come unfolded');
  check(all.some((e) => e.type === 'caption' && /Everyone can see the drummer/.test(e.text)), "Ryan's opening caption: the stage fright is on the page");
  check(m.rewards.xp === 0 && m.rewards.money === 0, `it pays nothing: the chapter's XP and money budgets do not move (${JSON.stringify(m.rewards)})`);
  // Nobody plays: round 8 ends it in the band's favor anyway.
  const m2 = mk(5);
  const all2 = [];
  run(m2, (mm, actor) => { all2.push(...mm.drain()); return { cmd: 'tune' }; });
  all2.push(...m2.drain());
  check(m2.result === 'win' && m2.round <= 8 && m2.flags.zerkelWon === true, `tuning only still wins by round 8 (${m2.result}, round ${m2.round})`);
  // Cannot be lost: a wipe ends it in the band's favor and stands everyone back up.
  const m3 = mk(5, [seed('lucky', 4), seed('phoenix', 4), seed('brian')]);
  m3.start();
  for (const id of ['lucky', 'phoenix', 'brian']) m3.damage(m3.find(id), 999, { by: 'folded_arms' });
  check(m3.result === 'win' && m3.flags.zerkelWon === true, `wipe → win (${m3.result})`);
  check(['lucky', 'phoenix', 'brian'].every((id) => !m3.find(id).ko && m3.find(id).hp >= 1), 'the wiped band stands back up');
});

// ---------------------------------------------------------------------------------------------
group('script: ep0_rehearsal', (check) => {
  const party = [seed('lucky', 4), seed('phoenix', 4), seed('brian'), seed('ryan', 4, { opts: { form: 'possessed', guest: true } })];
  const m = new BattleModel({ encounter: { ...encounters.ep0_rehearsal }, party, data, rng: makeRng(77), meter: 0, flags: {}, script: BATTLE_SCRIPTS.ep0_rehearsal(), inventory: [], money: 4 });
  const all = [];
  run(m, (mm, actor) => { all.push(...mm.drain()); return smartPolicy(mm, actor); });
  all.push(...m.drain());
  check(m.result === 'win', `rehearsal result ${m.result} round ${m.round}`);
  const word = all.find((e) => e.type === 'word' && e.word === 'kraaang');
  check(!!word, 'ended on KRAAANG');
  check(m.round <= 8, `KRAAANG by round 8 (round ${m.round})`);
  check(hasStatus(m.find('brian'), 'OUT_OF_TUNE'), 'Brian OUT OF TUNE');
  check(all.some((e) => e.type === 'transform' && e.who === 'brian' && /fried/.test(e.sheet)), 'Brian → fried sheet');
  check(all.some((e) => e.type === 'say' && e.who === 'brian' && /normal music/.test(e.text)), "Brian's line");
  check(m.flags.kraaangFired === true && m.rewards.xp === 30, 'flags + 30 XP');
  check(m.find('chorus').hp >= 1, 'the chorus repeats (minHp)');
  // Forced on round 8 when nobody reaches Toon 2 (strum-only, Brian halving): also a win.
  const m2 = new BattleModel({ encounter: { ...encounters.ep0_rehearsal }, party: [seed('lucky', 4), seed('phoenix', 4), seed('brian'), seed('ryan', 4, { opts: { form: 'possessed', guest: true } })], data, rng: makeRng(5), meter: 0, flags: {}, script: BATTLE_SCRIPTS.ep0_rehearsal(), inventory: [], money: 4 });
  const all2 = [];
  run(m2, (mm, actor) => { all2.push(...mm.drain()); return { cmd: 'tune' }; });
  all2.push(...m2.drain());
  check(m2.result === 'win' && m2.round === 8 && all2.some((e) => e.type === 'text' && /links up on its own/.test(e.text)), `forced KRAAANG on round 8 (round ${m2.round})`);
  // Cannot be lost: a wipe fires the forced KRAAANG.
  const m3 = new BattleModel({ encounter: { ...encounters.ep0_rehearsal }, party: [seed('lucky', 4), seed('phoenix', 4), seed('brian')], data, rng: makeRng(5), meter: 0, flags: {}, script: BATTLE_SCRIPTS.ep0_rehearsal(), inventory: [], money: 4 });
  m3.start();
  for (const id of ['lucky', 'phoenix', 'brian']) m3.damage(m3.find(id), 999, { by: 'chorus' });
  check(m3.result === 'win' && m3.flags.kraaangFired, 'wipe → forced KRAAANG → win');
  // Cannot be lost means the band walks out of the rehearsal: a wipe stands everyone back up at 1 HP.
  check(['lucky', 'phoenix', 'brian'].every((id) => !m3.find(id).ko && m3.find(id).hp >= 1), `the wiped band stands back up (${['lucky', 'phoenix', 'brian'].map((id) => `${id}:${m3.find(id).hp}`)})`);
  check(m3.events.filter((e) => e.type === 'status' && e.status === 'KO' && !e.on).length === 3 && m3.events.filter((e) => e.type === 'heal' && e.revive).length === 3, 'three revive events for the scene');
  const st3 = new GameState({ characters, items, equipment, start }, null);
  st3.newGame(); st3.party.add('phoenix'); st3.party.add('brian');
  applyResults(st3, m3);
  check(st3.party.members.every((mm) => mm.hp >= 1 && !mm.status.includes('KO')), `applyResults after the wipe: nobody leaves at 0 HP (${st3.party.members.map((mm) => `${mm.id}:${mm.hp}`)})`);
});

// ---------------------------------------------------------------------------------------------
group('script: ep0_palmers_set', (check) => {
  const party = (l) => [seed('lucky', l), seed('phoenix', l), seed('ryan', 4, { opts: { form: 'pocket', guest: true } })];
  const OPTIONS = ['[Keep fighting it]', '[Let go]'];
  const captionsOf = (evs) => evs.filter((e) => e.type === 'caption').map((e) => e.text);
  const ordered = (list, ...texts) => { const idx = texts.map((t) => list.indexOf(t)); return idx.every((i) => i >= 0) && idx.every((i, k) => k === 0 || i > idx[k - 1]); };
  // [Let go]: the question, then the arm on the spot, then the Eternity on Ryan's next turn (as before the choice).
  const m = new BattleModel({ encounter: { ...encounters.ep0_palmers_set }, party: party(5), data, rng: makeRng(303), meter: 25, flags: {}, script: BATTLE_SCRIPTS.ep0_palmers_set(), inventory: [], money: 20 });
  const all = [];
  run(m, (mm, actor) => { all.push(...mm.drain()); return smartPolicy(mm, actor); }, { choose: 1 });
  all.push(...m.drain());
  check(m.result === 'win', `palmers result ${m.result} round ${m.round}`);
  check(all.some((e) => e.type === 'status' && e.target === 'cop' && e.status === 'ON_HOLD'), 'cop ON HOLD');
  check(all.some((e) => e.type === 'text' && /front row's hair/.test(e.text)) && all.some((e) => e.type === 'anim' && e.key === 'mohawk_off'), 'mohawk comes off on the first power chord');
  const spawns = all.filter((e) => e.type === 'spawn');
  const spawnRound = all.slice(0, all.indexOf(spawns[0])).filter((e) => e.type === 'round').pop();
  check(spawns.length === 2 && spawnRound && spawnRound.n === 3, `backup ×2 on round 3 (${spawns.length}, round ${spawnRound && spawnRound.n})`);
  const askIdx = all.findIndex((e) => e.type === 'prompt');
  const ask = all[askIdx];
  check(askIdx > 0 && JSON.stringify(ask.options) === JSON.stringify(OPTIONS) && ask.answered === 1, `one prompt, [Keep fighting it] / [Let go], answered [Let go] (${ask && JSON.stringify(ask.options)}, ${ask && ask.answered})`);
  check(all[askIdx - 1].type === 'caption' && /goo wants all of it/.test(all[askIdx - 1].text), "Ryan's caption comes right before the question");
  const capsLetGo = all.filter((e) => e.type === 'caption').map((e) => e.text);
  check(capsLetGo.indexOf("[I've been fighting the possession. That was a mistake.]") > capsLetGo.indexOf('[The goo wants all of it.]') && all.findIndex((e) => e.type === 'caption' && /fighting the possession/.test(e.text)) > askIdx, '"That was a mistake" lands after the answer, as the decision');
  check(all.filter((e) => e.type === 'prompt').length === 1 && m.log.filter((l) => l.prompt).length === 1 && m.log.find((l) => l.prompt).index === 1, 'asked once, logged once');
  check(m.flags.letGo === true && m.flags.eternityChoice === 'letGo' && m.flags.eternityArmed === true && m.flags.eternityFired === true, 'letGo (eternityChoice letGo), armed and fired');
  const armIdx = all.findIndex((e) => e.type === 'lockInput' && e.on);
  check(armIdx > askIdx && all.slice(askIdx, armIdx).every((e) => e.type !== 'round' && e.type !== 'turn'), '[Let go] arms on the spot: input locks before anyone else moves');
  const askRound = all.slice(0, askIdx).filter((e) => e.type === 'round').pop();
  check(askRound && askRound.n <= 6, `asked by round 6 (round ${askRound && askRound.n})`);
  check(!captionsOf(all).some((t) => /Holding it|couldn't/.test(t)), 'no holding captions on [Let go]');
  const words = all.filter((e) => e.type === 'word' && e.scripted).map((e) => e.word);
  check(JSON.stringify(words) === JSON.stringify(['doom', 'crack', 'thud']), `the three words in order (${words})`);
  check(all.filter((e) => e.type === 'wait' && e.ms === 900).length === 3, 'three 900 ms waits');
  check(all.some((e) => e.type === 'damage' && e.amount === 999 && e.scripted) || all.some((e) => e.type === 'damage' && e.scripted && e.target === 'cop'), 'DOOM damage 999');
  check(all.some((e) => e.type === 'background' && e.id === 'palmers_roof_peel'), 'CRACK peels the roof');
  check(all.some((e) => e.type === 'shake' && e.ms === 1200), 'THUD shakes 1200');
  check(all.some((e) => e.type === 'transform' && e.who === 'ryan' && e.form === 'eternity' && e.size === 64), 'Ryan → The Eternity 64 px');
  check(m.meter === 100 && m.toonLevel === 4, 'meter 100 = Toon 4');
  check(all.some((e) => e.type === 'caption' && /Rhythm achieved/.test(e.text)), 'Rhythm achieved');
  check(m.rewards.xp === 100 && m.rewards.money === 0 && m.rewards.drops.includes('price_tag_jacket'), `reward ${JSON.stringify(m.rewards)}`);
  check(m.enemies().every((c) => c.ko || c.fled), 'cops gone');
  // Cops flee instead of dying before the Eternity; the last one gone holds the win and puts the question.
  const m2 = new BattleModel({ encounterId: 'ep0_palmers_set', encounter: { ...encounters.ep0_palmers_set }, party: party(5), data, rng: makeRng(1), meter: 25, flags: {}, script: BATTLE_SCRIPTS.ep0_palmers_set(), inventory: [], money: 0 });
  m2.start();
  m2.damage(m2.find('cop'), 999, { by: 'lucky' });
  check(m2.find('cop').fled && !m2.find('cop').ko && m2.events.some((e) => e.type === 'leave' && e.who === 'cop'), 'cop crawls toward the exit');
  check(m2.result === null && m2.suspendEnd === true && !!m2.pendingPrompt && m2.invincible && !m2.flags.eternityArmed && !m2.inputLocked, `last cop gone: win held, the question put, not yet armed (result ${m2.result}, suspend ${m2.suspendEnd}, prompt ${!!m2.pendingPrompt}, armed ${m2.flags.eternityArmed})`);
  const t2 = m2.advance();
  check(t2 && t2.prompt === m2.pendingPrompt && t2.actor === null && m2.round === 1 && m2.turnIndex === -1, 'advance() returns the prompt, not an actor, until it is answered');
  check(m2.checkEnd() === null && m2.result === null, 'the end check waits on the answer');
  // [Keep fighting it] with nobody left to fight: input locks, the rounds tick, Ryan holds twice, then fires anyway.
  const m2Round = m2.round;
  run(m2, smartPolicy, { choose: 0 });
  const caps2 = captionsOf(m2.events);
  check(m2.pendingPrompt === null && m2.events.find((e) => e.type === 'prompt').answered === 0 && m2.flags.letGo === false && m2.flags.eternityChoice === 'keptFighting', 'answered [Keep fighting it]: letGo false, eternityChoice keptFighting');
  check(ordered(caps2, '[Holding it.]', '[Holding it. Holding it.]', "[I couldn't.]", '[I am not trapped in the goo. The goo is trapped in the pocket.]'), `the two holding captions, "[I couldn't.]", then the Eternity (${JSON.stringify(caps2)})`);
  const m2Words = m2.events.filter((e) => e.type === 'word' && e.scripted).map((e) => e.word);
  check(m2.result === 'win' && m2.flags.eternityArmed === true && m2.flags.eternityFired === true && JSON.stringify(m2Words) === JSON.stringify(['doom', 'crack', 'thud']), `the Eternity still fires (${m2.result}, words ${m2Words})`);
  check(m2.round === m2Round + 2, `[Keep fighting it] fires exactly two rounds later (round ${m2Round} → ${m2.round})`);
  const lock2 = m2.events.findIndex((e) => e.type === 'lockInput' && e.on);
  const hold2 = m2.events.findIndex((e) => e.type === 'caption' && e.text === '[Holding it.]');
  check(lock2 >= 0 && lock2 < hold2, 'nobody left to fight: input locked for the hold, the rounds tick on their own');
  const spawn2 = m2.events.findIndex((e) => e.type === 'spawn');
  const unlock2 = m2.events.findIndex((e, i) => i > spawn2 && e.type === 'lockInput' && !e.on);
  const quit2 = m2.events.findIndex((e) => e.type === 'caption' && e.text === "[I couldn't.]");
  check(spawn2 > hold2 && unlock2 > spawn2 && unlock2 < quit2, `the round-3 raid arrives mid-hold and gives the command window back (spawn ${spawn2}, unlock ${unlock2}, quit ${quit2})`);
  const raidTurn2 = m2.log.find((l) => l.action && l.who === 'lucky' && l.round === m2Round + 2); // absent when Ryan rolled first and ended it
  check(!raidTurn2 || raidTurn2.action.cmd !== 'tune', `the player fights the raid, not a locked-input TUNE (${raidTurn2 ? raidTurn2.action.cmd : 'Ryan went first'})`);
  check(m2.events.filter((e) => e.type === 'uiTear').length === 1 && m2.events.find((e) => e.type === 'uiTear').level === 2, 'uiTear 2, once');
  check(m2.rewards && m2.rewards.xp === 100 && m2.rewards.drops.includes('price_tag_jacket'), `with the reward (${JSON.stringify(m2.rewards)})`);
  // The same hold when a KRAAANG knocks the last backup off-panel (no onDefeat on that path); [Let go] from there.
  const m3 = new BattleModel({ encounterId: 'ep0_palmers_set', encounter: { ...encounters.ep0_palmers_set }, party: party(5), data, rng: knockRng, meter: 25, flags: {}, script: BATTLE_SCRIPTS.ep0_palmers_set(), inventory: [], money: 0 });
  m3.start();
  m3.spawn('backup_cop'); m3.spawn('backup_cop');
  m3.damage(m3.find('cop'), 999, { by: 'lucky' });
  check(m3.find('cop').fled && m3.result === null && !m3.suspendEnd && !m3.pendingPrompt && !m3.flags.eternityArmed, 'the cop leaving with backups on stage does not ask');
  m3.forceNoise('kraaang', 'lucky');
  check(m3.enemies().filter((c) => c.offPanel).length === 2 && m3.living('enemy').length === 0, `KRAAANG knocks both backups off-panel (${m3.enemies().map((c) => `${c.uid}:${c.offPanel ? 'off' : c.fled ? 'fled' : c.hp}`)})`);
  check(m3.result === null && m3.suspendEnd === true && !!m3.pendingPrompt && !m3.flags.eternityArmed, `off-panel last cop: win held, the question put (result ${m3.result})`);
  const m3Round = m3.round;
  run(m3, smartPolicy, { choose: 1 });
  check(m3.result === 'win' && m3.flags.letGo === true && m3.flags.eternityChoice === 'letGo' && m3.flags.eternityFired === true && m3.round <= m3Round + 1, `[Let go] after the knock-off: the Eternity on Ryan's next turn (${m3.result}, round ${m3Round} → ${m3.round})`);
  // [Keep fighting it] with the cops still on stage (tuning only: the meter or the round-6 clock asks): the walls
  // keep fighting for two more of Ryan's turns, the player keeps the command window, HP floors at 1, and Ryan
  // gives up on his third turn, two rounds after the question (three when he had already played that round).
  const m4 = new BattleModel({ encounterId: 'ep0_palmers_set', encounter: { ...encounters.ep0_palmers_set }, party: party(6), data, rng: makeRng(8), meter: 25, flags: {}, script: BATTLE_SCRIPTS.ep0_palmers_set(), inventory: [], money: 0 });
  run(m4, () => ({ cmd: 'tune' }), { choose: 0 });
  const ev4 = m4.events;
  const ask4 = ev4.findIndex((e) => e.type === 'prompt');
  const roundIdx4 = ev4.map((e, i) => (e.type === 'round' ? i : -1)).filter((i) => i >= 0 && i < ask4).pop();
  const askRound4 = roundIdx4 >= 0 ? ev4[roundIdx4] : null;
  const ryanPlayed4 = ev4.slice(roundIdx4, ask4).some((e) => e.type === 'turn' && e.who === 'ryan');
  const expected4 = askRound4 ? askRound4.n + (ryanPlayed4 ? 3 : 2) : -1;
  check(ask4 >= 0 && !!askRound4 && askRound4.n <= 6, `tuning only: asked by round 6 (round ${askRound4 && askRound4.n})`);
  check(m4.enemies().filter((c) => c.present).length === 3, 'the cop and both backups were on stage');
  check(m4.result === 'win' && m4.flags.letGo === false && m4.flags.eternityChoice === 'keptFighting' && m4.flags.eternityFired === true && m4.round === expected4, `held two of Ryan's turns with the cops on stage, then fired (${m4.result}, asked round ${askRound4 && askRound4.n}${ryanPlayed4 ? ' after Ryan played' : ''}, fired round ${m4.round}, expected ${expected4})`);
  const caps4 = captionsOf(ev4);
  check(ordered(caps4, '[The goo wants all of it.]', '[Holding it.]', '[Holding it. Holding it.]', "[I couldn't.]", "[I've been fighting the possession. That was a mistake.]", '[Rhythm achieved.]'), `the hold's captions in order (${JSON.stringify(caps4)})`);
  const quit4 = ev4.findIndex((e) => e.type === 'caption' && e.text === "[I couldn't.]");
  const lock4 = ev4.findIndex((e) => e.type === 'lockInput' && e.on);
  check(lock4 > quit4, "the player keeps the command window through the hold; input locks at [I couldn't.]");
  const hits4 = ev4.slice(ask4, quit4).filter((e) => e.type === 'damage' && !e.miss && e.amount > 0 && ['lucky', 'phoenix'].includes(e.target));
  check(hits4.length > 0, `the walls keep fighting through the hold (${hits4.length} hits on the band)`);
  check(['lucky', 'phoenix'].every((id) => !m4.find(id).ko && m4.find(id).hp >= 1) && !ev4.some((e) => e.type === 'ko' && ['lucky', 'phoenix'].includes(e.who)), `from the question on, HP floors at 1 (${['lucky', 'phoenix'].map((id) => `${id}:${m4.find(id).hp}`)})`);
  check(m4.enemies().every((c) => c.ko || c.fled) && m4.rewards.xp === 100, 'cops gone, 100 XP');
});

// =============================================================================================
// Chapter 2 (docs/chapters/CH02_DESIGN.md "Battle additions", "Battles")
// =============================================================================================

/** A GameState with the Chapter 2 band at one level, for buildBattle (the per-encounter overrides live there). */
function ch2State({ level = 9, lucky = 'thrift_telecaster', phoenix = 'pbass_copy', wear = null, inv = [], money = 14 } = {}) {
  const gs = new GameState({ characters, items, equipment, start }, null).newGame();
  for (const id of ['phoenix', 'diego', 'warner']) gs.party.add(id);
  for (const id of ['lucky', 'phoenix', 'diego']) { const mm = gs.party.get(id); mm.level = level; mm.xp = characters.xpTable[level - 1]; }
  gs.party.equip('lucky', lucky); gs.party.equip('phoenix', phoenix);
  if (wear) gs.party.equip('lucky', wear);
  gs.party.healAll();
  gs.inventory.fromJSON(inv);
  gs.money = money; gs.meter = 0; gs.words = ['squelch'];
  return gs;
}
const MELT = { id: 'MELTING', who: 'phoenix' };
const ch2Battle = (encounterId, { rng = makeRng(7), state = ch2State(), field = MELT } = {}) => buildBattle({ state, data, encounterId, rng, fieldStatus: field });

/** A Chapter 2 player: Tupperware on Phoenix, heals under 40%, the timed riffs with the given timing, else the best riff or STRUM. */
function ch2Policy(timingArg) {
  return (m, me) => {
    // `timingArg` is 'on', 'off', or a function that answers one press at a time (a player who finds some crashes).
    const timing = typeof timingArg === 'function' ? timingArg() : timingArg;
    const enemiesT = m.targetable('enemy');
    const lowest = enemiesT.slice().sort((a, c) => a.hp - c.hp)[0];
    const riff = (id) => m.riffMenu(me.uid).find((e) => e.id === id && !e.disabled);
    const item = (id) => m.usableItems().find((e) => e.id === id && e.qty > 0 && !e.disabled);
    const weakest = m.living('party').slice().sort((a, c) => a.hp / a.maxHp - c.hp / c.maxHp)[0];
    if (!lowest) return { cmd: 'tune' };
    if (me.id === 'phoenix' && hasStatus(me, 'MELTING') && item('tupperware')) return { cmd: 'item', item: 'tupperware', target: 'phoenix' };
    if (weakest && weakest.hp / weakest.maxHp < 0.4) {
      if (me.id === 'diego' && riff('positive_vibration')) return { cmd: 'riff', riff: 'positive_vibration', target: weakest.uid };
      const sync = m.syncMenu(me.uid).find((e) => e.id === 'shared_aura' && !e.disabled);
      if (sync && (weakest.id === 'lucky' || weakest.id === 'phoenix')) return { cmd: 'sync', sync: 'shared_aura' };
      const food = item('rebar_corn_dog') || item('pizza_slice');
      if (food) return { cmd: 'item', item: food.id, target: weakest.uid };
    }
    if (me.id === 'lucky') {
      if (riff('guitar_swing')) {
        const lockers = enemiesT.filter((e) => e.lock);
        const t = timing === 'on' ? (lockers.find((e) => e.lock.target === 'lucky') || lockers[0] || lowest) : lowest;
        return { cmd: 'riff', riff: 'guitar_swing', target: t.uid, timing };
      }
      if (riff('power_chord') && me.amp >= 7) return { cmd: 'riff', riff: 'power_chord', target: lowest.uid };
    }
    if (me.id === 'warner' && riff('crash')) return { cmd: 'riff', riff: 'crash', target: lowest.uid, timing };
    if (me.id === 'phoenix' && riff('root_note') && me.amp >= 7) return { cmd: 'riff', riff: 'root_note', target: lowest.uid };
    if (me.id === 'diego' && riff('heavy') && me.amp >= 9) return { cmd: 'riff', riff: 'heavy', target: lowest.uid };
    return { cmd: 'strum', target: lowest.uid };
  };
}

// ---------------------------------------------------------------------------------------------
group('ch2: stats, guests, chops', (check) => {
  const diego = (l) => levelStats(characters.characters.diego, l);
  const row = (s) => [s.hp, s.amp, s.atk, s.def, s.spd, s.lck].join('/');
  // docs/PROGRESSION.md "Stats": the table is the acceptance test.
  check(row(diego(7)) === '66/22/15/10/12/14', `Diego L7 ${row(diego(7))}`);
  check(row(diego(8)) === '72/24/16/11/13/15', `Diego L8 ${row(diego(8))}`);
  check(row(diego(13)) === '102/30/24/16/15/17', `Diego L13 ${row(diego(13))}`);
  check(row(diego(19)) === '138/37/35/22/18/20', `Diego L19 ${row(diego(19))}`);
  check(row(diego(28)) === '192/49/51/31/23/25', `Diego L28 ${row(diego(28))}`);
  check(row(diego(38)) === '252/61/68/41/28/30', `Diego L38 ${row(diego(38))}`);
  check(row(levelStats(characters.characters.warner, 8)) === '74/12/15/12/15/8', `Warner L8 ${row(levelStats(characters.characters.warner, 8))}`);

  const gs = ch2State({ level: 8 });
  check(gs.party.levelOf('warner') === 8 && gs.party.level('warner') === 8, 'Warner sits at Lucky\'s level');
  gs.party.get('lucky').level = 11;
  check(gs.party.levelOf('warner') === 11 && gs.party.stats('warner').maxHp === levelStats(characters.characters.warner, 11).hp, 'Warner follows Lucky up');
  check(gs.party.addXp('warner', 9999) === null && gs.party.get('warner').xp === characters.xpTable[6], 'Warner earns no XP');
  // Chops: one per level from 9, for the members who have a tree.
  const g2 = ch2State({ level: 8 });
  const up = g2.party.addXp('lucky', 365 - 275);
  check(up && up.to === 9 && up.chops === 1 && g2.party.get('lucky').chops === 1, `L8 -> L9 pays one chop (${JSON.stringify(up)})`);
  const g3 = ch2State({ level: 7 });
  const up3 = g3.party.addXp('diego', 275 - 200);
  check(up3 && up3.to === 8 && up3.chops === 0 && g3.party.get('diego').chops === 0, 'L7 -> L8 pays none');
  const up4 = g3.party.addXp('phoenix', 470 - 200);
  check(up4 && up4.to === 10 && up4.chops === 2, 'L7 -> L10 pays two (9 and 10)');

  // buildBattle: per-encounter overrides and the field status.
  const m = ch2Battle('ch02_riot_solo');
  const w = m.find('warner');
  check(w.auto && !w.controllable && w.minHp === 1 && w.fixedLevel && w.level === 9, `Riot Solo: Warner is AUTO, minHp 1, at Lucky's level (${w.auto}/${w.minHp}/${w.level})`);
  check(hasStatus(m.find('phoenix'), 'MELTING') && !hasStatus(m.find('lucky'), 'MELTING'), 'the map\'s field status opens the fight on Phoenix only');
  check(!hasStatus(ch2Battle('ch02_gnats', { field: null }).find('phoenix'), 'MELTING'), 'no field status off the Belt');
  const m2 = ch2Battle('ch02_gnats');
  check(!m2.find('warner').auto && m2.find('warner').controllable, 'the player has Warner in an ordinary fight');
  // The pinned level does not earn XP from a win, and a real win does not throw on him.
  const gs5 = ch2State({ level: 8 });
  const m5 = ch2Battle('ch02_gnats', { state: gs5 });
  m5.start();
  for (const e of m5.living('enemy')) m5.damage(e, 9999, { by: 'lucky' });
  const sum = applyResults(gs5, m5);
  check(sum.result === 'win' && sum.xp === 21 && gs5.party.get('warner').xp === characters.xpTable[6] && gs5.party.get('lucky').xp === characters.xpTable[7] + 21, `gnats pay 21 XP to the band, none to Warner (${sum.xp})`);
});

// ---------------------------------------------------------------------------------------------
group('ch2: statuses', (check) => {
  // STUNNED is DAZED by another name: the sunglasses block it, Deadpan cures it, it costs a turn.
  const a = model({ party: [seed('lucky', 9, { equip: { instrument: 'beatup_guitar', wear: 'slime_sunglasses' } }), seed('phoenix', 9)], rng: calmRng });
  a.start();
  check(a.inflict(a.find('lucky'), 'STUNNED', 1) === false, 'sunglasses (immune DAZED) block STUNNED');
  check(a.inflict(a.find('phoenix'), 'STUNNED', 1) === true && hasStatus(a.find('phoenix'), 'STUNNED'), 'STUNNED lands on Phoenix');
  let t = a.advance();
  while (t && t.actor.id !== 'lucky') { a.act(t.actor.uid, a.decide(t.actor)); t = a.advance(); }
  a.act('lucky', { cmd: 'tune' });
  const skipped = a.events.some((e) => e.type === 'skip' && e.who === 'phoenix' && e.reason === 'STUNNED');
  run(a, strumPolicy, { maxRounds: 3 });
  check(skipped || a.events.some((e) => e.type === 'skip' && e.who === 'phoenix' && e.reason === 'STUNNED'), 'STUNNED skips the turn');
  check(riffs.deadpan.cure.includes('STUNNED'), 'Deadpan cures STUNNED');

  // MELTING: DEF x0.75, 5% a round, never below 1, survives a cure-all and a KO, and a Tupperware ends it.
  const b = model({ party: [seed('lucky', 9), seed('phoenix', 9, { status: ['MELTING'] })], rng: calmRng, inventory: [{ id: 'tupperware', qty: 1 }], enemyIds: ['folded_arms'] });
  const ph = b.find('phoenix');
  check(hasStatus(ph, 'MELTING') && b.eff(ph).def === Math.floor(ph.def * 0.75), `MELTING: DEF ${b.eff(ph).def} of ${ph.def}`);
  b.start();
  const hp0 = ph.hp;
  b.endRound();
  check(ph.hp === hp0 - Math.floor(ph.maxHp * 0.05), `MELTING drips 5% (${hp0} -> ${ph.hp})`);
  ph.hp = 2; b.endRound(); b.endRound();
  check(ph.hp === 1 && !ph.ko, 'the drip never knocks Phoenix out');
  ph.hp = ph.maxHp;
  b.act('lucky', { cmd: 'sync', sync: 'shared_aura' });
  check(hasStatus(ph, 'MELTING'), 'Shared Aura does not dry Phoenix off');
  b.act('lucky', { cmd: 'item', item: 'tupperware', target: 'phoenix' });
  check(!hasStatus(ph, 'MELTING'), 'a Tupperware does');
  check(b.eff(ph).def === ph.def, 'DEF is back');

  // HIDING: no turn, cannot be targeted, does not count as standing. CONFUSED: targetable, the turn is spent.
  const c = model({ party: [seed('lucky', 9), seed('phoenix', 9), seed('diego', 9)], rng: makeRng(4), enemyIds: ['goose'] });
  c.start();
  c.inflict(c.find('diego'), 'HIDING');
  c.inflict(c.find('phoenix'), 'CONFUSED');
  check(!c.targetable('party').some((x) => x.id === 'diego') && c.targetable('party').some((x) => x.id === 'phoenix'), 'HIDING is untargetable; CONFUSED is not');
  let diegoTurn = false; let phoenixInput = false;
  for (let i = 0; i < 12 && !c.ended; i++) {
    const tt = c.advance();
    if (!tt) break;
    if (tt.actor.id === 'diego') diegoTurn = true;
    if (tt.actor.id === 'phoenix') phoenixInput = true;
    c.act(tt.actor.uid, tt.needsInput ? { cmd: 'tune' } : c.decide(tt.actor));
  }
  check(!diegoTurn && !phoenixInput, 'neither a HIDING nor a CONFUSED member is handed a turn');
  check(c.events.some((e) => e.type === 'text' && e.text === "Phoenix's hands hover over the strings."), 'CONFUSED prints its line');
  check(!c.events.some((e) => e.type === 'damage' && e.target === 'diego'), 'nothing hit the member behind the amp');
  check(c.rally('diego') === true && c.rally('diego') === false && !hasStatus(c.find('diego'), 'HIDING'), 'rally ends HIDING once');
  check(c.rally('phoenix') && !hasStatus(c.find('phoenix'), 'CONFUSED') && c.events.some((e) => e.type === 'rally' && e.who === 'phoenix'), 'rally ends CONFUSED');
  // The loss check: a band whose only upright members are HIDING or CONFUSED has lost.
  const d = model({ party: [seed('lucky', 9), seed('phoenix', 9), seed('diego', 9)], rng: calmRng, enemyIds: ['goose'] });
  d.start();
  d.inflict(d.find('diego'), 'HIDING'); d.inflict(d.find('phoenix'), 'CONFUSED');
  d.damage(d.find('lucky'), 9999, { by: 'goose' });
  check(d.result === 'lose', `Lucky down with Phoenix CONFUSED and Diego HIDING is a loss (${d.result})`);
  const e2 = model({ party: [seed('lucky', 9), seed('phoenix', 9), seed('diego', 9)], rng: calmRng, enemyIds: ['goose'] });
  e2.start();
  e2.inflict(e2.find('diego'), 'HIDING');
  e2.damage(e2.find('lucky'), 9999, { by: 'goose' });
  check(e2.result === null, 'with Phoenix standing the fight goes on');

  // Hold the Beat: no TEMPO DOWN on the band while Warner stands. Hold Space: half damage.
  const f = model({ party: [seed('lucky', 9), seed('diego', 9), seed('warner', 9)], rng: calmRng, enemyIds: ['goose'] });
  f.start();
  check(f.inflict(f.find('lucky'), 'TEMPO_DOWN', 3) === false && f.events.some((e) => e.type === 'text' && e.text === 'Warner holds the beat.'), 'Warner holds the beat');
  f.damage(f.find('warner'), 9999, { by: 'goose' });
  check(f.inflict(f.find('lucky'), 'TEMPO_DOWN', 3) === true, 'and not once he is down');
  const g = model({ party: [seed('lucky', 9), seed('diego', 9)], rng: calmRng, enemyIds: ['goose'] });
  g.start();
  const before = g.attack(g.find('goose'), g.find('lucky'), { pow: 100, freq: 'PHYS' }).dmg;
  g.act('diego', { cmd: 'riff', riff: 'hold_space', target: 'lucky' });
  const after = g.attack(g.find('goose'), g.find('lucky'), { pow: 100, freq: 'PHYS' }).dmg;
  check(hasStatus(g.find('lucky'), 'HOLD_SPACE') && after === Math.max(1, Math.floor(before / 2)), `Hold Space halves it (${before} -> ${after})`);
  // Positive Vibration and Nice Phrasing.
  const h = model({ party: [seed('lucky', 9), seed('diego', 9)], rng: zeroRng, enemyIds: ['folded_arms'] });
  h.start();
  h.find('lucky').hp = 10; h.inflict(h.find('lucky'), 'OUT_OF_TUNE', 3);
  h.act('diego', { cmd: 'riff', riff: 'positive_vibration', target: 'lucky' });
  check(h.find('lucky').hp === 10 + Math.floor(h.find('lucky').maxHp * 0.3) && !hasStatus(h.find('lucky'), 'OUT_OF_TUNE'), 'Positive Vibration: 30% and in tune');
  // Pit Rule: grayed while nobody is down; once someone is, it picks from the fallen and stands them up at 30%.
  const pr = model({ party: [seed('lucky', 9), seed('diego', 9)], rng: zeroRng, enemyIds: ['folded_arms'] });
  pr.start();
  const prEntry = () => pr.riffMenu('diego').find((e) => e.id === 'pit_rule');
  check(prEntry() && prEntry().disabled && prEntry().reason === 'nobody is down', 'Pit Rule: grayed while nobody is down');
  check(pr.act('diego', { cmd: 'riff', riff: 'pit_rule', target: 'lucky' }) === false && !pr.find('lucky').ko, 'Pit Rule does nothing on the standing');
  pr.damage(pr.find('lucky'), 9999, { by: 'folded_arms' });
  check(!prEntry().disabled && JSON.stringify(pr.targetsFor('diego', 'riff', 'pit_rule')) === JSON.stringify({ mode: 'ally', targets: ['lucky'] }), 'Pit Rule targets the fallen');
  const ampBefore = pr.find('diego').amp;
  pr.act('diego', { cmd: 'riff', riff: 'pit_rule', target: 'lucky' });
  check(!pr.find('lucky').ko && pr.find('lucky').hp === Math.floor(pr.find('lucky').maxHp * 0.3) && pr.find('diego').amp === ampBefore - 6, `Pit Rule revives at 30% for 6 AMP (hp ${pr.find('lucky').hp})`);
  check(pr.events.some((e) => e.type === 'heal' && e.revive && e.target === 'lucky'), 'Pit Rule emits a revive');
  // Jumper Cables: 25%. The Lighter: ENCORE, the first drop stands back up at 25%, the second one sticks.
  const jc = model({ party: [seed('lucky', 9), seed('phoenix', 9)], rng: zeroRng, enemyIds: ['folded_arms'], inventory: [{ id: 'jumper_cables', qty: 1 }, { id: 'lighter', qty: 1 }] });
  jc.start();
  check(jc.usableItems().find((i) => i.id === 'jumper_cables').disabled === true, 'Jumper Cables: grayed while nobody is down');
  jc.act('phoenix', { cmd: 'item', item: 'lighter', target: 'lucky' });
  check(hasStatus(jc.find('lucky'), 'ENCORE') && jc.itemsUsed.includes('lighter'), 'the Lighter puts ENCORE on Lucky');
  check(jc.damage(jc.find('lucky'), 9999, { by: 'folded_arms' }) === true && !jc.find('lucky').ko && jc.find('lucky').hp === Math.floor(jc.find('lucky').maxHp * 0.25) && !hasStatus(jc.find('lucky'), 'ENCORE'), 'ENCORE: the first drop gets back up at 25%');
  check(jc.events.some((e) => e.type === 'text' && /ENCORE/.test(e.text)) && !jc.ended, 'the room calls them back, and the fight goes on');
  jc.damage(jc.find('lucky'), 9999, { by: 'folded_arms' });
  check(jc.find('lucky').ko, 'ENCORE is once');
  jc.act('phoenix', { cmd: 'item', item: 'jumper_cables', target: 'lucky' });
  check(!jc.find('lucky').ko && jc.find('lucky').hp === Math.floor(jc.find('lucky').maxHp * 0.25), 'Jumper Cables revive at 25%');
  // ENCORE on the last one standing: the drop is not a wipe.
  const solo = model({ party: [seed('lucky', 9)], rng: zeroRng, enemyIds: ['folded_arms'], inventory: [{ id: 'lighter', qty: 1 }] });
  solo.start();
  solo.act('lucky', { cmd: 'item', item: 'lighter', target: 'lucky' });
  solo.damage(solo.find('lucky'), 9999, { by: 'folded_arms' });
  check(!solo.ended && solo.result !== 'lose' && !solo.find('lucky').ko, 'ENCORE on the last one standing is not a game over');
  const np = (first) => {
    const mm = model({ party: [seed('lucky', 9), seed('diego', 9)], rng: zeroRng, enemyIds: ['folded_arms'] });
    mm.start();
    if (first) mm.act('lucky', { cmd: 'riff', riff: 'power_chord', target: 'folded_arms' });
    const hp = mm.find('folded_arms').hp;
    mm.act('diego', { cmd: 'riff', riff: 'nice_phrasing', target: 'folded_arms' });
    return hp - mm.find('folded_arms').hp;
  };
  check(np(true) > np(false) && np(true) >= Math.floor(np(false) * 1.4), `Nice Phrasing answers a bandmate's riff (${np(false)} -> ${np(true)})`);
  // Words: SQUELCH is in the NOISE menu only once it has been collected.
  const without = new BattleModel({ encounter: { enemies: ['goose'] }, party: [seed('lucky', 9)], data, rng: calmRng, meter: 30, words: [] });
  const withW = new BattleModel({ encounter: { enemies: ['goose'] }, party: [seed('lucky', 9)], data, rng: calmRng, meter: 30, words: ['squelch'] });
  check(!without.noiseMenu('lucky').some((w) => w.id === 'squelch') && without.noiseMenu('lucky').length === 6, 'no SQUELCH before the landing');
  const menu = withW.noiseMenu('lucky').map((w) => w.id);
  check(menu.join(',') === 'pop,squelch,kraaang,krathoom,doom,crack,thud', `SQUELCH sits with the Toon 1 words (${menu})`);
  withW.start();
  check(withW.act('lucky', { cmd: 'noise', word: 'squelch', target: 'goose' }) && hasStatus(withW.find('goose'), 'SLIMED') && withW.meter === 5, `SQUELCH: 25 points, SLIMED (meter ${withW.meter})`);
});

// ---------------------------------------------------------------------------------------------
group('ch2: the beat (timed riffs, armor, locks)', (check) => {
  const band = () => [seed('lucky', 9), seed('phoenix', 9), seed('warner', 9)];
  // On the crash: always a crit, +6 Toon on top of the riff's own. Off it: never one, even when every roll says yes.
  const on = model({ party: band(), rng: failRng, enemyIds: ['folded_arms'], flags: { guitarSwing: true } });
  on.start();
  on.act('lucky', { cmd: 'riff', riff: 'guitar_swing', target: 'folded_arms', timing: 'on' });
  const dOn = on.events.find((e) => e.type === 'damage' && e.target === 'folded_arms');
  check(dOn && dOn.crit === true && !dOn.miss, 'on the crash is a crit even when every roll fails (it is not rolled)');
  check(on.meter === F.TOON_FILL.riff + 6 && on.onBeatCount === 1, `+6 Toon on the crash (meter ${on.meter})`);
  check(on.events.some((e) => e.type === 'timing' && e.result === 'on'), 'a timing event for the scene');
  const off = model({ party: band(), rng: maxRng, enemyIds: ['folded_arms'], flags: { guitarSwing: true } });
  off.start();
  off.act('lucky', { cmd: 'riff', riff: 'guitar_swing', target: 'folded_arms', timing: 'off' });
  const dOff = off.events.find((e) => e.type === 'damage' && e.target === 'folded_arms');
  check(dOff && dOff.crit === false && off.onBeatCount === 0, 'off the crash is never a crit, even when every roll says yes');
  const none = model({ party: band(), rng: maxRng, enemyIds: ['folded_arms'], flags: { guitarSwing: true } });
  none.start();
  none.act('lucky', { cmd: 'riff', riff: 'guitar_swing', target: 'folded_arms' });
  check(none.log[0].action.timing === 'off', 'no timing passed in counts as off');
  check(on.bestSwing === dOn.amount && off.bestSwing === dOff.amount, `the best GUITAR SWING is kept (${on.bestSwing})`);
  // GUITAR SWING is learned by flag, and a timed riff needs a drummer on stage.
  const noFlag = model({ party: band(), rng: calmRng, enemyIds: ['folded_arms'] });
  check(!noFlag.riffMenu('lucky').some((r) => r.id === 'guitar_swing'), 'GUITAR SWING is not known before the Riot Solo');
  const noDrums = model({ party: [seed('lucky', 9), seed('phoenix', 9)], rng: calmRng, enemyIds: ['folded_arms'], flags: { guitarSwing: true } });
  const entry = noDrums.riffMenu('lucky').find((r) => r.id === 'guitar_swing');
  check(entry && entry.disabled && entry.reason === 'needs a drummer' && entry.timed, 'no drummer: GUITAR SWING is gray');
  noDrums.start();
  check(noDrums.act('lucky', { cmd: 'riff', riff: 'guitar_swing', target: 'folded_arms', timing: 'on' }) === false, 'and cannot be played');
  check(on.riffMenu('warner').some((r) => r.id === 'crash' && r.timed && !r.disabled), 'Crash is Warner\'s timed riff');

  // ARMORED: anything that is not a crit does half.
  const hit = (armored, timing) => {
    const mm = model({ party: band(), rng: zeroRng, enemyIds: ['riot_drone'], flags: { guitarSwing: true } });
    mm.start();
    mm.find('riot_drone').armored = armored;
    mm.act('lucky', { cmd: 'riff', riff: 'guitar_swing', target: 'riot_drone', timing });
    return mm.events.find((e) => e.type === 'damage' && e.target === 'riot_drone').amount;
  };
  check(hit(true, 'off') === Math.max(1, Math.floor(hit(false, 'off') / 2)), `armor halves an off-beat swing (${hit(false, 'off')} -> ${hit(true, 'off')})`);
  check(hit(true, 'on') === hit(false, 'on') && hit(true, 'on') > hit(true, 'off') * 4, `a crit goes through armor (${hit(true, 'on')} vs ${hit(true, 'off')})`);
  check(enemies.riot_drone.armored === true, 'Riot Drones are ARMORED');

  // Telegraph: a lock this turn, the shot next turn, at whoever was locked.
  const tel = model({ party: band(), rng: calmRng, enemyIds: ['riot_drone'], flags: { guitarSwing: true } });
  tel.start();
  const drone = tel.find('riot_drone');
  tel.act(drone.uid, { cmd: 'skill', skill: 'lock_on', target: ['phoenix'] });
  check(drone.lock && drone.lock.target === 'phoenix' && drone.lock.fire === 'zap' && hasStatus(tel.find('phoenix'), 'TARGETED'), 'Lock On: TARGETED on Phoenix, ZAP queued');
  check(!tel.events.some((e) => e.type === 'damage' && e.target === 'phoenix'), 'the lock turn does no damage');
  const fire = tel.decide(drone);
  check(fire.cmd === 'skill' && fire.skill === 'zap' && fire.target[0] === 'phoenix' && fire.locked, `the next turn fires at the locked member (${JSON.stringify(fire)})`);
  tel.act(drone.uid, fire);
  check(!drone.lock && !hasStatus(tel.find('phoenix'), 'TARGETED') && tel.events.some((e) => e.type === 'damage' && e.target === 'phoenix' && e.amount > 0), 'ZAP lands and the reticle comes off');
  check(hasStatus(tel.find('phoenix'), 'STUNNED') && tel.events.some((e) => e.type === 'word' && e.word === 'zap'), 'ZAP stuns, and the word is an object');
  // A lock breaks on a hit that landed on the crash, and not on one that did not.
  const brk = (timing) => {
    const mm = model({ party: band(), rng: calmRng, enemyIds: ['riot_drone'], flags: { guitarSwing: true } });
    mm.start();
    const dr = mm.find('riot_drone');
    mm.act(dr.uid, { cmd: 'skill', skill: 'lock_on', target: ['lucky'] });
    mm.act('lucky', { cmd: 'riff', riff: 'guitar_swing', target: dr.uid, timing });
    return { locked: !!dr.lock, targeted: hasStatus(mm.find('lucky'), 'TARGETED'), lost: dr.lostLock, next: mm.decide(dr) };
  };
  const bOn = brk('on'); const bOff = brk('off');
  check(!bOn.locked && !bOn.targeted && bOn.lost === true, 'on the crash breaks the lock');
  check(bOn.next.skill === 'bump', `a drone knocked out of its lock answers with Bump (${bOn.next.skill})`);
  check(bOff.locked && bOff.targeted && bOff.next.skill === 'zap', 'off the crash does not');
  // DAZED breaks it too; a KO'd target drops it; a KO'd drone drops it.
  const dz = model({ party: band(), rng: calmRng, enemyIds: ['riot_drone', 'riot_drone'] });
  dz.start();
  const [d1, d2] = dz.living('enemy');
  dz.act(d1.uid, { cmd: 'skill', skill: 'lock_on', target: ['lucky'] });
  dz.act(d2.uid, { cmd: 'skill', skill: 'lock_on', target: ['lucky'] });
  dz.inflict(d1, 'DAZED', 1);
  check(!d1.lock && d2.lock && hasStatus(dz.find('lucky'), 'TARGETED'), 'DAZED breaks one lock; the other still holds the reticle');
  dz.damage(d2, 9999, { by: 'lucky' });
  check(!hasStatus(dz.find('lucky'), 'TARGETED'), 'a drone knocked down drops its lock');
  const ko = model({ party: band(), rng: calmRng, enemyIds: ['riot_drone'] });
  ko.start();
  const d3 = ko.find('riot_drone');
  ko.act(d3.uid, { cmd: 'skill', skill: 'lock_on', target: ['phoenix'] });
  ko.damage(ko.find('phoenix'), 9999, { by: d3.uid });
  check(!d3.lock && ko.decide(d3).skill !== 'zap', 'a lock on a member who went down is dropped');
  // The Seed Drill goes under: untargetable between the lock and the strike.
  const sd = model({ party: band(), rng: calmRng, enemyIds: ['seed_drill'] });
  sd.start();
  const drill = sd.find('seed_drill');
  sd.act(drill.uid, { cmd: 'skill', skill: 'burrow', target: ['lucky'] });
  check(hasStatus(drill, 'BURROWED') && sd.targetable('enemy').length === 0 && sd.commands('lucky').find((c) => c.id === 'strum').disabled, 'Burrow: under the mud, nothing to hit');
  sd.act(drill.uid, sd.decide(drill));
  check(!hasStatus(drill, 'BURROWED') && sd.targetable('enemy').length === 1 && sd.events.some((e) => e.type === 'damage' && e.target === 'lucky' && e.amount > 0), 'it comes up under the member it locked');
});

// ---------------------------------------------------------------------------------------------
group('ch2: PRACTICE (the fourteen tier 1 nodes)', (check) => {
  const practice = readJson(path.join(DATA, 'practice.json'));
  const dmgOn = (m, from, uid) => m.events.slice(from).filter((e) => e.type === 'damage' && !e.miss && (!uid || e.target === uid));
  const big = ['toll_booth']; // 700 HP: nothing here ends the fight early

  // Every node teaches a riff that names it back, or is a passive the model knows.
  let nodes = 0;
  for (const [who, branches] of Object.entries(practice.members)) {
    for (const b of branches) for (const n of b.nodes) {
      nodes += 1;
      if (n.riff) check(!!riffs[n.riff] && riffs[n.riff].node === n.id && riffs[n.riff].who === who, `${n.id}: riff ${n.riff} names the node and ${who}`);
      else check(PASSIVES.includes(n.passive), `${n.id}: passive ${n.passive} is one the model knows`);
    }
  }
  check(nodes === 14, `fourteen tier 1 nodes: ${nodes}`);

  // A node riff is not in the RIFF list until its node is owned.
  const plain = model({ party: [seed('lucky', 9)], enemyIds: big, rng: calmRng });
  check(!plain.knownRiffs(plain.find('lucky')).includes('play_fast'), 'Play Fast is not known without the node');
  plain.start();
  check(plain.act('lucky', { cmd: 'riff', riff: 'play_fast' }) === false, 'and cannot be played without it');

  // Play Fast: three hits, 5 AMP.
  const pf = model({ party: [seed('lucky', 9, { nodes: ['play_fast'] })], enemyIds: ['toll_booth', 'folded_arms'], rng: calmRng });
  pf.start();
  check(pf.knownRiffs(pf.find('lucky')).includes('play_fast') && pf.riffMenu('lucky').some((r) => r.id === 'play_fast' && r.cost === 5), 'Play Fast is in the list at 5 AMP');
  let from = pf.events.length; let amp = pf.find('lucky').amp;
  pf.act('lucky', { cmd: 'riff', riff: 'play_fast' });
  check(dmgOn(pf, from).length === 3 && pf.find('lucky').amp === amp - 5, `Play Fast: three hits (${dmgOn(pf, from).length}), 5 AMP`);

  // Palm Mute: Lucky is TUNING until their next turn comes round.
  const pm = model({ party: [seed('lucky', 9, { nodes: ['palm_mute'] })], enemyIds: big, rng: calmRng });
  pm.start();
  from = pm.events.length;
  pm.act('lucky', { cmd: 'riff', riff: 'palm_mute' });
  check(pm.find('lucky').tuning === true && dmgOn(pm, from).length === 1, 'Palm Mute hits and leaves Lucky TUNING');
  for (let i = 0; i < 6; i++) { const t = pm.advance(); if (!t) break; if (t.actor.id === 'lucky') break; pm.act(t.actor.uid, pm.decide(t.actor)); }
  check(pm.find('lucky').tuning === false, 'the TUNING ends when Lucky is up again');

  // This One's Called: +10 Toon on top of the riff's own, and the next riff anyone plays is free.
  const toc = model({ party: [seed('lucky', 9, { nodes: ['this_ones_called'] }), seed('phoenix', 9)], enemyIds: big, rng: calmRng });
  toc.start();
  const meter0 = toc.meter;
  toc.act('lucky', { cmd: 'riff', riff: 'this_ones_called' });
  check(toc.meter >= meter0 + 10 && toc.freeRiff === true, `This One's Called: Toon ${meter0} -> ${toc.meter}, the next riff is free`);
  check(toc.riffMenu('phoenix').every((r) => r.cost === 0), 'the RIFF list shows it: every cost reads 0');
  amp = toc.find('phoenix').amp;
  toc.act('phoenix', { cmd: 'riff', riff: 'root_note' });
  check(toc.find('phoenix').amp === amp && toc.freeRiff === false, 'Root Note cost nothing, and only that one');
  toc.find('phoenix').acted = false;
  toc.act('phoenix', { cmd: 'riff', riff: 'root_note' });
  check(toc.find('phoenix').amp === amp - riffs.root_note.amp, 'the riff after it costs AMP again');

  // Banter: ATK down 20% for 3 rounds.
  const bn = model({ party: [seed('lucky', 9, { nodes: ['banter'] })], enemyIds: big, rng: calmRng });
  bn.start();
  const booth = bn.find('toll_booth');
  const atk0 = bn.eff(booth).atk;
  bn.act('lucky', { cmd: 'riff', riff: 'banter', target: 'toll_booth' });
  check(hasStatus(booth, 'HECKLED') && bn.eff(booth).atk === Math.max(1, Math.floor(booth.atk * 0.8)) && bn.eff(booth).atk < atk0, `Banter: ATK ${atk0} -> ${bn.eff(booth).atk}`);
  bn.endRound(); bn.endRound(); bn.endRound();
  check(!hasStatus(booth, 'HECKLED'), 'it wears off after three rounds');

  // Long Leg: cures OUT OF TUNE, gives 4 AMP, keeps the turn, once a round, never on Lucky.
  const ll = model({ party: [seed('lucky', 9, { nodes: ['long_leg'] }), seed('phoenix', 9)], enemyIds: big, rng: calmRng });
  ll.start();
  const ph = ll.find('phoenix');
  ll.inflict(ph, 'OUT_OF_TUNE', 3); ph.amp = 2;
  check(!ll.targetsFor('lucky', 'riff', 'long_leg').targets.includes('lucky') && ll.targetsFor('lucky', 'riff', 'long_leg').targets.includes('phoenix'), 'Long Leg reaches a bandmate, never Lucky');
  check(ll.act('lucky', { cmd: 'riff', riff: 'long_leg', target: 'phoenix' }) === true, 'Long Leg plays');
  check(!hasStatus(ph, 'OUT_OF_TUNE') && ph.amp === 6, `OUT OF TUNE is gone and Phoenix has 6 AMP (${ph.amp})`);
  check(ll.find('lucky').acted === false && ll.extraTurn === 'lucky', 'it does not end the turn');
  const again = ll.advance();
  check(!!again && again.actor.id === 'lucky' && again.needsInput === true, 'the turn comes straight back to Lucky');
  check(ll.riffMenu('lucky').some((r) => r.id === 'long_leg' && r.disabled && r.reason === 'once a round'), 'the list grays it: once a round');
  check(ll.act('lucky', { cmd: 'riff', riff: 'long_leg', target: 'phoenix' }) === false, 'a second Long Leg in the round is refused');
  ll.act('lucky', { cmd: 'strum', target: 'toll_booth' });
  check(ll.find('lucky').acted === true, 'the STRUM after it ends the turn');
  ll.beginRound();
  check(!ll.riffMenu('lucky').find((r) => r.id === 'long_leg').disabled, 'it is back next round');

  // Flying Squirrel: the next PHYS hit misses, and that spends it. A NOISE hit does not.
  const fs = model({ party: [seed('lucky', 9, { nodes: ['flying_squirrel'] })], enemyIds: ['dev_cop', 'folded_arms'], rng: calmRng });
  fs.start();
  fs.act('lucky', { cmd: 'riff', riff: 'flying_squirrel' });
  const lk = fs.find('lucky');
  check(hasStatus(lk, 'FLAT'), 'Flying Squirrel: Lucky is FLAT');
  let hp = lk.hp;
  fs.act('folded_arms', { cmd: 'skill', skill: 'phone', target: ['lucky'] });
  check(lk.hp < hp && hasStatus(lk, 'FLAT'), 'a NOISE hit lands and leaves it on');
  hp = lk.hp; from = fs.events.length;
  fs.act('dev_cop', { cmd: 'skill', skill: 'baton', target: ['lucky'] });
  check(lk.hp === hp && !hasStatus(lk, 'FLAT') && fs.events.slice(from).some((e) => e.type === 'damage' && e.miss), 'the next PHYS hit goes over, and FLAT is spent');
  fs.find('dev_cop').acted = false;
  fs.act('dev_cop', { cmd: 'skill', skill: 'baton', target: ['lucky'] });
  check(lk.hp < hp, 'the one after that lands');

  // Walking Line: +20 POW for each use in a row, three times; anything else breaks the streak.
  const wl = model({ party: [seed('phoenix', 9, { nodes: ['walking_line'] })], enemyIds: big, rng: calmRng });
  wl.start();
  const walk = () => { const p = wl.find('phoenix'); p.acted = false; p.amp = p.maxAmp; wl.meter = 0; const f = wl.events.length; wl.act('phoenix', { cmd: 'riff', riff: 'walking_line', target: 'toll_booth' }); return dmgOn(wl, f)[0].amount; };
  const w = [walk(), walk(), walk(), walk(), walk()];
  check(w[0] < w[1] && w[1] < w[2] && w[2] < w[3] && w[3] === w[4], `Walking Line climbs three times and stops: ${w.join(', ')}`);
  wl.find('phoenix').acted = false; wl.act('phoenix', { cmd: 'tune' });
  check(walk() === w[0], 'a TUNE between two of them starts it over');

  // Lock In: +30% when Phoenix acts directly after the drummer.
  const li = model({ party: [seed('lucky', 9), seed('phoenix', 9, { nodes: ['lock_in'] }), seed('warner', 9)], enemyIds: big, rng: calmRng });
  li.start();
  const strumAfter = (who) => { const p = li.find('phoenix'); p.acted = false; li.meter = 0; li.lastActed = who; const f = li.events.length; li.act('phoenix', { cmd: 'strum', target: 'toll_booth' }); return dmgOn(li, f)[0].amount; };
  const afterLucky = strumAfter('lucky'); const afterWarner = strumAfter('warner');
  check(afterWarner > afterLucky && Math.abs(afterWarner / afterLucky - LOCK_IN_MULT) < 0.06, `Lock In: ${afterLucky} after Lucky, ${afterWarner} after the drummer`);
  const li2 = model({ party: [seed('phoenix', 9), seed('warner', 9)], enemyIds: big, rng: calmRng });
  li2.start(); li2.lastActed = 'warner'; li2.meter = 0; from = li2.events.length;
  li2.act('phoenix', { cmd: 'strum', target: 'toll_booth' });
  check(dmgOn(li2, from)[0].amount === afterLucky, 'without the node there is no bonus');

  // Tupperware (the riff): 25% back, and every status off, MELTING included.
  const tw = model({ party: [seed('phoenix', 9, { nodes: ['tupperware'], status: ['MELTING'] })], enemyIds: big, rng: calmRng });
  tw.start();
  const tp = tw.find('phoenix');
  tw.inflict(tp, 'OUT_OF_TUNE', 3); tp.hp = 10;
  tw.act('phoenix', { cmd: 'riff', riff: 'in_the_tupperware' });
  check(!hasStatus(tp, 'MELTING') && !hasStatus(tp, 'OUT_OF_TUNE') && tp.hp === 10 + Math.floor(tp.maxHp * 0.25), `Tupperware: dry, in tune, HP ${tp.hp}`);

  // Second Opinion: My Brain Thinks reads the enemy's next move, and that is the move that happens.
  const so = model({ party: [seed('lucky', 9), seed('phoenix', 9, { nodes: ['second_opinion'] })], enemyIds: ['riot_drone'], rng: makeRng(11) });
  so.start();
  from = so.events.length;
  so.act('phoenix', { cmd: 'riff', riff: 'my_brain_thinks', target: 'riot_drone' });
  const planEv = so.events.slice(from).find((e) => e.type === 'plan');
  const drone = so.find('riot_drone');
  check(!!planEv && planEv.who === 'riot_drone' && planEv.move === 'Lock On' && planEv.targets.length === 1, `Second Opinion says the next move: ${planEv && planEv.move} at ${planEv && planEv.targets}`);
  check(so.events.slice(from).some((e) => e.type === 'text' && /^Next: Lock On, at /.test(e.text)), 'and says it in words');
  const planned = drone.plan;
  const decided = so.decide(drone);
  check(!!planned && decided === planned && drone.plan === null, 'the drone does what was read');
  so.act('riot_drone', decided);
  check(!!drone.lock && drone.lock.target === planEv.targets[0], 'the lock lands on the member it named');
  const so2 = model({ party: [seed('phoenix', 9)], enemyIds: ['riot_drone'], rng: makeRng(11) });
  so2.start(); from = so2.events.length;
  so2.act('phoenix', { cmd: 'riff', riff: 'my_brain_thinks', target: 'riot_drone' });
  check(!so2.events.slice(from).some((e) => e.type === 'plan'), 'without the node My Brain Thinks reads nothing ahead');

  // Sustain: POW 90 now, and again at the top of the next round, free.
  const su = model({ party: [seed('diego', 9, { nodes: ['sustain'] })], enemyIds: big, rng: calmRng });
  su.start();
  const dg = su.find('diego');
  from = su.events.length; amp = dg.amp;
  su.act('diego', { cmd: 'riff', riff: 'sustain', target: 'toll_booth' });
  check(dmgOn(su, from).length === 1 && dg.amp === amp - 5 && !!dg.echo, 'Sustain hits once and keeps ringing');
  from = su.events.length; amp = dg.amp;
  su.endRound(); su.beginRound();
  check(dmgOn(su, from, 'toll_booth').length === 1 && dg.amp === amp && dg.echo === null, 'the note hits again next round and costs nothing');
  from = su.events.length;
  su.endRound(); su.beginRound();
  check(dmgOn(su, from, 'toll_booth').length === 0, 'and only once');

  // Bend: POW 130 and a 40% OUT OF TUNE.
  const b1 = model({ party: [seed('diego', 9, { nodes: ['bend'] })], enemyIds: big, rng: calmRng });
  b1.start(); b1.act('diego', { cmd: 'riff', riff: 'bend', target: 'toll_booth' });
  const b2 = model({ party: [seed('diego', 9, { nodes: ['bend'] })], enemyIds: big, rng: knockRng });
  b2.start(); b2.act('diego', { cmd: 'riff', riff: 'bend', target: 'toll_booth' });
  check(!hasStatus(b1.find('toll_booth'), 'OUT_OF_TUNE') && hasStatus(b2.find('toll_booth'), 'OUT_OF_TUNE') && riffs.bend.pow === 130 && riffs.bend.status.chance === 40, 'Bend: the 40% roll decides OUT OF TUNE');

  // Grounding: DAZED and TEMPO DOWN come off the whole band.
  const gr = model({ party: [seed('lucky', 9), seed('phoenix', 9), seed('diego', 9, { nodes: ['grounding'] })], enemyIds: big, rng: calmRng });
  gr.start();
  gr.inflict(gr.find('lucky'), 'DAZED', 1); gr.inflict(gr.find('phoenix'), 'TEMPO_DOWN', 3);
  gr.act('diego', { cmd: 'riff', riff: 'grounding' });
  check(!hasStatus(gr.find('lucky'), 'DAZED') && !hasStatus(gr.find('phoenix'), 'TEMPO_DOWN'), 'Grounding cures DAZED and TEMPO DOWN on the band');

  // Raw Potato: 40% back, free, once a fight.
  const rp = model({ party: [seed('diego', 9, { nodes: ['raw_potato'] })], enemyIds: big, rng: calmRng });
  rp.start();
  const d2 = rp.find('diego');
  d2.hp = 5; amp = d2.amp;
  rp.act('diego', { cmd: 'riff', riff: 'raw_potato' });
  check(d2.hp === 5 + Math.floor(d2.maxHp * 0.4) && d2.amp === amp, `Raw Potato: HP ${d2.hp}, no AMP spent`);
  d2.acted = false; d2.hp = 5;
  check(rp.act('diego', { cmd: 'riff', riff: 'raw_potato' }) === false && d2.hp === 5 && rp.riffMenu('diego').some((r) => r.id === 'raw_potato' && r.reason === 'once a fight'), 'a second potato in the fight is refused');

  // The bridge carries a member's nodes from the save into the fight.
  const st = ch2State({ level: 9 });
  st.party.get('phoenix').nodes = ['tupperware'];
  const bridged = buildBattle({ state: st, data, encounterId: 'ch02_gnats', rng: makeRng(3), fieldStatus: MELT });
  check(bridged.knownRiffs(bridged.find('phoenix')).includes('in_the_tupperware'), 'a node in the save is a riff in the fight');
});

// ---------------------------------------------------------------------------------------------
group('ch2: the chokepoint fights pay what the level curve needs', (check) => {
  // The critical path reaches level 9 on the last chokepoint fight with 6 XP to spare. The Crop Duster flees when it
  // is alone and hurt, and an enemy that leaves pays nothing: so its fight pays a fixed 23 XP and $9.
  const m = ch2Battle('ch02_duster', { field: null });
  m.start();
  for (const e of m.enemies()) if (e.id === 'gnat') m.damage(e, 9999, { scripted: true });
  const duster = m.enemies().find((e) => e.id === 'duster');
  duster.hp = 10;
  m.act(duster.uid, { cmd: 'flee' });
  check(m.result === 'win' && duster.fled === true, 'the duster flies off and the fight is won: ' + m.result);
  check(!!m.rewards && m.rewards.xp === 23 && m.rewards.money >= 9, 'it still pays 23 XP and $9: ' + JSON.stringify(m.rewards && { xp: m.rewards.xp, money: m.rewards.money }));
  const xp = [75, 21, 24, 23, 22];
  const total = 206 + xp.reduce((x, y) => x + y, 0);
  check(total >= characters.xpTable[8] && total - characters.xpTable[8] < 23, 'a Chapter 1 save at 206 XP reaches level 9 on the last chokepoint fight: ' + total + ' of ' + characters.xpTable[8]);
  // A word can knock a small enemy off the panel, and that pays nothing either: all four fights pay a fixed sum.
  for (const [id, want] of [['ch02_gnats', 21], ['ch02_seed_drills', 24], ['ch02_duster', 23], ['ch02_sprinklers', 22]]) {
    const sum = encounters[id].enemies.reduce((t, e) => t + (enemies[typeof e === 'string' ? e : e.id].xp || 0), 0);
    check(encounters[id].fixedXp === want && sum === want, id + ' pays a fixed ' + want + ' XP, the sum of its enemies (' + sum + ')');
  }
});

group('script: ch02_welcome', (check) => {
  const m = ch2Battle('ch02_welcome', { state: ch2State({ level: 7, lucky: 'beatup_guitar', phoenix: 'beatup_bass', inv: [{ id: 'tupperware', qty: 2 }] }) });
  check(m.noFlee && m.commands('lucky').find((c) => c.id === 'bail').reason === 'The van is behind them.', 'BAIL is gray: the van is behind them');
  m.start();
  check(m.events.some((e) => e.type === 'toast' && e.tip && e.text.startsWith('Four of you now')), 'the four-of-you tip, in beige');
  check(m.party().filter((c) => c.controllable && !c.auto).length === 4, 'all four are the player\'s');
  run(m, ch2Policy('on'), { maxRounds: 30 });
  check(m.result === 'win' && m.rewards.xp === 75 && m.rewards.money === 6, `75 XP, $6 (${JSON.stringify(m.rewards)})`);
  const toasts = m.events.filter((e) => e.type === 'toast').map((e) => e.text);
  check(toasts.some((t) => t.startsWith("Warner's CRASH is timed")) && toasts.some((t) => t.startsWith('On the crash is always a crit')), `the beat is taught (${toasts.length} toasts)`);
  check(m.flags.beatTaught === true && m.events.some((e) => e.type === 'text' && e.text === 'Right on the one.'), 'beatTaught on the first Crash on the crash');
  check(m.events.filter((e) => e.type === 'toast').every((e) => e.tip), 'every how-to toast is a tip');
  // A player who never lands one is never told they did; the fight is still won.
  const off = ch2Battle('ch02_welcome', { state: ch2State({ level: 7, lucky: 'beatup_guitar', phoenix: 'beatup_bass' }) });
  run(off, ch2Policy('off'), { maxRounds: 40 });
  check(off.result === 'win' && !off.flags.beatTaught, 'off the crash all fight: won, and beatTaught stays unset');
  check(off.events.some((e) => e.type === 'toast' && e.text.startsWith('Phoenix is dripping')), 'round 2 with Phoenix still MELTING: the Tupperware tip');
});

// ---------------------------------------------------------------------------------------------
group('script: ch02_toll_booth', (check) => {
  const st = ch2State({ level: 7, lucky: 'beatup_guitar', phoenix: 'beatup_bass', money: 14 });
  const m = ch2Battle('ch02_toll_booth', { state: st, field: null });
  m.start();
  check(hasStatus(m.find('diego'), 'HIDING') && m.events.some((e) => e.type === 'say' && e.who === 'toll') && m.events.some((e) => e.type === 'say' && e.who === 'diego' && /toll AUTHORITY/.test(e.text)), 'NO VISA: Diego hides from a toll AUTHORITY');
  check(m.noFlee, 'no BAIL');
  run(m, ch2Policy('on'), { maxRounds: 40 });
  check(m.result === 'win' && !hasStatus(m.find('diego'), 'HIDING') && m.events.some((e) => e.type === 'say' && e.text === "Okay. Okay. It's a booth."), 'the first Crash on the crash brings him out');
  check(m.flags.tollClipped === true && m.rewards.xp === 60, `clipped: 60 XP (${m.rewards.xp})`);
  const taken = m.moneyTaken || 0;
  check(m.rewards.money === 12 + taken && m.moneySpent >= taken, `the till pays $12 plus the $${taken} Exact Change took (${m.rewards.money})`);
  check(m.events.filter((e) => e.type === 'status' && e.status === 'TEMPO_DOWN' && e.on && m.find(e.target) && m.find(e.target).side === 'party').length === 0, 'Lane Closed never lands while Warner stands');
  // Off the crash all fight: Diego still comes out, on round 5.
  const off = ch2Battle('ch02_toll_booth', { state: ch2State({ level: 7, lucky: 'beatup_guitar', phoenix: 'beatup_bass' }), field: null });
  off.start();
  let safety = 0;
  while (!off.ended && off.round < 5 && safety++ < 400) { const t = off.advance(); if (!t) break; off.act(t.actor.uid, t.needsInput ? { cmd: 'tune' } : off.decide(t.actor)); }
  check(off.ended || !hasStatus(off.find('diego'), 'HIDING'), 'round 5: he comes out anyway');
  // It can be lost.
  const lose = ch2Battle('ch02_toll_booth', { state: ch2State({ level: 7 }), field: null });
  lose.start();
  for (const c of lose.living('party')) lose.damage(c, 9999, { by: 'toll_booth' });
  check(lose.result === 'lose', 'the Toll Booth can be lost');
});

// ---------------------------------------------------------------------------------------------
group('script: ch02_monsters (THE SET)', (check) => {
  const play = (timing, opts = {}) => {
    const st = ch2State({ level: 9 });
    st.vars.crowdBank = 80;
    const m = ch2Battle('ch02_monsters', { state: st, rng: makeRng(opts.seed || 11) });
    run(m, opts.policy || ch2Policy(timing), { maxRounds: 12 });
    return { m, st };
  };
  const { m, st } = play('on');
  check(m.result === 'win' && (m.round === 3 || m.round === 4), `the set runs into its third round and ends (round ${m.round})`);
  const texts = m.events.filter((e) => e.type === 'text').map((e) => e.text);
  const idx = (s) => texts.indexOf(s);
  check(idx('Diego steps on the fuzz.') >= 0 && idx('The sound hits the room like weather. The pit opens.') > idx('Diego steps on the fuzz.'), 'the fuzz pedal, after the first action');
  check(m.events.some((e) => e.type === 'word' && e.word === 'click'), 'CLICK is an object');
  check(idx('A clipboard goes into the mud. Nobody mourns it.') > idx('Diego steps on the fuzz.'), 'round 2: the clipboard');
  check(idx("Lucky's leg crosses the stage and turns a knob. Lucky does not look down.") > idx('A clipboard goes into the mud. Nobody mourns it.') && m.events.some((e) => e.type === 'stage' && e.fx === 'leg'), 'round 3: the leg');
  check(idx('The beams groan. Dust comes down.') > idx("Lucky's leg crosses the stage and turns a knob. Lucky does not look down."), 'the beams groan last');
  check(m.rewards.xp === 20 && m.rewards.money === 0 && m.flags.setPlayed === true, '20 XP, no money, setPlayed');
  // The crowd bank: 40, plus 5 a timed action on the crash, to a ceiling of 60.
  const n = st.vars.setOnBeat;
  check(n >= 1 && st.vars.crowdBank === 80 + Math.min(60, 40 + 5 * n), `crowd bank ${st.vars.crowdBank} for ${n} on the crash`);
  const quiet = play('off');
  check(quiet.st.vars.setOnBeat === 0 && quiet.st.vars.crowdBank === 120, `off the crash all set: 40 (${quiet.st.vars.crowdBank})`);
  const cap = ch2State({ level: 9 }); cap.vars.crowdBank = 80;
  const mc = ch2Battle('ch02_monsters', { state: cap });
  mc.start(); mc.onBeatCount = 9;
  run(mc, ch2Policy('off'), { maxRounds: 12 });
  check(cap.vars.crowdBank === 140, `the ceiling is 60 (${cap.vars.crowdBank})`);
  // THE PIT cannot go down before the leg, however hard it is hit.
  const hard = ch2Battle('ch02_monsters', { state: ch2State({ level: 9 }) });
  hard.start();
  hard.damage(hard.find('the_pit'), 9999, { by: 'lucky' });
  check(hard.result === null && hard.find('the_pit').hp === 1, 'the pit holds at 1 HP until the leg has crossed');
  // Cannot be lost: a wipe stands everyone back up, twice if it has to.
  const wipe = ch2Battle('ch02_monsters', { state: ch2State({ level: 9 }) });
  wipe.start();
  for (let k = 0; k < 2; k++) {
    for (const c of wipe.party()) if (!c.ko) wipe.damage(c, 9999, { by: 'the_pit' });
    check(wipe.result === null && wipe.living('party').length >= 3, `wipe ${k + 1}: the band is stood back up`);
  }
  run(wipe, strumPolicy, { maxRounds: 12 });
  check(wipe.result === 'win', 'and the set still ends a win');
  check(encounters.ch02_monsters.musicContinue === true && encounters.ch02_monsters.countIn === 'warner' && encounters.ch02_monsters.noLose === true, 'Warner counts it in; the song runs on');
});

// ---------------------------------------------------------------------------------------------
group('script: ch02_riot_solo', (check) => {
  const open = (opts = {}) => { const m = ch2Battle('ch02_riot_solo', { state: ch2State(opts.state || {}), rng: makeRng(opts.seed || 3) }); m.start(); return m; };
  const m = open();
  check(hasStatus(m.find('diego'), 'HIDING') && hasStatus(m.find('phoenix'), 'CONFUSED') && hasStatus(m.find('phoenix'), 'MELTING'), 'round one: Diego HIDING, Phoenix CONFUSED on top of MELTING');
  check(m.events.some((e) => e.type === 'say' && e.who === 'diego' && e.text === 'Whoa. Bad vibes. No visa.') && m.events.some((e) => e.type === 'say' && e.who === 'phoenix' && e.text === 'My brain thinks we missed a time signature change.'), 'both lines, verbatim');
  check(hasStatus(m.find('lucky'), 'BRISTLING') && m.flags.guitarSwing === true && m.riffMenu('lucky').some((r) => r.id === 'guitar_swing' && !r.disabled), 'Lucky is BRISTLING and learns GUITAR SWING on the spot');
  check(m.meter === 25 && m.noFlee && encounters.ch02_riot_solo.countIn === 'none' && encounters.ch02_riot_solo.musicContinue === true, 'Toon starts at 25; no count-in; the song does not restart');
  check(m.find('warner').auto && m.drummer() && m.drummer().id === 'warner', 'Warner is AUTO and the lamp is his');
  // Round 1 is scripted so nobody is hit three times at once.
  const acts = [];
  let guard = 0;
  while (m.round === 1 && !m.ended && guard++ < 40) {
    const t = m.advance();
    if (!t || m.round !== 1) break;
    const a = t.needsInput ? { cmd: 'tune' } : m.decide(t.actor);
    acts.push([t.actor.uid, a.skill || a.cmd, (a.target || [])[0] || null]);
    m.act(t.actor.uid, a);
  }
  const by = (uid) => acts.find((x) => x[0] === uid);
  check(by('riot_drone')[1] === 'lock_on' && by('riot_drone')[2] === 'lucky' && by('riot_drone_2')[2] === 'phoenix' && by('riot_drone_3')[1] === 'descend', `round 1: A locks Lucky, B locks Phoenix, C is still descending (${JSON.stringify(acts)})`);
  check(by('warner')[1] === 'crash_all' && !acts.some((x) => x[0] === 'diego' || x[0] === 'phoenix'), 'Warner plays Crash on all three by himself; the other two get no turn');

  // The rally: Phoenix on the first swing on the crash, Diego on the third (or the first drone destroyed).
  const r = open();
  const swing = (mm, timing) => { const d = mm.targetable('enemy').sort((a, b) => b.hp - a.hp)[0]; mm.find('lucky').acted = false; return mm.act('lucky', { cmd: 'riff', riff: 'guitar_swing', target: d.uid, timing }); };
  r.find('lucky').amp = 99; r.find('lucky').maxAmp = 99;
  swing(r, 'off');
  check(hasStatus(r.find('phoenix'), 'CONFUSED') && hasStatus(r.find('diego'), 'HIDING'), 'an off-beat swing rallies nobody');
  swing(r, 'on');
  check(!hasStatus(r.find('phoenix'), 'CONFUSED') && hasStatus(r.find('diego'), 'HIDING') && r.events.some((e) => e.type === 'say' && e.text === "...Oh. It's in four."), 'GROOVE 1: Phoenix snaps back, Diego does not');
  check(hasStatus(r.find('phoenix'), 'MELTING'), 'Phoenix is still MELTING');
  for (const e of r.living('enemy')) e.hp = 99999; // keep all three up: this is the GROOVE path, not the first-drone path
  swing(r, 'on');
  check(hasStatus(r.find('diego'), 'HIDING'), 'GROOVE 2: not yet');
  swing(r, 'on');
  check(!hasStatus(r.find('diego'), 'HIDING') && r.events.some((e) => e.type === 'say' && e.who === 'diego' && e.text === 'That was actually a really nice phrasing, man.'), 'GROOVE 3: Diego, with the canon line');
  const grooves = r.events.filter((e) => e.type === 'groove').map((e) => e.value);
  check(grooves.join(',') === '0,1,2,3', `GROOVE pips ${grooves}`);
  const says = r.events.filter((e) => e.type === 'say').map((e) => e.who);
  check(says.lastIndexOf('phoenix') < says.lastIndexOf('diego'), 'Phoenix first, then Diego');
  // The first drone destroyed brings Diego out even at GROOVE 1.
  const k = open();
  k.find('lucky').amp = 99;
  swing(k, 'on');
  const first = k.living('enemy')[0];
  k.damage(first, 99999, { by: 'lucky' });
  check(!hasStatus(k.find('diego'), 'HIDING') && k.events.some((e) => e.type === 'word' && e.word === 'smash') && k.events.some((e) => e.type === 'text' && e.text === 'It comes apart on the one.'), 'the first drone destroyed: SMASH, and Diego peeks out');

  // Mercy: never on the crash, Phoenix returns on round 3 and Diego on round 6.
  const mercy = open({ seed: 9 });
  for (const c of mercy.party()) c.minHp = 1; // this check is about the rounds, not about surviving them
  const back = { phoenix: 0, diego: 0 };
  guard = 0;
  while (!mercy.ended && mercy.round <= 6 && guard++ < 800) {
    const t = mercy.advance();
    if (!t) break;
    if (!back.phoenix && !hasStatus(mercy.find('phoenix'), 'CONFUSED')) back.phoenix = mercy.round;
    if (!back.diego && !hasStatus(mercy.find('diego'), 'HIDING')) back.diego = mercy.round;
    mercy.act(t.actor.uid, t.needsInput ? { cmd: 'tune' } : mercy.decide(t.actor));
  }
  check(back.phoenix === 3 && back.diego === 6, `mercy rally on rounds 3 and 6 (${JSON.stringify(back)})`);

  // The loss before the rally: Lucky down while Phoenix is CONFUSED and Diego is HIDING.
  const lose = open();
  lose.damage(lose.find('lucky'), 9999, { by: 'riot_drone' });
  check(lose.result === 'lose', `Lucky KO'd before the rally loses the fight (${lose.result})`);
  const after = open();
  after.find('lucky').amp = 99;
  swing(after, 'on');
  after.damage(after.find('lucky'), 9999, { by: 'riot_drone' });
  check(after.result === null, 'after Phoenix is back, the normal rule');
  // Warner does not stop: he cannot be knocked out or stunned here.
  const w = open();
  w.damage(w.find('warner'), 9999, { by: 'riot_drone' });
  check(w.find('warner').hp === 1 && !w.find('warner').ko && w.inflict(w.find('warner'), 'STUNNED', 1) === false, 'Warner does not stop');

  // A whole fight on the crash: won, with the win text, the song ending and the number.
  const full = ch2Battle('ch02_riot_solo', { rng: makeRng(21) });
  run(full, ch2Policy('on'), { maxRounds: 40 });
  check(full.result === 'win' && full.rewards.xp === 115 && full.rewards.money === 0, `won: 115 XP, no door money (${JSON.stringify(full.rewards)})`);
  check(full.flags.riotWon === true && full.events.some((e) => e.type === 'text' && e.text === 'The song ends on a wall of feedback.') && full.events.some((e) => e.type === 'music' && e.id === null), 'the song ends on a wall of feedback');
  check(full.bestSwing > 100 && full.events.filter((e) => e.type === 'word' && e.word === 'smash').length === 3, `three SMASHes; the best swing is ${full.bestSwing}`);
  const gsB = ch2State();
  const mb = ch2Battle('ch02_riot_solo', { state: gsB, rng: makeRng(21) });
  run(mb, ch2Policy('on'), { maxRounds: 40 });
  applyResults(gsB, mb);
  check(gsB.vars.bestSwing === mb.bestSwing && gsB.party.level('lucky') === 10 && gsB.party.get('lucky').chops === 1, `bestSwing ${gsB.vars.bestSwing} is written back; L10 and a chop`);
});

// ---------------------------------------------------------------------------------------------
group('monte carlo: chapter 2', (check) => {
  const RUNS = Number(process.env.MC_RUNS || 200);
  const cell = (name, encounterId, stateOpts, timing, { field = MELT, difficulty } = {}) => {
    let wins = 0; let rounds = 0; let luckyPct = 0; let cost = 0; let used = 0;
    for (let i = 0; i < RUNS; i++) {
      const st = ch2State(stateOpts);
      const pool0 = st.party.members.reduce((s, mm) => s + mm.hp, 0);
      const m = buildBattle({ state: st, data, encounterId, rng: makeRng(5000 + i), fieldStatus: field, difficulty });
      const press = makeRng(9000 + i);
      const t = typeof timing === 'number' ? () => (press.float() < timing ? 'on' : 'off') : timing;
      try { run(m, ch2Policy(t), { maxRounds: 60 }); } catch (err) { throw new Error(`${name} run ${i}: ${err.message}`); }
      if (m.result !== 'win') continue;
      wins++; rounds += m.round; used += m.itemsUsed.length;
      const l = m.find('lucky'); luckyPct += l.ko ? 0 : (l.hp * 100) / l.maxHp;
      cost += ((pool0 - m.party().reduce((s, c) => s + (c.ko ? 0 : c.hp), 0)) * 100) / pool0;
    }
    const out = { cell: name, runs: RUNS, winPct: Math.round((wins * 100) / RUNS), avgRound: wins ? +(rounds / wins).toFixed(1) : null, luckyHpPct: wins ? Math.round(luckyPct / wins) : null, hpCostPct: wins ? Math.round(cost / wins) : null, items: wins ? +(used / wins).toFixed(1) : 0 };
    process.stdout.write(`${JSON.stringify({ test: 'monte-carlo-ch2', ...out })}\n`);
    return out;
  };
  const L7 = { level: 7, lucky: 'beatup_guitar', phoenix: 'beatup_bass' };
  const L8 = { level: 8, lucky: 'thrift_telecaster', phoenix: 'beatup_bass' };
  const L9 = { level: 9, lucky: 'thrift_telecaster', phoenix: 'pbass_copy' };
  // Ordinary fights: two to four rounds, and they cost something (the spec's 15 to 30% of the HP pool is the aim;
  // the two soft ones, a sprinkler pair and the hose, are held to "not free").
  const ordinary = [
    cell('welcome L7', 'ch02_welcome', L7, 'on'), cell('gnats L8', 'ch02_gnats', L8, 'on'), cell('seed drills L8', 'ch02_seed_drills', L8, 'on'),
    cell('duster L8', 'ch02_duster', L8, 'on'), cell('thresher L8', 'ch02_thresher', L8, 'on'),
  ];
  for (const o of ordinary) {
    check(o.winPct >= 98, `${o.cell}: win rate ${o.winPct}%`);
    check(o.avgRound >= 2 && o.avgRound <= 4.5, `${o.cell}: ${o.avgRound} rounds (two to four)`);
    check(o.hpCostPct >= 14 && o.hpCostPct <= 32, `${o.cell}: costs ${o.hpCostPct}% of the HP pool (15 to 30)`);
  }
  for (const o of [cell('sprinklers L8', 'ch02_sprinklers', L8, 'on'), cell('hose L8', 'ch02_hose', L8, 'on'), cell('toll booth L7', 'ch02_toll_booth', L7, 'on', { field: null })]) {
    check(o.winPct >= 98 && o.hpCostPct >= 5 && o.hpCostPct <= 30, `${o.cell}: ${o.winPct}% wins, costs ${o.hpCostPct}%`);
  }
  // The Riot Solo's tuning targets (level 9, a mid-budget guitar).
  const on = cell('riot solo L9, on the crash', 'ch02_riot_solo', L9, 'on');
  check(on.winPct >= 97 && on.avgRound >= 5 && on.avgRound <= 8 && on.luckyHpPct > 30 && on.items === 0, `on the crash every time: ${on.winPct}% in ${on.avgRound} rounds, Lucky at ${on.luckyHpPct}%, no item`);
  const off = cell('riot solo L9, off the crash', 'ch02_riot_solo', L9, 'off');
  check(off.winPct <= 85 && off.winPct < on.winPct && (off.avgRound === null || off.avgRound >= 11), `off the crash all fight, no items: long, and it can be lost (${off.winPct}%, ${off.avgRound} rounds)`);
  const offItems = cell('riot solo L9, off the crash, items', 'ch02_riot_solo', { ...L9, inv: [{ id: 'rebar_corn_dog', qty: 3 }, { id: 'tupperware', qty: 2 }, { id: 'pizza_slice', qty: 2 }] }, 'off');
  check(offItems.winPct > off.winPct && offItems.winPct >= 25, `and winnable with items (${offItems.winPct}%)`);
  const under = cell('riot solo L8, starter gear, on the crash', 'ch02_riot_solo', { level: 8, lucky: 'beatup_guitar', phoenix: 'beatup_bass' }, 'on');
  check(under.winPct >= 80, `a level short with the starter guitar, on the crash: ${under.winPct}%`);
  // A human player finds some crashes, not all of them. Half of them should be plenty at the level the path brings.
  const half = cell('riot solo L9, half on the crash', 'ch02_riot_solo', L9, 0.5);
  check(half.winPct >= 90, `half the swings on the crash: ${half.winPct}% in ${half.avgRound} rounds`);
  const third = cell('riot solo L9, a third on the crash', 'ch02_riot_solo', L9, 1 / 3);
  check(third.winPct >= 75, `a third of the swings on the crash: ${third.winPct}%`);
  // DIFFICULTY: EASY carries a player who never finds the crash; HARD still falls to one who always does.
  const easyOff = cell('riot solo L9, EASY, off the crash', 'ch02_riot_solo', L9, 'off', { difficulty: 'easy' });
  check(easyOff.winPct >= 95, `EASY, off the crash all fight: ${easyOff.winPct}%`);
  const easyStarter = cell('riot solo L8 starter, EASY, a third on the crash', 'ch02_riot_solo', { level: 8, lucky: 'beatup_guitar', phoenix: 'beatup_bass' }, 1 / 3, { difficulty: 'easy' });
  check(easyStarter.winPct >= 95, `EASY, a level short in starter gear, a third on the crash: ${easyStarter.winPct}%`);
  const hardOn = cell('riot solo L9, HARD, on the crash', 'ch02_riot_solo', L9, 'on', { difficulty: 'hard' });
  check(hardOn.winPct >= 95, `HARD, on the crash every time: ${hardOn.winPct}% in ${hardOn.avgRound} rounds`);
  const hardHalf = cell('riot solo L9, HARD, half on the crash', 'ch02_riot_solo', L9, 0.5, { difficulty: 'hard' });
  check(hardHalf.winPct < half.winPct, `HARD, half on the crash, is harder than NORMAL: ${hardHalf.winPct}% < ${half.winPct}%`);
  const hardWelcome = cell('welcome L7, HARD', 'ch02_welcome', L7, 'on', { difficulty: 'hard' });
  check(hardWelcome.winPct >= 90, `HARD, the first fight as four: ${hardWelcome.winPct}%`);
});

// ---------------------------------------------------------------------------------------------
group('difficulty', (check) => {
  // The table: NORMAL is the game as tuned; EASY and HARD scale enemy HP and enemy damage only.
  check(DIFFICULTY.normal.enemyHp === 100 && DIFFICULTY.normal.enemyDmg === 100, 'NORMAL scales nothing');
  check(DIFFICULTY.easy.enemyHp < 100 && DIFFICULTY.easy.enemyDmg < 100 && DIFFICULTY.hard.enemyHp > 100 && DIFFICULTY.hard.enemyDmg > 100, 'EASY is softer, HARD is harder');
  check(scaleEnemyHp(400, 'easy') === 280 && scaleEnemyHp(400, 'hard') === 500 && scaleEnemyHp(400, 'bogus') === 400 && scaleEnemyHp(1, 'easy') === 1, 'enemy HP scales, floors, never below 1');

  // Settings: kept with the others, outside the save; anything unknown reads as NORMAL; confirm cycles it.
  const store = new Map();
  const fake = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v) };
  const st = new Settings(fake);
  check(st.difficulty === 'normal', 'the default is NORMAL');
  check(st.cycle('difficulty') === 'hard' && st.cycle('difficulty') === 'easy' && st.cycle('difficulty') === 'normal', 'confirm steps NORMAL, HARD, EASY, NORMAL');
  st.set('difficulty', 'easy');
  check(JSON.parse(store.get('smfos.settings')).difficulty === 'easy' && new Settings(fake).difficulty === 'easy', 'kept on this machine');
  store.set('smfos.settings', JSON.stringify({ difficulty: 'nightmare' }));
  check(new Settings(fake).difficulty === 'normal', 'an unknown value reads as NORMAL');

  // The model: enemy HP and enemy damage to the band; the band's own damage and XP do not move.
  const hit = (difficulty) => {
    const m = new BattleModel({ encounter: { enemies: ['riot_drone'] }, party: [seed('lucky', 9)], data, rng: calmRng, difficulty });
    const drone = m.find('riot_drone');
    m.attack(drone, m.find('lucky'), { pow: 100 });
    const taken = m.events.filter((e) => e.type === 'damage' && e.target === 'lucky').pop().amount;
    m.attack(m.find('lucky'), drone, { pow: 100 });
    const dealt = m.events.filter((e) => e.type === 'damage' && e.target === 'riot_drone').pop().amount;
    return { maxHp: drone.maxHp, taken, dealt, xp: drone.xp };
  };
  const [e, n, h] = ['easy', 'normal', 'hard'].map(hit);
  check(n.maxHp === enemies.riot_drone.stats.hp && e.maxHp === scaleEnemyHp(n.maxHp, 'easy') && h.maxHp === scaleEnemyHp(n.maxHp, 'hard'), `drone HP ${e.maxHp} / ${n.maxHp} / ${h.maxHp}`);
  check(e.taken < n.taken && n.taken < h.taken, `a drone hits Lucky for ${e.taken} / ${n.taken} / ${h.taken}`);
  check(e.dealt === n.dealt && n.dealt === h.dealt, `Lucky hits a drone for the same on every setting (${e.dealt} / ${n.dealt} / ${h.dealt})`);
  check(e.xp === n.xp && n.xp === h.xp, 'XP does not move');
  const noArg = new BattleModel({ encounter: { enemies: ['riot_drone'] }, party: [seed('lucky', 9)], data, rng: zeroRng });
  check(noArg.difficulty === 'normal' && noArg.find('riot_drone').maxHp === n.maxHp, 'no setting given: NORMAL');
  // buildBattle passes it through, and a mid-fight spawn is scaled the same way.
  const b = buildBattle({ state: ch2State(), data, encounterId: 'ch02_riot_solo', rng: makeRng(1), difficulty: 'easy' });
  check(b.enemies().every((c) => c.maxHp === e.maxHp), 'buildBattle hands the setting to the model');
  check(b.spawn('riot_drone').maxHp === e.maxHp, 'a spawned enemy is scaled too');
});

// ---------------------------------------------------------------------------------------------
group('monte carlo: the Eternity is unskippable', (check) => {
  // Before the hold (onLeave → suspendEnd + the question) a party that cleared the cop and both backups before
  // round 6 won THE SET without the finale: 400 seeds at L5 skipped it in 5% of wins with the chapter1 brain and
  // 25% with smartPolicy (L6: 21% / 62%). Every win must fire it on both answers (seeds alternate: even
  // [Keep fighting it], odd [Let go]), and the win rate must not drop below what those same seeds gave before
  // the hold (100% at L4-6 with both policies): from the question on, HP floors at 1 either way.
  const RUNS = Number(process.env.MC_ETERNITY_RUNS || 300);
  const BASELINE_WIN = { 4: 100, 5: 100, 6: 100 };
  const build = (l) => (rng) => new BattleModel({ encounterId: 'ep0_palmers_set', encounter: { ...encounters.ep0_palmers_set }, party: [seed('lucky', l), seed('phoenix', l), seed('ryan', 4, { opts: { form: 'pocket', guest: true } })], data, rng, meter: 25, flags: {}, script: BATTLE_SCRIPTS.ep0_palmers_set(), inventory: [], money: 20 });
  for (const [pname, policy] of [['chapter1', chapter1Policy], ['smart', smartPolicy]]) {
    for (const l of [4, 5, 6]) {
      let wins = 0; let skipped = 0; let heldByLeave = 0; let rounds = 0; let letGo = 0; let held = 0;
      for (let i = 0; i < RUNS; i++) {
        const m = build(l)(makeRng(1000 + i));
        const answer = i % 2; // 0 [Keep fighting it], 1 [Let go]
        try { run(m, policy, { maxRounds: 40, choose: answer }); } catch (err) { throw new Error(`eternity ${pname} L${l} run ${i}: ${err.message}`); }
        if (m.result === 'win') {
          wins++; rounds += m.round;
          const asked = m.events.find((e) => e.type === 'prompt');
          const gaveUp = m.events.some((e) => e.type === 'caption' && e.text === "[I couldn't.]");
          if (!m.flags.eternityFired || !m.flags.eternityArmed || !asked || asked.answered !== answer) skipped++;
          else if (answer === 1 && m.flags.letGo === true && !gaveUp) letGo++;
          else if (answer === 0 && m.flags.letGo === false && gaveUp) held++;
          else skipped++;
          const armIdx = m.events.findIndex((e) => e.type === 'lockInput' && e.on);
          const lastLeave = m.events.map((e, idx) => (e.type === 'leave' ? idx : -1)).filter((idx) => idx >= 0).pop();
          if (answer === 1 && armIdx >= 0 && lastLeave !== undefined && lastLeave < armIdx && m.events.slice(lastLeave, armIdx).every((e) => e.type !== 'round')) heldByLeave++;
        }
      }
      const winPct = Math.round((wins * 100) / RUNS);
      process.stdout.write(`${JSON.stringify({ test: 'monte-carlo-eternity', policy: pname, level: l, runs: RUNS, winPct, skipped, letGo, held, heldByLeave, avgRound: wins ? +(rounds / wins).toFixed(1) : null })}\n`);
      check(skipped === 0, `${pname} L${l}: ${skipped} of ${wins} wins skipped the Eternity or took the wrong branch`);
      check(letGo + held === wins && letGo > 0 && held > 0, `${pname} L${l}: every win took one branch (letGo ${letGo}, held ${held}, wins ${wins})`);
      check(winPct >= BASELINE_WIN[l], `${pname} L${l}: win rate ${winPct}% below the pre-hold ${BASELINE_WIN[l]}%`);
    }
  }
});

// ---------------------------------------------------------------------------------------------
group('monte carlo', (check) => {
  const RUNS = Number(process.env.MC_RUNS || 200);
  const cell = (name, build, policy = smartPolicy) => {
    let wins = 0; let rounds = 0; let hpLeft = 0; let armedRounds = 0;
    for (let i = 0; i < RUNS; i++) {
      const m = build(makeRng(1000 + i));
      try { run(m, policy, { maxRounds: 40 }); } catch (err) { throw new Error(`${name} run ${i}: ${err.message}`); }
      if (m.result === 'win') { wins++; rounds += m.round; const l = m.find('lucky'); hpLeft += l.ko ? 0 : l.hp; }
      if (m.flags.eternityArmed) armedRounds += m.round;
    }
    const out = { cell: name, runs: RUNS, winPct: Math.round((wins * 100) / RUNS), avgRound: wins ? +(rounds / wins).toFixed(1) : null, avgLuckyHp: wins ? Math.round(hpLeft / wins) : null };
    process.stdout.write(`${JSON.stringify({ test: 'monte-carlo', ...out })}\n`);
    return out;
  };
  const audition = (l, inv) => (rng) => new BattleModel({ encounter: { ...encounters.ep0_audition }, party: [seed('lucky', l), seed('phoenix', l), seed('brian'), seed('ryan', 4, { opts: { form: 'possessed', guest: true } })], data, rng, meter: 0, flags: {}, script: BATTLE_SCRIPTS.ep0_audition(), inventory: inv, money: 4 });
  const palmers = (l) => (rng) => new BattleModel({ encounter: { ...encounters.ep0_palmers_set }, party: [seed('lucky', l), seed('phoenix', l), seed('ryan', 4, { opts: { form: 'pocket', guest: true } })], data, rng, meter: 25, flags: {}, script: BATTLE_SCRIPTS.ep0_palmers_set(), inventory: [], money: 20 });
  const a2 = cell('audition L2 no items, STRUM only', audition(2, []), strumPolicy);
  // The careless player: never heals, never riffs, hits whichever wall is listed first. The critical path arrives at L3.
  const mashPolicy = (m) => { const e = m.living('enemy')[0]; return e ? { cmd: 'strum', target: e.uid } : { cmd: 'tune' }; };
  const aMash3 = cell('audition L3 no items, confirm-mashing', audition(3, []), mashPolicy);
  const aMash2 = cell('audition L2 no items, confirm-mashing', audition(2, []), mashPolicy);
  const a3 = cell('audition L3 + 2 pizza', audition(3, [{ id: 'pizza_slice', qty: 2 }]));
  const a4 = cell('audition L4 + 2 pizza', audition(4, [{ id: 'pizza_slice', qty: 2 }]));
  const p4 = cell('palmers L4', palmers(4));
  const p5 = cell('palmers L5', palmers(5));
  const p6 = cell('palmers L6', palmers(6));
  check(a4.winPct >= 70, `audition L4 win rate ${a4.winPct}% (design: a L3-4 party with one heal should usually survive)`);
  check(a3.winPct >= 45, `audition L3 win rate ${a3.winPct}%`);
  check(a2.winPct <= 95, `audition L2 no-items should be the risky case (${a2.winPct}%)`);
  check(aMash3.winPct >= 95, `audition L3 confirm-mashing win rate ${aMash3.winPct}% (the song is survived, not solved)`);
  check(aMash2.winPct >= 75 && aMash2.winPct < aMash3.winPct, `audition L2 confirm-mashing win rate ${aMash2.winPct}% (rushed is still the risky case)`);
  check(p5.winPct >= 85, `palmers L5 win rate ${p5.winPct}% (design: L5 comfortable)`);
  check(p4.winPct >= 40, `palmers L4 win rate ${p4.winPct}% (design: L4 is meant to sweat)`);
  check(p6.winPct >= p4.winPct, 'higher level never worse');
});

process.stdout.write(`${JSON.stringify({ test: 'battle.test', ok: failures === 0, checks: total, failures })}\n`);
process.exit(failures === 0 ? 0 : 1);
