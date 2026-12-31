// The debug menu: a playtest panel on the backquote key (`) or F9, there only under `?debug=1` (ARCHITECTURE §9.1).
// Installed from main.js after the debug API (engine/Debug.js); every action goes through that API, so the menu and
// the tests reach the game the same way.
//
//   On the title or the map:  CHAPTER (jump to a chapter's start), WARP (any map, at its spawn), PARTY (heal, level
//                             up, add or remove a member), ITEMS (any item or piece of gear), MONEY, SAVE (any page),
//                             and the toggles below.
//   In a fight:               WIN NOW, HEAL BAND, ANIMATIONS (watch any move), and the toggles. The fight holds still while
//                             the menu is up.
//   Toggles:                  GOD MODE (the band never drops under 1 HP), AUTO-WIN (every fight is won as it opens),
//                             NO SHHH (the room's word never lights), TEXT FAST (every line prints at once).
//
// Every list remembers its row for as long as the page is loaded, so the next WARP starts on the last map. A list
// longer than the screen scrolls, and left and right jump from chapter to chapter or from slot to slot.
//
// Nothing here is reachable without `?debug=1`, and nothing here is saved: a reload turns the toggles off.
import { services } from './services.js';
import { ensureStats, favoriteRiff, ledgerTotals } from './Stats.js';
import { PARAMS, SAVE_SLOTS } from '../config.js';
import { CHAPTERS, nextChapterEntry } from './Chapters.js';
import * as Deadline from './Deadline.js';
import { EQUIP_SLOTS } from './Party.js';
import { COLORS } from '../ui/theme.js';
import MenuFrame, { HINT_BOX, PAGE, pageDepth } from '../ui/MenuFrame.js';

/** The keys that open the menu. Neither is bound to anything else (config.js KEYS, TOGGLE_KEYS). */
export const DEBUG_KEYS = ['Backquote', 'F9'];

/**
 * The seeded saves under tests/fixtures/, loaded only when picked. `chNN_start.json` is where chapter NN starts (its
 * entry script runs, as CONTINUE does), `chNN_mid.json` is that chapter's midpoint save (it resumes where it stands).
 * A new fixture shows up in the CHAPTER list by itself.
 */
const FIXTURES = import.meta.glob('../../tests/fixtures/ch*_{start,mid}.json', { import: 'default' });

/** CHAPTER rows: Chapter 1 is a new game, every later one a fixture. */
export function chapterRows() {
  const rows = [{ label: 'CH 1 START', hint: `New game. ${CHAPTERS[0].title}.`, fixture: null }];
  const found = Object.keys(FIXTURES)
    .map((p) => { const m = /ch(\d+)_(start|mid)\.json$/.exec(p); return m ? { path: p, n: Number(m[1]), kind: m[2] } : null; })
    .filter(Boolean)
    .sort((a, b) => a.n - b.n || (a.kind === 'start' ? -1 : 1));
  for (const f of found) {
    const ch = CHAPTERS.find((c) => c.n === f.n);
    const title = ch ? ch.title : `Chapter ${f.n}`;
    rows.push({ label: `CH ${f.n} ${f.kind === 'start' ? 'START' : 'MIDPOINT'}`, hint: `${title}${f.kind === 'mid' ? ', the midpoint save' : ''}.`, fixture: f.path });
  }
  return rows;
}

/** Load a chapter row: a new game, or a fixture through the same door CONTINUE uses. */
export async function jumpToChapter(api, row) {
  if (!row.fixture) return api.newGame();
  const save = await FIXTURES[row.fixture]();
  services.state.fromJSON(JSON.parse(JSON.stringify(save)));
  return api.restartExplore({ chapterEntry: nextChapterEntry(services.state) });
}

/** Rows on screen at once under the title line. */
const ROWS = 11;

const onOff = (v) => (v ? 'ON' : 'OFF');

