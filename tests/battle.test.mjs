#!/usr/bin/env node
// Pure-Node tests of the battle model (no Phaser, no browser). Prints one JSON line per group and a
// summary line; exits non-zero on any failure. Also prints a Monte-Carlo sanity table (seeded).
//
//   node tests/battle.test.mjs
//   MC_RUNS=200 node tests/battle.test.mjs      (default 200 runs per cell)

import { allCovers, ensureCovers, learnCover, setCover } from '../src/engine/Covers.js';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as F from '../src/engine/battle/formulas.js';
import { makeRng } from '../src/engine/battle/rng.js';
import { STATUS, applyStatus, removeStatus, hasStatus, tickRound, statusMods, statusId } from '../src/engine/battle/statuses.js';
import { BattleModel, COMMAND_LINES, PASSIVES, LOCK_IN_MULT, RHYTHM_GUITAR_MULT, riffSounds } from '../src/engine/battle/BattleModel.js';
import { decide, aiContext } from '../src/engine/battle/BattleAI.js';
import { BeatClock } from '../src/engine/battle/BeatClock.js';
import { BATTLE_SCRIPTS } from '../src/engine/battle/scripts/index.js';
import { FIRST_BAR, HECKLES, DOME, domeCourse, domeReplates } from '../src/engine/battle/scripts/ch03.js';
import { ANNOUNCEMENTS, PPP_SETUP, THE_LIST, bannerFor } from '../src/engine/battle/scripts/ch04.js';
import { dadLines } from '../src/engine/battle/scripts/ch09.js';
import { BALLOON, Balloon, spoken, tail } from '../src/engine/battle/Balloon.js';
import { SCENE_ORDERS } from '../src/engine/battle/scripts/ch07.js';
import { PIT, PIT_LINES, makePit, pitRiffs } from '../src/engine/battle/Pit.js';
import { AUDIT, AUDIT_SLIPS } from '../src/engine/battle/scripts/ch05.js';
import { CardHand, DECK, HAND, PARTS, TOPICS, suggest } from '../src/engine/battle/Cards.js';
import { partySeed, levelStats, buildBattle, applyResults, ringsAfter, benchFlag, isBenched, fieldStatuses, fieldStatusVar, fieldSheetVar } from '../src/engine/battle/setup.js';
import { GameState } from '../src/engine/GameState.js';
import { Settings } from '../src/engine/Settings.js';
import { ClickTrack, CLICK_REARM_MS } from '../src/engine/battle/ClickTrack.js';
import { optionRows } from '../src/ui/Options.js';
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
/** `ONLY="Chapter 7" node tests/battle.test.mjs` runs the groups whose name holds that text. */
const ONLY = process.env.ONLY || '';
function group(name, fn) {
  if (ONLY && !name.includes(ONLY)) return;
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
  check(F.damage({ atk: 10, def: 3, pow: 100, variance: 10, isParty: true, toon: 2 }) === 22, 'party +15%/toon (17*1.30=22.1 → 22)');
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
  check(Object.keys(riffs).length === 125, `riff entries (NIGHT SCHOOL's HEX + Chapter 9's COWARD, SIR, COUNT IN and SYNTH's two + Chapter 8's four moves and Filter Sweep + Chapter 7's CYAN, Shannon's two, seventeen on tier 3 and SYNTH, Fine Print and REPOSSESS + five covers + 24 design + 5 Ryan auto moves + Chapter 2's 9 + 12 PRACTICE riffs + Chapter 3's Complex Starch, SPLATTER, Sticky's six and four Syncs, WHACK + Chapter 4's nineteen tier 2 riffs and BZZZZT + Cyan's Action Item and PUDDLE and KRRRRAAANNNGGGGG + HEAVIER RIFF, RESOLVE): ${Object.keys(riffs).length}`);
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
  check(m.meter === 6, `STRUM hit +6 (got ${m.meter})`);
  m.order = ['phoenix']; m.turnIndex = -1; m.find('phoenix').acted = false;
  m.advance();
  m.act('phoenix', { cmd: 'riff', riff: 'root_note', target: 'analyst' });
  check(m.meter === 10, `RIFF +4 (got ${m.meter})`);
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
  m2.setMeter(500); check(m2.meter === 99 && m2.toonLevel === 3, 'player cap 99 (never Punk 4)');
  check(m2.addToon(10) === 0 && m2.meter === 99, 'addToon at cap is a no-op');
  m2.setMeter(100, { force: true }); check(m2.meter === 100 && m2.toonLevel === 4 && fired.includes(4), 'scripts force 100 = Punk 4');
  m2.addToon(5); check(m2.meter === 100, 'a forced 100 is not pulled back to 99');
  // Brian halves, floored.
  const m3 = model({ party: [seed('lucky', 3), seed('brian')], enemyIds: ['chorus'], rng: calmRng });
  m3.start();
  m3.advance();
  m3.act('lucky', { cmd: 'strum', target: 'chorus' });
  check(m3.meter === 3, `Brian halves STRUM +6 → +3 (got ${m3.meter})`);
  check(m3.addToon(3) === 1 && m3.meter === 4, 'floor(3/2) = 1');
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
group('what a Punk level does', (check) => {
  const hit = (meter, enemyIds = ['cop', 'cop', 'cop'], target = 'cop', extra = {}) => {
    const m = model({ party: [seed('lucky', 3)], enemyIds, rng: calmRng, meter, ...extra });
    m.start(); m.advance();
    const from = m.events.length;
    m.act('lucky', { cmd: 'strum', target: m.living('enemy')[0].uid });
    return { m, ev: m.events.slice(from), dmg: m.events.slice(from).filter((e) => e.type === 'damage') };
  };
  // Every level is worth more than the 10% a hit swings by chance: the weakest roll at a level beats the average one below it.
  const avg = (toon) => F.damage({ atk: 60, def: 0, variance: 10, isParty: true, toon });
  const low = (toon) => F.damage({ atk: 60, def: 0, variance: 0, isParty: true, toon });
  check([1, 2].every((l) => low(l) >= avg(l - 1)), 'a bad roll beats an average one a level down');
  check(F.damage({ atk: 60, def: 0, isParty: false, toon: 3 }) === avg(0), 'an enemy gets nothing from it');
  // Punk 2: the word lands on the next enemy over, once, for 30%.
  const one = hit(30); const two = hit(55);
  check(one.dmg.length === 1 && !one.ev.some((e) => e.type === 'bounce'), 'nothing bounces at Punk 1');
  check(two.dmg.length === 2 && two.dmg[1].source === 'bounce' && two.dmg[1].amount === Math.floor(two.dmg[0].amount * 0.3), `at Punk 2 the word bounces for 30% (${two.dmg.map((d) => d.amount)})`);
  check(two.dmg[1].target === two.m.enemies()[1].uid, 'onto the next one over');
  check(two.m.meter === 61, `and adds no Punk of its own (${two.m.meter})`);
  check(hit(55, ['cop']).dmg.length === 1, 'alone on stage, it has nowhere to go');
  check(hit(55, undefined, undefined, { flags: { embargo: true } }).ev.every((e) => e.type !== 'bounce'), 'a fight with no sound has no words');
  // A word is worth the level it was paid at, and the level is gone afterward.
  const w = model({ party: [seed('lucky', 3)], enemyIds: ['cop', 'cop'], rng: calmRng, meter: 55 });
  w.start(); w.advance(); w.act('lucky', { cmd: 'noise', word: 'pop', target: w.living('enemy')[0].uid });
  check(w.events.some((e) => e.type === 'bounce') && w.toonLevel === 1 && w.hitToon === 1, 'POP! paid from Punk 2 bounces, and leaves the band at Punk 1');
  // Punk 3: one knockout a fight is paid for by the meter.
  const s = model({ party: [seed('lucky', 3), seed('phoenix', 3)], enemyIds: ['cop'], rng: calmRng, meter: 90 });
  s.start();
  const lucky = s.find('lucky');
  s.damage(lucky, 999, { by: 'cop' });
  check(!lucky.ko && lucky.hp === 1 && s.toonLevel === 2 && s.events.some((e) => e.type === 'toonSave'), `held up at 1 HP, a level down (meter ${s.meter})`);
  s.setMeter(90); s.damage(lucky, 999, { by: 'cop' });
  check(lucky.ko, 'once a fight');
  const s2 = model({ party: [seed('lucky', 3), seed('phoenix', 3)], enemyIds: ['cop'], rng: calmRng, meter: 60 });
  s2.start(); s2.damage(s2.find('lucky'), 999, { by: 'cop' });
  check(s2.find('lucky').ko, 'not at Punk 2');
  // The tip for each level is said once a save.
  const flags = {};
  const tips = () => { const m = model({ party: [seed('lucky', 3)], enemyIds: ['cop'], rng: calmRng, meter: 0, flags }); m.start(); m.setMeter(80); Object.assign(flags, m.flags); return m.events.filter((e) => e.type === 'toast' && /^PUNK [23]/.test(e.text)).length; };
  check(tips() === 2 && tips() === 0, 'the tips for Punk 2 and 3 are said once a save');
});

// ---------------------------------------------------------------------------------------------
group('noise words', (check) => {
  // POP!: single, NOISE. Nothing comes back unless it finishes somebody.
  const m = model({ party: [seed('lucky', 3)], enemyIds: ['cop'], rng: calmRng, meter: 30 });
  m.start();
  m.advance();
  const words = m.noiseMenu('lucky');
  check(words.find((w) => w.id === 'pop').disabled === false && words.find((w) => w.id === 'kraaang').reason === 'needs Punk 2', 'POP lit, KRAAANG grayed');
  check(words.find((w) => w.id === 'doom').reason === '???', 'DOOM grayed ???');
  const hpBefore = m.find('cop').hp;
  m.act('lucky', { cmd: 'noise', word: 'pop', target: 'cop' });
  check(m.meter === 5 && m.find('cop').hp < hpBefore, `POP: -25 and damage (meter ${m.meter})`);
  // It knocks one out of two: the 25 comes back (and the knockout's own +5), and the level it came from is not news again.
  {
    const heard = [];
    const p = model({ party: [seed('lucky', 3)], enemyIds: ['cop', 'cop'], rng: calmRng, meter: 30, script: { onToon: (mm, l) => heard.push(l) } });
    p.start(); p.advance();
    const before = heard.length;
    const a = p.living('enemy')[0]; a.hp = 1;
    p.act('lucky', { cmd: 'noise', word: 'pop', target: a.uid });
    check(a.ko && p.meter === 35 && p.toonLevel === 1, `POP on a knockout costs nothing (meter ${p.meter})`);
    check(heard.length === before, 'and nobody hears about Punk 1 a second time');
    check(p.events.some((e) => e.type === 'text' && /Popped/.test(e.text)), 'the strip says so');
    // The last one: the win comes first, the meter it leaves with is right, and nothing is printed after it.
    const q = model({ party: [seed('lucky', 3)], enemyIds: ['cop'], rng: calmRng, meter: 30 });
    q.start(); q.advance(); q.find('cop').hp = 1;
    q.act('lucky', { cmd: 'noise', word: 'pop', target: 'cop' });
    check(q.result === 'win' && q.meter === 35 && !q.events.some((e) => e.type === 'text' && /Popped/.test(e.text)), `on the last enemy too (meter ${q.meter})`);
  }
  // What each command is for: a line for all six, and never more than two rows of the strip.
  {
    const list = m.commands('lucky').filter((c) => !c.legend);
    check(list.every((c) => c.desc), `every command says what it does (${list.filter((c) => !c.desc).map((c) => c.id)})`);
    const rows = (t) => t.split(' ').reduce((r, w) => { if (`${r[r.length - 1]} ${w}`.trim().length > 29) r.push(w); else r[r.length - 1] = `${r[r.length - 1]} ${w}`.trim(); return r; }, ['']).length;
    check(Object.values(COMMAND_LINES).every((t) => rows(t) <= 2), 'in two rows at most');
  }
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
  // the word lands at the level it was paid at (Punk 3), so +45%: 142.
  check(dmg && dmg.amount === 142, `KRATHOOM damage ignores DEF (got ${dmg && dmg.amount})`);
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
  // Execute: both heal 25%, cured, +10 Punk, partner consumed.
  lucky.hp = 10; phoenix.hp = 10; applyStatus(lucky, 'OUT_OF_TUNE');
  m.order = ['lucky', 'phoenix']; m.turnIndex = -1;
  m.advance();
  check(m.act('lucky', { cmd: 'sync', sync: 'shared_aura' }), 'sync executes');
  check(lucky.hp === 20 && phoenix.hp === 10 + Math.floor(phoenix.maxHp / 4), 'both heal 25%');
  check(!hasStatus(lucky, 'OUT_OF_TUNE'), 'statuses cured');
  check(lucky.amp === 8 && phoenix.amp === 6, 'both pay 4 AMP');
  check(m.meter === 10, `+10 Punk halved by Brian… no: Brian halves → 10? got ${m.meter}`);
  check(phoenix.acted && m.getTurnOrder()[1].consumed, 'partner turn consumed (icon crossed out)');
  check(m.advance() === null || m.round === 2, 'partner skipped: next is round 2');
  // Low-End Theory uses the better of LOW/HIGH.
  const m2 = model({ party: [seed('lucky', 3), seed('phoenix', 3)], enemyIds: ['slush'], rng: zeroRng });
  m2.start(); m2.order = ['lucky', 'phoenix']; m2.turnIndex = -1; m2.advance();
  m2.act('lucky', { cmd: 'sync', sync: 'low_end_theory' });
  const d = m2.events.find((e) => e.type === 'damage' && e.target === 'slush');
  // Lucky ATK 14 vs slush DEF 4: raw 24 × 1.6 × 0.9 = 34 → weak HIGH ×1.5 = 51
  check(d && d.amount === 51, `Low-End Theory ×1.5 vs HIGH-weak slush (got ${d && d.amount})`);
  // The picture has the first name on the Sync as `who`, whoever called it: Lucky is the one on Phoenix's shoulders.
  for (const [first, second] of [['lucky', 'phoenix'], ['phoenix', 'lucky']]) {
    const m3 = model({ party: [seed('lucky', 3), seed('phoenix', 3)], enemyIds: ['slush'], rng: zeroRng });
    m3.start(); m3.order = [first, second]; m3.turnIndex = -1; m3.advance();
    m3.act(first, { cmd: 'sync', sync: 'low_end_theory' });
    const fx = m3.events.find((e) => e.type === 'fx' && e.id === 'low_end_theory');
    check(fx && fx.who === m3.find('lucky').uid && fx.partner === m3.find('phoenix').uid, `${first} calls it: ${JSON.stringify(fx)}`);
  }
  // Turn the Bass Down is done to Phoenix, so Phoenix is in it. Nice Phrasing answers whoever played last, if anybody did.
  const fxOf = (mm, id) => mm.events.filter((e) => e.type === 'fx' && e.id === id).pop();
  const m4 = model({ party: [seed('lucky', 3), seed('phoenix', 3), seed('brian')], enemyIds: ['slush'], rng: zeroRng });
  m4.start(); m4.order = ['brian', 'lucky', 'phoenix']; m4.turnIndex = -1; m4.advance();
  m4.act('brian', { cmd: 'riff', riff: 'turn_the_bass_down' });
  check((fxOf(m4, 'turn_the_bass_down') || {}).partner === m4.find('phoenix').uid, 'Turn the Bass Down names Phoenix');
  for (const alone of [true, false]) {
    const m5 = model({ party: [seed('lucky', 3), seed('diego', 3)], enemyIds: ['analyst'], rng: zeroRng });
    m5.start(); m5.order = alone ? ['diego', 'lucky'] : ['lucky', 'diego']; m5.turnIndex = -1; m5.advance();
    const foe = m5.enemies()[0]; foe.maxHp = foe.hp = 999;
    if (!alone) { m5.act('lucky', { cmd: 'riff', riff: 'power_chord', target: foe.uid }); m5.advance(); }
    m5.act('diego', { cmd: 'riff', riff: 'nice_phrasing', target: foe.uid });
    const e = fxOf(m5, 'nice_phrasing');
    check(e && e.partner === (alone ? undefined : m5.find('lucky').uid), `Nice Phrasing ${alone ? 'alone' : 'after Lucky'}: ${JSON.stringify(e)}`);
  }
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
  // The amps (docs/PROGRESSION.md "Amps"): each one does what its card says.
  const rigged = (rig, who = 'lucky') => partySeed(data, who, { level: 3, equip: { rig } });
  const bare = rigged(null);
  check(rigged('practice_amp').maxAmp === bare.maxAmp + 2 && rigged('projector_amp').atk === bare.atk + 5, 'Practice Amp: AMP +2. Overhead Projector: ATK +5');
  check(rigged('left_behind_half_stack').atk === bare.atk + 4 && rigged('left_behind_half_stack').spd === bare.spd - 2, 'Half Stack: ATK +4, SPD -2');
  check(rigged('clean_combo').hit100 && rigged('clean_combo').noCrit, 'Clean Combo: always hits, and no crit is rolled');
  const started = (rig, who) => { const m = model({ party: [rigged(rig, who)], enemyIds: ['cop'], rng: maxRng }); m.start(); return m; };
  check(started('curb_amp').meter - started(null).meter === 5, 'Curb Amp: +5 Punk at the start');
  const strummed = (rig, who = 'lucky') => { const m = started(rig, who); m.find(who).amp = 0; m.advance(); const at = m.meter; m.act(who, { cmd: 'strum', target: 'cop' }); return { amp: m.find(who).amp, punk: m.meter - at, hp: m.find('cop').hp }; };
  check(strummed('bingo_pa').amp === 4 && strummed(null).amp === 2, 'Bingo PA: STRUM gives 4 AMP');
  check(strummed('phoenix_amp', 'phoenix').punk - strummed(null, 'phoenix').punk === 2, "Phoenix's Amp: +2 Punk an action");
  check(strummed('do_not_amp').hp < strummed(null).hp, 'DO NOT: it is louder');
  const taped = model({ party: [rigged('do_not_amp')], enemyIds: ['cop'], rng: maxRng });
  taped.start(); taped.advance(); taped.act('lucky', { cmd: 'riff', riff: 'power_chord', target: 'cop' });
  check(hasStatus(taped.find('lucky'), 'OUT_OF_TUNE') && JSON.stringify(taped.events || taped.log || []).includes('pedalboard') === false, 'DO NOT: it goes out of tune, and it is not a pedalboard');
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
  // Ryan Pocket: Pocket sync at Punk >= 50 with Lucky un-acted.
  m5.setMeter(60);
  const rd = decide(m5, m5.find('ryan'), makeRng(0));
  const rdSet = new Set(); for (let i = 0; i < 40; i++) rdSet.add(decide(m5, m5.find('ryan'), makeRng(i)).cmd + ':' + (decide(m5, m5.find('ryan'), makeRng(i)).sync || decide(m5, m5.find('ryan'), makeRng(i)).skill));
  check(rdSet.has('sync:pocket'), `Pocket sync offered at Punk 60 (${[...rdSet]})`);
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
  check(m6.find('lucky').hp < m6.find('lucky').maxHp && m6.meter >= 8, 'friendly fire lands and Ryan adds +8 Punk');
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
  check(gs.vars.zine.fought.goose === true, 'the zine has the goose down as met (engine/Zine.js)');
  // Ringing: only a very loud fight, only when it is played to the end, and never through earplugs.
  check(summary.ringing === false && ringsAfter(gs, m) === false, 'a goose is not very loud: no ringing');
  const loudFight = { encounter: { ringing: true }, result: 'win' };
  check(ringsAfter(gs, loudFight) === true && ringsAfter(gs, { ...loudFight, result: 'lose' }) === true, 'a very loud fight leaves the ears ringing, won or lost');
  check(ringsAfter(gs, { ...loudFight, result: 'flee' }) === false && ringsAfter(gs, { encounter: { ringing: true } }) === false, 'a fight the band left early does not');
  const wore = gs.party.get('lucky').equip.wear;
  gs.party.get('lucky').equip.wear = 'earplugs';
  check(ringsAfter(gs, loudFight) === false, 'earplugs on Lucky prevent it');
  gs.party.get('lucky').equip.wear = wore;
  gs.party.get('phoenix').equip.wear = 'earplugs';
  check(ringsAfter(gs, loudFight) === true, 'earplugs on somebody else do not: the player hears through Lucky');
  gs.party.get('phoenix').equip.wear = null;
  check(gs.vars.stats.shows === 1 && gs.vars.ledger.some((l) => l.t === 'SHOWS' && l.a === 4), `the show is counted and its take is on the ledger ${JSON.stringify(gs.vars.ledger)}`);
  m.say('phoenix', 'My brain thinks that was a goose.');
  m.say('lucky', 'My brain thinks nothing.');
  check(m.stats.brainThinks === 1, "the model counts Phoenix's line, and only Phoenix's");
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
  check(toasts.some((e) => /RIFF spends/.test(e.text)) && toasts.filter((e) => /RIFF spends|fills PUNK/.test(e.text)).every((e) => e.tip === true), 'the tutorial toasts are tips');
  const tune = all.findIndex((e) => e.type === 'toast' && /^TUNE halves/.test(e.text));
  check(tune >= 0 && tune < all.indexOf(join) && toasts.filter((e) => /^TUNE halves/.test(e.text)).length === 1, 'TUNE is explained once, after the first swing and before Phoenix');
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
  // Forced on round 8 when nobody reaches Punk 2 (strum-only, Brian halving): also a win.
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
  check(m.meter === 100 && m.toonLevel === 4, 'meter 100 = Punk 4');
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
  check(menu.join(',') === 'pop,squelch,kraaang,krathoom,doom,crack,thud', `SQUELCH sits with the Punk 1 words (${menu})`);
  withW.start();
  check(withW.act('lucky', { cmd: 'noise', word: 'squelch', target: 'goose' }) && hasStatus(withW.find('goose'), 'SLIMED') && withW.meter === 5, `SQUELCH: 25 points, SLIMED (meter ${withW.meter})`);
});

// ---------------------------------------------------------------------------------------------
group('ch2: the beat (timed riffs, armor, locks)', (check) => {
  const band = () => [seed('lucky', 9), seed('phoenix', 9), seed('warner', 9)];
  // On the crash: always a crit, +6 Punk on top of the riff's own. Off it: never one, even when every roll says yes.
  const on = model({ party: band(), rng: failRng, enemyIds: ['folded_arms'], flags: { guitarSwing: true } });
  on.start();
  on.act('lucky', { cmd: 'riff', riff: 'guitar_swing', target: 'folded_arms', timing: 'on' });
  const dOn = on.events.find((e) => e.type === 'damage' && e.target === 'folded_arms');
  check(dOn && dOn.crit === true && !dOn.miss, 'on the crash is a crit even when every roll fails (it is not rolled)');
  check(on.meter === F.TOON_FILL.riff + 6 && on.onBeatCount === 1, `+6 Punk on the crash (meter ${on.meter})`);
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
      if (n.tier === 1) nodes += 1;
      if (n.riff) check(!!riffs[n.riff] && riffs[n.riff].node === n.id && riffs[n.riff].who === who, `${n.id}: riff ${n.riff} names the node and ${who}`);
      else check(PASSIVES.includes(n.passive), `${n.id}: passive ${n.passive} is one the model knows`);
    }
  }
  check(nodes === 24, `twenty-four tier 1 nodes (the fourteen, TALK's two and Sticky's six from Chapter 3, SYNTH's two): ${nodes}`);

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

  // This One's Called: +10 Punk on top of the riff's own, and the next riff anyone plays is free.
  const toc = model({ party: [seed('lucky', 9, { nodes: ['this_ones_called'] }), seed('phoenix', 9)], enemyIds: big, rng: calmRng });
  toc.start();
  const meter0 = toc.meter;
  toc.act('lucky', { cmd: 'riff', riff: 'this_ones_called' });
  check(toc.meter >= meter0 + 10 && toc.freeRiff === true, `This One's Called: Punk ${meter0} -> ${toc.meter}, the next riff is free`);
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
  check(m.meter === 25 && m.noFlee && encounters.ch02_riot_solo.countIn === 'none' && encounters.ch02_riot_solo.musicContinue === true, 'Punk starts at 25; no count-in; the song does not restart');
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

// =============================================================================================
// Chapter 3 (docs/chapters/CH03_DESIGN.md "Battle additions"): the engine, on test records
// =============================================================================================

const T_AI = [{ do: 'poke', target: 'random', weight: 1 }];
const tEnemy = (o) => ({ sprite: 'drone', battleSprite: 'drone_b', size: 32, stats: { hp: 150, atk: 10, def: 6, spd: 5 }, xp: 7, money: 2, weak: [], resist: [], scan: '', skills: { poke: { name: 'Poke', freq: 'PHYS', pow: 60 } }, ai: T_AI, drops: [], ...o });
const T_STATES = [
  { id: 'heritage', says: 'I am an heirloom.', read: 'My brain thinks it wants to be looked at.', drop: 40, handles: [
    { id: 'admire', label: 'ADMIRE', line: 'You are a beautiful tomato, man.', fit: true },
    { id: 'agree', label: 'AGREE', line: 'Totally, man.', answer: 'Do not agree with me. Look at me.' },
    { id: 'reframe', label: 'REFRAME', line: 'What if you are a fruit, man?', answer: 'I know what I am.' }] },
  { id: 'drawer', says: 'It was dark in the drawer.', read: 'My brain thinks it has been alone.', drop: 40, handles: [
    { id: 'relate', label: 'RELATE', line: 'I have been in a drawer, man.', fit: true },
    { id: 'listen', label: 'LISTEN', line: '...', answer: 'Say something.' },
    { id: 'admire', label: 'ADMIRE', line: 'Nice drawer, man.', answer: 'It was not nice.' }] },
];
const CH3_ENEMIES = {
  t_fish: tEnemy({ name: 'Test Fish', dog: false, served: '{name} has been served. It eats page one.' }),
  t_cart: tEnemy({ name: 'Test Cart', traits: { loud: true }, stats: { hp: 330, atk: 10, def: 12, spd: 7 }, skills: { squeak: { name: 'Squeak', freq: 'NOISE', pow: 60, loud: 3 } }, ai: [{ do: 'squeak', target: 'random', weight: 1 }], stacked: 'The cart is on its side. All four wheels are quiet.' }),
  t_big: tEnemy({ name: 'Test Catalog', size: 64, stats: { hp: 620, atk: 10, def: 14, spd: 4 } }),
  t_boss: tEnemy({ name: 'Test Boss', boss: true }),
  t_pane: tEnemy({ name: 'Test Pane', traits: { fixture: true } }),
  t_aimer: tEnemy({ name: 'Test Aimer', skills: { aim: { name: 'Aim', telegraph: 'shot' }, shot: { name: 'Shot', freq: 'NOISE', pow: 130 } }, ai: [{ do: 'aim', target: 'random', weight: 1 }] }),
  t_tomato: tEnemy({ name: 'Test Tomato', stats: { hp: 240, atk: 10, def: 5, spd: 5 }, xp: 20, money: 6, dog: 'Is that a dog? Does it have papers?', talk: { bar: 'PRIDE', start: 80, max: 100, tag: 'grew', states: T_STATES, leave: 'The Tomato rolls off. It has been seen.', flag: 't_tomatoTalked' } }),
  t_person: tEnemy({ name: 'Test Leader', xp: 30, money: 10, talk: { bar: 'CERTAINTY', start: 40, max: 100, tag: 'person', states: T_STATES, leave: 'He goes to find his guy.' } }),
  t_tuber: tEnemy({ name: 'Test Tuber', size: 48, bar: { id: 'INSECURITY', start: 100, max: 200, win: 0, lose: 200 }, talk: { tag: 'grew', states: T_STATES, finish: { at: 40, id: 'versatile', label: 'VERSATILE', line: 'You are versatile, man.' } }, skills: { spiral: { name: 'Spiral', target: 'self', text: 'It spirals.' } }, ai: [{ do: 'spiral', target: 'self', weight: 1 }] }),
};
const ch3data = { ...data, enemies: { ...enemies, ...CH3_ENEMIES } };
ch3data.makeSeed = (id, member = {}, opts = {}) => partySeed(ch3data, id, member, opts);
const SHH = { word: 'SHHHHHHHHH', decay: 2, counter: 'ch03_shushes' };
/** A model on the test records. `noise: true` is the Library's word; `letters` is what the map had lit. */
function ch3({ party = [seed('lucky', 10)], enemyIds = ['t_big'], rng = calmRng, meter = null, encounter = {}, script = null, inventory = [], flags = {}, vars = {}, noise = null, letters = 0, difficulty = undefined, words = [] } = {}) {
  const word = noise === true ? { ...SHH, letters } : noise;
  return new BattleModel({ encounter: { enemies: enemyIds, ...encounter }, party, data: ch3data, rng, meter, flags, vars, script, inventory, money: 10, noise: word, difficulty, words });
}
const lastOf = (m, type, from = 0) => m.events.slice(from).filter((e) => e.type === type).pop() || null;
const textsOf = (m, from = 0) => m.events.slice(from).filter((e) => e.type === 'text').map((e) => e.text);
const saysOf = (m, from = 0) => m.events.slice(from).filter((e) => e.type === 'say').map((e) => `${e.who}: ${e.text}`);
const FOUR = () => [seed('lucky', 10), seed('phoenix', 10), seed('diego', 10), seed('warner', 10)];
const TALKER = { talkUnlocked: true };

// ---------------------------------------------------------------------------------------------
group('ch3: the SHHH meter', (check) => {
  // The table under "What is loud, in battle", one action at a time.
  const loud = (action, who = 'lucky', opts = {}) => {
    const m = ch3({ party: FOUR(), enemyIds: ['t_big', 't_big'], noise: true, meter: opts.meter ?? null, inventory: [{ id: 'pizza_slice', qty: 1 }, { id: 'coffee', qty: 1 }], flags: opts.flags || {}, words: ['squelch'], letters: opts.letters || 0, ...(opts.model || {}) });
    m.start();
    for (const c of m.party()) c.amp = c.maxAmp;
    const before = m.noise.letters;
    const ok = m.act(who, action);
    return { ok, n: m.noise.letters - before, m };
  };
  check(loud({ cmd: 'strum', target: 't_big' }).n === 1, 'STRUM lights 1');
  check(loud({ cmd: 'riff', riff: 'power_chord', target: 't_big' }).n === 2, 'a riff that hits one target once lights 2');
  check(loud({ cmd: 'riff', riff: 'feedback_squeal' }).n === 3, 'a riff that hits everyone lights 3');
  const pf = ch3({ party: [seed('lucky', 10, { nodes: ['play_fast'] })], enemyIds: ['t_big'], noise: true });
  pf.start(); pf.act('lucky', { cmd: 'riff', riff: 'play_fast' });
  check(pf.noise.letters === 3, `a riff that hits several times lights 3 (${pf.noise.letters})`);
  check(loud({ cmd: 'sync', sync: 'shared_aura' }).n === 4, 'a Sync lights 4');
  check(loud({ cmd: 'noise', word: 'pop', target: 't_big' }, 'lucky', { meter: 30 }).n === 4, 'a word lights 4 at Punk 1');
  check(loud({ cmd: 'noise', word: 'kraaang' }, 'lucky', { meter: 55 }).n === 6, 'and 6 at Punk 2');
  const big = loud({ cmd: 'noise', word: 'krathoom' }, 'lucky', { meter: 80 });
  check(big.m.events.some((e) => e.type === 'noise' && e.letters === 10) && big.m.noise.shushes === 1, 'and all ten at Punk 3, which is a Shush');
  check(loud({ cmd: 'riff', riff: 'my_brain_thinks', target: 't_big' }, 'phoenix').n === 0, 'a scan lights nothing');
  check(loud({ cmd: 'riff', riff: 'positive_vibration', target: 'lucky' }, 'diego').n === 0, 'a heal lights nothing');
  check(loud({ cmd: 'item', item: 'pizza_slice', target: 'lucky' }).n === 0, 'ITEM lights nothing');
  check(loud({ cmd: 'bail' }).n === 0, 'BAIL lights nothing');
  check(loud({ cmd: 'tune' }, 'lucky', { letters: 5 }).n === -1 && loud({ cmd: 'tune' }).n === 0, 'TUNE puts one out, and none when there is none');
  check(loud({ cmd: 'riff', riff: 'crash', target: 't_big' }, 'warner').n === 3, 'Crash is a cymbal: 3');
  check(loud({ cmd: 'riff', riff: 'pseudopod_slap', target: 't_big' }).n === 1, 'Pseudopod Slap is wet: 1');
  // Enemies are quiet unless a move says otherwise.
  const en = ch3({ party: FOUR(), enemyIds: ['t_big', 't_cart'], noise: true });
  en.start();
  en.act('t_big', { cmd: 'skill', skill: 'poke', target: ['lucky'] });
  check(en.noise.letters === 0, 'an enemy is quiet');
  en.act('t_cart', { cmd: 'skill', skill: 'squeak', target: ['lucky'] });
  check(en.noise.letters === 3, `unless its move is loud: the cart's Squeak lights 3 (${en.noise.letters})`);
  // The end of every round puts two out.
  const dec = ch3({ party: FOUR(), enemyIds: ['t_big'], noise: true, letters: 5 });
  dec.start(); dec.endRound();
  check(dec.noise.letters === 3, `the end of a round puts two out (${dec.noise.letters})`);
  dec.endRound(); dec.endRound();
  check(dec.noise.letters === 0, 'and never below none');
  // A fight opens with the letters the map had lit, and one short of the word at most.
  check(ch3({ noise: true, letters: 7 }).noise.letters === 7 && ch3({ noise: true, letters: 14 }).noise.letters === 9, 'a fight opens with what the map had lit, nine at most');
  check(ch3({}).noise === null, 'a map with no word has no meter');
  const plain = ch3({ party: FOUR() });
  plain.start(); plain.act('lucky', { cmd: 'riff', riff: 'power_chord', target: 't_big' });
  check(!plain.events.some((e) => e.type === 'noise' || e.type === 'shush'), 'and nothing there lights anything');

  // Acceptance. A round is four members' actions and then the decay.
  const play = (rounds, plan) => {
    const m = ch3({ party: FOUR(), enemyIds: ['t_big'], noise: true, rng: makeRng(33) });
    m.start();
    const marks = [];
    for (let r = 0; r < rounds; r++) {
      plan.forEach((a, i) => {
        const who = ['lucky', 'phoenix', 'diego', 'warner'][i];
        const c = m.find(who); c.amp = c.maxAmp; c.hp = c.maxHp;
        for (const id of ['SHUSHED']) removeStatus(c, id, { force: true });
        const action = a === 'strum' ? { cmd: 'strum', target: 't_big' } : a === 'tune' ? { cmd: 'tune' } : { cmd: 'riff', riff: { lucky: 'power_chord', phoenix: 'root_note', diego: 'heavy', warner: 'blast_beat' }[who], target: 't_big' };
        const before = m.noise.shushes;
        m.act(who, action);
        marks.push({ round: r + 1, i, letters: m.noise.letters, shushed: m.noise.shushes > before });
      });
      m.endRound();
    }
    return marks;
  };
  // Warner's riffs carry their own numbers, so the three plans use the three who do not.
  const two = play(2, ['riff', 'riff', 'strum', 'strum']);
  const first = two.findIndex((x) => x.shushed);
  check(two.slice(0, 4).map((x) => x.letters).join() === '2,4,5,6' && first === 7, `two riffs and two STRUMs a round: the tenth letter on the last action of round two (${two.map((x) => x.letters).join()}; shushed at ${first})`);
  const four = play(2, ['riff', 'riff', 'riff', 'strum']);
  check(four.slice(0, 4).map((x) => x.letters).join() === '2,4,6,7', `three riffs and a STRUM: ${four.map((x) => x.letters).join()}`);
  const riffs4 = (() => {
    const m = ch3({ party: [seed('lucky', 10), seed('phoenix', 10), seed('diego', 10), seed('diego', 10)], enemyIds: ['t_big'], noise: true });
    m.start();
    const out = [];
    for (let r = 0; r < 2; r++) {
      for (const who of ['lucky', 'phoenix', 'diego', 'lucky']) {
        const c = m.find(who); c.amp = c.maxAmp;
        const before = m.noise.shushes;
        m.act(who, { cmd: 'riff', riff: { lucky: 'power_chord', phoenix: 'root_note', diego: 'heavy' }[who], target: 't_big' });
        out.push({ round: r + 1, letters: m.noise.letters, shushed: m.noise.shushes > before });
        if (m.noise.shushes) return out;
      }
      m.endRound();
    }
    return out;
  })();
  check(riffs4.length === 6 && riffs4[5].shushed && riffs4[5].round === 2, `four riffs a round are shushed in the middle of round two (${riffs4.map((x) => x.letters).join()})`);
  const calm = play(4, ['strum', 'strum', 'strum', 'tune']);
  check(calm.every((x) => !x.shushed) && Math.max(...calm.map((x) => x.letters)) <= 3 && calm[calm.length - 1].letters === 2, `three STRUMs and a TUNE a round never grow the word (${calm.map((x) => x.letters).join()})`);

  // Exempt: the set draws the word under a slip and lights nothing.
  const set = ch3({ party: FOUR(), enemyIds: ['t_big'], noise: true, letters: 4, encounter: { noise: 'stage' } });
  set.start();
  for (const who of ['lucky', 'phoenix', 'diego']) { set.find(who).amp = 99; set.act(who, { cmd: 'riff', riff: { lucky: 'feedback_squeal', phoenix: 'drone_note', diego: 'heavy' }[who], target: 't_big' }); }
  set.endRound();
  check(set.noise.stage === true && set.noise.letters === 4 && !set.events.some((e) => e.type === 'noise' || e.type === 'shush'), 'an encounter with "noise": "stage" lights nothing and puts nothing out');

  // Gear and the Felt Pick.
  const eq = { ...equipment, t_sticker: { name: 'SHHHH', slot: 'sticker', who: ['lucky', 'phoenix', 'diego'], silentFirst: true }, t_cab: { name: 'Card Catalog Cab', slot: 'rig', who: ['lucky', 'phoenix'], bonus: { amp: 5 }, quiet: 1 } };
  const itemsT = { ...items, t_pick: { name: 'Felt Pick', type: 'consumable', effect: { silentNext: true }, battleOnly: true } };
  const gd = { ...ch3data, equipment: eq, items: itemsT };
  gd.makeSeed = (id, member = {}, opts = {}) => partySeed(gd, id, member, opts);
  const gm = new BattleModel({ encounter: { enemies: ['t_big'] }, party: [partySeed(gd, 'lucky', { level: 10, equip: { instrument: 'beatup_guitar', sticker: 't_sticker' } }), partySeed(gd, 'phoenix', { level: 10, equip: { instrument: 'trash_bag', rig: 't_cab' } }), partySeed(gd, 'diego', { level: 10 })], data: gd, rng: calmRng, inventory: [{ id: 't_pick', qty: 2 }], noise: { ...SHH } });
  gm.start();
  gm.act('lucky', { cmd: 'riff', riff: 'power_chord', target: 't_big' });
  check(gm.noise.letters === 0, 'the SHHHH sticker: the wearer\'s first action of the fight is silent');
  gm.act('lucky', { cmd: 'riff', riff: 'power_chord', target: 't_big' });
  check(gm.noise.letters === 2, 'and only the first');
  gm.act('phoenix', { cmd: 'riff', riff: 'root_note', target: 't_big' });
  check(gm.noise.letters === 3, `the cab: the wearer's riffs light one letter fewer (${gm.noise.letters})`);
  gm.act('phoenix', { cmd: 'strum', target: 't_big' });
  check(gm.noise.letters === 4, 'a STRUM is still a STRUM');
  gm.act('diego', { cmd: 'item', item: 't_pick', target: 'diego' });
  gm.act('diego', { cmd: 'strum', target: 't_big' });
  check(gm.noise.letters === 5 && gm.find('diego').silentNext === true, 'the Felt Pick waits for a riff');
  gm.find('diego').amp = 99;
  gm.act('diego', { cmd: 'riff', riff: 'heavy', target: 't_big' });
  check(gm.noise.letters === 5 && gm.find('diego').silentNext === false, 'the next riff lights no letters');
  gm.act('diego', { cmd: 'riff', riff: 'heavy', target: 't_big' });
  check(gm.noise.letters === 7, 'and the one after it does');
});

// ---------------------------------------------------------------------------------------------
group('ch3: the Shush', (check) => {
  const vars = {};
  const m = ch3({ party: FOUR(), enemyIds: ['t_big', 't_cart'], noise: true, letters: 8, meter: 60, vars, inventory: [{ id: 'pizza_slice', qty: 2 }], flags: { ...TALKER, bajonkaSummon: true, bajonkaTaught: true } });
  m.start();
  const from = m.events.length;
  for (const c of m.party()) c.amp = c.maxAmp;
  m.act('lucky', { cmd: 'riff', riff: 'power_chord', target: 't_big' });
  const ev = m.events.slice(from);
  const iDmg = ev.findIndex((e) => e.type === 'damage');
  const iShh = ev.findIndex((e) => e.type === 'shush');
  check(iShh > iDmg && iDmg >= 0 && ev[iShh].word === 'SHHHHHHHHH' && ev[iShh].n === 1, 'the Shush comes as soon as the action that lit the tenth has resolved');
  check(m.party().every((c) => hasStatus(c, 'SHUSHED')), 'every band member is SHUSHED');
  const mt = ev.find((e) => e.type === 'meter' && e.source === 'shush');
  check(!!mt && mt.delta === -25, `the Punk meter loses 25 (${JSON.stringify(mt)})`);
  check(hasStatus(m.find('t_cart'), 'DAZED') && !hasStatus(m.find('t_big'), 'DAZED'), 'the loud enemy is DAZED and the quiet one is not: she does not play favorites');
  check(m.noise.letters === 0 && vars.ch03_shushes === 1, `the word goes dark and the map's counter counts (${m.noise.letters}, ${vars.ch03_shushes})`);
  check(!m.ended, 'a Shush is a setback, never a loss');
  // SHUSHED: RIFF, NOISE and Syncs are gray, with her line. STRUM does half. ITEM, TUNE, TALK, BAIL and BAJONKA work.
  const cmds = Object.fromEntries(m.commands('lucky').map((c) => [c.id, c]));
  check(cmds.riff.disabled && cmds.riff.reason === 'She is looking right at you.' && cmds.noise.disabled && cmds.noise.reason === 'She is looking right at you.', `RIFF and NOISE are gray with the reason (${cmds.riff.reason} / ${cmds.noise.reason})`);
  check(!cmds.strum.disabled && !cmds.item.disabled && !cmds.tune.disabled && !cmds.bail.disabled && !cmds.bajonka.disabled, 'STRUM, ITEM, TUNE, BAIL and BAJONKA are open');
  check(m.riffMenu('lucky').every((r) => r.disabled && r.reason === 'She is looking right at you.') && m.syncMenu('lucky').every((s) => s.disabled && s.reason === 'She is looking right at you.'), 'every riff and every Sync says why');
  const t0 = m.events.length;
  check(m.act('lucky', { cmd: 'riff', riff: 'power_chord', target: 't_big' }) === false && textsOf(m, t0).includes('She is looking right at you.'), 'a riff is refused with the line');
  check(m.act('lucky', { cmd: 'sync', sync: 'shared_aura' }) === false && m.act('lucky', { cmd: 'noise', word: 'pop', target: 't_big' }) === false, 'so are a Sync and a word');
  const dCmds = Object.fromEntries(m.commands('diego').map((c) => [c.id, c]));
  check(dCmds.talk && !dCmds.talk.disabled && !dCmds.bail, 'Diego can still TALK');
  // STRUM does half: compare with an unshushed twin.
  const hitOf = (mm) => { const f = mm.events.length; mm.act('phoenix', { cmd: 'strum', target: 't_big' }); return mm.events.slice(f).find((e) => e.type === 'damage' && !e.miss).amount; };
  const twin = ch3({ party: FOUR(), enemyIds: ['t_big', 't_cart'], noise: true });
  twin.start();
  const full = hitOf(twin); const half = hitOf(m);
  check(half < full && Math.abs(half * 2 - full) <= 2, `a SHUSHED STRUM does half (${half} of ${full})`);
  check(m.act('warner', { cmd: 'item', item: 'pizza_slice', target: 'lucky' }) === true && m.act('diego', { cmd: 'tune' }) === true, 'ITEM and TUNE work');
  // Until the end of the next round: it survives this round's end and goes at the next.
  m.endRound();
  check(m.party().every((c) => hasStatus(c, 'SHUSHED')), 'still SHUSHED after the round it landed in');
  m.endRound();
  check(m.party().every((c) => !hasStatus(c, 'SHUSHED')), 'and clear at the end of the next round');
  // Nothing cures it.
  const c2 = ch3({ party: [seed('lucky', 10), seed('diego', 10, { nodes: ['grounding'] })], enemyIds: ['t_big'], noise: true, letters: 9 });
  c2.start();
  c2.act('lucky', { cmd: 'strum', target: 't_big' });
  check(hasStatus(c2.find('lucky'), 'SHUSHED') && c2.noise.shushes === 1, 'the tenth letter by a STRUM is a Shush too');
  c2.cure(c2.find('lucky'), 'SHUSHED');
  check(hasStatus(c2.find('lucky'), 'SHUSHED') === false || STATUS.SHUSHED.sticky === true, 'SHUSHED is sticky: no cure-all takes it');
  // A cure-all (Shared Aura's kind) leaves it.
  const c3 = ch3({ party: [seed('lucky', 10), seed('phoenix', 10)], enemyIds: ['t_big'], noise: true, letters: 9 });
  c3.start(); c3.act('lucky', { cmd: 'strum', target: 't_big' });
  c3.act('phoenix', { cmd: 'riff', riff: 'in_the_tupperware' });
  check(hasStatus(c3.find('phoenix'), 'SHUSHED'), 'a cure-all leaves it');
  // Two Shushes in one fight count twice, and the hooks hear both.
  const heard = [];
  const c4 = ch3({ party: FOUR(), enemyIds: ['t_big'], noise: true, letters: 9, vars: {}, script: { onShush: (mm, n) => { heard.push(n); }, onNoise: (mm, letters, delta) => { heard.push(`n${letters}:${delta}`); } } });
  c4.start();
  c4.act('lucky', { cmd: 'strum', target: 't_big' });
  c4.noise.letters = 9;
  c4.act('phoenix', { cmd: 'strum', target: 't_big' });
  check(c4.noise.shushes === 2 && c4.vars.ch03_shushes === 2 && heard.join() === 'n10:1,1,n10:1,2', `the script hears the letters and both Shushes (${heard.join()})`);
  // A fight that starts inside the chase starts SHUSHED (buildBattle).
  const gs = ch2State({ level: 10 });
  const chased = buildBattle({ state: gs, data: ch3data, encounter: { enemies: ['t_big'] }, rng: calmRng, noise: { ...SHH, letters: 0 }, shushed: true });
  check(chased.party().every((c) => hasStatus(c, 'SHUSHED')), 'a fight entered inside the chase opens with the band SHUSHED');
  const onStage = buildBattle({ state: gs, data: ch3data, encounter: { enemies: ['t_big'], noise: 'stage' }, rng: calmRng, noise: { ...SHH, letters: 0 }, shushed: true });
  check(onStage.party().every((c) => !hasStatus(c, 'SHUSHED')), 'but never the set');
  check(buildBattle({ state: gs, data: ch3data, encounter: { enemies: ['t_big'], noiseStart: 8 }, rng: calmRng, noise: { ...SHH, letters: 2 } }).noise.letters === 8, 'an encounter can open the word at its own number');
});

// ---------------------------------------------------------------------------------------------
group('ch3: TALK', (check) => {
  // The command: TALK takes BAIL's place in Diego's window once the story has given it. Anyone else can still BAIL.
  const a = ch3({ party: [seed('lucky', 10), seed('diego', 10)], enemyIds: ['t_tomato', 't_fish'] });
  a.start();
  check(a.commands('diego').map((c) => c.id).join() === 'strum,riff,noise,item,tune,bail', 'before the potatoes speak, Diego has BAIL');
  const b = ch3({ party: [seed('lucky', 10), seed('diego', 10)], enemyIds: ['t_tomato', 't_fish'], flags: { ...TALKER }, vars: {}, noise: true });
  b.start();
  check(b.commands('diego').map((c) => c.id).join() === 'strum,riff,noise,item,tune,talk' && b.commands('lucky').some((c) => c.id === 'bail'), 'after, TALK is where BAIL was, and Lucky can still BAIL');
  check(!b.riffMenu('diego').some((r) => r.id === 'complex_starch'), 'Complex Starch is not in the RIFF list');
  // Who can be talked to: gray on the cursor with the line.
  const tf = b.targetsFor('diego', 'talk');
  check(tf.mode === 'enemy' && tf.targets.join() === 't_tomato,t_fish' && tf.gray.t_fish === 'It did not grow, man.' && !tf.gray.t_tomato, `the cursor: the Tomato, and the Fish gray (${JSON.stringify(tf.gray)})`);
  let from = b.events.length;
  check(b.act('diego', { cmd: 'talk', target: 't_fish', handle: 'admire' }) === false && textsOf(b, from).includes('It did not grow, man.'), 'talking to something that did not grow is refused with the line');
  // The state is printed over the enemy when Diego's turn comes.
  let t = b.advance();
  while (t && t.actor.id !== 'diego') { b.act(t.actor.uid, t.needsInput ? { cmd: 'tune' } : b.decide(t.actor)); t = b.advance(); }
  const bub = lastOf(b, 'bubble');
  check(!!bub && bub.who === 't_tomato' && bub.text === 'I am an heirloom.' && bub.state === 'heritage', `the Tomato's line is over its head on Diego's turn (${JSON.stringify(bub)})`);
  // The list: three handles, no marks yet.
  let menu = b.talkMenu('diego', 't_tomato');
  check(menu.map((h) => h.label).join() === 'ADMIRE,AGREE,REFRAME' && menu.every((h) => !h.mark) && menu[0].desc === 'You are a beautiful tomato, man.', `the list is the state's three handles, and each shows what Diego would say (${menu.map((h) => h.label).join()})`);
  // A miss: +10, the enemy answers, the state stays. It costs nothing and lights nothing.
  const tom = b.find('t_tomato');
  const amp0 = b.find('diego').amp; const letters0 = b.noise.letters;
  from = b.events.length;
  check(b.act('diego', { cmd: 'talk', target: 't_tomato', handle: 'agree' }) === true, 'a handle is an action');
  check(tom.bar.value === 90 && tom.talk.state === 0 && tom.talk.misses === 1, `a miss raises the bar by 10 and the state stays (${tom.bar.value})`);
  check(b.events.slice(from).some((e) => e.type === 'bubble' && e.who === 't_tomato' && e.answer && e.text === 'Do not agree with me. Look at me.'), 'the enemy answers, and the answer is the hint');
  check(saysOf(b, from).includes('diego: Totally, man.') && b.find('diego').amp === amp0 && b.noise.letters === letters0 && b.find('diego').acted === true, 'Diego says the line; it costs nothing, it is silent and it ends his turn');
  check(lastOf(b, 'talk', from).fit === false && lastOf(b, 'bar', from).delta === 10, 'the events say so');
  // Mercy: after two misses in a row on one state the handle that fits is marked.
  check(b.talkMenu('diego', 't_tomato').every((h) => !h.mark), 'one miss: no mark');
  b.act('diego', { cmd: 'talk', target: 't_tomato', handle: 'reframe' });
  menu = b.talkMenu('diego', 't_tomato');
  check(tom.bar.value === 100 && menu.find((h) => h.id === 'admire').mark === true && menu.filter((h) => h.mark).length === 1, 'two misses: the handle that fits carries the small potato');
  b.act('diego', { cmd: 'talk', target: 't_tomato', handle: 'agree' });
  check(tom.bar.value === 100 && !b.ended, 'the bar stops at its top, and a grown thing does not end the fight there');
  // A fit: the state's number comes off, Diego's line plays, the enemy moves on.
  from = b.events.length;
  b.act('diego', { cmd: 'talk', target: 't_tomato', handle: 'admire' });
  check(tom.bar.value === 60 && tom.talk.state === 1 && tom.talk.misses === 0, `a fit lowers the bar by the state's number and moves the enemy on (${tom.bar.value}, state ${tom.talk.state})`);
  check(saysOf(b, from).includes('diego: You are a beautiful tomato, man.') && lastOf(b, 'talk', from).fit === true && lastOf(b, 'talk', from).state === 'heritage', 'with Diego\'s line');
  check(b.talkMenu('diego', 't_tomato').map((h) => h.label).join() === 'RELATE,LISTEN,ADMIRE' && b.talkMenu('diego', 't_tomato').every((h) => !h.mark), 'the next state has its own handles and no mark');
  // An enemy with a talk record still has HP.
  const hp0 = tom.hp;
  b.act('lucky', { cmd: 'strum', target: 't_tomato' });
  check(tom.hp < hp0 && tom.bar.value === 60, 'it still has HP and can still be hit');
  // At zero it walks away: its leave text, full XP, no money, and its flag.
  b.act('diego', { cmd: 'talk', target: 't_tomato', handle: 'relate' });
  check(tom.bar.value === 20 && tom.talk.state === 0, 'the states go round');
  from = b.events.length;
  b.act('diego', { cmd: 'talk', target: 't_tomato', handle: 'admire' });
  check(tom.bar.value === 0 && tom.fled === true && !tom.ko && textsOf(b, from).includes('The Tomato rolls off. It has been seen.'), 'at zero it walks away with its own line');
  check(b.events.slice(from).some((e) => e.type === 'leave' && e.who === 't_tomato' && e.how === 'walk') && b.flags.t_tomatoTalked === true && !b.ended, 'a leave event, its flag, and the fight goes on');
  b.damage(b.find('t_fish'), 9999, { by: 'lucky' }); b.checkEnd();
  check(b.result === 'win' && b.rewards.xp === 27 && b.rewards.money === 2, `full XP for the one that left (20 + 7), money only from the one that fell (${JSON.stringify(b.rewards)})`);
  // Talked down alone, the fight is won.
  const solo = ch3({ party: [seed('diego', 10)], enemyIds: ['t_tomato'], flags: { ...TALKER } });
  solo.start();
  for (const h of ['admire', 'relate']) solo.act('diego', { cmd: 'talk', target: 't_tomato', handle: h });
  check(solo.result === 'win' && solo.rewards.xp === 20 && solo.rewards.money === 0, `a Tomato talked down pays 20 XP and nothing else (${solo.result}, ${JSON.stringify(solo.rewards)})`);
  // EASY marks the handle from the start.
  const easy = ch3({ party: [seed('diego', 10)], enemyIds: ['t_tomato'], flags: { ...TALKER }, difficulty: 'easy' });
  easy.start();
  check(easy.talkMenu('diego', 't_tomato').find((h) => h.id === 'admire').mark === true, 'on EASY the handle is marked from the start');
  // People: gray without Sincerity, and half again with it.
  const p1 = ch3({ party: [seed('diego', 10)], enemyIds: ['t_person', 't_fish'], flags: { ...TALKER } });
  p1.start();
  check(p1.targetsFor('diego', 'talk').gray.t_person === 'People are harder, man.' && p1.act('diego', { cmd: 'talk', target: 't_person', handle: 'admire' }) === false, 'a person, without Sincerity: People are harder, man.');
  const p2 = ch3({ party: [seed('diego', 10, { nodes: ['sincerity'] })], enemyIds: ['t_person'], flags: { ...TALKER } });
  p2.start();
  check(!p2.targetsFor('diego', 'talk').gray.t_person, 'Sincerity opens people');
  p2.act('diego', { cmd: 'talk', target: 't_person', handle: 'admire' });
  check(p2.result === 'win' && p2.rewards.xp === 30 && p2.rewards.money === 15, `a person who is talked down pays half again (${JSON.stringify(p2.rewards)})`);
  // Complex Starch: at the bottom of the list, under a rule. Below half HP an ordinary enemy walks away.
  const s = ch3({ party: [seed('lucky', 10), seed('diego', 10, { nodes: ['complex_starch'] })], enemyIds: ['t_fish', 't_tomato', 't_boss'], flags: { ...TALKER }, noise: true });
  s.start();
  const fish = s.find('t_fish');
  const sm = s.talkMenu('diego', 't_tomato');
  check(sm.length === 5 && sm[3].divider === true && sm[4].id === 'complex_starch' && sm[4].cost === 4 && sm[4].disabled && sm[4].reason === 'It is not ready to hear that, man.', `the Tomato's list: three handles, a rule, Complex Starch gray above half (${JSON.stringify(sm[4])})`);
  check(!s.targetsFor('diego', 'talk').gray.t_fish, 'with the node, anything is on the cursor');
  const fm = s.talkMenu('diego', 't_fish');
  check(fm.length === 1 && fm[0].id === 'complex_starch' && fm[0].disabled, 'the Fish\'s list is Complex Starch alone, gray above half');
  from = s.events.length;
  check(s.act('diego', { cmd: 'talk', target: 't_fish', handle: 'complex_starch' }) === false && textsOf(s, from).includes('It is not ready to hear that, man.'), 'above half it is refused with the line');
  fish.hp = Math.floor(fish.maxHp / 2) - 1;
  s.find('diego').amp = 3;
  check(s.talkMenu('diego', 't_fish')[0].reason === 'needs 4 AMP', 'it costs 4 AMP');
  s.find('diego').amp = 10;
  from = s.events.length;
  check(s.act('diego', { cmd: 'talk', target: 't_fish', handle: 'complex_starch' }) === true && fish.fled && s.find('diego').amp === 6 && s.noise.letters === 0, 'below half it walks away: 4 AMP, silent');
  check(textsOf(s, from).includes('Test Fish thinks about it. It leaves.'), 'with a line');
  s.find('t_boss').hp = 1;
  check(s.talkMenu('diego', 't_boss')[0].disabled === true, 'a boss does not hear it at any HP');
  s.damage(s.find('t_tomato'), 9999, { by: 'lucky' }); s.damage(s.find('t_boss'), 9999, { by: 'lucky' }); s.checkEnd();
  check(s.result === 'win' && s.rewards.xp === 7 + 20 + 7 && s.rewards.money === 6 + 2, `Complex Starch: full XP, no money from the one that left (${JSON.stringify(s.rewards)})`);
  // My Brain Thinks reads the state. With Second Opinion it names the handle.
  const r1 = ch3({ party: [seed('phoenix', 10), seed('diego', 10)], enemyIds: ['t_tomato'], flags: { ...TALKER } });
  r1.start(); from = r1.events.length;
  r1.act('phoenix', { cmd: 'riff', riff: 'my_brain_thinks', target: 't_tomato' });
  check(saysOf(r1, from).includes('phoenix: My brain thinks it wants to be looked at.') && !saysOf(r1, from).some((x) => /wants ADMIRE/.test(x)), 'My Brain Thinks reads the state in plain words');
  const r2 = ch3({ party: [seed('phoenix', 10, { nodes: ['second_opinion'] }), seed('diego', 10)], enemyIds: ['t_tomato'], flags: { ...TALKER } });
  r2.start(); from = r2.events.length;
  r2.act('phoenix', { cmd: 'riff', riff: 'my_brain_thinks', target: 't_tomato' });
  check(saysOf(r2, from).includes('phoenix: My brain thinks it wants ADMIRE.'), 'with Second Opinion it names the handle');
});

// ---------------------------------------------------------------------------------------------
group('ch3: a bar in place of HP', (check) => {
  const seen = [];
  const script = {
    onBarHit: (m, target, hit) => { seen.push(`hit:${hit.by.id}:${hit.source}`); m.changeBar(target, 15, { source: 'hit' }); },
    onBarWin: (m, target) => { seen.push('win'); m.finish('win'); },
    onBarLose: (m, target) => { seen.push('lose'); m.finish('lose'); },
    onTalk: (m, actor, target, res) => { seen.push(`talk:${res.handle}:${res.fit}`); },
  };
  const m = ch3({ party: [seed('diego', 11)], enemyIds: ['t_tuber'], flags: { ...TALKER }, script, encounter: { allyTargets: ['t_tuber'], fixedXp: 85 } });
  m.start();
  const tub = m.find('t_tuber');
  check(tub.noHp === true && tub.bar.id === 'INSECURITY' && tub.bar.value === 100 && tub.bar.max === 200 && tub.bar.lose === 200, 'the record gives it a bar and no HP');
  // A hit is not damage. The script hears it.
  let from = m.events.length;
  m.act('diego', { cmd: 'strum', target: 't_tuber' });
  const d = m.events.slice(from).find((e) => e.type === 'damage');
  check(d && d.amount === 0 && d.bar === true && !d.miss && tub.hp === 1 && tub.bar.value === 115 && seen.join() === 'hit:diego:strum', `a hit does no damage and the script decides what it means (${tub.bar.value}; ${seen.join()})`);
  check(m.damage(tub, 9999, { by: 'diego' }) === false && tub.hp === 1 && !tub.ko, 'nothing knocks it out');
  // Reading it lowers the bar.
  m.act('diego', { cmd: 'talk', target: 't_tuber', handle: 'admire' });
  check(tub.bar.value === 75 && seen.includes('talk:admire:true'), `a fit lowers it by the state's number (${tub.bar.value})`);
  // Hold Space on it holds the bar: nothing raises it for two rounds.
  check(m.targetsFor('diego', 'riff', 'hold_space').targets.includes('t_tuber'), 'the encounter puts it on the ally cursor');
  tub.bar.held = 2;
  check(m.changeBar(tub, 15) === 0 && tub.bar.value === 75, 'a held bar does not rise');
  check(m.changeBar(tub, -5) === -5 && tub.bar.value === 70, 'it can still fall');
  m.endRound(); m.endRound();
  check(tub.bar.held === 0 && m.changeBar(tub, 10) === 10, 'the hold lasts two rounds');
  // The finishing handle appears at its number, sends the bar to zero, and the script ends the fight.
  check(!m.talkMenu('diego', 't_tuber').some((h) => h.id === 'versatile'), 'above its number the finishing handle is not on the list');
  m.changeBar(tub, -45);
  const menu = m.talkMenu('diego', 't_tuber');
  check(tub.bar.value === 35 && menu[0].id === 'versatile' && menu[0].mark === true && menu.length === 4, 'at 40 or less it is first on the list');
  from = m.events.length;
  m.act('diego', { cmd: 'talk', target: 't_tuber', handle: 'versatile' });
  check(tub.bar.value === 0 && m.result === 'win' && seen[seen.length - 1] === 'win' && saysOf(m, from).includes('diego: You are versatile, man.'), `it takes the bar to zero and the script wins the fight (${m.result})`);
  check(m.rewards.xp === 85, 'the fight pays its fixed XP');
  // Lost on six hits: 100, and six times 15 is 190, and a seventh is over. With the first hit scripted the spec's count is six.
  const l = ch3({ party: [seed('diego', 11)], enemyIds: ['t_tuber'], flags: { ...TALKER }, script: { onBarHit: (mm, target) => { mm.changeBar(target, 15, { source: 'hit' }); }, onBarLose: (mm) => { mm.finish('lose'); } } });
  l.start();
  l.changeBar(l.find('t_tuber'), 15); // the scripted first STRUM
  let hits = 0;
  while (!l.ended && hits < 20) { l.find('diego').acted = false; l.act('diego', { cmd: 'strum', target: 't_tuber' }); hits += 1; }
  check(l.result === 'lose' && hits === 6 && l.find('t_tuber').bar.value === 200, `six hits after the scripted one fill the bar (${hits}, ${l.find('t_tuber').bar.value})`);
  // With no script, a bar that fills loses the fight and one talked to zero walks away.
  const n = ch3({ party: [seed('diego', 11)], enemyIds: ['t_tuber'], flags: { ...TALKER } });
  n.start(); n.changeBar(n.find('t_tuber'), 100);
  check(n.result === 'lose', 'with no script a full bar is a loss');
});

// ---------------------------------------------------------------------------------------------
group('ch3: statuses, locks and who is on stage', (check) => {
  // DRAGGING: last in every round, LOW a tenth heavier, never locked in.
  const d = ch3({ party: [seed('lucky', 10), seed('phoenix', 10, { status: ['DRAGGING'], nodes: ['lock_in'] }), seed('warner', 10)], enemyIds: ['t_big', 't_fish'], rng: makeRng(5) });
  d.start();
  let last = true;
  for (let i = 0; i < 6; i++) { if (d.order[d.order.length - 1] !== 'phoenix') last = false; d.endRound(); d.beginRound(); }
  check(last, 'DRAGGING: Phoenix acts last in every round');
  const dmgOf = (mm, who, action) => { const f = mm.events.length; mm.find(who).amp = 99; mm.act(who, action); const e = mm.events.slice(f).find((x) => x.type === 'damage' && !x.miss); return e ? e.amount : 0; };
  const twin = (status) => { const mm = ch3({ party: [seed('phoenix', 10, { status, nodes: ['lock_in'] }), seed('warner', 10)], enemyIds: ['t_big'] }); mm.start(); return mm; };
  const heavy = dmgOf(twin(['DRAGGING']), 'phoenix', { cmd: 'riff', riff: 'root_note', target: 't_big' });
  const plainHit = dmgOf(twin([]), 'phoenix', { cmd: 'riff', riff: 'root_note', target: 't_big' });
  check(heavy > plainHit && Math.abs(heavy - plainHit * 1.1) <= 2, `DRAGGING: a LOW riff gains a tenth (${plainHit} -> ${heavy})`);
  const li = twin(['DRAGGING']); li.act('warner', { cmd: 'riff', riff: 'crash', target: 't_big', timing: 'off' });
  const dragged = dmgOf(li, 'phoenix', { cmd: 'strum', target: 't_big' });
  const li2 = twin([]); li2.act('warner', { cmd: 'riff', riff: 'crash', target: 't_big', timing: 'off' });
  const locked = dmgOf(li2, 'phoenix', { cmd: 'strum', target: 't_big' });
  check(locked > dragged && Math.abs(locked - dragged * LOCK_IN_MULT) <= 2 && !li.events.some((e) => e.type === 'text' && e.text === 'Phoenix locks in.') && li2.events.some((e) => e.type === 'text' && e.text === 'Phoenix locks in.'), `DRAGGING: Lock In never triggers (${dragged} against ${locked})`);
  check(STATUS.DRAGGING.sticky && STATUS.DRAGGING.tick === 'never', 'it does not wear off in a fight');
  // BRUISED: ATK down 20%, no crits, Punk gains halved.
  const br = ch3({ party: [seed('lucky', 10, { status: ['BRUISED'] }), seed('phoenix', 10)], enemyIds: ['t_big'], rng: maxRng, meter: 0 });
  br.start();
  const lucky = br.find('lucky');
  check(br.eff(lucky).atk === Math.floor(lucky.atk * 0.8) || br.eff(lucky).atk === Math.round(lucky.atk * 0.8), `BRUISED: ATK down 20% (${lucky.atk} -> ${br.eff(lucky).atk})`);
  let from = br.events.length;
  for (let i = 0; i < 6; i++) br.act('lucky', { cmd: 'strum', target: 't_big' });
  check(br.events.slice(from).filter((e) => e.type === 'damage').every((e) => !e.crit), 'BRUISED: no crits, whatever the roll');
  const sw = ch3({ party: [seed('lucky', 10, { status: ['BRUISED'] }), seed('warner', 10)], enemyIds: ['t_big'], flags: { guitarSwing: true, riotWon: true } });
  sw.start();
  from = sw.events.length;
  const swing = Object.keys(riffs).find((id) => riffs[id].timed && riffs[id].who === 'lucky');
  if (swing && sw.knownRiffs(sw.find('lucky')).includes(swing)) {
    sw.find('lucky').amp = 99;
    sw.act('lucky', { cmd: 'riff', riff: swing, target: 't_big', timing: 'on' });
    check(sw.events.slice(from).filter((e) => e.type === 'damage').every((e) => !e.crit), 'BRUISED: on the crash is not a crit either');
  }
  const g0 = ch3({ party: [seed('lucky', 10), seed('phoenix', 10)], enemyIds: ['t_big'], meter: 0 }); g0.start();
  const g1 = ch3({ party: [seed('lucky', 10, { status: ['BRUISED'] }), seed('phoenix', 10)], enemyIds: ['t_big'], meter: 0 }); g1.start();
  check(g0.addToon(10) === 10 && g1.addToon(10) === 5, 'BRUISED: Punk gains are halved for the band');
  // READING: one turn, with its line, and a lock it held fires a turn late.
  const rd = ch3({ party: [seed('lucky', 10)], enemyIds: ['t_aimer', 't_fish'], flags: { bajonkaSummon: true, bajonkaTaught: true, bajonkaUsed: true }, vars: {} });
  rd.start();
  const aimer = rd.find('t_aimer');
  rd.act('t_aimer', rd.decide(aimer));
  check(!!aimer.lock && hasStatus(rd.find('lucky'), 'TARGETED'), 'the aimer has taken aim');
  rd.inflict(aimer, 'READING', 1);
  check(!!aimer.lock && hasStatus(aimer, 'READING'), 'READING does not break the lock');
  rd.endRound(); rd.beginRound();
  from = rd.events.length;
  let turn = rd.advance(); let guard = 0;
  while (turn && guard++ < 16 && rd.round <= 3) { if (turn.needsInput) rd.act('lucky', { cmd: 'tune' }); else rd.act(turn.actor.uid, rd.decide(turn.actor)); turn = rd.advance(); }
  const ev = rd.events.slice(from);
  check(ev.some((e) => e.type === 'skip' && e.who === 't_aimer' && e.reason === 'READING') && textsOf(rd, from).includes('Test Aimer turns a page.'), 'it loses its next turn: "{name} turns a page."');
  check(!hasStatus(aimer, 'READING'), 'and only one');
  const shotAt = rd.events.findIndex((e, i) => i >= from && e.type === 'text' && /Test Aimer: Shot!/.test(e.text));
  const skipAt = rd.events.findIndex((e, i) => i >= from && e.type === 'skip' && e.who === 't_aimer');
  check(shotAt > skipAt && skipAt >= 0, 'the shot comes a turn late');
  // A status no cure reaches, with its line.
  const pn = ch3({ party: [seed('lucky', 10, { nodes: ['long_leg'] }), seed('diego', 10)], enemyIds: ['t_big'], inventory: [{ id: 'mixtape', qty: 1 }] });
  pn.start();
  pn.pin(pn.find('diego'), 'OUT_OF_TUNE', 'It is not that kind of out of tune.');
  from = pn.events.length;
  pn.act('diego', { cmd: 'tune' });
  check(hasStatus(pn.find('diego'), 'OUT_OF_TUNE') && textsOf(pn, from).join('|') === 'Diego tunes up.|It is not that kind of out of tune.', `a pinned OUT OF TUNE survives TUNE and says why (${textsOf(pn, from).join('|')})`);
  pn.act('lucky', { cmd: 'riff', riff: 'long_leg', target: 'diego' });
  pn.endRound(); pn.endRound(); pn.endRound(); pn.endRound();
  check(hasStatus(pn.find('diego'), 'OUT_OF_TUNE'), 'and Long Leg, and four rounds');
  // The surcharge: extra AMP on every riff, by member.
  const sc = ch3({ party: [seed('lucky', 10), seed('phoenix', 10)], enemyIds: ['t_big'] });
  sc.start();
  sc.surcharge.lucky = 2;
  check(sc.riffMenu('lucky').find((r) => r.id === 'power_chord').cost === 5 && sc.riffMenu('phoenix').find((r) => r.id === 'root_note').cost === 3, 'a surcharge adds to one member\'s riffs only');
  sc.find('lucky').amp = 4;
  check(sc.riffMenu('lucky').find((r) => r.id === 'power_chord').disabled === true, 'and a riff Lucky cannot pay for is gray');
  sc.find('lucky').amp = 9;
  sc.act('lucky', { cmd: 'riff', riff: 'power_chord', target: 't_big' });
  check(sc.find('lucky').amp === 4, 'it is charged');
  // Locks, each with its reason: a command, a riff, a branch; from an encounter and from something worn.
  const eq = { ...equipment, t_collar: { name: 'Black Turtleneck', slot: 'wear', who: ['lucky'], bonus: { def: 2 }, locks: [{ riff: 'pseudopod_slap', reason: 'It is under the collar.' }] } };
  const ld = { ...ch3data, equipment: eq };
  ld.makeSeed = (id, member = {}, opts = {}) => partySeed(ld, id, member, opts);
  const lk = new BattleModel({
    encounter: { enemies: ['t_big'], locks: [{ who: 'lucky', cmd: 'tune', reason: 'Lucky will not stop to tune.' }, { who: 'lucky', cmd: 'item', reason: 'Lucky will not stop to tune.' }, { riff: 'root_note', reason: 'Not that one.' }, { cmd: 'bajonka', reason: 'She is not on the list.' }] },
    party: [partySeed(ld, 'lucky', { level: 10, equip: { instrument: 'beatup_guitar', wear: 't_collar' } }), partySeed(ld, 'phoenix', { level: 10 })], data: ld, rng: calmRng, inventory: [{ id: 'pizza_slice', qty: 1 }], flags: { bajonkaSummon: true, bajonkaTaught: true },
  });
  lk.start();
  const lc = Object.fromEntries(lk.commands('lucky').map((c) => [c.id, c]));
  check(lc.tune.disabled && lc.tune.reason === 'Lucky will not stop to tune.' && lc.item.disabled && lc.item.reason === 'Lucky will not stop to tune.', 'an encounter locks commands with a reason, and the reason wins over "no items"');
  check(!Object.fromEntries(lk.commands('phoenix').map((c) => [c.id, c])).tune.disabled, 'a lock with `who` is one member\'s');
  from = lk.events.length;
  check(lk.act('lucky', { cmd: 'tune' }) === false && textsOf(lk, from).includes('Lucky will not stop to tune.'), 'a locked command is refused with its line');
  check(lk.riffMenu('phoenix').find((r) => r.id === 'root_note').reason === 'Not that one.' && lk.act('phoenix', { cmd: 'riff', riff: 'root_note', target: 't_big' }) === false, 'one riff can be locked');
  check(lk.riffMenu('lucky').find((r) => r.id === 'pseudopod_slap').reason === 'It is under the collar.' && !lk.riffMenu('lucky').find((r) => r.id === 'power_chord').disabled, 'something worn can lock a riff');
  check(lc.bajonka && lc.bajonka.disabled && lc.bajonka.reason === 'She is not on the list.' && lk.act('lucky', { cmd: 'bajonka', target: 't_big' }) === false, 'and an encounter can lock BAJONKA like any command');
  // A script's own forced action is not a choice: a lock does not stop it.
  check(lk.act('lucky', { cmd: 'tune', scripted: true }) === true, 'a forced action is not asked');

  // The bench, and "only": off stage, still in the band, still paid.
  const gs = ch2State({ level: 10 });
  const xp0 = gs.party.get('lucky').xp;
  gs.flags[benchFlag('warner')] = true;
  check(isBenched(gs, 'warner') && !isBenched(gs, 'lucky'), 'a benched member is a flag');
  const bm = buildBattle({ state: gs, data: ch3data, encounter: { enemies: ['t_fish'] }, rng: calmRng });
  check(bm.party().map((c) => c.id).join() === 'lucky,phoenix,diego', `a benched member is not on stage (${bm.party().map((c) => c.id).join()})`);
  const om = buildBattle({ state: gs, data: ch3data, encounter: { enemies: ['t_fish'], only: ['diego'], fixedXp: 85 }, rng: calmRng });
  check(om.party().map((c) => c.id).join() === 'diego', '"only": one member on stage');
  om.start(); om.damage(om.find('t_fish'), 9999, { by: 'diego' }); om.checkEnd();
  const hpLucky = gs.party.get('lucky').hp;
  const sum = applyResults(gs, om);
  check(sum.result === 'win' && ['lucky', 'phoenix', 'diego'].every((id) => gs.party.get(id).xp === xp0 + 85), `everyone off stage is paid the fight's XP (${['lucky', 'phoenix', 'diego'].map((id) => gs.party.get(id).xp - xp0)})`);
  check(gs.party.get('lucky').hp >= hpLucky && gs.party.has('warner'), 'and nobody off stage is touched or dropped');
  // Field statuses a script carries: under vars, with the follower sheet, beside the map's own.
  gs.vars[fieldStatusVar('phoenix')] = 'DRAGGING'; gs.vars[fieldSheetVar('phoenix')] = 'phoenix_case';
  gs.vars[fieldStatusVar('lucky')] = 'BRUISED';
  const fs = fieldStatuses(gs, { id: 'MELTING', who: 'phoenix' });
  check(fs.map((f) => `${f.who}:${f.id}:${f.sheet || ''}`).join() === 'phoenix:MELTING:,lucky:BRUISED:,phoenix:DRAGGING:phoenix_case', `fieldStatuses: the map's and the script's (${fs.map((f) => `${f.who}:${f.id}`).join()})`);
  delete gs.flags[benchFlag('warner')];
  const fm = buildBattle({ state: gs, data: ch3data, encounter: { enemies: ['t_fish'] }, rng: calmRng, fieldStatus: fieldStatuses(gs, null) });
  fm.start();
  check(hasStatus(fm.find('phoenix'), 'DRAGGING') && hasStatus(fm.find('lucky'), 'BRUISED') && !hasStatus(fm.find('diego'), 'BRUISED') && fm.find('lucky').mood === 'bruised', 'a fight opens with them on the members they belong to, and Lucky\'s sheet is the bruised one');
  // HECKLED has an icon of its own now.
  check(STATUS.HECKLED.icon === 'icon_heckled' && ['SHUSHED', 'DRAGGING', 'BRUISED', 'READING'].every((id) => STATUS[id] && STATUS[id].icon === `icon_${id.toLowerCase()}`), 'the four new statuses and HECKLED each name an icon');
});

// ---------------------------------------------------------------------------------------------
group('ch3: BAJONKA', (check) => {
  const READY = { bajonkaSummon: true, bajonkaTaught: true, bajonkaUsed: true };
  // The legend: a seventh entry on Lucky's window and nobody else's.
  const none = ch3({ party: [seed('lucky', 10), seed('phoenix', 10)], enemyIds: ['t_fish', 't_fish'] });
  none.start();
  check(!none.commands('lucky').some((c) => c.id === 'bajonka'), 'no legend before the dock');
  const a = ch3({ party: FOUR(), enemyIds: ['t_fish', 't_cart', 't_fish'], flags: { ...READY }, vars: {}, noise: true, letters: 3, meter: 40 });
  a.start();
  const cmds = a.commands('lucky');
  check(cmds.length === 7 && cmds[6].id === 'bajonka' && cmds[6].legend === true && !cmds[6].disabled && cmds.slice(0, 6).map((c) => c.id).join() === 'strum,riff,noise,item,tune,bail', 'Lucky\'s window keeps its six commands and gains a seventh, marked as a legend');
  check(['phoenix', 'diego', 'warner'].every((id) => !a.commands(id).some((c) => c.id === 'bajonka')) && a.act('phoenix', { cmd: 'bajonka', target: 't_fish' }) === false, 'nobody else has it');
  // Her cursor says which.
  const tf = a.targetsFor('lucky', 'bajonka');
  check(tf.targets.join() === 't_fish,t_cart,t_fish_2' && Object.values(tf.tags).join() === 'STACK,STACK,STACK' && Object.keys(tf.gray).length === 0, `three 32 px enemies: STACK on each (${JSON.stringify(tf.tags)})`);
  // A stack.
  const fell = [];
  a.script.onDefeat = (m, uid) => { fell.push(uid); };
  const meter0 = a.meter; const amp0 = a.find('lucky').amp;
  let from = a.events.length;
  check(a.act('lucky', { cmd: 'bajonka', target: 't_cart' }) === true, 'the call is an action');
  const ev = a.events.slice(from);
  const cart = a.find('t_cart');
  check(textsOf(a, from)[0] === 'Lucky says her name.', 'Text: "Lucky says her name."');
  const call = ev.find((e) => e.type === 'bajonka');
  check(call && call.who === 'lucky' && call.target === 't_cart' && call.fate === 'stack' && call.question === 'Hey... is that a dog?', `the scene gets the question and the fate (${JSON.stringify(call)})`);
  check(cart.ko === true && cart.stacked === true && ev.some((e) => e.type === 'stack' && e.who === 't_cart') && !ev.some((e) => e.type === 'ko'), 'stacked: out of the fight, with a stack event and no knockout on screen');
  check(textsOf(a, from).includes('The cart is on its side. All four wheels are quiet.'), 'the enemy\'s own stacked line');
  check(fell.join() === 't_cart', 'every hook that fires on a fall fires');
  check(textsOf(a, from).includes('The word does not light. Nobody heard a thing.') && a.noise.letters === 3 && !ev.some((e) => e.type === 'noise'), 'it lights no letters, and on a map with a word it says so');
  check(a.meter === meter0 && a.find('lucky').amp === amp0, 'no Punk and no AMP');
  check(saysOf(a, from).includes('narrator: One page.'), 'then "One page."');
  check(a.vars.bajonkaPages === 1 && a.vars.bajonkaLog === 't_cart' && a.flags.bajonkaPageDue === true, `one page, the log, and a page to initial (${JSON.stringify(a.vars)})`);
  check(!ev.some((e) => /bajonka/i.test(String(e.who || '')) && e.type !== 'bajonka') && !ev.some((e) => e.type === 'say' && /bajonka/i.test(e.who)) && !ev.some((e) => e.type === 'anim' && /bajonka/i.test(e.who)), 'no event has her as its actor');
  // One call a page: the legend is gray with its reason until the page is initialed.
  const c2 = a.commands('lucky')[6];
  check(c2.disabled && c2.reason === 'There is a page to initial.', 'the legend goes gray: There is a page to initial.');
  from = a.events.length;
  check(a.act('lucky', { cmd: 'bajonka', target: 't_fish' }) === false && textsOf(a, from).includes('There is a page to initial.') && a.vars.bajonkaPages === 1, 'a second call is refused with the reason');
  // The rewards count the stacked one.
  a.damage(a.find('t_fish'), 9999, { by: 'lucky' }); a.damage(a.find('t_fish_2'), 9999, { by: 'lucky' }); a.checkEnd();
  check(a.result === 'win' && a.rewards.xp === 21 && a.rewards.money === 6, `the group's XP and money are paid as usual (${JSON.stringify(a.rewards)})`);

  // The default lines, and a voice.
  const b = ch3({ party: [seed('lucky', 10)], enemyIds: ['t_boss', 't_tomato', 't_fish'], flags: { ...READY }, vars: {} });
  b.start(); from = b.events.length;
  b.act('lucky', { cmd: 'bajonka', target: 't_fish' });
  check(b.events.slice(from).find((e) => e.type === 'bajonka').question === null && textsOf(b, from).includes('Test Fish is stacked. Like cordwood.'), 'a target with no voice gets no question (the "?"), and the default stacked line');
  check(!textsOf(b, from).includes('The word does not light. Nobody heard a thing.'), 'no word, no line about it');
  b.flags.bajonkaPageDue = false;
  // Served: by `boss`, by size, and the last one standing.
  check(b.targetsFor('lucky', 'bajonka').tags.t_boss === 'SERVE' && b.targetsFor('lucky', 'bajonka').tags.t_tomato === 'STACK', 'a boss is SERVE at any size');
  from = b.events.length;
  b.act('lucky', { cmd: 'bajonka', target: 't_boss' });
  const boss = b.find('t_boss');
  check(!boss.ko && hasStatus(boss, 'READING') && b.events.slice(from).some((e) => e.type === 'serve' && e.who === 't_boss') && textsOf(b, from).includes('Test Boss has been served. It reads.'), 'served: READING, a serve event and the default line');
  check(b.vars.bajonkaLog === 't_fish,t_boss*' && b.vars.bajonkaPages === 2, `the log stars the served one (${b.vars.bajonkaLog})`);
  b.flags.bajonkaPageDue = false;
  const gray = b.targetsFor('lucky', 'bajonka');
  check(gray.gray.t_boss === 'It is still on page one.' && b.act('lucky', { cmd: 'bajonka', target: 't_boss' }) === false && b.vars.bajonkaPages === 2, 'a READING target is gray: It is still on page one.');
  from = b.events.length;
  b.act('lucky', { cmd: 'bajonka', target: 't_tomato' });
  check(b.events.slice(from).find((e) => e.type === 'bajonka').question === 'Is that a dog? Does it have papers?', 'a target with a voice asks in its own words');
  const big = ch3({ party: [seed('lucky', 10)], enemyIds: ['t_big', 't_fish', 't_pane'], flags: { ...READY }, vars: {} });
  big.start();
  const bt = big.targetsFor('lucky', 'bajonka');
  check(bt.tags.t_big === 'SERVE' && bt.tags.t_fish === 'STACK' && bt.gray.t_pane === 'It is part of the building. The building did not sign.' && bt.targets.length === 3, `bigger than 32 px is SERVE; a fixture is gray with its reason; her cursor skips nothing (${JSON.stringify(bt)})`);
  from = big.events.length;
  check(big.act('lucky', { cmd: 'bajonka', target: 't_pane' }) === false && textsOf(big, from).includes('It is part of the building. The building did not sign.') && !big.vars.bajonkaPages, 'a fixture is refused, and no page is spent');
  const one = ch3({ party: [seed('lucky', 10)], enemyIds: ['t_fish'], flags: { ...READY }, vars: {} });
  one.start(); from = one.events.length;
  check(one.targetsFor('lucky', 'bajonka').tags.t_fish === 'SERVE', 'the last enemy standing is SERVE');
  one.act('lucky', { cmd: 'bajonka', target: 't_fish' });
  check(!one.ended && !one.find('t_fish').ko && hasStatus(one.find('t_fish'), 'READING') && textsOf(one, from).includes('Test Fish has been served. It eats page one.'), 'she does not finish a fight for the band, and the enemy\'s own served line');
  // READING costs one turn and never a forced action.
  let t = one.advance(); let guard = 0; let acted = 0;
  from = one.events.length;
  while (t && guard++ < 12 && one.round < 3) { if (t.needsInput) one.act('lucky', { cmd: 'tune' }); else { acted += 1; one.act(t.actor.uid, one.decide(t.actor)); } t = one.advance(); }
  const skips = one.events.filter((e) => e.type === 'skip' && e.who === 't_fish').length;
  check(skips === 1 && acted >= 1, `it loses one turn and then plays (${skips} skipped, ${acted} played)`);
  const forced = ch3({ party: [seed('lucky', 10)], enemyIds: ['t_fish'], flags: { ...READY }, vars: {} });
  forced.start(); forced.act('lucky', { cmd: 'bajonka', target: 't_fish' });
  from = forced.events.length;
  check(forced.act('t_fish', { cmd: 'skill', skill: 'poke', target: ['lucky'] }) === true && forced.events.slice(from).some((e) => e.type === 'damage') && hasStatus(forced.find('t_fish'), 'READING'), 'a forced action in a script is not a turn and is not lost');
  // Open while SHUSHED, DEAF and BRUISED.
  const sh = ch3({ party: [seed('lucky', 10, { status: ['BRUISED', 'DEAF'] }), seed('phoenix', 10)], enemyIds: ['t_fish', 't_fish'], flags: { ...READY }, vars: {}, noise: true, letters: 9 });
  sh.start();
  sh.act('phoenix', { cmd: 'strum', target: 't_fish' });
  check(hasStatus(sh.find('lucky'), 'SHUSHED') && !sh.commands('lucky')[6].disabled && sh.act('lucky', { cmd: 'bajonka', target: 't_fish' }) === true, 'SHUSHED, DEAF and BRUISED do not close it');
  // No legend where the encounter says so.
  const quiet = ch3({ party: [seed('lucky', 10)], enemyIds: ['t_fish', 't_fish'], flags: { ...READY }, encounter: { bajonka: false } });
  quiet.start();
  check(!quiet.commands('lucky').some((c) => c.id === 'bajonka') && quiet.act('lucky', { cmd: 'bajonka', target: 't_fish' }) === false, 'an encounter with "bajonka": false draws no legend');
  // Teaching: the first live legend, once, and Phoenix's line is skipped when they are down.
  const te = ch3({ party: [seed('lucky', 10), seed('phoenix', 10)], enemyIds: ['t_fish', 't_fish'], flags: { bajonkaSummon: true }, vars: {} });
  te.start();
  t = te.advance(); guard = 0;
  while (t && t.actor.id !== 'lucky' && guard++ < 8) { te.act(t.actor.uid, t.needsInput ? { cmd: 'tune' } : te.decide(t.actor)); t = te.advance(); }
  const says = saysOf(te);
  const leg = te.events.find((e) => e.type === 'legend');
  check(te.flags.bajonkaTaught === true && leg && leg.who === 'lucky' && leg.slide === true && says.includes("lucky: That wasn't on there yesterday.") && says.includes('phoenix: My brain thinks a lot happened at the dock.'), `the first window with the legend live teaches it (${says.join(' | ')})`);
  check(te.events.some((e) => e.type === 'toast' && e.text === 'X: BAJONKA. The lights go out. One of them is gone. It costs a page.'), 'with the tip');
  const before = te.events.filter((e) => e.type === 'legend').length;
  te.act('lucky', { cmd: 'tune' });
  t = te.advance(); guard = 0;
  while (t && guard++ < 12 && te.round < 3) { te.act(t.actor.uid, t.needsInput ? { cmd: 'tune' } : te.decide(t.actor)); t = te.advance(); }
  check(te.events.filter((e) => e.type === 'legend').length === before, 'once');
  const td = ch3({ party: [seed('lucky', 10), seed('phoenix', 10)], enemyIds: ['t_fish', 't_fish'], flags: { bajonkaSummon: true }, vars: {} });
  td.start(); td.find('phoenix').hp = 0; td.find('phoenix').ko = true;
  td.openWindow(td.find('lucky'));
  check(td.flags.bajonkaTaught === true && saysOf(td).join() === "lucky: That wasn't on there yesterday.", 'with Phoenix down their line is skipped');
  // The first call, once, after "One page.".
  const fc = ch3({ party: [seed('lucky', 10), seed('phoenix', 10)], enemyIds: ['t_fish', 't_fish', 't_fish'], flags: { bajonkaSummon: true, bajonkaTaught: true }, vars: {} });
  fc.start(); from = fc.events.length;
  fc.act('lucky', { cmd: 'bajonka', target: 't_fish' });
  const s1 = saysOf(fc, from);
  check(s1.join(' | ') === 'narrator: One page. | phoenix: My brain thinks we did not see that. | lucky: Nobody did.' && fc.flags.bajonkaUsed === true, `the first call: ${s1.join(' | ')}`);
  fc.flags.bajonkaPageDue = false; from = fc.events.length;
  fc.act('lucky', { cmd: 'bajonka', target: 't_fish_2' });
  check(saysOf(fc, from).join() === 'narrator: One page.', 'once');
  // What a script would bring back still comes back: a fall is a fall.
  const back = ch3({ party: [seed('lucky', 10)], enemyIds: ['t_fish', 't_fish'], flags: { ...READY }, vars: {}, script: { onDefeat: (m, uid) => { if (!m.flags.t_back) { m.flags.t_back = true; m.spawn('t_fish'); } } } });
  back.start();
  back.act('lucky', { cmd: 'bajonka', target: 't_fish' });
  check(back.find('t_fish').ko && back.living('enemy').length === 2 && back.events.some((e) => e.type === 'spawn'), 'a script that answers a fall still answers it');
  // If Lucky has no turn nobody can call her.
  const down = ch3({ party: [seed('lucky', 10), seed('phoenix', 10)], enemyIds: ['t_fish', 't_fish'], flags: { ...READY }, vars: {} });
  down.start(); down.find('lucky').hp = 0; down.find('lucky').ko = true;
  check(down.act('lucky', { cmd: 'bajonka', target: 't_fish' }) === false && !down.vars.bajonkaPages, 'with Lucky down there is no call');
});

// =============================================================================================
// Chapter 3: the Library's fights on the real records (docs/chapters/CH03_DESIGN.md "Battles", "Enemies")
// =============================================================================================

/** The band as the end-of-Chapter-2 save brings it: Lucky in the beat-up guitar, Phoenix in the hoodie, Warner a guest. */
// ---------------------------------------------------------------------------------------------
// Part two: the 13-step grid, cracks, SPLATTER, the four Syncs, THE COLLAR, STUCK (docs/chapters/CH03_DESIGN.md)
ch3data.enemies.t_pane2 = CH3_ENEMIES.t_pane2 = tEnemy({ name: 'Test Glass', traits: { dampened: true }, stats: { hp: 900, atk: 10, def: 8, spd: 4 } });
ch3data.enemies.t_chef = CH3_ENEMIES.t_chef = tEnemy({ name: 'Test Chef', traits: { offMenu: true, actsLast: true }, stats: { hp: 300, atk: 10, def: 8, spd: 30 } });
const ST = (lv = 12, extra = {}) => seed('sticky', lv, extra);
const gridDmg = (m) => m.events.filter((e) => e.type === 'damage' && !e.miss && e.grid);

group('ch3: Sticky, the grid and cracks', (check) => {
  const s12 = levelStats(data.characters.sticky, 12), s13 = levelStats(data.characters.sticky, 13);
  check(JSON.stringify(s12) === JSON.stringify({ hp: 126, amp: 16, atk: 27, def: 29, spd: 12, lck: 11 }), `Sticky at 12: 126/16/27/29/12/11 (${JSON.stringify(s12)})`);
  check(JSON.stringify(s13) === JSON.stringify({ hp: 134, amp: 16, atk: 28, def: 31, spd: 12, lck: 11 }), `Sticky at 13: 134/16/28/31/12/11 (${JSON.stringify(s13)})`);
  const band = ['lucky', 'phoenix', 'diego'].map((id) => levelStats(data.characters[id], 12).def);
  check(band.every((d) => d < s12.def), 'the highest DEF in the band');
  check(data.equipment.glued_sticks.locked && data.characters.sticky.equip.instrument === 'glued_sticks', 'Glued Sticks, locked');
  check(!data.equipment.black_turtleneck.who.includes('sticky') && /no size/.test(data.characters.sticky.traits.wearLine), 'the turtleneck will not go on him');

  // The grid: five accents, the first always lands, each landed accent one hit with its word.
  const run = (taps, nodes = [], enemyIds = ['t_big']) => { const m = ch3({ party: [ST(12, { nodes }), seed('lucky', 12)], enemyIds, rng: calmRng }); m.start(); m.find('sticky').amp = 99; m.act('sticky', { cmd: 'riff', riff: 'thirteen_eight', target: enemyIds[0], taps }); return m; };
  const all = run(null);
  const words = all.events.filter((e) => e.type === 'grid').map((e) => e.word);
  check(JSON.stringify(words) === JSON.stringify(['clang', 'splat', 'bam', 'whirr', 'crash']), `the comic's order: ${words.join(' ')}`);
  check(gridDmg(all).length === 5, `AUTO (no taps): five hits (${gridDmg(all).length})`);
  check(gridDmg(run('none')).length === 1 || gridDmg(run([0, 0, 0, 0, 0])).length === 1, 'no taps landed: the one still lands');
  check(gridDmg(run([1, 1, 0, 1, 1])).length === 4, 'one accent missed: four hits');
  check(gridDmg(run([0, 0, 0, 0, 0])).length === 1, 'the first accent always lands');
  const lean = run([1, 0, 0, 0, 0], ['lean_into_it']);
  const ld = gridDmg(lean);
  check(ld.length === 5 && ld.slice(1).every((e) => Math.abs(e.amount - Math.floor(ld[0].amount * 0.5)) <= 2), `Lean Into It: a missed accent does half (${ld.map((e) => e.amount).join(', ')})`);
  check(lean.events.filter((e) => e.type === 'grid' && e.lean).length === 4, 'the missed accents are marked as leaned into');

  // DAMPENED: a tenth from anyone but Sticky, until he cracks it.
  const g = ch3({ party: [ST(), seed('lucky', 12), seed('phoenix', 12)], enemyIds: ['t_pane2'], rng: calmRng });
  g.start();
  const pane = g.find('t_pane2');
  const hit = (who, action) => { const f = g.events.length; g.find(who).amp = 99; g.find(who).acted = false; g.act(who, action); return { dmg: g.events.slice(f).filter((e) => e.type === 'damage' && !e.miss).reduce((a, e) => a + e.amount, 0), texts: textsOf(g, f) }; };
  const hum = hit('lucky', { cmd: 'riff', riff: 'power_chord', target: 't_pane2' });
  check(hum.texts.includes('The glass hums it back. It is rated for four-four.'), 'the hum line');
  check(pane.cracks === 0, 'no crack yet');
  hit('sticky', { cmd: 'riff', riff: 'thirteen_eight', target: 't_pane2', taps: [1, 1, 0, 1, 0] });
  check(pane.cracks === 3, `three landed accents, three cracks (${pane.cracks})`);
  const full = hit('lucky', { cmd: 'riff', riff: 'power_chord', target: 't_pane2' });
  check(full.texts.includes('It goes in through the crack.') && pane.cracks === 2 && full.dmg >= hum.dmg * 8, `a crack spent, the hit lands in full (${hum.dmg} -> ${full.dmg})`);
  hit('sticky', { cmd: 'strum', target: 't_pane2' });
  check(pane.cracks === 3, 'his STRUM sets one');
  for (let i = 0; i < 3; i++) hit('sticky', { cmd: 'riff', riff: 'thirteen_eight', target: 't_pane2' });
  check(pane.cracks === 5, `five at most (${pane.cracks})`);
  const plain = ch3({ party: [ST(12, { nodes: ['odd_accent'] })], enemyIds: ['t_big'], rng: calmRng }); plain.start();
  const shield = ch3({ party: [ST(12, { nodes: ['odd_accent'] })], enemyIds: ['t_pane2'], rng: calmRng }); shield.start();
  const oa = (m, t) => { const f = m.events.length; m.find('sticky').amp = 99; m.act('sticky', { cmd: 'riff', riff: 'odd_accent', target: t }); return m.events.slice(f).find((e) => e.type === 'damage' && !e.miss); };
  const o1 = oa(plain, 't_big'), o2 = oa(shield, 't_pane2');
  check(!!o1 && !!o2 && shield.find('t_pane2').cracks === 1, 'Odd Accent sets a crack');
  check(o2.amount > o1.amount * 1.2 * (CH3_ENEMIES.t_big.stats.def > CH3_ENEMIES.t_pane2.stats.def ? 1 : 0.7), `Odd Accent: half again against a shield (${o1.amount} plain, ${o2.amount} on glass)`);
});

group('ch3: SPLATTER, COATED and the four Syncs', (check) => {
  const B = (flags = {}, extra = {}) => { const m = ch3({ party: [seed('lucky', 12, extra.lucky || {}), seed('phoenix', 12, extra.phoenix || {}), seed('diego', 12, extra.diego || {}), ST(12, extra.sticky || {})], enemyIds: ['t_big', 't_fish'], rng: calmRng, flags }); m.start(); for (const id of ['lucky', 'phoenix', 'diego', 'sticky']) m.find(id).amp = 99; return m; };
  const dry = B();
  check(!dry.riffMenu('lucky').some((r) => r.id === 'splatter'), 'SPLATTER is not known before the curtain');
  check(!dry.syncMenu('lucky').some((s) => s.id === 'no_guitar_solo'), 'No Guitar Solo is not listed without Play Fast');
  const mr = dry.syncMenu('lucky').find((s) => s.id === 'math_rock');
  check(!!mr && mr.disabled && mr.reason === 'The slime has not met him yet', `Math Rock is listed, gray with Sticky's line (${mr && mr.reason})`);
  const le = dry.syncMenu('phoenix').find((s) => s.id === 'low_end_man');
  check(!!le && le.disabled && le.reason === 'The slime has not met him yet', `Low End, Man: gray with Diego's line (${le && le.reason})`);
  check(!dry.syncMenu('phoenix').some((s) => s.id === 'rhythm_section'), 'Rhythm Section needs Lock In and Odd Accent');

  const wet = B({ splatter: true }, { lucky: { nodes: ['play_fast'] }, phoenix: { nodes: ['lock_in'] }, sticky: { nodes: ['odd_accent'] } });
  const ngs = wet.syncMenu('lucky').find((s) => s.id === 'no_guitar_solo');
  check(!!ngs && ngs.disabled && ngs.reason === 'Diego is dry.', `after the curtain: "Diego is dry." (${ngs && ngs.reason})`);
  const sp = wet.riffMenu('lucky').find((r) => r.id === 'splatter');
  check(!!sp && !sp.disabled && sp.cost === 0, 'SPLATTER is free');
  let f = wet.events.length;
  wet.act('lucky', { cmd: 'riff', riff: 'splatter', target: 'diego' });
  check(hasStatus(wet.find('diego'), 'COATED') && !wet.find('lucky').acted, 'SPLATTER coats Diego and keeps the turn');
  check(!wet.events.slice(f).some((e) => e.type === 'damage'), 'and hurts nobody');
  const again = wet.riffMenu('lucky').find((r) => r.id === 'splatter');
  check(again.disabled, `once a round (${again.reason})`);
  const ngs2 = wet.syncMenu('lucky').find((s) => s.id === 'no_guitar_solo');
  check(!!ngs2 && !ngs2.disabled, `coated, Diego can Sync (${ngs2 && ngs2.reason})`);
  for (const id of ['lucky', 'diego']) wet.find(id).amp = wet.find(id).maxAmp;
  f = wet.events.length;
  wet.act('lucky', { cmd: 'sync', sync: 'no_guitar_solo' });
  const hits = wet.events.slice(f).filter((e) => e.type === 'damage' && !e.miss);
  check(new Set(hits.map((e) => e.target)).size === 2 && wet.find('diego').acted, `No Guitar Solo Necessary: every enemy (${hits.length} hits)`);
  check(wet.find('lucky').amp === wet.find('lucky').maxAmp - 6 && wet.find('diego').amp === wet.find('diego').maxAmp - 6, `6 AMP each (${wet.find('lucky').amp}, ${wet.find('diego').amp})`);

  // A coat lasts three rounds.
  const c3 = B({ splatter: true });
  c3.act('lucky', { cmd: 'riff', riff: 'splatter', target: 'sticky' });
  let rounds = 0;
  while (hasStatus(c3.find('sticky'), 'COATED') && rounds < 6) { c3.endRound(); c3.beginRound(); rounds++; }
  check(rounds === 3, `COATED: three rounds (${rounds})`);
  const allSlime = B({ splatter: true });
  allSlime.inflict(allSlime.find('diego'), 'COATED', 3); allSlime.inflict(allSlime.find('sticky'), 'COATED', 3);
  check(allSlime.riffMenu('lucky').find((r) => r.id === 'splatter').reason === 'Everyone is slime.', 'nobody dry: "Everyone is slime."');
  const sticker = B({ splatter: true }, { diego: { equip: { instrument: 'red_strat', sticker: 'sticker_slime' } } });
  check(sticker.isSlime(sticker.find('diego')), 'the WE ARE ALL SLIME sticker counts as coated');

  // Math Rock: a grid action, thirteen hits at POW 25 when every accent lands.
  const m = B({ splatter: true });
  m.inflict(m.find('sticky'), 'COATED', 3);
  f = m.events.length;
  m.act('lucky', { cmd: 'sync', sync: 'math_rock', taps: null });
  const mh = m.events.slice(f).filter((e) => e.type === 'damage' && !e.miss);
  check(mh.length === 13, `Math Rock, every accent: thirteen hits (${mh.length})`);
  const m2 = B({ splatter: true }); m2.inflict(m2.find('sticky'), 'COATED', 3);
  f = m2.events.length;
  m2.act('lucky', { cmd: 'sync', sync: 'math_rock', taps: [1, 0, 1, 0, 1] });
  check(m2.events.slice(f).filter((e) => e.type === 'damage' && !e.miss).length === 8, 'three accents (3, 3, 2): eight hits');
  const mg = ch3({ party: [seed('lucky', 12), ST(12, { status: ['COATED'] })], enemyIds: ['t_pane2'], rng: calmRng, flags: { splatter: true } }); mg.start();
  mg.find('lucky').amp = 99; mg.find('sticky').amp = 99;
  f = mg.events.length;
  mg.act('lucky', { cmd: 'sync', sync: 'math_rock' });
  check(!textsOf(mg, f).includes('The glass hums it back. It is rated for four-four.'), 'Math Rock is on his beat: no hum');

  // Rhythm Section and Low End, Man.
  const rs = B({ splatter: true }, { phoenix: { nodes: ['lock_in'] }, sticky: { nodes: ['odd_accent'], status: ['COATED'] } });
  rs.act('phoenix', { cmd: 'sync', sync: 'rhythm_section', target: 't_big' });
  check(['lucky', 'phoenix', 'diego', 'sticky'].every((id) => hasStatus(rs.find(id), 'TEMPO_UP')), 'Rhythm Section: the band gets TEMPO UP');
  const lo = B({ splatter: true }, { diego: { status: ['COATED'] } });
  lo.act('phoenix', { cmd: 'sync', sync: 'low_end_man' });
  check(['lucky', 'phoenix', 'diego', 'sticky'].every((id) => hasStatus(lo.find(id), 'HOLD_SPACE')) && ['t_big', 't_fish'].every((id) => hasStatus(lo.find(id), 'TEMPO_DOWN')), 'Low End, Man: half damage for the band, TEMPO DOWN for every enemy');
  const refused = B({ splatter: true });
  f = refused.events.length;
  check(refused.act('phoenix', { cmd: 'sync', sync: 'low_end_man' }) === false || !refused.events.slice(f).some((e) => e.type === 'sync'), 'a dry partner: the model refuses it too');
});

group('ch3: THE COLLAR, STUCK, the bench kit', (check) => {
  const col = ch3({ party: [seed('lucky', 12, { equip: { instrument: 'dewey_decimator', wear: 'black_turtleneck' } }), seed('phoenix', 12, { equip: { instrument: 'reference_bass', wear: 'black_turtleneck' } })], enemyIds: ['t_big'], rng: maxRng });
  col.start();
  const slap = col.riffMenu('lucky').find((r) => r.id === 'pseudopod_slap');
  check(slap && slap.disabled && slap.reason === 'It is under the collar.', `THE COLLAR: the SLIME branch is gray (${slap && slap.reason})`);
  check(!col.riffMenu('lucky').find((r) => r.id === 'power_chord').disabled, 'GUITAR is open');
  check(!col.riffMenu('phoenix').some((r) => r.disabled && r.reason === 'It is under the collar.'), 'Phoenix wears theirs with no lock');
  let f = col.events.length;
  for (let i = 0; i < 4; i++) { col.find('lucky').acted = false; col.act('lucky', { cmd: 'strum', target: 't_big' }); }
  const crits = col.events.slice(f).filter((e) => e.type === 'damage' && e.crit).length;
  check(crits > 0 && !hasStatus(col.find('t_big'), 'SLIMED'), `Lucky still crits (${crits}) and nothing is SLIMED`);
  // STUCK: SCHLUCK, Don't Hug Him, a lost turn with its line.
  const sk = ch3({ party: [ST(12, { nodes: ['dont_hug_him', 'glued_on'] })], enemyIds: ['t_fish'], rng: calmRng });
  sk.start();
  sk.inflict(sk.find('sticky'), 'DAZED', 1);
  check(!hasStatus(sk.find('sticky'), 'DAZED'), 'Glued Sticks: immune to DAZED');
  f = sk.events.length;
  sk.act('t_fish', { cmd: 'skill', skill: 'poke', target: ['sticky'] });
  check(hasStatus(sk.find('t_fish'), 'STUCK') && textsOf(sk, f).includes('Test Fish is stuck to Sticky.'), "Don't Hug Him: a PHYS hit on him leaves the enemy STUCK");
  const sch = ch3({ party: [ST(12)], enemyIds: ['t_fish'], rng: calmRng });
  sch.start(); sch.find('sticky').amp = 99;
  sch.act('sticky', { cmd: 'riff', riff: 'schluck', target: 't_fish' });
  check(hasStatus(sch.find('t_fish'), 'STUCK'), 'SCHLUCK: 50% STUCK (the calm roll lands it)');
  check(STATUS.STUCK.skipsTurn && STATUS.STUCK.skipLine === '{name} is stuck.', 'STUCK loses the next turn, with its line');
  // Croissant, Custodial Unit, Challah.
  const wk = ch3({ party: [ST(12, { nodes: ['croissant', 'custodial_unit'] }), seed('lucky', 12, { status: ['HECKLED', 'OUT_OF_TUNE'] }), seed('phoenix', 12)], enemyIds: ['t_fish'], rng: calmRng, inventory: [{ id: 'challah', qty: 1 }] });
  wk.start(); wk.find('sticky').amp = 99;
  wk.act('sticky', { cmd: 'riff', riff: 'custodial_unit', target: 'lucky' });
  check(!hasStatus(wk.find('lucky'), 'HECKLED') && !hasStatus(wk.find('lucky'), 'OUT_OF_TUNE'), 'Custodial Unit: every status off one ally');
  const ph = wk.find('phoenix'); ph.hp = 1; const lk = wk.find('lucky'); lk.hp = 1;
  wk.find('sticky').acted = false; wk.find('sticky').hp = 1;
  wk.act('sticky', { cmd: 'item', item: 'challah' });
  check([ph, lk, wk.find('sticky')].every((c) => c.hp === 1 + Math.floor(c.maxHp * 0.2)), 'Challah: everyone heals 20%');
  // WHACK: to the bottom of the SETLIST, DAZED.
  const wh = ch3({ party: [seed('lucky', 12)], enemyIds: ['t_fish', 't_big'], rng: calmRng, meter: 99, words: ['whack'] });
  wh.start();
  const order0 = [...wh.order];
  const lead = order0.find((u) => u !== 'lucky' && order0.indexOf(u) > order0.indexOf('lucky'));
  if (lead) {
    wh.act('lucky', { cmd: 'noise', word: 'whack', target: lead });
    check(wh.order[wh.order.length - 1] === lead && hasStatus(wh.find(lead), 'DAZED'), 'WHACK: the target goes to the bottom of the SETLIST, DAZED');
  } else check(false, 'WHACK test: an enemy after Lucky in the order');
  // The chef: off the menu, acts last, and BAJONKA reaches her.
  const ch = ch3({ party: [seed('lucky', 12)], enemyIds: ['t_fish', 't_chef'], rng: calmRng, flags: { bajonkaSummon: true, bajonkaTaught: true } });
  ch.start();
  check(!ch.targetable('enemy').some((e) => e.uid === 't_chef') && ch.order[ch.order.length - 1] === 't_chef', 'offMenu: not on the cursor; actsLast: last on the SETLIST');
  const bj = ch.targetsFor('lucky', 'bajonka');
  check(!!bj && (bj.targets || []).includes('t_chef'), 'BAJONKA reaches her');
  // Stage bars.
  ch.setStageBar('left', { label: 'SHIELD', value: 100, max: 100, color: 'white' });
  ch.setStageBar('left', { value: 140 });
  check(ch.stageBars.left.value === 100 && lastOf(ch, 'stageBar').bar.label === 'SHIELD', 'a stage bar keeps its label and stays in its range');
  ch.setStageBar('left', null);
  check(!ch.stageBars.left && lastOf(ch, 'stageBar').bar === null, 'and comes down');
});

function libState({ level = 10, inv = [{ id: 'coffee', qty: 2 }], money = 12, flags = {}, vars = {} } = {}) {
  const gs = new GameState({ characters, items, equipment, start }, null).newGame();
  for (const id of ['phoenix', 'diego', 'warner']) gs.party.add(id);
  for (const id of ['lucky', 'phoenix', 'diego']) { const mm = gs.party.get(id); mm.level = level; mm.xp = characters.xpTable[level - 1]; }
  gs.party.equip('lucky', 'beatup_guitar'); gs.party.equip('phoenix', 'beatup_bass'); gs.party.equip('phoenix', 'hoodie'); gs.party.equip('diego', 'red_strat');
  gs.party.get('lucky').nodes = ['long_leg']; gs.party.get('phoenix').nodes = ['tupperware']; gs.party.get('diego').nodes = ['raw_potato'];
  gs.party.healAll();
  gs.inventory.fromJSON(inv);
  gs.money = money; gs.meter = 0; gs.words = ['squelch'];
  Object.assign(gs.flags, { guitarSwing: true, bajonkaSummon: true }, flags);
  Object.assign(gs.vars, vars);
  return gs;
}
const LIB_SHH = { word: 'SHHHHHHHHH', decay: 2, counter: 'ch03_shushes' };
const DRAG = { id: 'DRAGGING', who: 'phoenix' };
const libBattle = (encounterId, { state = libState(), rng = makeRng(7), letters = 0, field = null, difficulty } = {}) =>
  buildBattle({ state, data, encounterId, rng, fieldStatus: field, difficulty, noise: { ...LIB_SHH, letters } });

/**
 * A careful Chapter 3 player: counts the letters (a riff only when it leaves the word short of ten, else STRUM, else
 * TUNE), heals under 40%, the timed riffs with the given timing. `dog`: Lucky stacks the strongest enemy she can.
 */
function libPolicy({ timing = 'on', dog = false, loud = false } = {}) {
  return (m, me) => {
    const foes = m.targetable('enemy');
    const lowest = foes.slice().sort((a, c) => a.hp - c.hp)[0];
    if (!lowest) return { cmd: 'tune' };
    const riff = (id) => m.riffMenu(me.uid).find((e) => e.id === id && !e.disabled);
    const z = m.noise;
    const room = z && !z.stage ? z.max - 1 - z.letters : 99;
    const fits = (a) => loud || m.loudness(me, a) <= room;
    const t = typeof timing === 'function' ? timing() : timing;
    if (dog && me.id === 'lucky') {
      const st = m.bajonkaState(me);
      const pick = foes.filter((e) => m.bajonkaFate(e).fate === 'stack').sort((a, c) => c.hp - a.hp)[0];
      if (st && st.ready && pick) return { cmd: 'bajonka', target: pick.uid };
    }
    const weakest = m.living('party').slice().sort((a, c) => a.hp / a.maxHp - c.hp / c.maxHp)[0];
    if (weakest && weakest.hp / weakest.maxHp < 0.4) {
      if (me.id === 'diego' && riff('positive_vibration')) return { cmd: 'riff', riff: 'positive_vibration', target: weakest.uid };
      const sync = m.syncMenu(me.uid).find((e) => e.id === 'shared_aura' && !e.disabled);
      if (sync && (weakest.id === 'lucky' || weakest.id === 'phoenix') && fits({ cmd: 'sync' })) return { cmd: 'sync', sync: 'shared_aura' };
    }
    const tries = [];
    if (me.id === 'lucky') tries.push(riff('guitar_swing') && { cmd: 'riff', riff: 'guitar_swing', target: lowest.uid, timing: t }, riff('power_chord') && me.amp >= 7 && { cmd: 'riff', riff: 'power_chord', target: lowest.uid });
    if (me.id === 'warner') tries.push(riff('crash') && { cmd: 'riff', riff: 'crash', target: lowest.uid, timing: t });
    if (me.id === 'phoenix') tries.push(riff('root_note') && me.amp >= 7 && { cmd: 'riff', riff: 'root_note', target: lowest.uid });
    if (me.id === 'diego') tries.push(riff('heavy') && me.amp >= 9 && { cmd: 'riff', riff: 'heavy', target: lowest.uid });
    for (const a of tries) if (a && fits(a)) return a;
    if (fits({ cmd: 'strum' })) return { cmd: 'strum', target: lowest.uid };
    return { cmd: 'tune' };
  };
}

// ---------------------------------------------------------------------------------------------
group('ch3: the Library enemies', (check) => {
  // Silverfish: Nibble eats AMP; Skitter only while three are alive.
  const f = libBattle('ch03_silverfish', { rng: makeRng(3) });
  f.start();
  const [f1, f2, f3] = f.enemies();
  const lucky = f.find('lucky');
  const amp0 = lucky.amp;
  let from = f.events.length;
  f.act(f1.uid, { cmd: 'skill', skill: 'nibble', target: ['lucky'] });
  check(lucky.amp === amp0 - 2 && textsOf(f, from).includes('It eats the corner of a chord chart.'), `Nibble: the target loses 2 AMP (${amp0} -> ${lucky.amp})`);
  const rows = (m, c) => decide(m, c);
  let skitters = 0;
  for (let i = 0; i < 40; i++) { const d = rows(f, f2); if (d.skill === 'skitter') skitters++; }
  check(skitters > 0, `three alive: Skitter is on the table (${skitters} of 40)`);
  f.damage(f3, 9999, { by: 'lucky' });
  skitters = 0;
  for (let i = 0; i < 40; i++) { const d = rows(f, f2); if (d.skill === 'skitter') skitters++; }
  check(skitters === 0, `two alive: never Skitter (${skitters})`);

  // Late Fee: Fine takes $1 and holds it; the money comes back when it falls. Compound raises its ATK every round.
  const l = libBattle('ch03_late_fees', { rng: calmRng });
  l.start();
  const [fee, fee2] = l.enemies();
  l.act(fee.uid, { cmd: 'skill', skill: 'fine', target: ['phoenix'] });
  check(l.moneyTaken === 1 && fee.held === 1, `Fine takes $1 and the Late Fee is holding it (${l.moneyTaken}, held ${fee.held})`);
  from = l.events.length;
  l.damage(fee, 9999, { by: 'lucky' });
  check(l.moneyTaken === 0 && textsOf(l, from).includes('It was holding it.'), 'it falls and the dollar comes back: "It was holding it."');
  const atk0 = l.eff(fee2).atk;
  from = l.events.length;
  l.endRound(); l.endRound();
  check(l.eff(fee2).atk > atk0 && textsOf(l, from).filter((x) => x === 'Ten cents a day. The fees compound.').length === 1, `Compound: ATK ${atk0} -> ${l.eff(fee2).atk}, and the line once`);
  l.act(fee2.uid, { cmd: 'skill', skill: 'final_notice', target: ['diego'] });
  check(fee2.lock && fee2.lock.target === 'diego' && textsOf(l).includes('FINAL NOTICE. It is addressed to Diego.'), 'Final Notice locks on and names its member');

  // The Card Catalog calls Silverfish, two at most, and is misfiled every fourth round.
  const c = libBattle('ch03_card_catalog', { rng: calmRng });
  c.start();
  const cat = c.enemies()[0];
  for (let i = 0; i < 4; i++) c.act(cat.uid, { cmd: 'skill', skill: 'see_also', target: [cat.uid] });
  const called = c.living('enemy').filter((e) => e.id === 'silverfish');
  check(called.length === 2 && textsOf(c).includes('A drawer opens. SEE ALSO:') && textsOf(c).includes('Nothing answers.'), `See Also: two Silverfish at most (${called.length})`);
  check(c.bajonkaFate(called[0]).fate === 'stack' && c.bajonkaFate(cat).fate === 'serve', 'a Silverfish it called can be stacked; the Catalog is served');
  for (let n = 1; n <= 4; n++) { c.round = n; c.hook('onRound', n); }
  check(hasStatus(cat, 'DAZED') && textsOf(c).includes('The Card Catalog is misfiled. It is looking for itself.'), 'every fourth round it is misfiled: DAZED');

  // The Heirloom Tomato: Bruise twice at most; Heritage; TALK pays no money and sets its flag.
  const t = libBattle('ch03_tomato', { rng: calmRng, state: libState({ flags: { talkUnlocked: true } }) });
  t.start();
  const tom = t.enemies()[0];
  const a0 = t.eff(tom).atk;
  for (let i = 0; i < 3; i++) { t.act('warner', { cmd: 'strum', target: tom.uid }); t.find('warner').acted = false; }
  check(tom.bruises === 2 && t.eff(tom).atk === Math.floor(a0 * 1.2) && textsOf(t).filter((x) => x === 'It bruises. It resents it.').length === 2, `Bruise: ATK ${a0} -> ${t.eff(tom).atk}, twice at most`);
  t.act(tom.uid, { cmd: 'skill', skill: 'heritage', target: [tom.uid] });
  check(hasStatus(tom, 'HERITAGE') && textsOf(t).includes('The Heirloom Tomato remembers where it came from.'), 'Heritage: its ATK is up');
  check(t.talkState(tom).says === 'I am an heirloom. I have papers.', 'it can be talked to once Diego has TALK');
  t.act('diego', { cmd: 'talk', target: tom.uid, handle: 'admire' });
  t.find('diego').acted = false;
  t.act('diego', { cmd: 'talk', target: tom.uid, handle: 'relate' });
  check(t.result === 'win' && t.rewards.xp === 20 && t.rewards.money === 0 && t.flags.ch03_tomatoTalked === true, `talked down: 20 XP, no money, the flag (${t.rewards && t.rewards.money})`);
  const beat = libBattle('ch03_tomato', { rng: calmRng });
  beat.start();
  beat.damage(beat.enemies()[0], 9999, { by: 'lucky' });
  check(beat.result === 'win' && beat.rewards.xp === 20 && beat.rewards.money === 6, `beaten: 20 XP and $6 (${beat.rewards.money})`);

  // BAJONKA's lines on the real records.
  const q = libBattle('ch03_cart_and_fish', { rng: calmRng });
  q.start();
  const cart = q.enemies().find((e) => e.id === 'squeaky_cart');
  from = q.events.length;
  q.act('lucky', { cmd: 'bajonka', target: cart.uid });
  const ev = lastOf(q, 'bajonka', from);
  check(ev && ev.fate === 'stack' && textsOf(q, from).includes('The cart is on its side. All four wheels are quiet.'), 'the cart is stacked with its own line');
  const fish = libBattle('ch03_silverfish', { rng: calmRng });
  fish.start();
  from = fish.events.length;
  fish.act('lucky', { cmd: 'bajonka', target: fish.enemies()[0].uid });
  check(lastOf(fish, 'bajonka', from).question === null, 'a Silverfish has no voice: the "?"');
  check(enemies.reading_room.dogSmall === true && enemies.reading_room.dog === '(Is that a dog?)' && enemies.heirloom_tomato.dog === 'Is that a dog? Does it have papers?', 'the room asks in small type; the tomato asks for papers');
});

// ---------------------------------------------------------------------------------------------
group('script: ch03_quiet_please', (check) => {
  const m = libBattle('ch03_quiet_please', { rng: makeRng(4) });
  m.start();
  check(textsOf(m)[0] === 'The cart has one bad wheel. It is the loudest thing in the building. It knows.', 'it opens on the cart');
  check(!m.commands('lucky').some((e) => e.id === 'bajonka'), 'no BAJONKA legend: this fight teaches one thing');
  check(m.commands('lucky').find((e) => e.id === 'bail').reason === 'It has the aisle.', 'BAIL is gray: "It has the aisle."');
  run(m, libPolicy({ loud: true }), { maxRounds: 20 });
  const texts = textsOf(m);
  const squeak = m.log.find((e) => m.find(e.who) && m.find(e.who).id === 'squeaky_cart');
  check(squeak && squeak.action.skill === 'squeak' && texts.includes('The cart squeaks. That one is on the cart. It counts anyway.'), "the cart's first turn is a Squeak");
  const toasts = m.events.filter((e) => e.type === 'toast').map((e) => e.text);
  check(toasts.includes('Ten letters is a Shush. Count them.') && toasts.includes('Two letters left. The end of a round puts two out.'), 'the toasts at four and at eight');
  check(saysOf(m).includes('phoenix: My brain thinks she is standing up.'), 'Phoenix at eight');
  check(m.noise.shushes >= 1 && toasts.includes('SHUSHED. RIFF and NOISE are closed until the end of the next round. The cart lost a turn too.') && m.flags.shhTaught === true, 'the first Shush is taught, and shhTaught is set');
  check(m.result === 'win' && m.rewards.xp === 50 && m.rewards.money === 7, `50 XP and $7 (${m.rewards && m.rewards.xp})`);
});

// ---------------------------------------------------------------------------------------------
group('script: ch03_tantrum (THE SET)', (check) => {
  const play = ({ timing = 'on', seed = 11, dog = false, policy = null, bank = 0 } = {}) => {
    const st = libState({ level: 11, vars: { crowdBank: bank, [fieldSheetVar('lucky')]: 'lucky_rage' } });
    const m = libBattle('ch03_tantrum', { state: st, rng: makeRng(seed), field: DRAG });
    run(m, policy || libPolicy({ timing, dog }), { maxRounds: 8 });
    return { m, st };
  };
  const { m, st } = play();
  const texts = textsOf(m);
  check(m.result === 'win' && m.round === 4, `four rounds, then the finale (round ${m.round})`);
  check(m.find('lucky').mood === 'rage', 'Lucky plays it magenta');
  check(m.commands('lucky').find((e) => e.id === 'tune').reason === 'Lucky will not stop to tune.' && m.commands('lucky').find((e) => e.id === 'item').disabled, 'TUNE and ITEM are gray for Lucky');
  check(m.surcharge.lucky === 3, `every riff costs Lucky one more AMP a round, +3 by round 4 (${m.surcharge.lucky})`);
  check(texts.includes('Diego steps on the fuzz. It covers everything. It covers the notes.') && hasStatus(m.find('diego'), 'OUT_OF_TUNE') && m.noBandBonus === true, 'the fuzz: OUT OF TUNE for good, no Nice Phrasing bonus');
  check(m.cure(m.find('diego'), 'OUT_OF_TUNE') === false || hasStatus(m.find('diego'), 'OUT_OF_TUNE'), 'nothing cures it');
  check(texts.includes('Diego is looking east.') && m.events.some((e) => e.type === 'skip' && e.reason === 'EAST'), 'every third turn of his is lost');
  check(hasStatus(m.find('phoenix'), 'DRAGGING'), 'Phoenix drags, as on the field');
  check(texts.includes('The lamp says one thing. Warner says another. Warner is the one holding sticks.') && m.drummerDrift === 180, `round 2: the lamp, and the crash ${m.drummerDrift} ms off by round 4`);
  check(m.events.some((e) => e.type === 'word' && e.word === 'krraaanng') && m.events.some((e) => e.type === 'shush' && e.long === true) && m.events.some((e) => e.type === 'music' && e.id === null), 'the finale: KRRAAANNNG, the music stops, the long SHHHHHHHHHHH');
  check(m.events.some((e) => e.type === 'noise' && e.all === true && e.letters === 10) && m.noise.letters === 0, 'all ten letters light at once on the slip, and the room\'s own word never moved');
  check(m.rewards.xp === 20 && m.rewards.money === 0, '20 XP, $0');
  const notes = st.vars.alibiNotes;
  check(notes >= 1 && notes <= 13 && m.events.some((e) => e.type === 'stage' && e.fx === 'note'), `Alibi writes (${notes} notes)`);
  check(st.vars.crowdBank >= 20 && st.vars.crowdBank <= 40, `the crowd bank gains 20 to 40 (${st.vars.crowdBank})`);
  const off = play({ timing: 'off' });
  check(off.st.vars.crowdBank === 20 && off.st.vars.alibiNotes > notes, `off the crash: 20, and more notes (${off.st.vars.alibiNotes})`);
  const cap = play({ bank: 100 });
  cap.m.onBeatCount = 99;
  check(cap.st.vars.crowdBank <= 140, `the ceiling is 40 (${cap.st.vars.crowdBank})`);
  // The room cannot fall before the finale; a wipe stands everyone back up.
  const hard = libBattle('ch03_tantrum', { state: libState({ level: 11 }), field: DRAG });
  hard.start();
  hard.damage(hard.enemies()[0], 9999, { by: 'lucky' });
  check(hard.result === null && hard.enemies()[0].hp === 1, 'the Reading Room holds at 1 HP');
  for (const c of hard.party()) if (!c.ko) hard.damage(c, 9999, { by: 'reading_room' });
  check(hard.result === null && hard.living('party').length === 4 && textsOf(hard).includes('The room waits. Everybody gets back up.'), 'a wipe stands everyone back up');
  // BAJONKA is open, and wasted: the room is served, and Alibi saw it.
  const dg = libBattle('ch03_tantrum', { state: libState({ level: 11 }), field: DRAG });
  dg.start();
  const before = dg.vars.alibiNotes;
  dg.act('lucky', { cmd: 'bajonka', target: dg.enemies()[0].uid });
  check(hasStatus(dg.enemies()[0], 'READING') && textsOf(dg).includes('The Reading Room has been served. It was reading anyway.') && textsOf(dg).includes('Alibi watches the lights come back on. He writes something down.') && dg.vars.alibiNotes === before + 1, 'BAJONKA: served, READING, and one more note');
  // Lucky out of AMP takes the round's note first; the call still gets its own line.
  const dry = libBattle('ch03_tantrum', { state: libState({ level: 11 }), field: DRAG });
  dry.find('lucky').amp = 0;
  dry.start();
  const dryNotes = dry.vars.alibiNotes;
  dry.act('lucky', { cmd: 'bajonka', target: dry.enemies()[0].uid });
  check(textsOf(dry).includes('Lucky has nothing left but volume.') && textsOf(dry).includes('Alibi watches the lights come back on. He writes something down.') && dry.vars.alibiNotes === dryNotes + 1, `BAJONKA after the round's note: its line still shows (${textsOf(dry).filter((t) => /Alibi|volume/.test(t)).join(' / ')})`);
  check(encounters.ch03_tantrum.noise === 'stage' && encounters.ch03_tantrum.countIn === 'lucky' && encounters.ch03_tantrum.musicContinue === true && encounters.ch03_tantrum.noLose === true, 'the slip over the word, Lucky counts it in, the song runs on');
  check(encounters.ch03_tantrum.watchers.some((w) => w.id === 'alibi'), 'Alibi watches from the back of the audience');
});

// ---------------------------------------------------------------------------------------------
group('script: ch03_great_tuber', (check) => {
  const open = ({ seed = 3, level = 11, difficulty } = {}) => {
    const m = libBattle('ch03_great_tuber', { state: libState({ level, flags: { talkUnlocked: true } }), rng: makeRng(seed), letters: 0, difficulty });
    m.start();
    return m;
  };
  const turn = (m) => { for (;;) { const t = m.advance(); if (!t) return null; if (t.prompt) { t.prompt.resolve(0); continue; } if (t.needsInput) return t; m.act(t.actor.uid, m.decide(t.actor)); } };
  const m = open();
  const tub = m.enemies()[0];
  check(m.party().length === 1 && m.party()[0].id === 'diego', "Diego alone: it is his fight");
  check(encounters.ch03_great_tuber.noiseStart === 8, 'the word opens with eight letters lit');
  let t = turn(m);
  check(t && t.actor.id === 'diego' && m.round === 1 && tub.bar.value === 115 && tub.form === 'medium' && m.noise.letters === 9, `before his first window, a STRUM out of habit: 115, it grows, the ninth letter (${tub.bar.value}, ${tub.form}, ${m.noise.letters})`);
  check(saysOf(m).includes('diego: Whoa. Sorry. It internalizes everything, man.') && m.events.some((e) => e.type === 'toast' && e.text === 'Hitting it makes it bigger. TALK.'), 'and he says so');
  check(!m.commands('diego').some((e) => e.id === 'bail') && !m.commands('diego').some((e) => e.id === 'bajonka'), 'no BAIL, no BAJONKA');
  // A fit lowers it, a miss raises it; the next turn it listens instead of spiraling.
  m.act('diego', { cmd: 'talk', target: tub.uid, handle: 'agree' });
  check(tub.bar.value === 90, `AGREE fits SLIME: 115 -> ${tub.bar.value}`);
  t = turn(m);
  check(textsOf(m).includes('It is listening.') && tub.bar.value === 90, 'its turn: it was talked to, so it listens');
  m.act('diego', { cmd: 'talk', target: tub.uid, handle: 'fix' });
  check(tub.bar.value === 100 && textsOf(m).length > 0, `a miss: +10 (${tub.bar.value})`);
  // Left alone, it talks itself back up.
  const s = open({ seed: 5 });
  const st2 = s.enemies()[0];
  turn(s);
  s.act('diego', { cmd: 'talk', target: st2.uid, handle: 'agree' });
  turn(s);
  s.act('diego', { cmd: 'tune' });
  turn(s);
  check(textsOf(s).includes('It talks itself back up.') && st2.bar.value === 100, `nothing reached it: Spiral, +10 (${st2.bar.value})`);
  // Hold Space holds the bar, Positive Vibration takes 10, a raw potato 20.
  const k = open({ seed: 6 });
  const kt = k.enemies()[0];
  turn(k);
  k.act('diego', { cmd: 'riff', riff: 'hold_space', target: kt.uid });
  check(kt.bar.held === 2 && textsOf(k).includes('It has room to feel things now. It stops climbing.'), 'Hold Space: it cannot rise for two rounds');
  check(k.changeBar(kt, 15) === 0, 'a held bar does not rise');
  turn(k);
  k.act('diego', { cmd: 'riff', riff: 'positive_vibration', target: kt.uid });
  check(kt.bar.value === 105, `Positive Vibration: -10 (${kt.bar.value})`);
  turn(k);
  k.act('diego', { cmd: 'riff', riff: 'raw_potato', target: 'diego' });
  check(kt.bar.value === 85 && textsOf(k).includes('Diego eats a raw potato in front of the Great Tuber. It has never felt so chosen.'), `a raw potato: -20 (${kt.bar.value})`);
  // A Shush raises it.
  const sh = open({ seed: 7 });
  turn(sh);
  sh.act('diego', { cmd: 'strum', target: sh.enemies()[0].uid });
  check(sh.noise.shushes === 1 && textsOf(sh).includes('It thinks she means it.') && sh.enemies()[0].form === 'large' && sh.enemies()[0].bar.value === 145, `one more STRUM is the tenth letter: a hit and a Shush, 115 + 15 + 15 (${sh.enemies()[0].bar.value})`);
  check(sh.commands('diego').find((e) => e.id === 'talk').disabled === false, 'SHUSHED leaves TALK open');
  // VERSATILE at 40 or less finishes it. Never hitting it is flawless.
  const w = open({ seed: 8 });
  const wt = w.enemies()[0];
  turn(w);
  w.changeBar(wt, -80);
  check(w.talkMenu('diego', wt.uid)[0].id === 'versatile', 'at 40 or less VERSATILE heads the list');
  w.act('diego', { cmd: 'talk', target: wt.uid, handle: 'versatile' });
  const ws = saysOf(w);
  check(w.result === 'win' && ws.includes('diego: You can be mashed! You can be fried! You are versatile!') && ws.includes('diego: Stop letting the Vanguard dictate your culinary self-worth!'), 'VERSATILE wins it, the whole line');
  check(w.flags.ch03_tuberFlawless === true && w.rewards.xp === 85 && w.rewards.money === 0, 'only the scripted hit: flawless; 85 XP, $0');
  // Hitting it loses it.
  const h = open({ seed: 9 });
  run(h, (mm, me) => ({ cmd: 'strum', target: mm.enemies()[0].uid }), { maxRounds: 20 });
  check(h.result === 'lose' && textsOf(h).includes('The Great Tuber spirals. It fills Young Adult.') && !h.flags.ch03_tuberFlawless, `a player who keeps hitting it loses (round ${h.round})`);
  // Chatter: above 100 it costs Diego a little at the end of every round.
  const ch = open({ seed: 10 });
  turn(ch);
  const hp0 = ch.find('diego').hp;
  ch.act('diego', { cmd: 'tune' });
  turn(ch);
  check(ch.find('diego').hp < hp0 && textsOf(ch).includes('Thirteen voices. All of them are worried.'), `Chatter (${hp0} -> ${ch.find('diego').hp})`);
});

// ---------------------------------------------------------------------------------------------
// Chapter 3, part two: the mansion. A band of four at level 12: Lucky, Phoenix and Diego in turtlenecks (Lucky's
// comes off at the curtain, before the Dome), Sticky at Lucky's level with his jammies unspent.
function manState({ level = 12, dome = false, ch2gear = false, inv = [{ id: 'coffee', qty: 2 }], flags = {} } = {}) {
  const gs = new GameState({ characters, items, equipment, start }, null).newGame();
  for (const id of ['phoenix', 'diego', 'sticky']) gs.party.add(id);
  for (const id of ['lucky', 'phoenix', 'diego']) { const mm = gs.party.get(id); mm.level = level; mm.xp = characters.xpTable[level - 1]; }
  gs.party.equip('lucky', 'beatup_guitar'); gs.party.equip('phoenix', 'beatup_bass');
  gs.party.equip('diego', ch2gear ? 'red_strat' : 'red_strat_tinkered');
  if (ch2gear) gs.party.equip('phoenix', 'hoodie');
  for (const id of dome ? ['phoenix', 'diego'] : ['lucky', 'phoenix', 'diego']) gs.party.equip(id, 'black_turtleneck');
  gs.party.get('lucky').nodes = ['long_leg']; gs.party.get('phoenix').nodes = ['tupperware']; gs.party.get('diego').nodes = ['raw_potato'];
  gs.party.healAll();
  gs.inventory.fromJSON(inv);
  gs.money = 0; gs.meter = 0; gs.words = ['squelch'];
  Object.assign(gs.flags, { guitarSwing: true, bajonkaSummon: true, talkUnlocked: true }, dome ? { splatter: true } : {}, flags);
  return gs;
}
const manBattle = (encounterId, { state = manState(), rng = makeRng(7), difficulty } = {}) => buildBattle({ state, data, encounterId, rng, difficulty });
const toastsOf = (m, from = 0) => m.events.slice(from).filter((e) => e.type === 'toast').map((e) => e.text);
const ofType = (m, type, from = 0) => m.events.slice(from).filter((e) => e.type === type);
/**
 * Advance the fight, playing the band with `policy` (TUNE by default), until `stop(m, turn)` or the end. The turn it
 * stops on is held: the next call starts there, unless the test has played it by hand in between.
 */
function playUntil(m, stop, policy = () => ({ cmd: 'tune' }), guard = 600) {
  if (m.round === 0) m.start();
  while (!m.ended && guard-- > 0) {
    const held = m.heldTurn && m.heldTurn.actor && !m.heldTurn.actor.acted && m.isAlive(m.heldTurn.actor) ? m.heldTurn : null;
    m.heldTurn = null;
    const t = held || m.advance();
    if (!t) return null;
    if (t.prompt) { t.prompt.resolve(0); continue; }
    if (stop(m, t)) { m.heldTurn = t; return t; }
    const a = t.needsInput ? policy(m, t.actor) : m.decide(t.actor);
    if (!m.act(t.actor.uid, a)) m.act(t.actor.uid, { cmd: 'tune' });
  }
  return null;
}
const toRound = (m, n, policy) => playUntil(m, (mm) => mm.round >= n, policy);
const TURTLE = 'Not here. Not in the turtleneck.';

group('ch3: the mansion fights', (check) => {
  // THE SPILL: Sticky plays first in round 1 whatever the roll says, and his first bar is read back by its accents.
  for (const [taps, line] of [[null, FIRST_BAR[5]], [[1, 1, 0, 1, 0], FIRST_BAR[3]], [[1, 0, 0, 0, 0], FIRST_BAR[1]]]) {
    for (const sd of [3, 11, 29]) {
      const s = manBattle('ch03_spill', { rng: makeRng(sd) });
      s.start();
      const t = s.advance();
      check(t && t.actor.id === 'sticky' && s.order[0] === 'sticky', `the spill, seed ${sd}: Sticky is first on the SETLIST in round 1`);
      const from = s.events.length;
      s.act('sticky', { cmd: 'riff', riff: 'thirteen_eight', target: s.enemies()[0].uid, taps });
      check(textsOf(s, from).includes(line) && toastsOf(s, from).includes('Every accent is a hit. The first one is free.'), `his first bar, ${taps ? taps.filter(Boolean).length : 5} accents: "${line}"`);
    }
  }
  const sp = manBattle('ch03_spill');
  sp.start();
  check(textsOf(sp).includes('Three floor units. One stain. They form a line.') && toastsOf(sp)[0].startsWith("Sticky's THIRTEEN-EIGHT."), 'the spill opens on its line and the grid toast');
  const bail = sp.commands('lucky').find((c) => c.id === 'bail');
  check(bail.disabled && bail.reason === 'The oil is yours.', 'BAIL is gray: "The oil is yours."');
  check(sp.commands('lucky').some((c) => c.id === 'bajonka' && !c.disabled), 'BAJONKA is open in the spill');
  check(encounters.ch03_spill.rewardLine === 'Nobody here carries cash.' && encounters.ch03_spill.fixedMoney === 0 && encounters.ch03_spill.fixedXp === 40, 'the spill pays 40 XP, $0: "Nobody here carries cash."');
  toRound(sp, 2);
  check(toastsOf(sp).includes('Lucky is in a collar. SLIME is closed. The guitar is not.'), 'round 2: the collar toast');
  const sw = manBattle('ch03_spill');
  playUntil(sw, (mm, t) => t.actor.id === 'lucky');
  let from = sw.events.length;
  sw.act('lucky', { cmd: 'riff', riff: 'guitar_swing', target: sw.targetable('enemy')[0].uid, timing: 'on' });
  check(toastsOf(sw, from).includes("The crash is step one now. Swing on Sticky's CLANG."), 'the first GUITAR SWING: the crash is step one now');

  // Floor Units: Follow the Line only while two stand; alone and below a quarter, Return to Dock takes it off.
  const fu = manBattle('ch03_spill', { rng: makeRng(5) });
  fu.start();
  const [u1, u2, u3] = fu.enemies();
  let lines = 0;
  for (let i = 0; i < 60; i++) if (decide(fu, u1).skill === 'follow_the_line') lines++;
  check(lines > 0, `two or more standing: Follow the Line is on the table (${lines} of 60)`);
  fu.damage(u2, 9999, { by: 'lucky' });
  lines = 0;
  for (let i = 0; i < 60; i++) if (decide(fu, u1).skill === 'follow_the_line') lines++;
  check(lines > 0, `two standing still lines up (${lines} of 60)`);
  fu.damage(u3, 9999, { by: 'lucky' });
  lines = 0;
  let docks = 0;
  for (let i = 0; i < 60; i++) { const d = decide(fu, u1); if (d.skill === 'follow_the_line') lines++; if (d.skill === 'return_to_dock') docks++; }
  check(lines === 0 && docks === 0, `alone and healthy: no line, no dock (${lines}, ${docks})`);
  u1.hp = Math.floor(u1.maxHp / 5);
  for (let i = 0; i < 60; i++) if (decide(fu, u1).skill === 'return_to_dock') docks++;
  check(docks > 40, `alone and below a quarter: Return to Dock (${docks} of 60)`);
  from = fu.events.length;
  fu.act(u1.uid, { cmd: 'skill', skill: 'return_to_dock', target: [u1.uid] });
  check(u1.fled && fu.result === 'win' && textsOf(fu, from).join('|') === 'The Floor Unit returns to its dock. It does not have a dock here.', `it leaves, the move says so once, and the fight is won (${textsOf(fu, from).join('|')})`);

  // The Sommelier Drone: Pairing (PAIRED, ATK +25%) and Pour go to somebody in the line, never to furniture.
  const pr = manBattle('ch03_pairing', { rng: makeRng(4) });
  pr.start();
  const drone = pr.enemies().find((e) => e.id === 'sommelier_drone');
  const unit = pr.enemies().find((e) => e.id === 'floor_unit');
  const atk0 = pr.eff(unit).atk;
  pr.act(drone.uid, { cmd: 'skill', skill: 'pairing', target: [unit.uid] });
  check(hasStatus(unit, 'PAIRED') && pr.eff(unit).atk > atk0, `Pairing: PAIRED, ATK ${atk0} -> ${pr.eff(unit).atk}`);
  unit.hp = 50;
  pr.act(drone.uid, { cmd: 'skill', skill: 'pour', target: [unit.uid] });
  check(unit.hp === 50 + Math.floor(unit.maxHp / 4), `Pour heals an ally a quarter (${unit.hp})`);

  // The Smart Pane: the first hit it hums back says what Sticky's accents are for, once.
  const pn = manBattle('ch03_pane', { rng: calmRng });
  pn.start();
  const pane = pn.enemies().find((e) => e.id === 'smart_pane');
  from = pn.events.length;
  pn.act('lucky', { cmd: 'strum', target: pane.uid });
  pn.act('phoenix', { cmd: 'strum', target: pane.uid });
  const paneToast = "The pane is rated for four-four. Sticky's accents crack it. Then everyone else can hit it.";
  check(toastsOf(pn, from).filter((x) => x === paneToast).length === 1, 'the pane hums, and the toast says what cracks are for, once');
  check(pn.bajonkaFate(pane).gray && pn.bajonkaFate(pn.enemies().find((e) => e.id === 'floor_unit')).fate === 'stack', 'the pane is a fixture; the Floor Unit beside it can be stacked');

  // The Ice Sculpture: melting every round, never below 1; below a quarter it leans, then Calve hits everyone.
  const ic = manBattle('ch03_ice', { rng: calmRng });
  ic.start();
  const ice = ic.enemies()[0];
  check(hasStatus(ice, 'MELTING') && ice.armored, 'the ice is ARMORED and MELTING from the start');
  const hp0 = ice.hp;
  ic.endRound();
  check(ice.hp === hp0 - Math.floor(ice.maxHp * 0.05), `it melts 5% a round (${hp0} -> ${ice.hp})`);
  from = ic.events.length;
  ic.hook('onTurnStart', ice);
  check(!ice.acted && !ic.party().some((p) => hasStatus(p, 'TARGETED')), 'above a quarter: an ordinary turn');
  ice.hp = Math.floor(ice.maxHp / 5);
  ic.hook('onTurnStart', ice);
  check(ice.acted && ic.party().every((p) => hasStatus(p, 'TARGETED')) && textsOf(ic, from).includes('The Ice Sculpture leans over the band. Something big is about to come off it.'), 'below a quarter: it leans, and everyone is TARGETED');
  ice.acted = false;
  const hps = ic.party().map((p) => p.hp);
  from = ic.events.length;
  ic.hook('onTurnStart', ice);
  check(textsOf(ic, from).includes('The Ice Sculpture calves. Half of Laserstein comes down on the band.') && ic.party().every((p, i) => p.hp < hps[i]) && !ic.party().some((p) => hasStatus(p, 'TARGETED')), 'its next turn: Calve on all, and the marks come off');
  ice.acted = false;
  ic.hook('onTurnStart', ice);
  check(!ice.acted, 'then one ordinary turn before it leans again');
  check(encounters.ch03_ice.rewardLine === 'A puddle with a jawline.' && ic.bajonkaFate(ice).fate === 'serve', 'it leaves a puddle with a jawline, and BAJONKA serves it');

  // The Thought Leader: Pivot swaps weak and resist; Circle Back plays the last move again at half.
  const tl = manBattle('ch03_thought_leader', { rng: calmRng });
  tl.start();
  const man = tl.enemies()[0];
  from = tl.events.length;
  tl.act(man.uid, { cmd: 'skill', skill: 'pivot', target: [man.uid] });
  check(man.weak.join() === 'NOISE' && man.resist.join() === 'LOW' && textsOf(tl, from).includes('NOISE gets through now. LOW does not.'), `Pivot swaps what hurts him (${textsOf(tl, from).join('|')})`);
  tl.act(man.uid, { cmd: 'skill', skill: 'circle_back', target: [man.uid] });
  check(man.weak.join() === 'LOW', 'Circle Back after a pivot pivots back');
  tl.act(man.uid, { cmd: 'skill', skill: 'keynote' });
  const full = ofType(tl, 'damage').filter((e) => e.by === man.uid).map((e) => e.amount);
  from = tl.events.length;
  tl.act(man.uid, { cmd: 'skill', skill: 'circle_back', target: [man.uid] });
  const half = ofType(tl, 'damage', from).filter((e) => e.by === man.uid).map((e) => e.amount);
  check(half.length === 4 && half.every((d, i) => d < full[full.length - 4 + i]), `Circle Back after the keynote: the keynote again, smaller (${full.slice(-4).join(',')} -> ${half.join(',')})`);
  const sincere = manState(); sincere.party.get('diego').nodes = ['raw_potato', 'sincerity'];
  const tk = manBattle('ch03_thought_leader', { rng: calmRng, state: sincere });
  tk.start();
  const plain = manBattle('ch03_thought_leader');
  plain.start();
  check(tk.talkReason(tk.find('diego'), tk.enemies()[0]) === null && plain.talkReason(plain.find('diego'), plain.enemies()[0]) === 'People are harder, man.', 'he is a person: TALK needs Sincerity');
  const leader = tk.enemies()[0];
  for (let i = 0; i < 6 && !tk.ended; i++) tk.act('diego', { cmd: 'talk', target: leader.uid, handle: tk.talkState(leader).handles.find((h) => h.fit).id });
  check(tk.result === 'win' && tk.flags.ch03_leaderTalked && tk.rewards.drops.filter((d) => d === 'green_drink').length === 3 && textsOf(tk).includes('He shows Diego slide two. It is a picture of a lake. He goes home.'), `talked down: slide two, the flag, three Green Drinks (${tk.rewards && tk.rewards.drops.join(',')})`);
  const tb = manBattle('ch03_thought_leader', { rng: calmRng });
  tb.start();
  tb.damage(tb.enemies()[0], 9999, { by: 'lucky' });
  check(tb.result === 'win' && tb.rewards.drops.filter((d) => d === 'green_drink').length === 2, 'beaten: two Green Drinks');

  // SMALL PLATES: everything that makes a sound is gray, nothing can be hurt, and each canapé is talked off the tray.
  const sm = manBattle('ch03_small_plates', { rng: calmRng });
  sm.start();
  check(!sm.find('sticky') && sm.party().length === 3, 'Sticky is with the amp: three on stage');
  const cmds = Object.fromEntries(sm.commands('lucky').map((c) => [c.id, c]));
  check(cmds.strum.disabled && cmds.strum.reason === TURTLE && cmds.noise.disabled && cmds.noise.reason === TURTLE, 'STRUM and NOISE are gray: "Not here. Not in the turtleneck."');
  check(cmds.bajonka && cmds.bajonka.disabled && cmds.bajonka.reason === 'She found the green room. She is keeping it found.', 'BAJONKA is gray: she found the green room');
  check(!cmds.tune.disabled && !cmds.item.disabled, 'TUNE and ITEM are open');
  const lr = Object.fromEntries(sm.riffMenu('lucky').map((r) => [r.id, r]));
  check(lr.power_chord.disabled && lr.power_chord.reason === TURTLE && lr.guitar_swing.disabled, 'a riff with a frequency is gray');
  const dr = Object.fromEntries(sm.riffMenu('diego').map((r) => [r.id, r]));
  check(!dr.positive_vibration.disabled && !dr.hold_space.disabled && dr.heavy.disabled, 'Diego can hold space and heal; Heavy is gray');
  check(sm.commands('diego').some((c) => c.id === 'talk' && !c.disabled), 'TALK is open');
  const beet = sm.enemies()[0];
  sm.damage(beet, 999, { by: 'lucky' });
  check(beet.hp === beet.maxHp, 'a canapé has HP it will never lose');
  from = sm.events.length;
  for (const c of sm.enemies()) {
    for (let i = 0; i < 2; i++) sm.act('diego', { cmd: 'talk', target: c.uid, handle: sm.talkState(c).handles.find((h) => h.fit).id });
  }
  check(sm.result === 'win' && ['It rolls off the tray. It lands on an edge. It walks.', 'It rolls. It was built to.', 'It is gone. It may have evaporated on purpose.'].every((x) => textsOf(sm, from).includes(x)), 'six fits: each one leaves on its own line, and the tray is empty');
  check(sm.rewards.xp === 30 && sm.rewards.money === 0, 'SMALL PLATES pays 30 XP, $0 (the jammy is the script\'s)');

  // Sticky plays at Lucky's level: when Lucky levels, he does too, and earns the jammy for it.
  const lv = manState();
  const lucky = lv.party.get('lucky');
  const need = characters.xpTable[12] - lucky.xp;
  const chops0 = lv.party.get('sticky').chops || 0;
  const won = manBattle('ch03_spill', { state: lv });
  won.start();
  for (const e of won.enemies()) won.damage(e, 9999, { by: 'lucky' });
  won.rewards.xp = need;
  const sum = applyResults(lv, won);
  const st = sum.levelups.find((u) => u.who === 'sticky');
  check(lv.party.levelOf('sticky') === 13 && st && st.chops === 1 && lv.party.get('sticky').chops === chops0 + 1, `Lucky 12 -> 13: Sticky levels with them and earns one jammy (${JSON.stringify(st)})`);
});

group('ch3: the Dome', (check) => {
  check([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(domeCourse).join() === 'amuse,sorbet,pairing,sorbet,truffle,sorbet,turn_up,sear,sweep,turn_up,sear,sweep,turn_up,sear,sweep', 'the menu, by round');
  check([12, 16, 20].every(domeReplates) && ![4, 8, 10, 13].some(domeReplates), 'he re-plates every fourth round from 12');
  const dome = (m) => m.enemies().find((e) => e.id === 'the_dome');
  const chef = (m) => m.enemies().find((e) => e.id === 'laserstein');
  const open = ({ rng = makeRng(11), state = manState({ dome: true }), difficulty } = {}) => {
    const m = manBattle('ch03_dinner_service', { state, rng, difficulty });
    m.start();
    m.invincible = true; // the band floors at 1 HP: these checks are about the room, not the band
    return m;
  };
  const m = open();
  const d = dome(m);
  check(m.stageBars.left.label === 'SHIELD' && m.stageBars.left.value === d.maxHp && m.stageBars.right.label === 'DONENESS' && m.stageBars.right.value === 0, `SHIELD ${m.stageBars.left.value} and DONENESS 0 on the lip of the stage`);
  check(hasStatus(m.find('diego'), 'COATED') && hasStatus(m.find('sticky'), 'COATED') && !hasStatus(m.find('lucky'), 'COATED'), 'Diego and Sticky start COATED');
  check(textsOf(m).includes('Laserstein stands behind the table. He is not on the menu.') && toastsOf(m).includes('SPLATTER coats a bandmate. A coated bandmate can Sync.'), 'he is not on the menu; the SPLATTER toast');
  const strum = m.targetsFor('lucky', 'strum').targets;
  check(strum[0] === d.uid && !strum.includes(chef(m).uid), 'the dome is first on the cursor; Laserstein is not on it');
  const dog = m.targetsFor('lucky', 'bajonka');
  check(dog.targets.includes(chef(m).uid) && dog.tags[chef(m).uid] === 'SERVE' && dog.gray[d.uid] && m.enemies().filter((e) => e.id === 'laser_emitter').every((e) => dog.gray[e.uid]), 'her cursor reaches Laserstein (SERVE); the dome and the emitters are fixtures');
  check(m.setlistNote && m.setlistNote.text === 'NEXT: AMUSE-BOUCHE' && !m.setlistNote.struck, `the SETLIST shows the first course (${m.setlistNote && m.setlistNote.text})`);

  // Rounds 1 to 9 with a band that only TUNEs: the courses come in order, DONENESS climbs 7 a round and 6 more for TURN IT UP.
  const sticky1 = playUntil(m, (mm, t) => t.actor.id === 'sticky');
  let from = m.events.length;
  m.act('sticky', { cmd: 'riff', riff: 'thirteen_eight', target: d.uid, taps: [1, 0, 0, 0, 0] });
  check(sticky1 && toastsOf(m).includes('The dome is rated for four-four. Crack it.') && saysOf(m, from).includes(`shannon: ${HECKLES[0].line}`) && hasStatus(m.find('sticky'), 'HECKLED'), 'Sticky\'s first bar: the crack toast, and Shannon\'s note from the comic');
  toRound(m, 2);
  check(m.enemies().filter((e) => e.id.startsWith('canape_')).length === 2 && textsOf(m).includes('Laserstein: AMUSE-BOUCHE.') && m.stageBars.right.value === DOME.rise, `round 1: two canapés, DONENESS ${m.stageBars.right.value}`);
  check(m.setlistNote.text === 'NEXT: SORBET', 'and the SETLIST moves on');
  const dmgBy = (uid, f) => ofType(m, 'damage', f).filter((e) => e.by === uid && !e.miss);
  toRound(m, 4);
  const sd = m.enemies().find((e) => e.id === 'sommelier_drone');
  check(sd && sd.maxHp === 200, `round 3: THE PAIRING, a Sommelier Drone at 200 HP (${sd && sd.maxHp})`);
  toRound(m, 6);
  check(m.enemies().some((e) => e.id === 'truffle'), 'round 5: THE TRUFFLE');
  const before7 = m.stageBars.right.value;
  toRound(m, 8);
  check(m.stageBars.right.value === before7 + 2 * DOME.rise + DOME.turnUp, `round 7: TURN IT UP (+${DOME.turnUp}): ${before7} -> ${m.stageBars.right.value}`);
  toRound(m, 9);
  check(m.living('party').every((p) => hasStatus(p, 'TARGETED')) && toastsOf(m).includes('Next round the lasers sweep the stage. Whoever TUNEs is not where they land.'), 'round 8: SEAR. Everyone is TARGETED, and the toast says what TUNE does');
  from = m.events.length;
  toRound(m, 10);
  check(dmgBy(chef(m).uid, from).length === 0 && textsOf(m, from).includes('It goes over whoever was tuning.') && !m.party().some((p) => hasStatus(p, 'TARGETED')), 'round 9: the sweep goes over everyone who TUNEd');
  // A band that does not TUNE in the sweep round is hit.
  const s2 = open({ rng: makeRng(12) });
  toRound(s2, 9, (mm, me) => ({ cmd: 'tune' }));
  from = s2.events.length;
  toRound(s2, 10, (mm, me) => (me.id === 'lucky' ? { cmd: 'strum', target: dome(mm).uid } : { cmd: 'tune' }));
  const swept = ofType(s2, 'damage', from).filter((e) => e.by === chef(s2).uid && !e.miss).map((e) => e.target);
  check(swept.length === 1 && swept[0] === 'lucky', `only the one who did not TUNE is swept (${swept.join(',')})`);

  // Both emitters down: DONENESS falls 15 once, holds for two rounds, and they reboot at full HP.
  const e1 = open({ rng: makeRng(13) });
  toRound(e1, 4);
  const at = e1.round;
  playUntil(e1, (mm, t) => t.actor.side === 'party');
  for (const e of e1.enemies().filter((x) => x.id === 'laser_emitter')) e1.damage(e, 9999, { by: 'lucky' });
  check(textsOf(e1).includes('Both emitters are out. The rotisserie stops.'), 'both emitters out: the rotisserie stops');
  const v0 = e1.stageBars.right.value;
  toRound(e1, at + 1);
  check(e1.stageBars.right.value === v0 - DOME.fall && textsOf(e1).includes('The rotisserie slows. DONENESS comes down.'), `the round they fall: -${DOME.fall} (${v0} -> ${e1.stageBars.right.value})`);
  const v1 = e1.stageBars.right.value;
  toRound(e1, at + 2);
  check(!e1.living('enemy').some((x) => x.id === 'laser_emitter'), 'still dark the round after');
  toRound(e1, at + 3);
  check(e1.stageBars.right.value === v1, `two rounds held at ${v1}`);
  const lit = e1.living('enemy').filter((x) => x.id === 'laser_emitter');
  check(lit.length === 2 && lit.every((x) => x.hp === x.maxHp) && textsOf(e1).includes('The emitters reboot. The rotisserie turns again.'), 'then they reboot, at full HP');

  // The Truffle, talked down: DONENESS -20 and a hole in the menu where his next course was.
  const tr = open({ rng: makeRng(14) });
  toRound(tr, 6);
  const truffle = tr.enemies().find((e) => e.id === 'truffle');
  playUntil(tr, (mm, t) => t.actor.id === 'diego');
  const v2 = tr.stageBars.right.value;
  from = tr.events.length;
  for (let i = 0; i < 3 && !truffle.fled; i++) tr.act('diego', { cmd: 'talk', target: truffle.uid, handle: tr.talkState(truffle).handles.find((h) => h.fit).id });
  check(truffle.fled && textsOf(tr, from).includes('The Truffle lifts its own cloche and goes.') && textsOf(tr, from).includes('It does not look back. It was never facing anyone.'), 'the Truffle goes, and never was facing anyone');
  check(tr.stageBars.right.value === Math.max(0, v2 - DOME.truffle) && tr.setlistNote.struck, `DONENESS -${DOME.truffle} (${v2} -> ${tr.stageBars.right.value}), and the course is struck on the SETLIST`);
  from = tr.events.length;
  toRound(tr, 7);
  check(textsOf(tr, from).includes('Laserstein reads the menu. There is a hole in the menu.') && !textsOf(tr, from).includes('Laserstein: SORBET.'), 'he reads the menu: there is a hole in it');

  // BAJONKA on Laserstein: served, the course is struck and lost, and the schedule does not slip. Shannon, once.
  const bj = open({ rng: makeRng(15) });
  toRound(bj, 3);
  playUntil(bj, (mm, t) => t.actor.id === 'lucky');
  from = bj.events.length;
  bj.act('lucky', { cmd: 'bajonka', target: chef(bj).uid });
  check(hasStatus(chef(bj), 'READING') && textsOf(bj, from).includes('Laserstein has been served. The kitchen waits.') && bj.setlistNote.struck && saysOf(bj, from).includes('shannon: Finally. A professional.'), 'served: READING, his line, THE PAIRING struck, and "Finally. A professional."');
  toRound(bj, 4);
  check(!bj.enemies().some((e) => e.id === 'sommelier_drone') && domeCourse(bj.round) === 'sorbet' && bj.setlistNote.text === 'NEXT: SORBET' && !bj.setlistNote.struck, 'the course is lost and round 4 is still the sorbet');

  // Shannon goes around the band; a heckled member who TUNEs takes the note.
  const hk = open({ rng: makeRng(16) });
  const heard = [];
  for (let n = 1; n <= 6; n++) {
    playUntil(hk, (mm, t) => t.actor.id === 'sticky');
    hk.find('sticky').amp = hk.find('sticky').maxAmp; // the Pairing Notes eat his AMP; this check is about Shannon
    from = hk.events.length;
    hk.act('sticky', { cmd: 'riff', riff: 'thirteen_eight', target: dome(hk).uid, taps: [1, 0, 0, 0, 0] });
    heard.push(saysOf(hk, from).filter((x) => x.startsWith('shannon: ')).length);
    toRound(hk, n + 1, (mm, me) => (me.id === 'lucky' && hasStatus(me, 'HECKLED') ? { cmd: 'tune' } : { cmd: 'strum', target: dome(mm).uid }));
  }
  const notes = saysOf(hk).filter((x) => x.startsWith('shannon: ') && HECKLES.some((h) => x === `shannon: ${h.line}`)).map((x) => HECKLES.findIndex((h) => x === `shannon: ${h.line}`));
  check(heard.every((n) => n === 1) && notes.join() === '0,1,2,3,4,1', `one note a round, after Sticky's first action, around the band (${notes.join()})`);
  check(textsOf(hk).includes('Lucky takes the note.') && hk.events.some((e) => e.type === 'status' && e.status === 'NOTED' && e.on && e.target === 'lucky'), 'Lucky TUNEs: HECKLED becomes NOTED, "Lucky takes the note."');

  // Phase lines and the cracks in the background; the mercy after round 4; the win; the loss.
  const ph = open({ rng: makeRng(17) });
  playUntil(ph, (mm, t) => t.actor.side === 'party');
  const pd = dome(ph);
  pd.hp = Math.floor((pd.maxHp * 2) / 3);
  from = ph.events.length;
  ph.act(ph.current.uid, { cmd: 'tune' });
  check(ofType(ph, 'background', from).map((e) => e.id).join() === 'dining_hall_crack1' && saysOf(ph, from).includes('laserstein: That glass is rated for artillery.') && saysOf(ph, from).includes("lucky: It's not rated for him."), 'SHIELD at two thirds: the glass is rated for artillery, and the first cracks');
  playUntil(ph, (mm, t) => t.actor.side === 'party');
  pd.hp = Math.floor(pd.maxHp / 3);
  from = ph.events.length;
  ph.act(ph.current.uid, { cmd: 'tune' });
  check(ofType(ph, 'background', from).map((e) => e.id).join() === 'dining_hall_crack2' && saysOf(ph, from).includes('shannon: Better! Whatever that is, do it AGAIN!'), 'SHIELD at one third: the long crack, and "do it AGAIN!"');
  check(ph.stageBars.left.value === pd.hp, `SHIELD is the dome's HP (${ph.stageBars.left.value})`);
  const mc = open({ rng: makeRng(18) });
  toRound(mc, 5);
  check(mc.gridMercy && saysOf(mc).includes("shannon: It's THREE, THREE, THREE, TWO, TWO! COUNT IT!"), 'fewer than six accents by the end of round 4: Shannon counts it, and the window widens');
  const nm = open({ rng: makeRng(18) });
  toRound(nm, 5, (mm, me) => (me.id === 'sticky' ? { cmd: 'riff', riff: 'thirteen_eight', target: dome(mm).uid, taps: null } : { cmd: 'tune' }));
  check(!nm.gridMercy && !saysOf(nm).some((x) => x.includes('COUNT IT')), `a band that found the count hears nothing (${nm.gridAccents} accents)`);

  const wn = open({ rng: makeRng(19) });
  playUntil(wn, (mm, t) => t.actor.id === 'sticky');
  wn.find('lucky').hp = 0; wn.find('lucky').ko = true;
  dome(wn).hp = 3;
  from = wn.events.length;
  wn.act('sticky', { cmd: 'riff', riff: 'thirteen_eight', target: dome(wn).uid, taps: null });
  const words = ofType(wn, 'word', from);
  check(wn.result === 'win' && !wn.find('lucky').ko && words.some((w) => w.word === 'krraaanng' && w.who === 'lucky' && w.level === 3) && ofType(wn, 'stage', from).some((e) => e.fx === 'shockwave') && wn.stageBars.left.value === 0, 'SHIELD at 0: Lucky stands, the Power Chord at full size, the shockwave, and the win');
  check(encounters.ch03_dinner_service.noSting === true && encounters.ch03_dinner_service.noFlee && encounters.ch03_dinner_service.fixedXp === 95, 'no sting, no BAIL, 95 XP');
  const ls = open({ rng: makeRng(20) });
  toRound(ls, 16);
  check(ls.result === 'lose' && textsOf(ls).includes('Dinner is served.') && ls.round <= 13, `a band that never touches the room: "Dinner is served." in round ${ls.round}`);
  const ez = open({ rng: makeRng(20), difficulty: 'easy' });
  check(dome(ez).maxHp < dome(m).maxHp, `EASY scales the dome like any HP (${dome(ez).maxHp})`);
});

// ---------------------------------------------------------------------------------------------
group('monte carlo: chapter 3', (check) => {
  const RUNS = Number(process.env.MC_RUNS || 200);
  const cell = (name, encounterId, { level = 10, letters = 0, policy = libPolicy() } = {}) => {
    let wins = 0; let rounds = 0; let cost = 0;
    for (let i = 0; i < RUNS; i++) {
      const st = libState({ level });
      const pool0 = st.party.members.reduce((s, mm) => s + mm.hp, 0);
      const m = libBattle(encounterId, { state: st, rng: makeRng(5000 + i), letters });
      try { run(m, policy, { maxRounds: 40 }); } catch (err) { throw new Error(`${name} run ${i}: ${err.message}`); }
      if (m.result !== 'win') continue;
      wins++; rounds += m.round;
      cost += ((pool0 - m.party().reduce((s, c) => s + (c.ko ? 0 : c.hp), 0)) * 100) / pool0;
    }
    const out = { cell: name, runs: RUNS, winPct: Math.round((wins * 100) / RUNS), avgRound: wins ? +(rounds / wins).toFixed(1) : null, hpCostPct: wins ? Math.round(cost / wins) : null };
    process.stdout.write(`${JSON.stringify({ test: 'monte-carlo-ch3', ...out })}\n`);
    return out;
  };
  // The ordinary fights, tuned without BAJONKA: two to four rounds and 15 to 30% of the HP pool, at the levels the
  // path brings (10 into the stacks, 11 by the last of them) and with a player who walked in (a dark word).
  const chokes = ['ch03_silverfish', 'ch03_late_fees', 'ch03_cart_and_fish'];
  const dark = {};
  for (const lv of [10, 11]) {
    for (const id of ['ch03_quiet_please', ...chokes]) {
      const o = cell(`${id} L${lv}`, id, { level: lv });
      if (lv === 10) dark[id] = o;
      check(o.winPct >= 98, `${o.cell}: win rate ${o.winPct}%`);
      check(o.avgRound >= 2 && o.avgRound <= 4.5, `${o.cell}: ${o.avgRound} rounds (two to four)`);
      check(o.hpCostPct >= 14 && o.hpCostPct <= 30, `${o.cell}: costs ${o.hpCostPct}% of the HP pool (15 to 30)`);
    }
  }
  // A player who ran in starts with half the word lit, and pays for it.
  for (const id of chokes) {
    const o = cell(`${id} L10, ran in`, id, { letters: 5 });
    check(o.winPct >= 95 && o.hpCostPct > dark[id].hpCostPct, `${o.cell}: costs more than walking (${o.hpCostPct}% > ${dark[id].hpCostPct}%)`);
  }
  // One BAJONKA call a fight: each costs less, and the three together about a third less.
  let sumDark = 0; let sumDog = 0;
  for (const id of chokes) {
    const o = cell(`${id} L10, one BAJONKA`, id, { policy: libPolicy({ dog: true }) });
    check(o.winPct >= 98 && o.hpCostPct < dark[id].hpCostPct, `${o.cell}: ${o.hpCostPct}% < ${dark[id].hpCostPct}%`);
    sumDark += dark[id].hpCostPct; sumDog += o.hpCostPct;
  }
  const saved = Math.round(((sumDark - sumDog) * 100) / sumDark);
  check(saved >= 25 && saved <= 45, `the three chokepoints cost about a third less with one call each (${saved}% less)`);
  // The optional two: the Catalog runs longer, the Tomato is short; neither is free.
  for (const [id, lo, hi] of [['ch03_card_catalog', 15, 32], ['ch03_tomato', 8, 30]]) {
    const o = cell(`${id} L10`, id);
    check(o.winPct >= 98 && o.avgRound <= 5 && o.hpCostPct >= lo && o.hpCostPct <= hi, `${o.cell}: ${o.winPct}% in ${o.avgRound} rounds, ${o.hpCostPct}%`);
  }
  // The XP the path pays: level 11 on the stacks, level 12 on the Tuber with 6 to spare.
  const xp = (id) => encounters[id].fixedXp;
  const stacks = 506 + xp('ch03_quiet_please') + chokes.reduce((s, id) => s + xp(id), 0);
  const tuber = stacks + xp('ch03_tantrum') + xp('ch03_great_tuber');
  check(stacks >= characters.xpTable[10] && tuber - characters.xpTable[11] === 6, `506 -> ${stacks} (L11 at ${characters.xpTable[10]}) -> ${tuber} (L12 at ${characters.xpTable[11]})`);
  check(chokes.reduce((s, id) => s + xp(id), 0) === 70 && chokes.reduce((s, id) => s + encounters[id].fixedMoney, 0) === 20, 'the three in the stacks pay 70 XP and $20 between them, fixed');

  // The Great Tuber (Diego at level 11, NORMAL): a reader who uses Hold Space once wins in five to seven rounds and
  // never drops below half HP; a guesser wins in about ten with the potato mark's help; a player who hits it loses.
  const tuber3 = (kind, { level = 11, difficulty } = {}) => {
    let wins = 0; let rounds = 0; let low = 0;
    for (let i = 0; i < RUNS; i++) {
      const m = libBattle('ch03_great_tuber', { state: libState({ level, flags: { talkUnlocked: true } }), rng: makeRng(7000 + i), difficulty });
      const pick = makeRng(9100 + i);
      const tried = new Map();
      let held = false;
      let min = 1;
      run(m, (mm, me) => {
        const t = mm.enemies()[0];
        const d = mm.find('diego');
        min = Math.min(min, d.hp / d.maxHp);
        if (kind === 'hitter') return { cmd: 'strum', target: t.uid };
        const menu = mm.talkMenu(me.uid, t.uid);
        if (menu[0] && menu[0].id === 'versatile') return { cmd: 'talk', target: t.uid, handle: 'versatile' };
        if (kind === 'reader' && !held) { held = true; return { cmd: 'riff', riff: 'hold_space', target: t.uid }; }
        const st = mm.talkState(t);
        if (kind === 'reader') return { cmd: 'talk', target: t.uid, handle: st.handles.find((x) => x.fit).id };
        const marked = menu.find((x) => x.mark);
        if (marked) return { cmd: 'talk', target: t.uid, handle: marked.id };
        const done = tried.get(st.id) || new Set();
        const left = menu.filter((x) => !done.has(x.id));
        const h = left[Math.floor(pick.float() * left.length)] || menu[0];
        done.add(h.id); tried.set(st.id, done);
        return { cmd: 'talk', target: t.uid, handle: h.id };
      }, { maxRounds: 40 });
      if (m.result === 'win') { wins++; rounds += m.round; low += min; }
    }
    const out = { cell: `great tuber, ${kind}${difficulty ? `, ${difficulty}` : ''}`, runs: RUNS, winPct: Math.round((wins * 100) / RUNS), avgRound: wins ? +(rounds / wins).toFixed(1) : null, lowestHpPct: wins ? Math.round((low * 100) / wins) : null };
    process.stdout.write(`${JSON.stringify({ test: 'monte-carlo-ch3', ...out })}\n`);
    return out;
  };
  const reader = tuber3('reader');
  check(reader.winPct === 100 && reader.avgRound >= 5 && reader.avgRound <= 7 && reader.lowestHpPct >= 50, `a reader with Hold Space: ${reader.avgRound} rounds, never under ${reader.lowestHpPct}%`);
  const guesser = tuber3('guesser');
  check(guesser.winPct >= 95 && guesser.avgRound >= 8 && guesser.avgRound <= 13, `a guesser: ${guesser.winPct}% in ${guesser.avgRound} rounds (about ten)`);
  const easy = tuber3('guesser', { difficulty: 'easy' });
  check(easy.winPct === 100 && easy.avgRound < guesser.avgRound, `EASY marks the handle from the start: ${easy.avgRound} rounds`);
  const hitter = tuber3('hitter');
  check(hitter.winPct === 0, 'a player who only hits it never wins');
  const low = tuber3('reader', { level: 9 });
  check(low.winPct === 100 && Math.abs(low.avgRound - reader.avgRound) <= 0.5, `level does not matter: at 9 a reader takes ${low.avgRound} rounds`);
});

// ---------------------------------------------------------------------------------------------
// The mansion at level 12, 200 fights a cell (docs/chapters/CH03_DESIGN.md, part two's battles and their tuning).
const gridTaps = (rng, p) => [true, ...[1, 2, 3, 4].map(() => rng.float() < p)];
/** An ordinary mansion fight: Sticky on the grid and Lucky's swing each land at `p`; the rest play their best riff. */
function manPolicy({ p = 0.6, dog = false, rng = makeRng(1) } = {}) {
  return (m, me) => {
    const foes = m.targetable('enemy');
    if (!foes.length) return { cmd: 'tune' };
    const soft = foes.filter((e) => !(e.traits && e.traits.dampened) || e.cracks > 0);
    const lowest = (soft.length ? soft : foes).slice().sort((a, c) => a.hp - c.hp)[0];
    const riff = (id) => m.riffMenu(me.uid).find((e) => e.id === id && !e.disabled);
    if (dog && me.id === 'lucky') {
      const st = m.bajonkaState(me);
      const pick = foes.filter((e) => m.bajonkaFate(e).fate).sort((a, c) => c.hp - a.hp)[0];
      if (st && st.ready && pick) return { cmd: 'bajonka', target: pick.uid };
    }
    const weakest = m.living('party').slice().sort((a, c) => a.hp / a.maxHp - c.hp / c.maxHp)[0];
    if (weakest && weakest.hp / weakest.maxHp < 0.4 && me.id === 'diego' && riff('positive_vibration')) return { cmd: 'riff', riff: 'positive_vibration', target: weakest.uid };
    if (me.id === 'sticky') {
      // He cracks whatever is rated for four-four first, so the others can hit it.
      const damp = foes.find((e) => e.traits && e.traits.dampened);
      const t = damp && damp.cracks < (foes.length === 1 ? 3 : 2) ? damp : lowest;
      return riff('thirteen_eight') ? { cmd: 'riff', riff: 'thirteen_eight', target: t.uid, taps: gridTaps(rng, p) } : { cmd: 'strum', target: lowest.uid };
    }
    const timing = rng.float() < p ? 'on' : 'off';
    if (me.id === 'lucky' && riff('guitar_swing')) return { cmd: 'riff', riff: 'guitar_swing', target: lowest.uid, timing };
    if (me.id === 'phoenix' && riff('root_note') && me.amp >= 7) return { cmd: 'riff', riff: 'root_note', target: lowest.uid };
    if (me.id === 'diego' && riff('heavy') && me.amp >= 9) return { cmd: 'riff', riff: 'heavy', target: lowest.uid };
    return { cmd: 'strum', target: lowest.uid };
  };
}
/**
 * The Dome. Sticky plays THIRTEEN-EIGHT on the dome, each of the four counted accents landing at `p` (`pAfter` once
 * the mercy is on: the count over the lamp and a wider window). Everyone else sends `emitters` of their actions at a
 * lit emitter, spends Sticky's cracks on the dome, and otherwise clears the audience. `tune`: TUNE when SEAR is aimed.
 */
function domePolicy({ p = 0.5, pAfter = null, emitters = 0.5, tune = true, auto = false, rng = makeRng(1) } = {}) {
  return (m, me) => {
    const foes = m.targetable('enemy');
    const dome = foes.find((e) => e.id === 'the_dome');
    const lit = foes.filter((e) => e.id === 'laser_emitter');
    const crowd = foes.filter((e) => e.id !== 'the_dome' && e.id !== 'laser_emitter');
    const riff = (id) => m.riffMenu(me.uid).find((e) => e.id === id && !e.disabled);
    const pp = m.gridMercy && pAfter !== null ? pAfter : p;
    if (tune && hasStatus(me, 'TARGETED')) return { cmd: 'tune' };
    const weakest = m.living('party').slice().sort((a, c) => a.hp / a.maxHp - c.hp / c.maxHp)[0];
    if (weakest && weakest.hp / weakest.maxHp < 0.4 && me.id === 'diego' && riff('positive_vibration')) return { cmd: 'riff', riff: 'positive_vibration', target: weakest.uid };
    if (me.id === 'sticky') return riff('thirteen_eight') ? { cmd: 'riff', riff: 'thirteen_eight', target: dome.uid, taps: auto ? null : gridTaps(rng, pp) } : { cmd: 'strum', target: dome.uid };
    let t = dome;
    if (lit.length && rng.float() < emitters) t = lit.sort((a, c) => a.hp - c.hp)[0];
    else if (dome.cracks === 0 && crowd.length) t = crowd.sort((a, c) => a.hp - c.hp)[0];
    const timing = auto || rng.float() < pp ? 'on' : 'off';
    if (me.id === 'lucky' && riff('guitar_swing')) return { cmd: 'riff', riff: 'guitar_swing', target: t.uid, timing };
    if (me.id === 'lucky' && riff('power_chord') && me.amp >= 7) return { cmd: 'riff', riff: 'power_chord', target: t.uid };
    if (me.id === 'phoenix' && riff('root_note') && me.amp >= 7) return { cmd: 'riff', riff: 'root_note', target: t.uid };
    if (me.id === 'diego' && riff('heavy') && me.amp >= 9) return { cmd: 'riff', riff: 'heavy', target: t.uid };
    return { cmd: 'strum', target: t.uid };
  };
}
/** SMALL PLATES: Diego talks to the canapé nearest the door; `guess` tries handles at random until one fits. */
function platesPolicy({ guess = false, rng = makeRng(1) } = {}) {
  const tried = new Map();
  return (m, me) => {
    const foes = m.targetable('enemy');
    if (!foes.length || me.id !== 'diego') return { cmd: 'tune' };
    const weakest = m.living('party').slice().sort((a, c) => a.hp / a.maxHp - c.hp / c.maxHp)[0];
    const pv = m.riffMenu(me.uid).find((e) => e.id === 'positive_vibration' && !e.disabled);
    if (pv && weakest.hp / weakest.maxHp < 0.35) return { cmd: 'riff', riff: 'positive_vibration', target: weakest.uid };
    const t = foes.slice().sort((a, c) => a.bar.value - c.bar.value)[0];
    const st = m.talkState(t);
    if (!guess) return { cmd: 'talk', target: t.uid, handle: st.handles.find((h) => h.fit).id };
    const rec = tried.get(t.uid);
    const done = rec && rec.state === t.talk.state ? rec.set : new Set();
    tried.set(t.uid, { state: t.talk.state, set: done });
    const left = st.handles.filter((h) => !done.has(h.id));
    const h = left[Math.floor(rng.float() * left.length)] || st.handles[0];
    done.add(h.id);
    return { cmd: 'talk', target: t.uid, handle: h.id };
  };
}

group('monte carlo: the mansion', (check) => {
  const RUNS = Number(process.env.MC_RUNS || 200);
  const cell = (name, encounterId, policy, { level = 12, dome = false, ch2gear = false, difficulty } = {}) => {
    let wins = 0; let rounds = 0; let cost = 0; let done = 0; let lost = 0; let lostAt = 0;
    const only = encounters[encounterId].only;
    for (let i = 0; i < RUNS; i++) {
      const st = manState({ level, dome, ch2gear });
      const pool0 = st.party.members.filter((mm) => !only || only.includes(mm.id)).reduce((s, mm) => s + mm.hp, 0);
      const m = manBattle(encounterId, { state: st, rng: makeRng(5000 + i), difficulty });
      try { run(m, policy(i), { maxRounds: 40 }); } catch (err) { throw new Error(`${name} run ${i}: ${err.message}`); }
      if (m.result !== 'win') { lost++; lostAt += m.round; continue; }
      wins++; rounds += m.round;
      cost += ((pool0 - m.party().reduce((s, c) => s + (c.ko ? 0 : c.hp), 0)) * 100) / pool0;
      if (m.stageBars.right) done += m.stageBars.right.value;
    }
    const out = { cell: name, runs: RUNS, winPct: Math.round((wins * 100) / RUNS), avgRound: wins ? +(rounds / wins).toFixed(1) : null, hpCostPct: wins ? Math.round(cost / wins) : null, doneness: dome && wins ? Math.round(done / wins) : undefined, lostAt: lost ? +(lostAt / lost).toFixed(1) : undefined };
    process.stdout.write(`${JSON.stringify({ test: 'monte-carlo-ch3', ...out })}\n`);
    return out;
  };
  // The ordinary fights, without BAJONKA and with one call. A band of four at level 12 that lands the grid three times
  // in five: two to four rounds and 14 to 30% of the HP pool (the Ice Sculpture is slow and hits one at a time).
  const plain = {};
  for (const [id, lo] of [['ch03_spill', 14], ['ch03_pairing', 14], ['ch03_pane', 14], ['ch03_ice', 8], ['ch03_thought_leader', 14]]) {
    const o = plain[id] = cell(`${id} L12`, id, (i) => manPolicy({ rng: makeRng(900 + i) }));
    check(o.winPct >= 98 && o.avgRound >= 2 && o.avgRound <= 4.5 && o.hpCostPct >= lo && o.hpCostPct <= 30, `${o.cell}: ${o.winPct}% in ${o.avgRound} rounds, ${o.hpCostPct}% of the pool`);
    const d = cell(`${id} L12, one BAJONKA`, id, (i) => manPolicy({ dog: true, rng: makeRng(900 + i) }));
    check(d.winPct >= 98 && d.hpCostPct < o.hpCostPct, `${d.cell}: ${d.hpCostPct}% < ${o.hpCostPct}%`);
    plain[`${id}:dog`] = d;
  }
  const chokes = ['ch03_pairing', 'ch03_pane'];
  const sum = (k) => chokes.reduce((s, id) => s + plain[k(id)].hpCostPct, 0);
  const saved = Math.round(((sum((id) => id) - sum((id) => `${id}:dog`)) * 100) / sum((id) => id));
  check(saved >= 20 && saved <= 45, `the two chokepoints cost about a third less with one call each (${saved}% less)`);

  // SMALL PLATES: a reader talks the tray empty in six to nine rounds; a guesser gets there.
  const reader = cell('small plates, reader', 'ch03_small_plates', (i) => platesPolicy({ rng: makeRng(900 + i) }));
  check(reader.winPct === 100 && reader.avgRound >= 6 && reader.avgRound <= 9, `${reader.cell}: ${reader.avgRound} rounds`);
  const guesser = cell('small plates, guesser', 'ch03_small_plates', (i) => platesPolicy({ guess: true, rng: makeRng(900 + i) }));
  check(guesser.winPct >= 95 && guesser.avgRound > reader.avgRound, `${guesser.cell}: ${guesser.winPct}% in ${guesser.avgRound} rounds`);

  // The Dome. None of these calls BAJONKA.
  const D = 'ch03_dinner_service';
  const A = cell('the dome: 3 accents in 5, emitters half the time', D, (i) => domePolicy({ rng: makeRng(900 + i) }), { dome: true });
  check(A.winPct >= 95 && A.avgRound >= 8.5 && A.avgRound <= 11.5, `${A.cell}: ${A.winPct}% in ${A.avgRound} rounds, DONENESS ${A.doneness}%`);
  const B = cell('the dome: every accent', D, (i) => domePolicy({ p: 1, rng: makeRng(900 + i) }), { dome: true });
  check(B.winPct === 100 && B.avgRound <= A.avgRound - 2 && B.doneness < A.doneness, `${B.cell}: ${B.avgRound} rounds, DONENESS ${B.doneness}%`);
  const auto = cell('the dome: TIMING AUTO', D, (i) => domePolicy({ auto: true, rng: makeRng(900 + i) }), { dome: true });
  check(auto.winPct === 100 && Math.abs(auto.avgRound - B.avgRound) <= 0.5, `${auto.cell} plays like every accent (${auto.avgRound} rounds)`);
  const lazy = { p: 0, emitters: 0, tune: false };
  const C = cell('the dome: the free accent only, no TUNE, no emitters, no mercy', D, (i) => domePolicy({ ...lazy, rng: makeRng(900 + i) }), { dome: true });
  check(C.winPct <= 10 && C.lostAt >= 12 && C.lostAt <= 14, `${C.cell}: ${C.winPct}%, lost near round ${C.lostAt}`);
  const mercy = cell('the dome: the same player, with the mercy', D, (i) => domePolicy({ ...lazy, pAfter: 0.4, rng: makeRng(900 + i) }), { dome: true });
  check(mercy.winPct >= 60 && mercy.winPct <= 95, `${mercy.cell}: wins about three times in four (${mercy.winPct}%)`);
  const easy = cell('the dome: the same player, EASY', D, (i) => domePolicy({ ...lazy, pAfter: 0.4, rng: makeRng(900 + i) }), { dome: true, difficulty: 'easy' });
  check(easy.winPct >= 98, `${easy.cell}: ${easy.winPct}%`);
  const low = cell('the dome: level 11 in Chapter 2 gear, 3 in 5', D, (i) => domePolicy({ rng: makeRng(900 + i) }), { dome: true, level: 11, ch2gear: true });
  check(low.winPct >= 80 && low.avgRound > A.avgRound, `${low.cell}: ${low.winPct}% in ${low.avgRound} rounds`);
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
  // CLICK TRACK and SECOND TELL: off until they are turned on, kept, and on the Options page.
  const acc = new Settings(fake);
  check(acc.click === false && acc.tell === false, 'the click track and the second tell start off');
  acc.cycle('click'); acc.cycle('tell', -1);
  check(new Settings(fake).click === true && new Settings(fake).tell === true, 'either way turns one on, and it is kept');
  const rows = optionRows(acc).map((r) => r.label);
  check(rows.includes('CLICK      ON') && rows.includes('TELL       ON') && rows.indexOf('CLICK      ON') === rows.findIndex((l) => l.startsWith('TEXT')) + 1, `the two rows are under TEXT: ${rows}`);
  acc.cycle('click');
  check(acc.click === false && optionRows(acc).some((r) => r.label === 'CLICK      OFF'), 'and off again');
  // The click track: one click a target, on the target.
  const frames = (track, targets, step, until) => { const at = []; for (let t = 0; t <= until; t += step) if (track.feed(Math.min(...targets.map((x) => Math.abs(x - t))))) at.push(t); return at; };
  const sixty = frames(new ClickTrack(), [500, 1000, 1500], 1000 / 60, 1700);
  check(sixty.length === 3 && sixty.every((t, i) => Math.abs(t - (i + 1) * 500) <= 17), `one click a crash, within a frame of it: ${sixty.map((t) => Math.round(t))}`);
  const slow = frames(new ClickTrack(), [500, 1000, 1500], 70, 1700);
  check(slow.length === 3 && slow.every((t, i) => t - (i + 1) * 500 >= -70 && t - (i + 1) * 500 <= 70), `a slow machine still gets one click a crash: ${slow}`);
  const none = new ClickTrack();
  check(none.feed(Infinity) === false && none.feed(NaN) === false && none.feed(400) === false && none.feed(300) === false, 'nothing near, nothing heard');
  const twice = new ClickTrack();
  check(twice.feed(2) === true && twice.feed(5) === false && twice.feed(CLICK_REARM_MS + 1) === false && twice.feed(3) === true, 'a target clicks once, and the next one can click when this one is behind');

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
// Chapter 4 (docs/chapters/CH04_DESIGN.md "Battle additions"): dodges, swing, volleys.
const CH4_ENEMIES = {
  t_thrower: tEnemy({ name: 'Test Thrower', skills: { lob: { name: 'Lob', freq: 'NOISE', pow: 90, dodge: 'swing', dodgeText: 'It goes past {target}.' }, twice: { name: 'Twice', freq: 'NOISE', pow: 60, hits: 2, dodge: 'swing' }, wide: { name: 'Wide', freq: 'NOISE', pow: 60, target: 'all', dodge: 'swing' } }, ai: [{ do: 'lob', target: 'random', weight: 1 }] }),
  t_scat: tEnemy({ name: 'Test Scat', stats: { hp: 5000, atk: 10, def: 6, spd: 5 }, skills: { chorus: { name: 'Chorus', dodge: 'swing', volley: { count: 6, words: ['shoo_be_doo', 'bip', 'zaz', 'skee_bop'], pow: 50, freq: 'NOISE' } } }, ai: [{ do: 'chorus', target: 'random', weight: 1 }] }),
};
const ch4data = { ...data, enemies: { ...enemies, ...CH3_ENEMIES, ...CH4_ENEMIES } };
ch4data.makeSeed = (id, member = {}, opts = {}) => partySeed(ch4data, id, member, opts);
function ch4({ party = [seed('lucky', 13)], enemyIds = ['t_thrower'], rng = calmRng, encounter = {}, script = null, flags = {}, vars = {} } = {}) {
  return new BattleModel({ encounter: { enemies: enemyIds, ...encounter }, party, data: ch4data, rng, flags, vars, script, inventory: [], money: 4 });
}
const enemyOf = (m) => m.living('enemy')[0];
const missesOf = (m, from = 0) => m.events.slice(from).filter((e) => e.type === 'damage' && e.miss);
const hitsOf = (m, from = 0) => m.events.slice(from).filter((e) => e.type === 'damage' && !e.miss);

group('ch4: dodges', (check) => {
  // A dodged hit misses and an undodged one lands. Nothing is rolled: failRng would miss anything that asked.
  for (const rng of [calmRng, failRng]) {
    const m = ch4({ rng }); m.start();
    const e = enemyOf(m);
    const a = { cmd: 'skill', skill: 'lob', target: ['lucky'] };
    const plan = m.dodgePlan(e.uid, a);
    check(plan && plan.grid === 'swing' && plan.hits.length === 1 && plan.hits[0].target === 'lucky' && plan.hits[0].can === true, `the plan is one press at Lucky (${JSON.stringify(plan)})`);
    const hp = m.find('lucky').hp;
    let from = m.events.length;
    m.act(e.uid, { ...a, dodges: [1] });
    check(m.find('lucky').hp === hp && missesOf(m, from).length === 1 && missesOf(m, from)[0].dodged === true, 'a dodged hit misses');
    check(textsOf(m, from).includes('It goes past Lucky.'), 'and the move says so in its own words');
    from = m.events.length;
    m.act(e.uid, { ...a, dodges: [0] });
    check(m.find('lucky').hp < hp && hitsOf(m, from).length === 1, 'an undodged hit lands, whatever the dice say');
  }
  // No presses passed (a headless run): every hit lands.
  {
    const m = ch4(); m.start();
    const hp = m.find('lucky').hp;
    m.act(enemyOf(m).uid, { cmd: 'skill', skill: 'lob', target: ['lucky'] });
    check(m.find('lucky').hp < hp, 'no presses: it lands');
  }
  // One press a hit, in order, across hits and across the band.
  {
    const m = ch4(); m.start();
    const e = enemyOf(m);
    const a = { cmd: 'skill', skill: 'twice', target: ['lucky'] };
    check(m.dodgePlan(e.uid, a).hits.length === 2, 'two hits, two presses');
    const from = m.events.length;
    m.act(e.uid, { ...a, dodges: [1, 0] });
    check(missesOf(m, from).length === 1 && hitsOf(m, from).length === 1, 'the first is dodged and the second lands');
  }
  {
    const m = ch4({ party: FOUR().map((x) => ({ ...x, level: 13 })) }); m.start();
    const e = enemyOf(m);
    const a = { cmd: 'skill', skill: 'wide' };
    const plan = m.dodgePlan(e.uid, a);
    check(plan.hits.length === 4 && a.target.length === 4, 'a move at the band asks once a member, and the targets are fixed');
    const hp = m.party().map((c) => c.hp);
    m.act(e.uid, { ...a, dodges: [1, 0, 1, 0] });
    const lost = m.party().map((c, i) => c.hp < hp[i]);
    check(JSON.stringify(lost) === JSON.stringify([false, true, false, true]), `every other member is hit (${JSON.stringify(lost)})`);
  }
  // TUNING, STUCK and DAZED cannot dodge.
  for (const how of ['tuning', 'STUCK', 'DAZED']) {
    const m = ch4(); m.start();
    const l = m.find('lucky');
    if (how === 'tuning') l.tuning = true; else applyStatus(l, how, 2);
    const e = enemyOf(m);
    const a = { cmd: 'skill', skill: 'lob', target: ['lucky'] };
    check(m.dodgePlan(e.uid, a).hits[0].can === false, `${how}: the plan says no press`);
    const hp = l.hp;
    m.act(e.uid, { ...a, dodges: [1] });
    check(l.hp < hp, `${how}: a press does not save them`);
  }
  // A telegraphed move does not ask on the turn it takes aim.
  {
    const m = ch4({ enemyIds: ['t_aimer'] }); m.start();
    check(m.dodgePlan(enemyOf(m).uid, { cmd: 'skill', skill: 'aim', target: ['lucky'] }) === null, 'no dodge on a move without one');
  }
});

group('ch4: swing', (check) => {
  // A clock at 120 BPM in four on a frame clock: a beat is 500 ms, the swung eighth is at 333.
  let t = 0;
  const clock = new BeatClock({ bpm: 120, beatsPerBar: 4, now: () => t });
  const at = (ms, mode = 'normal') => { t = ms; return clock.judgeSwing(mode); };
  check(at(333).result === 'on' && at(333).offsetMs < 1, 'two thirds through the beat lands');
  check(at(333 + 80).result === 'on' && at(333 - 85).result === 'on', 'inside the window lands on NORMAL, early or late');
  check(at(333 + 88).result === 'clean', 'where the windows meet, the nearer target decides');
  check(at(333 - 100).result === 'off', '100 ms early is off on NORMAL');
  check(at(0).result === 'clean' && at(500).result === 'clean' && at(40).result === 'clean' && at(1460).result === 'clean', 'a press on the beat is too clean, on either side of it');
  check(at(833).result === 'on' && at(1833).result === 'on', 'every beat has one, in every bar');
  check(at(333 - 150, 'wide').result === 'on' && at(333 - 100).result === 'off', 'WIDE doubles the window');
  check(at(20, 'wide').result === 'clean', 'WIDE still calls the beat clean where the beat is nearer');
  check(at(180).result === 'off', 'the front half of the beat is nothing');
  const sw = (t = 333, clock.swing());
  check(Math.abs(sw.beatMs - 500) < 1e-6 && sw.lateMs < 1, 'swing() reports the beat and the distance to the swung eighth');
});

group('ch4: volleys', (check) => {
  const STICKY = () => [seed('lucky', 13), seed('phoenix', 13), seed('diego', 13), seed('sticky', 12)];
  // Nobody on the grid: all six are thrown.
  {
    const m = ch4({ enemyIds: ['t_scat'] }); m.start();
    const e = enemyOf(m);
    const a = { cmd: 'skill', skill: 'chorus' };
    const plan = m.dodgePlan(e.uid, a);
    check(plan.volley && plan.hits.length === 6 && plan.knocked === 0, `six syllables with no drummer (${plan.hits.length}, ${plan.knocked})`);
    const hp = m.find('lucky').hp;
    const from = m.events.length;
    m.act(e.uid, { ...a, dodges: [1, 1, 1, 0, 1, 1] });
    const ev = lastOf(m, 'volley', from);
    check(ev && ev.throws.length === 6 && ev.throws.filter((x) => x.dodged).length === 5, 'one volley event with the six throws and what was dodged');
    check(hitsOf(m, from).length === 1 && m.find('lucky').hp < hp, 'the one that was not dodged lands');
    check(m.events.slice(from).filter((x) => x.type === 'volley').length === 1, 'a volley is one event');
  }
  // Sticky takes one for free.
  {
    const m = ch4({ enemyIds: ['t_scat'], party: STICKY() }); m.start();
    const e = enemyOf(m);
    const a = { cmd: 'skill', skill: 'chorus' };
    const plan = m.dodgePlan(e.uid, a);
    check(plan.hits.length === 5 && plan.knocked === 1, `Sticky knocks one down (${plan.hits.length})`);
    const from = m.events.length;
    m.act(e.uid, { ...a, dodges: [1, 1, 1, 1, 1] });
    check(textsOf(m, from).some((x) => /^CLANG\. One [A-Z_]+ leaves the air\.$/.test(x)), `and the log says CLANG (${textsOf(m, from).join(' / ')})`);
    check(textsOf(m, from).includes('Every syllable goes past.'), 'all dodged: nothing lands');
  }
  // And more for his accents since the last volley, three more at most.
  {
    const m = ch4({ enemyIds: ['t_scat'], party: STICKY() }); m.start();
    const sticky = m.find('sticky');
    const e = enemyOf(m);
    const grid = { id: (m.knownRiffs(sticky) || []).find((id) => riffs[id].grid) };
    check(!!grid.id, 'Sticky has a grid riff');
    sticky.amp = sticky.maxAmp;
    m.act('sticky', { cmd: 'riff', riff: grid.id, target: e.uid, taps: [1, 1, 1, 0, 0] });
    check(m.dodgePlan(e.uid, { cmd: 'skill', skill: 'chorus' }).hits.length === 3, 'two accents landed after the first: three syllables gone, three thrown');
    sticky.acted = false; sticky.amp = sticky.maxAmp;
    m.act('sticky', { cmd: 'riff', riff: grid.id, target: e.uid, taps: [1, 1, 1, 1, 1] });
    const a = { cmd: 'skill', skill: 'chorus' };
    check(m.dodgePlan(e.uid, a).hits.length === 2, 'never more than four gone');
    m.act(e.uid, a);
    check(m.dodgePlan(e.uid, { cmd: 'skill', skill: 'chorus' }).hits.length === 5, 'a volley spends the count');
  }
  // Sticky down: he knocks nothing.
  {
    const m = ch4({ enemyIds: ['t_scat'], party: STICKY() }); m.start();
    m.damage(m.find('sticky'), 9999, { scripted: true });
    check(m.dodgePlan(enemyOf(m).uid, { cmd: 'skill', skill: 'chorus' }).hits.length === 6, 'Sticky down: all six');
  }
});

// Part two's engine (CH04_DESIGN.md "Quantized, four ahead" to "Locked commands"), on test enemies.
const CH4B_ENEMIES = {
  t_quant: tEnemy({ name: 'Test Quant', stats: { hp: 5000, atk: 10, def: 6, spd: 5 }, traits: { quantized: true }, schedule: ['tick', 'tock', 'drop'],
    skills: { tick: { name: 'Tick', freq: 'PHYS', pow: 40 }, tock: { name: 'Tock', freq: 'PHYS', pow: 40 }, drop: { name: 'Drop', freq: 'PHYS', pow: 60, dodge: 'offgrid' } }, ai: [] }),
  t_reacher: tEnemy({ name: 'Test Reacher', stats: { hp: 5000, atk: 10, def: 6, spd: 5 },
    skills: { reach_out: { name: 'Reach', reach: true, fire: 'button', text: '{name} reaches for the button.' }, button: { name: 'The Button', freq: 'NOISE', pow: 10, status: 'UNPLUGGED' } },
    ai: [{ do: 'reach_out', target: 'random', weight: 1 }] }),
};
const ch4bdata = { ...ch4data, enemies: { ...ch4data.enemies, ...CH4B_ENEMIES } };
ch4bdata.makeSeed = (id, member = {}, opts = {}) => partySeed(ch4bdata, id, member, opts);
const ch4b = ({ party = [seed('lucky', 13)], enemyIds = ['t_quant'], encounter = {}, script = null, words = ['bzzzzt'], meter = 100, rng = calmRng } = {}) =>
  new BattleModel({ encounter: { enemies: enemyIds, ...encounter }, party, data: ch4bdata, rng, flags: {}, vars: {}, script, inventory: [], money: 4, meter, words });

group('ch4: part two engine', (check) => {
  // Quantized: the schedule loops, four ahead, and never slips.
  {
    const m = ch4b(); m.start();
    const e = enemyOf(m);
    const ahead = m.planFor(e, 4).map((x) => x.skill);
    check(JSON.stringify(ahead) === JSON.stringify(['tick', 'tock', 'drop', 'tick']), `four ahead, looping (${ahead})`);
    check(m.decide(e).skill === 'tick' && m.decide(e).skill === 'tock', 'the schedule plays in order');
    applyStatus(e, 'STUCK', 1);
    m.skipStep(e);
    check(m.planFor(e, 1).skill === 'tick', 'a lost turn is a step skipped: drop is gone, tick comes on time');
  }
  // BZZZZT strikes the next step through; that turn has nothing in it, and the one after comes on time.
  {
    const m = ch4b(); m.start();
    const e = enemyOf(m);
    let from = m.events.length;
    m.act('lucky', { cmd: 'noise', word: 'bzzzzt', target: e.uid });
    check(textsOf(m, from).includes('Tick is struck through.') && m.planFor(e, 4)[0].struck === true, `BZZZZT strikes the next step (${textsOf(m, from)})`);
    const a = m.decide(e);
    check(a.cmd === 'wait' && a.struck === true, 'the struck step is a turn with nothing in it');
    check(m.decide(e).skill === 'tock', 'and the next step is on time');
    check(hitsOf(m, from).filter((h) => h.target === e.uid).length === 0, 'BZZZZT does no damage');
  }
  // Against nothing announced it is gray.
  {
    const m = ch4b({ enemyIds: ['t_thrower'] }); m.start();
    const w = m.noiseMenu ? m.noiseMenu('lucky').find((x) => x.id === 'bzzzzt') : null;
    check(!w || (w.disabled && w.reason === 'Nothing to cancel.'), `BZZZZT is gray with nothing to cancel (${JSON.stringify(w)})`);
  }
  // A reach: announced on one turn, fired on the next, withdrawn by BZZZZT.
  {
    const m = ch4b({ enemyIds: ['t_reacher'] }); m.start();
    const e = enemyOf(m);
    let from = m.events.length;
    const d0 = m.decide(e);
    m.act(e.uid, d0);
    check(textsOf(m, from).includes('Test Reacher reaches for the button.') && !!e.reach && m.planFor(e, 1).reach === true, `the reach is announced (${JSON.stringify(d0)} ${textsOf(m, from)} ${JSON.stringify(e.reach)})`);
    const fire = m.decide(e);
    check(fire.skill === 'button' && fire.reached === true && !e.reach, 'and fires on its next turn');
    m.act(e.uid, m.decide(e));
    from = m.events.length;
    m.act('lucky', { cmd: 'noise', word: 'bzzzzt', target: e.uid });
    check(!e.reach, 'BZZZZT withdraws a reach');
  }
  // Off the grid: a press on his mark is a crit; with no drummer in thirteen there is no dodge.
  {
    const m = ch4b({ party: [seed('lucky', 13), seed('sticky', 12)] }); m.start();
    const e = enemyOf(m);
    const a = { cmd: 'skill', skill: 'drop', target: ['lucky'] };
    const plan = m.dodgePlan(e.uid, a);
    check(plan && plan.hits.length === 1 && plan.hits[0].can === true, 'with Sticky up, the offgrid hit can be dodged');
    let from = m.events.length;
    m.act(e.uid, { ...a, dodges: [-1] });
    check(textsOf(m, from).includes('On the grid. That is his grid.') && hitsOf(m, from).some((h) => h.crit), 'a press on his grid: it lands and is a crit');
    from = m.events.length;
    m.act(e.uid, { ...a, dodges: [1] });
    check(missesOf(m, from).length === 1, 'a press off his grid dodges');
    const solo = ch4b(); solo.start();
    const p2 = solo.dodgePlan(enemyOf(solo).uid, { cmd: 'skill', skill: 'drop', target: ['lucky'] });
    check(p2 && p2.hits[0].can === false, 'with nobody in thirteen, no dodge is offered');
    from = solo.events.length;
    solo.act(enemyOf(solo).uid, { cmd: 'skill', skill: 'drop', target: ['lucky'] });
    check(textsOf(solo, from).includes('Nobody is counting thirteen.'), '"Nobody is counting thirteen."');
  }
  // The cycle judge: every loud band action reaches the script with its judgment; silent ones do not.
  {
    const heard = [];
    const m = ch4b({ enemyIds: ['t_thrower'], encounter: { judge: 'cycle' }, script: { onCycle: (model, actor, action, res) => heard.push(`${action.cmd}:${res.cycle}`) } });
    m.start();
    const t = enemyOf(m).uid;
    m.act('lucky', { cmd: 'strum', target: t, cycle: 'clean' });
    m.find('lucky').acted = false;
    m.act('lucky', { cmd: 'tune' });
    check(JSON.stringify(heard) === JSON.stringify(['strum:clean']), `STRUM is judged and TUNE is not (${heard})`);
  }
  // Strikes clamp to three lamps.
  {
    const m = ch4b({ enemyIds: ['t_thrower'] }); m.start();
    const from = m.events.length;
    check(m.setStrikes(2) === 2 && m.setStrikes(7) === 3 && m.setStrikes(-1) === 0, 'setStrikes holds 0 to 3');
    check(m.events.slice(from).filter((e) => e.type === 'strike').length === 3, 'each is an event for the table');
  }
  // UNPLUGGED closes RIFF and NOISE for a round; STRUM still plays.
  {
    const m = ch4b({ enemyIds: ['t_thrower'] }); m.start();
    applyStatus(m.find('lucky'), 'UNPLUGGED', 1);
    check(m.lockFor(m.find('lucky'), { cmd: 'riff' }) === 'UNPLUGGED' && m.lockFor(m.find('lucky'), { cmd: 'noise' }) === 'UNPLUGGED' && !m.lockFor(m.find('lucky'), { cmd: 'strum' }), 'UNPLUGGED: RIFF and NOISE closed, STRUM open');
  }
  // The embargo comes from the save: RIFF is gray in every fight, "The contract."
  {
    const gs = new GameState({ characters, items, equipment, start }, null).newGame();
    gs.flags.embargo = true;
    const m = buildBattle({ state: gs, data, encounterId: 'hub_goose', rng: makeRng(3) });
    check(m.lockFor(m.find('lucky'), { cmd: 'riff' }) === 'The contract.', 'flags.embargo: RIFF is "The contract."');
    const m2 = buildBattle({ state: new GameState({ characters, items, equipment, start }, null).newGame(), data, encounterId: 'hub_goose', rng: makeRng(3) });
    check(!m2.lockFor(m2.find('lucky'), { cmd: 'riff' }), 'and without it RIFF is open');
  }
  // The clock: the offgrid press and the cycle judge, in thirteen at 120.
  {
    let t = 0;
    const clock = new BeatClock({ bpm: 120, beatsPerBar: 4, now: () => t });
    const info = () => clock.read();
    t = 0;
    check(clock.judgeCycle('normal').result === 'on', 'the downbeat is an accent for the cycle judge');
    check(clock.judgeOffGrid('normal').result !== 'on', 'but not a dodge: his downbeat does not count');
    const marks = clock.quarterMarks(info());
    check(marks.length === 4 && marks[0] === 0, `four marks a bar (${marks})`);
  }
});

group('ch4: PRACTICE (the twenty-two tier 2 nodes)', (check) => {
  const practice = readJson(path.join(DATA, 'practice.json'));
  const tier2 = [];
  for (const [who, branches] of Object.entries(practice.members)) for (const b of branches) for (const n of b.nodes) if (n.tier === 2 && b.id !== 'synth') tier2.push({ who, ...n });
  check(tier2.length === 22, `twenty-two tier 2 nodes: ${tier2.length}`);
  const big = ['t_wall'];
  const wall = { t_wall: tEnemy({ name: 'Test Wall', stats: { hp: 9000, atk: 10, def: 6, spd: 1 }, weak: ['LOW'], resist: ['HIGH'] }), t_wall2: tEnemy({ name: 'Test Wall Two', stats: { hp: 9000, atk: 10, def: 6, spd: 1 } }) };
  const d = { ...ch4data, enemies: { ...ch4data.enemies, ...wall } };
  d.makeSeed = (id, member = {}, opts = {}) => partySeed(d, id, member, opts);
  const mk = ({ party, enemyIds = big, rng = calmRng, meter = null, money = 10, inventory = [], vars = {} }) => {
    const m = new BattleModel({ encounter: { enemies: enemyIds }, party, data: d, rng, meter, flags: {}, vars, inventory, money });
    m.start();
    for (const c of m.party()) c.amp = c.maxAmp = 99;
    return m;
  };
  const dmgOf = (m, from, uid = null) => m.events.slice(from).filter((e) => e.type === 'damage' && !e.miss && (!uid || e.target === uid)).map((e) => e.amount);
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const own = (id, level, nodes) => seed(id, level, { nodes });

  // Loud, Not Right: 70%, and it cannot miss at Punk 2.
  {
    const miss = mk({ party: [own('lucky', 13, ['loud_not_right'])], rng: { ...calmRng, chance: (p) => p >= 80 } });
    let from = miss.events.length;
    miss.act('lucky', { cmd: 'riff', riff: 'loud_not_right', target: miss.living('enemy')[0].uid });
    check(dmgOf(miss, from).length === 0 && miss.find('lucky').amp === 91, 'Loud, Not Right: a 70% roll that fails is a miss, and 8 AMP');
    const sure = mk({ party: [own('lucky', 13, ['loud_not_right'])], rng: { ...calmRng, chance: (p) => p >= 80 }, meter: 60 });
    check(sure.toonLevel >= 2, `the room is at Punk ${sure.toonLevel}`);
    from = sure.events.length;
    sure.act('lucky', { cmd: 'riff', riff: 'loud_not_right', target: sure.living('enemy')[0].uid });
    check(dmgOf(sure, from).length === 1, 'at Punk 2 it cannot miss');
  }
  // Drop Tune: HIGH and LOW, whichever is better against the target.
  {
    const m = mk({ party: [own('lucky', 13, ['drop_tune', 'palm_mute'])] });
    const e = m.living('enemy')[0];
    let from = m.events.length;
    m.act('lucky', { cmd: 'riff', riff: 'drop_tune', target: e.uid });
    const drop = dmgOf(m, from)[0];
    m.find('lucky').acted = false; from = m.events.length;
    m.act('lucky', { cmd: 'riff', riff: 'power_chord', target: e.uid });
    const chord = dmgOf(m, from)[0];
    check(drop > chord * 3, `Drop Tune reads the wall's LOW weakness, not its HIGH resistance (${drop} against a Power Chord's ${chord})`);
  }
  // Inner Truth: by Lucky's look.
  {
    const hit = (mood) => {
      const m = mk({ party: [own('lucky', 13, ['inner_truth'])], enemyIds: ['t_wall2'] });
      const l = m.find('lucky');
      if (mood === 'rage') l.moodLock = 'rage';
      if (mood === 'deflated') l.moodLock = 'deflated';
      m.updateMood(l);
      const from = m.events.length;
      m.act('lucky', { cmd: 'riff', riff: 'inner_truth', target: m.living('enemy')[0].uid });
      return dmgOf(m, from)[0];
    };
    const [calm, dull, rage] = [hit('calm'), hit('deflated'), hit('rage')];
    check(calm < dull && dull < rage, `Inner Truth: pastel ${calm}, dull ${dull}, magenta ${rage}`);
  }
  // Hum: free, everyone, 3 AMP back, and no letters.
  {
    const m = new BattleModel({ encounter: { enemies: ['t_wall', 't_wall2'] }, party: [own('lucky', 13, ['hum'])], data: d, rng: calmRng, flags: {}, vars: {}, inventory: [], money: 4, noise: { ...SHH, letters: 0 } });
    m.start();
    const l = m.find('lucky'); l.amp = 5;
    const from = m.events.length;
    m.act('lucky', { cmd: 'riff', riff: 'hum' });
    check(dmgOf(m, from).length === 2 && l.amp === 8 && m.noise.letters === 0, `Hum: both walls, AMP 5 to ${l.amp}, ${m.noise.letters} letters`);
  }
  // Mach 2 and Biomass.
  {
    const m = mk({ party: [own('lucky', 13, ['mach_2', 'biomass'])] });
    const l = m.find('lucky');
    const meter = m.meter;
    m.act('lucky', { cmd: 'riff', riff: 'mach_2' });
    check(hasStatus(l, 'TEMPO_UP') && m.meter >= meter + 6, 'Mach 2: TEMPO UP and Punk');
    l.acted = false; l.hp = 10; applyStatus(l, 'OUT_OF_TUNE', 3);
    m.act('lucky', { cmd: 'riff', riff: 'biomass' });
    check(l.hp === 10 + Math.floor(l.maxHp * 0.3) && !hasStatus(l, 'OUT_OF_TUNE') && !hasStatus(l, 'TEMPO_UP'), `Biomass: heals 30% (${l.hp}) and sheds every status`);
  }
  // Sub Drop: everyone, and TEMPO UP comes off.
  {
    const m = mk({ party: [own('phoenix', 13, ['sub_drop'])], enemyIds: ['t_wall', 't_wall2'] });
    for (const e of m.living('enemy')) applyStatus(e, 'TEMPO_UP', 3);
    const from = m.events.length;
    m.act('phoenix', { cmd: 'riff', riff: 'sub_drop' });
    check(dmgOf(m, from).length === 2 && m.living('enemy').every((e) => !hasStatus(e, 'TEMPO_UP')), 'Sub Drop hits both and strips TEMPO UP');
  }
  // Security Deposit: a dollar is POW 60, five at most, and never more than the band has.
  {
    const pay = (dollars, money = 10) => {
      const m = mk({ party: [own('phoenix', 13, ['security_deposit'])], enemyIds: ['t_wall2'], money });
      const from = m.events.length;
      const a = { cmd: 'riff', riff: 'security_deposit', target: m.living('enemy')[0].uid };
      if (dollars !== undefined) a.dollars = dollars;
      m.act('phoenix', a);
      return { dmg: sum(dmgOf(m, from)), spent: m.moneySpent };
    };
    const one = pay(1); const five = pay(5); const nine = pay(9); const none = pay(0); const broke = pay(5, 2); const unasked = pay(undefined);
    check(one.spent === 1 && five.spent === 5 && five.dmg > one.dmg * 4, `Security Deposit: $1 does ${one.dmg}, $5 does ${five.dmg}`);
    check(nine.spent === 5 && none.spent === 0 && none.dmg === 0 && broke.spent === 2 && unasked.spent === 5, 'five at most, nothing for nothing, and never more than the band fund');
  }
  // Time Signature Change: two names on this round's SETLIST trade places.
  {
    const m = mk({ party: [own('phoenix', 13, ['time_signature_change']), seed('lucky', 13)], enemyIds: ['t_wall', 't_wall2'] });
    let turn = m.advance();
    while (turn && turn.actor.id !== 'phoenix') { m.act(turn.actor.uid, { cmd: 'tune' }); turn = m.advance(); }
    const next = m.upNext().map((c) => c.uid);
    check(next.length >= 2, `somebody is still to come after Phoenix (${next.join()})`);
    const pair = [next[0], next[next.length - 1]];
    m.act('phoenix', { cmd: 'riff', riff: 'time_signature_change', swap: pair });
    const after = m.upNext().map((c) => c.uid);
    check(after[0] === pair[1] && after[after.length - 1] === pair[0], `the two trade places (${next.join()} -> ${after.join()})`);
    const amp = m.find('phoenix').amp;
    m.find('phoenix').acted = false;
    check(m.act('phoenix', { cmd: 'riff', riff: 'time_signature_change', swap: ['phoenix', 'nobody'] }) === false && m.find('phoenix').amp === amp, 'a pair that is not still to come is refused, and costs nothing');
  }
  // Officially: every status on everyone ends.
  {
    const m = mk({ party: [own('phoenix', 13, ['officially']), seed('lucky', 13)] });
    const e = m.living('enemy')[0];
    applyStatus(e, 'TEMPO_UP', 3); applyStatus(e, 'SLIMED', 3); applyStatus(m.find('lucky'), 'OUT_OF_TUNE', 3); applyStatus(m.find('phoenix'), 'DEADPAN', 3);
    m.act('phoenix', { cmd: 'riff', riff: 'officially' });
    check(!(e.status || []).length && !(m.find('lucky').status || []).length && !(m.find('phoenix').status || []).length, 'Officially: nothing is wrong with anyone');
  }
  // No Solo: +40 for each bandmate who has already acted this round.
  {
    const play = (acted) => {
      const m = mk({ party: [own('diego', 13, ['no_solo']), seed('lucky', 13), seed('phoenix', 13)], enemyIds: ['t_wall2'] });
      if (acted > 0) m.find('lucky').acted = true;
      if (acted > 1) m.find('phoenix').acted = true;
      const from = m.events.length;
      m.act('diego', { cmd: 'riff', riff: 'no_solo' });
      return dmgOf(m, from)[0];
    };
    const [a0, a1, a2] = [play(0), play(1), play(2)];
    check(a0 < a1 && a1 < a2, `No Solo: ${a0}, ${a1}, ${a2} as the band plays first`);
  }
  // Rhythm Guitar: Lucky's GUITAR riffs gain 15% while Diego stands.
  {
    const chord = (nodes, down = false, riff = 'power_chord') => {
      const m = mk({ party: [seed('lucky', 13), own('diego', 13, nodes)], enemyIds: ['t_wall2'] });
      if (down) m.damage(m.find('diego'), 9999, { scripted: true });
      const from = m.events.length;
      m.act('lucky', { cmd: 'riff', riff, target: m.living('enemy')[0].uid });
      return dmgOf(m, from)[0];
    };
    const base = chord([]); const with15 = chord(['rhythm_guitar']);
    check(with15 === Math.floor(base * RHYTHM_GUITAR_MULT) || Math.abs(with15 - base * RHYTHM_GUITAR_MULT) <= 1, `Rhythm Guitar: ${base} becomes ${with15}`);
    check(chord(['rhythm_guitar'], true) === base, 'not while Diego is down');
    check(chord(['rhythm_guitar'], false, 'headache') === chord([], false, 'headache'), 'and not a VOICE riff');
  }
  // Heavy Aura and Brothers.
  {
    const m = mk({ party: [own('diego', 13, ['heavy_aura', 'brothers']), seed('lucky', 13)] });
    const e = m.living('enemy')[0];
    const atk = m.eff(e).atk;
    m.act('diego', { cmd: 'riff', riff: 'heavy_aura', target: e.uid });
    check(hasStatus(e, 'HEAVY_AURA') && m.eff(e).atk === Math.floor(atk * 0.75), `Heavy Aura: ATK ${atk} to ${m.eff(e).atk}`);
    m.find('diego').acted = false;
    m.act('diego', { cmd: 'riff', riff: 'brothers' });
    check(m.party().every((c) => hasStatus(c, 'TEMPO_UP')), 'Brothers: TEMPO UP on the band');
  }
  // Sorry About Your Divorce and Math Test.
  {
    const m = mk({ party: [own('diego', 13, ['sorry_about_your_divorce', 'math_test'])] });
    const e = m.living('enemy')[0];
    applyStatus(e, 'TEMPO_UP', 3); applyStatus(e, 'BASS_UP', 3);
    m.act('diego', { cmd: 'riff', riff: 'sorry_about_your_divorce', target: e.uid });
    check(!hasStatus(e, 'TEMPO_UP') && !hasStatus(e, 'BASS_UP') && hasStatus(e, 'DAZED'), 'Sorry About Your Divorce: the buffs come off, and on a 50% roll that lands, the next turn');
    const unlucky = mk({ party: [own('diego', 13, ['sorry_about_your_divorce'])], rng: failRng });
    unlucky.act('diego', { cmd: 'riff', riff: 'sorry_about_your_divorce', target: unlucky.living('enemy')[0].uid });
    check(!hasStatus(unlucky.living('enemy')[0], 'DAZED'), 'and on one that does not, only the buffs');
    m.find('diego').acted = false;
    m.act('diego', { cmd: 'riff', riff: 'math_test', target: e.uid });
    check(hasStatus(e, 'OUT_OF_TUNE') && hasStatus(e, 'TEMPO_DOWN'), 'Math Test: OUT OF TUNE and TEMPO DOWN');
  }
  // Lands On Its Feet: once a fight.
  {
    const m = mk({ party: [own('sticky', 12, ['lands_on_its_feet']), seed('lucky', 13)] });
    const st = m.find('sticky');
    m.damage(st, 9999, { by: m.living('enemy')[0].uid });
    check(st.hp === 1 && !st.ko, 'Lands On Its Feet: a killing hit leaves Sticky at 1 HP');
    m.damage(st, 9999, { by: m.living('enemy')[0].uid });
    check(st.ko === true, 'once a fight');
  }
  // Polyrhythm: again at the end of the round, at half.
  {
    const m = mk({ party: [own('sticky', 12, ['polyrhythm'])], enemyIds: ['t_wall2'] });
    let from = m.events.length;
    m.act('sticky', { cmd: 'riff', riff: 'polyrhythm', target: m.living('enemy')[0].uid });
    const first = dmgOf(m, from)[0];
    from = m.events.length;
    m.endRound();
    const again = dmgOf(m, from)[0];
    check(again > 0 && again < first && again >= Math.floor(first / 2) - 2, `Polyrhythm: ${first}, then ${again} as the round ends`);
    from = m.events.length;
    m.endRound();
    check(dmgOf(m, from).length === 0, 'once');
  }
  // Smother and Stomp: silent, and Smother deafens.
  {
    const m = new BattleModel({ encounter: { enemies: ['t_wall2'] }, party: [own('sticky', 12, ['smother', 'stomp'])], data: d, rng: calmRng, flags: {}, vars: {}, inventory: [], money: 4, noise: { ...SHH, letters: 0 } });
    m.start();
    const st = m.find('sticky'); st.amp = st.maxAmp = 99;
    const e = m.living('enemy')[0];
    m.act('sticky', { cmd: 'riff', riff: 'smother', target: e.uid });
    check(hasStatus(e, 'DEAF') && m.noise.letters === 0, 'Smother: DEAF, and no letters');
    st.acted = false;
    const from = m.events.length;
    m.act('sticky', { cmd: 'riff', riff: 'stomp', target: e.uid });
    check(dmgOf(m, from).length === 1 && m.noise.letters === 0, 'Stomp: a hit, and no letters');
  }
  // Baker's Dozen: every thirteenth item is not used up.
  {
    const m = mk({ party: [own('sticky', 12, ['bakers_dozen']), seed('lucky', 13)], inventory: [{ id: 'pizza_slice', qty: 3 }], vars: { itemsUsed: 11 } });
    m.act('lucky', { cmd: 'item', item: 'pizza_slice', target: 'lucky' });
    check(m.inventory[0].qty === 2 && m.vars.itemsUsed === 12, 'the twelfth item is used up');
    m.find('lucky').acted = false;
    m.act('lucky', { cmd: 'item', item: 'pizza_slice', target: 'lucky' });
    check(m.inventory[0].qty === 2 && m.vars.itemsUsed === 13 && m.itemsUsed.length === 1, "Baker's Dozen: the thirteenth is still there");
    const plain = mk({ party: [seed('sticky', 12), seed('lucky', 13)], inventory: [{ id: 'pizza_slice', qty: 3 }], vars: { itemsUsed: 12 } });
    plain.act('lucky', { cmd: 'item', item: 'pizza_slice', target: 'lucky' });
    check(plain.inventory[0].qty === 2, 'without the node the thirteenth is an item like any other');
  }
  // The Transfer (docs/MANUAL_SECRETS_DESIGN.md): shown to Fare Compliance, they leave. Full XP, no money. Nobody else reads it.
  {
    const m = mk({ party: [seed('lucky', 13)], enemyIds: ['fare'], inventory: [{ id: 'transfer', qty: 1 }], money: 10 });
    const e = m.living('enemy')[0];
    check(m.itemTargets('transfer').length === 1 && m.itemTargets('transfer')[0].uid === e.uid && m.targetsFor('lucky', 'item', 'transfer').mode === 'enemy', 'the Transfer is shown to Fare Compliance');
    m.act('lucky', { cmd: 'item', item: 'transfer', target: e.uid });
    check(m.inventory[0].qty === 0 && e.fled && m.ended && m.result === 'win', 'they read it and leave, and the fight is won');
    check(m.rewards.xp === e.xp && e.xp > 0 && (m.rewards.money || 0) === 0 && m.events.some((ev) => ev.type === 'text' && /reads it twice/.test(ev.text)), 'full XP, no money, and the line says they read it twice');
    const two = mk({ party: [seed('lucky', 13)], enemyIds: ['fare_senior', 'fare_trainee'], inventory: [{ id: 'transfer', qty: 1 }] });
    check(two.itemTargets('transfer').map((t) => t.id).join() === 'fare_senior', 'with a trainee along, it is shown to the senior');
    two.act('lucky', { cmd: 'item', item: 'transfer', target: 'fare_senior' });
    check(two.ended && two.result === 'win' && two.events.some((ev) => ev.type === 'text' && /follows\.$/.test(ev.text)), 'and the trainee follows');
    const other = mk({ party: [seed('lucky', 13)], inventory: [{ id: 'transfer', qty: 1 }] });
    check(other.itemTargets('transfer').length === 0, 'nobody else reads it');
    other.act('lucky', { cmd: 'item', item: 'transfer', target: other.living('enemy')[0].uid });
    check(other.inventory[0].qty === 1 && !other.ended, 'and it is not used up on them');
  }
  // Duct Tape: the next hit on one ally is absorbed.
  {
    const m = mk({ party: [own('sticky', 12, ['duct_tape']), seed('lucky', 13)] });
    const l = m.find('lucky'); const e = m.living('enemy')[0];
    m.act('sticky', { cmd: 'riff', riff: 'duct_tape', target: 'lucky' });
    check(hasStatus(l, 'TAPED'), 'Duct Tape goes on');
    const hp = l.hp;
    m.act(e.uid, { cmd: 'skill', skill: 'poke', target: ['lucky'] });
    check(l.hp === hp && !hasStatus(l, 'TAPED'), 'the next hit is absorbed, and the tape is spent');
    m.act(e.uid, { cmd: 'skill', skill: 'poke', target: ['lucky'] });
    check(l.hp < hp, 'the one after lands');
  }
  // Every tier 2 riff is in its owner's list at its price once the node is owned.
  for (const n of tier2.filter((x) => x.riff)) {
    const m = mk({ party: [own(n.who, 13, [n.id])] });
    const row = m.riffMenu(n.who).find((r) => r.id === n.riff);
    check(!!row, `${n.id}: in ${n.who}'s RIFF list`);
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

// ---------------------------------------------------------------------------------------------
// Chapter 4, part one: the fights from the Strip to the opening round (docs/chapters/CH04_DESIGN.md "Battles").
// The band is the save Chapter 3 ends on (tests/fixtures/ch04_start.json), healed, at the level asked for; Sticky is
// one behind, as he is in that save.
const CH4_START = readJson(path.join(ROOT, 'tests', 'fixtures', 'ch04_start.json'));
function ch4State({ level = 13, flags = {}, inv = [{ id: 'coffee', qty: 2 }, { id: 'green_drink', qty: 2 }], sticker = null } = {}) {
  const gs = new GameState({ characters, items, equipment, start }, null).newGame();
  gs.fromJSON(JSON.parse(JSON.stringify(CH4_START)));
  // At the level the save is on, the save's own XP stands (926 at 13: the four chokepoints make 14).
  for (const mm of gs.party.members) { const l = mm.id === 'sticky' ? level - 1 : level; if (mm.level !== l) { mm.level = l; mm.xp = characters.xpTable[l - 1]; } }
  if (sticker) gs.party.equip('lucky', sticker);
  gs.party.healAll();
  gs.inventory.fromJSON(inv);
  Object.assign(gs.flags, flags);
  return gs;
}
const MELT4 = [{ who: 'phoenix', id: 'MELTING' }];
const ch4Battle = (encounterId, { state = ch4State(), rng = makeRng(7), difficulty, field = null } = {}) => buildBattle({ state, data, encounterId, rng, difficulty, fieldStatus: field });
/**
 * A band of four in Chapter 4: Sticky on the grid and Lucky's swing each land at `p`, Phoenix and Diego play their
 * best riff, Diego heals whoever is under 45% (`heal`), talks to what can be talked to (`talk`) and asks the question
 * when it is on the menu (`ask`).
 */
function ch4Policy({ p = 0.6, heal = true, talk = false, ask = false, rng = makeRng(1) } = {}) {
  return (m, me) => {
    const foes = m.targetable('enemy');
    if (!foes.length) return { cmd: 'tune' };
    const lowest = foes.slice().sort((a, c) => a.hp - c.hp)[0];
    const riff = (id) => m.riffMenu(me.uid).find((e) => e.id === id && !e.disabled);
    const weakest = m.living('party').slice().sort((a, c) => a.hp / a.maxHp - c.hp / c.maxHp)[0];
    if (me.id === 'diego') {
      const q = ask && lowest.id === 'ppp_man' && !m.lockFor(me, { cmd: 'talk' }) ? m.talkMenu(me.uid, lowest.uid).find((e) => e.id === 'connected') : null;
      if (q) return { cmd: 'talk', target: lowest.uid, handle: q.id };
      if (talk && lowest.talk) { const h = (m.talkState(lowest).handles || []).find((x) => x.fit); if (h) return { cmd: 'talk', target: lowest.uid, handle: h.id }; }
      if (heal && weakest && weakest.hp / weakest.maxHp < 0.45 && riff('positive_vibration')) return { cmd: 'riff', riff: 'positive_vibration', target: weakest.uid };
    }
    const aloft = lowest.traits && lowest.traits.aloft && !hasStatus(lowest, 'SAGGING');
    if (me.id === 'sticky') return riff('thirteen_eight') ? { cmd: 'riff', riff: 'thirteen_eight', target: lowest.uid, taps: gridTaps(rng, p) } : { cmd: 'strum', target: lowest.uid };
    if (me.id === 'lucky') {
      if (aloft && riff('power_chord')) return { cmd: 'riff', riff: 'power_chord', target: lowest.uid };
      if (riff('guitar_swing')) return { cmd: 'riff', riff: 'guitar_swing', target: lowest.uid, timing: rng.float() < p ? 'on' : 'off' };
    }
    if (me.id === 'phoenix' && riff('root_note') && me.amp >= 7) return { cmd: 'riff', riff: 'root_note', target: lowest.uid };
    if (me.id === 'diego' && riff('heavy') && me.amp >= 9) return { cmd: 'riff', riff: 'heavy', target: lowest.uid };
    return { cmd: 'strum', target: lowest.uid };
  };
}
/**
 * `run`, with the dodges a scene would collect: each hit of a move with a dodge is dodged at `dodge`. `choose` answers
 * a prompt (an index or `(m) => index`). `until(m, turn)` stops before a turn and returns it.
 */
function run4(m, policy = () => ({ cmd: 'tune' }), { dodge = 0, choose = 1, rng = makeRng(2), maxRounds = 40, until = null } = {}) {
  if (m.round === 0) m.start();
  let guard = 0;
  while (!m.ended) {
    const t = m.advance();
    if (!t) break;
    if (t.prompt) { t.prompt.resolve(typeof choose === 'function' ? choose(m) : choose); continue; }
    if (until && until(m, t)) return t;
    const a = t.needsInput ? policy(m, t.actor) : m.decide(t.actor);
    if (!t.needsInput) { const plan = m.dodgePlan(t.actor.uid, a); if (plan) a.dodges = plan.hits.map(() => rng.float() < dodge); }
    if (!m.act(t.actor.uid, a)) m.act(t.actor.uid, { cmd: 'tune' });
    if (++guard > maxRounds * 20 || m.round > maxRounds) throw new Error(`run4: guard tripped at round ${m.round}`);
  }
  return null;
}
const tune = () => ({ cmd: 'tune' });
const barOf = (m, id) => m.enemies().find((e) => e.id === id).bar.value;

group('ch4: the Strip and the grounds', (check) => {
  // The pack rule: Pack Hunt hits harder for every other scooter standing.
  const packHit = (n) => {
    const m = ch4({ party: [seed('sticky', 12)], enemyIds: Array(n).fill('feral_scooter'), rng: calmRng }); m.start();
    const from = m.events.length;
    m.act(m.enemies()[0].uid, { cmd: 'skill', skill: 'pack_hunt', target: [m.find('sticky').uid] });
    return hitsOf(m, from)[0].amount;
  };
  const [one, two, three] = [1, 2, 3].map(packHit);
  check(one < two && two < three, `Pack Hunt: ${one} alone, ${two} with one other, ${three} with two`);
  check(enemies.feral_scooter.skills.pack_hunt.powPerKin > 0 && enemies.feral_scooter.dog === false, 'the scooter has the pack rule and no voice');
  {
    const m = ch4Battle('ch04_scooters', { state: ch4State(), field: MELT4 }); m.start();
    check(toastsOf(m).some((t) => /every other scooter standing/.test(t)) && m.flags.ch04_packTaught === true, 'the first scooter fight says the pack rule');
    check(hasStatus(m.find('phoenix'), 'MELTING'), 'Phoenix starts it MELTING');
    const st = ch4State({ flags: { ch04_packTaught: true } });
    const m2 = ch4Battle('ch04_scooters_ambassador', { state: st }); m2.start();
    check(!toastsOf(m2).some((t) => /every other scooter/.test(t)), 'the second one does not say it again');
    check(m2.enemies().map((e) => e.id).sort().join() === 'brand_ambassador,feral_scooter,feral_scooter', 'two scooters and a Brand Ambassador');
  }
  // What the four chokepoints pay.
  for (const [id, xp, money] of [['ch04_scooters', 30, 9], ['ch04_scooters_ambassador', 30, 9], ['ch04_checkers', 35, 11], ['ch04_hype', 35, 11]]) {
    const m = ch4Battle(id, { state: ch4State({ level: 14 }) });
    run4(m, ch4Policy({ p: 1 }));
    check(m.result === 'win' && m.rewards.xp === xp && m.rewards.money === money, `${id}: ${m.rewards && m.rewards.xp} XP, $${m.rewards && m.rewards.money}`);
  }
  check(CH4_START.party[0].level === 13 && CH4_START.party[0].xp + 30 + 30 + 35 + 35 >= characters.xpTable[13], 'the four chokepoints put a level 13 band at 14 for the opening round');

  // WRONG COLOR closes ITEM, with the reason, until the end of the next round.
  {
    const m = ch4Battle('ch04_checkers', { state: ch4State({ level: 14 }), rng: calmRng }); m.start();
    const lucky = m.find('lucky');
    const checker = m.enemies()[0];
    check(checker.armored === true, 'the Checker is ARMORED');
    m.act(checker.uid, { cmd: 'skill', skill: 'wrong_color', target: [lucky.uid] });
    const item = m.commands(lucky.uid).find((c) => c.id === 'item');
    check(hasStatus(lucky, 'WRONG_COLOR') && m.lockFor(lucky, { cmd: 'item' }) === 'That wristband does not get items.', 'Wrong Color: ITEM is closed, with the reason');
    check(!!item && item.disabled === true, 'ITEM is gray on the command list');
    check(m.lockFor(m.find('diego'), { cmd: 'item' }) === null, 'and only for whoever is wearing it');
    check(toastsOf(m).includes('WRONG COLOR closes ITEM until the end of the next round.'), 'the first one says what it closed');
    check(STATUS.WRONG_COLOR.turns === 2 && STATUS.WRONG_COLOR.tick === 'round', 'it lasts to the end of the next round');
    // Scan takes aim; Deny is the shot.
    const from = m.events.length;
    m.act(m.enemies()[1].uid, { cmd: 'skill', skill: 'scan_band', target: [lucky.uid] });
    check(!!m.enemies()[1].lock && m.enemies()[1].lock.fire === 'deny' && hasStatus(lucky, 'TARGETED') && hitsOf(m, from).length === 0, 'Scan takes aim: Deny comes next turn');
  }

  // The Ad Blimp: aloft. PHYS goes under it until a NOISE hit or a crit makes it sag.
  {
    const m = ch4Battle('ch04_ad_blimp', { state: ch4State(), rng: calmRng }); m.start();
    const b = m.enemies()[0];
    const lucky = m.find('lucky'); const sticky = m.find('sticky');
    check(toastsOf(m).some((t) => /PHYS does not reach it/.test(t)) && m.setlistNote && m.setlistNote.text === 'BANNER: NOW LEASING', 'the toast, and the banner on the SETLIST');
    let from = m.events.length;
    m.act(sticky.uid, { cmd: 'strum', target: b.uid });
    check(hitsOf(m, from).length === 0 && textsOf(m, from).includes('It goes under the blimp.') && b.hp === b.maxHp, 'a PHYS strum goes under the blimp');
    check(saysOf(m, from).some((s) => /higher than that/.test(s)), 'Phoenix says so, once');
    from = m.events.length;
    m.act(lucky.uid, { cmd: 'riff', riff: 'power_chord', target: b.uid });
    check(hitsOf(m, from).length === 1 && !hasStatus(b, 'SAGGING'), 'a HIGH riff reaches it and does not bring it down');
    from = m.events.length;
    m.act(lucky.uid, { cmd: 'riff', riff: 'guitar_swing', target: b.uid, timing: 'off' });
    check(hitsOf(m, from).length === 0, 'an off-beat swing is PHYS: under it');
    m.act(sticky.uid, { cmd: 'riff', riff: 'thirteen_eight', target: b.uid, taps: [true, false, false, false, false] });
    check(hasStatus(b, 'SAGGING') && textsOf(m).includes('The Ad Blimp sags. It is in reach.'), 'a NOISE hit makes it SAG');
    from = m.events.length;
    m.act(sticky.uid, { cmd: 'strum', target: b.uid });
    check(hitsOf(m, from).length === 1, 'and PHYS reaches it');
    check(STATUS.SAGGING.turns === 2, 'for the rest of this round and the next');
    // The banner is its next move.
    check(['now_leasing', 'drift', 'act_now', 'limited_time', 'drift', 'act_now', 'now_leasing'].join() === [1, 2, 3, 4, 5, 6, 7].map(bannerFor).join(), 'the banners, by round');
    const a = m.decide(b);
    check(a.skill === 'now_leasing', `round 1 it flies NOW LEASING (${a.skill})`);
    m.act(b.uid, a);
    check(hasStatus(b, 'LEASING'), 'NOW LEASING: its DEF is up');
    const m2 = ch4Battle('ch04_ad_blimp', { state: ch4State() });
    const seen = [];
    run4(m2, tune, { until: (mm, t) => { if (t.actor.id === 'ad_blimp') seen.push(`${mm.round}:${mm.decide(t.actor).skill}:${mm.setlistNote.text}`); return mm.round > 3; } });
    check(seen.slice(0, 3).join('|') === '1:now_leasing:BANNER: NOW LEASING|2:drift:BANNER: YOUR AD HERE|3:act_now:BANNER: ACT NOW', `what it does is what the banner said: ${seen.slice(0, 3).join('|')}`);
    // A crit on the crash brings it down too.
    const m3 = ch4Battle('ch04_ad_blimp', { state: ch4State(), rng: calmRng }); m3.start();
    m3.find('lucky').status = m3.find('lucky').status.filter((s) => s.id !== 'x');
    const b3 = m3.enemies()[0];
    m3.act(m3.find('diego').uid, { cmd: 'riff', riff: 'heavy', target: b3.uid });
    check(!hasStatus(b3, 'SAGGING'), 'a hit that is not a crit and not NOISE leaves it up');
    const fx = m3.attack(m3.find('diego'), b3, { ...riffs.heavy, id: 'heavy' }, { source: 'riff', timing: 'on' });
    check(fx.crit && hasStatus(b3, 'SAGGING'), 'a crit brings it down');
    check(enemies.ad_blimp.served === 'The blimp has been served. It is reading at altitude.' && m3.bajonkaFate(b3).fate === 'serve', 'BAJONKA serves it');
  }

  // EXCESSIVE TONNAGE: damage +15%.
  {
    const dmg = (sticker) => {
      const m = ch4Battle('ch04_the_line', { state: ch4State({ sticker }), rng: calmRng }); m.start();
      const from = m.events.length;
      m.act(m.find('lucky').uid, { cmd: 'riff', riff: 'power_chord', target: m.enemies()[0].uid });
      return hitsOf(m, from)[0].amount;
    };
    const plain = dmg(null); const heavy = dmg('sticker_tonnage');
    check(heavy > plain && Math.abs(heavy - plain * 1.15) <= 2, `EXCESSIVE TONNAGE: ${plain} becomes ${heavy}`);
    check(equipment.sticker_greats.lateMs === 60, 'ONE OF THE GREATS carries 60 ms of late');
  }

  // THE LINE: fought or talked to.
  {
    const m = ch4Battle('ch04_the_line', { state: ch4State({ level: 14 }), rng: calmRng }); m.start();
    const line = m.enemies()[0]; const diego = m.find('diego');
    check(line.bar.id === 'PATIENCE' && line.bar.value === 80 && m.talkReason(diego, line) === null, 'PATIENCE 80, and Diego needs no node to talk to a mood');
    check(m.talkMenu(diego.uid, line.uid).map((e) => e.label).join() === 'FIX,LISTEN,JOKE', 'THE WAIT: FIX, LISTEN, JOKE');
    m.act(diego.uid, { cmd: 'talk', target: line.uid, handle: 'joke' });
    check(line.bar.value === 90 && m.events.some((e) => e.type === 'bubble' && e.text === 'We do not KNOW. That is the POINT.'), 'a miss costs 10 and gets its answer');
    m.act(diego.uid, { cmd: 'talk', target: line.uid, handle: 'listen' });
    check(line.bar.value === 50 && m.talkMenu(diego.uid, line.uid).map((e) => e.label).join() === 'CUT,CHEER UP,STAY', 'LISTEN fits: 40 off, and THE FRONT');
    m.act(diego.uid, { cmd: 'talk', target: line.uid, handle: 'stay' });
    check(line.bar.value === 10, 'STAY fits');
    m.act(diego.uid, { cmd: 'talk', target: line.uid, handle: 'listen' });
    check(m.result === 'win' && textsOf(m).includes('The Line goes to look at the front. It was a second line.'), 'it goes to look at the front');
    check(m.rewards.xp === 35 && m.rewards.money === 0 && m.rewards.drops.join() === 'quantum_brisket' && m.flags.ch04_lineTalked === true, `talked down: 35 XP, no money, a Quantum Brisket (${JSON.stringify(m.rewards.drops)})`);
    const m2 = ch4Battle('ch04_the_line', { state: ch4State({ level: 14 }) });
    run4(m2, ch4Policy({ p: 1 }));
    check(m2.result === 'win' && m2.rewards.xp === 35 && m2.rewards.money === 14 && m2.rewards.drops.length === 0, `beaten: 35 XP and $14 (${m2.rewards.money})`);
  }
});

group('the pit', (check) => {
  const open = () => { const m = ch4Battle('ch04_bring_it_back', { state: ch4State({ level: 14 }), rng: calmRng }); m.start(); return m; };
  const man = (m) => m.enemies().find((e) => e.id === 'ppp_man');
  const pitFx = (m, act, from = 0) => ofType(m, 'stage', from).filter((e) => e.fx === 'pit' && e.act === act).length;
  const m = open();
  m.advance();
  check(m.pit.open && m.pit.openedRound === 1 && textsOf(m).includes(PIT_LINES.open) && pitFx(m, 'open') === 1, 'Punk 2 at the door: the pit opens in round 1');
  const req = m.pit.request;
  check(!!req && pitRiffs(m).some((r) => r.id === req.id) && riffs[req.id].kind === 'riff' && ofType(m, 'pit').some((e) => e.request === req.id), 'somebody shouts for a riff the band knows');
  check(toastsOf(m).includes(`Somebody in the pit: "${riffs[req.id].name.toUpperCase()}!"`) && toastsOf(m).includes(PIT_LINES.tipRequest) && req.until === 2, 'the request is a toast with the riff on it, and it stands two rounds');
  // Something else is not what they asked for.
  m.act('lucky', { cmd: 'strum', target: man(m).uid });
  check(m.pit.request === req && m.pit.net === 0 && m.stageBars.right.value === 60, 'a STRUM is not the song');
  let at = m.events.length;
  m.act(req.who, { cmd: 'riff', riff: req.id, target: man(m).uid });
  check(m.pit.request === null && m.pit.played === 1 && m.pit.net === PIT.pay && m.stageBars.right.value === 60 + PIT.pay && textsOf(m, at).includes(PIT_LINES.paid) && pitFx(m, 'cheer', at) === 1, `the riff they asked for pays CROWD ${PIT.pay}`);
  m.act(req.who, { cmd: 'riff', riff: req.id, target: man(m).uid });
  check(m.pit.net === PIT.pay, 'once');
  // Round 2: a heckler. Left alone he costs CROWD at the end of the round.
  const idle = () => ({ cmd: 'tune' });
  run4(m, idle, { until: (mm) => mm.round === 2 });
  check(m.pit.heckler && m.pit.heckled === 1 && textsOf(m).includes(PIT_LINES.heckle) && toastsOf(m).includes(PIT_LINES.tipHeckle), 'round 2: somebody at the back');
  const crowd2 = m.stageBars.right.value;
  run4(m, idle, { until: (mm) => mm.round === 3 });
  check(textsOf(m).includes(PIT_LINES.laugh) && m.pit.net === PIT.pay - PIT.heckle && m.stageBars.right.value === crowd2 - 8 - PIT.heckle, `nobody drowns him out: CROWD -${PIT.heckle}`);
  check(!!m.pit.request && m.pit.asked === 2 && m.pit.request.until === 4, 'round 3: another request');
  // Round 4: NOISE drowns him out, and the request nobody played lapses.
  run4(m, idle, { until: (mm) => mm.round === 4 });
  at = m.events.length;
  const net3 = m.pit.net;
  m.setMeter(50, { force: true });
  m.act('lucky', { cmd: 'noise', word: 'pop', target: man(m).uid });
  check(m.pit.drowned && textsOf(m, at).includes(PIT_LINES.drowned) && pitFx(m, 'hush', at) === 1, 'NOISE: nobody can hear him now');
  run4(m, idle, { until: (mm) => mm.round === 5 || mm.ended });
  check(m.pit.net === net3 && !textsOf(m, at).includes(PIT_LINES.laugh) && textsOf(m, at).includes(PIT_LINES.gone), 'he costs nothing, and the pit lets the song go');
  check(m.pit.bank(m) === m.pit.net && m.vars.pit.played === 1 && m.vars.pit.heckled === 2 && m.vars.pit.net === m.pit.net, 'the game keeps count');
  // A quiet room has no pit.
  const quiet = open();
  quiet.meter = 0;
  const p = makePit({ add: () => {} });
  p.round(quiet, 1);
  check(!p.open && p.request === null, 'under Punk 2 it stays shut');
  // Nothing in it rolls a die.
  const a = open(); a.advance();
  const b = open(); b.advance();
  check(a.pit.request.id === b.pit.request.id, 'the same fight asks for the same song');
});

group('script: ch04_bring_it_back', (check) => {
  const B = 'ch04_bring_it_back';
  const open = (o = {}) => { const m = ch4Battle(B, { state: ch4State({ level: 14 }), rng: calmRng, ...o }); m.start(); return m; };
  const man = (m) => m.enemies().find((e) => e.id === 'ppp_man');
  const isMan = (m, t) => t.actor.id === 'ppp_man';
  /** What the crowd had banked when Chapter 3 ended. */
  const BANK0 = (CH4_START.vars && CH4_START.vars.crowdBank) || 0;
  check(JSON.stringify(THE_LIST) === JSON.stringify(['Ella Fitzgerald.', 'Louis Armstrong.', 'Cab Calloway.', 'John Lennon.', 'Scatman Crothers.', 'Scatman John.', 'Dave Matthews.', 'GG Allin.']), 'the list is the bible\'s, eight names, in order');
  check(ANNOUNCEMENTS.length === 4 && ANNOUNCEMENTS[3] === 'It is IMMINENT.', 'four announcements');
  {
    const m = open();
    const p = man(m);
    check(p.noHp && p.bar.id === 'IMMINENT' && p.bar.value === 30 && p.boss, 'no HP: IMMINENT, at 30');
    check(m.stageBars.right.label === 'CROWD' && m.stageBars.right.value === 60 && m.meter === 50, 'CROWD at 60 on the lip of the stage; Punk starts at 50');
    check(m.targetsFor('lucky', 'strum').targets.join() === p.uid, 'he is the only target: Earl and the session players are furniture');
    check(m.enemies().filter((e) => e.traits.fixture).map((e) => e.id).sort().join() === 'earl_man,session_drums,session_guitar', 'Earl and two session players');
    check(m.bajonkaFate(p).fate === 'serve' && !!m.bajonkaFate(m.enemies().find((e) => e.id === 'earl_man')).gray, 'BAJONKA serves him; Earl is gray');
    // Hits interrupt him: 3, 6 on a crit, 6 a round at most.
    const lucky = m.find('lucky');
    m.advance();
    m.act(lucky.uid, { cmd: 'strum', target: p.uid });
    check(p.bar.value === 27 && textsOf(m).includes('It does not hurt him. It interrupts him.'), 'a hit: 3 off');
    m.act(lucky.uid, { cmd: 'strum', target: p.uid });
    check(p.bar.value === 24, 'another: 3 more');
    m.act(lucky.uid, { cmd: 'strum', target: p.uid });
    check(p.bar.value === 24 && textsOf(m).includes('He cannot be stopped. He can be slowed.'), 'six a round at most');
    const m2 = open();
    m2.advance();
    m2.act('lucky', { cmd: 'riff', riff: 'guitar_swing', target: man(m2).uid, timing: 'on' });
    check(man(m2).bar.value === 24, 'a late crit: 6 off');
    m2.act('lucky', { cmd: 'riff', riff: 'guitar_swing', target: man(m2).uid, timing: 'off', clean: true });
    check(toastsOf(m2).includes('Too clean. Later.'), 'a press on the beat is told so');
  }
  {
    // Nobody hits him: 55, 80, 100, and round 4 is the breath.
    const m = open();
    // TUNE for three rounds, then anything that is not TUNE: a member who is tuning cannot dodge.
    const idle = (mm, me) => (mm.round >= 4 ? { cmd: 'strum', target: man(mm).uid } : { cmd: 'tune' });
    let t = run4(m, idle, { until: (mm, tt) => mm.round === 4 && isMan(mm, tt) });
    const seen = ofType(m, 'bar').filter((e) => e.source === 'announce').map((e) => e.value);
    check(seen.join() === '55,80,100' && saysOf(m).filter((s) => s.startsWith('ppp:')).join('|') === ANNOUNCEMENTS.slice(0, 3).map((l) => `ppp: ${l}`).join('|'), `three announcements, in order, 25 each (${seen.join()})`);
    check(toastsOf(m)[0] === 'He swings. The crash is late in here. Hit on the back of the beat.', 'the round 1 tip');
    check(m.stageBars.right.value === 60 - 3 * 8 + m.pit.net && textsOf(m).includes('A poncho opens in the front row.') && textsOf(m).includes('Then an umbrella.'), 'the room reacts once a round: CROWD falls 8, and the pit has its say');
    check(ofType(m, 'stage').filter((e) => e.fx === 'inch').length === 6 && ofType(m, 'stage').some((e) => e.fx === 'chairBack'), 'the session players inch toward the wings; a chair goes back');
    // At 100 nothing interrupts him.
    const m1 = open();
    run4(m1, tune, { until: (mm) => mm.round === 4 });
    m1.act('lucky', { cmd: 'strum', target: man(m1).uid });
    check(man(m1).bar.value === 100 && textsOf(m1).includes('It is IMMINENT. Nothing interrupts that.'), 'at 100 a hit does not move it');
    // The breath, then the chorus: six syllables, less what Sticky knocks down.
    check(textsOf(m).includes('He takes the biggest breath in the game.') && ofType(m, 'stage').some((e) => e.fx === 'breath') && toastsOf(m).includes("Dodge on the back of the beat. Earl's bass is where it is."), 'the breath: the line, the hold, the tip');
    const a = m.decide(t.actor);
    const plan = m.dodgePlan(t.actor.uid, a);
    check(a.skill === 'chorus_1' && plan.volley && plan.grid === 'swing' && plan.hits.length === 6 - plan.knocked && plan.knocked >= 1, `chorus one: a volley of six on the swing grid, ${plan.knocked} knocked down`);
    a.dodges = plan.hits.map(() => true);
    const from = m.events.length;
    m.act(t.actor.uid, a);
    check(hitsOf(m, from).length === 0 && textsOf(m, from).includes('That was it. That was the whole thing.') && man(m).bar.value === 40, 'all dodged: nothing lands, and IMMINENT falls to 40');
    // TALK: shut until he has said the word. Then each question answers the last thing he said.
    const diego = m.find('diego');
    const talkRow = (mm) => mm.commands('diego').find((e) => e.id === 'talk');
    const fresh = open();
    check(talkRow(fresh).disabled && talkRow(fresh).reason === 'Nothing to ask yet, man.', 'before the first chorus TALK is gray, and says why');
    check(saysOf(m, from).join('|') === `ppp: ${PPP_SETUP.scat}` && !talkRow(m).disabled && toastsOf(m, from).includes('Diego has a question. TALK.') && m.talkMenu(diego.uid, man(m).uid).map((e) => e.id).join() === 'connected', 'after it he says the word, and TALK opens on one question');
    // Leave it a round: what he says on his turn is still what the question is about.
    const late = m.events.length;
    t = run4(m, idle, { until: (mm, tt) => tt.actor.id === 'diego' && saysOf(mm, late).length > 0 });
    check(saysOf(m, late).every((l) => l === `ppp: ${PPP_SETUP.all}`), 'after the first chorus no announcement gets between him and the question');
    // The joke, and the list for as long as the player keeps asking. One TALK plays all of it.
    const at = m.events.length;
    m.act(diego.uid, { cmd: 'talk', target: man(m).uid, handle: 'connected' });
    check(saysOf(m, at).join('|') === ['diego: How are those connected?', "ppp: I don't know what one has to do with the other. I do both.", `ppp: ${PPP_SETUP.greats}`, 'diego: Which greats, man? Like, of days gone by. Who was into scat?', 'ppp: Ella Fitzgerald.', "diego: That's a jazz singer, man.", 'ppp: One of the greats.', "phoenix: My brain thinks he's technically correct and I hate it."].join('|'), 'the joke: every line answers the one before it');
    check(ofType(m, 'wait', at).some((e) => e.ms === 1400) && man(m).bar.value === 0, 'a beat where nobody moves; IMMINENT empties');
    const q = m.advance();
    check(!!q.prompt && q.prompt.options.join('/') === "Keep asking/That's enough" && q.prompt.auto === 1 && m.setlistNote.struck === true, 'the prompt; under auto-advance it picks [That\'s enough]; his next turn is struck');
    q.prompt.resolve(1);
    check(m.result === 'win' && m.vars.ch04_listDepth === 1 && m.vars.crowdBank === BANK0 + 32 + m.pit.net, `[That's enough]: the buzzer. Depth 1, 32 banked and the pit's share (${m.vars.crowdBank})`);
    check(m.rewards.xp === 110 && m.rewards.money === 25 && m.events.some((e) => e.type === 'sfx' && e.name === 'zap') && textsOf(m).slice(-2).join('|') === "The judges' buzzer.|He bows.", '110 XP, $25, the buzzer, the bow');
    check(encounters[B].rewardLine === 'A per diem, in an envelope marked OPENING ROUND.' && encounters[B].swing === true && encounters[B].noFlee === true, 'the envelope; swung; no fleeing');
  }
  {
    // All eight names.
    const m = open();
    const pol = ch4Policy({ p: 0, ask: true });
    run4(m, pol, { dodge: 1, choose: 0 });
    const names = saysOf(m).filter((s) => s.startsWith('ppp:') && THE_LIST.includes(s.slice(5)));
    check(m.result === 'win' && names.map((s) => s.slice(5)).join('|') === THE_LIST.join('|'), 'kept asking: all eight, in order, each once');
    check(m.vars.ch04_listDepth === 8 && m.vars.crowdBank === BANK0 + 46 + m.pit.net && m.events.filter((e) => e.type === 'prompt').length === 7, 'depth 8, 46 banked, seven prompts');
    const says = saysOf(m);
    const i = (line) => says.indexOf(line);
    check(i("diego: Okay. That one's rock and roll, man.") === i('ppp: John Lennon.') + 1 && i("ppp: They all are. 'Come Together.'") === i('ppp: John Lennon.') + 2, 'John Lennon, and he answers the question');
    check(i("phoenix: My brain thinks he's just reading names with the word in them now.") === i('ppp: Scatman John.') + 1, 'Scatman John, and Phoenix');
    check(i('diego: That was a bus, man.') === i('ppp: Dave Matthews.') + 1, 'Dave Matthews, and Diego');
    check(says.slice(-3).join('|') === "diego: That one's not a jazz singer, man.|ppp: Same thing.|earl: Yep, that's the list.", 'GG Allin, and Earl has the last word');
    check(m.events.some((e) => e.type === 'anim' && e.who === 'earl_man' && e.key === 'floor'), 'Earl looks at the floor at Scatman Crothers');
    const depth3 = open();
    let asked = 0;
    run4(depth3, pol, { dodge: 1, choose: () => (asked++ < 2 ? 0 : 1) });
    check(depth3.vars.ch04_listDepth === 3 && depth3.vars.crowdBank === BANK0 + 36 + depth3.pit.net, 'two more names, then enough: depth 3, 36 banked');
  }
  {
    // Nobody asks: the choruses get longer, and after the third Diego asks on his own.
    const m = open();
    run4(m, ch4Policy({ p: 0 }), { dodge: 1 });
    const vol = m.events.filter((e) => e.type === 'volley');
    check(m.result === 'win' && vol.length === 3 && vol.map((e) => e.throws.length + e.knocked).join() === '6,8,10', `three choruses: six, eight, ten (${vol.map((e) => e.throws.length + e.knocked).join()})`);
    check(textsOf(m).includes('Diego cannot not ask.') && saysOf(m).join('|').includes(`ppp: ${PPP_SETUP.all}|diego: How are those connected?|ppp: I don't know`) && m.vars.ch04_listDepth === 1, 'Diego cannot not ask. The fight ends on the list');
    check([enemies.ppp_man.skills.chorus_1, enemies.ppp_man.skills.chorus_2, enemies.ppp_man.skills.chorus_3].every((s, k, l) => s.dodge === 'swing' && (k === 0 || s.volley.pow > l[k - 1].volley.pow)), 'each chorus is on the swing grid and hits harder than the last');
    // Served: he loses that announcement and the bar does not move.
    const d = open();
    d.flags.bajonkaSummon = true;
    d.advance();
    d.act('lucky', { cmd: 'bajonka', target: man(d).uid });
    check(hasStatus(man(d), 'READING') && textsOf(d).includes('He reads it. Earl looks at the paper, then at the floor.'), 'BAJONKA: he is served, and reads it');
    run4(d, tune, { until: (mm) => mm.round === 2 });
    check(man(d).bar.value === 30 && textsOf(d).includes('He has lost his place. IMMINENT does not move.'), 'READING, he loses the announcement: IMMINENT stays at 30');
    // The band can lose.
    const l = ch4Battle(B, { state: ch4State({ level: 13 }), rng: makeRng(3) });
    for (const c of l.party()) c.hp = 1;
    run4(l, tune, { dodge: 0 });
    check(l.result === 'lose' && l.vars.ch04_listDepth === undefined, 'a band at 1 HP that dodges nothing loses in the first chorus');
  }
});

group('monte carlo: chapter 4, part one', (check) => {
  const RUNS = Number(process.env.MC_RUNS || 200);
  const cell = (name, id, mk, { level = 13, difficulty, field = null, dodge = 0, choose = 1 } = {}) => {
    let wins = 0; let rounds = 0; let cost = 0; let lost = 0; let lostAt = 0; let chor = 0;
    for (let i = 0; i < RUNS; i++) {
      const st = ch4State({ level });
      const pool0 = st.party.members.reduce((s, mm) => s + mm.hp, 0);
      const m = ch4Battle(id, { state: st, rng: makeRng(7000 + i), difficulty, field });
      try { run4(m, mk(i), { dodge, choose, rng: makeRng(300 + i) }); } catch (err) { throw new Error(`${name} run ${i}: ${err.message}`); }
      if (m.result !== 'win') { lost++; lostAt += m.events.filter((e) => e.type === 'volley').length; continue; }
      wins++; rounds += m.round;
      cost += ((pool0 - m.party().reduce((s, c) => s + (c.ko ? 0 : c.hp), 0)) * 100) / pool0;
      chor += m.events.filter((e) => e.type === 'volley').length;
    }
    const out = { cell: name, runs: RUNS, winPct: Math.round((wins * 100) / RUNS), avgRound: wins ? +(rounds / wins).toFixed(1) : null, hpCostPct: wins ? Math.round(cost / wins) : null, choruses: wins ? +(chor / wins).toFixed(1) : undefined, lostInChorus: lost ? +(lostAt / lost).toFixed(1) : undefined };
    process.stdout.write(`${JSON.stringify({ test: 'monte-carlo-ch4', ...out })}\n`);
    return out;
  };
  const pol = (o = {}) => (i) => ch4Policy({ ...o, rng: makeRng(900 + i) });
  // The ordinary fights, without BAJONKA, landing three in five: two to four rounds and 10 to 30% of the HP pool. The
  // Strip is fought at 13 with Phoenix MELTING; the grounds at 13 and at 14.
  for (const [id, lo, o] of [['ch04_scooters', 15, { field: MELT4 }], ['ch04_scooters_ambassador', 15, { field: MELT4 }], ['ch04_checkers', 10, { level: 14 }], ['ch04_hype', 12, { level: 14 }], ['ch04_ad_blimp', 10, {}], ['ch04_the_line', 10, { level: 14 }]]) {
    const c = cell(`${id} L${o.level || 13}`, id, pol(), o);
    check(c.winPct >= 98 && c.avgRound >= 2 && c.avgRound <= 4.5 && c.hpCostPct >= lo && c.hpCostPct <= 32, `${c.cell}: ${c.winPct}% in ${c.avgRound} rounds, ${c.hpCostPct}% of the pool`);
  }
  const talked = cell('the line, talked down', 'ch04_the_line', pol({ talk: true }), { level: 14 });
  check(talked.winPct === 100 && talked.avgRound <= 3, `${talked.cell}: ${talked.avgRound} rounds`);

  // The poopoopeepee man, at 14 unless it says otherwise.
  const B = 'ch04_bring_it_back';
  const half = cell('ppp: dodges half of chorus one, asks', B, pol({ ask: true }), { level: 14, dodge: 0.5 });
  check(half.winPct === 100 && half.avgRound >= 5 && half.avgRound <= 7 && half.hpCostPct >= 4 && half.hpCostPct <= 16 && half.choruses === 1, `${half.cell}: ${half.avgRound} rounds, ${half.hpCostPct}% of the pool`);
  const never = cell('ppp: dodges nothing, never asks, Diego heals', B, pol(), { level: 14 });
  check(never.winPct >= 95 && never.choruses === 3 && never.hpCostPct >= 55 && never.hpCostPct <= 88, `${never.cell}: ${never.winPct}%, ${never.hpCostPct}% of the pool, three choruses`);
  const low = cell('ppp: level 13, dodges nothing, no healing', B, pol({ heal: false }), { level: 13 });
  check(low.winPct >= 60 && low.winPct <= 97 && (low.lostInChorus === undefined || low.lostInChorus >= 2.5), `${low.cell}: ${low.winPct}%, lost in the third chorus`);
  const easy = cell('ppp: the same band, EASY', B, pol({ heal: false }), { level: 13, difficulty: 'easy' });
  check(easy.winPct >= 99, `${easy.cell}: ${easy.winPct}%`);
  // The whole road, HP carried from fight to fight: the two scooter fights, the rest at the gate, the two fights in
  // the grounds (the fourth is the level, which restores the band), the save (AMP), and the opening round, asked.
  {
    let wins = 0; let cost = 0; let lv = 0; const lostIn = {};
    const amp = (st) => { for (const mm of st.party.members) st.party.heal(mm.id, { amp: 999 }); };
    for (let i = 0; i < RUNS; i++) {
      const st = ch4State({ level: 13 });
      const pool0 = st.party.members.reduce((n, mm) => n + mm.hp, 0);
      let ok = true;
      const road = [['ch04_scooters', MELT4], ['ch04_scooters_ambassador', MELT4], 'rest', ['ch04_checkers', null], ['ch04_hype', null], 'save', [B, null]];
      for (const step of road) {
        if (step === 'rest') { st.party.healAll(); continue; }
        if (step === 'save') { amp(st); continue; }
        const m = ch4Battle(step[0], { state: st, rng: makeRng(8000 + i * 7 + road.indexOf(step)), field: step[1] });
        run4(m, ch4Policy({ ask: true, rng: makeRng(900 + i) }), { dodge: 0.5, rng: makeRng(300 + i) });
        if (m.result !== 'win') { ok = false; lostIn[step[0]] = (lostIn[step[0]] || 0) + 1; break; }
        applyResults(st, m);
      }
      if (!ok) continue;
      wins++;
      lv += st.party.get('lucky').level;
      cost += ((pool0 - st.party.members.reduce((n, mm) => n + mm.hp, 0)) * 100) / pool0;
    }
    const out = { cell: 'the road to the midpoint, HP carried', runs: RUNS, winPct: Math.round((wins * 100) / RUNS), level: wins ? +(lv / wins).toFixed(1) : null, endCostPct: wins ? Math.round(cost / wins) : null, lostIn };
    process.stdout.write(`${JSON.stringify({ test: 'monte-carlo-ch4', ...out })}\n`);
    check(out.winPct >= 97 && out.level === 14, `${out.cell}: ${out.winPct}% get there, at level ${out.level} (${JSON.stringify(lostIn)})`);
  }
  const auto = cell('ppp: TIMING AUTO', B, pol({ p: 1 }), { level: 14, dodge: 1 });
  check(auto.winPct === 100 && auto.hpCostPct === 0, `${auto.cell}: nothing lands (${auto.hpCostPct}%)`);
});

group('monte carlo: chapter 4, part two', (check) => {
  const RUNS = Number(process.env.MC_RUNS || 200);
  const P2 = { words: ['squelch', 'whack', 'bzzzzt'] };
  const state2 = (level) => { const st = ch4State({ level, inv: [{ id: 'coffee', qty: 2 }, { id: 'green_drink', qty: 2 }, { id: 'hotdish', qty: 2 }] }); st.words = P2.words.slice(); return st; };
  // Phase 1: the usual band, with the dodges a player lands. A press on his four is a crit (`wrong`).
  const phase1 = (name, { level = 14, dodge = 0, wrong = 0, difficulty } = {}) => {
    let wins = 0; let rounds = 0; let cost = 0;
    for (let i = 0; i < RUNS; i++) {
      const st = state2(level);
      const pool0 = st.party.members.reduce((n, mm) => n + mm.hp, 0);
      const m = ch4Battle('ch04_great_big_thing', { state: st, rng: makeRng(7100 + i), difficulty });
      const rng = makeRng(310 + i);
      const pol = ch4Policy({ rng: makeRng(910 + i) });
      if (m.round === 0) m.start();
      let guard = 0;
      while (!m.ended) {
        const t = m.advance();
        if (!t) break;
        if (t.prompt) { t.prompt.resolve(1); continue; }
        const a = t.needsInput ? pol(m, t.actor) : m.decide(t.actor);
        if (!t.needsInput) { const plan = m.dodgePlan(t.actor.uid, a); if (plan) a.dodges = plan.hits.map(() => { const r = rng.float(); return r < dodge ? true : (r < dodge + wrong ? -1 : false); }); }
        if (!m.act(t.actor.uid, a)) m.act(t.actor.uid, { cmd: 'tune' });
        if (++guard > 800) throw new Error(`${name}: guard`);
      }
      if (m.result !== 'win') continue;
      wins++; rounds += m.round;
      cost += ((pool0 - m.party().reduce((n, c) => n + (c.ko ? 0 : c.hp), 0)) * 100) / pool0;
    }
    const out = { cell: name, runs: RUNS, winPct: Math.round((wins * 100) / RUNS), avgRound: wins ? +(rounds / wins).toFixed(1) : null, hpCostPct: wins ? Math.round(cost / wins) : null };
    process.stdout.write(`${JSON.stringify({ test: 'monte-carlo-ch4b', ...out })}\n`);
    return out;
  };
  // Phase 2: each loud action is judged `on` at `p`, else `clean` (pressed on the beat) at `beat`, else `off`. The band
  // buzzes a reach when it has the Punk (`buzz`), and never tunes unless it is out of AMP.
  const phase2 = (name, { level = 15, p = 0.6, beat = 0, buzz = 1, difficulty } = {}) => {
    let wins = 0; let rounds = 0; let xs = 0; let bank = 0;
    for (let i = 0; i < RUNS; i++) {
      const st = state2(level);
      st.vars.crowdBank = 0;
      const m = ch4Battle('ch04_the_finger', { state: st, rng: makeRng(7300 + i), difficulty });
      const rng = makeRng(330 + i);
      const base = ch4Policy({ p, rng: makeRng(930 + i) });
      // After Greg's line the count is printed over the lamp: a player on the beat starts landing the lurch.
      const judge = () => { const r = rng.float(); const [pp, bb] = m.gridMercy && p < 0.5 ? [0.75, 0.15] : [p, beat]; return r < pp ? 'on' : (r < pp + bb ? 'clean' : 'off'); };
      let buzzed = 0;
      if (m.round === 0) m.start();
      let guard = 0;
      while (!m.ended) {
        const t = m.advance();
        if (!t) break;
        if (t.prompt) { t.prompt.resolve(1); continue; }
        let a;
        if (t.needsInput) {
          const tg = m.find('tall_guitarist');
          if (buzzed < buzz && t.actor.id === 'lucky' && tg && tg.reach && m.noiseMenu(t.actor.uid).some((w) => w.id === 'bzzzzt' && !w.disabled)) { a = { cmd: 'noise', word: 'bzzzzt', target: tg.uid }; buzzed++; }
          else {
            a = base(m, t.actor);
            if (a.cmd === 'riff' && a.riff === 'thirteen_eight') a.taps = gridTaps(rng, m.gridMercy && p < 0.5 ? 0.75 : p);
            if (['strum', 'riff', 'noise', 'sync'].includes(a.cmd)) a.cycle = judge();
          }
        } else a = m.decide(t.actor);
        if (!m.act(t.actor.uid, a)) m.act(t.actor.uid, { cmd: 'tune' });
        if (++guard > 800) throw new Error(`${name}: guard`);
      }
      xs += m.strikes || 0;
      if (m.result !== 'win') continue;
      wins++; rounds += m.round; bank += st.vars.crowdBank;
    }
    const out = { cell: name, runs: RUNS, winPct: Math.round((wins * 100) / RUNS), avgRound: wins ? +(rounds / wins).toFixed(1) : null, avgX: +(xs / RUNS).toFixed(1), bank: wins ? Math.round(bank / wins) : null };
    process.stdout.write(`${JSON.stringify({ test: 'monte-carlo-ch4b', ...out })}\n`);
    return out;
  };
  const half = phase1('final 1: dodges half', { dodge: 0.5 });
  const none = phase1('final 1: dodges nothing', { dodge: 0 });
  const all = phase1('final 1: dodges everything', { dodge: 1 });
  const wrong = phase1('final 1: presses on his four', { dodge: 0, wrong: 0.5 });
  const easy = phase1('final 1: dodges nothing, EASY', { dodge: 0, difficulty: 'easy' });
  const fill = phase2('final 2: three accents in five, one buzz', { p: 0.6 });
  const every = phase2('final 2: every accent', { p: 1 });
  const onBeat = phase2('final 2: on the beat, as taught', { p: 0, beat: 0.9 });
  const beatEasy = phase2('final 2: on the beat, EASY', { p: 0, beat: 0.9, difficulty: 'easy' });
  // Phase 1 (docs/chapters/CH04_DESIGN.md, "Tuning"): half dodged reaches the lyric in seven or eight rounds with
  // about 45% of the pool gone; nothing dodged gets there on Punk 3's one save, with more than half the pool gone; every dodge
  // costs what PRESSURE takes. Alibi's HP is 3,600, not the spec's 880, so that the rounds come out as the spec asks.
  check(half.winPct >= 98 && half.avgRound >= 6.5 && half.avgRound <= 8.5 && half.hpCostPct >= 30 && half.hpCostPct <= 55, `${half.cell}: ${half.avgRound} rounds, ${half.hpCostPct}%`);
  check(none.winPct >= 60 && none.hpCostPct >= 50 && none.hpCostPct > half.hpCostPct + 10, `${none.cell}: ${none.winPct}%, ${none.hpCostPct}% of the pool`);
  check(all.winPct === 100 && all.hpCostPct >= 12 && all.hpCostPct <= 28, `${all.cell}: ${all.hpCostPct}%`);
  check(wrong.winPct < none.winPct, `${wrong.cell}: a press on his four is worse than no press (${wrong.winPct}% < ${none.winPct}%)`);
  check(easy.winPct >= 98, `${easy.cell}: ${easy.winPct}%`);
  // Phase 2: three accents in five and one buzz fills it in nine or ten rounds, about one X; every accent in four or
  // five; on the beat, Greg's line and the mercy rule win nearly nine in ten; on EASY that player wins.
  check(fill.winPct >= 95 && fill.avgRound >= 8 && fill.avgRound <= 10.5 && fill.avgX <= 1.2, `${fill.cell}: ${fill.avgRound} rounds, ${fill.avgX} X`);
  check(every.winPct === 100 && every.avgRound >= 4 && every.avgRound <= 5.5 && every.bank === 60, `${every.cell}: ${every.avgRound} rounds, crowd ${every.bank}`);
  check(onBeat.winPct >= 60 && onBeat.winPct <= 90, `${onBeat.cell}: ${onBeat.winPct}%`);
  check(beatEasy.winPct >= 88, `${beatEasy.cell}: ${beatEasy.winPct}%`);
  check(fill.bank >= 40 && fill.bank <= 60, `the crowd gains 40 to 60 (${fill.bank})`);
});

group('ch4: the final and the lot, by hand', (check) => {
  const st = (o = {}) => { const g = ch4State({ level: 15, ...o }); g.words = ['squelch', 'whack', 'bzzzzt']; return g; };
  // Phase 1: Alibi cannot fall; at 35% his next turn is THE LYRIC, and the fight is a win with no sting.
  {
    const m = ch4Battle('ch04_great_big_thing', { state: st() }); m.start();
    const alibi = m.find('alibi_boss');
    m.damage(alibi, alibi.maxHp * 2, { scripted: true });
    check(alibi.hp === 1 && !alibi.ko, `Alibi stops at 1 HP (${alibi.hp})`);
    check(m.setlistNote && /THE LYRIC/.test(m.setlistNote.text), 'the SETLIST shows THE LYRIC');
    run4(m, tune);
    check(m.result === 'win' && textsOf(m).some((t) => /steps to the microphone/.test(t)) && m.encounter.noSting === true, 'his next turn is the lyric, and it ends the fight');
    check(m.rewards && m.rewards.xp === 150 && m.rewards.money === 0, `150 XP, $0 (${m.rewards && m.rewards.xp})`);
  }
  {
    const m = ch4Battle('ch04_great_big_thing', { state: st() }); m.start();
    m.invincible = true;
    run4(m, tune, { maxRounds: 12 });
    check(m.result === 'win' && m.round <= 10, `a band that only tunes still reaches the lyric after round 9 (round ${m.round}, ${m.result})`);
  }
  // Phase 2: the gag, the drift, the button, BZZZZT on a reach.
  {
    const m = ch4Battle('ch04_the_finger', { state: st() }); m.start();
    const tg = m.find('tall_guitarist');
    m.act('lucky', { cmd: 'strum', target: tg.uid, cycle: 'off' });
    check(saysOf(m).includes("lucky: Where's your health bar?") && saysOf(m).includes("tall_guitarist: I don't have health. I have taste."), 'the first hit on him is the gag');
    check(m.events.some((e) => e.type === 'damage' && e.target === tg.uid && e.gray), 'the number shows, gray');
    check(m.stageBars.right && m.stageBars.right.label === 'FINGER' && m.stageBars.right.value === 0, 'an off action does nothing');
    m.act('phoenix', { cmd: 'strum', target: tg.uid, cycle: 'on' });
    check(m.stageBars.right.value === 3, `an on STRUM adds 3 (${m.stageBars.right.value})`);
    m.act('diego', { cmd: 'strum', target: tg.uid, cycle: 'clean' });
    check(m.stageBars.right.value === 0 && textsOf(m).some((t) => t === 'Clean. He has heard clean.'), 'a clean one takes it back');
  }
  {
    const m = ch4Battle('ch04_the_finger', { state: st() }); m.start();
    const tg = m.find('tall_guitarist');
    m.act(tg.uid, { cmd: 'skill', skill: 'reach_out' });
    check(!!tg.reach, 'he reaches for the button');
    m.setMeter(100);
    m.act('lucky', { cmd: 'noise', word: 'bzzzzt', target: tg.uid });
    check(!tg.reach && textsOf(m).includes('Lucky buzzes the buzzer.') && saysOf(m).includes('tall_guitarist: ...Huh.'), 'BZZZZT takes the reach back');
    for (let i = 0; i < 3; i++) m.act(tg.uid, { cmd: 'skill', skill: 'button', reached: true });
    check(m.strikes === 3 && m.result === 'lose' && saysOf(m).includes('tall_guitarist: Thank you. Next.'), 'three X lamps: "Thank you. Next."');
  }
  // The Sponsor: talked off the table, stacked, or left alone to whisper.
  {
    const m = ch4Battle('ch04_the_finger', { state: st() }); m.start();
    const sp = m.find('sponsor');
    m.act('diego', { cmd: 'talk', target: sp.uid, handle: 'ask' });
    m.act('diego', { cmd: 'talk', target: sp.uid, handle: 'stay' });
    check(!m.isAlive(sp) && m.flags.ch04_sponsorTalked === true && textsOf(m).some((t) => /goes to find a bass player/.test(t)) && !m.ended, 'two fits talk the Sponsor off the table, and the fight goes on');
  }
  {
    const m = ch4Battle('ch04_the_finger', { state: st() }); m.start();
    const sp = m.find('sponsor');
    const ok = m.act('lucky', { cmd: 'bajonka', target: sp.uid });
    check(ok !== false && sp.stacked === true && !m.ended && m.isAlive(m.find('tall_guitarist')), 'BAJONKA stacks the Sponsor; the Tall Guitarist is still at the table');
  }
  {
    const m = ch4Battle('ch04_the_finger', { state: st() }); m.start();
    const tg = m.find('tall_guitarist');
    for (const id of ['lucky', 'phoenix', 'diego', 'sticky']) m.act(id, { cmd: 'strum', target: tg.uid, cycle: 'on' });
    const before = m.stageBars.right.value;
    m.act(m.find('sponsor').uid, { cmd: 'skill', skill: 'whisper' });
    check(before > 5 && m.stageBars.right.value === before - 5 && textsOf(m).includes('The sponsor says something about demographics.'), `left alone, a whisper takes 5 off THE FINGER (${before} -> ${m.stageBars.right.value})`);
  }
  // LOT C, the sticker: the fight starts 10 Punk louder.
  {
    const a = ch4Battle('ch04_hype', { state: st() }); a.start();
    const b = ch4Battle('ch04_hype', { state: st({ sticker: 'sticker_lot_c' }) }); b.start();
    check(b.meter === a.meter + 10, `LOT C starts a fight with +10 Punk (${a.meter} -> ${b.meter})`);
  }
  // THE LOT: FUEL 8, 11 with a gas can. Riffs are free. At 0 the set ends, and it is not a loss.
  {
    const m = ch4Battle('ch04_the_lot', { state: st() }); m.start();
    check(m.stageBars.right && m.stageBars.right.label === 'FUEL' && m.stageBars.right.value === 8 && m.freeRiffs, 'FUEL 8, every riff free');
    run4(m, tune);
    check(m.result === 'win' && m.flags.ch04_lotDry === true && m.round === 8, `tuning only, the generator stops after round 8 (round ${m.round})`);
    const g = ch4Battle('ch04_the_lot', { state: st({ flags: { ch04_lotGassed: true } }) }); g.start();
    check(g.stageBars.right.value === 11, 'a gas can makes it 11');
    const w = ch4Battle('ch04_the_lot', { state: st() });
    run4(w, ch4Policy({ rng: makeRng(5) }));
    check(w.result === 'win' && !w.flags.ch04_lotDry && w.rewards.xp === 40, `played, the band wins before the fuel runs out, for 40 XP (round ${w.round})`);
  }
});

// ---------------------------------------------------------------------------------------------
// Chapter 5
const CH5_START = readJson(path.join(ROOT, 'tests', 'fixtures', 'ch05_start.json'));
function ch5State({ flags = {} } = {}) {
  const gs = new GameState({ characters, items, equipment, start }, null).newGame();
  gs.fromJSON(JSON.parse(JSON.stringify(CH5_START)));
  gs.party.healAll();
  Object.assign(gs.flags, flags);
  return gs;
}
const ch5Battle = (encounterId, { state = ch5State({ flags: { cyan: true } }), rng = makeRng(7), difficulty, noise = null } = {}) => buildBattle({ state, data, encounterId, rng, difficulty, ...(noise ? { noise } : {}) });

group('ch5: the card hand', (check) => {
  check(DECK.length === 18 && PARTS.every((p) => DECK.filter((c) => c.part === p).length === 6), 'eighteen cards, six of each part');
  check(Object.keys(TOPICS).every((t) => DECK.filter((c) => c.topic === t).length === 2) && DECK.every((c) => c.weight >= 5 && c.weight <= 7), 'two subjects to a topic, weights 5 to 7');
  const h = new CardHand(makeRng(3));
  const set = (...ids) => { h.hand = ids.map((id) => DECK.find((c) => c.id === id)); };
  check(h.hand.length === HAND.size && h.draw.length === 13, 'five in the hand, thirteen left');
  set('synergizing', 'silence', 'at_scale', 'proactively', 'pivoting');
  let r = h.read(['at_scale', 'synergizing', 'silence'], 'lease');
  check(r.sentence && !r.match && r.value === 17 && r.cards.map((c) => c.part).join() === 'opener,subject,closer', `a sentence is its weight, in order (${r.value})`);
  r = h.read(['at_scale', 'synergizing', 'silence'], 'noise');
  check(r.match && r.value === 26, `on the topic it is half again (${r.value})`);
  r = h.read(['synergizing', 'silence'], 'noise');
  check(!r.sentence && !r.match && r.value === 6, `two cards are a fragment, worth half (${r.value})`);
  check(h.sayReason([]) === 'Pick your words.' && h.sayReason(['synergizing', 'pivoting']) === 'One of each kind.' && h.sayReason(['leveraging']) === 'Not in the hand.' && !h.sayReason(['pivoting']), 'what cannot be said, and why');
  check(h.play(['synergizing', 'silence', 'at_scale'], 'noise').match && h.hand.length === 5 && h.heard.size === 3 && !h.has('silence'), 'said: heard, gone, and the hand fills up');
  set('synergizing', 'silence', 'per_my_last');
  r = h.read(['synergizing', 'silence', 'per_my_last'], 'noise');
  check(!r.match && r.heard.length === 2 && r.value === Math.round(3.5 + 2.5 + 7), `a word he has heard is half, and a heard subject answers nothing (${r.value})`);
  // CIRCLE BACK: free, once a round, two at most, and it finds the missing part.
  const g = new CardHand(makeRng(5));
  for (let seed_ = 1; seed_ <= 60; seed_++) {
    const c = new CardHand(makeRng(seed_));
    const missing = c.missing();
    const spare = c.hand.filter((x) => c.hand.filter((y) => y.part === x.part).length > 1).slice(0, 2).map((x) => x.id);
    if (!missing.length || spare.length < missing.length) continue;
    if (!c.circleBack(spare) || c.missing().some((p) => missing.includes(p)) || c.hand.length !== 5) { check(false, `CIRCLE BACK finds the missing part (seed ${seed_})`); break; }
  }
  const ids = g.hand.map((c) => c.id);
  check(!!g.circleReason([]) && g.circleReason(ids.slice(0, 3)) === 'Two at most.' && g.circleBack(ids.slice(0, 2)) && g.circleReason(ids.slice(2, 3)) === 'Once a round.', 'two at most, once a round');
  g.newRound();
  check(!g.circleReason([g.hand[0].id]), 'and good again the next round');
  // The deck never runs dry: thirty sentences on, every card is in exactly one place.
  const long = new CardHand(makeRng(9));
  for (let i = 0; i < 40; i++) long.play([long.hand[0].id]);
  check(long.hand.length === 5 && long.hand.length + long.draw.length + long.discard.length === 18, 'a played card comes round again');
});

/** Let the enemies play until a member of the band is choosing and `pred` holds. False when the fight ended first. */
function until(m, pred) {
  for (let i = 0; i < 200 && !m.ended; i++) {
    const t = m.advance();
    if (!t) return false;
    if (t.needsInput && pred()) return true;
    if (!t.needsInput && t.actor) m.act(t.actor.uid, m.decide(t.actor));
    else if (t.needsInput) m.act(t.actor.uid, { cmd: 'tune' });
  }
  return false;
}

/** Play the audit by a policy from Cards.js. */
function audit(policy, { rng, difficulty } = {}) {
  const m = ch5Battle('ch05_the_audit', { rng, difficulty });
  m.start();
  let guard = 0;
  while (!m.ended && guard++ < 400) {
    if (!until(m, () => true)) break;
    if (m.finisher.ready) { m.act('phoenix', { cmd: 'cards', finisher: true }); continue; }
    let s = suggest(m.cards, m.cardTopic, policy);
    if (s.circle) { m.circleBack(s.circle); s = suggest(m.cards, m.cardTopic, policy); }
    m.act('phoenix', { cmd: 'cards', cards: s.play });
  }
  return m;
}

group('ch5: The Audit', (check) => {
  const m = ch5Battle('ch05_the_audit'); m.start(); until(m, () => true);
  check(m.party().length === 1 && m.find('phoenix') && m.noFlee, 'Phoenix alone, no BAIL');
  check(m.commands('phoenix').map((c) => c.id).join() === 'cards', `the window is the hand (${JSON.stringify(m.commands('phoenix'))})`);
  check(m.stageBars.left.label === 'SCRIPT' && m.stageBars.left.value === 100 && m.stageBars.right.label === 'FINDINGS' && m.stageBars.right.value === 0, 'SCRIPT 100, FINDINGS 0');
  check(Object.keys(TOPICS).includes(m.cardTopic) && m.setlistNote && m.setlistNote.text === `ASKS: ${TOPICS[m.cardTopic]}`, 'he asks before anybody acts, and the SETLIST says what');
  check(m.finisher.ready === false && m.finisher.reason === 'He still has a script.', 'KEVIN is gray from the first round');
  // The first sentence stuns, on the topic or off it.
  const hand = (...ids) => { m.cards.hand = ids.map((id) => DECK.find((c) => c.id === id)); };
  m.cardTopic = 'lease';
  hand('synergizing', 'silence', 'at_scale', 'pivoting', 'proactively');
  m.act('phoenix', { cmd: 'cards', cards: ['synergizing', 'silence', 'at_scale'] });
  check(m.stageBars.left.value === 83 && hasStatus(m.find('kevin'), 'PROCESSING'), `the first sentence takes 17 and he is PROCESSING (${m.stageBars.left.value})`);
  until(m, () => m.round >= 2);
  check(m.stageBars.right.value === 0, 'and writes nothing');
  m.cardTopic = 'lease';
  hand('beta_testing', 'audio_wellness', 'proactively', 'pivoting', 'end_of_day');
  m.act('phoenix', { cmd: 'cards', cards: ['beta_testing', 'audio_wellness', 'proactively'] });
  check(m.stageBars.left.value === 62 && !hasStatus(m.find('kevin'), 'PROCESSING') && saysOf(m).includes(`kevin: ${AUDIT_SLIPS[66]}`), 'the second one off the topic does not stop him, and at 66 he says something in his own voice');
  until(m, () => m.round >= 3);
  check(m.stageBars.right.value === AUDIT.findings.normal, 'so he writes it down: FINDINGS 25');
  // A whole one: the comic's page.
  const w = audit('fit', { rng: makeRng(4) });
  const said = saysOf(w);
  check(w.result === 'win' && w.rewards.xp === 150 && !w.rewards.money, `won, 150 XP and no money (${w.result}, ${w.rewards && w.rewards.xp})`);
  check(said[said.length - 1] === "phoenix: Close the ticket, Kevin. Let's touch base offline in Q4. Pivot." && said.includes('kevin: My... my metrics?'), 'and it ends on the last line of the page');
  const l = audit('fragment', { rng: makeRng(4) });
  check(l.result === 'lose' && l.round === 4, `fragments never stop him: FINDINGS 100 in round four (${l.result}, ${l.round})`);
  const cells = {};
  for (const [policy, difficulty] of [['fit', 'easy'], ['fit', 'normal'], ['fit', 'hard'], ['any', 'easy'], ['any', 'normal'], ['any', 'hard'], ['fragment', 'easy']]) {
    let wins = 0, rounds = 0, found = 0;
    const N = 400;
    for (let i = 0; i < N; i++) { const b = audit(policy, { rng: makeRng(5000 + i), difficulty }); if (b.result === 'win') { wins++; rounds += b.round; found += b.stageBars.right.value; } }
    cells[`${policy}/${difficulty}`] = wins / N;
    process.stdout.write(`${JSON.stringify({ test: 'monte-carlo-ch5', cell: `the audit: ${policy}, ${difficulty}`, runs: N, winPct: Math.round((wins * 100) / N), avgRound: wins ? +(rounds / wins).toFixed(1) : null, findings: wins ? Math.round(found / wins) : null })}\n`);
  }
  check(cells['fit/easy'] >= 0.97 && cells['fit/normal'] >= 0.88 && cells['fit/hard'] >= 0.8, 'a player who answers the question wins nearly always');
  check(cells['any/normal'] >= 0.75 && cells['any/easy'] >= 0.95, 'one who only makes sentences usually does');
  check(cells['fragment/easy'] === 0, 'one who only plays fragments never does');
});

group('ch5: Cyan', (check) => {
  const plain = ch5Battle('ch04_scooters', { state: ch5State({ flags: { embargo: false } }) }); plain.start();
  const m = ch5Battle('ch04_scooters', { state: ch5State({ flags: { cyan: true, embargo: false } }) }); m.start();
  const p = m.find('phoenix'), q = plain.find('phoenix');
  check(p.stance === 'cyan' && !q.stance, 'the flag puts Phoenix in the stance, and nothing else does');
  // The same strum, with the same dice.
  const hit = (b) => { b.rng = calmRng; const e = b.living('enemy')[0]; e.hp = e.maxHp = 9999; const c = b.find('phoenix'); b.act(c.uid, { cmd: 'strum', target: e.uid }); return 9999 - e.hp; };
  const a = hit(plain), b = hit(m);
  check(Math.abs(b / a - 1.25) < 0.05, `a quarter more damage (${a} -> ${b})`);
  const closed = m.riffMenu('phoenix').filter((r) => riffs[r.id] && riffs[r.id].branch === 'brain');
  check(closed.length > 0 && closed.every((r) => r.disabled && r.reason === 'Not required at this time.'), `the BRAIN riffs are closed, with a reason (${closed.map((r) => r.id).join()})`);
  check(m.riffMenu('phoenix').some((r) => r.id === 'action_item' && !r.disabled) && !plain.riffMenu('phoenix').some((r) => r.id === 'action_item'), 'Action Item is only there in Cyan');
  for (const who of ['phoenix', 'lucky', 'diego']) {
    const syncs = m.syncMenu(who).filter((s) => who === 'phoenix' || s.partner === 'phoenix');
    check(syncs.every((s) => s.disabled && s.reason === 'Not required at this time.'), `no Syncs with Phoenix from ${who}'s side: ${JSON.stringify(syncs.map((s) => s.reason))}`);
  }
  check(m.toonBeige() === true && plain.toonBeige() === false, 'the PUNK label is beige');
  const before = m.meter; m.addToon(20, { source: 'phoenix' });
  check(m.meter - before <= 20, 'a gain never grows');
});

group('ch5: the anomaly word, in a fight', (check) => {
  const rec = { word: 'PANOPTICON', decay: 2, counter: null, letters: 9, reset: 5, text: 'ANOMALY', colors: 'signal' };
  const m = ch5Battle('ch04_scooters', { state: ch5State(), noise: rec }); m.start();
  until(m, () => true);
  check(m.noise && m.noise.letters === 9 && m.noise.colors === 'signal', 'the fight opens with the map\'s letters and its inks');
  const e = m.living('enemy')[0];
  let guard = 0;
  while (!m.events.some((x) => x.type === 'shush') && guard++ < 8 && !m.ended) { m.act(m.current.uid, { cmd: 'strum', target: e.uid }); until(m, () => true); }
  const ev = m.events.find((x) => x.type === 'shush');
  check(!!ev && (ev.text || ev.word) === 'ANOMALY', `full, it reads ANOMALY (${JSON.stringify(ev)})`);
  check(m.noise.letters >= 3 && m.noise.letters <= 6, `and five stay lit (${m.noise.letters})`);
});

group('ch5: PUDDLE, the riff', (check) => {
  const s = ch5State({ flags: { embargo: false } }); s.party.get('lucky').nodes = ['puddle'];
  const m = ch5Battle('ch04_scooters', { state: s }); m.start();
  until(m, () => m.current.id === 'lucky');
  const lucky = m.find('lucky');
  const row = m.riffMenu('lucky').find((r) => r.id === 'puddle');
  check(!!row && !row.disabled && row.cost === 0, `it is on the list, free: ${JSON.stringify(row)}`);
  applyStatus(lucky, 'SLIMED', 3);
  m.act('lucky', { cmd: 'riff', riff: 'puddle' });
  check(!hasStatus(lucky, 'SLIMED') && hasStatus(lucky, 'POURED'), `every status comes off, and Lucky is on the floor: ${lucky.status.map((x) => x.id)}`);
  const hp = lucky.hp;
  until(m, () => m.current.id === 'lucky');
  check(lucky.hp === hp && !hasStatus(lucky, 'POURED'), 'nothing touched them, and they stand up on their turn');
  check(m.riffMenu('lucky').find((r) => r.id === 'puddle').disabled === true, 'once a fight');
});

group('ch5: the contract, read closely', (check) => {
  const shut = ch5Battle('ch04_scooters', { state: ch5State() }); shut.start();
  const open = ch5Battle('ch04_scooters', { state: ch5State({ flags: { ch05_loophole: true } }) }); open.start();
  const free = ch5Battle('ch04_scooters', { state: ch5State({ flags: { embargo: false, ch05_loophole: true } }) }); free.start();
  const who = open.find('lucky');
  const real = Object.entries(riffs).filter(([id]) => !id.startsWith('dev'));
  for (const [id, r] of real) {
    const c = r.owner && open.find(r.owner) ? open.find(r.owner) : who;
    const want = id === 'hum' ? 'Not again.' : (r.kind === 'sync' || riffSounds(r) ? 'The contract.' : null);
    check(shut.lockFor(shut.find(c.id), { riff: id }) === 'The contract.', `${id}: before anybody reads it, it is closed`);
    const got = open.lockFor(c, { riff: id });
    check(got === want || (id === 'hum' && got === 'Not again.'), `${id}: ${JSON.stringify(got)}, wants ${JSON.stringify(want)}`);
    check(!free.lockFor(free.find(c.id), { riff: id }), `${id}: open once it is lifted`);
  }
  for (const id of ['stomp', 'smother', 'puddle', 'croissant', 'duct_tape', 'flying_squirrel']) if (riffs[id]) check(!riffSounds(riffs[id]), `${id} makes no sound`);
  check(real.filter(([id, r]) => !open.lockFor(who, { riff: id }) && r.kind !== 'sync').length >= 8, 'there is something left to do');
});

group('ch5: no instruments', (check) => {
  const m = ch5Battle('ch04_scooters', { state: ch5State({ flags: { ch05_loophole: true } }), noise: { word: 'PANOPTICON', decay: 0 } }); m.start();
  until(m, () => true);
  const label = (id) => m.commands(id).find((c) => c.id === 'strum').label;
  check(label('lucky') === 'LINT ROLL' && label('phoenix') === 'MEMO' && label('diego') === 'SPONGE' && label('sticky') === 'SPATULA', ['lucky', 'phoenix', 'diego', 'sticky'].map(label).join());
  const e = m.living('enemy')[0]; e.hp = e.maxHp = 9999;
  for (const [id, n] of [['lucky', 1], ['phoenix', 0], ['diego', 1], ['sticky', 1]]) {
    until(m, () => m.current.id === id);
    m.noise.letters = 0;
    m.act(id, { cmd: 'strum', target: e.uid });
    check(m.noise.letters === n, `${label(id)} lights ${n} (${m.noise.letters})`);
  }
  const loud = ch5Battle('ch04_scooters', { state: ch5State({ flags: { embargo: false } }) }); loud.start();
  check(loud.commands('lucky').find((c) => c.id === 'strum').label === 'STRUM', 'and it is a STRUM again when it is over');
});

/** Play the Dozen at an accuracy: `rng` rolls each accent. LISTENs at `listenAt` letters. */
function dozen(acc, { rng = makeRng(1), listenAt = 99, difficulty } = {}) {
  const m = ch5Battle('ch05_osmium_dozen', { state: ch5State(), rng, difficulty });
  m.start();
  let guard = 0;
  while (!m.ended && guard++ < 400) {
    if (!until(m, () => true)) break;
    const h = m.hush;
    if (h.phase === 'still') { m.act('sticky', { cmd: 'still' }); continue; }
    if (m.noise.letters >= listenAt) { m.act('sticky', { cmd: 'listen' }); continue; }
    m.act('sticky', { cmd: 'hush', hands: h.prompts.map((p) => (rng.int(0, 99) < acc ? p.dir : null)) });
  }
  return m;
}

group('ch5: The Osmium Dozen', (check) => {
  const m = ch5Battle('ch05_osmium_dozen', { state: ch5State() }); m.start(); until(m, () => true);
  check(m.current.id === 'sticky' && m.living('party').length === 1 && m.hushMachines().length === 4, 'Sticky, alone, and four machines');
  check(m.noise.word === 'PANOPTICON' && m.noise.letters === 0, 'the word is there, at zero');
  check(m.commands('sticky').map((c) => c.label).join() === 'HUSH,LISTEN' && m.commands('sticky')[1].disabled, 'HUSH, and LISTEN with nothing to put out');
  check(m.hush.prompts.length === 4 && new Set(m.hush.prompts.map((p) => p.uid)).size === 4, `the first wave is one hit each (${m.hush.prompts.length})`);
  const hands = () => m.hush.prompts.map((p) => p.dir);
  const wrong = (d) => ({ left: 'up', up: 'right', right: 'left' }[d]);
  // One late, one wrong, two right.
  const h = hands(); m.act('sticky', { cmd: 'hush', hands: [null, wrong(h[1]), h[2], h[3]] }); until(m, () => true);
  check(m.noise.letters === 2 && m.hush.left === 2 && m.hush.prompts.length === 2, `two got out: ${m.noise.letters} letters, ${m.hush.left} left`);
  const round = m.round;
  m.act('sticky', { cmd: 'listen' }); until(m, () => true);
  check(m.noise.letters === 0 && m.hush.left === 3 && m.round > round, `LISTEN: ${m.noise.letters} letters, and one twitched (${m.hush.left})`);
  m.act('sticky', { cmd: 'hush', hands: hands() }); until(m, () => true);
  check(m.hush.wave === 1 && m.hush.left === 8 && m.hush.prompts.length === 5, `the second four take two each (${m.hush.left})`);
  m.noise.letters = 5;
  m.act('sticky', { cmd: 'hush', hands: hands() }); until(m, () => true);
  check(m.noise.letters === 2, `a clean bar puts out three (${m.noise.letters})`);
  let guard = 0; while (m.hush.phase === 'bar' && guard++ < 20) { m.act('sticky', { cmd: 'hush', hands: hands() }); until(m, () => true); }
  check(m.hush.phase === 'still' && !m.ended && m.hush.wave === 2 && m.hush.downs >= 12, 'the twelfth is down, and it is not over');
  m.noise.letters = 3;
  check(m.hushStill(false) && m.noise.letters === 2 && m.hushStill(true) && m.noise.letters === 3, 'letters go out by themselves, and a move lights one');
  m.act('sticky', { cmd: 'still' });
  check(m.result === 'win' && m.noise.letters === 0 && m.rewards.xp === 160 && m.rewards.money === 0, `won, dark: ${JSON.stringify(m.rewards)}`);
  const lost = dozen(0);
  check(lost.result === 'lose' && lost.noise.letters === 10, `ten letters is the end of it (${lost.result})`);
  const easy = ch5Battle('ch05_osmium_dozen', { state: ch5State(), difficulty: 'easy' }); easy.start(); until(easy, () => true);
  easy.act('sticky', { cmd: 'hush', hands: [] });
  check(easy.noise.letters === 2, `EASY charges every second one (${easy.noise.letters})`);
  const N = 400;
  const cell = (acc, listenAt) => {
    let wins = 0, bars = 0;
    for (let i = 0; i < N; i++) { const b = dozen(acc, { rng: makeRng(7000 + i), listenAt, difficulty: 'normal' }); if (b.result === 'win') { wins++; bars += b.hush.bars; } }
    const r = { winPct: Math.round((wins * 1000) / N) / 10, bars: wins ? +(bars / wins).toFixed(1) : null };
    process.stdout.write(`${JSON.stringify({ test: 'monte-carlo-ch5', cell: `the dozen: ${acc}%${listenAt < 99 ? `, LISTEN at ${listenAt}` : ''}`, runs: N, ...r })}\n`);
    return r;
  };
  const a = cell(85, 99), b = cell(70, 7), c = cell(60, 7), d = cell(50, 7);
  check(a.winPct >= 98 && a.bars <= 9, `85% never loses (${a.winPct}%, ${a.bars} bars)`);
  check(b.winPct >= 96, `70% with LISTEN (${b.winPct}%)`);
  check(c.winPct >= 85 && d.winPct >= 55 && d.winPct <= 90, `60% ${c.winPct}, 50% ${d.winPct}`);
});

// The stairs, without BAJONKA. `careful`: the memo, STOMP or SMOTHER, and TUNE when three letters are lit.
const PANOPTICON = { word: 'PANOPTICON', decay: 2, reset: 5, colors: 'signal' };
const STAIRS = { embargo: true, ch05_loophole: true, cyan: true };
function ch5Quiet({ careful = true, rng = makeRng(1) } = {}) {
  return (m, me) => {
    const foes = m.targetable('enemy');
    if (!foes.length) return { cmd: 'tune' };
    const lowest = foes.slice().sort((a, c) => a.hp - c.hp)[0];
    const riff = (id) => m.riffMenu(me.uid).find((e) => e.id === id && !e.disabled);
    const weakest = m.living('party').slice().sort((a, c) => a.hp / a.maxHp - c.hp / c.maxHp)[0];
    if (me.id === 'diego' && weakest.hp / weakest.maxHp < 0.45 && riff('positive_vibration')) return { cmd: 'riff', riff: 'positive_vibration', target: weakest.uid };
    if (careful) {
      for (const id of ['stomp', 'smother']) if (riff(id)) return { cmd: 'riff', riff: id, target: lowest.uid, taps: gridTaps(rng, 0.6) };
      if (m.noise.letters >= 3 && me.id !== 'phoenix') return { cmd: 'tune' };
    }
    return { cmd: 'strum', target: lowest.uid };
  };
}

group('ch5: the stairs, by the rules', (check) => {
  const at = (letters, flags = STAIRS) => {
    const m = ch5Battle('ch05_second_floor', { state: ch5State({ flags }), rng: calmRng, noise: { ...PANOPTICON, letters } }); m.start();
    return m;
  };
  const reading = (letters) => {
    const m = at(letters); const from = m.events.length;
    m.act(m.enemies()[0].uid, { cmd: 'skill', skill: 'reading', target: [m.find('diego').uid] });
    return hitsOf(m, from)[0].amount;
  };
  const [none, four, nine] = [0, 4, 9].map(reading);
  check(none < four && four < nine, `Reading: ${none} in the quiet, ${four} at four letters, ${nine} at nine`);
  check(toastsOf(at(0)).some((t) => /every letter that is lit/.test(t)), 'the first stairs fight says the rule');
  // The Lint Strip: four letters, the whole room's, and nothing to do in the quiet.
  const m = at(6); m.inventory.push({ id: 'lint_strip', qty: 2 });
  until(m, () => true);
  const who = m.living('party')[0];
  const before = m.noise.letters;
  check(m.act(who.uid, { cmd: 'item', item: 'lint_strip', target: who.uid }) && m.noise.letters === before - 4, `the Lint Strip puts out four (${before} to ${m.noise.letters})`);
  // The word: everybody hit, everybody's AMP back.
  const st = ch5State({ flags: { embargo: false, cyan: false } }); st.words.push('krrrraaannnggggg'); st.meter = 100;
  const k = ch5Battle('ch05_second_floor', { state: st, rng: calmRng, noise: null }); k.start(); until(k, () => true);
  for (const c of k.party()) c.amp = 0;
  const from = k.events.length;
  check(k.act(k.living('party')[0].uid, { cmd: 'noise', word: 'krrrraaannnggggg' }) && new Set(hitsOf(k, from).map((h) => h.target)).size === 3, 'KRRRRAAANNNGGGGG hits all three');
  check(k.party().every((c) => c.amp === c.maxAmp), "and the band's AMP refills");
  // The Boiler: the tenth letter is the vent, not a Shush, and the word drops to three.
  const b = ch5Battle('ch05_boiler', { state: ch5State({ flags: STAIRS }), rng: makeRng(3), noise: { ...PANOPTICON, letters: 9 } }); b.start(); until(b, () => true);
  const vents = b.events.length;
  b.act(b.living('party')[0].uid, { cmd: 'strum', target: b.enemies()[0].uid });
  const hit = new Set(hitsOf(b, vents).map((h) => h.target));
  check(b.party().every((c) => hit.has(c.uid)) && b.noise.letters === 3 && b.noise.shushes === 0, `it vents on everybody, and three stay lit (${b.noise.letters}, ${b.noise.shushes})`);
});

group('ch5: the stairs and the Boiler', (check) => {
  const RUNS = Number(process.env.MC_RUNS || 200);
  const cell = (name, id, { careful = true, nodes = [] } = {}) => {
    let wins = 0, rounds = 0, cost = 0, shushes = 0;
    for (let i = 0; i < RUNS; i++) {
      const st = ch5State({ flags: STAIRS });
      st.party.get('sticky').nodes = [...new Set([...(st.party.get('sticky').nodes || []), ...nodes])];
      const pool0 = st.party.members.reduce((n, mm) => n + mm.hp, 0);
      const m = ch5Battle(id, { state: st, rng: makeRng(5000 + i), noise: PANOPTICON });
      run4(m, ch5Quiet({ careful, rng: makeRng(9000 + i) }));
      if (m.result !== 'win') continue;
      wins++; rounds += m.round; shushes += m.noise.shushes;
      cost += ((pool0 - m.party().reduce((n, c) => n + (c.ko ? 0 : c.hp), 0)) * 100) / pool0;
    }
    const out = { cell: name, runs: RUNS, winPct: Math.round((wins * 100) / RUNS), avgRound: wins ? +(rounds / wins).toFixed(1) : null, hpCostPct: wins ? Math.round(cost / wins) : null, shushes: wins ? +(shushes / wins).toFixed(1) : null };
    process.stdout.write(`${JSON.stringify({ test: 'monte-carlo-ch5', ...out })}\n`);
    return out;
  };
  for (const id of ['ch05_second_floor', 'ch05_recycling', 'ch05_boiler']) {
    const quiet = cell(`${id}: quiet`, id), loud = cell(`${id}: STRUM only`, id, { careful: false });
    const kit = cell(`${id}: quiet, with the silent kit`, id, { nodes: ['stomp', 'smother'] });
    if (id === 'ch05_boiler') check(loud.hpCostPct >= quiet.hpCostPct + 5, `the Boiler: loud is quick and it hurts (${loud.hpCostPct}% against ${quiet.hpCostPct}%)`);
    else check(quiet.avgRound <= 5 && kit.avgRound <= 4.5 && [quiet, loud, kit].every((c) => c.hpCostPct >= 9 && c.hpCostPct <= 25), `${id}: ${quiet.avgRound} rounds, ${quiet.hpCostPct}% of the pool`);
    check(kit.hpCostPct < quiet.hpCostPct, `${id}: STOMP and SMOTHER were made for this (${kit.hpCostPct}% against ${quiet.hpCostPct}%)`);
    check(quiet.winPct >= 98 && loud.winPct >= 95, `${id}: won (${quiet.winPct}%, ${loud.winPct}%)`);
  }
});

// ---- Chapter 6 (docs/chapters/CH06_DESIGN.md) -------------------------------------------------------------------
const CH6_START = readJson(path.join(ROOT, 'tests', 'fixtures', 'ch06_start.json'));
function ch6State({ flags = {}, bare = false } = {}) {
  const gs = new GameState({ characters, items, equipment, start }, null).newGame();
  gs.fromJSON(JSON.parse(JSON.stringify(CH6_START)));
  if (bare) for (const m of gs.party.members) m.nodes = []; // nobody has spent a jammy
  gs.party.healAll();
  Object.assign(gs.flags, flags);
  return gs;
}
const ch6Battle = (encounterId, { state = ch6State(), rng = makeRng(7), difficulty } = {}) => buildBattle({ state, data, encounterId, rng, difficulty });
const byPow = (m, actor) => m.riffMenu(actor.uid).filter((r) => !r.disabled && riffs[r.id].pow && riffs[r.id].target !== 'ally').sort((a, b) => riffs[b.id].pow - riffs[a.id].pow);
/** The biggest single hit in the window, else a STRUM. */
const ch6Big = (m, actor) => {
  const t = lowestEnemy(m).uid;
  if (m.finale) return { cmd: 'finale' };
  const r = byPow(m, actor).filter((x) => !x.grid && riffs[x.id].target === 'enemy')[0];
  return r ? { cmd: 'riff', riff: r.id, target: t } : { cmd: 'strum', target: t };
};
const ch6Strum = (m) => (m.finale ? { cmd: 'finale' } : { cmd: 'strum', target: lowestEnemy(m).uid });
/** A player who looks after the band: a slice for whoever is under two fifths, AMP on hits, TUNE when it is gone. */
const ch6Careful = (m, actor) => {
  if (m.finale) return { cmd: 'finale' };
  const hurt = m.living('party').sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
  if (hurt.hp < hurt.maxHp * 0.45) {
    const aura = m.syncMenu(actor.uid).find((s) => s.id === 'shared_aura' && !s.disabled);
    if (aura) return { cmd: 'sync', sync: 'shared_aura' };
    const food = m.usableItems().find((e) => !e.disabled && e.effect && (e.effect.hp || e.effect.hpPct || e.effect.hpPctAll));
    if (food) return { cmd: 'item', item: food.id, target: hurt.uid };
  }
  return ch6Big(m, actor);
};
/** One who leans on Sticky's thirteen and anything else that hits many times. */
const ch6Small = (m, actor) => {
  if (m.finale) return { cmd: 'finale' };
  const g = m.riffMenu(actor.uid).find((r) => r.grid && !r.disabled);
  return g ? { cmd: 'riff', riff: g.id, target: lowestEnemy(m).uid, taps: [1, 1, 1, 1, 0] } : { cmd: 'strum', target: lowestEnemy(m).uid };
};

group('ch6: the lean, in a fight', (check) => {
  const m = ch6Battle('ch06_landing', { rng: calmRng }); m.start();
  check(m.lean === 'party' && m.setlistNote.text === 'DOWNHILL: YOU', 'the first round is thrown downhill by the band');
  check(toastsOf(m).includes('Downhill hits harder. The slip says whose round it is.') && m.flags.ch06_leanFight, 'the first fight says the rule');
  const e = m.living('enemy')[0];
  const lucky = m.find('lucky');
  const hit = (side, actor, target, move) => { m.lean = side; const from = m.events.length; m.attack(actor, target, { pow: 100, alwaysHit: true, ...move }); target.hp = target.maxHp; return hitsOf(m, from)[0].amount; };
  const flat = hit(null, lucky, e, { freq: 'PHYS' });
  check(hit('party', lucky, e, { freq: 'PHYS' }) === Math.floor(flat * 1.5) || Math.abs(hit('party', lucky, e, { freq: 'PHYS' }) / flat - 1.5) < 0.05, 'PHYS downhill: half again');
  check(Math.abs(hit('enemy', lucky, e, { freq: 'PHYS' }) / flat - 2 / 3) < 0.05, 'PHYS uphill: two thirds');
  const loud = hit(null, lucky, e, { freq: 'HIGH' });
  check(hit('party', lucky, e, { freq: 'HIGH' }) === loud && hit('enemy', lucky, e, { freq: 'HIGH' }) === loud, 'sound does not care which way is down');
  const back = hit(null, e, lucky, { freq: 'PHYS' });
  check(hit('enemy', e, lucky, { freq: 'PHYS' }) > back && hit('party', e, lucky, { freq: 'PHYS' }) < back, 'and it goes for them too');
  m.endRound(); m.beginRound();
  check(m.lean === 'enemy' && m.setlistNote.text === 'DOWNHILL: THEM', 'then it is their round');
  const again = ch6Battle('ch06_spin_cycle', { state: ch6State({ flags: { ch06_leanFight: true } }) }); again.start();
  check(!toastsOf(again).some((t) => /Downhill/.test(t)), 'the second fight does not say it again');
  // This Way: whoever it points at plays last.
  const w = ch6Battle('ch06_landing', { rng: calmRng }); w.start();
  const sign = w.enemies().find((x) => x.id === 'exit_sign');
  w.turnIndex = -1;
  const first = w.find(w.order.find((u) => w.find(u).side === 'party'));
  w.act(sign.uid, { cmd: 'skill', skill: 'this_way', target: [first.uid] });
  check(w.order[w.order.length - 1] === first.uid, 'This Way sends somebody to the bottom of the SETLIST');
});

group('ch6: the Claims Adjuster', (check) => {
  const m = ch6Battle('ch06_adjuster', { rng: calmRng }); m.start();
  const it = m.enemies()[0];
  check(it.deductible === 30 && m.setlistNote.text === 'DEDUCTIBLE: 30', 'it opens at 30, and the slip says so');
  const sticky = m.find('sticky');
  let from = m.events.length;
  m.attack(sticky, it, { pow: 20, freq: 'PHYS', alwaysHit: true });
  check(it.hp === it.maxHp && hitsOf(m, from)[0].amount === 0 && hitsOf(m, from)[0].zero, 'a small hit does nothing and says 0');
  check(m.events.slice(from).some((e) => e.type === 'text' && e.text === 'Below the deductible.'), 'and why');
  const with30 = (() => { const hp = it.hp; m.attack(m.find('lucky'), it, { pow: 200, freq: 'HIGH', alwaysHit: true }); const d = hp - it.hp; it.hp = hp; return d; })();
  it.deductible = 0;
  const bare = (() => { const hp = it.hp; m.attack(m.find('lucky'), it, { pow: 200, freq: 'HIGH', alwaysHit: true }); const d = hp - it.hp; it.hp = hp; return d; })();
  check(bare - with30 === 30, `the first thirty come off the front (${bare}, ${with30})`);
  it.deductible = 30;
  const seen = [];
  for (let i = 0; i < 9; i++) { m.endRound(); seen.push(it.deductible); m.beginRound(); }
  check(seen.join() === '35,40,45,50,55,60,60,60,60', `five a round, and it stops at sixty (${seen.join()})`);
  check(m.events.some((e) => e.type === 'say' && e.text === 'My brain thinks one big one.'), 'Phoenix says it out loud in the fifth round');
  // ACT OF GOD is announced every fourth round and fires on the next, unless somebody cancels it.
  const g = ch6Battle('ch06_adjuster', { rng: calmRng }); g.start(); g.round = 4;
  const god = g.enemies()[0];
  const notice = g.decide(god);
  g.act(god.uid, notice);
  check(notice.skill === 'notice' && god.reach && god.reach.fire === 'act_of_god' && g.announced(god), 'the fourth round is the announcement');
  g.meter = 99;
  from = g.events.length;
  g.act('lucky', { cmd: 'noise', word: 'bzzzzt', target: god.uid });
  check(!god.reach && g.events.slice(from).some((e) => e.type === 'text' && e.text === 'Not covered.'), 'BZZZZT takes it back');
  check(g.commands('lucky').find((c) => c.id === 'bail').reason === 'It has your address.', 'no leaving');
  check(g.bajonkaFate(god).fate === 'serve', 'BAJONKA serves it');
});

group('ch6: the Sludge Duel', (check) => {
  const barsOf = (m) => m.events.filter((e) => e.type === 'bar' && e.id === 'GRAVITY').map((e) => e.value).join();
  const lettersOf = (m) => m.events.filter((e) => e.type === 'letter').map((e) => e.letter).join('');
  const kurtOf = (m) => m.enemies().find((e) => e.id === 'kurt');
  const WANT = '12,26,42,60,80,100';
  const whole = (m, what) => {
    check(m.result === 'win' && m.round === 6, `${what}: six rounds (${m.result}, ${m.round})`);
    check(barsOf(m) === WANT && lettersOf(m) === 'DOOOOM', `${what}: ${barsOf(m)} ${lettersOf(m)}`);
    const sum = m.events.filter((e) => e.type === 'damage' && e.target === 'kurt' && !e.miss).reduce((n, e) => n + e.amount, 0);
    check(sum === m.vars.ch06_dealt && sum === m.dealt, `${what}: the numbers add up (${sum}, ${m.vars.ch06_dealt})`);
    check(m.vars.ch06_lastChord > 0 && m.party().every((c) => !c.ko), `${what}: everybody is standing for the last one (${m.vars.ch06_lastChord})`);
    check(m.rewards.xp === 0 && m.rewards.money === 0 && !m.rewards.levelups.length && !m.rewards.drops.length, `${what}: it pays nothing`);
  };
  for (const [name, policy] of [['big hits', ch6Big], ['strum', ch6Strum], ['careful', ch6Careful], ['thirteen', ch6Small], ['nothing', (m) => (m.finale ? { cmd: 'finale' } : { cmd: 'tune' })]]) {
    const m = ch6Battle('ch06_sludge_duel', { rng: makeRng(11) }); run4(m, policy); whole(m, name);
  }
  // Every riff, word and item in the game, tried on it. Nothing moves the bar and nothing ends it early.
  {
    const list = [
      ...Object.keys(riffs).filter((id) => riffs[id].kind === 'riff').map((id) => (a) => ({ cmd: 'riff', riff: id, target: 'kurt', scripted: true })),
      ...Object.keys(riffs).filter((id) => riffs[id].kind === 'noise' && !riffs[id].scripted).map((id) => () => ({ cmd: 'noise', word: id, target: 'kurt' })),
      ...Object.keys(riffs).filter((id) => riffs[id].kind === 'sync').map((id) => () => ({ cmd: 'sync', sync: id, target: 'kurt' })),
      ...Object.keys(items).filter((id) => items[id].effect).map((id) => (a) => ({ cmd: 'item', item: id, target: a.uid })),
      () => ({ cmd: 'bail' }), () => ({ cmd: 'bajonka', target: 'kurt' }), () => ({ cmd: 'talk', target: 'kurt', handle: 'hey_man' }),
    ];
    let i = 0; let played = 0;
    while (i < list.length) {
      const m = ch6Battle('ch06_sludge_duel', { rng: makeRng(100 + i) });
      for (const id of Object.keys(items)) if (items[id].effect) m.inventory.push({ id, qty: 9 });
      run4(m, (mm, actor) => {
        if (mm.finale) return { cmd: 'finale' };
        for (const c of mm.party()) { c.amp = c.maxAmp; if (!c.ko) c.hp = c.maxHp; }
        mm.meter = 99; mm.money = 99; mm.moneySpent = 0;
        const a = i < list.length ? list[i++](actor) : { cmd: 'tune' };
        if (a.cmd === 'riff' && riffs[a.riff].node) actor.nodes = [...new Set([...actor.nodes, riffs[a.riff].node])];
        played += 1;
        return a;
      });
      whole(m, `the whole catalogue, from ${i}`);
    }
    check(played > list.length - 1, `${played} things tried`);
  }
  // HEAVIER RIFF: on loan, first in the list, heavier every time, with no ceiling.
  {
    const m = ch6Battle('ch06_sludge_duel', { rng: calmRng }); m.start();
    const row = m.riffMenu('lucky')[0];
    check(row.id === 'heavier_riff' && row.cost === 4 && !row.disabled, 'HEAVIER RIFF is the first row');
    check(!ch6Battle('ch06_adjuster').riffMenu('lucky').some((r) => r.id === 'heavier_riff'), 'and only in this fight');
    const big = [];
    for (let i = 0; i < 8; i++) {
      m.find('lucky').amp = 32; const from = m.events.length;
      m.act('lucky', { cmd: 'riff', riff: 'heavier_riff', target: 'kurt' });
      if (i === 3) m.act('lucky', { cmd: 'strum', target: 'kurt' }); // not in a row, and it still counts
      big.push(hitsOf(m, from)[0].amount);
    }
    check(big.every((n, i) => !i || n > big[i - 1]) && big[7] > big[0] * 3.5, `heavier every time: ${big.join()}`);
    check(m.commands('lucky').find((c) => c.id === 'bajonka').reason === "She isn't here.", 'BAJONKA is gray');
    check(m.commands('lucky').find((c) => c.id === 'bail').reason === 'To where?', 'and there is nowhere to go');
  }
  // REVERENT and GRINDING.
  {
    const m = ch6Battle('ch06_sludge_duel', { rng: calmRng }); m.start();
    const diego = m.find('diego'), sticky = m.find('sticky');
    check(hasStatus(diego, 'REVERENT') && !hasStatus(sticky, 'GRINDING'), 'Diego is listening from the start; Sticky is not grinding yet');
    m.cure(diego, 'REVERENT');
    check(hasStatus(diego, 'REVERENT') && m.events.some((e) => e.text === 'He does not want to be cured.'), 'he does not want to be cured');
    let from = m.events.length;
    const acted = [];
    run4(m, (mm, a) => { acted.push(`${mm.round}:${a.id}`); return { cmd: 'tune' }; }, { until: (mm) => mm.round === 4 });
    check(!acted.some((x) => /^[123]:diego/.test(x)), 'he does not act for three rounds');
    const said = m.events.filter((e) => e.type === 'say' && e.who === 'diego').map((e) => e.text);
    check(said.length === 4 && said[0] === 'Man. Listen to that LOW END.' && said[3] === "Okay. I'm back. I'm sorry, man. Let's go.", `three lines, and then he is back: ${said.join(' / ')}`);
    check(!hasStatus(diego, 'REVERENT') && hasStatus(sticky, 'GRINDING'), 'round 4: Diego is up; Sticky is grinding');
    const lines = m.events.filter((e) => e.type === 'say').map((e) => e.text);
    check(lines.slice(0, 3).join('|') === "That's not a health bar.|My brain thinks it's a weather report.|We'll hit it anyway.", 'the label is argued about first');
    check(lines.includes('Lovely. I have a dinner.') && m.events.some((e) => e.type === 'stage' && e.fx === 'yacht'), 'and he leaves');
    from = m.events.length;
    sticky.gridRound = 0; m.endRound();
    const spark = m.events.slice(from).find((e) => e.status === 'GRINDING' && e.type === 'damage');
    check(spark && spark.amount === Math.floor(sticky.maxHp * 0.05), `he sparks for five percent (${spark && spark.amount})`);
    from = m.events.length;
    m.act('sticky', { cmd: 'riff', riff: 'thirteen_eight', target: 'kurt', taps: [1, 0, 0, 0, 0] }); m.endRound();
    check(!m.events.slice(from).some((e) => e.status === 'GRINDING' && e.type === 'damage'), 'and a bar of thirteen stops it for the round');
    // TALK: one handle. His eyes move, and the bar does not.
    const at = kurtOf(m).bar.value;
    m.act('diego', { cmd: 'talk', target: 'kurt', handle: 'hey_man' });
    check(m.talkMenu('diego', 'kurt').map((h) => h.label).join() === 'HEY, MAN.' && kurtOf(m).bar.value === at && m.flags.ch06_talkedKurt, 'HEY, MAN.');
  }
  // DAZED, STUCK and BZZZZT save the band that round's damage. The letter comes out anyway.
  for (const [how, stop] of [['DAZED', (m) => m.inflict(kurtOf(m), 'DAZED', 1)], ['BZZZZT', (m) => { m.meter = 99; m.act('lucky', { cmd: 'noise', word: 'bzzzzt', target: 'kurt' }); }]]) {
    const m = ch6Battle('ch06_sludge_duel', { rng: calmRng });
    run4(m, () => ({ cmd: 'tune' }), { until: (mm, t) => mm.round === 3 && t.actor.id === 'lucky' });
    stop(m); m.find('lucky').acted = true;
    const from = m.events.length;
    run4(m, () => ({ cmd: 'tune' }), { until: (mm) => mm.round === 4 });
    const mid = m.events.slice(from);
    check(!mid.some((e) => e.type === 'damage' && e.by === 'kurt') && mid.filter((e) => e.type === 'letter').length === 1 && kurtOf(m).bar.value === 42, `${how}: no damage, and the O comes out`);
    run4(m, (mm) => (mm.finale ? { cmd: 'finale' } : { cmd: 'tune' })); whole(m, `after ${how}`);
  }
  // The band falls early, and nobody loses.
  {
    const m = ch6Battle('ch06_sludge_duel', { rng: makeRng(5) });
    run4(m, () => ({ cmd: 'tune' }), { until: (mm) => mm.round === 3 });
    for (const c of m.party()) { c.hp = 1; c.tuning = false; }
    run4(m, (mm) => (mm.finale ? { cmd: 'finale' } : { cmd: 'strum', target: 'kurt' }));
    whole(m, 'a wipe in round 3');
    check(m.wipeFired === true && m.find('lucky').hp === 1, 'Lucky gets up at 1 HP for the end');
  }
  // ONE MORE CHORD: one line in the window, and it waits.
  {
    const m = ch6Battle('ch06_sludge_duel', { rng: calmRng });
    run4(m, () => ({ cmd: 'tune' }), { until: (mm) => !!mm.finale });
    check(m.commands('lucky').map((c) => c.label).join() === 'ONE MORE CHORD' && m.getTurnOrder().length === 0, 'one line, and an empty SETLIST');
    check(m.advance().actor.id === 'lucky' && m.advance().needsInput && !m.ended, 'it waits for as long as the player does');
    m.act('lucky', { cmd: 'finale' });
    check(m.result === 'win' && m.vars.ch06_lastChord >= 700 && m.vars.ch06_lastChord <= 1000, `the number is real: ${m.vars.ch06_lastChord}`);
  }
});

group('ch6: what the fights cost', (check) => {
  const RUNS = Number(process.env.MC_RUNS || 200);
  const cell = (id, name, policy, { difficulty, bare = false } = {}) => {
    let wins = 0, rounds = 0, cost = 0, dealt = 0, wipes = 0;
    for (let i = 0; i < RUNS; i++) {
      const st = ch6State({ bare });
      const pool0 = st.party.members.reduce((n, mm) => n + mm.hp, 0) - (st.flags.bench_warner ? 0 : 0);
      const m = ch6Battle(id, { state: st, rng: makeRng(7000 + i), difficulty });
      const pool = m.party().reduce((n, c) => n + c.maxHp, 0);
      let left = null;
      run4(m, (mm, a) => { if (mm.finale && left === null) left = mm.party().reduce((n, c) => n + c.hp, 0); return policy(mm, a); });
      dealt += m.dealt; if (m.wipeFired) wipes++;
      if (m.result !== 'win') continue;
      wins++; rounds += m.round;
      cost += ((pool - (left ?? m.party().reduce((n, c) => n + (c.ko ? 0 : c.hp), 0))) * 100) / pool;
      void pool0;
    }
    const out = { cell: `${id}: ${name}${difficulty ? ` (${difficulty})` : ''}`, runs: RUNS, winPct: Math.round((wins * 100) / RUNS), avgRound: wins ? +(rounds / wins).toFixed(1) : null, hpCostPct: wins ? Math.round(cost / wins) : null, ...(dealt ? { dealt: Math.round(dealt / RUNS), wipes } : {}) };
    process.stdout.write(`${JSON.stringify({ test: 'monte-carlo-ch6', ...out })}\n`);
    return out;
  };
  for (const id of ['ch06_landing', 'ch06_spin_cycle']) {
    const s = cell(id, 'STRUM only', ch6Strum), b = cell(id, 'riffs', ch6Big);
    check(s.winPct >= 98 && b.winPct >= 99, `${id}: won (${s.winPct}%, ${b.winPct}%)`);
    check(b.hpCostPct >= 8 && s.hpCostPct <= 35, `${id}: it costs something (${b.hpCostPct}% to ${s.hpCostPct}%)`);
  }
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const big = cell('ch06_adjuster', 'big ones', ch6Big, { difficulty }), strum = cell('ch06_adjuster', 'STRUM only', ch6Strum, { difficulty }), small = cell('ch06_adjuster', 'thirteen', ch6Small, { difficulty });
    check(big.winPct >= (difficulty === 'hard' ? 85 : 98), `the Adjuster on ${difficulty}: big hits win (${big.winPct}%)`);
    if (difficulty === 'normal') check(strum.winPct >= 60 && small.winPct >= 40, `and nobody is stuck on it (${strum.winPct}%, ${small.winPct}%)`);
    const hits = cell('ch06_sludge_duel', 'only hits', ch6Big, { difficulty }), care = cell('ch06_sludge_duel', 'careful', ch6Careful, { difficulty });
    check(hits.winPct === 100 && care.winPct === 100 && care.hpCostPct <= hits.hpCostPct, `the Duel on ${difficulty}: ${100 - hits.hpCostPct}% left hitting, ${100 - care.hpCostPct}% left careful`);
  }
});

group('covers: one slot, five moves (docs/PROGRESSION.md "Covers")', (check) => {
  const riffs = data.riffs;
  check(allCovers(riffs).join() === 'siren,shhhh,swing,audit,deductible,repossess' && allCovers(riffs).every((id) => !riffs[id].level && !riffs[id].node && data.encounters[riffs[id].cover.from]), 'six covers, one a chapter from 2 to 7, each from a fight that exists, none in a tree');
  // The slot: the cover is on the list of whoever plays it, and nobody else's.
  const band = () => [seed('lucky', 12), seed('phoenix', 12), seed('diego', 12), ST(12)];
  const none = ch3({ party: band(), enemyIds: ['goose'] });
  none.start();
  check(!none.party().some((c) => none.knownRiffs(c).some((id) => riffs[id].cover)), 'an empty slot: nobody has a cover');
  const m = ch3({ party: band(), enemyIds: ['goose', 'goose'], vars: { cover: 'siren' } });
  m.start();
  check(m.knownRiffs(m.find('lucky')).includes('siren') && !m.knownRiffs(m.find('phoenix')).includes('siren') && m.riffMenu('lucky').some((r) => r.id === 'siren'), 'SIREN in the slot is on Lucky\'s RIFF list');
  m.find('lucky').amp = 9;
  const from = m.events.length;
  check(m.act('lucky', { cmd: 'riff', riff: 'siren' }) && ofType(m, 'damage', from).filter((e) => !e.miss).length >= 1 && ofType(m, 'damage', from).length === 2, 'SIREN hits every enemy');
  // SHHHH: a NOISE move does not come out for two rounds, and it makes no noise itself.
  const h = ch3({ party: band(), enemyIds: ['riot_drone'], vars: { cover: 'shhhh' } });
  h.start();
  const drone = h.living('enemy')[0];
  check(h.act('diego', { cmd: 'riff', riff: 'shhhh', target: drone.uid }) && hasStatus(drone, 'HUSHED'), 'SHHHH hushes one enemy');
  const lucky = h.find('lucky');
  const hp = lucky.hp;
  let at = h.events.length;
  check(h.doSkill(drone, { skill: 'zap', target: [lucky.uid], locked: true }) === true && lucky.hp === hp && textsOf(h, at).some((t) => /Nothing comes out/.test(t)), 'its ZAP does not come out, and the turn is spent');
  check(h.doSkill(drone, { skill: 'bump', target: [lucky.uid] }) === true && lucky.hp < hp, 'a move that is not NOISE still lands');
  // AUDIT: reads the buffs out, strikes the strongest.
  const a = ch3({ party: band(), enemyIds: ['goose'], vars: { cover: 'audit' } });
  a.start();
  const goose = a.living('enemy')[0];
  a.inflict(goose, 'BASS_UP', 3); a.inflict(goose, 'BRISTLING', 3);
  at = a.events.length;
  a.find('phoenix').amp = 9;
  check(a.act('phoenix', { cmd: 'riff', riff: 'audit', target: goose.uid }), 'AUDIT plays');
  check(!a.isAlive(goose) || (!hasStatus(goose, 'BRISTLING') && hasStatus(goose, 'BASS_UP') && textsOf(a, at).some((t) => /BASS UP, BRISTLING|BRISTLING, BASS UP/.test(t)) && textsOf(a, at).includes('BRISTLING: struck.')), `it reads both and strikes BRISTLING, the bigger one: ${textsOf(a, at).join(' / ')}`);
  // DEDUCTIBLE: the first 10 of every hit on the band does nothing, for two rounds.
  const d = ch3({ party: band(), enemyIds: ['goose'], vars: { cover: 'deductible' } });
  d.start();
  d.find('sticky').amp = 9;
  check(d.act('sticky', { cmd: 'riff', riff: 'deductible' }) && d.party().every((c) => hasStatus(c, 'COVERED')), 'DEDUCTIBLE covers the whole band');
  const l = d.find('lucky');
  const h0 = l.hp;
  d.damage(l, 25, { by: 'goose' });
  check(h0 - l.hp === 15, `a hit of 25 does 15 (${h0 - l.hp})`);
  at = d.events.length;
  d.damage(l, 8, { by: 'goose' });
  check(h0 - l.hp === 15 && ofType(d, 'damage', at).some((e) => e.zero) && textsOf(d, at).includes('Below the deductible.'), 'and a hit of 8 does nothing, and says so');
  // SWING: timed, and marked late for the scene's judge.
  const w = ch3({ party: [seed('lucky', 12), seed('phoenix', 12), seed('warner', 12)], enemyIds: ['t_big'], vars: { cover: 'swing' } });
  w.start();
  const row = w.riffMenu('phoenix').find((r) => r.id === 'swing');
  check(row && row.timed && row.late && !row.disabled, 'SWING is a timed riff that lands late, and it needs a drummer');
  w.find('phoenix').amp = 9;
  at = w.events.length;
  w.act('phoenix', { cmd: 'riff', riff: 'swing', target: w.living('enemy')[0].uid, timing: 'on' });
  check(ofType(w, 'damage', at).some((e) => e.crit), 'landed late, it is a crit');
  // Learning: beating the act teaches its cover, once, and an empty slot takes it.
  const st = ch2State();
  check(Array.isArray(st.vars.covers) && st.vars.covers.length === 0 && st.vars.cover === null, 'a new save has no covers');
  check(learnCover(st, riffs, 'ch02_riot_solo') === 'siren' && st.vars.cover === 'siren' && learnCover(st, riffs, 'ch02_riot_solo') === null, 'the Riot Solo teaches SIREN, once, into the empty slot');
  check(learnCover(st, riffs, 'ch03_tantrum') === 'shhhh' && st.vars.cover === 'siren' && st.vars.covers.join() === 'siren,shhhh', 'a second cover is learned and the slot keeps what it holds');
  check(setCover(st, 'shhhh') && st.vars.cover === 'shhhh' && !setCover(st, 'audit'), 'the slot takes a learned cover, and only a learned one');
  check(learnCover(st, riffs, 'ch04_great_big_thing') === null, 'Alibi\'s cannot be learned');
  const old = ch2State();
  delete old.vars.covers; delete old.vars.cover;
  old.flags.ch2Complete = true; old.flags.ch3Complete = true;
  ensureCovers(old, riffs);
  check(old.vars.covers.join() === 'siren,shhhh' && old.vars.cover === 'shhhh', 'a save from before covers learns the ones its finished chapters gave');
});

group('the setlist', (check) => {
  const setlist = readJson(path.join(DATA, 'setlist.json'));
  const gigData = { ...ch3data, setlist };
  gigData.makeSeed = (id, member = {}, opts = {}) => partySeed(gigData, id, member, opts);
  const gig = (order, { enemyIds = ['t_big'], party = [seed('lucky', 10), seed('phoenix', 10)], rng = calmRng } = {}) =>
    new BattleModel({ encounter: { id: 't_gig', enemies: enemyIds }, party, data: gigData, rng, vars: order ? { setlist: { t_gig: order } } : {}, money: 10 });
  const tune = () => ({ cmd: 'tune' });
  const sideOf = (m, uid) => m.combatants.find((c) => c.uid === uid).side;
  // No plate: plain.
  const plain = gig(null); plain.start();
  check(plain.songs.length === 0 && plain.song === null && ofType(plain, 'song').length === 0, 'a fight with no plate plays no songs');
  // The one about us: Punk at the top of its round.
  const a = gig(['monsters', 'eclipse', 'vermis']); a.start();
  check(a.song.id === 'monsters' && a.meter === plain.meter + setlist.songs.monsters.effect.toon && textsOf(a).includes(setlist.songs.monsters.line), 'round 1 is the first song: Monsters, and the Punk it brings');
  check(ofType(a, 'song')[0].n === 1 && ofType(a, 'song')[0].of === 3, 'the round says which song it is');
  // The one that thrashes: the band is in first, whatever it rolled.
  toRound(a, 2, tune);
  const order2 = a.getTurnOrder().map((t) => sideOf(a, t.uid || t));
  check(a.song.id === 'eclipse' && order2.indexOf('enemy') > order2.lastIndexOf('party'), 'round 2 is The Eclipse of Liberation: the band plays before anybody');
  // The one that doesn't end: AMP comes back at the end of its round.
  toRound(a, 3, tune);
  for (const c of a.party()) c.amp = 0;
  const before = a.party().map((c) => c.amp);
  toRound(a, 4, tune);
  check(a.party().every((c, i) => c.amp >= before[i] + setlist.songs.vermis.effect.amp), 'round 3 is Vermis Aeternus: AMP comes back when it ends');
  check(ofType(a, 'song')[2].stage === 'worm' && !ofType(a, 'song')[0].stage, 'the eternal worm turns behind Vermis Aeternus, and behind nothing else');
  check(a.song === null && ofType(a, 'song').length === 3, 'round 4 has no song: the set is over and the rounds are plain');
  // What the band deals: the one that rocks hits harder, the irreverent one hits softer.
  const dealt = (order) => {
    const m = gig(order, { rng: zeroRng, party: [seed('lucky', 10)] });
    const t = playUntil(m, (mm, turn) => turn.needsInput);
    const foe = m.enemies()[0];
    const at = m.events.length;
    m.act(t.actor.uid, { cmd: 'strum', target: foe.uid });
    return ofType(m, 'damage', at).filter((e) => e.target === foe.uid)[0].amount;
  };
  const base = dealt(null);
  check(dealt(['spud', 'monsters', 'vermis']) > base && dealt(['inflation', 'monsters', 'vermis']) < base, `Spud Nothin' deals more than plain (${base}), Inflation less`);
  const slow = gig(['vanguard', 'monsters', 'vermis']); slow.start();
  const order1 = slow.getTurnOrder().map((t) => sideOf(slow, t.uid || t));
  check(order1.indexOf('party') > order1.lastIndexOf('enemy'), 'and Red Star Vanguard puts the band in last');
});

group('TERMS & CONDITIONS', (check) => {
  const terms = readJson(path.join(DATA, 'terms.json'));
  const swarm = { ...enemies, t_lawyer: { ...enemies.drone, name: 'Lawyer', stats: { hp: 9000, atk: 1, def: 0, spd: 1 }, weak: [], resist: [], traits: { accepts: true }, ai: [] }, t_wall: { ...enemies.drone, name: 'Wall', stats: { hp: 9000, atk: 1, def: 0, spd: 1 }, weak: [], resist: [], traits: {}, ai: [] } };
  const d7 = { ...data, terms, enemies: swarm };
  d7.makeSeed = (id, member = {}, opts = {}) => partySeed(d7, id, member, opts);
  const bank = ['void_where', 'all_rights', 'not_for_resale', 'resemblance', 'exact_change', 'violators', 'disturbing', 'late_fees'];
  const bare = (extra = {}) => ({ ...seed('lucky', 19, extra), equip: { instrument: null, rig: null, wear: null, sticker: null }, atk: 40 });
  const fight = ({ party = [bare()], enemyIds = ['t_wall', 't_wall'], flags = { ch07_termsOn: true }, encounter = {}, rng = calmRng } = {}) => {
    const m = new BattleModel({ encounter: { enemies: enemyIds, ...encounter }, party, data: d7, rng, flags, vars: { terms: [...bank] }, money: 0 });
    m.start();
    return m;
  };
  const mine = (m) => playUntil(m, (mm, t) => t.needsInput && t.actor.id === 'lucky');
  const off = fight({ flags: {} });
  check(!off.find('lucky').maxBreath && off.commands('lucky').some((c) => c.label === 'RIFF'), 'before the drone there is no Breath, and RIFF is RIFF');
  const m = fight(); mine(m);
  const L = m.find('lucky');
  check(L.maxBreath === 10 && L.breath === 10, 'Breath starts full at ten');
  check(m.commands('lucky')[1].id === 'riff' && m.commands('lucky')[1].label === 'TERMS' && m.commands('lucky')[1].panel === 'terms', 'the second row says TERMS');
  const rows = Object.fromEntries(m.riffMenu('lucky').map((r) => [r.id, r]));
  check(rows.power_chord.disabled && rows.power_chord.reason === 'No guitar.' && !rows.pseudopod_slap.disabled && rows.headache.right === '7 BR' && !rows.headache.disabled, 'GUITAR riffs are gray, SLIME is on AMP, VOICE is on Breath');
  check(m.act('lucky', { cmd: 'riff', riff: 'power_chord' }) === false, 'and a GUITAR riff is refused');
  const menu = m.termsMenu('lucky', ['resemblance']);
  check(menu.line.breath === 6 && menu.line.pow === 182 && menu.rows.find((r) => r.id === 'resemblance').reason === 'Already said.' && !menu.rows.find((r) => r.id === 'void_where').disabled, 'a line shows what it has come to');
  check(m.termsMenu('lucky', ['void_where', 'all_rights']).rows.every((r) => r.disabled), 'two clauses to a line');
  check(m.act('lucky', { cmd: 'terms', clauses: ['void_where', 'all_rights', 'not_for_resale'] }) === false, 'a third clause is refused');
  const at = m.events.length;
  const foe = m.enemies()[1];
  check(m.act('lucky', { cmd: 'terms', clauses: ['resemblance', 'void_where'], target: foe.uid }), 'the line goes out');
  const said = ofType(m, 'clause', at)[0];
  check(L.breath === 1 && said.words === 16 && said.text.includes(' AND VOID WHERE') && ofType(m, 'damage', at)[0].target === foe.uid, `sixteen words at one enemy cost nine Breath (${L.breath} left)`);
  mine(m);
  check(L.breath === 4, 'three come back at the start of the next turn');
  check(m.termsMenu('lucky').rows.find((r) => r.id === 'resemblance').reason === 'needs 6 Breath', 'a clause that costs too much says so');
  const dmg = (ids, extra) => { const x = fight({ party: [bare(extra)] }); mine(x); const i = x.events.length; x.act('lucky', { cmd: 'terms', clauses: ids, target: x.enemies()[0].uid }); return ofType(x, 'damage', i)[0].amount; };
  check(dmg(['resemblance']) > dmg(['void_where']) && dmg(['void_where']) > dmg(['not_for_resale']), 'longer is louder');
  check(dmg(['void_where'], { nodes: ['banter', 'hum'] }) > dmg(['void_where']), 'a VOICE node makes all of it hit harder while the slot is empty');
  const v = fight({ party: [bare({ nodes: ['banter', 'hum'] })] });
  check(v.find('lucky').maxBreath === 12, 'and is a point of Breath');
  const g = fight({ party: [{ ...bare(), equip: { ...bare().equip, instrument: 'beatup_guitar' } }] }); mine(g);
  check(g.commands('lucky')[1].label === 'RIFF' && !g.riffMenu('lucky').find((r) => r.id === 'power_chord').disabled && g.act('lucky', { cmd: 'terms', clauses: ['void_where'] }), 'with a guitar RIFF is back, and Lucky can still shout');
  // Kickers.
  const k = fight(); mine(k);
  const meter = k.meter;
  k.act('lucky', { cmd: 'terms', clauses: ['late_fees', 'disturbing'], target: k.enemies()[0].uid });
  check(hasStatus(k.enemies()[0], 'TEMPO_DOWN') && k.meter >= meter + 10, 'a PAST DUE clause does its small thing');
  // ACCEPTED.
  const s = fight({ enemyIds: ['t_lawyer'] }); mine(s);
  s.act('lucky', { cmd: 'terms', clauses: ['void_where'] });
  check(ofType(s, 'accepted').length === 0 && s.clauseWords === 5, 'the swarm hears it once');
  mine(s);
  let i = s.events.length;
  s.act('lucky', { cmd: 'terms', clauses: ['void_where', 'not_for_resale'] });
  check(ofType(s, 'accepted', i).length === 1 && ofType(s, 'clause', i)[0].words === 3 && s.clauseWords === 8, 'said again it is stamped, and only the new words count');
  mine(s); i = s.events.length;
  s.act('lucky', { cmd: 'terms', clauses: ['void_where'] });
  check(ofType(s, 'damage', i).length === 0 && ofType(s, 'clause', i)[0].words === 0, 'a line that is all stamps does nothing');
  const w = fight(); mine(w); w.act('lucky', { cmd: 'terms', clauses: ['void_where'] }); mine(w); i = w.events.length;
  w.act('lucky', { cmd: 'terms', clauses: ['void_where'] });
  check(ofType(w, 'damage', i).length > 0, 'anywhere else the player can shout the same thing all day');
});

group('Chapter 7: the pedalboard, Shannon, CYAN on and off', (check) => {
  const circuits = readJson(path.join(DATA, 'circuits.json'));
  const d7 = { ...data, circuits };
  const make = (flags = {}, board = null, rng = calmRng, extra = []) => {
    const gs = new GameState({ characters, items, equipment, start }, null).newGame();
    Object.assign(gs.flags, flags);
    for (const id of ['phoenix', ...extra]) if (!gs.party.has(id)) gs.party.add(id);
    for (const m of gs.party.members) { m.level = 19; const s = gs.party.stats(m.id); m.hp = s.maxHp; m.amp = s.maxAmp; }
    if (board) {
      gs.vars.pedals = board.map((circuit, i) => ({ id: i + 1, circuit, parts: [] }));
      gs.vars.board = { phoenix: [0, 1, 2].map((i) => (board[i] ? i + 1 : null)) };
    }
    const m = buildBattle({ state: gs, data: d7, encounterId: 'ch07_tow', rng });
    m.start();
    return { gs, m };
  };
  const mine = (m, id = 'phoenix') => playUntil(m, (mm, t) => t.needsInput && t.actor.id === id);
  const hit = (board, a = { cmd: 'riff', riff: 'root_note' }, rng = calmRng) => {
    const { m } = make({}, board, rng);
    mine(m);
    const at = m.events.length;
    m.act('phoenix', { ...a, target: m.enemies()[0].uid });
    return ofType(m, 'damage', at).map((e) => e.amount);
  };
  const plain = hit(null)[0];
  check(!make().m.find('phoenix').pedals, 'an empty board is no board');
  check(hit(['overdrive'])[0] > plain, `an overdrive is louder (${plain} to ${hit(['overdrive'])[0]})`);
  check(hit(['boost', 'overdrive'])[0] > hit(['overdrive', 'boost'])[0], 'a boost in front of it is louder than the same boost behind it');
  check(hit(['fuzz'], { cmd: 'strum' })[0] === hit(null, { cmd: 'strum' })[0], 'a fuzz is for riffs, not STRUM');
  const quiet = make().m.find('phoenix');
  const pre = make({}, ['preamp']);
  check(pre.m.find('phoenix').maxAmp === quiet.maxAmp + 6 && pre.m.find('phoenix').amp === quiet.amp + 6, 'a preamp is six AMP');
  pre.m.finish('win');
  applyResults(pre.gs, pre.m);
  check(pre.gs.party.get('phoenix').amp <= pre.gs.party.stats('phoenix').maxAmp && pre.gs.vars.circuits.preamp === true, 'the six stay on the board, and the pedal has a name');
  const always = { ...calmRng, chance: () => true };
  const twice = hit(['chorus'], undefined, always);
  check(twice.length === 2 && twice[1] < twice[0], `a chorus lands a second time, small (${twice.join(', ')})`);
  const warm = make({}, ['germanium_fuzz']).m;
  check(warm.riffPct(warm.find('phoenix')) === 20, 'a germanium fuzz is warm at first');
  warm.round = 4;
  check(warm.riffPct(warm.find('phoenix')) === 5, 'and then it is not');
  // CYAN.
  const before = make().m;
  check(!before.knownRiffs(before.find('phoenix')).includes('cyan'), 'before the door there is no CYAN row');
  const { gs, m } = make({ ch07_cyanToggle: true });
  mine(m);
  const P = m.find('phoenix');
  const row = (id) => m.riffMenu('phoenix').find((r) => r.id === id);
  const plainSheet = P.sprite;
  check(row('cyan').label === 'CYAN: OFF', 'it opens off');
  check(m.act('phoenix', { cmd: 'riff', riff: 'cyan' }) && P.stance === 'cyan' && P.hit100 && P.sprite === 'phoenix_cyan_battle' && !P.acted, 'on: the sheet, the numbers, and it is still their turn');
  m.heldTurn = null; // the turn that was kept comes back through advance()
  check(mine(m).actor.id === 'phoenix' && m.round === 1 && row('cyan').disabled, 'once a round');
  check(row('my_brain_thinks').disabled, 'BRAIN is not required at this time');
  m.act('phoenix', { cmd: 'strum', target: m.enemies()[0].uid });
  mine(m);
  m.act('phoenix', { cmd: 'riff', riff: 'cyan' });
  check(P.stance === null && !P.hit100 && P.sprite === plainSheet && !P.beige, `pressed again it stops (${P.stance}, ${P.hit100}, ${P.sprite}, ${P.beige}, round ${m.round}, ${m.log.slice(-3).join('|')})`);
  check(!gs.flags.cyan, 'the save never hears about it');
  // Shannon.
  const s = make({}, null, calmRng, ['shannon']).m;
  check(s.find('shannon').level === 19, 'Shannon plays at Lucky\'s level');
  mine(s, 'shannon');
  const order = ['shannon', 'phoenix', 'lucky'];
  check(s.act('shannon', { cmd: 'riff', riff: 'block_the_scene', order }), 'Block the Scene');
  playUntil(s, (mm) => mm.round === 2);
  check(s.order.slice(0, 3).join() === order.join(), `next round the band goes first, in her order (${s.order.join()})`);
  playUntil(s, (mm) => mm.round === 3);
  check(s.order.slice(0, 3).join() !== order.join(), 'and the round after that it is anyone\'s');
  mine(s, 'shannon');
  const foe = s.enemies()[0];
  s.act('shannon', { cmd: 'riff', riff: 'projection', target: foe.uid });
  check(hasStatus(foe, 'HECKLED') || foe.ko, 'Projection heckles');
});

group('Chapter 7: tier 3, SYNTH, FOUR NOTES, Fine Print, REPOSSESS', (check) => {
  const terms = readJson(path.join(DATA, 'terms.json'));
  const dummy = (over = {}) => ({ ...enemies.drone, name: 'Dummy', stats: { hp: 9000, atk: 30, def: 20, spd: 1 }, weak: [], resist: [], traits: {}, armored: false, ai: [{ do: 'poke', target: 'random' }], skills: { poke: { name: 'Poke', freq: 'PHYS', pow: 60 } }, ...over });
  const d7 = { ...data, terms, enemies: { ...enemies, t_a: dummy(), t_boss: dummy({ boss: true }), t_fast: dummy({ stats: { hp: 9000, atk: 1, def: 0, spd: 200 } }) } };
  d7.makeSeed = (id, member = {}, opts = {}) => partySeed(d7, id, member, opts);
  const bank = ['void_where', 'all_rights', 'not_for_resale', 'resemblance'];
  const who = (id, nodes = [], equip = {}) => { const x = partySeed(d7, id, { level: 21, nodes, equip }); x.amp = x.maxAmp = 60; return x; };
  const fight = ({ party, enemyIds = ['t_a', 't_a'], flags = {}, rng = calmRng, vars = {} }) => {
    const m = new BattleModel({ encounter: { enemies: enemyIds }, party, data: d7, rng, flags, vars: { terms: [...bank], ...vars }, money: 0 });
    m.start();
    return m;
  };
  const mine = (m, id) => playUntil(m, (mm, t) => t.needsInput && t.actor.id === id);
  const riff = (m, id, name, target = m.enemies()[0].uid) => { mine(m, id); const at = m.events.length; const ok = m.act(id, { cmd: 'riff', riff: name, target }); return { ok, at, dmg: ofType(m, 'damage', at).filter((e) => !e.miss) }; };
  // Lucky.
  const guitar = { instrument: 'hubcap_guitar' };
  let m = fight({ party: [who('lucky', ['plasma_strings', 'laser_bomb', 'coagulate'], guitar), who('phoenix')] });
  riff(m, 'lucky', 'plasma_strings');
  check(hasStatus(m.enemies()[0], 'FRAYED') && m.eff(m.enemies()[0]).def === 15, 'Plasma Strings takes a quarter of its DEF');
  check(riff(m, 'lucky', 'laser_bomb').dmg.length === 2, 'a Laser Bomb is for everybody');
  mine(m, 'lucky');
  m.damage(m.find('phoenix'), 9999, { scripted: true });
  m.act('lucky', { cmd: 'riff', riff: 'coagulate', target: 'phoenix' });
  check(!m.find('phoenix').ko && m.find('phoenix').hp === Math.floor(m.find('phoenix').maxHp * 0.4) && hasStatus(m.find('phoenix'), 'COATED'), 'Coagulate: up at 40%, coated');
  const T = { ch07_termsOn: true };
  m = fight({ party: [who('lucky', ['boilerplate', 'banter', 'second_verse'], { instrument: null })], flags: T });
  mine(m, 'lucky');
  check(m.find('lucky').maxBreath === 13, `Boilerplate is a VOICE node, and a point of Breath (${m.find('lucky').maxBreath})`);
  check(m.riffMenu('lucky').find((r) => r.id === 'second_verse').reason === 'There was no first one.', 'there is no Second Verse before a first');
  let at = m.events.length;
  m.act('lucky', { cmd: 'terms', clauses: ['void_where'], target: m.enemies()[1].uid });
  check(ofType(m, 'damage', at).length === 2, 'Boilerplate: five words, everybody');
  const b = riff(m, 'lucky', 'banter');
  mine(m, 'lucky');
  const verse = m.riffMenu('lucky').find((r) => r.id === 'second_verse');
  check(b.ok && verse.cost === 2 && verse.target === 'enemy' && !verse.disabled, `Second Verse is Banter at half (${verse.cost})`);
  const br = m.find('lucky').breath;
  check(m.act('lucky', { cmd: 'riff', riff: 'second_verse', target: m.enemies()[1].uid }) && hasStatus(m.enemies()[1], 'HECKLED') && m.find('lucky').breath === br - 2, 'and it lands');
  m = fight({ party: [who('lucky', ['angry_cat'])], enemyIds: ['t_a'] });
  riff(m, 'lucky', 'bristle');
  at = m.events.length;
  mine(m, 'lucky');
  check(ofType(m, 'damage', at).some((e) => e.source === 'counter' && e.target === m.enemies()[0].uid), 'Angry Cat: BRISTLING, Lucky hits back');
  // Phoenix.
  const bass = (equip) => { const x = fight({ party: [who('phoenix', [], equip)] }); x.find('phoenix').atk = 60; return riff(x, 'phoenix', 'root_note').dmg[0].amount; };
  const [onBass, onSynth] = [bass({ instrument: 'bass_guitar' in equipment ? 'bass_guitar' : null }), bass({ instrument: 'salvaged_synth' })];
  check(onSynth < onBass && onSynth >= Math.floor(onBass * 0.7), `BASS on the synth is three quarters (${onBass} to ${onSynth})`);
  m = fight({ party: [who('phoenix', ['four_notes'], { instrument: 'salvaged_synth' }), who('diego')] });
  mine(m, 'phoenix');
  check(m.riffMenu('phoenix').find((r) => r.id === 'root_note').desc.startsWith('(transposed)'), 'and the menu says so');
  for (let i = 0; i < 4; i++) check(riff(m, 'phoenix', 'four_notes').ok && m.notes === i + 1, `note ${i + 1}`);
  mine(m, 'phoenix');
  check(m.riffMenu('phoenix').find((r) => r.id === 'four_notes').reason === "That's all there is." && !m.act('phoenix', { cmd: 'riff', riff: 'four_notes' }), "that's all there is");
  const strum = (notes) => { const x = fight({ party: [who('diego')] }); x.notes = notes; mine(x, 'diego'); const i = x.events.length; x.act('diego', { cmd: 'strum', target: x.enemies()[0].uid }); return ofType(x, 'damage', i)[0].amount; };
  check(Math.abs(strum(4) / strum(0) - 1.2) < 0.04, `four notes are 20% for the whole band (${strum(0)} to ${strum(4)})`);
  m = fight({ party: [who('phoenix', ['arpeggio', 'patch', 'overthink']), who('diego')], enemyIds: ['t_a', 't_a', 't_a'] });
  check(new Set(riff(m, 'phoenix', 'arpeggio').dmg.map((e) => e.target)).size === 3, 'Arpeggio goes round them');
  mine(m, 'phoenix'); m.find('diego').amp = 0; m.act('phoenix', { cmd: 'riff', riff: 'patch', target: 'diego' });
  check(m.find('diego').amp === 6, 'Patch: six AMP');
  riff(m, 'phoenix', 'overthink');
  mine(m, 'phoenix');
  const rd = m.round;
  m.act('phoenix', { cmd: 'strum' });
  const next = m.advance();
  check(next.actor.id === 'phoenix' && next.needsInput && m.round === rd, 'Overthink: two turns');
  m.act('phoenix', { cmd: 'strum' });
  check(m.advance().actor.id !== 'phoenix', 'and not three');
  m = fight({ party: [who('phoenix', ['root_fifth', 'low_end', 'its_a_mistake']), who('diego')] });
  check(riff(m, 'diego', 'heavy').dmg.length === 2, 'Root, Fifth follows a riff');
  mine(m, 'phoenix'); m.act('phoenix', { cmd: 'riff', riff: 'root_note', target: m.enemies()[0].uid });
  check(m.enemies()[0].rumble === true, 'Low End leaves the floor moving');
  mine(m, 'diego');
  m.rng = failRng; const amp = m.find('diego').amp; const toon = m.meter;
  m.act('diego', { cmd: 'riff', riff: 'heavy', target: m.enemies()[0].uid });
  check(m.find('diego').amp === amp - 2 && m.meter >= toon + 6, "It's a Mistake: half the AMP and a laugh");
  // Diego.
  m = fight({ party: [who('diego', ['feedback_loop', 'wah', 'chill', 'real_estate', 'man', 'load_bearing']), who('phoenix')], enemyIds: ['t_a'] });
  check(riff(m, 'diego', 'feedback_loop').dmg.length === 2, 'Feedback Loop: twice');
  riff(m, 'diego', 'wah');
  at = m.events.length;
  mine(m, 'diego');
  check(ofType(m, 'damage', at).filter((e) => e.source === 'skill').every((e) => e.miss) && !hasStatus(m.enemies()[0], 'WAH'), 'Wah: its next attack misses, once');
  m.act('diego', { cmd: 'riff', riff: 'chill', target: m.enemies()[0].uid });
  at = m.events.length;
  mine(m, 'diego');
  check(ofType(m, 'skip', at).some((e) => e.reason === 'CHILL'), 'Chill: it will get to it');
  m.inflict(m.enemies()[0], 'BASS_UP', 3);
  m.act('diego', { cmd: 'riff', riff: 'real_estate', target: m.enemies()[0].uid });
  check(!hasStatus(m.enemies()[0], 'BASS_UP') && !m.inflict(m.enemies()[0], 'BASS_UP', 3), 'Real Estate: off the market');
  mine(m, 'diego');
  check(m.act('diego', { cmd: 'riff', riff: 'man', target: m.enemies()[0].uid }) && m.advance().actor.id === 'diego' && m.riffMenu('diego').find((r) => r.id === 'man').disabled, 'Man. It is still his turn');
  m = fight({ party: [who('phoenix'), who('diego', ['load_bearing'])], enemyIds: ['t_fast', 't_fast'] });
  mine(m, 'diego');
  const first = ofType(m, 'damage').filter((e) => e.source === 'skill');
  check(first[0].target === 'diego' && first[1].target === 'phoenix' && first[0].amount <= first[1].amount, 'Load-Bearing: the first hit is his');
  // Sticky.
  m = fight({ party: [who('sticky', ['fifteen_minutes', 'fill', 'rip', 'cordwood', 'spot_weld']), who('diego')] });
  const one = (() => { mine(m, 'sticky'); const i = m.events.length; m.act('sticky', { cmd: 'strum', target: m.enemies()[0].uid }); return ofType(m, 'damage', i)[0].amount; })();
  riff(m, 'sticky', 'fifteen_minutes'); riff(m, 'sticky', 'fifteen_minutes');
  mine(m, 'sticky');
  check(m.riffMenu('sticky').find((r) => r.id === 'fifteen_minutes').disabled, 'two turns is as long as it goes');
  at = m.events.length;
  m.act('sticky', { cmd: 'strum', target: m.enemies()[0].uid });
  check(ofType(m, 'damage', at)[0].amount / one > 3.3 && m.find('sticky').waited === 0, `Fifteen Minutes: ${one} to ${ofType(m, 'damage', at)[0].amount}`);
  m = fight({ party: [who('sticky', ['fill', 'rip', 'cordwood', 'spot_weld']), who('diego')] });
  mine(m, 'sticky');
  const cued = !m.find('diego').acted;
  m.act('sticky', { cmd: 'riff', riff: 'fill' });
  check(!cued || m.advance().actor.id === 'diego', 'Fill: the next bandmate goes at once');
  const plain = riff(m, 'sticky', 'rip').dmg[0].amount;
  riff(m, 'sticky', 'cordwood');
  check(m.enemies().every((e) => hasStatus(e, 'STUCK')), 'Cordwood: both are STUCK');
  m.find('sticky').acted = false; at = m.events.length;
  m.act('sticky', { cmd: 'riff', riff: 'rip', target: m.enemies()[0].uid });
  const tied = ofType(m, 'damage', at);
  check(tied[0].amount / plain > 1.9 && tied.some((e) => e.source === 'cord' && e.amount === Math.floor(tied[0].amount / 2)), 'Rip is double against STUCK, and the other one feels half');
  const lone = fight({ party: [who('sticky', ['cordwood'])], enemyIds: ['t_boss', 't_a'] }); mine(lone, 'sticky');
  check(lone.riffMenu('sticky')[lone.riffMenu('sticky').length - 1].reason === 'It takes two.', 'a boss is not cordwood');
  riff(m, 'sticky', 'spot_weld', 'diego');
  check(hasStatus(m.find('diego'), 'WELDED'), 'Spot Weld');
  // Fine Print.
  const C = { ch07_termsOn: true, ch07_cyanToggle: true };
  const { stances } = characters.characters.phoenix;
  const pair = () => { const p = who('phoenix'); p.otherStance = { stance: 'cyan', hit100: true, locks: stances.cyan.locks }; return fight({ party: [who('lucky', [], { instrument: null }), p], flags: C }); };
  m = pair(); mine(m, 'lucky');
  let fp = m.syncMenu('lucky').find((x) => x.id === 'fine_print');
  check(fp && fp.disabled && fp.reason === 'Phoenix has to read it.', 'Fine Print waits for Cyan');
  Object.assign(m.find('phoenix'), { stance: 'cyan', locks: stances.cyan.locks });
  fp = m.syncMenu('lucky').find((x) => x.id === 'fine_print');
  check(!fp.disabled && !m.find('phoenix').acted, `and then it is there, through the lock on Syncs (${fp.reason})`);
  const full = m.find('lucky').breath; at = m.events.length;
  check(m.act('lucky', { cmd: 'sync', sync: 'fine_print', target: m.enemies()[0].uid }) && m.find('lucky').breath === full && ofType(m, 'clause', at)[0].ids[0] === 'resemblance' && m.find('phoenix').acted, 'the longest clause, no Breath, both turns');
  mine(m, 'lucky');
  check(m.syncMenu('lucky').find((x) => x.id === 'fine_print').reason === 'once a fight', 'once a fight');
  // REPOSSESS.
  m = fight({ party: [who('diego'), who('phoenix')], enemyIds: ['t_a'], vars: { covers: ['repossess'], cover: 'repossess' } });
  m.inflict(m.enemies()[0], 'BASS_UP', 3);
  riff(m, 'diego', 'repossess');
  check(!hasStatus(m.enemies()[0], 'BASS_UP') && m.party().every((c) => hasStatus(c, 'BASS_UP')), 'REPOSSESS: it belongs to the band now');
  check(riff(m, 'diego', 'repossess').dmg.length === 1, 'and with nothing to take it is a hit');
});

/** The band at a point in Chapter 7: the real save from the end of Chapter 6, at a level, with Shannon in Sticky's row. */
const ch7Gear = { characters, items, equipment, start: readJson(path.join(DATA, 'start.json')) };
const CH7_BANK = ['void_where', 'all_rights', 'not_for_resale', 'resemblance', 'objects', 'other_restrictions', 'liable'];
const ch7State = ({ level = 21, shannon = true, bank = CH7_BANK, flags = {} } = {}) => {
  const st = new GameState(ch7Gear, null).newGame();
  st.fromJSON(JSON.parse(readFileSync(new URL('./fixtures/ch07_start.json', import.meta.url), 'utf8')));
  Object.assign(st.flags, { ch07_termsOn: true, ...flags });
  st.vars.terms = bank.filter((id) => readJson(path.join(DATA, 'terms.json')).clauses[id]);
  if (shannon) { st.flags[benchFlag('sticky')] = true; st.party.add('shannon'); }
  for (const m of st.party.members) { m.level = level; m.xp = characters.xpTable[level - 1]; }
  st.party.healAll();
  return st;
};
const ch7Data = { ...data, terms: readJson(path.join(DATA, 'terms.json')), circuits: readJson(path.join(DATA, 'circuits.json')) };
const ch7Fight = (encounterId, { state = ch7State(), rng = calmRng, difficulty } = {}) => {
  const m = buildBattle({ state, data: ch7Data, encounterId, rng, difficulty });
  m.start();
  return m;
};
/** Shout the longest lines the breath will pay for: `fresh` skips what the swarm has heard. */
const ch7Shout = (m, { fresh = true, only = null, max = 2 } = {}) => {
  const picked = [];
  for (const c of [...m.termsMenu('lucky').rows].sort((a, b) => b.words - a.words)) {
    if (picked.length >= max || (only && c.id !== only) || (fresh && c.accepted)) continue;
    const row = m.termsMenu('lucky', picked).rows.find((r) => r.id === c.id);
    if (row && !row.disabled) picked.push(c.id);
  }
  return picked.length ? { cmd: 'terms', clauses: picked, target: lowestEnemy(m).uid } : { cmd: 'strum', target: lowestEnemy(m).uid };
};
/** A player who heals when it matters and hits with what they have. */
const ch7Play = (shout) => (m, actor) => {
  if (m.finale) return { cmd: 'finale' };
  if (shout) {
    const hurt = [...m.living('party')].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    const food = hurt.hp < hurt.maxHp * 0.4 && m.usableItems().find((e) => !e.disabled && e.effect && (e.effect.hp || e.effect.hpPct));
    if (food) return { cmd: 'item', item: food.id, target: hurt.uid };
    if (actor.id === 'lucky' && m.noGuitar(actor)) return shout(m);
    const r = m.riffMenu(actor.uid).filter((x) => !x.disabled && m.data.riffs[x.id] && m.data.riffs[x.id].pow && !m.data.riffs[x.id].grid && m.data.riffs[x.id].target === 'enemy').sort((a, b) => m.data.riffs[b.id].pow - m.data.riffs[a.id].pow)[0];
    if (r) return { cmd: 'riff', riff: r.id, target: lowestEnemy(m).uid };
  }
  return { cmd: 'strum', target: lowestEnemy(m).uid };
};

group('Chapter 7: SCENE STUDY and the Repo-Mech', (check) => {
  // SCENE STUDY: the wrong exit, the right ones, and the order is the save's.
  {
    const st = ch7State();
    const m = ch7Fight('ch07_scene_study', { state: st });
    check(m.party().map((c) => c.id).sort().join() === 'diego,lucky,phoenix', 'Shannon does not fight. She blocks.');
    const order = SCENE_ORDERS[st.vars.ch07_sceneOrder];
    check(m.setlistNote && m.setlistNote.text === order.map((n) => `${n.toUpperCase()}.`).join(' '), `the slip: ${m.setlistNote && m.setlistNote.text}`);
    const end = (id) => { const t = m.living('enemy')[0]; m.damage(t, 9999, { by: id }); return t; };
    let t = end(order[2]);
    check(!t.ko && t.hp === Math.floor(t.maxHp / 3) && ofType(m, 'say').some((e) => e.text === 'Back to one.'), 'the wrong name: it gets up at a third');
    t = end(order[0]);
    check(t.ko && m.setlistNote.text === order.slice(1).map((n) => `${n.toUpperCase()}.`).join(' '), 'the right name: it stays down, and the slip is shorter');
    end(order[0]);
    check(m.living('enemy').length === 2, 'the same name again is the wrong name');
    end(order[1]); end(order[2]);
    m.checkEnd();
    check(m.result === 'win' && m.rewards.xp === 90 && ofType(m, 'say').some((e) => e.text === '...That was a scene.'), 'three exits, in order');
    check(ch7Fight('ch07_scene_study', { state: st }).setlistNote.text === order.map((n) => `${n.toUpperCase()}.`).join(' '), 'losing does not change the order');
  }
  // The walker.
  {
    const st = ch7State();
    const m = ch7Fight('ch07_repo_mech', { state: st });
    check(m.party().map((c) => c.id).join() === 'lucky,phoenix,diego,shannon' && m.noFlee, 'Lucky, Phoenix, Diego and Shannon, and no exit');
    check(m.toonLevel === 2 && ofType(m, 'thin')[0].n === 2 && m.stageBars.left.label === 'HUBCAP', 'Punk 2, a hole in the music, and the forge bar');
    m.setMeter(0); check(m.toonLevel === 2, 'Punk does not fall below 2');
    const mech = m.find('repo_mech');
    playUntil(m, (mm, x) => x.needsInput && x.actor.id === 'lucky');
    const bar = m.stageBars.left.value;
    m.act('lucky', { cmd: 'terms', clauses: ['void_where'], target: 'repo_mech' });
    check(m.stageBars.left.value === bar + 6, 'five new words are six points');
    playUntil(m, (mm, x) => x.needsInput && x.actor.id === 'lucky');
    check(st.vars.terms.includes('property') && ofType(m, 'say').some((e) => e.who === 'repo_mech' && e.text === 'PROPERTY OF THE VANGUARD.'), 'the walker reads a notice, and Lucky keeps it');
    const v = m.stageBars.left.value, bits = m.living('enemy').length;
    m.act('lucky', { cmd: 'terms', clauses: ['void_where'], target: 'repo_mech' });
    check(m.stageBars.left.value === v && m.living('enemy').length === bits + 1 && ofType(m, 'say').some((e) => e.text === 'THE TERMS ARE ACCEPTABLE.'), 'said again: ACCEPTED, no bar, and another Bit');
    m.damage(mech, 99999, { by: 'diego' });
    check(mech.hp === 1 && !mech.ko, 'it stops at 1 HP');
    m.find('lucky').hp = 1; m.damage(m.find('lucky'), 50, { scripted: true });
    for (let g = 0; g < 200 && !m.finale && !m.ended; g++) {
      for (const c of m.living('party')) c.hp = Math.max(c.hp, 200);
      const t = m.advance();
      if (t && t.actor && !m.finale) m.act(t.actor.uid, t.needsInput ? { cmd: 'tune' } : m.decide(t.actor));
    }
    const L = m.find('lucky');
    check(!L.ko && L.equip.instrument === 'hubcap_guitar' && L.freq === 'HIGH' && ofType(m, 'equip').length === 1, 'the bar is full: the guitar is in their hands, and they are up for it');
    check(m.commands('lucky').map((c) => c.label).join() === 'GUITAR SWING' && m.advance().needsInput && !m.ended, 'one line, and it waits');
    mech.hp = mech.maxHp;
    const at = m.events.length;
    m.act('lucky', { cmd: 'finale' });
    const n = ofType(m, 'damage', at).find((e) => e.source === 'finale');
    check(m.result === 'win' && n.crit && n.amount > mech.maxHp && ofType(m, 'word', at)[0].word === 'wraaang' && ofType(m, 'thin', at)[0].n === 0, `the first swing ends it from full (${n.amount})`);
    applyResults(st, m);
    check(st.vars.covers.includes('repossess'), 'and the band has learned REPOSSESS');
  }
});

group('Chapter 7: what the fights cost', (check) => {
  const RUNS = Number(process.env.MC_RUNS || 200);
  const cell = (id, name, policy, { difficulty = 'normal', level = 21, shannon = true, flags = {}, vars = {} } = {}) => {
    let wins = 0, rounds = 0, cost = 0;
    for (let i = 0; i < RUNS; i++) {
      const state = ch7State({ level, shannon, flags });
      Object.assign(state.vars, vars);
      const m = ch7Fight(id, { state, rng: makeRng(9000 + i), difficulty });
      const pool = m.party().reduce((n, c) => n + c.maxHp, 0);
      for (let g = 0; g < 600 && !m.ended; g++) {
        const t = m.advance();
        if (!t || !t.actor) break;
        if (!t.needsInput) { m.act(t.actor.uid, m.decide(t.actor)); continue; }
        if (!m.act(t.actor.uid, policy(m, t.actor))) m.act(t.actor.uid, { cmd: 'tune' });
      }
      if (m.result !== 'win') continue;
      wins++; rounds += m.round;
      cost += ((pool - m.party().reduce((n, c) => n + (c.ko ? 0 : c.hp), 0)) * 100) / pool;
    }
    const out = { cell: `${id}: ${name} (${difficulty})`, runs: RUNS, winPct: Math.round((wins * 100) / RUNS), avgRound: wins ? +(rounds / wins).toFixed(1) : null, hpCostPct: wins ? Math.round(cost / wins) : null };
    process.stdout.write(`${JSON.stringify({ test: 'monte-carlo-ch7', ...out })}\n`);
    return out;
  };
  const terms = ch7Play((m) => ch7Shout(m)), strum = ch7Play(null), same = ch7Play((m) => ch7Shout(m, { fresh: false, only: 'void_where' })), loud = ch7Play((m) => ch7Shout(m, { fresh: false }));
  // SCENE STUDY, whichever order the save got: the next name finishes, and the others hit only what will not fall.
  const scene = (m, actor) => {
    const up = m.living('enemy').sort((a, b) => a.hp - b.hp);
    if (m.setlistNote.text.toLowerCase().startsWith(`${actor.id}.`)) return loud(m, actor);
    const t = up[0].hp > 330 ? up[0] : up.at(-1);
    return t.hp > 330 ? { cmd: 'strum', target: t.uid } : { cmd: 'tune' };
  };
  SCENE_ORDERS.forEach((order, i) => {
    const a = cell('ch07_scene_study', order.join(', '), scene, { level: 20, vars: { ch07_sceneOrder: i } });
    check(a.winPct >= 80, `SCENE STUDY can be won in any order (${order.join(', ')}: ${a.winPct}%)`);
  });
  for (const id of ['ch07_racks', 'ch07_magnets']) {
    const a = cell(id, 'Terms', loud, { level: 20 }), b = cell(id, 'STRUM', strum, { level: 20 });
    check(a.winPct === 100 && b.winPct >= 95 && a.hpCostPct < b.hpCostPct, `${id}: won, and shouting is cheaper (${a.hpCostPct}%, ${b.hpCostPct}%)`);
  }
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const hard = difficulty === 'hard';
    const a = cell('ch07_loss_prevention', 'Terms', loud, { difficulty, level: 20 }), b = cell('ch07_loss_prevention', 'STRUM', strum, { difficulty, level: 20 });
    check(a.winPct >= (hard ? 85 : 97) && b.winPct >= (hard ? 10 : 60), `Loss Prevention on ${difficulty}: ${a.winPct}%, ${b.winPct}%`);
    const c = cell('ch07_repo_mech', 'always something new', terms, { difficulty }), d = cell('ch07_repo_mech', 'the same clause', same, { difficulty }), e = cell('ch07_repo_mech', 'STRUM', strum, { difficulty });
    check(c.winPct >= (hard ? 85 : 97) && c.avgRound < d.avgRound && c.hpCostPct < d.hpCostPct, `the Repo-Mech on ${difficulty}: new clauses win (${c.winPct}%), and beat one clause (${d.winPct}%, ${d.avgRound} rounds against ${c.avgRound})`);
    if (difficulty !== 'easy') check(e.winPct < c.winPct, `ignoring the chapter is worse (${e.winPct}%)`);
  }
});

// ---- Chapter 8 (docs/chapters/CH08_DESIGN.md "Battles") ------------------------------------------------------------
const CH8_START = readJson(path.join(ROOT, 'tests', 'fixtures', 'ch08_start.json'));
/** The Chapter 7 full-clear save at a level, with no pedals and only the nodes everybody is given. */
function ch8State({ level = 23, flags = {}, vars = {} } = {}) {
  const gs = new GameState({ characters, items, equipment, start }, null).newGame();
  gs.fromJSON(JSON.parse(JSON.stringify(CH8_START)));
  for (const c of gs.party.members) { c.level = level; c.xp = characters.xpTable[level - 1]; c.nodes = c.nodes.filter((n) => ['puddle', 'resolve', 'four_notes'].includes(n)); }
  gs.vars.cover = null; gs.vars.board = {};
  Object.assign(gs.flags, flags); Object.assign(gs.vars, vars);
  gs.party.healAll();
  return gs;
}
const ch8Fight = (id, { state = ch8State(), rng = makeRng(3), difficulty = 'normal' } = {}) => buildBattle({ state, data: ch8Data, encounterId: id, rng, difficulty });
const ch8Data = { ...data, shops: {} };
const ch8Weak = (m) => m.targetable('enemy').reduce((a, b) => (b.hp < a.hp ? b : a));
/** Somebody under `at` of their HP is looked after, by Diego or out of the bag. */
function ch8Care(m, actor, at = 0.4) {
  const hurt = m.living('party').sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
  if (hurt.hp >= hurt.maxHp * at) return null;
  if (actor.id === 'diego' && actor.amp >= 4) return { cmd: 'riff', riff: 'positive_vibration', target: hurt.uid };
  const f = m.usableItems().find((x) => !x.disabled && x.effect && (x.effect.hp || x.effect.hpPct || x.effect.hpPctAll));
  return f ? { cmd: 'item', item: f.id, target: hurt.uid } : null;
}
function ch8Riff(m, actor) {
  const t = ch8Weak(m);
  const all = data.riffs;
  const r = m.riffMenu(actor.uid).filter((x) => !x.disabled && all[x.id] && all[x.id].pow && !all[x.id].grid && all[x.id].target === 'enemy' && !all[x.id].timed && x.id !== 'guitar_swing').sort((a, b) => all[b.id].pow - all[a.id].pow)[0];
  return r ? { cmd: 'riff', riff: r.id, target: t.uid } : { cmd: 'strum', target: t.uid };
}
const ch8Strum = (m) => ({ cmd: 'strum', target: ch8Weak(m).uid });
const ch8Big = (m, a) => ch8Care(m, a) || ch8Riff(m, a);
/** The same player who has not noticed that TEMPO DOWN opens the door sooner: Phoenix never slows it. */
const ch8NoSlow = (m, a) => ch8Care(m, a) || (a.id === 'phoenix' ? { cmd: 'strum', target: 'model_home' } : ch8Riff(m, a));
/** The duel: `acc` of 100 slow beats land, `brute` of 100 turns are a riff instead, `slip` of 100 RESTs are played. */
const ch8Parts = ({ acc = 80, brute = 0, slip = 5 } = {}) => (m, a) => {
  if (brute && m.rng.chance(brute)) return ch8Big(m, a);
  const c = a.id === 'sticky' ? null : ch8Care(m, a, 0.35);
  if (c) return c;
  return { cmd: 'part', timing: m.rng.chance(acc) ? 'on' : 'late', pressed: m.rng.chance(slip) };
};
function ch8Run(m, policy, slap = 0) {
  if (m.round === 0) m.start();
  for (let g = 0; g < 1500 && !m.ended && m.round < 50; g++) {
    const t = m.advance();
    if (!t) break;
    if (t.prompt) { t.prompt.resolve(0); continue; }
    const a = t.needsInput ? policy(m, t.actor) : m.decide(t.actor);
    if (a && a.cmd === 'balloon') a.slap = m.rng.chance(slap) ? 'on' : 'off';
    if (!m.act(t.actor.uid, a)) m.act(t.actor.uid, { cmd: 'tune' });
  }
  return m;
}

group('Chapter 8: slowest first', (check) => {
  const speeds = (m) => m.order.map((u) => m.find(u));
  const m = ch8Fight('ch08_staking', { rng: calmRng }); m.start();
  const spd = speeds(m).map((c) => m.eff(c).spd);
  check(spd.every((s, i) => i === 0 || s >= spd[i - 1]), `with no luck in it the order is slowest to fastest (${spd.join()})`);
  check(m.heavy && speeds(m)[0].id !== 'lucky' && ofType(m, 'toast').some((e) => e.text === 'HEAVY. The slowest goes first.'), 'and the first fight says so');
  const again = ch8Fight('ch08_frontage', { rng: calmRng, state: ch8State({ flags: { ch08_heavyTip: true } }) }); again.start();
  check(!ofType(again, 'toast').some((e) => /HEAVY/.test(e.text)), 'once');
  const ordinary = model({ party: [seed('lucky', 5), seed('phoenix', 5)], enemyIds: ['drone'], rng: calmRng }); ordinary.start();
  const heavy = model({ party: [seed('lucky', 5), seed('phoenix', 5)], enemyIds: ['drone'], rng: calmRng, encounter: { order: 'heavy' } }); heavy.start();
  check(!ordinary.heavy && ordinary.order[0] !== heavy.order[0] && ordinary.order.slice().sort().join() === heavy.order.slice().sort().join(), 'any other fight is as it was');
  // A tie goes to the band, either way up.
  const tie = (order) => { const t = model({ party: [seed('lucky', 5)], enemyIds: ['drone'], rng: calmRng, encounter: { order } }); t.find('drone').spd = t.find('lucky').spd; t.start(); return t.order[0]; };
  check(tie(undefined) === 'lucky' && tie('heavy') === 'lucky', 'a tie goes to the band');
  const slow = ch8Fight('ch08_model_home', { rng: calmRng }); slow.start();
  const h = slow.find('model_home');
  const before = slow.order.indexOf(h.uid);
  slow.inflict(h, 'TEMPO_DOWN', 3);
  check(slow.rollOrder().indexOf(h.uid) < before, 'TEMPO DOWN on it sends it to the front');
  const d = ch8Fight('ch08_duel', { rng: makeRng(9) }); d.start();
  check(d.order.at(-1) === 'kurt_grief', 'and Kurt is the last thing in a round, slow as he is');
});

group('Chapter 8: the four moves, SYNTH tier 2', (check) => {
  const dummy = (over = {}) => ({ ...enemies.drone, name: 'Dummy', stats: { hp: 9000, atk: 60, def: 20, spd: 1 }, weak: [], resist: ['LOW'], traits: {}, armored: false, ai: [{ do: 'poke', target: 'random' }], skills: { poke: { name: 'Poke', freq: 'PHYS', pow: 100, alwaysHit: true } }, ...over });
  const d8 = { ...data, enemies: { ...enemies, t_a: dummy() } };
  const who = (id, nodes = [], equip = {}) => { const x = partySeed(d8, id, { level: 24, nodes, equip }); x.amp = 20; return x; };
  const kit = () => [who('lucky', [], { instrument: 'hubcap_guitar' }), who('phoenix', ['filter_sweep', 'sidechain'], { instrument: 'salvaged_synth' }), who('diego', [], { instrument: 'red_strat_welded' }), who('sticky')];
  const fight = (flags = { ch08_kneel: true }) => { const m = new BattleModel({ encounter: { enemies: ['t_a'] }, party: kit(), data: d8, rng: calmRng, flags, vars: {}, money: 0 }); m.start(); return m; };
  const act = (m, id, a) => { playUntil(m, (mm, t) => t.needsInput && t.actor.id === id); const at = m.events.length; const ok = m.act(id, { target: m.enemies()[0].uid, ...a }); return { ok, dmg: ofType(m, 'damage', at).filter((e) => !e.miss).reduce((n, e) => n + e.amount, 0) }; };
  const MOVES = { lucky: 'slow_beat', phoenix: 'drone', diego: 'commune', sticky: 'rest' };
  for (const [id, r] of Object.entries(MOVES)) check(!fight({}).riffMenu(id).some((x) => x.id === r) && fight().riffMenu(id).some((x) => x.id === r && !x.disabled), `${r} is ${id}'s once Kurt has knelt, and not before`);
  // SLOW BEAT: on the chord, and off it.
  const on = fight(); const a = act(on, 'lucky', { cmd: 'riff', riff: 'slow_beat', slow: 'on' });
  const off = fight(); const b = act(off, 'lucky', { cmd: 'riff', riff: 'slow_beat', slow: 'early' });
  check(a.ok && b.ok && Math.abs(a.dmg - 2 * b.dmg) <= 2 && hasStatus(on.enemies()[0], 'TEMPO_DOWN') && !hasStatus(off.enemies()[0], 'TEMPO_DOWN'), `SLOW BEAT is double on the chord and slows them: ${a.dmg} / ${b.dmg}`);
  // DRONE: two AMP each, three rounds running, and it stops when Phoenix goes down.
  const dr = fight(); act(dr, 'phoenix', { cmd: 'riff', riff: 'drone' });
  const paid = [];
  for (let r = 2; r <= 5; r++) { const at = dr.events.length; playUntil(dr, (mm) => mm.round >= r); paid.push(ofType(dr, 'text', at).filter((x) => x.text === 'The key is still down.').length); }
  const quiet = fight(); act(quiet, 'phoenix', { cmd: 'tune' }); playUntil(quiet, (mm) => mm.round >= 5);
  check(paid.join() === '1,1,1,0' && dr.drone === null && dr.find('diego').amp === quiet.find('diego').amp + 6, `DRONE pays three rounds, two each: ${paid}, ${dr.find('diego').amp} / ${quiet.find('diego').amp}`);
  const dk = fight(); act(dk, 'phoenix', { cmd: 'riff', riff: 'drone' }); dk.damage(dk.find('phoenix'), 9999); playUntil(dk, (mm) => mm.round >= 2);
  check(dk.drone === null, 'nobody is holding the key');
  // COMMUNE: once a fight, half of one attack.
  const hit = (m) => { const at = m.events.length; m.act(m.enemies()[0].uid, { cmd: 'skill', skill: 'poke', target: ['lucky'] }); return ofType(m, 'damage', at)[0].amount; };
  const c = fight(); act(c, 'diego', { cmd: 'riff', riff: 'commune' });
  const half = hit(c); const whole = hit(c);
  check(Math.abs(half * 2 - whole) <= 2 && !hasStatus(c.enemies()[0], 'COMMUNED') && !act(c, 'diego', { cmd: 'riff', riff: 'commune' }).ok, `COMMUNE halves one attack, once a fight: ${half} / ${whole}`);
  // REST: AMP now, and half again on the next hit, once.
  const p = fight(); const plain = act(p, 'sticky', { cmd: 'strum' }).dmg;
  const s = fight(); const before = s.find('sticky').amp; act(s, 'sticky', { cmd: 'riff', riff: 'rest' });
  const amp = s.find('sticky').amp; const loud = act(s, 'sticky', { cmd: 'strum' }).dmg; const again = act(s, 'sticky', { cmd: 'strum' }).dmg;
  check(amp === Math.min(s.find('sticky').maxAmp, before + 6) && Math.abs(loud - plain * 1.5) <= 2 && again === plain, `REST: +6 AMP and one hit at half again: ${plain} ${loud} ${again}`);
  // SYNTH, tier 2.
  const f = fight(); const e = f.enemies()[0]; const low = act(f, 'phoenix', { cmd: 'riff', riff: 'root_note' }).dmg;
  const g = fight(); act(g, 'phoenix', { cmd: 'riff', riff: 'filter_sweep' }); const open = act(g, 'phoenix', { cmd: 'riff', riff: 'root_note' }).dmg;
  check(e.resist.includes('LOW') && open >= low * 2 - 2, `Filter Sweep: it does not resist anything: ${low} -> ${open}`);
  const q = fight(); act(q, 'sticky', { cmd: 'strum' }); const n = q.find('phoenix').sidechain; const ducked = act(q, 'phoenix', { cmd: 'riff', riff: 'root_note' }).dmg;
  check(n === 1 && Math.abs(ducked - low * 1.3) <= 2 && q.find('phoenix').sidechain === 0, `Sidechain: 30% for the drummer's hit, and it is spent: ${low} -> ${ducked}`);
});

group('Chapter 8: THE MODEL HOME', (check) => {
  const m = ch8Fight('ch08_model_home', { rng: calmRng }); m.start();
  const h = m.find('model_home');
  check(h.def === 110 && !h.open, 'it starts shut');
  let seen = null;
  for (let g = 0; g < 40 && m.round === 1; g++) {
    const t = m.advance();
    if (t.actor.uid === h.uid) seen = [h.def, h.open];
    m.act(t.actor.uid, t.needsInput ? { cmd: 'tune' } : m.decide(t.actor));
  }
  check(seen && seen[0] === 0 && seen[1] === true, 'on its own turn it opens');
  while (m.round === 1) { const t = m.advance(); if (m.round > 1) break; m.act(t.actor.uid, { cmd: 'tune' }); }
  check(h.def === 110 && !h.open, 'and at the top of the next round it is shut');
  const sure = ch8Fight('ch08_model_home', { rng: failRng }); sure.start();
  const never = model({ party: [seed('phoenix', 20)], enemyIds: ['drone'], rng: failRng }); never.start();
  sure.applyMove(sure.find('phoenix'), { id: 'root_note', ...data.riffs.root_note }, [sure.find('model_home')], 'riff');
  never.applyMove(never.find('phoenix'), { id: 'root_note', ...data.riffs.root_note }, [never.find('drone')], 'riff');
  check(!hasStatus(never.find('drone'), 'TEMPO_DOWN'), 'on bad luck a Root Note slows nobody');
  const hit = sure.events.filter((e) => e.type === 'damage').at(-1);
  check(hit.miss || hasStatus(sure.find('model_home'), 'TEMPO_DOWN'), 'and still slows the house');
  // The fight says how it works. Nobody has to have read anything.
  const play = (policy, rounds, rng = calmRng) => {
    const f = ch8Fight('ch08_model_home', { rng }); f.start();
    const notes = [f.setlistNote.text];
    for (let g = 0; g < 200 && !f.ended && f.round <= rounds; g++) {
      const t = f.advance();
      if (!t || f.round > rounds) break;
      const house = f.find('model_home');
      notes.push(f.setlistNote.text);
      if ((f.setlistNote.text === 'DOOR: OPEN') !== house.open) notes.push('WRONG');
      if (!f.act(t.actor.uid, t.needsInput ? policy(f, t.actor) : f.decide(t.actor))) f.act(t.actor.uid, { cmd: 'tune' });
    }
    return { f, notes, tips: ofType(f, 'toast').map((e) => e.text), texts: ofType(f, 'text').map((e) => e.text), says: ofType(f, 'say').map((e) => e.text) };
  };
  const strum = play(() => ({ cmd: 'strum', target: 'model_home' }), 4);
  check(strum.notes.includes('DOOR: SHUT') && strum.notes.includes('DOOR: OPEN') && !strum.notes.includes('WRONG'), `the door is written under the SETLIST: ${strum.notes}`);
  check(strum.tips.filter((t) => /^The door is SHUT/.test(t)).length === 1, 'the first hit on a shut door says so, once');
  check(strum.says.some((t) => /slow goes first here/.test(t)) && strum.tips.filter((t) => t === "Phoenix's ROOT NOTE slows the house. TEMPO DOWN makes it go first.").length === 2, `round 2 names the riff, and round 4 says it again: ${strum.tips.join(' / ')}`);
  const root = play((f, a) => (a.id === 'phoenix' && f.round === 1 ? { cmd: 'riff', riff: 'root_note', target: 'model_home' } : { cmd: 'strum', target: 'model_home' }), 5);
  check(root.tips.some((t) => /^The house is slow/.test(t)) && root.tips.some((t) => /^The door is OPEN/.test(t)) && root.texts.includes('The house is back up to speed.'), `slowed, it says what that did: ${root.tips.join(' / ')}`);
  check(!root.tips.some((t) => /ROOT NOTE/.test(t)) && !root.says.length, 'and nobody explains it to somebody who has done it');
  const alone = play((f, a) => { const p = f.find('phoenix'); if (f.isAlive(p)) f.damage(p, 9999); return { cmd: 'tune' }; }, 2);
  check(!alone.says.length && alone.tips.includes('TEMPO DOWN on the house makes it go first.'), `with Phoenix down the tip still stands: ${alone.tips.join(' / ')}`);
});

group('Chapter 8: SLUDGE DUEL II', (check) => {
  const duel = (o = {}) => { const m = ch8Fight('ch08_duel', { rng: calmRng, ...o }); m.start(); return m; };
  const turn = (m, who) => { m.order = [who, 'kurt_grief']; m.turnIndex = -1; m.find(who).acted = false; return m.advance(); };
  const part = (m, who, a = {}) => { turn(m, who); return m.act(who, { cmd: 'part', ...a }); };
  const planet = (m) => m.stageBars.right.value;
  const said = (m, from = 0) => m.events.slice(from).filter((e) => e.type === 'say' || e.type === 'text').map((e) => e.text);
  // What he starts with.
  for (const [dealt, hp] of [[0, 6000], [1000, 5600], [9000, 4500]]) for (const difficulty of ['easy', 'normal', 'hard']) {
    const m = duel({ difficulty, state: ch8State({ vars: { ch06_dealt: dealt } }) });
    check(m.find('kurt_grief').hp === hp && m.find('kurt_grief').maxHp === 6000, `${dealt} dealt in Chapter 6: ${hp} on ${difficulty}`);
    check(said(m).includes('That part was us, man.') === dealt > 0, 'and Diego says so, if there was any');
  }
  // The parts are first in each window and cost nothing.
  {
    const m = duel();
    const labels = ['sticky', 'phoenix', 'diego', 'lucky'].map((w) => m.commands(w)[0].label);
    check(labels.join() === 'REST,DRONE,COMMUNE,SLOW BEAT', `the parts are at the top (${labels.join()})`);
    const amp = m.party().map((c) => c.amp).join();
    part(m, 'sticky'); part(m, 'diego'); part(m, 'lucky', { timing: 'on' });
    check(planet(m) === 2 + 6 + 7 && m.find('kurt_grief').hp === m.find('kurt_grief').hp && m.party().map((c) => c.amp).join() === amp, `2, 6 and 7, for no AMP (${planet(m)})`);
    const dog = m.commands('lucky').find((c) => c.id === 'bajonka');
    check(!dog || (dog.disabled && dog.reason === 'She is sitting this one out.'), 'BAJONKA is gray');
  }
  // REST grows, and a press undoes it.
  {
    const m = duel();
    for (const want of [2, 6, 12, 18]) { part(m, 'sticky'); check(planet(m) === want, `REST in a row: ${planet(m)}`); }
    const hp = m.find('kurt_grief').hp;
    part(m, 'sticky', { pressed: true });
    check(m.find('kurt_grief').hp < hp && planet(m) === 18, 'a press plays it: Kurt is hit and nothing is added');
    part(m, 'sticky');
    check(planet(m) === 20, 'and the row starts over at 2');
  }
  // DRONE.
  {
    const m = duel();
    part(m, 'phoenix'); part(m, 'lucky', { timing: 'on' });
    check(m.stageBars.right.value === Math.round(10.5), `half again under the drone (${planet(m)})`);
    m.endRound(); m.beginRound();
    check(m.commands('phoenix')[0].label === 'HOLD', 'the round after, the row reads HOLD');
    for (let i = 0; i < 3; i++) { m.endRound(); m.beginRound(); }
    check(m.commands('phoenix')[0].label === 'DRONE', 'and four rounds on it is DRONE again');
  }
  // COMMUNE hears nothing after a hit, and says each line once.
  {
    const m = duel();
    turn(m, 'phoenix'); m.act('phoenix', { cmd: 'strum', target: 'kurt_grief' });
    const at = m.events.length;
    part(m, 'diego');
    check(planet(m) === 0 && said(m, at).includes("He can't hear you. It's the volume."), 'somebody was too loud');
    const lines = (o) => { const d = duel(o); const out = []; for (let i = 0; i < 6; i++) { const f = d.events.length; part(d, 'diego'); out.push(said(d, f)[0]); } return { out, d }; };
    const a = lines({}), b = lines({ state: ch8State({ flags: { ch06_talkedKurt: true, ch08_hasRecord: true } }) });
    check(a.out[0] === "Hey, man. It's us." && !a.out.includes('We have your record, man.') && a.out[3] === a.out[4], 'with nothing said before and no record');
    check(b.out[0] === "It's a good chord. It's just carrying a lot." && b.out[1] === 'We have your record, man.' && planet(b.d) === 6 * 7, 'with both: a line shorter, a line longer, and the record counts twice');
    check(b.out.at(-1) === "Nobody told you God wanted it, man. A guy with a yacht did.", 'the last one is about the yacht');
  }
  // The dirge falls by a fifth for each part, and four right mend him.
  {
    const pow = (n) => { const m = duel(); const go = [['sticky', {}], ['phoenix', {}], ['diego', {}], ['lucky', { timing: 'on' }]].slice(0, n); for (const [w, a] of go) part(m, w, a); m.hook('onTurnStart', m.find('kurt_grief')); return m.find('kurt_grief').skills.dirge.pow; };
    check([0, 1, 2, 3, 4].map(pow).join() === '90,72,54,36,18', `the dirge: ${[0, 1, 2, 3, 4].map(pow).join()}`);
    const m = duel({ state: ch8State({ vars: { ch06_dealt: 2000 } }) });
    const hp = m.find('kurt_grief').hp;
    for (const [w, a] of [['sticky', {}], ['phoenix', {}], ['diego', {}], ['lucky', { timing: 'on' }]]) part(m, w, a);
    m.endRound();
    check(m.find('kurt_grief').hp === hp + 180, 'all four right: 180 back');
  }
  // Two ways to lose and one to win.
  {
    const m = duel();
    const k = m.find('kurt_grief'); k.hp = 1;
    turn(m, 'lucky'); m.act('lucky', { cmd: 'strum', target: k.uid });
    check(m.result === 'lose' && m.vars.ch08_lost === 'broke', 'his bar at nothing is a loss, and it is kept why');
    const w = duel({ rng: makeRng(4) });
    for (const c of w.party()) c.hp = 1;
    ch8Run(w, () => ({ cmd: 'tune' }));
    check(w.result === 'lose' && !w.vars.ch08_lost, 'a wiped band is an ordinary one');
    const ok = ch8Run(duel({ rng: makeRng(5) }), ch8Parts({ acc: 100, slip: 0 }));
    check(ok.result === 'win' && !ok.find('kurt_grief').ko && ok.rewards.xp === 550 && ok.meter === 0 && ok.vars.ch08_lost === null, `matched: won in ${ok.round}, he is still there, and Punk is at nothing`);
    const toon = ok.events.filter((e) => e.type === 'meter').map((e) => e.value);
    check(toon.every((v, i) => i === 0 || v <= toon[i - 1]), 'Punk only went down');
  }
  // What the fight says while it is being fought wrong.
  {
    const m = ch8Run(duel({ rng: makeRng(6) }), ch8Strum);
    const all = said(m);
    check(m.result === 'lose' && all.includes('My brain thinks the ground did that.') && all.includes("Man. We're standing on what you're hitting."), 'STRUM: the ground, and what they are standing on');
  }
});

group('Chapter 8: the mix', (check) => {
  const faders = (m) => ofType(m, 'mix').filter((e) => e.up || e.down).map((e) => [e.up, e.down]);
  const m = ch8Fight('ch08_vfw_set', { state: ch8State({ level: 24 }), rng: makeRng(9) });
  m.start();
  check(faders(m).join() === 'lucky,diego' && m.find('lucky').mix === 1.3 && m.find('diego').mix === 0.85 && m.find('phoenix').mix === 1, 'round 1: the vocal up, the guitar down');
  check(ofType(m, 'text').some((e) => /Diego looks behind him/.test(e.text)), 'Diego looks behind him');
  // Round 1: Sticky does all of it, Phoenix the rest, and the other two nothing. He listened.
  for (const e of m.enemies()) { e.hp = e.maxHp = 9000; }
  playUntil(m, (mm) => mm.round >= 2, (mm, a) => (a.id === 'sticky' ? { cmd: 'strum', target: mm.enemies()[0].uid } : { cmd: 'tune' }));
  const two = faders(m).at(-1);
  check(two[0] === 'lucky' && two[1] === 'sticky', `round 2: the least up, the most down: ${two}`);
  check(m.party().filter((c) => c.mix === 1.3).length === 1 && m.party().filter((c) => c.mix === 0.85).length === 1, 'one hand: one up and one down');
  check(encounters.ch08_vfw_set.ringing === false, 'no ringing afterward. The mix is good');
});

group('Chapter 8: what the fights cost', (check) => {
  const RUNS = Number(process.env.MC_RUNS || 200);
  const cell = (id, name, policy, { difficulty = 'normal', level = 23, vars = {} } = {}) => {
    let wins = 0, rounds = 0, cost = 0, broke = 0;
    for (let i = 0; i < RUNS; i++) {
      const m = ch8Fight(id, { state: ch8State({ level, vars }), rng: makeRng(8000 + i), difficulty });
      const pool = m.party().reduce((n, c) => n + c.maxHp, 0);
      ch8Run(m, policy);
      if (m.vars.ch08_lost === 'broke') broke++;
      if (m.result !== 'win') continue;
      wins++; rounds += m.round;
      cost += ((pool - m.party().reduce((n, c) => n + (c.ko ? 0 : c.hp), 0)) * 100) / pool;
    }
    const out = { cell: `${id}: ${name} (${difficulty})`, runs: RUNS, winPct: Math.round((wins * 100) / RUNS), brokePct: Math.round((broke * 100) / RUNS), avgRound: wins ? +(rounds / wins).toFixed(1) : null, hpCostPct: wins ? Math.round(cost / wins) : null };
    process.stdout.write(`${JSON.stringify({ test: 'monte-carlo-ch8', ...out })}\n`);
    return out;
  };
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const hard = difficulty === 'hard';
    for (const [id, level] of [['ch08_staking', 22], ['ch08_open_house', 22], ['ch08_easement', 22], ['ch08_setback', 22], ['ch08_frontage', 23]]) {
      const a = cell(id, 'riffs', ch8Big, { difficulty, level }), b = cell(id, 'STRUM', ch8Strum, { difficulty, level });
      check(a.winPct >= (hard ? 90 : 98) && b.winPct >= (hard ? 65 : 90), `${id} on ${difficulty}: ${a.winPct}%, ${b.winPct}%`);
    }
    const o = { difficulty };
    const a = cell('ch08_model_home', 'riffs', ch8Big, o), b = cell('ch08_model_home', 'STRUM', ch8Strum, o), c = cell('ch08_model_home', 'riffs, never slows it', ch8NoSlow, o);
    check(a.winPct >= 90 && b.winPct >= (hard ? 45 : 80) && c.winPct >= 90, `the Model Home on ${difficulty}: ${a.winPct}%, ${b.winPct}%, never slowed ${c.winPct}%`);
    check(a.avgRound < c.avgRound && a.hpCostPct < c.hpCostPct, `and slowing it is worth it (${a.avgRound} rounds against ${c.avgRound})`);
    const v = { difficulty, vars: { ch06_dealt: 3700 } };
    const s = cell('ch08_duel', 'STRUM', ch8Strum, v), r = cell('ch08_duel', 'riffs', ch8Big, v), h = cell('ch08_duel', 'half', ch8Parts({ acc: 60, brute: 50, slip: 20 }), v), l = cell('ch08_duel', 'a riff in five', ch8Parts({ acc: 60, brute: 20, slip: 15 }), v), p = cell('ch08_duel', 'half on the beat', ch8Parts({ acc: 50, slip: 15 }), v), q = cell('ch08_duel', '80 on the beat', ch8Parts(), v);
    const g = cell('ch08_vfw_set', 'riffs', ch8Big, { difficulty, level: 24 }), t = cell('ch08_vfw_set', 'STRUM', ch8Strum, { difficulty, level: 24 });
    check(g.winPct >= 97 && t.winPct >= (hard ? 85 : 95) && g.hpCostPct < t.hpCostPct, `Post 13 on ${difficulty}: ${g.winPct}%, ${t.winPct}%`);
    const w = cell('ch08_tenth', 'riffs', ch8Big, { difficulty, level: 24 });
    check(w.winPct >= 97, `the tenth regular on ${difficulty}: ${w.winPct}%`);
    check(s.winPct === 0 && r.winPct === 0, `nobody fights him and wins (${difficulty})`);
    check(h.winPct < l.winPct && l.winPct >= (hard ? 60 : 80) && p.winPct >= (hard ? 92 : 97) && q.winPct >= 97, `matching him does (${difficulty}: ${h.winPct}, ${l.winPct}, ${p.winPct}, ${q.winPct})`);
  }
});

// ---- Chapter 9 (docs/chapters/CH09_DESIGN.md) --------------------------------------------------------------------------

group('Chapter 9: the third basement', (check) => {
  const fight = (opts = {}) => ch8Fight('ch09_four_headliners', { state: ch8State({ level: 25, ...opts }), rng: makeRng(9) });
  const idle = () => ({ cmd: 'tune' });
  const m = fight();
  m.start();
  const porch = m.enemies().find((e) => e.id === 'the_porch'), bills = m.enemies().filter((e) => e.id === 'noise_complaint');
  const crowd = () => m.stageBars.right.value;
  check(porch.hp === porch.maxHp && m.setlistNote.text === 'NEXT: A, SUNNY', 'round 1 is E, and the note says A is next');
  // COOL, E: the first of them to have a turn does not.
  playUntil(m, (mm) => mm.round >= 2, idle);
  check(ofType(m, 'text').filter((e) => /thinks better of it/.test(e.text)).length === 1, 'E: one of them does not get its turn');
  check(crowd() > 40 && m.setlistNote.text === 'NEXT: D, BUSINESS', `A: the crowd goes up (${crowd()})`);
  // A beaten complaint is served again, and the porch will not fall.
  m.damage(bills[0], 9999, { by: 'lucky' });
  m.damage(porch, 9999, { by: 'lucky' });
  check(bills[0].ko && porch.hp === 1 && !m.ended, 'before LOUD the porch cannot fall');
  playUntil(m, (mm) => mm.round >= 3, idle);
  check(!bills[0].ko && bills[0].hp === Math.round(bills[0].maxHp * 0.6), `it has been served again, at three fifths (${bills[0].hp})`);
  // BUSINESS, D: the first riff of the round is covered, and only the first.
  const spent = [];
  playUntil(m, (mm) => mm.round >= 4, (mm, a) => { const r = mm.riffMenu(a.uid).find((e) => !e.disabled && e.cost > 0 && mm.targetsFor(a.uid, 'riff', e.id).targets.includes(porch.uid)); spent.push([a.id, a.amp]); return r ? { cmd: 'riff', riff: r.id, target: porch.uid } : { cmd: 'strum', target: porch.uid }; });
  check(ofType(m, 'text').filter((e) => /BUSINESS covers it/.test(e.text)).length === 1, 'D: one riff is covered');
  // SCREAM, G, was the start of round 4.
  check(m.events.filter((e) => e.type === 'damage' && e.source === 'script' && e.amount > 0).length >= 2, 'G: one hit on everybody');
  playUntil(m, (mm) => mm.round >= 5, idle);
  const hp = m.combatants.map((c) => c.hp).join();
  const at = m.events.length;
  playUntil(m, (mm) => mm.round >= 5 && mm.current && mm.current.side === 'party' && mm.party().filter((c) => c.acted).length >= 3, (mm) => ({ cmd: 'strum', target: porch.uid }));
  check(m.nobodyHurt && m.combatants.map((c) => c.hp).join() === hp, 'QUIET: nobody on either side does any damage');
  check(m.events.slice(at - 40).some((e) => e.type === 'stage' && e.sprite === 'kool_pixie') || ofType(m, 'stage').filter((e) => e.sprite === 'kool_pixie').length === 2, 'two of her are pixies');
  check(ofType(m, 'music').some((e) => e.mute && e.mute.length === 5 && !e.mute.includes('bass_e')), 'and one bass line is left');
  playUntil(m, (mm) => mm.round >= 6 || mm.ended, idle);
  check(!m.nobodyHurt && porch.ko && ofType(m, 'text').some((e) => /still a pixie/.test(e.text)), 'LOUD: everything comes back at once, and the porch can fall');
  if (!m.ended) for (const e of m.living('enemy')) m.damage(e, 9999, { by: 'lucky' });
  check(m.result === 'win' && m.vars.crowdBank > 0, `the night is worth something (${m.vars.crowdBank})`);
  check(fight({ flags: { ch09_porchTold: true } }).start().enemies().find((e) => e.id === 'the_porch').hp === 675, 'told the truth, a quarter of the porch goes home');
});

group('Chapter 9: try before you can\'t buy', (check) => {
  const lend = (item, who) => { const st = ch8State({ level: 25 }); st.vars.ch09_demo = { item, who }; st.vars.ch09_out = item; return st; };
  const bare = ch8Fight('ch09_concourse', { state: ch8State({ level: 25 }), rng: makeRng(1) });
  for (const how of ['win', 'lose', 'flee']) {
    const st = lend('executive', 'lucky');
    const own = JSON.stringify(st.party.get('lucky').equip);
    const m = ch8Fight('ch09_concourse', { state: st, rng: makeRng(1) });
    const mine = equipment[JSON.parse(own).instrument];
    check(m.find('lucky').atk === bare.find('lucky').atk - ((mine && mine.bonus.atk) || 0) + 42 && m.find('lucky').equip.instrument === 'executive', `the Executive is ATK +42 (${m.find('lucky').atk})`);
    m.start(); m.finish(how); applyResults(st, m);
    check(JSON.stringify(st.party.get('lucky').equip) === own && !st.vars.ch09_demo && !st.vars.ch09_out && st.flags.ch09_tried === true && !st.inventory.has('executive'), `after a ${how} it is back in the glass`);
  }
  const kit = ch8Fight('ch09_concourse', { state: lend('quiet_kit', 'sticky'), rng: makeRng(1) });
  check(kit.find('sticky').def === bare.find('sticky').def * 2 && kit.tasteful && !bare.tasteful, `the Quiet Kit doubles DEF (${kit.find('sticky').def}), and every THUD is a tasteful one`);
  const st = lend('signature_cardigan', 'phoenix');
  const c = ch8Fight('ch09_concourse', { state: st, rng: makeRng(1) });
  c.start();
  const p = c.find('phoenix');
  c.damage(p, 9999, { by: c.enemies()[0].uid });
  check(!p.ko && p.hp === 1, 'the Cardigan: the wearer cannot go below 1');
  c.endRound();
  check(p.hp === 1 + Math.floor(p.maxHp / 10), `and gets a tenth back a round (${p.hp})`);
});

// Part two: the lobby, floor 37 and Dad.
/** Dad, with `stats` in the save, and a slapper who lands `slap` in 100. */
const ch9Dad = ({ vars = {}, flags = {}, seed = 9, difficulty = 'normal', level = 27, nodes = {} } = {}) => {
  const state = ch8State({ level, vars, flags });
  for (const [id, n] of Object.entries(nodes)) state.party.get(id).nodes.push(...n);
  return ch8Fight('ch09_dad', { state, rng: makeRng(seed), difficulty });
};
/** One whole round: `act` for the band, `slap` for each balloon ('on', 'off', or a function of its number in the round). */
function ch9Round(m, act = () => ({ cmd: 'tune' }), slap = 'on') {
  // `advance()` opens the next round and hands somebody the turn in one go, so that turn is kept for the next call.
  let t = m.held || m.advance();
  m.held = null;
  const r = m.round;
  const said = [];
  for (let g = 0; g < 60 && t && !m.ended; g++, t = m.advance()) {
    if (m.round !== r) { m.held = t; break; }
    const a = t.needsInput ? act(m, t.actor) : m.decide(t.actor);
    if (a.cmd === 'balloon') { a.slap = typeof slap === 'function' ? slap(said.length, a.balloon) : slap; said.push(a.balloon); }
    if (!m.act(t.actor.uid, a)) m.act(t.actor.uid, { cmd: 'tune' });
  }
  return said;
}
/** Somebody at Dad's desk: `argue` of 100 turns are ARGUE, `strum` is no riffs and no support. */
const ch9Player = ({ argue = 0, strum = false } = {}) => (m, a) => {
  if (m.finale) return { cmd: m.commands(a.uid)[0].id };
  if (a.id === 'lucky' && argue && m.rng.chance(argue)) return { cmd: 'part' };
  if (strum) return { cmd: 'strum', target: 'dad' };
  if (a.id === 'diego' && m.beige >= 2 && m.isAlive(m.find('lucky')) && a.amp >= 4) return { cmd: 'riff', riff: 'positive_vibration', target: 'lucky' };
  return ch8Big(m, a);
};
const ch9Rounds = (m, n, act, slap) => { const out = []; for (let i = 0; i < n && !m.ended; i++) out.push(ch9Round(m, act, slap)); return out; };

group('Chapter 9: a balloon', (check) => {
  const { grow, breath, arm } = BALLOON;
  for (const mode of ['normal', 'wide', 'auto']) {
    const w = breath[mode] || breath.normal;
    check(new Balloon({ mode }).press(grow) === 'slap' && new Balloon({ mode }).press(grow + w - 1) === 'slap' && new Balloon({ mode }).press(grow + w) === 'late', `${mode}: the breath is the window, all ${w} ms of it`);
  }
  const b = new Balloon();
  check(b.press(grow - arm - 100) === 'early' && b.press(grow + 10) === 'slap' && b.early === 1, 'one early press can still be saved');
  const mash = new Balloon();
  let hit = false;
  for (let t = 0; t < mash.end; t += 150) hit = hit || mash.press(t) === 'slap';
  check(!hit, 'mashing cannot');
  check(b.press(grow + 20) === 'late' && b.read(0).phase === 'grow' && b.read(grow).phase === 'breath' && b.read(b.end).phase === 'done', 'and one slap is one slap');
  const s = 'You have disbanded 3 times this fiscal year.';
  check(spoken(s, 0) === '' && s.startsWith(spoken(s, 1)) && spoken(s, 1).length < s.length && spoken(s, 1, true) === s, `he stops mid-sentence ("${spoken(s, 1)}")`);
  check(tail(s, 14) === 'fiscal year.' && tail('WORK IS LOVE.', 20) === 'WORK IS LOVE.', 'what stays on the row is the end of it');
});

group('Chapter 9: what Dad reads', (check) => {
  const read = (vars) => dadLines(vars, riffs).map((l) => l.text);
  check(read({})[0] === 'WORK IS LOVE.' && read({})[1] === 'Your records are incomplete. Typical.' && read({}).length === 4, 'no counters: one line in place of all of them');
  const stats = (o) => ({ stats: { riffs: { puddle: 3 }, earned: 0, cuesHit: 1, cuesMissed: 0, ...o } });
  const zero = read(stats({}));
  check(zero.includes("You have never disbanded. That's a failure to iterate.") && zero.includes('No missed cues. Nobody likes that.') && zero.includes('Gross: $0. Net: $0. I could not have planned it better.') && !zero.some((l) => /eye contact|has thought/.test(l)), 'at nothing');
  const one = read({ breakups: 1, ...stats({ riffs: { puddle: 1 }, cuesMissed: 1, copsSpotted: 1, brainThinks: 1 }) });
  check(one.includes('You have disbanded once this fiscal year.') && one.includes('1 missed cue.') && one.some((l) => / once\. That is not a repertoire\.$/.test(l)) && one.includes('Phoenix has thought once. We pay for zero.'), 'at one');
  const many = read({ breakups: 4, ...stats({ riffs: { puddle: 31, strum: 2 }, cuesMissed: 58, earned: 12345, copsSpotted: 6, brainThinks: 212 }) });
  check(many.join('|') === ['WORK IS LOVE.', 'You have disbanded 4 times this fiscal year.', '58 missed cues.', `You have played ${riffs.puddle.name} 31 times. That is not a repertoire.`, 'Gross: $12,345. Net: $0. I could not have planned it better.', 'You have made eye contact with 6 of our officers.', 'Phoenix has thought 212 times. We pay for zero.', "Sticky. I don't have a file on you. That's worse.", 'Diego. Is that a visa or a coaster?'].join('|'), 'at many, in his order');
});

group('Chapter 9: Dad', (check) => {
  const hits = (m) => m.events.filter((e) => e.type === 'damage' && e.source !== 'script' && m.find(e.target).side === 'party');
  {
    const m = ch9Dad();
    m.start();
    check(m.commands('lucky')[0].label === 'ARGUE' && m.commands('lucky').find((c) => c.id === 'talk' || c.label === 'TALK')?.disabled !== false, 'ARGUE is the first row, and TALK is gray');
    const said = ch9Round(m);
    check(said.length === 2 && said[0].text === 'WORK IS LOVE.' && said[0].who === 'lucky', `two balloons above half, and the first is on Lucky's row (${said.map((b) => b.text).join(' / ')})`);
    check(hits(m).length === 0 && m.beige === 0 && Object.keys(m.covers).length === 0, 'slapped: no damage, no beige, nothing on a row');
    const mutes = ofType(m, 'music').filter((e) => e.mute).map((e) => e.mute.length);
    check(mutes.join() === '4,3,2', `each slap puts a part back (${mutes})`);
  }
  {
    const m = ch9Dad();
    m.start();
    ch9Round(m, undefined, 'off');
    check(hits(m).length === 2 && m.beige === 2 && m.covers.lucky.text === 'WORK IS LOVE.' && m.find('lucky').mix === 0.8, `landed: damage, a cover and a step each (${m.beige})`);
    check(m.events.some((e) => e.type === 'say' && e.text === "I can't see my health.") && m.commands('lucky').every((c) => c.reason !== 'covered'), 'it hides the numbers and locks nothing');
    ch9Round(m, undefined, 'on');
    check(!m.covers.lucky, 'TUNE peels your own, and it is gone by the end of the next round anyway');
  }
  {
    // Support takes two steps off and peels Lucky's row.
    const m = ch9Dad();
    m.start();
    ch9Round(m, undefined, 'off');
    ch9Round(m, (mm, a) => (a.id === 'diego' ? { cmd: 'riff', riff: 'positive_vibration', target: 'lucky' } : a.id === 'lucky' ? { cmd: 'strum', target: 'dad' } : { cmd: 'tune' }));
    check(m.beige === 0 && !m.covers.lucky, 'a riff on Lucky: two steps back');
  }
  {
    const m = ch9Dad();
    for (const c of m.party()) { c.maxHp = c.hp = 9000; }
    m.start();
    ch9Rounds(m, 2, (mm, a) => ({ cmd: 'strum', target: 'dad' }), 'off');
    const steps = ofType(m, 'beige').map((e) => e.value);
    check(steps.join() === '1,2,3,4,2' || steps.join() === '1,2,3,4', `four steps (${steps})`);
    let lucky = 0;
    ch9Round(m, (mm, a) => { if (a.id === 'lucky') lucky++; return { cmd: 'strum', target: 'dad' }; });
    check(lucky === 0 && m.beige === 2 && m.events.some((e) => e.type === 'say' && e.who === 'lucky' && e.text === 'I agree.'), 'at four the turn is not the player\'s, and it leaves two');
  }
  {
    const m = ch9Dad();
    m.start();
    const dad = m.find('dad');
    dad.hp = 2000;
    const labels = [];
    ch9Rounds(m, 3, (mm, a) => { if (a.id !== 'lucky') return { cmd: 'tune' }; labels.push(mm.commands('lucky')[0].desc); return { cmd: 'part' }; });
    check(dad.hp === 2000 + 3 * 400, `ARGUE heals him a tenth (${dad.hp})`);
    check(!/heals/.test(labels[0]) && /He likes it. He heals./.test(labels[1]) && new Set(labels).size === 3, 'the row tells the truth after the first press');
    check(m.events.some((e) => e.type === 'say' && e.text === "My brain thinks he's enjoying this."), 'and Phoenix after the third');
  }
  {
    // He cannot fall before the clipping has come.
    const m = ch9Dad();
    m.start();
    const dad = m.find('dad');
    m.damage(dad, 99999, { by: 'lucky' });
    check(!m.ended && dad.hp === 1, 'his last point waits');
    const said = ch9Round(m);
    check(said.length === 3 && said[0].paper && said[0].who === 'phoenix' && said[0].grow === BALLOON.grow / 2, 'three below half, and the newsprint is first, on Phoenix');
    check(m.vars.ch09_clippingFell && ofType(m, 'stage').some((e) => e.id === 'clipping') && !m.covers.phoenix, 'it falls, slapped or not');
    check(m.find('lucky').takes === 1.25 && m.find('lucky').mix === 1.25 && m.find('lucky').moodLock === 'rage', 'one magenta round');
    const row = [];
    ch9Rounds(m, 2, (mm, a) => { if (!mm.finale) return { cmd: 'strum', target: 'dad' }; row.push(...mm.commands(a.uid)); return { cmd: 'finale' }; });
    check(row.length === 1 && row[0].label === 'NOISE' && /migraine/.test(row[0].desc), 'then nothing holds him up, and there is one row left');
    check(m.result === 'win' && m.events.some((e) => e.type === 'text' && /Every pane/.test(e.text)), `the migraine (${m.result})`);
  }
  {
    const m = ch9Dad({ nodes: { phoenix: ['coward_sir'] } });
    m.start();
    const before = hits(m).length;
    const said = ch9Round(m, (mm, a) => (a.id === 'phoenix' ? { cmd: 'riff', riff: 'coward_sir', target: 'dad' } : { cmd: 'tune' }), 'off');
    const [a, b] = hits(m).slice(before);
    check(said[0].who === 'phoenix' && said[0].grow === 2 * BALLOON.grow && a.amount < b.amount && !hasStatus(m.find('dad'), 'COWARD'), `COWARD, SIR: the next one is Phoenix's, slow, and half (${a.amount} against ${b.amount})`);
  }
});

group('Chapter 9: COUNT IN, COWARD, SIR, SYNTH tier 3, the badge', (check) => {
  const st = ch8State({ level: 27 });
  st.party.get('lucky').nodes.push('count_in'); st.party.get('phoenix').nodes.push('coward_sir', 'touch_base_offline', 'pivot');
  const fight = (o = {}) => { const m = ch8Fight('ch09_open_plan', { state: o.state || st, rng: makeRng(o.seed || 3) }); m.start(); return m; };
  const till = (m, id) => { for (let g = 0; g < 40; g++) { const t = m.advance(); if (t.actor.id === id) return t.actor; m.act(t.actor.uid, t.needsInput ? { cmd: 'tune' } : { cmd: 'wait' }); } return null; };
  const dealt = (count) => {
    const m = fight();
    till(m, 'lucky');
    for (const e of m.enemies()) e.hp = e.maxHp = 9000;
    const had = m.find('sticky').acted;
    m.act('lucky', { cmd: 'riff', riff: 'count_in', target: 'sticky', count });
    const t = m.advance();
    const at = m.events.length;
    m.act('sticky', { cmd: 'strum', target: m.enemies()[0].uid });
    return { who: t.actor.id, n: m.events.slice(at).filter((e) => e.type === 'damage')[0]?.amount, acted: m.find('sticky').acted, had, counted: m.find('sticky').counted };
  };
  const on = dealt('on'), off = dealt('off');
  check(on.who === 'sticky' && off.who === 'sticky' && on.acted === on.had && on.counted === null, 'the bandmate plays now, and still has their own turn if it had not come');
  check(!on.n || !off.n || on.n > off.n, `on the four is worth more (${on.n} against ${off.n})`);
  const m = fight();
  check(m.riffMenu('phoenix').find((r) => r.id === 'pivot').reason === 'Only on Cyan.', 'SYNTH tier 3 is gray on her own guitar');
  const p = m.find('phoenix'); p.stance = 'cyan'; p.amp = p.maxAmp;
  till(m, 'phoenix');
  const desk = m.enemies()[0];
  m.act('phoenix', { cmd: 'riff', riff: 'pivot', target: desk.uid });
  check(desk.resist.join() === 'HIGH' && desk.weak.length === 0, 'Pivot swaps them');
  const n = fight();
  const q = n.find('phoenix'); q.stance = 'cyan'; q.amp = q.maxAmp;
  till(n, 'phoenix');
  n.act('phoenix', { cmd: 'riff', riff: 'touch_base_offline', target: n.enemies()[0].uid });
  check(!n.targetable('enemy').includes(n.enemies()[0]) && n.living('enemy').length === 3, 'offline: still there, and nobody can reach it');
  check(!ch9Dad({ nodes: { phoenix: ['touch_base_offline'] } }).targetsFor('phoenix', 'riff', 'touch_base_offline').targets.length, 'and never a boss');
  const s2 = ch8State({ level: 27 });
  s2.party.get('lucky').equip.wear = 'vanguard_badge';
  const b = fight({ state: s2 }), bare = fight({ state: ch8State({ level: 27 }) });
  check(b.toonBeige() && !bare.toonBeige(), 'the badge: the PUNK label is beige');
  b.setMeter(0); bare.setMeter(0);
  check(b.addToon(10) === 5 && bare.addToon(10) === 10, 'and half the Punk');
  // Diego behind the amp, until a beat or round 3, and never with a visa.
  check(hasStatus(fight().find('diego'), 'HIDING'), 'no visa');
  const s3 = ch8State({ level: 27 }); s3.party.get('diego').nodes.push('stamped');
  check(!hasStatus(fight({ state: s3 }).find('diego'), 'HIDING'), 'STAMPED');
  const h = fight(); playUntil(h, (mm) => mm.round >= 3 || mm.ended, () => ({ cmd: 'tune' }));
  check(h.ended || !hasStatus(h.find('diego'), 'HIDING'), 'he is out by round 3 anyway');
});

group('Chapter 9: the ribbon cutting', (check) => {
  const m = ch8Fight('ch09_ribbon', { state: ch8State({ level: 25 }), rng: makeRng(4) });
  m.start();
  check(m.stageBars.right.value === 0 && m.stageBars.right.max === 40, 'forty people, sitting down');
  m.damage(m.enemies().find((e) => e.id === 'big_check'), 9999, { by: 'lucky' });
  check(m.result === 'win' && m.vars.crowdBank >= 10, `the check tears and it is over (${m.result}, ${m.vars.crowdBank})`);
  const n = ch8Fight('ch09_ribbon', { state: ch8State({ level: 25 }), rng: makeRng(4) });
  n.start();
  for (const id of ['hold_music', 'ceremonial_scissors']) n.damage(n.enemies().find((e) => e.id === id), 9999, { by: 'lucky' });
  check(!n.ended, 'the other two first: the check is still there');
  const gone = ch8Fight('ch09_ribbon', { state: ch8State({ level: 25, flags: { ch09_noDog: true } }), rng: makeRng(4) });
  gone.start();
  const row = gone.commands('lucky').find((c) => c.id === 'bajonka');
  check(!row || (row.disabled && row.reason === 'She was right here.'), `BAJONKA is gray: ${row && row.reason}`);
});

group('Chapter 9: what the fights cost', (check) => {
  const RUNS = Number(process.env.MC_RUNS || 200);
  const cell = (id, name, policy, { difficulty = 'normal', level = 25, slap = 0 } = {}) => {
    let wins = 0, rounds = 0, cost = 0;
    for (let i = 0; i < RUNS; i++) {
      const m = ch8Fight(id, { state: ch8State({ level }), rng: makeRng(8000 + i), difficulty });
      const pool = m.party().reduce((n, c) => n + c.maxHp, 0);
      ch8Run(m, policy, slap);
      if (m.result !== 'win') continue;
      wins++; rounds += m.round;
      cost += ((pool - m.party().reduce((n, c) => n + (c.ko ? 0 : c.hp), 0)) * 100) / pool;
    }
    const out = { cell: `${id}: ${name} (${difficulty})`, runs: RUNS, winPct: Math.round((wins * 100) / RUNS), avgRound: wins ? +(rounds / wins).toFixed(1) : null, hpCostPct: wins ? Math.round(cost / wins) : null };
    process.stdout.write(`${JSON.stringify({ test: 'monte-carlo-ch9', ...out })}\n`);
    return out;
  };
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const hard = difficulty === 'hard';
    for (const id of ['ch09_concourse', 'ch09_escalator', 'ch09_food_court', 'ch09_cop', 'ch09_four_headliners']) {
      const a = cell(id, 'riffs', ch8Big, { difficulty }), b = cell(id, 'STRUM', ch8Strum, { difficulty });
      check(a.winPct >= (hard ? 94 : 98) && b.winPct >= (hard ? 85 : 95) && a.hpCostPct <= b.hpCostPct, `${id} on ${difficulty}: ${a.winPct}%, ${b.winPct}%`);
      if (id === 'ch09_four_headliners') check(a.avgRound >= 6, `the set always reaches LOUD (${a.avgRound} rounds)`);
    }
  }
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const hard = difficulty === 'hard';
    for (const id of ['ch09_ribbon', 'ch09_turnstiles', 'ch09_open_plan']) {
      const level = id === 'ch09_ribbon' ? 25 : 26;
      const a = cell(id, 'riffs', ch8Big, { difficulty, level }), b = cell(id, 'STRUM', ch8Strum, { difficulty, level });
      check(a.winPct >= (hard ? 94 : 98) && b.winPct >= (hard ? 85 : 95) && a.hpCostPct <= b.hpCostPct, `${id} on ${difficulty}: ${a.winPct}%, ${b.winPct}%`);
    }
    const dad = (name, o) => cell('ch09_dad', name, ch9Player(o), { difficulty, level: 27, slap: o.slap });
    const none = dad('slaps none, supports', { slap: 0 }), half = dad('slaps half, supports', { slap: 50 }), most = dad('slaps 80, supports', { slap: 80 });
    const plain = dad('slaps half, STRUM only', { slap: 50, strum: true }), all = dad('slaps all, STRUM only', { slap: 100, strum: true });
    const some = dad('slaps half, argues 1 in 3', { slap: 50, argue: 33 }), lots = dad('slaps half, always argues', { slap: 50, argue: 100 });
    check(most.winPct >= 98 && all.winPct >= 98 && half.winPct >= (hard ? 88 : 95), `Dad on ${difficulty}: slapping is enough (${half.winPct}, ${most.winPct}, ${all.winPct})`);
    check(none.winPct <= half.winPct && none.winPct >= (hard ? 5 : 45), `never slapping can still win (${none.winPct})`);
    check(plain.winPct >= (hard ? 35 : 65), `STRUM and half (${plain.winPct})`);
    if (difficulty !== 'easy') check(lots.winPct <= 35 && some.winPct < 101, `only arguing does not (${some.winPct}, ${lots.winPct})`);
  }
});

group('ch9: NIGHT SCHOOL (HEX, ADAPT, One Drop, the pass)', (check) => {
  // HEX: the buff comes off and turns on it, for three rounds. With nothing to turn it is one round.
  {
    const m = model({ party: [seed('lucky', 24)], enemyIds: ['goose', 'goose'], rng: calmRng, meter: 60 });
    m.words.push('hex');
    m.start();
    const [a, b] = m.enemies();
    applyStatus(a, 'BASS_UP');
    check(m.noiseMenu('lucky').some((w) => w.id === 'hex' && !w.disabled && w.cost === 50), 'HEX is in the NOISE menu at Punk 2, for 50');
    const hp = a.hp;
    const from = m.events.length;
    check(m.act('lucky', { cmd: 'noise', word: 'hex', target: a.uid }) && !hasStatus(a, 'BASS_UP') && hasStatus(a, 'HEXED'), 'HEX: the buff is gone and it is HEXED');
    check(a.hp === hp && a.status.find((x) => x.id === 'HEXED').turns === 3 && m.meter === 10, `HEX does no damage, lasts three rounds and costs 50 (${m.meter})`);
    check(textsOf(m, from).includes('BASS UP: spelled backwards.'), `and says which one (${textsOf(m, from)})`);
    const m2 = model({ party: [seed('lucky', 24)], enemyIds: ['goose'], rng: calmRng, meter: 60 });
    m2.words.push('hex'); m2.start();
    m2.act('lucky', { cmd: 'noise', word: 'hex', target: m2.enemies()[0].uid });
    check(m2.enemies()[0].status.find((x) => x.id === 'HEXED').turns === 1, 'with nothing to turn, HEXED is one round');
    check(!!b, 'two of them');
  }
  // ADAPT: the first of a kind lands whole. The second, and every one after, does a quarter less. Another kind starts over.
  {
    const hit = (sticker) => {
      const m = model({ party: [partySeed(data, 'lucky', { level: 24, equip: sticker ? { sticker } : {} })], enemyIds: ['floor_model'], rng: calmRng });
      m.start();
      const lucky = m.find('lucky'), e = m.enemies()[0];
      const one = (freq) => { lucky.hp = lucky.maxHp; m.attack(e, lucky, { pow: 100, freq }, { source: 'skill' }); return lucky.maxHp - lucky.hp; };
      return { m, out: [one('HIGH'), one('HIGH'), one('HIGH'), one('LOW'), one('LOW')] };
    };
    const plain = hit(null).out, { m, out } = hit('sticker_adapt');
    check(plain[0] > 8 && out[0] === plain[0] && out[3] === plain[3], `ADAPT: the first of each kind lands whole (${plain} / ${out})`);
    check(Math.abs(out[1] - plain[1] * 0.75) <= 1 && Math.abs(out[2] - plain[2] * 0.75) <= 1 && Math.abs(out[4] - plain[4] * 0.75) <= 1, `and the next ones do a quarter less (${plain} / ${out})`);
    check(m.events.filter((e) => e.type === 'text' && e.text === 'Lucky has heard that one. ADAPT.').length === 1, 'it says so once');
  }
  // One Drop: never used up, once a fight, a third of everybody's HP, SWEATING.
  {
    const m = model({ party: [seed('lucky', 24), seed('phoenix', 24)], enemyIds: ['goose'], rng: calmRng, inventory: [{ id: 'one_drop', qty: 1 }, { id: 'recess', qty: 1 }] });
    m.start();
    const lucky = m.find('lucky'), phoenix = m.find('phoenix');
    lucky.hp = 1; phoenix.hp = 1;
    check(m.usableItems().map((i) => i.id).join(',') === 'one_drop', `the pass is not a thing for a fight (${m.usableItems().map((i) => i.id)})`);
    check(m.act('lucky', { cmd: 'item', item: 'one_drop' }), 'One Drop is used');
    check(lucky.hp === 1 + Math.floor(lucky.maxHp * 0.33) && phoenix.hp === 1 + Math.floor(phoenix.maxHp * 0.33), `everybody heals a third (${lucky.hp}/${lucky.maxHp})`);
    check(hasStatus(lucky, 'SWEATING') && hasStatus(phoenix, 'SWEATING'), 'and sweats');
    check(m.inventory.find((e) => e.id === 'one_drop').qty === 1 && !m.itemsUsed.includes('one_drop'), 'the bottle is still there');
    const row = m.usableItems().find((i) => i.id === 'one_drop');
    check(row.disabled && row.reason === 'One drop a fight.', `and it is gray for the rest of the fight (${JSON.stringify(row.reason)})`);
    check(items.one_drop.locked && items.recess.locked && items.one_drop.battleOnly && items.recess.mapOnly, 'neither can be sold, and each has its place');
  }
});

process.stdout.write(`${JSON.stringify({ test: 'battle.test', ok: failures === 0, checks: total, failures })}\n`);
process.exit(failures === 0 ? 0 : 1);
