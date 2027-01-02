// Status effects (design_systems.md "Status effects"). Durations in rounds; reapplying refreshes;
// TEMPO UP and TEMPO DOWN cancel each other. Pure module.

/**
 * @typedef {object} StatusDef
 * @property {string} name   HUD label
 * @property {number} turns  default duration in rounds (0 = until cured)
 * @property {'round'|'turn'|'never'} tick  when the counter decrements: at round end, when the holder's
 *                                        turn comes (DAZED: consumed by the skipped turn), or never
 * @property {string} icon   ui atlas frame (falls back to text)
 * @property {object} [mods] stat modifiers: atkMult, defMult, defAdd, spdAdd
 * @property {boolean} [bad] true for debuffs (a move that strips buffs takes only what is not)
 * @property {boolean} [sticky] survives KO and "cure everything" effects; only a cure that names it removes it
 * @property {boolean} [untargetable] the holder cannot be chosen as a target (HIDING, BURROWED)
 * @property {boolean} [skipsTurn] the holder's turn is skipped while it lasts (DAZED, STUNNED)
 * @property {boolean} [keepsTurn] every turn of the holder's goes by unspent, and the status stays (REVERENT)
 * @property {string} [immuneAs] an immunity to this other status blocks it too (STUNNED is DAZED by another name)
 * @property {string} [skipLine] what the message strip says on the skipped turn ("{name}" is the holder)
 * @property {boolean} [keepsLock] a skipped turn that does not break a telegraphed lock (READING: the shot is only late)
 * @property {{cmd?: string, riff?: string, branch?: string, reason: string}[]} [locks] commands, riffs or branches
 *           the holder cannot use while it lasts, each with the line that says why (SHUSHED)
 * @property {boolean} [last] the holder acts last in every round (DRAGGING)
 * @property {boolean} [noCrit] the holder's hits are never crits (BRUISED)
 * @property {boolean} [halvesToon] the band's Punk gains are halved while anyone carries it (BRUISED)
 */

