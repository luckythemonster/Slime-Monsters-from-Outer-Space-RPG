#!/usr/bin/env node
// Pure-Node unit + data-contract tests (no Phaser, no browser). Prints one JSON line per group
// and a final summary line; exits non-zero on any failure.
//
//   node tests/data.test.mjs

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { evaluate, evaluateWith, tokenize } from '../src/engine/Conditions.js';
import { Party, levelStats, EQUIP_SLOTS } from '../src/engine/Party.js';
import { Inventory } from '../src/engine/Inventory.js';
import { GameState, SAVE_VERSION, migrateSave } from '../src/engine/GameState.js';
import { CHAPTERS, chapterAhead, nextChapterEntry } from '../src/engine/Chapters.js';
import { COMMANDS, EventRunner, PROMPT_COLS, isExpression, pathTo, resolveValue } from '../src/engine/EventRunner.js';
import { services } from '../src/engine/services.js';
import { PLATE_COLS, plateName, wrapWords } from '../src/ui/theme.js';
import { expandVars } from '../src/engine/TextVars.js';
import { normalizeShop, stockFor, sellPrice, buyPrice } from '../src/engine/Shop.js';
import { firstMark, gearLayers, gearRoot, gearSignature } from '../src/engine/Gear.js';
import { PASSIVES } from '../src/engine/battle/BattleModel.js';
import { STATUS } from '../src/engine/battle/statuses.js';
import { tabsPage } from '../src/engine/Tabs.js';
import * as Pitch from '../src/engine/Networking.js';
import { FX_STEPS, bandActions, followAlias, foeActions, recipeFor, MEETING_STEPS, isTeamMove, RUBBER_SHAPES, toonRecipe } from '../src/engine/battle/fx.js';
import { SFX_NAMES } from '../src/audio/sfx.js';
import { isLocked, wornBeforeVar } from '../src/engine/Party.js';
import { SONGS, ALIASES } from '../src/audio/songs/index.js';
import { mapMusic } from '../src/engine/Audio.js';
import { slideAll, flipped } from '../src/engine/Lean.js';
import { nodeState, buyNode, grid, findNode, practicing } from '../src/engine/Practice.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'src', 'data');
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

const characters = readJson(path.join(DATA, 'characters.json'));
const items = readJson(path.join(DATA, 'items.json'));
const equipment = readJson(path.join(DATA, 'equipment.json'));
const enemies = readJson(path.join(DATA, 'enemies.json'));
const encounters = readJson(path.join(DATA, 'encounters.json'));
const start = readJson(path.join(DATA, 'start.json'));
const tabs = readJson(path.join(DATA, 'tabs.json'));
const manifestPath = path.join(ROOT, 'assets', 'generated', 'manifest.json');
const devManifestPath = path.join(ROOT, 'assets', 'generated', '_dev_manifest.json');
// Same merge as src/engine/Data.js: the art agent's manifest wins; _dev_manifest.json only fills gaps.
const manifest = existsSync(manifestPath)
  ? { ...(existsSync(devManifestPath) ? readJson(devManifestPath) : {}), ...readJson(manifestPath) }
  : null;

const maps = {};
for (const f of readdirSync(path.join(DATA, 'maps')).filter((n) => n.endsWith('.json'))) {
  maps[f.replace(/\.json$/, '')] = readJson(path.join(DATA, 'maps', f));
}
// Speaker registry (DESIGN.md E10/E11): src/data/npcs/*.json, merged like src/engine/Data.js.
const npcs = {};
const npcOwner = {};
const npcDir = path.join(DATA, 'npcs');
const npcDupes = [];
if (existsSync(npcDir)) {
  for (const f of readdirSync(npcDir).filter((n) => n.endsWith('.json'))) {
    const table = readJson(path.join(npcDir, f));
    for (const [id, def] of Object.entries(table || {})) {
      if (npcs[id]) npcDupes.push(`speaker "${id}" in ${f} and ${npcOwner[id]}`);
      npcs[id] = def;
      npcOwner[id] = f;
    }
  }
}
const shops = existsSync(path.join(DATA, 'shops.json')) ? readJson(path.join(DATA, 'shops.json')) : {};

const scripts = {};
const scriptOwner = {};
for (const f of readdirSync(path.join(DATA, 'scripts')).filter((n) => n.endsWith('.json'))) {
  const table = readJson(path.join(DATA, 'scripts', f));
  for (const [id, cmds] of Object.entries(table)) {
    if (scripts[id]) throw new Error(`duplicate script id "${id}" in ${f} and ${scriptOwner[id]}`);
    scripts[id] = cmds;
    scriptOwner[id] = f;
  }
}

let failures = 0;
let total = 0;
function group(name, fn) {
  const errors = [];
  const check = (cond, msg) => { total++; if (!cond) { errors.push(msg); failures++; } };
  try { fn(check); } catch (err) { errors.push(`threw: ${err && err.stack ? err.stack : err}`); failures++; }
  process.stdout.write(`${JSON.stringify({ test: name, ok: errors.length === 0, errors })}\n`);
}

// ---------------------------------------------------------------------------------------------
group('conditions', (check) => {
  const state = new GameState({ characters, items, equipment, start }, null).newGame();
  state.flags.metPhoenix = true;
  state.vars.coffeeCount = 2;
  state.money = 4;
  state.inventory.add('coffee', 2);
  state.inventory.add('pizza_slice', 1); // start.json no longer seeds one
  const cases = [
    ['flags.metPhoenix', true],
    ['!flags.metPhoenix', false],
    ['!flags.unset', true],
    ['flags.unset', false],
    ['vars.coffeeCount == 2', true],
    ['vars.coffeeCount != 2', false],
    ['vars.coffeeCount >= 2 && money < 5', true],
    ['vars.coffeeCount > 2 || money == 4', true],
    ['!(money == 4) || flags.metPhoenix && vars.coffeeCount < 1', false],
    ['1 + 2 - 1 == 2', true],
    ['money + vars.coffeeCount >= 6', true],
    ["party.has('lucky')", true],
    ["party.has('ryan')", false],
    ["!party.has('ryan') && party.size == 1", true],
    ["inventory.count('coffee') >= 2", true],
    ["inventory.has('pizza_slice')", true],
    ["inventory.count('nope') == 0", true],
    ["level('lucky') == 1", true],
    ["level('phoenix') == 0", true],
    ["'a' == 'a' && 'a' != 'b'", true],
    ['-1 < 0', true],
    ['!!flags.metPhoenix', true],
    ['(1 + 1) == 2 && !(2 > 3)', true],
    ['', true],
  ];
  for (const [expr, want] of cases) {
    const got = evaluate(expr, state);
    check(got === want, `evaluate(${JSON.stringify(expr)}) = ${got}, want ${want}`);
  }
  check(evaluateWith('a.b.c', { a: { b: { c: 7 } } }) === 7, 'nested path');
  check(tokenize("x >= 'it\\'s'").length === 3, 'escaped quote tokenizes');
  let threw = false;
  try { evaluate('flags.a &&', state); } catch { threw = true; }
  check(threw, 'syntax error throws');
  threw = false;
  try { evaluate('flags.a $ 1', state); } catch { threw = true; }
  check(threw, 'bad char throws');
});

// ---------------------------------------------------------------------------------------------
group('party', (check) => {
  const party = new Party(characters, equipment);
  const m = party.add('lucky');
  check(party.size === 1 && party.has('lucky'), 'add/has');
  const s1 = party.stats('lucky');
  check(s1.atk === characters.characters.lucky.stats.atk + equipment.beatup_guitar.bonus.atk, `equipment bonus applied: atk ${s1.atk}`);
  check(m.hp === s1.maxHp && m.amp === s1.maxAmp, 'joins at full HP/AMP');
  check(party.addXp('lucky', 5) === null, 'no level-up below threshold');
  const up = party.addXp('lucky', 5); // total 10 → level 2
  check(up && up.from === 1 && up.to === 2, `level up to 2: ${JSON.stringify(up)}`);
  check(party.level('lucky') === 2, 'level() reflects');
  check(party.stats('lucky').hp === s1.hp + characters.characters.lucky.growth.hp, 'hp growth');
  const big = party.addXp('lucky', 75); // total 85 → level 5 (DESIGN.md XP table: 0 10 24 48 85 …)
  check(big && big.to === 5, `multi level-up: ${JSON.stringify(big)}`);
  check(party.xpToNext('lucky') === characters.xpTable[5] - 85, 'xpToNext');
  m.hp = 1;
  party.healAll();
  check(m.hp === party.stats('lucky').maxHp, 'healAll');
  const d = party.heal('lucky', { hp: 999 });
  check(d.hp === 0, 'heal clamps');
  party.add('phoenix');
  check(party.roster.length === 2 && party.remove('phoenix') && party.size === 1 && party.roster.length === 2, 'remove keeps roster');
  check(party.remove('nobody') === false, 'remove unknown');
  const json = party.toJSON();
  const p2 = new Party(characters, equipment);
  p2.fromJSON(json, party.roster);
  check(JSON.stringify(p2.toJSON()) === JSON.stringify(json), 'party round trip');
  let threw = false;
  try { party.add('nobody'); } catch { threw = true; }
  check(threw, 'add unknown throws');
});

// ---------------------------------------------------------------------------------------------
group('inventory', (check) => {
  const inv = new Inventory(items);
  check(inv.count('pizza_slice') === 0 && !inv.has('pizza_slice'), 'empty');
  inv.add('pizza_slice', 2);
  inv.add('pizza_slice');
  check(inv.count('pizza_slice') === 3, 'stacks');
  check(inv.remove('pizza_slice', 5) === false && inv.count('pizza_slice') === 3, 'remove too many fails');
  check(inv.remove('pizza_slice', 3) === true && inv.count('pizza_slice') === 0 && inv.entries.length === 0, 'remove all clears entry');
  let threw = false;
  try { inv.add('nope'); } catch { threw = true; }
  check(threw, 'unknown item throws');
  inv.add('coffee', 1);
  check(inv.list()[0].def.name === 'Coffee', 'list attaches def');
  check(inv.consumables().length === 1, 'consumables');
});

// ---------------------------------------------------------------------------------------------
group('gamestate', (check) => {
  const store = new Map();
  const fakeStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const gs = new GameState({ characters, items, equipment, start }, fakeStorage);
  check(gs.hasSave(1) === false, 'no save initially');
  gs.newGame();
  check(gs.map === start.map && gs.x === start.x && gs.party.has('lucky'), 'newGame seeds from start.json');
  gs.set('flags.metPhoenix', true);
  gs.inc('vars.coffeeCount', 2);
  gs.inc('vars.coffeeCount');
  gs.addMoney(10);
  gs.inventory.add('coffee', 2);
  gs.party.addXp('lucky', 25);
  gs.setPosition('dev_street', 5, 6, 'up');
  gs.tick(1234.5);
  const saved = gs.save(1);
  check(gs.hasSave(1) && store.has('smfos.save.1'), 'save writes smfos.save.1');
  check(saved.version === 2 && Array.isArray(saved.words) && Array.isArray(saved.stickers) && saved.scrap === 0 && saved.party.every((m) => m.chops === 0 && Array.isArray(m.nodes) && m.breath === null && !('accessory' in m.equip)) && saved.map === 'dev_street' && saved.flags.metPhoenix === true && saved.vars.coffeeCount === 3, 'save shape');
  check(Array.isArray(saved.party) && saved.party[0].id === 'lucky' && saved.party[0].level === 3, 'party in save');
  check(Array.isArray(saved.roster) && Array.isArray(saved.inventory) && typeof saved.savedAt === 'string', 'roster/inventory/savedAt');
  const gs2 = new GameState({ characters, items, equipment, start }, fakeStorage);
  check(gs2.load(1) === true, 'load');
  const a = gs.snapshot(); const b = gs2.snapshot();
  check(JSON.stringify(a) === JSON.stringify(b), `round trip snapshot equal\n${JSON.stringify(a)}\n${JSON.stringify(b)}`);
  check(gs2.playtimeMs === 1235 || gs2.playtimeMs === 1234, 'playtime persists (rounded)');
  check(gs2.load(2) === false, 'load empty slot false');
  check(gs.peekSave(1).map === 'dev_street', 'peekSave');
  gs.deleteSave(1);
  check(!gs.hasSave(1), 'deleteSave');
  check(gs.spendMoney(999) === false && gs.spendMoney(4) === true && gs.money === 10, 'spendMoney');
});

// ---------------------------------------------------------------------------------------------
// Gear layers (src/engine/Gear.js): what is equipped is drawn on the sprite.
group('gear', (check) => {
  if (!manifest) return;
  const chars = characters.characters;
  const layers = Object.entries(manifest).filter(([, e]) => e && e.layerOf);
  check(layers.length > 0, 'the manifest has gear layers');
  for (const [key, e] of layers) {
    const base = manifest[e.layerOf];
    const id = key.startsWith(`${e.layerOf}__`) ? key.slice(e.layerOf.length + 2) : null;
    check(!!base && base.type === 'spritesheet' && !base.layerOf, `layer ${key}: base "${e.layerOf}" is a sprite sheet`);
    check(!!id && !!equipment[id], `layer ${key}: named <sheet>__<equipment id>, and "${id}" is in equipment.json`);
    if (base) check(base.frameWidth === e.frameWidth && base.frameHeight === e.frameHeight && base.frames === e.frames, `layer ${key}: same frames as ${e.layerOf}`);
    check(Array.isArray(e.anims) && e.anims.length === 0, `layer ${key}: no animations of its own`);
    const owner = Object.entries(chars).find(([, c]) => c.sprite === e.layerOf || (c.battleSprite || '') === e.layerOf);
    check(!!owner, `layer ${key}: "${e.layerOf}" is a character's map or battle sheet`);
    if (owner && id && equipment[id] && equipment[id].who) check(equipment[id].who.includes(owner[0]), `layer ${key}: ${owner[0]} can equip ${id}`);
  }

  // Drawn into the sheet itself, or too small to draw at this size. Everything else a dressed character can
  // put on needs art: add the layer, or add the piece here and say why.
  const NO_LAYER = {
    beatup_guitar: 'drawn into lucky_battle (the Thrift Telecaster repaints it)',
    trash_bag: 'drawn into phoenix_battle',
    hoodie: 'drawn into phoenix and phoenix_battle',
    earplugs: 'too small to draw',
    band_sticker: 'too small to draw',
    work_gloves: 'too small to draw',
    potato_belt_sticker: 'too small to draw',
    my_other_van_sticker: 'too small to draw',
    sticker_shhhh: 'too small to draw',
    sticker_slime: 'too small to draw',
    sticker_tonnage: 'too small to draw',
    sticker_greats: 'too small to draw',
    sticker_lot_c: 'too small to draw',
    sticker_vfw: 'too small to draw',
    sticker_nobody_driving: 'too small to draw',
    sticker_found: 'too small to draw',
    sticker_end_of_line: 'too small to draw',
    sticker_adapt: 'too small to draw',
    sticker_all: 'too small to draw',
    sticker_as_is: 'too small to draw',
  };
  // Lucky and Phoenix show everything they put on. Diego shows only the costume the story locks on him
  // (the gala turtleneck); a piece he picks himself is not drawn on him, as with Warner, Brian and Sticky.
  // Sticky shows only what is lent to him out of the glass (`loan`, Chapter 9), which is worn in one fight and never on the map.
  const COSTUME_ONLY = ['diego', 'sticky'];
  const dressedAll = Object.entries(chars).filter(([, c]) => layers.some(([, e]) => e.layerOf === c.battleSprite));
  check(dressedAll.map(([id]) => id).sort().join(',') === 'diego,lucky,phoenix,sticky', `gear is drawn for Lucky, Phoenix, Diego and Sticky (got ${dressedAll.map(([id]) => id)})`);
  for (const cid of COSTUME_ONLY) {
    const c = chars[cid];
    for (const [key, e] of layers.filter(([, e]) => e.layerOf === c.sprite || e.layerOf === c.battleSprite)) {
      const id = key.slice(e.layerOf.length + 2);
      check(!!equipment[id] && (equipment[id].locked === true || equipment[id].loan === true), `${cid}'s layer ${key} is a locked costume piece`);
    }
    check(gearLayers(manifest, c.battleSprite, c.equip).length === 0 && gearLayers(manifest, c.sprite, c.equip).length === 0, `${cid}'s starting gear needs no layer`);
  }
  const dressed = dressedAll.filter(([id]) => !COSTUME_ONLY.includes(id));
  for (const [cid, c] of dressed) {
    for (const [id, eq] of Object.entries(equipment)) {
      if (eq.locked || (eq.who && !eq.who.includes(cid)) || NO_LAYER[id]) continue;
      // A mark up is drawn as the first mark until it has a drawing of its own.
      const drawn = (sheet) => !!manifest[`${sheet}__${id}`] || !!manifest[`${sheet}__${firstMark(id)}`];
      check(drawn(c.battleSprite), `${cid} can equip ${id}: battle layer ${c.battleSprite}__${id}`);
      if (eq.slot === 'wear' && !eq.loan) check(drawn(c.sprite), `${cid} can wear ${id}: map layer ${c.sprite}__${id}`);
    }
    // What a character joins in is what the plain sheets already show.
    check(gearLayers(manifest, c.battleSprite, c.equip).length === 0 && gearLayers(manifest, c.sprite, c.equip).length === 0, `${cid}'s starting gear needs no layer`);
  }
  for (const id of Object.keys(NO_LAYER)) check(!!equipment[id], `NO_LAYER entry "${id}" is still in equipment.json`);

  check(gearRoot(manifest, 'lucky_rage') === 'lucky' && gearRoot(manifest, 'lucky') === 'lucky', 'a mood variant wears its base sheet\'s gear');
  check(JSON.stringify(gearLayers(manifest, 'lucky_rage', { wear: 'slime_sunglasses' })) === '["lucky__slime_sunglasses"]', 'lucky_rage + sunglasses → lucky__slime_sunglasses');
  check(gearRoot(manifest, 'phoenix_cyan') === 'phoenix' && gearRoot(manifest, 'phoenix_cyan_battle') === 'phoenix_battle', 'a sheet that says `wears` wears that sheet\'s gear');
  check(JSON.stringify(gearLayers(manifest, 'phoenix_battle', { instrument: 'pbass_copy', rig: 'fried_pedalboard', wear: 'denim_vest', sticker: 'band_sticker' }))
    === '["phoenix_battle__denim_vest","phoenix_battle__fried_pedalboard","phoenix_battle__pbass_copy"]', 'draw order: wear, rig, instrument');
  check(gearLayers(manifest, 'lucky', { instrument: 'thrift_telecaster' }).length === 0, 'no guitar on the map sprite');
  check(gearLayers(manifest, 'brian_battle', { wear: 'denim_vest', rig: 'fried_pedalboard' }).length === 0 && gearLayers(manifest, 'lucky_ball', { wear: 'slime_sunglasses' }).length === 0, 'sheets with no gear art are left alone');
  check(gearLayers(manifest, 'no_such_sheet', { wear: 'denim_vest' }).length === 0 && gearLayers(manifest, 'lucky', null).length === 0, 'unknown sheet / no equip → no layers');
  const party = new Party(characters, equipment);
  party.add('lucky');
  const before = gearSignature(party);
  party.equip('lucky', 'slime_sunglasses');
  const worn = gearSignature(party);
  party.add('phoenix');
  check(before !== worn && worn !== gearSignature(party), 'the gear signature changes with an equip and with the party');
});

group('manifest', (check) => {
  check(manifest !== null, `manifest missing at ${manifestPath} (run python3 tools/gen_assets.py)`);
  if (!manifest) return;
  for (const [id, c] of Object.entries(characters.characters)) {
    check(!!manifest[c.sprite] && manifest[c.sprite].type === 'spritesheet', `character ${id} sprite "${c.sprite}" in manifest`);
    const anims = (manifest[c.sprite] && manifest[c.sprite].anims || []).map((a) => a.key.replace(new RegExp(`^${c.sprite}_`), ''));
    for (const need of ['walk_down', 'walk_up', 'walk_left', 'idle_down']) {
      check(anims.includes(need), `sheet ${c.sprite} has anim ${need}`);
    }
  }
});

