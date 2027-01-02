// Which animation a battle action plays (docs/ARCHITECTURE.md section 8.7). Pure: the scene, the debug menu and
// tests/data.test.mjs all ask here. The recipes are src/data/battlefx.json, and ui/BattleFx.js plays them.

/** Every step a recipe can use (`"do"`), in the order ui/BattleFx.js defines them. */
export const FX_STEPS = [
  'run', 'wait', 'sfx', 'pose', 'body', 'lunge', 'go', 'circle', 'link', 'guise', 'tint', 'throw', 'drop', 'prop', 'orbit', 'rise', 'burst',
  'gather', 'waves', 'beam', 'ring', 'slash', 'arm', 'bars', 'static', 'wrap', 'column', 'sweep', 'screen', 'shake', 'text',
  'rubber', 'toss', 'crush', 'cross',
];

/** The shapes the `rubber` step bends a fighter into. ui/BattleFx.js draws them. */
export const RUBBER_SHAPES = ['squash', 'stretch', 'jelly', 'pancake', 'accordion', 'balloon', 'giant', 'tiny', 'thin'];

/** Follow an alias: a recipe that is a string names another one, `strum.lucky`, `band.kick` or `foes.cop.baton`. */
export function followAlias(data, recipe) {
  let r = recipe;
  for (let n = 0; typeof r === 'string' && n < 5; n++) r = r.split('.').reduce((o, k) => (o ? o[k] : undefined), data);
  return Array.isArray(r) ? r : null;
}

/**
 * The recipe for an `fx` event, or null when nothing is drawn for it.
 * @param {object} data battlefx.json
 * @param {{kind: string, id?: string, i?: number}} ev `kind`: strum | move | item | cmd | accent | status | impact
 * @param {{id: string, side: string}|null} actor who did it
 */
export function recipeFor(data, ev, actor) {
  const id = ev.id;
  let r;
  if (ev.kind === 'strum') r = data.strum[ev.quiet ? 'quiet' : (actor && actor.id)] ?? data.strum.default;
  else if (ev.kind === 'move') r = actor && actor.side === 'enemy' ? ((data.foes[actor.id] || {})[id] ?? data.foes.default) : (data.band[id] ?? data.band.default);
  else if (ev.kind === 'accent') r = data.accents[ev.i];
  else if (ev.kind === 'item') r = data.items[id];
  else r = (data[ev.kind] || {})[id];
  return followAlias(data, r);
}

/**
 * What an action turns into at a Punk level: the higher the meter, the less the room behaves. A STRUM is replaced by
 * the player's own bit for that level. Everything else keeps its recipe and gets something silly before and after it.
 * @param {object} data battlefx.json (`toon`)
 * @param {{kind: string, id?: string, quiet?: boolean, toon?: number}} ev
 * @param {{id: string, side: string}|null} actor who did it
 * @param {boolean} across whether it lands on the other side
 * @param {Array} base the recipe of the action itself
 * @param {(list: Array, key: string) => any} next takes turns through a list, so the same bit never comes twice running
 */
export function toonRecipe(data, ev, actor, across, base, next) {
  const level = Math.min(3, ev.toon || 0), toon = data.toon;
  if (!toon || level < 1 || ev.quiet || !actor || !base || !base.length) return base;
  const bit = (table, key) => { const pool = table && table[level - 1]; return pool && pool.length ? followAlias(data, next(pool, `${key}.${level}`)) || [] : []; };
  if (actor.side === 'enemy') return across && ev.kind === 'move' ? [...base, ...bit(toon.ouch, 'ouch')] : base;
  if (ev.kind === 'strum') return bit(toon.strum[actor.id] || toon.strum.default, `strum.${actor.id}`);
  if (ev.kind === 'accent') return [...base, ...bit(toon.accent, 'accent')];
  if (ev.kind === 'move') return [...bit(toon.wind, 'wind'), ...base, ...bit(across ? toon.hit : toon.glad, across ? 'hit' : 'glad')];
  if (ev.kind === 'item') return [...base, ...bit(across ? toon.hit : toon.glad, across ? 'hit' : 'glad')];
  return base;
}

/**
 * Everything the band can do, for the debug menu and the tests: rows for `BattleFx.preview`, with the name on the
 * menu and the group it is listed under.
 * @param {{characters: object, riffs: object, items: object}} b the battle data bundle
 */
export function bandActions(b) {
  const rows = [];
  for (const [who, c] of Object.entries(b.characters)) {
    const group = String(c.name || who).toUpperCase();
    rows.push({ group, label: 'STRUM', kind: 'strum', id: who, who, target: 'enemy' });
    for (const [id, r] of Object.entries(b.riffs)) if (r.who === who) rows.push({ group, label: r.name, kind: 'move', id, who, target: r.target, ...(r.otherStatus ? { partner: r.otherStatus.who } : r.bandBonus ? { partner: 'lucky' } : {}) });
  }
  for (const [id, r] of Object.entries(b.riffs)) {
    if (r.sync) rows.push({ group: 'SYNCS', label: r.name, kind: 'move', id, who: r.sync[0], partner: r.sync[1], target: r.target });
    else if (r.kind === 'noise') rows.push({ group: 'NOISE', label: r.name, kind: 'move', id, who: 'lucky', target: r.target || 'allEnemies' });
  }
  for (const [id, it] of Object.entries(b.items)) {
    const e = it && it.effect;
    if (e && it.type === 'consumable' && !it.mapOnly) rows.push({ group: 'ITEMS', label: it.name, kind: 'item', id, target: e.dismiss ? 'enemy' : e.ampAll || e.statusAll || e.hpPctAll || e.hush ? 'party' : 'ally' });
  }
  for (const [id, label, target] of [['tune', 'TUNE', 'self'], ['talk', 'TALK', 'enemy'], ['bail', 'BAIL', 'self'], ['bail_fail', "Couldn't bail", 'self']]) rows.push({ group: 'COMMANDS', label, kind: 'cmd', id, target });
  return rows;
}

/** A riff that takes more than whoever plays it: a Sync, or one for a bandmate or for the whole band. */
export const isTeamMove = (r) => !!(r.sync || r.otherStatus || r.bandStatus || r.bandAmp || r.actedBonus || r.bandBonus || ['ally', 'fallen', 'party'].includes(r.target));

/** The steps in which two people have to do with each other, wherever in a recipe they are. */
export const MEETING_STEPS = ['go', 'circle', 'link', 'arm'];

/** The same rows for one enemy's skills. */
export function foeActions(id, def) {
  return Object.entries(def.skills || {}).map(([sid, s]) => ({ group: String(def.name || id).toUpperCase(), label: s.name || sid, kind: 'move', id: sid, who: id, foe: true, target: s.target || 'enemy' }));
}