/** @type {Record<string, StatusDef>} */
export const STATUS = {
  DAZED: { name: 'DAZED', turns: 1, tick: 'turn', icon: 'icon_dazed', bad: true, skipsTurn: true },
  // The Riot Drone's ZAP: DAZED under another name. Whatever blocks DAZED (the sunglasses) blocks it.
  STUNNED: { name: 'STUNNED', turns: 1, tick: 'turn', icon: 'icon_stunned', bad: true, skipsTurn: true, immuneAs: 'DAZED' },
  DEAF: { name: 'DEAF', turns: 3, tick: 'round', icon: 'icon_deaf', bad: true },
  OUT_OF_TUNE: { name: 'OUT OF TUNE', turns: 3, tick: 'round', icon: 'icon_outoftune', bad: true },
  TEMPO_DOWN: { name: 'TEMPO DOWN', turns: 3, tick: 'round', icon: 'icon_tempo_down', bad: true, cancels: 'TEMPO_UP' },
  TEMPO_UP: { name: 'TEMPO UP', turns: 3, tick: 'round', icon: 'icon_tempo_up', bad: false, cancels: 'TEMPO_DOWN' },
  BRISTLING: { name: 'BRISTLING', turns: 3, tick: 'round', icon: 'icon_bristling', bad: false, mods: { atkMult: 1.5, defMult: 0.75 } },
  // RESOLVE (Chapter 6, Lucky's story node): the same half again, and nothing given up for it.
  RESOLVED: { name: 'RESOLVED', turns: 3, tick: 'round', icon: 'icon_bristling', bad: false, mods: { atkMult: 1.5 } },
  SLIMED: { name: 'SLIMED', turns: 4, tick: 'round', icon: 'icon_slimed', bad: true, mods: { defAdd: -3 } },
  BAKED: { name: 'BAKED', turns: 3, tick: 'round', icon: 'icon_baked', bad: false, mods: { spdAdd: -3, defAdd: 3 } },
  ON_HOLD: { name: 'ON HOLD', turns: 2, tick: 'round', icon: 'icon_onhold', bad: false },
  DEADPAN: { name: 'DEADPAN', turns: 3, tick: 'round', icon: 'icon_deadpan', bad: false, mods: { defMult: 1.5 } },
  BASS_DOWN: { name: 'BASS DOWN', turns: 3, tick: 'round', icon: 'icon_bass_down', bad: true, mods: { atkMult: 0.75 } },
  BASS_UP: { name: 'BASS UP', turns: 3, tick: 'round', icon: 'icon_bass_up', bad: false, mods: { atkMult: 1.25 } },
  // HEX (Chapter 9, NIGHT SCHOOL): what it was leaning on has turned on it. ATK and DEF down a quarter.
  HEXED: { name: 'HEXED', turns: 3, tick: 'round', icon: 'icon_bass_down', bad: true, mods: { atkMult: 0.75, defMult: 0.75 } },
  // One Drop (Chapter 9, the fourth stool): everybody sweats. ATK up a quarter.
  SWEATING: { name: 'SWEATING', turns: 2, tick: 'round', icon: 'icon_bass_up', bad: false, mods: { atkMult: 1.25 } },
  // Chapter 2 (docs/chapters/CH02_DESIGN.md "Statuses"). MELTING is a field status: the map puts it on Phoenix at
  // the start of every fight there. DEF x0.75 here; the 5% drip at the end of each round is in BattleModel.endRound.
  MELTING: { name: 'MELTING', turns: 0, tick: 'never', icon: 'icon_melting', bad: true, sticky: true, mods: { defMult: 0.75 } },
  // No turn, cannot be targeted, does not count as standing. Ends on a scripted rally.
  HIDING: { name: 'HIDING', turns: 0, tick: 'never', icon: 'icon_hiding', bad: true, sticky: true, untargetable: true },
  // Can be targeted; the turn is spent. Ends on a scripted rally.
  CONFUSED: { name: 'CONFUSED', turns: 0, tick: 'never', icon: 'icon_confused', bad: true, sticky: true },
  // An enemy has a lock on this member (telegraphed skills). Cleared when the shot fires or the lock breaks.
  TARGETED: { name: 'TARGETED', turns: 0, tick: 'never', icon: 'icon_targeted', bad: true, sticky: true },
  // The Seed Drill under the mud between its lock and its strike.
  BURROWED: { name: 'BURROWED', turns: 0, tick: 'never', icon: 'icon_hiding', bad: false, sticky: true, untargetable: true },
  // Diego's Hold Space: the holder takes half damage.
  HOLD_SPACE: { name: 'HOLD SPACE', turns: 2, tick: 'round', icon: 'icon_hold_space', bad: false, dmgTakenMult: 0.5 },
  // The Scarecrow Unit's Yield Review, on its allies.
  YIELD_UP: { name: 'YIELD UP', turns: 2, tick: 'round', icon: 'icon_bass_up', bad: false, mods: { atkMult: 1.25 } },
  // PRACTICE, tier 1 (docs/PROGRESSION.md). Banter: the enemy's ATK is down 20%.
  HECKLED: { name: 'HECKLED', turns: 3, tick: 'round', icon: 'icon_heckled', bad: true, mods: { atkMult: 0.8 } },
  // PRACTICE, tier 2 (docs/PROGRESSION.md). Heavy Aura: the enemy's ATK is down 25%.
  HEAVY_AURA: { name: 'HEAVY AURA', turns: 3, tick: 'round', icon: 'icon_heckled', bad: true, mods: { atkMult: 0.75 } },
  // Duct Tape: the next hit on the holder is absorbed, and that spends it.
  TAPED: { name: 'TAPED', turns: 0, tick: 'never', icon: 'icon_hold_space', bad: false },
  // Flying Squirrel: flattened. The next PHYS hit on the holder misses, and that spends it.
  FLAT: { name: 'FLAT', turns: 0, tick: 'never', icon: 'icon_hiding', bad: false },
  // Lucky, poured out on the floor (docs/chapters/CH05_DESIGN.md): nothing hits a puddle until its next turn.
  POURED: { name: 'POURED', turns: 1, tick: 'turn', icon: 'icon_hiding', bad: false, untargetable: true },
  // The Lighter: the first time the holder drops this fight, the room calls them back up (BattleModel.handleZero).
  ENCORE: { name: 'ENCORE', turns: 0, tick: 'never', icon: 'icon_encore', bad: false },
  // Chapter 3 (docs/chapters/CH03_DESIGN.md "Statuses").
  // The Shush: RIFF, NOISE and Syncs are closed, and STRUM does half (BattleModel.doStrum). Nothing cures it.
  // Covers (docs/PROGRESSION.md "Covers"). HUSHED is SHHHH: an enemy that carries it cannot use a NOISE move.
  // COVERED is DEDUCTIBLE: the first 10 of every hit on the holder does nothing.
  HUSHED: { name: 'HUSHED', turns: 2, tick: 'round', icon: 'icon_shushed', bad: true },
  COVERED: { name: 'COVERED', turns: 2, tick: 'round', icon: 'icon_hold_space', bad: false, deductible: 10 },
  SHUSHED: {
    name: 'SHUSHED', turns: 2, tick: 'round', icon: 'icon_shushed', bad: true, sticky: true,
    locks: [
      { cmd: 'riff', reason: 'She is looking right at you.' },
      { cmd: 'noise', reason: 'She is looking right at you.' },
      { cmd: 'sync', reason: 'She is looking right at you.' },
    ],
  },
  // A field status, carried by a script: Phoenix acts last, plays LOW 10% heavier and never locks in.
  DRAGGING: { name: 'DRAGGING', turns: 0, tick: 'never', icon: 'icon_dragging', bad: true, sticky: true, last: true },
  // A field status, carried by a script: Lucky after the incident. ATK down 20%, no crits, Punk gains halved.
  BRUISED: { name: 'BRUISED', turns: 0, tick: 'never', icon: 'icon_bruised', bad: true, sticky: true, mods: { atkMult: 0.8 }, noCrit: true, halvesToon: true },
  // The Heirloom Tomato's Heritage: its ATK is up while it remembers where it came from.
  HERITAGE: { name: 'HERITAGE', turns: 2, tick: 'round', icon: 'icon_bass_up', bad: false, mods: { atkMult: 1.25 } },
  // BAJONKA served it. It loses its next turn to the contract, and a lock it held fires a turn late.
  READING: { name: 'READING', turns: 1, tick: 'turn', icon: 'icon_reading', bad: true, sticky: true, skipsTurn: true, keepsLock: true, skipLine: '{name} turns a page.' },
  // The mansion (docs/chapters/CH03_DESIGN.md "Statuses"). SPLATTER: the holder counts as slime, so it can Sync.
  COATED: { name: 'COATED', turns: 3, tick: 'round', icon: 'icon_coated', bad: false },
  // SCHLUCK, Don't Hug Him: the holder loses its next turn.
  STUCK: { name: 'STUCK', turns: 1, tick: 'turn', icon: 'icon_stuck', bad: true, skipsTurn: true, skipLine: '{name} is stuck.' },
  // Shannon gave a note and the holder took it (a HECKLED member who TUNEs, in the Dome). ATK up 20%.
  NOTED: { name: 'NOTED', turns: 3, tick: 'round', icon: 'icon_noted', bad: false, mods: { atkMult: 1.2 } },
  // The Sommelier Drone's Pairing: an ally's ATK is up while the wine is still open.
  PAIRED: { name: 'PAIRED', turns: 2, tick: 'round', icon: 'icon_bass_up', bad: false, mods: { atkMult: 1.25 } },
  // The Smart Pane's Opaque: its DEF is up, which is a shield (Odd Accent's half again).
  OPAQUE: { name: 'OPAQUE', turns: 2, tick: 'round', icon: 'icon_deadpan', bad: false, mods: { defMult: 1.5 } },
  // Chapter 4 (docs/chapters/CH04_DESIGN.md "Statuses").
  // The Wristband Checker's Wrong Color: ITEM is closed until the end of the next round.
  WRONG_COLOR: {
    name: 'WRONG COLOR', turns: 2, tick: 'round', icon: 'icon_wrong_color', bad: true,
    locks: [{ cmd: 'item', reason: 'That wristband does not get items.' }],
  },
  // The button (the Tall Guitarist's BZZZZT): RIFF and NOISE are closed for a round. STRUM still plays, quietly.
  UNPLUGGED: {
    name: 'UNPLUGGED', turns: 1, tick: 'round', icon: 'icon_unplugged', bad: true,
    locks: [
      { cmd: 'riff', reason: 'UNPLUGGED' },
      { cmd: 'noise', reason: 'UNPLUGGED' },
      { cmd: 'sync', reason: 'UNPLUGGED' },
    ],
  },
  // Salamander: the first PHYS hit on him each round goes over (FLAT, renewed every round, `traits.onHisBack`).
  ON_HIS_BACK: { name: 'ON HIS BACK', turns: 0, tick: 'never', icon: 'icon_on_his_back', bad: false, sticky: true },
  // Alibi's Calibrate: his next move marked `calibrated` goes to whoever has done the most damage this fight.
  CALIBRATED: { name: 'CALIBRATED', turns: 0, tick: 'never', icon: 'icon_calibrated', bad: false },
  // The Ad Blimp, brought down where PHYS can reach it (BattleModel.attack, `traits.aloft`).
  SAGGING: { name: 'SAGGING', turns: 2, tick: 'round', icon: 'icon_sagging', bad: true, sticky: true },
  // The Ad Blimp's NOW LEASING: its DEF is up while the banner is out.
  LEASING: { name: 'NOW LEASING', turns: 2, tick: 'round', icon: 'icon_leasing', bad: false, mods: { defMult: 1.5 } },
  // Chapter 5 (docs/chapters/CH05_DESIGN.md "The Audit"). Kevin was given an answer to what he asked.
  PROCESSING: { name: 'PROCESSING', turns: 1, tick: 'turn', icon: 'icon_reading', bad: true, sticky: true, skipsTurn: true, skipLine: '{name} is processing.' },
  // Chapter 6 (docs/chapters/CH06_DESIGN.md "The Sludge Duel"). Both are pinned by the script: nothing cures them.
  // REVERENT: Diego, listening. He can be hit and healed, and he does not act.
  REVERENT: { name: 'REVERENT', turns: 0, tick: 'never', icon: 'icon_reverent', bad: true, sticky: true, keepsTurn: true },
  // GRINDING: Sticky, waiting for a snare hit fifteen minutes away (the 5% is in BattleModel.endRound).
  GRINDING: { name: 'GRINDING', turns: 0, tick: 'never', icon: 'icon_grinding', bad: true, sticky: true },
  // PRACTICE, tier 3 (docs/PROGRESSION.md, Chapter 7). FRAYED is Plasma Strings. WAH: the holder's next attack misses, and
  // that spends it (BattleModel.doSkill). CHILL: its next action waits a round, and a lock it holds waits with it.
  // OFF THE MARKET (Real Estate): no new buffs (BattleModel.inflict). WELDED: Spot Weld, for the fight.
  FRAYED: { name: 'FRAYED', turns: 3, tick: 'round', icon: 'icon_outoftune', bad: true, mods: { defMult: 0.75 } },
  WAH: { name: 'WAH', turns: 0, tick: 'never', icon: 'icon_dazed', bad: true },
  CHILL: { name: 'CHILL', turns: 1, tick: 'turn', icon: 'icon_tempo_down', bad: true, skipsTurn: true, keepsLock: true, skipLine: '{name} will get to it.' },
  OFF_MARKET: { name: 'OFF THE MARKET', turns: 3, tick: 'round', icon: 'icon_leasing', bad: true },
  WELDED: { name: 'WELDED', turns: 0, tick: 'never', icon: 'icon_bass_up', bad: false, mods: { atkMult: 1.25 } },
  // Chapter 8 (docs/chapters/CH08_DESIGN.md "Party and progression"). COMMUNED: the holder's next attack does half, and that
  // spends it (BattleModel.act). FILTERED is Filter Sweep: what it resists, it does not resist for now.
  COMMUNED: { name: 'COMMUNED', turns: 0, tick: 'never', icon: 'icon_hold_space', bad: true },
  // Chapter 9 (docs/chapters/CH09_DESIGN.md "Party and progression"). COWARD: the holder's next attack does half and goes to
  // Phoenix. OFFLINE is Touch Base Offline: it is not in the room, and nothing reaches it.
  COWARD: { name: 'COWARD', turns: 0, tick: 'never', icon: 'icon_heckled', bad: true },
  OFFLINE: { name: 'OFFLINE', turns: 2, tick: 'round', icon: 'icon_hiding', bad: true, sticky: true, untargetable: true, keepsTurn: true },
  FILTERED: { name: 'FILTERED', turns: 2, tick: 'round', icon: 'icon_heckled', bad: true },
  KO: { name: 'KO', turns: 0, tick: 'never', icon: 'icon_ko', bad: true },
};

