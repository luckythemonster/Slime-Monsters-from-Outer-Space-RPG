// Bridge between GameState (Party / Inventory) and the pure BattleModel. Pure module (no Phaser):
//   const model = buildBattle({ state, data, encounterId, rng });   // party snapshots → combatants
//   … drive the model …
//   const summary = applyResults(state, model);                     // HP/AMP/KO, items, rewards, XP, level-ups, meter carryover
// `data` is the battle data bundle (see data.js in the browser; tests assemble it from the JSON files):
//   { characters, xpTable, riffs, items, equipment, enemies, encounters, shops }.
import { BattleModel } from './BattleModel.js';
import { makeRng } from './rng.js';
import { meterCarryover } from './formulas.js';
import { BATTLE_SCRIPTS } from './scripts/index.js';
import { noteShow } from '../Zine.js';
import { ensureCovers, learnCover } from '../Covers.js';
import { chainOf, chainFx, notePlayed } from '../Weld.js';
import { STAT_KEYS, slotsOf, levelStats } from '../Party.js';

// The stat list and the level→base-stats rule live in Party.js (one source of truth); re-exported
// here because the battle tests and BattleScene import them from the bridge.
export { STAT_KEYS, levelStats };

/**
 * Commands a flag in the save closes in every fight, with the reason the menu shows. `embargo` is set by the last scene
 * of Chapter 4 and is how Chapter 5 opens: RIFF is gray for every member. Once Shannon has read them the terms
 * (`ch05_loophole`) the contract closes what makes a sound and leaves the rest. HUM lights nothing on the meter and is
 * closed all the same.
 */
export const STATE_LOCKS = [
  { flag: 'ch09_noDog', unless: 'ch09_shot', cmd: 'bajonka', reason: 'She was right here.' },
  { flag: 'embargo', unless: 'ch05_loophole', cmd: 'riff', reason: 'The contract.' },
  { flag: 'embargo', and: 'ch05_loophole', riff: 'hum', reason: 'Not again.' },
  { flag: 'embargo', and: 'ch05_loophole', sound: true, reason: 'The contract.' },
  { flag: 'embargo', and: 'ch05_loophole', cmd: 'sync', reason: 'The contract.' },
];

/** Equipment bonuses and flags for an equip map { instrument, rig, wear, sticker }. */
export function equipBonus(equipment, equip = {}) {
  const out = { bonus: {}, immune: [], hit100: false, noCrit: false, freq: null, onHit: null, toonPerAction: 0, selfOutOfTune: 0, defPct: 0, minHp: 0 };
  for (const k of STAT_KEYS) out.bonus[k] = 0;
  for (const slot of slotsOf(equip, equipment)) {
    const eq = equip && equip[slot] ? equipment[equip[slot]] : null;
    if (!eq) continue;
    for (const k of STAT_KEYS) out.bonus[k] += (eq.bonus && eq.bonus[k]) || 0;
    for (const s of eq.immune || []) if (!out.immune.includes(s)) out.immune.push(s);
    if (eq.hit100) out.hit100 = true;
    if (eq.noCrit) out.noCrit = true;
    if (slot === 'instrument' && eq.freq) out.freq = eq.freq;
    if (eq.onHit) out.onHit = eq.onHit;
    if (eq.toonPerAction) out.toonPerAction += eq.toonPerAction;
    if (eq.defPct) out.defPct += eq.defPct;
    if (eq.minHp) out.minHp = Math.max(out.minHp, eq.minHp);
    if (eq.selfOutOfTune) out.selfOutOfTune = Math.max(out.selfOutOfTune, eq.selfOutOfTune);
  }
  return out;
}

/**
 * Build a party combatant seed from a character id and a (possibly partial) member record.
 * @param {object} data battle data bundle
 * @param {string} id character id
 * @param {{level?: number, xp?: number, hp?: number, amp?: number, equip?: object, status?: string[]}} [member]
 * @param {{form?: string, guest?: boolean}} [opts]
 */
