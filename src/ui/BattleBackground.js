// Earthbound-style battle backgrounds (docs/design-proposals/design_feel.md "Battle backgrounds").
// Each id is a 64×64 pixel pattern generated once into a CanvasTexture with 8 baked phase frames
// (palette-cycled or offset) laid side by side; it is displayed as one full-screen TileSprite that
// steps through the phases at 8–15 fps and scrolls by whole pixels once the Punk level asks for it.
// No per-frame pixel writes. Punk 3 swaps the single TileSprite for 28 strips with a sine warp;
// Punk 4 swaps the pattern for the purple-black rupture regardless of the id.
import Phaser from 'phaser';

const W = 256;
const H = 224;
const TILE = 64;
const PHASES = 8;
const STRIP_H = 8;

const PAL = {
  blues: ['#c8d8f0', '#8ea0c8', '#505878', '#2a1a4a'],
  purples: ['#0a0612', '#1a0a2a', '#3a1050', '#6a2a8a', '#a050c0', '#e0b0ff', '#6a2a8a', '#3a1050'],
  neon: ['#ff5fd2', '#39ff8a', '#40c0ff', '#ffe066', '#ff1aa0', '#c8ff3c'],
  beige: '#d8c8a8', vanguardBlue: '#2a3fa0', chrome: '#e8e8f0',
  outline: '#141018', ink: '#10101c', white: '#f4f4f4',
  posters: ['#ff5fd2', '#39ff8a', '#ffe066', '#40c0ff', '#e07040', '#8c8ca0'],
  sky: ['#2a1a4a', '#7a3a6a', '#e07040'],
  drywall: ['#d8d8e0', '#b8b8cc', '#8c8ca0'],
};

/** Deterministic tiny PRNG so the same id always bakes the same pixels. */
function prng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function px(ctx, x, y, color, w = 1, h = 1) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/** The sky over the roof (CS6-05): stars, snow going the wrong way, and more green light in it the closer the planet is. */
function roofSky(ctx, phase, ox, size) {
  px(ctx, ox, 0, size >= 5 ? '#142050' : '#1c0c2c', TILE, TILE);
  const r = prng(606);
  for (let i = 0; i < 16; i++) px(ctx, ox + Math.floor(r() * TILE), Math.floor(r() * TILE), i % 4 ? '#6c7890' : '#c8ccd4');
  if (size >= 4) for (let i = 0; i < 40 * (size - 3); i++) px(ctx, ox + Math.floor(r() * TILE), Math.floor(r() * TILE), '#1c4c48');
  for (let i = 0; i < 9; i++) {
    const x = Math.floor(r() * TILE), y = Math.floor(r() * TILE), v = 1 + (i % 2);
    px(ctx, ox + x, (y - phase * 8 * v + TILE * 4) % TILE, '#e8f0ff', 1, 1 + (size > 3 ? 1 : 0));
  }
}

