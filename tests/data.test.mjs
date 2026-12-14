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
import { CHAPTERS, nextChapterEntry } from '../src/engine/Chapters.js';
import { COMMANDS, EventRunner, PROMPT_COLS, isExpression, pathTo, resolveValue } from '../src/engine/EventRunner.js';
import { services } from '../src/engine/services.js';
import { wrapWords } from '../src/ui/theme.js';
import { expandVars } from '../src/engine/TextVars.js';
import { normalizeShop, stockFor, sellPrice, buyPrice } from '../src/engine/Shop.js';
import { gearLayers, gearRoot, gearSignature } from '../src/engine/Gear.js';
import { PASSIVES } from '../src/engine/battle/BattleModel.js';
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
  };
  const dressed = Object.entries(chars).filter(([, c]) => layers.some(([, e]) => e.layerOf === c.battleSprite));
  check(dressed.map(([id]) => id).sort().join(',') === 'lucky,phoenix', `gear is drawn for Lucky and Phoenix (got ${dressed.map(([id]) => id)})`);
  for (const [cid, c] of dressed) {
    for (const [id, eq] of Object.entries(equipment)) {
      if (eq.locked || (eq.who && !eq.who.includes(cid)) || NO_LAYER[id]) continue;
      check(!!manifest[`${c.battleSprite}__${id}`], `${cid} can equip ${id}: battle layer ${c.battleSprite}__${id}`);
      if (eq.slot === 'wear') check(!!manifest[`${c.sprite}__${id}`], `${cid} can wear ${id}: map layer ${c.sprite}__${id}`);
    }
    // What a character joins in is what the plain sheets already show.
    check(gearLayers(manifest, c.battleSprite, c.equip).length === 0 && gearLayers(manifest, c.sprite, c.equip).length === 0, `${cid}'s starting gear needs no layer`);
  }
  for (const id of Object.keys(NO_LAYER)) check(!!equipment[id], `NO_LAYER entry "${id}" is still in equipment.json`);

  check(gearRoot(manifest, 'lucky_rage') === 'lucky' && gearRoot(manifest, 'lucky') === 'lucky', 'a mood variant wears its base sheet\'s gear');
  check(JSON.stringify(gearLayers(manifest, 'lucky_rage', { wear: 'slime_sunglasses' })) === '["lucky__slime_sunglasses"]', 'lucky_rage + sunglasses → lucky__slime_sunglasses');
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
    if (m.overlay) {
      check(typeof m.overlay.color === 'string' && /^#?[0-9a-f]{6}$/i.test(m.overlay.color), `map ${id}: overlay color "${m.overlay.color}"`);
      if (m.overlay.alpha !== undefined) check(m.overlay.alpha >= 0 && m.overlay.alpha <= 1, `map ${id}: overlay alpha in 0..1`);
      if (m.overlay.condition) { try { tokenize(m.overlay.condition); } catch (err) { check(false, `map ${id}: overlay condition parse: ${err.message}`); } }
    }
    for (const l of m.lights || []) {
      check(Number.isInteger(l.x) && Number.isInteger(l.y) && l.x >= 0 && l.x < w && l.y >= 0 && l.y < h, `map ${id}: light at ${l.x},${l.y} in bounds`);
      if (l.condition) { try { tokenize(l.condition); } catch (err) { check(false, `map ${id}: light condition parse: ${err.message}`); } }
    }
    if (m.followers !== undefined) check(typeof m.followers === 'boolean', `map ${id}: followers is a boolean`);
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
      if (e.behavior) check(['idle', 'wander', 'patrol', 'chase', 'static'].includes(e.behavior), `map ${id}/${e.id}: behavior "${e.behavior}"`);
      if (e.behavior === 'patrol') check(typeof e.path === 'string' && /^[UDLR.]+$/.test(e.path), `map ${id}/${e.id}: patrol path`);
      if (e.w !== undefined) check(Number.isInteger(e.w) && e.w >= 1 && e.x + e.w <= w, `map ${id}/${e.id}: w ${e.w} fits the map`);
      if (e.footprint !== undefined) check(Array.isArray(e.footprint) && e.footprint.length === 2 && e.footprint.every((n) => Number.isInteger(n) && n >= 1), `map ${id}/${e.id}: footprint [w,h]`);
      if (e.type === 'save' && e.prompt !== undefined) check(typeof e.prompt === 'string', `map ${id}/${e.id}: save prompt is a string`);
      if (e.condition) {
        try { tokenize(e.condition); } catch (err) { check(false, `map ${id}/${e.id}: condition parse: ${err.message}`); }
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
group('encounters', (check) => {
  for (const [id, enc] of Object.entries(encounters)) {
    check(Array.isArray(enc.enemies) && enc.enemies.length > 0, `encounter ${id}: enemies`);
    for (const e of enc.enemies || []) check(!!enemies[e], `encounter ${id}: enemy "${e}" exists`);
  }
  for (const [id, e] of Object.entries(enemies)) {
    check(e.stats && e.stats.hp > 0, `enemy ${id}: stats.hp`);
    for (const d of e.drops || []) check(!!items[d.item], `enemy ${id}: drop item "${d.item}" exists`);
  }
});

// ---------------------------------------------------------------------------------------------
group('scripts', (check) => {
  const WHO_OK = new Set(['narrator', 'ryan_caption', 'player', ...Object.keys(characters.characters), ...Object.keys(npcs)]);
  const CAPTION_STYLES = new Set(['plain', 'tape', 'flyer']);
  const SAY_WINDOWS = new Set(['ff', 'flat', 'window', 'caption', 'tip']);
  const tipLines = [];
  const walk = (cmds, sid, labels) => {
    check(Array.isArray(cmds), `script ${sid}: commands array`);
    for (const cmd of cmds || []) {
      const keys = Object.keys(cmd).filter((k) => COMMANDS.has(k));
      check(keys.length === 1, `script ${sid}: command ${JSON.stringify(cmd)} has exactly one known command key (found ${keys.join(',')})`);
      const k = keys[0];
      if (k === 'say' && cmd.who) check(WHO_OK.has(cmd.who), `script ${sid}: say who "${cmd.who}" unknown`);
      if (k === 'say' && cmd.window !== undefined) check(SAY_WINDOWS.has(cmd.window), `script ${sid}: say window "${cmd.window}" is ${[...SAY_WINDOWS].join('|')}`);
      if (k === 'say' && cmd.window === 'tip') tipLines.push(cmd.say);
      if (k === 'choice') for (const opt of cmd.choice) { check(typeof opt.text === 'string', `script ${sid}: choice text`); walk(opt.then || [], sid, labels); }
      if (k === 'blackout') walk(cmd.then || [], sid, labels);
      if (k === 'if') { try { tokenize(cmd.if); } catch (err) { check(false, `script ${sid}: if parse: ${err.message}`); } walk(cmd.then || [], sid, labels); walk(cmd.else || [], sid, labels); }
      if (k === 'give' || k === 'take') { if (cmd[k].item) check(!!items[cmd[k].item] || !!equipment[cmd[k].item], `script ${sid}: ${k} item "${cmd[k].item}" exists`); }
      if (k === 'give' && cmd.give.equip !== undefined) check(!!characters.characters[cmd.give.equip] && !!equipment[cmd.give.item] && (!equipment[cmd.give.item].who || equipment[cmd.give.item].who.includes(cmd.give.equip)), `script ${sid}: give equip "${cmd.give.equip}" can wear "${cmd.give.item}"`);
      if (k === 'give' && cmd.give.tip !== undefined) { check(typeof cmd.give.tip === 'string' && cmd.give.tip.length > 0, `script ${sid}: give tip is text`); tipLines.push(cmd.give.tip); }
      if (k === 'party' && cmd.party.add) check(!!characters.characters[cmd.party.add], `script ${sid}: party.add "${cmd.party.add}" exists`);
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
      if (k === 'scene') check(['freefall', 'viewport', 'parking'].includes(cmd.scene), `script ${sid}: scene "${cmd.scene}"`);
      if (k === 'caption' && cmd.style !== undefined) check(CAPTION_STYLES.has(cmd.style), `script ${sid}: caption style "${cmd.style}"`);
      if (k === 'insert') {
        const ins = typeof cmd.insert === 'string' ? { sprite: cmd.insert } : cmd.insert;
        check(ins && typeof ins.sprite === 'string', `script ${sid}: insert needs a sprite`);
        if (ins && ins.sprite && manifest && !manifest[ins.sprite]) process.stderr.write(`[data] note: script ${sid}: insert sprite "${ins.sprite}" not in manifest yet (placeholder will show)\n`);
      }
      if (k === 'save' && cmd.save && typeof cmd.save === 'object') check(cmd.save.auto === true || typeof cmd.save.prompt === 'string', `script ${sid}: save needs {auto:true} or {prompt}`);
      if (k === 'shop') check(!!shops[cmd.shop], `script ${sid}: shop "${cmd.shop}" exists in shops.json`);
      if (k === 'set') for (const [, v] of Object.entries(cmd.set)) if (typeof v === 'string' && isExpression(v)) { try { tokenize(v); } catch (err) { check(false, `script ${sid}: set expression "${v}": ${err.message}`); } }
    }
  };
  for (const [sid, cmds] of Object.entries(scripts)) {
    const labels = new Set((cmds || []).filter((c) => c.label).map((c) => c.label));
    walk(cmds, sid, labels);
  }
  check(Object.keys(scripts).length > 0, 'at least one script');
  // Captions have no wrap: each '\n'-separated line must fit its card (tape: 30 + 8n + 16 + the 6 px tape
  // overhang <= 256 -> 25 cols; flyer: 10 px pitch inside a 248 px card -> 23; plain: 8n <= 256 -> 32).
  const CAPTION_COLS = { tape: 25, flyer: 23, plain: 32 };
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
    if (def.window !== undefined) check(['ff', 'flat', 'caption'].includes(def.window), `speaker ${id}: window "${def.window}" is ff|flat|caption`);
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
  for (const [id, e] of Object.entries(ENEMIES)) check((e.name || '').length <= 15, `enemy ${id}: "${e.name}" is wider than the 15-column name window`);
  for (const [id, c] of Object.entries(CHARS)) if (c && c.name) check(c.name.length <= 7, `character ${id}: "${c.name}" is wider than the 7-column status row`);
  for (const [id, r] of Object.entries(RIFFS)) check(fits(r.desc || '', MSG_COLS, MSG_ROWS), `riff ${id}: the description does not fit the message strip`);
  for (const [id, it] of Object.entries(ITEMS)) {
    if (it.type !== 'consumable') continue;
    check(fits(it.desc || '', MSG_COLS, MSG_ROWS), `item ${id}: the description does not fit the battle message strip`);
    check(fits(it.desc || '', HINT_COLS, HINT_ROWS), `item ${id}: the description does not fit the hint window`);
  }
  for (const [id, eq] of Object.entries(equipment)) {
    check(fits(eq.desc || '', HINT_COLS, HINT_ROWS), `equipment ${id}: the description does not fit the hint window`);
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
  check(ITEMS.pothole_invoice.desc.includes('$1,400') && !said.some((t) => t.includes('thousand dollars')), 'every line that prices the pothole says $1,400');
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
        count += 1;
        check(!seen.has(n.id), `node id "${n.id}" is used once`);
        seen.add(n.id);
        check(practice.tiers.some((t) => t.tier === n.tier), `${n.id}: tier ${n.tier} exists`);
        check(typeof n.name === 'string' && n.name.length <= 20, `${n.id}: the name fits beside its price ("${n.name}")`);
        check(typeof n.help === 'string' && wrapWords(`${n.help} Needs 1 chop.`, 28).length <= 5, `${n.id}: the help fits five rows of 28`);
        check(!!n.riff !== !!n.passive, `${n.id}: a riff or a passive, one of the two`);
        if (n.riff) check(!!riffs[n.riff] && riffs[n.riff].kind === 'riff' && riffs[n.riff].node === n.id && riffs[n.riff].who === who, `${n.id}: riffs.json "${n.riff}" names the node and its member`);
        if (n.passive) check(PASSIVES.includes(n.passive), `${n.id}: the model knows the passive "${n.passive}"`);
      }
    }
  }
  check(count === 14, `fourteen nodes are written: ${count}`);
  for (const [id, r] of Object.entries(riffs)) if (r.node) check(seen.has(r.node), `riff "${id}" belongs to a node that exists (${r.node})`);
  check(practice.members.phoenix.find((b) => b.id === 'synth').closed === true && practice.members.diego.find((b) => b.id === 'talk').closed === true, "Phoenix's SYNTH and Diego's TALK are closed columns");

  // The page's rules (src/engine/Practice.js).
  const lucky = { id: 'lucky', chops: 0, nodes: [] };
  check(nodeState(practice, lucky, 'long_leg', 1).state === 'locked' && nodeState(practice, lucky, 'long_leg', 1).reason === 'Opens in Chapter 2.', 'in Chapter 1 tier 1 is locked: Opens in Chapter 2.');
  const broke = nodeState(practice, lucky, 'long_leg', 2);
  check(broke.state === 'open' && broke.affordable === false && broke.cost === 1 && broke.reason === 'Needs 1 chop.', `with no chops a tier 1 node is open and out of reach: ${JSON.stringify(broke)}`);
  check(buyNode(practice, lucky, 'long_leg', 2).ok === false && lucky.nodes.length === 0, 'and cannot be bought');
  lucky.chops = 1;
  const bought = buyNode(practice, lucky, 'long_leg', 2);
  check(bought.ok === true && lucky.chops === 0 && lucky.nodes.join() === 'long_leg' && bought.node.name === 'Long Leg', 'one chop buys Long Leg');
  check(nodeState(practice, lucky, 'long_leg', 2).state === 'owned' && buyNode(practice, lucky, 'long_leg', 2).ok === false, 'a node is bought once');
  check(nodeState(practice, lucky, 'tupperware', 2).state === 'locked' && findNode(practice, 'lucky', 'tupperware') === null, "Lucky cannot learn Phoenix's nodes");
  const g = grid(practice, { id: 'phoenix', chops: 1, nodes: ['lock_in'] }, 2);
  check(g.branches.map((b) => b.name).join() === 'BASS,BRAIN,SYNTH' && g.rows.length === 5, 'the grid: three columns, five rows');
  check(g.rows[0].cells[0][0].kind === 'kit' && g.rows[0].cells[0][0].state === 'owned', 'tier 0 is the kit, owned');
  check(g.rows[1].cells[0].map((c) => `${c.id}:${c.state}`).join() === 'walking_line:open,lock_in:owned', `tier 1 BASS: ${g.rows[1].cells[0].map((c) => `${c.id}:${c.state}`).join()}`);
  check(g.rows[2].cells[0].length === 2 && g.rows[4].cells[0].length === 1 && g.rows[2].cells[0].every((c) => c.kind === 'future' && c.state === 'locked' && c.help === 'Opens in Chapter 4.'), 'tiers 2 to 4 are drawn locked, with the chapter that opens them');
  check(g.rows.every((r) => r.cells[2].length === 1 && r.cells[2][0].kind === 'closed'), 'a closed branch is one padlock a row');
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
  const scan = (cmds, sid, dark) => {
    for (const cmd of cmds || []) {
      for (const k of ['move', 'anim', 'drop']) {
        if (cmd[k] && dogIds.has(cmd[k].who)) check(dark, `script ${sid}: ${k} on Bajonka ("${cmd[k].who}") with the lights on; wrap it in a blackout`);
      }
      const inner = dark || cmd.blackout !== undefined;
      for (const key of ['then', 'else', 'onWin', 'onLose']) if (Array.isArray(cmd[key])) scan(cmd[key], sid, key === 'then' ? inner : dark);
      if (Array.isArray(cmd.choice)) for (const opt of cmd.choice) scan(opt.then, sid, dark);
    }
  };
  for (const [sid, cmds] of Object.entries(scripts)) if (scriptOwner[sid] !== 'dev.json') scan(cmds, sid, false);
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

process.stdout.write(`${JSON.stringify({ test: 'data.test', ok: failures === 0, checks: total, failures })}\n`);
process.exit(failures === 0 ? 0 : 1);