export function partySeed(data, id, member = {}, opts = {}) {
  const def = data.characters[id];
  if (!def) throw new Error(`partySeed: unknown character "${id}"`);
  const level = opts.level || member.level || def.startLevel || 1;
  const base = levelStats(def, level);
  const equip = { instrument: null, rig: null, wear: null, sticker: null, ...(def.equip || {}), ...(member.equip || {}) };
  // A piece on loan for one fight (`{item, who}`, the glass cases of Chapter 9) goes on over whatever is worn there.
  if (opts.loan && opts.loan.who === id && (data.equipment || {})[opts.loan.item]) equip[data.equipment[opts.loan.item].slot] = opts.loan.item;
  const eb = equipBonus(data.equipment || {}, equip);
  const stats = {};
  for (const k of STAT_KEYS) stats[k] = base[k] + eb.bonus[k];
  const form = opts.form || def.form || null;
  return {
    id, uid: id, name: def.name || id, level, xp: member.xp ?? ((data.xpTable || [0])[level - 1] || 0),
    maxHp: stats.hp, maxAmp: stats.amp, hp: member.hp ?? stats.hp, amp: member.amp ?? stats.amp,
    atk: stats.atk, def: Math.floor(stats.def * (1 + eb.defPct / 100)), spd: stats.spd, lck: stats.lck,
    equip, immune: [...eb.immune, ...(def.immune || []).filter((s) => !eb.immune.includes(s))], hit100: eb.hit100, noCrit: eb.noCrit, onHit: eb.onHit,
    toonPerAction: eb.toonPerAction, selfOutOfTune: eb.selfOutOfTune,
    freq: eb.freq || def.freq || 'PHYS', riffs: [...(def.riffs || [])], syncs: [...(def.syncs || [])],
    traits: { ...(def.traits || {}) }, auto: !!def.auto, minHp: def.minHp || eb.minHp, controllable: !def.auto,
    // A member pinned to someone else's level (Warner, to Lucky's) earns no XP of their own.
    fixedLevel: !!def.fixedLevel || !!def.levelFrom, form, forms: def.forms || null, autoAi: def.autoAi || null,
    sprite: def.battleSprite || `${id}_battle`, mapSprite: def.sprite || id, size: 32, portrait: def.portrait || id,
    moodSheets: def.moodSheets || null, altSheets: def.altSheets || null,
    ...bareHands(def, equip),
    status: (member.status || []).filter((s) => s !== 'KO'), guest: !!opts.guest,
    nodes: [...(member.nodes || [])],
    /** What STRUM is while nobody may play (`flags.embargo`): `{ label, loud, anim }`. */
    quietStrum: def.quietStrum || null,
  };
}

/**
 * The stance a member is in, or null (docs/chapters/CH05_DESIGN.md "Cyan"): the first of their `stances` whose flag is
 * set. A stance swaps their sheets and changes their numbers: `{ id, flag, sheet, battleSheet, dmgPct, hit100, noCrit,
 * halvesToon, beige, locks }`. A lock closes a branch, a riff or every Sync, with its reason.
 */
export function stanceOf(def, flags) {
  for (const [id, s] of Object.entries((def && def.stances) || {})) if (flags && flags[s.flag]) return { id, ...s };
  return null;
}

/**
 * Nothing in their hands (Lucky, from the roof to the hubcap): a member whose record has a `bareSheet` and whose
 * INSTRUMENT slot is empty stands on stage in that one, with its own mood sheets beside it.
 */
function bareHands(def, equip) {
  if (!def.bareSheet || equip.instrument) return {};
  const moods = ['rage', 'resolve', ...Object.keys(def.moodSheets || {})];
  return { sprite: def.bareSheet, moodSheets: Object.fromEntries(moods.map((m) => [m, `${def.bareSheet}_${m}`])) };
}

/**
 * A stance the player can turn on and off in a fight (CYAN, from the armory door on): `toggle` on the stance names the flag
 * that gives it. The seed carries every field the stance would change, and the model swaps the two sets.
 */
function carryStance(seed, def, flags) {
  if (seed.stance) return;
  const found = Object.entries((def && def.stances) || {}).find(([, s]) => s.toggle && flags && flags[s.toggle]);
  if (!found) return;
  const on = { ...seed };
  takeStance(on, { stances: { [found[0]]: { ...found[1], flag: 'on' } } }, { on: true });
  const keys = ['stance', 'sprite', 'mapSprite', 'moodSheets', 'portrait', 'dmgPct', 'hit100', 'noCrit', 'halvesToon', 'beige', 'locks'];
  seed.otherStance = Object.fromEntries(keys.map((k) => [k, on[k] ?? null]));
}

/** What is on a member's board, worked out for one fight. A pedal that works wrong picks its circuit here, every night. */
function plugIn(seed, state, data, rng) {
  if (!data.circuits) return;
  const chain = chainOf(state, seed.id);
  if (!chain.some(Boolean)) return;
  const fx = chainFx(data, chain, (ids) => rng.pick(ids));
  seed.pedals = fx;
  seed.atk += fx.atk;
  seed.maxAmp += fx.amp;
  seed.amp += fx.amp;
}

