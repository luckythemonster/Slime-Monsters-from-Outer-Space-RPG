#!/usr/bin/env node
// Every chapter leads into the next one, without the title screen in between (docs/ARCHITECTURE.md section 6.2).
// For each shipped chapter: load the save it really ends on (tests/fixtures/chNN_start.json), play the tail of its own
// last script (the complete flag, the photo, the clipboard, {"nextChapter"}) and watch where the game goes. The band that
// walks in is the band CONTINUE would have loaded. Then: DECLINE on the last clipboard, the last built chapter, and what
// the title says about a finished page.
//
//   EXPLORE_KEEP_DIST=1 node tests/chapters.mjs

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { openGame, ROOT, SHOTS, READY_TIMEOUT_MS, sleep } from './lib/harness.mjs';
import { CHAPTERS, chapterAhead } from '../src/engine/Chapters.js';

const checks = [];
const failures = [];
const log = (m) => process.stderr.write(`[chapters] ${m}\n`);
const check = (name, ok, detail) => {
  checks.push(name);
  if (!ok) { const line = `${name}${detail !== undefined ? ` (${JSON.stringify(detail)})` : ''}`; failures.push(line); log(`FAIL ${line}`); }
};

/** The save chapter n ends on, a moment before it is finished. */
const endOf = (n) => {
  const save = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', `ch${String(n + 1).padStart(2, '0')}_start.json`), 'utf8'));
  delete save.flags[CHAPTERS[n - 1].completeFlag];
  return save;
};