// ---------------------------------------------------------------------------------------------
group('maps', (check) => {
  check(!!maps[start.map], `start map "${start.map}" exists`);
  // Words stay where they land (docs/STORY_BIBLE.md "The whole game"): a map's `words` are drawn from word sheets that
  // exist, on tiles the map has, and every Disc 1 boss that ends on a sound effect has left it on its map.
  for (const [id, m] of Object.entries(maps)) {
    for (const w of m.words || []) {
      const ok = typeof w.word === 'string' && existsSync(path.join(ROOT, 'tools', 'sprites', `word_${w.word}.txt`))
        && Number.isInteger(w.x) && Number.isInteger(w.y) && w.y >= 1 && w.y <= m.layers.ground.length && w.x >= 0 && w.x < m.layers.ground[0].length;
      check(ok, `${id}: the word ${w.word} at (${w.x},${w.y}) has a sheet and a tile`);
    }
  }
  const LANDED = { palmers_rubble: ['doom', 'crack', 'thud'], ch02_barn_breach: ['smash'], ch03_ya: ['whack'], ch03_dining_hall: ['krrr_crack'], ch04_side_stage: ['bzzzzt'], ch04_main_stage: ['bzzzzt'], ch05_apartment: ['krrrraaannnggggg'], ch06_apartment: ['krrrraaannnggggg'] };
  for (const [id, want] of Object.entries(LANDED)) {
    const have = (maps[id].words || []).map((w) => w.word);
    check(want.every((w) => have.includes(w)), `${id}: ${want.join(', ').toUpperCase()} stayed where it landed`);
  }
  // The zine (src/data/zine.json, src/engine/Zine.js): every review is of an enemy the game has, every show is an
  // encounter with all three grades written, and no issue reviews a dev-room enemy or the same act twice.
  const zine = readJson(path.join(DATA, 'zine.json'));
  check(zine.masthead === 'Δ TRANSMISSION', `zine.json: the masthead is Δ TRANSMISSION (${zine.masthead})`);
  const reviewed = new Set();
  for (const issue of zine.issues || []) {
    check(Number.isInteger(issue.n) && Number.isInteger(issue.chapter) && issue.chapter >= 1 && issue.chapter <= 12, `zine issue ${issue.n}: a number and a chapter`);
    for (const [id, text] of Object.entries(issue.reviews || {})) {
      check(!!enemies[id] && !id.startsWith('dev_') && !reviewed.has(id) && typeof text === 'string' && text.length > 0 && !text.includes('—'), `zine issue ${issue.n}: the review of ${id}`);
      reviewed.add(id);
    }
    for (const s of issue.shows || []) {
      check(!!encounters[s.encounter] && !!s.name && ['great', 'fine', 'rough'].every((g) => typeof s[g] === 'string' && s[g].length > 0), `zine issue ${issue.n}: the show review of ${s.encounter}`);
    }
    for (const l of issue.letters || []) check(typeof l.text === 'string' && typeof l.from === 'string', `zine issue ${issue.n}: a letter and who signed it`);
  }
  const acts = Object.keys(enemies).filter((id) => !id.startsWith('dev_'));
  check(acts.every((id) => reviewed.has(id)), `the zine reviews every act the game has (${acts.filter((id) => !reviewed.has(id)).join()})`);
  check((zine.issues || []).map((i) => i.chapter).join() === '1,2,3,4,5,6,7,8,9', 'an issue for each chapter that is built');
  const letters = (zine.issues || []).map((i) => (i.letters || []).length).join();
  check(letters === '0,1,1,1,1,1,1,1,1' && zine.issues.every((i) => (i.letters || []).every((l) => l.from === 'A CONCERNED REGULAR GUY' && !/\bjar\b|\bbrain\b/i.test(l.text))), `a letter in every issue after the first, signed A CONCERNED REGULAR GUY, and it never says what he is (${letters})`);
  check(zine.issues.every((i) => Object.values(i.reviews).concat((i.shows || []).flatMap((x) => [x.great, x.fine, x.rough])).every((t) => !/\bjar\b/i.test(t))), 'no review says it either');
  // Covers (docs/PROGRESSION.md "Covers"): one a chapter, from a fight that exists, played by somebody in the band. None from Dad, Kurt or Pete.
  const covers = Object.entries(readJson(path.join(DATA, 'riffs.json'))).filter(([, r]) => r.cover);
  check(covers.length === 6 && new Set(covers.map(([, r]) => r.cover.chapter)).size === 6, `six covers, one a chapter (${covers.map(([id]) => id).join()})`);
  for (const [id, r] of covers) {
    const from = encounters[r.cover.from];
    check(!!from && r.kind === 'riff' && !r.level && !r.node && ['lucky', 'phoenix', 'diego', 'sticky'].includes(r.who) && /^Cover\. /.test(r.desc || ''), `cover ${id}: from a real fight, in no tree, and it says it is a cover`);
    check(!!from && !from.enemies.some((e) => ['kurt', 'pete', 'dad', 'alibi_boss'].includes(e)), `cover ${id}: not from Dad, Kurt, Pete or Alibi`);
  }
  // The Mikes (STORY_BIBLE.md "The whole game", decision 42): Mikes I to IV are in Chapters 1 to 4, each counted once.
  // Mike IX is named and never drawn: nothing in the art or the speaker table is his.
  const allScripts = JSON.stringify(scripts);
  ['I', 'II', 'III', 'IV'].forEach((roman, i) => {
    const n = i + 1;
    const id = `mike_${roman.toLowerCase()}`; // a speaker id is letters and underscores (the twins' sweeps read it)
    const sp = npcs[id];
    check(!!sp && sp.name === `Mike ${roman}` && !sp.portrait, `Mike ${roman} is a speaker with no portrait`);
    const said = Object.values(scripts).filter((cmds) => JSON.stringify(cmds).includes(`"who":"${id}"`));
    check(said.length === 1 && JSON.stringify(said[0]).includes(`"set":{"flags.mike${n}":true}`) && JSON.stringify(said[0]).includes('"inc":{"vars.mikes":1}'), `Mike ${roman} speaks in one script, and it counts him once`);
  });
  check(!/mike_?(9|ix)/i.test(Object.keys(manifest).join(' ')) && !/Eyehategod/i.test(allScripts), 'Mike IX has no sheet, and Disc 1 does not say his band');

  // Spot the cop (STORY_BIBLE.md "The whole game"): one in every shipped chapter, counted once, in one place.
  for (let n = 1; n <= 8; n++) {
    const at = Object.entries(scripts).filter(([, cmds]) => JSON.stringify(cmds).includes(`"flags.cop${n}":true`));
    const body = at.length === 1 ? JSON.stringify(at[0][1]) : '';
    check(at.length === 1 && body.split(`"flags.cop${n}":true`).length === 2 && body.includes(`{"if":"!flags.cop${n}","then":[{"set":{"flags.cop${n}":true}},{"inc":{"vars.stats.copsSpotted":1}},{"toast":`), `cops: Chapter ${n} has one cop, counted once`);
  }
  check((allScripts.match(/"vars\.stats\.copsSpotted":1/g) || []).length === 9, 'cops: nine counts so far');

  // Crate digging (STORY_BIBLE.md "The whole game"): a bin in every shipped chapter, one record in it worth having,
  // every cover drawn, and Lucky's seven records under the names Lucky gave them.
  {
    const sl = JSON.parse(readFileSync(path.join(ROOT, 'src', 'data', 'setlist.json'), 'utf8'));
    const FX = ['toon', 'first', 'last', 'dealtPct', 'takenPct', 'amp'];
    check(Object.values(sl.songs).map((s) => s.title).sort().join('|') === ["Inflation", "Monsters", "Red Star Vanguard", "Spud Nothin'", "The Eclipse of Liberation", "Vermis Aeternus"].join('|'), 'setlist: the songs are six of Lucky\'s seven titles, and They Came from the Sky! waits for Chapter 12');
    for (const [id, s] of Object.entries(sl.songs)) check(s.short && s.short.length <= 9 && s.tag && s.tag.length <= 72 && s.does && s.does.length <= 36 && s.line && s.line.length <= 60 && Object.keys(s.effect || {}).length > 0 && Object.keys(s.effect).every((k) => FX.includes(k)), `setlist: ${id} has a tag and a line that fit, and does something to its round`);
    const allScripts = JSON.stringify(Object.fromEntries(readdirSync(path.join(ROOT, 'src', 'data', 'scripts')).map((f) => [f, JSON.parse(readFileSync(path.join(ROOT, 'src', 'data', 'scripts', f), 'utf8'))])));
    for (const [gig, g] of Object.entries(sl.gigs)) {
      check(!!encounters[gig] && g.songs.every((id) => sl.songs[id]) && g.count >= 3 && g.count <= 4 && g.count <= g.songs.length && (!g.opener || g.songs.includes(g.opener)), `setlist: ${gig} is a fight, with three or four of the band's songs on its plate`);
      check(allScripts.includes(`{"setlist":"${gig}"},{"battle":"${gig}"`) || allScripts.includes(`{"setlist":"${gig}"},{"say"`), `setlist: a script hands the plate over before ${gig}`);
    }
    check(sl.gigs.ch02_monsters.opener === 'monsters', 'setlist: Monsters opens the Barn');
  }
  const longboxData = JSON.parse(readFileSync(path.join(ROOT, 'src', 'data', 'longbox.json'), 'utf8'));
  check(longboxData.issues.map((i) => i.issue).join() === '1,2,3,4,5,6,7,8,9' && longboxData.issues.every((i) => i.chapter === i.issue), 'longbox: an issue for each of Chapters 1 to 9');
  for (const i of longboxData.issues) {
    const m = manifest[i.cover];
    check(!!m && m.frameWidth === 128 && m.frameHeight === 192 && i.title.length <= 40, `longbox: issue ${i.issue} has a drawn cover, 128 by 192, and a title that fits`);
    // Lucky has three eyes on every cover. The band on a cover are the game's own sprites, so the generator must stand Lucky on it.
    const art = readFileSync(path.join(ROOT, 'tools', 'sprites', `${i.cover}.txt`), 'utf8');
    const colors = (art.match(/^ {2}\S = #[0-9a-f]{6}/gm) || []).map((l) => l.slice(-7));
    check(colors.length <= 16 && colors.includes('#ff5fd2') && colors.includes('#39ff8a') && colors.includes('#f8f8f8'), `longbox: issue ${i.issue} is sixteen colors or fewer, with Lucky's pink, green and eye white among them`);
  }
  const crateData = JSON.parse(readFileSync(path.join(ROOT, 'src', 'data', 'crates.json'), 'utf8'));
  const coverNames = (manifest.records && manifest.records.names) || [];
  check(Object.values(crateData.bins).map((b) => b.chapter).sort().join() === '1,2,3,4,5,6,7,8,9', 'crates: a bin for each of Chapters 1 to 9');
  check(!!items[crateData.tape.item], 'crates: the tape a keeper is worth is an item');
  const allRecords = Object.values(crateData.bins).flatMap((b) => b.records);
  check(new Set(allRecords.map((r) => r.id)).size === allRecords.length, 'crates: no record is in two bins');
  for (const [id, bin] of Object.entries(crateData.bins)) {
    check(bin.records.length >= 3 && bin.records.filter((r) => r.keeper).length === 1, `crates: ${id} has three records or more, and one worth having`);
    for (const r of bin.records) check(coverNames.includes(r.cover) && r.title.length <= 80 && r.note.length <= 110, `crates: ${id}/${r.id} has a drawn cover and text that fits`);
    const at = Object.entries(scripts).filter(([, cmds]) => JSON.stringify(cmds).includes(`{"crate":"${id}"}`));
    check(at.length === 1, `crates: ${id} is in one place`);
  }
  for (const t of ['GUY PUNCHES MIRROR', 'BALLADS ABOUT LOVING', "LIEUTENANT PAPRIKA'S OVERSTIMULATED COKE HEAD BAND", "NEVER MIND THE SEX PISTOLS, HERE'S A MIXTAPE I STOLE FROM A TEENAGER", 'THE SCHWAG', 'STINKTON', 'WORM HEAD']) {
    check(allRecords.filter((r) => r.title === t && !r.by && !r.keeper).length === 1, `crates: Lucky's record is in a bin, as Lucky named it: ${t}`);
  }

  // The lyric sheet (STORY_BIBLE.md "The whole game"): each chapter that has lines has one quiet moment, in one script.
  const lyricDefs = JSON.parse(readFileSync(path.join(ROOT, 'src', 'data', 'lyrics.json'), 'utf8')).chapters;
  for (const c of lyricDefs) {
    const at = Object.entries(scripts).filter(([, cmds]) => JSON.stringify(cmds).includes(`{"lyric":${c.chapter}}`));
    check(at.length === 1 && JSON.stringify(at[0][1]).split(`{"lyric":${c.chapter}}`).length === 2, `lyrics: Chapter ${c.chapter} has one quiet moment`);
  }
  check(!(allScripts.match(/"lyric":\s*(\d+)/g) || []).some((m) => !lyricDefs.some((c) => c.chapter === Number(m.replace(/\D/g, '')))), 'lyrics: no quiet moment for a chapter without lines');

  // The band photo (STORY_BIBLE.md "The whole game"): one at the end of every shipped chapter, taken before its last save.
  const photoDefs = JSON.parse(readFileSync(path.join(ROOT, 'src', 'data', 'photos.json'), 'utf8')).photos;
  check(photoDefs.map((p) => p.chapter).join() === '1,2,3,4,5,6,7,8,9', 'a photo for each of Chapters 1 to 9');
  for (const p of photoDefs) {
    for (const w of p.who) {
      const c = characters.characters[w.id];
      check(!!c && !!manifest[w.sheet || c.sprite], `photo ${p.chapter}: ${w.id} is somebody, with a sheet`);
    }
    check(!/jar|brain/i.test(p.caption), `photo ${p.chapter}: the caption says nothing about a jar`);
    const taken = Object.entries(scripts).filter(([, cmds]) => JSON.stringify(cmds).includes(`{"photo":${p.chapter}}`));
    const flat = taken.length === 1 ? taken[0][1] : [];
    const at = flat.findIndex((c) => c.photo === p.chapter);
    // Chapters 7 to 9 have a short scene between the photo and the save (the stinger); nothing is saved in between.
    const kept = flat.findIndex((c, i) => i > at && c.save);
    check(taken.length === 1 && at >= 0 && ([7, 8, 9].includes(p.chapter) ? kept > at : kept === at + 1) && flat[kept + 1] && flat[kept + 1].nextChapter, `photo ${p.chapter}: taken once, right before the chapter's last save`);
  }

  // The merch table (STORY_BIBLE.md "The whole game"): three designs, and somebody in a later crowd wears each one.
  const tableScript = JSON.stringify((scripts.ch04_band_table || []));
  const designs = [...tableScript.matchAll(/"vars\.merch\.ch4":"(\w+)"/g)].map((m) => m[1]);
  check(designs.length === 3 && new Set(designs).size === 3, `the Chapter 4 table offers three designs (${designs.join()})`);
  for (const d of designs) {
    const worn = (maps.ch04_lot.entities || []).filter((e) => e.condition === `vars.merch.ch4 == '${d}'`);
    check(worn.length >= 2 && worn.every((e) => e.sprite === `lot_band_${d}` && manifest[e.sprite]), `two people in Lot C wear the ${d} shirt, and the sheet exists`);
  }
  check((maps.ch04_lot.entities || []).filter((e) => e.condition === '!vars.merch.ch4').length === 2, 'and they wear their own until there is one to buy');
  // Van talk (STORY_BIBLE.md "The whole game"): two people, said once, and nobody talks to Bajonka.
  const talks = Object.values(maps).flatMap((m) => (m.chatter || []).filter((c) => c.once).map((c) => ({ map: m.id, ...c })));
  check(talks.length >= 4 && new Set(talks.map((t) => t.once)).size === talks.length && talks.every((t) => /^flags\.vanTalk_\w+$/.test(t.once)), `every van talk has a flag of its own (${talks.map((t) => t.once).join()})`);
  for (const t of talks) {
    const who = new Set(t.lines.map((l) => l.who));
    check(who.size === 2 && !who.has('bajonka') && !who.has('narrator') && !t.lines.some((l) => /bajonka|jonka|\u2014/i.test(l.text)), `${t.once}: two people talk, and nobody talks to Bajonka`);
    check(t.lines.filter((l) => l.who === 'phoenix').every((l) => l.text.startsWith('My brain thinks')), `${t.once}: Phoenix's brain does the thinking`);
  }
  // The route goes around (docs/STORY_BIBLE.md "The whole game"): on every road, the exits for Omaha and Chicago are closed.
  for (const road of ['ch02_lanes']) {
    const m = maps[road];
    const closed = Object.entries(m.legend).filter(([, t]) => /^sign_closed_/.test(t)).map(([ch]) => ch);
    const boards = m.layers.deco.join('').split('').filter((ch) => closed.includes(ch)).length;
    for (const city of ['OMAHA', 'CHICAGO']) {
      const sign = m.entities.find((e) => e.id === `sign_${city.toLowerCase()}`);
      const line = sign && scripts[sign.script] ? scripts[sign.script].map((c) => c.say || '').join(' ') : '';
      check(!!sign && line.includes(city) && /CLOSED/.test(line), `${road}: the exit for ${city} is signed, and it is closed`);
      check(!!sign && closed.includes(m.layers.deco[sign.y][sign.x]), `${road}: the ${city} sign has the red board on it`);
    }
    check(boards === 4, `${road}: two closed signs, two tiles each (${boards})`);
  }
  const VALID_TYPES = ['npc', 'object', 'exit', 'trigger', 'enemy', 'save'];
  for (const [id, m] of Object.entries(maps)) {
    check(m.id === id, `map ${id}: id matches filename`);
    const ground = m.layers && m.layers.ground;
    check(Array.isArray(ground) && ground.length > 0, `map ${id}: ground layer`);
    if (!ground) continue;
    const h = ground.length; const w = ground[0].length;
    const tileset = manifest ? manifest[m.tileset] : null;
    if (manifest) check(!!tileset && tileset.type === 'tileset', `map ${id}: tileset "${m.tileset}" in manifest`);
    for (const [ch, name] of Object.entries(m.legend)) {
      check(ch.length === 1 && ch !== ' ', `map ${id}: legend key "${ch}" is one non-space char`);
      if (tileset) check(!!tileset.tiles[name], `map ${id}: legend "${ch}" → tile "${name}" exists in tileset ${m.tileset}`);
    }
    for (const [layerName, rows] of Object.entries(m.layers)) {
      check(['ground', 'deco', 'flat', 'over'].includes(layerName), `map ${id}: layer "${layerName}" known`);
      check(rows.length === h, `map ${id}: layer ${layerName} has ${h} rows`);
      rows.forEach((row, y) => {
        check(row.length === w, `map ${id}: layer ${layerName} row ${y} width ${row.length} != ${w}`);
        for (const ch of row) check(ch === ' ' || !!m.legend[ch], `map ${id}: layer ${layerName} row ${y} char "${ch}" not in legend`);
      });
    }
    check(m.spawn && m.spawn.x >= 0 && m.spawn.x < w && m.spawn.y >= 0 && m.spawn.y < h, `map ${id}: spawn in bounds`);
    for (const hook of ['onEnter', 'onFirstEnter']) {
      if (!m[hook]) continue;
      const entries = Array.isArray(m[hook]) ? m[hook] : [m[hook]];
      for (const en of entries) {
        const sid = typeof en === 'string' ? en : en && en.script;
        check(!!scripts[sid], `map ${id}: ${hook} script "${sid}" exists`);
        if (en && typeof en === 'object' && en.condition) { try { tokenize(en.condition); } catch (err) { check(false, `map ${id}: ${hook} condition parse: ${err.message}`); } }
      }
    }
    // `variants`: the same room on another day. A legend character draws something else, or nothing.
    for (const [i, v] of (m.variants || []).entries()) {
      try { tokenize(v.if); } catch (err) { check(false, `map ${id}: variants[${i}].if: ${err.message}`); }
      for (const [ch, name] of Object.entries(v.legend || {})) {
        check(!!m.legend[ch], `map ${id}: variants[${i}] changes "${ch}", which is in the legend`);
        if (name !== null && tileset) check(!!tileset.tiles[name], `map ${id}: variants[${i}] "${ch}" → tile "${name}" exists`);
      }
    }
    if (m.slow) { try { tokenize(m.slow); } catch (err) { check(false, `map ${id}: slow: ${err.message}`); } }
    for (const o of m.overlay ? [].concat(m.overlay) : []) {
      check(typeof o.color === 'string' && /^#?[0-9a-f]{6}$/i.test(o.color), `map ${id}: overlay color "${o.color}"`);
      if (o.alpha !== undefined) check(o.alpha >= 0 && o.alpha <= 1, `map ${id}: overlay alpha in 0..1`);
      check(o.keep === undefined || o.keep === 'player', `map ${id}: overlay keep is "player"`);
      if (o.condition) { try { tokenize(o.condition); } catch (err) { check(false, `map ${id}: overlay condition parse: ${err.message}`); } }
    }
    for (const l of m.lights || []) {
      check(Number.isInteger(l.x) && Number.isInteger(l.y) && l.x >= 0 && l.x < w && l.y >= 0 && l.y < h, `map ${id}: light at ${l.x},${l.y} in bounds`);
      if (l.condition) { try { tokenize(l.condition); } catch (err) { check(false, `map ${id}: light condition parse: ${err.message}`); } }
    }
    if (m.followers !== undefined) check(typeof m.followers === 'boolean', `map ${id}: followers is a boolean`);
    if (m.winSting !== undefined) check(m.winSting === 'quiet', `map ${id}: winSting "${m.winSting}" is quiet`);
    // The room's word (src/engine/Noise.js): a map that listens. It is drawn at the top left, 8 px a letter, and the
    // deadline tag sits at the top right: fourteen letters is what fits beside a clock.
    if (m.noise !== undefined) {
      const n = m.noise || {};
      check(typeof n.word === 'string' && n.word.length >= 2 && n.word.length <= 14, `map ${id}: noise.word is 2 to 14 letters ("${n.word}")`);
      if (n.decay !== undefined) check(Number.isInteger(n.decay) && n.decay >= 0, `map ${id}: noise.decay is a number of letters`);
      if (n.counter !== undefined) check(/^[A-Za-z0-9_]+$/.test(n.counter), `map ${id}: noise.counter names a var`);
      if (n.thin !== undefined) check(Number.isInteger(n.thin) && n.thin >= 1, `map ${id}: noise.thin is a number of letters`);
      if (n.onShush !== undefined) check(!!scripts[n.onShush], `map ${id}: noise.onShush script "${n.onShush}" exists`);
      if (n.creak !== undefined) check(Array.isArray(n.creak), `map ${id}: noise.creak is a list of tile names`);
      if (Array.isArray(n.creak) && tileset) for (const name of n.creak) check(!!tileset.tiles[name], `map ${id}: noise.creak tile "${name}" exists in tileset ${m.tileset}`);
      if (n.hold !== undefined) check(!!n.hold && Number.isInteger(n.hold.at) && n.hold.at >= 0 && n.hold.at <= String(n.word || '').length, `map ${id}: noise.hold.at is a number of letters`);
      for (const cond of [n.condition, n.hold && n.hold.condition]) if (cond) { try { tokenize(cond); } catch (err) { check(false, `map ${id}: noise condition parse: ${err.message}`); } }
    }
    const ids = new Set();
    for (const e of m.entities || []) {
      check(!ids.has(e.id), `map ${id}: duplicate entity id ${e.id}`); ids.add(e.id);
      check(VALID_TYPES.includes(e.type), `map ${id}/${e.id}: type "${e.type}"`);
      check(e.x >= 0 && e.x < w && e.y >= 0 && e.y < h, `map ${id}/${e.id}: in bounds`);
      if (e.script) check(!!scripts[e.script], `map ${id}/${e.id}: script "${e.script}" exists`);
      if (e.onDefeat) check(!!scripts[e.onDefeat], `map ${id}/${e.id}: onDefeat script exists`);
      if (e.sprite && manifest) check(!!manifest[e.sprite], `map ${id}/${e.id}: sprite "${e.sprite}" in manifest`);
      if (['npc', 'enemy', 'save'].includes(e.type)) check(!!e.sprite, `map ${id}/${e.id}: ${e.type} needs a sprite`);
      if (e.type === 'exit') {
        check(e.to && !!maps[e.to.map], `map ${id}/${e.id}: exit target map "${e.to && e.to.map}" exists`);
        const t = e.to && maps[e.to.map];
        if (t) check(e.to.x >= 0 && e.to.x < t.layers.ground[0].length && e.to.y >= 0 && e.to.y < t.layers.ground.length, `map ${id}/${e.id}: exit target in bounds`);
      }
      if (e.type === 'trigger') check(!!e.script, `map ${id}/${e.id}: trigger needs script`);
      if (e.type === 'enemy') check(!!encounters[e.encounter], `map ${id}/${e.id}: encounter "${e.encounter}" exists`);
      if (e.behavior) check(['idle', 'wander', 'patrol', 'chase', 'static', 'pace', 'heel'].includes(e.behavior), `map ${id}/${e.id}: behavior "${e.behavior}"`);
      if (e.behavior === 'patrol') check(typeof e.path === 'string' && /^[UDLR.]+$/.test(e.path), `map ${id}/${e.id}: patrol path`);
      if (e.w !== undefined) check(Number.isInteger(e.w) && e.w >= 1 && e.x + e.w <= w, `map ${id}/${e.id}: w ${e.w} fits the map`);
      if (e.footprint !== undefined) check(Array.isArray(e.footprint) && e.footprint.length === 2 && e.footprint.every((n) => Number.isInteger(n) && n >= 1), `map ${id}/${e.id}: footprint [w,h]`);
      if (e.type === 'save' && e.prompt !== undefined) check(typeof e.prompt === 'string', `map ${id}/${e.id}: save prompt is a string`);
      // A loud thing (the Squeaky Cart) and a creaky board light letters, so the map has to be listening.
      if (e.noise !== undefined) {
        const n = e.noise || {};
        check(typeof e.noise === 'object' && (n.radius === undefined || (Number.isInteger(n.radius) && n.radius >= 1)) && (n.every === undefined || (Number.isFinite(n.every) && n.every >= 200)), `map ${id}/${e.id}: noise { radius, every }`);
        check(!!m.noise, `map ${id}/${e.id}: a loud thing needs a map with a noise record`);
      }
      if (e.creak !== undefined) check(e.creak === true && !!m.noise, `map ${id}/${e.id}: creak is true, on a map with a noise record`);
      if (e.condition) {
        try { tokenize(e.condition); } catch (err) { check(false, `map ${id}/${e.id}: condition parse: ${err.message}`); }
      }
      if (e.marker !== undefined) {
        check(e.type === 'object' && !!e.script, `map ${id}/${e.id}: a marker stands over an object with a script`);
        try { tokenize(e.marker); } catch (err) { check(false, `map ${id}/${e.id}: marker parse: ${err.message}`); }
      }
    }
  }
});

// ---------------------------------------------------------------------------------------------
group('riffs', (check) => {
  // The pause menu's RIFFS screen and the battle RIFF list both resolve characters.json riff ids through riffs.json.
  const riffs = readJson(path.join(DATA, 'riffs.json'));
  for (const [id, c] of Object.entries(characters.characters)) {
    for (const rid of c.riffs || []) check(!!riffs[rid] && typeof riffs[rid].name === 'string', `character ${id}: riff "${rid}" has a riffs.json entry with a name`);
  }
});

// ---------------------------------------------------------------------------------------------
// The battle screen's two text boxes (src/ui/BattleHUD.js MSG_COLS, src/scenes/BattleScene.js setBubble).
const STRIP_COLS = 29;
const BUBBLE_COLS = 26;
group('encounters', (check) => {
  /** Whether an enemy is fought in an encounter that has a script (a scripted TALK handle needs one to answer it). */
  const enc_scripted = (enemyId) => Object.values(encounters).some((enc) => (enc.enemies || []).includes(enemyId) && typeof enc.script === 'string');
  for (const [id, enc] of Object.entries(encounters)) {
    check(Array.isArray(enc.enemies) && enc.enemies.length > 0, `encounter ${id}: enemies`);
    for (const e of enc.enemies || []) check(!!enemies[e], `encounter ${id}: enemy "${e}" exists`);
    // docs/chapters/CH03_DESIGN.md "Battle additions": the word's opening count, who is on stage, who BAJONKA skips.
    if (enc.noiseStart !== undefined) check(Number.isInteger(enc.noiseStart) && enc.noiseStart >= 0 && enc.noiseStart <= 9, `encounter ${id}: noiseStart is 0 to 9 letters`);
    if (enc.noise !== undefined) check(enc.noise === 'stage', `encounter ${id}: noise "${enc.noise}" is stage`);
    if (enc.bajonka !== undefined) check(enc.bajonka === false, `encounter ${id}: bajonka is false, or it is not written`);
    if (enc.only !== undefined) check(Array.isArray(enc.only) && enc.only.length > 0 && enc.only.every((c) => !!characters.characters[c]), `encounter ${id}: only names band members`);
    if (enc.allyTargets !== undefined) check(Array.isArray(enc.allyTargets) && enc.allyTargets.every((e) => (enc.enemies || []).includes(e)), `encounter ${id}: allyTargets are enemies in this fight`);
  }
  for (const [id, e] of Object.entries(enemies)) {
    check(e.stats && e.stats.hp > 0, `enemy ${id}: stats.hp`);
    for (const d of e.drops || []) check(!!items[d.item], `enemy ${id}: drop item "${d.item}" exists`);
    // What BAJONKA finds: the question it asks (false: it has no voice), and the lines for a stack and a serve.
    if (e.dog !== undefined) check(e.dog === false || (typeof e.dog === 'string' && wrapWords(e.dog, BUBBLE_COLS).length <= 3), `enemy ${id}: dog is false or a question that fits its bubble`);
    for (const f of ['served', 'stacked']) if (e[f] !== undefined) check(typeof e[f] === 'string' && wrapWords(e[f].replace('{name}', e.name), STRIP_COLS).length <= 3, `enemy ${id}: ${f} fits the message strip`);
    if (e.bar !== undefined) check(!!e.bar && typeof e.bar.id === 'string' && e.bar.id.length <= 11 && Number.isFinite(e.bar.start) && e.bar.max > 0 && e.bar.start <= e.bar.max, `enemy ${id}: bar { id, start, max }`);
    // TALK: every state has a line over its head and a short list of handles, and exactly one handle fits.
    if (e.talk !== undefined) {
      const t = e.talk || {};
      check(['grew', 'person', 'mood'].includes(t.tag || 'grew'), `enemy ${id}: talk.tag "${t.tag}" is grew, person or mood`);
      check(Array.isArray(t.states) && t.states.length > 0, `enemy ${id}: talk.states`);
      if (t.bar !== undefined) check(typeof t.bar === 'string' && t.bar.length <= 11 && t.start > 0 && t.max >= t.start, `enemy ${id}: talk bar { bar, start, max }`);
      else check(!!e.bar, `enemy ${id}: TALK needs a bar to move (talk.bar or the enemy's own bar)`);
      if (t.leave !== undefined) check(typeof t.leave === 'string' && wrapWords(t.leave, STRIP_COLS).length <= 3, `enemy ${id}: talk.leave fits the message strip`);
      const lines = (h) => typeof h.label === 'string' && h.label.length <= 14 && typeof h.line === 'string' && wrapWords(h.line, STRIP_COLS).length <= 3;
      if (t.finish !== undefined) check(!!t.finish && typeof t.finish.id === 'string' && Number.isFinite(t.finish.at) && lines(t.finish), `enemy ${id}: talk.finish { at, id, label, line }`);
      for (const st of t.states || []) {
        check(typeof st.id === 'string' && (st.says === undefined || (typeof st.says === 'string' && wrapWords(st.says, BUBBLE_COLS).length <= 3)), `enemy ${id}/${st.id}: what it says fits its bubble`);
        // A state whose handles are all the fight's script's (`scripted`) has no fit and no miss: the script answers.
        const scripted = Array.isArray(st.handles) && st.handles.length > 0 && st.handles.every((h) => h.scripted);
        if (scripted) check(st.handles.length <= 4 && !st.handles.some((h) => h.fit) && !!enc_scripted(id), `enemy ${id}/${st.id}: scripted handles, in an encounter with a script`);
        else check(Array.isArray(st.handles) && st.handles.length >= 2 && st.handles.length <= 4 && st.handles.filter((h) => h.fit).length === 1, `enemy ${id}/${st.id}: two to four handles, and exactly one fits`);
        check(new Set((st.handles || []).map((h) => h.id)).size === (st.handles || []).length, `enemy ${id}/${st.id}: handle ids are its own`);
        for (const h of st.handles || []) {
          check(lines(h), `enemy ${id}/${st.id}/${h.id}: a label of 14 or fewer and a line that fits the strip`);
          if (!h.fit && !h.scripted) check(typeof h.answer === 'string' && wrapWords(h.answer, BUBBLE_COLS).length <= 3, `enemy ${id}/${st.id}/${h.id}: a miss gets an answer that fits the bubble`);
        }
      }
    }
  }
});

// ---------------------------------------------------------------------------------------------
// Music: every song a map, an encounter or a script names is registered (src/audio/songs/index.js). A map's music
// can follow the story: a list of { if, id } where the first that holds wins (src/engine/Audio.js mapMusic).
const songKnown = (id) => !!SONGS[id] || !!(ALIASES[id] && SONGS[ALIASES[id]]);
group('music', (check) => {
  const state = new GameState({ characters, items, equipment, start }, null).newGame();
  for (const [id, m] of Object.entries(maps)) {
    const mu = m.music;
    if (mu === undefined || mu === null) continue;
    if (typeof mu === 'string') { check(songKnown(mu), `map ${id}: music "${mu}" is a song`); continue; }
    check(Array.isArray(mu) && mu.length > 0, `map ${id}: music is a song id, null, or a list`);
    if (!Array.isArray(mu)) continue;
    mu.forEach((e, i) => {
      check(!!e && typeof e === 'object' && Object.keys(e).every((k) => k === 'if' || k === 'id'), `map ${id}: music[${i}] is { if, id }`);
      if (!e || typeof e !== 'object') return;
      check(e.id === null || songKnown(e.id), `map ${id}: music[${i}].id "${e.id}" is a song or null`);
      if (e.if !== undefined) { try { evaluate(e.if, state); } catch (err) { check(false, `map ${id}: music[${i}].if: ${err.message}`); } }
    });
    check(mu[mu.length - 1].if === undefined, `map ${id}: the last music entry has no "if" (what plays otherwise)`);
  }
  for (const [id, enc] of Object.entries(encounters)) {
    if (enc && enc.music) check(songKnown(enc.music), `encounter ${id}: music "${enc.music}" is a song`);
  }
  // The Library's hall: the room tone before the set, nothing after it, Alibi's machines once the merch is gone.
  const lib = maps.ch03_library;
  if (lib) {
    const at = (flags) => { const st = new GameState({ characters, items, equipment, start }, null).newGame(); Object.assign(st.flags, flags); return mapMusic(lib, st); };
    check(at({}) === 'ch03_library', 'ch03_library: the hall tune before the show');
    check(at({ ch03_setPlayed: true }) === null, 'ch03_library: silence after the set');
    check(at({ ch03_setPlayed: true, evictionFinalized: true }) === 'ch03_alibi_set', "ch03_library: Alibi's set once the eviction is final");
  }
  check(mapMusic({ music: 'snow' }, state) === 'snow' && mapMusic({ music: null }, state) === null && mapMusic({}, state) === null, 'mapMusic: a string is the song, null and missing are silence');
});

// ---------------------------------------------------------------------------------------------
group('scripts', (check) => {
  const WHO_OK = new Set(['narrator', 'ryan_caption', 'player', ...Object.keys(characters.characters), ...Object.keys(npcs)]);
  const CAPTION_STYLES = new Set(['plain', 'tape', 'flyer', 'corner']);
  const SAY_WINDOWS = new Set(['ff', 'flat', 'window', 'caption', 'subtitle', 'tip', 'whisper']);
  const tipLines = [];
  /** Every `pickup`, with the script it is in: checked against the maps after the walk. */
  const pickups = [];
  // The Librarian's slip is cut to its text (src/ui/InsertWindow.js SLIP): this many columns, and six rows at most.
  const slipCols = Number((readFileSync(path.join(ROOT, 'src', 'ui', 'InsertWindow.js'), 'utf8').match(/export const SLIP = \{ cols: (\d+)/) || [])[1]);
  check(slipCols >= 16 && slipCols <= 28, `read the slip's width from InsertWindow.js: ${slipCols}`);
  const whispers = (cmd) => cmd.window === 'whisper' || (cmd.window === undefined && !!npcs[cmd.who] && npcs[cmd.who].window === 'whisper');
  const walk = (cmds, sid, labels) => {
    check(Array.isArray(cmds), `script ${sid}: commands array`);
    for (const cmd of cmds || []) {
      const keys = Object.keys(cmd).filter((k) => COMMANDS.has(k));
      check(keys.length === 1, `script ${sid}: command ${JSON.stringify(cmd)} has exactly one known command key (found ${keys.join(',')})`);
      const k = keys[0];
      if (k === 'say' && cmd.who) check(WHO_OK.has(cmd.who), `script ${sid}: say who "${cmd.who}" unknown`);
      if (k === 'say' && cmd.window !== undefined) check(SAY_WINDOWS.has(cmd.window), `script ${sid}: say window "${cmd.window}" is ${[...SAY_WINDOWS].join('|')}`);
      if (k === 'say' && cmd.window === 'tip') tipLines.push(cmd.say);
      // A whisper can hang over whoever says it (`at`: an entity or a band member). Nothing else can.
      if (k === 'say' && cmd.at !== undefined) check(typeof cmd.at === 'string' && cmd.at.length > 0 && whispers(cmd), `script ${sid}: say "at" needs the whisper window`);
      if (k === 'say' && cmd.small !== undefined) check(typeof cmd.small === 'boolean', `script ${sid}: say small is true or false`);
      if (k === 'choice') for (const opt of cmd.choice) { check(typeof opt.text === 'string', `script ${sid}: choice text`); walk(opt.then || [], sid, labels); }
      if (k === 'blackout' || k === 'word') walk(cmd.then || [], sid, labels);
      if (k === 'word' && cmd.word && typeof cmd.word === 'object') {
        for (const f of ['fill', 'over']) if (cmd.word[f] !== undefined) check(typeof cmd.word[f] === 'boolean', `script ${sid}: word ${f} is true or false`);
        check(!(cmd.word.fill && cmd.word.over), `script ${sid}: a word fills the screen or goes over the dark, not both`);
      }
      if (k === 'if') { try { tokenize(cmd.if); } catch (err) { check(false, `script ${sid}: if parse: ${err.message}`); } walk(cmd.then || [], sid, labels); walk(cmd.else || [], sid, labels); }
      if (k === 'give' || k === 'take') { if (cmd[k].item) check(!!items[cmd[k].item] || !!equipment[cmd[k].item], `script ${sid}: ${k} item "${cmd[k].item}" exists`); }
      if (k === 'give' && cmd.give.equip !== undefined) {
        // One member, or a list (forced WEAR): each must be able to wear it.
        for (const who of [].concat(cmd.give.equip)) check(!!characters.characters[who] && !!equipment[cmd.give.item] && (!equipment[cmd.give.item].who || equipment[cmd.give.item].who.includes(who)), `script ${sid}: give equip "${who}" can wear "${cmd.give.item}"`);
      }
      if (k === 'take' && cmd.take.from !== undefined) check(!!characters.characters[cmd.take.from] && !!equipment[cmd.take.item], `script ${sid}: take "${cmd.take.item}" from "${cmd.take.from}"`);
      if (k === 'give' && cmd.give.tip !== undefined) { check(typeof cmd.give.tip === 'string' && cmd.give.tip.length > 0, `script ${sid}: give tip is text`); tipLines.push(cmd.give.tip); }
      if (k === 'party' && cmd.party.add) check(!!characters.characters[cmd.party.add], `script ${sid}: party.add "${cmd.party.add}" exists`);
      if (k === 'party') for (const f of ['bench', 'field']) if (cmd.party[f] !== undefined) check(!!characters.characters[cmd.party[f]], `script ${sid}: party.${f} "${cmd.party[f]}" is in the band`);
      if (k === 'party' && cmd.party.note !== undefined) check(typeof cmd.party.note === 'string' && !!cmd.party.bench && cmd.party.note.length <= 26, `script ${sid}: a bench note is a line of 26 or fewer, beside "bench"`);
      if (k === 'music' && cmd.cut !== undefined) check(cmd.cut === true, `script ${sid}: music cut is true, or it is not written`);
      if (k === 'music' && typeof cmd.music === 'string') check(songKnown(cmd.music), `script ${sid}: music "${cmd.music}" is a song in src/audio/songs`);
      if (k === 'deadline' && cmd.deadline !== null) {
        const d = cmd.deadline;
        check(!!d && typeof d === 'object' && (d.runOut === true || d.hold !== undefined || d.seconds !== undefined || typeof d.label === 'string'), `script ${sid}: deadline is null, {runOut}, {hold}, {label, seconds} or {label, value}`);
        if (d && d.seconds !== undefined) check(typeof d.label === 'string' && ((typeof d.seconds === 'number' && d.seconds > 0) || isExpression(d.seconds)), `script ${sid}: a clock needs a label and its seconds`);
        // The tag is 8 px a letter at the top right, beside a ten-letter word at the top left: nineteen fit.
        if (d && typeof d.label === 'string') check(`${d.label}: ${d.value !== undefined ? d.value : '00:00'}`.length <= 19, `script ${sid}: the deadline tag "${d.label}: ${d.value !== undefined ? d.value : '00:00'}" is 19 letters or fewer`);
      }
      if (k === 'noise') {
        const n = cmd.noise;
        check(!!n && typeof n === 'object' && [n.letters !== undefined, n.add !== undefined, n.fade === true, n.fall === true, Number.isInteger(n.act) && n.act > 0].filter(Boolean).length === 1, `script ${sid}: noise is {letters}, {add}, {act}, {fade} or {fall}`);
        if (n && n.letters !== undefined) check(Number.isInteger(n.letters) && n.letters >= 0, `script ${sid}: noise letters is a count`);
        if (n && n.add !== undefined) check(Number.isInteger(n.add) && n.add !== 0, `script ${sid}: noise add is a number of letters`);
      }
      if (k === 'fieldStatus') {
        const f = cmd.fieldStatus || {};
        check(!!characters.characters[f.who], `script ${sid}: fieldStatus who "${f.who}" is in the band`);
        if (!f.clear) check(f.id === undefined ? typeof f.sheet === 'string' : !!STATUS[f.id], `script ${sid}: fieldStatus id "${f.id}" is a status, or it is a look (a sheet with no id)`);
        if (f.sheet !== undefined && manifest) check(!!manifest[f.sheet], `script ${sid}: fieldStatus sheet "${f.sheet}" in manifest`);
      }
      if (k === 'pickup') {
        const p = cmd.pickup || {};
        check(typeof p.prefix === 'string' && p.prefix.length > 0 && typeof p.flag === 'string' && /^[A-Za-z0-9_]+$/.test(p.flag), `script ${sid}: pickup needs a prefix and a flag`);
        if (p.inc !== undefined) check(/^vars\.[A-Za-z0-9_]+$/.test(p.inc), `script ${sid}: pickup inc "${p.inc}" is a var`);
        if (p.helpers !== undefined) check(Array.isArray(p.helpers) && p.helpers.every((h) => typeof h === 'string'), `script ${sid}: pickup helpers is a list of ids`);
        pickups.push({ sid, ...p });
      }
      if (k === 'move' && cmd.move.to) check(Number.isInteger(cmd.move.to.x) && Number.isInteger(cmd.move.to.y) && cmd.move.path === undefined && [undefined, 'x', 'y'].includes(cmd.move.to.first), `script ${sid}: move to ${JSON.stringify(cmd.move.to)} is a tile (and no path)`);
      else if (k === 'move') check(/^[UDLR.]+$/.test(cmd.move.path || ''), `script ${sid}: move path "${cmd.move.path}"`);
      if (k === 'move' && cmd.move.band) check(cmd.move.who === 'player', `script ${sid}: move band only on the player`);
      if (k === 'teleport') check(!!maps[cmd.teleport.map], `script ${sid}: teleport map "${cmd.teleport.map}" exists`);
      if (k === 'battle') {
        check(!!encounters[cmd.battle], `script ${sid}: battle encounter "${cmd.battle}" exists`);
        if (Array.isArray(cmd.onWin)) walk(cmd.onWin, sid, labels);
        if (Array.isArray(cmd.onLose)) walk(cmd.onLose, sid, labels);
      }
      if (k === 'run') check(!!scripts[cmd.run], `script ${sid}: run "${cmd.run}" exists`);
      if (k === 'goto') check(labels.has(cmd.goto), `script ${sid}: goto label "${cmd.goto}" exists`);
      if (k === 'spawn' && manifest) check(!!manifest[cmd.spawn.sprite], `script ${sid}: spawn sprite "${cmd.spawn.sprite}" in manifest`);
      if (k === 'sprite' && manifest) check(!!manifest[cmd.sprite.sheet], `script ${sid}: sprite sheet "${cmd.sprite.sheet}" in manifest`);
      if (k === 'drop') {
        check(cmd.drop && typeof cmd.drop === 'object', `script ${sid}: drop needs an object`);
        if (manifest && cmd.drop.sheet) check(!!manifest[cmd.drop.sheet], `script ${sid}: drop sheet "${cmd.drop.sheet}" in manifest`);
        if (manifest && cmd.drop.sheet && cmd.drop.anim) check(((manifest[cmd.drop.sheet] || {}).anims || []).some((a) => a.key === cmd.drop.anim), `script ${sid}: drop anim "${cmd.drop.anim}" belongs to sheet "${cmd.drop.sheet}"`);
      }
      if (k === 'scene') check(['freefall', 'viewport', 'parking', 'networking', 'paperwork', 'intermission'].includes(cmd.scene), `script ${sid}: scene "${cmd.scene}"`);
      if (k === 'caption' && cmd.style !== undefined) check(CAPTION_STYLES.has(cmd.style), `script ${sid}: caption style "${cmd.style}"`);
      if (k === 'insert') {
        const ins = typeof cmd.insert === 'string' ? { sprite: cmd.insert } : cmd.insert;
        check(ins && (typeof ins.sprite === 'string' || typeof ins.slip === 'string' || Array.isArray(ins.equip)), `script ${sid}: insert needs a sprite, a slip or the equip rows`);
        if (ins && ins.equip !== undefined) check(Array.isArray(ins.equip) && ins.equip.every((w) => !!characters.characters[w]), `script ${sid}: insert equip names band members`);
        if (ins && ins.slip !== undefined) check(typeof ins.slip === 'string' && ins.sprite === undefined && wrapWords(ins.slip, slipCols).length <= 6, `script ${sid}: a slip is text alone, six rows of ${slipCols} at most`);
        if (ins && ins.sprite && manifest && !manifest[ins.sprite]) process.stderr.write(`[data] note: script ${sid}: insert sprite "${ins.sprite}" not in manifest yet (placeholder will show)\n`);
      }
      // `pages` keeps the Band Agreement's page count; with no prompt of its own the save point's is used.
      if (k === 'save' && cmd.save && typeof cmd.save === 'object') check(cmd.save.auto === undefined && (typeof cmd.save.prompt === 'string' || cmd.save.pages === true), `script ${sid}: save needs {prompt} or {pages:true}, and is never automatic ({"checkpoint": true} is the retry point)`);
      if (k === 'hold') check(typeof cmd.hold === 'boolean' && /^ch06_(intermission|debris)$/.test(sid), `script ${sid}: hold is the INTERMISSION's alone, true or false`);
      if (k === 'checkpoint') check(cmd.checkpoint === true, `script ${sid}: checkpoint takes true`);
      if (k === 'shop') check(!!shops[cmd.shop], `script ${sid}: shop "${cmd.shop}" exists in shops.json`);
      if (k === 'set') for (const [, v] of Object.entries(cmd.set)) if (typeof v === 'string' && isExpression(v)) { try { tokenize(v); } catch (err) { check(false, `script ${sid}: set expression "${v}": ${err.message}`); } }
    }
  };
  for (const [sid, cmds] of Object.entries(scripts)) {
    const labels = new Set((cmds || []).filter((c) => c.label).map((c) => c.label));
    walk(cmds, sid, labels);
  }
  check(Object.keys(scripts).length > 0, 'at least one script');
  // A thing that can be picked up is a map entity whose script is the pickup's: its id starts with the prefix and
  // its condition is the flag the pickup books, so it stays gone. A helper is a band member or stands on that map.
  for (const p of pickups) {
    const things = [];
    for (const [mid, m] of Object.entries(maps)) for (const e of m.entities || []) if (e.script === p.sid) things.push({ mid, m, e });
    check(things.length > 0, `script ${p.sid}: a pickup is the script of something on a map`);
    for (const { mid, m, e } of things) {
      check(String(e.id).startsWith(p.prefix), `map ${mid}/${e.id}: its id starts with the pickup's prefix "${p.prefix}"`);
      // It may wait for something first (the potatoes are on the floor only after the WHACK): `<when> && !flags.<flag><id>`.
      const booked = `!flags.${p.flag}${e.id}`;
      check(e.condition === booked || (typeof e.condition === 'string' && e.condition.endsWith(` && ${booked}`)), `map ${mid}/${e.id}: its condition is "${booked}", or ends "&& ${booked}" (found ${JSON.stringify(e.condition)})`);
      for (const h of p.helpers || []) check(!!characters.characters[h] || (m.entities || []).some((x) => x.id === h), `map ${mid}: pickup helper "${h}" is a band member or stands on the map`);
    }
  }
  // Captions have no wrap: each '\n'-separated line must fit its card (tape: 30 + 8n + 16 + the 6 px tape
  // overhang <= 256 -> 25 cols; flyer: 10 px pitch inside a 248 px card -> 23; plain: 8n <= 256 -> 32).
  const CAPTION_COLS = { tape: 25, flyer: 23, plain: 30, corner: 30 };
  const captions = (cmds, sid) => {
    for (const cmd of cmds || []) {
      if (cmd.caption !== undefined) {
        const style = cmd.style || 'plain';
        for (const line of String(cmd.caption).split('\n')) check(line.length <= CAPTION_COLS[style], `script ${sid}: ${style} caption line "${line}" is ${line.length} > ${CAPTION_COLS[style]} cols`);
      }
      if (cmd.save && typeof cmd.save === 'object' && typeof cmd.save.prompt === 'string') check(wrapWords(cmd.save.prompt, PROMPT_COLS).length <= 2, `script ${sid}: save prompt "${cmd.save.prompt}" needs more than two ${PROMPT_COLS}-col rows`);
      if (cmd.then) captions(cmd.then, sid);
      if (cmd.else) captions(cmd.else, sid);
      if (cmd.onWin) captions(cmd.onWin, sid);
      if (cmd.onLose) captions(cmd.onLose, sid);
      if (cmd.choice) for (const opt of cmd.choice) captions(opt.then || [], sid);
    }
  };
  for (const [sid, cmds] of Object.entries(scripts)) captions(cmds, sid);
  for (const [id, m] of Object.entries(maps)) for (const e of m.entities || []) if (e.type === 'save' && typeof e.prompt === 'string') check(wrapWords(e.prompt, PROMPT_COLS).length <= 2, `map ${id}/${e.id}: save prompt needs more than two rows`);
  // Onboarding (docs/STORY_BIBLE.md, "Lucky and the fourth wall"): the pod-bay tip and the two EQUIP help lines are beige, and
  // no help line is left in parentheses inside narration or an item toast.
  check(tipLines.some((t) => t.startsWith('TIP: Face the speaker')), 'the pod-bay slap tip is a tip window');
  check(tipLines.length >= 3, `three or more beige help lines in Chapter 1 (found ${tipLines.length})`);
  const helpInParens = /\((EQUIP|RIFF|STRUM|SYNC)[^)]*\)/;
  const scan = (cmds, sid) => {
    for (const cmd of cmds || []) {
      if (typeof cmd.say === 'string' && cmd.window !== 'tip') check(!helpInParens.test(cmd.say), `script ${sid}: help line in parentheses: ${cmd.say}`);
      if (cmd.give && typeof cmd.give.toast === 'string') check(!helpInParens.test(cmd.give.toast), `script ${sid}: help line in a toast: ${cmd.give.toast}`);
      for (const key of ['then', 'else', 'onWin', 'onLose']) if (Array.isArray(cmd[key])) scan(cmd[key], sid);
      if (Array.isArray(cmd.choice)) for (const opt of cmd.choice) scan(opt.then, sid);
    }
  };
  for (const [sid, cmds] of Object.entries(scripts)) scan(cmds, sid);
});

// ---------------------------------------------------------------------------------------------
group('eventrunner', (check) => {
  // {"move": {"to": …}}: one leg per axis, x first unless told otherwise; standing on the tile walks nowhere.
  check(pathTo({ tileX: 9, tileY: 11 }, { x: 13, y: 8, first: 'y' }) === 'UUURRRR', `pathTo y first: ${pathTo({ tileX: 9, tileY: 11 }, { x: 13, y: 8, first: 'y' })}`);
  check(pathTo({ tileX: 4, tileY: 2 }, { x: 2, y: 5 }) === 'LLDDD', 'pathTo x first');
  check(pathTo({ tileX: 4, tileY: 2 }, { x: 4, y: 2 }) === '', 'pathTo: already there');
  // {"music"} hands AudioEngine a fade in SECONDS (ARCHITECTURE §7); 300 would be a five-minute ramp.
  const calls = [];
  const saved = services.audio;
  services.audio = { playMusic: (id, o) => calls.push(['play', id, o]), stopMusic: (o) => calls.push(['stop', null, o]) };
  try {
    const runner = new EventRunner({ scripts: {}, state: {}, explore: {}, characters: {} });
    runner.cmd_music('snow');
    runner.cmd_music(null);
  } finally {
    services.audio = saved;
  }
  check(calls.length === 2 && calls[0][0] === 'play' && calls[0][1] === 'snow' && calls[1][0] === 'stop', `music calls ${JSON.stringify(calls)}`);
  for (const [, , o] of calls) check(o && typeof o.fade === 'number' && o.fade > 0 && o.fade <= 5, `music fade ${JSON.stringify(o)} is in seconds (<= 5)`);
  // The clipboard prompt wraps instead of truncating: every Chapter 1 prompt fits two 26-column rows.
  check(wrapWords('INITIAL HERE TO ACKNOWLEDGE RHYTHM SECTION', PROMPT_COLS, 2).join('|') === 'INITIAL HERE TO|ACKNOWLEDGE RHYTHM SECTION', 'rhythm section prompt wraps whole');
  check(wrapWords('INITIAL HERE TO END CHAPTER 1', PROMPT_COLS, 2).join('|') === 'INITIAL HERE TO END|CHAPTER 1', 'chapter end prompt keeps its 1');
});

// ---------------------------------------------------------------------------------------------
group('speakers', (check) => {
  for (const d of npcDupes) check(false, `duplicate ${d}`);
  for (const [id, def] of Object.entries(npcs)) {
    check(/^[a-z0-9_]+$/.test(id), `speaker ${id}: id is snake_case`);
    check(def && typeof def.name === 'string' && def.name.length > 0, `speaker ${id}: name`);
    if (def.portrait !== undefined) check(typeof def.portrait === 'string', `speaker ${id}: portrait is a string`);
    if (def.window !== undefined) check(['ff', 'flat', 'caption', 'subtitle', 'whisper'].includes(def.window), `speaker ${id}: window "${def.window}" is ff|flat|caption|subtitle|whisper`);
    if (def.small !== undefined) check(typeof def.small === 'boolean', `speaker ${id}: small is true or false`);
    if (def.blip !== undefined) check(typeof def.blip === 'string' || typeof def.blip === 'number', `speaker ${id}: blip`);
    if (characters.characters[id]) check(false, `speaker ${id}: shadows characters.json (use characters.json for party members)`);
  }
  if (npcs.dad) check(npcs.dad.window === 'ff', 'dad speaker renders the FF window');
  check(!!npcs.dev_intercom && npcs.dev_intercom.window === 'ff', 'dev_intercom speaker renders the FF window');
});

// ---------------------------------------------------------------------------------------------
group('textvars+expressions', (check) => {
  const state = new GameState({ characters, items, equipment, start }, null).newGame();
  state.vars.saveCount = 4;
  state.vars.contractPages = 7;
  state.flags.gigFlyer = true;
  state.money = 4;
  check(expandVars('a {var:contractPages}-page agreement', state) === 'a 7-page agreement', 'vars substitute');
  check(expandVars('${var:money}', state) === '$4', 'money substitutes');
  check(expandVars('{var:flags.gigFlyer}/{var:vars.saveCount}', state) === 'yes/4', 'dotted paths');
  check(expandVars('{var:nothing} {pause:100}', state) === '0 {pause:100}', 'missing → 0, other markup kept');
  check(expandVars(null, state) === '' && expandVars('plain', null) === 'plain', 'null safe');
  const cases = [
    ['3 + vars.saveCount', 7], ['money', 4], ['vars.saveCount - 1', 3], ['flags.gigFlyer && money == 4', true],
    ['DRUMMER WANTED - MUST PLAY FAST', 'DRUMMER WANTED - MUST PLAY FAST'], ['Rent is a feeling', 'Rent is a feeling'],
    ['3 + 4', 7], ["'a'", "'a'"], ['', ''], [5, 5], [true, true],
  ];
  for (const [v, want] of cases) {
    const got = resolveValue(v, state);
    check(got === want, `resolveValue(${JSON.stringify(v)}) = ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  }
  check(isExpression('vars.x') && !isExpression('hello') && isExpression('inventory.count(\'coffee\') + 1'), 'isExpression basics');
});

// ---------------------------------------------------------------------------------------------
group('shops', (check) => {
  const state = new GameState({ characters, items, equipment, start }, null).newGame();
  for (const [id, def] of Object.entries(shops)) {
    const shop = normalizeShop(id, def);
    for (const entry of shop.stock) {
      check(!!items[entry.id] || !!equipment[entry.id], `shop ${id}: stock "${entry.id}" exists`);
      if (entry.condition) { try { tokenize(entry.condition); } catch (err) { check(false, `shop ${id}: stock condition parse: ${err.message}`); } }
    }
    for (const rid of shop.refuse) check(!!items[rid] || !!equipment[rid], `shop ${id}: refuse "${rid}" exists`);
    for (const [lid, label] of Object.entries(shop.labels)) check(shop.stock.some((e) => e.id === lid) && typeof label === 'string' && label.length > 0 && label.length <= 21, `shop ${id}: label for "${lid}" names something on the shelf and fits the row`);
    for (const pid of Object.keys(shop.sellPrice)) check(!!items[pid] || !!equipment[pid], `shop ${id}: sellPrice "${pid}" exists`);
    check(shop.sellRate >= 0 && shop.sellRate <= 1, `shop ${id}: sellRate ${shop.sellRate} in 0..1`);
    const now = stockFor(shop, state);
    check(now.length > 0, `shop ${id}: has stock at game start`);
    for (const sid of now) check(buyPrice(state.inventory.def(sid)) >= 0, `shop ${id}: price of ${sid}`);
  }
  if (shops.pawnshop) {
    const pawn = normalizeShop('pawnshop', shops.pawnshop);
    check(sellPrice(pawn, 'fried_pedalboard', state.inventory.def('fried_pedalboard')) === 11, 'pawn pays $11 for the pedalboard');
    check(sellPrice(pawn, 'band_agreement', state.inventory.def('band_agreement')) === null, 'pawn refuses key items');
  }
});

// ---------------------------------------------------------------------------------------------
// Foundations (docs/ROADMAP.md): progression groundwork, save migration, chapter boundaries.
group('progression', (check) => {
  const xp = characters.xpTable;
  check(xp.length === 50, `xpTable has 50 levels (${xp.length})`);
  check(JSON.stringify(xp.slice(0, 20)) === JSON.stringify([0, 10, 24, 48, 85, 135, 200, 275, 365, 470, 590, 725, 875, 1040, 1220, 1415, 1625, 1850, 2090, 2345]), 'the first 20 levels are the shipped table, untouched');
  for (let i = 9; i < xp.length; i++) check((xp[i] - xp[i - 1]) - (xp[i - 1] - xp[i - 2]) === 15, `level ${i} to ${i + 1} costs 15 more than the level before (${xp[i] - xp[i - 1]})`);
  check(xp[8] - xp[7] === 90 && xp[38] - xp[37] === 540, `level 8 to 9 costs 90 and level 38 to 39 costs 540 (${xp[8] - xp[7]}, ${xp[38] - xp[37]})`);
  // docs/PROGRESSION.md "Stats": the table is the acceptance test. HP / AMP / ATK / DEF / SPD / LCK before equipment.
  const TABLE = {
    lucky: { 8: [70, 22, 21, 11, 14, 13], 13: [100, 27, 31, 16, 16, 14], 19: [136, 33, 43, 22, 19, 16], 28: [190, 42, 61, 31, 24, 19], 38: [250, 52, 81, 41, 29, 23] },
    phoenix: { 8: [83, 24, 15, 20, 12, 11], 13: [118, 29, 23, 27, 14, 12], 19: [160, 35, 32, 36, 17, 14], 28: [223, 44, 45, 50, 22, 17], 38: [293, 54, 60, 65, 27, 21] },
  };
  for (const [id, rows] of Object.entries(TABLE)) {
    for (const [level, want] of Object.entries(rows)) {
      const s = levelStats(characters.characters[id], Number(level));
      const got = [s.hp, s.amp, s.atk, s.def, s.spd, s.lck];
      check(JSON.stringify(got) === JSON.stringify(want), `${id} L${level}: ${got.join(' / ')} (want ${want.join(' / ')})`);
    }
  }
  // Growth never goes backwards, and no stat freezes before level 50.
  for (const id of ['lucky', 'phoenix']) {
    for (let level = 2; level <= 50; level++) {
      const a = levelStats(characters.characters[id], level - 1); const b = levelStats(characters.characters[id], level);
      check(['hp', 'amp', 'atk', 'def', 'spd', 'lck'].every((k) => b[k] >= a[k]) && b.hp > a.hp, `${id} L${level} is not weaker than L${level - 1}`);
    }
    check(levelStats(characters.characters[id], 50).atk > levelStats(characters.characters[id], 40).atk, `${id}: ATK still grows from level 40 to 50`);
  }
  const riffTable = readJson(path.join(DATA, 'riffs.json'));
  check(!!riffTable.headache && riffTable.headache.name === 'Headache' && !riffTable.migraine, 'the level 5 riff is Headache; MIGRAINE is reserved for Chapter 11');
  check(JSON.stringify(EQUIP_SLOTS) === JSON.stringify(['instrument', 'rig', 'wear', 'sticker']), `slots: ${EQUIP_SLOTS}`);
  for (const [id, eq] of Object.entries(equipment)) check(EQUIP_SLOTS.includes(eq.slot), `equipment ${id}: slot "${eq.slot}" is one of ${EQUIP_SLOTS.join(', ')}`);
  for (const [id, def] of Object.entries(characters.characters)) check(!('accessory' in (def.equip || {})), `character ${id}: no accessory slot`);
});

group('save migration', (check) => {
  const fixturePath = path.join(ROOT, 'tests', 'fixtures', 'save_ch1_end_v1.json');
  check(existsSync(fixturePath), 'tests/fixtures/save_ch1_end_v1.json exists (a real end-of-Chapter-1 save, made by tests/chapter1.mjs before save version 2)');
  if (!existsSync(fixturePath)) return;
  const v1 = readJson(fixturePath);
  const before = JSON.stringify(v1);
  check(v1.version === 1 && v1.flags.ch1Complete === true && v1.map === 'palmers_rubble', 'the fixture is a version 1 save at the end of Chapter 1');
  const gs = new GameState({ characters, items, equipment, start }, null);
  let threw = null;
  try { gs.fromJSON(v1); } catch (err) { threw = err; }
  check(!threw, `a version 1 save loads (${threw && threw.message})`);
  check(JSON.stringify(v1) === before, 'loading does not touch the save object it was given');
  if (threw) return;
  const out = gs.toJSON();
  check(out.version === SAVE_VERSION && SAVE_VERSION === 2, `it is written back as version ${SAVE_VERSION}`);
  for (const key of ['chapter', 'map', 'x', 'y', 'facing', 'money', 'meter', 'playtimeMs', 'savedAt']) check(out[key] === v1[key], `${key} carries over (${out[key]})`);
  check(JSON.stringify(out.flags) === JSON.stringify(v1.flags), 'every flag carries over');
  check(Object.entries(v1.vars).every(([k, v]) => out.vars[k] === v), 'every var carries over');
  check(out.vars.crowdBank === 80, `the crowd bank is back-filled from the two gigs played: 40 at Zerkel Pit, 40 at Palmer's (${out.vars.crowdBank})`);
  for (const old of v1.party) {
    const m = out.party.find((x) => x.id === old.id);
    check(!!m && m.level === old.level && m.xp === old.xp && m.hp === old.hp && m.amp === old.amp, `${old.id}: level, XP, HP and AMP carry over`);
    check(m.equip.instrument === old.equip.instrument && !('accessory' in m.equip), `${old.id}: the instrument stays on and the accessory slot is gone`);
    check(m.chops === 0 && Array.isArray(m.nodes) && m.nodes.length === 0 && m.breath === null, `${old.id}: chops 0, no nodes, no breath`);
  }
  check(out.party.find((m) => m.id === 'phoenix').equip.wear === 'hoodie', "Phoenix's hoodie moved from accessory to WEAR");
  check(gs.party.stats('phoenix').def === levelStats(characters.characters.phoenix, 7).def + equipment.hoodie.bonus.def + ((equipment[out.party.find((m) => m.id === 'phoenix').equip.instrument].bonus || {}).def || 0), `the hoodie still counts toward Phoenix's DEF after the move (${gs.party.stats('phoenix').def})`);
  for (const row of v1.inventory) check(gs.inventory.count(row.id) === row.qty, `inventory: ${row.id} x${row.qty} carries over`);
  check(gs.inventory.count('pothole_invoice') === 1, 'the Pothole Invoice is granted to a save from after the alley');
  check(Array.isArray(out.words) && Array.isArray(out.stickers) && out.scrap === 0, 'words, stickers and scrap exist');
  // A second load of the migrated save changes nothing (the migration runs once).
  const gs2 = new GameState({ characters, items, equipment, start }, null);
  gs2.fromJSON(out);
  check(JSON.stringify(gs2.toJSON()) === JSON.stringify(out), 'a version 2 save round-trips unchanged');
  // Every kind of old accessory lands in its new slot.
  const withGear = (accessory) => migrateSave({ version: 1, chapter: 1, map: 'alley', x: 1, y: 1, flags: {}, vars: {}, party: [{ id: 'lucky', level: 3, xp: 24, hp: 10, amp: 5, equip: { instrument: 'beatup_guitar', accessory }, status: [] }], inventory: [] }, { equipment });
  check(withGear('band_sticker').party[0].equip.sticker === 'band_sticker', 'an equipped Band Sticker moves onto the instrument');
  check(withGear('fried_pedalboard').party[0].equip.rig === 'fried_pedalboard', 'a pedalboard moves to RIG');
  check(withGear('price_tag_jacket').party[0].equip.wear === 'price_tag_jacket', 'a jacket moves to WEAR');
  const odd = withGear('not_a_real_item');
  check(odd.party[0].equip.rig === null && odd.party[0].equip.wear === null && odd.inventory.some((e) => e.id === 'not_a_real_item' && e.qty === 1), 'gear the table does not know goes back in the bag, never lost');
  check(!withGear(null).inventory.some((e) => e.id === 'pothole_invoice'), 'a save from before the alley is not handed the invoice early');
  const mid = migrateSave({ version: 1, chapter: 1, map: 'room4', x: 5, y: 8, flags: { metPhoenix: true, zerkelPlayed: true }, vars: {}, party: [], inventory: [] }, { equipment });
  check(mid.vars.crowdBank === 40 && mid.inventory.some((e) => e.id === 'pothole_invoice'), 'a mid-chapter save banks only the gigs it has played');
  // The seeded Chapter 2 start is that real save run through the game's own migration, and nothing else.
  const ch02Path = path.join(ROOT, 'tests', 'fixtures', 'ch02_start.json');
  check(existsSync(ch02Path) && JSON.stringify(readJson(ch02Path)) === JSON.stringify(migrateSave(v1, { equipment })), 'tests/fixtures/ch02_start.json is current (rebuild with: node tests/fixtures/make.mjs)');
  const throwsOn = (obj) => { try { migrateSave(obj, { equipment }); return false; } catch { return true; } };
  check(throwsOn({ version: SAVE_VERSION + 1 }) && throwsOn({}) && throwsOn(null), 'a newer or version-less save is refused, loudly');
});

// ---------------------------------------------------------------------------------------------
// Labels: nothing the player reads is cut mid-word, and a name or a price reads the same wherever it shows up.
group('labels', (check) => {
  const riffs = readJson(path.join(DATA, 'riffs.json'));
  const ITEMS = items.items || items;
  const ENEMIES = enemies.enemies || enemies;
  const CHARS = characters.characters || characters;
  const RIFFS = riffs.riffs || riffs;
  const MSG_COLS = 29, MSG_ROWS = 3;   // BattleHUD message strip (hover hints and battle text)
  const HINT_COLS = 28, HINT_ROWS = 3; // ListMenu hint window at full width
  const fits = (text, cols, rows) => wrapWords(text, cols).length <= rows && !String(text).split(/\s+/).some((w) => w.length > cols);
  for (const [id, e] of Object.entries(ENEMIES)) check((e.name || '').length <= PLATE_COLS || (e.name.length > 0 && plateName(e.name, 99) === e.name && plateName(e.name).endsWith(` ${e.name.split(' ').slice(1).join(' ')}`)), `enemy ${id}: "${e.name}" is wider than the 15-column name window`);
  for (const [id, c] of Object.entries(CHARS)) if (c && c.name) check(c.name.length <= 7, `character ${id}: "${c.name}" is wider than the 7-column status row`);
  for (const [id, r] of Object.entries(RIFFS)) check(fits(r.desc || '', MSG_COLS, MSG_ROWS), `riff ${id}: the description does not fit the message strip`);
  for (const [id, it] of Object.entries(ITEMS)) {
    if (it.type !== 'consumable') continue;
    check(fits(it.desc || '', MSG_COLS, MSG_ROWS), `item ${id}: the description does not fit the battle message strip`);
    check(fits(it.desc || '', HINT_COLS, HINT_ROWS), `item ${id}: the description does not fit the hint window`);
  }
  for (const [id, eq] of Object.entries(equipment)) {
    check(fits(eq.desc || '', HINT_COLS, HINT_ROWS), `equipment ${id}: the description does not fit the hint window`);
    // With pedals on the board, MenuScene adds this to every RIG piece. These can be had in Disc 2, where the pedals are.
    if (['phoenix_amp', 'bingo_pa', 'do_not_amp', 'card_catalog_cab', 'smoker_cab'].includes(id)) check(fits(`${eq.desc} Turns pedals off.`, HINT_COLS, HINT_ROWS), `equipment ${id}: the description and the word about the pedals do not fit the hint window`);
    // The longest EQUIP prefix is "Inst: " / "Wear: " / "Stkr: ": a name past 20 columns is cut, and its hint carries the full name.
    if (eq.name.length > 20) check(fits(`${eq.name}. ${eq.desc || ''}`, HINT_COLS, HINT_ROWS), `equipment ${id}: a cut EQUIP row needs the full name and the description in three hint rows`);
  }
  // Every line a script says, flattened.
  const said = [];
  const collect = (cmds) => {
    for (const cmd of cmds || []) {
      if (typeof cmd.say === 'string') said.push(cmd.say);
      for (const key of ['then', 'else', 'onWin', 'onLose']) if (Array.isArray(cmd[key])) collect(cmd[key]);
      if (Array.isArray(cmd.choice)) for (const opt of cmd.choice) collect(opt.then);
    }
  };
  for (const cmds of Object.values(scripts)) collect(cmds);
  const baristaPrice = said.find((t) => t.startsWith("Coffee's "));
  check(!!baristaPrice && baristaPrice.includes(`$${ITEMS.coffee.price}.`), `the barista quotes the price the café charges for coffee ($${ITEMS.coffee.price}): ${baristaPrice}`);
  check(shops.cafe.name === maps.coffee_shop.name && said.some((t) => t.includes(shops.cafe.name)), `the café has one name: shop "${shops.cafe.name}", map "${maps.coffee_shop.name}"`);
  const pawnName = shops.pawnshop.name;
  check(said.some((t) => t.startsWith(`${pawnName.toUpperCase()}. BACK IN 10.`)), `the pawnshop door sign reads ${pawnName.toUpperCase()}`);
  check(said.some((t) => t.startsWith(`${pawnName.toUpperCase()}.\nMOVED TO CEDAR. KEPT THE NAME.`)), 'the shuttered storefront on Lake Street has the name the pawnshop kept');
  check(!said.some((t) => t.toLowerCase().includes('cedar pawn')), 'nobody calls it Cedar Pawn');
  // (Phoenix's rent is two thousand dollars, in Chapter 3. The pothole never is.)
  check(ITEMS.pothole_invoice.desc.includes('$1,400') && !said.some((t) => t.includes('thousand dollars') && !t.includes('two thousand dollars')), 'every line that prices the pothole says $1,400');
  check(said.some((t) => t.includes('{var:billboardsTagged} billboards')) && said.some((t) => t.includes('One billboard went down')), 'the count of billboards has a line for one');
});

group('chapters', (check) => {
  check(CHAPTERS.every((c, i) => c.n === i + 1), 'chapters are numbered from 1 with no gaps');
  for (const c of CHAPTERS) {
    if (c.entry) check(!!scripts[c.entry], `chapter ${c.n}: entry script "${c.entry}" exists`);
    if (c.n >= 2 && c.entry) check(c.entry.startsWith(`ch${String(c.n).padStart(2, '0')}_`), `chapter ${c.n}: entry "${c.entry}" carries the chapter prefix`);
  }
  check(nextChapterEntry({ chapter: 1, flags: { ch1Complete: true } }) === 'ch02_start', 'a finished Chapter 1 save continues into ch02_start');
  check(nextChapterEntry({ chapter: 1, flags: {} }) === null && nextChapterEntry({ chapter: 1, flags: { brianQuit: true } }) === null, 'a save in the middle of Chapter 1 resumes where it stands');
  check(nextChapterEntry({ chapter: 2, flags: { ch1Complete: true } }) === null, 'a save already in Chapter 2 is not sent back to its start');
  check(nextChapterEntry({ chapter: CHAPTERS.length, flags: { [CHAPTERS[CHAPTERS.length - 1].completeFlag]: true } }) === null, 'the last chapter in the table has nowhere to go yet');
  // A finished chapter walks into the next one. The title is only where a chapter that is not built yet ends.
  const ends = Object.entries(scripts).filter(([, cmds]) => Array.isArray(cmds) && cmds.some((c) => c.nextChapter));
  for (const c of CHAPTERS.filter((x) => !x.stub)) {
    const mine = ends.filter(([, cmds]) => cmds.some((x) => x.set && x.set[`flags.${c.completeFlag}`] === true));
    check(mine.length === 1 && !!mine[0][1].at(-1).nextChapter, `chapter ${c.n}: the script that sets ${c.completeFlag} ends on nextChapter (${mine.map(([id]) => id).join() || 'none'})`);
  }
  const toTitle = Object.entries(scripts).filter(([id, cmds]) => !id.startsWith('dev_') && JSON.stringify(cmds).includes('{"title":')).map(([id]) => id);
  check(toTitle.join() === CHAPTERS.filter((c) => c.stub).map((c) => c.ends || c.entry).join(), `only an unbuilt chapter goes to the title: ${toTitle.join()}`);
  check(chapterAhead({ chapter: 1, flags: { ch1Complete: true } }).n === 2 && chapterAhead({ chapter: 1, flags: {} }) === null && CHAPTERS.every((c, i) => { const next = CHAPTERS[i + 1]; const ahead = chapterAhead({ chapter: c.n, flags: { [c.completeFlag]: true } }); return next && (!next.stub || next.ends) ? ahead === next : ahead === null; }), 'a finished page names the chapter ahead, and never one with nothing in it to play');
  // The seeded Chapter 3 start: the save a real Chapter 2 playthrough ended on (tests/fixtures/make.mjs).
  const ch03Path = path.join(ROOT, 'tests', 'fixtures', 'ch03_start.json');
  check(existsSync(ch03Path), 'tests/fixtures/ch03_start.json exists (CH2_SAVE_FIXTURE_OUT=tests/fixtures/ch03_start.json node tests/chapter2.mjs)');
  if (existsSync(ch03Path)) {
    const c3 = readJson(ch03Path);
    check(c3.version === SAVE_VERSION && c3.chapter === 2 && c3.flags.ch2Complete === true && c3.flags.ch1Complete === true, `the Chapter 3 start is a current save at the end of Chapter 2 (version ${c3.version}, chapter ${c3.chapter})`);
    check(c3.party.map((m) => m.id).join() === 'lucky,phoenix,diego,warner' && c3.money <= 4, `it carries the band of four, broke: ${c3.party.map((m) => m.id).join()}, $${c3.money}`);
    check(['raw_cosmic_potatoes', 'eviction_warning', 'pothole_invoice', 'tinny_ride_cymbal'].every((id) => c3.inventory.some((e) => e.id === id)), 'and the potatoes, the eviction warning, the invoice and the cymbal');
    check(nextChapterEntry(c3) === 'ch03_start', 'CONTINUE on it runs ch03_start');
  }
  // The seeded Chapter 3 midpoint: the save the real Chapter 3 playthrough ends part one on.
  const midPath = path.join(ROOT, 'tests', 'fixtures', 'ch03_mid.json');
  check(existsSync(midPath), 'tests/fixtures/ch03_mid.json exists (CH3_SAVE_FIXTURE_OUT=tests/fixtures/ch03_mid.json node tests/chapter3.mjs)');
  if (existsSync(midPath)) {
    const mid = readJson(midPath);
    check(mid.version === SAVE_VERSION && mid.chapter === 3 && mid.flags.ch03_midpoint === true && mid.map === 'ch03_van' && !mid.flags.ch3Complete, `the midpoint is a current save in the van, part one done (version ${mid.version}, chapter ${mid.chapter}, ${mid.map})`);
    check(mid.party.map((m) => m.id).join() === 'lucky,phoenix,diego' && mid.flags.warnerLeft === true, `it carries the band of three: ${mid.party.map((m) => m.id).join()}`);
    check(['the_briefcase', 'contractor_waiver', 'little_guy', 'folding_table'].every((id) => mid.inventory.some((e) => e.id === id)) && !mid.inventory.some((e) => e.id === 'raw_cosmic_potatoes'), 'the briefcase, the waiver, Little Guy and the table, and no sack');
    check(mid.vars.deadlineLabel === 'EVICTION' && mid.vars.deadlineValue === 'FINALIZED' && mid.vars.bajonkaPages === 1 && !mid.flags.bajonkaPageDue, 'EVICTION: FINALIZED, and one page called and initialed');
    check(nextChapterEntry(mid) === null, 'CONTINUE on it resumes in the van');
  }
  // The seeded Chapter 5 start: the save the real Chapter 4 playthrough ends on, at the guitar case.
  const ch05Path = path.join(ROOT, 'tests', 'fixtures', 'ch05_start.json');
  check(existsSync(ch05Path), 'tests/fixtures/ch05_start.json exists (CH4_END_FIXTURE_OUT=tests/fixtures/ch05_start.json node tests/chapter4.mjs)');
  if (existsSync(ch05Path)) {
    const c5 = readJson(ch05Path);
    check(c5.version === SAVE_VERSION && c5.chapter === 4 && c5.flags.ch4Complete === true && c5.flags.ch3Complete === true, `the Chapter 5 start is a current save at the end of Chapter 4 (version ${c5.version}, chapter ${c5.chapter})`);
    check(c5.party.map((m) => m.id).join() === 'lucky,phoenix,diego,sticky' && c5.money <= 4, `it carries the band of four, broke: ${c5.party.map((m) => m.id).join()}, $${c5.money}`);
    check(c5.flags.embargo === true && c5.inventory.some((e) => e.id === 'embargo_terms') && c5.vars.deadlineLabel === 'EMBARGO' && c5.vars.deadlineValue === 'DAY 1 / 30', 'the embargo: the flag, the terms and DAY 1 / 30');
    check((c5.words || []).includes('bzzzzt'), 'and the word BZZZZT');
    check(nextChapterEntry(c5) === 'ch05_start', 'CONTINUE on it runs ch05_start');
  }
  // The Chapter 5 midpoint: the save the first half ends on, after the audit.
  const mid5Path = path.join(ROOT, 'tests', 'fixtures', 'ch05_mid.json');
  check(existsSync(mid5Path), 'tests/fixtures/ch05_mid.json exists (CH5_MID_FIXTURE_OUT=tests/fixtures/ch05_mid.json node tests/chapter5.mjs)');
  if (existsSync(mid5Path)) {
    const mid = readJson(mid5Path);
    check(mid.version === SAVE_VERSION && mid.chapter === 5 && mid.flags.ch05_midpoint === true && mid.flags.ch05_audited === true && !mid.flags.ch5Complete && mid.map === 'ch05_apartment', `the midpoint is a current save in the apartment, the audit done (version ${mid.version}, chapter ${mid.chapter}, ${mid.map})`);
    check(mid.flags.cyan === true && mid.flags.embargo === true && mid.money <= 4, `Phoenix is Cyan, the embargo is on, $${mid.money}`);
    check(mid.party.map((m) => m.id).join() === 'lucky,phoenix,diego,sticky' && mid.party[0].nodes.includes('puddle'), 'the band of four, and Lucky owns PUDDLE');
    check(mid.vars.deadlineLabel === 'EMBARGO' && mid.vars.deadlineValue === 'DAY 14/30', 'EMBARGO: DAY 14/30');
    check(nextChapterEntry(mid) === null, 'CONTINUE on it resumes in the apartment');
  }
  // The seeded Chapter 6 start: the save the real Chapter 5 playthrough ends on, on Day 31.
  const ch06Path = path.join(ROOT, 'tests', 'fixtures', 'ch06_start.json');
  check(existsSync(ch06Path), 'tests/fixtures/ch06_start.json exists (CH5_END_FIXTURE_OUT=tests/fixtures/ch06_start.json node tests/chapter5.mjs)');
  if (existsSync(ch06Path)) {
    const c6 = readJson(ch06Path);
    check(c6.version === SAVE_VERSION && c6.chapter === 5 && c6.flags.ch5Complete === true && c6.flags.ch4Complete === true, `the Chapter 6 start is a current save at the end of Chapter 5 (version ${c6.version}, chapter ${c6.chapter})`);
    check(c6.party.map((m) => m.id).join() === 'lucky,phoenix,diego,sticky' && c6.money === 4, `it carries the band of four, broke: ${c6.party.map((m) => m.id).join()}, $${c6.money}`);
    check(!c6.flags.embargo && !c6.flags.cyan && c6.vars.deadlineLabel === undefined && !c6.inventory.some((e) => e.id === 'embargo_terms'), 'the embargo is over: no flag, no tag, no terms, and Phoenix is Phoenix');
    check((c6.words || []).includes('krrrraaannnggggg') && c6.inventory.some((e) => e.id === 'packing_slip') && c6.flags.peteGone === true, 'the word KRRRRAAANNNGGGGG, the packing slip, and Pete is gone');
    check(nextChapterEntry(c6) === 'ch06_start', 'CONTINUE on it runs ch06_start');
  }
  // The seeded Chapter 7 start: the save the real Chapter 6 playthrough ends on, on the asteroid.
  const ch07Path = path.join(ROOT, 'tests', 'fixtures', 'ch07_start.json');
  check(existsSync(ch07Path), 'tests/fixtures/ch07_start.json exists (CH6_END_FIXTURE_OUT=tests/fixtures/ch07_start.json node tests/chapter6.mjs)');
  if (existsSync(ch07Path)) {
    const c7 = readJson(ch07Path);
    check(c7.version === SAVE_VERSION && c7.chapter === 6 && c7.flags.ch6Complete === true && c7.flags.disc2 === true && c7.map === 'ch06_asteroid', `the Chapter 7 start is a current save at the end of Chapter 6 (version ${c7.version}, chapter ${c7.chapter}, ${c7.map})`);
    check(c7.party.map((m) => m.id).join() === 'lucky,phoenix,diego,sticky' && c7.money === 0, `it carries the band of four, broke: $${c7.money}`);
    check(c7.party[0].equip.instrument === null && c7.party[1].equip.instrument === 'synth' && c7.party.every((m) => m.equip.rig === null), 'no guitar, no rigs, and Phoenix has the synth');
    check(c7.party[0].nodes.includes('resolve') && c7.inventory.some((e) => e.id === 'credit_ch06') && c7.vars.resumeAt == null, 'Lucky owns RESOLVE, the credit is in the notes, and nothing is left to resume');
    check(nextChapterEntry(c7) === 'ch07_start', 'CONTINUE on it runs ch07_start');
  }
});

group('practice', (check) => {
  const practice = readJson(path.join(DATA, 'practice.json'));
  const riffs = readJson(path.join(DATA, 'riffs.json'));
  check(practice.tiers.map((t) => `${t.tier}:${t.opens}:${t.cost}`).join(' ') === '0:1:0 1:2:1 2:4:2 3:7:3 4:10:4', `tiers open and cost as docs/PROGRESSION.md says: ${practice.tiers.map((t) => `${t.tier}:${t.opens}:${t.cost}`).join(' ')}`);
  const seen = new Set();
  let count = 0;
  for (const [who, branches] of Object.entries(practice.members)) {
    check(!!characters.characters[who], `practice: "${who}" is a character`);
    check(branches.length === 3, `${who} has three branches: ${branches.map((b) => b.name).join(', ')}`);
    for (const b of branches) {
      check(typeof b.id === 'string' && typeof b.name === 'string' && b.name.length <= 8, `${who}/${b.id}: a branch name of 8 columns or fewer ("${b.name}")`);
      if (b.closed) { check(b.nodes.length === 0, `${who}/${b.id}: a closed branch has no nodes yet`); continue; }
      check(typeof b.kit === 'string' && b.kit.length > 0, `${who}/${b.id}: tier 0 names its kit`);
      check(b.nodes.filter((n) => n.tier === 1).length === practice.nodesPerTier[1], `${who}/${b.id}: two tier 1 nodes`);
      for (const n of b.nodes) {
        if (n.story) check(n.tier === 0, `${n.id}: a story node sits beside the kit`); else count += 1;
        check(!seen.has(n.id), `node id "${n.id}" is used once`);
        seen.add(n.id);
        check(practice.tiers.some((t) => t.tier === n.tier), `${n.id}: tier ${n.tier} exists`);
        check(typeof n.name === 'string' && n.name.length <= 20, `${n.id}: the name fits beside its price ("${n.name}")`);
        check(typeof n.help === 'string' && wrapWords(`${n.help} Needs 1 jammy.`, 28).length <= 5, `${n.id}: the help fits five rows of 28`);
        check(!!n.riff !== !!n.passive, `${n.id}: a riff or a passive, one of the two`);
        if (n.riff) check(!!riffs[n.riff] && riffs[n.riff].kind === 'riff' && riffs[n.riff].node === n.id && riffs[n.riff].who === who, `${n.id}: riffs.json "${n.riff}" names the node and its member`);
        if (n.passive) check(PASSIVES.includes(n.passive), `${n.id}: the model knows the passive "${n.passive}"`);
      }
    }
  }
  check(count === 72, `seventy-two nodes are written (twenty-two each on tiers 1, 2 and 3, and SYNTH's two on each): ${count}`);
  for (const [who, branches] of Object.entries(practice.members)) for (const b of branches) if (b.id !== 'synth') check([2, 3].every((t) => b.nodes.filter((n) => n.tier === t).length === practice.nodesPerTier[t]) && b.nodes.every((n) => n.tier <= 3), `${who}/${b.id}: two nodes on tier 2 and two on tier 3, and nothing above yet`);
  for (const [id, r] of Object.entries(riffs)) if (r.node) check(seen.has(r.node), `riff "${id}" belongs to a node that exists (${r.node})`);
  // Phoenix's SYNTH opens at the forge (Chapter 7) with one tier; the rest open a chapter at a time after it. Tier 2 is Chapter 8's.
  const synth = practice.members.phoenix.find((b) => b.id === 'synth');
  check(!synth.closed && synth.opens === 'ch07_weldOn' && synth.nodes.map((n) => `${n.id}${n.story ? '*' : ''}`).join() === 'four_notes*,arpeggio,patch,filter_sweep,sidechain,touch_base_offline,pivot' && JSON.stringify(synth.tiersOpen) === '{"2":8,"3":9,"4":10}', `Phoenix's SYNTH opens on the forge, and is written three tiers deep: ${JSON.stringify(synth.nodes.map((n) => n.id))}`);
  const keys = { id: 'phoenix', chops: 9, nodes: [] };
  check(nodeState(practice, keys, 'arpeggio', 7).state === 'locked' && nodeState(practice, keys, 'arpeggio', 7, { ch07_weldOn: true }).state === 'open' && buyNode(practice, keys, 'four_notes', 7, { ch07_weldOn: true }).ok === false, 'before the forge SYNTH is a padlock, after it Arpeggio is for sale, and FOUR NOTES never is');
  check(grid(practice, keys, 7, { ch07_weldOn: true }).rows[2].cells[2].every((c) => c.state === 'locked' && c.reason === 'Opens in Chapter 8.'), 'SYNTH tier 2 says Chapter 8');
  check(nodeState(practice, { ...keys, nodes: ['arpeggio'] }, 'filter_sweep', 8, { ch07_weldOn: true }).state === 'open' && grid(practice, keys, 8, { ch07_weldOn: true }).rows[3].cells[2].every((c) => c.state === 'locked'), 'and in Chapter 8 it is for sale, and tier 3 is not');
  check(nodeState(practice, { ...keys, nodes: ['arpeggio', 'filter_sweep'] }, 'pivot', 9, { ch07_weldOn: true }).state === 'open', 'tier 3 opens in Chapter 9');
  // Diego's TALK column is written, and the story opens it (CS3-11 sets flags.talkUnlocked).
  const talk = practice.members.diego.find((b) => b.id === 'talk');
  check(!talk.closed && talk.opens === 'talkUnlocked' && talk.nodes.filter((n) => n.tier === 1).map((n) => n.id).join() === 'complex_starch,sincerity', `Diego's TALK column opens on flags.talkUnlocked: ${JSON.stringify(talk.nodes.map((n) => n.id))}`);
  const diego = { id: 'diego', chops: 1, nodes: [] };
  check(nodeState(practice, diego, 'sincerity', 3).state === 'locked' && nodeState(practice, diego, 'sincerity', 3).reason === 'Not yet.' && buyNode(practice, diego, 'sincerity', 3).ok === false, 'before the potatoes speak, TALK is a padlock: Not yet.');
  check(grid(practice, diego, 3).rows.every((r) => r.cells[2].length === 1 && r.cells[2][0].kind === 'closed') && grid(practice, diego, 3).branches[2].closed === true, 'and its column is drawn closed');
  const heard = { talkUnlocked: true };
  check(nodeState(practice, diego, 'sincerity', 3, heard).state === 'open' && grid(practice, diego, 3, heard).rows[1].cells[2].map((c) => c.id).join() === 'complex_starch,sincerity' && grid(practice, diego, 3, heard).rows[0].cells[2][0].help === 'TALK.', 'after, the column is open and its kit is TALK');
  check(buyNode(practice, diego, 'sincerity', 3, heard).ok === true && diego.chops === 0 && diego.nodes.join() === 'sincerity', 'one jammy buys Sincerity');

  // The page's rules (src/engine/Practice.js).
  const lucky = { id: 'lucky', chops: 0, nodes: [] };
  check(nodeState(practice, lucky, 'long_leg', 1).state === 'locked' && nodeState(practice, lucky, 'long_leg', 1).reason === 'Opens in Chapter 2.', 'in Chapter 1 tier 1 is locked: Opens in Chapter 2.');
  const broke = nodeState(practice, lucky, 'long_leg', 2);
  check(broke.state === 'open' && broke.affordable === false && broke.cost === 1 && broke.reason === 'Needs 1 jammy.', `with no jammies a tier 1 node is open and out of reach: ${JSON.stringify(broke)}`);
  check(buyNode(practice, lucky, 'long_leg', 2).ok === false && lucky.nodes.length === 0, 'and cannot be bought');
  lucky.chops = 1;
  const bought = buyNode(practice, lucky, 'long_leg', 2);
  check(bought.ok === true && lucky.chops === 0 && lucky.nodes.join() === 'long_leg' && bought.node.name === 'Long Leg', 'one jammy buys Long Leg');
  check(nodeState(practice, lucky, 'long_leg', 2).state === 'owned' && buyNode(practice, lucky, 'long_leg', 2).ok === false, 'a node is bought once');
  check(nodeState(practice, lucky, 'tupperware', 2).state === 'locked' && findNode(practice, 'lucky', 'tupperware') === null, "Lucky cannot learn Phoenix's nodes");
  const g = grid(practice, { id: 'phoenix', chops: 1, nodes: ['lock_in'] }, 2);
  check(g.branches.map((b) => b.name).join() === 'BASS,BRAIN,SYNTH' && g.rows.length === 5, 'the grid: three columns, five rows');
  check(g.rows[0].cells[0][0].kind === 'kit' && g.rows[0].cells[0][0].state === 'owned', 'tier 0 is the kit, owned');
  check(g.rows[1].cells[0].map((c) => `${c.id}:${c.state}`).join() === 'walking_line:open,lock_in:owned', `tier 1 BASS: ${g.rows[1].cells[0].map((c) => `${c.id}:${c.state}`).join()}`);
  check(g.rows[2].cells[0].map((c) => `${c.id}:${c.state}:${c.reason}`).join() === 'sub_drop:locked:Opens in Chapter 4.,security_deposit:locked:Opens in Chapter 4.', `tier 2 is written and locked until Chapter 4: ${g.rows[2].cells[0].map((c) => `${c.id}:${c.state}:${c.reason}`).join()}`);
  check(g.rows[3].cells[0].length === 2 && g.rows[4].cells[0].length === 1 && g.rows[3].cells[0].every((c) => c.kind === 'node' && c.state === 'locked' && c.reason === 'Opens in Chapter 7.') && g.rows[4].cells[0].every((c) => c.kind === 'future' && c.state === 'locked'), 'tier 3 is written and locked until Chapter 7, and tier 4 is drawn locked');
  // Tier 2 (docs/chapters/CH04_DESIGN.md "Jammies and PRACTICE"): two jammies, and a tier 1 node on the branch.
  const p4 = { id: 'phoenix', chops: 4, nodes: [] };
  check(nodeState(practice, p4, 'sub_drop', 4).state === 'locked' && nodeState(practice, p4, 'sub_drop', 4).reason === 'Needs a tier 1 BASS node.', 'in Chapter 4 a tier 2 node needs a tier 1 node on its branch');
  p4.nodes.push('lock_in');
  check(nodeState(practice, p4, 'sub_drop', 4).state === 'open' && nodeState(practice, p4, 'sub_drop', 4).cost === 2 && nodeState(practice, p4, 'officially', 4).state === 'locked', 'with one, it is open at two jammies, and the other branch is still shut');
  check(buyNode(practice, p4, 'sub_drop', 4).ok === true && p4.chops === 2 && buyNode(practice, p4, 'security_deposit', 4).ok === true && p4.chops === 0, 'four jammies buy both');
  check(g.rows.every((r) => r.cells[2].length === 1 && r.cells[2][0].kind === 'closed'), 'a closed branch is one padlock a row');
  // The story node (Chapter 5): given, never bought, and nothing on the page until it is.
  const poured = { id: 'lucky', chops: 9, nodes: [] };
  const tier0 = () => grid(practice, poured, 5).rows[0].cells[2].map((c) => `${c.kind}:${c.id || ''}:${c.state}`).join();
  check(tier0() === 'kit::owned' && buyNode(practice, poured, 'puddle', 5).ok === false, `PUDDLE is not for sale: ${tier0()}`);
  poured.nodes.push('puddle');
  check(tier0() === 'kit::owned,node:puddle:owned', `once the story has given it, it is beside the kit: ${tier0()}`);
  check(practicing(practice, [{ id: 'lucky' }, { id: 'warner' }]).map((m) => m.id).join() === 'lucky', 'Warner has no tree');
});

group('nobody sees Bajonka do anything', (check) => {
  // docs/STORY_BIBLE.md, voice rules: when Bajonka acts in a room the screen goes black. No script walks her or plays
  // one of her animations with the lights on; she can be spawned, despawned and turned, and she can sneeze off-screen.
  const isDog = (sprite) => typeof sprite === 'string' && /^bajonka(_|$)/.test(sprite);
  const dogIds = new Set();
  for (const m of Object.values(maps)) for (const e of m.entities || []) if (isDog(e.sprite)) dogIds.add(e.id);
  const collect = (cmds) => {
    for (const cmd of cmds || []) {
      if (cmd.spawn && isDog(cmd.spawn.sprite)) dogIds.add(cmd.spawn.id);
      for (const key of ['then', 'else', 'onWin', 'onLose']) if (Array.isArray(cmd[key])) collect(cmd[key]);
      if (Array.isArray(cmd.choice)) for (const opt of cmd.choice) collect(opt.then);
    }
  };
  for (const cmds of Object.values(scripts)) collect(cmds);
  // Lucky's amendment (docs/STORY_BIBLE.md, voice rules): she can do regular dog stuff where anybody can see it. This is
  // the list, by the animation's name. A new one is something any dog does.
  const DOG_STUFF = new Set(['chew']);
  const scan = (cmds, sid, dark) => {
    for (const cmd of cmds || []) {
      for (const k of ['move', 'anim', 'drop']) {
        if (k === 'anim' && cmd.anim && DOG_STUFF.has(cmd.anim.key)) continue;
        if (cmd[k] && dogIds.has(cmd[k].who)) check(dark, `script ${sid}: ${k} on Bajonka ("${cmd[k].who}") with the lights on; wrap it in a blackout`);
      }
      const inner = dark || cmd.blackout !== undefined;
      for (const key of ['then', 'else', 'onWin', 'onLose']) if (Array.isArray(cmd[key])) scan(cmd[key], sid, key === 'then' ? inner : dark);
      if (Array.isArray(cmd.choice)) for (const opt of cmd.choice) scan(opt.then, sid, dark);
    }
  };
  // The exceptions are Lucky's. The first (docs/STORY_BIBLE.md, voice rules; docs/chapters/CH04_DESIGN.md "Decided by
  // Lucky", 1): PRINCESS BAJONKA VS. PETE. The second (docs/chapters/CH05_DESIGN.md "Decided by Lucky", 1): Chapter 5's Cold War and Pete's window. These scripts, and no others, may move her with the lights on.
  // `ch09_unit3` is the amendment again (docs/chapters/CH09_DESIGN.md CS9-07): she walks over and sits down. Any dog does.
  const SEEN = new Set(['ch04_usurper', 'ch04_counter_offensive', 'ch04_friendly_fire', 'ch05_cold_war', 'ch05_blind_spot', 'ch09_unit3']);
  for (const [sid, cmds] of Object.entries(scripts)) if (!/^dev(_|\.)/.test(scriptOwner[sid]) && !SEEN.has(sid)) scan(cmds, sid, false);
});

group('Phoenix, Cyan, never says "my brain thinks"', (check) => {
  // docs/chapters/CH05_DESIGN.md "Cyan". From the flag to the end of the script, and in every script that runs after it.
  const AFTER = ['ch05_knock', 'ch05_audit', 'ch05_ticket_closed', 'ch05_sprint', 'ch05_stand_up', 'ch05_file_it', 'ch05_look_phoenix21', 'ch05_bin_bottles', 'ch05_bin_paper'];
  let lines = 0;
  const say = (cmd, sid) => {
    if (cmd.say === undefined || cmd.who !== 'phoenix') return;
    lines += 1;
    check(cmd.portrait === 'phoenix_cyan', `script ${sid}: a line of Phoenix's while Cyan has the Cyan portrait ("${cmd.say}")`);
    check(!/my brain thinks/i.test(cmd.say), `script ${sid}: "${cmd.say}"`);
  };
  const math = scripts.ch05_math || [];
  const from = math.findIndex((c) => c.set && c.set['flags.cyan'] === true);
  check(from > 0, 'ch05_math turns Phoenix');
  for (const c of math.slice(from)) say(c, 'ch05_math');
  for (const sid of AFTER) for (const c of scripts[sid] || []) say(c, sid);
  check(lines >= 4, `and there are lines to read (${lines})`);
});

group('solo', (check) => {
  // Solo mode (src/engine/Solo.js) is general. The exception that lets the player be Bajonka is not: one map in the
  // shipped game carries `solo`, and it is the copy of the apartment.
  const SOLO_MAPS = new Set(['ch04_apartment']);
  const inMap = (m, t) => Array.isArray(t) && t.length === 2 && Number.isInteger(t[0]) && Number.isInteger(t[1]) && t[1] >= 0 && t[1] < m.layers.ground.length && t[0] >= 0 && t[0] < m.layers.ground[0].length;
  for (const [id, m] of Object.entries(maps)) {
    if (!m.solo) continue;
    const so = m.solo;
    check(/^dev_/.test(id) || SOLO_MAPS.has(id), `map ${id}: carries solo, and only ${[...SOLO_MAPS].join(', ')} may`);
    check(typeof so.sheet === 'string' && !!(manifest && manifest[so.sheet]), `map ${id}: solo sheet "${so.sheet}" is in the manifest`);
    for (const alt of so.sheets || []) check(!!(manifest && manifest[alt.sheet]), `map ${id}: solo sheet "${alt.sheet}" is in the manifest`);
    check(so.start && inMap(m, [so.start.x, so.start.y]), `map ${id}: solo start is on the map`);
    const ents = new Set((m.entities || []).map((e) => e.id));
    for (const key of ['high', 'low', 'vaults']) for (const t of so[key] || []) check(inMap(m, t), `map ${id}: solo ${key} tile ${JSON.stringify(t)} is on the map`);
    const high = (t) => (so.high || []).some((h) => h[0] === t[0] && h[1] === t[1]);
    if (so.start && so.start.level === 'high') check(high([so.start.x, so.start.y]), `map ${id}: a high start stands on the high strip`);
    for (const l of so.links || []) {
      check(inMap(m, l.low) && inMap(m, l.high) && high(l.high) && !high(l.low), `map ${id}: link ${JSON.stringify(l)} joins the floor to the high strip`);
      check(['up', 'down', 'left', 'right'].includes(l.dir), `map ${id}: link dir "${l.dir}"`);
    }
    const done = new Set();
    const carried = new Set();
    for (const o of so.objectives || []) {
      check(typeof o.id === 'string' && typeof o.done === 'string' && !done.has(o.done), `map ${id}: objective ${o.id} has an id and a flag of its own`);
      done.add(o.done);
      const places = ['reach', 'face', 'on'].filter((k) => o[k] !== undefined);
      check(places.length === 1, `map ${id}: objective ${o.id} names one place (${places.join(', ') || 'none'})`);
      for (const t of o.on || []) check(inMap(m, t), `map ${id}: objective ${o.id} tile ${JSON.stringify(t)} is on the map`);
      for (const k of ['reach', 'face']) if (o[k]) check(inMap(m, o[k]), `map ${id}: objective ${o.id} ${k} is on the map`);
      if (o.script) check(!!scripts[o.script], `map ${id}: objective ${o.id} script "${o.script}" exists`);
      if (o.presses !== undefined) check(Number.isInteger(o.presses) && o.presses >= 1 && !o.reach, `map ${id}: objective ${o.id} presses`);
      if (o.needs) check(carried.has(o.needs), `map ${id}: objective ${o.id} needs "${o.needs}", which an earlier one hands her`);
      if (o.carry) carried.add(o.carry);
    }
    check((so.objectives || []).length > 0, `map ${id}: solo has objectives`);
    // The player is told what to do: every objective in the shipped map has a hint for the line at the foot of the
    // screen, short enough to fit, and the first glance says what the yellow is.
    if (!/^dev_/.test(id)) {
      for (const o of so.objectives || []) check(typeof o.hint === 'string' && o.hint.length > 0 && o.hint.length <= 22, `map ${id}: solo objective ${o.id} has a hint of 22 characters or fewer (it fits after NEXT:)`);
      for (const w of so.watchers || []) check(typeof w.warn === 'string' && w.warn.length > 0, `map ${id}: watcher ${w.id} has a warn line`);
    }
    // Nothing in the sequence is drawn as a placeholder: what she carries and what is thrown are in the manifest.
    if (so.carrySheet) check(!!(manifest && manifest[so.carrySheet]), `map ${id}: solo carrySheet "${so.carrySheet}" is in the manifest`);
    if (so.throws && so.throws.sprite) check(!!(manifest && manifest[so.throws.sprite]), `map ${id}: thrown sprite "${so.throws.sprite}" is in the manifest`);
    for (const w of so.watchers || []) {
      check(ents.has(w.id), `map ${id}: watcher "${w.id}" is an entity of the map`);
      check(Array.isArray(w.every) && w.every.length === 2 && w.every[0] <= w.every[1] && w.every[0] > 0, `map ${id}: watcher ${w.id} every`);
      for (const t of (Array.isArray(w.cone) ? w.cone : [])) check(inMap(m, t), `map ${id}: watcher ${w.id} cone tile ${JSON.stringify(t)} is on the map`);
      if (w.cone && !Array.isArray(w.cone)) check(['up', 'down', 'left', 'right'].includes(w.cone.dir) && Number.isInteger(w.cone.range) && w.cone.range > 0, `map ${id}: watcher ${w.id} cone is a direction and a range`);
      if (w.look) {
        const sheet = ((m.entities || []).find((e) => e.id === w.id) || {}).sprite;
        const anims = (manifest && manifest[sheet] && manifest[sheet].anims) || [];
        check(anims.some((a) => a.key === `${sheet}_${w.look}`), `map ${id}: watcher ${w.id} look "${w.look}" is an animation of ${sheet}`);
      }
      if (w.first) check(!!scripts[w.first], `map ${id}: watcher ${w.id} script "${w.first}" exists`);
    }
    if (so.pull) check(ents.has(so.pull.id) && (!so.pull.script || !!scripts[so.pull.script]), `map ${id}: solo pull resolves`);
    if (so.throws) {
      const th = so.throws;
      check(ents.has(th.from) && ents.has(th.off), `map ${id}: throws from and off are entities of the map`);
      for (const t of [...(th.land || []), th.bag]) check(inMap(m, t), `map ${id}: throws tile ${JSON.stringify(t)} is on the map`);
      if (th.look) check(!!scripts[th.look], `map ${id}: throws look script "${th.look}" exists`);
    }
  }
});

// ---------------------------------------------------------------------------------------------
group('chapter 3 engine', (check) => {
  // Small type: the sheet has one 6x8 cell for every character src/ui/SmallType.js names (it imports Phaser, so its
  // text is read here, the way the battle backgrounds are).
  const src = readFileSync(path.join(ROOT, 'src', 'ui', 'SmallType.js'), 'utf8');
  const ascii = Number((src.match(/SMALL_CHARS = `\$\{Array\.from\(\{ length: (\d+) \}/) || [])[1]);
  const extra = [...((src.match(/SMALL_CHARS = `\$\{[^`]*\}([^`]*)`/) || [])[1] || '')].length;
  const cellW = Number((src.match(/SMALL_W = (\d+)/) || [])[1]);
  const cellH = Number((src.match(/SMALL_H = (\d+)/) || [])[1]);
  check(ascii === 95 && extra === 1, `SmallType.js names printable ASCII and the ellipsis (${ascii} + ${extra})`);
  const font = manifest && manifest.font_small;
  check(!!font && font.type === 'spritesheet', 'font_small is in the manifest');
  if (font) check(font.frames === ascii + extra && font.frameWidth === cellW && font.frameHeight === cellH, `font_small has a ${cellW}x${cellH} cell for each of the ${ascii + extra} characters: ${font.frames} of ${font.frameWidth}x${font.frameHeight}`);

  // The TABS page (src/data/tabs.json, src/engine/Tabs.js): every tab and credit resolves, and a save reads right.
  check(Number.isInteger(tabs.chapters) && tabs.chapters === 12, `tabs.json: twelve chapters of liner notes (${tabs.chapters})`);
  const tabIds = new Set();
  for (const t of tabs.tabs || []) {
    check(typeof t.id === 'string' && !tabIds.has(t.id), `tab ${t.id}: an id of its own`); tabIds.add(t.id);
    check(Number.isInteger(t.chapter) && t.chapter >= 1 && t.chapter <= tabs.chapters, `tab ${t.id}: chapter ${t.chapter}`);
    check(typeof t.name === 'string' && t.name.length > 0 && t.name.length <= 20 && typeof t.from === 'string' && typeof t.line === 'string', `tab ${t.id}: a name of 20 or fewer, where it came from and its line`);
    check(typeof t.held === 'string' || typeof t.item === 'string', `tab ${t.id}: held by a flag or by an item`);
    for (const cond of [t.held, t.done]) if (cond !== undefined) { try { tokenize(cond); } catch (err) { check(false, `tab ${t.id}: condition parse: ${err.message}`); } }
    if (t.item !== undefined) check(!!items[t.item] && items[t.item].type === 'key', `tab ${t.id}: item "${t.item}" is a key item`);
  }
  const creditChapters = new Set();
  for (const c of tabs.credits || []) {
    check(Number.isInteger(c.chapter) && c.chapter >= 1 && c.chapter <= tabs.chapters && !creditChapters.has(c.chapter), `credit for chapter ${c.chapter}: one a chapter`); creditChapters.add(c.chapter);
    check(!!items[c.item] && items[c.item].type === 'key', `credit for chapter ${c.chapter}: item "${c.item}" is a key item`);
    check(typeof c.text === 'string' && c.text.length > 0 && c.text === items[c.item]?.desc, `credit for chapter ${c.chapter}: its line is the item's description`);
  }
  const fresh = new GameState({ characters, items, equipment, start }, null).newGame();
  const none = tabsPage(fresh, tabs);
  check(none.any === false && none.tabs.length === 0 && none.found === 0 && none.credits.length === 12 && none.credits.every((c) => c.text === null), 'a new game has no TABS page: no tab, and twelve blanks');
  fresh.set('flags.ch02_valetTaken', true);
  fresh.inventory.add('credit_ch03', 1);
  fresh.inventory.add('tab_overdue', 1);
  const some = tabsPage(fresh, tabs);
  check(some.any === true && some.tabs.map((t) => t.id).join() === 'valet,overdue' && some.tabs.every((t) => t.done === false), `a tab is held by its flag or by its item, in chapter order: ${some.tabs.map((t) => t.id)}`);
  check(some.found === 1 && some.credits[2].text === items.credit_ch03.desc && some.credits[0].text === null && some.credits[1].text === null, 'a credit sits on its chapter\'s line, with blanks above it');
  fresh.set('flags.ch02_valetDone', true);
  check(tabsPage(fresh, tabs).tabs.find((t) => t.id === 'valet').done === true, 'a settled tab is marked done');
  // The one potato the band fights. The bible's rule is no potato enemies; the Great Tuber is the brief's mid-boss and
  // the one exception (docs/chapters/CH03_DESIGN.md, "The rule: the potatoes are people"). It has no HP, nothing it
  // does is an attack, and it is won by talking to it.
  const potatoes = Object.keys(enemies).filter((id) => /potato|spud|tuber/i.test(id) || /potato|spud|tuber/i.test(enemies[id].name || ''));
  const gt = enemies.great_tuber || {};
  check(potatoes.join() === 'great_tuber', `the Great Tuber is the only potato enemy: ${potatoes.join(', ')}`);
  check(!!gt.bar && !!gt.talk && Object.values(gt.skills || {}).every((sk) => !sk.pow), 'it has a bar and no HP, it can be talked to, and none of its moves is an attack');
  check(Object.values(encounters).filter((e) => (e.enemies || []).some((x) => potatoes.includes(typeof x === 'string' ? x : x.id))).every((e) => (e.only || []).join() === 'diego'), 'and only Diego ever faces it');

  // The pitch (engine/Networking.js): six prompts, each with a sincere and a jargon reply; the honest answer wins it.
  check(Pitch.PROMPTS.length === 6 && Pitch.PROMPTS.every((p) => p.says && p.sincere && p.jargon), 'networking: six prompts, each with a sincere and a jargon reply');
  const pitchText = [...Pitch.PROMPTS.flatMap((p) => [p.says, p.sincere, p.jargon]), ...Pitch.SINCERE_REACTIONS, Pitch.JARGON_REACTION, Pitch.SILENCE_REACTION, Pitch.MERCY_LINE];
  check(pitchText.every((t) => !/\u2014/.test(t) && !/\bjars?\b/i.test(t)), 'networking: no em-dash, and not the word');
  check(Array.from({ length: 12 }, (_, n) => Pitch.sincereGain(n)).every((g) => g >= 18 && g <= 25), 'networking: a sincere reply raises the bar 18 to 25');
  const play = (kinds) => { let roi = Pitch.ROI_START; let n = 0; for (const k of kinds) { if (roi >= Pitch.ROI_FULL || n >= Pitch.MAX_EXCHANGES) break; roi = Pitch.pitchStep(roi, k, n); n++; } return { roi, n }; };
  const honest = play(Array(10).fill('sincere'));
  check(honest.roi === 100 && honest.n === 4, `networking: four sincere replies fill the bar from 20 (${honest.roi} in ${honest.n})`);
  const jargon = play(Array(10).fill('jargon'));
  check(jargon.roi === 0 && jargon.n === 10, `networking: ten jargon replies never fill it (${jargon.roi}); the mercy line does`);
  const silent = play(Array(10).fill('silence'));
  check(silent.roi === 70 && silent.n === 10, `networking: ten silences hold it at 70 (${silent.roi})`);
  const learned = play(['jargon', 'sincere', 'sincere', 'sincere', 'sincere', 'sincere']);
  check(learned.roi === 100 && learned.n <= 6, `networking: a jargon reply and then the truth still fills it (${learned.n} exchanges)`);
  check(Pitch.pitchReaction('sincere', 0) === 'Wow.' && Pitch.pitchReaction('sincere', 9) === Pitch.SINCERE_REACTIONS[3], 'networking: his answers to sincerity climb and hold');
  check([0, 1, 2, 3].every((n) => Pitch.pitchReplies(n)[2].label === '...') && Pitch.pitchReplies(0)[0].kind === 'sincere' && Pitch.pitchReplies(1)[0].kind === 'jargon', 'networking: the sincere reply swaps with the jargon every other prompt; "..." is last');

  // Forced WEAR (CS3-22) and its return at the curtain: the turtleneck goes on three, and what each wore comes back.
  const worn = new GameState({ characters, items, equipment, start }, null).newGame();
  for (const id of ['phoenix', 'diego']) worn.party.add(id);
  const tee = Object.keys(equipment).find((id) => equipment[id].slot === 'wear' && (equipment[id].who || []).includes('lucky') && !equipment[id].locked);
  if (tee) worn.party.equip('lucky', tee);
  const wr = new EventRunner({ scripts: {}, state: worn, explore: {}, characters });
  wr.cmd_give({ item: 'black_turtleneck', equip: ['lucky', 'phoenix', 'diego'], toast: false });
  check(['lucky', 'phoenix', 'diego'].every((id) => worn.party.get(id).equip.wear === 'black_turtleneck'), 'forced WEAR: the turtleneck is on all three');
  check(!tee || (worn.inventory.count(tee) === 1 && worn.vars[wornBeforeVar('lucky', 'wear')] === tee), `forced WEAR: what Lucky wore (${tee}) is in the bag and remembered`);
  check(isLocked(equipment.black_turtleneck, worn.flags) && !isLocked(equipment.black_turtleneck, { splatter: true }), 'the turtleneck is locked until SPLATTER');
  wr.cmd_take({ item: 'black_turtleneck', from: 'lucky' });
  check(worn.party.get('lucky').equip.wear === (tee || null) && (!tee || worn.inventory.count(tee) === 0) && worn.vars[wornBeforeVar('lucky', 'wear')] === undefined, 'take ... from: the turtleneck comes off Lucky and what they wore goes back on');
  check(equipment.black_turtleneck.portraitAs?.lucky === 'lucky_collar' && equipment.black_turtleneck.portraitStrip?.phoenix === 'collar_strip' && equipment.black_turtleneck.portraitStrip?.diego === 'collar_strip', 'in disguise: Lucky\'s collar portrait, and the strip on Phoenix and Diego');
  // Sticky's save-point bench (E3-20): TINKER once, then Challah whenever the bag has no loaf.
  const save = JSON.stringify(scripts.ch03_save || []);
  check(/red_strat_tinkered/.test(save) && /flags\.ch03_tinkered/.test(save) && /inventory\.has\('challah'\)/.test(save), 'ch03_save: TINKER once and Challah when the bag holds none');
});

group('canon (chapter 2)', (check) => {
  // Every string a player can read in Chapter 2's own data: its scripts, maps and speakers, the PRACTICE page, and
  // the items, gear, riffs and enemies the chapter adds.
  const strings = [];
  const walk = (v, where) => {
    if (typeof v === 'string') strings.push({ text: v, where });
    else if (Array.isArray(v)) v.forEach((x) => walk(x, where));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${where}.${k}`);
  };
  const says = [];
  const collect = (cmds, id) => {
    for (const cmd of cmds || []) {
      if (!cmd || typeof cmd !== 'object') continue;
      if (cmd.say !== undefined) says.push({ who: cmd.who || 'narrator', text: typeof cmd.say === 'string' ? cmd.say : (cmd.say.text || ''), id });
      for (const key of ['then', 'else', 'onWin', 'onLose']) if (Array.isArray(cmd[key])) collect(cmd[key], id);
      if (Array.isArray(cmd.choice)) for (const opt of cmd.choice) collect(opt.then, id);
    }
  };
  for (const f of readdirSync(path.join(DATA, 'scripts')).filter((n) => n.startsWith('ch02_'))) {
    const table = readJson(path.join(DATA, 'scripts', f));
    walk(table, f);
    for (const [id, cmds] of Object.entries(table)) collect(cmds, id);
  }
  for (const f of readdirSync(path.join(DATA, 'maps')).filter((n) => n.startsWith('ch02_'))) {
    const m = readJson(path.join(DATA, 'maps', f));
    walk({ name: m.name, entities: m.entities, triggers: m.triggers }, f);
  }
  walk(readJson(path.join(DATA, 'npcs', 'ch02.json')), 'npcs/ch02.json');
  walk(readJson(path.join(DATA, 'practice.json')), 'practice.json');
  const riffs = readJson(path.join(DATA, 'riffs.json'));
  const ch2Enemies = [...new Set(Object.entries(encounters).filter(([id]) => id.startsWith('ch02_')).flatMap(([, e]) => (e.enemies || []).map((x) => (typeof x === 'string' ? x : x.id))))];
  for (const id of ch2Enemies) walk(enemies[id], `enemies.${id}`);
  for (const id of ['the_mohawk', 'left_behind_offset', 'left_behind_thunderbird', 'feed_trough_cab', 'work_gloves', 'potato_belt_sticker', 'my_other_van_sticker', 'red_strat', 'warner_sticks', 'rat_fight_tee']) walk(equipment[id], `equipment.${id}`);
  for (const id of ['tupperware', 'rebar_corn_dog', 'raw_cosmic_potatoes', 'eviction_warning', 'damage_number']) walk(items[id], `items.${id}`);
  for (const [id, r] of Object.entries(riffs)) if (['diego', 'warner'].includes(r.who) || r.node || r.flag === 'guitarSwing') walk(r, `riffs.${id}`);
  for (const id of ['diego', 'warner']) walk(characters.characters[id], `characters.${id}`);
  check(strings.length > 900 && says.length > 200, `the sweep found the chapter: ${strings.length} strings, ${says.length} lines`);

  // Brian is not in this chapter, and the word never appears anywhere.
  const jar = strings.filter((x) => /\bjars?\b/i.test(x.text));
  check(jar.length === 0, `no Chapter 2 string contains the word: ${JSON.stringify(jar.slice(0, 3))}`);
  // Ryan never comes back: no line of his, and his name is said once, cut off.
  const named = strings.filter((x) => /ryan/i.test(x.text) && !/\.sprite$|\.sheet$|\.who$|\.id$/.test(x.where));
  check(named.length === 1 && named[0].text === 'So, uh. Ryan', `Ryan's name appears once, in Warner's cut-off line: ${JSON.stringify(named)}`);
  check(!says.some((l) => /^ryan/.test(l.who)), 'Ryan has no line and no caption');
  check(says.filter((l) => l.text === 'So, uh. Ryan').every((l) => l.who === 'warner'), 'the cut-off line is Warner\'s');
  // Bajonka never speaks as a dog.
  check(!says.some((l) => /bajonka/.test(l.who)), 'Bajonka has no line');
  // Lucky's Mom is never on screen, and nobody from the old band has a name to say.
  check(!strings.some((x) => /\.sprite$|\.sheet$/.test(x.where) && /mom/i.test(x.text)), 'no sprite of Lucky\'s Mom');
  // No potato enemies: the potatoes are cargo.
  check(ch2Enemies.length >= 10 && ch2Enemies.every((id) => !/potato|spud|tuber/i.test(id) && !/potato|spud|tuber/i.test(enemies[id].name || '')), `nothing the band fights is a potato: ${ch2Enemies.join(', ')}`);
  // Nobody writes an em-dash into the game's text.
  const dashes = strings.filter((x) => x.text.includes('—'));
  check(dashes.length === 0, `no em-dash in Chapter 2's text: ${JSON.stringify(dashes.slice(0, 3))}`);
});

// ---------------------------------------------------------------------------------------------
// Battle backgrounds: a fight's background is the map's `battleBackground`, unless the encounter is a set piece that
// names its own. Every name has to be a pattern or an alias in src/ui/BattleBackground.js (which imports Phaser, so
// the names are read from its source), and every map a player can fight on has one that is not the generic street.
group('the NEXT line', (check) => {
  const COLS = 30;
  const lines = (hint) => { const out = ['']; for (const w of `NEXT: ${hint}`.split(' ')) { const c = out[out.length - 1]; if (c && c.length + 1 + w.length > COLS) out.push(w); else out[out.length - 1] = c ? `${c} ${w}` : w; } return out; };
  const size = (m) => { const L = Array.isArray(m.layers) ? m.layers[0] : Object.values(m.layers)[0]; const rows = Array.isArray(L) ? L : (L.rows || L.data || []); return [rows[0] ? rows[0].length : 0, rows.length]; };
  const state = new GameState({ characters, items, equipment, start }, null).newGame();
  for (const [id, m] of Object.entries(maps)) {
    if (m.next === undefined) continue;
    check(Array.isArray(m.next) && m.next.length > 0, `map ${id}: next is a list`);
    // On a map with a button (`onConfirm`) a hint with no arrow is about the button, so it has to name the key.
    if (m.onConfirm) for (const e of m.next) check(!e.hint || e.at || /\bPress Z\b/.test(e.hint), `map ${id}: "${e.hint}" has no arrow, so it says which key`);
    const [w, h] = size(m);
    for (const [i, e] of (m.next || []).entries()) {
      if (e.if !== undefined) { try { evaluate(e.if, state); } catch (err) { check(false, `map ${id}: next[${i}].if: ${err.message}`); } }
      if (e.hint === null) { check(e.if !== undefined && e.at === undefined, `map ${id}: next[${i}] is silent on purpose, and says when`); continue; }
      check(typeof e.hint === 'string' && e.hint.length > 0 && lines(e.hint).length <= 2, `map ${id}: next[${i}] fits two lines ("${e.hint}")`);
      check(e.at === undefined || (Array.isArray(e.at) && e.at[0] >= 0 && e.at[0] < w && e.at[1] >= 0 && e.at[1] < h), `map ${id}: next[${i}].at is on the map`);
    }
  }
  // Nobody is in two places: an NPC drawn as one of the band says who it is, so the follower is put away (`member`).
  for (const [id, m] of Object.entries(maps)) {
    if (m.followers === false || id.startsWith('dev_')) continue;
    for (const e of m.entities || []) {
      const who = ['phoenix', 'diego', 'sticky', 'warner', 'shannon'].find((n) => e.sprite === n || String(e.sprite).startsWith(`${n}_`));
      if (!who || e.id === who) continue;
      check(e.member === who, `map ${id}: ${e.id} is ${who}, and says so ("member")`);
    }
  }
  // Chapter 4's spine: wherever the band can stand on the festival maps, the line says where to go next.
  const shows = (mapId, flags) => {
    const s = new GameState({ characters, items, equipment, start }, null).newGame();
    for (const [k, v] of Object.entries(flags)) s.set(`flags.${k}`, v);
    return (maps[mapId].next || []).find((e) => e.if === undefined || evaluate(e.if, s)) || null;
  };
  const spine = [
    ['ch04_strip', { ch04_signed: true, ch04_kaboom: true }],
    ['ch04_grounds', { ch04_signed: true, ch04_kaboom: true }],
    ['ch04_backstage', { ch04_signed: true, ch04_kaboom: true }],
    ['ch04_backstage', { ch04_signed: true, ch04_kaboom: true, ch04_sawRig: true }],
    ['ch04_side_stage', { ch04_signed: true, ch04_kaboom: true, ch04_sawRig: true }],
    ['ch04_backstage', { ch04_roundOne: true, ch04_midpoint: true }],
    ['ch04_grounds', { ch04_roundOne: true, ch04_midpoint: true }],
    ['ch04_lot', { ch04_roundOne: true, ch04_midpoint: true }],
    ['ch04_main_stage', { ch04_roundOne: true, ch04_midpoint: true, ch04_sawJudges: true }],
    ['ch04_grounds', { ch04_roundOne: true, ch04_midpoint: true, ch04_sawJudges: true }],
    ['ch04_backstage', { ch04_roundOne: true, ch04_midpoint: true, ch04_sawJudges: true }],
    ['ch05_apartment', { ch05_harvest: true }],
    ['ch05_apartment', { ch05_furDone: true }],
    ['ch05_hall', {}],
    ['ch05_hall', { ch05_furDone: true }],
    ['ch05_closet', { ch05_furDone: true }],
    ['ch05_hall', { ch05_furDone: true, ch05_hummed: true, ch05_puddle: true }],
    ['ch05_apartment', { ch05_furDone: true, ch05_hummed: true, ch05_puddle: true }],
    ['ch05_apartment', { ch05_hummed: true, ch05_day21: true, ch05_loophole: true }],
    ['ch05_stairs', { ch05_day21: true, ch05_loophole: true }],
    ['ch05_stairs', { ch05_day21: true, ch05_loophole: true, ch05_recycled: true }],
    ['ch05_downstairs', { ch05_puddle: true }],
    ['ch05_apartment', { ch05_furDone: true, ch05_hummed: true, ch05_day21: true, ch05_loophole: true, ch05_recycled: true, ch05_day29: true, ch05_plate: true }],
    ['ch05_hall', { ch05_furDone: true, ch05_hummed: true, ch05_day21: true, ch05_plate: true }],
    ['ch05_apartment', { ch05_furDone: true, ch05_loophole: true, ch05_day29: true, ch05_plate: true, ch05_filed: true, ch05_finalMinute: true }],
    ['ch06_apartment', { ch06_leanTaught: true }],
    ['ch06_apartment', { ch06_leanTaught: true, ch06_depositHeld: true, ch06_patched: true, ch06_scraped: true, ch06_receipt: true }],
    ['ch06_hall', { ch06_leanTaught: true }],
    ['ch06_hall', { ch06_leanTaught: true, ch06_depositHeld: true }],
    ['ch06_closet', { ch06_leanTaught: true, ch06_depositHeld: true }],
    ['ch06_stairs', { ch06_leanTaught: true }],
    ['ch06_stairs', { ch06_leanTaught: true, cleared_ch06_landing: true }],
    ['ch06_stairs', { ch06_leanTaught: true, cleared_ch06_landing: true, cleared_ch06_spin_cycle: true }],
    ['ch06_stairs', { ch06_leanTaught: true, cleared_ch06_landing: true, cleared_ch06_spin_cycle: true, ch06_noticeSeen: true, ch06_adjusted: true }],
    ['ch06_roof', { ch06_golem: true, ch06_broadcast: true }],
    ['ch06_asteroid', { ch06_debris: true }],
  ];
  for (const [mapId, flags] of spine) {
    const e = shows(mapId, flags);
    check(!!e, `${mapId} with ${Object.keys(flags).join(', ')}: NEXT says ${e ? `"${e.hint}"` : 'nothing'}`);
  }
  check(!shows('ch05_apartment', { ch05_day29: true, ch05_plate: true, ch05_filed: true, ch05_finalMinute: true, ch05_served: true, ch05_drained: true })?.hint, 'three seconds left: NEXT is blank, and nobody has to say it');
  check(!shows('ch06_asteroid', { ch06_debris: true, ch06_guitarLost: true })?.hint, 'after the case, nothing tells Lucky where to go');
  check(/dust cover/.test((shows('ch04_backstage', { ch04_kaboom: true }) || {}).hint || ''), 'backstage before the riser: the dust cover opens the wings, and NEXT says so');
  check(!shows('ch04_grounds', { ch04_roundOne: true, ch04_midpoint: true, ch04_sawJudges: true, ch04_finalStarted: true }), 'after the final starts, the festival says nothing');
});

group("Phoenix's apartment is one room", (check) => {
  // Four maps, one apartment (docs/DESIGN.md, `apartment`). Walls, doors, window, posters, kitchen and radiator stay
  // where they are from Chapter 1 to Chapter 6. The furniture moves; so do the bills, which come down when the rent is paid.
  const IDS = ['apartment', 'ch04_apartment', 'ch05_apartment', 'ch06_apartment'];
  const FIXED = /^(wall_plaster|wall_plaster_top|wall_poster_[abc]|window|bathroom_door|doorway|linoleum|counter|counter_corner|fridge|radiator|cabinet)$/;
  const fixture = (id, x, y) => {
    const m = maps[id];
    for (const name of ['deco', 'ground']) {
      let t = m.legend[(m.layers[name]?.[y] || '')[x]];
      if (!t) continue;
      if (/^window_/.test(t)) t = 'window';
      if (/^wall_bills_/.test(t)) t = 'wall_plaster';
      if (t === 'shelf' && y === 1) t = 'cabinet'; // over the kitchen; the one on the floor is Lucky's bin
      if (FIXED.test(t)) return t;
    }
    return 'floor';
  };
  for (const id of IDS.slice(1)) for (let y = 0; y < 14; y++) for (let x = 0; x < 16; x++) {
    const was = fixture('apartment', x, y), is = fixture(id, x, y);
    check(was === is, `${id} (${x},${y}): ${is}, and it is ${was} in Chapter 1`);
  }
});

// ---------------------------------------------------------------------------------------------
// Chapter 6 (docs/chapters/CH06_DESIGN.md "Tests").

group('the lean leaves a way through', (check) => {
  // Every map that leans, in every state its loose things can be in: the player can get to every door and everything
  // that can be read, and is never shut in. "Eventually" is a few low notes. Enemies are walked into, so they are floor.
  const DIRS4 = [[0, 1], [0, -1], [1, 0], [-1, 0]];
  const FLAGS = {
    ch06_apartment: [{}, { ch06_depositHeld: true, ch06_kicked: true }, { ch06_depositHeld: true, ch06_kicked: true, ch06_patched: true }],
    ch06_hall: [{}], ch06_stairs: [{}, { ch06_adjusted: true, ch06_noticeSeen: true }],
  };
  const leaning = Object.entries(maps).filter(([id, m]) => m.lean && !/^dev/.test(id));
  check(leaning.length === 3 && leaning.every(([id]) => FLAGS[id]), `the maps that lean: ${leaning.map(([id]) => id).join()}`);
  for (const [id, m] of leaning) for (const extra of FLAGS[id] || []) {
    const tag = `${id}${Object.keys(extra).length ? ` (${Object.keys(extra).join(', ')})` : ''}`;
    const state = new GameState({ characters, items, equipment, start }, null).newGame();
    Object.assign(state.flags, { ch6Started: true, ch06_ampsUp: true, ch06_leanTaught: true, cleared_ch06_landing: true, cleared_ch06_spin_cycle: true, ...extra });
    check(evaluate(m.lean.condition, state), `${tag}: it leans`);
    const width = m.layers.ground[0].length, height = m.layers.ground.length;
    const solid = new Uint8Array(width * height);
    for (const name of ['ground', 'deco']) (m.layers[name] || []).forEach((row, y) => [...row].forEach((ch, x) => { const t = ch !== ' ' && manifest[m.tileset].tiles[m.legend[ch]]; if (t && t.solid) solid[y * width + x] = 1; }));
    const here = (m.entities || []).filter((e) => e.condition === undefined || evaluate(e.condition, state));
    const box = (e) => { const [w, h] = e.footprint || [e.w || 1, 1]; const out = []; for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) out.push([e.x + i, e.y - j]); return out; };
    const loose = here.filter((e) => e.loose), fixed = here.filter((e) => !e.loose && e.type !== 'exit' && e.type !== 'trigger' && e.type !== 'enemy' && e.solid !== false);
    const doors = here.filter((e) => e.type === 'exit');
    const shut = new Set(fixed.flatMap(box).map((p) => p.join()));
    const wall = (x, y) => x < 0 || y < 0 || x >= width || y >= height || !!solid[y * width + x] || shut.has(`${x},${y}`);
    // The two states it settles into (and the one it starts in).
    const floors = [{ down: m.lean.start, at: loose.map((e) => ({ id: e.id, x: e.x, y: e.y, w: e.w || 1, h: 1 })) }];
    const noDoor = (x, y) => wall(x, y) || doors.some((d) => x >= d.x && x < d.x + (d.w || 1) && y >= d.y && y < d.y + (d.h || 1));
    for (let n = 0; n < 5; n++) {
      const prev = floors[floors.length - 1], down = flipped(prev.down);
      const to = slideAll(prev.at, [], down, noDoor).things;
      floors.push({ down, at: prev.at.map((t) => ({ ...t, x: to.get(t.id).x, y: to.get(t.id).y })) });
    }
    const flood = (floor, seeds) => {
      const full = new Set(floor.at.flatMap((t) => box({ ...t, footprint: null })).map((p) => p.join()));
      const out = new Set(seeds.filter((s) => { const [x, y] = s.split(',').map(Number); return !wall(x, y) && !full.has(s); }));
      const q = [...out];
      while (q.length) { const [x, y] = q.pop().split(',').map(Number); for (const [dx, dy] of DIRS4) { const k = `${x + dx},${y + dy}`; if (!out.has(k) && !wall(x + dx, y + dy) && !full.has(k)) { out.add(k); q.push(k); } } }
      return { out, full };
    };
    const ins = [m.spawn, ...Object.values(maps).flatMap((o) => (o.entities || []).filter((e) => e.type === 'exit' && e.to && e.to.map === id).map((e) => e.to))].filter((p) => !wall(p.x, p.y)).map((p) => `${p.x},${p.y}`); // a door you cannot have come through yet is not a way in
    const beside = (e, set) => box(e).some(([x, y]) => set.has(`${x},${y}`) || DIRS4.some(([dx, dy]) => set.has(`${x + dx},${y + dy}`)));
    for (const from of new Set(ins)) {
      let at = [from];
      const met = new Set();
      for (const floor of floors) {
        const { out } = flood(floor, at);
        at = [...out];
        for (const e of [...fixed.filter((x) => x.script), ...doors]) if (beside(e, out)) met.add(e.id);
        for (const e of floor.at) if (beside(e, out)) met.add(e.id);
      }
      const missed = [...fixed.filter((e) => e.script), ...doors, ...loose].filter((e) => !met.has(e.id)).map((e) => e.id);
      check(missed.length === 0, `${tag}: from ${from}, everything can be got to; not: ${missed.join()}`);
    }
    // Wherever the player is standing when the floor settles, a door is a few notes away.
    const last = floors.length - 1;
    for (let i = last - 1; i <= last; i++) {
      const open = [];
      const full = new Set(floors[i].at.flatMap((t) => box({ ...t, footprint: null })).map((p) => p.join()));
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (!wall(x, y) && !full.has(`${x},${y}`)) open.push(`${x},${y}`);
      const reach = flood(floors[i], ins.map(String)).out;
      const stuck = open.filter((k) => !reach.has(k)).filter((k) => { let at = [k]; for (const f of [floors[i], floors[i === last ? last - 1 : last], floors[i]]) at = [...flood(f, at).out]; return !doors.some((d) => beside(d, new Set(at))); });
      const real = stuck.filter((k) => flood({ at: [] }, ins).out.has(k));
      check(real.length === 0, `${tag}: nobody is shut in when it leans ${floors[i].down}: ${real.slice(0, 6).join(' ')}`);
    }
  }
});

group('canon (chapter 6)', (check) => {
  const says = [];
  const strings = [];
  const walk = (v, where) => { if (typeof v === 'string') strings.push({ text: v, where }); else if (Array.isArray(v)) v.forEach((x) => walk(x, where)); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${where}.${k}`); };
  const collect = (cmds, id) => {
    for (const cmd of cmds || []) {
      if (cmd.say !== undefined) says.push({ who: cmd.who || 'narrator', text: cmd.say, id });
      for (const key of ['then', 'else', 'onWin', 'onLose']) if (Array.isArray(cmd[key])) collect(cmd[key], id);
      if (Array.isArray(cmd.choice)) for (const opt of cmd.choice) collect(opt.then, id);
    }
  };
  for (const [id, cmds] of Object.entries(scripts)) if (id.startsWith('ch06_')) { collect(cmds, id); walk(cmds, id); }
  for (const [id, m] of Object.entries(maps)) if (id.startsWith('ch06_')) walk({ name: m.name, next: m.next, entities: m.entities }, id);
  for (const id of ['moving_dolly', 'exit_sign', 'loose_washer', 'claims_adjuster', 'kurt']) { check(!!enemies[id], `enemy ${id}`); walk(enemies[id], `enemies.${id}`); }
  check(says.length > 90, `the sweep found the chapter: ${says.length} lines`);
  const battle = readFileSync(path.join(ROOT, 'src', 'engine', 'battle', 'scripts', 'ch06.js'), 'utf8');
  const has = (who, text) => says.some((l) => l.who === who && l.text === text);
  // The comic, word for word (docs/comic-outlines/).
  for (const [who, text] of [
    ['diego', 'Did I do that?'],
    ['lucky', 'God does not want an apartment in Minneapolis!'],
    ['lucky', 'Bajonka... where is the case? Where is my guitar?'],
    ['phoenix', 'My brain thinks the landlord is going to claim this was our fault. We are never getting that deposit back.'],
    ['lucky', "Get the synth in the pod. We're finding Laserstein. And we're getting a new guitar."],
  ]) check(has(who, text), `${who}: "${text}"`);
  check(says.some((l) => l.who === 'laserstein' && l.text.startsWith('God wants the real estate cleared.')), 'laserstein: the real estate');
  check(battle.includes('Man. Listen to that LOW END.') && battle.includes('The next snare hit is in fifteen minutes. Sticky is trying to wait.'), 'the comic, in the Duel');
  // The sign on the other roof is read by whoever walks up to it, and nobody says what it says (Chapter 9 needs it).
  const sign = strings.filter((x) => /vanguard records|litigation|servers/i.test(x.text));
  check(sign.length === 1 && sign[0].where.startsWith('ch06_look_records') && !says.some((l) => /records|litigation|server/i.test(l.text)), `the records sign is one insert: ${JSON.stringify(sign)}`);
  check(!says.some((l) => /bajonka/.test(l.who)), 'Bajonka has no line');
  // Nobody has said how the pod was started, and nobody asks (docs/STORY_BIBLE.md, the voice rules).
  check(!strings.some((x) => /hot-?wir/i.test(x.text)), 'nobody mentions the pod being started');
  check(!strings.some((x) => /\bjars?\b/i.test(x.text)), 'the word is not in Chapter 6');
  check(!says.some((l) => /ryan/i.test(l.who) || /ryan/i.test(l.text)), 'Ryan is not in Chapter 6');
  const dashes = strings.filter((x) => x.text.includes('—') || x.text.includes('–'));
  check(dashes.length === 0, `no em-dash in Chapter 6's text: ${JSON.stringify(dashes.slice(0, 3))}`);
  // After ONE MORE CHORD, Lucky has nothing to say to a machine: two lines, one to a dog and one to the band.
  const after = ['ch06_intermission', 'ch06_card', 'ch06_debris', 'ch06_quiet', 'ch06_quiet_sticky', 'ch06_look_edge', 'ch06_search_couch', 'ch06_search_synth', 'ch06_search_pod', 'ch06_ask_her', 'ch06_case', 'ch06_deposit_back', 'ch06_resolve'];
  check(after.every((id) => scripts[id]), `the scripts after the chord exist: ${after.filter((id) => !scripts[id]).join()}`);
  check(says.filter((l) => after.includes(l.id) && l.who === 'lucky').length === 2, 'Lucky speaks twice after the chord');
});

// An enemy that fights with no script has to write its own win down, or it is back the next time the map loads.
group('enemies stay beaten', (check) => {
  for (const [id, m] of Object.entries(maps)) {
    if (id.startsWith('dev_')) continue;
    for (const e of m.entities || []) if (e.type === 'enemy' && !e.script) check(!!e.setOnWin && String(e.condition || '').includes(`!${e.setOnWin}`), `${id}: ${e.id} is still there after it is beaten`);
  }
});

// Chapter 8, as far as it is built (docs/chapters/CH08_DESIGN.md).
group('canon (chapter 8)', (check) => {
  const says = [];
  const strings = [];
  const walk = (v, where) => { if (typeof v === 'string') strings.push({ text: v, where }); else if (Array.isArray(v)) v.forEach((x) => walk(x, where)); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${where}.${k}`); };
  const collect = (cmds, id) => {
    for (const cmd of cmds || []) {
      if (cmd.say !== undefined) says.push({ who: cmd.who || 'narrator', text: cmd.say, id });
      for (const key of ['then', 'else', 'onWin', 'onLose']) if (Array.isArray(cmd[key])) collect(cmd[key], id);
      if (Array.isArray(cmd.choice)) for (const opt of cmd.choice) collect(opt.then, id);
    }
  };
  for (const [id, cmds] of Object.entries(scripts)) if (id.startsWith('ch08_')) { collect(cmds, id); walk(cmds, id); }
  for (const [id, m] of Object.entries(maps)) if (id.startsWith('ch08_')) walk({ name: m.name, next: m.next, entities: m.entities }, id);
  for (const id of ['survey_stake', 'for_sale_sign', 'porch_light', 'model_home', 'kurt_grief']) { check(!!enemies[id], `enemy ${id}`); walk(enemies[id], `enemies.${id}`); }
  check(says.length > 90, `the sweep found the chapter: ${says.length} lines`);
  const kurt = says.filter((l) => l.who === 'kurt');
  check(kurt.length === 1 && kurt[0].text === 'HE SAID. GOD WANTED.', `Kurt says four words: ${JSON.stringify(kurt)}`);
  check(says.some((l) => l.who === 'diego' && l.text === "Man, God doesn't do real estate."), 'and Diego answers');
  // Ryan's garage goes past. It has no name, and nobody says a word about it.
  const garage = strings.filter((x) => /garage/i.test(x.text) && / /.test(x.text) && !/flags\./.test(x.text));
  check(garage.length === 0, `the garage is never named: ${JSON.stringify(garage)}`);
  check(!says.some((l) => l.id === 'ch08_garage') && !strings.some((x) => /ryan/i.test(x.text)), 'nobody speaks, and Ryan is not in Chapter 8');
  check(!says.some((l) => /bajonka/.test(l.who)), 'Bajonka has no line');
  check(!strings.some((x) => /\bjars?\b/i.test(x.text)), 'the word is not in Chapter 8');
  // The clipping is the bible's line, verbatim, dash and all. Nothing else in the chapter has one.
  const CLIPPING = '"I quit because they suck."\n— R., former drummer.';
  check(strings.filter((x) => x.text === CLIPPING).length === 1, 'the clipping is on the feed, once, as written');
  const dashes = strings.filter((x) => x.text !== CLIPPING && (x.text.includes('—') || x.text.includes('–')));
  check(dashes.length === 0, `no em-dash in Chapter 8's text: ${JSON.stringify(dashes.slice(0, 3))}`);
  // The seven that Lucky picked, and every one of them keeps its answer for Chapter 10.
  const seven = (maps.ch08_core.landmarks || []);
  check(seven.map((l) => l.id).sort().join() === 'apartment,billboard,city_sound,extreme_noise,hard_luck,platform,zerkel_pit', `the seven: ${seven.map((l) => l.id).join()}`);
  for (const l of seven) check(!!scripts[l.script] && !!scripts[l.onDown] && (l.keep || !!scripts[l.onGone]), `${l.id}: it can be set down${l.keep ? '' : ' or let go'}`);
  check(seven.filter((l) => l.keep).map((l) => l.id).join() === 'platform', 'only the first one has to stay');
  // One dollar under the pothole.
  check(strings.some((x) => x.text.includes('REWARD: $1,399.')), 'the bounty');
});

group('battle backgrounds', (check) => {
  const src = readFileSync(path.join(ROOT, 'src', 'ui', 'BattleBackground.js'), 'utf8');
  const body = src.slice(src.indexOf('const PATTERNS = {'), src.indexOf('const ALIASES'));
  const patterns = new Set([...body.matchAll(/^  ([a-z_0-9]+)\(ctx, phase, ox\) \{/gm)].map((m) => m[1]));
  const aliasSrc = (src.match(/const ALIASES = \{([^}]*)\}/) || [])[1] || '';
  const aliases = new Set([...aliasSrc.matchAll(/([a-z_0-9]+):/g)].map((m) => m[1]));
  const known = (id) => patterns.has(id) || aliases.has(id);
  check(patterns.size >= 20, `read the pattern list: ${[...patterns].join(', ')}`);
  const mapDir = path.join(DATA, 'maps');
  for (const f of readdirSync(mapDir).filter((x) => x.endsWith('.json'))) {
    const m = readJson(path.join(mapDir, f));
    const id = f.replace(/\.json$/, '');
    check(typeof m.battleBackground === 'string' && known(m.battleBackground), `${id}: battleBackground "${m.battleBackground}" is a pattern`);
    if (!/^dev_/.test(id)) check(m.battleBackground !== 'street', `${id}: has its own battle background, not the generic street`);
  }
  for (const [id, e] of Object.entries(encounters)) {
    if (e.background === undefined) continue;
    check(known(e.background), `${id}: background "${e.background}" is a pattern`);
    check(!!e.script, `${id}: only a set piece (an encounter with a script) names its own background; the map decides the rest`);
  }
});

// Every action in a fight has its own picture (ARCHITECTURE.md section 8.7): a new riff, item, status or enemy skill
// without a recipe fails here.
group('battle animations', (check) => {
  const fx = readJson(path.join(DATA, 'battlefx.json'));
  const riffs = readJson(path.join(DATA, 'riffs.json'));
  const player = readFileSync(path.join(ROOT, 'src', 'ui', 'BattleFx.js'), 'utf8');
  const inks = new Set([...player.slice(player.indexOf('export const INK'), player.indexOf('};')).matchAll(/([a-zA-Z]+): 0x/g)].map((m) => m[1]));
  const sheets = [...player.match(/FX_SHEETS = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const frames = new Set(sheets.flatMap((s) => (manifest && manifest[s] && manifest[s].names) || []));
  check(inks.size > 15 && frames.size > 30, `read the player's colors and frames: ${inks.size}, ${frames.size}`);
  for (const s of FX_STEPS) check(new RegExp(`^  (?:async )?do_${s}\\(`, 'm').test(player), `the player has the step "${s}"`);

  // Whose move it is, and that it does not fall through to a default.
  const own = new Set(fx.own.foes);
  const rows = bandActions({ characters: characters.characters, riffs, items });
  check(rows.length > 100, `the band's actions: ${rows.length}`);
  for (const r of rows) {
    const table = { strum: fx.strum, move: fx.band, item: fx.items, cmd: fx.cmd }[r.kind];
    const steps = table[r.id] === undefined ? null : recipeFor(fx, r, { id: r.who, side: 'party' });
    check(steps && steps.length > 0, `${r.kind}.${r.id} (${r.label}) has an animation`);
  }
  for (const [id, def] of Object.entries(enemies)) for (const r of foeActions(id, def)) {
    const key = `${id}.${r.id}`;
    if (own.has(key)) continue;
    const steps = (fx.foes[id] || {})[r.id] === undefined ? null : recipeFor(fx, r, { id, side: 'enemy' });
    check(steps && steps.length > 0, `${key} (${r.label}) has an animation`);
  }
  for (const id of Object.keys(STATUS)) if (id !== 'KO') check((followAlias(fx, fx.status[id]) || []).length > 0, `status ${id} has a mark`);
  for (const id of ['HIGH', 'LOW', 'NOISE', 'PHYS', 'crit', 'miss', 'heal', 'amp']) check((followAlias(fx, fx.impact[id]) || []).length > 0, `impact ${id}`);
  check(fx.accents.length === 5, 'one accent for each of the five');
  check(recipeFor(fx, { kind: 'strum', quiet: true }, { id: 'lucky', side: 'party' }).length === 0, 'a quiet strum draws nothing');

  // A move that takes more than one of them shows them having to do with each other (section 8.7, "Together").
  const deep = (steps) => (followAlias(fx, steps) || []).flatMap((s) => [s, ...deep(s.then || [])]);
  const team = Object.entries(riffs).filter(([, r]) => isTeamMove(r));
  check(team.length > 20, `team moves: ${team.length}`);
  for (const [id, r] of team) {
    const steps = deep(fx.band[id]);
    // Nice Phrasing works alone; when it answers somebody, they throw him the note.
    check(steps.some((s) => MEETING_STEPS.includes(s.do) || (r.bandBonus && s.from === 'partner')), `band.${id} brings them together`);
    if (r.sync) check(steps.some((s) => s.do === 'go' && s.to !== 'home'), `band.${id}: somebody leaves their mark`);
  }

  // And nothing is left over for an action that is not in the game any more.
  for (const id of Object.keys(fx.band)) if (id !== 'default') check(!!riffs[id] || PASSIVES.includes(id), `band.${id} is a riff, or a passive that plays by itself`);
  for (const id of Object.keys(fx.items)) check(!!items[id], `items.${id} is an item`);
  for (const id of Object.keys(fx.status)) check(!!STATUS[id], `status.${id} is a status`);
  for (const [id, t] of Object.entries(fx.foes)) if (id !== 'default') for (const s of Object.keys(t)) check(!!(enemies[id] && (enemies[id].skills || {})[s]), `foes.${id}.${s} is a skill`);
  for (const key of own) { const [id, s] = key.split('.'); check(!!(enemies[id] && enemies[id].skills[s]), `own ${key} is a skill`); }

  // Every step, wherever it is.
  const list = (v) => (Array.isArray(v) ? v : [v]);
  const walk = (steps, where) => {
    if (typeof steps === 'string') { check(!!followAlias(fx, steps), `${where}: "${steps}" is a recipe`); return; }
    for (const s of steps) {
      check(FX_STEPS.includes(s.do), `${where}: step "${s.do}"`);
      if (s.do === 'run') check(!!followAlias(fx, `shared.${s.fx}`), `${where}: shared.${s.fx}`);
      if (s.do === 'rubber') check(RUBBER_SHAPES.includes(s.shape), `${where}: rubber "${s.shape}"`);
      if (s.do === 'crush' && s.sfx) check(SFX_NAMES.includes(s.sfx), `${where}: sfx "${s.sfx}"`);
      if (s.do === 'sfx') check(SFX_NAMES.includes(s.name), `${where}: sfx "${s.name}"`);
      for (const k of ['color', 'edge', 'core', 'trail', 'pop']) if (s[k] !== undefined && typeof s[k] !== 'boolean') for (const c of list(s[k])) check(inks.has(c) || frames.has(c), `${where}: ${k} "${c}"`);
      if (s.art !== undefined) for (const a of list(s.art)) {
        const [sheet, frame] = a.split(':');
        check(frames.has(a) || !!(manifest && manifest[sheet] && (Number(frame) || 0) < (manifest[sheet].frames || 1)), `${where}: art "${a}"`);
      }
      if (s.then) walk(s.then, `${where}.then`);
      check(!(s.ms > 1500), `${where}: ${s.do} takes ${s.ms} ms`);
    }
  };
  for (const t of ['shared', 'strum', 'band', 'items', 'cmd', 'impact', 'status']) for (const [id, r] of Object.entries(fx[t])) walk(r, `${t}.${id}`);
  fx.accents.forEach((r, i) => walk(r, `accents.${i}`));
  // The PUNK meter: something silly at each of the three levels, more of it the higher it goes (section 8.7, "Punk").
  const shapes = player.slice(player.indexOf('const RUBBER = {'), player.indexOf('};', player.indexOf('const RUBBER = {')));
  for (const s of RUBBER_SHAPES) check(new RegExp(`^  ${s}: \\[`, 'm').test(shapes), `the player has the shape "${s}"`);
  const { strum: strums, ...rest } = fx.toon;
  for (const [id, levels] of [...Object.entries(strums).map(([k, v]) => [`strum.${k}`, v]), ...Object.entries(rest)]) {
    check(levels.length === 3 && levels.every((pool) => pool.length > 0), `toon.${id}: three levels, none empty`);
    levels.forEach((pool, i) => pool.forEach((r, k) => walk(r, `toon.${id}.${i + 1}.${k}`)));
  }
  for (const id of ['lucky', 'phoenix', 'diego', 'sticky', 'default']) check(!!strums[id], `toon.strum.${id}`);
  for (const id of Object.keys(strums)) check(id === 'default' || !!characters.characters[id], `toon.strum.${id} is somebody`);
  const lucky = { id: 'lucky', side: 'party' }, cop = { id: 'cop', side: 'enemy' }, first = (pool) => pool[0];
  const at = (toon, extra = {}) => toonRecipe(fx, { kind: 'strum', id: 'lucky', toon, ...extra }, lucky, true, fx.strum.lucky, first);
  check(at(0) === fx.strum.lucky && at(2, { quiet: true }) === fx.strum.lucky, 'Punk 0 and a quiet fight draw what they always did');
  check(new Set([0, 1, 2, 3].map((n) => JSON.stringify(at(n)))).size === 4 && JSON.stringify(at(4)) === JSON.stringify(at(3)), 'a STRUM is a different thing at every level, and Punk 4 plays as 3');
  const chord = toonRecipe(fx, { kind: 'move', id: 'power_chord', toon: 2 }, lucky, true, fx.band.power_chord, first);
  check(fx.band.power_chord.every((s) => chord.includes(s)) && chord.length > fx.band.power_chord.length, 'a riff keeps its own picture and gets more round it');
  check(toonRecipe(fx, { kind: 'cmd', id: 'bail', toon: 3 }, lucky, false, fx.cmd.bail, first) === fx.cmd.bail, 'BAIL is BAIL');
  check(toonRecipe(fx, { kind: 'move', id: 'baton', toon: 3 }, cop, true, fx.foes.cop.baton, first) !== fx.foes.cop.baton, 'the band bends when it is hit, too');
  for (const [id, t] of Object.entries(fx.foes)) if (Array.isArray(t) || typeof t === 'string') walk(t, `foes.${id}`); else for (const [s, r] of Object.entries(t)) walk(r, `foes.${id}.${s}`);
});

process.stdout.write(`${JSON.stringify({ test: 'data.test', ok: failures === 0, checks: total, failures })}\n`);
process.exit(failures === 0 ? 0 : 1);
