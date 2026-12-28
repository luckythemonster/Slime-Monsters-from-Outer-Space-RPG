// The forge: SCRAP, WELD and the pedalboard (docs/chapters/CH07_DESIGN.md "SCRAP, WELD and the board",
// docs/PROGRESSION.md "Disc 2: built"). Pure module (no Phaser).
//
//   state.scrap                 SCRAP. A number, never charged for and never lost.
//   vars.parts   { diode: 2 }   what is in the tin
//   vars.pedals  [{ id, parts, circuit }]            every pedal the band has built; `id` is a number, never reused
//   vars.circuits { fuzz: true }                     the circuits the band has heard, so they have names
//   vars.board   { lucky: [3, null, null] }          who has which pedal in which space, signal going left to right
//
// The same parts always make the same pedal. Anything that is not one of the thirteen circuits works wrong. A pedal can be
// desoldered for its parts at any time, so there is no wrong move. A circuit's name stays "?" until it has been played.
//
// A board and a RIG piece do not stack: a cab in the RIG slot is what the member is plugged into, and the board waits.

const varsOf = (state) => state.vars;
const book = (data) => (data && data.circuits) || {};

export const FORGE_FLAG = 'ch07_weldOn';
export const forgeOpen = (state) => !!state.flags[FORGE_FLAG];
/** WELD is on the clipboard while Sticky is in the band. */
export const canWeld = (state) => forgeOpen(state) && !!state.party.get('sticky');

// ---- parts --------------------------------------------------------------------------------------------

export const partIds = (data) => Object.keys(book(data).parts || {});
export const partName = (data, id) => ((book(data).parts || {})[id] || { name: id }).name;
export const partCount = (state, id) => ((varsOf(state).parts || {})[id]) || 0;

/** Add parts (or take, with a negative `n`). The object is a new one: a save may share it. */
export function addPart(state, id, n = 1) {
  const left = Math.max(0, partCount(state, id) + n);
  state.vars.parts = { ...(state.vars.parts || {}), [id]: left };
  return left;
}

// ---- circuits -----------------------------------------------------------------------------------------

const sorted = (parts) => [...parts].sort().join('+');

/** Which circuit these parts are: its id, `wrong` for two or three parts that are none of them, null for too few. */
export function circuitOf(data, parts) {
  if (!parts || parts.length < 2) return null;
  const key = sorted(parts);
  const hit = Object.entries(book(data).circuits || {}).find(([, c]) => sorted(c.parts) === key);
  return hit ? hit[0] : 'wrong';
}

export const circuit = (data, id) => (id === 'wrong' ? book(data).wrong : (book(data).circuits || {})[id]) || null;

export const pedalsOf = (state) => varsOf(state).pedals || [];
export const pedalOf = (state, id) => pedalsOf(state).find((p) => p.id === id) || null;

export const isHeard = (state, id) => !!(varsOf(state).circuits || {})[id];
/** The name a pedal goes by: nobody knows what it is until somebody has played one. */
export const pedalName = (state, data, pedal) => (pedal && isHeard(state, pedal.circuit) ? (circuit(data, pedal.circuit) || {}).name || '?' : '?');
/** The same, short enough for a slot on the board. */
export const pedalShort = (state, data, pedal) => (pedal && isHeard(state, pedal.circuit) ? (circuit(data, pedal.circuit) || {}).short || pedalName(state, data, pedal) : '?');
/** What it does. The page always says that much. */
export const pedalDesc = (data, pedal) => (pedal && circuit(data, pedal.circuit) || {}).desc || '';

/** Why these parts cannot be soldered, or null. */
export function whyNotSolder(state, parts) {
  if (partCount(state, 'blank') < 1) return 'No blank to put it in.';
  if (parts.length < 2) return 'Two parts or three.';
  if (parts.length > 3) return 'It has room for three.';
  for (const id of new Set(parts)) if (partCount(state, id) < parts.filter((p) => p === id).length) return 'Not enough parts.';
  return null;
}

/** Solder a pedal: a blank and its parts are spent. Returns the pedal, or null. */
export function solder(state, data, parts) {
  if (whyNotSolder(state, parts)) return null;
  addPart(state, 'blank', -1);
  for (const id of parts) addPart(state, id, -1);
  const id = Math.max(0, varsOf(state).pedalSeq || 0, ...pedalsOf(state).map((p) => p.id)) + 1;
  state.vars.pedalSeq = id;
  const pedal = { id, parts: [...parts], circuit: circuitOf(data, parts) };
  state.vars.pedals = [...pedalsOf(state), pedal];
  return pedal;
}

/** Take a pedal apart: everything in it comes back, the blank too. */
export function desolder(state, id) {
  const p = pedalOf(state, id);
  if (!p) return false;
  unplug(state, id);
  addPart(state, 'blank', 1);
  for (const part of p.parts) addPart(state, part, 1);
  state.vars.pedals = pedalsOf(state).filter((q) => q.id !== id);
  return true;
}

// ---- boards ------------------------------------------------------------------------------------------

export const boardSpaces = (data) => (book(data).board || {}).spaces || 3;
export const hasBoard = (data, who) => ((book(data).board || {}).who || []).includes(who);
export const boardOf = (state, who) => {
  const b = (varsOf(state).board || {})[who] || [];
  return [b[0] ?? null, b[1] ?? null, b[2] ?? null];
};
/** Who has it and where: `{ who, at }` or null. */
export function whereIs(state, id) {
  for (const [who, b] of Object.entries(varsOf(state).board || {})) { const at = b.indexOf(id); if (at >= 0) return { who, at }; }
  return null;
}

