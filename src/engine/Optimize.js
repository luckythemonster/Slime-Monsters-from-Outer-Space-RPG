// OPTIMIZE on the EQUIP page: the best of what is in the bag, for one member or the whole band. Pure module (no Phaser).
//
// It fills INSTRUMENT, RIG and WEAR. The rules:
//   - Stickers are left alone. They are all taste and no numbers.
//   - A piece with a catch (it goes out of tune, it never crits, it closes a branch) is never put on. One that is
//     already on stays until something in the bag beats it.
//   - A tie keeps what is on.
//   - An empty RIG stays empty while there is a pedal on the member's board: a RIG piece would unplug it (Weld.js).
//   - Nobody is stripped. What comes off goes back in the bag, and the next member can have it.
import { isLocked } from './Party.js';
import { boardOf } from './Weld.js';

export const OPTIMIZE_SLOTS = ['instrument', 'rig', 'wear'];

/** What a point of each stat is worth. Two of LCK are one percent of crit; HP comes in tens. */
const WORTH = { hp: 0.25, amp: 0.5, atk: 1, def: 1, spd: 1, lck: 0.5 };
/** An immunity is worth a point, so the earplugs beat nothing at all. */
const IMMUNE_WORTH = 1;

export function gearScore(def) {
  if (!def) return 0;
  let n = (def.immune || []).length * IMMUNE_WORTH;
  for (const [k, worth] of Object.entries(WORTH)) n += ((def.bonus || {})[k] || 0) * worth;
  return n;
}

export const hasCatch = (def) => !!(def.selfOutOfTune || def.noCrit || (def.locks || []).length);

/** True when a member can put a piece on (the slot, `who`, and not locked). */
export const fitsMember = (def, id, slot, flags) => def.type === 'equipment' && def.slot === slot && !isLocked(def, flags) && (!def.who || def.who.includes(id));

/** Who OPTIMIZE dresses when it does the whole band. A guest walks off with whatever they have on. */
export const optimizable = (state) => state.party.members.filter((m) => state.party.def(m.id).earnsChops);

/**
 * What OPTIMIZE would change, and nothing is changed yet: `[{ who, slot, from, to }]`, at most one a slot.
 * @param {import('./GameState.js').default} state
 * @param {{id: string, equip: Record<string, string|null>}[]} members in the order they get to pick
 */
export function optimizePlan(state, members) {
  const { party, inventory, flags } = state;
  const eq = party.equipment;
  const bag = new Map(inventory.list().filter((e) => e.def.type === 'equipment').map((e) => [e.id, { def: e.def, qty: e.qty }]));
  const worn = new Map(members.map((m) => [m.id, { ...m.equip }]));
  // Round again until nobody wants anything: a piece one member hands back can be an upgrade for one who already
  // picked. Every swap raises the band's total, so it ends.
  for (let moved = true; moved;) {
    moved = false;
    for (const m of members) {
      if (party.def(m.id).noEquip) continue;
      for (const slot of OPTIMIZE_SLOTS) {
        const on = worn.get(m.id)[slot];
        if (on && isLocked(eq[on], flags)) continue;
        if (slot === 'rig' && !on && boardOf(state, m.id).some((p) => p !== null)) continue;
        let best = null;
        let bestScore = gearScore(eq[on]);
        for (const [id, { def, qty }] of bag) {
          if (qty < 1 || !fitsMember(def, m.id, slot, flags) || hasCatch(def)) continue;
          const score = gearScore(def);
          if (score > bestScore) { best = id; bestScore = score; }
        }
        if (!best) continue;
        bag.get(best).qty -= 1;
        if (on) {
          if (!bag.has(on)) bag.set(on, { def: { type: 'equipment', ...eq[on] }, qty: 0 });
          bag.get(on).qty += 1;
        }
        worn.get(m.id)[slot] = best;
        moved = true;
      }
    }
  }
  return members.flatMap((m) => OPTIMIZE_SLOTS
    .filter((slot) => (worn.get(m.id)[slot] || null) !== (m.equip[slot] || null))
    .map((slot) => ({ who: m.id, slot, from: m.equip[slot] || null, to: worn.get(m.id)[slot] })));
}

/** Do it. Everything that comes off is in the bag before anything goes on. */
export function applyOptimize(state, plan) {
  const { party, inventory } = state;
  for (const c of plan) if (c.from) inventory.add(c.from, 1);
  for (const c of plan) { inventory.remove(c.to, 1); party.equip(c.who, c.to); }
}
