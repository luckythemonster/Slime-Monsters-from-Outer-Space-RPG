// PRACTICE: the skill trees (docs/PROGRESSION.md "Chops" and "The trees"). Pure module, no Phaser: the pause
// menu's page, the script command and the tests all read the same rules from here. The player reads "jammy" and
// "jammies" for the skill point. The save field and the code keep `chops`.
//
// practice.json shape:
//   { "tiers": [{ "tier": 0, "opens": 1, "cost": 0 }, ...],     // the chapter that opens a tier, and a node's price
//     "nodesPerTier": [0, 2, 2, 2, 1],                          // how many nodes a branch has on each tier
//     "members": { "lucky": [ { "id": "guitar", "name": "GUITAR", "tag": "HIGH", "kit": "Power Chord. ...",
//                               "nodes": [ { "id", "tier", "name", "riff" | "passive", "help" } ] },
//                             { "id": "synth", "name": "SYNTH", "closed": true, "nodes": [] },
//                             { "id": "talk", "name": "TALK", "opens": "talkUnlocked", "nodes": [ ... ] } ] } }
// A node with `riff` teaches that riff (riffs.json carries the same id in its `node` field). A node with
// `passive` is always on, and BattleModel knows it by name (PASSIVES). A branch with `closed` is not written yet.
// A branch with `tiersOpen` opens a tier later than everybody else's (Phoenix's SYNTH: `{ "2": 8 }`).
// A branch with `opens` is closed until the story sets that flag (Diego's TALK column, from CS3-11).
// A node with `story: true` sits on tier 0 and cannot be bought: a script gives it (`{"give": {"node": "puddle"}}`),
// and the page shows it beside the kit from then on.

/** What the player reads for a number of skill points: "1 jammy", "2 jammies". */
export const jammies = (n) => `${n} ${n === 1 ? 'jammy' : 'jammies'}`;

/** True while a branch cannot be bought from: it is not written yet, or the story has not opened it. */
export function branchClosed(branch, flags = null) {
  if (!branch) return true;
  if (branch.closed) return true;
  return !!branch.opens && !(flags && flags[branch.opens]);
}

/** @returns {{tier: number, opens: number, cost: number}|null} */
export function tierDef(practice, tier) {
  return ((practice && practice.tiers) || []).find((t) => t.tier === tier) || null;
}

/** The chapter that opens a tier on a branch: the tier's own, unless the branch comes later (`tiersOpen`: SYNTH). */
const opensOn = (branch, tier) => Math.max(tier.opens, ((branch && branch.tiersOpen) || {})[tier.tier] || 0);

/** The branches of a member's tree, in column order. Members with no tree (Warner) get an empty list. */
export function branchesOf(practice, memberId) {
  return ((practice && practice.members) || {})[memberId] || [];
}

/** Members of a party who have a tree at all. */
export function practicing(practice, members) {
  return (members || []).filter((m) => branchesOf(practice, m.id).length > 0);
}

/** @returns {{node: object, branch: object}|null} */
export function findNode(practice, memberId, nodeId) {
  for (const branch of branchesOf(practice, memberId)) {
    const node = (branch.nodes || []).find((n) => n.id === nodeId);
    if (node) return { node, branch };
  }
  return null;
}

/**
 * Where a node stands for a member: owned, open (it can be bought now, chops allowing) or locked, with the
 * sentence the page shows.
 * @param {object} practice practice.json
 * @param {{id: string, chops?: number, nodes?: string[]}} member
 * @param {string} nodeId
 * @param {number} chapter the chapter the save is in
 * @param {Record<string, any>|null} [flags] the story flags (a branch with `opens` reads one)
 * @returns {{state: 'owned'|'open'|'locked', cost: number, affordable: boolean, reason: string}}
 */
export function nodeState(practice, member, nodeId, chapter, flags = null) {
  const found = findNode(practice, member.id, nodeId);
  if (!found) return { state: 'locked', cost: 0, affordable: false, reason: 'Nobody teaches that.' };
  const { node, branch } = found;
  const tier = tierDef(practice, node.tier) || { opens: 99, cost: 0 };
  const owned = member.nodes || [];
  const chops = member.chops || 0;
  if (owned.includes(nodeId)) return { state: 'owned', cost: tier.cost, affordable: true, reason: 'Learned.' };
  if (node.story || branchClosed(branch, flags)) return { state: 'locked', cost: tier.cost, affordable: false, reason: 'Not yet.' };
  if (chapter < opensOn(branch, tier)) return { state: 'locked', cost: tier.cost, affordable: false, reason: `Opens in Chapter ${opensOn(branch, tier)}.` };
  // One node owned in the tier below, on the same branch. Tier 0 is the kit everybody starts with.
  if (node.tier > 1 && !(branch.nodes || []).some((n) => n.tier === node.tier - 1 && owned.includes(n.id))) {
    return { state: 'locked', cost: tier.cost, affordable: false, reason: `Needs a tier ${node.tier - 1} ${branch.name} node.` };
  }
  const affordable = chops >= tier.cost;
  return { state: 'open', cost: tier.cost, affordable, reason: affordable ? `${jammies(tier.cost)}.` : `Needs ${jammies(tier.cost)}.` };
}