const setBoard = (state, who, b) => { state.vars.board = { ...(varsOf(state).board || {}), [who]: b }; };

export function unplug(state, id) {
  const at = whereIs(state, id);
  if (!at) return;
  const b = boardOf(state, at.who);
  b[at.at] = null;
  setBoard(state, at.who, b);
}

/** Put a pedal in a space. What was there trades places with it when it came off a board, and goes in the bag when it did not. */
export function plug(state, who, at, id) {
  const from = id === null ? null : whereIs(state, id);
  const was = boardOf(state, who)[at];
  if (from) { const b = boardOf(state, from.who); b[from.at] = was; setBoard(state, from.who, b); }
  const b = boardOf(state, who);
  b[at] = id;
  setBoard(state, who, b);
}

const NUMBERS = ['atk', 'amp', 'crackle', 'riffPct', 'missPct', 'warmPct', 'crit', 'echo', 'wobble'];

/**
 * What a row of pedals does, left to right: one `{ atk, amp, riffPct, … }`. A boost directly before a fuzz, an overdrive
 * or a distortion doubles the pedal after it. `pick(ids)` chooses what a pedal that works wrong does tonight; without it
 * only the part of it that is always there is counted.
 */
export function chainFx(data, chain, pick = null) {
  const b = book(data);
  const out = { atk: 0, amp: 0, crackle: 0, riffPct: 0, missPct: 0, warmPct: 0, warmRounds: 0, crit: 0, echo: 0, echoPow: 0, wobble: 0, octave: false, flat: false, eq: false };
  chain.forEach((id, i) => {
    if (!id) return;
    const c = circuit(data, id);
    if (!c) return;
    const add = (fx, times) => {
      for (const k of NUMBERS) if (fx[k]) out[k] += fx[k] * times;
      if (fx.warmRounds) out.warmRounds = Math.max(out.warmRounds, fx.warmRounds);
      if (fx.echoPow) out.echoPow = Math.max(out.echoPow, fx.echoPow);
      for (const k of ['octave', 'flat', 'eq']) if (fx[k]) out[k] = true;
    };
    const doubled = i > 0 && (b.doubles || []).includes(chain[i - 1]) && (b.doubled || []).includes(id);
    add(c.fx || {}, doubled ? 2 : 1);
    if (c.fx && c.fx.random && pick) { const r = pick(Object.keys(b.circuits || {})); if (r) add(b.circuits[r].fx, 1); }
  });
  return out;
}

/** What is on a member's board, as circuits. Empty while a RIG piece is in the slot. */
export function chainOf(state, who) {
  const m = state.party.get(who);
  if (!m || (m.equip && m.equip.rig)) return [null, null, null];
  return boardOf(state, who).map((id) => { const p = pedalOf(state, id); return p ? p.circuit : null; });
}
export const hasPedals = (state, who) => chainOf(state, who).some(Boolean);

/** A fight was played: whatever was plugged in has a name now. Returns the circuits that just got one. */
export function notePlayed(state, ids) {
  const fresh = [...new Set(ids.flatMap((who) => chainOf(state, who)))].filter((c) => c && !isHeard(state, c));
  if (fresh.length) state.vars.circuits = { ...(varsOf(state).circuits || {}), ...Object.fromEntries(fresh.map((c) => [c, true])) };
  return fresh;
}

// ---- WELD ----------------------------------------------------------------------------------------------

/**
 * The instruments Sticky can weld: `{ who, id, name, mark, next, cost, reason }`. A piece says `"weld": { "mark": 1,
 * "next": "<piece>", "cost": 16 }`; with no `next` it goes no higher yet, and with
 * `"story": true` it is only ever welded by a script (`weldFree`) and has no row.
 */
export function weldRows(state, equipment) {
  const rows = [];
  // Luthier (Sticky, WORKSHOP, tier 3): the forge costs a quarter less.
  const smith = state.party.get('sticky');
  const share = smith && (smith.nodes || []).includes('luthier') ? 0.75 : 1;
  for (const m of state.party.members) {
    const id = m.equip && m.equip.instrument;
    const eq = id && equipment[id];
    if (!eq || !eq.weld || eq.weld.story) continue;
    const w = eq.weld;
    const next = w.next ? equipment[w.next] : null;
    const cost = Math.ceil((w.cost || 0) * share);
    const reason = !next ? 'No higher yet.' : (state.scrap || 0) < cost ? `It takes ${cost} SCRAP.` : null;
    rows.push({ who: m.id, id, name: eq.name, mark: w.mark, next: w.next || null, cost, reason, from: eq.bonus || {}, to: next ? next.bonus || {} : null });
  }
  return rows;
}

/** Weld what a member is holding one mark up. Returns the new piece's id, or null. */
export function weld(state, equipment, who) {
  const row = weldRows(state, equipment).find((r) => r.who === who);
  if (!row || row.reason) return null;
  state.scrap -= row.cost;
  state.party.equip(who, row.next);
  return row.next;
}

/** The same, on the house and in the story (`{"weld": {"mark": "phoenix"}}`). Returns the new piece's id, or null. */
export function weldFree(state, equipment, who) {
  const m = state.party.get(who);
  const eq = m && m.equip.instrument ? equipment[m.equip.instrument] : null;
  const next = eq && eq.weld && eq.weld.next;
  if (!next) return null;
  state.party.equip(who, next);
  return next;
}