export const STATUS_IDS = Object.keys(STATUS);

/** Normalize loose spellings ("OUT OF TUNE", "tempo down") to a status id. */
export function statusId(s) {
  if (!s) return null;
  const key = String(s).trim().toUpperCase().replace(/[\s-]+/g, '_');
  return STATUS[key] ? key : null;
}

/** @param {{status: {id: string, turns: number}[]}} c */
export function hasStatus(c, id) {
  return !!(c && c.status && c.status.some((s) => s.id === id));
}

/**
 * Apply (or refresh) a status. Returns true when it was applied, false when immune/cancelled.
 * `c.immune` is an array of status ids (equipment); `c.minHp` combatants can still be statused.
 */
export function applyStatus(c, id, turns) {
  const def = STATUS[id];
  if (!def) return false;
  if (c.immune && (c.immune.includes(id) || (def.immuneAs && c.immune.includes(def.immuneAs)))) return false;
  if (!c.status) c.status = [];
  if (def.cancels && hasStatus(c, def.cancels)) {
    removeStatus(c, def.cancels);
    return false; // the two cancel out
  }
  const dur = turns ?? def.turns;
  const cur = c.status.find((s) => s.id === id);
  if (cur) cur.turns = Math.max(cur.turns, dur);
  else c.status.push({ id, turns: dur });
  return true;
}

