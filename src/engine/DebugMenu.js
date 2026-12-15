// The debug menu: a playtest panel on the backquote key (`) or F9, there only under `?debug=1` (ARCHITECTURE §9.1).
// Installed from main.js after the debug API (engine/Debug.js); every action goes through that API, so the menu and
// the tests reach the game the same way.
//
//   On the title or the map:  CHAPTER (jump to a chapter's start), WARP (any map, at its spawn), PARTY (heal, level
//                             up, add or remove a member), ITEMS (any item or piece of gear), MONEY, SAVE (any page),
//                             and the toggles below.
//   In a fight:               WIN NOW, HEAL BAND, and the toggles. The fight holds still while the menu is up.
//   Toggles:                  GOD MODE (the band never drops under 1 HP), AUTO-WIN (every fight is won as it opens),
//                             NO SHHH (the room's word never lights), TEXT FAST (every line prints at once).
//
// Nothing here is reachable without `?debug=1`, and nothing here is saved: a reload turns the toggles off.
import { services } from './services.js';
import { PARAMS } from '../config.js';
import { CHAPTERS, nextChapterEntry } from './Chapters.js';
import * as Deadline from './Deadline.js';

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

/** Rows per page in a long list (WARP, ITEMS): 11 rows and the hint window fit the 224 px screen. */
const PAGE = 10;

/**
 * Pick one row from a long list, a page at a time. `rows` are ListMenu items with any extra fields.
 * @returns {Promise<object|null>} the row, or null on cancel
 */
async function pickPaged(ui, rows, { title = '' } = {}) {
  let page = 0;
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  for (;;) {
    const slice = rows.slice(page * PAGE, page * PAGE + PAGE);
    const items = slice.map((r) => ({ label: r.label, hint: r.hint || title }));
    if (pages > 1) items.push({ label: `MORE (${page + 1}/${pages})`, hint: 'Next page.' });
    const i = await ui.menu(items, { y: 8 });
    if (i < 0) return null;
    if (i === slice.length) { page = (page + 1) % pages; continue; }
    return slice[i];
  }
}

const onOff = (v) => (v ? 'ON' : 'OFF');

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

  /** The toggles every menu ends with. Each row's `run` flips it and the menu comes back. */
  function toggleRows() {
    return [
      { label: `GOD MODE  ${onOff(debug.god)}`, hint: 'In a fight the band never drops under 1 HP.', run: () => toggle('god') },
      { label: `AUTO-WIN  ${onOff(debug.autoWin)}`, hint: 'Every fight is won as it opens. Skips fight scripts.', run: () => toggle('autoWin') },
      { label: `NO SHHH   ${onOff(api.noise === 'off')}`, hint: "The room's word never lights.", run: () => toggle('noise') },
      { label: `TEXT FAST ${onOff(services.ui && services.ui.textInstant)}`, hint: 'Every line prints at once.', run: () => toggle('text') },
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
        const row = await pickPaged(ui, chapterRows());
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
          .sort((a, b) => a.id.localeCompare(b.id))
          .map((m) => ({ label: m.id.toUpperCase(), hint: m.name || m.id, map: m }));
        const row = await pickPaged(ui, rows);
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
            { label: 'HEAL ALL', hint: 'Full HP and AMP. Status cleared.', run: () => { st.party.healAll(); toast('Healed.'); } },
            { label: 'LEVEL +1', hint: 'Everyone in the band, one level.', run: () => { levelUp(1); } },
            { label: 'LEVEL +5', hint: 'Everyone in the band, five levels.', run: () => { levelUp(5); } },
            ...roster.map((id) => {
              const inBand = !!st.party.get(id);
              return { label: `${inBand ? 'DROP' : 'ADD'} ${id.toUpperCase()}`, hint: inBand ? 'Leaves the band.' : 'Joins the band.', run: () => { if (inBand) api.removeParty(id); else api.addParty(id); } };
            }),
          ];
          const row = await pickPaged(ui, rows);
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
    toast(`Level ${party.members.map((m) => party.levelOf(m.id)).join('/')}.`);
  }

  function itemsMenu() {
    return {
      label: 'ITEMS', hint: 'Any item or piece of gear, one at a time.',
      run: async (ui) => {
        // The inventory's own table: items.json and every piece of gear (GameState builds it from both).
        const rows = Object.entries(services.state.inventory.items)
          .map(([id, it]) => ({ label: String((it && it.name) || id).toUpperCase().slice(0, 20), hint: `${it && it.type === 'equipment' ? 'Gear' : 'Item'}: ${id}`, id }));
        for (;;) {
          const row = await pickPaged(ui, rows);
          if (!row) return 'back';
          try { api.give(row.id, 1); toast(`+1 ${row.label}`); } catch (err) { toast(String(err.message || err)); }
        }
      },
    };
  }

  function moneyMenu() {
    return {
      label: 'MONEY', hint: 'Add $100, $1000, or go broke.',
      run: async (ui) => {
        const i = await ui.menu([{ label: '+$100', hint: 'Pocket change.' }, { label: '+$1000', hint: 'A good night.' }, { label: 'BROKE', hint: 'Every chapter ends this way.' }]);
        if (i < 0) return 'back';
        api.setMoney(i === 2 ? 0 : services.state.money + (i === 0 ? 100 : 1000));
        toast(`$${services.state.money}`);
        return 'back';
      },
    };
  }

  function saveMenu() {
    return {
      label: 'SAVE', hint: 'Save here, on any page.',
      run: async (ui) => {
        const i = await ui.menu([1, 2, 3].map((n) => ({ label: `PAGE ${n}`, hint: services.state.hasSave(n) ? 'Writes over this page.' : 'Empty page.' })));
        if (i < 0) return 'back';
        api.save(i + 1);
        toast(`Saved to page ${i + 1}.`);
        return 'back';
      },
    };
  }

  function clockRow() {
    const st = services.state;
    if (!st || !Deadline.isLive(st)) return null;
    return { label: 'CLOCK +5:00', hint: 'Five more minutes on the deadline.', run: () => { api.deadline((st.vars.deadlineLeft || 0) + 300); toast('+5:00'); } };
  }

  function battleRows(b) {
    return [
      { label: 'WIN NOW', hint: 'The fight ends in a win. Skips fight scripts.', run: () => { winBattle(b); return 'close'; } },
      { label: 'HEAL BAND', hint: 'Full HP and AMP. The KOed get up.', run: () => { healBattle(b); toast('Healed.'); } },
    ];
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
    let left = false; // the menu loaded or warped: the scene it opened over is gone
    try {
      for (;;) {
        const rows = at === 'battle'
          ? [...battleRows(services.battle), ...toggleRows()]
          : [chapterMenu(), ...(at === 'map' ? [warpMenu(), partyMenu(), itemsMenu(), moneyMenu(), saveMenu()] : []), clockRow(), ...toggleRows()].filter(Boolean);
        debug.rows = rows.map((r) => r.label);
        const i = await ui.menu(rows.map((r) => ({ label: r.label, hint: r.hint })), { y: 8 });
        if (i < 0) break;
        const res = await rows[i].run(ui);
        if (res === 'close') break;
        if (res === 'left') { left = true; break; }
      }
    } catch (err) {
      console.warn('[debug] menu failed', err);
    } finally {
      debug.open = false;
      debug.rows = [];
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