/** Pattern painters: (ctx, phase, originX) draw one 64×64 tile at originX. */
const PATTERNS = {
  street(ctx, phase, ox) {
    const c = PAL.blues;
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const band = (Math.floor((x + y) / 4) + Math.floor(phase / 2)) % 4;
      px(ctx, ox + x, y, c[band]);
    }
  },
  /** Zerkel Pit: a summer evening over a parking lot. Warm bands that drift like heat off asphalt. */
  zerkel(ctx, phase, ox) {
    const c = ['#40c0ff', '#8ee0ff', '#ffe066', '#e07040'];
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const band = (Math.floor((y + Math.floor(x / 8) + phase) / 8)) % 4;
      px(ctx, ox + x, y, (x + y * 3 + phase) % 23 === 0 ? PAL.white : c[band]);
    }
  },
  alley(ctx, phase, ox) {
    const c = ['#505878', '#2a1a4a', '#3a3a4a', '#141018'];
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const brick = ((Math.floor(y / 8) % 2) * 8 + x) % 16 < 15 && y % 8 < 7;
      const band = (Math.floor((x + y) / 4) + Math.floor(phase / 2)) % 4;
      px(ctx, ox + x, y, brick ? c[band % 2] : c[3]);
    }
  },
  apartment_posters(ctx, phase, ox) {
    const r = prng(7);
    px(ctx, ox, 0, '#3a3a4a', TILE, TILE);
    for (let i = 0; i < 9; i++) {
      const w = 10 + Math.floor(r() * 14), h = 12 + Math.floor(r() * 16);
      const x = Math.floor(r() * (TILE - w)), y = Math.floor(r() * (TILE - h));
      const col = PAL.posters[(i + Math.floor(phase / 4)) % PAL.posters.length];
      px(ctx, ox + x, y, PAL.outline, w, h);
      px(ctx, ox + x + 1, y + 1, col, w - 2, h - 2);
      px(ctx, ox + x + 3, y + 3, PAL.white, Math.max(1, w - 6), 2);
    }
  },
  sticker_wall(ctx, phase, ox) {
    const r = prng(11);
    px(ctx, ox, 0, PAL.ink, TILE, TILE);
    for (let i = 0; i < 14; i++) {
      const w = 6 + Math.floor(r() * 10), h = 5 + Math.floor(r() * 8);
      const x = Math.floor(r() * TILE), y = Math.floor(r() * TILE);
      const col = PAL.neon[i % PAL.neon.length];
      px(ctx, ox + x, y, col, w, h);
      px(ctx, ox + x + 1, y + 1, PAL.outline, Math.max(1, w - 2), 1);
    }
    // dot layer drifts up-left with the phase
    for (let y = 0; y < TILE; y += 8) for (let x = 0; x < TILE; x += 8) {
      px(ctx, ox + ((x + phase) % TILE), (y + TILE - phase) % TILE, '#8c8ca0');
    }
  },
  palmers_neon(ctx, phase, ox) {
    px(ctx, ox, 0, '#000000', TILE, TILE);
    const r = prng(23);
    for (let i = 0; i < 6; i++) {
      const col = PAL.neon[(i + phase) % PAL.neon.length];
      const y0 = 4 + i * 10;
      let y = y0;
      for (let x = 0; x < TILE; x++) {
        y = y0 + Math.round(3 * Math.sin((x + i * 7) / 5));
        px(ctx, ox + x, y, col);
        if (r() < 0.2) px(ctx, ox + x, y + 1, col);
      }
    }
  },
  black_hole(ctx, phase, ox) {
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const d = Math.sqrt((x - 32) * (x - 32) + (y - 32) * (y - 32));
      const ring = (Math.floor(d / 4) + phase) % PAL.purples.length;
      px(ctx, ox + x, y, PAL.purples[ring]);
    }
  },
  rupture(ctx, phase, ox) {
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const d = Math.abs(x - 32) + Math.abs(y - 32);
      const ring = (Math.floor(d / 5) + PHASES - phase) % PAL.purples.length;
      px(ctx, ox + x, y, PAL.purples[ring]);
    }
  },
  vanguard_grid(ctx, phase, ox) {
    px(ctx, ox, 0, PAL.beige, TILE, TILE);
    for (let i = 0; i < TILE; i += 16) { px(ctx, ox + i, 0, PAL.vanguardBlue, 1, TILE); px(ctx, ox, i, PAL.vanguardBlue, TILE, 1); }
    for (let y = 8; y < TILE; y += 32) for (let x = 8; x < TILE; x += 32) {
      // tie decal: a small knot and a tapered tail
      px(ctx, ox + x + 3, y, PAL.vanguardBlue, 2, 2);
      px(ctx, ox + x + 2, y + 2, PAL.vanguardBlue, 4, 6);
      px(ctx, ox + x + 3, y + 8, PAL.vanguardBlue, 2, 2);
      px(ctx, ox + x + 3, y + 3 + (phase % 2), PAL.chrome, 1, 2);
    }
  },
  /** The Blue Line at night: a window band of streetlights and snow sliding past, seat fabric below, a grab pole. */
  train(ctx, phase, ox) {
    const r = prng(41);
    px(ctx, ox, 0, '#30303c', TILE, 14);                        // ceiling
    px(ctx, ox, 14, PAL.outline, TILE, 2);                       // window frame top
    px(ctx, ox, 16, '#142050', TILE, 26);                        // night glass
    for (let i = 0; i < 2; i++) {                                // streetlights, 32 px apart, 4 px a phase
      const x = (i * 32 + TILE - phase * 4) % TILE;
      px(ctx, ox + x, 20, '#f8d820', 3, 2);
      px(ctx, ox + x + 1, 22, '#5c6068', 1, 18);
    }
    for (let i = 0; i < 14; i++) {                               // snow drifting the same way
      const x = (Math.floor(r() * TILE) + TILE - phase * 6) % TILE;
      px(ctx, ox + x, 17 + Math.floor(r() * 24), PAL.white);
    }
    px(ctx, ox, 42, PAL.outline, TILE, 2);                       // window frame bottom
    for (let y = 44; y < TILE; y++) px(ctx, ox, y, y % 6 === 0 ? '#24386c' : '#3c5c9c', TILE, 1); // seat fabric
    px(ctx, ox + 46, 0, PAL.chrome, 2, TILE);                    // grab pole
    px(ctx, ox + 48, 0, '#9aa0a8', 1, TILE);
  },
  /** The trench (Chapter 2): mud below, green fog in bands that drift, a row of glowing crops along the top. */
  trench(ctx, phase, ox) {
    const mud = ['#48281c', '#7c4c2c', '#48281c', '#30303c'];
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const band = (Math.floor((x + y * 2) / 6)) % 4;
      px(ctx, ox + x, y, mud[band]);
    }
    for (let x = 0; x < TILE; x += 8) { px(ctx, ox + x + 2, 2, '#1c8c48', 4, 5); px(ctx, ox + x + 3, 1, '#39ff8a', 2, 3); }
    // fog: dithered green bands sliding sideways, 2 px a phase
    for (let band = 0; band < 3; band++) {
      const y0 = 18 + band * 16;
      for (let y = 0; y < 7; y++) for (let x = (y + band) % 2; x < TILE; x += 2) {
        const sx = (x + phase * 2 * (band % 2 ? -1 : 1) + TILE * 8) % TILE;
        if ((Math.floor(sx / 8) + band) % 3 !== 0) px(ctx, ox + x, y0 + y, y < 2 || y > 4 ? '#1c8c48' : '#39ff8a');
      }
    }
  },
  /** The underground barn: rusted plate, weld seams, and hard work lights that flicker a little. */
  barn(ctx, phase, ox) {
    const rust = ['#6c2828', '#a84838', '#6c2828', '#48281c'];
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) px(ctx, ox + x, y, rust[(Math.floor(x / 16) + Math.floor(y / 16)) % 4]);
    for (let i = 0; i < TILE; i += 16) { px(ctx, ox + i, 0, PAL.outline, 1, TILE); px(ctx, ox, i, PAL.outline, TILE, 1); }
    for (let y = 4; y < TILE; y += 16) for (let x = 4; x < TILE; x += 16) px(ctx, ox + x, y, '#cc6c50', 2, 2);
    // one work light per tile: a lamp and a cone that breathes with the phase
    const lit = phase % 4 === 3 ? '#e88830' : '#f8d820';
    px(ctx, ox + 30, 0, PAL.outline, 4, 3);
    px(ctx, ox + 31, 3, lit, 2, 2);
    for (let y = 5; y < 30; y += 2) for (let x = 32 - Math.floor(y / 3); x < 32 + Math.floor(y / 3); x += 2) px(ctx, ox + x + (y % 4 === 1 ? 1 : 0), y, lit);
  },
  /** The barn with the roof gone: yellow smog through a ragged hole, dust coming down, a red searchlight sweeping. */
  barn_breach(ctx, phase, ox) {
    const smog = ['#e88830', '#f8d820', '#e88830', '#cc6c50'];
    for (let y = 0; y < 28; y++) px(ctx, ox, y, smog[Math.floor(y / 7) % 4], TILE, 1);
    const r = prng(53);
    for (let x = 0; x < TILE; x += 4) { const d = 22 + Math.floor(r() * 10); px(ctx, ox + x, d, '#48281c', 4, TILE - d); px(ctx, ox + x, d, PAL.outline, 4, 1); }
    for (let y = 36; y < TILE; y += 12) px(ctx, ox, y, '#6c2828', TILE, 1);
    // the searchlight: a dithered red bar that crosses the tile once every eight phases
    const sx = (phase * 8) % TILE;
    for (let y = 0; y < TILE; y += 2) for (let k = 0; k < 6; k += 2) px(ctx, ox + ((sx + k + Math.floor(y / 4)) % TILE), y + (k % 4 === 0 ? 0 : 1), '#d83030');
    for (let i = 0; i < 10; i++) px(ctx, ox + Math.floor(r() * TILE), (Math.floor(r() * TILE) + phase * 5) % TILE, '#c8ccd4');
  },
  /** Orbit: a starfield that slides by, slowly. The Toll Booth is fought here. */
  space(ctx, phase, ox) {
    px(ctx, ox, 0, '#0c0814', TILE, TILE);
    const r = prng(67);
    for (let i = 0; i < 26; i++) {
      const x = (Math.floor(r() * TILE) + TILE - phase * (i % 3 === 0 ? 2 : 1)) % TILE;
      const y = Math.floor(r() * TILE);
      px(ctx, ox + x, y, ['#f4f4f4', '#40e0f0', '#ff9ae6'][i % 3], i % 7 === 0 ? 2 : 1, i % 7 === 0 ? 2 : 1);
    }
    for (let x = 0; x < TILE; x += 2) px(ctx, ox + x, 40 + Math.round(3 * Math.sin(x / 9)), x % 4 === 0 ? '#6a2a8a' : '#3a1050', 2, 3);
  },
  /** What is left of Minnesota: the stars, pieces going past at two speeds, and the top of the rock along the bottom. */
  debris(ctx, phase, ox) {
    px(ctx, ox, 0, '#0c0814', TILE, TILE);
    const r = prng(71);
    for (let i = 0; i < 20; i++) px(ctx, ox + Math.floor(r() * TILE), Math.floor(r() * TILE), ['#8ca4cc', '#6c7890', '#f4f4f4'][i % 3]);
    // Far pieces go a pixel a phase and near ones two. Both land back on a tile edge after eight phases of 8 and 16.
    const piece = (x, y, w, h, c, d) => { for (const k of [0, TILE]) { px(ctx, ox + ((x % TILE) + TILE) % TILE - k, y, c, w, h); px(ctx, ox + ((x % TILE) + TILE) % TILE - k, y + h, d, w, 1); } };
    piece(6 + phase * 8, 9, 5, 2, '#30303c', '#1c0c2c');
    piece(38 + phase * 8, 26, 3, 3, '#30303c', '#1c0c2c');
    piece(22 + phase * 8, 40, 7, 1, '#30303c', '#1c0c2c');
    for (let x = 0; x < TILE; x++) {
      const top = 54 + ((x * 5) % 13 > 8 ? 1 : 0) + (x % 32 < 6 ? 1 : 0);
      px(ctx, ox + x, top, '#5c6068');
      px(ctx, ox + x, top + 1, (x * 7) % 11 < 3 ? '#5c6068' : '#30303c', 1, TILE - top - 1);
    }
  },
  /** Phase One: the black above, a line of the same roof over and over, and sod with string along the bottom. */
  ch08_lots(ctx, phase, ox) {
    px(ctx, ox, 0, '#0c0814', TILE, TILE);
    const r = prng(81);
    for (let i = 0; i < 18; i++) px(ctx, ox + Math.floor(r() * TILE), Math.floor(r() * 34), ['#8ca4cc', '#6c7890', '#f4f4f4'][i % 3]);
    for (let i = 0; i < 2; i++) {
      const x = ox + 4 + i * 32;
      for (let k = 0; k < 8; k++) px(ctx, x + 11 - k, 30 + k, '#142050', 2 + k * 2, 1);
      px(ctx, x + 6, 38, '#30303c', 12, 10);
      px(ctx, x + 10, 41, (phase + i * 3) % 8 < 6 ? '#8c7820' : '#30303c', 3, 3);
    }
    for (let x = 0; x < TILE; x++) for (let y = 48; y < TILE; y++) px(ctx, ox + x, y, (Math.floor(x / 8) + (y > 56 ? 1 : 0)) % 2 ? '#14502c' : '#1c5c30');
    px(ctx, ox, 53, '#6c7890', TILE, 1);
    for (let x = 6; x < TILE; x += 16) { px(ctx, ox + x, 49, '#a08860', 2, 8); px(ctx, ox + x, 49, '#a05c20', 2, 2); }
  },
  /** The bowl: the crater's far wall, dark, and pieces of town coming down in front of it with the chord. */
  ch08_bowl(ctx, phase, ox) {
    px(ctx, ox, 0, '#0c0814', TILE, TILE);
    const r = prng(88);
    for (let i = 0; i < 14; i++) px(ctx, ox + Math.floor(r() * TILE), Math.floor(r() * 26), ['#6c7890', '#8ca4cc'][i % 2]);
    for (let x = 0; x < TILE; x++) {
      const top = 26 + ((x * 7) % 16 > 9 ? 2 : 0) + (x % 32 < 9 ? 2 : 0);
      px(ctx, ox + x, top, '#48281c', 1, 2);
      px(ctx, ox + x, top + 2, '#28181c', 1, TILE - top - 2);
      if ((x * 11) % 17 < 3) px(ctx, ox + x, 40 + ((x * 5) % 20), '#48281c', 2, 1);
    }
    for (const [x, y, w, h, c] of [[8, 4, 3, 4, '#6c2828'], [30, 30, 5, 2, '#48281c'], [50, 14, 2, 5, '#5c6068']]) px(ctx, ox + x, (y + phase * 8) % TILE, c, w, h);
  },
  /** The armory: steel racks with the lights on, a tag on everything, and a scanner line that goes down the wall. */
  armory(ctx, phase, ox) {
    px(ctx, ox, 0, '#30303c', TILE, TILE);
    for (let y = 0; y < TILE; y += 16) { px(ctx, ox, y, '#5c6068', TILE, 2); px(ctx, ox, y + 2, '#141018', TILE, 1); }
    for (let x = 0; x < TILE; x += 32) { px(ctx, ox + x, 0, '#5c6068', 2, TILE); px(ctx, ox + x + 2, 0, '#1c0c2c', 1, TILE); }
    // What is on the shelves: cases, no two alike, each with a white tag.
    const r = prng(97);
    for (let row = 0; row < 4; row++) for (let i = 0; i < 4; i++) {
      const w = 6 + Math.floor(r() * 5), h = 5 + Math.floor(r() * 6), x = ox + 4 + i * 16 - (i % 2), y = row * 16 + 16 - h;
      px(ctx, x, y, ['#24386c', '#1c0c2c', '#142050'][(row + i) % 3], w, h);
      px(ctx, x + 1, y + 2, '#9aa0a8', 3, 2);
    }
    px(ctx, ox, phase * 8, '#6c2828', TILE, 1);
  },
  /** Cedar Avenue at night (the hub, the curb outside the Towers): brick with a grid of windows, a few lit, one
   *  flicking on and off with the phase, and snow coming down at a slant. The overworld's brick, glass and snow. */
  cedar(ctx, phase, ox) {
    const brick = ['#a84838', '#6c2828', '#cc6c50'];
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const row = Math.floor(y / 4);
      const mortar = y % 4 === 3 || (x + (row % 2) * 4) % 8 === 7;
      px(ctx, ox + x, y, mortar ? brick[1] : ((x * 7 + y * 3) % 11 === 0 ? brick[2] : brick[0]));
    }
    // four windows a tile, 16 px apart, each a dark frame with glass: lit (yellow) or dark (navy)
    const lit = [true, false, false, true];
    for (let i = 0; i < 4; i++) {
      const wx = 3 + (i % 2) * 32 + (i >> 1) * 16, wy = 6 + (i >> 1) * 32;
      const on = i === 2 ? phase >= 4 : lit[i];
      px(ctx, ox + wx, wy, PAL.outline, 12, 14);
      px(ctx, ox + wx + 1, wy + 1, on ? '#f8d820' : '#142050', 10, 12);
      px(ctx, ox + wx + 1, wy + 7, PAL.outline, 10, 1);
      px(ctx, ox + wx + 6, wy + 1, PAL.outline, 1, 12);
      if (on) px(ctx, ox + wx + 2, wy + 2, '#f0dcb0', 2, 2);
      else px(ctx, ox + wx + 2, wy + 2, '#3c5c9c', 1, 3);
      px(ctx, ox + wx - 1, wy + 14, '#e8f0ff', 14, 2);               // snow on the sill
    }
    // snow: falls 4 px and drifts 2 px a phase, so the 8 phases loop over one tile
    const r = prng(83);
    for (let i = 0; i < 18; i++) {
      const x = (Math.floor(r() * TILE) + phase * 2) % TILE, y = (Math.floor(r() * TILE) + phase * 8) % TILE;
      px(ctx, ox + x, y, i % 3 ? '#e8f0ff' : '#bcd0ec', i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
    }
  },
  /** Lake Street: a row of shopfronts in snow. Each has a sign over the door, and the signs buzz through the neon. */
  lake_street(ctx, phase, ox) {
    px(ctx, ox, 0, '#1c0c2c', TILE, TILE);
    for (let s = 0; s < 2; s++) {
      const sx = ox + s * 32;
      px(ctx, sx, 4, '#30303c', 32, 40);                              // the facade
      px(ctx, sx + 31, 4, PAL.outline, 1, 40);
      const neon = PAL.neon[(s * 3 + Math.floor(phase / 2)) % PAL.neon.length];
      px(ctx, sx + 4, 7, PAL.outline, 24, 8);                         // the sign
      px(ctx, sx + 5, 8, s === 0 ? '#141018' : '#24386c', 22, 6);
      for (let x = 7; x < 25; x += 4) px(ctx, sx + x, 10, (x + phase) % 8 < 6 ? neon : '#5c6068', 3, 2);
      if (s === 0) { px(ctx, sx + 4, 7, '#ff5fd2', 2, 2); px(ctx, sx + 26, 7, '#ff5fd2', 2, 2); } // pink tape tabs
      px(ctx, sx + 2, 18, PAL.outline, 28, 3);                        // awning
      for (let x = 2; x < 30; x += 4) px(ctx, sx + x, 18, s === 0 ? '#d83030' : '#3c8c40', 2, 3);
      px(ctx, sx + 4, 22, PAL.outline, 14, 18);                       // shop window
      px(ctx, sx + 5, 23, (phase + s * 3) % 8 === 0 ? '#f0dcb0' : '#f8d820', 12, 16);
      px(ctx, sx + 5, 33, '#e88830', 12, 6);
      px(ctx, sx + 20, 24, PAL.outline, 8, 16);                       // door
      px(ctx, sx + 21, 25, '#48281c', 6, 15);
      px(ctx, sx + 25, 32, '#f8d820', 1, 1);
    }
    px(ctx, ox, 44, '#e8f0ff', TILE, 4);                              // the snowbank, lumpy on top
    for (let x = 0; x < TILE; x += 8) px(ctx, ox + x + 2, 43, '#e8f0ff', 4, 1);
    for (let y = 48; y < TILE; y++) px(ctx, ox, y, y % 4 === 0 ? '#bcd0ec' : '#9aa0a8', TILE, 1); // sidewalk
    for (let x = 0; x < TILE; x += 16) px(ctx, ox + x, 48, '#5c6068', 1, 16);
    const r = prng(89);
    for (let i = 0; i < 12; i++) {
      const x = (Math.floor(r() * TILE) + TILE - phase) % TILE, y = (Math.floor(r() * 44) + phase * 4) % 44;
      px(ctx, ox + x, y, '#e8f0ff');
    }
  },
  /** The Hard Luck Café's corkboard: flyers pinned over cork, tear-off tabs that lift in the draft from the door. */
  corkboard(ctx, phase, ox) {
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) px(ctx, ox + x, y, (x * 5 + y * 3) % 7 === 0 ? '#7c4c2c' : '#c89060');
    const flyers = [[2, 3, 18, 22, '#f8f8f8'], [24, 6, 16, 20, '#ff9ae6'], [44, 2, 18, 24, '#f0dcb0'], [8, 34, 20, 24, '#39ff8a'], [34, 36, 22, 22, '#f8f8f8']];
    flyers.forEach(([x, y, w, h, col], i) => {
      px(ctx, ox + x + 1, y + 1, '#48281c', w, h);                    // shadow
      px(ctx, ox + x, y, col, w, h);
      px(ctx, ox + x + 2, y + 3, PAL.outline, w - 4, 2);              // a headline
      for (let l = 7; l < h - 8; l += 3) px(ctx, ox + x + 2, y + l, '#5c6068', w - 6 - (l % 2) * 4, 1);
      px(ctx, ox + x + Math.floor(w / 2) - 1, y - 1, i % 2 ? '#d83030' : '#40e0f0', 2, 2); // the pin
      // tear-off tabs along the bottom; one of them lifts on alternate phases
      for (let t = 1; t < w - 2; t += 4) {
        const lift = (t + i + phase) % 8 === 0 ? 1 : 0;
        if (i === 0 && t === 5) continue;                             // a tab is already gone
        px(ctx, ox + x + t, y + h - 5 - lift, col, 3, 5);
        px(ctx, ox + x + t + 1, y + h - 4 - lift, '#5c6068', 1, 3);
      }
    });
  },
  /** Extreme Noise: a bin of records seen from above, spines in rows. A sleeve rides up out of the bin and drops back. */
  record_bins(ctx, phase, ox) {
    const sleeves = ['#141018', '#f8f8f8', '#ff5fd2', '#30303c', '#f8d820', '#3c5c9c', '#d83030', '#39ff8a', '#9aa0a8', '#e88830'];
    const r = prng(97);
    for (let row = 0; row < 2; row++) {
      const y0 = row * 32;
      px(ctx, ox, y0, '#48281c', TILE, 32);                           // the bin
      px(ctx, ox, y0 + 28, '#7c4c2c', TILE, 4);
      px(ctx, ox, y0 + 31, PAL.outline, TILE, 1);
      const pulled = (phase + row * 4) % 8;                           // which sleeve is being flipped
      for (let i = 0; i < 16; i++) {
        const col = sleeves[Math.floor(r() * sleeves.length)];
        const up = i === pulled * 2 ? 6 : (i === pulled * 2 + 1 ? 2 : 0);
        px(ctx, ox + i * 4, y0 + 6 - up, PAL.outline, 4, 22 + up);
        px(ctx, ox + i * 4 + 1, y0 + 7 - up, col, 3, 21 + up);
        if (col === '#141018') px(ctx, ox + i * 4 + 2, y0 + 10 - up, '#5c6068', 1, 4);
      }
      px(ctx, ox + 22, y0 + 1, PAL.outline, 20, 6);                   // the divider card
      px(ctx, ox + 23, y0 + 2, '#f8f8f8', 18, 4);
      for (let x = 25; x < 40; x += 4) px(ctx, ox + x, y0 + 3, PAL.outline, 3, 2);
    }
  },
  /** Up north: pines on snow under a dark sky, snow drifting down past them. Ryan's garage is somewhere in there. */
  pines(ctx, phase, ox) {
    for (let y = 0; y < TILE; y++) px(ctx, ox, y, y < 20 ? '#1c0c2c' : (y < 40 ? '#142050' : '#24386c'), TILE, 1);
    const tree = (cx, base, hgt) => {
      for (let k = 0; k < hgt; k++) {
        const half = Math.floor((k % 8) / 2) + Math.floor(k / 8) + 1;
        px(ctx, ox + ((cx - half + TILE) % TILE), base - hgt + k, '#1c8c48', 1, 1);
        for (let d = -half; d <= half; d++) px(ctx, ox + ((cx + d + TILE) % TILE), base - hgt + k, d === -half ? '#3c8c40' : '#1c8c48');
        if (k % 8 === 7) for (let d = -half; d <= half; d += 2) px(ctx, ox + ((cx + d + TILE) % TILE), base - hgt + k, '#e8f0ff');
      }
      px(ctx, ox + cx, base, '#48281c', 1, 3);
    };
    tree(12, 50, 30); tree(40, 54, 38); tree(58, 48, 22);
    px(ctx, ox, 52, '#e8f0ff', TILE, 12);
    for (let x = 0; x < TILE; x += 6) px(ctx, ox + x, 56 + (x % 4), '#bcd0ec', 3, 1);
    const r = prng(101);
    for (let i = 0; i < 16; i++) {
      const x = (Math.floor(r() * TILE) + phase) % TILE, y = (Math.floor(r() * TILE) + phase * 8) % TILE;
      px(ctx, ox + x, y, '#f8f8f8');
    }
  },
  /** Over the rooftops: water towers and chimneys against a dusk sky, the PRODUCTIVITY billboard glowing behind. */
  rooftops(ctx, phase, ox) {
    for (let y = 0; y < TILE; y++) px(ctx, ox, y, PAL.sky[Math.min(2, Math.floor(y / 14))], TILE, 1);
    const glow = phase % 4 === 1 ? '#f8d820' : '#e88830';            // the billboard, far off, flickering
    px(ctx, ox + 34, 10, PAL.outline, 22, 12);
    px(ctx, ox + 35, 11, glow, 20, 10);
    px(ctx, ox + 37, 14, '#d83030', 6, 4);
    px(ctx, ox + 45, 13, PAL.outline, 8, 1); px(ctx, ox + 45, 16, PAL.outline, 6, 1);
    px(ctx, ox + 40, 22, PAL.outline, 1, 8); px(ctx, ox + 50, 22, PAL.outline, 1, 8);
    px(ctx, ox, 42, '#141018', TILE, 22);                             // roofline
    px(ctx, ox + 4, 34, '#141018', 14, 8); px(ctx, ox + 24, 30, '#141018', 8, 12); px(ctx, ox + 50, 36, '#141018', 10, 6);
    px(ctx, ox + 6, 24, '#30303c', 10, 10); px(ctx, ox + 5, 22, '#30303c', 12, 2); // water tower
    px(ctx, ox + 7, 34, '#30303c', 1, 2); px(ctx, ox + 14, 34, '#30303c', 1, 2);
    for (let x = 2; x < TILE; x += 10) px(ctx, ox + x, 46 + (x % 3) * 4, (x + phase * 3) % 20 < 10 ? '#f8d820' : '#142050', 3, 3); // windows
    for (let x = 0; x < TILE; x += 2) px(ctx, ox + x, 42, '#e8f0ff');
  },
  palmers_roof_peel(ctx, phase, ox) {
    const r = prng(31 + phase);
    for (let y = 0; y < TILE; y++) px(ctx, ox, y, PAL.sky[Math.min(2, Math.floor(y / 24))], TILE, 1);
    for (let i = 0; i < 18; i++) px(ctx, ox + Math.floor(r() * TILE), Math.floor(r() * 40), i % 3 === phase % 3 ? PAL.white : '#8080a0');
    for (let x = 0; x < TILE; x += 16) {
      px(ctx, ox + x, 48 + (phase % 4), PAL.drywall[0], 12, 16);
      px(ctx, ox + x + 2, 50 + (phase % 4), PAL.drywall[2], 8, 2);
    }
  },
  /** The Library's reading room: oak shelves of spines under green lamp light. One spine at a time slides out. */
  /** Post 13: paneling, a rail, framed lodge photographs, and the television's light moving on all of it. */
  /** The boulevard: palms on wires, and a sunset somebody is running. */
  boulevard(ctx, phase, ox) {
    for (const [y, h, c] of [[0, 18, '#7a3a6a'], [18, 14, '#d83030'], [32, 12, '#e07040'], [44, 20, '#f0c8a0']]) px(ctx, ox, y, c, TILE, h);
    for (let y = 0; y < 44; y += 4) px(ctx, ox + ((phase * 8 + y * 5) % TILE), y, '#f0dcb0', 6, 1);
    for (const x of [12, 44]) {
      px(ctx, ox + x, 22, '#301810', 3, 42);
      for (const [dx, dy, w] of [[-9, 20, 10], [2, 20, 10], [-7, 16, 8], [3, 16, 8], [-3, 13, 9]]) px(ctx, ox + x + dx, dy, '#1c5c3c', w, 2);
    }
  },
  /** The concourse: the same shop front, four times, and a floor that has been waxed. */
  concourse(ctx, phase, ox) {
    px(ctx, ox, 0, '#d8c8a8', TILE, 40); px(ctx, ox, 40, '#f0dcb0', TILE, 24);
    for (const x of [2, 34]) {
      px(ctx, ox + x, 8, '#141018', 28, 32); px(ctx, ox + x + 1, 9, '#3c5c9c', 26, 30); px(ctx, ox + x + 1, 9, '#f8f8f8', 26, 5);
      for (let i = 0; i < 26; i += 1) if ((i + phase) % 8 < 2) px(ctx, ox + x + 1 + i, 14, '#8ea0c8', 1, 25);
    }
    for (let x = 0; x < TILE; x += 16) px(ctx, ox + x, 40, '#c8a878', 1, 24);
    px(ctx, ox, 52, '#c8a878', TILE, 1);
  },
  /** The lower level: windows with somebody in them, a pipe, and a neon sign that is down to most of its letters. */
  undermall(ctx, phase, ox) {
    px(ctx, ox, 0, '#1c0c2c', TILE, TILE);
    px(ctx, ox, 0, '#30303c', TILE, 9); px(ctx, ox, 9, '#141018', TILE, 1); px(ctx, ox, 3, '#5c6068', TILE, 3); px(ctx, ox, 3, '#9aa0a8', TILE, 1);
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 4; i++) {
        const x = ox + 3 + i * 16, y = 14 + row * 17, k = (i * 5 + row * 3) % 7;
        px(ctx, x, y, '#141018', 10, 11);
        px(ctx, x + 1, y + 1, k < 3 ? '#e88830' : '#142050', 8, 9);
        if (k < 3) { px(ctx, x + 1, y + 1, '#f8d820', 8, 3); if (k === phase % 3) px(ctx, x + 4, y + 4, '#48281c', 3, 6); }
      }
    }
    const on = phase % 4 !== 1;
    px(ctx, ox + 46, 12, '#141018', 7, 38); px(ctx, ox + 47, 13, on ? '#ff5fd2' : '#6c2858', 5, 7); px(ctx, ox + 47, 22, '#40e0f0', 5, 7); px(ctx, ox + 47, 31, on ? '#39ff8a' : '#1c5c3c', 5, 7); px(ctx, ox + 47, 40, '#f8d820', 5, 7);
  },
  /** Her basement: brick, a pipe, and three bulbs that take turns. */
  house_basement(ctx, phase, ox) {
    px(ctx, ox, 0, '#301810', TILE, TILE);
    for (let row = 0; row < 8; row++) for (let x = 0; x < TILE; x += 16) px(ctx, ox + ((x + (row % 2) * 8) % TILE), row * 8, '#48281c', 14, 6);
    px(ctx, ox, 10, '#141018', TILE, 5); px(ctx, ox, 11, '#5c6068', TILE, 3);
    for (let i = 0; i < 3; i++) {
      const on = Math.floor(phase / 2) % 3 === i, x = 10 + i * 21;
      px(ctx, ox + x, 15, '#141018', 1, 8);
      if (on) px(ctx, ox + x - 4, 21, '#7c4c2c', 9, 9);
      px(ctx, ox + x - 1, 23, on ? '#f8d820' : '#7c4c2c', 3, 4);
    }
  },
  /** The Tower's lobby: marble, a red carpet, and columns that go up past where anybody has checked. */
  tower_lobby(ctx, phase, ox) {
    px(ctx, ox, 0, '#f0dcb0', TILE, 42); px(ctx, ox, 42, '#c8ccd4', TILE, 22);
    for (const x of [4, 36]) {
      px(ctx, ox + x, 0, '#c89060', 12, 42); px(ctx, ox + x, 0, '#f8f8f8', 3, 42); px(ctx, ox + x + 11, 0, '#141018', 1, 42);
      px(ctx, ox + x + 15, 8, '#141018', 14, 26); px(ctx, ox + x + 16, 9, '#c0d0ec', 12, 24);
      for (let i = 0; i < 12; i++) if ((i + phase) % 8 < 2) px(ctx, ox + x + 16 + i, 9, '#f8f8f8', 1, 24);
    }
    px(ctx, ox, 41, '#141018', TILE, 1); px(ctx, ox, 52, '#d83030', TILE, 8); px(ctx, ox, 51, '#f8d820', TILE, 1); px(ctx, ox, 60, '#f8d820', TILE, 1);
  },
  /** The thirty-seventh floor: partitions to the horizon, and the light over each one takes its turn. */
  tower_floor(ctx, phase, ox) {
    px(ctx, ox, 0, '#f0dcb0', TILE, TILE);
    for (let row = 0; row < 4; row++) for (let i = 0; i < 2; i++) {
      const x = (i * 32 + (row % 2) * 16) % TILE, y = row * 16;
      px(ctx, ox + x, y + 4, '#9aa0a8', 28, 11); px(ctx, ox + x, y + 4, '#c8ccd4', 28, 2); px(ctx, ox + x, y + 14, '#5c6068', 28, 1);
      px(ctx, ox + x + 8, y + 7, '#141018', 9, 6); px(ctx, ox + x + 9, y + 8, (phase + row * 2 + i) % 8 < 2 ? '#40e0f0' : '#24386c', 7, 4);
    }
  },
  /** Dad's office. It is beige. There is a pattern in the beige, and the pattern is beige. */
  tower_office(ctx, phase, ox) {
    px(ctx, ox, 0, '#f0dcb0', TILE, TILE);
    for (let x = 0; x < TILE; x += 16) px(ctx, ox + ((x + phase * 2) % TILE), 0, '#ecd4a4', 8, TILE);
    for (let y = 0; y < TILE; y += 16) for (let x = 0; x < TILE; x += 16) { px(ctx, ox + x + 7, y + 5, '#e4c898', 2, 6); px(ctx, ox + x + 5, y + 7, '#e4c898', 6, 2); }
  },
  vfw(ctx, phase, ox) {
    px(ctx, ox, 0, '#48281c', TILE, TILE);
    for (let x = 0; x < TILE; x += 8) px(ctx, ox + x, 0, '#301810', 1, TILE);
    px(ctx, ox, 40, '#7c4c2c', TILE, 3); px(ctx, ox, 43, '#141018', TILE, 1);
    for (const [x, y, w, h, c] of [[6, 8, 14, 11, '#c89060'], [27, 13, 10, 13, '#585058'], [44, 6, 15, 12, '#3c5c9c']]) {
      px(ctx, ox + x, y, '#141018', w, h); px(ctx, ox + x + 1, y + 1, c, w - 2, h - 2); px(ctx, ox + x + 3, y + 3, '#d8d4c8', w - 6, 2);
    }
    const glow = ['#24386c', '#3c5c9c', '#24386c', '#142050'][Math.floor(phase / 2) % 4];
    for (let y = 46; y < TILE; y += 2) for (let x = (y / 2) % 4; x < TILE; x += 4) px(ctx, ox + x, y, glow);
  },
  library(ctx, phase, ox) {
    const spines = ['#7c2c2c', '#2c4c3c', '#3c3c6c', '#8c6c2c', '#5c2c4c', '#2c5c6c', '#a8906c', '#4c3c2c'];
    const r = prng(41);
    for (let row = 0; row < 2; row++) {
      const y0 = row * 32;
      px(ctx, ox, y0, '#3a2414', TILE, 32);                           // the back of the case
      px(ctx, ox, y0 + 28, '#7c4c2c', TILE, 3);                       // the shelf
      px(ctx, ox, y0 + 31, PAL.outline, TILE, 1);
      const out = (phase + row * 5) % 8;
      let x = 0;
      for (let i = 0; x < TILE; i++) {
        const w = 3 + Math.floor(r() * 3);
        const h = 16 + Math.floor(r() * 9);
        const pull = i % 8 === out ? 2 : 0;
        const col = spines[Math.floor(r() * spines.length)];
        px(ctx, ox + x, y0 + 28 - h - pull, PAL.outline, Math.min(w, TILE - x), h + pull);
        px(ctx, ox + x + 1, y0 + 29 - h - pull, col, Math.max(1, Math.min(w, TILE - x) - 1), h - 1 + pull);
        if (h > 18) px(ctx, ox + x + 1, y0 + 32 - h - pull, '#d8c8a8', Math.max(1, Math.min(w, TILE - x) - 1), 1);
        x += w;
      }
    }
  },
  /** The stacks: tall dark rows going back forever, one aisle light walking down them. */
  stacks(ctx, phase, ox) {
    const c = ['#141018', '#1c1c2c', '#2a2a40', '#3c3c58'];
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const aisle = x % 16;
      const lit = Math.abs(Math.floor(y / 8) - phase) <= 0 ? 1 : 0;
      let k = aisle < 2 ? 0 : (aisle < 4 ? 1 : 2);
      if (aisle >= 4 && (y % 8 === 7)) k = 0;                         // shelf lines
      if (aisle >= 4 && y % 8 < 7 && (x + Math.floor(y / 8) * 3) % 3 === 0) k = 1; // spine gaps
      px(ctx, ox + x, y, c[Math.min(3, k + lit)]);
    }
  },
  /** Young Adult: paperback faces out, bright, a beanbag's worth of color. The covers cycle like a display rack. */
  young_adult(ctx, phase, ox) {
    const covers = ['#ff5fd2', '#39ff8a', '#40c0ff', '#ffe066', '#e07040', '#a050c0', '#f4f4f4', '#d83030'];
    px(ctx, ox, 0, '#2a1a4a', TILE, TILE);
    for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
      const x0 = ox + col * 16 + 2;
      const y0 = row * 16 + 1;
      const k = (row * 3 + col * 5 + phase) % covers.length;
      px(ctx, x0, y0, PAL.outline, 12, 14);
      px(ctx, x0 + 1, y0 + 1, covers[k], 10, 12);
      px(ctx, x0 + 2, y0 + 3, PAL.outline, 8, 1);                     // the title
      px(ctx, x0 + 3, y0 + 6, covers[(k + 3) % covers.length], 6, 4); // the cover art
      px(ctx, ox + col * 16, y0 + 14, '#7c4c2c', 16, 1);              // the lip of the rack
    }
  },
  /** The Strip: a hot sky in bands, heat coming off the road, a neon tube that walks down the awnings. */
  strip(ctx, phase, ox) {
    const sky = ['#e88830', '#f0a850', '#f0c8a0', '#f0dcb0'];
    for (let y = 0; y < TILE; y++) {
      const band = Math.min(3, Math.floor((y + (phase % 2)) / 16));
      px(ctx, ox, y, sky[band], TILE, 1);
      if (y % 16 === 15) for (let x = (y + phase * 2) % 4; x < TILE; x += 4) px(ctx, ox + x, y, sky[Math.max(0, band - 1)]);
    }
    for (let x = 0; x < TILE; x += 16) {
      const lit = ((x / 16) + phase) % 4 === 0;
      px(ctx, ox + x + 2, 44, PAL.outline, 12, 6);
      px(ctx, ox + x + 3, 45, lit ? '#ff5fd2' : '#b0308c', 10, 2);
      px(ctx, ox + x + 3, 48, lit ? '#39ff8a' : '#1c8c48', 10, 1);
    }
  },
  /** The grounds: dust, cable runs, and lanyards going by at two speeds. */
  grounds(ctx, phase, ox) {
    px(ctx, ox, 0, '#c89060', TILE, TILE);
    const r = prng(404);
    for (let i = 0; i < 90; i++) px(ctx, ox + Math.floor(r() * TILE), Math.floor(r() * TILE), r() < 0.5 ? '#f0c8a0' : '#7c4c2c');
    for (let y = 10; y < TILE; y += 32) {
      px(ctx, ox, y, PAL.outline, TILE, 2);
      for (let x = (phase * 4) % 16; x < TILE; x += 16) px(ctx, ox + x, y, '#f8d820', 4, 2);
    }
    for (let y = 26; y < TILE; y += 32) {
      px(ctx, ox, y, '#48281c', TILE, 1);
      for (let x = (TILE - phase * 2) % 8; x < TILE; x += 8) px(ctx, ox + x, y + 1, '#40e0f0', 2, 3);
    }
  },
  /** Backstage: branded panels, the cyan stripe, cold air coming down in a slow line. */
  backstage(ctx, phase, ox) {
    px(ctx, ox, 0, '#30303c', TILE, TILE);
    for (let x = 0; x < TILE; x += 16) px(ctx, ox + x, 0, PAL.outline, 1, TILE);
    for (let y = 0; y < TILE; y += 32) {
      px(ctx, ox, y + 20, '#40e0f0', TILE, 2);
      px(ctx, ox, y + 22, '#142050', TILE, 6);
      for (let x = 4; x < TILE; x += 16) px(ctx, ox + x, y + 6, '#24386c', 8, 8);
    }
    const yy = (phase * 8) % TILE;
    for (let x = 0; x < TILE; x += 2) px(ctx, ox + x, yy, '#5c6068');
  },
  /** The Side Stage: a red curtain, and one can of light crossing it. */
  side_stage(ctx, phase, ox) {
    for (let x = 0; x < TILE; x++) {
      const fold = x % 8;
      const lit = Math.abs(((x / 8) | 0) - phase) === 0;
      const col = fold < 1 ? '#48281c' : (fold < 5 ? (lit ? '#cc6c50' : '#a84838') : (lit ? '#a84838' : '#6c2828'));
      px(ctx, ox + x, 0, col, 1, TILE);
    }
    px(ctx, ox, 0, PAL.outline, TILE, 2);
    px(ctx, ox, TILE - 3, '#1c0c2c', TILE, 3);
  },
  /** The Main Stage: black, a truss across the top, and two followspots that cross and part on the beat. */
  main_stage(ctx, phase, ox) {
    px(ctx, ox, 0, '#0a0612', TILE, TILE);
    px(ctx, ox, 4, '#5c6068', TILE, 1);                                            // the truss
    px(ctx, ox, 9, '#5c6068', TILE, 1);
    for (let x = 0; x < TILE; x += 4) px(ctx, ox + x + ((x / 4) % 2) * 2, 5, '#8c8ca0', 1, 4);
    for (let x = 6; x < TILE; x += 16) {
      const on = ((x - 6) / 16 + phase) % 4 === 0;
      px(ctx, ox + x, 10, PAL.outline, 4, 3);                                      // the cans
      px(ctx, ox + x + 1, 12, on ? '#ffe066' : '#3c3c58', 2, 1);
    }
    const a = (phase * 4) % TILE, b = TILE - 1 - a;
    for (let y = 13; y < 56; y++) {                                                // two beams, crossing
      const w = 1 + ((y - 13) >> 3);
      px(ctx, ox + Math.max(0, Math.min(TILE - w, a + ((y - 13) >> 1) - 10)), y, '#24386c', w, 1);
      px(ctx, ox + Math.max(0, Math.min(TILE - w, b - ((y - 13) >> 1) + 10 - w)), y, '#24386c', w, 1);
    }
    px(ctx, ox, 56, '#30303c', TILE, 1);                                           // the deck
    px(ctx, ox, 57, '#141018', TILE, 7);
    for (let x = (phase * 2) % 8; x < TILE; x += 8) px(ctx, ox + x, 60, '#3c3c58', 3, 1);
  },
  /** Phoenix's front door, from inside: a plain door, a chain, and one line of cold light under it that breathes. */
  doorway(ctx, phase, ox) {
    px(ctx, ox, 0, '#2a1a1a', TILE, TILE);                                          // the wall by the door, in the dark
    for (let x = 0; x < TILE; x += 16) { px(ctx, ox + x, 0, '#341f1c', 8, TILE); px(ctx, ox + x + 3, 0, '#48281c', 1, TILE); }
    for (let y = 6; y < TILE; y += 16) for (let x = 11; x < TILE; x += 16) px(ctx, ox + x, y + ((x >> 4) % 2) * 8, '#48281c', 2, 2);
    if (phase >= 0) px(ctx, ox, 63, '#24181c', TILE, 1);
  },
  /** The stairwell: institutional green to the shoulder, a rail, steps going down, and the cat's flyers all over it. */
  stairwell(ctx, phase, ox) {
    px(ctx, ox, 0, '#24242e', TILE, TILE);
    px(ctx, ox, 26, '#30303c', TILE, 22);
    px(ctx, ox, 25, '#505878', TILE, 1);
    for (const [x, y] of [[5, 6], [25, 3], [46, 9], [15, 31], [37, 29], [54, 34]]) {   // the flyers: a cat, seven tabs
      px(ctx, ox + x, y, '#8c8ca0', 8, 10);
      px(ctx, ox + x + 2, y + 2, '#30303c', 4, 3);
      for (let i = 0; i < 4; i++) px(ctx, ox + x + i * 2, y + 9, '#5c6068');
    }
    for (let x = 0; x < TILE; x += 8) px(ctx, ox + x, 48 + ((x >> 3) % 4) * 4, '#141018', TILE - x, 4);   // the steps
    for (let x = 0; x < TILE; x += 8) px(ctx, ox + x, 48 + ((x >> 3) % 4) * 4, '#3c3c58', 8, 1);
    px(ctx, ox + 58, 20, phase % 4 < 3 ? '#39ff8a' : '#2c8c3c', 2, 1);                // one green light. It is listening
  },
  /** Lot C: asphalt at night, painted stalls, one sodium lamp, and the generator's light breathing in the corner. */
  lot(ctx, phase, ox) {
    px(ctx, ox, 0, '#1a0a2a', TILE, 22);                                           // the sky over the lot
    const r = prng(77);
    for (let i = 0; i < 8; i++) px(ctx, ox + Math.floor(r() * TILE), Math.floor(r() * 18), i % 3 ? '#505878' : '#8ea0c8');
    px(ctx, ox, 22, '#30303c', TILE, TILE - 22);                                   // the asphalt
    for (let i = 0; i < 60; i++) px(ctx, ox + Math.floor(r() * TILE), 22 + Math.floor(r() * 42), r() < 0.5 ? '#3c3c58' : '#141018');
    for (let x = 4; x < TILE; x += 20) px(ctx, ox + x, 34, '#e8e8f0', 1, 24);     // the stall lines
    px(ctx, ox, 33, '#e8e8f0', TILE, 1);
    const flick = phase % 7 === 3;                                                 // the lamp misses a beat
    px(ctx, ox + 46, 2, '#5c6068', 2, 20);
    px(ctx, ox + 42, 2, '#5c6068', 8, 2);
    px(ctx, ox + 42, 4, flick ? '#7c4c2c' : '#f0a850', 4, 1);
    if (!flick) for (let y = 22; y < 40; y++) px(ctx, ox + 44 - ((y - 22) >> 2), y, '#48281c', 2 + ((y - 22) >> 1), 1);
    const glow = [ '#f8d820', '#f0a850', '#e88830', '#f0a850' ][phase % 4];         // the generator
    px(ctx, ox + 6, 48, PAL.outline, 12, 8);
    px(ctx, ox + 7, 49, '#a84838', 10, 6);
    px(ctx, ox + 8, 50, glow, 2, 2);
  },
  /** The Sludge Duel's sky, in six sizes: the snow falls up, and the planet in SETS below is one size closer each time. */
  ch06_sky_1(ctx, phase, ox) { roofSky(ctx, phase, ox, 1); },
  ch06_sky_2(ctx, phase, ox) { roofSky(ctx, phase, ox, 2); },
  ch06_sky_3(ctx, phase, ox) { roofSky(ctx, phase, ox, 3); },
  ch06_sky_4(ctx, phase, ox) { roofSky(ctx, phase, ox, 4); },
  ch06_sky_5(ctx, phase, ox) { roofSky(ctx, phase, ox, 5); },
  ch06_sky_6(ctx, phase, ox) { roofSky(ctx, phase, ox, 6); },
  /** The mansion's back of house: white panels, the gray SERVICE stripe at shoulder height, a gleam walking along it. */
  mansion_service(ctx, phase, ox) {
    px(ctx, ox, 0, '#e8e8f0', TILE, TILE);
    for (let x = 0; x < TILE; x += 16) px(ctx, ox + x, 0, '#c8c8d4', 1, 44);        // panel seams
    px(ctx, ox, 26, '#8c8ca0', TILE, 6);                                          // the stripe
    for (let i = 0; i < 7; i++) px(ctx, ox + 6 + i * 4, 28, '#e8e8f0', 2, 2);      // SERVICE, small
    const g = (phase * 8) % TILE;
    px(ctx, ox + g, 26, '#b8b8cc', 6, 6);                                          // the gleam
    px(ctx, ox, 44, '#b8b8cc', TILE, 1);
    px(ctx, ox, 45, '#d8d8e0', TILE, 19);                                          // the floor
    for (let x = 0; x < TILE; x += 8) px(ctx, ox + x + ((phase >> 1) % 2) * 4, 52, '#f4f4f4', 3, 1); // the shine on it
    px(ctx, ox, 58, '#141018', TILE, 1);                                           // somebody's oil line
  },
  /** The gala: blinding white, glass, and one green. Stars behind the glass; the drink glows. */
  gala(ctx, phase, ox) {
    px(ctx, ox, 0, '#f4f4f4', TILE, TILE);
    const r = prng(57);
    for (let pane = 0; pane < 2; pane++) {
      const x0 = ox + pane * 32 + 3;
      px(ctx, x0, 6, '#c8c8d4', 26, 36);
      px(ctx, x0 + 1, 7, '#1a0a2a', 24, 34);                                       // space, through the glass
      for (let i = 0; i < 6; i++) {
        const sx = Math.floor(r() * 22), sy = Math.floor(r() * 32);
        px(ctx, x0 + 2 + sx, 8 + sy, (i + phase) % 4 === 0 ? '#f4f4f4' : '#8ea0c8');
      }
      px(ctx, x0 + 1, 7, '#e8e8f0', 2, 34);                                        // the glare on the glass
    }
    px(ctx, ox, 46, '#d8d8e0', TILE, 1);
    px(ctx, ox, 47, '#e8e8f0', TILE, 17);
    const glow = phase % 4 < 2 ? '#39ff8a' : '#2c8c3c';
    px(ctx, ox + 44, 50, '#8c8ca0', 4, 8);                                         // a glass, and in it
    px(ctx, ox + 45, 51, glow, 2, 5);                                              // the one green
  },
  /** The dining hall: the reinforced dome over everything. A glass lattice on the stars; the stars drift. */
  dining_hall(ctx, phase, ox) {
    px(ctx, ox, 0, '#0a0612', TILE, TILE);
    const r = prng(63);
    for (let i = 0; i < 22; i++) {
      const sx = (Math.floor(r() * TILE) + phase) % TILE, sy = Math.floor(r() * TILE);
      px(ctx, ox + sx, sy, i % 5 === 0 ? '#f4f4f4' : (i % 2 ? '#505878' : '#8ea0c8'));
    }
    for (let i = 0; i < TILE; i++) {
      px(ctx, ox + i, (i * 3 >> 1) % 32, '#3c3c58');                              // the lattice, one way
      px(ctx, ox + i, 31 - ((i * 3 >> 1) % 32), '#3c3c58');                       // and the other
      px(ctx, ox + i, 32 + ((i * 3 >> 1) % 32), '#3c3c58');
      px(ctx, ox + i, 63 - ((i * 3 >> 1) % 32), '#3c3c58');
    }
    px(ctx, ox, 0, '#8ea0c8', TILE, 1);
  },
  /** The dome at a third of its SHIELD gone: one crack runs across the lattice, and it catches the light. */
  dining_hall_crack1(ctx, phase, ox) {
    PATTERNS.dining_hall(ctx, phase, ox);
    domeCrack(ctx, ox, phase, 1);
  },
  /** Two thirds gone: the first long crack, and a second one off it. */
  dining_hall_crack2(ctx, phase, ox) {
    PATTERNS.dining_hall(ctx, phase, ox);
    domeCrack(ctx, ox, phase, 2);
  },
};

