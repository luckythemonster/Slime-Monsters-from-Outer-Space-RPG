// Stats: the counters the whole game keeps (docs/STORY_BIBLE.md "The whole game").
//   vars.stats    numbers: dollars earned and spent, shows, cues hit and missed, each riff's use count, and
//                 `brainThinks`, every "My brain thinks" Phoenix has said on screen. Chapter 9 reads them
//                 (Dad's balloons) and so do the credits.
//   vars.ledger   every dollar the band made and where it went, a line per source: [{ t: label, a: amount, by?: whose invoice }].
//                 `stats.earned - stats.spent` is always the money in hand.
// Game overs are not here: a game over throws the save away, so they are counted outside it (engine/Settings.js)
// and copied into `vars.breakups` on the next load.

/** The ledger merges repeats of a line and folds its oldest lines together past this many. */
export const LEDGER_MAX = 120;
/** What the folded lines are filed under, earned and spent. */
export const LEDGER_EARLIER = ['EARLIER', 'EARLIER, GONE'];

const BRAIN = /\bmy brain thinks\b/i;

/** A save from before the counters starts at zero, and `stats.since` says which chapter the count begins in. */
export function ensureStats(state) {
  const vars = state.vars || (state.vars = {});
  const fresh = !vars.stats || typeof vars.stats !== 'object';
  if (fresh) vars.stats = { since: state.chapter || 1 };
  const s = vars.stats;
  for (const k of ['earned', 'spent', 'shows', 'cuesHit', 'cuesMissed', 'brainThinks']) s[k] = Number(s[k]) || 0;
  if (!s.riffs || typeof s.riffs !== 'object') s.riffs = {};
  if (!Array.isArray(vars.ledger)) vars.ledger = [];
  // What the band already held when the count began is the ledger's first line, so the ledger always adds up
  // to the money in hand.
  if (fresh && state.money > 0) { s.earned += state.money; vars.ledger.push({ t: 'ON HAND', a: state.money }); }
  return s;
}

/** Add to one counter. A dotted key counts inside a group: "riffs.power_chord". */
export function bump(state, key, by = 1) {
  const s = ensureStats(state);
  const [group, id] = String(key).split('.');
  if (id) {
    if (!s[group] || typeof s[group] !== 'object') s[group] = {};
    s[group][id] = (Number(s[group][id]) || 0) + by;
    return s[group][id];
  }
  s[group] = (Number(s[group]) || 0) + by;
  return s[group];
}

/**
 * One movement of money: positive is earned, negative is gone. It is totalled and written on the ledger. `by` is whose
 * column the line is in: Bajonka's invoices are in hers, and nobody else has one.
 */
export function logMoney(state, amount, label = 'MISC', by = null) {
  const a = Math.round(Number(amount) || 0);
  if (!a) return;
  const s = ensureStats(state);
  if (a > 0) s.earned += a; else s.spent -= a;
  const ledger = state.vars.ledger;
  const t = String(label || 'MISC').toUpperCase();
  const last = ledger[ledger.length - 1];
  if (last && last.t === t && Math.sign(last.a) === Math.sign(a)) last.a += a;
  else ledger.push(by ? { t, a, by } : { t, a });
  // Past the cap the oldest line is folded into EARLIER (or EARLIER, GONE), which stay at the top.
  while (ledger.length > LEDGER_MAX) {
    const i = ledger.findIndex((l) => !LEDGER_EARLIER.includes(l.t));
    if (i < 0) break;
    const [old] = ledger.splice(i, 1);
    const name = LEDGER_EARLIER[old.a > 0 ? 0 : 1];
    const head = ledger.find((l) => l.t === name);
    if (head) head.a += old.a; else ledger.splice(Math.min(i, 2), 0, { t: name, a: old.a });
  }
}

/** A line somebody said on screen. Phoenix's "My brain thinks" is counted when it is shown, never when it is skipped. */
export function noteLine(state, who, text) {
  if (who === 'phoenix' && BRAIN.test(String(text || ''))) return bump(state, 'brainThinks');
  return 0;
}

/** True for a line `noteLine` would count. The battle model uses it: it has no save to write to. */
export function isBrainThinks(who, text) { return who === 'phoenix' && BRAIN.test(String(text || '')); }

/** What the ledger comes to. NET is what the band holds. */
export function ledgerTotals(state) {
  const s = ensureStats(state);
  return { gross: s.earned, spent: s.spent, net: state.money || 0 };
}

/** The riff the player leans on: the most-used id, or null before the first one. */
export function favoriteRiff(state) {
  const riffs = ensureStats(state).riffs;
  let best = null;
  for (const [id, n] of Object.entries(riffs)) if (!best || n > riffs[best]) best = id;
  return best;
}
