// Party roster: character instances, derived stats, XP/level-ups, equipment bonuses.
// Pure module (no Phaser) so tests/data.test.mjs can exercise it in Node.
//
// characters.json shape:
//   { "xpTable": [0, 10, 25, ...],            // total XP needed to BE at level (index+1)
//     "characters": { "lucky": { "name", "sprite", "portrait", "battleSprite",
//                                "stats": { hp, amp, atk, def, spd },      // level-1 base
//                                "growth": { hp: 6, amp: 2, ... },         // per level (number) or per-level array
//                                "growthLate": { from: 9, hp: 6, amp: 1, spd: 0.5, lck: 0.3334 },  // optional: per-level
//                                                                         // rates from level `from` on (docs/PROGRESSION.md)
//                                "equip": { instrument: "beatup_guitar", rig: null, wear: null, sticker: null },
//                                "riffs": [...], "onJoin": "scriptId" } } }
// equipment.json shape: { "beatup_guitar": { "name", "slot", "bonus": { atk: 3 }, "price" } }

/**
 * Who walks in front: Lucky, unless the story has put somebody else there (`vars.leader`, set by the script command
 * `{"leader": "diego"}`). The band's own order is the player's (`Party.swap`) and does not decide this: every cutscene
 * is blocked with Lucky where the player stands. Without Lucky it is the first member.
 */
export function leaderOf(state) {
  const list = (state && state.party && state.party.members) || [];
  const id = state && state.vars && state.vars.leader;
  return (id && list.find((m) => m.id === id)) || list.find((m) => m.id === 'lucky') || list[0] || null;
}

/** Every character stat; the one list the battle bridge (battle/setup.js) and the menus share. */
export const STAT_KEYS = ['hp', 'amp', 'atk', 'def', 'spd', 'lck'];
/**
 * INSTRUMENT, RIG (the amp, the pedals, whatever it plugs into), WEAR, and the first STICKER slot on the
 * instrument (docs/PROGRESSION.md "Equipment"). Saves made before save version 2 had one `accessory` slot.
 */
export const EQUIP_SLOTS = ['instrument', 'rig', 'wear', 'sticker'];
/** An instrument welded to Mark II has room for a second sticker (`"stickers": 2`). The key is on `equip` only then. */
export const SECOND_STICKER = 'sticker2';
/** The slots a member has with what they are holding: the four, and the second sticker on a Mark II. */
export function slotsOf(equip, equipment) {
  const inst = equip && equip.instrument ? (equipment || {})[equip.instrument] : null;
  return inst && inst.stickers > 1 ? [...EQUIP_SLOTS, SECOND_STICKER] : EQUIP_SLOTS;
}
/** What goes in a slot: a piece's own `slot`. The second sticker takes a sticker. */
export const slotKind = (slot) => (slot === SECOND_STICKER ? 'sticker' : slot);
const EMPTY_EQUIP = () => ({ instrument: null, rig: null, wear: null, sticker: null });
/** The first level that pays a chop (a skill point for the PRACTICE page). */
export const CHOPS_FROM_LEVEL = 9;

/**
 * True when a piece of equipment cannot come off. `locked` holds for good; with `lockedUntil` it holds until the story
 * sets that flag (the Black Turtleneck on Phoenix and Diego: the lock lifts when Lucky tears theirs off).
 */
export function isLocked(def, flags = {}) {
  return !!(def && def.locked && !(def.lockedUntil && flags && flags[def.lockedUntil]));
}

/** The var that remembers what a member wore in a slot before the story put something on them (forced WEAR). */
export const wornBeforeVar = (id, slot) => `wornBefore_${id}_${slot}`;

/**
 * Base stats of a character definition at a level (before equipment): `growth` per stat is a number
 * (per level) or a per-level array. With `growthLate: { from, ...rates }` a numeric stat grows by `growth`
 * up to level `from - 1` and by the late rate after it (fractions floor), so the early game's tables never move.
 * @param {object} def characters.json entry
 * @param {number} [level]
 */
export function levelStats(def, level = 1) {
  const out = {};
  for (const k of STAT_KEYS) {
    const base = (def.stats && def.stats[k]) || 0;
    const g = def.growth ? def.growth[k] : 0;
    const late = def.growthLate;
    if (Array.isArray(g)) out[k] = g[Math.min(level - 1, g.length - 1)] ?? base;
    else if (late && level >= late.from && late[k] !== undefined) {
      // 1e-9: a rate written as 0.3334 for "one every third level" must not land a hair under the integer.
      out[k] = base + Math.round((g || 0) * (late.from - 2)) + Math.floor(late[k] * (level - late.from + 1) + 1e-9);
    } else out[k] = base + Math.round((g || 0) * (level - 1));
  }
  return out;
}