/** A crack in the dome's glass: a jagged white line across the tile (and a second from it at `n` 2). It glints. */
function domeCrack(ctx, ox, phase, n) {
  const glint = phase % 4 === 0 ? '#f4f4f4' : '#c8d8f0';
  let y = 18;
  for (let x = 0; x < TILE; x++) {
    if (x % 5 === 0) y += (x % 10 === 0 ? 2 : -1);
    px(ctx, ox + x, y, x % 3 === 0 ? glint : '#8ea0c8');
  }
  if (n < 2) return;
  let x2 = 30;
  for (let yy = 19; yy < 52; yy++) {
    if (yy % 4 === 0) x2 += (yy % 8 === 0 ? 2 : -1);
    px(ctx, ox + x2, yy, yy % 3 === 0 ? glint : '#8ea0c8');
    if (yy % 9 === 0) px(ctx, ox + x2 + 1, yy, '#f4f4f4');
  }
}

const ALIASES = { room4: 'sticker_wall', palmers: 'palmers_neon', citysound: 'sticker_wall', street_snow: 'street', apartment: 'apartment_posters', coffee_shop: 'corkboard', extreme_noise: 'record_bins', default: 'street' };
const FPS = { zerkel: 6, street: 8, alley: 8, apartment_posters: 8, sticker_wall: 10, palmers_neon: 8, black_hole: 12, rupture: 15, vanguard_grid: 8, palmers_roof_peel: 10, train: 8, trench: 6, barn: 8, barn_breach: 10, space: 6, armory: 6, cedar: 6, lake_street: 8, corkboard: 4, record_bins: 6, pines: 6, rooftops: 6, library: 4, stacks: 6, young_adult: 4, mansion_service: 6, strip: 4, grounds: 6, backstage: 4, side_stage: 6, doorway: 4, stairwell: 2, boulevard: 4, concourse: 6, house_basement: 4, undermall: 4, tower_lobby: 4, tower_floor: 4, tower_office: 2, vfw: 4, ch06_sky_1: 6, ch06_sky_2: 6, ch06_sky_3: 6, ch06_sky_4: 8, ch06_sky_5: 8, ch06_sky_6: 10, main_stage: 8, lot: 6, gala: 4, dining_hall: 4, dining_hall_crack1: 4, dining_hall_crack2: 4 };

