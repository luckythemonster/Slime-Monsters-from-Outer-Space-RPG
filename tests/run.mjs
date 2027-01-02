#!/usr/bin/env node
// Runs every test sequentially and exits non-zero if any fails:
//   data.test.mjs + battle.test.mjs + field.test.mjs (pure Node) → smoke.mjs (vite build + headless boot) → foundations.mjs → chapters.mjs (each chapter leads into the next) →
//   gear.mjs (equipment drawn on the sprites) → debug.mjs (the debug menu) → menus.mjs (the pause and debug menus keep their place) → menufit.mjs (every menu fits on the screen) → fourtrack.mjs (the song maker) → battlefx.mjs (every battle animation plays and cleans up) → explore.mjs (gameplay) → extensions.mjs → content_a/b/c.mjs (chapter walkthroughs) → chapter1.mjs (the honest
//   playthrough) → chapter1_wrong.mjs (every branch, loss, refusal and edge, with warps) → chapter2.mjs and
//   chapter2_wrong.mjs (the same pair for Chapter 2) → chapter3_engine.mjs (Chapter 3's engine on the dev room) → chapter3.mjs and
//   chapter3_wrong.mjs (Chapter 3's pair) → chapter4_engine.mjs (Chapter 4's engine on its dev room) → chapter4.mjs (Chapter 4's honest run, to the midpoint) → chapter4_wrong.mjs (its twin) → chapter5_engine.mjs (Chapter 5's engine on its dev room) → chapter5.mjs (Chapter 5's honest run, to the midpoint) → chapter5_wrong.mjs (its twin) →
//   chapter6_engine.mjs (the lean, the one-line window, the cartridge, the dark) → chapter6.mjs (Chapter 6's honest run) → chapter6_wrong.mjs (its twin) →
//   secrets.mjs (the manual's secrets, by somebody who read the booklet) → secrets_wrong.mjs (by somebody who did not) → battle.mjs →
//   audio.mjs / ui.mjs when present.
// smoke.mjs builds dist/; every Playwright test after it reuses that build (EXPLORE_KEEP_DIST=1) when
// smoke succeeded. dist/ is shared, so the run is strictly sequential: never run two Playwright tests
// at once.
//
//   npm test   /   node tests/run.mjs
//   npm test -- --chapter 2   only the fast tests, the build, and that chapter's suites (the loop while building a
//                             chapter). The full run stays the gate for a merge.

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TESTS = ['data.test.mjs', 'battle.test.mjs', 'field.test.mjs', 'smoke.mjs', 'foundations.mjs', 'chapters.mjs', 'gear.mjs', 'amps.mjs', 'debug.mjs', 'menus.mjs', 'menufit.mjs', 'fourtrack.mjs', 'battlefx.mjs', 'explore.mjs', 'extensions.mjs', 'content_a.mjs', 'content_b.mjs', 'content_c.mjs', 'chapter1.mjs', 'chapter1_wrong.mjs', 'chapter2.mjs', 'chapter2_wrong.mjs', 'chapter3_engine.mjs', 'chapter3.mjs', 'chapter3_wrong.mjs', 'chapter4_engine.mjs', 'chapter4.mjs', 'chapter4_wrong.mjs', 'chapter5_engine.mjs', 'chapter5.mjs', 'chapter5_wrong.mjs', 'chapter6_engine.mjs', 'chapter6.mjs', 'chapter6_wrong.mjs', 'secrets.mjs', 'secrets_wrong.mjs', 'chapter7_engine.mjs', 'chapter7.mjs', 'chapter7_wrong.mjs', 'chapter8_engine.mjs', 'chapter8.mjs', 'chapter8_wrong.mjs', 'chapter9_engine.mjs', 'chapter9.mjs', 'chapter9_wrong.mjs', 'chapter9_city.mjs', 'battle.mjs', 'audio.mjs', 'ui.mjs'];
/** Playwright tests that serve dist/ and honour EXPLORE_KEEP_DIST=1 (reuse the build smoke.mjs made). */
const REUSE_DIST = new Set(['foundations.mjs', 'chapters.mjs', 'gear.mjs', 'amps.mjs', 'debug.mjs', 'menus.mjs', 'menufit.mjs', 'fourtrack.mjs', 'battlefx.mjs', 'chapter2.mjs', 'chapter2_wrong.mjs', 'explore.mjs', 'extensions.mjs', 'content_a.mjs', 'content_b.mjs', 'content_c.mjs', 'chapter1.mjs', 'chapter1_wrong.mjs', 'chapter3_engine.mjs', 'chapter3.mjs', 'chapter3_wrong.mjs', 'chapter4_engine.mjs', 'chapter4.mjs', 'chapter4_wrong.mjs', 'chapter5_engine.mjs', 'chapter5.mjs', 'chapter5_wrong.mjs', 'chapter6_engine.mjs', 'chapter6.mjs', 'chapter6_wrong.mjs', 'secrets.mjs', 'secrets_wrong.mjs', 'chapter7_engine.mjs', 'chapter7.mjs', 'chapter7_wrong.mjs', 'chapter8_engine.mjs', 'chapter8.mjs', 'chapter8_wrong.mjs', 'chapter9_engine.mjs', 'chapter9.mjs', 'chapter9_wrong.mjs', 'chapter9_city.mjs', 'battle.mjs']);

