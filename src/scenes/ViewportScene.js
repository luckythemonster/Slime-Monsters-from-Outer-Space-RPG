// ViewportScene: the pod bay's viewport, looked through (Chapter 1, optional, every look).
// Launched by the `ep0_pod_viewport` script via {"scene": "viewport"} → ExploreScene.runSpecialScene
// → launch('Viewport', { onDone }); calls onDone() and stops itself when it ends.
//
// Planet California turns into view and stops dead on its one continent, which is the state of
// California: the 42nd parallel, the Nevada line, the Colorado River, the coast from San Diego to
// Cape Mendocino, the Golden Gate and the Bay, the Channel Islands, the Salton Sea. It is presented
// like a product on a turntable: a long ease, a small overshoot, a hold.
//
//   frame      the Vanguard viewport: a steel frame with rivets on hull plating, a glass glint
//   planet     drawn per pixel every frame into a 256×224 CanvasTexture, shared palette only:
//              ocean in the denim ramp, land in the beige ramp (the coast lit white, the shore cyan),
//              a dotted freeway grid, clouds that stay over the sea, 4×4 ordered dither on every edge,
//              light from the top left, a cyan atmosphere rim on the lit limb
//   lights     230 billboard lights on the land, a few turning over at any moment; one at Los Angeles
//              is the WORK IS LOVE board, big enough to see from orbit, and it never turns off
//   captions   the narrator, typed out on a dark panel under the frame: `data.captions` is a list of
//              { at, text } (ms on the full-length clock, `\n` between the two 30-character lines);
//              each holds until the next one starts, the last until the end
//   timing     11 s: 5 s turn (ease-out, 3° overshoot), slow push-in, hold; skippable with
//              confirm or cancel after 0.4 s; 0.6 s under ?fast=1, captions on the same scaled clock
import Phaser from 'phaser';
import { services } from '../engine/services.js';
import { WIDTH, HEIGHT, PARAMS } from '../config.js';
import { textStyle, COLORS, LINE_H, FONT_SIZE } from '../ui/theme.js';

const KEY = '__vp_canvas';

// ---------------------------------------------------------------- palette (tools/palettes.md)
const HEX = {
  outline: '#141018', white: '#f8f8f8', gray_light: '#c8ccd4', gray_mid: '#9aa0a8', gray_dark: '#5c6068', shadow: '#30303c',
  snow: '#bcd0ec', snow_shadow: '#8ca4cc', slush: '#6c7890', pink: '#ff5fd2', pink_light: '#ff9ae6', green: '#39ff8a',
  cyan: '#40e0f0', eternity: '#1c0c2c', navy: '#142050', denim: '#3c5c9c', denim_dark: '#24386c',
  skin_shadow: '#c89060', brown: '#7c4c2c', brown_dark: '#48281c', yellow: '#f8d820', orange: '#e88830', red: '#d83030',
  cream: '#f0dcb0', beige: '#e8c890', space: '#0a0810',
};
// ImageData is little-endian RGBA: pack each colour as 0xAABBGGRR once
const C = Object.fromEntries(Object.entries(HEX).map(([k, h]) => {
  const n = parseInt(h.slice(1), 16);
  return [k, (0xff << 24 | (n & 0xff) << 16 | (n >> 8 & 0xff) << 8 | n >> 16) >>> 0];
}));