export const BACKGROUND_IDS = Object.keys(PATTERNS);
export const BACKGROUND_ALIASES = ALIASES;

/** The planet, by its size: fields, lakes and section lines, lit from the top left. At six it is the sky. */
const PLANET_R = [0, 15, 27, 43, 64, 92, 210];
function paintPlanet(ctx, size) {
  const R = PLANET_R[size], cx = size === 6 ? 128 : 176 - size * 6, cy = size === 6 ? 130 : 52 + size * 4;
  const field = ['#3c8c40', '#3c8c40', '#1c8c48', '#3c8c40', '#c89060', '#1c8c48', '#3c8c40', '#3c8c40', '#1c8c48', '#3c8c40', '#3c5c9c'];
  for (let y = Math.max(0, cy - R); y < Math.min(H, cy + R); y++) for (let x = Math.max(0, cx - R); x < Math.min(W, cx + R); x++) {
    const dx = (x + 0.5 - cx) / R, dy = (y + 0.5 - cy) / R, q = dx * dx + dy * dy;
    if (q > 1) continue;
    const k = 1 / (0.45 + Math.sqrt(1 - q)), n = size === 6 ? 14 : 9;
    const u = dx * k * n + 40, v = dy * k * n + 40, a = Math.floor(u), b = Math.floor(v);
    let c = field[(a * 73 + b * 151 + a * b * 7) % 11];
    const road = Math.min(0.3, 8 / R);
    if (size > 1 && ((u - a < road && a % 2 === 0) || (v - b < road && b % 2 === 0))) c = '#f0dcb0';
    const lit = -dx * 0.6 - dy * 0.7;
    if (lit < -0.45) c = c === '#f0dcb0' ? '#c89060' : c === '#3c5c9c' ? '#24386c' : '#1c5c3c';
    if (lit < -0.72) c = '#142050';
    if (q > 1 - 3 / R) c = lit > 0.3 ? '#40e0f0' : lit > -0.3 ? '#3c5c9c' : '#24386c';
    px(ctx, x, y, c);
  }
  if (size >= 4) {                                                             // a barn. You can see it now
    const s = size - 3, bx = size === 6 ? 196 : cx + 26, by = size === 6 ? 96 : cy + 8;
    px(ctx, bx, by, '#141018', 4 * s + 2, 3 * s + 2); px(ctx, bx + 1, by + 1, '#d83030', 4 * s, 3 * s); px(ctx, bx, by - s, '#f8f8f8', 4 * s + 2, s);
    px(ctx, bx + 1 + s, by + 1 + s, '#f8f8f8', 2 * s, 2 * s);
  }
}

