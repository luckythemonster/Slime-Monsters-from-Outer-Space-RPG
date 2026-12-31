#!/usr/bin/env node
// The four-track (docs/ARCHITECTURE.md section 7) in a real browser, from the title menu, through real key presses:
//   A. A machine with nobody's save: a drum machine in 4/4, a note put down, stretched, shortened and taken off, a part
//      added, a time signature turned, the tape still there after a reload, a title, a wipe.
//   B. A machine with Sticky on a save page: he is on the drums, in 13/8, and nothing changes that. Against a guitar in
//      4/4 the ones meet every thirteen bars. The song plays, an edit does not stop it, and the JUKEBOX has it.
//
//   node tests/fourtrack.mjs            (builds first; EXPLORE_KEEP_DIST=1 reuses dist/)
import path from 'node:path';
import { SHOTS, openGame, sleep } from './lib/harness.mjs';

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, detail: ok ? undefined : detail }); process.stderr.write(`[fourtrack] ${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` ${JSON.stringify(detail)}`}\n`); };

async function main() {
  const g = await openGame({ name: 'fourtrack' });
  const { page } = g;
  const top = () => page.evaluate(() => window.__slime.services.ui.debugState().top);
  const until = async (label, pred, ms = 6000) => {
    const t0 = Date.now();
    for (;;) {
      const t = await top().catch(() => null);
      if (t && t.state === 'open' && pred(t)) return t;
      if (Date.now() - t0 > ms) throw new Error(`timed out: ${label} ${JSON.stringify(t).slice(0, 400)}`);
      await sleep(25);
    }
  };
  const steps = (n = 3) => page.evaluate((k) => window.__slime.steps(k), n);
  const press = async (...keys) => { for (const k of keys) { await page.keyboard.press(k, { delay: 20 }); await steps(); } return top(); };
  const Z = 'KeyZ', X = 'KeyX', U = 'ArrowUp', D = 'ArrowDown', L = 'ArrowLeft', R = 'ArrowRight';
  const music = () => page.evaluate(() => { const a = window.__slime.services.audio; const p = a.sequencer && a.sequencer.position; return { id: a.currentMusic, step: p ? p.step : -1 }; });
  const title = async () => {
    await page.goto(g.url);
    await page.waitForFunction(() => window.__slime && window.__slime.isReady, null, { timeout: 30_000 });
    await until('the title menu', (t) => t.type === 'menu' && t.state === 'open' && t.labels[0] === 'New Game');
  };
  const row = async (label) => {
    let t = await until(label, (q) => q.type === 'menu' && q.state === 'open' && q.labels.some((l) => l.startsWith(label)));
    for (let i = 0; i < 12 && !t.labels[t.selected].startsWith(label); i++) t = await press(D);
    await press(Z);
  };
  const tape = async (label) => { await row('Four-Track'); await row(label); return until('the board', (t) => t.type === 'fourtrack' && t.state === 'open'); };
  const boardRow = async (n) => { let t = await top(); for (let i = 0; i < 12 && t.row !== n; i++) t = await press(D); return t; };
  const shot = (name) => page.screenshot({ path: path.join(SHOTS, `fourtrack_${name}.png`) });

  // ==== A: nobody's save ===========================================================================================
  await title();
  let t = await tape('1');
  check('A a new tape: four voices in 4/4 and a beat on the drums', !t.sticky && Object.values(t.tape.voices).every((v) => v.meter === '4/4') && t.tape.voices.drums.parts[0][0] > 0, t);
  await press(X);
  await until('the tapes', (q) => q.type === 'menu' && q.labels.length === 6);
  check('A a tape nobody wrote on stays blank', (await top()).labels[0].includes('blank'), (await top()).labels);
  await press(Z);
  await until('the board', (q) => q.type === 'fourtrack');
  t = await press(Z);
  check('A confirm on GUITAR opens part A', t.view === 'part' && t.voice === 'guitar' && t.part === 0, t);
  // A note, held and stretched.
  await page.keyboard.down(Z); await steps();
  await press(R, R, R); await press(L);
  await page.keyboard.up(Z); await steps();
  t = await top();
  check('A a held note is three steps long', t.tape.voices.guitar.parts[0].slice(0, 5).join() === '1,-1,-1,0,0' && t.step === 2, t.tape.voices.guitar.parts[0]);
  t = await press(R, R, U, Z, L, D);
  check('A another note, a row up', t.tape.voices.guitar.parts[0].slice(0, 6).join() === '1,-1,-1,0,2,0', t.tape.voices.guitar.parts[0]);
  t = await press(L, Z);
  check('A confirm on any step of a note takes the whole note off', t.tape.voices.guitar.parts[0].slice(0, 6).join() === '0,0,0,0,2,0', t.tape.voices.guitar.parts[0]);
  t = await press(D, R);
  check('A the part letter is past the edge, and right turns it', t.pitch === 13 && t.part === 1, t);
  await press(X, R, Z, Z);
  t = await top();
  check('A confirm on a time signature turns it', t.view === 'board' && t.tape.voices.guitar.meter === '5/4', t.tape.voices.guitar.meter);
  t = await press(R, R, Z, Z);
  check('A confirm on an empty place puts a part there', t.tape.voices.guitar.chain.slice(0, 3).join() === '0,1,-1', t.tape.voices.guitar.chain);
  await boardRow(5);
  t = await press(R, R);
  check('A right on TEMPO is faster', t.tape.bpm === 160, t.tape.bpm);
  await boardRow(8);
  await press(Z);
  await until('the dial', (q) => q.type === 'dial' && q.state === 'open');
  await press(U, U, R, U, Z);
  t = await until('the board again', (q) => q.type === 'fourtrack');
  check('A the dial names the tape, and the cursor is where it was', t.tape.title === 'BA' && t.row === 8, { title: t.tape.title, row: t.row });
  await title();
  t = await tape('1 BA');
  check('A the tape is there after a reload', t.tape.bpm === 160 && t.tape.voices.guitar.meter === '5/4' && t.tape.voices.guitar.parts[0][4] === 2, t.tape);
  await boardRow(9);
  await press(Z);
  await until('wipe it?', (q) => q.type === 'menu' || q.type === 'choice');
  await press(D, Z);
  t = await until('kept', (q) => q.type === 'fourtrack');
  check('A keep it keeps it', t.tape.title === 'BA', t.tape.title);
  await press(Z);
  await until('wipe it?', (q) => q.type !== 'fourtrack');
  await press(Z);
  t = await until('wiped', (q) => q.type === 'fourtrack');
  await press(X);
  t = await until('the tapes', (q) => q.type === 'menu' && q.labels.length === 6);
  check('A wiped is blank', t.labels[0].includes('blank'), t.labels);

  // ==== B: Sticky ==================================================================================================
  await page.evaluate(() => {
    const s = window.__slime;
    localStorage.setItem('smfos.save.1', JSON.stringify({ ...s.state.toJSON(), savedAt: '2026-01-01', party: [{ id: 'lucky', level: 9 }, { id: 'sticky', level: 9 }] }));
    localStorage.setItem('smfos.meta', JSON.stringify({ jukebox: true }));
  });
  await title();
  await shot('title_five_rows');
  t = await tape('2');
  check('B Sticky is on the drums', t.sticky && [0, 6, 12, 18, 22].every((s) => t.tape.voices.drums.parts[0][s] & 3), t.tape.voices.drums.parts[0]);
  await boardRow(3);
  t = await press(R, Z);
  check('B his time signature does not turn', t.note === 'STICKY PLAYS IN 13/8.' && t.tape.voices.drums.meter === '4/4', t.note);
  await press(L, Z);
  t = await top();
  check('B his part is thirteen eighths wide', t.voice === 'drums' && t.meter === '13/8', t);
  await shot('sticky');
  await press(X); await boardRow(0);
  await press(Z, Z, R, R, R, R, U, U, Z, R, R, R, R, U, Z);
  await press('ShiftLeft');
  await sleep(300);
  const one = await music();
  await press(R, R, Z); // an edit under the needle
  await sleep(300);
  const two = await music();
  check('B it plays, and an edit does not stop it', one.id === 'tape_2' && two.id === 'tape_2' && one.step >= 0 && two.step > one.step, { one, two });
  await shot('part');
  await press(X);
  await shot('board');
  // The ones meet every 13 bars of 4/4: 624 steps of the grid.
  const met = await page.evaluate(async () => {
    const s = window.__slime;
    const seq = s.services.audio.sequencer;
    const page = s.services.ui._stack[s.services.ui._stack.length - 1];
    const seen = [];
    for (const step of [1, 48, 78, 312, 625, 625 + 48, 1249]) {
      seq.startTime = seq.ctx.currentTime - (step + 0.5) * seq.compiled.stepDur;
      seq._nextStep = step + 1;
      page._drawLive();
      seen.push(page.together);
    }
    return seen;
  });
  check('B the frame lights when the ones meet, every thirteen bars, and at no other', met.join() === 'true,false,false,false,true,false,true', met);
  await press('ShiftLeft');
  check('B shift stops it', (await music()).id === null, await music());
  await press(X); await until('the tapes', (q) => q.type === 'menu' && q.labels.length === 6);
  await press(X); await until('the title menu', (q) => q.type === 'menu' && q.labels[0] === 'New Game');
  check('B the title song is back', (await music()).id === 'title', await music());
  await row('JUKEBOX');
  t = await until('the JUKEBOX', (q) => q.type === 'jukebox' && q.state === 'open');
  const mine = t.rows[t.rows.length - 1];
  check('B the JUKEBOX has it, last', mine.id === 'tape_2' && mine.credit === 'WRITTEN BY: YOU' && !t.rows.some((r) => r.title === 'SONG 1'), t.rows);
  await press(U, Z);
  check('B and plays it', (await music()).id === 'tape_2', await music());
  const heard = await page.evaluate(() => window.__slime.settings.heard);
  check('B a tape is not a song this machine heard', !heard.some((h) => h.startsWith('tape_')), heard);
  const errors = await page.evaluate(() => window.__slime.lastErrors.length);
  const said = g.failures.concat(g.consoleMessages.filter((m) => m.type === 'error').map((m) => m.text));
  check('zero errors', errors === 0 && !said.length, { errors, said });
  return g;
}

let game = null;
try { game = await main(); } catch (err) { check('the run finished', false, String(err && err.stack || err)); }
const failed = results.filter((r) => !r.ok);
console.log(JSON.stringify({ test: 'fourtrack', ok: !failed.length, checks: results.length, failed }));
if (game && game.close) await game.close();
process.exit(failed.length ? 1 : 0);