// ---------------------------------------------------------------- the continent
// lon/lat, clockwise from the Oregon corner (from the state map).
const STATE = [
  [-124.21, 42.0], [-120.0, 42.0], [-120.0, 39.0], [-114.63, 35.0], [-114.57, 34.8], [-114.4, 34.45], [-114.13, 34.27],
  [-114.43, 34.08], [-114.53, 33.6], [-114.72, 33.4], [-114.5, 33.0], [-114.72, 32.72], [-117.12, 32.53], [-117.25, 32.85],
  [-117.32, 33.1], [-117.6, 33.4], [-117.9, 33.6], [-118.2, 33.75], [-118.32, 33.72], [-118.42, 33.78], [-118.42, 33.93],
  [-118.52, 34.03], [-118.8, 34.02], [-119.2, 34.15], [-119.5, 34.38], [-120.0, 34.46], [-120.47, 34.45], [-120.64, 34.58],
  [-120.6, 34.9], [-120.65, 35.15], [-120.9, 35.45], [-121.3, 35.66], [-121.5, 36.0], [-121.9, 36.3], [-121.95, 36.55],
  [-121.8, 36.8], [-121.95, 36.95], [-122.2, 37.0], [-122.4, 37.2], [-122.5, 37.5], [-122.52, 37.78], [-122.7, 37.9],
  [-123.0, 38.0], [-123.0, 38.25], [-123.5, 38.75], [-123.75, 39.0], [-123.8, 39.6], [-124.1, 40.1], [-124.4, 40.44],
  [-124.1, 40.8], [-124.15, 41.2], [-124.2, 41.75],
];
const ISLANDS = [
  [[-120.2, 34.0], [-119.9, 34.08], [-119.5, 34.06], [-119.52, 33.96], [-120.0, 33.92]],  // Santa Rosa, Santa Cruz
  [[-118.62, 33.47], [-118.3, 33.36], [-118.33, 33.29], [-118.62, 33.39]],                 // Catalina
  [[-118.62, 33.04], [-118.36, 32.84], [-118.4, 32.79], [-118.62, 32.97]],                 // San Clemente
];
const WATER = [
  [[-122.6, 37.81], [-122.38, 37.84], [-122.3, 37.97], [-122.1, 38.07], [-121.9, 38.07], [-121.95, 38.0], [-122.25, 37.86],
    [-122.08, 37.5], [-121.98, 37.44], [-122.2, 37.44], [-122.38, 37.7], [-122.47, 37.78]],                   // SF Bay
  [[-115.98, 33.5], [-115.75, 33.42], [-115.6, 33.15], [-115.8, 33.18]],                                      // Salton Sea
];
const LON0 = -119.4, LAT0 = 37.25, COSL = Math.cos(LAT0 * Math.PI / 180);
const K = 8.6;                 // continent degrees -> sphere degrees: the state fills the planet's face
const toU = ([lo, la]) => [(lo - LON0) * COSL, la - LAT0];
const inPoly = (pts, x, y) => {
  let s = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) s = !s;
  }
  return s;
};
const hash = (a, b = 0) => {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h ^= h >>> 13; h = Math.imul(h, 0x27d4eb2f); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const dith = (x, y, level) => BAYER[y & 3][x & 3] < level;

// Built once per page, lazily: the land mask, the cloud map, the billboard lights.
const MG = 480, MSPAN = 6.4;
let TABLES = null;
function tables() {
  if (TABLES) return TABLES;
  const st = STATE.map(toU), isl = ISLANDS.map((p) => p.map(toU)), wat = WATER.map((p) => p.map(toU));
  const mask = new Uint8Array(MG * MG);
  for (let j = 0; j < MG; j++) for (let i = 0; i < MG; i++) {
    const u = (i + 0.5) / MG * 2 * MSPAN - MSPAN, v = MSPAN - (j + 0.5) / MG * 2 * MSPAN;
    let land = inPoly(st, u, v) || isl.some((p) => inPoly(p, u, v));
    if (land && wat.some((p) => inPoly(p, u, v))) land = false;
    mask[j * MG + i] = land ? 1 : 0;
  }
  const landAt = (u, v) => {
    const i = Math.floor((u + MSPAN) / (2 * MSPAN) * MG), j = Math.floor((MSPAN - v) / (2 * MSPAN) * MG);
    return i < 0 || j < 0 || i >= MG || j >= MG ? 0 : mask[j * MG + i];
  };
  // clouds: three octaves of value noise on a 1° lon/lat grid, wrapping in longitude
  const CW = 360, CH = 180, cloud = new Float32Array(CW * CH);
  const vnoise = (x, y, cell, seed) => {
    const gx = Math.floor(x / cell), gy = Math.floor(y / cell), fx = x / cell - gx, fy = y / cell - gy, n = Math.round(CW / cell);
    const at = (a, b) => hash(((a % n) + n) % n + seed * 977, b + seed * 131);
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const top = at(gx, gy) + (at(gx + 1, gy) - at(gx, gy)) * sx, bot = at(gx, gy + 1) + (at(gx + 1, gy + 1) - at(gx, gy + 1)) * sx;
    return top + (bot - top) * sy;
  };
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    cloud[y * CW + x] = 0.55 * vnoise(x, y * 1.6, 24, 1) + 0.3 * vnoise(x, y * 1.6, 12, 2) + 0.15 * vnoise(x, y * 1.6, 6, 3);
  }
  const lights = [];
  const cols = [C.pink, C.yellow, C.orange, C.pink_light, C.green, C.white];
  for (let k = 0; lights.length < 230 && k < 6000; k++) {
    const u = (hash(k, 1) * 2 - 1) * 5, v = (hash(k, 2) * 2 - 1) * 5;
    if (landAt(u, v)) lights.push({ u, v, c: cols[Math.floor(hash(k, 3) * cols.length)], ph: Math.floor(hash(k, 4) * 97) });
  }
  TABLES = { landAt, cloud, CW, CH, lights, board: toU([-118.25, 34.05]) };
  return TABLES;
}