/**
 * `chops` are unspent skill points, `nodes` the skill-tree nodes owned, `breath` Lucky's second pool (null until
 * Chapter 7). Chapter 1 never changes them; they are here so a save made today carries into every later chapter.
 * @typedef {{id: string, level: number, xp: number, hp: number, amp: number, equip: Record<string, string|null>, status: string[], chops: number, nodes: string[], breath: number|null}} Member
 */

export class Party {
  /**
   * @param {object} characters characters.json contents
   * @param {object} equipment equipment.json contents
   */
  constructor(characters, equipment = {}) {
    this.defs = characters.characters || {};
    this.xpTable = characters.xpTable || [0];
    this.equipment = equipment;
    /** @type {Member[]} */
    this.members = [];
    /** Everyone who has ever joined (for menus/story). @type {string[]} */
    this.roster = [];
  }

  get size() { return this.members.length; }

  /** @param {string} id */
  has(id) { return this.members.some((m) => m.id === id); }

  /** @param {string} id @returns {Member|undefined} */
  get(id) { return this.members.find((m) => m.id === id); }

  /** Character definition (name, sprite, portrait…). */
  def(id) { return this.defs[id]; }

  /** Current level of a member (0 if not in the party). */
  level(id) { return this.has(id) ? this.levelOf(id) : 0; }

  /**
   * The level a member plays at. A character with `levelFrom` (Warner: "lucky") is pinned to that member's level
   * while they are in the band, and earns no XP of their own.
   */
  levelOf(id) {
    const m = this.get(id);
    if (!m) return 1;
    const from = (this.defs[id] || {}).levelFrom;
    const src = from && from !== id ? this.get(from) : null;
    return src ? src.level : m.level;
  }

  /**
   * Add a character at full HP/AMP. Returns the member (existing one if already present).
   * @param {string} id
   * @param {{level?: number}} [opts]
   */
  add(id, opts = {}) {
    const existing = this.get(id);
    if (existing) return existing;
    const def = this.defs[id];
    if (!def) throw new Error(`Party.add: unknown character "${id}"`);
    const level = opts.level || def.startLevel || 1;
    const member = {
      id,
      level,
      xp: this.xpTable[level - 1] || 0,
      hp: 0,
      amp: 0,
      equip: { ...EMPTY_EQUIP(), ...(def.equip || {}) },
      status: [],
      chops: 0,
      nodes: [],
      breath: null,
    };
    this.members.push(member);
    if (!this.roster.includes(id)) this.roster.push(id);
    const stats = this.stats(id);
    member.hp = stats.hp;
    member.amp = stats.amp;
    return member;
  }

  /** @param {string} id @returns {boolean} */
  remove(id) {
    const i = this.members.findIndex((m) => m.id === id);
    if (i < 0) return false;
    this.members.splice(i, 1);
    return true;
  }

  /**
   * Two members trade places in the band's order (the pause menu's band window). The order is the save's: the line
   * behind the leader, the marks on stage and every list of the band read it.
   * @returns {boolean} true when the order changed
   */
  swap(a, b) {
    const i = this.members.findIndex((m) => m.id === a);
    const j = this.members.findIndex((m) => m.id === b);
    if (i < 0 || j < 0 || i === j) return false;
    [this.members[i], this.members[j]] = [this.members[j], this.members[i]];
    return true;
  }

  /** Base stats at a given level (before equipment). */
  baseStats(id, level) {
    return levelStats(this.defs[id], level);
  }

  /** Sum of equipment bonuses for a member. */
  equipBonus(member) {
    const bonus = {};
    for (const k of STAT_KEYS) bonus[k] = 0;
    for (const slot of slotsOf(member.equip, this.equipment)) {
      const eq = member.equip && member.equip[slot] ? this.equipment[member.equip[slot]] : null;
      if (!eq || !eq.bonus) continue;
      for (const k of STAT_KEYS) bonus[k] += eq.bonus[k] || 0;
    }
    return bonus;
  }

  /** Full derived stats (maxHp, maxAmp, atk, def, spd, lck) including equipment. */
  stats(id) {
    const member = this.get(id);
    const level = member ? this.levelOf(id) : 1;
    const base = this.baseStats(id, level);
    const bonus = member ? this.equipBonus(member) : {};
    const out = {};
    for (const k of STAT_KEYS) out[k] = base[k] + (bonus[k] || 0);
    out.maxHp = out.hp;
    out.maxAmp = out.amp;
    return out;
  }

  /** Level for a total XP amount according to the xpTable. */
  levelForXp(xp) {
    let level = 1;
    for (let i = 1; i < this.xpTable.length; i++) {
      if (xp >= this.xpTable[i]) level = i + 1;
    }
    return level;
  }

