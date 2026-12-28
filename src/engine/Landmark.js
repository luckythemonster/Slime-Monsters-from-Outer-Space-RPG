// PUT IT BACK (docs/chapters/CH08_DESIGN.md): pieces of town that turn over a gap until somebody brings them down.
//
//   "landmarks": [{ "id": "platform", "sheet": "landmark_platform", "x": 20, "y": 24, "w": 4, "h": 4, "keep": true,
//                   "condition": "...", "say": [...] }]
//
// (x, y, w, h) is the void it covers, in tiles. The band stands next to that rectangle and faces it. Brought to the
// ground, its roof is floor from then on (`vars.ch08_set.<id>` = 'down'). Let go, it drifts off and stays gone
// ('gone'), and the long way round is still there. One with `"keep": true` cannot be let go. Pure module: the drawing
// and the hold are in ExploreScene (`landmarks` there), the beat is in SlowBeat.js.

export const landmarksOf = (mapDef) => (mapDef && Array.isArray(mapDef.landmarks) ? mapDef.landmarks : []);

/** 'down', 'gone', or null for one nobody has touched. */
export const landmarkState = (state, id) => (state && state.vars && state.vars.ch08_set && state.vars.ch08_set[id]) || null;

/** The object is a new one: a save may share it. */
export function setLandmark(state, id, how) {
  state.vars.ch08_set = { ...(state.vars.ch08_set || {}), [id]: how };
}

const inside = (l, x, y) => x >= l.x && x < l.x + l.w && y >= l.y && y < l.y + l.h;

/** The landmark whose rectangle a tile is in, whatever has become of it. */
export const landmarkAt = (mapDef, x, y) => landmarksOf(mapDef).find((l) => inside(l, x, y)) || null;

/** True on the roof of one that is down. */
export const isRoof = (state, mapDef, x, y) => landmarksOf(mapDef).some((l) => inside(l, x, y) && landmarkState(state, l.id) === 'down');

/** The one still turning in front of (x, y), or null. `ok(landmark)` is its condition. */
export function facedLandmark(state, mapDef, x, y, facing, ok = () => true) {
  const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[facing] || [0, 0];
  const l = landmarkAt(mapDef, x + dx, y + dy);
  return l && !landmarkState(state, l.id) && ok(l) ? l : null;
}
