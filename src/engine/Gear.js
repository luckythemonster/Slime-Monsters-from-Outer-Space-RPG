// Gear layers: what a party member has equipped is drawn on their sprite (docs/ARCHITECTURE.md section 3.1).
//
// A layer is a sprite sheet named `<sheet>__<equipment id>` with the same frames as `<sheet>` and nothing in
// it but the item (`lucky__slime_sunglasses`, `phoenix_battle__beatup_bass`). The manifest marks it
// `layerOf`. A color variant (`lucky_rage`, manifest `of: lucky`) wears the layers of the sheet it recolors.
// The first time a look is needed the sheet and its layers are drawn into one canvas texture, keyed
// `<sheet>+<item>+<item>`, with the sheet's animations registered again under that key. Art with no layer for
// an item is left alone, so a sheet nobody drew gear for (the jar, lucky_fall) never changes.

/** Bottom to top: clothes, then the board on the floor, then what is held, then what is stuck on it. */
const DRAW_ORDER = ['wear', 'rig', 'instrument', 'sticker'];

/** The sheet whose gear this one wears: the one it recolors (`of`), the one it is drawn over frame for frame (`wears`), or itself. */
export function gearRoot(manifest, sheet) {
  const entry = manifest && manifest[sheet];
  return (entry && (entry.wears || entry.of)) || sheet;
}

/** The same piece a mark up (`hubcap_guitar_ii`) is drawn as the first one until somebody draws it its own. */
export const firstMark = (id) => String(id).replace(/_(ii|iii|iv)$/, '');

/**
 * The layer sheets for an equip map on a sheet, in draw order.
 * @param {object} manifest assets/generated/manifest.json
 * @param {string} sheet a sprite sheet key (`lucky`, `lucky_rage`, `phoenix_battle`)
 * @param {Record<string, string|null>} equip { instrument, rig, wear, sticker }
 * @returns {string[]}
 */
export function gearLayers(manifest, sheet, equip) {
  if (!manifest || !equip || !manifest[sheet]) return [];
  const root = gearRoot(manifest, sheet);
  const out = [];
  for (const slot of DRAW_ORDER) {
    const own = equip[slot] ? `${root}__${equip[slot]}` : null;
    const key = own && !manifest[own] ? `${root}__${firstMark(equip[slot])}` : own;
    if (key && manifest[key] && manifest[key].layerOf === root) out.push(key);
  }
  return out;
}

/** One string per party: who is in it, in order, and what each has on. Changes when a look might. */
export function gearSignature(party) {
  return ((party && party.members) || []).map((m) => `${m.id}:${DRAW_ORDER.map((s) => (m.equip && m.equip[s]) || '').join(',')}`).join('|');
}

/**
 * The texture key for a sheet with an equip map drawn on it. Returns `sheet` itself when nothing equipped
 * has a layer. Builds the texture and its animations on first use; they are shared by every scene.
 * @param {Phaser.Scene} scene
 * @param {object} manifest
 * @param {string} sheet
 * @param {Record<string, string|null>} equip
 * @returns {string}
 */
export function dressedSheet(scene, manifest, sheet, equip) {
  if (!sheet || !scene.textures.exists(sheet)) return sheet;
  const layers = gearLayers(manifest, sheet, equip).filter((k) => scene.textures.exists(k));
  if (!layers.length) return sheet;
  const key = `${sheet}+${layers.map((l) => l.slice(l.indexOf('__') + 2)).join('+')}`;
  if (scene.textures.exists(key)) return key;

  const entry = manifest[sheet];
  const src = scene.textures.get(sheet).getSourceImage();
  const tex = scene.textures.createCanvas(key, src.width, src.height);
  if (!tex) return sheet;
  tex.draw(0, 0, src, false);
  for (const l of layers) tex.draw(0, 0, scene.textures.get(l).getSourceImage(), false);
  tex.refresh();
  const fw = entry.frameWidth, fh = entry.frameHeight;
  const count = typeof entry.frames === 'number' ? entry.frames : Math.floor(src.width / fw);
  for (let i = 0; i < count; i++) tex.add(i, 0, i * fw, 0, fw, fh);

  for (const a of entry.anims || []) {
    const short = a.key.startsWith(`${sheet}_`) ? a.key.slice(sheet.length + 1) : a.key;
    const animKey = `${key}_${short}`;
    if (scene.anims.exists(animKey)) continue;
    const frames = Array.isArray(a.frames) ? a.frames : String(a.frames || '0').trim().split(/\s+/).map(Number);
    scene.anims.create({
      key: animKey,
      frames: scene.anims.generateFrameNumbers(key, { frames }),
      frameRate: a.fps || 8,
      repeat: a.repeat !== undefined ? a.repeat : (/^(walk|idle)_/.test(short) ? -1 : 0),
    });
  }
  return key;
}
