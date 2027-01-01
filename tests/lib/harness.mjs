// Shared browser harness for the chapter suites from Chapter 2 on (tests/chapter2.mjs, tests/chapter2_wrong.mjs):
// build, serve dist/, launch Chromium, and a driver that plays the game the way a player would, through the debug
// API's key presses. The recipe is the one tests/chapter1.mjs carries inline; later chapters share this copy.
//
//   const game = await openGame({ name: 'chapter2' });
//   const d = makeDriver(game, { defaultPick, makePlan });
//   await d.boot();  ...  await d.goTo(12, 12, 'the door');  ...  await game.close();

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DIST = path.join(ROOT, 'dist');
export const SHOTS = path.join(ROOT, 'tests', 'screenshots');
export const READY_TIMEOUT_MS = 30_000;
export const SCENE_TIMEOUT_MS = 90_000;
export const POLL_MS = 30;
const VIEWPORT = { width: 1024, height: 896 };
const LAUNCH_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png',
  '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};
export const DIRS = { U: 'up', D: 'down', L: 'left', R: 'right' };
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class GameOverSignal extends Error {
  constructor(where) { super(`game over during ${where}`); this.where = where; }
}

function build(log) {
  const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  if (!existsSync(viteBin)) throw new Error(`vite not installed at ${viteBin}`);
  log('running vite build');
  const r = spawnSync(process.execPath, [viteBin, 'build'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (r.status !== 0) { if (r.stdout) process.stderr.write(r.stdout); if (r.stderr) process.stderr.write(r.stderr); throw new Error(`vite build exited with ${r.status}`); }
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

/**
 * A chapter's own suite stops on the title when its chapter ends (`ends: 'title'`), to read the page it saved.
 * `ends: null` plays on into the next chapter, as the game does (tests/chapters.mjs).
 * Build (unless EXPLORE_KEEP_DIST=1), serve and open the game. Console errors, page errors, failed requests and
 * HTTP errors are collected in `failures` / `consoleMessages`.
 */
export async function openGame({ name = 'test', query = '?fast=1&mute=1', ends = 'title' } = {}) {
  const log = (m) => process.stderr.write(`[${name}] ${m}\n`);
  if (process.env.EXPLORE_KEEP_DIST === '1' && existsSync(path.join(DIST, 'index.html'))) log('EXPLORE_KEEP_DIST=1, reusing dist/');
  else build(log);
  const pw = loadPlaywright();
  const { server, port } = await serveStatic(DIST);
  mkdirSync(SHOTS, { recursive: true });
  const browser = await launch(pw.chromium);
  const page = await (await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 })).newPage();
  const failures = [];
  const consoleMessages = [];
  page.on('console', (msg) => consoleMessages.push({ type: msg.type(), text: msg.text() }));
  page.on('pageerror', (err) => failures.push(`pageerror: ${err && err.message ? err.message : String(err)}`));
  page.on('requestfailed', (req) => failures.push(`requestfailed: ${req.url()} (${req.failure()?.errorText ?? '?'})`));
  page.on('response', (res) => { if (res.status() >= 400) failures.push(`http ${res.status()}: ${res.url()}`); });
  const url = `http://127.0.0.1:${port}/${query}${ends ? `&ends=${ends}` : ''}`;
  const close = async () => { try { await browser.close(); } catch { /* already gone */ } await new Promise((resolve) => server.close(resolve)); };
  return { name, log, page, browser, server, url, failures, consoleMessages, close };
}

// ---- in-page probe: what the player can see ------------------------------------------------------------

/** Runs in the page. Scene, idle state, the GameState snapshot, the open UI widget and the battle HUD. */
export function probeFn() {
  const s = window.__slime;
  const sv = s.services;
  const scene = s.scene();
  const snap = s.state ? s.state.snapshot() : { flags: {}, vars: {}, party: [], inventory: [] };
  const ex = s.explore ? s.explore() : null;
  const out = {
    scene, idle: s.idle(), snap, ui: sv.ui ? sv.ui.debugState() : null,
    runner: !!(ex && ex.runner && ex.runner.running), at: ex && ex.runner && ex.runner.running && ex.runner.at ? `${ex.runner.at.script} [${ex.runner.at.i}] ${JSON.stringify(ex.runner.at.cmd).slice(0, 160)}` : null,
    lock: ex ? ex.lockCount : 0, transitioning: !!(ex && ex.transitioning),
    player: null, entities: [], followers: [], battle: null, slot: s.state ? s.state.slot : null,
    uiBusy: !!(sv.ui && sv.ui.isBusy()), uiKinds: sv.ui ? sv.ui.debugState().kinds : [], moving: !!(ex && ex.player && ex.player.moving),
    music: sv.audio ? (sv.audio.currentMusic ?? null) : null, deadline: ex && ex.deadline ? ex.deadline.text.text : null,
    settings: sv.settings ? { ...sv.settings.values, breakups: sv.settings.meta.breakups } : null, errors: s.lastErrors.length,
  };
  if (ex && ex.player) {
    out.player = { x: ex.player.tileX, y: ex.player.tileY, facing: ex.player.facing, moving: !!ex.player.moving, sheet: ex.player.sheet, visible: ex.player.visible };
    out.entities = [...ex.entities.values()].map((e) => ({ id: e.id, type: e.type, x: e.tileX, y: e.tileY, facing: e.facing, behavior: e.behavior, visible: e.visible, sheet: e.sheet, script: (e.def && e.def.script) || null, solid: !!e.solid, w: e.w }));
    out.followers = (ex.followers || []).map((f) => ({ id: f.memberId, x: f.tileX, y: f.tileY, visible: f.visible, shadowed: !!f.shadowed, sheet: f.sheet }));
    out.mapSize = ex.built ? { w: ex.built.width, h: ex.built.height } : null;
  }
  const b = sv.battle;
  if (scene === 'Battle' && b && b.model) {
    const m = b.model;
    const mnu = b.hud && b.hud.activeMenu;
    let menu = null;
    if (mnu) {
      if (mnu.picked && mnu.debugState) { const st = mnu.debugState(); menu = { kind: st.type, state: mnu.state, ...st }; }
      else if (mnu.targets) menu = { kind: 'target', state: mnu.state, i: mnu.i, targets: mnu.targets.map((t) => ({ uid: t.uid, name: t.name, side: t.side })) };
      else if (mnu.items) menu = { kind: mnu.cols > 1 ? 'command' : 'list', state: mnu.state, selected: mnu.selected, cols: mnu.cols, items: mnu.items.map((it) => ({ id: it.id, label: it.label, disabled: !!it.disabled, divider: !!it.divider, kind: it.kind, reason: it.reason || null })) };
      else menu = { kind: 'prompt', state: mnu.state };
    }
    const cur = m.current;
    const comb = (c) => ({ uid: c.uid, id: c.id, name: c.name, side: c.side, hp: c.hp, maxHp: c.maxHp, amp: c.amp, maxAmp: c.maxAmp, ko: !!c.ko, fled: !!c.fled, offPanel: !!c.offPanel, acted: !!c.acted, auto: !!c.auto, level: c.level, weak: c.weak || [], resist: c.resist || [], status: (c.status || []).map((st) => st.id), present: !!c.present, lock: c.lock ? c.lock.target : null, armored: !!c.armored, cracks: c.cracks || 0, dampened: !!(c.traits && c.traits.dampened), fixture: !!(c.traits && c.traits.fixture), offMenu: !!(c.traits && c.traits.offMenu) });
    const mine = cur && cur.side === 'party' && cur.controllable && !cur.auto;
    const clock = b.clock ? b.clock.read() : null;
    out.battle = {
      id: m.encounterId, round: m.round, note: m.setlistNote ? m.setlistNote.text : null, finale: !!m.finale, bars: m.stageBars, toon: m.toonLevel, meter: m.meter, ended: m.ended, result: m.result, inputLocked: !!m.inputLocked,
      actor: cur ? cur.uid : null, menu, timed: !!b.timed, onBeat: m.onBeatCount, bestSwing: m.bestSwing,
      clock: clock ? { source: clock.source, barMs: Math.round(clock.barMs), inBar: Math.round(clock.inBar), beat: clock.beat } : null,
      lamp: b.hud && b.hud.lamp ? { shown: b.hud.lamp.shown, big: b.hud.lamp.big, groove: b.hud.lamp.grooveValue ?? null } : null,
      message: b.hud && b.hud.msgText && b.hud.msgText.visible ? b.hud.msgText.text : null,
      party: m.party().map(comb), enemies: m.enemies().map(comb),
      commands: mine ? m.commands(cur.uid).map((c) => ({ id: c.id, disabled: !!c.disabled, reason: c.reason || null })) : [],
      riffs: mine ? m.riffMenu(cur.uid).map((e) => ({ id: e.id, name: e.label, disabled: !!e.disabled, timed: !!e.timed, reason: e.reason || null })) : [],
      syncs: mine ? m.syncMenu(cur.uid).map((e) => ({ id: e.id, disabled: !!e.disabled, reason: e.reason || null })) : [],
      noise: mine ? m.noiseMenu(cur.uid).map((e) => ({ id: e.id, disabled: !!e.disabled })) : [],
      // The room's word, and how many letters each of the actor's choices would light (a felt pick is not spent).
      word: m.noise ? { letters: m.noise.letters, max: m.noise.max, stage: !!m.noise.stage } : null,
      loud: mine && m.noise ? (() => {
        const keep = cur.silentNext;
        const o = { strum: m.loudness(cur, { cmd: 'strum' }), sync: m.loudness(cur, { cmd: 'sync' }), riffs: {} };
        for (const e of m.riffMenu(cur.uid)) { o.riffs[e.id] = m.loudness(cur, { cmd: 'riff', riff: e.id }); cur.silentNext = keep; }
        cur.silentNext = keep;
        return o;
      })() : null,
      items: m.usableItems().map((e) => ({ id: e.id, qty: e.qty, disabled: !!e.disabled })),
      log: m.log.length, gridOpen: !!b.grid,
    };
  }
  return out;
}

/**
 * Runs in the page: a shortest walk (U/D/L/R letters) from the player to (tx, ty) over what is walkable now.
 * Enemies are walked INTO on purpose (touching one is how a fight starts); every other solid thing is a wall.
 * `adjacent`: stop on any tile next to the target instead of on it (for things that are solid: NPCs, signs, the van).
 */
export function pathFn({ tx, ty, adjacent = false }) {
  const ex = window.__slime.explore();
  if (!ex || !ex.player || !ex.built) return null;
  const w = ex.built.width, h = ex.built.height;
  const sx = ex.player.tileX, sy = ex.player.tileY;
  const solidEnt = new Set();
  for (const e of ex.entities.values()) {
    if (e === ex.player || !e.solid || e.type === 'enemy' || e.type === 'follower') continue;
    const [fw, fh] = e.footprint;
    for (let dx = 0; dx < fw; dx++) for (let dy = 0; dy < fh; dy++) solidEnt.add(`${e.tileX + dx},${e.tileY - dy}`);
  }
  // `window.__pathAvoid` = { map, tiles: ['x,y', …] } (a suite that walks up to everything on a map): the ways out
  // and the live triggers on that map are walked onto only as the target, never on the way to something else.
  const avoid = window.__pathAvoid;
  if (avoid && avoid.map === window.__slime.state.map) for (const t of avoid.tiles) solidEnt.add(t);
  // A clause that has landed in a gap is floor (Chapter 7).
  const laid = (x, y) => (ex.clauseBlocks || []).some((b) => b.y === y && x >= b.x && x < b.x + b.n);
  // So is a piece of town that has been set down over one (Chapter 8).
  const set = window.__slime.state.vars.ch08_set || {};
  const roof = (x, y) => ((ex.mapDef && ex.mapDef.landmarks) || []).some((l) => set[l.id] === 'down' && x >= l.x && x < l.x + l.w && y >= l.y && y < l.y + l.h);
  const blocked = (x, y) => x < 0 || y < 0 || x >= w || y >= h || (ex.built.solid[y * w + x] && !laid(x, y) && !roof(x, y)) || solidEnt.has(`${x},${y}`);
  const goal = (x, y) => (adjacent ? Math.abs(x - tx) + Math.abs(y - ty) === 1 : x === tx && y === ty);
  if (goal(sx, sy)) return '';
  const prev = new Map();
  const key = (x, y) => y * w + x;
  const q = [[sx, sy]];
  prev.set(key(sx, sy), null);
  const steps = [['U', 0, -1], ['D', 0, 1], ['L', -1, 0], ['R', 1, 0]];
  while (q.length) {
    const [x, y] = q.shift();
    for (const [ch, dx, dy] of steps) {
      const nx = x + dx, ny = y + dy;
      if (prev.has(key(nx, ny))) continue;
      if (blocked(nx, ny) && !(nx === tx && ny === ty && !adjacent)) continue;
      prev.set(key(nx, ny), [x, y, ch]);
      if (goal(nx, ny)) {
        let out = '';
        let cur = [nx, ny];
        while (prev.get(key(cur[0], cur[1]))) { const pr = prev.get(key(cur[0], cur[1])); out = pr[2] + out; cur = [pr[0], pr[1]]; }
        return out;
      }
      q.push([nx, ny]);
    }
  }
  return null;
}

export const topOf = (p, type) => (p.ui && p.ui.top && p.ui.top.type === type ? p.ui.top : null);
export const say = (p) => topOf(p, 'say') || {};
export const cap = (p) => { const c = topOf(p, 'caption'); return c && c.state === 'open' ? c : {}; };
export const menu = (p) => { const m = topOf(p, 'menu'); return m && m.state === 'open' ? m : null; };
export const battleMenu = (p, id) => !!(p.battle && (!id || p.battle.id === id) && p.battle.menu && p.battle.menu.kind === 'command' && p.battle.menu.state === 'open');
export const has = (s, id) => (s.inventory || []).some((e) => e.id === id);
export const qty = (s, id) => ((s.inventory || []).find((e) => e.id === id) || {}).qty || 0;
export const party = (s) => (s.party || []).map((m) => m.id).join(',');
export const member = (s, id) => (s.party || []).find((m) => m.id === id) || null;
export const ent = (p, id) => (p.entities || []).find((e) => e.id === id) || null;
export const levelsOf = (s) => Object.fromEntries((s.party || []).map((m) => [m.id, m.level]));
export const idleOnMap = (p) => p.scene === 'Explore' && p.idle;

/**
 * The driver: plays through the debug API's key presses.
 * @param {object} game openGame()'s result
 * @param {object} o
 * @param {(labels: string[]) => number|'cancel'} o.defaultPick what to pick in a menu no plan covers
 * @param {(battle: object) => {cmd: string, entry?: string, target?: string}} o.makePlan the battle brain
 * @param {{name: string, when: (p) => boolean, delay?: number}[]} [o.wants] screenshots taken the first time they are seen
 */
export function makeDriver(game, { defaultPick, makePlan, wants = [], notes = [] }) {
  const { page, log } = game;
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const probe = () => ev(probeFn);
  const press = (action) => ev((a) => window.__slime.press(a), action);
  const screenshots = [];
  const taken = new Set();
  const shot = async (name, { freeze = true, delay = 0 } = {}) => {
    if (taken.has(name)) return;
    taken.add(name);
    if (delay) await sleep(delay);
    if (freeze) { await ev(() => window.__slime.steps(2)); await ev(() => window.__slime.game.loop.sleep()); }
    try {
      const p = path.join(SHOTS, `${name}.png`);
      await page.screenshot({ path: p });
      screenshots.push(path.relative(ROOT, p));
    } finally {
      if (freeze) await ev(() => window.__slime.game.loop.wake());
    }
  };
  const takeWanted = async (p) => {
    for (const w of wants) {
      if (taken.has(w.name)) continue;
      let hit = false;
      try { hit = !!w.when(p); } catch { hit = false; }
      if (hit) await shot(w.name, { delay: w.delay || 0 });
    }
  };

  // ---- UI --------------------------------------------------------------------------------------------
  /** Menus are picked by label. `uiPlan` entries ({ match, pick }) are consumed in order when they match. */
  const uiPlan = [];
  const pickFor = (m) => {
    const head = uiPlan[0];
    if (head && head.match(m.labels)) { uiPlan.shift(); return typeof head.pick === 'function' ? head.pick(m.labels) : head.pick; }
    if (/^WRITE OVER PAGE/.test(m.labels[0])) return m.labels.indexOf('YES');
    return defaultPick(m.labels, m);
  };
  /** Every menu the driver answered: { labels, pick } (a gray row that could not be picked shows up here). */
  const menus = [];
  const navList = async (m, idx) => {
    menus.push({ labels: m.labels, pick: idx });
    if (idx === 'cancel') { await press('cancel'); return; }
    for (let k = 0; k < m.items + 3; k++) {
      const p = await probe();
      const t = menu(p);
      if (!t) return;
      if (t.selected === idx) { await press('confirm'); return; }
      await press('down');
    }
    notes.push(`could not reach menu row ${idx} of ${JSON.stringify(m.labels)}`);
    await press('confirm');
  };
  /** Every picture that was up, once each, in order. */
  const inserts = [];
  /** Every dialogue page the driver dismissed: { text, who, portrait, style, map }. */
  const seen = [];
  /** Every toast seen (text only), every insert page, every caption. */
  const cards = [];
  let lastSeenKey = null;
  let lastCard = null;
  const flatText = (t) => String(t || '').replace(/[\n\f]+/g, ' ').replace(/\s+/g, ' ').trim();
  const seenLine = (who, text) => seen.some((l) => l.who === who && l.text.includes(text));
  const seenIndex = (who, text) => seen.findIndex((l) => l.who === who && l.text.includes(text));
  /** `(top, probe) => key` for the PRACTICE page, and every state of the page the driver saw. */
  let onPractice = null;
  let onSecret = null;
  const practiceSeen = [];
  /** With instant text a caption is up for a few frames, which a busy machine can miss between two probes. The page keeps a list. */
  const drainCaptions = async () => {
    for (const { text, style } of await ev(() => (window.__captionLog || []).splice(0))) {
      const key = `caption|${text}`;
      if (key !== lastCard) { lastCard = key; cards.push({ type: 'caption', text: flatText(text), style }); }
    }
  };
  const handleUi = async (p) => {
    const top = p.ui.top;
    if (p.ui.insert && !inserts.includes(p.ui.insert.sprite)) inserts.push(p.ui.insert.sprite);
    if (!top) { await sleep(POLL_MS); return; }
    if (top.type === 'say') {
      if (top.state === 'complete' || top.state === 'typing') {
        const key = `${top.who}|${top.page}|${top.text}`;
        if (key !== lastSeenKey) { lastSeenKey = key; seen.push({ text: flatText(top.text), who: top.who, portrait: top.portrait, style: top.style, map: p.snap.map }); }
        await press('confirm');
      } else await sleep(20);
    } else if (top.type === 'menu') {
      if (top.state === 'open') await navList(top, pickFor(top));
      else await sleep(20);
    } else if (top.type === 'insert') {
      if (top.state === 'open') {
        const key = `insert|${top.sprite}|${top.page}|${(top.lines || []).join('/')}`;
        if (key !== lastCard) { lastCard = key; cards.push({ type: 'insert', sprite: top.sprite, page: top.page, lines: top.lines || [], map: p.snap.map }); }
        await press('confirm');
      } else await sleep(20);
    } else if (top.type === 'commandWindow' && top.waiting) {
      await press('confirm'); // Chapter 5: the command that came back
      await sleep(40);
    } else if (top.type === 'lyrics') {
      // The lyric sheet: at a quiet moment the pen writes the line it is on. From the pause menu the page is put away.
      if (top.state === 'open') {
        const key = `lyrics|${top.mode}|${top.chapter}`;
        if (top.mode === 'write' && key !== lastCard) { lastCard = key; cards.push({ type: 'lyrics', chapter: top.chapter, lines: top.lines.map((l) => l.index), map: p.snap.map }); }
        await press(top.mode === 'write' ? 'confirm' : 'cancel');
      }
      await sleep(40);
    } else if (top.type === 'setlist') {
      // The paper plate before a gig: write the songs on it in the order offered, then play it.
      if (top.state === 'open') {
        const key = `setlist|${top.gig}`;
        if (key !== lastCard) { lastCard = key; cards.push({ type: 'setlist', gig: top.gig, songs: top.songs, count: top.count, opener: top.opener, map: p.snap.map }); }
        await press('confirm');
      }
      await sleep(40);
    } else if (top.type === 'weld') {
      // The forge: the guided pedal is made (down to the first part he nods at, confirm). Anything else is closed.
      if (top.state === 'open') {
        const key = `weld|${top.page}`;
        if (key !== lastCard) { lastCard = key; cards.push({ type: 'weld', guided: top.guided, page: top.page, rows: top.rows.map((r) => r.label), map: p.snap.map }); }
        await press(top.guided ? (top.row >= 0 && !top.rows[top.row].disabled ? 'confirm' : 'down') : 'cancel');
      }
      await sleep(40);
    } else if (top.type === 'terms') {
      if (top.state === 'open') await press('cancel'); // the bank, opened over a gap: a sweep does not build bridges
      await sleep(40);
    } else if (top.type === 'agreement') {
      // A clipboard: a document is read to the end, the band agreement is put down.
      if (top.state === 'open') await press(top.doc ? (top.last ? 'confirm' : 'right') : 'cancel');
      await sleep(40);
    } else if (top.type === 'crate') {
      // A record bin: flip to the record worth having and take it. A bin without one is left alone.
      if (top.state === 'open') {
        const key = `crate|${top.bin}|${top.record}`;
        if (key !== lastCard) { lastCard = key; cards.push({ type: 'crate', bin: top.bin, record: top.record, title: top.title, cover: top.cover, keeper: top.keeper, count: top.count, map: p.snap.map }); }
        if (top.keeper) await press('confirm');
        else if (top.seen.length < top.count) await press('right');
        else await press('cancel');
      }
      await sleep(40);
    } else if (top.type === 'status') {
      await press('cancel'); // the pause menu's Status page
    } else if (top.type === 'shortset') {
      // A short set: press on each cue. A driver that misses loses nothing.
      const next = top.cues.find((at, k) => !top.taken.includes(k));
      if (top.state === 'open' && next !== undefined && next - top.t < 60) await press('confirm');
      await sleep(20);
    } else if (top.type === 'count') {
      // One, two, three, and a press on the four.
      if (top.state === 'open' && top.t >= top.four - 40) await press('confirm');
      await sleep(12);
    } else if (top.type === 'rollcall') {
      // The command window on the map, being taken away: each press tries a row.
      if (top.waiting) { const key = `rollcall|${top.rows.length}`; if (key !== lastCard) { lastCard = key; cards.push({ type: 'rollcall', rows: top.rows, map: p.snap.map }); } await press('confirm'); }
      await sleep(60);
    } else if (top.type === 'dial' || top.type === 'knock' || top.type === 'jukebox') {
      // The manual's secrets (docs/MANUAL_SECRETS_DESIGN.md): a driver that has not read the booklet leaves them be.
      // One that has (tests/secrets.mjs) answers through `onSecret(top, p)`, which returns true when it did.
      if (top.state === 'open' && !(onSecret && await onSecret(top, p))) await press('cancel');
      await sleep(40);
    } else if (top.type === 'practice') {
      // The PRACTICE page: the test's brain names one key at a time; with no brain the page is closed.
      if (top.state === 'open') { practiceSeen.push({ member: top.member, chops: top.chops, cell: top.cell, rows: top.rows, branches: top.branches, help: top.help }); await press(onPractice ? onPractice(top, p) : 'cancel'); }
      await sleep(40);
    } else if (top.type === 'card') {
      const key = `card|${top.aside || ''}`;
      if (key !== lastCard) {
        // A card that gains an aside while it is up is the same card: the aside is written onto it.
        if (lastCard === 'card|' && top.aside && cards.length && cards[cards.length - 1].type === 'card') cards[cards.length - 1].aside = top.aside;
        else cards.push({ type: 'card', map: p.snap.map, aside: top.aside || null });
        lastCard = key;
      }
      // A confirm sent too early is still down when the card closes, and the next line would eat it.
      if (top.canSkip !== false) await press('confirm');
      await sleep(40);
    } else {
      if (top.type === 'caption' && top.text) { const key = `caption|${top.text}`; if (key !== lastCard) { lastCard = key; cards.push({ type: 'caption', text: flatText(top.text), style: top.style }); } }
      await sleep(20); // captions close on their own
    }
  };

  // ---- battle ------------------------------------------------------------------------------------------
  let plan = null;
  /** Every decision the brain made: { id, round, actor, cmd, entry, target }. */
  const battleLog = [];
  let onBattleMenu = null;
  const navGrid = async (idx) => {
    let stuck = -1;
    for (let k = 0; k < 10; k++) {
      const p = await probe();
      const m = p.battle && p.battle.menu;
      if (!m || m.kind !== 'command' || m.state !== 'open') return;
      if (m.selected === idx) { await press('confirm'); return; }
      const cols = m.cols || 2;
      // A row with one thing in it (a duel's own command) has nothing to its right: change columns on the next one.
      if (m.selected % cols !== idx % cols && !(m.selected === stuck)) { stuck = m.selected; await press('right'); } else { stuck = -1; await press('down'); }
    }
  };
  const navBattleList = async (idx) => {
    for (let k = 0; k < 14; k++) {
      const p = await probe();
      const m = p.battle && p.battle.menu;
      if (!m || m.kind !== 'list' || m.state !== 'open') return;
      if (m.selected === idx) { await press('confirm'); return; }
      await press('down');
    }
  };
  const navTarget = async (uid) => {
    for (let k = 0; k < 8; k++) {
      const p = await probe();
      const m = p.battle && p.battle.menu;
      if (!m || m.kind !== 'target' || m.state !== 'open') return;
      if (!uid || !m.targets.some((t) => t.uid === uid) || m.targets[m.i].uid === uid) { await press('confirm'); return; }
      await press('down');
    }
  };
  /** The card hand, a key at a time: pick what the panel would (`__slime.cards` names the policy), then the button. */
  const playCards = async (m) => {
    const s = m.suggestion;
    const ids = s.cards || s.circle || [];
    const now = async () => { const q = await probe(); const x = q.battle && q.battle.menu; return x && x.kind === 'cards' && x.state === 'open' ? x : null; };
    const goTo = async (at) => { for (let i = 0; i < 12; i++) { const x = await now(); if (!x) return null; if (x.at === at) return x; await press(at >= x.cards.length && x.at >= x.cards.length ? 'right' : x.at < at && x.at < x.cards.length ? 'down' : 'up'); } return null; };
    for (const id of ids) {
      const x = await now();
      if (!x || x.picked.includes(id)) continue;
      if (await goTo(x.cards.findIndex((c) => c.id === id))) await press('confirm');
    }
    const x = await now();
    if (!x) return;
    if (await goTo(x.cards.length + x.buttons.findIndex((b) => b.id === (s.finisher ? 'finisher' : s.circle ? 'circle' : 'say')))) await press('confirm');
  };
  /**
   * The word bank, a key at a time. A plan's `clauses` are said (the panel's own best line when it names none), and an
   * `entry` that is a riff is picked from the rows under them. With nothing to say it backs out.
   */
  const playTerms = async (m) => {
    const now = async () => { const q = await probe(); const x = q.battle && q.battle.menu; return x && x.kind === 'terms' && x.state === 'open' ? x : null; };
    const goTo = async (at) => { for (let i = 0; i < 40; i++) { const x = await now(); if (!x) return null; if (x.at === at) return x; await press(at > x.at ? 'down' : 'up'); } return null; };
    if (plan && plan.entry && plan.entry !== 'terms') {
      const at = m.rows.findIndex((r) => r.id === plan.entry && !r.disabled);
      if (at >= 0 && await goTo(at)) { await press('confirm'); return; }
    }
    const say = plan && plan.clauses ? plan.clauses.filter((id) => m.rows.some((r) => r.id === id && !r.disabled)) : m.suggestion;
    for (const id of say) {
      const x = await now();
      if (!x || x.picked.includes(id)) continue;
      const at = x.rows.findIndex((r) => r.id === id);
      if (x.rows[at].disabled) break;
      if (await goTo(at)) await press('confirm');
    }
    const x = await now();
    if (!x) return;
    if (!x.picked.length) { plan = null; await press('cancel'); return; }
    if (await goTo(x.shout)) await press('confirm');
  };
  const handleBattle = async (p) => {
    const b = p.battle;
    const m = b.menu;
    if (!m || m.state !== 'open') return false;
    if (m.kind === 'prompt') { await press('confirm'); return true; }
    if (m.kind === 'cards') { await playCards(m); return true; }
    if (m.kind === 'terms') { await playTerms(m); return true; }
    const key = `${b.id}:${b.round}:${b.actor}:${b.log}`;
    if (!plan || plan.key !== key) {
      if (onBattleMenu && m.kind === 'command') await onBattleMenu(p);
      plan = { key, ...makePlan(b) };
      battleLog.push({ id: b.id, round: b.round, actor: b.actor, cmd: plan.cmd, entry: plan.entry || null, target: plan.target || null, bail: !!(b.commands.find((c) => c.id === 'bail') || {}).disabled, word: b.word && !b.word.stage ? b.word.letters : null });
    }
    // Chapter 6: a window with one line in it. There is nothing to plan.
    if (m.items && m.items.length === 1 && m.items[0].id === 'finale') { await press('confirm'); return true; }
    if (m.kind === 'command') {
      // BAJONKA is not on the grid: the cancel key opens its one row, the way a player calls her.
      if (plan.cmd === 'bajonka' && b.commands.some((c) => c.id === 'bajonka' && !c.disabled)) {
        await press('cancel');
        for (let i = 0; i < 25; i++) {
          const q = await probe();
          const qm = q.battle && q.battle.menu;
          if (!qm || qm.kind !== 'command' || qm.state !== 'open') break;
          await sleep(40);
        }
        return true;
      }
      let idx = m.items.findIndex((it) => it.id === plan.cmd);
      if (idx < 0 || m.items[idx].disabled) { plan = { key, cmd: 'strum', target: plan.target }; idx = m.items.findIndex((it) => it.id === 'strum'); }
      if (idx < 0 || m.items[idx].disabled) idx = m.items.findIndex((it) => it.id === 'tune');
      await navGrid(idx);
      return true;
    }
    // The silent bar has its own two commands, in one column. What a bar is worth is `__slime.hush`.
    if (m.kind === 'list' && m.items[0] && m.items[0].id === 'hush') { await navBattleList(plan.cmd === 'listen' && !m.items[1].disabled ? 1 : 0); return true; }
    if (m.kind === 'list') {
      const idx = m.items.findIndex((it) => it.id === plan.entry);
      if (idx < 0 || m.items[idx].disabled) { plan = { key, cmd: 'strum', target: plan.target }; await press('cancel'); return true; }
      await navBattleList(idx);
      return true;
    }
    if (m.kind === 'target') { await navTarget(plan.target); return true; }
    return false;
  };

  // ---- the loop ----------------------------------------------------------------------------------------
  /** The driver answers the title menu with this row label ('Continue' | 'New Game'). */
  const title = { pick: 'Continue' };
  const drive = async (label, pred, { timeout = SCENE_TIMEOUT_MS, allowGameOver = false, predFirst = false } = {}) => {
    const t0 = Date.now();
    let last = null;
    while (Date.now() - t0 < timeout) {
      const p = await probe();
      last = p;
      await drainCaptions();
      await takeWanted(p);
      if (!p.uiBusy) lastSeenKey = null;
      if (predFirst && pred(p)) return p;
      if (p.scene === 'GameOver') {
        if (!allowGameOver) throw new GameOverSignal(label);
        await press('confirm');
        await sleep(POLL_MS);
        continue;
      }
      // A plan belongs to one battle. The next one can open on the same round, actor and log length.
      if (p.scene !== 'Battle') plan = null;
      if (p.ui && p.ui.busy && p.ui.top) { await handleUi(p); continue; }
      if (p.scene === 'Battle' && p.battle) { if (await handleBattle(p)) continue; await sleep(POLL_MS); continue; }
      if (pred(p)) return p;
      await sleep(POLL_MS);
    }
    const st = last ? { scene: last.scene, map: last.snap.map, x: last.player && last.player.x, y: last.player && last.player.y, idle: last.idle, uiBusy: last.uiBusy, uiKinds: last.uiKinds, ui: last.ui && last.ui.top, battle: last.battle && { id: last.battle.id, round: last.battle.round, menu: last.battle.menu, timed: last.battle.timed }, runner: last.runner, at: last.at, lock: last.lock, transitioning: last.transitioning, moving: last.moving } : null;
    throw new Error(`timeout waiting for ${label}; state=${JSON.stringify(st)}`);
  };
  const driveIdle = (label, opts) => drive(label, idleOnMap, opts);
  /** Walk a path one press per tile, settling whatever each step starts. Lowercase letters only turn. */
  const walk = async (pathStr, label = 'walk') => {
    let p = await driveIdle(`${label}: before`);
    for (const ch of pathStr) {
      if (ch === ' ') continue;
      const dir = DIRS[ch.toUpperCase()];
      if (!dir) continue;
      const before = p;
      const turnOnly = ch !== ch.toUpperCase();
      let moved = false;
      for (let tries = 0; tries < 4 && !moved; tries++) {
        await press(dir);
        p = await driveIdle(`${label}: ${ch}`);
        moved = p.snap.map !== before.snap.map || !p.player || !before.player || p.player.x !== before.player.x || p.player.y !== before.player.y;
        if (turnOnly) break;
      }
      if (!moved && !turnOnly) notes.push(`${label}: step ${ch} did not move from (${before.player && before.player.x},${before.player && before.player.y}) on ${before.snap.map}`);
    }
    return p;
  };
  const at = (p, x, y) => !!p.player && p.player.x === x && p.player.y === y;
  const pos = (p) => ({ map: p.snap.map, x: p.player && p.player.x, y: p.player && p.player.y, facing: p.player && p.player.facing });
  /**
   * Walk to a tile by the shortest route, one press per step, re-planning whenever a step starts something (a
   * trigger, a fight, a cutscene that moves the band). Stops early when `until(p)` holds or the map changes.
   */
  const goTo = async (tx, ty, label = `goTo ${tx},${ty}`, { adjacent = false, until = null, eager = false } = {}) => {
    let p = await driveIdle(`${label}: before`);
    const map = p.snap.map;
    for (let guard = 0; guard < 400; guard++) {
      if (p.snap.map !== map || (until && until(p))) return p;
      const route = await ev(pathFn, { tx, ty, adjacent });
      if (route === null) { notes.push(`${label}: no route from (${p.player.x},${p.player.y}) on ${p.snap.map}`); return p; }
      if (route === '') return p;
      const before = p;
      await press(DIRS[route[0]]);
      // `eager` hands a step back the moment `until` holds, so a long scene it starts is the caller's to drive.
      p = eager && until ? await drive(`${label}: step`, (q) => idleOnMap(q) || until(q), { predFirst: true }) : await driveIdle(`${label}: step`);
      if (p.snap.map === before.snap.map && p.player && at(p, before.player.x, before.player.y) && p.player.facing === before.player.facing) await sleep(60);
    }
    notes.push(`${label}: gave up`);
    return p;
  };
  /**
   * Walk into an on-map enemy until its fight is won. The enemy moves, so the route is planned again every step.
   * `flag` is the flag the win sets (cleared_<encounter>).
   */
  const fight = async (id, flag, label = `fight ${id}`) => {
    let p = await driveIdle(`${label}: before`);
    const map = p.snap.map;
    let blocked = 0;
    for (let guard = 0; guard < 300; guard++) {
      if (p.snap.flags[flag] === true || p.snap.map !== map) return p;
      const e = ent(p, id);
      if (!e) { notes.push(`${label}: no entity ${id} on ${p.snap.map}`); return p; }
      const route = await ev(pathFn, { tx: e.x, ty: e.y });
      // A roaming enemy can stand in the only way through for a moment: wait for it to move before giving up.
      if (route === null && ++blocked < 25) { await sleep(200); p = await driveIdle(`${label}: blocked`); continue; }
      if (route === null) { notes.push(`${label}: no route to ${id} at (${e.x},${e.y})`); return p; }
      if (route === '') { await sleep(60); p = await driveIdle(`${label}: on it`); continue; }
      await press(DIRS[route[0]]);
      p = await driveIdle(`${label}: step`);
    }
    notes.push(`${label}: gave up`);
    return p;
  };
  /**
   * Stand next to (tx, ty), face it and press confirm; settle what it starts. `settle: false` returns as soon as
   * confirm is pressed, for a step that ends on the title screen: settling would answer the title menu too.
   */
  const interact = async (tx, ty, label = `interact ${tx},${ty}`, { settle = true } = {}) => {
    let p = await goTo(tx, ty, label, { adjacent: true });
    if (!p.player) return p;
    const dx = tx - p.player.x, dy = ty - p.player.y;
    const dir = dx === 1 ? 'right' : dx === -1 ? 'left' : dy === 1 ? 'down' : 'up';
    if (Math.abs(dx) + Math.abs(dy) !== 1) { notes.push(`${label}: not adjacent at (${p.player.x},${p.player.y})`); return p; }
    if (p.player.facing !== dir) {
      // Something solid: pressing at it turns the player. Something lying on the floor: pressing at it would walk
      // onto it, so come at it in a straight line from two tiles out and stop one short.
      const run = await ev(({ tx, ty }) => {
        const ex = window.__slime.explore();
        const w = ex.built.width, h = ex.built.height;
        const ents = [...ex.entities.values()].filter((e) => e !== ex.player && e.solid && e.type !== 'follower');
        const blocked = (x, y) => x < 0 || y < 0 || x >= w || y >= h || !!ex.built.solid[y * w + x] || ents.some((e) => e.occupies(x, y));
        if (blocked(tx, ty)) return null;
        const out = [];
        for (const [name, dx, dy] of [['down', 0, 1], ['up', 0, -1], ['right', 1, 0], ['left', -1, 0]]) {
          if (!blocked(tx - dx, ty - dy) && !blocked(tx - 2 * dx, ty - 2 * dy)) out.push({ dir: name, bx: tx - 2 * dx, by: ty - 2 * dy, ax: tx - dx, ay: ty - dy });
        }
        return out;
      }, { tx, ty });
      if (run === null) { await press(dir); p = await driveIdle(`${label}: turn`); }
      else {
        let lined = false;
        for (const c of run) {
          p = await goTo(c.bx, c.by, `${label}: line up`);
          if (!at(p, c.bx, c.by)) continue;
          await press(c.dir);
          p = await driveIdle(`${label}: walk up`);
          if (at(p, c.ax, c.ay) && p.player.facing === c.dir) { lined = true; break; }
        }
        if (!lined) { notes.push(`${label}: could not walk up to (${tx},${ty})`); return p; }
      }
    }
    await press('confirm');
    return settle ? driveIdle(`${label}: after`) : probe();
  };

  /** Load the page, wait for the title, and turn on instant text. */
  const boot = async () => {
    await page.goto(game.url, { waitUntil: 'load', timeout: READY_TIMEOUT_MS });
    await page.waitForFunction(() => window.__slime && window.__slime.isReady, null, { timeout: READY_TIMEOUT_MS, polling: 50 });
    await sleep(300);
    await ev(() => {
      window.__slime.textInstant(true); window.__slime.autoAdvance(false);
      const ui = window.__slime.services.ui;
      const caption = ui.caption;
      window.__captionLog = [];
      ui.caption = function logged(text, ms, opts = {}) { window.__captionLog.push({ text: String(text || ''), style: opts.style }); return caption.call(this, text, ms, opts); };
    });
    return probe();
  };

  return {
    ev, probe, press, shot, screenshots, uiPlan, menus, seen, cards, inserts, seenLine, seenIndex, battleLog, drive, driveIdle, handleUi, walk, goTo, interact, fight, at, pos, boot, title,
    set onBattleMenu(fn) { onBattleMenu = fn; },
    set onPractice(fn) { onPractice = fn; },
    set onSecret(fn) { onSecret = fn; },
    /** Forget the last battle decision: the next command window is new even when it looks like the last fight's. */
    resetPlan() { plan = null; },
    practiceSeen,
    log,
  };
}

// ---- a Chapter 2 battle brain --------------------------------------------------------------------------

/**
 * Runs in the page: a player who taps the thirteen-step grid by ear (docs/chapters/CH03_DESIGN.md "The 13-step grid").
 * Whenever a battle's grid bar is open, confirm goes through the real input on each accent `pattern` marks; the first
 * accent lands on its own and is never pressed. It stays on for the life of the page. Calling it again swaps the
 * pattern, and a null pattern takes the ear off. `window.__gridEar` counts the bars heard and the presses made.
 */
export function gridEarFn(pattern) {
  const s = window.__slime;
  if (window.__gridEar) { window.__gridEar.pattern = pattern; return; }
  const ear = { pattern, bars: 0, pressed: 0 };
  window.__gridEar = ear;
  let last = null;
  let done = new Set();
  const tick = () => {
    const b = s.services.battle;
    const g = b && s.scene() === 'Battle' ? b.grid : null;
    if (g && ear.pattern) {
      if (g !== last) { last = g; done = new Set(); ear.bars++; }
      const info = b.clock.read();
      const acc = b.clock.gridAccents(info);
      const rel = (info.bar - g.bar) * info.barMs + info.inBar;
      acc.at.forEach((at, i) => {
        if (i > 0 && ear.pattern[i] && !done.has(i) && !g.done.has(i) && rel >= at - 15 && rel <= at + 45) { done.add(i); ear.pressed++; s.services.input.simulate('confirm'); }
      });
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/**
 * The mansion (Chapter 3, part two), the way a player who has read its tips plays it. Heals and revives are
 * `ch2Plan`'s. Sticky plays THIRTEEN-EIGHT (`gridEarFn` taps it): on whatever is rated for four-four until it holds
 * cracks for the band, else on the lowest. The others play `ch2Plan` at what they can hurt, which is nothing dampened
 * without a crack. At the Dome everyone TUNEs when the lasers are aimed at them, Sticky cracks the dome every turn
 * (on the grid, or with a STRUM when his AMP is out), and the others take a lit emitter first, then the dome once it
 * has a crack to spend, then the audience.
 */
export function mansionPlan(b) {
  const me = b.party.find((c) => c.uid === b.actor);
  if (!me) return { cmd: 'tune' };
  const foes = b.enemies.filter((c) => c.present && !c.ko && !c.fled && !c.offPanel && !c.offMenu && c.hp > 0);
  if (!foes.length) return ch2Plan(b);
  const lowest = (xs) => xs.slice().sort((x, y) => x.hp - y.hp)[0];
  const dome = foes.find((e) => e.id === 'the_dome');
  const soft = foes.filter((e) => !e.dampened || e.cracks > 0);
  let aim;
  if (dome) {
    if ((me.status || []).includes('TARGETED')) return { cmd: 'tune' };
    const lit = foes.filter((e) => e.id === 'laser_emitter');
    const crowd = foes.filter((e) => e.id !== 'the_dome' && e.id !== 'laser_emitter');
    aim = lit.length ? lowest(lit) : dome.cracks > 0 ? dome : crowd.length ? lowest(crowd) : dome;
  }
  const base = ch2Plan({ ...b, enemies: aim ? [aim] : soft.length ? soft : foes });
  const support = base.cmd === 'item' || (base.cmd === 'riff' && ['positive_vibration', 'shared_aura'].includes(base.entry));
  if (me.id !== 'sticky' || support) return base;
  const grid = b.commands.some((c) => c.id === 'riff' && !c.disabled) && b.riffs.some((e) => e.id === 'thirteen_eight' && !e.disabled);
  // Out of AMP he STRUMs the dome: his STRUM still sets a crack for the band.
  if (!grid) return dome && base.cmd === 'strum' ? { cmd: 'strum', target: dome.uid } : base;
  const damp = foes.find((e) => e.dampened);
  const t = dome || (damp && damp.cracks < (foes.length === 1 ? 3 : 2) ? damp : lowest(soft.length ? soft : foes));
  return { cmd: 'riff', entry: 'thirteen_eight', target: t.uid };
}

/**
 * What a player who has read the tips picks: a Tupperware on a melting Phoenix, a heal for anyone under 40%, the
 * timed riffs (GUITAR SWING at the drone aiming at Lucky first, Crash), the frequency the enemy is weak to, else STRUM.
 * The timing itself is not chosen here: `__slime.beat` decides it.
 */
export function ch2Plan(b) {
  const me = b.party.find((c) => c.uid === b.actor);
  const cmdOk = (id) => b.commands.some((c) => c.id === id && !c.disabled);
  const riff = (id) => b.riffs.find((e) => e.id === id && !e.disabled);
  const item = (id) => b.items.find((e) => e.id === id && e.qty > 0 && !e.disabled);
  const sync = (id) => b.syncs.find((e) => e.id === id && !e.disabled);
  const enemies = b.enemies.filter((c) => c.present && !c.ko && !c.fled && !c.offPanel && c.hp > 0 && !c.status.includes('BURROWED'));
  const living = b.party.filter((c) => c.present && !c.ko);
  const lowest = enemies.slice().sort((a, c) => a.hp - c.hp)[0];
  const weakest = living.filter((c) => !c.auto).sort((a, c) => a.hp / a.maxHp - c.hp / c.maxHp)[0];
  const ko = b.party.find((c) => c.present && c.ko && !c.auto);
  if (!me) return { cmd: 'tune' };
  if (ko && cmdOk('item') && item('hotdish')) return { cmd: 'item', entry: 'hotdish', target: ko.uid };
  if (me.id === 'phoenix' && me.status.includes('MELTING') && cmdOk('item') && item('tupperware')) return { cmd: 'item', entry: 'tupperware', target: 'phoenix' };
  if (weakest && weakest.hp / weakest.maxHp < 0.4) {
    if (me.id === 'diego' && cmdOk('riff') && riff('positive_vibration')) return { cmd: 'riff', entry: 'positive_vibration', target: weakest.uid };
    if ((me.id === 'lucky' || me.id === 'phoenix') && cmdOk('riff') && sync('shared_aura') && (weakest.id === 'lucky' || weakest.id === 'phoenix')) return { cmd: 'riff', entry: 'shared_aura' };
    const food = item('rebar_corn_dog') || item('pizza_slice');
    if (cmdOk('item') && food) return { cmd: 'item', entry: food.id, target: weakest.uid };
  }
  if (!lowest) return { cmd: 'tune' };
  if (cmdOk('riff')) {
    if (me.id === 'lucky' && riff('guitar_swing')) {
      const lockers = enemies.filter((e) => e.lock);
      const t = lockers.find((e) => e.lock === 'lucky') || lockers[0] || lowest;
      return { cmd: 'riff', entry: 'guitar_swing', target: t.uid };
    }
    if (me.id === 'warner' && riff('crash')) return { cmd: 'riff', entry: 'crash', target: lowest.uid };
    if (me.id === 'lucky' && riff('power_chord') && me.amp >= 7) return { cmd: 'riff', entry: 'power_chord', target: lowest.uid };
    if (me.id === 'phoenix' && riff('root_note') && me.amp >= 7) return { cmd: 'riff', entry: 'root_note', target: lowest.uid };
    if (me.id === 'diego' && riff('heavy') && me.amp >= 9) return { cmd: 'riff', entry: 'heavy', target: lowest.uid };
  }
  return { cmd: 'strum', target: lowest.uid };
}