async function main() {
  const startedAt = Date.now();
  const g = await openGame({ name: 'chapters', ends: null });
  const { page } = g;
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const shot = (name) => page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
  const boot = async ({ clear = false } = {}) => {
    await page.goto(g.url, { waitUntil: 'load', timeout: READY_TIMEOUT_MS });
    if (clear) await ev(() => window.localStorage.clear());
    await page.waitForFunction(() => window.__slime && window.__slime.isReady, null, { timeout: READY_TIMEOUT_MS });
    await sleep(300);
  };
  const until = async (label, fn, arg, ms = 90_000) => {
    try { await page.waitForFunction(fn, arg, { timeout: ms, polling: 30 }); return true; } catch {
      check(label, false, await ev(() => ({ scene: window.__slime.scene(), map: window.__slime.snapshot().map, ui: window.__slime.services.ui.debugState().top, errors: window.__slime.lastErrors })));
      return false;
    }
  };
  /** Boot, stand at the end of chapter n, and run the end of its last script. Titles and saves are counted from here. */
  const finish = async (n, { pick = 1 } = {}) => {
    await boot({ clear: true });
    await ev(async ({ save, flag, pick: at }) => {
      const s = window.__slime;
      s.textInstant(true);
      s.autoAdvance(true);
      s.chooseIndex = at;
      s.seed = 1;
      await s.loadSave(save);
      window.__titles = 0;
      window.__saves = [];
      window.__captions = [];
      s.game.scene.getScene('Title').events.on('create', () => { window.__titles += 1; });
      const write = s.state.save.bind(s.state);
      s.state.save = (slot) => { const obj = write(slot); window.__saves.push(JSON.parse(JSON.stringify(obj))); return obj; };
      s.game.events.on('poststep', () => {
        const top = s.services.ui.debugState().top;
        if (top && top.type === 'caption' && top.text && window.__captions[window.__captions.length - 1] !== top.text) window.__captions.push(top.text);
      });
      const scripts = s.services.data.scripts;
      const id = Object.keys(scripts).find((k) => Array.isArray(scripts[k]) && scripts[k].some((c) => c.nextChapter) && scripts[k].some((c) => c.set && c.set[`flags.${flag}`] === true));
      window.__lastScript = id;
      scripts.test_tail = scripts[id].slice(scripts[id].findIndex((c) => c.set && c.set[`flags.${flag}`] === true));
      s.explore().runner.run('test_tail');
    }, { save: endOf(n), flag: CHAPTERS[n - 1].completeFlag, pick });
  };
  const settled = (n) => window.__slime.scene() === 'Explore' && window.__slime.idle() && window.__slime.state.chapter === n && !window.__slime.explore().runner.running;
  const band = () => ev(() => { const s = window.__slime.snapshot(); return { map: s.map, x: s.x, y: s.y, chapter: s.chapter, money: s.money, meter: window.__slime.state.meter, flags: s.flags, party: s.party, inventory: s.inventory, words: s.words }; });

  try {
    for (const c of CHAPTERS) {
      const next = CHAPTERS[c.n];
      if (!next || (next.stub && !next.ends)) continue;
      log(`chapter ${c.n} -> ${next.n}`);
      await finish(c.n);
      if (!(await until(`${c.n} -> ${next.n}: the next chapter opens`, settled, next.n))) continue;
      const seen = await ev(() => ({ titles: window.__titles, saves: window.__saves, errors: window.__slime.lastErrors, script: window.__lastScript }));
      check(`${c.n} -> ${next.n}: no title screen on the way (${seen.script})`, seen.titles === 0, seen.titles);
      check(`${c.n} -> ${next.n}: the page was initialed at the end of Chapter ${c.n}`, seen.saves.length >= 1 && seen.saves[0].chapter === c.n && seen.saves[0].flags[c.completeFlag] === true, seen.saves.map((s) => s.chapter));
      const pages = await ev(() => ({ slot: window.__slime.state.slot, held: [1, 2, 3].filter((n) => window.__slime.state.hasSave(n)) }));
      check(`${c.n} -> ${next.n}: the game stays on the page it was initialed on`, pages.slot === 1 && pages.held.join() === '1', pages);
      const walked = await band();
      await shot(`chapters_${c.n}_to_${next.n}`);
      // The same page through CONTINUE's door.
      await ev(async ({ save, entry }) => { window.__slime.state.fromJSON(save); await window.__slime.restartExplore({ chapterEntry: entry }); }, { save: seen.saves[0], entry: next.entry });
      if (!(await until(`${c.n} -> ${next.n}: CONTINUE opens it too`, settled, next.n))) continue;
      const loaded = await band();
      check(`${c.n} -> ${next.n}: the band that walked in is the band CONTINUE loads`, JSON.stringify(walked) === JSON.stringify(loaded), { walked, loaded });
      check(`${c.n} -> ${next.n}: no script errors`, seen.errors.length === 0, seen.errors);
    }

    // DECLINE on the last clipboard: the chapter still leads on.
    await finish(1, { pick: 11 });
    if (await until('DECLINE: Chapter 2 opens anyway', settled, 2)) {
      const s = await ev(() => ({ titles: window.__titles, saves: window.__saves.map((x) => x.chapter) }));
      check('DECLINE: nothing was written at the end of Chapter 1, and no title screen', s.titles === 0 && !s.saves.includes(1), s);
    }

    // The last built chapter: the next one's card, TO BE CONTINUED, then the title, once.
    const last = CHAPTERS.find((c) => CHAPTERS[c.n] && CHAPTERS[c.n].stub);
    if (last && CHAPTERS[last.n].ends) {
      // Half of it is built: it opens like any other, and TO BE CONTINUED is where the half ends.
      const half = CHAPTERS[last.n];
      await finish(last.n);
      if (await until(`${half.n}: the half that is built opens`, settled, half.n)) {
        await ev((id) => { window.__slime.explore().runner.run(id); }, half.ends);
        if (await until(`${half.n}: the title comes up at the end of the half`, () => window.__titles >= 1)) {
          await ev(() => window.__slime.autoAdvance(false));
          const s = await ev(() => ({ titles: window.__titles, captions: window.__captions, page: window.__saves.at(-1) }));
          check(`${half.n}: TO BE CONTINUED comes before the title, once`, s.titles === 1 && s.captions.some((t) => t.startsWith('TO BE CONTINUED')), s);
          check(`${half.n}: the page is a Chapter ${half.n} page`, s.page && s.page.chapter === half.n && !s.page.flags[half.completeFlag]);
        }
      }
    } else if (last) {
      await finish(last.n);
      if (await until(`${last.n}: the title comes up`, () => window.__titles >= 1)) {
        await ev(() => window.__slime.autoAdvance(false));
        const s = await ev(() => ({ captions: window.__captions, page: window.__saves[0] }));
        check(`${last.n}: Chapter ${last.n + 1}'s card and TO BE CONTINUED come before the title`, s.captions.some((t) => t.startsWith(`CHAPTER ${last.n + 1}`)) && s.captions.includes('TO BE CONTINUED'), s.captions);
        check(`${last.n}: the finished page is kept`, s.page && s.page.flags[last.completeFlag] === true);
      }
    }

    // The title names the chapter a finished page opens.
    const done = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch02_start.json'), 'utf8'));
    await ev((save) => { for (const n of [1, 2, 3]) window.localStorage.removeItem(`smfos.save.${n}`); window.localStorage.setItem('smfos.save.1', JSON.stringify(save)); }, done);
    await boot();
    await ev(() => window.__slime.press('down'));
    await sleep(200);
    const top = await ev(() => { const m = window.__slime.services.ui._stack.at(-1); return { on: m.items[m.selected].label, hint: m.hintText.text.replace(/\n/g, ' ') }; });
    check('the title says CONTINUE opens Chapter 2', top.on === 'Continue' && top.hint === 'Chapter 2: Gig in the Potato Belt', top);
    await shot('chapters_title_continue');
    await ev((save) => window.localStorage.setItem('smfos.save.2', JSON.stringify(save)), JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'ch04_start.json'), 'utf8')));
    await boot();
    await ev(() => window.__slime.press('down'));
    await ev(() => window.__slime.press('confirm'));
    await sleep(500);
    await shot('chapters_title_pages');
    check('a finished page names a chapter ahead; one in the middle does not', chapterAhead(done)?.n === 2 && chapterAhead({ chapter: 1, flags: {} }) === null);
  } catch (err) {
    failures.push(`fatal: ${err && err.stack ? err.stack : err}`);
  } finally {
    await g.close();
  }
  failures.push(...g.failures, ...g.consoleMessages.filter((m) => m.type === 'error').map((m) => `console: ${m.text}`));
  process.stdout.write(`${JSON.stringify({ test: 'chapters', ok: failures.length === 0, checks: checks.length, failures, durationMs: Date.now() - startedAt })}\n`);
  process.exit(failures.length ? 1 : 0);
}

main();