/** Paint one phase of a background into a 2D context at x `ox` (the 64x64 tile; for previews and tests). */
export function paintBackground(ctx, id, phase = 0, ox = 0) {
  const r = ALIASES[id] || id;
  (PATTERNS[r] || PATTERNS.street)(ctx, phase, ox);
}

/** Texture key for a background id (baked on first use). */
export function ensureBackgroundTexture(scene, id) {
  const key = `bg_${id}`;
  if (scene.textures.exists(key)) return key;
  const painter = PATTERNS[id] || PATTERNS.street;
  const tex = scene.textures.createCanvas(key, TILE * PHASES, TILE);
  if (!tex) return null;
  const ctx = tex.context;
  for (let p = 0; p < PHASES; p++) painter(ctx, p, p * TILE);
  tex.refresh();
  for (let p = 0; p < PHASES; p++) tex.add(`p${p}`, 0, p * TILE, 0, TILE, TILE);
  return key;
}

/**
 * A set piece: one painted thing that stands in front of a background's tile and does not repeat. `x`, `y` are its
 * place on the screen. It is gone at Punk 4, with the room.
 */
const SETS = {
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`ch06_sky_${n}`, { x: 0, y: 0, w: 256, h: H, paint: (ctx) => paintPlanet(ctx, n) }])),
  /** The front door, open, and the hall behind it with its one tube light. */
  doorway: {
    x: 84, y: 22, w: 88, h: 126,
    paint(ctx) {
      px(ctx, 0, 0, PAL.outline, 88, 126);                                    // the frame
      px(ctx, 1, 1, '#7c4c2c', 86, 125);
      px(ctx, 3, 3, '#48281c', 82, 123);
      px(ctx, 6, 6, PAL.outline, 76, 120);
      px(ctx, 7, 7, '#30303c', 74, 92);                                       // the hall: its far wall
      px(ctx, 7, 62, '#24242e', 74, 37);
      px(ctx, 7, 61, '#505878', 74, 1);
      px(ctx, 24, 9, '#c8d8f0', 40, 3);                                       // the tube, and what it lights
      px(ctx, 20, 12, '#3c3c58', 48, 4);
      px(ctx, 28, 16, '#363648', 32, 6);
      px(ctx, 7, 99, '#141018', 74, 27);                                      // the floor
      for (let y = 101; y < 126; y += 6) px(ctx, 7, y, '#1a1a2a', 74, 1);
      px(ctx, 7, 7, '#d8d8e0', 13, 119);                                      // the door, open, on its edge
      px(ctx, 19, 7, '#8c8ca0', 1, 119);
      px(ctx, 10, 14, '#b8b8cc', 6, 42);
      px(ctx, 10, 66, '#b8b8cc', 6, 48);
      px(ctx, 16, 60, '#5c6068', 3, 4);                                       // the knob
      for (let i = 0; i < 9; i++) px(ctx, 20 + (i % 2), 40 + i * 2, '#8c8ca0'); // the chain, hanging
    },
  },
};

