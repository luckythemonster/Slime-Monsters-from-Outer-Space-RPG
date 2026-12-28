// A clause that has been said (docs/chapters/CH07_DESIGN.md "TERMS & CONDITIONS"): a jagged neon pink block with its words
// on it in two rows of small type. A fight stacks them behind everybody, and the map walks on them (engine/Clause.js).
// The block is drawn, not a sheet: the words are data, and a jagged edge is worked out from them so it never moves.
import { smallText, SMALL_W } from './SmallType.js';
import { twoRows } from '../engine/Terms.js';
import { TILE } from '../config.js';

export const CLAUSE_PINK = 0xff5fd2;
const EDGE = 0xffd0f4;
const SHADE = 0x9c1f78;
export const CLAUSE_INK = '#3a0828';
const INK = CLAUSE_INK;
export const CLAUSE_H = 22;
const TOOTH = 6;

/** A small number that is always the same for the same words and place. */
function jag(text, i, most) {
  let h = 2166136261 ^ (i * 131);
  for (let k = 0; k < text.length; k++) h = Math.imul(h ^ text.charCodeAt(k), 16777619);
  return ((h >>> 0) >>> 7) % (most + 1);
}

/** How wide a block has to be for its words, in pixels. */
export function clauseWidth(text) {
  return Math.max(...twoRows(text).map((r) => r.length)) * SMALL_W + 10;
}

/**
 * The block as a container, its top-left corner at x, y. The battle's: as wide as its words.
 */
export function clauseBlock(scene, x, y, text, { w = clauseWidth(text), h = CLAUSE_H } = {}) {
  const teeth = Math.max(2, Math.round(w / TOOTH));
  const xAt = (i) => Math.round((w * i) / teeth);
  const top = [];
  const bottom = [];
  for (let i = 0; i <= teeth; i++) {
    top.push({ x: xAt(i), y: jag(text, i, 3) });
    bottom.push({ x: xAt(i), y: h - jag(text, i + 97, 3) });
  }
  const points = [...top, ...bottom.reverse()];
  const g = scene.add.graphics();
  g.fillStyle(SHADE, 1);
  g.fillPoints(points.map((p) => ({ x: p.x + 1, y: p.y + 2 })), true);
  g.fillStyle(CLAUSE_PINK, 1);
  g.fillPoints(points, true);
  g.lineStyle(1, EDGE, 1);
  g.beginPath();
  top.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  g.strokePath();
  const rows = twoRows(text).filter(Boolean);
  const y0 = Math.round((h - rows.length * 8) / 2);
  const words = rows.map((r, i) => smallText(scene, Math.round((w - r.length * SMALL_W) / 2) + 1, y0 + i * 8, r, INK));
  const box = scene.add.container(Math.round(x), Math.round(y), [g, ...words]);
  box.blockW = w;
  box.blockH = h;
  return box;
}

// ---- the map's: floor ---------------------------------------------------------------------------------

const FLOOR_H = TILE + 4;

/**
 * Fill `box` with the part of a clause between `lo` and `hi` pixels of its whole length. The top edge is level, because
 * somebody is going to stand on it. A letter that the end of the block runs through is not there.
 */
function paintFloor(scene, box, lo, hi) {
  box.removeAll(true);
  const { text, whole } = box.clause;
  const w = hi - lo;
  if (w <= 0) return;
  const g = scene.add.graphics();
  const teeth = Math.max(2, Math.round(w / TOOTH));
  const under = [];
  for (let i = teeth; i >= 0; i--) {
    const px = Math.round((w * i) / teeth);
    under.push({ x: px, y: FLOOR_H - jag(text, Math.round((lo + px) / TOOTH), 3) });
  }
  const shape = [{ x: 0, y: 1 }, { x: w, y: 1 }, ...under];
  g.fillStyle(SHADE, 1);
  g.fillPoints(shape.map((p) => ({ x: p.x, y: p.y + 2 })), true);
  g.fillStyle(CLAUSE_PINK, 1);
  g.fillPoints(shape, true);
  g.fillStyle(EDGE, 1);
  g.fillRect(0, 1, w, 1);
  box.add(g);
  twoRows(text).filter(Boolean).forEach((row, r) => {
    const x0 = Math.round((whole - row.length * SMALL_W) / 2);
    const from = Math.max(0, Math.ceil((lo - x0) / SMALL_W));
    const to = Math.min(row.length, Math.floor((hi - x0) / SMALL_W));
    if (to > from) box.add(smallText(scene, x0 + from * SMALL_W - lo, 2 + r * 8, row.slice(from, to), INK));
  });
}

/**
 * A clause lying in a gap. `tiles`: how long all of it is. `n`: how much of it fits. `dir`: the way it was shouted, 1 east
 * and -1 west, so that what is missing is the far end. `reveal(k)` shows the k tiles nearest Lucky.
 */
export function clauseFloor(scene, x, y, text, { tiles, n, dir = 1 }) {
  const box = scene.add.container(x, y);
  box.clause = { text, whole: tiles * TILE, n, dir };
  box.reveal = (k) => {
    const { whole } = box.clause;
    const lo = dir > 0 ? 0 : whole - k * TILE;
    paintFloor(scene, box, lo, lo + k * TILE);
    box.x = x + (dir > 0 ? 0 : (n - k) * TILE);
    return box;
  };
  return box.reveal(n);
}

/** What broke off the far end of a clause in a gap, where it broke off. */
export function clauseRest(scene, laid) {
  const { text, whole, n, dir } = laid.clause;
  const over = whole - n * TILE;
  const box = scene.add.container(dir > 0 ? laid.x + n * TILE : laid.x - over, laid.y);
  box.clause = laid.clause;
  if (dir > 0) paintFloor(scene, box, n * TILE, whole); else paintFloor(scene, box, 0, over);
  return box;
}
