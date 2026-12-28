#!/usr/bin/env node
// Gear test: what a party member has equipped is drawn on their sprite (src/engine/Gear.js), in a real browser.
//   1. Lucky alone in the pod bay: the map sprite is the plain sheet. Sunglasses go on through the real menu
//      (Esc → Equip → Lucky → WEAR → the piece) and the sprite changes when the menu closes.
//   2. The dressed sprite walks, melts and swaps to a mood color with the sunglasses still on, and `player.sheet`
//      still names the sheet the scripts asked for.
//   3. Phoenix follows in what Phoenix has on. The Denim Vest moves from one to the other and both sprites follow.
//   4. In battle the sunglasses, the jacket and the Thrift Telecaster are on Lucky, Phoenix has no bass with the
//      Trash Bag and has one with the Beat-Up Bass, and a mood sheet keeps the gear.
//   5. Characters nobody drew gear for (Brian) do not change.
//   6. The gala turtleneck: black knit and AR glasses on Lucky (three lenses), Phoenix and Diego, on the map and in
//      battle. Diego's are the first gear layers on his sheets.
// Builds with Vite unless EXPLORE_KEEP_DIST=1. Prints one JSON line and exits non-zero on failure.
//
//   node tests/gear.mjs

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const SHOTS = path.join(ROOT, 'tests', 'screenshots');
const READY_TIMEOUT_MS = 30_000;
const STEP_TIMEOUT_MS = 10_000;
const VIEWPORT = { width: 1024, height: 896 };
const LAUNCH_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png',
  '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};

const log = (m) => process.stderr.write(`[gear] ${m}\n`);

// ---- build / serve / browser (same recipe as tests/smoke.mjs) --------------------------------