/**
 * Remove a status; returns true when it was present. A pinned entry (`pinned`: a status no cure reaches, such as
 * Diego's OUT OF TUNE in the Library set) stays unless `force` is passed.
 */
export function removeStatus(c, id, { force = false } = {}) {
  if (!c.status) return false;
  const i = c.status.findIndex((s) => s.id === id);
  if (i < 0) return false;
  if (c.status[i].pinned && !force) return false;
  c.status.splice(i, 1);
  return true;
}

/** The line a pinned status answers a cure with, `true` when it has none, or null when the status is not pinned. */
export function pinnedReason(c, id) {
  const s = ((c && c.status) || []).find((x) => x.id === id && x.pinned);
  return s ? s.pinned : null;
}

/**
 * Remove every status (optionally only debuffs). Sticky statuses (MELTING, HIDING, CONFUSED, TARGETED) stay unless
 * `sticky` is passed: a KO or a Shared Aura does not dry Phoenix off. Returns the removed ids.
 */
export function clearStatuses(c, { onlyBad = false, sticky = false } = {}) {
  if (!c.status) return [];
  const removed = [];
  c.status = c.status.filter((s) => {
    const drop = s.id !== 'KO' && !s.pinned && (!onlyBad || STATUS[s.id].bad) && (sticky || !STATUS[s.id].sticky);
    if (drop) removed.push(s.id);
    return !drop;
  });
  return removed;
}