/** Put a seed in its stance, when the save has one for it. */
function takeStance(seed, def, flags) {
  const s = stanceOf(def, flags);
  if (!s) return seed;
  seed.stance = s.id;
  if (s.battleSheet) { seed.sprite = s.battleSheet; seed.mapSprite = s.sheet || seed.mapSprite; seed.moodSheets = null; }
  if (s.portrait) seed.portrait = s.portrait;
  seed.dmgPct = (seed.dmgPct || 0) + (s.dmgPct || 0);
  seed.hit100 = seed.hit100 || !!s.hit100;
  seed.noCrit = seed.noCrit || !!s.noCrit;
  seed.halvesToon = !!s.halvesToon;
  seed.beige = !!s.beige;
  seed.locks = [...(s.locks || [])];
  return seed;
}

/** The flag that says a member is on the bench: in the band, earning XP, not on stage and not in the line. */
export const benchFlag = (id) => `bench_${id}`;
/** True when a member is benched (`{"party": {"bench": id}}`). */
export const isBenched = (state, id) => !!(state && state.flags && state.flags[benchFlag(id)]);
/** The var a script's field status is kept under (`{"fieldStatus": {who, id}}`), and the var for its follower sheet. */
export const fieldStatusVar = (who) => `fieldStatus_${who}`;
export const fieldSheetVar = (who) => `fieldSheet_${who}`;

/**
 * Every field status in force: the map's own (MELTING on Phoenix in the Belt) and the ones a script carries from map
 * to map (DRAGGING on Phoenix, BRUISED on Lucky). Each is `{ id, who, sheet? }`.
 * @param {import('../GameState.js').GameState} state
 * @param {{id: string, who: string, sheet?: string}|null} [mapStatus]
 * @param {string[]} [ids] the members to ask about (default: the party)
 */
export function fieldStatuses(state, mapStatus = null, ids = null) {
  const out = [];
  if (mapStatus && mapStatus.id && mapStatus.who) out.push({ ...mapStatus });
  const vars = (state && state.vars) || {};
  const who = ids || ((state && state.party && state.party.members) || []).map((m) => m.id);
  for (const id of who) {
    const sid = vars[fieldStatusVar(id)];
    if (sid && !out.some((f) => f.who === id && f.id === sid)) out.push({ id: String(sid), who: id, sheet: vars[fieldSheetVar(id)] || null });
  }
  return out;
}

/**
 * Build a BattleModel from the live GameState.
 * @param {object} o
 * @param {import('../GameState.js').GameState} o.state
 * @param {object} o.data battle data bundle
 * @param {string} o.encounterId
 * @param {object} [o.encounter] defaults to data.encounters[encounterId]
 * @param {import('./rng.js').Rng} [o.rng]
 * @param {object} [o.scripts] script factories (default BATTLE_SCRIPTS)
 * @param {boolean} [o.ambush] enemy touched the player from behind
 * @param {number} [o.meter] starting meter override
 * @param {{id: string, who: string}|{id: string, who: string}[]|null} [o.fieldStatus] the field statuses in force:
 *        the map's (MELTING on Phoenix in the Belt) and any a script carries (see `fieldStatuses`)
 * @param {{word: string, decay?: number, letters?: number, counter?: string}|null} [o.noise] the map's noise meter and
 *        the letters lit when the fight began
 * @param {boolean} [o.shushed] the fight started inside the chase after a Shush on the field: the band opens SHUSHED
 */