function build() {
  const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  if (!existsSync(viteBin)) throw new Error(`vite not installed at ${viteBin}`);
  log('running vite build');
  const r = spawnSync(process.execPath, [viteBin, 'build'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (r.stdout) process.stderr.write(r.stdout);
  if (r.stderr) process.stderr.write(r.stderr);
  if (r.status !== 0) throw new Error(`vite build exited with ${r.status}`);
}

function serveStatic(dir) {
  return new Promise((resolve, reject) => {
    const server = createServer(async (req, res) => {
      try {
        let p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
        if (p.endsWith('/')) p += 'index.html';
        const fp = path.normalize(path.join(dir, p));
        if (fp !== dir && !fp.startsWith(dir + path.sep)) { res.writeHead(403); res.end(); return; }
        const body = await readFile(fp);
        res.writeHead(200, { 'Content-Type': MIME[path.extname(fp).toLowerCase()] ?? 'application/octet-stream', 'Content-Length': body.length, 'Cache-Control': 'no-store' });
        res.end(body);
      } catch (err) {
        res.writeHead(err && (err.code === 'ENOENT' || err.code === 'EISDIR') ? 404 : 500);
        res.end();
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

function loadPlaywright() {
  const candidates = [process.env.PLAYWRIGHT_MODULE, '/opt/node-tools/node_modules/playwright', 'playwright'].filter(Boolean);
  const g = spawnSync('npm', ['root', '-g'], { encoding: 'utf8' });
  if (g.status === 0) candidates.push(path.join(g.stdout.trim(), 'playwright'));
  for (const c of candidates) {
    try { const pw = require(c); if (pw && pw.chromium) return pw; } catch (err) { if (err && err.code !== 'MODULE_NOT_FOUND') throw err; }
  }
  throw new Error(`playwright not found (tried ${candidates.join(', ')})`);
}

function findChrome() {
  if (process.env.SMOKE_CHROME) return process.env.SMOKE_CHROME;
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  if (!existsSync(base)) return null;
  const revs = readdirSync(base).filter((n) => /^chromium-\d+$/.test(n)).sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
  for (const d of revs) { const c = path.join(base, d, 'chrome-linux', 'chrome'); if (existsSync(c)) return c; }
  return null;
}

async function launch(chromium) {
  const attempts = [{ headless: true, args: LAUNCH_ARGS }];
  const explicit = findChrome();
  if (explicit) attempts.push({ headless: true, args: LAUNCH_ARGS, executablePath: explicit });
  const failures = [];
  for (const o of attempts) {
    try { return await chromium.launch(o); } catch (err) { failures.push(`${o.executablePath ?? 'default'}: ${String(err.message).split('\n')[0]}`); }
  }
  throw new Error(`could not launch chromium:\n  ${failures.join('\n  ')}`);
}

// ---- the test ------------------------------------------------------------------------------------

async function main() {
  const startedAt = Date.now();
  const errors = [];
  const checks = [];
  const screenshots = [];
  const report = { ok: false, checks, screenshots, errors };
  const check = (name, ok, detail) => {
    checks.push({ name, ok: !!ok, ...(detail !== undefined ? { detail } : {}) });
    if (!ok) errors.push(`check failed: ${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`);
  };

  if (process.env.EXPLORE_KEEP_DIST === '1' && existsSync(path.join(DIST, 'index.html'))) log('EXPLORE_KEEP_DIST=1, reusing dist/');
  else build();

  const pw = loadPlaywright();
  const { server, port } = await serveStatic(DIST);
  const url = `http://127.0.0.1:${port}/?fast=1`;
  let browser = null;
  mkdirSync(SHOTS, { recursive: true });

  try {
    browser = await launch(pw.chromium);
    const page = await (await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 })).newPage();
    page.on('console', (msg) => { if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`); });
    page.on('pageerror', (err) => errors.push(`pageerror: ${err && err.message ? err.message : String(err)}`));
    page.on('requestfailed', (req) => errors.push(`requestfailed: ${req.url()} (${req.failure()?.errorText ?? '?'})`));
    page.on('response', (res) => { if (res.status() >= 400) errors.push(`http ${res.status()}: ${res.url()}`); });

    const ev = (fn, arg) => page.evaluate(fn, arg);
    const shot = async (name) => { const p = path.join(SHOTS, `${name}.png`); await page.screenshot({ path: p }); screenshots.push(path.relative(ROOT, p)); };
    const waitFn = (fn, arg, timeout = STEP_TIMEOUT_MS) => page.waitForFunction(fn, arg, { timeout, polling: 50 });
    const press = (a) => ev((k) => window.__slime.press(k), a);
    // What an entity is drawn with: the script-facing sheet, the texture, the animation, and one pixel of a frame.
    const look = (id, px) => ev(({ id, px }) => {
      const ex = window.__slime.explore();
      const e = id === 'player' ? ex.player : (ex.entities.get(id) || ex.follower(id));
      if (!e) return null;
      const out = { sheet: e.sheet, tex: e.texture.key, anim: e.anims.currentAnim ? e.anims.currentAnim.key : null, frame: e.frame.name, visible: e.visible };
      if (px) {
        const src = e.texture.getSourceImage();
        const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
        const g = c.getContext('2d'); g.drawImage(src, 0, 0);
        out.px = [...g.getImageData(px[0] * e.frame.width + px[1], px[2], 1, 1).data];
      }
      return out;
    }, { id, px });
    const menuTop = () => ev(() => { const t = window.__slime.services.ui.debugState().top; return t ? { type: t.type, state: t.state, selected: t.selected, items: t.items } : null; });
    const waitMenu = (n) => waitFn((n) => { const t = window.__slime.services.ui.debugState().top; return !!t && t.type === 'menu' && t.state === 'open' && t.items === n; }, n);
    const CYAN = [64, 224, 240, 255];     // the lens glint
    const WHITE = [248, 248, 248, 255];   // the white of an eye
    const EYES = [4, 7, 10];              // Lucky has three: the x of each on the map sheet, on row 6 of frame 0
    const same = (a, b) => Array.isArray(a) && a.length === b.length && a.every((v, i) => v === b[i]);

    await page.goto(url, { waitUntil: 'load', timeout: READY_TIMEOUT_MS });
    await waitFn(() => window.__slime && window.__slime.isReady, null, READY_TIMEOUT_MS);
    await ev(() => { window.__slime.textInstant(true); window.__slime.autoAdvance(true); });
    await ev(() => window.__slime.newGame());
    await waitFn(() => window.__slime.scene() === 'Explore' && window.__slime.idle(), null, 20_000);
    // The opening leaves Lucky curled up in the pod (lucky_ball) until the player moves. Stand them up.
    await ev(() => window.__slime.explore().player.setSheet('lucky'));

    // ---- 1. the plain sheet, then the sunglasses through the real menu ---------------------------------
    let p = await look('player', [0, 4, 6]);
    check('Lucky starts on the plain sheet (the Beat-Up Guitar is not drawn on the map)', p.sheet === 'lucky' && p.tex === 'lucky', p);
    check('no lens on the plain sheet', !same(p.px, CYAN), p.px);
    let eyes = [];
    for (const x of EYES) eyes.push((await look('player', [0, x, 6])).px);
    check('Lucky has three eyes on the plain sheet', eyes.every((c) => same(c, WHITE)), eyes);

    await ev(() => window.__slime.give('slime_sunglasses', 1));
    await page.waitForTimeout(100);
    p = await look('player');
    check('sunglasses in the bag change nothing', p.tex === 'lucky', p);

    await ev(() => window.__slime.autoAdvance(false));        // the UI would otherwise pick every menu entry itself
    await press('menu');
    // The pause menu: walk the cursor to Equip by its label (the page list grows with the game).
    await waitFn(() => { const t = window.__slime.services.ui.debugState().top; return !!t && t.type === 'menu' && t.state === 'open' && (t.labels || []).includes('Equip'); });
    const equipRow = await ev(() => window.__slime.services.ui.debugState().top.labels.indexOf('Equip'));
    for (let i = 0; i < equipRow; i++) await press('down');
    await press('confirm');
    await waitMenu(2);                                        // the band, and OPTIMIZE
    await press('confirm');                                   // Lucky
    await waitMenu(5);                                        // four slots, and OPTIMIZE
    await press('down'); await press('down');                 // INSTRUMENT, RIG, WEAR
    await press('confirm');
    await waitMenu(1);
    const bag = await menuTop();
    await press('confirm');                                   // the only piece that fits
    await waitFn(() => window.__slime.services.state.party.get('lucky').equip.wear === 'slime_sunglasses').catch(() => {});
    const worn = await ev(() => window.__slime.services.state.party.get('lucky').equip);
    check('the menu put the sunglasses on Lucky', worn.wear === 'slime_sunglasses', { worn, bag });
    for (let i = 0; i < 6; i++) { if ((await ev(() => window.__slime.scene())) === 'Explore' && (await ev(() => window.__slime.idle()))) break; await press('cancel'); await page.waitForTimeout(120); }
    await waitFn(() => window.__slime.idle());
    await ev(() => window.__slime.autoAdvance(true));
    await waitFn(() => window.__slime.explore().player.texture.key !== 'lucky').catch(() => {});
    p = await look('player', [0, 4, 6]);
    check('back on the map Lucky is drawn in the sunglasses', p.tex === 'lucky+slime_sunglasses', p);
    check('the sheet scripts see is still lucky', p.sheet === 'lucky', p);
    check('the lens glint is where the eye was', same(p.px, CYAN), p.px);
    eyes = [];
    for (const x of EYES) eyes.push((await look('player', [0, x, 6])).px);
    check('three lenses, a glint over each eye', eyes.every((c) => same(c, CYAN)), eyes);
    check('the idle animation belongs to the dressed sheet', p.anim === 'lucky+slime_sunglasses_idle_down' || p.anim === 'lucky+slime_sunglasses_idle_up', p);
    await shot('gear_map_sunglasses');

    // ---- 2. walking, a one-shot animation and a mood sheet keep the gear ------------------------------
    await ev(() => window.__slime.warp('pod_bay', 7, 9, 'down'));
    await waitFn(() => window.__slime.idle());
    await ev(() => { window.__gearAnims = new Set(); window.__slime.explore().player.on('animationstart', (a) => window.__gearAnims.add(a.key)); });
    await press('left'); await press('right');
    const walked = await ev(() => [...window.__gearAnims]);
    check('walking plays the dressed sheet\'s walk animations', walked.some((k) => /^lucky\+slime_sunglasses_walk_/.test(k)) && !walked.some((k) => /^lucky_/.test(k)), walked);

    await ev(() => window.__slime.explore().player.playAnim('lucky_melt'));
    p = await look('player');
    check('a script\'s `lucky_melt` plays with the sunglasses on', p.anim === 'lucky+slime_sunglasses_melt' && p.tex === 'lucky+slime_sunglasses', p);
    await shot('gear_map_puddle');

    await ev(() => window.__slime.explore().player.setSheet('lucky_rage'));
    p = await look('player', [0, 4, 6]);
    check('the rage sheet wears them too', p.sheet === 'lucky_rage' && p.tex === 'lucky_rage+slime_sunglasses' && same(p.px, CYAN), p);
    const ragePink = await look('player', [0, 7, 11]);
    check('and it is still the rage color underneath', same(ragePink.px, [255, 26, 160, 255]), ragePink.px);
    await ev(() => window.__slime.explore().player.playAnim('lucky_channel', { wait: false }));
    p = await look('player');
    check('a base-sheet animation on a mood sheet keeps the gear', p.anim === 'lucky+slime_sunglasses_channel', p);
    await ev(() => window.__slime.explore().player.setSheet('lucky_ball'));
    p = await look('player');
    check('a sheet with no gear drawn for it is left alone', p.sheet === 'lucky_ball' && p.tex === 'lucky_ball', p);
    await ev(() => window.__slime.explore().player.setSheet('lucky'));

    // ---- 3. Phoenix follows in what Phoenix has on -----------------------------------------------------
    await ev(() => { const s = window.__slime; s.addParty('phoenix'); s.give('denim_vest', 1); s.give('price_tag_jacket', 1); s.give('beatup_bass', 1); s.give('thrift_telecaster', 1); s.give('fried_pedalboard', 1); });
    await waitFn(() => !!window.__slime.explore().follower('phoenix'));
    let f = await look('phoenix');
    check('Phoenix in the Hoodie with the Trash Bag is the plain sheet', f.sheet === 'phoenix' && f.tex === 'phoenix', f);
    await ev(() => window.__slime.services.state.party.equip('phoenix', 'denim_vest'));
    await waitFn(() => window.__slime.explore().follower('phoenix').texture.key !== 'phoenix').catch(() => {});
    f = await look('phoenix', [0, 5, 16]);
    check('the Denim Vest shows on the follower', f.tex === 'phoenix+denim_vest' && same(f.px, [60, 92, 156, 255]), f);
    p = await look('player');
    check('and Lucky did not change', p.tex === 'lucky+slime_sunglasses', p);
    await ev(() => { const party = window.__slime.services.state.party; party.equip('phoenix', 'hoodie'); party.equip('lucky', 'price_tag_jacket'); });
    await page.waitForTimeout(150);
    f = await look('phoenix'); p = await look('player', [0, 2, 14]);
    check('the Hoodie back on is the plain sheet again', f.tex === 'phoenix', f);
    check('the jacket replaced the sunglasses in WEAR, on the sprite too', p.tex === 'lucky+price_tag_jacket' && same(p.px, [48, 48, 60, 255]), p);
    await ev(() => window.__slime.services.state.party.equip('lucky', 'slime_sunglasses'));
    await page.waitForTimeout(150);
    await shot('gear_map_party');

    // Brian has no gear art: the same call returns the sheet untouched.
    await ev(() => { const s = window.__slime; s.addParty('brian'); s.services.state.party.equip('brian', 'denim_vest'); });
    await waitFn(() => !!window.__slime.explore().follower('brian'));
    await page.waitForTimeout(100);
    f = await look('brian');
    check('Brian is drawn as he always was, vest or no vest', f.sheet === 'brian' && f.tex === 'brian', f);
    await ev(() => { window.__slime.services.state.party.equip('phoenix', 'hoodie'); window.__slime.removeParty('brian'); });

    // ---- 3b. the gala turtleneck: black knit and AR glasses on Lucky, Phoenix and Diego ----------------
    // Diego's first gear layer. Lucky's glasses have a lens for each of the three eyes.
    const KNIT = [28, 12, 44, 255];
    await ev(() => {
      const s = window.__slime; s.addParty('diego'); s.give('black_turtleneck', 3);
      const party = s.services.state.party; for (const id of ['lucky', 'phoenix', 'diego']) party.equip(id, 'black_turtleneck');
    });
    await waitFn(() => { const ex = window.__slime.explore(); const d = ex.follower('diego'); return !!d && d.texture.key === 'diego+black_turtleneck' && ex.player.texture.key === 'lucky+black_turtleneck'; }).catch(() => {});
    p = await look('player', [0, 13, 15]);
    check('Lucky in the turtleneck: black knit on the map', p.tex === 'lucky+black_turtleneck' && same(p.px, KNIT), p);
    const arLenses = [];
    for (const x of [5, 8, 11]) arLenses.push((await look('player', [0, x, 6])).px);
    check('the AR glasses have three lenses, one for each eye', arLenses.every((c) => same(c, CYAN)), arLenses);
    f = await look('phoenix', [0, 7, 7]);
    check('Phoenix in the turtleneck, a lens on the AR glasses', f.tex === 'phoenix+black_turtleneck' && same(f.px, CYAN), f);
    let dg = await look('diego', [0, 4, 6]);
    check('Diego in the turtleneck: the first gear drawn on him', dg.tex === 'diego+black_turtleneck' && same(dg.px, CYAN), dg);
    dg = await look('diego', [0, 4, 15]);
    check('and the knit is on him', same(dg.px, KNIT), dg.px);
    await shot('gear_map_turtleneck');
    // Back to what they wore. Diego stays in the band for the battle.
    await ev(() => { const party = window.__slime.services.state.party; party.equip('lucky', 'slime_sunglasses'); party.equip('phoenix', 'hoodie'); party.get('diego').equip.wear = null; });
    await waitFn(() => window.__slime.explore().follower('diego').texture.key === 'diego').catch(() => {});
    dg = await look('diego');
    check('Diego out of it is the plain sheet again', dg.tex === 'diego', dg);

    // ---- 4. battle -----------------------------------------------------------------------------------
    await ev(() => { const party = window.__slime.services.state.party; party.equip('lucky', 'thrift_telecaster'); party.equip('lucky', 'fried_pedalboard'); party.equip('phoenix', 'denim_vest'); });
    await ev(() => { window.__slime.startBattle('hub_slush'); });
    await waitFn(() => { const b = window.__slime.services.battle; return !!(b && b.model && b.actors && b.actors.get('lucky') && b.actors.get('phoenix')); }, null, 20_000);
    const actor = (uid, px) => ev(({ uid, px }) => {
      const b = window.__slime.services.battle; const v = b.actors.get(uid);
      const out = { key: v.sheet.key, base: v.sheet.base, tex: v.sprite.texture.key, anim: v.sprite.anims.currentAnim ? v.sprite.anims.currentAnim.key : null };
      if (px) {
        const src = v.sprite.texture.getSourceImage();
        const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
        const g = c.getContext('2d'); g.drawImage(src, 0, 0);
        out.px = px.map(([x, y]) => [...g.getImageData(x, y, 1, 1).data]);
      }
      return out;
    }, { uid, px });
    let a = await actor('lucky', [[9, 8], [13, 25], [3, 30]]);
    check('Lucky fights in the sunglasses with the pedalboard and the Telecaster', a.tex === 'lucky_battle+slime_sunglasses+fried_pedalboard+thrift_telecaster' && a.base === 'lucky_battle', a);
    check('lens, orange body and a pedal are in the battle frame', same(a.px[0], CYAN) && same(a.px[1], [232, 136, 48, 255]) && same(a.px[2], [57, 255, 138, 255]), a.px);
    check('the battle idle is the dressed sheet\'s', /^lucky_battle\+.*_idle$/.test(a.anim || ''), a.anim);
    const lenses = await actor('lucky', [[9, 8], [14, 8], [19, 8]]);
    check('three lenses in battle, a glint over each eye', lenses.px.every((c) => same(c, CYAN)), lenses.px);
    let ph = await actor('phoenix', [[12, 21], [10, 22]]);
    check('Phoenix with the Trash Bag has no bass, and the vest shows', ph.tex === 'phoenix_battle+denim_vest' && same(ph.px[0], [60, 92, 156, 255]), ph);
    await page.waitForTimeout(400);
    await shot('gear_battle_trash_bag');

    // The same battle, redrawn as if Phoenix had walked in with the bass, and Lucky in a mood.
    await ev(() => { const b = window.__slime.services.battle; const v = b.actors.get('phoenix'); v.c.equip.instrument = 'beatup_bass'; b.applySheet(v, v.sheet); b.placeActor(v); });
    ph = await actor('phoenix', [[12, 21]]);
    check('the Beat-Up Bass is drawn over the vest', ph.tex === 'phoenix_battle+denim_vest+beatup_bass' && same(ph.px[0], [168, 72, 56, 255]), ph);
    await ev(() => { const b = window.__slime.services.battle; const v = b.actors.get('phoenix'); v.c.equip.instrument = 'pbass_copy'; b.applySheet(v, v.sheet); b.placeActor(v); });
    ph = await actor('phoenix', [[12, 21]]);
    check('the P-Bass Copy is the cream one', ph.tex === 'phoenix_battle+denim_vest+pbass_copy' && same(ph.px[0], [248, 248, 248, 255]), ph);
    await ev(() => { const b = window.__slime.services.battle; const v = b.actors.get('lucky'); b.applySheet(v, b.resolveSheetFrom(v.c, ['lucky_battle_rage'])); b.placeActor(v); });
    a = await actor('lucky', [[9, 8], [12, 5]]);
    check('a mood sheet in battle keeps the gear', a.base === 'lucky_battle_rage' && a.tex === 'lucky_battle_rage+slime_sunglasses+fried_pedalboard+thrift_telecaster' && same(a.px[0], CYAN) && same(a.px[1], [255, 26, 160, 255]), a);
    await page.waitForTimeout(300);
    await shot('gear_battle_bass_rage');
    // The turtleneck in battle, redrawn the same way: three lenses on Lucky, a lens on Phoenix, and Diego's first.
    await ev(() => {
      const b = window.__slime.services.battle;
      for (const id of ['lucky', 'phoenix', 'diego']) { const v = b.actors.get(id); v.c.equip.wear = 'black_turtleneck'; b.applySheet(v, v.sheet); b.placeActor(v); }
    });
    a = await actor('lucky', [[10, 8], [15, 8], [20, 8], [19, 22]]);
    check('Lucky fights in the turtleneck', /^lucky_battle_rage\+black_turtleneck\+/.test(a.tex) && same(a.px[3], KNIT), a);
    check('three lenses on the AR glasses in battle', a.px.slice(0, 3).every((c) => same(c, CYAN)), a.px);
    ph = await actor('phoenix', [[14, 8]]);
    check('Phoenix fights in it, a lens on the glasses', ph.tex === 'phoenix_battle+black_turtleneck+pbass_copy' && same(ph.px[0], CYAN), ph);
    const dgb = await actor('diego', [[10, 6], [16, 12]]);
    check('Diego fights in it, the first gear drawn on his battle sheet', dgb.tex === 'diego_battle+black_turtleneck' && same(dgb.px[0], CYAN) && same(dgb.px[1], KNIT), dgb);
    await page.waitForTimeout(300);
    await shot('gear_battle_turtleneck');
    const enemy = await ev(() => { const b = window.__slime.services.battle; const v = [...b.actors.values()].find((x) => x.c.side === 'enemy'); return { key: v.sheet.key, base: v.sheet.base }; });
    check('enemies are drawn as they always were', enemy.key === enemy.base, enemy);

    const lastErrors = await ev(() => window.__slime.lastErrors);
    check('__slime.lastErrors is empty', Array.isArray(lastErrors) && lastErrors.length === 0, lastErrors);
  } catch (err) {
    errors.push(`fatal: ${err && err.stack ? err.stack : String(err)}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    server.close();
  }

  report.ok = errors.length === 0;
  report.durationMs = Date.now() - startedAt;
  process.stdout.write(`${JSON.stringify(report)}\n`);
  process.exit(report.ok ? 0 : 1);
}

main().catch((err) => {
  process.stdout.write(`${JSON.stringify({ ok: false, errors: [`fatal: ${err && err.stack ? err.stack : String(err)}`] })}\n`);
  process.exit(1);
});