// ---------------------------------------------------------------- the viewport frame
const WX0 = 14, WY0 = 10, WX1 = 242, WY1 = 188, WR = 14;   // the glass
const PX = 128, PY = 98;                                     // the planet's centre
const CAP_Y = 198;                                           // the caption panel: y 198..223, under the frame
const FULL_MS = 11000, SPIN_MS = 5000, TYPE_MS = 25;         // the full-length clock; one character per 25 ms
const glassDist = (x, y) => {                                // >0 outside the rounded glass, in px
  const cx = Math.min(Math.max(x, WX0 + WR), WX1 - WR), cy = Math.min(Math.max(y, WY0 + WR), WY1 - WR);
  return Math.hypot(x - cx, y - cy) - WR;
};

const L = (() => { const v = [-0.45, 0.4, 0.8], n = Math.hypot(...v); return v.map((x) => x / n); })();
const OCEAN = ['denim', 'denim_dark', 'navy', 'navy', 'eternity'];
const LAND = ['cream', 'beige', 'skin_shadow', 'brown', 'brown_dark'];
const CLOUD = ['snow_shadow', 'snow_shadow', 'slush', 'denim_dark', 'navy'];
const band = (d, x, y) => {
  const e = [0.62, 0.32, 0.08, -0.14], w = 0.07;
  for (let k = 0; k < 4; k++) {
    if (d > e[k] + w) return k;
    if (d > e[k] - w) return dith(x, y, Math.round((d - (e[k] - w)) / (2 * w) * 16)) ? k : k + 1;
  }
  return 4;
};
const STARS = Array.from({ length: 150 }, (_, k) => ({ x: Math.floor(hash(k, 11) * WIDTH), y: Math.floor(hash(k, 12) * HEIGHT), c: ['white', 'gray_light', 'snow', 'snow_shadow', 'cyan'][Math.floor(hash(k, 13) * 5)], tw: hash(k, 14) < 0.2 }));

export default class ViewportScene extends Phaser.Scene {
  constructor() { super({ key: 'Viewport' }); }

  init(data) {
    this.onDone = data && data.onDone;
    this.fast = !!PARAMS.fast;
    this.totalMs = this.fast ? 600 : FULL_MS;
    this.spinMs = this.fast ? 300 : SPIN_MS;
    const scale = this.totalMs / FULL_MS;
    this.captions = ((data && data.captions) || []).map((c) => ({ at: Math.round((c.at || 0) * scale), text: String(c.text || '') }))
      .sort((a, b) => a.at - b.at);
    this.captionIndex = -1;
    this.captionText = '';
    this.skipAfterMs = this.fast ? 100 : 400;
    this.elapsed = 0;
    this.finished = false;
  }