  /** XP still needed for the next level (0 at max level). */
  xpToNext(id) {
    const m = this.get(id);
    if (!m || m.level >= this.xpTable.length) return 0;
    return Math.max(0, this.xpTable[m.level] - m.xp);
  }

  /**
   * Grant XP; applies level-ups (HP/AMP rise by the stat gain).
   * @returns {{id: string, from: number, to: number, gains: object}|null} level-up info or null
   */
  addXp(id, amount) {
    const m = this.get(id);
    if (!m) return null;
    if ((this.defs[id] || {}).levelFrom) return null; // pinned to someone else's level
    const before = this.stats(id);
    m.xp += amount;
    const newLevel = this.levelForXp(m.xp);
    if (newLevel <= m.level) return null;
    const from = m.level;
    m.level = newLevel;
    // Chops (docs/PROGRESSION.md): one per level from level 9, for the members who have a tree.
    let chops = 0;
    if ((this.defs[id] || {}).earnsChops) for (let l = from + 1; l <= newLevel; l++) if (l >= CHOPS_FROM_LEVEL) chops += 1;
    m.chops = (m.chops || 0) + chops;
    const after = this.stats(id);
    const gains = {};
    for (const k of STAT_KEYS) gains[k] = after[k] - before[k];
    m.hp = Math.min(after.maxHp, m.hp + gains.hp);
    m.amp = Math.min(after.maxAmp, m.amp + gains.amp);
    return { id, from, to: newLevel, gains, chops, pinned: this.pinnedLevelUps(id, from, newLevel) };
  }

  /**
   * Members pinned to `id`'s level (`levelFrom`) level with them. One who has a tree (`earnsChops`: Sticky) earns the
   * jammies for those levels too. Returns `[{ id, from, to, chops }]` for each pinned member in the band.
   */
  pinnedLevelUps(id, from, to) {
    const out = [];
    for (const p of this.members) {
      const def = this.defs[p.id] || {};
      if (p.id === id || def.levelFrom !== id) continue;
      let chops = 0;
      if (def.earnsChops) for (let l = from + 1; l <= to; l++) if (l >= CHOPS_FROM_LEVEL) chops += 1;
      p.chops = (p.chops || 0) + chops;
      out.push({ id: p.id, from, to, chops });
    }
    return out;
  }

  /** Grant XP to every living member. Returns the list of level-ups. */
  addXpAll(amount) {
    const ups = [];
    for (const m of this.members) {
      const up = this.addXp(m.id, amount);
      if (up) ups.push(up);
    }
    return ups;
  }

  /** Restore HP/AMP and clear status on everyone. */
  healAll() {
    for (const m of this.members) {
      const s = this.stats(m.id);
      m.hp = s.maxHp;
      m.amp = s.maxAmp;
      m.status = [];
    }
  }

  /** Heal one member by amounts (clamped). Returns actual deltas. */
  heal(id, { hp = 0, amp = 0 } = {}) {
    const m = this.get(id);
    if (!m) return { hp: 0, amp: 0 };
    const s = this.stats(id);
    const dh = Math.min(hp, s.maxHp - m.hp);
    const da = Math.min(amp, s.maxAmp - m.amp);
    m.hp += dh;
    m.amp += da;
    return { hp: dh, amp: da };
  }

  /** Equip an item id into its slot (returns the previously equipped id or null). */
  equip(id, itemId, slot = null) {
    const m = this.get(id);
    const eq = this.equipment[itemId];
    if (!m || !eq) throw new Error(`Party.equip: bad member/equipment ${id}/${itemId}`);
    const at = slot || eq.slot;
    const prev = m.equip[at] || null;
    m.equip[at] = itemId;
    return prev;
  }

  /** Empty a slot. Returns what was in it, or null. */
  unequip(id, slot) {
    const m = this.get(id);
    const prev = (m && m.equip[slot]) || null;
    if (prev) m.equip[slot] = null;
    return prev;
  }

  /** Save-shape array (ARCHITECTURE §6). */
  toJSON() {
    return this.members.map((m) => ({
      id: m.id, level: m.level, xp: m.xp, hp: m.hp, amp: m.amp,
      equip: { ...m.equip }, status: [...m.status],
      chops: m.chops || 0, nodes: [...(m.nodes || [])], breath: m.breath ?? null,
    }));
  }

  /** Restore from save data. */
  fromJSON(members, roster) {
    this.members = (members || []).map((m) => ({
      id: m.id, level: m.level || 1, xp: m.xp || 0, hp: m.hp ?? 1, amp: m.amp ?? 0,
      equip: { ...EMPTY_EQUIP(), ...(m.equip || {}) }, status: [...(m.status || [])],
      chops: m.chops || 0, nodes: [...(m.nodes || [])], breath: m.breath ?? null,
    }));
    this.roster = roster ? [...roster] : this.members.map((m) => m.id);
  }
}