/**
 * Spend chops on a node. It stays bought, until Bajonka rearranges the branch (refundBranch).
 * @returns {{ok: boolean, reason: string, node?: object}}
 */
export function buyNode(practice, member, nodeId, chapter, flags = null) {
  const st = nodeState(practice, member, nodeId, chapter, flags);
  if (st.state !== 'open') return { ok: false, reason: st.reason };
  if (!st.affordable) return { ok: false, reason: st.reason };
  member.chops = (member.chops || 0) - st.cost;
  if (!Array.isArray(member.nodes)) member.nodes = [];
  member.nodes.push(nodeId);
  return { ok: true, reason: 'Learned.', node: findNode(practice, member.id, nodeId).node };
}

/** The nodes of a branch a member paid for, and what they paid. What the story gave them is not in it. */
export function boughtIn(practice, member, branchId) {
  const branch = branchesOf(practice, member.id).find((b) => b.id === branchId);
  const nodes = ((branch && branch.nodes) || []).filter((n) => !n.story && (member.nodes || []).includes(n.id));
  return { ids: nodes.map((n) => n.id), chops: nodes.reduce((sum, n) => sum + (tierDef(practice, n.tier) || { cost: 0 }).cost, 0) };
}

/**
 * REARRANGEMENT (docs/PROGRESSION.md "A build is a setlist"): every jammy in one branch comes back and its bought
 * nodes close. Story nodes stay.
 * @returns {number} the jammies that came back
 */
export function refundBranch(practice, member, branchId) {
  const { ids, chops } = boughtIn(practice, member, branchId);
  member.nodes = (member.nodes || []).filter((id) => !ids.includes(id));
  member.chops = (member.chops || 0) + chops;
  return chops;
}

/**
 * The page as a grid, for one member: one column per branch, one row per tier (0 at the top). Each cell is a
 * node, the kit (tier 0), or a padlock for a node that is not written into this chapter's data yet.
 * @returns {{branches: {id: string, name: string, tag: string, closed: boolean}[], rows: {tier: number, opens: number, cost: number, cells: object[][]}[]}}
 */
export function grid(practice, member, chapter, flags = null) {
  const branches = branchesOf(practice, member.id);
  const per = (practice && practice.nodesPerTier) || [0, 2, 2, 2, 1];
  const rows = [];
  for (const t of (practice && practice.tiers) || []) {
    const cells = branches.map((branch) => {
      if (branchClosed(branch, flags)) return [{ kind: 'closed', state: 'locked', name: branch.name, help: 'Not yet.' }];
      const nodes = (branch.nodes || []).filter((n) => n.tier === t.tier && !n.story);
      if (t.tier === 0) {
        // The kit, and beside it what the story has taught them. Until it has, there is nothing to see.
        const taught = (branch.nodes || []).filter((n) => n.story && (member.nodes || []).includes(n.id));
        return [{ kind: 'kit', state: 'owned', name: `${branch.name} kit`, help: branch.kit || '' },
          ...taught.map((n) => ({ kind: 'node', id: n.id, name: n.name, help: n.help || '', ...nodeState(practice, member, n.id, chapter, flags) }))];
      }
      if (nodes.length) {
        return nodes.map((n) => {
          const st = nodeState(practice, member, n.id, chapter, flags);
          return { kind: 'node', id: n.id, name: n.name, help: n.help || '', ...st };
        });
      }
      const n = per[t.tier] || 1;
      return Array.from({ length: n }, () => ({ kind: 'future', state: 'locked', name: '???', help: `Opens in Chapter ${opensOn(branch, t)}.` }));
    });
    rows.push({ tier: t.tier, opens: t.opens, cost: t.cost, cells });
  }
  return { branches: branches.map((b) => ({ id: b.id, name: b.name, tag: b.tag || '', closed: branchClosed(b, flags) })), rows };
}
