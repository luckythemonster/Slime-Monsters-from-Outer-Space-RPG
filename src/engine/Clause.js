// [Shout] on the map (docs/chapters/CH07_DESIGN.md "On the map"): a clause shouted at a gap goes solid in it, and is
// floor from then on.
//
//   "gaps": [{ "id": "first", "y": 9, "x0": 14, "x1": 20 }]     void tiles, east to west, both ends included
//
// Lucky stands at the edge, or on the end of what is already there, and faces along the gap. A clause covers a tile for
// every four of its letters. One that is too short is a pier: walk out and shout another. What is too long breaks off
// at the far side. Blocks are in the save (`vars.clauses.<map>.<gap>`) and stay for the rest of the game.
//
// An entity with `"floats": true` (a salvage drone) lives in the gap: open void is its floor, and a block is a wall.
//
// The map uses the fight's Breath (engine/Terms.js), on the member: null is full. A point comes back a second, standing
// still, so nobody is ever stuck. Pure module (no Phaser): the drawing is in ExploreScene and ui/ClauseArt.js.
import { leaderOf } from './Party.js';
import { bankOf, maxBreath, BREATH_REST_MS, termsOn } from './Terms.js';

export const gapsOf = (mapDef) => (mapDef && Array.isArray(mapDef.gaps) ? mapDef.gaps : []);
export const gapAt = (mapDef, x, y) => gapsOf(mapDef).find((g) => g.y === y && x >= g.x0 && x <= g.x1) || null;

/** The blocks in one gap: `[{ id, x, n, dir }]`, `x` the west end, `n` tiles long, `dir` the way it was shouted. */
export function blocksIn(state, mapId, gapId) {
  const all = state && state.vars && state.vars.clauses;
  return (all && all[mapId] && all[mapId][gapId]) || [];
}

/** Every block on a map, each with its gap: `[{ gap, y, id, x, n, dir }]`. */
export function blocksOf(state, mapDef) {
  return gapsOf(mapDef).flatMap((g) => blocksIn(state, mapDef.id, g.id).map((b) => ({ gap: g.id, y: g.y, ...b })));
}

export function isCovered(state, mapDef, x, y) {
  const g = gapAt(mapDef, x, y);
  return !!g && blocksIn(state, mapDef.id, g.id).some((b) => x >= b.x && x < b.x + b.n);
}

/** Open void inside a gap: where a drone can be, and nobody else. */
export const isOpenGap = (state, mapDef, x, y) => !!gapAt(mapDef, x, y) && !isCovered(state, mapDef, x, y);

/** True while some of a gap is still open. */
export const gapOpen = (state, mapDef, id) => {
  const g = gapsOf(mapDef).find((q) => q.id === id);
  if (!g) return false;
  for (let x = g.x0; x <= g.x1; x++) if (!isCovered(state, mapDef, x, g.y)) return true;
  return false;
};

/** Both ends of every open stretch, `[{ x, y, dir }]`: the tile a clause would start in, and the way it would go. */
export function gapEnds(state, mapDef) {
  const ends = [];
  for (const g of gapsOf(mapDef)) {
    for (let x = g.x0; x <= g.x1; x++) {
      if (isCovered(state, mapDef, x, g.y)) continue;
      let to = x;
      while (to < g.x1 && !isCovered(state, mapDef, to + 1, g.y)) to += 1;
      ends.push({ x, y: g.y, dir: 1 }, { x: to, y: g.y, dir: -1 });
      x = to;
    }
  }
  return ends;
}

/** Lucky is who shouts, from the first drone on. */
export function canShout(state) {
  const m = leaderOf(state);
  return !!m && m.id === 'lucky' && termsOn(state.flags);
}

/**
 * What a clause shouted from (x, y) would fill: `{ gap, dir, x, room }`, `x` the first open tile and `room` how many are
 * open from there on. Null when there is no open gap that way. `occupied(x, y)`: somebody is in it.
 */
export function shoutAt(state, mapDef, x, y, facing, occupied = () => false) {
  const dir = facing === 'right' ? 1 : facing === 'left' ? -1 : 0;
  if (!dir) return null;
  const at = x + dir;
  const open = (tx) => isOpenGap(state, mapDef, tx, y) && !occupied(tx, y);
  if (!open(at)) return null;
  let room = 0;
  while (open(at + dir * room)) room += 1;
  return { gap: gapAt(mapDef, at, y), dir, x: at, room };
}

/** Lay a clause where `shoutAt` said. The array is a new one: a save may share it. Returns the block. */
export function layClause(state, mapDef, spot, clause) {
  const n = Math.min(clause.tiles, spot.room);
  const block = { id: clause.id, x: spot.dir > 0 ? spot.x : spot.x - n + 1, n, dir: spot.dir };
  const all = state.vars.clauses || {};
  const map = all[mapDef.id] || {};
  state.vars.clauses = { ...all, [mapDef.id]: { ...map, [spot.gap.id]: [...blocksIn(state, mapDef.id, spot.gap.id), block] } };
  return block;
}

// ---- Breath, on the map -------------------------------------------------------------------------------

export const breathMax = (member, riffs) => maxBreath(member.nodes, riffs);
export const breathNow = (member, riffs) => Math.min(member.breath ?? Infinity, breathMax(member, riffs));

/** Spend it. A full pool is kept as null, so more nodes make a full pool bigger. */
export function setBreath(member, riffs, n) {
  const max = breathMax(member, riffs);
  const v = Math.max(0, Math.min(max, n));
  member.breath = v >= max ? null : v;
  return v;
}

/** The clock Breath comes back on: `still` is the player in control and not walking. Returns true when a point came. */
export class BreathClock {
  constructor() { this.ms = 0; }

  tick(delta, still, member, riffs) {
    if (!still || !member || member.breath === null || member.breath === undefined) { this.ms = 0; return false; }
    this.ms += delta;
    if (this.ms < BREATH_REST_MS) return false;
    this.ms -= BREATH_REST_MS;
    setBreath(member, riffs, member.breath + 1);
    return true;
  }
}

/** The bank as [Shout] lists it: each clause with its tiles, and why it cannot be said yet. */
export function shoutRows(state, data, member) {
  const have = breathNow(member, data.riffs);
  return bankOf(state.vars, data).map((c) => ({ ...c, disabled: c.breath > have, reason: c.breath > have ? `Needs ${c.breath} Breath. Stand still.` : null }));
}