/**
 * How far a background is dimmed, for a pattern bright or busy enough to hide who stands on it (0 is as painted).
 * The shade goes with the pattern: at Punk 4 the room is gone and so is it.
 */
const SHADE = { trench: 0.4, barn: 0.2, barn_breach: 0.2, young_adult: 0.55 };

export default class BattleBackground {
  /**
   * @param {Phaser.Scene} scene
   * @param {string} id background id (see PATTERNS; unknown ids fall back to street)
   * @param {{depth?: number}} [opts]
   */
  constructor(scene, id = 'street', { depth = 0 } = {}) {
    this.scene = scene;
    this.depth = depth;
    this.toon = 0;
    this.phase = 0;
    this.acc = 0;
    this.time = 0;
    this.scrollX = 0;
    this.scrollY = 0;
    this.sprite = null;
    this.strips = null;
    this.set = null;
    this.shade = null;
    this.warp = 0;
    this.setId(id);
  }

  resolve(id) {
    const r = ALIASES[id] || id;
    return PATTERNS[r] ? r : 'street';
  }

  setId(id) {
    this.id = this.resolve(id);
    this.key = ensureBackgroundTexture(this.scene, this.effectiveId());
    this.rebuild();
  }

  /** Punk 4 is the rupture: `black_hole` (concentric purples cycling inward) whatever the fight's id. */
  effectiveId() {
    if (this.toon >= 4 && this.id !== 'palmers_roof_peel' && !this.id.startsWith('ch06_sky')) return 'black_hole';
    return this.id;
  }

