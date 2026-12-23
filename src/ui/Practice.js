// Runs the PRACTICE page until the player backs out: the grid (PracticePanel), the question, the jammy spent.
// The pause menu opens it, and so does the `practice` script command the first time a jammy arrives.
import practice from '../data/practice.json';
import { audioCall } from '../engine/Audio.js';
import { buyNode, findNode, practicing } from '../engine/Practice.js';

export { practice as PRACTICE };

/**
 * @param {object} ui the UI service
 * @param {import('../engine/GameState.js').GameState} state
 * @param {() => boolean} [closed] true when the scene that opened the page has gone away
 * @param {{sel?: object}} [memory] where the cursor was left (the pause menu's; a script opens the page at the top)
 */
export async function runPractice(ui, state, closed = () => false, memory = {}) {
  const party = state.party;
  const nameOf = (id) => (party.def(id) || {}).name || id;
  for (;;) {
    const members = practicing(practice, party.members);
    if (!members.length) { await ui.say({ text: 'Nobody here has anything to practice.', who: 'narrator' }); return; }
    const res = await ui.practice({ practice, members, nameOf, chapter: state.chapter || 1, flags: state.flags, sel: memory.sel || {} });
    if (res && res.sel) memory.sel = res.sel;
    if (closed() || !res || res.type !== 'node') return;
    const member = party.get(res.member);
    const found = findNode(practice, res.member, res.node);
    if (!member || !found) return;
    const pick = await ui.choice([`Learn ${found.node.name}`, 'Not yet'], { cancelIndex: 1 });
    if (closed()) return;
    if (pick === 0) {
      const bought = buyNode(practice, member, res.node, state.chapter || 1, state.flags);
      if (bought.ok) {
        audioCall('sfx', 'item');
        await ui.toast(`${nameOf(res.member)} learned ${found.node.name}.`);
      } else await ui.say({ text: bought.reason, who: 'narrator' });
      if (closed()) return;
    }
    // Under autoAdvance (tests) the page answers itself once and leaves.
    if (ui.autoAdvance) return;
  }
}
