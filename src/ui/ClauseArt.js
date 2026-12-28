// A clause that has been said (docs/chapters/CH07_DESIGN.md "TERMS & CONDITIONS"): a jagged neon pink block with its words
// on it in two rows of small type. A fight stacks them behind everybody, and the map walks on them (engine/Clause.js).
// The block is drawn, not a sheet: the words are data, and a jagged edge is worked out from them so it never moves.
import { smallText, SMALL_W } from './SmallType.js';
import { twoRows } from '../engine/Terms.js';

export const CLAUSE_PINK = 0xff5fd2;
const EDGE = 0xffd0f4;
const SHADE = 0x9c1f78;
const INK = '#3a0828';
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
 * The block as a container, its top-left corner at x, y. `w`: a set width (the map's, in whole tiles). `flat` keeps the
 * top edge level, because somebody is going to stand on it.
 */
export function clauseBlock(scene, x, y, text, { w = clauseWidth(text), h = CLAUSE_H, flat = false } = {}) {
  const teeth = Math.max(2, Math.round(w / TOOTH));
  const xAt = (i) => Math.round((w * i) / teeth);
  const top = [];
  const bottom = [];
  for (let i = 0; i <= teeth; i++) {
    top.push({ x: xAt(i), y: flat ? 0 : jag(text, i, 3) });
    bottom.push({ x: xAt(i), y: h - jag(text, i + 97, flat ? 2 : 3) });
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