  create() {
    tables();
    this.cameras.main.setBackgroundColor(HEX.outline);
    if (this.textures.exists(KEY)) this.textures.remove(KEY);
    this.tex = this.textures.createCanvas(KEY, WIDTH, HEIGHT);
    this.ctx = this.tex.getContext();
    this.img = this.ctx.createImageData(WIDTH, HEIGHT);
    this.px = new Uint32Array(this.img.data.buffer);
    this.land = new Uint8Array(WIDTH * HEIGHT);
    this.inside = new Uint8Array(WIDTH * HEIGHT);
    this.dot = new Float32Array(WIDTH * HEIGHT);
    this.frameLayer = this.buildFrame();
    this.add.image(0, 0, KEY).setOrigin(0, 0).setDepth(0);
    this.caption = this.add.text(WIDTH / 2, CAP_Y + 3, '', textStyle(COLORS.text, { align: 'center', lineSpacing: LINE_H - FONT_SIZE - 2 }))
      .setOrigin(0.5, 0).setDepth(1);
    this.draw();
    this.updateCaption();
    services.ui.fade('in', this.fast ? 40 : 250);
    this.scene.bringToTop('UI');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { if (this.textures.exists(KEY)) this.textures.remove(KEY); });
  }

  /** The frame, hull and glints never change: a mask (0 = glass) and the colours to lay over it. */
  buildFrame() {
    const layer = new Uint32Array(WIDTH * HEIGHT);
    for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) {
      const d = glassDist(x + 0.5, y + 0.5), i = y * WIDTH + x;
      if (d <= 0) continue;
      if (y >= CAP_Y) { layer[i] = y === CAP_Y ? C.gray_dark : C.outline; continue; } // the caption panel
      const lit = (WX0 + WX1) / 2 - x + (WY0 + WY1) / 2 - y; // top-left light: positive up-left
      if (d <= 1) layer[i] = C.outline;
      else if (d <= 3) layer[i] = lit > 40 ? C.gray_light : lit > -40 ? C.gray_mid : C.gray_dark;
      else if (d <= 7) layer[i] = lit > 60 ? C.gray_mid : lit > -60 ? C.gray_dark : C.shadow;
      else if (d <= 8) layer[i] = C.outline;
      else { // hull plating: panels with seams
        const seamX = (x + 8) % 64 === 0, seamY = y % 56 === 0;
        layer[i] = seamX || seamY ? C.outline : (x + 9) % 64 === 0 || (y - 1) % 56 === 0 ? C.gray_dark : dith(x, y, 3) ? C.shadow : C.eternity;
      }
    }
    // rivets along the frame, lit upper left
    const rivet = (x, y) => { layer[y * WIDTH + x] = C.outline; layer[(y - 1) * WIDTH + x - 1] = C.white; layer[(y - 1) * WIDTH + x] = C.gray_light; layer[y * WIDTH + x - 1] = C.gray_light; };
    for (let x = WX0 + 20; x <= WX1 - 20; x += 24) { rivet(x, WY0 - 4); rivet(x, WY1 + 5); }
    for (let y = WY0 + 22; y <= WY1 - 22; y += 24) { rivet(WX0 - 4, y); rivet(WX1 + 5, y); }
    // glass glints, upper left, off the planet's face
    const streak = (x0, y0, n, c) => { for (let i = 0; i < n; i++) layer[(y0 - i) * WIDTH + x0 + i] = c; };
    streak(30, 44, 10, C.gray_light); streak(31, 44, 8, C.white); streak(40, 46, 4, C.gray_light); streak(26, 62, 3, C.gray_mid);
    return layer;
  }

  spinAt(t) { // degrees: a long ease from the far side, a 3° overshoot, settled
    const p = Math.min(1, t / this.spinMs);
    if (p >= 1) return 0;
    const e = 1 - Math.pow(1 - p, 3);
    return -150 * (1 - e) + (p > 0.72 ? 3 * Math.sin(Math.PI * (p - 0.72) / 0.28) : 0);
  }

  draw() {
    const T = tables(), t = this.elapsed, f = Math.floor(t / (1000 / 60));
    const px = this.px, land = this.land, inside = this.inside, dot = this.dot;
    const spin = this.spinAt(t), R = Math.round(70 + 14 * Math.min(1, t / this.totalMs));
    const D2R = Math.PI / 180;
    // space
    px.fill(C.space);
    for (let k = 0; k < STARS.length; k++) {
      const s = STARS[k];
      if (s.tw && hash(k, Math.floor(f / 22)) < 0.3) continue;
      px[s.y * WIDTH + ((s.x - Math.floor(t / 400)) % WIDTH + WIDTH) % WIDTH] = C[s.c];
    }
    // the planet: classify, then shade
    land.fill(0); inside.fill(0);
    const x0 = Math.max(0, PX - R - 2), x1 = Math.min(WIDTH - 1, PX + R + 2), y0 = Math.max(0, PY - R - 2), y1 = Math.min(HEIGHT - 1, PY + R + 2);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const nx = (x + 0.5 - PX) / R, ny = -(y + 0.5 - PY) / R, r2 = nx * nx + ny * ny, i = y * WIDTH + x;
      if (r2 > 1) continue;
      const nz = Math.sqrt(1 - r2), lat = Math.asin(ny) / D2R, lw = ((Math.atan2(nx, nz) / D2R - spin + 540) % 360) - 180;
      inside[i] = 1; dot[i] = nx * L[0] + ny * L[1] + nz * L[2];
      land[i] = T.landAt(lw / K, lat / K);
      if (!land[i]) { // sea cells carry their cloud cover in `inside`: 1 clear, 2 thin, 3 thick (weather stays off the land)
        const cx = Math.floor(lw + 180) % T.CW, cy = Math.min(T.CH - 1, Math.max(0, Math.floor(90 - lat)));
        inside[i] = T.cloud[cy * T.CW + cx] > 0.66 ? (T.cloud[cy * T.CW + cx] > 0.7 ? 3 : 2) : 1;
      }
    }
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * WIDTH + x;
      if (!inside[i]) { // atmosphere rim
        const nx = (x + 0.5 - PX) / R, ny = -(y + 0.5 - PY) / R, r = Math.hypot(nx, ny);
        if (r < 1 + 1.3 / R) { const d = (nx * L[0] + ny * L[1]) / r; if (d > 0.25) px[i] = C.cyan; else if (d > -0.2) px[i] = C.denim_dark; }
        continue;
      }
      const k = band(dot[i], x, y);
      if (land[i]) {
        const sea = (j) => inside[j] && !land[j];
        const coast = sea(i - 1) || sea(i + 1) || sea(i - WIDTH) || sea(i + WIDTH);
        px[i] = coast && k <= 1 ? C.white : C[LAND[k]];
      } else {
        const shore = land[i - 1] || land[i + 1] || land[i - WIDTH] || land[i + WIDTH];
        const cl = inside[i];
        if (shore && k <= 1) px[i] = C.cyan;
        else if (cl >= 2 && dith(x, y, cl === 3 ? 8 : 4)) px[i] = C[CLOUD[k]];
        else if (dot[i] > 0.975 && dith(x, y, 6)) px[i] = C.snow;           // the sun on the Pacific
        else if (k === 0 && dot[i] > 0.94 && dith(x, y, 3)) px[i] = C.snow_shadow;
        else px[i] = C[OCEAN[k]];
      }
    }
    // freeways: the continent's 1.15° grid, dotted, one step darker on lit land
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * WIDTH + x; if (!land[i] || (x + y) & 1) continue;
      const nx = (x + 0.5 - PX) / R, ny = -(y + 0.5 - PY) / R, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      const lat = Math.asin(ny) / D2R / K, lon = (((Math.atan2(nx, nz) / D2R - spin + 540) % 360) - 180) / K;
      const step = 1.15, cells = R / (K * 57.3) * step;
      const fu = Math.abs(((lon / step) % 1 + 1) % 1 - 0.5), fv = Math.abs(((lat / step) % 1 + 1) % 1 - 0.5);
      if (fu > 0.5 - 0.6 / cells || fv > 0.5 - 0.6 / cells) { if (px[i] === C.cream) px[i] = C.beige; else if (px[i] === C.beige) px[i] = C.skin_shadow; }
    }
    // billboard lights, and the one that never turns off
    const project = (u, v) => {
      const lon = (u * K + spin) * D2R, lat = v * K * D2R, cz = Math.cos(lat) * Math.cos(lon);
      if (cz < 0.2) return -1;
      const x = Math.floor(PX + R * Math.cos(lat) * Math.sin(lon)), y = Math.floor(PY - R * Math.sin(lat));
      return x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT || !land[y * WIDTH + x] ? -1 : y * WIDTH + x;
    };
    for (const l of T.lights) {
      const i = project(l.u, l.v); if (i < 0) continue;
      if (hash(l.ph, Math.floor((f + l.ph) / 18)) < 0.12) continue;
      if (dot[i] > 0.5 && hash(l.ph, 7) < 0.55) continue; // in full sun only the brightest read
      px[i] = l.c;
    }
    const b = project(T.board[0], T.board[1]);
    if (b >= 0) { px[b] = C.white; px[b + 1] = C.pink; px[b - WIDTH] = C.white; px[b - WIDTH + 1] = C.white; }
    // the frame over everything
    const fl = this.frameLayer;
    for (let i = 0; i < fl.length; i++) if (fl[i]) px[i] = fl[i];
    this.ctx.putImageData(this.img, 0, 0);
    this.tex.refresh();
  }

  update(_time, delta) {
    if (this.finished) return;
    this.elapsed += Math.min(delta, 50);
    this.draw();
    this.updateCaption();
    const input = services.input;
    if (this.elapsed >= this.skipAfterMs && (input.justPressed('cancel') || input.justPressed('confirm'))) { this.finish(); return; }
    if (this.elapsed >= this.totalMs) this.finish();
  }

  /** The narrator: the caption whose time has come, typed out a character at a time. */
  updateCaption() {
    let k = -1;
    for (let j = 0; j < this.captions.length; j++) if (this.elapsed >= this.captions[j].at) k = j;
    if (k < 0) return;
    const c = this.captions[k];
    if (k !== this.captionIndex) { this.captionIndex = k; this.captionText = c.text; }
    const shown = this.fast ? c.text : c.text.slice(0, Math.floor((this.elapsed - c.at) / TYPE_MS) + 1);
    if (this.caption.text !== shown) this.caption.setText(shown);
  }

  async finish() {
    if (this.finished) return;
    this.finished = true;
    services.input.consume();
    await services.ui.fade('out', this.fast ? 40 : 250);
    const cb = this.onDone;
    this.scene.stop();
    if (cb) cb('done');
    services.ui.fade('in', this.fast ? 40 : 250);
  }
}
