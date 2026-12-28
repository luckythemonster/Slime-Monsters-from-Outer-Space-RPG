// What the collision takes (docs/chapters/CH06_DESIGN.md "What the collision takes"). Pure module (no Phaser).
//
// `{"take": {"collision": true}}` applies it once, in the dark: Lucky's and Phoenix's instruments, every RIG, every
// WEAR that nobody has on, and the Folding Table. Everything else stays. The money goes in a scene of its own (CS6-09).

import { SECOND_STICKER } from './Party.js';

/** Whose instruments were on the planet. */
export const LOST_INSTRUMENTS = ['lucky', 'phoenix'];
/** Key items the planet keeps. */
export const LOST_KEYS = ['folding_table'];

/** The var that says a slot was emptied by the planet: EQUIP prints a long dash there until something goes in it. */
export const emptiedVar = (id, slot) => `emptied_${id}_${slot}`;

/** What an emptied slot reads, and the hint under it. */
export const EMPTIED = '—';
export const EMPTIED_HINT = 'Nothing.';

/** True while a slot is empty because the planet took what was in it. */
export function isEmptied(state, member, slot) {
  return !!(member && !member.equip[slot] && state.vars[emptiedVar(member.id, slot)]);
}

/** True when a piece of equipment goes with the planet. `worn`: somebody has it on. */
export function isLost(def, worn = false) {
  if (!def) return false;
  if (def.slot === 'instrument') return (def.who || []).some((id) => LOST_INSTRUMENTS.includes(id));
  if (def.slot === 'rig') return true;
  return def.slot === 'wear' && !worn;
}

/**
 * Apply it. Returns the ids that went, in the order they went (a stack is listed once).
 * @param {import('./GameState.js').default} state
 */
export function applyCollision(state) {
  const { party, inventory } = state;
  const eq = party.equipment;
  const gone = [];
  for (const m of party.members) {
    for (const slot of ['instrument', 'rig']) {
      const id = m.equip[slot];
      if (!id || !isLost(eq[id], true)) continue;
      m.equip[slot] = null;
      state.vars[emptiedVar(m.id, slot)] = true;
      gone.push(id);
      // A sticker was on the instrument. It is back on the sheet.
      if (slot !== 'instrument') continue;
      for (const at of ['sticker', SECOND_STICKER]) {
        if (!m.equip[at]) continue;
        inventory.add(m.equip[at], 1);
        m.equip[at] = null;
      }
    }
  }
  for (const e of inventory.toJSON()) {
    if (!isLost(eq[e.id]) && !LOST_KEYS.includes(e.id)) continue;
    inventory.remove(e.id, e.qty);
    gone.push(e.id);
  }
  const phoenix = party.get('phoenix');
  if (phoenix) party.equip('phoenix', 'synth');
  for (const m of party.members) {
    const max = party.stats(m.id);
    m.hp = Math.min(m.hp, max.maxHp);
    m.amp = Math.min(m.amp, max.maxAmp);
  }
  return gone;
}