  rebuild() {
    this.destroyObjects();
    if (!this.key) return;
    const useStrips = this.toon === 3;
    if (useStrips) {
      this.strips = [];
      for (let i = 0; i < H / STRIP_H; i++) {
        const s = this.scene.add.tileSprite(0, i * STRIP_H, W, STRIP_H, this.key, 'p0').setOrigin(0, 0).setDepth(this.depth);
        s.tilePositionY = i * STRIP_H;
        this.strips.push(s);
      }
    } else {
      this.sprite = this.scene.add.tileSprite(0, 0, W, H, this.key, 'p0').setOrigin(0, 0).setDepth(this.depth);
    }
    const dim = SHADE[this.effectiveId()];
    if (dim) this.shade = this.scene.add.rectangle(0, 0, W, H, 0x141018, dim).setOrigin(0, 0).setDepth(this.depth);
    const set = SETS[this.effectiveId()];
    if (set) {
      const key = `bgset_${this.effectiveId()}`;
      if (!this.scene.textures.exists(key)) {
        const tex = this.scene.textures.createCanvas(key, set.w, set.h);
        set.paint(tex.context);
        tex.refresh();
      }
      // Added after the tile at the same depth, so it stands in front of it and behind everything else.
      this.set = this.scene.add.image(set.x, set.y, key).setOrigin(0, 0).setDepth(this.depth);
    }
    this.applyPhase();
  }