export function buildBattle({ state, data, encounterId, encounter = null, rng = makeRng(), scripts = BATTLE_SCRIPTS, ambush = false, meter = undefined, fieldStatus = null, difficulty = undefined, noise = null, shushed = false }) {
  const enc = { ...(encounter || (data.encounters || {})[encounterId] || { name: encounterId, enemies: [] }) };
  if (ambush) enc.ambush = true;
  const forms = enc.forms || {};
  // A member with `levelFrom` (Warner) fights at that member's level, whatever their own record says.
  const levelOf = (m) => (typeof state.party.levelOf === 'function' ? state.party.levelOf(m.id) : m.level);
  // Who is on stage: nobody on the bench, and only the members an encounter names (`"only": ["diego"]`). Everyone
  // else is still in the band, and applyResults pays them the fight's XP.
  const onStage = state.party.members.filter((m) => !isBenched(state, m.id) && (!Array.isArray(enc.only) || enc.only.includes(m.id)));
  const party = onStage.map((m) => partySeed(data, m.id, m, { form: forms[m.id], level: levelOf(m), loan: (state.vars || {}).ch09_demo }));
  const fields = [].concat(fieldStatus || []).filter((f) => f && f.id && f.who);
  for (const g of enc.guests || []) if (!party.some((p) => p.id === g)) party.push(partySeed(data, g, {}, { form: forms[g], guest: true }));
  // Per-encounter overrides (docs/chapters/CH02_DESIGN.md "Guests at Lucky's level"): `auto` hands a member to the
  // AI for this fight only (Warner in the Riot Solo), `minHp` floors their HP.
  for (const seed of party) {
    takeStance(seed, (data.characters || {})[seed.id], state.flags);
    carryStance(seed, (data.characters || {})[seed.id], state.flags);
    plugIn(seed, state, data, rng);
    if ((enc.auto || []).includes(seed.id)) { seed.auto = true; seed.controllable = false; }
    if (enc.minHp && enc.minHp[seed.id] !== undefined) seed.minHp = enc.minHp[seed.id];
    // A riff an encounter lends for the length of the fight (HEAVIER RIFF, in the Sludge Duel): first in the list.
    const loan = ((enc.loan || {})[seed.id] || []).filter((r) => !seed.riffs.includes(r));
    if (loan.length) seed.riffs = [...loan, ...seed.riffs];
    // The map's field status opens every fight fought on it, and so does an encounter's own `status` table.
    const opening = [...((enc.status || {})[seed.id] || [])];
    for (const f of fields) if (f.who === seed.id) opening.push(f.id);
    if (shushed && noise && enc.noise !== 'stage') opening.push('SHUSHED');
    for (const id of opening) if (!seed.status.includes(id) && seed.hp > 0) seed.status.push(id);
    // A look a script carries on the field (`fieldStatus { who, sheet }`) comes on stage as the mood it shows:
    // Lucky in magenta from the foil to the verdict plays the set in `lucky_battle_rage`.
    const look = String((state.vars || {})[fieldSheetVar(seed.id)] || '');
    if (/_rage$/.test(look)) seed.moodLock = 'rage';
    else if (/_deflated$/.test(look)) seed.moodLock = 'deflated';
    else if (/_resolve$/.test(look)) seed.moodLock = 'resolve';
  }
  const inventory = state.inventory.list().filter((e) => (e.def.type || 'consumable') === 'consumable').map((e) => ({ id: e.id, qty: e.qty }));
  const script = enc.script && scripts[enc.script] ? scripts[enc.script]() : null;
  const startMeter = meter !== undefined ? meter : (enc.toonStart !== undefined && enc.toonStart !== null ? enc.toonStart : (state.meter || 0));
  const bundle = { ...data, makeSeed: (id, member = {}, opts = {}) => partySeed(data, id, member, opts) };
  // An encounter can open the room's word at a number of its own (the Great Tuber: eight. The argument did that).
  const word = noise && enc.noiseStart !== undefined ? { ...noise, letters: enc.noiseStart } : noise;
  // A lock that comes from the save, not the encounter (CH04_DESIGN.md "Locked commands, with the reason").
  const flags = state.flags || {};
  const stateLocks = STATE_LOCKS.filter((l) => flags[l.flag] && !(l.unless && flags[l.unless]) && (!l.and || flags[l.and]))
    .map(({ cmd, riff, sound, reason }) => ({ cmd, riff, sound, reason }));
  if (stateLocks.length) enc.locks = [...(enc.locks || []), ...stateLocks];
  ensureCovers(state, bundle.riffs);
  return new BattleModel({ encounter: enc, encounterId, party, data: bundle, inventory, rng, meter: startMeter, flags: state.flags, vars: state.vars, words: state.words, script, money: state.money, difficulty, noise: word });
}

/**
 * Ringing: a very loud fight (`"ringing": true` on the encounter) leaves the ears ringing when it is played to
 * the end. The player hears through Lucky, or through whoever leads when Lucky is away. Anything they wear that
 * keeps DEAF off (the earplugs) keeps the ring off too.
 */
export function ringsAfter(state, model) {
  if (!model.encounter || !model.encounter.ringing || (model.result || 'flee') === 'flee') return false;
  const party = state.party;
  const ears = party.get('lucky') || party.members[0];
  if (!ears) return true;
  const worn = Object.values(ears.equip || {}).map((id) => (id ? party.equipment[id] : null));
  return !worn.some((eq) => eq && Array.isArray(eq.immune) && eq.immune.includes('DEAF'));
}

/**
 * Write the battle outcome back into GameState: HP/AMP/KO per member, joined members, items used,
 * money spent, rewards (money, drops, XP → level-ups restore HP/AMP), meter carryover.
 * @returns {{result: string, xp: number, money: number, drops: string[], levelups: object[], itemsUsed: string[]}}
 */