/** Round-end tick: decrement round-ticking statuses; returns the ids that expired. */
export function tickRound(c) {
  if (!c.status) return [];
  const expired = [];
  for (const s of c.status) {
    if (STATUS[s.id].tick !== 'round' || s.pinned) continue;
    s.turns -= 1;
    if (s.turns <= 0) expired.push(s.id);
  }
  c.status = c.status.filter((s) => !expired.includes(s.id));
  return expired;
}

/** Stat modifiers from every status the combatant carries. */
export function statusMods(c) {
  const out = { atkMult: 1, defMult: 1, defAdd: 0, spdAdd: 0 };
  for (const s of c.status || []) {
    const m = STATUS[s.id] && STATUS[s.id].mods;
    if (!m) continue;
    out.atkMult *= m.atkMult ?? 1;
    out.defMult *= m.defMult ?? 1;
    out.defAdd += m.defAdd ?? 0;
    out.spdAdd += m.spdAdd ?? 0;
  }
  return out;
}

/** Buff ids (not bad) a combatant carries, for the moves that strip one. */
export function buffs(c) {
  return (c.status || []).filter((s) => !STATUS[s.id].bad && !STATUS[s.id].sticky && s.id !== 'ON_HOLD').map((s) => s.id);
}

/** What a status takes off the front of every hit on its holder (COVERED), or 0. */
export function statusDeductible(c) {
  return Math.max(0, ...((c && c.status) || []).map((s) => (STATUS[s.id] && STATUS[s.id].deductible) || 0));
}

/** The buff that does the most for its holder: the biggest multiplier it gives, whichever way it points. */
export function strongestBuff(c) {
  const weight = (id) => {
    const d = STATUS[id] || {};
    const m = d.mods || {};
    return Math.max(m.atkMult || 1, m.defMult || 1, d.dmgTakenMult ? 1 / d.dmgTakenMult : 1, 1 + Math.abs(m.defAdd || 0) / 10, 1 + Math.abs(m.spdAdd || 0) / 10);
  };
  return buffs(c).reduce((best, id) => (best === null || weight(id) > weight(best) ? id : best), null);
}

/** True when a status with the given flag (`untargetable`, `skipsTurn`) is on the combatant. */
export function hasFlag(c, flag) {
  return !!(c && c.status && c.status.some((s) => STATUS[s.id] && STATUS[s.id][flag]));
}

/** Product of every `dmgTakenMult` the combatant carries (Hold Space). */
export function damageTakenMult(c) {
  let m = 1;
  for (const s of (c && c.status) || []) if (STATUS[s.id] && STATUS[s.id].dmgTakenMult !== undefined) m *= STATUS[s.id].dmgTakenMult;
  return m;
}