  destroyObjects() {
    if (this.set) { this.set.destroy(); this.set = null; }
    if (this.shade) { this.shade.destroy(); this.shade = null; }
    if (this.sprite) { this.sprite.destroy(); this.sprite = null; }
    if (this.strips) { for (const s of this.strips) s.destroy(); this.strips = null; }
  }

  /** 0–1 static, 2 scrolling, 3 sine-warped strips, 4 palette-cycled rupture. */
  setToonLevel(level) {
    const l = Math.max(0, Math.min(4, level | 0));
    if (l === this.toon) return;
    const before = this.effectiveId();
    const beforeStrips = this.toon === 3;
    this.toon = l;
    const after = this.effectiveId();
    if (after !== before) this.key = ensureBackgroundTexture(this.scene, after);
    if (after !== before || beforeStrips !== (l === 3)) this.rebuild();
  }

  objects() {
    return this.sprite ? [this.sprite] : (this.strips || []);
  }

  applyPhase() {
    const frame = `p${this.phase % PHASES}`;
    for (const o of this.objects()) {
      if (o.frame.name !== frame) o.setFrame(frame);
      o.tilePositionX = Math.round(this.scrollX) + (this.strips ? Math.round(this.warp * Math.sin(this.time / 130 + o.y / 16)) : 0);
      o.tilePositionY = Math.round(this.scrollY) + (this.strips ? o.y : 0);
    }
  }

  /** @param {number} delta ms since the last frame */
  update(delta) {
    this.time += delta;
    const fps = FPS[this.effectiveId()] || 8;
    this.acc += delta;
    const step = 1000 / fps;
    let changed = false;
    while (this.acc >= step) { this.acc -= step; this.phase = (this.phase + 1) % PHASES; changed = true; }
    if (this.toon >= 2) {
      // whole pixels: 1 px per frame at 60 fps, accumulated in ms
      this.scrollX += delta / 16.67;
      this.scrollY += this.toon >= 4 ? 0 : delta / 33.3;
      changed = true;
    }
    if (this.strips) { this.warp = 3; changed = true; }
    if (changed) this.applyPhase();
  }

  destroy() {
    this.destroyObjects();
  }
}