export function applyResults(state, model) {
  const result = model.result || 'flee';
  const party = state.party;
  // What was on loan goes back in the glass, whoever won. One try.
  if (state.vars.ch09_demo) {
    delete state.vars.ch09_demo;
    delete state.vars.ch09_out;
    state.set('flags.ch09_tried', true);
  }
  for (const c of model.party()) {
    if (c.guest) continue;
    let m = party.get(c.id);
    if (!m && c.joined) {
      m = party.add(c.id, { level: c.level });
      if (!state.flags[`${c.id}Joined`]) state.set(`flags.${c.id}Joined`, true);
    }
    if (!m) continue;
    m.hp = c.ko ? 0 : Math.max(1, c.hp);
    m.amp = c.pedals && c.pedals.amp ? Math.min(c.amp, party.stats(c.id).maxAmp) : c.amp;
    m.status = c.ko ? ['KO'] : [];
  }
  // Whatever was plugged in has been played, so it has a name now (engine/Weld.js).
  const heard = notePlayed(state, model.party().filter((c) => c.pedals).map((c) => c.id));
  // The number Lucky pockets (docs/chapters/CH02_BRIEF.md "It's a number"): the best GUITAR SWING the player has landed.
  if (model.bestSwing > (state.vars.bestSwing || 0)) state.set('vars.bestSwing', model.bestSwing);
  for (const id of model.itemsUsed) state.inventory.remove(id, 1);
  if (model.moneySpent) state.spendMoney(model.moneySpent, 'ON STAGE');
  // The counters (engine/Stats.js): what this show added to them.
  state.stat('shows');
  for (const [k, n] of Object.entries(model.stats || {})) {
    if (k === 'riffs') for (const [id, uses] of Object.entries(n)) state.stat(`riffs.${id}`, uses);
    else if (n) state.stat(k, n);
  }
  // The zine (engine/Zine.js): who the band has now met, and how the gig went if this was one.
  noteShow(state, model.data && model.data.zine, {
    encounterId: model.encounterId, enemies: (model.combatants || []).filter((c) => c.side === 'enemy').map((c) => c.id),
    result, down: model.party().filter((c) => !c.guest && c.ko).length, cuesHit: (model.stats || {}).cuesHit || 0, cuesMissed: (model.stats || {}).cuesMissed || 0,
  });
  const summary = { result, xp: 0, money: 0, drops: [], levelups: [], itemsUsed: [...model.itemsUsed], ringing: ringsAfter(state, model), heard };
  // A cover (engine/Covers.js): beating the act it comes from teaches it.
  if (result === 'win') {
    const cover = learnCover(state, model.data.riffs, model.encounterId);
    if (cover) summary.cover = cover;
  }
  if (result === 'win' && model.rewards) {
    const r = model.rewards;
    summary.xp = r.xp; summary.money = r.money;
    state.addMoney(r.money, 'SHOWS');
    // SCRAP and parts (engine/Weld.js): what a fight in the debris leaves lying about.
    if (r.scrap) { state.scrap = (state.scrap || 0) + r.scrap; summary.scrap = r.scrap; }
    for (const item of r.drops) {
      try { state.inventory.add(item, 1); summary.drops.push(item); } catch { /* unknown item id in data: skip */ }
    }
    for (const m of party.members) {
      const def = party.def(m.id) || {};
      if (def.fixedLevel || def.levelFrom) continue;
      const up = party.addXp(m.id, r.xp);
      if (up) {
        const s = party.stats(m.id);
        m.hp = s.maxHp; m.amp = s.maxAmp; m.status = [];
        const ev = r.levelups.find((l) => l.who === m.id);
        summary.levelups.push({ who: m.id, from: up.from, to: up.to, riffs: ev ? ev.riffs : [], chops: up.chops || 0 });
        // Whoever plays at this member's level levels too (Sticky, with Lucky), and gets the jammies for it.
        for (const p of up.pinned || []) {
          const pm = party.get(p.id);
          if (!pm) continue;
          const ps = party.stats(p.id);
          pm.hp = ps.maxHp; pm.amp = ps.maxAmp; pm.status = [];
          if (p.chops > 0) summary.levelups.push({ who: p.id, from: p.from, to: p.to, riffs: [], chops: p.chops });
        }
      }
    }
    state.meter = meterCarryover(model.meter);
  } else if (result === 'flee') {
    state.meter = meterCarryover(model.meter);
  } else {
    state.meter = 0;
  }
  return summary;
}