/** Browser suites that belong to one chapter. A chapter's playthrough and its wrong-path twin are added when it is built. */
const CHAPTER_SUITES = {
  1: ['explore.mjs', 'extensions.mjs', 'content_a.mjs', 'content_b.mjs', 'content_c.mjs', 'chapter1.mjs', 'chapter1_wrong.mjs', 'secrets.mjs', 'secrets_wrong.mjs', 'battle.mjs'],
  2: ['chapter2.mjs', 'chapter2_wrong.mjs'],
  3: ['chapter3_engine.mjs', 'chapter3.mjs', 'chapter3_wrong.mjs'],
  4: ['chapter4_engine.mjs', 'chapter4.mjs', 'chapter4_wrong.mjs'],
  5: ['chapter5_engine.mjs', 'chapter5.mjs', 'chapter5_wrong.mjs'],
  6: ['chapter6_engine.mjs', 'chapter6.mjs', 'chapter6_wrong.mjs'],
  7: ['chapter7_engine.mjs', 'chapter7.mjs', 'chapter7_wrong.mjs'],
  8: ['chapter8_engine.mjs', 'chapter8.mjs', 'chapter8_wrong.mjs'],
  9: ['chapter9_engine.mjs', 'chapter9.mjs', 'chapter9_wrong.mjs', 'chapter9_city.mjs'],
};
/** Always run: the pure-Node suites, the build, and the Foundations and gear checks every chapter stands on. */
const ALWAYS = ['data.test.mjs', 'battle.test.mjs', 'field.test.mjs', 'smoke.mjs', 'foundations.mjs', 'chapters.mjs', 'gear.mjs', 'amps.mjs'];

const argv = process.argv.slice(2);
const chapterArg = argv.indexOf('--chapter');
let selected = TESTS;
if (chapterArg >= 0) {
  const n = Number(argv[chapterArg + 1]);
  if (!Number.isInteger(n) || !CHAPTER_SUITES[n]) {
    process.stderr.write(`[run] --chapter needs one of: ${Object.keys(CHAPTER_SUITES).join(', ')}\n`);
    process.exit(2);
  }
  selected = [...ALWAYS, ...CHAPTER_SUITES[n]];
  process.stderr.write(`[run] chapter ${n}: ${selected.join(', ')}\n`);
}

const results = [];
let builtDist = false;

for (const name of selected) {
  const file = path.join(ROOT, 'tests', name);
  if (!existsSync(file)) {
    results.push({ test: name, ok: true, skipped: true });
    continue;
  }
  process.stderr.write(`\n[run] ===== ${name} =====\n`);
  const env = { ...process.env };
  if (REUSE_DIST.has(name) && builtDist) env.EXPLORE_KEEP_DIST = '1';
  const started = Date.now();
  const r = spawnSync(process.execPath, [file], { cwd: ROOT, stdio: 'inherit', env });
  const ok = r.status === 0;
  if (name === 'smoke.mjs' && ok) builtDist = true;
  results.push({ test: name, ok, status: r.status, durationMs: Date.now() - started });
  if (!ok) process.stderr.write(`[run] ${name} FAILED (exit ${r.status})\n`);
}

const ok = results.every((r) => r.ok);
process.stdout.write(`${JSON.stringify({ test: 'run', ok, results })}\n`);
process.exit(ok ? 0 : 1);