/** WARP's groups: a map id carries its chapter (`ch03_stacks`), Chapter 1's carry none, and the dev rooms go last. */
function mapGroup(id) {
  const m = /^ch(\d+)_/.exec(id);
  if (m) return { n: Number(m[1]), group: `CH ${Number(m[1])}` };
  if (id.startsWith('dev_')) return { n: 99, group: 'DEV' };
  return { n: 1, group: 'CH 1' };
}

/**
 * @param {Phaser.Game} game
 * @param {object} api window.__slime (engine/Debug.js)
 */
export function installDebugMenu(game, api) {
  const sm = game.scene;
  const debug = {
    open: false,
    /** Every fight is won the moment it opens (BattleScene.run). */
    autoWin: false,
    /** The band's HP never drops under 1 in a fight (BattleScene.create sets model.invincible). */
    god: false,
    /** The menu's own rows, last shown (tests). */
    rows: [],
    toggle,
    show,
  };
  api.debug = debug;

  function toast(text) { if (services.ui) services.ui.toast(text, 900); }

  /** What stays behind the lists while the menu is open (ui/MenuFrame.js). */
  let frame = null;
  /** What the last action did, for the hint window of the list it was picked from. */
  let note = '';
  const say = (text) => { note = text; };
  /** The cursor of every list, by title. */
  const memories = {};

  /**
   * One list, full width. The cursor starts on the row this list was left on.
   * @returns {Promise<object|null>} the row, or null on cancel
   */
  async function pickRow(ui, title, rows, level = 1) {
    const text = note;
    note = '';
    const grouped = rows.length > ROWS && rows.some((row) => row.group);
    if (frame) frame.legend(grouped ? '< > NEXT GROUP   Z PICK   X BACK' : 'Z PICK   X BACK');
    if (!memories[title]) memories[title] = {};
    const i = await ui.menu(rows, {
      x: PAGE.x, y: PAGE.y, width: PAGE.w, height: PAGE.h, rows: ROWS, title, tag: level ? '' : hereTag(), note: text,
      depth: pageDepth(level), hintBox: HINT_BOX, instant: true, keep: `debug.${level}`, memory: memories[title],
    });
    return i < 0 ? null : rows[i];
  }

  /** Where the game is, for the corner of the main list. */
  function hereTag() {
    const ex = api.explore();
    return ex && ex.player && services.state ? `CH ${services.state.chapter || 1}  ${services.state.map} ${ex.player.tileX},${ex.player.tileY}` : '';
  }

  /** The toggles every menu ends with. Each row's `run` flips it and the menu comes back. */
  function toggleRows() {
    const row = (id, label, on, hint) => ({ id, label, value: onOff(on), valueColor: on ? COLORS.green : COLORS.disabled, hint, run: () => { toggle(id); } });
    return [
      row('god', 'GOD MODE', debug.god, 'In a fight the band never drops under 1 HP.'),
      row('autoWin', 'AUTO-WIN', debug.autoWin, 'Every fight is won as it opens. Skips fight scripts.'),
      row('noise', 'NO SHHH', api.noise === 'off', "The room's word never lights."),
      row('text', 'TEXT FAST', services.ui && services.ui.textInstant, 'Every line prints at once.'),
    ];
  }

  /** Flip a toggle by name: 'god' | 'autoWin' | 'noise' | 'text'. Returns the new value. */
  function toggle(name) {
    if (name === 'god') {
      debug.god = !debug.god;
      if (services.battle && services.battle.model) services.battle.model.invincible = debug.god;
      return debug.god;
    }
    if (name === 'autoWin') { debug.autoWin = !debug.autoWin; return debug.autoWin; }
    if (name === 'noise') { api.noise = api.noise === 'off' ? null : 'off'; return api.noise === 'off'; }
    if (name === 'text') { const v = !(services.ui && services.ui.textInstant); api.textInstant(v); return v; }
    throw new Error(`debug.toggle: unknown toggle "${name}"`);
  }

  // ---- the rows ---------------------------------------------------------------------------------------------------

  function chapterMenu() {
    return {
      label: 'CHAPTER', hint: "Jump to a chapter's start.",
      run: async (ui) => {
        const row = await pickRow(ui, 'CHAPTER', chapterRows());
        if (!row) return 'back';
        await jumpToChapter(api, row);
        return 'left';
      },
    };
  }

  function warpMenu() {
    return {
      label: 'WARP', hint: 'Any map, at its spawn.',
      run: async (ui) => {
        const maps = (services.data && services.data.maps) || {};
        const rows = Object.values(maps)
          .filter((m) => m && m.id && m.spawn)
          .map((m) => ({ id: m.id, ...mapGroup(m.id), label: m.id.toUpperCase(), hint: m.name || m.id, map: m }))
          .sort((a, b) => a.n - b.n || a.id.localeCompare(b.id));
        // The first time, the cursor is on the map the band is standing in.
        if (!memories.WARP) memories.WARP = { id: services.state.map };
        const row = await pickRow(ui, 'WARP', rows);
        if (!row) return 'back';
        const ex = api.explore();
        if (!ex || !ex.player) { toast('No map to warp from.'); return 'back'; }
        const s = row.map.spawn;
        await api.warp(row.map.id, s.x, s.y, s.facing || 'down');
        return 'close';
      },
    };
  }

  function partyMenu() {
    return {
      label: 'PARTY', hint: 'Heal, level up, add or drop a member.',
      run: async (ui) => {
        for (;;) {
          const st = services.state;
          const roster = Object.keys(((services.data && services.data.characters) || {}).characters || {});
          const rows = [
            { label: 'HEAL ALL', hint: 'Full HP and AMP. Status cleared.', run: () => { st.party.healAll(); say('Healed.'); } },
            { label: 'LEVEL +1', hint: 'Everyone in the band, one level.', run: () => { levelUp(1); } },
            { label: 'LEVEL +5', hint: 'Everyone in the band, five levels.', run: () => { levelUp(5); } },
            ...roster.map((id) => {
              const inBand = !!st.party.get(id);
              return { id, label: `${inBand ? 'DROP' : 'ADD'} ${id.toUpperCase()}`, hint: inBand ? 'Leaves the band.' : 'Joins the band.', run: () => { if (inBand) api.removeParty(id); else api.addParty(id); } };
            }),
          ];
          const row = await pickRow(ui, 'PARTY', rows);
          if (!row) return 'back';
          row.run();
        }
      },
    };
  }

  function levelUp(n) {
    const party = services.state.party;
    for (let k = 0; k < n; k++) for (const m of party.members) party.addXp(m.id, Math.max(1, party.xpToNext(m.id)));
    party.healAll();
    say(`Level ${party.members.map((m) => party.levelOf(m.id)).join('/')}.`);
  }

  function itemsMenu() {
    return {
      label: 'ITEMS', hint: 'Any item or piece of gear, one at a time.',
      run: async (ui) => {
        // The inventory's own table: items.json and every piece of gear (GameState builds it from both). Things to use
        // first, then key items, then the gear slot by slot.
        const inv = services.state.inventory;
        const groups = ['ITEMS', 'KEY', ...EQUIP_SLOTS.map((k) => k.toUpperCase()), 'OTHER'];
        const groupOf = (it) => {
          const type = it.type || 'consumable';
          const g = type === 'equipment' ? String(it.slot).toUpperCase() : type === 'key' ? 'KEY' : type === 'consumable' ? 'ITEMS' : 'OTHER';
          return groups.includes(g) ? g : 'OTHER';
        };
        for (;;) {
          const rows = Object.entries(inv.items)
            .map(([id, it]) => ({ id, label: String((it && it.name) || id).toUpperCase(), value: inv.count(id) ? `x${inv.count(id)}` : '', group: groupOf(it || {}), hint: (it && it.desc) || id }))
            .sort((a, b) => groups.indexOf(a.group) - groups.indexOf(b.group) || a.label.localeCompare(b.label));
          const row = await pickRow(ui, 'ITEMS', rows);
          if (!row) return 'back';
          try { api.give(row.id, 1); say(`+1 ${row.label}`); } catch (err) { say(String(err.message || err)); }
        }
      },
    };
  }

  function moneyMenu() {
    return {
      label: 'MONEY', value: `$${services.state.money}`, hint: 'Add $100, $1000, or go broke.',
      run: async (ui) => {
        for (;;) {
          const row = await pickRow(ui, 'MONEY', [
            { label: '+$100', hint: 'Pocket change.', to: (n) => n + 100 },
            { label: '+$1000', hint: 'A good night.', to: (n) => n + 1000 },
            { label: 'BROKE', hint: 'Every chapter ends this way.', to: () => 0 },
          ]);
          if (!row) return 'back';
          api.setMoney(row.to(services.state.money));
          say(`$${services.state.money}`);
        }
      },
    };
  }

  /** The whole-game counters (engine/Stats.js), read only: the totals, then the ledger line by line. */
  function countersMenu() {
    const st = services.state;
    const s = ensureStats(st);
    return {
      label: 'COUNTERS', value: `${s.brainThinks} BRAIN`, hint: 'What the game has counted: the ledger, the cues, Phoenix.',
      run: async (ui) => {
        const t = ledgerTotals(st);
        const fav = favoriteRiff(st);
        const rows = [
          { label: 'GROSS', value: `$${t.gross}`, hint: `Counted since Chapter ${s.since}.` },
          { label: 'NET', value: `$${t.net}`, hint: 'What the band holds.' },
          { label: 'MY BRAIN THINKS', value: `${s.brainThinks}`, hint: 'Every time Phoenix has said it on screen.' },
          { label: 'SHOWS', value: `${s.shows}`, hint: 'Fights finished, won or not.' },
          { label: 'CUES', value: `${s.cuesHit} / ${s.cuesHit + s.cuesMissed}`, hint: 'Timed riffs that landed on the crash.' },
          { label: 'GAME OVERS', value: `${st.vars.breakups || 0}`, hint: 'Counted outside the save.' },
          { label: 'LEANS ON', value: fav ? `${fav} x${s.riffs[fav]}` : 'NOTHING YET', hint: 'The riff the player uses most.' },
          ...st.vars.ledger.map((l) => ({ label: l.t, value: `${l.a < 0 ? '-' : '+'}$${Math.abs(l.a)}`, hint: 'A line on the ledger.', group: 'LEDGER' })),
        ];
        for (;;) if (!(await pickRow(ui, 'COUNTERS', rows))) return 'back';
      },
    };
  }

  function saveMenu() {
    return {
      label: 'SAVE', hint: 'Save here, on any page.',
      run: async (ui) => {
        const row = await pickRow(ui, 'SAVE', Array.from({ length: SAVE_SLOTS }, (_, i) => i + 1).map((n) => ({ label: `PAGE ${n}`, n, hint: services.state.hasSave(n) ? 'Writes over this page.' : 'Empty page.' })));
        if (!row) return 'back';
        api.save(row.n);
        say(`Saved to page ${row.n}.`);
        return 'back';
      },
    };
  }

  function clockRow() {
    const st = services.state;
    if (!st || !Deadline.isLive(st)) return null;
    return { label: 'CLOCK +5:00', hint: 'Five more minutes on the deadline.', run: () => { api.deadline((st.vars.deadlineLeft || 0) + 300); say('+5:00'); } };
  }

  function battleRows(b) {
    return [
      { label: 'WIN NOW', hint: 'The fight ends in a win. Skips fight scripts.', run: () => { winBattle(b); return 'close'; } },
      { label: 'HEAL BAND', hint: 'Full HP and AMP. The KOed get up.', run: () => { healBattle(b); say('Healed.'); } },
      { label: 'ANIMATIONS >', hint: 'Watch any move. Nothing happens in the fight.', run: (ui) => animationsMenu(ui, b) },
    ];
  }

  /** Every move by whose it is, then the moves: picking one closes the menu and plays it. */
  async function animationsMenu(ui, b) {
    const all = b.fxRows();
    const groups = [...new Set(all.map((r) => r.group))];
    for (;;) {
      const g = await pickRow(ui, 'ANIMATIONS', groups.map((label) => ({ label })));
      if (!g) return null;
      const mine = all.filter((r) => r.group === g.label);
      const one = await pickRow(ui, g.label, [{ label: 'ALL OF THEM', reel: mine }, ...mine.map((r) => ({ label: r.label, reel: [r] }))], 2);
      if (one) { b.playReel(one.reel); return 'close'; }
    }
  }

  function winBattle(b) {
    const m = b.model;
    if (!m || m.ended) return;
    m.finish('win');
    if (b.hud) b.hud.closeMenus();
  }

  function healBattle(b) {
    const m = b.model;
    if (!m) return;
    for (const c of m.combatants) {
      if (c.side !== 'party' || !c.present) continue;
      if (c.ko) m.revive(c, c.maxHp);
      c.hp = c.maxHp;
      if (typeof c.maxAmp === 'number') c.amp = c.maxAmp;
    }
    if (b.hud) b.hud.refresh();
  }

  // ---- opening it -------------------------------------------------------------------------------------------------

  /** Where the menu opens: 'battle' | 'map' | 'title', or null when it cannot open now. */
  function where() {
    if (sm.isActive('Battle') && services.battle) return 'battle';
    if (sm.isActive('Explore')) {
      const ex = api.explore();
      if (!ex || !ex.player || ex.transitioning || (ex.runner && ex.runner.running)) return null;
      return 'map';
    }
    if (sm.isActive('Title')) return 'title';
    return null;
  }

  /** Open the menu. Resolves when it closes. */
  async function show() {
    if (debug.open || !services.ui) return;
    const at = where();
    if (!at) { toast('Not now: wait for the scene.'); return; }
    if (at !== 'title' && services.ui.isBusy()) return;
    debug.open = true;
    const ui = services.ui;
    const ex = at === 'map' ? api.explore() : null;
    if (ex) ex.lockInput(true);
    if (at === 'battle') sm.pause('Battle');
    if (at === 'title') {
      // The title's own menu is open: tell it it is closing, so closeAll() does not answer it "New Game".
      const title = sm.getScene('Title');
      if (title) title.closed = true;
      ui.closeAll();
    }
    frame = new MenuFrame(ui, 'debug.frame');
    note = '';
    let left = false; // the menu loaded or warped: the scene it opened over is gone
    try {
      for (;;) {
        const rows = at === 'battle'
          ? [...battleRows(services.battle), ...toggleRows()]
          : [chapterMenu(), ...(at === 'map' ? [warpMenu(), partyMenu(), itemsMenu(), moneyMenu(), countersMenu(), saveMenu()] : []), clockRow(), ...toggleRows()].filter(Boolean);
        debug.rows = rows.map((row) => (row.value ? `${row.label} ${row.value}` : row.label));
        const row = await pickRow(ui, at === 'battle' ? 'DEBUG: FIGHT' : 'DEBUG', rows, 0);
        if (!row) break;
        const res = await row.run(ui);
        if (res === 'close') break;
        if (res === 'left') { left = true; break; }
      }
    } catch (err) {
      console.warn('[debug] menu failed', err);
    } finally {
      debug.open = false;
      debug.rows = [];
      for (const k of ['debug.1', 'debug.0', 'debug.frame']) ui.releaseKept(k);
      frame = null;
      if (at === 'battle' && sm.isPaused('Battle')) sm.resume('Battle');
      if (ex && !left && sm.getScene('Explore') === ex) ex.lockInput(false);
      if (at === 'title' && !left) sm.start('Title');
    }
  }

  window.addEventListener('keydown', (ev) => {
    if (!DEBUG_KEYS.includes(ev.code) || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    ev.preventDefault();
    show();
  });

  return debug;
}

/** True when the menu should be installed: `?debug=1`. */
export function debugMenuEnabled() { return PARAMS.debug; }
